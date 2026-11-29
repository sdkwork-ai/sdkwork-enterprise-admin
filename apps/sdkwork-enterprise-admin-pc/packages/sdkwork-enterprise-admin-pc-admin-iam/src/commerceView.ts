import {
  EnterpriseAdminIamServiceError,
  EnterpriseAdminIamValidationError,
} from './services/enterpriseAdminIamService.ts';
import type {
  IamEnterpriseAuthorizationMode,
  IamEnterpriseOrderEventActorKind,
  IamEnterpriseOrderStatus,
} from './services/enterpriseAdminIamCommerceService.ts';

export interface CommerceErrorCopy {
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly conflict: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly operationFailed: string;
}

export interface CommerceOrderStatusCopy {
  readonly active: string;
  readonly expired: string;
  readonly pendingAuthorization: string;
  readonly pendingTermination: string;
  readonly terminated: string;
  readonly cancelled: string;
}

export interface CommerceAuthorizationModeCopy {
  readonly allMembers: string;
  readonly seatBased: string;
}

export interface CommerceEventCopy {
  readonly eventCreated: string;
  readonly eventLinkIssued: string;
  readonly eventAuthorized: string;
  readonly eventTerminationRequested: string;
  readonly eventTerminationConfirmed: string;
  readonly eventExpired: string;
  readonly eventCancelled: string;
  readonly eventSeatAssigned: string;
  readonly eventSeatReleased: string;
  readonly eventOrderResized: string;
  readonly eventSeatPolicyCreated: string;
  readonly eventSeatPolicyUpdated: string;
  readonly eventSeatPolicyDeleted: string;
  readonly eventSeatBlacklistAdded: string;
  readonly eventSeatBlacklistRemoved: string;
  readonly eventSeatsBulkReleased: string;
  readonly eventSeatsExported: string;
  readonly eventUnknown: string;
}

export interface CommerceActorKindCopy {
  readonly actorPublisher: string;
  readonly actorEnterpriseAdmin: string;
  readonly actorSystem: string;
}

export type OrderExpirationState = 'none' | 'active' | 'expiring' | 'expired';

export interface OrderExpiration {
  readonly state: OrderExpirationState;
  readonly days: number | null;
}

const EXPIRING_SOON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function commerceErrorMessage(reason: unknown, messages: CommerceErrorCopy): string {
  if (reason instanceof EnterpriseAdminIamServiceError) {
    if (reason.code === 'AUTH_REQUIRED') return messages.authRequired;
    if (reason.code === 'PERMISSION_DENIED') return messages.permissionDenied;
    if (reason.code === 'CONFLICT') return messages.conflict;
    if (reason.code === 'NOT_FOUND') return messages.notFound;
    if (reason.code === 'VALIDATION_FAILED') return messages.validationFailed;
    if (reason.code === 'NETWORK_FAILED') return messages.networkFailed;
    if (reason.code === 'TIMEOUT') return messages.timeout;
    if (reason.code === 'SERVER_FAILED') return messages.serverFailed;
  }
  if (reason instanceof EnterpriseAdminIamValidationError) return messages.validationFailed;
  return messages.operationFailed;
}

export function formatCommerceMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function formatCommerceDateTime(value: string | null, locale: string): string {
  if (value === null || value.length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

export function formatCommerceDate(value: string | null, locale: string): string {
  if (value === null || value.length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function orderStatusLabel(
  order: { readonly orderStatus: IamEnterpriseOrderStatus; readonly expiresAt: string | null },
  messages: CommerceOrderStatusCopy,
): string {
  if (order.expiresAt !== null && Date.parse(order.expiresAt) <= Date.now()) return messages.expired;
  if (order.orderStatus === 'active') return messages.active;
  if (order.orderStatus === 'pending_authorization') return messages.pendingAuthorization;
  if (order.orderStatus === 'pending_termination') return messages.pendingTermination;
  if (order.orderStatus === 'terminated') return messages.terminated;
  return messages.cancelled;
}

export function orderStatusTone(
  order: { readonly orderStatus: IamEnterpriseOrderStatus; readonly expiresAt: string | null },
): 'is-active' | 'is-pending' | 'is-expired' | 'is-inactive' {
  if (order.expiresAt !== null && Date.parse(order.expiresAt) <= Date.now()) return 'is-expired';
  if (order.orderStatus === 'active') return 'is-active';
  if (order.orderStatus === 'pending_authorization' || order.orderStatus === 'pending_termination') return 'is-pending';
  return 'is-inactive';
}

export function authorizationModeLabel(
  mode: IamEnterpriseAuthorizationMode,
  messages: CommerceAuthorizationModeCopy,
): string {
  return mode === 'all_members' ? messages.allMembers : messages.seatBased;
}

export function orderEventLabel(eventType: string, messages: CommerceEventCopy): string {
  const labels: Readonly<Record<string, string>> = {
    created: messages.eventCreated,
    link_issued: messages.eventLinkIssued,
    authorized: messages.eventAuthorized,
    termination_requested: messages.eventTerminationRequested,
    termination_confirmed: messages.eventTerminationConfirmed,
    expired: messages.eventExpired,
    cancelled: messages.eventCancelled,
    seat_assigned: messages.eventSeatAssigned,
    seat_released: messages.eventSeatReleased,
    order_resized: messages.eventOrderResized,
    seat_policy_created: messages.eventSeatPolicyCreated,
    seat_policy_updated: messages.eventSeatPolicyUpdated,
    seat_policy_deleted: messages.eventSeatPolicyDeleted,
    seat_blacklist_added: messages.eventSeatBlacklistAdded,
    seat_blacklist_removed: messages.eventSeatBlacklistRemoved,
    seats_bulk_released: messages.eventSeatsBulkReleased,
    seats_exported: messages.eventSeatsExported,
  };
  return labels[eventType] ?? messages.eventUnknown;
}

export function actorKindLabel(kind: IamEnterpriseOrderEventActorKind, messages: CommerceActorKindCopy): string {
  if (kind === 'publisher') return messages.actorPublisher;
  if (kind === 'enterprise_admin') return messages.actorEnterpriseAdmin;
  return messages.actorSystem;
}

export function orderExpiration(expiresAt: string | null): OrderExpiration {
  if (expiresAt === null) return { state: 'none', days: null };
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return { state: 'none', days: null };
  const remaining = expires - Date.now();
  if (remaining <= 0) return { state: 'expired', days: 0 };
  const days = Math.ceil(remaining / DAY_MS);
  return { state: days <= EXPIRING_SOON_DAYS ? 'expiring' : 'active', days };
}

export function canCancelOrder(order: { readonly orderStatus: IamEnterpriseOrderStatus }): boolean {
  return order.orderStatus === 'pending_authorization';
}

export function canTerminateOrder(order: { readonly orderStatus: IamEnterpriseOrderStatus }): boolean {
  return order.orderStatus === 'active';
}

export function canResizeOrder(order: {
  readonly orderStatus: IamEnterpriseOrderStatus;
  readonly authorizationMode: IamEnterpriseAuthorizationMode;
}): boolean {
  return order.orderStatus === 'active' && order.authorizationMode === 'seat';
}
