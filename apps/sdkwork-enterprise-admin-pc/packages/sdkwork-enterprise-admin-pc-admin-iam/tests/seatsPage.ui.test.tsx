// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationDepartment, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminIamService, IamEnterpriseOrder, IamEnterpriseSeat } from '../src/services/enterpriseAdminIamService.ts';
import { SeatsPage } from '../src/pages/SeatsPage.tsx';

vi.mock('../src/hooks/useSessionTenant.ts', () => ({
  useSessionTenant: () => ({ signedIn: true, tenantId: 'tenant-1' }),
  useSessionPermissionScopes: () => ['iam.enterprise_orders.manage', 'iam.enterprise_seats.export'],
}));

const order: IamEnterpriseOrder = {
  id: 'order-1', orderNo: 'EO-1001', applicationId: 'app-1', enterpriseTenantId: 'tenant-1',
  enterpriseOrganizationId: 'org-1', enterpriseName: 'Example', authorizationMode: 'seat',
  seatName: 'Professional', managementScope: 'tenant', seatCount: 10, durationMonths: 12,
  orderStatus: 'active', expiresAt: '2027-11-28T00:00:00Z',
};
const seat: IamEnterpriseSeat = {
  id: 'seat-1', orderId: order.id, applicationId: order.applicationId, userId: 'user-1',
  displayName: 'Alice', oneIdId: 'alice@example.com', organizationId: 'org-1', departmentId: 'dept-1',
  departmentName: 'Product', allocationMethod: 'manual', policyId: null, blacklisted: false,
  seatStatus: 'active', assignedBy: 'admin', assignedAt: '2026-11-28T09:00:00Z', releasedBy: null, releasedAt: null,
};
const members = ['Bob', 'Carol'].map((name, index) => ({
  id: `user-${index + 2}`, name, username: name.toLowerCase(), email: `${name.toLowerCase()}@example.com`,
  phone: '', status: 'active' as const, departmentIds: ['dept-1'], lastActiveAt: '', updatedAt: '',
}));

function createService() {
  return {
    listEnterpriseOrders: vi.fn(async () => ({ items: [order], total: 1, page: 1, pageSize: 20 })),
    listSeats: vi.fn(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }, status?: string) => ({
      items: status === 'released' ? [] : query.page === 1 ? [seat] : [], total: status === 'released' ? 0 : 1, page: query.page, pageSize: query.pageSize,
    })),
    listSeatPolicies: vi.fn(async (query: { page: number; pageSize: number }) => ({ items: [], total: 0, page: query.page, pageSize: query.pageSize })),
    listSeatBlacklist: vi.fn(async (query: { page: number; pageSize: number }) => ({ items: [], total: 0, page: query.page, pageSize: query.pageSize })),
    assignSeat: vi.fn(async (_tenantId: string, _orderId: string, userId: string) => ({ ...seat, id: `seat-${userId}`, userId, displayName: userId === 'user-2' ? 'Bob' : 'Carol' })),
    bulkReleaseSeats: vi.fn(async () => ({ items: [{ seatId: seat.id, success: true }], allOrNothing: true as const })),
    releaseSeat: vi.fn(async () => undefined),
    createSeatPolicy: vi.fn(async () => ({ id: 'policy-1' })),
    updateSeatPolicy: vi.fn(async () => ({ id: 'policy-1' })),
    deleteSeatPolicy: vi.fn(async () => undefined),
    addSeatBlacklistEntry: vi.fn(async () => ({ id: 'block-1' })),
    removeSeatBlacklistEntry: vi.fn(async () => undefined),
    exportSeats: vi.fn(async () => ({ fileName: 'seats.csv', csv: 'name\nAlice' })),
    updateEnterpriseOrder: vi.fn(async () => order),
  };
}

const listDepartments = vi.fn(async (): Promise<readonly OrganizationDepartment[]> => [{ id: 'dept-1', name: 'Product', parentId: null, sortOrder: 0, memberCount: 3, updatedAt: '' }]);
const organizationPort = {
  listDepartments,
  listMembers: vi.fn(async (query: { page: number; pageSize: number }) => ({ items: members, total: members.length, page: query.page, pageSize: query.pageSize })),
} as unknown as OrganizationPort;

afterEach(cleanup);

describe('seat management workspace', () => {
  it('supports keyboard tabs and confirms bulk release through the service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all seats on this page: Alice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk release (1)' }));
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.bulkReleaseSeats).toHaveBeenCalledWith('tenant-1', 'order-1', { items: [{ seatId: 'seat-1' }] }));

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Assigned members' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Department policies' }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps partial assignment feedback and processes every selected member', async () => {
    const service = createService();
    service.assignSeat.mockRejectedValueOnce(new Error('seat already assigned'));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Assign seat' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Bob/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Carol/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm assignment' }));
    expect(await screen.findByText(/1 members processed; 1 failed/)).toBeTruthy();
    expect(service.assignSeat).toHaveBeenCalledTimes(2);
  });

  it('keeps orphan departments selectable instead of hiding them', async () => {
    listDepartments.mockResolvedValueOnce([
      { id: 'orphan', name: 'Unlinked department', parentId: 'missing-parent', sortOrder: 0, memberCount: 1, updatedAt: '' },
    ]);
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: '+ Add policy' }))[0]!);
    expect(await screen.findByRole('option', { name: 'Unlinked department' })).toBeTruthy();
  });

  it('creates a department policy through the injected IAM service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: '+ Add policy' }))[0]!);
    fireEvent.change(screen.getByRole('combobox', { name: 'Department' }), { target: { value: 'dept-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(service.createSeatPolicy).toHaveBeenCalledWith('tenant-1', 'order-1', { departmentId: 'dept-1', allocationType: 'auto' }));
  });
});
