import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { OrganizationMember, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { SdkworkTeamSubscriptionPort } from '@sdkwork/membership-pc-subscription/team';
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
};

const emptyOverview = {
  organizationId: 'org-1',
  hasSubscription: false,
  seatsPurchased: 0,
  seatsUsed: 0,
  seatsAvailable: 0,
  seatPolicy: 'strict' as const,
  autoAssignSeat: false,
};

const seats = [
  { userId: 'user-1', membershipId: 'm-1', seatNo: 1, assignedAt: '2026-12-01T00:00:00Z' },
];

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
    listSeats: vi.fn(async () => ({ items: seats, total: seats.length, page: 1, pageSize: 100 })),
    assignSeat: vi.fn(async (userId: string) => ({ userId, seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' })),
    revokeSeat: vi.fn(async () => undefined),
    updateSeatPolicy: vi.fn(async (command: { seatPolicy: 'strict' | 'flex_overflow'; autoAssignSeat: boolean }) => ({
      ...overview,
      ...command,
    })),
    reconcileSeats: vi.fn(async () => ({ revokedCount: 0, seatsUsed: 2, seatsPurchased: 5 })),
    allocateSeats: vi.fn(async () => [{ userId: 'user-2', seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' }]),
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

function createOrganizationPort(items: readonly OrganizationMember[]): OrganizationPort {
  return {
    listMembers: vi.fn(async () => ({ items, total: items.length, page: 1, pageSize: 200 })),
  } as unknown as OrganizationPort;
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
  it('lists seats and assigns, releases, reconciles, allocates and updates the policy', async () => {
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
        locale="en-US"
        onOpenSubscription={onOpenSubscription}
      />,
    );

    expect(await screen.findByText('Alice')).toBeTruthy();
    expect(screen.getByText('Seat #1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Assign seat' }));
    expect(await screen.findByText('Bob')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Assign seat' }).at(-1)!);
    await waitFor(() => expect(service.assignSeat).toHaveBeenCalledWith('user-2'));

    fireEvent.click(screen.getByRole('button', { name: 'Reconcile seats' }));
    await waitFor(() => expect(service.reconcileSeats).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Allocate free seats' }));
    await waitFor(() => expect(service.allocateSeats).toHaveBeenCalled());

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'flex_overflow' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Save seat policy' }));
    await waitFor(() => expect(service.updateSeatPolicy).toHaveBeenCalledWith({
      seatPolicy: 'flex_overflow',
      autoAssignSeat: true,
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Release' }));
    expect(await screen.findByText('Release this seat?')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirm' }).at(-1)!);
    await waitFor(() => expect(service.revokeSeat).toHaveBeenCalledWith('user-1'));
  });

  it('sends subscription actions to the shared team package page', async () => {
    const service = createService({
      getSubscription: vi.fn(async () => emptyOverview),
      listSeats: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    });
    const onOpenSubscription = vi.fn();
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([])}
        locale="en-US"
        onOpenSubscription={onOpenSubscription}
      />,
    );
    expect(await screen.findByText('No Token Plan enterprise subscription yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe now' }));
    expect(onOpenSubscription).toHaveBeenCalled();
  });
});
