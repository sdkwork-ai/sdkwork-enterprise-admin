// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationDepartment, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminIamService, IamEnterpriseOrder, IamEnterpriseSeat, IamEnterpriseSeatBlacklistEntry, IamEnterpriseSeatPolicy } from '../src/services/enterpriseAdminIamService.ts';
import { SeatsPage } from '../src/pages/SeatsPage.tsx';
import { canReleaseSeat } from '../src/seatView.ts';

const order: IamEnterpriseOrder = {
  id: 'order-1', orderNo: 'EO-1001', tenantId: 'publisher-1', applicationId: 'app-1', enterpriseTenantId: 'tenant-1',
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
    listSeatBlacklist: vi.fn(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }): Promise<{ items: IamEnterpriseSeatBlacklistEntry[]; total: number; page: number; pageSize: number }> => ({ items: [], total: 0, page: query.page, pageSize: query.pageSize })),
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
    subscribeEnterpriseOrder: vi.fn(async () => order),
    listEnterpriseApplications: vi.fn(async (_tenantId: string, query: { page: number; pageSize: number }): Promise<{ items: { publisherTenantId: string; applicationId: string; displayName: string }[]; total: number; page: number; pageSize: number }> => ({
      items: [{ publisherTenantId: 'tenant-1', applicationId: 'app-1', displayName: 'App One' }],
      total: 1, page: query.page, pageSize: query.pageSize,
    })),
    listOrderEvents: vi.fn(async (_tenantId: string, _applicationId: string, _orderId: string, query: { page: number; pageSize: number }) => ({
      items: [{ id: 'ev-1', orderId: order.id, eventType: 'seat_assigned', actorKind: 'enterprise_admin' as const, actorId: 'admin', payload: {}, createdAt: '2026-11-28T09:00:00Z' }],
      total: 1, page: query.page, pageSize: query.pageSize,
    })),
  };
}

const listDepartments = vi.fn(async (): Promise<readonly OrganizationDepartment[]> => [{ id: 'dept-1', name: 'Product', parentId: null, sortOrder: 0, memberCount: 3, updatedAt: '' }]);
const organizationPort = {
  listDepartments,
  listMembers: vi.fn(async (query: { page: number; pageSize: number }) => ({ items: members, total: members.length, page: query.page, pageSize: query.pageSize })),
} as unknown as OrganizationPort;

afterEach(cleanup);

describe('seat management workspace', () => {
  it('confirms a single release with the screenshot copy', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Release' }));
    expect(await screen.findByText('Release seat')).toBeTruthy();
    expect(screen.getByText(/will release all assigned seats/)).toBeTruthy();
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.releaseSeat).toHaveBeenCalledWith('tenant-1', 'order-1', 'seat-1'));
  });

  it('supports keyboard tabs and confirms bulk release through the service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByLabelText('Select all seats on this page: Alice'));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk release (1)' }));
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.bulkReleaseSeats).toHaveBeenCalledWith('tenant-1', 'order-1', { items: [{ seatId: 'seat-1' }] }));

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Assigned members' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Department policies' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Department policies' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Assigned members' }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps partial assignment feedback and processes every selected member', async () => {
    const service = createService();
    service.assignSeat.mockRejectedValueOnce(new Error('seat already assigned'));
    const view = render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Assign seat' }));
    fireEvent.click(await screen.findByRole('button', { name: /Designated members/ }));
    expect(await screen.findByText('Assign designated members')).toBeTruthy();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Bob/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Carol/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Assign now' }));
    expect(await screen.findByText(/1 members processed; 1 failed/)).toBeTruthy();
    expect(service.assignSeat).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(service.listSeatBlacklist).toHaveBeenCalledTimes(2));
    const loads = service.listSeats.mock.calls.length;
    view.rerender(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="zh-CN" tenantId="tenant-1" permissionScopes={["*"]} />);
    // Toasts are dispatched snapshots: switching locale does not re-resolve already-shown text.
    expect(await screen.findByText(/1 members processed; 1 failed/)).toBeTruthy();
    expect(service.listSeats).toHaveBeenCalledTimes(loads);
  });

  it('surfaces department loading failures instead of hiding them', async () => {
    listDepartments.mockRejectedValueOnce(new Error('department unavailable'));
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Operation failed'));
  });

  it('keeps orphan departments selectable instead of hiding them', async () => {
    listDepartments.mockResolvedValueOnce([
      { id: 'orphan', name: 'Unlinked department', parentId: 'missing-parent', sortOrder: 0, memberCount: 1, updatedAt: '' },
    ]);
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add policy' }))[0]!);
    expect(await screen.findByRole('checkbox', { name: /Unlinked department/ })).toBeTruthy();
  });

  it('allows login-policy seats to be released individually', () => {
    expect(canReleaseSeat({ ...seat, allocationMethod: 'department_login' })).toBe(true);
    expect(canReleaseSeat({ ...seat, allocationMethod: 'department_auto' })).toBe(false);
  });

  it('keeps the confirmed batch selection when a release fails', async () => {
    const service = createService();
    service.bulkReleaseSeats.mockRejectedValueOnce(new Error('temporary failure'));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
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
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    await waitFor(() => expect(service.listSeatPolicies).toHaveBeenCalledWith('tenant-1', 'order-1', { page: 2, pageSize: 100 }));
    fireEvent.click(screen.getByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add policy' }))[0]!);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Product/ }));
    expect(await screen.findByText(/This department conflicts with “Policy 101”/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('fails closed when the complete policy catalog cannot be loaded', async () => {
    const service = createService();
    service.listSeatPolicies.mockRejectedValue(new Error('catalog unavailable'));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    expect(await screen.findByText(/Operation failed/)).toBeTruthy();
    for (const button of screen.getAllByRole('button', { name: 'Add policy' })) {
      expect(button).toHaveProperty('disabled', true);
    }
  });

  it('creates a department policy through the injected IAM service', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={["*"]} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add policy' }))[0]!);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Product/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(service.createSeatPolicy).toHaveBeenCalledWith('tenant-1', 'order-1', { departmentId: 'dept-1', allocationType: 'auto' }));
  });

  it('pools every seat subscription and switches orders from the pool cards', async () => {
    const service = createService();
    const second: IamEnterpriseOrder = {
      ...order, id: 'order-2', orderNo: 'EO-1002', seatName: 'Basic', seatCount: 5, activeSeatCount: 5,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };
    service.listEnterpriseOrders.mockResolvedValue({ items: [order, second], total: 2, page: 1, pageSize: 100 });
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    expect(await screen.findByText('2 subscriptions')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Basic/ }));
    expect(await screen.findByRole('heading', { name: 'Basic' })).toBeTruthy();
    expect(await screen.findByText(/This subscription expires in \d+ days/)).toBeTruthy();
    expect(screen.getByText(/Seats are full/)).toBeTruthy();
  });

  it('opens a subscription from the unsubscribed state through the subscribe dialog', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 100 });
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    expect(await screen.findByText('No seat subscription yet')).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Subscribe now' }))[0]!);
    expect(await screen.findByText('App One')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Seat count'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open subscription' }));
    await waitFor(() => expect(service.subscribeEnterpriseOrder).toHaveBeenCalledWith('tenant-1', {
      publisherTenantId: 'tenant-1', applicationId: 'app-1', seatName: 'App One', seatCount: 5, durationMonths: 12,
    }));
    expect(await screen.findByText('Seat subscription opened.')).toBeTruthy();
  });

  it('keeps the subscribe action disabled without the manage permission', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 100 });
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['iam.enterprise_orders.read']} />);
    const buttons = await screen.findAllByRole('button', { name: 'Subscribe now' }) as HTMLButtonElement[];
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button.disabled).toBe(true);
  });

  it('shows the enterprise overview sentence and scoped-admin variant', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    expect(await screen.findByText(/Organization-wide: 0 of 10 seats assigned, 10 available/)).toBeTruthy();
    cleanup();
    const scopedService = createService();
    scopedService.listEnterpriseOrders.mockResolvedValue({ items: [{ ...order, managementScope: 'department', scopedActiveSeatCount: 1 }], total: 1, page: 1, pageSize: 100 });
    render(<SeatsPage service={scopedService as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    expect(await screen.findByText(/Within your management scope: 1 seats assigned, 10 seats available organization-wide/)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Department policies' })).toBeNull();
    expect(screen.getByText('Assigned seats')).toBeTruthy();
  });

  it('assigns through the department chooser with the multi-select policy dialog', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Assign seat' }));
    fireEvent.click(await screen.findByRole('button', { name: /Designated departments/ }));
    expect(await screen.findByText('Assign departments')).toBeTruthy();
    expect(screen.getByText('10 seats available')).toBeTruthy();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Product/ }));
    expect(screen.getByText('1 departments selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(service.createSeatPolicy).toHaveBeenCalledWith('tenant-1', 'order-1', { departmentId: 'dept-1', allocationType: 'auto' }));
  });

  it('batch-deletes department policies with the release disposition', async () => {
    const service = createService();
    const policy: IamEnterpriseSeatPolicy = {
      id: 'policy-1', tenantId: 'tenant-1', orderId: order.id, applicationId: order.applicationId,
      organizationId: order.enterpriseOrganizationId, departmentId: 'dept-1', departmentName: 'Product',
      allocationType: 'auto', createdBy: 'admin', createdAt: '2026-11-28T09:00:00Z', updatedAt: '2026-11-28T09:00:00Z',
    };
    service.listSeatPolicies.mockResolvedValue({ items: [policy], total: 1, page: 1, pageSize: 20 });
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    expect(await screen.findByText('Product')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Select all seats on this page: Product'));
    fireEvent.click(screen.getByRole('button', { name: 'Batch delete' }));
    expect(await screen.findByText('Batch delete department policies')).toBeTruthy();
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.deleteSeatPolicy).toHaveBeenCalledWith('tenant-1', 'order-1', 'policy-1', 'release'));
  });

  it('batch-removes blocklist entries and keeps export gated by permission', async () => {
    const service = createService();
    service.listSeatBlacklist.mockImplementation(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }): Promise<{ items: IamEnterpriseSeatBlacklistEntry[]; total: number; page: number; pageSize: number }> => ({
      items: [{ id: 'entry-1', tenantId: 'tenant-1', orderId: order.id, applicationId: order.applicationId, userId: 'user-9', displayName: 'Mallory', oneIdId: 'mallory@example.com', departmentName: 'Product', reason: null, createdBy: 'admin', createdAt: '2026-11-28T09:00:00Z' }],
      total: 1, page: query.page, pageSize: query.pageSize,
    }));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Member blocklist' }));
    expect(await screen.findByText('Mallory')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to seat management' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Export list' }) as HTMLButtonElement).disabled).toBe(false);
    const batchRemove = screen.getByRole('button', { name: 'Batch remove' }) as HTMLButtonElement;
    expect(batchRemove.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Select all seats on this page: Mallory'));
    expect(batchRemove.disabled).toBe(false);
    fireEvent.click(batchRemove);
    expect(await screen.findByText('Remove selected members from the blocklist')).toBeTruthy();
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button.is-danger')!);
    await waitFor(() => expect(service.removeSeatBlacklistEntry).toHaveBeenCalledWith('tenant-1', 'order-1', 'entry-1'));
  });

  it('reuses cached department policy and blocklist pages when revisiting their views', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    const policyPages = () => service.listSeatPolicies.mock.calls.filter((call) => call[2].pageSize === 20).length;
    fireEvent.click(await screen.findByRole('tab', { name: 'Department policies' }));
    await waitFor(() => expect(policyPages()).toBe(1));
    fireEvent.click(screen.getByRole('tab', { name: 'Assigned members' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Department policies' }));
    await act(async () => { await Promise.resolve(); });
    expect(policyPages()).toBe(1);
    fireEvent.click(screen.getByRole('tab', { name: 'Assigned members' }));

    const blacklistPages = () => service.listSeatBlacklist.mock.calls.filter((call) => call[2].pageSize === 20).length;
    fireEvent.click(await screen.findByRole('button', { name: 'Member blocklist' }));
    await waitFor(() => expect(blacklistPages()).toBe(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to seat management' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Member blocklist' }));
    await act(async () => { await Promise.resolve(); });
    expect(blacklistPages()).toBe(1);
  });

  it('renders department-automatic seats with a disabled release action', async () => {
    const service = createService();
    service.listSeats.mockImplementation(async (_tenantId: string, _orderId: string, query: { page: number; pageSize: number }, status?: string) => ({
      items: status === 'released' ? [] : query.page === 1 ? [{ ...seat, allocationMethod: 'department_auto' as const }] : [], total: status === 'released' ? 0 : 1, page: query.page, pageSize: query.pageSize,
    }));
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    const release = await screen.findByRole('button', { name: 'Release' });
    expect(release).toHaveProperty('disabled', true);
  });

  it('filters the member list by allocation method from the column header', async () => {
    const service = createService();
    render(<SeatsPage service={service as unknown as EnterpriseAdminIamService} organizationPort={organizationPort} locale="en-US" tenantId="tenant-1" permissionScopes={['*']} />);
    expect(await screen.findByText('Alice')).toBeTruthy();
    fireEvent.change(await screen.findByLabelText('Allocation method'), { target: { value: 'department_login' } });
    expect(await screen.findByText('No matching seats')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Allocation method'), { target: { value: 'manual' } });
    expect(await screen.findByText('Alice')).toBeTruthy();
  });
});
