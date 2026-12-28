import type {
  SdkworkAppClient as MembershipAppClient,
  TeamSeatAssignment,
  TeamSeatAuditEntry,
  TeamSeatBlacklistEntry,
  TeamSeatBulkReleaseResult,
  TeamSeatDetail,
  TeamSeatExportCommand,
  TeamSeatExportResult,
  TeamSeatOverview,
  TeamSeatPolicy,
  TeamSeatPolicyCommand,
  TeamSeatPolicyDeleteResult,
  TeamSeatReconciliation,
  TeamSeatUnmetCandidate,
  TeamSubscriptionOverview,
} from '@sdkwork/membership-app-sdk';
import type { MembershipSeatShrinkResult } from '@sdkwork/order-app-sdk';

/**
 * Enterprise Token Plan subscription and seats, owned by sdkwork-membership.
 *
 * The subscription subject is the enterprise organization resolved from the
 * verified IAM session — the console never sends a tenant or organization as
 * request context. The operator tenant provides the service; the organization
 * subscribes and its members receive seats. Purchase, adding seats and payment
 * are owned by sdkwork-order through the membership checkout service.
 */

export type TeamSubscriptionSeatPolicy = TeamSeatPolicyCommand['seatPolicy'];
export type TeamSeatAllocationType = 'auto' | 'login';
export type TeamSeatPolicyDeleteDisposition = 'release' | 'keep';
export type TeamSeatState = 'active' | 'suspended';
export type TeamSeatSource = 'direct' | 'dept_auto' | 'dept_login' | 'external';

/** One team (token) package the organization can buy or expand with. */
export interface TeamSubscriptionPackageOption {
  /** Catalog package id (int64 decimal string). */
  readonly id: string;
  /** Billing-cycle group this package belongs to. */
  readonly packageGroupId?: string;
  readonly name: string;
  readonly planId: string;
  readonly planName: string;
  readonly planRank: string;
  /** Per-seat price for one billing period, in CNY. */
  readonly price: string;
  readonly originalPrice?: string;
  readonly recurrenceCycle: string | null;
  readonly durationDays: string;
  readonly seatMin: string;
  readonly seatMax: string;
  /** Membership points each seat receives per billing period. */
  readonly seatPointsAmount: string;
  readonly recommended: boolean;
  readonly sortWeight: string;
}

/** One billing-cycle group of team packages (continuous monthly, single month, ...). */
export interface TeamSubscriptionPackageGroupOption {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly billingCycle: string | null;
  readonly durationDays: string;
  readonly packages: readonly TeamSubscriptionPackageOption[];
}

export interface TeamSubscriptionSeatPage {
  readonly items: readonly TeamSeatAssignment[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** True when the owning service reports another page after this one. */
  readonly hasMore: boolean;
}

/** Paged projection shared by the seat-owned policy, unmet and blacklist reads. */
export interface TeamSeatOwnedPage<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly hasMore: boolean;
}

/** Filters accepted by the server-side seat list. */
export interface TeamSeatListFilter {
  /** Name, username, email, phone or OneID search performed by IAM for the caller scope. */
  readonly q?: string | null;
  /** Only seats with an active claim of this source type. */
  readonly source?: TeamSeatSource | null;
  readonly state?: TeamSeatState | null;
  /** Project only these member ids (server-scoped, at most 200). */
  readonly userIds?: readonly string[];
}

export interface TeamSeatListQuery extends TeamSeatListFilter {
  readonly page?: number;
  readonly pageSize?: number;
}

export interface TeamSeatBlacklistFilter {
  /** Project only these member ids (server-scoped, at most 200). */
  readonly userIds?: readonly string[];
}

export interface TeamSeatExportInput {
  readonly q?: string | null;
  readonly state?: TeamSeatState | null;
  readonly source?: TeamSeatSource | null;
}

/** A bulk release carries a stable idempotency key so a retry is deduplicated by the owner. */
export interface TeamSeatBulkReleaseInput {
  readonly userIds: readonly string[];
  readonly idempotencyKey: string;
}

/**
 * Overview aliases consumed by the console page. The generated contracts carry
 * `subscriptionVersion`; the service still normalizes old numeric/absent values
 * defensively and never invents an optimistic-lock version.
 */
export type TeamSubscriptionOverviewView = TeamSubscriptionOverview;
export type TeamSeatOverviewView = TeamSeatOverview;

/** Irreversible paid-seat shrink command, owned by membership and executed through order. */
export interface TeamSeatShrinkInput {
  readonly subscriptionId: string;
  /** Current membership subscription version (`int64` wire string). */
  readonly expectedVersion: string;
  /** New licensed seat total (`int64` wire string); the server owns the floor. */
  readonly targetSeats: string;
  /** Stable retry key for the owning order shrink request. */
  readonly idempotencyKey: string;
}

export type TeamSubscriptionCheckoutAction = 'purchase' | 'renew' | 'upgrade' | 'add_seats';
const TEAM_CHECKOUT_ACTIONS: readonly TeamSubscriptionCheckoutAction[] = ['purchase', 'renew', 'upgrade', 'add_seats'];

export interface TeamSubscriptionCheckoutInput {
  /** `purchase` buys the first subscription; `renew` extends it; `upgrade` changes the plan; `add_seats` adds seats. */
  readonly action: TeamSubscriptionCheckoutAction;
  readonly packageId: string;
  /** Total seats for `purchase`, `renew`, and `upgrade`; seats to ADD for `add_seats`. */
  readonly seats: number;
}

export interface TeamSubscriptionCheckoutPayment {
  readonly status: 'completed' | 'failed' | 'pending';
  readonly orderId?: string;
  /** Payment QR payload, data URL or cashier URL. */
  readonly qrCode?: string;
  readonly cashierUrl?: string;
  readonly amountCny?: number | null;
  readonly expiresAt?: string;
}

export interface EnterpriseAdminTeamSubscriptionService {
  /** Current organization's team subscription; `hasSubscription=false` is a normal answer. */
  getSubscription(): Promise<TeamSubscriptionOverviewView>;
  /** Scoped seat overview: only the caller's in-scope occupied count and remaining capacity. */
  getSeatOverview(): Promise<TeamSeatOverviewView>;
  /** One server page of the scoped seat list with optional server-side filters. */
  listSeats(query?: TeamSeatListQuery): Promise<TeamSubscriptionSeatPage>;
  /** Positional compatibility overload used by the shared port and existing callers. */
  listSeats(page: number, pageSize?: number, filter?: TeamSeatListFilter): Promise<TeamSubscriptionSeatPage>;
  /** Detail, current/first source claims and history inside the caller's scope. */
  getSeatDetail(userId: string): Promise<TeamSeatDetail>;
  /** Append-only seat change log (failures included) for a full-organization seat reader. */
  listSeatAudit(page: number, pageSize: number): Promise<TeamSeatOwnedPage<TeamSeatAuditEntry>>;
  /** Release selected seats; the owner returns per-item success/skipped/failed results. */
  bulkReleaseSeats(input: TeamSeatBulkReleaseInput): Promise<TeamSeatBulkReleaseResult>;
  assignSeat(userId: string): Promise<TeamSeatAssignment>;
  revokeSeat(userId: string): Promise<void>;
  updateSeatPolicy(command: TeamSeatPolicyCommand): Promise<TeamSubscriptionOverview>;
  reconcileSeats(): Promise<TeamSeatReconciliation>;
  allocateSeats(): Promise<readonly TeamSeatAssignment[]>;
  /** Explicit login trigger for `department login` allocation. */
  triggerSeatLogin(userId: string): Promise<TeamSeatAssignment>;
  /** Full-organization department policy reads. */
  listSeatPolicies(page: number, pageSize: number): Promise<TeamSeatOwnedPage<TeamSeatPolicy>>;
  createSeatPolicy(departmentId: string, allocationType: TeamSeatAllocationType): Promise<TeamSeatPolicy>;
  updateSeatPolicyAllocation(policyId: string, allocationType: TeamSeatAllocationType): Promise<TeamSeatPolicy>;
  deleteSeatPolicy(policyId: string, disposition: TeamSeatPolicyDeleteDisposition): Promise<TeamSeatPolicyDeleteResult>;
  /** Deterministic unmet candidates of auto policies. */
  listUnmetSeatCandidates(policyId: string | null, page: number, pageSize: number): Promise<TeamSeatOwnedPage<TeamSeatUnmetCandidate>>;
  listSeatBlacklist(page: number, pageSize: number, filter?: TeamSeatBlacklistFilter): Promise<TeamSeatOwnedPage<TeamSeatBlacklistEntry>>;
  addSeatBlacklist(userId: string, reason?: string): Promise<TeamSeatBlacklistEntry>;
  removeSeatBlacklist(userId: string): Promise<void>;
  /** Scoped server-generated CSV export (never fabricated by the console). */
  exportSeats(input?: TeamSeatExportInput): Promise<TeamSeatExportResult>;
  /** Irreversible paid seat shrink executed by order against the membership authority. */
  shrinkSeats(input: TeamSeatShrinkInput): Promise<MembershipSeatShrinkResult>;
  listTeamPackages(): Promise<readonly TeamSubscriptionPackageOption[]>;
  listTeamPackageGroups(): Promise<readonly TeamSubscriptionPackageGroupOption[]>;
  startCheckout(input: TeamSubscriptionCheckoutInput): Promise<TeamSubscriptionCheckoutPayment>;
  getCheckoutStatus(orderId: string): Promise<TeamSubscriptionCheckoutPayment>;
}

export interface EnterpriseAdminTeamSubscriptionApis {
  readonly memberships: Pick<
    MembershipAppClient['memberships'],
    | 'teamSubscription'
    | 'teamSeatOverview'
    | 'teamSeatPolicies'
    | 'teamSeatUnmetCandidates'
    | 'teamSeatBlacklist'
    | 'teamSeatAudit'
    | 'teamSeatPolicyDisposition'
    | 'teamSeats'
    | 'packages'
    | 'packageGroups'
  >;
  readonly checkout: TeamCheckoutGateway;
}

/** Order-owned membership checkout input, as accepted by the order service. */
export interface TeamCheckoutCreateInput {
  readonly action: TeamSubscriptionCheckoutAction;
  readonly packageId: number;
  readonly quantity: number;
  readonly paymentMethod: string;
  readonly paymentProduct: 'mobile_cashier_h5';
}

/** Order-owned membership checkout payment, as returned by the order service. */
export interface TeamCheckoutRawPayment {
  readonly status: 'completed' | 'failed' | 'pending';
  readonly orderId?: string;
  readonly qrCode?: string;
  readonly cashierUrl?: string;
  readonly amountCny?: number | null;
  readonly expiresAt?: string;
}

/**
 * The order-owned checkout surface the subscription service consumes. The
 * concrete instance is composed in `../checkout.ts` from the console's order
 * app SDK client and the shared order service.
 */
export interface TeamCheckoutGateway {
  createCheckout(input: TeamCheckoutCreateInput): Promise<TeamCheckoutRawPayment>;
  getCheckoutStatus(orderId: string): Promise<TeamCheckoutRawPayment>;
  /** Order-owned paid team seat shrink; membership commits the shrink and order refunds it. */
  seatShrink(input: TeamSeatShrinkInput): Promise<MembershipSeatShrinkResult>;
}

const TEAM_PACKAGE_PAGE_SIZE = 200;
const TEAM_PACKAGE_MAX_PAGES = 5;

/**
 * The membership catalog serves more than one team/token plan family. The
 * enterprise console sells the OEM (Token Plan) team catalog; the WorkBuddy
 * Enterprise family is a separate product surface and must not appear as
 * billing-cycle tabs or plan cards here.
 */
const WORKBUDDY_TEAM_PLAN_ID_PREFIX = 'plan-workbuddy-';

/** Structural shape shared by the generated package row and the SDK facade. */
interface MembershipPackageRecord {
  readonly id: string | number;
  readonly packageGroupId?: string | number;
  readonly name: string;
  readonly planId?: string;
  readonly planName?: string;
  readonly planRank: string;
  readonly price: string;
  readonly originalPrice?: string;
  readonly recurrenceCycle?: string | null;
  readonly durationDays: string | number;
  readonly seatMin: string;
  readonly seatMax: string;
  readonly seatPointsAmount: string;
  readonly recommended: boolean;
  readonly sortWeight: string | number;
}

interface MembershipPackageGroupRecord {
  readonly id: string | number;
  readonly name: string;
  readonly description?: string;
  readonly billingCycle?: string | null;
  readonly durationDays?: string | number;
  readonly packages?: readonly MembershipPackageRecord[];
}

export function createEnterpriseAdminTeamSubscriptionService(
  apis: EnterpriseAdminTeamSubscriptionApis,
): EnterpriseAdminTeamSubscriptionService {
  const { memberships, checkout } = apis;

  return {
    async getSubscription() {
      return withSubscriptionVersion(await memberships.teamSubscription.retrieve());
    },

    async getSeatOverview() {
      return withSubscriptionVersion(await memberships.teamSeatOverview.retrieve());
    },

    async listSeats(
      queryOrPage?: TeamSeatListQuery | number,
      pageSize?: number,
      filter?: TeamSeatListFilter,
    ) {
      const query: TeamSeatListQuery = typeof queryOrPage === 'number'
        ? { page: queryOrPage, ...(pageSize === undefined ? {} : { pageSize }), ...(filter ?? {}) }
        : queryOrPage ?? {};
      const safePage = positivePage(query.page ?? 1);
      const safePageSize = positivePageSize(query.pageSize ?? 20);
      const q = query.q?.trim() ?? '';
      const source = optionalSeatSource(query.source);
      const state = optionalSeatState(query.state);
      const userIds = seatUserIdsFilter(query.userIds);
      const result = await memberships.teamSeats.list({
        page: safePage,
        pageSize: safePageSize,
        ...(q.length > 0 ? { q } : {}),
        ...(source === undefined ? {} : { source }),
        ...(state === undefined ? {} : { state }),
        ...(userIds.length > 0 ? { userIds } : {}),
      });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      const page = result.pageInfo?.page ?? safePage;
      const resolvedPageSize = result.pageInfo?.pageSize ?? safePageSize;
      return {
        items: result.items,
        total,
        page,
        pageSize: resolvedPageSize,
        hasMore: readHasMore(
          result.pageInfo?.hasMore,
          page,
          resolvedPageSize,
          result.pageInfo?.totalItems !== undefined,
          total,
          result.items.length,
        ),
      };
    },

    async getSeatDetail(userId) {
      return memberships.teamSeats.retrieve(requireUserId(userId, 'detail'));
    },

    async listSeatAudit(page, pageSize) {
      const safePage = positivePage(page);
      const safePageSize = positivePageSize(pageSize);
      const result = await memberships.teamSeatAudit.list({ page: safePage, pageSize: safePageSize });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      const resolvedPage = result.pageInfo?.page ?? safePage;
      const resolvedPageSize = result.pageInfo?.pageSize ?? safePageSize;
      return {
        items: result.items,
        total,
        page: resolvedPage,
        pageSize: resolvedPageSize,
        hasMore: readHasMore(
          result.pageInfo?.hasMore,
          resolvedPage,
          resolvedPageSize,
          result.pageInfo?.totalItems !== undefined,
          total,
          result.items.length,
        ),
      };
    },

    async bulkReleaseSeats(input) {
      const userIds = uniqueUserIds(input.userIds);
      if (userIds.length === 0) {
        throw new Error('Choose at least one seat to release.');
      }
      if (userIds.length > 200) {
        throw new Error('A bulk seat release accepts at most 200 seats.');
      }
      const idempotencyKey = input.idempotencyKey.trim();
      if (idempotencyKey.length === 0) {
        throw new Error('An idempotency key is required for a bulk seat release.');
      }
      if (idempotencyKey.length > 256) {
        throw new Error('The bulk seat release idempotency key must be at most 256 characters.');
      }
      return memberships.teamSeats.bulkRelease({ userIds, idempotencyKey });
    },

    async assignSeat(userId) {
      const normalized = userId.trim();
      if (normalized.length === 0) {
        throw new Error('A member id is required to assign a seat.');
      }
      return memberships.teamSeats.create({ userId: normalized });
    },

    async revokeSeat(userId) {
      const normalized = userId.trim();
      if (normalized.length === 0) {
        throw new Error('A member id is required to release a seat.');
      }
      await memberships.teamSeats.delete(normalized);
    },

    async updateSeatPolicy(command) {
      // The owning contract only accepts `strict`; a legacy `flex_overflow`
      // value is readable on old rows but must never be submitted again.
      if (command.seatPolicy !== 'strict') {
        throw new Error('Only the strict seat policy can be saved.');
      }
      return memberships.teamSeats.policy.update({
        seatPolicy: 'strict',
        autoAssignSeat: command.autoAssignSeat,
      });
    },

    async reconcileSeats() {
      return memberships.teamSeats.reconcile();
    },

    async allocateSeats() {
      const result = await memberships.teamSeats.allocate();
      return result.items;
    },

    async triggerSeatLogin(userId) {
      const normalized = requireUserId(userId, 'login allocation');
      return memberships.teamSeats.login({ userId: normalized });
    },

    async listSeatPolicies(page, pageSize) {
      const safePage = positivePage(page);
      const safePageSize = positivePageSize(pageSize);
      const result = await memberships.teamSeatPolicies.list({ page: safePage, pageSize: safePageSize });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      const resolvedPage = result.pageInfo?.page ?? safePage;
      const resolvedPageSize = result.pageInfo?.pageSize ?? safePageSize;
      return {
        items: result.items,
        total,
        page: resolvedPage,
        pageSize: resolvedPageSize,
        hasMore: readHasMore(
          result.pageInfo?.hasMore,
          resolvedPage,
          resolvedPageSize,
          result.pageInfo?.totalItems !== undefined,
          total,
          result.items.length,
        ),
      };
    },

    async createSeatPolicy(departmentId, allocationType) {
      const normalizedDepartment = departmentId.trim();
      if (normalizedDepartment.length === 0) {
        throw new Error('Choose a department for the seat policy.');
      }
      return memberships.teamSeatPolicies.create({
        departmentId: normalizedDepartment,
        allocationType: requireAllocationType(allocationType),
      });
    },

    async updateSeatPolicyAllocation(policyId, allocationType) {
      const normalizedPolicy = requirePolicyId(policyId);
      return memberships.teamSeatPolicies.update(normalizedPolicy, {
        allocationType: requireAllocationType(allocationType),
      });
    },

    async deleteSeatPolicy(policyId, disposition) {
      const normalizedPolicy = requirePolicyId(policyId);
      if (disposition !== 'release' && disposition !== 'keep') {
        throw new Error('Choose whether to release or keep assigned seats before deleting the policy.');
      }
      return memberships.teamSeatPolicyDisposition.delete(normalizedPolicy, {
        keepAssigned: disposition === 'keep',
      });
    },

    async listUnmetSeatCandidates(policyId, page, pageSize) {
      const safePage = positivePage(page);
      const safePageSize = positivePageSize(pageSize);
      const normalizedPolicy = policyId?.trim() ?? '';
      const result = await memberships.teamSeatUnmetCandidates.list({
        ...(normalizedPolicy.length > 0 ? { policyId: normalizedPolicy } : {}),
        page: safePage,
        pageSize: safePageSize,
      });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      const resolvedPage = result.pageInfo?.page ?? safePage;
      const resolvedPageSize = result.pageInfo?.pageSize ?? safePageSize;
      return {
        items: result.items,
        total,
        page: resolvedPage,
        pageSize: resolvedPageSize,
        hasMore: readHasMore(
          result.pageInfo?.hasMore,
          resolvedPage,
          resolvedPageSize,
          result.pageInfo?.totalItems !== undefined,
          total,
          result.items.length,
        ),
      };
    },

    async listSeatBlacklist(page, pageSize, filter) {
      const safePage = positivePage(page);
      const safePageSize = positivePageSize(pageSize);
      const userIds = seatUserIdsFilter(filter?.userIds);
      const result = await memberships.teamSeatBlacklist.list({
        page: safePage,
        pageSize: safePageSize,
        ...(userIds.length > 0 ? { userIds } : {}),
      });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      const resolvedPage = result.pageInfo?.page ?? safePage;
      const resolvedPageSize = result.pageInfo?.pageSize ?? safePageSize;
      return {
        items: result.items,
        total,
        page: resolvedPage,
        pageSize: resolvedPageSize,
        hasMore: readHasMore(
          result.pageInfo?.hasMore,
          resolvedPage,
          resolvedPageSize,
          result.pageInfo?.totalItems !== undefined,
          total,
          result.items.length,
        ),
      };
    },

    async addSeatBlacklist(userId, reason) {
      const normalizedUser = requireUserId(userId, 'blacklist');
      const normalizedReason = reason?.trim() ?? '';
      return memberships.teamSeatBlacklist.create({
        userId: normalizedUser,
        ...(normalizedReason.length > 0 ? { reason: normalizedReason } : {}),
      });
    },

    async removeSeatBlacklist(userId) {
      const normalizedUser = requireUserId(userId, 'blacklist');
      await memberships.teamSeatBlacklist.delete(normalizedUser);
    },

    async exportSeats(input) {
      const q = input?.q?.trim() ?? '';
      const state = input?.state ?? null;
      if (state !== null && state !== 'active' && state !== 'suspended') {
        throw new Error('The seat export state filter is invalid.');
      }
      const source = input?.source ?? null;
      if (source !== null && !isTeamSeatSource(source)) {
        throw new Error('The seat export source filter is invalid.');
      }
      const command: TeamSeatExportCommand = {
        ...(q.length > 0 ? { q } : {}),
        ...(state === null ? {} : { state }),
        ...(source === null ? {} : { source }),
      };
      return memberships.teamSeats.export(command);
    },

    async shrinkSeats(input) {
      const subscriptionId = input.subscriptionId.trim();
      if (subscriptionId.length === 0) {
        throw new Error('A subscription id is required to shrink seats.');
      }
      const expectedVersion = requireUnsignedInt64(input.expectedVersion, 'The subscription version is required to shrink seats.');
      const targetSeats = requireUnsignedInt64(input.targetSeats, 'The target seat count must be a whole number of at least 1.');
      if (targetSeats === '0') {
        throw new Error('The target seat count must be a whole number of at least 1.');
      }
      const idempotencyKey = input.idempotencyKey.trim();
      if (idempotencyKey.length === 0) {
        throw new Error('An idempotency key is required to shrink seats.');
      }
      if (idempotencyKey.length > 128) {
        throw new Error('The seat shrink idempotency key must be at most 128 characters.');
      }
      return checkout.seatShrink({ subscriptionId, expectedVersion, targetSeats, idempotencyKey });
    },

    async listTeamPackages() {
      const packages: MembershipPackageRecord[] = [];
      for (let page = 1; page <= TEAM_PACKAGE_MAX_PAGES; page += 1) {
        const result = await memberships.packages.list({
          audience: 'team',
          category: 'token',
          page,
          pageSize: TEAM_PACKAGE_PAGE_SIZE,
        });
        packages.push(...result.items);
        if (result.pageInfo?.hasMore !== true) {
          break;
        }
      }
      return packages
        .filter(isOemTeamPackage)
        .map(toTeamPackageOption)
        .sort(comparePackages);
    },

    async listTeamPackageGroups() {
      const groups: MembershipPackageGroupRecord[] = [];
      for (let page = 1; page <= TEAM_PACKAGE_MAX_PAGES; page += 1) {
        const result = await memberships.packageGroups.list({
          audience: 'team',
          category: 'token',
          page,
          pageSize: TEAM_PACKAGE_PAGE_SIZE,
        });
        groups.push(...result.items);
        if (result.pageInfo?.hasMore !== true) {
          break;
        }
      }
      return groups.flatMap((group) => {
        const sourcePackages = group.packages ?? [];
        const oemPackages = sourcePackages.filter(isOemTeamPackage);
        // A group that exists only for a filtered family (or whose nested
        // packages are all WorkBuddy) must not leave an empty cycle tab.
        if (sourcePackages.length > 0 && oemPackages.length === 0) {
          return [];
        }
        return [{
          id: String(group.id),
          name: group.name,
          ...(group.description === undefined ? {} : { description: group.description }),
          billingCycle: group.billingCycle ?? null,
          durationDays: String(group.durationDays ?? ''),
          packages: oemPackages.map(toTeamPackageOption),
        }];
      });
    },

    async startCheckout(input) {
      const seats = validSeatCount(input.seats);
      const packageId = readPackageNumericId(input.packageId);
      if (!TEAM_CHECKOUT_ACTIONS.includes(input.action)) {
        throw new Error('Unsupported team subscription checkout action.');
      }
      return toCheckoutPayment(await checkout.createCheckout({
        action: input.action,
        packageId,
        quantity: seats,
        paymentMethod: 'WECHAT',
        paymentProduct: 'mobile_cashier_h5',
      }));
    },

    async getCheckoutStatus(orderId) {
      const normalized = orderId.trim();
      if (normalized.length === 0) {
        throw new Error('An order id is required to read the payment status.');
      }
      return toCheckoutPayment(await checkout.getCheckoutStatus(normalized));
    },
  };
}

function toTeamPackageOption(pkg: MembershipPackageRecord): TeamSubscriptionPackageOption {
  return {
    id: String(pkg.id),
    ...(pkg.packageGroupId === undefined ? {} : { packageGroupId: String(pkg.packageGroupId) }),
    name: pkg.name,
    planId: pkg.planId ?? pkg.name,
    planName: pkg.planName ?? pkg.name,
    planRank: pkg.planRank,
    price: pkg.price,
    ...(pkg.originalPrice === undefined ? {} : { originalPrice: pkg.originalPrice }),
    recurrenceCycle: pkg.recurrenceCycle ?? null,
    durationDays: String(pkg.durationDays),
    seatMin: pkg.seatMin,
    seatMax: pkg.seatMax,
    seatPointsAmount: pkg.seatPointsAmount,
    recommended: pkg.recommended,
    sortWeight: String(pkg.sortWeight),
  };
}

/** True for the OEM team catalog, false for the WorkBuddy Enterprise family. */
function isOemTeamPackage(pkg: MembershipPackageRecord): boolean {
  return !(pkg.planId ?? '').trim().toLowerCase().startsWith(WORKBUDDY_TEAM_PLAN_ID_PREFIX);
}

function comparePackages(a: TeamSubscriptionPackageOption, b: TeamSubscriptionPackageOption): number {
  const rank = Number(a.planRank) - Number(b.planRank);
  if (Number.isFinite(rank) && rank !== 0) return rank;
  const weight = Number(a.sortWeight) - Number(b.sortWeight);
  if (Number.isFinite(weight) && weight !== 0) return weight;
  return a.name.localeCompare(b.name);
}

function readTotalItems(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readHasMore(
  reported: boolean | undefined,
  page: number,
  pageSize: number,
  hasTotal: boolean,
  total: number,
  itemCount: number,
): boolean {
  if (reported === true) return true;
  if (reported === false) return false;
  return hasTotal ? page * pageSize < total : itemCount >= pageSize;
}

function positivePage(value: number): number {
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
}

function positivePageSize(value: number): number {
  return Number.isSafeInteger(value) && value > 0 ? value : 20;
}

function requireUserId(value: string, operation: string): string {
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`A member id is required for the ${operation} seat operation.`);
  }
  return normalized;
}

function requirePolicyId(value: string): string {
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error('A seat policy id is required.');
  }
  return normalized;
}

function isTeamSeatSource(value: string): value is TeamSeatSource {
  return value === 'direct' || value === 'dept_auto' || value === 'dept_login' || value === 'external';
}

function optionalSeatSource(value: TeamSeatSource | null | undefined): TeamSeatSource | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isTeamSeatSource(value)) {
    throw new Error('The seat source filter is invalid.');
  }
  return value;
}

function optionalSeatState(value: TeamSeatState | null | undefined): TeamSeatState | undefined {
  if (value === undefined || value === null) return undefined;
  if (value !== 'active' && value !== 'suspended') {
    throw new Error('The seat state filter is invalid.');
  }
  return value;
}

function seatUserIdsFilter(values: readonly string[] | undefined): string[] {
  if (values === undefined) return [];
  const unique: string[] = [];
  for (const value of values) {
    const id = value.trim();
    if (id.length === 0 || unique.includes(id)) continue;
    if (unique.length >= 200) {
      throw new Error('The seat user filter accepts at most 200 member ids.');
    }
    unique.push(id);
  }
  return unique;
}

function uniqueUserIds(values: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const value of values) {
    const normalized = value.trim();
    if (normalized.length > 0) seen.add(normalized);
  }
  return [...seen];
}

function requireUnsignedInt64(value: string, message: string): string {
  const normalized = value.trim();
  if (!/^\d+$/u.test(normalized)) {
    throw new Error(message);
  }
  return normalized;
}

interface SubscriptionVersionCarrier {
  readonly subscriptionVersion?: unknown;
}

function isSubscriptionVersionCarrier(value: unknown): value is SubscriptionVersionCarrier {
  return typeof value === 'object' && value !== null && 'subscriptionVersion' in value;
}

/**
 * Reads the optional subscription version the membership overview contract is
 * extending. The value is an int64 wire string; a legacy numeric value is
 * accepted only when it is a safe non-negative integer. Missing or malformed
 * values are reported as undefined so the caller never invents a version.
 */
export function readSubscriptionVersion(value: unknown): string | undefined {
  if (!isSubscriptionVersionCarrier(value)) return undefined;
  const raw = value.subscriptionVersion;
  if (typeof raw === 'string' && /^\d+$/u.test(raw.trim())) return raw.trim();
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) return String(raw);
  return undefined;
}

function withSubscriptionVersion<T extends object>(value: T): T & { readonly subscriptionVersion?: string } {
  const subscriptionVersion = readSubscriptionVersion(value);
  return subscriptionVersion === undefined ? value : { ...value, subscriptionVersion };
}

function requireAllocationType(value: string): TeamSeatAllocationType {
  if (value !== 'auto' && value !== 'login') {
    throw new Error('The seat policy allocation type must be automatic or login.');
  }
  return value;
}

function errorRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === 'object' && value !== null ? value as Readonly<Record<string, unknown>> : null;
}

/** True for an HTTP/ProblemDetail 403 (or the SDK's FORBIDDEN code). */
export function isTeamSeatPermissionError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current !== undefined && current !== null; depth += 1) {
    const record = errorRecord(current);
    if (record === null) break;
    const problem = errorRecord(record.problem);
    const status = record.httpStatus ?? problem?.status;
    if (status === 403 || record.code === 'FORBIDDEN' || record.status === 403) return true;
    current = record.cause ?? null;
  }
  return false;
}

/** Reads the owning service's machine-readable reason without parsing prose. */
export function readTeamSeatErrorReason(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current !== undefined && current !== null; depth += 1) {
    const record = errorRecord(current);
    if (record === null) break;
    const problem = errorRecord(record.problem);
    const reason = problem?.reason ?? record.reason;
    if (typeof reason === 'string' && reason.trim().length > 0) return reason.trim();
    const message = typeof record.message === 'string' ? record.message : '';
    const prefix = message.split(':')[0]?.trim();
    if (prefix !== undefined && /^[a-z][a-z0-9_]+$/u.test(prefix)) return prefix;
    current = record.cause ?? null;
  }
  return undefined;
}

function readPackageNumericId(packageId: string): number {
  const normalized = packageId.trim();
  const numeric = Number(normalized);
  if (
    normalized.length === 0
    || !/^\d+$/.test(normalized)
    || !Number.isSafeInteger(numeric)
    || numeric <= 0
    || String(numeric) !== normalized
  ) {
    throw new Error('The selected team package is not a valid catalog package.');
  }
  return numeric;
}

function validSeatCount(seats: number): number {
  if (!Number.isSafeInteger(seats) || seats < 1 || seats > 1_000_000) {
    throw new Error('The seat count must be a whole number between 1 and 1,000,000.');
  }
  return seats;
}

function toCheckoutPayment(
  payment: TeamCheckoutRawPayment,
): TeamSubscriptionCheckoutPayment {
  return {
    status: payment.status,
    ...(payment.orderId === undefined ? {} : { orderId: payment.orderId }),
    ...(payment.qrCode === undefined ? {} : { qrCode: payment.qrCode }),
    ...(payment.cashierUrl === undefined ? {} : { cashierUrl: payment.cashierUrl }),
    ...(payment.amountCny === undefined ? {} : { amountCny: payment.amountCny }),
    ...(payment.expiresAt === undefined ? {} : { expiresAt: payment.expiresAt }),
  };
}
