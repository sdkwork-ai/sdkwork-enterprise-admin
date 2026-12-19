import type { TeamSeatOverview, TeamSubscriptionOverview } from '@sdkwork/membership-app-sdk';
import type { TeamSubscriptionMessages } from './i18n/index.ts';

/**
 * The statuses membership treats as an active team subscription for new seat
 * occupancy. The owning service allows exactly these in its assign gate; the
 * console mirrors them for display authorization only.
 */
export const SEAT_ASSIGNABLE_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'pending_activation',
  'grace_period',
]);

/**
 * Backwards-compatible alias for the new-occupancy gate. Reconcile/allocate
 * and shrink have narrower server gates (active|grace and active only).
 */
export const SEAT_WRITABLE_SUBSCRIPTION_STATUSES = SEAT_ASSIGNABLE_SUBSCRIPTION_STATUSES;

/** The owning service reconciles/allocates an active or grace-period team subscription only. */
export const SEAT_RECONCILABLE_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'grace_period',
]);

/** Seat shrink is accepted only while the team subscription is active. */
export const SEAT_SHRINKABLE_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set(['active']);

/** Account-owned availability values that allow new seat occupancy. */
export const SEAT_WRITABLE_AVAILABILITIES: ReadonlySet<string> = new Set([
  'available',
  'byok',
]);

export type TeamServiceAvailability = TeamSeatOverview['serviceAvailability'];

export interface SeatWriteAccess {
  readonly status: string | null;
  /** Status permits assigning seats / policy-driven new occupancy. */
  readonly statusAllowsWrites: boolean;
  /** Status permits reconcile and allocate, narrower than assignment. */
  readonly statusAllowsReconcile: boolean;
  /** Status permits the irreversible paid seat shrink (active only). */
  readonly statusAllowsShrink: boolean;
  readonly expiresAt: string | null;
  readonly expiryKnown: boolean;
  readonly expired: boolean;
  /**
   * The raw expiry does not block the action. The owning service is the
   * authority for its grace window (`grace_period` can be allowed even when
   * the raw term `expiresAt` is already in the past), so grace skips the local
   * expiry gate entirely; active subscriptions still require an unexpired
   * known expiry.
   */
  readonly expiryAllowsWrites: boolean;
  readonly serviceAvailability: TeamServiceAvailability;
  readonly availabilityAllowsWrites: boolean;
  /** True only when status, expiry and service availability all allow new occupancy. */
  readonly allowed: boolean;
  /** Localized, visible reason the active-only actions are unavailable. */
  readonly blockedReason: string | undefined;
  /** Localized reason reconcile/allocate is blocked by status, expiry or availability. */
  readonly reconcileBlockedReason: string | undefined;
}

export type SeatWriteAccessOverview = Pick<
  TeamSeatOverview,
  | 'subscriptionStatus'
  | 'subscriptionExpiresAt'
  | 'serviceAvailability'
  | 'serviceUnavailableReason'
>;

export type SeatWriteAccessSubscription = Pick<
  TeamSubscriptionOverview,
  | 'subscriptionStatus'
  | 'subscriptionExpiresAt'
  | 'serviceAvailability'
  | 'serviceUnavailableReason'
  | 'status'
  | 'expiresAt'
>;

/**
 * Resolves whether active-only seat actions (new occupancy) may be offered.
 * The overview read is primary so restricted managers receive the same answer
 * as full-organization readers without fetching the full subscription.
 *
 * Fail-closed rules: a missing/unknown status is not active, a missing or
 * unparseable expiry is not confirmed unexpired, an expired term blocks, and
 * service availability must be explicitly `available` or `byok`. Unknown and
 * null availability remain blocked. Blacklist-like mutation gating and the
 * full-organization policy restrictions are layered by the page on top.
 */
export function resolveSeatWriteAccess(
  overview: SeatWriteAccessOverview,
  subscription: SeatWriteAccessSubscription | null,
  messages: TeamSubscriptionMessages,
  now: number = Date.now(),
): SeatWriteAccess {
  const statusValue = overview.subscriptionStatus
    ?? subscription?.subscriptionStatus
    ?? subscription?.status
    ?? null;
  const status = statusValue === null ? null : statusValue.trim().toLowerCase() || null;
  const expiresAt = overview.subscriptionExpiresAt
    ?? subscription?.subscriptionExpiresAt
    ?? subscription?.expiresAt
    ?? null;
  const serviceAvailability = overview.serviceAvailability
    ?? subscription?.serviceAvailability
    ?? null;
  const expiryMillis = expiresAt === null ? Number.NaN : Date.parse(expiresAt);
  const expiryKnown = Number.isFinite(expiryMillis);
  const expired = expiryKnown && expiryMillis <= now;
  const gracePeriodAuthoritative = status === 'grace_period';
  const expiryAllowsWrites = gracePeriodAuthoritative || (expiryKnown && !expired);
  const statusAllowsWrites = status !== null && SEAT_WRITABLE_SUBSCRIPTION_STATUSES.has(status);
  const statusAllowsReconcile = status !== null && SEAT_RECONCILABLE_SUBSCRIPTION_STATUSES.has(status);
  const statusAllowsShrink = status !== null && SEAT_SHRINKABLE_SUBSCRIPTION_STATUSES.has(status);
  const availabilityAllowsWrites = serviceAvailability !== null
    && SEAT_WRITABLE_AVAILABILITIES.has(serviceAvailability);

  let blockedReason: string | undefined;
  if (status === null) {
    blockedReason = messages.subscriptionStatusUnknown;
  } else if (!statusAllowsWrites) {
    blockedReason = messages.actionRequiresActiveSubscription;
  } else if (!expiryAllowsWrites) {
    blockedReason = expiryKnown
      ? messages.subscriptionExpiredBlocked
      : messages.subscriptionExpiryUnknown;
  } else if (serviceAvailability === null || serviceAvailability === 'unknown') {
    blockedReason = messages.serviceAvailabilityUnknownBlocked;
  } else if (!availabilityAllowsWrites) {
    blockedReason = messages.serviceUnavailableBlocked;
  }

  let reconcileBlockedReason: string | undefined;
  if (status === null) {
    reconcileBlockedReason = messages.subscriptionStatusUnknown;
  } else if (!statusAllowsReconcile) {
    reconcileBlockedReason = messages.reconcileRequiresActiveOrGrace;
  } else if (!expiryAllowsWrites) {
    reconcileBlockedReason = expiryKnown
      ? messages.subscriptionExpiredBlocked
      : messages.subscriptionExpiryUnknown;
  } else if (serviceAvailability === null || serviceAvailability === 'unknown') {
    reconcileBlockedReason = messages.serviceAvailabilityUnknownBlocked;
  } else if (!availabilityAllowsWrites) {
    reconcileBlockedReason = messages.serviceUnavailableBlocked;
  }

  return {
    status,
    statusAllowsWrites,
    statusAllowsReconcile,
    statusAllowsShrink,
    expiresAt,
    expiryKnown,
    expired,
    expiryAllowsWrites,
    serviceAvailability,
    availabilityAllowsWrites,
    allowed: blockedReason === undefined,
    blockedReason,
    reconcileBlockedReason,
  };
}
