import { describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminTeamSubscriptionService } from '../src/services/teamSubscriptionService.ts';
import { createEnterpriseAdminTeamSubscriptionPort } from '../src/teamSubscriptionPort.ts';

const overview = {
  organizationId: 'org-1',
  organizationBindingStatus: 'bound',
  hasSubscription: true,
  planName: 'Team Basic',
  status: 'active',
  seatsPurchased: 5,
  seatsUsed: 2,
  seatsAvailable: 3,
  seatPolicy: 'strict',
  autoAssignSeat: false,
};

const packageOption = {
  id: 'pkg-year',
  packageGroupId: 'group-year',
  name: 'Team Basic Annual',
  planId: 'plan-basic',
  planName: 'Team Basic',
  planRank: '1',
  price: '99',
  originalPrice: '109',
  recurrenceCycle: 'year',
  durationDays: '365',
  seatMin: '3',
  seatMax: '100',
  seatPointsAmount: '5000',
  recommended: true,
  sortWeight: '1',
};

function createService(overrides: Record<string, unknown> = {}) {
  return {
    getSubscription: vi.fn(async () => overview),
    listSeats: vi.fn(async (query: { page?: number; pageSize?: number }) => ({
      items: [{ userId: 'user-1', membershipId: 'm-1', seatNo: 1, assignedAt: '2026-12-01T00:00:00Z' }],
      total: 1,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 100,
      hasMore: false,
    })),
    assignSeat: vi.fn(async (userId: string) => ({ userId, seatNo: 2, assignedAt: '2026-12-17T00:00:00Z' })),
    revokeSeat: vi.fn(async () => undefined),
    updateSeatPolicy: vi.fn(async (command: Record<string, unknown>) => ({ ...overview, ...command })),
    reconcileSeats: vi.fn(async () => ({ revokedCount: 0, seatsUsed: 2, seatsPurchased: 5 })),
    allocateSeats: vi.fn(async () => [{ userId: 'user-2', seatNo: 2, assignedAt: '2026-12-17T00:00:00Z' }]),
    listTeamPackages: vi.fn(async () => [packageOption]),
    listTeamPackageGroups: vi.fn(async () => [{
      id: 'group-year',
      name: '连续包年',
      description: '9.7折',
      billingCycle: 'year',
      durationDays: '365',
      packages: [packageOption],
    }]),
    startCheckout: vi.fn(async (input: Record<string, unknown>) => ({
      status: 'pending' as const,
      orderId: 'order-1',
      qrCode: 'weixin://pay/1',
      amountCny: typeof input.seats === 'number' ? input.seats * 99 : 297,
    })),
    getCheckoutStatus: vi.fn(async (orderId: string) => ({ status: 'completed' as const, orderId })),
    ...overrides,
  } as unknown as EnterpriseAdminTeamSubscriptionService;
}

function createPort(options: {
  service?: EnterpriseAdminTeamSubscriptionService;
  teamSubscription?: { bind: ReturnType<typeof vi.fn> };
  roster?: { list: ReturnType<typeof vi.fn> };
  organizationName?: string;
  seatCapabilities?: { read: boolean; manage: boolean; export: boolean; subscriptionRead: boolean } | null;
} = {}) {
  const service = options.service ?? createService();
  const teamSubscription = options.teamSubscription ?? { bind: vi.fn(async () => overview) };
  const roster = options.roster ?? {
    list: vi.fn(async () => ({
      items: [{
        userId: 'user-1',
        membershipId: 'm-1',
        membershipKind: 'owner',
        username: 'alice',
        email: 'alice@example.com',
        displayName: 'Alice',
      }],
      pageInfo: { page: 1, pageSize: 200, totalItems: '1', hasMore: false },
    })),
  };
  return {
    port: createEnterpriseAdminTeamSubscriptionPort({
      service,
      teamSubscription: teamSubscription as never,
      organizationId: 'org-1',
      organizationName: options.organizationName ?? 'Acme',
      roster: roster as never,
      ...(options.seatCapabilities === null
        ? {}
        : {
            seatCapabilities: options.seatCapabilities ?? {
              read: true,
              manage: true,
              export: true,
              subscriptionRead: true,
            },
          }),
    }),
    service,
    teamSubscription,
    roster,
  };
}

describe('createEnterpriseAdminTeamSubscriptionPort', () => {
  it('exposes the one organization from the verified session and never offers a picker', async () => {
    const { port } = createPort();
    expect(await port.getOverview()).toEqual(overview);
    expect(await port.listOwnMemberships()).toEqual([
      { organizationId: 'org-1', isPrimary: true, role: 'admin', status: 'active' },
    ]);
    expect(await port.loadOrganizationName('org-1')).toBe('Acme');
    expect(await port.loadOrganizationName('org-2')).toBeUndefined();
  });

  it('maps the membership package groups and package rows to the shared team design', async () => {
    const { port, service } = createPort();
    const packages = await port.listPackages();
    expect(packages[0]!).toMatchObject({
      id: 'pkg-year',
      packageGroupId: 'group-year',
      planId: 'plan-basic',
      planName: 'Team Basic',
      price: '99',
      recurrenceCycle: 'year',
      seatMin: '3',
      seatPointsAmount: '5000',
    });
    const groups = await port.listPackageGroups();
    expect(groups[0]!).toMatchObject({
      id: 'group-year',
      name: '连续包年',
      description: '9.7折',
      billingCycle: 'year',
      durationDays: '365',
    });
    expect(groups[0]!.packages[0]!.id).toBe('pkg-year');
    expect(service.listTeamPackageGroups).toHaveBeenCalled();
  });

  it('lists seat assignments across pages and maps the IAM roster', async () => {
    const { port, service, roster } = createPort();
    const assignments = await port.listSeatAssignments(10);
    expect(assignments).toHaveLength(1);
    expect(assignments[0]!.userId).toBe('user-1');
    expect(service.listSeats).toHaveBeenCalledWith({ page: 1, pageSize: 100 });

    const rosterPage = await port.listRosterPage({ organizationId: 'org-1', page: 2, pageSize: 50, q: ' ali ' });
    expect(rosterPage.items[0]!).toEqual({
      userId: 'user-1',
      membershipId: 'm-1',
      membershipKind: 'owner',
      displayName: 'Alice',
      username: 'alice',
      email: 'alice@example.com',
    });
    expect(rosterPage.total).toBe(1);
    expect(roster.list).toHaveBeenCalledWith({
      organizationId: 'org-1',
      page: 2,
      pageSize: 50,
      q: 'ali',
    });
  });

  it('delegates seat operations and the order-owned checkout unchanged', async () => {
    const { port, service } = createPort();
    await port.assignSeat('user-2');
    await port.revokeSeat('user-2');
    await port.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: true });
    await port.reconcileSeats();
    await port.allocateSeats();

    expect(service.assignSeat).toHaveBeenCalledWith('user-2');
    expect(service.revokeSeat).toHaveBeenCalledWith('user-2');
    expect(service.updateSeatPolicy).toHaveBeenCalledWith({
      seatPolicy: 'strict',
      autoAssignSeat: true,
    });
    expect(service.reconcileSeats).toHaveBeenCalled();
    expect(service.allocateSeats).toHaveBeenCalled();

    const payment = await port.startCheckout({ action: 'purchase', packageId: 'pkg-year', seats: 3 });
    expect(payment.orderId).toBe('order-1');
    expect(service.startCheckout).toHaveBeenCalledWith({
      action: 'purchase',
      packageId: 'pkg-year',
      seats: 3,
    });
    await port.startCheckout({ action: 'add_seats', packageId: 'pkg-year', seats: 5 });
    expect(service.startCheckout).toHaveBeenLastCalledWith({
      action: 'add_seats',
      packageId: 'pkg-year',
      seats: 5,
    });
    await port.startCheckout({ action: 'renew', packageId: 'pkg-year', seats: 3 });
    expect(service.startCheckout).toHaveBeenLastCalledWith({
      action: 'renew',
      packageId: 'pkg-year',
      seats: 3,
    });
    await port.startCheckout({ action: 'upgrade', packageId: 'pkg-year', seats: 3 });
    expect(service.startCheckout).toHaveBeenLastCalledWith({
      action: 'upgrade',
      packageId: 'pkg-year',
      seats: 3,
    });
    const status = await port.getCheckoutStatus('order-1');
    expect(status.status).toBe('completed');
  });

  it('binds only the current organization and refuses account-level organization switching', async () => {
    const { port, teamSubscription } = createPort();
    await port.bindOrganization('org-1');
    expect(teamSubscription.bind).toHaveBeenCalledWith({ organizationId: 'org-1' });
    await expect(port.bindOrganization('org-2')).rejects.toMatchObject({ reason: 'organization_sign_in_required' });
    await expect(port.switchOrganization('org-2')).rejects.toMatchObject({ reason: 'organization_sign_in_required' });
  });

  it('issues no seat or roster calls and refuses mutations when no seat capability is granted', async () => {
    const { port, service, roster } = createPort({ seatCapabilities: null });
    expect(await port.listSeatAssignments(10)).toEqual([]);
    expect(await port.listRosterPage({ organizationId: 'org-1', page: 1, pageSize: 20 })).toMatchObject({
      items: [],
      total: 0,
      hasMore: false,
    });
    expect(service.listSeats).not.toHaveBeenCalled();
    expect(roster.list).not.toHaveBeenCalled();
    await expect(port.assignSeat('user-2')).rejects.toMatchObject({ reason: 'seat_management_forbidden' });
    await expect(port.revokeSeat('user-2')).rejects.toMatchObject({ reason: 'seat_management_forbidden' });
    await expect(port.allocateSeats()).rejects.toMatchObject({ reason: 'seat_management_forbidden' });
    expect(service.assignSeat).not.toHaveBeenCalled();
  });

  it('derives the composed role from seat manage permission instead of fabricating admin', async () => {
    const none = await createPort({ seatCapabilities: null }).port.listOwnMemberships();
    expect(none).toEqual([{ organizationId: 'org-1', isPrimary: true, status: 'active' }]);

    const readOnly = await createPort({
      seatCapabilities: { read: true, manage: false, export: false, subscriptionRead: false },
    }).port.listOwnMemberships();
    expect(readOnly[0]?.role).toBeUndefined();

    const manager = await createPort({
      seatCapabilities: { read: false, manage: true, export: false, subscriptionRead: false },
    }).port.listOwnMemberships();
    expect(manager[0]?.role).toBe('admin');
  });
});
