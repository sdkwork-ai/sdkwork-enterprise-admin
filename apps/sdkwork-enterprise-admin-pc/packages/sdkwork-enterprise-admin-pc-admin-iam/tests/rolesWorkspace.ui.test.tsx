// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnterpriseAdminIamServiceError, type EnterpriseAdminIamService, type IamListQuery, type IamOrganizationMember, type IamPageResult, type IamPermission, type IamRole, type IamRoleBinding } from '../src/services/enterpriseAdminIamService.ts';
import { rolesMessagesFor } from '../src/i18n.ts';
import { RoleWorkspace, type RoleWorkspaceTab } from '../src/pages/RoleWorkspace.tsx';
import { RoleMembersPanel } from '../src/pages/RoleMembersPanel.tsx';
import { RolePermissionsPanel } from '../src/pages/RolePermissionsPanel.tsx';
import { RoleResourcesPanel } from '../src/pages/RoleResourcesPanel.tsx';
import { RolesPage } from '../src/pages/RolesPage.tsx';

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

function permissionPage(items: readonly IamPermission[], query: IamListQuery): Promise<IamPageResult<IamPermission>> {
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
    listPermissionResources: vi.fn<EnterpriseAdminIamService['listPermissionResources']>((query) => Promise.resolve({ items: resources, total: resources.length, page: query.page, pageSize: query.pageSize })),
    listPermissions: vi.fn<EnterpriseAdminIamService['listPermissions']>((query) => permissionPage(filteredPermissions(catalog, query), query)),
    listRolePermissions: vi.fn<EnterpriseAdminIamService['listRolePermissions']>((_roleId, query) => permissionPage(filteredPermissions(assigned, query), query)),
    grantRolePermission: vi.fn<EnterpriseAdminIamService['grantRolePermission']>(async () => undefined),
    revokeRolePermission: vi.fn<EnterpriseAdminIamService['revokeRolePermission']>(async () => undefined),
  };
}

function roleMembersService() {
  return {
    listRoleBindings: vi.fn<EnterpriseAdminIamService['listRoleBindings']>(),
    listOrganizationMembers: vi.fn<EnterpriseAdminIamService['listOrganizationMembers']>(),
    createRoleBinding: vi.fn<EnterpriseAdminIamService['createRoleBinding']>(),
    updateRoleBinding: vi.fn<EnterpriseAdminIamService['updateRoleBinding']>(),
    deleteRoleBinding: vi.fn<EnterpriseAdminIamService['deleteRoleBinding']>(),
  };
}

function roleBinding(roleId: string, principalId: string, principalDisplayName: string | null = null, principalUsername: string | null = null, principalKind: IamRoleBinding['principalKind'] = 'organization_membership'): IamRoleBinding {
  return {
    id: `binding-${roleId}-${principalId}`,
    roleId,
    roleCode: roleId,
    principalKind,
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

function organizationMember(membershipId: string, displayName: string, username: string): IamOrganizationMember {
  return { userId: `user-${membershipId}`, membershipId, organizationId: 'org-1', displayName, username, email: `${username}@example.com`, phone: null };
}

function bindingPage(items: readonly IamRoleBinding[], query: IamListQuery): IamPageResult<IamRoleBinding> {
  return { items, total: items.length, page: query.page, pageSize: query.pageSize };
}

function deferred<T>() {
  const controls: { resolve?: (value: T) => void; reject?: (reason: unknown) => void } = {};
  const promise = new Promise<T>((resolve, reject) => {
    controls.resolve = resolve;
    controls.reject = reject;
  });
  return {
    promise,
    resolve(value: T): void {
      if (controls.resolve === undefined) throw new Error('Deferred promise is not initialized');
      controls.resolve(value);
    },
    reject(reason: unknown): void {
      if (controls.reject === undefined) throw new Error('Deferred promise is not initialized');
      controls.reject(reason);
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
  vi.restoreAllMocks();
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

  it('allows editing only organization memberships while keeping removal available for every principal kind', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'user-1', 'Direct user', null, 'user'),
      roleBinding(role.id, 'group-1', 'User group', null, 'group'),
      roleBinding(role.id, 'service-1', 'Service account', null, 'service_account'),
      roleBinding(role.id, 'membership-1', 'Organization member'),
    ], { page: 1, pageSize: 8 }));
    service.listOrganizationMembers.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 });
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);

    await screen.findByText('Direct user');
    for (const name of ['Direct user', 'User group', 'Service account']) {
      const memberRow = row(name);
      expect(within(memberRow).getByRole('button', { name: 'Edit' })).toHaveProperty('disabled', true);
      expect(within(memberRow).getByRole('button', { name: 'Remove' })).toHaveProperty('disabled', false);
      fireEvent.click(within(memberRow).getByRole('button', { name: 'Edit' }));
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.listOrganizationMembers).not.toHaveBeenCalled();

    fireEvent.click(within(row('Organization member')).getByRole('button', { name: 'Edit' }));
    expect(await screen.findByRole('dialog', { name: 'Edit membership' })).toBeTruthy();
    expect(service.listOrganizationMembers).toHaveBeenCalledTimes(1);
  });

  it('traps drawer focus, makes the background inert, and restores focus for drawer and delete dialogs', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'membership-42', 'Alice Example'),
    ], { page: 1, pageSize: 8 }));
    service.listOrganizationMembers.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 });
    const rect = document.createElement('div').getBoundingClientRect();
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([rect] as unknown as DOMRectList);
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);

    await screen.findByText('Alice Example');
    const edit = within(row('Alice Example')).getByRole('button', { name: 'Edit' });
    edit.focus();
    fireEvent.click(edit);
    const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
    const search = within(drawer).getByRole('textbox', { name: 'Search members by name, username, or email' });
    const close = within(drawer).getByRole('button', { name: 'Close' });
    const save = within(drawer).getByRole('button', { name: 'Save' });
    expect(document.activeElement).toBe(search);
    expect(drawer.contains(save)).toBe(true);
    expect(save.getClientRects().length).toBeGreaterThan(0);
    expect(view.container.inert).toBe(true);
    close.focus();
    expect(document.activeElement).toBe(close);
    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    close.dispatchEvent(shiftTab);
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(save);
    save.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    save.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(edit);
    expect(view.container.inert).toBe(false);

    const remove = within(row('Alice Example')).getByRole('button', { name: 'Remove' });
    remove.focus();
    fireEvent.click(remove);
    const confirmation = await screen.findByRole('alertdialog', { name: 'Remove role member' });
    const cancel = within(confirmation).getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancel);
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(remove);
    expect(view.container.inert).toBe(false);
  });

  it('retranslates a stored member load failure when the locale changes without refetching', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockRejectedValue(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined));
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    expect(await screen.findByText('Your account does not have permission to manage role members.')).toBeTruthy();

    view.rerender(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={vi.fn()} />);
    expect(await screen.findByText('当前账号没有管理角色成员的权限。')).toBeTruthy();
    expect(screen.queryByText('Your account does not have permission to manage role members.')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(1);
  });

  it('retranslates a stored member save failure when the locale changes', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'membership-42', 'Alice Example'),
    ], { page: 1, pageSize: 8 }));
    service.listOrganizationMembers.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 });
    service.updateRoleBinding.mockRejectedValue(new EnterpriseAdminIamServiceError('CONFLICT', 'raw transport detail', undefined));
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit membership' })).getByRole('button', { name: 'Save' }));
    const englishFailure = 'This member already has a role assignment in this scope, or the configuration violates separation of duties.';
    await waitFor(() => expect(screen.getAllByText(englishFailure)).toHaveLength(2));

    view.rerender(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={vi.fn()} />);
    const chineseFailure = '该成员在同一范围内已有角色关系，或当前配置违反职责分离要求。';
    await waitFor(() => expect(screen.getAllByText(chineseFailure)).toHaveLength(2));
    expect(screen.queryByText(englishFailure)).toBeNull();
  });

  it('adds a role member and reloads the server list', async () => {
    const service = roleMembersService();
    const member = organizationMember('membership-new', 'Alice Example', 'alice');
    const bindings: IamRoleBinding[] = [];
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage(bindings, query)));
    service.listOrganizationMembers.mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 8 });
    service.createRoleBinding.mockImplementation((_roleId, command) => {
      const created = roleBinding(role.id, command.principalId, member.displayName, member.username);
      bindings.push(created);
      return Promise.resolve(created);
    });
    const onNotice = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findByText('No role members yet');
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.click(await within(drawer).findByRole('radio', { name: /Alice Example/ }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.createRoleBinding).toHaveBeenCalledWith(role.id, {
      principalKind: 'organization_membership',
      principalId: 'membership-new',
      scopeKind: 'organization',
      scopeId: 'org-1',
      effect: 'allow',
      dataScopeKind: 'scope',
      effectiveFrom: null,
      effectiveTo: null,
    }));
    expect(await screen.findByText('Alice Example')).toBeTruthy();
    expect(onNotice).toHaveBeenCalledWith('Role member added.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(2);
  });

  it('updates a role membership and renders the refreshed identity and effect', async () => {
    const service = roleMembersService();
    const original = roleBinding(role.id, 'membership-1', 'Alice Example', 'alice');
    const replacement = organizationMember('membership-2', 'Bob Example', 'bob');
    let stored = original;
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage([stored], query)));
    service.listOrganizationMembers.mockResolvedValue({ items: [replacement], total: 1, page: 1, pageSize: 8 });
    service.updateRoleBinding.mockImplementation((_bindingId, command) => {
      stored = { ...stored, ...command, principalDisplayName: replacement.displayName, principalUsername: replacement.username };
      return Promise.resolve(stored);
    });
    const onNotice = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit' }));
    const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
    fireEvent.click(await within(drawer).findByRole('radio', { name: /Bob Example/ }));
    fireEvent.change(within(drawer).getByLabelText('Effect'), { target: { value: 'deny' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.updateRoleBinding).toHaveBeenCalledWith(original.id, expect.objectContaining({
      principalKind: 'organization_membership',
      principalId: 'membership-2',
      effect: 'deny',
    })));
    expect(await screen.findByText('Bob Example')).toBeTruthy();
    expect(within(row('Bob Example')).getByText('Deny')).toBeTruthy();
    expect(onNotice).toHaveBeenCalledWith('Role membership updated.');
    expect(screen.queryByText('Alice Example')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(2);
  });

  it('removes a role member and reloads the remaining server rows', async () => {
    const service = roleMembersService();
    const removed = roleBinding(role.id, 'membership-1', 'Alice Example', 'alice');
    const retained = roleBinding(role.id, 'membership-2', 'Bob Example', 'bob');
    let bindings = [removed, retained];
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage(bindings, query)));
    service.deleteRoleBinding.mockImplementation((bindingId) => {
      bindings = bindings.filter((binding) => binding.id !== bindingId);
      return Promise.resolve();
    });
    const onNotice = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Remove' }));
    const confirmation = await screen.findByRole('alertdialog', { name: 'Remove role member' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm removal' }));

    await waitFor(() => expect(service.deleteRoleBinding).toHaveBeenCalledWith(removed.id));
    await waitFor(() => expect(screen.queryByText('Alice Example')).toBeNull());
    expect(screen.getByText('Bob Example')).toBeTruthy();
    expect(onNotice).toHaveBeenCalledWith('Role member removed.');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(2);
  });

  it('clamps to the previous member page after removing the last row on a later page', async () => {
    const service = roleMembersService();
    let bindings = Array.from({ length: 9 }, (_, index) => roleBinding(role.id, `membership-${index + 1}`, `Member ${index + 1}`));
    service.listRoleBindings.mockImplementation((_roleId, query) => {
      const start = (query.page - 1) * query.pageSize;
      return Promise.resolve({ items: bindings.slice(start, start + query.pageSize), total: bindings.length, page: query.page, pageSize: query.pageSize });
    });
    service.deleteRoleBinding.mockImplementation((bindingId) => {
      bindings = bindings.filter((binding) => binding.id !== bindingId);
      return Promise.resolve();
    });
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findByText('Member 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Member 9');
    fireEvent.click(within(row('Member 9')).getByRole('button', { name: 'Remove' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm removal' }));

    expect(await screen.findByText('Member 1')).toBeTruthy();
    expect(screen.queryByText('Member 9')).toBeNull();
    expect(service.listRoleBindings.mock.calls.map(([, query]) => query.page)).toEqual([1, 2, 2, 1]);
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
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(1, role.id, { page: 1, pageSize: 200, resource: 'iam.resource_1' });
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
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(2, role.id, { page: 1, pageSize: 200, resource: 'iam.resource_1' });
    expect(screen.getByText('Resource permission 9')).toBeTruthy();
    expect(screen.queryByText('Resource permission 1')).toBeNull();
    expect(service.listPermissionResources).toHaveBeenCalledTimes(1);

    fireEvent.click(resourceRegion.getByRole('button', { name: '2' }));
    await settle();
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 8, keyword: '' });
    expect(screen.getAllByText('iam.resource_9').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 8, resource: 'iam.resource_9' });
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(3, role.id, { page: 1, pageSize: 200, resource: 'iam.resource_9' });

    fireEvent.change(resourceRegion.getByRole('textbox', { name: 'Search resources' }), { target: { value: 'iam.resource_9' } });
    await advanceDebounce();
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 8, keyword: 'iam.resource_9' });
    expect(service.listPermissionResources).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText('iam.resource_9').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
  });

  it('keeps catalog-page grants checked when assigned permissions paginate independently', async () => {
    const catalog: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `catalog-page-${index + 1}`,
      code: `iam.roles.catalog_${index + 1}`,
      name: `Catalog page permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([catalog[0]!, catalog[8]!], catalog);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));

    const ninth = await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_9' }) as HTMLInputElement;
    expect(ninth.checked).toBe(true);
    expect(rolesRegion.getByText('Granted')).toBeTruthy();
    expect(rolesRegion.getByText('1 / 9 permissions granted on this page')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 200, resource: 'iam.roles' });
  });

  it('resets permission pagination when switching from a multi-page resource to a single-page resource', async () => {
    const rolePermissions: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `roles-page-${index + 1}`,
      code: `iam.roles.page_${index + 1}`,
      name: `Role page permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], [...rolePermissions, permissions[2]!]);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.page_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Role page permission 9')).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 2, pageSize: 8, resource: 'iam.roles' });

    fireEvent.click(within(row('iam.audit')).getByRole('button', { name: 'Configure' }));
    const auditRegion = within(screen.getByRole('region', { name: 'iam.audit' }));
    expect(await auditRegion.findByRole('checkbox', { name: 'Configure iam.audit.read' })).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, resource: 'iam.audit' });
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 200, resource: 'iam.audit' });
    expect(auditRegion.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(screen.queryByText('Role page permission 9')).toBeNull();
  });

  it('clamps an out-of-range permission page from the returned total and refetches the last page', async () => {
    const rolePermissions: readonly IamPermission[] = Array.from({ length: 9 }, (_, index) => ({
      id: `clamp-permission-${index + 1}`,
      code: `iam.roles.clamp_${index + 1}`,
      name: `Clamp permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], [...rolePermissions, permissions[2]!]);
    let roleTotal = 9;
    service.listPermissions.mockImplementation((query) => {
      if (query.resource !== 'iam.roles') return permissionPage([permissions[2]!], query);
      if (query.page === 2) {
        roleTotal = 1;
        return Promise.resolve({ items: [], total: 1, page: 2, pageSize: 8 });
      }
      return permissionPage(rolePermissions.slice(0, roleTotal), query);
    });
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.clamp_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(service.listPermissions.mock.calls.filter(([query]) => query.resource === 'iam.roles').map(([query]) => query.page)).toEqual([1, 2, 1]));
    expect(await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.clamp_1' })).toBeTruthy();
    expect(rolesRegion.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(rolesRegion.queryByText('Clamp permission 9')).toBeNull();
  });

  it('clears the previous resource and disables save and reset when a resource switch fails', async () => {
    const service = resourceService([], permissions);
    service.listPermissionResources.mockResolvedValue({ items: [resources[1]!, resources[0]!], total: 2, page: 1, pageSize: 8 });
    const auditResponse = deferred<IamPageResult<IamPermission>>();
    service.listPermissions.mockImplementation((query) => query.resource === 'iam.audit'
      ? auditResponse.promise
      : permissionPage(permissions.filter((permission) => permission.resource === 'iam.roles'), query));
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    const rolesRegion = within(await screen.findByRole('region', { name: 'iam.roles' }));
    fireEvent.click(await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    expect(screen.getByText('1 pending changes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false);

    fireEvent.click(within(row('iam.audit')).getByRole('button', { name: 'Configure' }));
    expect(screen.queryByText('Read roles')).toBeNull();
    expect(screen.queryByText('1 pending changes')).toBeNull();
    expect(screen.getByText('No unsaved changes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveProperty('disabled', true);
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledWith({ page: 1, pageSize: 8, resource: 'iam.audit' }));

    await act(async () => {
      auditResponse.reject(new Error('resource switch failed'));
      await auditResponse.promise.catch(() => undefined);
    });
    expect(await screen.findByText('Failed to load roles')).toBeTruthy();
    expect(screen.queryByText('Read roles')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveProperty('disabled', true);
    expect(service.grantRolePermission).not.toHaveBeenCalled();
    expect(service.revokeRolePermission).not.toHaveBeenCalled();
  });

  it('restores resource dialog focus and prevents closing while a save is in progress', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    service.grantRolePermission.mockReturnValue(grant.promise);
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(within(row('iam.roles')).getByRole('button', { name: 'Configure' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    fireEvent.click(save);
    const confirmation = await screen.findByRole('alertdialog', { name: 'Save resource configuration' });
    const cancel = within(confirmation).getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancel);
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(save);
    expect(view.container.inert).toBe(false);

    fireEvent.click(save);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm save' }));
    const busyDialog = screen.getByRole('alertdialog', { name: 'Save resource configuration' });
    expect(await within(busyDialog).findByRole('button', { name: 'Saving…' })).toBeTruthy();
    expect(busyDialog.getAttribute('aria-busy')).toBe('true');
    expect(within(busyDialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
    fireEvent.keyDown(document, { key: 'Escape' });
    const overlay = busyDialog.parentElement;
    if (overlay === null) throw new Error('Missing resource dialog overlay');
    fireEvent.mouseDown(overlay);
    expect(screen.getByRole('alertdialog', { name: 'Save resource configuration' })).toBe(busyDialog);

    await act(async () => {
      grant.resolve();
      await grant.promise;
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(service.grantRolePermission).toHaveBeenCalledWith(role.id, 'roles-update');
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
    service.grantRolePermission.mockImplementation((_roleId: string, permissionId: string) => {
      actualAssignedIds.add(permissionId);
      return Promise.resolve();
    });
    service.revokeRolePermission.mockRejectedValueOnce(new Error('transport detail'));
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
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
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 200, resource: 'iam.roles' });
    expect(onNotice).not.toHaveBeenCalled();

    const loadCountBeforeLocaleChange = service.listRolePermissions.mock.calls.length;
    view.rerender(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={onNotice} />);
    const chineseFailure = '部分权限已保存（1 / 2），已重新加载实际授权状态，请检查后重试。';
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(chineseFailure));
    expect(screen.queryByText(failureFeedback)).toBeNull();
    expect(service.listRolePermissions).toHaveBeenCalledTimes(loadCountBeforeLocaleChange);
  });
});

describe('role permission catalog', () => {
  it('retranslates a stored permission mutation failure when the locale changes', async () => {
    const service = resourceService();
    service.revokeRolePermission.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined));
    const view = render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    const assignedRegion = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assignedRegion.findByRole('button', { name: 'Revoke' }));
    const englishFailure = 'Your account does not have permission to manage role members.';
    expect(await screen.findByText(englishFailure)).toBeTruthy();

    view.rerender(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={vi.fn()} />);
    const chineseFailure = '当前账号没有管理角色成员的权限。';
    expect(await screen.findByText(chineseFailure)).toBeTruthy();
    expect(screen.queryByText(englishFailure)).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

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
