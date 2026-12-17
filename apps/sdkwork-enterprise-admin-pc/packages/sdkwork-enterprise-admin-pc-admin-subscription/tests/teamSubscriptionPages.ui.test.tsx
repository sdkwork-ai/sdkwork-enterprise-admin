import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { OrganizationMember, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  type EnterpriseAdminTeamSubscriptionService,
  type TeamSubscriptionPackageOption,
} from '../src/index.ts';
import { TeamSubscriptionPage } from '../src/pages/TeamSubscriptionPage.tsx';
import { TeamSeatsPage } from '../src/pages/TeamSeatsPage.tsx';

afterEach(cleanup);

const overview = {
  organizationId: 'org-1',
  organizationBindingStatus: 'bound' as const,
  hasSubscription: true,
  planName: 'Team',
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

const teamPackage: TeamSubscriptionPackageOption = {
  id: '1002',
  name: 'Team Annual',
  planName: 'Team',
  planRank: '2',
  price: '99',
  recurrenceCycle: 'year',
  durationDays: '365',
  seatMin: '2',
  seatMax: '100',
  seatPointsAmount: '5000',
  recommended: true,
  sortWeight: '2',
};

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
    listTeamPackages: vi.fn(async () => [teamPackage]),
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

describe('TeamSubscriptionPage', () => {
  it('renders the organization Token Plan team subscription from membership', async () => {
    const service = createService();
    render(<TeamSubscriptionPage service={service} locale="en-US" />);
    expect(await screen.findByText('Team')).toBeTruthy();
    expect(screen.getByText('Seats purchased')).toBeTruthy();
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add seats' })).toBeTruthy();
  });

  it('shows the empty state and buys seats through the order-owned checkout', async () => {
    const service = createService({
      getSubscription: vi.fn(async () => emptyOverview),
    });
    render(<TeamSubscriptionPage service={service} locale="en-US" />);
    const cta = await screen.findAllByRole('button', { name: 'Subscribe now' });
    fireEvent.click(cta[0]!);

    expect(await screen.findByText('Subscribe to Token Plan for this enterprise')).toBeTruthy();
    expect((await screen.findAllByText(/Team Annual/u)).length).toBeGreaterThan(0);
    const seatInput = screen.getByRole('spinbutton');
    fireEvent.change(seatInput, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));

    await waitFor(() => expect(service.startCheckout).toHaveBeenCalledWith({
      action: 'purchase',
      packageId: '1002',
      seats: 3,
    }));
    expect(await screen.findByText('Pay for the Token Plan enterprise subscription')).toBeTruthy();
  });
});

describe('TeamSeatsPage', () => {
  it('lists seats and assigns, releases, reconciles, allocates and updates the policy', async () => {
    const service = createService();
    const organizationPort = createOrganizationPort([
      member('user-1', 'Alice'),
      member('user-2', 'Bob'),
    ]);
    render(<TeamSeatsPage service={service} organizationPort={organizationPort} locale="en-US" />);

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

  it('shows the no-subscription state with a subscribe action', async () => {
    const service = createService({
      getSubscription: vi.fn(async () => emptyOverview),
      listSeats: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    });
    render(
      <TeamSeatsPage
        service={service}
        organizationPort={createOrganizationPort([])}
        locale="en-US"
      />,
    );
    expect(await screen.findByText('No Token Plan enterprise subscription yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Subscribe now' })).toBeTruthy();
  });
});
