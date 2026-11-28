// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminIamService, IamListQuery, IamPageResult, IamPermission, IamRole, IamRoleBinding } from '../src/services/enterpriseAdminIamService.ts';
import { rolesMessagesFor } from '../src/i18n.ts';
import { RoleWorkspace, type RoleWorkspaceTab } from '../src/pages/RoleWorkspace.tsx';
import { RoleMembersPanel } from '../src/pages/RoleMembersPanel.tsx';
import { RolePermissionsPanel } from '../src/pages/RolePermissionsPanel.tsx';
import { RoleResourcesPanel } from '../src/pages/RoleResourcesPanel.tsx';

const role: IamRole = {
  id: 'role-custom', code: 'custom_role', name: 'Custom role', status: 'active', roleClass: 'custom',
  standard: false, labels: {}, descriptions: {},
};
const permissions: readonly IamPermission[] = [
  { id: 'roles-read', code: 'iam.roles.read', name: 'Read roles', resource: 'iam.roles', action: 'read' },
  { id: 'roles-update', code: 'iam.roles.update', name: 'Update roles', resource: 'iam.roles', action: 'update' },
  { id: 'audit-read', code: 'iam.audit.read', name: 'Read audit', resource: 'iam.audit', action: 'read' },
];
const wildcardPermission: IamPermission = {
  id: 'wildcard', code: 'iam.roles.*', name: 'All role permissions', resource: 'iam.roles', action: '*',
};

function permissionPage(items: readonly IamPermission[], query: IamListQuery) {
  const start = (query.page - 1) * query.pageSize;
  return Promise.resolve({ items: items.slice(start, start + query.pageSize), total: items.length, page: query.page, pageSize: query.pageSize });
}

const resources = [
  { resource: 'iam.audit', permissionCount: 1 },
  { resource: 'iam.roles', permissionCount: 2 },
];

function resourceService(assigned: readonly IamPermission[] = [permissions[0]!], catalog: readonly IamPermission[] = permissions) {
  const filteredPermissions = (items: readonly IamPermission[], query: IamListQuery) => items.filter((permission) => !query.resource || permission.resource === query.resource);
  return {
    listPermissionResources: vi.fn((query: IamListQuery) => Promise.resolve({ items: resources, total: resources.length, page: query.page, pageSize: query.pageSize })),
    listPermissions: vi.fn((query: IamListQuery) => permissionPage(filteredPermissions(catalog, query), query)),
    listRolePermissions: vi.fn((_roleId: string, query: IamListQuery) => permissionPage(filteredPermissions(assigned, query), query)),
    grantRolePermission: vi.fn(async (_roleId: string, _permissionId: string) => undefined),
    revokeRolePermission: vi.fn(async (_roleId: string, _permissionId: string) => undefined),
  };
}

function roleMembersService() {
  return {
    listRoleBindings: vi.fn<EnterpriseAdminIamService['listRoleBindings']>(),
    listOrganizationMembers: vi.fn<EnterpriseAdminIamService['listOrganizationMembers']>(),
  };
}

function roleBinding(roleId: string, principalId: string, principalDisplayName: string | null = null, principalUsername: string | null = null): IamRoleBinding {
  return {
    id: `binding-${roleId}-${principalId}`,
    roleId,
    roleCode: roleId,
    principalKind: 'organization_membership',
    principalId,
    principalDisplayName,
    principalUsername,
    scopeKind: 'organization',
    scopeId: 'org-1',
    effect: 'allow',
    dataScopeKind: 'scope',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
  };
}

function bindingPage(items: readonly IamRoleBinding[], query: IamListQuery): IamPageResult<IamRoleBinding> {
  return { items, total: items.length, page: query.page, pageSize: query.pageSize };
}

function deferred<T>() {
  const controls: { resolve?: (value: T) => void } = {};
  const promise = new Promise<T>((resolve) => { controls.resolve = resolve; });
  return {
    promise,
    resolve(value: T): void {
      if (controls.resolve === undefined) throw new Error('Deferred promise is not initialized');
      controls.resolve(value);
    },
  };
}

async function settle(): Promise<void> {
  await act(async () => { await Promise.resolve(); });
}

async function advanceDebounce(): Promise<void> {
  await act(async () => { vi.advanceTimersByTime(220); });
}

function checkbox(label: string): HTMLInputElement {
  const element = screen.getByRole('checkbox', { name: label });
  if (!(element instanceof HTMLInputElement)) throw new Error(`Expected an input checkbox: ${label}`);
  return element;
}

function row(label: string): HTMLElement {
  const element = screen.getAllByText(label)[0]?.closest('tr');
  if (element === null || element === undefined) throw new Error(`Missing table row: ${label}`);
  return element;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('role workspace', () => {
  it('switches accessible tabs by pointer and keyboard and updates all tab labels on locale changes', async () => {
    const service = resourceService([]) as unknown as EnterpriseAdminIamService;
    function Harness({ messages, locale }: { messages: ReturnType<typeof rolesMessagesFor>; locale: 'en-US' | 'zh-CN' }) {
      const [activeTab, setActiveTab] = useState<RoleWorkspaceTab>('permissions');
      return <RoleWorkspace role={role} service={service} messages={messages} locale={locale} activeTab={activeTab} onTabChange={setActiveTab} onNotice={vi.fn()} />;
    }
    const messages = rolesMessagesFor('en-US');
    const view = render(<Harness messages={messages} locale="en-US" />);
    expect(screen.getByRole('tab', { name: 'Role permissions' }).getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Role members', 'Role resources', 'Role permissions',
    ]);
    fireEvent.click(screen.getByRole('tab', { name: 'Role resources' }));
    expect((await screen.findAllByText('iam.audit')).length).toBeGreaterThan(0);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Role resources' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Role permissions' }).getAttribute('aria-selected')).toBe('true');
    view.rerender(<Harness messages={rolesMessagesFor('zh-CN')} locale="zh-CN" />);
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '角色成员管理', '角色资源管理', '角色权限管理',
    ]);
  });
});

describe('role members', () => {
  it('ignores a stale member response after switching roles', async () => {
    const service = roleMembersService();
    const staleResponse = deferred<IamPageResult<IamRoleBinding>>();
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    service.listRoleBindings
      .mockImplementationOnce(() => staleResponse.promise)
      .mockResolvedValueOnce(bindingPage([roleBinding(otherRole.id, 'new-member', 'New member')], { page: 1, pageSize: 8 }));
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    expect(service.listRoleBindings).toHaveBeenCalledTimes(1);

    view.rerender(<RoleMembersPanel role={otherRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    expect(await screen.findByText('New member')).toBeTruthy();
    expect(screen.queryByText('Stale member')).toBeNull();

    await act(async () => {
      staleResponse.resolve(bindingPage([roleBinding(role.id, 'stale-member', 'Stale member')], { page: 1, pageSize: 8 }));
      await staleResponse.promise;
    });

    expect(screen.getByText('New member')).toBeTruthy();
    expect(screen.queryByText('Stale member')).toBeNull();
    expect(screen.getByRole('region', { name: 'Role members' }).getAttribute('aria-busy')).toBe('false');
    expect(service.listRoleBindings.mock.calls.map(([roleId]) => roleId)).toEqual([role.id, otherRole.id]);
  });

  it('renders binding identity fields without looking up organization members', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'membership-42', 'Alice Example', 'alice'),
    ], { page: 1, pageSize: 8, keyword: '' }));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);

    expect(await screen.findByText('Alice Example')).toBeTruthy();
    expect(within(row('Alice Example')).getByText('alice · membership-42')).toBeTruthy();
    expect(service.listRoleBindings).toHaveBeenCalledWith(role.id, { page: 1, pageSize: 8, keyword: '' });
    expect(service.listOrganizationMembers).not.toHaveBeenCalled();
  });
});

describe('role resource configuration', () => {
  it('requests server resource and permission pages and pushes resource filtering to the server', async () => {
    vi.useFakeTimers();
    const resourceItems = Array.from({ length: 9 }, (_, index) => ({
      resource: `iam.resource_${index + 1}`,
      permissionCount: 9,
    }));
    const permissionItems: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `resource-permission-${index + 1}`,
      code: `iam.resource_1.permission_${index + 1}`,
      name: `Resource permission ${index + 1}`,
      resource: 'iam.resource_1',
      action: 'read',
    }));
    const service = resourceService([], permissionItems);
    service.listPermissionResources.mockImplementation((query) => {
      const keyword = query.keyword ?? '';
      const filtered = resourceItems.filter((item) => item.resource.includes(keyword));
      const start = (query.page - 1) * query.pageSize;
      return Promise.resolve({ items: filtered.slice(start, start + query.pageSize), total: filtered.length, page: query.page, pageSize: query.pageSize });
    });
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await advanceDebounce();

    expect(service.listPermissionResources).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 8, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 8, resource: 'iam.resource_1' });
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(1, role.id, { page: 1, pageSize: 8, resource: 'iam.resource_1' });
    expect(screen.getAllByText('iam.resource_1').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_9')).toBeNull();
    expect(screen.getByText('Resource permission 1')).toBeTruthy();
    expect(screen.queryByText('Resource permission 9')).toBeNull();

    const resourceSection = screen.getByRole('heading', { name: 'Role resources' }).closest('section');
    if (resourceSection === null) throw new Error('Missing resource column');
    const resourceRegion = within(resourceSection);
    const permissionRegion = within(screen.getByRole('region', { name: 'iam.resource_1' }));
    fireEvent.click(permissionRegion.getByRole('button', { name: '2' }));
    await settle();
    expect(service.listPermissions).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 8, resource: 'iam.resource_1' });
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(2, role.id, { page: 2, pageSize: 8, resource: 'iam.resource_1' });
    expect(screen.getByText('Resource permission 9')).toBeTruthy();
    expect(screen.queryByText('Resource permission 1')).toBeNull();
    expect(service.listPermissionResources).toHaveBeenCalledTimes(1);

    fireEvent.click(resourceRegion.getByRole('button', { name: '2' }));
    await settle();
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 8, keyword: '' });
    expect(screen.getAllByText('iam.resource_9').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 2, pageSize: 8, resource: 'iam.resource_9' });
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(3, role.id, { page: 2, pageSize: 8, resource: 'iam.resource_9' });

    fireEvent.change(resourceRegion.getByRole('textbox', { name: 'Search resources' }), { target: { value: 'iam.resource_9' } });
    await advanceDebounce();
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 8, keyword: 'iam.resource_9' });
    expect(service.listPermissionResources).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText('iam.resource_9').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
  });

  it('persists checked grants and unchecked revocations through role permissions', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement;
    const update = screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement;
    expect(read.checked).toBe(true);
    fireEvent.click(read);
    fireEvent.click(update);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('Role resource configuration saved.'));
    expect(service.grantRolePermission).toHaveBeenCalledWith('role-custom', 'roles-update');
    expect(service.revokeRolePermission).toHaveBeenCalledWith('role-custom', 'roles-read');
    expect(vi.mocked(service.grantRolePermission).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(service.revokeRolePermission).mock.invocationCallOrder[0]!);
  });

  it('reloads actual assignments after a partial save and preserves failure feedback', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    const actualAssignedIds = new Set(['roles-read']);
    service.listRolePermissions.mockImplementation(async (_roleId: string, query: IamListQuery) => permissionPage(
      permissions.filter((permission) => actualAssignedIds.has(permission.id) && (!query.resource || permission.resource === query.resource)),
      query,
    ));
    service.grantRolePermission.mockImplementation(async (_roleId: string, permissionId: string) => { actualAssignedIds.add(permissionId); });
    service.revokeRolePermission.mockRejectedValueOnce(new Error('transport detail'));
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }));
    const loadCountBeforeSave = service.listRolePermissions.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));

    const failureFeedback = 'Some permissions were saved (1 / 2). Actual grants were reloaded; review and retry.';
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(failureFeedback);
    await waitFor(() => expect(service.listRolePermissions).toHaveBeenCalledTimes(loadCountBeforeSave + 1));
    expect(checkbox('Configure iam.roles.read').checked).toBe(true);
    expect(checkbox('Configure iam.roles.update').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('alert').textContent).toContain(failureFeedback);
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 8, resource: 'iam.roles' });
    expect(onNotice).not.toHaveBeenCalled();
  });
});

describe('role permission catalog', () => {
  it('paginates and filters assigned and catalog permissions independently on the server', async () => {
    vi.useFakeTimers();
    const assignedItems: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `assigned-${index + 1}`,
      code: `iam.assigned_${index + 1}.read`,
      name: `Assigned permission ${index + 1}`,
      resource: `iam.assigned_${index + 1}`,
      action: 'read',
    }));
    const catalogItems: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `catalog-${index + 1}`,
      code: `iam.catalog_${index + 1}.read`,
      name: `Catalog permission ${index + 1}`,
      resource: `iam.catalog_${index + 1}`,
      action: 'read',
    }));
    const service = resourceService();
    const filterPermissions = (items: readonly IamPermission[], query: IamListQuery): readonly IamPermission[] => items.filter((permission) => {
      const keyword = query.keyword?.toLowerCase() ?? '';
      return `${permission.code} ${permission.name} ${permission.resource} ${permission.action}`.toLowerCase().includes(keyword);
    });
    service.listRolePermissions.mockImplementation((_roleId: string, query: IamListQuery) => permissionPage(filterPermissions(assignedItems, query), query));
    service.listPermissions.mockImplementation((query: IamListQuery) => permissionPage(filterPermissions(catalogItems, query), query));
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await advanceDebounce();

    expect(service.listRolePermissions).toHaveBeenNthCalledWith(1, role.id, { page: 1, pageSize: 8, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 8, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 1')).toBeTruthy();
    expect(screen.getByText('Catalog permission 1')).toBeTruthy();
    expect(screen.queryByText('Assigned permission 9')).toBeNull();
    expect(screen.queryByText('Catalog permission 9')).toBeNull();

    const assignedRegion = within(screen.getByRole('region', { name: 'Assigned permissions' }));
    const catalogRegion = within(screen.getByRole('region', { name: 'Permission catalog' }));
    fireEvent.click(assignedRegion.getByRole('button', { name: 'Next' }));
    await settle();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(2, role.id, { page: 2, pageSize: 8, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(2, { page: 1, pageSize: 8, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 9')).toBeTruthy();
    expect(screen.queryByText('Assigned permission 1')).toBeNull();
    expect(screen.getByText('Catalog permission 1')).toBeTruthy();

    fireEvent.click(catalogRegion.getByRole('button', { name: 'Next' }));
    await settle();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(3, role.id, { page: 2, pageSize: 8, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 2, pageSize: 8, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Catalog permission 9')).toBeTruthy();
    expect(screen.queryByText('Catalog permission 1')).toBeNull();

    fireEvent.change(assignedRegion.getByRole('textbox', { name: 'Search assigned permissions' }), { target: { value: 'Assigned permission 9' } });
    await advanceDebounce();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(4, role.id, { page: 1, pageSize: 8, keyword: 'Assigned permission 9' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(4, { page: 2, pageSize: 8, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 9')).toBeTruthy();

    fireEvent.change(catalogRegion.getByRole('textbox', { name: 'Search permission code, name, resource, or action' }), { target: { value: 'Catalog permission 9' } });
    await advanceDebounce();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(5, role.id, { page: 1, pageSize: 8, keyword: 'Assigned permission 9' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(5, { page: 1, pageSize: 8, keyword: 'Catalog permission 9', roleId: role.id, assigned: false });
    expect(service.listRolePermissions).toHaveBeenCalledTimes(5);
    expect(service.listPermissions).toHaveBeenCalledTimes(5);
    expect(screen.getByText('Assigned permission 9')).toBeTruthy();
    expect(screen.getByText('Catalog permission 9')).toBeTruthy();
  });

  it('keeps standard roles read-only in resource and permission configuration', async () => {
    const service = resourceService([permissions[0]!]);
    const standardRole: IamRole = { ...role, standard: true };
    const view = render(<RoleResourcesPanel role={standardRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' });

    expect(screen.getByText('Standard roles are platform-managed and read-only.')).toBeTruthy();
    const resourceCheckboxes = within(screen.getByRole('region', { name: 'iam.roles' })).getAllByRole('checkbox');
    expect(resourceCheckboxes).toHaveLength(2);
    for (const element of resourceCheckboxes) {
      if (!(element instanceof HTMLInputElement)) throw new Error('Expected a resource permission checkbox');
      expect(element.disabled).toBe(true);
      fireEvent.click(element);
    }
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.click(save);

    view.rerender(<RolePermissionsPanel role={standardRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('Read roles');
    const revoke = within(screen.getByRole('region', { name: 'Assigned permissions' })).getByRole('button', { name: 'Revoke' });
    const grants = within(screen.getByRole('region', { name: 'Permission catalog' })).getAllByRole('button', { name: 'Grant' });
    expect(revoke).toHaveProperty('disabled', true);
    expect(grants.length).toBeGreaterThan(0);
    for (const grant of grants) expect(grant).toHaveProperty('disabled', true);
    fireEvent.click(revoke);
    for (const grant of grants) fireEvent.click(grant);
    expect(service.grantRolePermission).not.toHaveBeenCalled();
    expect(service.revokeRolePermission).not.toHaveBeenCalled();
  });

  it('prevents selecting or granting an unassigned wildcard permission', async () => {
    const service = resourceService([], [...permissions, wildcardPermission]);
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    const wildcard = await screen.findByRole('checkbox', { name: 'Configure iam.roles.*' });
    if (!(wildcard instanceof HTMLInputElement)) throw new Error('Expected a wildcard checkbox');
    expect(wildcard.checked).toBe(false);
    expect(wildcard.disabled).toBe(true);
    expect(wildcard.title).toBe('Wildcard permissions require platform governance approval.');
    fireEvent.click(wildcard);
    expect(wildcard.checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);

    view.rerender(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    expect(await screen.findByText('iam.roles.*')).toBeTruthy();
    const grant = within(row('iam.roles.*')).getByRole('button', { name: 'Grant' });
    expect(grant).toHaveProperty('disabled', true);
    expect(grant.title).toBe('Wildcard permissions require platform governance approval.');
    fireEvent.click(grant);
    expect(service.grantRolePermission).not.toHaveBeenCalled();
  });
});
