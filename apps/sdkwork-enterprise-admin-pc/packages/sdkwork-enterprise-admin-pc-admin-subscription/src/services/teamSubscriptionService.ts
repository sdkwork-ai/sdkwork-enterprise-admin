import type {
  SdkworkAppClient as MembershipAppClient,
  TeamSeatAssignment,
  TeamSeatPolicyCommand,
  TeamSeatReconciliation,
  TeamSubscriptionOverview,
} from '@sdkwork/membership-app-sdk';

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
}

export type TeamSubscriptionCheckoutAction = 'purchase' | 'add_seats';

export interface TeamSubscriptionCheckoutInput {
  /** `purchase` buys the first subscription; `add_seats` adds seats to it. */
  readonly action: TeamSubscriptionCheckoutAction;
  readonly packageId: string;
  /** Total seats for `purchase`, seats to ADD for `add_seats`. */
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
  getSubscription(): Promise<TeamSubscriptionOverview>;
  listSeats(page: number, pageSize: number): Promise<TeamSubscriptionSeatPage>;
  assignSeat(userId: string): Promise<TeamSeatAssignment>;
  revokeSeat(userId: string): Promise<void>;
  updateSeatPolicy(command: TeamSeatPolicyCommand): Promise<TeamSubscriptionOverview>;
  reconcileSeats(): Promise<TeamSeatReconciliation>;
  allocateSeats(): Promise<readonly TeamSeatAssignment[]>;
  listTeamPackages(): Promise<readonly TeamSubscriptionPackageOption[]>;
  listTeamPackageGroups(): Promise<readonly TeamSubscriptionPackageGroupOption[]>;
  startCheckout(input: TeamSubscriptionCheckoutInput): Promise<TeamSubscriptionCheckoutPayment>;
  getCheckoutStatus(orderId: string): Promise<TeamSubscriptionCheckoutPayment>;
}

export interface EnterpriseAdminTeamSubscriptionApis {
  readonly memberships: Pick<
    MembershipAppClient['memberships'],
    'teamSubscription' | 'teamSeats' | 'packages' | 'packageGroups'
  >;
  readonly checkout: TeamCheckoutGateway;
}

/** Order-owned membership checkout input, as accepted by the order service. */
export interface TeamCheckoutCreateInput {
  readonly action: 'purchase' | 'add_seats';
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
}

const TEAM_PACKAGE_PAGE_SIZE = 200;
const TEAM_PACKAGE_MAX_PAGES = 5;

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
      return memberships.teamSubscription.retrieve();
    },

    async listSeats(page, pageSize) {
      const safePage = Number.isSafeInteger(page) && page > 0 ? page : 1;
      const safePageSize = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 20;
      const result = await memberships.teamSeats.list({ page: safePage, pageSize: safePageSize });
      const total = readTotalItems(result.pageInfo?.totalItems, result.items.length);
      return {
        items: result.items,
        total,
        page: result.pageInfo?.page ?? safePage,
        pageSize: result.pageInfo?.pageSize ?? safePageSize,
      };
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
      return memberships.teamSeats.policy.update({
        seatPolicy: command.seatPolicy,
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
      return groups.map((group) => ({
        id: String(group.id),
        name: group.name,
        ...(group.description === undefined ? {} : { description: group.description }),
        billingCycle: group.billingCycle ?? null,
        durationDays: String(group.durationDays ?? ''),
        packages: (group.packages ?? []).map(toTeamPackageOption),
      }));
    },

    async startCheckout(input) {
      const seats = validSeatCount(input.seats);
      const packageId = readPackageNumericId(input.packageId);
      if (input.action !== 'purchase' && input.action !== 'add_seats') {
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
