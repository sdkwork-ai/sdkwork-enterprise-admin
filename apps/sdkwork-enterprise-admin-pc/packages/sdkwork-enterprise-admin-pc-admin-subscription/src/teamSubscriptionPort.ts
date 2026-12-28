import type { SdkworkAppClient as MembershipAppClient } from '@sdkwork/membership-app-sdk';
import {
  normalizeSdkworkTeamError,
  normalizeSdkworkTeamMembershipKind,
  SdkworkTeamSubscriptionError,
  type SdkworkTeamCheckoutInput,
  type SdkworkTeamCheckoutPayment,
  type SdkworkTeamOwnMembership,
  type SdkworkTeamPackage,
  type SdkworkTeamPackageGroup,
  type SdkworkTeamRosterMember,
  type SdkworkTeamRosterPage,
  type SdkworkTeamRosterQuery,
  type SdkworkTeamSeatAssignment,
  type SdkworkTeamSeatPolicyInput,
  type SdkworkTeamSubscriptionPort,
} from '@sdkwork/membership-pc-subscription/team';
import type {
  EnterpriseAdminTeamSubscriptionService,
  TeamSubscriptionPackageGroupOption,
  TeamSubscriptionPackageOption,
} from './services/teamSubscriptionService.ts';
import type { TeamSeatCapabilities } from './teamSeatCapabilities.ts';
import { NO_TEAM_SEAT_CAPABILITIES } from './teamSeatCapabilities.ts';

/**
 * Adapter from the console's membership app SDK service to the shared team
 * subscription surface that sdkwork-cloudrouter renders.
 *
 * The console is always organization-scoped: the enterprise is already known
 * from the verified session, so the port exposes exactly that one organization
 * and never offers an organization picker. The package/cycle/price/seat data
 * and the order-owned checkout are the same membership app API operations the
 * Cloud Router team surface uses.
 */

/** Structural IAM roster source (the generated organization roster list). */
export interface TeamRosterSource {
  list(params: {
    organizationId: string;
    page: number;
    pageSize: number;
    q?: string;
  }): Promise<{
    items: readonly Record<string, unknown>[];
    pageInfo?: {
      page?: number;
      pageSize?: number;
      totalItems?: string | number;
      hasMore?: boolean;
    };
  }>;
}

export interface EnterpriseAdminTeamSubscriptionPortApis {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly teamSubscription: MembershipAppClient['memberships']['teamSubscription'];
  readonly organizationId: string;
  readonly organizationName?: string | undefined;
  readonly roster: TeamRosterSource;
  /** Session-derived seat permissions; absent means no seat access. */
  readonly seatCapabilities?: TeamSeatCapabilities;
}

const TEAM_SEAT_PAGE_SIZE = 200;

export function createEnterpriseAdminTeamSubscriptionPort(
  apis: EnterpriseAdminTeamSubscriptionPortApis,
): SdkworkTeamSubscriptionPort {
  const { service } = apis;
  const seatCapabilities = apis.seatCapabilities ?? NO_TEAM_SEAT_CAPABILITIES;
  const guardSeatRead = <T>(action: () => Promise<T>, fallback: T): Promise<T> => {
    if (!seatCapabilities.read) return Promise.resolve(fallback);
    return guarded(action);
  };
  const guardSeatManage = <T>(action: () => Promise<T>): Promise<T> => {
    if (!seatCapabilities.manage) {
      return Promise.reject(new SdkworkTeamSubscriptionError(
        'seat_management_forbidden',
        'The current account has no permission to manage team seats.',
        403,
      ));
    }
    return guarded(action);
  };
  const organizationId = apis.organizationId.trim();
  if (organizationId.length === 0) {
    throw new Error('The console team subscription port requires the session organization.');
  }
  const organizationName = apis.organizationName?.trim();

  // The console never claims an IAM role it has not observed. A seat-manage
  // grant is the only capability-backed reason to compose the management view;
  // a read-only or no-read session carries no role and reads no roster.
  const derivedRole = seatCapabilities.manage ? 'admin' as const : undefined;
  const ownMembership: SdkworkTeamOwnMembership = {
    isPrimary: true,
    organizationId,
    ...(derivedRole === undefined ? {} : { role: derivedRole }),
    status: 'active',
  };

  return {
    getOverview: () => guarded(() => service.getSubscription()),

    async listSeatAssignments(seatLimit: number): Promise<readonly SdkworkTeamSeatAssignment[]> {
      return guardSeatRead<readonly SdkworkTeamSeatAssignment[]>((async () => {
        const cap = Math.max(1, Math.trunc(seatLimit));
        const collected: SdkworkTeamSeatAssignment[] = [];
        for (let page = 1; collected.length < cap; page += 1) {
          const pageSize = Math.min(TEAM_SEAT_PAGE_SIZE, cap - collected.length);
          const result = await service.listSeats({ page, pageSize });
          collected.push(...result.items);
          if (result.items.length === 0 || collected.length >= result.total || !result.hasMore) {
            break;
          }
        }
        return collected.slice(0, cap);
      }), []);
    },

    listRosterPage(query: SdkworkTeamRosterQuery): Promise<SdkworkTeamRosterPage> {
      return guardSeatRead<SdkworkTeamRosterPage>((async () => {
        const result = await apis.roster.list({
          organizationId: query.organizationId,
          page: query.page,
          pageSize: query.pageSize,
          ...(query.q === undefined || query.q.trim().length === 0 ? {} : { q: query.q.trim() }),
        });
        const items = result.items
          .map(toRosterMember)
          .filter((member): member is SdkworkTeamRosterMember => member !== undefined);
        const total = readTotalItems(result.pageInfo?.totalItems, items.length);
        return {
          hasMore: result.pageInfo?.hasMore === true,
          items,
          page: result.pageInfo?.page ?? query.page,
          pageSize: result.pageInfo?.pageSize ?? query.pageSize,
          total,
        };
      }), {
        hasMore: false,
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
      });
    },

    async listOwnMemberships(): Promise<readonly SdkworkTeamOwnMembership[]> {
      // The enterprise is fixed by the verified session: exactly one current
      // organization, so the shared checkout never asks to choose one.
      return [ownMembership];
    },

    async listPackages(): Promise<readonly SdkworkTeamPackage[]> {
      return guarded(async () => (await service.listTeamPackages()).map(toSharedPackage));
    },

    async listPackageGroups(): Promise<readonly SdkworkTeamPackageGroup[]> {
      return guarded(async () => (await service.listTeamPackageGroups()).map(toSharedPackageGroup));
    },

    async loadOrganizationName(requestedOrganizationId: string): Promise<string | undefined> {
      if (requestedOrganizationId.trim() !== organizationId) {
        return undefined;
      }
      return organizationName !== undefined && organizationName.length > 0
        ? organizationName
        : undefined;
    },

    assignSeat: (userId: string) => guardSeatManage(() => service.assignSeat(userId)),
    revokeSeat: (userId: string) => guardSeatManage(() => service.revokeSeat(userId)),

    updateSeatPolicy(input: SdkworkTeamSeatPolicyInput) {
      return guardSeatManage(() => {
        if (input.seatPolicy !== 'strict') {
          throw new SdkworkTeamSubscriptionError(
            'unknown',
            'Only the strict seat policy can be saved.',
            400,
          );
        }
        return service.updateSeatPolicy({
          seatPolicy: 'strict',
          autoAssignSeat: input.autoAssignSeat,
        });
      });
    },

    reconcileSeats: () => guardSeatManage(() => service.reconcileSeats()),
    allocateSeats: () => guardSeatManage(() => service.allocateSeats()),

    bindOrganization(targetOrganizationId: string) {
      return guarded(async () => {
        if (targetOrganizationId.trim() !== organizationId) {
          throw new SdkworkTeamSubscriptionError(
            'organization_sign_in_required',
            'The console subscription belongs to the current session organization only.',
          );
        }
        return apis.teamSubscription.bind({ organizationId });
      });
    },

    startCheckout(input: SdkworkTeamCheckoutInput): Promise<SdkworkTeamCheckoutPayment> {
      return guarded(() => service.startCheckout({
        action: input.action,
        packageId: input.packageId,
        seats: input.seats,
      }));
    },

    getCheckoutStatus(orderId: string): Promise<SdkworkTeamCheckoutPayment> {
      return guarded(() => service.getCheckoutStatus(orderId));
    },

    async switchOrganization(): Promise<void> {
      // The enterprise is fixed by the session; switching is a sign-in action
      // outside this console rather than an in-page selector.
      throw new SdkworkTeamSubscriptionError(
        'organization_sign_in_required',
        'The console organization is fixed by the signed-in session.',
      );
    },
  };
}

async function guarded<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error: unknown) {
    throw normalizeSdkworkTeamError(error);
  }
}

function toSharedPackage(option: TeamSubscriptionPackageOption): SdkworkTeamPackage {
  return {
    id: option.id,
    ...(option.packageGroupId === undefined ? {} : { packageGroupId: option.packageGroupId }),
    name: option.name,
    planId: option.planId,
    planName: option.planName,
    planRank: option.planRank,
    recurrenceCycle: option.recurrenceCycle,
    price: option.price,
    ...(option.originalPrice === undefined ? {} : { originalPrice: option.originalPrice }),
    seatMin: option.seatMin,
    seatMax: option.seatMax,
    seatPointsAmount: option.seatPointsAmount,
    recommended: option.recommended,
    sortWeight: option.sortWeight,
  };
}

function toSharedPackageGroup(group: TeamSubscriptionPackageGroupOption): SdkworkTeamPackageGroup {
  return {
    id: group.id,
    name: group.name,
    ...(group.description === undefined ? {} : { description: group.description }),
    billingCycle: group.billingCycle,
    durationDays: group.durationDays,
    packages: group.packages.map(toSharedPackage),
  };
}

function toRosterMember(record: Record<string, unknown>): SdkworkTeamRosterMember | undefined {
  const userId = text(record.userId) ?? text(record.user_id);
  if (userId === undefined) {
    return undefined;
  }
  const membershipId = text(record.membershipId) ?? text(record.id) ?? '';
  const kind = normalizeSdkworkTeamMembershipKind(
    text(record.membershipKind) ?? text(record.membership_kind) ?? undefined,
  ) ?? 'member';
  const displayName = text(record.displayName) ?? text(record.display_name)
    ?? text(record.username) ?? userId;
  const username = text(record.username);
  const email = text(record.email);
  return {
    userId,
    membershipId,
    membershipKind: kind,
    displayName,
    ...(username === undefined ? {} : { username }),
    ...(email === undefined ? {} : { email }),
  };
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readTotalItems(value: string | number | undefined, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}
