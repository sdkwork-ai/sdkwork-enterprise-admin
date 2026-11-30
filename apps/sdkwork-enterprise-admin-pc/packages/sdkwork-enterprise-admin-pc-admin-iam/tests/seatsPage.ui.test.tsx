// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationDepartment, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminIamService, IamEnterpriseOrder, IamEnterpriseSeat, IamEnterpriseSeatPolicy } from '../src/services/enterpriseAdminIamService.ts';
import { SeatsPage } from '../src/pages/SeatsPage.tsx';
import { canReleaseSeat } from '../src/seatView.ts';

vi.mock('../src/hooks/useSessionTenant.ts', () => ({
  useSessionTenant: () => ({ signedIn: true, tenantId: 'tenant-1' }),
  useSessionPermissionScopes: () => ['iam.enterprise_orders.manage', 'iam.enterprise_seats.export'],
}));

const order: IamEnterpriseOrder = {
  id: 'order-1', orderNo: 'EO-1001', applicationId: 'app-1', enterpriseTenantId: 'tenant-1',
  enterpriseOrganizationId: 'org-1', enterpriseName: 'Example', authorizationMode: 'seat',
  seatName: 'Professional', managementScope: 'tenant', seatCount: 10, activeSeatCount: 0, durationMonths: 12,
  orderStatus: 'active', expiresAt: '2027-11-28T00:00:00Z', cancellationReason: null,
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
    listSeatPolicies: vi.fn(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }): Promise<{ items: IamEnterpriseSeatPolicy[]; total: number; page: number; pageSize: number }> => ({ items: [], total: 0, page: query.page, pageSize: query.pageSize })),
    listSeatBlacklist: vi.fn(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }) => ({ items: [], total: 0, page: query.page, pageSize: query.pageSize })),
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
  it('opens consumption only for the selected seat through the injected renderer', async () => {
    const service = createService();
    const renderSeatConsumption = vi.fn((selected: IamEnterpriseSeat) => <div>Consumption for {selected.id}</div>);
    const view = render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={['*']} renderSeatConsumption={renderSeatConsumption} />);
    fireEvent.click(await screen.findByRole('button', { name: 'View consumption: Alice' }));
    expect(await screen.findByText('Consumption for seat-1')).toBeTruthy();
    expect(renderSeatConsumption).toHaveBeenCalledWith(seat, expect.any(Function));
    view.rerender(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    expect(screen.queryByRole('button', { name: 'View consumption: Alice' })).toBeNull();
  });

  it('supports keyboard tabs and confirms bulk release through the service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByLabelText('Select all seats on this page: Alice'));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk release (1)' }));
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.bulkReleaseSeats).toHaveBeenCalledWith('tenant-1', 'order-1', { items: [{ seatId: 'seat-1' }] }));

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Assigned members' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Department policies' }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps partial assignment feedback and processes every selected member', async () => {
    const service = createService();
    service.assignSeat.mockRejectedValueOnce(new Error('seat already assigned'));
    const view = render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Assign seat' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Bob/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Carol/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm assignment' }));
    expect(await screen.findByText(/1 members processed; 1 failed/)).toBeTruthy();
    expect(service.assignSeat).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(service.listSeatBlacklist).toHaveBeenCalledTimes(2));
    const loads = service.listSeats.mock.calls.length;
    view.rerender(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="zh-CN" permissionScopes={["*"]} />);
    expect(await screen.findByText(/已成功处理 1 人，1 人失败：Bob: 操作失败/)).toBeTruthy();
    expect(screen.queryByText(/1 members processed; 1 failed/)).toBeNull();
    expect(service.listSeats).toHaveBeenCalledTimes(loads);
  });

  it('surfaces department loading failures instead of hiding them', async () => {
    listDepartments.mockRejectedValueOnce(new Error('department unavailable'));
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Operation failed'));
  });

  it('keeps orphan departments selectable instead of hiding them', async () => {
    listDepartments.mockResolvedValueOnce([
      { id: 'orphan', name: 'Unlinked department', parentId: 'missing-parent', sortOrder: 0, memberCount: 1, updatedAt: '' },
    ]);
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: '+ Add policy' }))[0]!);
    expect(await screen.findByRole('option', { name: 'Unlinked department' })).toBeTruthy();
  });

  it('allows login-policy seats to be released individually', () => {
    expect(canReleaseSeat({ ...seat, allocationMethod: 'department_login' })).toBe(true);
    expect(canReleaseSeat({ ...seat, allocationMethod: 'department_auto' })).toBe(false);
  });

  it('keeps the confirmed batch selection when a release fails', async () => {
    const service = createService();
    service.bulkReleaseSeats.mockRejectedValueOnce(new Error('temporary failure'));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByLabelText('Select all seats on this page: Alice'));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk release (1)' }));
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await screen.findByText('Operation failed');
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.bulkReleaseSeats).toHaveBeenCalledTimes(2));
    expect(service.bulkReleaseSeats).toHaveBeenLastCalledWith('tenant-1', 'order-1', { items: [{ seatId: 'seat-1' }] });
  });

  it('uses the complete policy catalog for names and cross-page conflict checks', async () => {
    const service = createService();
    const policyCatalog = Array.from({ length: 101 }, (_, index) => ({
      id: `policy-${index + 1}`,
      tenantId: 'tenant-1',
      orderId: order.id,
      applicationId: order.applicationId,
      organizationId: order.enterpriseOrganizationId,
      departmentId: index === 100 ? 'dept-1' : `dept-${index + 2}`,
      departmentName: `Policy ${index + 1}`,
      allocationType: index === 100 ? 'login' as const : 'auto' as const,
      createdBy: 'admin',
      createdAt: '2026-11-28T09:00:00Z',
      updatedAt: '2026-11-28T09:00:00Z',
    }));
    service.listSeats.mockImplementation(async (_tenantId, _orderId, query, status) => ({
      items: status === 'released' ? [] : query.page === 1 ? [{ ...seat, allocationMethod: 'department_login', policyId: 'policy-101' }] : [],
      total: status === 'released' ? 0 : 1,
      page: query.page,
      pageSize: query.pageSize,
    }));
    service.listSeatPolicies.mockImplementation(async (_tenantId, _orderId, query) => {
      const start = (query.page - 1) * query.pageSize;
      return { items: policyCatalog.slice(start, start + query.pageSize), total: policyCatalog.length, page: query.page, pageSize: query.pageSize };
    });
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    await waitFor(() => expect(service.listSeatPolicies).toHaveBeenCalledWith('tenant-1', 'order-1', { page: 2, pageSize: 100 }));
    expect(await screen.findByText('Policy 101')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: '+ Add policy' }))[0]!);
    fireEvent.change(screen.getByRole('combobox', { name: 'Department' }), { target: { value: 'dept-1' } });
    expect(await screen.findByText(/This department conflicts with “Policy 101”/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('fails closed when the complete policy catalog cannot be loaded', async () => {
    const service = createService();
    service.listSeatPolicies.mockRejectedValue(new Error('catalog unavailable'));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    expect(await screen.findByText(/Operation failed/)).toBeTruthy();
    for (const button of screen.getAllByRole('button', { name: '+ Add policy' })) {
      expect(button).toHaveProperty('disabled', true);
    }
  });

  it('creates a department policy through the injected IAM service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: '+ Add policy' }))[0]!);
    fireEvent.change(screen.getByRole('combobox', { name: 'Department' }), { target: { value: 'dept-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(service.createSeatPolicy).toHaveBeenCalledWith('tenant-1', 'order-1', { departmentId: 'dept-1', allocationType: 'auto' }));
  });
});
