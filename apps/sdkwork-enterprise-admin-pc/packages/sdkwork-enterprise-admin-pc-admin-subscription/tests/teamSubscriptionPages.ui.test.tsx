import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { OrganizationMember, OrganizationMemberQuery, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { SdkworkTeamSubscriptionPort } from '@sdkwork/membership-pc-subscription/team';
import type {
  SdkworkCouponRedemptionService,
  SdkworkPointsRechargeService,
} from '@sdkwork/order-pc-recharge';
import type { EnterpriseAdminTeamSubscriptionService } from '../src/index.ts';
import { TeamSubscriptionPage } from '../src/pages/TeamSubscriptionPage.tsx';
import { TeamSeatsPage } from '../src/pages/TeamSeatsPage.tsx';

afterEach(cleanup);

const overview = {
  organizationId: 'org-1',
  organizationBindingStatus: 'bound' as const,
  hasSubscription: true,
  planId: 'plan-basic',
  planName: 'Team Basic',
  status: 'active',
  expiresAt: '2027-01-01T00:00:00Z',
  seatsPurchased: 5,
  seatsUsed: 2,
  seatsAvailable: 3,
  seatPolicy: 'strict' as const,
  autoAssignSeat: false,
  subscriptionVersion: '7',
  subscriptionStatus: 'active',
  subscriptionExpiresAt: '2099-01-01T00:00:00Z',
  serviceAvailability: 'available' as const,
  serviceUnavailableReason: null,
  utilization: 0.4,
  dataUpdatedAt: '2026-12-17T00:00:00Z',
  allocationBlocked: false,
  anomalyCode: null,
};

const emptyOverview = {
  organizationId: 'org-1',
  hasSubscription: false,
  seatsPurchased: 0,
  seatsUsed: 0,
  seatsAvailable: 0,
  seatPolicy: 'strict' as const,
  autoAssignSeat: false,
  subscriptionVersion: '0',
  subscriptionStatus: null,
  subscriptionExpiresAt: null,
  serviceAvailability: null,
  serviceUnavailableReason: null,
  utilization: null,
  dataUpdatedAt: null,
  allocationBlocked: false,
  anomalyCode: null,
};

const seats = [
  {
    assignmentId: 'assignment-1',
    userId: 'user-1',
    membershipId: 'm-1',
    seatNo: 1,
    assignedAt: '2026-12-01T00:00:00Z',
    state: 'active' as const,
    supportingSources: ['direct'] as const,
    supportingCount: 1,
    primarySource: 'direct' as const,
  },
];

const seatOverview = {
  organizationId: 'org-1',
  hasSubscription: true,
  managementScope: 'all_organization' as const,
  inScopeSeatsUsed: 2,
  organizationSeatsAvailable: 3,
  seatsPurchased: 5,
  seatsUsed: 2,
  subscriptionVersion: '7',
  subscriptionStatus: 'active',
  subscriptionExpiresAt: '2099-01-01T00:00:00Z',
  serviceAvailability: 'available' as const,
  serviceUnavailableReason: null,
  hasOrganizationPolicy: false,
  canManagePolicies: true,
  canExport: true,
  utilization: 0.4,
  dataUpdatedAt: '2026-12-17T00:00:00Z',
  allocationBlocked: false,
  anomalyCode: null,
};

const restrictedSeatOverview = {
  ...seatOverview,
  managementScope: 'departments' as const,
  inScopeSeatsUsed: 1,
  organizationSeatsAvailable: 2,
  hasOrganizationPolicy: true,
  canManagePolicies: false,
  canExport: false,
};

const FULL_CAPABILITIES = { read: true, manage: true, export: true, subscriptionRead: true };
const RESTRICTED_CAPABILITIES = { read: true, manage: true, export: false, subscriptionRead: false };
const EXPORT_ONLY_CAPABILITIES = { read: false, manage: false, export: true, subscriptionRead: false };

const departments = [
  { id: 'dept-1', name: 'Engineering', parentId: null, sortOrder: 1, memberCount: 2, updatedAt: '' },
  { id: 'dept-2', name: 'Design', parentId: null, sortOrder: 2, memberCount: 1, updatedAt: '' },
];

const policy = {
  policyId: 'policy-1',
  departmentId: 'dept-1',
  allocationType: 'auto' as const,
  state: 'active' as const,
  createdByUserId: 'user-1',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  allocatedCount: 2,
  unmetCount: 1,
};

const unmetCandidate = {
  policyId: 'policy-1',
  departmentId: 'dept-1',
  allocationType: 'auto' as const,
  userId: 'user-3',
  memberDepartmentId: 'dept-2',
  reason: 'capacity_exhausted' as const,
};

const blacklistEntry = {
  userId: 'user-4',
  reason: 'policy violation',
  state: 'active' as const,
  addedByUserId: 'user-1',
  addedAt: '2026-12-10T00:00:00Z',
};

const seatDetail = {
  userId: 'user-1',
  firstSource: 'dept_login' as const,
  supportingSources: ['direct', 'dept_login'] as ('direct' | 'dept_login')[],
  supportingCount: 2,
  primarySource: 'direct' as const,
  state: 'active' as const,
  currentAssignment: {
    ...seats[0],
    firstSource: 'dept_login' as const,
    supportingSources: ['direct', 'dept_login'] as ('direct' | 'dept_login')[],
    supportingCount: 2,
    memberName: 'Alice Scoped',
    memberUsername: 'alice',
    memberEmail: 'a***@example.com',
    memberPhone: '138****0000',
    memberOneId: 'one-alice',
  },
  assignments: [{
    assignmentId: 'assignment-1',
    seatNo: 1,
    state: 'active' as const,
    firstSource: 'dept_login' as const,
    assignedAt: '2026-12-01T00:00:00Z',
    assignedByUserId: 'admin-1',
    revokedAt: null,
    revokedReason: null,
  }],
  sourceClaims: [{
    claimId: 'claim-1',
    assignmentId: 'assignment-1',
    sourceType: 'direct' as const,
    policyId: null,
    departmentId: null,
    state: 'active' as const,
    createdAt: '2026-12-01T00:00:00Z',
    closedAt: null,
    closeReason: null,
  }],
  changeLog: [{
    id: 'change-1',
    action: 'seat.assign',
    outcome: 'success' as const,
    reason: null,
    userId: 'user-1',
    actorUserId: 'admin-1',
    actorType: 'user',
    actorRole: 'admin',
    actorScope: 'all_organization',
    batchId: 'batch-1',
    detail: {},
    createdAt: '2026-12-17T00:00:00Z',
  }],
};

const auditEntry = {
  id: 'audit-1',
  action: 'seat.assign',
  outcome: 'success' as const,
  reason: null,
  userId: 'user-1',
  actorUserId: 'admin-1',
  actorType: 'user',
  actorRole: 'admin',
  actorScope: 'all_organization',
  batchId: 'batch-1',
  detail: {},
  createdAt: '2026-12-17T00:00:00Z',
  subscriptionId: 'sub-1',
};

function sharedPackage(overrides: Record<string, unknown>) {
  return {
    packageGroupId: 'group-year',
    planId: 'plan-basic',
    planName: 'Team Basic',
    planRank: '1',
    recurrenceCycle: 'year',
    seatMin: '3',
    seatMax: '100',
    seatPointsAmount: '5000',
    recommended: true,
    sortWeight: '1',
    ...overrides,
  };
}

const annualPackage = sharedPackage({
  id: 'pkg-year',
  packageGroupId: 'group-year',
  name: 'Team Basic Annual',
  price: '99',
  originalPrice: '109',
  recurrenceCycle: 'year',
});

const monthlyPackage = sharedPackage({
  id: 'pkg-month',
  packageGroupId: 'group-month',
  name: 'Team Basic Monthly',
  price: '12',
  recurrenceCycle: 'month',
  seatPointsAmount: '500',
  sortWeight: '2',
});

const packageGroups = [
  {
    id: 'group-year',
    name: 'Continuous annual',
    description: '9.7折',
    billingCycle: 'year',
    durationDays: '365',
    packages: [annualPackage],
  },
  {
    id: 'group-month',
    name: 'Continuous monthly',
    description: '9.9折',
    billingCycle: 'month',
    durationDays: '30',
    packages: [monthlyPackage],
  },
];

function createPort(overrides: Record<string, unknown> = {}): SdkworkTeamSubscriptionPort {
  return {
    getOverview: vi.fn(async () => emptyOverview),
    listSeatAssignments: vi.fn(async () => []),
    listRosterPage: vi.fn(async () => ({ hasMore: false, items: [], page: 1, pageSize: 200, total: 0 })),
    listOwnMemberships: vi.fn(async () => [
      { organizationId: 'org-1', isPrimary: true, role: 'admin' as const, status: 'active' },
    ]),
    listPackages: vi.fn(async () => [annualPackage, monthlyPackage]),
    listPackageGroups: vi.fn(async () => packageGroups),
    loadOrganizationName: vi.fn(async () => 'Acme'),
    assignSeat: vi.fn(async (userId: string) => ({ userId, seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' })),
    revokeSeat: vi.fn(async () => undefined),
    updateSeatPolicy: vi.fn(async (input: { seatPolicy: 'strict' | 'flex_overflow'; autoAssignSeat: boolean }) => ({
      ...overview,
      ...input,
    })),
    reconcileSeats: vi.fn(async () => ({ revokedCount: 0, seatsUsed: 2, seatsPurchased: 5 })),
    allocateSeats: vi.fn(async () => []),
    bindOrganization: vi.fn(async () => overview),
    startCheckout: vi.fn(async () => ({
      status: 'pending' as const,
      orderId: 'order-1',
      qrCode: 'weixin://pay/1',
      amountCny: 297,
    })),
    getCheckoutStatus: vi.fn(async (orderId: string) => ({ status: 'completed' as const, orderId })),
    switchOrganization: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as SdkworkTeamSubscriptionPort;
}

function createService(overrides: Record<string, unknown> = {}) {
  return {
    getSubscription: vi.fn(async () => overview),
    getSeatOverview: vi.fn(async () => seatOverview),
    listSeats: vi.fn(async () => ({ items: seats, total: seats.length, page: 1, pageSize: 20, hasMore: false })),
    getSeatDetail: vi.fn(async () => seatDetail),
    listSeatAudit: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20, hasMore: false })),
    bulkReleaseSeats: vi.fn(async (input: { userIds: readonly string[]; idempotencyKey: string }) => ({
      batchId: 'batch-1',
      items: input.userIds.map((userId) => ({ userId, status: 'success' as const, reason: null })),
      successCount: input.userIds.length,
      skippedCount: 0,
      failedCount: 0,
      seatsUsed: 1,
      seatsPurchased: 5,
    })),
    assignSeat: vi.fn(async (userId: string) => ({ userId, seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' })),
    revokeSeat: vi.fn(async () => undefined),
    updateSeatPolicy: vi.fn(async (command: { seatPolicy: 'strict' | 'flex_overflow'; autoAssignSeat: boolean }) => ({
      ...overview,
      ...command,
    })),
    reconcileSeats: vi.fn(async () => ({ revokedCount: 0, seatsUsed: 2, seatsPurchased: 5 })),
    allocateSeats: vi.fn(async () => [{ userId: 'user-2', seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' }]),
    triggerSeatLogin: vi.fn(async (userId: string) => ({ userId, seatNo: 4, assignedAt: '2026-12-17T00:00:00Z' })),
    listSeatPolicies: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    createSeatPolicy: vi.fn(async (departmentId: string, allocationType: 'auto' | 'login') => ({
      ...policy,
      policyId: 'policy-2',
      departmentId,
      allocationType,
      allocatedCount: 0,
      unmetCount: 0,
    })),
    updateSeatPolicyAllocation: vi.fn(async (policyId: string, allocationType: 'auto' | 'login') => ({
      ...policy,
      policyId,
      allocationType,
    })),
    deleteSeatPolicy: vi.fn(async (policyId: string) => ({
      policyId,
      releasedCount: 1,
      retainedCount: 0,
      convertedToDirectCount: 0,
      seatsUsed: 2,
      seatsPurchased: 5,
    })),
    listUnmetSeatCandidates: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    listSeatBlacklist: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    addSeatBlacklist: vi.fn(async (userId: string, reason?: string) => ({
      ...blacklistEntry,
      userId,
      reason: reason ?? null,
    })),
    removeSeatBlacklist: vi.fn(async () => undefined),
    exportSeats: vi.fn(async () => ({
      fileName: 'team-seats.csv',
      csv: 'name,user\nAlice,user-1\nBob,user-2\n',
      rowCount: 2,
      truncated: false,
    })),
    shrinkSeats: vi.fn(async (input: { targetSeats: string }) => ({
      status: 'refund_obligation_pending' as const,
      subscriptionId: 'sub-1',
      previousSeats: '5',
      occupiedSeats: '2',
      floorSeats: '2',
      targetSeats: input.targetSeats,
      subscriptionVersionAfter: '8',
      membershipShrinkId: 'shrink-1',
      membershipReceipt: {
        subscriptionId: 'sub-1',
        previousSeats: '5',
        occupiedSeats: '2',
        floorSeats: '2',
        targetSeats: input.targetSeats,
        version: '8',
        acceptedAt: '2026-12-18T00:00:00Z',
        replayed: false,
        noOp: false,
        creditCapPostingId: null,
        shrinkId: 'shrink-1',
        handlingRef: null,
        futurePeriods: [],
      },
      refundQuote: {
        currencyCode: 'CNY',
        paidAmountMinor: '9900',
        priorRefundsMinor: '0',
        refundableBeforeMinor: '9900',
        previousSeats: '5',
        targetSeats: input.targetSeats,
        removedSeats: '2',
        periodStartsAt: '2026-12-01T00:00:00Z',
        periodEndsAt: '2027-01-01T00:00:00Z',
        periodMicros: '2678400000000',
        remainingMicros: '1200000000000',
        policyVersion: 'seat-shrink-multiperiod-v2',
        quotedRefundMinor: '1776',
        lines: [{
          periodId: 'period-1',
          periodKind: 'current' as const,
          periodStartsAt: '2026-12-01T00:00:00Z',
          periodEndsAt: '2027-01-01T00:00:00Z',
          sourceOrderId: 'order-1',
          sourceOrderItemId: null,
          sourceAction: 'purchase' as const,
          seatsBasis: '5',
          paidAmountMinor: '9900',
          priorRefundsMinor: '0',
          refundableBeforeMinor: '9900',
          removedSeatsApplied: '2',
          coverageStartsAt: '2026-12-01T00:00:00Z',
          coverageEndsAt: '2027-01-01T00:00:00Z',
          coverageMicros: '2678400000000',
          remainingMicros: '1200000000000',
          quotedRefundMinor: '1776',
          currencyCode: 'CNY',
          paymentAttemptId: 'attempt-1',
          paymentMethod: 'WECHAT',
          providerCode: 'wechat',
          capturedAmountMinor: '9900',
          capturedCurrencyCode: 'CNY',
          policyVersion: 'seat-shrink-multiperiod-v2',
        }],
      },
      refundObligationId: 'obligation-1',
      refundStatus: 'pending_psp',
      replayed: false,
      noOp: false,
      refundObligationIds: ['obligation-1'],
    })),
    listTeamPackages: vi.fn(async () => []),
    listTeamPackageGroups: vi.fn(async () => []),
    startCheckout: vi.fn(async () => ({ status: 'pending' as const, orderId: 'order-1', qrCode: 'weixin://pay/1' })),
    getCheckoutStatus: vi.fn(async (orderId: string) => ({ status: 'completed' as const, orderId })),
    ...overrides,
  } as unknown as EnterpriseAdminTeamSubscriptionService;
}

function member(id: string, name: string): OrganizationMember {
  return {
    id,
    name,
    username: id,
    email: `${id}@example.com`,
    phone: '',
    status: 'active',
    departmentIds: [],
    primaryDepartmentId: null,
    positions: [],
    roles: [],
    employeeNo: '',
    lastActiveAt: '',
    updatedAt: '',
  };
}

function createOrganizationPort(
  items: readonly OrganizationMember[],
  departmentItems: readonly Record<string, unknown>[] = departments,
): OrganizationPort {
  return {
    listMembers: vi.fn(async () => ({ items, total: items.length, page: 1, pageSize: 200 })),
    listDepartments: vi.fn(async () => departmentItems),
  } as unknown as OrganizationPort;
}

function openSeatTab(name: string | RegExp): void {
  fireEvent.click(screen.getByRole('tab', { name }));
}

function openBlacklistView(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Member blacklist' }));
}

function moreAction(name: string | RegExp): HTMLElement {
  const trigger = screen.getByRole('button', { name: 'More actions' });
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  return screen.getByRole('menuitem', { name });
}

function closeMoreActions(): void {
  const trigger = screen.queryByRole('button', { name: 'More actions' });
  if (trigger !== null && trigger.getAttribute('aria-expanded') === 'true') fireEvent.click(trigger);
}

describe('TeamSubscriptionPage (shared Cloud Router team design)', () => {
  it('renders the membership billing-cycle groups and plan cards without the shared organization header', async () => {
    const port = createPort();
    const { container } = render(<TeamSubscriptionPage port={port} locale="en-US" />);

    expect((await screen.findAllByText('Continuous annual')).length).toBeGreaterThan(0);
    expect(screen.getByText('Continuous monthly')).toBeTruthy();
    expect(screen.getByText('Team Basic')).toBeTruthy();
    expect(screen.getByText('¥99')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Subscribe 3 seats' })).toBeTruthy();
    // The console page owns its heading; the shared "所属组织 … 重试" strip is omitted.
    expect(screen.getByRole('heading', { name: 'Subscription management' })).toBeTruthy();
    expect(container.querySelector('[data-team-plan-header]')).toBeNull();
    // The page grows with its content and scrolls with the console content pane.
    expect(container.querySelector('.ea-fill-page')).toBeNull();
    expect(container.querySelector('.ea-subscription-page')).toBeTruthy();
    // Plan cards are laid out by the four-column team grid on one row.
    const grid = container.querySelector<HTMLElement>('[data-team-plan-grid]');
    expect(grid).toBeTruthy();
    expect(grid?.className).toContain('md:grid-cols-4');
    // A dedicated class (defined with higher specificity in the console CSS)
    // keeps four columns even when Tailwind emits `.grid-cols-1` last.
    expect(grid?.className).toContain('sdkwork-team-plan-grid');
    // Columns follow the actual plan count (1..4); a fifth plan wraps.
    expect(grid?.style.getPropertyValue('--sdkwork-team-plan-columns')).toBe('1');
    expect(port.listPackages).toHaveBeenCalled();
    expect(port.listPackageGroups).toHaveBeenCalled();
  });

  it('buys the package of the selected billing cycle with one known organization and no organization picker', async () => {
    const port = createPort();
    render(<TeamSubscriptionPage port={port} locale="en-US" />);
    await screen.findAllByText('Continuous annual');

    fireEvent.click(screen.getByText('Continuous monthly'));
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe 3 seats' }));

    await waitFor(() => expect(port.startCheckout).toHaveBeenCalledWith({
      action: 'purchase',
      packageId: 'pkg-month',
      seats: 3,
    }));
    expect(port.listOwnMemberships).toHaveBeenCalled();
    expect(screen.queryByText('Confirm billing organization')).toBeNull();
    expect(await screen.findByText('Pay for the Token Plan enterprise subscription')).toBeTruthy();
    // The purchase is the shared order Modal, not the console's old Drawer.
    await waitFor(() => expect(document.querySelector('.sdkwork-order-checkout-dialog')).toBeTruthy());
    expect(document.querySelector('.ea-drawer')).toBeNull();
  });

  it('renews an active subscription at its current seat count', async () => {
    const port = createPort({ getOverview: vi.fn(async () => overview) });
    render(<TeamSubscriptionPage port={port} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Renew / upgrade' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Renew 5 seats' }));

    await waitFor(() => expect(port.startCheckout).toHaveBeenCalledWith({
      action: 'renew',
      packageId: 'pkg-year',
      seats: 5,
    }));
  });

  it('shows the points balance and opens the shared points-recharge and coupon Modals', async () => {
    const pointsRecharge = {
      listPackages: vi.fn(async () => [
        {
          id: 'points-pkg-1',
          priceAmount: 10,
          currencyCode: 'CNY',
          bonusPoints: 0,
          grantAmount: 1000,
          points: 1_000_000_000,
        },
      ]),
      createOrder: vi.fn(),
      getOrderStatus: vi.fn(),
      readSettings: vi.fn(async () => null),
    } as unknown as SdkworkPointsRechargeService;
    const couponRedemption = {
      redeem: vi.fn(async () => ({
        benefitKind: 'points_credit' as const,
        grantPoints: 50,
        orderId: 'coupon-order-1',
        replayed: false,
        status: 'completed' as const,
      })),
    } as unknown as SdkworkCouponRedemptionService;
    const readPointsBalance = vi.fn(async () => 120);
    render(
      <TeamSubscriptionPage
        couponRedemptionService={couponRedemption}
        locale="en-US"
        pointsRechargeService={pointsRecharge}
        port={createPort()}
        readPointsBalance={readPointsBalance}
      />,
    );

    expect(await screen.findByText('120')).toBeTruthy();
    expect(screen.getByText('Points balance')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Top up points' }));
    await waitFor(() => expect(pointsRecharge.listPackages).toHaveBeenCalled());
    expect(await screen.findByText('Top up membership points')).toBeTruthy();
    expect(document.querySelector('.sdkwork-points-recharge-dialog')).toBeTruthy();
    expect(document.querySelector('.ea-drawer')).toBeNull();
    fireEvent.click(within(document.querySelector<HTMLElement>('.sdkwork-points-recharge-dialog')!).getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Redeem coupon' }));
    const couponDialog = await waitFor(() => {
      const dialog = document.querySelector<HTMLElement>('.sdkwork-coupon-redemption');
      expect(dialog).toBeTruthy();
      return dialog!;
    });
    expect(within(couponDialog).getByPlaceholderText('Enter the redemption code')).toBeTruthy();
    fireEvent.change(within(couponDialog).getByLabelText('Redemption code'), { target: { value: 'GIFT-2026' } });
    fireEvent.click(within(couponDialog).getByRole('button', { name: 'Redeem now' }));

    await waitFor(() => expect(couponRedemption.redeem).toHaveBeenCalled());
    expect(vi.mocked(couponRedemption.redeem)).toHaveBeenCalled();
    expect(vi.mocked(couponRedemption.redeem).mock.calls[0]?.[0]).toBe('GIFT-2026');
    expect(await within(couponDialog).findByText('Membership points credited')).toBeTruthy();
    await waitFor(() => expect(readPointsBalance.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('refreshes the team subscription after a coupon activates one', async () => {
    const port = createPort({ getOverview: vi.fn(async () => overview) });
    const couponRedemption = {
      redeem: vi.fn(async () => ({
        benefitKind: 'subscription' as const,
        dailyQuota: 100,
        durationDays: 30,
        expiresAt: '2027-02-01T00:00:00Z',
        orderId: 'coupon-order-2',
        packageId: 'points-pkg-1',
        period: 'month' as const,
        productId: 'product-1',
        replayed: false,
        skuId: 'sku-1',
        startsAt: '2027-01-01T00:00:00Z',
        status: 'completed' as const,
        subscriptionId: 'sub-1',
        totalQuota: 3000,
      })),
    } as unknown as SdkworkCouponRedemptionService;
    render(
      <TeamSubscriptionPage
        couponRedemptionService={couponRedemption}
        locale="en-US"
        port={port}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Redeem coupon' }));
    const dialog = await waitFor(() => {
      const node = document.querySelector<HTMLElement>('.sdkwork-coupon-redemption');
      expect(node).toBeTruthy();
      return node!;
    });
    fireEvent.change(within(dialog).getByLabelText('Redemption code'), { target: { value: 'TEAM-30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Redeem now' }));

    await waitFor(() => expect(vi.mocked(port.getOverview).mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(await within(dialog).findByText('Subscription activated')).toBeTruthy();
  });

  it('shows no seat directory, policy or roster reads for restricted subscription capabilities', async () => {
    const port = createPort();
    const view = render(
      <TeamSubscriptionPage
        locale="en-US"
        port={port}
        seatCapabilities={{ read: false, manage: false, export: false, subscriptionRead: true }}
      />,
    );

    expect(await screen.findByText('Team Basic')).toBeTruthy();
    expect(view.container.querySelector('[data-team-seat-directory]')).toBeNull();
    expect(view.container.querySelector('[data-team-seat-policy]')).toBeNull();
    expect(port.listSeatAssignments).not.toHaveBeenCalled();
    expect(port.listRosterPage).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Reconcile seats' })).toBeNull();
  });

  it('keeps a manage-only subscription session usable without attempting seat roster reads', async () => {
    const port = createPort({
      getOverview: vi.fn(async () => overview),
      listSeatAssignments: vi.fn(async () => { throw new Error('seat read permission is required'); }),
      listRosterPage: vi.fn(async () => { throw new Error('seat read permission is required'); }),
    });
    render(
      <TeamSubscriptionPage
        locale="en-US"
        port={port}
        seatCapabilities={{ read: false, manage: true, export: false, subscriptionRead: true }}
      />,
    );

    expect(await screen.findByRole('button', { name: 'Renew / upgrade' })).toBeTruthy();
    expect(port.listSeatAssignments).not.toHaveBeenCalled();
    expect(port.listRosterPage).not.toHaveBeenCalled();
  });

  it('expands an active subscription by adding seats for the current plan', async () => {
    const port = createPort({
      getOverview: vi.fn(async () => overview),
    });
    render(<TeamSubscriptionPage port={port} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Buy more seats' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add 5 seats' }));
    await waitFor(() => expect(port.startCheckout).toHaveBeenCalledWith({
      action: 'add_seats',
      packageId: 'pkg-year',
      seats: 5,
    }));
  });
});

describe('TeamSeatsPage', () => {
  it('keeps a manage-only session on the honest read-required policy without seat reads', async () => {
    const service = createService();
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={{ read: false, manage: true, export: false, subscriptionRead: false }}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(screen.getByText(
      'This account cannot view enterprise seats. Ask an administrator for seat read permission.',
    )).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reconcile seats' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Assign seat' })).toBeNull();
    expect(service.getSeatOverview).not.toHaveBeenCalled();
    expect(service.listSeats).not.toHaveBeenCalled();
  });

  it('lists seats with source/state and assigns, releases, reconciles, allocates and saves a strict policy', async () => {
    const service = createService();
    const organizationPort = createOrganizationPort([
      member('user-1', 'Alice'),
      member('user-2', 'Bob'),
    ]);
    const onOpenSubscription = vi.fn();
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={organizationPort}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={onOpenSubscription}
      />,
    );

    expect(await screen.findByText('Alice')).toBeTruthy();
    expect(screen.getByText('Seat #1')).toBeTruthy();
    expect(screen.getAllByText('Direct assignment').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    expect(await screen.findByText('Bob')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Assign seat' }).at(-1)!);
    await waitFor(() => expect(service.assignSeat).toHaveBeenCalledWith('user-2'));
    await waitFor(() => expect(
      screen.getByRole('button', { name: 'More actions' }).hasAttribute('disabled'),
    ).toBe(false));

    fireEvent.click(moreAction('Reconcile seats'));
    await waitFor(() => expect(service.reconcileSeats).toHaveBeenCalled());
    await waitFor(() => expect(
      screen.getByRole('button', { name: 'More actions' }).hasAttribute('disabled'),
    ).toBe(false));

    fireEvent.click(moreAction('Allocate free seats'));
    await waitFor(() => expect(service.allocateSeats).toHaveBeenCalled());
    await waitFor(() => expect(
      screen.getByRole('button', { name: 'More actions' }).hasAttribute('disabled'),
    ).toBe(false));

    // The legacy flex control is gone; the only writable policy is strict.
    openSeatTab('Department policies');
    expect(screen.queryByRole('option', { name: /Flexible over-assignment/ })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Auto-assign free seats' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save seat policy' }));
    await waitFor(() => expect(service.updateSeatPolicy).toHaveBeenCalledWith({
      seatPolicy: 'strict',
      autoAssignSeat: true,
    }));
    await waitFor(() => expect(
      screen.getByRole('button', { name: 'More actions' }).hasAttribute('disabled'),
    ).toBe(false));

    openSeatTab('Assigned members');
    fireEvent.click(screen.getByRole('button', { name: 'Release' }));
    expect(await screen.findByText('Release this seat?')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirm' }).at(-1)!);
    await waitFor(() => expect(service.revokeSeat).toHaveBeenCalledWith('user-1'));
  });

  it('shows each seat usage points and renders the seat consumption detail', async () => {
    const service = createService();
    const fetchSeatSummaries = vi.fn(async ({ membershipSeatAssignmentIds }: { membershipSeatAssignmentIds: readonly string[] }) => (
      membershipSeatAssignmentIds.map((seatId) => ({ seatId, points: '42.5', requestCount: '3' }))
    ));
    const renderSeatConsumption = vi.fn((seat, displayName) => (
      <div data-testid="seat-consumption-slot">{displayName} · {seat.assignmentId}</div>
    ));
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
        seatUsageReader={{ fetchSeatSummaries }}
        renderSeatConsumption={renderSeatConsumption}
      />,
    );

    expect(await screen.findByText('42.5')).toBeTruthy();
    expect(screen.getByText('Points used')).toBeTruthy();
    expect(screen.getByText('3 request(s)')).toBeTruthy();
    expect(fetchSeatSummaries).toHaveBeenCalledTimes(1);
    expect(fetchSeatSummaries).toHaveBeenCalledWith({ membershipSeatAssignmentIds: ['assignment-1'] });

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(await screen.findByTestId('seat-consumption-slot')).toBeTruthy();
    expect(screen.getByTestId('seat-consumption-slot').textContent).toContain('Alice');
    expect(renderSeatConsumption).toHaveBeenCalledWith(
      expect.objectContaining({ assignmentId: 'assignment-1', userId: 'user-1' }),
      'Alice',
    );
  });

  it('hydrates a multi-row seat page with exactly one batched summary request', async () => {
    const manySeats = Array.from({ length: 12 }, (_, index) => ({
      ...seats[0]!,
      assignmentId: `assignment-${index + 1}`,
      userId: `user-${index + 1}`,
      membershipId: `m-${index + 1}`,
      seatNo: index + 1,
    }));
    const service = createService({
      listSeats: vi.fn(async () => ({
        items: manySeats,
        total: manySeats.length,
        page: 1,
        pageSize: 20,
        hasMore: false,
      })),
    });
    const fetchSeatSummaries = vi.fn(async ({ membershipSeatAssignmentIds }: { membershipSeatAssignmentIds: readonly string[] }) => (
      membershipSeatAssignmentIds.map((seatId, index) => ({
        seatId,
        points: String(index + 1),
        requestCount: String(index + 1),
      }))
    ));
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort(
          manySeats.map((seat) => member(seat.userId, `User ${seat.seatNo}`)),
        )}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
        seatUsageReader={{ fetchSeatSummaries }}
      />,
    );

    expect(await screen.findByText('12')).toBeTruthy();
    expect(fetchSeatSummaries).toHaveBeenCalledTimes(1);
    expect(fetchSeatSummaries).toHaveBeenCalledWith({
      membershipSeatAssignmentIds: manySeats.map((seat) => seat.assignmentId),
    });
  });

  it('marks usage unavailable when the batched usage lookup fails without per-row retries', async () => {
    const service = createService();
    const fetchSeatSummaries = vi.fn(async () => { throw new Error('network'); });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
        seatUsageReader={{ fetchSeatSummaries }}
      />,
    );

    expect(await screen.findByText('Usage unavailable')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(fetchSeatSummaries).toHaveBeenCalledTimes(1);
  });

  it('never sends an empty seat selector when a membership row lacks its assignment id', async () => {
    const fetchSeatSummaries = vi.fn(async ({ membershipSeatAssignmentIds }: { membershipSeatAssignmentIds: readonly string[] }) => (
      membershipSeatAssignmentIds.map((seatId) => ({ seatId, points: '9', requestCount: '1' }))
    ));
    const service = createService({
      listSeats: vi.fn(async () => ({
        items: [{ ...seats[0]!, assignmentId: '' }],
        total: 1,
        page: 1,
        pageSize: 20,
        hasMore: false,
      })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
        seatUsageReader={{ fetchSeatSummaries }}
      />,
    );

    expect(await screen.findByText('Usage unavailable')).toBeTruthy();
    expect(fetchSeatSummaries).not.toHaveBeenCalled();
  });

  it('warns about a legacy flex read value and normalizes the save to strict', async () => {
    const service = createService({
      getSubscription: vi.fn(async () => ({ ...overview, seatPolicy: 'flex_overflow' as const })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText(/legacy flexible over-assignment policy/)).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Flexible over-assignment/ })).toBeNull();
    openSeatTab('Department policies');
    fireEvent.click(screen.getByRole('button', { name: 'Save seat policy' }));
    await waitFor(() => expect(service.updateSeatPolicy).toHaveBeenCalledWith({
      seatPolicy: 'strict',
      autoAssignSeat: false,
    }));
  });

  it('lets a restricted manager assign, trigger login and manage the scoped blacklist when active and service-available', async () => {
    const service = createService({
      getSeatOverview: vi.fn(async () => restrictedSeatOverview),
      listSeatBlacklist: vi.fn(async () => ({ items: [blacklistEntry], total: 1, page: 1, pageSize: 100, hasMore: false })),
    });
    const organizationPort = createOrganizationPort([
      member('user-1', 'Alice'),
      member('user-9', 'Outside'),
    ]);
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={organizationPort}
        capabilities={RESTRICTED_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByText('In your scope: 1 assigned, 2 available organization-wide')).toBeTruthy();
    const balances = screen.getByLabelText('Seat usage and remaining balance');
    expect(within(balances).getByText('Assigned in your scope').nextElementSibling?.textContent).toBe('1');
    expect(within(balances).getByText('Organization-wide seats available').nextElementSibling?.textContent).toBe('2');
    expect(within(balances).queryByText('Seats purchased')).toBeNull();
    const progress = screen.getByRole('progressbar', { name: 'Utilization' });
    expect(progress.getAttribute('aria-valuenow')).toBe('2');
    expect(progress.getAttribute('aria-valuemax')).toBe('5');
    expect(progress.getAttribute('aria-valuetext')).toBe('2 / 5');
    expect((progress.querySelector('span') as HTMLElement).style.width).toBe('40%');
    expect(screen.getByText('An organization-wide seat policy exists and affects this roster. Its details are not visible in your management scope.')).toBeTruthy();
    expect(screen.getByText('Department policies and unmet candidates are available only to full-organization seat administrators. The member blacklist is scoped to your management scope.')).toBeTruthy();
    expect(service.getSubscription).not.toHaveBeenCalled();
    expect(service.listSeatPolicies).not.toHaveBeenCalled();
    expect(service.listUnmetSeatCandidates).not.toHaveBeenCalled();
    expect(service.listSeatBlacklist).not.toHaveBeenCalled();
    expect(service.listSeatAudit).not.toHaveBeenCalled();
    expect(organizationPort.listMembers).not.toHaveBeenCalled();
    expect(organizationPort.listDepartments).not.toHaveBeenCalled();
    expect(screen.queryByText('Department seat policies')).toBeNull();
    expect(screen.queryByText('Seat change log')).toBeNull();

    // The scoped overview supplies status, expiry and service availability to
    // restricted readers, so in-scope occupancy actions are usable again.
    expect(screen.getByText('Service availability')).toBeTruthy();
    expect(screen.getByText('Available')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reconcile seats' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Allocate free seats' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Shrink seats' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(false);
    expect(moreAction('Record login allocation').hasAttribute('disabled')).toBe(false);
    closeMoreActions();

    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign seat' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Enter a member user ID.');
    fireEvent.change(within(dialog).getByPlaceholderText('Member user ID'), { target: { value: 'user-2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign seat' }));
    await waitFor(() => expect(service.assignSeat).toHaveBeenCalledWith('user-2'));

    await waitFor(() => expect(
      moreAction('Record login allocation').hasAttribute('disabled'),
    ).toBe(false));
    fireEvent.click(moreAction('Record login allocation'));
    const loginDialog = await screen.findByRole('dialog');
    fireEvent.change(within(loginDialog).getByPlaceholderText('Member user ID'), { target: { value: 'user-2' } });
    fireEvent.click(within(loginDialog).getByRole('button', { name: 'Record login allocation' }));
    await waitFor(() => expect(service.triggerSeatLogin).toHaveBeenCalledWith('user-2'));

    // The scoped blacklist API permits restricted managers to manage their scope.
    openBlacklistView();
    await waitFor(() => expect(service.listSeatBlacklist).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Reason: policy violation')).toBeTruthy();
    await waitFor(() => expect(
      screen.getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled'),
    ).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Add to blacklist' }));
    const addDialog = await screen.findByRole('dialog');
    fireEvent.change(within(addDialog).getByPlaceholderText('Member user ID'), { target: { value: 'user-9' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Add to blacklist' }));
    await waitFor(() => expect(service.addSeatBlacklist).toHaveBeenCalledWith('user-9', ''));
  });

  it('disables restricted seat actions with a visible reason when service availability is unavailable', async () => {
    const unavailableOverview = {
      ...restrictedSeatOverview,
      serviceAvailability: 'unavailable' as const,
      serviceUnavailableReason: 'no_usable_token_bank_credits',
    };
    const service = createService({
      getSeatOverview: vi.fn(async () => unavailableOverview),
      listSeatBlacklist: vi.fn(async () => ({ items: [blacklistEntry], total: 1, page: 1, pageSize: 100, hasMore: false })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={RESTRICTED_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByText('Unavailable')).toBeTruthy();
    expect(screen.getByText('Reason: no_usable_token_bank_credits')).toBeTruthy();
    expect(screen.getByText('Active-only seat actions are disabled while service availability is unavailable, unknown or not reported. Eligible releases, member blacklist management and seat-policy configuration remain available.')).toBeTruthy();
    expect(screen.getByText('The owning service reports no usable Credits or BYOK policy, so active-only seat actions are disabled.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    expect(moreAction('Record login allocation').hasAttribute('disabled')).toBe(true);
    closeMoreActions();
    openBlacklistView();
    expect(screen.getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Add to blacklist' }));
    const addDialog = await screen.findByRole('dialog', { name: 'Add member to blacklist' });
    fireEvent.change(within(addDialog).getByLabelText('Member user ID'), { target: { value: 'user-9' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Add to blacklist' }));
    await waitFor(() => expect(service.addSeatBlacklist).toHaveBeenCalledWith('user-9', ''));
    expect(service.assignSeat).not.toHaveBeenCalled();
  });

  it('keeps restricted seat actions fail-closed when service availability is unknown or null', async () => {
    for (const availability of ['unknown', null] as const) {
      cleanup();
      const overviewOverride = {
        ...restrictedSeatOverview,
        serviceAvailability: availability,
        serviceUnavailableReason: availability === 'unknown' ? 'account_service_availability_unavailable' : null,
      };
      const service = createService({
        getSeatOverview: vi.fn(async () => overviewOverride),
        listSeatBlacklist: vi.fn(async () => ({ items: [blacklistEntry], total: 1, page: 1, pageSize: 100, hasMore: false })),
      });
      render(
        <TeamSeatsPage
          service={service}
          organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
          capabilities={RESTRICTED_CAPABILITIES}
          locale="en-US"
          onOpenSubscription={vi.fn()}
        />,
      );
      expect(await screen.findByText('Seat #1')).toBeTruthy();
      expect(screen.getByText('Service availability is unknown, so active-only seat actions are disabled until the owning service reports a usable state.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
      expect(moreAction('Record login allocation').hasAttribute('disabled')).toBe(true);
      closeMoreActions();
      openBlacklistView();
      expect(screen.getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled')).toBe(false);
    }
  });

  it('disables restricted seat actions when the active subscription term has expired', async () => {
    const expiredOverview = {
      ...restrictedSeatOverview,
      subscriptionExpiresAt: '2020-01-01T00:00:00Z',
    };
    render(
      <TeamSeatsPage
        service={createService({ getSeatOverview: vi.fn(async () => expiredOverview) })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={RESTRICTED_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByText('The subscription has expired, so active-only seat actions are disabled.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    expect(moreAction('Record login allocation').hasAttribute('disabled')).toBe(true);
    closeMoreActions();
    openBlacklistView();
    expect(screen.getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled')).toBe(false);
  });

  it('keeps policy configuration available while service availability blocks new occupancy', async () => {
    const unavailableSeatOverview = {
      ...seatOverview,
      serviceAvailability: 'unavailable' as const,
      serviceUnavailableReason: 'no_usable_token_bank_credits',
    };
    const service = createService({
      getSeatOverview: vi.fn(async () => unavailableSeatOverview),
      listSeatPolicies: vi.fn(async () => ({ items: [policy], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    openSeatTab('Department policies');
    expect(await screen.findByText('Department seat policies')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create policy' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Change allocation' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Save seat policy' }).hasAttribute('disabled')).toBe(false);
  });

  it('loads department policies one server page at a time instead of walking every page', async () => {
    const secondPolicy = { ...policy, policyId: 'policy-2', departmentId: 'dept-2' };
    const listSeatPolicies = vi.fn(async (page: number, pageSize: number) => (
      page === 1
        ? { items: [policy], total: 250, page: 1, pageSize, hasMore: true }
        : { items: [secondPolicy], total: 250, page, pageSize, hasMore: page < 3 }
    ));
    const service = createService({ listSeatPolicies });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByRole('tab', { name: 'Department policies' });
    expect(listSeatPolicies).not.toHaveBeenCalled();
    openSeatTab('Department policies');
    expect(await screen.findByText('Department seat policies')).toBeTruthy();
    await waitFor(() => expect(listSeatPolicies).toHaveBeenCalledWith(1, 100));
    const policiesRegion = screen.getByRole('region', { name: 'Department seat policies' });
    expect(within(policiesRegion).getByText('Page 1 of 3')).toBeTruthy();
    fireEvent.click(within(policiesRegion).getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listSeatPolicies).toHaveBeenCalledWith(2, 100));
    await waitFor(() => expect(within(policiesRegion).getByText('Page 2 of 3')).toBeTruthy());
    expect(listSeatPolicies).toHaveBeenCalledTimes(2);
  });

  it('adds a department policy with validation and changes its allocation type', async () => {
    const service = createService({
      listSeatPolicies: vi.fn(async () => ({ items: [policy], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByRole('tab', { name: 'Department policies' });
    openSeatTab('Department policies');
    await screen.findByText('Department seat policies');
    fireEvent.click(screen.getByRole('button', { name: 'Create policy' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Choose a department for the policy.');

    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'dept-2' } });
    fireEvent.change(screen.getByLabelText('Allocation'), { target: { value: 'login' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create policy' }));
    await waitFor(() => expect(service.createSeatPolicy).toHaveBeenCalledWith('dept-2', 'login'));
    expect((await screen.findAllByText('Engineering')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Change allocation' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Allocation'), { target: { value: 'auto' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(service.updateSeatPolicyAllocation).toHaveBeenCalledWith('policy-1', 'auto'));
  });

  it('clears the unmet policy filter when the selected policy stops being automatic', async () => {
    let policyType: 'auto' | 'login' = 'auto';
    const listSeatPolicies = vi.fn(async () => ({
      items: [{ ...policy, allocationType: policyType }],
      total: 1,
      page: 1,
      pageSize: 100,
    }));
    const listUnmetSeatCandidates = vi.fn(async () => ({
      items: policyType === 'auto' ? [unmetCandidate] : [],
      total: policyType === 'auto' ? 1 : 0,
      page: 1,
      pageSize: 100,
    }));
    const updateSeatPolicyAllocation = vi.fn(async () => {
      policyType = 'login';
      return { ...policy, allocationType: 'login' as const };
    });
    const service = createService({
      listSeatPolicies,
      listUnmetSeatCandidates,
      updateSeatPolicyAllocation,
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByRole('tab', { name: 'Department policies' });
    openSeatTab('Department policies');
    await screen.findByText('Department seat policies');
    const filter = screen.getByLabelText('Policy') as HTMLSelectElement;
    await waitFor(() => expect(within(filter).getByRole('option', { name: 'Engineering' })).toBeTruthy());
    fireEvent.change(filter, { target: { value: 'policy-1' } });
    expect(filter.value).toBe('policy-1');
    expect(screen.getByText('1 candidate(s)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change allocation' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(updateSeatPolicyAllocation).toHaveBeenCalledWith('policy-1', 'login'));
    await waitFor(() => expect((screen.getByLabelText('Policy') as HTMLSelectElement).value).toBe(''));
  });

  it('requires an explicit release-or-keep disposition before deleting a policy', async () => {
    const service = createService({
      listSeatPolicies: vi.fn(async () => ({ items: [policy], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByRole('tab', { name: 'Department policies' });
    openSeatTab('Department policies');
    await screen.findByText('Department seat policies');
    fireEvent.click(screen.getByRole('button', { name: 'Delete policy' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Choose whether to release or keep assigned members.');
    expect(service.deleteSeatPolicy).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Keep its assigned members/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(service.deleteSeatPolicy).toHaveBeenCalledWith('policy-1', 'keep'));
  });

  it('lists unmet candidates and the blacklist, and validates blacklist mutations', async () => {
    const service = createService({
      listSeatPolicies: vi.fn(async () => ({ items: [policy], total: 1, page: 1, pageSize: 100 })),
      listUnmetSeatCandidates: vi.fn(async () => ({ items: [unmetCandidate], total: 1, page: 1, pageSize: 100 })),
      listSeatBlacklist: vi.fn(async () => ({ items: [blacklistEntry], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([
          member('user-1', 'Alice'),
          member('user-2', 'Bob'),
          member('user-3', 'Carol'),
        ])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByRole('tab', { name: 'Department policies' });
    openSeatTab('Department policies');
    expect(await screen.findByText('Unmet auto-policy candidates')).toBeTruthy();
    expect(screen.getByText('Seat capacity is exhausted.')).toBeTruthy();
    expect(screen.getByText('1 candidate(s)')).toBeTruthy();
    openSeatTab('Assigned members');
    openBlacklistView();
    expect(await screen.findByRole('heading', { name: 'Member blacklist' })).toBeTruthy();
    expect(screen.getByText('Reason: policy violation')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add to blacklist' }));
    const addDialog = await screen.findByRole('dialog');
    // The add dialog is a dual-list transfer over the organization roster.
    expect(within(addDialog).getByRole('group', { name: 'Choose members to add to the blacklist' })).toBeTruthy();
    expect(within(addDialog).getByText('Available members')).toBeTruthy();
    expect(within(addDialog).getByText('Selected members')).toBeTruthy();
    fireEvent.click(within(addDialog).getByRole('checkbox', { name: 'Select all: Available members' }));
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Add to selected' }));
    expect(within(addDialog).getByText('3 selected')).toBeTruthy();
    expect(within(addDialog).getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled')).toBe(false);
    fireEvent.change(within(addDialog).getByPlaceholderText('Why is this member blocked from seats?'), { target: { value: 'abuse' } });
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Add to blacklist' }));
    await waitFor(() => expect(service.addSeatBlacklist).toHaveBeenCalledTimes(3));
    expect(service.addSeatBlacklist).toHaveBeenNthCalledWith(1, 'user-1', 'abuse');
    expect(service.addSeatBlacklist).toHaveBeenNthCalledWith(2, 'user-2', 'abuse');
    expect(service.addSeatBlacklist).toHaveBeenNthCalledWith(3, 'user-3', 'abuse');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(service.removeSeatBlacklist).toHaveBeenCalledWith('user-4'));
  });

  it('shows suspended seats and an expired subscription truthfully and keeps eligible release available', async () => {
    const suspendedSeat = {
      ...seats[0],
      state: 'suspended' as const,
      supportingSources: ['direct', 'dept_login'] as const,
      supportingCount: 2,
      primarySource: 'direct' as const,
    };
    const service = createService({
      getSubscription: vi.fn(async () => ({
        ...overview,
        status: 'expired',
        subscriptionStatus: 'expired',
        subscriptionExpiresAt: '2020-01-01T00:00:00Z',
        seatPolicy: 'flex_overflow' as const,
      })),
      getSeatOverview: vi.fn(async () => ({
        ...seatOverview,
        subscriptionStatus: 'expired',
        subscriptionExpiresAt: '2020-01-01T00:00:00Z',
      })),
      listSeats: vi.fn(async () => ({ items: [suspendedSeat], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Expired')).toBeTruthy();
    expect(await screen.findByText('Seat #1')).toBeTruthy();
    const suspendedSeatTable = screen.getByRole('table', { name: 'Assigned seats' });
    expect(within(suspendedSeatTable).getByText('Suspended')).toBeTruthy();
    expect(screen.getAllByText(/Legacy flexible over-assignment/).length).toBeGreaterThan(0);
    expect(within(suspendedSeatTable).getByText('2 source(s)')).toBeTruthy();
    expect(screen.getByText('1 suspended seat(s) on this page still occupy purchased capacity; only active seats grant access.')).toBeTruthy();
    expect(screen.getByText(/This subscription is expired or inactive/)).toBeTruthy();
    expect(screen.getByText('This subscription is not active, so this action is unavailable.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    expect(moreAction('Reconcile seats').hasAttribute('disabled')).toBe(true);
    closeMoreActions();

    const release = screen.getByRole('button', { name: 'Release' });
    expect(release.hasAttribute('disabled')).toBe(false);
    fireEvent.click(release);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(service.revokeSeat).toHaveBeenCalledWith('user-1'));
  });

  it('exports from the server CSV panel without any read call for an export-only account', async () => {
    const service = createService({
      exportSeats: vi.fn(async () => ({
        fileName: 'team-seats.csv',
        csv: 'name,user\nAlice,user-1\nBob,user-2\n',
        rowCount: 2,
        truncated: true,
      })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([])}
        capabilities={EXPORT_ONLY_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Export seat roster')).toBeTruthy();
    expect(screen.getByText('This account can export the scoped seat roster but cannot view the seat list.')).toBeTruthy();
    expect(service.getSeatOverview).not.toHaveBeenCalled();
    expect(service.getSubscription).not.toHaveBeenCalled();
    expect(service.listSeats).not.toHaveBeenCalled();
    expect(service.listSeatPolicies).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(service.exportSeats).toHaveBeenCalledWith({ q: null, state: null, source: null }));
    expect(await screen.findByText('Export ready: 2 row(s).')).toBeTruthy();
    expect(screen.getByText('The export was truncated at 2 rows. Narrow the filters to include the remaining seats.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeTruthy();
  });

  it('shows loading, error-with-retry and empty states', async () => {
    const pending = createService({
      getSeatOverview: vi.fn(() => new Promise(() => undefined)),
    });
    const view = render(
      <TeamSeatsPage
        service={pending}
        organizationPort={createOrganizationPort([])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(screen.getByText('Loading…')).toBeTruthy();
    view.unmount();

    const failing = createService({
      getSeatOverview: vi.fn()
        .mockRejectedValueOnce(new Error('boom'))
        .mockResolvedValue(seatOverview),
    });
    render(
      <TeamSeatsPage
        service={failing}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('Could not load the subscription data. Try again later.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(failing.getSeatOverview).toHaveBeenCalledTimes(2);

    const empty = createService({
      listSeats: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={empty}
        organizationPort={createOrganizationPort([])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('No seat assigned yet')).toBeTruthy();
  });

  it('shows an honest no-permission state when the scoped overview returns 403', async () => {
    const forbidden = Object.assign(new Error('forbidden'), {
      httpStatus: 403,
      problem: { status: 403, reason: 'seat_management_forbidden' },
    });
    const service = createService({
      getSeatOverview: vi.fn(async () => { throw forbidden }),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('This account cannot manage enterprise seats.')).toBeTruthy();
    expect(screen.getByText('This account cannot view enterprise seats. Ask an administrator for seat read permission.')).toBeTruthy();
    expect(screen.queryByText('Seat #1')).toBeNull();
  });

  it('sends subscription actions to the shared team package page', async () => {
    const service = createService({
      getSubscription: vi.fn(async () => emptyOverview),
      getSeatOverview: vi.fn(async () => ({ ...seatOverview, hasSubscription: false, inScopeSeatsUsed: 0, organizationSeatsAvailable: 0 })),
      listSeats: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    });
    const onOpenSubscription = vi.fn();
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={onOpenSubscription}
      />,
    );
    expect(await screen.findByText('No Token Plan enterprise subscription yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe now' }));
    expect(onOpenSubscription).toHaveBeenCalled();
  });

  it('searches, filters and pages the seat list on the server', async () => {
    const filteredSeat = {
      ...seats[0],
      userId: 'user-2',
      seatNo: 2,
      state: 'suspended' as const,
      supportingSources: ['dept_login'] as ('dept_login')[],
      supportingCount: 1,
      primarySource: 'dept_login' as const,
      firstSource: 'dept_login' as const,
      memberName: 'Filtered Member',
      memberEmail: 'f***@example.com',
    };
    const listSeats = vi.fn(async (query: {
      page?: number;
      pageSize?: number;
      q?: string | null;
      source?: string | null;
      state?: string | null;
    }) => {
      if (query.q === 'ali') {
        return { items: [filteredSeat], total: 1, page: 1, pageSize: 20, hasMore: false };
      }
      if (query.page === 2) {
        return { items: [filteredSeat], total: 45, page: 2, pageSize: 20, hasMore: true };
      }
      return { items: seats, total: 45, page: 1, pageSize: 20, hasMore: true };
    });
    const service = createService({ listSeats });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice'), member('user-2', 'Bob')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByText(/Page 1 of 3/)).toBeTruthy();
    expect(screen.getByText(/45 matching seat\(s\)/)).toBeTruthy();
    expect(listSeats).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      q: '',
      source: null,
      state: null,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listSeats).toHaveBeenCalledWith(expect.objectContaining({ page: 2 })));
    expect(await screen.findByText('Filtered Member')).toBeTruthy();
    expect(screen.getByText(/Page 2 of 3/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search members'), { target: { value: '  ali  ' } });
    fireEvent.change(screen.getByLabelText('Allocation source'), { target: { value: 'dept_login' } });
    fireEvent.change(screen.getByLabelText('Seat state'), { target: { value: 'suspended' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(listSeats).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      q: 'ali',
      source: 'dept_login',
      state: 'suspended',
    }));
    expect(await screen.findByText(/Page 1 of 1/)).toBeTruthy();
    expect(screen.getByText(/1 matching seat\(s\)/)).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Assigned seats' })).getByText('Department login allocation')).toBeTruthy();
    expect(screen.getByText(/Email \(masked\): f\*\*\*@example.com/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(listSeats).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      q: '',
      source: null,
      state: null,
    }));
    expect(await screen.findByText('Seat #1')).toBeTruthy();
  });

  it('opens the seat detail drawer with first source, scoped identity, history, claims and change log', async () => {
    const service = createService({
      listSeats: vi.fn(async () => ({
        items: [{
          ...seats[0],
          memberName: 'Alice Scoped',
          memberUsername: 'alice',
          memberEmail: 'a***@example.com',
          memberPhone: '138****0000',
          memberOneId: 'one-alice',
          firstSource: 'dept_login' as const,
        }],
        total: 1,
        page: 1,
        pageSize: 20,
        hasMore: false,
      })),
      getSeatDetail: vi.fn(async () => seatDetail),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Alice Scoped')).toBeTruthy();
    expect(screen.getByText(/Email \(masked\): a\*\*\*@example.com/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Seat detail')).toBeTruthy();
    await waitFor(() => expect(service.getSeatDetail).toHaveBeenCalledWith('user-1'));
    expect(within(dialog).getByText('a***@example.com')).toBeTruthy();
    expect(within(dialog).getByText('138****0000')).toBeTruthy();
    expect(within(dialog).getByText('one-alice')).toBeTruthy();
    expect(within(dialog).getByText('Alice Scoped')).toBeTruthy();
    expect(within(dialog).getByText('Assignment history')).toBeTruthy();
    expect(within(dialog).getByText('Source claims')).toBeTruthy();
    expect(within(dialog).getByText('Change log')).toBeTruthy();
    expect(within(dialog).getByText('seat.assign')).toBeTruthy();
    expect(within(dialog).getAllByText('admin-1').length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText('Department login allocation').length).toBeGreaterThan(0);
  });

  it('uses the backend-scoped member identity instead of a raw id for restricted seats', async () => {
    const scopedSeat = {
      ...seats[0],
      userId: 'user-77',
      memberName: 'Scoped Member',
      memberEmail: 's***@example.com',
    };
    const service = createService({
      getSeatOverview: vi.fn(async () => restrictedSeatOverview),
      listSeats: vi.fn(async () => ({ items: [scopedSeat], total: 1, page: 1, pageSize: 20, hasMore: false })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={RESTRICTED_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('Scoped Member')).toBeTruthy();
    expect(screen.getByText(/Email \(masked\): s\*\*\*@example.com/)).toBeTruthy();
    expect(screen.queryByText(/Member user-77/)).toBeNull();
    expect(screen.queryByText(/user-77/)).toBeNull();
  });

  it('bulk releases selected seats and shows per-item success/skipped/failed with the idempotency key and batch id', async () => {
    const threeSeats = [
      { ...seats[0], userId: 'user-1', seatNo: 1 },
      { ...seats[0], userId: 'user-2', seatNo: 2 },
      { ...seats[0], userId: 'user-3', seatNo: 3 },
    ];
    const bulkReleaseSeats = vi.fn(async (_input: { userIds: readonly string[]; idempotencyKey: string }) => ({
      batchId: 'batch-1',
      items: [
        { userId: 'user-1', status: 'success' as const, reason: null },
        { userId: 'user-2', status: 'skipped' as const, reason: 'seat_auto_assigned' },
        { userId: 'user-3', status: 'failed' as const, reason: 'seat_management_forbidden' },
      ],
      successCount: 1,
      skippedCount: 1,
      failedCount: 1,
      seatsUsed: 2,
      seatsPurchased: 5,
    }));
    const service = createService({
      listSeats: vi.fn(async () => ({ items: threeSeats, total: 3, page: 1, pageSize: 20, hasMore: false })),
      bulkReleaseSeats,
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([
          member('user-1', 'Alice'),
          member('user-2', 'Bob'),
          member('user-3', 'Carol'),
        ])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findAllByText('Alice');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all seats on this page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Release selected seats?' })).toBeTruthy();
    expect(within(dialog).getByText(/Idempotency key: ea-seat-bulk-/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Release selected seats' }));
    await waitFor(() => expect(bulkReleaseSeats).toHaveBeenCalled());
    const call = bulkReleaseSeats.mock.calls[0]?.[0];
    expect(call?.userIds).toEqual(['user-1', 'user-2', 'user-3']);
    expect(call?.idempotencyKey).toMatch(/^ea-seat-bulk-/u);
    expect(await within(dialog).findByRole('heading', { name: 'Bulk release result' })).toBeTruthy();
    expect(within(dialog).getByText('1 released')).toBeTruthy();
    expect(within(dialog).getByText('1 skipped')).toBeTruthy();
    expect(within(dialog).getByText('1 failed')).toBeTruthy();
    expect(within(dialog).getByText('seat_auto_assigned')).toBeTruthy();
    expect(within(dialog).getByText('seat_management_forbidden')).toBeTruthy();
    expect(within(dialog).getByText('Batch: batch-1')).toBeTruthy();
    expect(within(dialog).getByText(new RegExp(`Idempotency key: ${call?.idempotencyKey ?? ''}`))).toBeTruthy();
  });

  it('keeps seat selections made across pages for one bulk release', async () => {
    const aliceSeat = { ...seats[0], userId: 'user-1', seatNo: 1 };
    const bobSeat = { ...seats[0], userId: 'user-2', seatNo: 21 };
    const listSeats = vi.fn(async (query: { page?: number }) => (
      query.page === 2
        ? { items: [bobSeat], total: 21, page: 2, pageSize: 20, hasMore: false }
        : { items: [aliceSeat], total: 21, page: 1, pageSize: 20, hasMore: true }
    ));
    const bulkReleaseSeats = vi.fn(async (input: { userIds: readonly string[]; idempotencyKey: string }) => ({
      batchId: 'batch-cross-page',
      items: input.userIds.map((userId) => ({ userId, status: 'success' as const, reason: null })),
      successCount: input.userIds.length,
      skippedCount: 0,
      failedCount: 0,
      seatsUsed: 0,
      seatsPurchased: 5,
    }));
    const service = createService({ listSeats, bulkReleaseSeats });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice'), member('user-2', 'Bob')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findByText('Alice');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Bob')).toBeTruthy();
    expect(screen.getByText('1 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bob' }));
    expect(screen.getByText('2 selected')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Release selected seats' }));
    await waitFor(() => expect(bulkReleaseSeats).toHaveBeenCalled());
    expect(bulkReleaseSeats.mock.calls[0]?.[0].userIds).toEqual(['user-1', 'user-2']);
  });

  it('keeps the same bulk idempotency key when a failed request is retried', async () => {
    const bulkReleaseSeats = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        batchId: 'batch-2',
        items: [{ userId: 'user-1', status: 'success', reason: null }],
        successCount: 1,
        skippedCount: 0,
        failedCount: 0,
        seatsUsed: 1,
        seatsPurchased: 5,
      });
    const service = createService({ bulkReleaseSeats });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findAllByText('Alice');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Release selected seats' });
    fireEvent.click(confirm);
    expect(await within(dialog).findByText('Could not release the selected seats. Retry with the same idempotency key.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Release selected seats' }));
    await waitFor(() => expect(bulkReleaseSeats).toHaveBeenCalledTimes(2));
    expect(bulkReleaseSeats.mock.calls[0]?.[0].idempotencyKey).toBe(bulkReleaseSeats.mock.calls[1]?.[0].idempotencyKey);
  });

  it('uses a new bulk idempotency key after the selection snapshot is invalidated', async () => {
    const bulkReleaseSeats = vi.fn().mockRejectedValueOnce(new Error('network'));
    render(
      <TeamSeatsPage
        service={createService({ bulkReleaseSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findAllByText('Alice');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const firstDialog = await screen.findByRole('dialog');
    const firstKey = within(firstDialog).getByText(/Idempotency key:/u).textContent;
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Release selected seats' }));
    expect(await within(firstDialog).findByText(
      'Could not release the selected seats. Retry with the same idempotency key.',
    )).toBeTruthy();
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const secondDialog = await screen.findByRole('dialog');
    const secondKey = within(secondDialog).getByText(/Idempotency key:/u).textContent;
    expect(secondKey).not.toBe(firstKey);
  });

  it('uses a new bulk idempotency key when the same members are retried in a different order', async () => {
    const twoSeats = [
      { ...seats[0], userId: 'user-1', seatNo: 1 },
      { ...seats[0], userId: 'user-2', seatNo: 2 },
    ];
    const bulkReleaseSeats = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        batchId: 'batch-order',
        items: [
          { userId: 'user-2', status: 'success', reason: null },
          { userId: 'user-1', status: 'success', reason: null },
        ],
        successCount: 2,
        skippedCount: 0,
        failedCount: 0,
        seatsUsed: 0,
        seatsPurchased: 5,
      });
    render(
      <TeamSeatsPage
        service={createService({
          listSeats: vi.fn(async () => ({
            items: twoSeats,
            total: 2,
            page: 1,
            pageSize: 20,
            hasMore: false,
          })),
          bulkReleaseSeats,
        })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice'), member('user-2', 'Bob')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    await screen.findAllByText('Alice');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all seats on this page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const firstDialog = await screen.findByRole('dialog');
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Release selected seats' }));
    expect(await within(firstDialog).findByText(
      'Could not release the selected seats. Retry with the same idempotency key.',
    )).toBeTruthy();
    await waitFor(() => expect(bulkReleaseSeats).toHaveBeenCalledTimes(1));
    const firstKey = bulkReleaseSeats.mock.calls[0]?.[0].idempotencyKey;
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Rebuild the selection snapshot in the reverse order.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bob' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Bob' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Release selected' }));
    const reorderedDialog = await screen.findByRole('dialog');
    fireEvent.click(within(reorderedDialog).getByRole('button', { name: 'Release selected seats' }));
    await waitFor(() => expect(bulkReleaseSeats).toHaveBeenCalledTimes(2));
    expect(bulkReleaseSeats.mock.calls[1]?.[0].userIds).toEqual(['user-2', 'user-1']);
    expect(bulkReleaseSeats.mock.calls[1]?.[0].idempotencyKey).not.toBe(firstKey);
  });

  it('loads the seat change log for full-organization seat readers', async () => {
    const service = createService({
      listSeatAudit: vi.fn(async () => ({ items: [auditEntry], total: 1, page: 1, pageSize: 20, hasMore: false })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    await screen.findByRole('tab', { name: 'Audit log' });
    openSeatTab('Audit log');
    expect(await screen.findByRole('heading', { name: 'Seat change log' })).toBeTruthy();
    await waitFor(() => expect(service.listSeatAudit).toHaveBeenCalledWith(1, 20));
    expect(screen.getByText('seat.assign')).toBeTruthy();
    expect(screen.getByText('admin-1')).toBeTruthy();
    expect(screen.getByText('batch-1')).toBeTruthy();
    expect(screen.getByText('1 entry(ies)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'View details for seat.assign' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Seat change detail' })).toBeTruthy();
    expect(within(dialog).getByText('No extra change detail was recorded.')).toBeTruthy();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the complete audit actor, scope and change detail in the seat change drawer', async () => {
    const detailedAuditEntry = {
      ...auditEntry,
      actorType: 'service_account',
      actorRole: 'enterprise_admin',
      actorScope: 'departments',
      detail: { beforeSeats: 5, afterSeats: 3 },
    };
    const service = createService({
      listSeatAudit: vi.fn(async () => ({
        items: [detailedAuditEntry],
        total: 1,
        page: 1,
        pageSize: 20,
        hasMore: false,
      })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    await screen.findByRole('tab', { name: 'Audit log' });
    openSeatTab('Audit log');
    fireEvent.click(await screen.findByRole('button', { name: 'View details for seat.assign' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('service_account')).toBeTruthy();
    expect(within(dialog).getByText('enterprise_admin')).toBeTruthy();
    expect(within(dialog).getByText('departments')).toBeTruthy();
    expect(within(dialog).getByText('sub-1')).toBeTruthy();
    expect(dialog.querySelector('pre')?.textContent).toContain('"beforeSeats": 5');
    expect(dialog.querySelector('pre')?.textContent).toContain('"afterSeats": 3');
  });

  it('shows utilization N/A and blocks allocation on a zero-total anomaly without clamping the total', async () => {
    const zeroOverview = {
      ...overview,
      seatsPurchased: 0,
      seatsUsed: 0,
      seatsAvailable: 0,
      utilization: null,
      allocationBlocked: true,
      anomalyCode: 'seats_purchased_zero' as const,
      status: 'active',
    };
    const zeroSeatOverview = {
      ...seatOverview,
      seatsPurchased: 0,
      seatsUsed: 0,
      organizationSeatsAvailable: 0,
      utilization: null,
      allocationBlocked: true,
      anomalyCode: 'seats_purchased_zero' as const,
    };
    const service = createService({
      getSubscription: vi.fn(async () => zeroOverview),
      getSeatOverview: vi.fn(async () => zeroSeatOverview),
      listSeats: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20, hasMore: false })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText(/The licensed seat total is 0\./)).toBeTruthy();
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Data updated')).toBeTruthy();
    expect(screen.getByText('All organization: 0 assigned / 0 total, 0 available')).toBeTruthy();
    const zeroBalances = screen.getByLabelText('Seat usage and remaining balance');
    expect(within(zeroBalances).getByText('Seats purchased').nextElementSibling?.textContent).toBe('0');
    expect(within(zeroBalances).getByText('Seats assigned').nextElementSibling?.textContent).toBe('0');
    expect(within(zeroBalances).getByText('Organization-wide seats available').nextElementSibling?.textContent).toBe('0');
    expect(within(zeroBalances).queryByText('NaN')).toBeNull();
    expect(screen.getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    expect(moreAction('Allocate free seats').hasAttribute('disabled')).toBe(true);
  });

  it('shrinks seats only after impact review and confirmation, then shows the receipt and refund obligation', async () => {
    const versionedSubscription = {
      ...overview,
      subscriptionId: 'sub-1',
      subscriptionVersion: '7',
    };
    const service = createService({ getSubscription: vi.fn(async () => versionedSubscription) });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    const entry = await screen.findByRole('button', { name: 'Shrink seats' });
    expect(entry.hasAttribute('disabled')).toBe(false);
    fireEvent.click(entry);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Shrink team seats' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Enter a whole target seat count.');
    const target = within(dialog).getByLabelText('Target licensed seats');
    fireEvent.change(target, { target: { value: '9' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('cannot exceed the current licensed seats (5)');
    fireEvent.change(target, { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('cannot be lower than the occupied seats (2)');
    fireEvent.change(target, { target: { value: '3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    expect(within(dialog).getByText('Impact review')).toBeTruthy();
    expect(within(dialog).getByText('Previous seats: 5')).toBeTruthy();
    expect(within(dialog).getByText('Target seats: 3')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Confirm that you understand the shrink is irreversible.');
    expect(service.shrinkSeats).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));
    await waitFor(() => expect(service.shrinkSeats).toHaveBeenCalled());
    expect(service.shrinkSeats).toHaveBeenCalledWith({
      subscriptionId: 'sub-1',
      expectedVersion: '7',
      targetSeats: '3',
      idempotencyKey: expect.stringMatching(/^ea-seat-shrink-/u),
    });

    expect(await within(dialog).findByRole('heading', { name: 'Seat shrink result' })).toBeTruthy();
    expect(within(dialog).getByText('Shrunk; a refund obligation is pending')).toBeTruthy();
    expect(within(dialog).getAllByText('Quoted refund: CNY 1776 (minor units)').length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/obligation-1/)).toBeTruthy();
    expect(within(dialog).getByText('shrink-1')).toBeTruthy();
  });

  it('recovers from a shrink version conflict with a refreshed version and a new idempotency key', async () => {
    let currentVersion = '7';
    const getSubscription = vi.fn(async () => ({
      ...overview,
      subscriptionId: 'sub-1',
      subscriptionVersion: currentVersion,
    }));
    const shrinkSeats = vi.fn()
      .mockImplementationOnce(async () => {
        currentVersion = '8';
        throw Object.assign(new Error('conflict'), {
          problem: { reason: 'team_seat_shrink_version_conflict' },
        });
      })
      .mockResolvedValueOnce({
        status: 'no_refund',
        subscriptionId: 'sub-1',
        previousSeats: '5',
        occupiedSeats: '2',
        floorSeats: '2',
        targetSeats: '3',
        subscriptionVersionAfter: '8',
        membershipShrinkId: 'shrink-1',
        membershipReceipt: null,
        refundQuote: null,
        refundObligationId: null,
        refundStatus: null,
        replayed: false,
        noOp: false,
        refundObligationIds: [],
      });
    render(
      <TeamSeatsPage
        service={createService({ getSubscription, shrinkSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Shrink seats' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Target licensed seats'), { target: { value: '3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));

    expect(await within(dialog).findByText(
      'The subscription changed since it was loaded. Refresh the seat data and try again.',
    )).toBeTruthy();
    await waitFor(() => expect(
      within(dialog).getByRole('button', { name: 'Shrink seats' }).hasAttribute('disabled'),
    ).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));
    await waitFor(() => expect(shrinkSeats).toHaveBeenCalledTimes(2));
    expect(shrinkSeats.mock.calls[1]?.[0].expectedVersion).toBe('8');
    expect(shrinkSeats.mock.calls[1]?.[0].idempotencyKey)
      .not.toBe(shrinkSeats.mock.calls[0]?.[0].idempotencyKey);
    expect(await within(dialog).findByText('Shrunk with no refund')).toBeTruthy();
  });

  it('keeps the shrink entry honestly unavailable when the subscription version is malformed', async () => {
    const versionlessSubscription = {
      ...overview,
      subscriptionId: 'sub-1',
      subscriptionVersion: 'not-a-version',
    };
    const service = createService({
      getSubscription: vi.fn(async () => versionlessSubscription),
      getSeatOverview: vi.fn(async () => ({ ...seatOverview, subscriptionVersion: 'not-a-version' })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    const entry = await screen.findByRole('button', { name: 'Shrink seats' });
    expect(entry.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/The current subscription version is missing or malformed/u)).toBeTruthy();
    fireEvent.click(entry);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.shrinkSeats).not.toHaveBeenCalled();
  });

  it('disables shrink when every purchased seat is occupied', async () => {
    const fullyOccupiedOverview = {
      ...seatOverview,
      seatsUsed: 5,
      inScopeSeatsUsed: 5,
      organizationSeatsAvailable: 0,
    };
    const service = createService({
      getSubscription: vi.fn(async () => ({ ...overview, subscriptionId: 'sub-1', subscriptionVersion: '7' })),
      getSeatOverview: vi.fn(async () => fullyOccupiedOverview),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    const entry = await screen.findByRole('button', { name: 'Shrink seats' });
    expect(entry.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('All purchased seats are occupied. Release an eligible seat before shrinking.')).toBeTruthy();
    fireEvent.click(entry);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.shrinkSeats).not.toHaveBeenCalled();
  });

  it('shows the seat list loading state and recovers from a failed list page', async () => {
    const pending = new Promise(() => undefined);
    const pendingView = render(
      <TeamSeatsPage
        service={createService({ listSeats: vi.fn(() => pending) })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('Loading seats…')).toBeTruthy();
    pendingView.unmount();

    const listSeats = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ items: seats, total: 1, page: 1, pageSize: 20, hasMore: false });
    render(
      <TeamSeatsPage
        service={createService({ listSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    expect(await screen.findByText('Could not load the seat list. Try again later.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(listSeats).toHaveBeenCalledTimes(2);
  });

  it('shows the detail loading state, then an error with retry', async () => {
    let resolveDetail: (value: typeof seatDetail) => void = () => undefined;
    const pending = new Promise<typeof seatDetail>((resolve) => { resolveDetail = resolve; });
    const getSeatDetail = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementationOnce(async () => pending);
    const service = createService({ getSeatDetail });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    await screen.findByText('Seat #1');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Could not load the seat detail. Try again later.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(within(dialog).getByText('Loading seat detail…')).toBeTruthy();
    resolveDetail(seatDetail);
    expect(await within(dialog).findByText('seat.assign')).toBeTruthy();
    expect(getSeatDetail).toHaveBeenCalledTimes(2);
  });

  it('shows the audit error state and retries the full-organization audit read', async () => {
    const listSeatAudit = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ items: [auditEntry], total: 1, page: 1, pageSize: 20, hasMore: false });
    render(
      <TeamSeatsPage
        service={createService({ listSeatAudit })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    await screen.findByRole('tab', { name: 'Audit log' });
    openSeatTab('Audit log');
    expect(await screen.findByText('Could not load the seat change log.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('seat.assign')).toBeTruthy();
    expect(listSeatAudit).toHaveBeenCalledTimes(2);
  });

  it('surfaces a server shrink rejection and reuses the same idempotency key on retry', async () => {
    const versionedSubscription = {
      ...overview,
      subscriptionId: 'sub-1',
      subscriptionVersion: '7',
    };
    const shrinkSeats = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('below floor'), { problem: { reason: 'team_seat_shrink_below_floor' } }))
      .mockResolvedValueOnce({
        status: 'no_refund',
        subscriptionId: 'sub-1',
        previousSeats: '5',
        occupiedSeats: '2',
        floorSeats: '2',
        targetSeats: '3',
        subscriptionVersionAfter: '8',
        membershipShrinkId: 'shrink-1',
        membershipReceipt: null,
        refundQuote: null,
        refundObligationId: null,
        refundStatus: null,
        replayed: false,
        noOp: false,
        refundObligationIds: [],
      });
    render(
      <TeamSeatsPage
        service={createService({ getSubscription: vi.fn(async () => versionedSubscription), shrinkSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Shrink seats' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Target licensed seats'), { target: { value: '3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review shrink' }));
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));
    expect(await within(dialog).findByText('The target is below the allowed floor (term minimum or occupied seats).')).toBeTruthy();
    expect(shrinkSeats).toHaveBeenCalledTimes(1);
    const firstKey = shrinkSeats.mock.calls[0]?.[0].idempotencyKey;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shrink seats' }));
    await waitFor(() => expect(shrinkSeats).toHaveBeenCalledTimes(2));
    expect(shrinkSeats.mock.calls[1]?.[0].idempotencyKey).toBe(firstKey);
    expect(await within(dialog).findByText('Shrunk with no refund')).toBeTruthy();
  });

  it('projects occupied seats for the current roster page without walking every seat page', async () => {
    const listSeats = vi.fn(async (query: { page?: number; pageSize?: number; userIds?: readonly string[] }) => {
      if (query.pageSize === 200) {
        const requested = query.userIds ?? [];
        const items = requested.flatMap((userId, index) => (
          userId === 'user-1' || userId === 'user-2'
            ? [{ ...seats[0], userId, seatNo: index + 1 }]
            : []
        ));
        return {
          items,
          total: items.length,
          page: 1,
          pageSize: 200,
          hasMore: false,
        };
      }
      return {
        items: [seats[0]],
        total: 1,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        hasMore: false,
      };
    });
    render(
      <TeamSeatsPage
        service={createService({ listSeats })}
        organizationPort={createOrganizationPort([
          member('user-1', 'Alice'),
          member('user-2', 'Bob'),
          member('user-3', 'Carol'),
        ])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Carol')).toBeTruthy();
    expect(within(dialog).getByText('Alice')).toBeTruthy();
    expect(within(dialog).getByText('Bob')).toBeTruthy();
    expect(within(dialog).getAllByRole('button', { name: 'Add direct source' })).toHaveLength(2);
    expect(within(dialog).getAllByText(
      'Already holds a seat; adding a direct source consumes no new seat.',
    )).toHaveLength(2);
    expect(listSeats).toHaveBeenCalledWith({
      page: 1,
      pageSize: 200,
      userIds: ['user-1', 'user-2', 'user-3'],
    });
    expect(listSeats.mock.calls.filter(([query]) => query?.pageSize === 200)).toHaveLength(1);
  });

  it('keeps the assign picker loading until the member-scoped seat projection resolves, then offers a direct source', async () => {
    type SeatPage = {
      readonly items: readonly (typeof seats)[number][];
      readonly total: number;
      readonly page: number;
      readonly pageSize: number;
      readonly hasMore: boolean;
    };
    let resolveProjection: (value: SeatPage) => void = () => undefined;
    const projection = new Promise<SeatPage>((resolve) => { resolveProjection = resolve; });
    const listSeats = vi.fn(async (query: { page?: number; pageSize?: number }) => {
      if (query.pageSize === 200) return projection;
      return {
        items: [seats[0]!],
        total: 1,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        hasMore: false,
      };
    });
    const organizationPort = createOrganizationPort([
      member('user-1', 'Alice'),
      member('user-2', 'Bob'),
      member('user-3', 'Carol'),
    ]);
    render(
      <TeamSeatsPage
        service={createService({ listSeats })}
        organizationPort={organizationPort}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    const dialog = await screen.findByRole('dialog');
    // Let the roster response arrive while the member-scoped seat projection is still pending.
    await waitFor(() => expect(organizationPort.listMembers).toHaveBeenCalled());
    await waitFor(() => expect(listSeats).toHaveBeenCalledWith({
      page: 1,
      pageSize: 200,
      userIds: ['user-1', 'user-2', 'user-3'],
    }));
    await act(async () => { await Promise.resolve(); });
    expect(within(dialog).getByRole('status')).toBeTruthy();
    expect(within(dialog).queryByText('Carol')).toBeNull();

    await act(async () => {
      resolveProjection({
        items: [seats[0]!, { ...seats[0]!, userId: 'user-2', seatNo: 2 }],
        total: 2,
        page: 1,
        pageSize: 200,
        hasMore: false,
      });
      await Promise.resolve();
    });
    expect(await within(dialog).findByText('Carol')).toBeTruthy();
    expect(within(dialog).getByText('Alice')).toBeTruthy();
    expect(within(dialog).getByText('Bob')).toBeTruthy();
    expect(within(dialog).getAllByRole('button', { name: 'Add direct source' })).toHaveLength(2);
  });

  it('keeps adding a direct source available when all seats are occupied, while disabling new members', async () => {
    const fullOverview = {
      ...seatOverview,
      seatsPurchased: 5,
      seatsUsed: 5,
      inScopeSeatsUsed: 5,
      organizationSeatsAvailable: 0,
      utilization: 1,
    };
    const listSeats = vi.fn(async (query: { page?: number; pageSize?: number }) => (
      query.pageSize === 200
        ? { items: [seats[0]], total: 1, page: 1, pageSize: 200, hasMore: false }
        : { items: [seats[0]], total: 1, page: 1, pageSize: 20, hasMore: false }
    ));
    const service = createService({
      getSeatOverview: vi.fn(async () => fullOverview),
      listSeats,
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-1', 'Alice'), member('user-2', 'Bob')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.getByText(/No free seat\. You can still add a direct source/)).toBeTruthy();
    const assign = screen.getByRole('button', { name: 'Assign seat' });
    expect(assign.hasAttribute('disabled')).toBe(false);
    fireEvent.click(assign);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Alice')).toBeTruthy();
    const bobRow = within(dialog).getByText('Bob').closest('li');
    expect(bobRow).toBeTruthy();
    expect(within(bobRow as HTMLElement).getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    const aliceRow = within(dialog).getByText('Alice').closest('li');
    expect(aliceRow).toBeTruthy();
    const direct = within(aliceRow as HTMLElement).getByRole('button', { name: 'Add direct source' });
    expect(direct.hasAttribute('disabled')).toBe(false);
    fireEvent.click(direct);
    await waitFor(() => expect(service.assignSeat).toHaveBeenCalledWith('user-1'));
    expect(await screen.findByText('Direct source added. This member already held a seat.')).toBeTruthy();
  });

  it('lays the seat page out as one scrolling page with a compact summary and tabbed sections', async () => {
    const { container } = render(
      <TeamSeatsPage
        service={createService()}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    // The old fixed-height fill-page family squeezed every module into its own
    // scroll strip; the seat page must scroll as one page instead.
    expect(container.querySelector('.ea-seats-page')?.classList.contains('ea-fill-page')).toBe(false);
    expect(container.querySelectorAll('.ea-metric-card')).toHaveLength(0);
    expect(screen.getByText('All organization: 2 assigned / 5 total, 3 available')).toBeTruthy();
    const balances = screen.getByLabelText('Seat usage and remaining balance');
    expect(within(balances).getByText('Seats purchased').nextElementSibling?.textContent).toBe('5');
    expect(within(balances).getByText('Seats assigned').nextElementSibling?.textContent).toBe('2');
    expect(within(balances).getByText('Organization-wide seats available').nextElementSibling?.textContent).toBe('3');

    const tablist = screen.getByRole('tablist', { name: 'Seat management views' });
    expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Assigned members',
      'Department policies',
      'Audit log',
    ]);
    expect(screen.getByRole('tab', { name: 'Assigned members' }).getAttribute('aria-selected')).toBe('true');
    // Only the active tab panel is mounted, so no other module can add a scrollbar.
    expect(screen.queryByText('Department seat policies')).toBeNull();

    openSeatTab('Department policies');
    expect(await screen.findByText('Department seat policies')).toBeTruthy();
    expect(screen.queryByText('Seat #1')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Department policies' }).getAttribute('aria-selected')).toBe('true');

    openSeatTab('Assigned members');
    expect(await screen.findByText('Seat #1')).toBeTruthy();

    // The blacklist is reached from the roster toolbar and renders its own view
    // with a back control instead of being another top-level tab.
    openBlacklistView();
    expect(await screen.findByRole('heading', { name: 'Member blacklist' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the seat roster' }));
    expect(await screen.findByText('Seat #1')).toBeTruthy();
  });

  it('moves between seat tabs with the keyboard and opens the roster export dialog', async () => {
    const exportSeats = vi.fn(async () => ({
      fileName: 'team-seats.csv',
      csv: 'name,user\nAlice,user-1\n',
      rowCount: 1,
      truncated: false,
    }));
    render(
      <TeamSeatsPage
        service={createService({ exportSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    const membersTab = screen.getByRole('tab', { name: 'Assigned members' });
    membersTab.focus();
    fireEvent.keyDown(membersTab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Department policies' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Department policies' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Audit log' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Audit log' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Assigned members' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Export list' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Export seat roster')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(exportSeats).toHaveBeenCalledWith({ q: null, state: null, source: null }));
    expect(await within(dialog).findByText('Export ready: 1 row(s).')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Download CSV' })).toBeTruthy();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('invalidates the previous export result when an export filter changes', async () => {
    const exportSeats = vi.fn(async () => ({
      fileName: 'team-seats.csv',
      csv: 'name,user\nAlice,user-1\n',
      rowCount: 1,
      truncated: false,
    }));
    render(
      <TeamSeatsPage
        service={createService({ exportSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Export list' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Export CSV' }));
    expect(await within(dialog).findByText('Export ready: 1 row(s).')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Download CSV' })).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Search name or member ID'), { target: { value: 'ali' } });
    expect(within(dialog).queryByText('Export ready: 1 row(s).')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Download CSV' })).toBeNull();
  });

  it('hydrates blacklist row names from the visible user-id batch without walking the full roster', async () => {
    const names: Record<string, string> = {
      'user-1': 'Seat Member',
      'user-4': 'Alice Black',
      'user-5': 'Bob Black',
    };
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => {
      if (query.userIds === undefined) throw new Error('full roster walk is not allowed');
      return {
        items: query.userIds.map((id) => member(id, names[id] ?? id)),
        total: query.userIds.length,
        page: 1,
        pageSize: query.pageSize,
      };
    });
    const service = createService({
      listSeatBlacklist: vi.fn(async () => ({
        items: [
          { ...blacklistEntry, userId: 'user-4', reason: 'policy violation' },
          { ...blacklistEntry, userId: 'user-5', reason: null },
        ],
        total: 2,
        page: 1,
        pageSize: 100,
        hasMore: false,
      })),
    });
    const organizationPort = {
      ...createOrganizationPort([]),
      listMembers,
    } as unknown as OrganizationPort;
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={organizationPort}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(await screen.findByText('Seat Member')).toBeTruthy();
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({
      userIds: ['user-1'],
      page: 1,
      pageSize: 1,
    })));
    openBlacklistView();
    expect(await screen.findByText('Alice Black')).toBeTruthy();
    expect(screen.getByText('Bob Black')).toBeTruthy();
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({
      userIds: ['user-4', 'user-5'],
      page: 1,
      pageSize: 2,
    })));
    expect(listMembers.mock.calls.every(([query]) => query.userIds !== undefined)).toBe(true);

    const callsAfterFirstVisits = listMembers.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Back to the seat roster' }));
    expect(await screen.findByText('Seat Member')).toBeTruthy();
    openBlacklistView();
    expect(await screen.findByText('Alice Black')).toBeTruthy();
    expect(screen.getByText('Bob Black')).toBeTruthy();
    await act(async () => { await Promise.resolve(); });
    expect(listMembers).toHaveBeenCalledTimes(callsAfterFirstVisits);
  });

  it('opens the blacklist as its own view with search, export, bulk remove and a header add dialog', async () => {
    const entries = [
      { ...blacklistEntry, userId: 'user-4', reason: 'policy violation' },
      { ...blacklistEntry, userId: 'user-5', reason: null },
    ];
    const removeSeatBlacklist = vi.fn(async () => undefined);
    const service = createService({
      listSeatBlacklist: vi.fn(async () => ({ items: entries, total: entries.length, page: 1, pageSize: 100 })),
      removeSeatBlacklist,
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-4', 'Alice'), member('user-5', 'Bob')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Member blacklist' })).toBeNull();
    openBlacklistView();
    expect(await screen.findByRole('heading', { name: 'Member blacklist' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(await screen.findByText('Alice')).toBeTruthy();
    expect(await screen.findByText('Bob')).toBeTruthy();
    expect(screen.getByText('Reason: policy violation')).toBeTruthy();
    expect(screen.getByText('2 in total')).toBeTruthy();

    // Search filters the loaded scoped blacklist locally.
    fireEvent.change(screen.getByLabelText('Search blacklisted members'), { target: { value: 'alice' } });
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.queryByText('Bob')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search blacklisted members'), { target: { value: 'nobody' } });
    expect(screen.getByText('No blacklisted member matches the search')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('Bob')).toBeTruthy();

    // Select all filtered rows and remove them from one confirmation.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all blacklisted members in the list' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove selected (2)' }));
    const bulkDialog = await screen.findByRole('dialog');
    expect(within(bulkDialog).getByRole('heading', { name: 'Remove selected members from the blacklist?' })).toBeTruthy();
    fireEvent.click(within(bulkDialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removeSeatBlacklist).toHaveBeenCalledTimes(2));
    expect(removeSeatBlacklist).toHaveBeenNthCalledWith(1, 'user-4');
    expect(removeSeatBlacklist).toHaveBeenNthCalledWith(2, 'user-5');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Export builds the scoped CSV from the loaded entries.
    fireEvent.click(screen.getByRole('button', { name: 'Export list' }));
    const exportToast = await screen.findByText('Exported 2 blacklist entries.');
    expect(exportToast.closest('.ea-toast.is-success')).toBeTruthy();

    // The header Add button opens the add dialog; the view stays behind it.
    fireEvent.click(screen.getByRole('button', { name: 'Add to blacklist' }));
    const addDialog = await screen.findByRole('dialog');
    expect(within(addDialog).getByRole('heading', { name: 'Add member to blacklist' })).toBeTruthy();
    expect(within(addDialog).getByRole('group', { name: 'Choose members to add to the blacklist' })).toBeTruthy();
    expect(within(addDialog).getByText('Available members')).toBeTruthy();
    expect(within(addDialog).getByText('Selected members')).toBeTruthy();
    expect(within(addDialog).getByText('No member available')).toBeTruthy();
    expect(within(addDialog).getByRole('button', { name: 'Add to blacklist' }).hasAttribute('disabled')).toBe(true);
    expect(within(addDialog).getByPlaceholderText('Why is this member blocked from seats?')).toBeTruthy();
    fireEvent.click(within(addDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Back to the seat roster' })).toBeTruthy();
  });

  it('keeps a blacklisted member visible but disabled in the assign picker', async () => {
    const service = createService({
      listSeatBlacklist: vi.fn(async () => ({ items: [blacklistEntry], total: 1, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([member('user-2', 'Bob'), member('user-4', 'Carol')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Carol')).toBeTruthy();
    expect(within(dialog).getByText('This member is on the seat blacklist and cannot be assigned a seat.')).toBeTruthy();
    const carolRow = within(dialog).getByText('Carol').closest('li');
    expect(carolRow).toBeTruthy();
    expect(within(carolRow as HTMLElement).getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(true);
    const bobRow = within(dialog).getByText('Bob').closest('li');
    expect(within(bobRow as HTMLElement).getByRole('button', { name: 'Assign seat' }).hasAttribute('disabled')).toBe(false);
  });

  it('reports seat operation outcomes as toasts instead of inline banners', async () => {
    const reconcileSeats = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ revokedCount: 0, seatsUsed: 2, seatsPurchased: 5 });
    const { container } = render(
      <TeamSeatsPage
        service={createService({ reconcileSeats })}
        organizationPort={createOrganizationPort([member('user-1', 'Alice')])}
        capabilities={FULL_CAPABILITIES}
        locale="en-US"
        onOpenSubscription={vi.fn()}
      />,
    );

    expect(await screen.findByText('Seat #1')).toBeTruthy();
    expect(container.querySelector('.ea-seats-page .ea-message[role="status"]')).toBeNull();

    fireEvent.click(moreAction('Reconcile seats'));
    await waitFor(() => expect(document.querySelector('.ea-toast.is-error')).toBeTruthy());
    const failureToast = document.querySelector('.ea-toast.is-error');
    expect(failureToast?.getAttribute('role')).toBe('alert');
    expect(failureToast?.textContent).toContain('The operation failed. Try again later.');
    expect(container.querySelector('.ea-seats-page > .ea-message.is-error')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'More actions' }).hasAttribute('disabled')).toBe(false));

    fireEvent.click(moreAction('Reconcile seats'));
    await waitFor(() => expect(document.querySelector('.ea-toast.is-success')).toBeTruthy());
    expect(document.querySelector('.ea-toast.is-success')?.textContent).toContain('Seat reconciliation completed.');
    expect(container.querySelector('.ea-seats-page .ea-message[role="status"]')).toBeNull();
  });
});
