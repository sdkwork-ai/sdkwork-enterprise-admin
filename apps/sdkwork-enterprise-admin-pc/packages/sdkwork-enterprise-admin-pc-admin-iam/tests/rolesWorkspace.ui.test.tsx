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
    listPermissions: vi.fn<EnterpriseAdminIamService['listPermissions']>(async (query) => {
      const items = filteredPermissions(catalog, query).filter((permission) => query.assigned !== false || !assigned.includes(permission));
      const result = await permissionPage(items, query);
      return Promise.resolve(query.roleId === undefined ? result : {
        ...result,
        items: result.items.map((permission) => ({ ...permission, assigned: assigned.includes(permission) })),
      });
    }),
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

function rolesPageService(initialRoles: readonly IamRole[] = [role]) {
  let storedRoles = [...initialRoles];
  const assignedByRole: Readonly<Record<string, readonly string[]>> = {
    [role.id]: ['roles-read'],
    'role-other': ['audit-read'],
    'role-created': [],
  };
  const service = {
    ...resourceService(),
    ...roleMembersService(),
    listRoles: vi.fn<EnterpriseAdminIamService['listRoles']>((query) => {
      const keyword = query.keyword?.toLowerCase() ?? '';
      const filtered = storedRoles.filter((item) => `${item.name} ${item.code}`.toLowerCase().includes(keyword));
      const start = (query.page - 1) * query.pageSize;
      return Promise.resolve({ items: filtered.slice(start, start + query.pageSize), total: filtered.length, page: query.page, pageSize: query.pageSize });
    }),
    retrieveRole: vi.fn<EnterpriseAdminIamService['retrieveRole']>((roleId) => {
      const item = storedRoles.find((candidate) => candidate.id === roleId);
      return item === undefined ? Promise.reject(new Error('Missing role')) : Promise.resolve(item);
    }),
    createRole: vi.fn<EnterpriseAdminIamService['createRole']>((command) => {
      const created: IamRole = { ...role, id: 'role-created', ...command };
      storedRoles = [...storedRoles, created];
      return Promise.resolve(created);
    }),
    updateRole: vi.fn<EnterpriseAdminIamService['updateRole']>((roleId, command) => {
      const current = storedRoles.find((item) => item.id === roleId);
      if (current === undefined) return Promise.reject(new Error('Missing role'));
      const updated = { ...current, ...command };
      storedRoles = storedRoles.map((item) => item.id === roleId ? updated : item);
      return Promise.resolve(updated);
    }),
    deleteRole: vi.fn<EnterpriseAdminIamService['deleteRole']>((roleId) => {
      storedRoles = storedRoles.filter((item) => item.id !== roleId);
      return Promise.resolve();
    }),
    listRoleBindings: vi.fn<EnterpriseAdminIamService['listRoleBindings']>((roleId, query) => {
      const displayName = roleId === role.id ? 'Alice Example' : 'Bob Example';
      return Promise.resolve(bindingPage([roleBinding(roleId, `membership-${roleId}`, displayName)], query));
    }),
    listRolePermissions: vi.fn<EnterpriseAdminIamService['listRolePermissions']>((roleId, query) => {
      const assignedIds = assignedByRole[roleId] ?? [];
      return permissionPage(permissions.filter((permission) => assignedIds.includes(permission.id)), query);
    }),
    listPermissions: vi.fn<EnterpriseAdminIamService['listPermissions']>((query) => {
      const assignedIds = query.roleId === undefined ? [] : assignedByRole[query.roleId] ?? [];
      const catalog = query.assigned === false ? permissions.filter((permission) => !assignedIds.includes(permission.id)) : permissions;
      return permissionPage(catalog, query);
    }),
  };
  return { service: service as unknown as EnterpriseAdminIamService, mocks: service };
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
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function advanceDebounce(): Promise<void> {
  if (vi.isFakeTimers()) {
    await act(async () => { vi.advanceTimersByTime(220); });
    return;
  }
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, 240)); });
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

function roleSelectionButton(name: string): HTMLButtonElement {
  const element = screen.getAllByRole('button').find((button): button is HTMLButtonElement => (
    button instanceof HTMLButtonElement && button.hasAttribute('aria-pressed') && (button.textContent?.includes(name) ?? false)
  ));
  if (element === undefined) throw new Error(`Missing role selector: ${name}`);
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
      const principalId = name === 'Direct user' ? 'user-1' : name === 'User group' ? 'group-1' : 'service-1';
      expect(within(memberRow).getByRole('button', { name: `Edit member ${name} (${principalId})` })).toHaveProperty('disabled', true);
      expect(within(memberRow).getByRole('button', { name: `Remove member ${name} (${principalId})` })).toHaveProperty('disabled', false);
      fireEvent.click(within(memberRow).getByRole('button', { name: `Edit member ${name} (${principalId})` }));
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.listOrganizationMembers).not.toHaveBeenCalled();

    fireEvent.click(within(row('Organization member')).getByRole('button', { name: 'Edit member Organization member (membership-1)' }));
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
    const edit = within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-42)' });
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

    const remove = within(row('Alice Example')).getByRole('button', { name: 'Remove member Alice Example (membership-42)' });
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
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-42)' }));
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
    expect(onNotice).toHaveBeenCalledWith({ key: 'memberAdded', values: { count: 1 } });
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
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-1)' }));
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
    expect(onNotice).toHaveBeenCalledWith({ key: 'memberUpdated', values: { count: 1 } });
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
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Remove member Alice Example (membership-1)' }));
    const confirmation = await screen.findByRole('alertdialog', { name: 'Remove role member' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm removal' }));

    await waitFor(() => expect(service.deleteRoleBinding).toHaveBeenCalledWith(removed.id));
    await waitFor(() => expect(screen.queryByText('Alice Example')).toBeNull());
    expect(screen.getByText('Bob Example')).toBeTruthy();
    expect(onNotice).toHaveBeenCalledWith({ key: 'memberRemoved' });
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
    fireEvent.click(within(row('Member 9')).getByRole('button', { name: 'Remove member Member 9 (membership-9)' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm removal' }));

    expect(await screen.findByText('Member 1')).toBeTruthy();
    expect(screen.queryByText('Member 9')).toBeNull();
    // The clamp may either reload the emptied page before clamping or clamp directly,
    // so assert the required start/end pages instead of one exact intermediate sequence.
    await waitFor(() => {
      const pages = service.listRoleBindings.mock.calls.map(([, query]) => query.page);
      expect(pages[0]).toBe(1);
      expect(pages[1]).toBe(2);
      expect(pages[pages.length - 1]).toBe(1);
    });
  });
});

describe('role resource configuration', () => {
  it('requests server resource and permission pages and pushes resource filtering to the server', async () => {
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
    expect(service.listPermissions).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 8, resource: 'iam.resource_1', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
    expect(screen.getAllByText('iam.resource_1').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_9')).toBeNull();
    expect(await screen.findByText('Resource permission 1')).toBeTruthy();
    expect(screen.queryByText('Resource permission 9')).toBeNull();

    const resourceSection = screen.getByRole('heading', { name: 'Role resources' }).closest('section');
    if (resourceSection === null) throw new Error('Missing resource column');
    const resourceRegion = within(resourceSection);
    const permissionRegion = within(screen.getByRole('region', { name: 'iam.resource_1' }));
    fireEvent.click(permissionRegion.getByRole('button', { name: '2' }));
    await settle();
    expect(service.listPermissions).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 8, resource: 'iam.resource_1', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
    expect(await screen.findByText('Resource permission 9')).toBeTruthy();
    expect(screen.queryByText('Resource permission 1')).toBeNull();
    expect(service.listPermissionResources).toHaveBeenCalledTimes(1);

    fireEvent.click(resourceRegion.getByRole('button', { name: '2' }));
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 8, keyword: '' });
    await settle();
    expect(screen.getAllByText('iam.resource_9').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 8, resource: 'iam.resource_9', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();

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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));

    const ninth = await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_9' }) as HTMLInputElement;
    expect(ninth.checked).toBe(true);
    expect(rolesRegion.getByText('Granted')).toBeTruthy();
    expect(rolesRegion.getByText('1 / 9 permissions granted on this page')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 2, pageSize: 8, resource: 'iam.roles', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.page_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Role page permission 9')).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 2, pageSize: 8, resource: 'iam.roles', roleId: role.id });

    fireEvent.click(await within(row('iam.audit')).findByRole('button', { name: 'Configure resource iam.audit' }));
    const auditRegion = within(screen.getByRole('region', { name: 'iam.audit' }));
    expect(await auditRegion.findByRole('checkbox', { name: 'Configure iam.audit.read' })).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, resource: 'iam.audit', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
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

    fireEvent.click(await within(row('iam.audit')).findByRole('button', { name: 'Configure resource iam.audit' }));
    expect(screen.queryByText('Read roles')).toBeNull();
    expect(screen.queryByText('1 pending changes')).toBeNull();
    expect(screen.getByText('No unsaved changes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveProperty('disabled', true);
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledWith({ page: 1, pageSize: 8, resource: 'iam.audit', roleId: role.id }));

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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement;
    const update = screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement;
    expect(read.checked).toBe(true);
    fireEvent.click(read);
    fireEvent.click(update);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith({ key: 'resourceSaved' }));
    expect(service.grantRolePermission).toHaveBeenCalledWith('role-custom', 'roles-update');
    expect(service.revokeRolePermission).toHaveBeenCalledWith('role-custom', 'roles-read');
    expect(vi.mocked(service.grantRolePermission).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(service.revokeRolePermission).mock.invocationCallOrder[0]!);
  });

  it('reloads actual assignments after a partial save and preserves failure feedback', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    const actualAssignedIds = new Set(['roles-read']);
    service.listPermissions.mockImplementation(async (query: IamListQuery) => {
      const result = await permissionPage(
        permissions.filter((permission) => (!query.resource || permission.resource === query.resource)),
        query,
      );
      return { ...result, items: result.items.map((permission) => ({ ...permission, assigned: actualAssignedIds.has(permission.id) })) };
    });
    service.grantRolePermission.mockImplementation((_roleId: string, permissionId: string) => {
      actualAssignedIds.add(permissionId);
      return Promise.resolve();
    });
    service.revokeRolePermission.mockRejectedValueOnce(new Error('transport detail'));
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }));
    const loadCountBeforeSave = service.listPermissions.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));

    const failureFeedback = 'Some permissions were saved (1 / 2). Actual grants were reloaded; review and retry.';
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(failureFeedback);
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledTimes(loadCountBeforeSave + 1));
    expect(checkbox('Configure iam.roles.read').checked).toBe(true);
    expect(checkbox('Configure iam.roles.update').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('alert').textContent).toContain(failureFeedback);
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, resource: 'iam.roles', roleId: role.id });
    expect(onNotice).not.toHaveBeenCalled();

    const loadCountBeforeLocaleChange = service.listPermissions.mock.calls.length;
    view.rerender(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={onNotice} />);
    const chineseFailure = '部分权限已保存（1 / 2），已重新加载实际授权状态，请检查后重试。';
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(chineseFailure));
    expect(screen.queryByText(failureFeedback)).toBeNull();
    expect(service.listPermissions).toHaveBeenCalledTimes(loadCountBeforeLocaleChange);
  });
  it('keeps resource controls locked while reloading grants and reports refresh failures honestly', async () => {
    const service = resourceService();
    const refresh = deferred<IamPageResult<IamPermission>>();
    const onNotice = vi.fn();
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const update = await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' });
    service.listPermissions.mockReturnValueOnce(refresh.promise);
    fireEvent.click(update);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await within(screen.getByRole('alertdialog')).findByRole('button', { name: 'Confirm save' }));
    expect(await screen.findByText('Permission changes saved. Reloading actual grants…')).toBeTruthy();
    expect(update).toHaveProperty('disabled', true);
    expect(screen.getByRole('textbox', { name: 'Search resources' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Configure resource iam.roles' })).toHaveProperty('disabled', true);
    expect(screen.getAllByRole('button', { name: 'Next' }).every((button) => button.hasAttribute('disabled'))).toBe(true);

    await act(async () => {
      refresh.reject(new Error('refresh transport detail'));
      await refresh.promise.catch(() => undefined);
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Permission changes may have been partially saved (1 / 1), but the latest grants could not be loaded.');
    expect(screen.queryByText('Permission changes saved. Reloading actual grants…')).toBeNull();
    expect(screen.queryByText(/Actual grants were reloaded/)).toBeNull();
    expect(onNotice).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });
});

describe('roles page integration', () => {
  it('keeps one shared selector and loads only the selected role across tabs and locales', async () => {
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    const { service, mocks } = rolesPageService([role, otherRole]);
    const view = render(<RolesPage service={service} locale="en-US" />);

    expect(await screen.findByText('Alice Example')).toBeTruthy();
    expect(screen.getAllByRole('region', { name: 'Roles' })).toHaveLength(1);
    expect(roleSelectionButton('Custom role').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: 'Role resources' }));
    expect((await screen.findAllByRole('region', { name: 'Role resources' })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Role permissions' }));
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assigned.findByText('Read roles')).toBeTruthy();

    fireEvent.click(roleSelectionButton('Other role'));
    const otherAssigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await otherAssigned.findByText('Read audit')).toBeTruthy();
    expect(otherAssigned.queryByText('Read roles')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Role members' }));
    expect(await screen.findByText('Bob Example')).toBeTruthy();
    expect(screen.queryByText('Alice Example')).toBeNull();
    expect(roleSelectionButton('Other role').getAttribute('aria-pressed')).toBe('true');
    expect(mocks.listRoleBindings.mock.calls.map(([roleId]) => roleId)).toEqual([role.id, otherRole.id]);

    view.rerender(<RolesPage service={service} locale="zh-CN" />);
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '角色成员管理', '角色资源管理', '角色权限管理',
    ]);
    expect(screen.getAllByRole('region', { name: '角色管理' })).toHaveLength(1);
    expect(screen.getByText('Bob Example')).toBeTruthy();
  });

  it('creates, inspects, edits, and deletes a role through accessible dialogs', async () => {
    const { service, mocks } = rolesPageService();
    const view = render(<RolesPage service={service} locale="en-US" />);
    await screen.findByText('Alice Example');

    const create = screen.getByRole('button', { name: '+ Create role' });
    create.focus();
    fireEvent.click(create);
    let dialog = await screen.findByRole('dialog', { name: 'Create role' });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Role name' }));
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(create);
    expect(view.container.inert).toBe(false);

    fireEvent.click(create);
    dialog = await screen.findByRole('dialog', { name: 'Create role' });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing role form');
    fireEvent.submit(form);
    expect(await within(dialog).findByText('Role name and code are required.')).toBeTruthy();
    view.rerender(<RolesPage service={service} locale="zh-CN" />);
    expect(await within(dialog).findByText('请填写角色名称和角色编码。')).toBeTruthy();
    expect(screen.queryByText('Role name and code are required.')).toBeNull();
    view.rerender(<RolesPage service={service} locale="en-US" />);
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Role name' }), { target: { value: 'Audit role' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Role code' }), { target: { value: 'audit_role' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Role created.')).toBeTruthy();
    view.rerender(<RolesPage service={service} locale="zh-CN" />);
    expect(await screen.findByText('角色已创建。')).toBeTruthy();
    expect(screen.queryByText('Role created.')).toBeNull();
    view.rerender(<RolesPage service={service} locale="en-US" />);
    expect(mocks.createRole).toHaveBeenCalledWith({ code: 'audit_role', name: 'Audit role' });
    expect(mocks.listRoles).toHaveBeenCalledTimes(2);
    await waitFor(() => roleSelectionButton('Audit role'));

    const details = screen.getByRole('button', { name: 'View details Audit role' });
    details.focus();
    fireEvent.click(details);
    dialog = await screen.findByRole('dialog', { name: 'Role details' });
    expect(within(dialog).getByText('audit_role')).toBeTruthy();
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(details);

    const edit = screen.getByRole('button', { name: 'Edit Audit role' });
    edit.focus();
    fireEvent.click(edit);
    dialog = await screen.findByRole('dialog', { name: 'Edit role' });
    expect(document.activeElement).toBe(within(dialog).getByRole('textbox', { name: 'Role name' }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Role name' }), { target: { value: 'Audit manager' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Role updated.')).toBeTruthy();
    expect(mocks.updateRole).toHaveBeenCalledWith('role-created', { code: 'audit_role', name: 'Audit manager', status: 'active' });
    const updatedSelect = await waitFor(() => roleSelectionButton('Audit manager'));
    expect(updatedSelect.textContent).not.toContain('Audit role');
    expect(updatedSelect.textContent).toContain('Audit manager');

    const remove = screen.getByRole('button', { name: 'Delete Audit manager' });
    remove.focus();
    fireEvent.click(remove);
    const confirmation = await screen.findByRole('alertdialog', { name: 'Delete role' });
    const cancel = within(confirmation).getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancel);
    expect(view.container.inert).toBe(true);
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete role' }));
    expect(await screen.findByText('Role deleted.')).toBeTruthy();
    expect(mocks.deleteRole).toHaveBeenCalledWith('role-created');
    await waitFor(() => expect(screen.queryAllByRole('button').filter((button) => button.hasAttribute('aria-pressed') && button.textContent?.includes('Audit manager'))).toHaveLength(0));
    expect(view.container.inert).toBe(false);
  });
});

describe('role permission catalog', () => {
  it('retranslates a stored permission mutation failure when the locale changes', async () => {
    const service = resourceService();
    service.revokeRolePermission.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined));
    const view = render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    const assignedRegion = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assignedRegion.findByRole('button', { name: 'Revoke permission iam.roles.read' }));
    const englishFailure = 'Your account does not have permission to manage role permissions.';
    expect(await screen.findByText(englishFailure)).toBeTruthy();

    view.rerender(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" onNotice={vi.fn()} />);
    const chineseFailure = '当前账号无权配置角色权限。';
    expect(await screen.findByText(chineseFailure)).toBeTruthy();
    expect(screen.queryByText(englishFailure)).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

  it('blocks stale debounce reads during a mutation and reloads the latest query afterward', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    const onNotice = vi.fn();
    service.grantRolePermission.mockReturnValue(grant.promise);
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    const catalog = within(await screen.findByRole('region', { name: 'Permission catalog' }));
    await catalog.findByRole('button', { name: 'Grant permission iam.roles.update' });
    const initialReadCount = service.listPermissions.mock.calls.length;
    fireEvent.change(catalog.getByRole('textbox', { name: 'Search permission code, name, resource, or action' }), { target: { value: 'Update roles' } });
    fireEvent.click(catalog.getByRole('button', { name: 'Grant permission iam.roles.update' }));
    await waitFor(() => expect(catalog.getByRole('button', { name: 'Grant permission iam.roles.update' }).textContent).toBe('Saving…'));
    expect(catalog.getByRole('textbox', { name: 'Search permission code, name, resource, or action' })).toHaveProperty('disabled', true);
    expect(catalog.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    await advanceDebounce();
    expect(service.listPermissions).toHaveBeenCalledTimes(initialReadCount);

    await act(async () => {
      grant.resolve();
      await grant.promise;
    });
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith({ key: 'grantedNotice' }));
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, keyword: 'Update roles', roleId: role.id, assigned: false });
    expect(service.listPermissions).toHaveBeenCalledTimes(initialReadCount + 1);
  });

  it('reloads a pending query after mutation failure without discarding the error', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    service.grantRolePermission.mockReturnValue(grant.promise);
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    const catalog = within(await screen.findByRole('region', { name: 'Permission catalog' }));
    await catalog.findByRole('button', { name: 'Grant permission iam.roles.update' });
    const initialReadCount = service.listPermissions.mock.calls.length;
    fireEvent.change(catalog.getByRole('textbox', { name: 'Search permission code, name, resource, or action' }), { target: { value: 'Update roles' } });
    fireEvent.click(catalog.getByRole('button', { name: 'Grant permission iam.roles.update' }));
    await advanceDebounce();
    expect(service.listPermissions).toHaveBeenCalledTimes(initialReadCount);
    await act(async () => {
      grant.reject(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined));
      await grant.promise.catch(() => undefined);
    });
    expect(await screen.findByText('Your account does not have permission to manage role permissions.')).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, keyword: 'Update roles', roleId: role.id, assigned: false });
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

  it('does not publish a stale permission mutation notice after the role changes', async () => {
    const service = resourceService();
    const revoke = deferred<void>();
    const onNotice = vi.fn();
    service.revokeRolePermission.mockReturnValue(revoke.promise);
    const view = render(<RolePermissionsPanel key={role.id} role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assigned.findByRole('button', { name: 'Revoke permission iam.roles.read' }));
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    view.rerender(<RolePermissionsPanel key={otherRole.id} role={otherRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={onNotice} />);
    await act(async () => {
      revoke.resolve();
      await revoke.promise;
    });
    expect(onNotice).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Role permissions' })).toBeTruthy();
  });

  it('paginates and filters assigned and catalog permissions independently on the server', async () => {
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
    await settle();
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 8, keyword: 'Assigned permission 9' });
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 8, keyword: 'Catalog permission 9', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 9')).toBeTruthy();
    expect(screen.getByText('Catalog permission 9')).toBeTruthy();
  });

  it('blocks new memberships for disabled roles while preserving cleanup of existing members', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([roleBinding(role.id, 'membership-1', 'Alice Example')], { page: 1, pageSize: 8 }));
    const disabledRole: IamRole = { ...role, status: 'disabled' };
    const view = render(<RoleMembersPanel role={disabledRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findByText('Alice Example');
    const add = screen.getByRole('button', { name: '+ Add member' });
    expect(add).toHaveProperty('disabled', true);
    const hintId = add.getAttribute('aria-describedby');
    expect(hintId).not.toBeNull();
    expect(document.getElementById(hintId!)?.textContent).toContain('Disabled roles cannot receive new members');
    expect(screen.getByRole('button', { name: 'Edit member Alice Example (membership-1)' })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: 'Remove member Alice Example (membership-1)' })).toHaveProperty('disabled', false);

    const permissionService = resourceService();
    view.rerender(<RoleResourcesPanel role={disabledRole} service={permissionService as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' });
    expect(read).toHaveProperty('disabled', true);
    expect(screen.getByText('Permissions for a disabled role are read-only. Activate the role before making changes.')).toBeTruthy();

    view.rerender(<RolePermissionsPanel role={disabledRole} service={permissionService as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assigned.findByRole('button', { name: 'Revoke permission iam.roles.read' })).toHaveProperty('disabled', true);
    expect(assigned.getByText('Read roles')).toBeTruthy();
    expect(permissionService.revokeRolePermission).not.toHaveBeenCalled();
  });

  it('keeps standard roles read-only in resource and permission configuration', async () => {
    const service = resourceService([permissions[0]!]);
    const standardRole: IamRole = { ...role, standard: true };
    const view = render(<RoleResourcesPanel role={standardRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    await screen.findAllByText('iam.roles');
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    expect(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' })).toBeTruthy();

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
    const revoke = within(screen.getByRole('region', { name: 'Assigned permissions' })).getByRole('button', { name: 'Revoke permission iam.roles.read' });
    const grants = within(screen.getByRole('region', { name: 'Permission catalog' })).getAllByRole('button', { name: /^Grant permission / });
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
    fireEvent.click(await within(row('iam.roles')).findByRole('button', { name: 'Configure resource iam.roles' }));
    const wildcard = await screen.findByRole('checkbox', { name: 'Configure iam.roles.*' });
    if (!(wildcard instanceof HTMLInputElement)) throw new Error('Expected a wildcard checkbox');
    expect(wildcard.checked).toBe(false);
    expect(wildcard.disabled).toBe(true);
    expect(wildcard.title).toBe('Wildcard permissions require platform governance approval.');
    const wildcardHintId = wildcard.getAttribute('aria-describedby');
    expect(wildcardHintId).not.toBeNull();
    expect(document.getElementById(wildcardHintId!)?.textContent).toBe('Wildcard permissions require platform governance approval.');
    fireEvent.click(wildcard);
    expect(wildcard.checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);

    view.rerender(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" onNotice={vi.fn()} />);
    expect(await screen.findByText('iam.roles.*')).toBeTruthy();
    const grant = within(row('iam.roles.*')).getByRole('button', { name: 'Grant permission iam.roles.*' });
    expect(grant).toHaveProperty('disabled', true);
    expect(grant.title).toBe('Wildcard permissions require platform governance approval.');
    const grantHintId = grant.getAttribute('aria-describedby');
    expect(grantHintId).not.toBeNull();
    expect(document.getElementById(grantHintId!)?.textContent).toBe('Wildcard permissions require platform governance approval.');
    fireEvent.click(grant);
    expect(service.grantRolePermission).not.toHaveBeenCalled();
  });
});
