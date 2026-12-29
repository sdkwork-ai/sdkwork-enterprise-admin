// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnterpriseAdminIamServiceError, type EnterpriseAdminIamService, type IamListQuery, type IamPageResult, type IamPermission, type IamRole, type IamRoleBinding, type IamRolePrincipalCandidate, type IamRoleTemplate } from '../src/services/enterpriseAdminIamService.ts';
import { rolesMessagesFor } from '../src/i18n.ts';
import { RoleWorkspace, type RoleWorkspaceTab } from '../src/pages/RoleWorkspace.tsx';
import { RoleMembersPanel } from '../src/pages/RoleMembersPanel.tsx';
import { RolePermissionsPanel } from '../src/pages/RolePermissionsPanel.tsx';
import { RoleResourcesPanel } from '../src/pages/RoleResourcesPanel.tsx';
import { RolesPage } from '../src/pages/RolesPage.tsx';
import { RoleListPanel } from '../src/pages/RoleListPanel.tsx';
import { resolveRoleActionPermissions } from '../src/pages/roleWorkspaceModel.ts';
import type { OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';

const fullRolePermissions = resolveRoleActionPermissions(['*']);

const role: IamRole = {
  id: 'role-custom', code: 'custom_role', name: 'Custom role', status: 'active', organizationId: 'org-1', roleClass: 'custom',
  standard: false, labels: {}, descriptions: {},
};
const systemRole: IamRole = {
  ...role, id: 'role-system', code: 'system_role', name: 'System role', organizationId: '0',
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
    retrieveRoleMenuPolicy: vi.fn<EnterpriseAdminIamService['retrieveRoleMenuPolicy']>(async (roleId) => ({ roleId, entries: [] })),
    replaceRoleMenuPolicy: vi.fn<EnterpriseAdminIamService['replaceRoleMenuPolicy']>(async (roleId, entries) => ({ roleId, entries: [...entries] })),
  };
}

function roleMembersService() {
  return {
    listRoleBindings: vi.fn<EnterpriseAdminIamService['listRoleBindings']>(),
    listRolePrincipalCandidates: vi.fn<EnterpriseAdminIamService['listRolePrincipalCandidates']>(),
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

function organizationMember(membershipId: string, displayName: string, username: string): IamRolePrincipalCandidate {
  return { id: membershipId, kind: 'organization_membership', organizationId: 'org-1', displayName, subtitle: `${username} · ${username}@example.com` };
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
    'role-system': ['roles-read'],
  };
  const templateFixtures: readonly IamRoleTemplate[] = [
    {
      id: 'iamrtpl-internet-company', code: 'internet-company', industryCode: 'internet',
      industryName: '互联网科技', industryNameEn: 'Internet & technology',
      name: '互联网科技公司角色', nameEn: 'Internet company roles',
      description: '互联网行业角色规划', descriptionEn: 'Internet role plan',
      status: 'active', sortOrder: 10, builtIn: true,
      items: [{
        roleCode: 'product_manager', name: '产品经理', nameEn: 'Product Manager',
        description: '负责产品规划', descriptionEn: 'Owns product planning', sortOrder: 0,
        permissionPatterns: ['iam.roles.read'],
      }],
    },
    {
      id: 'iamrtpl-financial-institution', code: 'financial-institution', industryCode: 'finance',
      industryName: '金融机构', industryNameEn: 'Financial institution',
      name: '金融机构角色', nameEn: 'Financial institution roles',
      description: '金融行业角色规划', descriptionEn: 'Finance role plan',
      status: 'active', sortOrder: 60, builtIn: true,
      items: [{
        roleCode: 'risk_manager', name: '风险经理', nameEn: 'Risk Manager',
        description: '负责风险管理', descriptionEn: 'Owns risk management', sortOrder: 0,
        permissionPatterns: ['iam.audit.read'],
      }],
    },
  ];
  const service = {
    ...resourceService(),
    ...roleMembersService(),
    listRoleTemplates: vi.fn<EnterpriseAdminIamService['listRoleTemplates']>(() => Promise.resolve(templateFixtures)),
    applyRoleTemplate: vi.fn<EnterpriseAdminIamService['applyRoleTemplate']>((templateId) => {
      const template = templateFixtures.find((candidate) => candidate.id === templateId);
      const item = template?.items[0];
      if (template === undefined || item === undefined) return Promise.reject(new Error('Missing role template'));
      const createdRole: IamRole = {
        ...role, id: `role-${item.roleCode}`, code: item.roleCode, name: item.nameEn,
        labels: { 'en-US': item.nameEn, 'zh-CN': item.name },
      };
      storedRoles = [...storedRoles, createdRole];
      return Promise.resolve({
        templateId: template.id, templateCode: template.code, organizationId: role.organizationId,
        created: [{ roleId: createdRole.id, roleCode: item.roleCode, name: item.nameEn, permissionPatterns: item.permissionPatterns }],
        existing: [], permissionGrants: item.permissionPatterns.length,
      });
    }),
    listRoles: vi.fn<EnterpriseAdminIamService['listRoles']>((query) => {
      const keyword = query.keyword?.toLowerCase() ?? '';
      const scoped = storedRoles.filter((item) => query.organizationScope === 'system'
        ? item.organizationId === '0'
        : query.organizationScope === 'current-organization'
          ? item.organizationId !== '0'
          : true);
      const filtered = scoped.filter((item) => `${item.name} ${item.code} ${Object.values(item.labels).join(' ')}`.toLowerCase().includes(keyword));
      const start = (query.page - 1) * query.pageSize;
      return Promise.resolve({ items: filtered.slice(start, start + query.pageSize), total: filtered.length, page: query.page, pageSize: query.pageSize });
    }),
    retrieveRole: vi.fn<EnterpriseAdminIamService['retrieveRole']>((roleId) => {
      const item = storedRoles.find((candidate) => candidate.id === roleId);
      return item === undefined ? Promise.reject(new Error('Missing role')) : Promise.resolve(item);
    }),
    createRole: vi.fn<EnterpriseAdminIamService['createRole']>((command) => {
      const created: IamRole = {
        ...role, id: 'role-created', code: command.code, name: command.nameEn,
        labels: { 'en-US': command.nameEn, 'zh-CN': command.nameZh },
      };
      storedRoles = [...storedRoles, created];
      return Promise.resolve(created);
    }),
    updateRole: vi.fn<EnterpriseAdminIamService['updateRole']>((roleId, command) => {
      const current = storedRoles.find((item) => item.id === roleId);
      if (current === undefined) return Promise.reject(new Error('Missing role'));
      const updated: IamRole = {
        ...current,
        ...(command.code !== undefined ? { code: command.code } : {}),
        ...(command.nameEn !== undefined ? { name: command.nameEn } : {}),
        ...(command.nameEn !== undefined || command.nameZh !== undefined ? {
          labels: {
            ...current.labels,
            ...(command.nameEn !== undefined ? { 'en-US': command.nameEn } : {}),
            ...(command.nameZh !== undefined ? { 'zh-CN': command.nameZh } : {}),
          },
        } : {}),
        ...(command.status !== undefined ? { status: command.status } : {}),
      };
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

function authorizationService() {
  const { service, mocks } = rolesPageService();
  const assigned = new Set(['roles-read']);
  mocks.listRolePermissions.mockImplementation((_roleId, query) => permissionPage(permissions.filter((permission) => assigned.has(permission.id)), query));
  mocks.listPermissions.mockImplementation(async (query) => {
    const items = permissions.filter((permission) => (
      (!query.resource || permission.resource === query.resource)
      && (query.assigned !== false || !assigned.has(permission.id))
    ));
    const result = await permissionPage(items, query);
    return query.roleId === undefined ? result : {
      ...result,
      items: result.items.map((permission) => ({ ...permission, assigned: assigned.has(permission.id) })),
    };
  });
  mocks.grantRolePermission.mockImplementation((_roleId, permissionId) => {
    assigned.add(permissionId);
    return Promise.resolve();
  });
  mocks.revokeRolePermission.mockImplementation((_roleId, permissionId) => {
    assigned.delete(permissionId);
    return Promise.resolve();
  });
  return { service, mocks, assigned };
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
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, 400)); });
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

// The list header carries one dropdown trigger; create and initialize are
// its menu items (the menu also opens on hover, click works everywhere).
async function chooseRoleListAction(name: string): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: '+ Create role' }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

interface RecordedToast {
  readonly kind: string;
  readonly title: string;
  readonly description?: string;
}

function recordConsoleToasts(): { readonly toasts: readonly RecordedToast[]; readonly stop: () => void } {
  const toasts: RecordedToast[] = [];
  const listener = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const detail = event.detail as { readonly kind?: unknown; readonly title?: unknown; readonly description?: unknown };
    if (typeof detail.title !== 'string') return;
    toasts.push({
      kind: typeof detail.kind === 'string' ? detail.kind : 'info',
      title: detail.title,
      ...(typeof detail.description === 'string' ? { description: detail.description } : {}),
    });
  };
  window.addEventListener('sdkwork-enterprise-admin:toast', listener);
  return { toasts, stop: () => window.removeEventListener('sdkwork-enterprise-admin:toast', listener) };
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
      return <RoleWorkspace role={role} service={service} messages={messages} locale={locale} permissions={fullRolePermissions} activeTab={activeTab} onTabChange={setActiveTab} onNotice={vi.fn()} onError={vi.fn()} />;
    }
    const messages = rolesMessagesFor('en-US');
    const view = render(<Harness messages={messages} locale="en-US" />);
    expect(screen.getByRole('heading', { name: 'Custom role' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Permissions & menu' }).getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Permissions & menu', 'Permission design', 'Role members',
    ]);
    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    expect((await screen.findAllByText('iam.audit')).length).toBeGreaterThan(0);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Permission design' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Permissions & menu' }).getAttribute('aria-selected')).toBe('true');
    view.rerender(<Harness messages={rolesMessagesFor('zh-CN')} locale="zh-CN" />);
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '权限与菜单', '权限设计', '角色成员管理',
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
      .mockResolvedValueOnce(bindingPage([roleBinding(otherRole.id, 'new-member', 'New member')], { page: 1, pageSize: 20 }));
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(service.listRoleBindings).toHaveBeenCalledTimes(1);

    view.rerender(<RoleMembersPanel role={otherRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByText('New member')).toBeTruthy();
    expect(screen.queryByText('Stale member')).toBeNull();

    await act(async () => {
      staleResponse.resolve(bindingPage([roleBinding(role.id, 'stale-member', 'Stale member')], { page: 1, pageSize: 20 }));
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
    ], { page: 1, pageSize: 20, keyword: '' }));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);

    expect(await screen.findByText('Alice Example')).toBeTruthy();
    expect(within(row('Alice Example')).getByText('alice · membership-42')).toBeTruthy();
    expect(service.listRoleBindings).toHaveBeenCalledWith(role.id, { page: 1, pageSize: 20, keyword: '' });
    expect(service.listRolePrincipalCandidates).not.toHaveBeenCalled();
  });

  it('edits every principal kind without changing identity or looking up organization members', async () => {
    const service = roleMembersService();
    const kinds = [
      { name: 'Direct user', id: 'user-1', kind: 'user' },
      { name: 'User group', id: 'group-1', kind: 'group' },
      { name: 'Service account', id: 'service-1', kind: 'service_account' },
      { name: 'Organization member', id: 'membership-1', kind: 'organization_membership' },
    ] as const;
    service.listRoleBindings.mockResolvedValue(bindingPage(
      kinds.map(({ id, name, kind }) => roleBinding(role.id, id, name, null, kind)),
      { page: 1, pageSize: 20 },
    ));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);

    await screen.findByText('Direct user');
    for (const { name, id, kind } of kinds) {
      await waitFor(() => expect(screen.getAllByText(name).length).toBeGreaterThan(0));
      const memberRow = row(name);
      expect(within(memberRow).getByRole('button', { name: `Remove member ${name} (${id})` })).toHaveProperty('disabled', false);
      fireEvent.click(within(memberRow).getByRole('button', { name: `Edit member ${name} (${id})` }));
      const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
      expect(within(drawer).queryByRole('textbox', { name: 'Search principals by name, username, code, or email' })).toBeNull();
      expect(within(drawer).getByText(name)).toBeTruthy();
      expect(within(drawer).getByText(`${messagesForTest(kind)} · ${id}`)).toBeTruthy();
      fireEvent.change(within(drawer).getByLabelText('Effect'), { target: { value: 'deny' } });
      fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(service.updateRoleBinding).toHaveBeenLastCalledWith(`binding-${role.id}-${id}`, expect.objectContaining({
        principalKind: kind,
        principalId: id,
        effect: 'deny',
      })));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(service.listRolePrincipalCandidates).not.toHaveBeenCalled();
  });

  function messagesForTest(kind: IamRoleBinding['principalKind']): string {
    return { user: 'User', group: 'Group', service_account: 'Service account', organization_membership: 'Organization member' }[kind];
  }

  it('traps drawer focus, makes the background inert, and restores focus for drawer and delete dialogs', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'membership-42', 'Alice Example'),
    ], { page: 1, pageSize: 20 }));
    service.listRolePrincipalCandidates.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    const rect = document.createElement('div').getBoundingClientRect();
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([rect] as unknown as DOMRectList);
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);

    await screen.findByText('Alice Example');
    const edit = within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-42)' });
    edit.focus();
    fireEvent.click(edit);
    const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
    expect(within(drawer).queryByRole('textbox', { name: 'Search principals by name, username, code, or email' })).toBeNull();
    expect(within(drawer).getByLabelText('Scope type')).toBeTruthy();
    const close = within(drawer).getByRole('button', { name: 'Close' });
    const save = within(drawer).getByRole('button', { name: 'Save' });
    expect(document.activeElement).toBe(close);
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
    const view = render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByText('Your account does not have permission to manage role members.')).toBeTruthy();

    view.rerender(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByText('当前账号没有管理角色成员的权限。')).toBeTruthy();
    expect(screen.queryByText('Your account does not have permission to manage role members.')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(1);
  });

  it('reports a member save failure through shared feedback without an inline banner', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([
      roleBinding(role.id, 'membership-42', 'Alice Example'),
    ], { page: 1, pageSize: 20 }));
    service.listRolePrincipalCandidates.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    const failure = new EnterpriseAdminIamServiceError('CONFLICT', 'raw transport detail', undefined);
    service.updateRoleBinding.mockRejectedValue(failure);
    const onError = vi.fn();
    const onAuthorizationChange = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onAuthorizationChange={onAuthorizationChange} onNotice={vi.fn()} onError={onError} />);
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-42)' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit membership' })).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith({ kind: 'service', reason: failure, context: 'members' }));
    expect(onAuthorizationChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

  it('adds a role member and reloads the server list', async () => {
    const service = roleMembersService();
    const member = organizationMember('membership-new', 'Alice Example', 'alice');
    const bindings: IamRoleBinding[] = [];
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage(bindings, query)));
    service.listRolePrincipalCandidates.mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 20 });
    service.createRoleBinding.mockImplementation((_roleId, command) => {
      const created = roleBinding(role.id, command.principalId, member.displayName, member.subtitle.split(' · ')[0]);
      bindings.push(created);
      return Promise.resolve(created);
    });
    const onNotice = vi.fn();
    const onAuthorizationChange = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onAuthorizationChange={onAuthorizationChange} onNotice={onNotice} onError={vi.fn()} />);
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
    expect(onAuthorizationChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(service.listRoleBindings).toHaveBeenCalledTimes(2);
  });

  it('binds a seat administrator member with a department management scope preset', async () => {
    const seatAdminRole: IamRole = {
      ...role, id: 'role-seat-admin', code: 'org_seat_admin', name: 'Seat Administrator', standard: true,
      labels: { 'en-US': 'Seat Administrator', 'zh-CN': '席位管理员' },
    };
    const organizationPort = {
      listDepartments: vi.fn(async () => [
        { id: 'dept-1', name: 'Product', parentId: null, sortOrder: 0, memberCount: 3, updatedAt: '' },
        { id: 'dept-2', name: 'Engineering', parentId: null, sortOrder: 1, memberCount: 5, updatedAt: '' },
      ]),
      listDepartmentTemplates: vi.fn(async () => []),
      applyDepartmentTemplate: vi.fn(async () => ({ templateId: 'internet', rootDepartmentId: 'dept-1', createdCount: 0 })),
    } as unknown as OrganizationPort;
    const service = roleMembersService();
    const member = organizationMember('membership-seat', 'Seat Admin', 'seatadmin');
    const bindings: IamRoleBinding[] = [];
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage(bindings, query)));
    service.listRolePrincipalCandidates.mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 20 });
    service.createRoleBinding.mockImplementation((_roleId, command) => {
      const created: IamRoleBinding = {
        ...roleBinding(seatAdminRole.id, command.principalId, member.displayName, 'seatadmin'),
        scopeKind: command.scopeKind,
        scopeId: command.scopeId,
        dataScopeKind: command.dataScopeKind ?? 'scope',
      };
      bindings.push(created);
      return Promise.resolve(created);
    });
    render(<RoleMembersPanel role={seatAdminRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} organizationPort={organizationPort} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByRole('columnheader', { name: 'Department management scope' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.click(await within(drawer).findByRole('radio', { name: /Seat Admin/ }));
    const entireEnterprise = within(drawer).getByRole('radio', { name: 'Entire enterprise' }) as HTMLInputElement;
    expect(entireEnterprise.checked).toBe(true);
    expect(within(drawer).queryByLabelText('Select a department')).toBeNull();

    fireEvent.click(within(drawer).getByRole('radio', { name: 'Specific departments' }));
    const departmentSelect = await within(drawer).findByLabelText('Select a department');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect(await within(drawer).findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('organization or department scope identifier'));
    expect(service.createRoleBinding).not.toHaveBeenCalled();

    fireEvent.change(departmentSelect, { target: { value: 'dept-2' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(service.createRoleBinding).toHaveBeenCalledWith(seatAdminRole.id, {
      principalKind: 'organization_membership',
      principalId: 'membership-seat',
      scopeKind: 'department',
      scopeId: 'dept-2',
      effect: 'allow',
      dataScopeKind: 'department',
      effectiveFrom: null,
      effectiveTo: null,
    }));
    const row = (await screen.findByText('Seat Admin')).closest('tr');
    if (row === null) throw new Error('Missing seat admin member row');
    expect(row.textContent).toContain('Specific departments');
  });

  it('clears a hidden principal selection after paging or searching and rejects invalid scopes', async () => {
    const service = roleMembersService();
    const alice = organizationMember('membership-1', 'Alice Example', 'alice');
    const bob = organizationMember('membership-2', 'Bob Example', 'bob');
    const carol = organizationMember('membership-3', 'Carol Example', 'carol');
    service.listRoleBindings.mockResolvedValue(bindingPage([], { page: 1, pageSize: 20 }));
    service.listRolePrincipalCandidates.mockImplementation((_kind, query) => Promise.resolve({
      items: query.keyword === 'carol' ? [carol] : query.page === 2 ? [bob] : [alice],
      total: query.keyword === 'carol' ? 1 : 21,
      page: query.page,
      pageSize: query.pageSize,
    }));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await screen.findByText('No role members yet');
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.click(await within(drawer).findByRole('radio', { name: /Alice Example/ }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Next' }));
    expect(await within(drawer).findByText('Bob Example')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect((await within(drawer).findByRole('alert')).textContent).toContain('Choose a principal type and one identity. The assignment preserves that identity when edited.');
    expect(service.createRoleBinding).not.toHaveBeenCalled();

    fireEvent.click(within(drawer).getByRole('radio', { name: /Bob Example/ }));
    fireEvent.change(within(drawer).getByRole('textbox', { name: 'Search principals by name, username, code, or email' }), { target: { value: 'carol' } });
    await advanceDebounce();
    expect(await within(drawer).findByText('Carol Example')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect((await within(drawer).findByRole('alert')).textContent).toContain('Choose a principal type and one identity. The assignment preserves that identity when edited.');
    expect(service.createRoleBinding).not.toHaveBeenCalled();

    fireEvent.click(await within(drawer).findByRole('radio', { name: /Carol Example/ }));
    fireEvent.change(within(drawer).getByLabelText('Scope type'), { target: { value: 'department' } });
    fireEvent.change(within(drawer).getByLabelText('Scope identifier'), { target: { value: '' } });
    expect((within(drawer).getByLabelText('Scope identifier') as HTMLInputElement).value).toBe('');
    const dataScope = within(drawer).getByLabelText('Data scope');
    expect(within(dataScope).queryByRole('option', { name: 'Enterprise' })).toBeNull();
    expect(within(dataScope).getByRole('option', { name: 'Department and children' })).toBeTruthy();
    fireEvent.change(within(drawer).getByLabelText('Scope identifier'), { target: { value: '0' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect(await within(drawer).findByText('Enter an organization or department scope identifier.')).toBeTruthy();
    expect(service.createRoleBinding).not.toHaveBeenCalled();
  });

  it('creates all four principal kinds through the selected IAM identity', async () => {
    const service = roleMembersService();
    const principals = [
      { label: 'User', kind: 'user', id: 'user-1', name: 'Direct user' },
      { label: 'Group', kind: 'group', id: 'group-1', name: 'Engineering group' },
      { label: 'Service account', kind: 'service_account', id: 'service-1', name: 'Release bot' },
      { label: 'Organization member', kind: 'organization_membership', id: 'membership-1', name: 'Organization user' },
    ] as const;
    service.listRoleBindings.mockResolvedValue(bindingPage([], { page: 1, pageSize: 20 }));
    service.listRolePrincipalCandidates.mockImplementation((kind) => {
      const principal = principals.find((candidate) => candidate.kind === kind);
      if (principal === undefined) return Promise.reject(new Error('Unexpected principal kind'));
      return Promise.resolve({
        items: [{ id: principal.id, kind, displayName: principal.name, subtitle: principal.id, organizationId: kind === 'organization_membership' ? 'org-1' : null }],
        total: 1,
        page: 1,
        pageSize: 20,
      });
    });
    service.createRoleBinding.mockImplementation((_roleId, command) => Promise.resolve(roleBinding(
      role.id,
      command.principalId,
      principals.find((principal) => principal.id === command.principalId)?.name ?? command.principalId,
      null,
      command.principalKind,
    )));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await screen.findByText('No role members yet');

    for (const principal of principals) {
      fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
      const drawer = await screen.findByRole('dialog', { name: 'Add member' });
      fireEvent.click(within(drawer).getByRole('radio', { name: principal.label }));
      fireEvent.click(await within(drawer).findByRole('radio', { name: new RegExp(principal.name) }));
      fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(service.createRoleBinding).toHaveBeenLastCalledWith(role.id, expect.objectContaining({
        principalKind: principal.kind,
        principalId: principal.id,
        // The fixture role belongs to organization org-1, so every binding
        // defaults to the organization scope of that organization.
        scopeKind: 'organization',
        scopeId: 'org-1',
      })));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  it('pins a system role binding to the verified organization session', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([], { page: 1, pageSize: 20 }));
    service.listRolePrincipalCandidates.mockResolvedValue({
      items: [{
        id: 'membership-1',
        kind: 'organization_membership',
        displayName: 'Organization user',
        subtitle: 'user',
        organizationId: 'org-session',
      }],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    service.createRoleBinding.mockResolvedValue(
      roleBinding(systemRole.id, 'membership-1', 'Organization user', null, 'organization_membership'),
    );
    render(
      <RoleMembersPanel
        role={systemRole}
        service={service as unknown as EnterpriseAdminIamService}
        locale="en-US"
        permissions={fullRolePermissions}
        sessionOrganizationId="org-session"
        onNotice={vi.fn()}
        onError={vi.fn()}
      />,
    );
    await screen.findByText('No role members yet');

    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.click(await within(drawer).findByRole('radio', { name: /Organization user/ }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.createRoleBinding).toHaveBeenLastCalledWith(systemRole.id, expect.objectContaining({
      principalKind: 'organization_membership',
      principalId: 'membership-1',
      scopeKind: 'organization',
      scopeId: 'org-session',
    })));
  });

  it('keeps assignment time precision and localized timezone context', async () => {
    const service = roleMembersService();
    const original = roleBinding(role.id, 'membership-1', 'Alice Example', 'alice');
    const effectiveFrom = '2026-11-30T08:15:30.000Z';
    const effectiveTo = '2026-11-30T10:16:45.000Z';
    service.listRoleBindings.mockResolvedValue(bindingPage([{ ...original, effectiveFrom, effectiveTo }], { page: 1, pageSize: 20 }));
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const identityRow = await screen.findByText('Alice Example');
    const displayRow = identityRow.closest('tr');
    if (displayRow === null) throw new Error('Missing member row');
    expect(displayRow.textContent).toContain('04:15:30');
    expect(displayRow.textContent).toContain('06:16:45');
    expect(displayRow.textContent).toMatch(/UTC|GMT/);
    fireEvent.click(within(displayRow).getByRole('button', { name: 'Edit member Alice Example (membership-1)' }));
    const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
    const from = within(drawer).getByLabelText('Effective from') as HTMLInputElement;
    const to = within(drawer).getByLabelText('Effective until') as HTMLInputElement;
    expect(from.step).toBe('1');
    expect(to.step).toBe('1');
    expect(from.value.slice(11, 16)).toBe('16:15');
    expect(to.value.slice(11, 16)).toBe('18:16');
  });

  it('updates a role membership while preserving its assigned principal identity', async () => {
    const service = roleMembersService();
    const original = roleBinding(role.id, 'membership-1', 'Alice Example', 'alice');
    let stored = original;
    service.listRoleBindings.mockImplementation((_roleId, query) => Promise.resolve(bindingPage([stored], query)));
    service.updateRoleBinding.mockImplementation((_bindingId, command) => {
      stored = { ...stored, ...command };
      return Promise.resolve(stored);
    });
    const onNotice = vi.fn();
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={vi.fn()} />);
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-1)' }));
    const drawer = await screen.findByRole('dialog', { name: 'Edit membership' });
    expect(within(drawer).queryByRole('textbox', { name: 'Search principals by name, username, code, or email' })).toBeNull();
    fireEvent.change(within(drawer).getByLabelText('Effect'), { target: { value: 'deny' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.updateRoleBinding).toHaveBeenCalledWith(original.id, expect.objectContaining({
      principalKind: 'organization_membership',
      principalId: 'membership-1',
      effect: 'deny',
    })));
    expect(await within(row('Alice Example')).findByText('Deny')).toBeTruthy();
    expect(onNotice).toHaveBeenCalledWith({ key: 'memberUpdated', values: { count: 1 } });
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
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={vi.fn()} />);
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
    let bindings = Array.from({ length: 21 }, (_, index) => roleBinding(role.id, `membership-${index + 1}`, `Member ${index + 1}`));
    service.listRoleBindings.mockImplementation((_roleId, query) => {
      const start = (query.page - 1) * query.pageSize;
      return Promise.resolve({ items: bindings.slice(start, start + query.pageSize), total: bindings.length, page: query.page, pageSize: query.pageSize });
    });
    service.deleteRoleBinding.mockImplementation((bindingId) => {
      bindings = bindings.filter((binding) => binding.id !== bindingId);
      return Promise.resolve();
    });
    render(<RoleMembersPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await screen.findByText('Member 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Member 21');
    fireEvent.click(within(row('Member 21')).getByRole('button', { name: 'Remove member Member 21 (membership-21)' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm removal' }));

    expect(await screen.findByText('Member 1')).toBeTruthy();
    expect(screen.queryByText('Member 21')).toBeNull();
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
    const resourceItems = Array.from({ length: 21 }, (_, index) => ({
      resource: `iam.resource_${index + 1}`,
      permissionCount: 21,
    }));
    const permissionItems: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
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
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await advanceDebounce();

    expect(service.listPermissionResources).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 20, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 20, resource: 'iam.resource_1', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
    expect(screen.getAllByText('iam.resource_1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('IAM Resource 1').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_21')).toBeNull();
    expect(await screen.findByText('Resource permission 1')).toBeTruthy();
    expect(screen.queryByText('Resource permission 21')).toBeNull();

    const resourceSection = screen.getByRole('heading', { name: 'Resource groups' }).closest('section');
    if (resourceSection === null) throw new Error('Missing resource column');
    const resourceRegion = within(resourceSection);
    const permissionRegion = within(screen.getByRole('region', { name: 'iam.resource_1' }));
    fireEvent.click(permissionRegion.getByRole('button', { name: '2' }));
    await settle();
    expect(service.listPermissions).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 20, resource: 'iam.resource_1', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
    expect(await screen.findByText('Resource permission 21')).toBeTruthy();
    expect(screen.queryByText('Resource permission 1')).toBeNull();
    expect(service.listPermissionResources).toHaveBeenCalledTimes(1);

    fireEvent.click(resourceRegion.getByRole('button', { name: '2' }));
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 20, keyword: '' });
    await settle();
    expect(screen.getAllByText('iam.resource_21').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 20, resource: 'iam.resource_21', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();

    fireEvent.change(resourceRegion.getByRole('textbox', { name: 'Search resources' }), { target: { value: 'iam.resource_21' } });
    await advanceDebounce();
    expect(service.listPermissionResources).toHaveBeenNthCalledWith(3, { page: 1, pageSize: 20, keyword: 'iam.resource_21' });
    expect(service.listPermissionResources).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText('iam.resource_21').length).toBeGreaterThan(0);
    expect(screen.queryByText('iam.resource_1')).toBeNull();
  });

  it('keeps catalog-page grants checked when assigned permissions paginate independently', async () => {
    const catalog: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `catalog-page-${index + 1}`,
      code: `iam.roles.catalog_${index + 1}`,
      name: `Catalog page permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([catalog[0]!, catalog[20]!], catalog);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));

    const ninth = await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.catalog_21' }) as HTMLInputElement;
    expect(ninth.checked).toBe(true);
    expect(rolesRegion.getByText('Granted')).toBeTruthy();
    expect(rolesRegion.getByText('1 / 21 permissions granted on this page')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 2, pageSize: 20, resource: 'iam.roles', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
  });

  it('resets permission pagination when switching from a multi-page resource to a single-page resource', async () => {
    const rolePermissions: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `roles-page-${index + 1}`,
      code: `iam.roles.page_${index + 1}`,
      name: `Role page permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], [...rolePermissions, permissions[2]!]);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.page_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Role page permission 21')).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 2, pageSize: 20, resource: 'iam.roles', roleId: role.id });

    fireEvent.click(await within(row('iam.audit')).findByRole('button', { name: 'Configure resource iam.audit' }));
    const auditRegion = within(screen.getByRole('region', { name: 'iam.audit' }));
    expect(await auditRegion.findByRole('checkbox', { name: 'Configure iam.audit.read' })).toBeTruthy();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, resource: 'iam.audit', roleId: role.id });
    expect(service.listRolePermissions).not.toHaveBeenCalled();
    expect(auditRegion.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(screen.queryByText('Role page permission 21')).toBeNull();
  });

  it('clamps an out-of-range permission page from the returned total and refetches the last page', async () => {
    const rolePermissions: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `clamp-permission-${index + 1}`,
      code: `iam.roles.clamp_${index + 1}`,
      name: `Clamp permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], [...rolePermissions, permissions[2]!]);
    let roleTotal = 21;
    service.listPermissions.mockImplementation((query) => {
      if (query.resource !== 'iam.roles') return permissionPage([permissions[2]!], query);
      if (query.page === 2) {
        roleTotal = 1;
        return Promise.resolve({ items: [], total: 1, page: 2, pageSize: 20 });
      }
      return permissionPage(rolePermissions.slice(0, roleTotal), query);
    });
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const rolesRegion = within(screen.getByRole('region', { name: 'iam.roles' }));
    await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.clamp_1' });
    fireEvent.click(rolesRegion.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(service.listPermissions.mock.calls.filter(([query]) => query.resource === 'iam.roles').map(([query]) => query.page)).toEqual([1, 2, 1]));
    expect(await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.clamp_1' })).toBeTruthy();
    expect(rolesRegion.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(rolesRegion.queryByText('Clamp permission 21')).toBeNull();
  });

  it('clears the previous resource and disables save and reset when a resource switch fails', async () => {
    const service = resourceService([], permissions);
    service.listPermissionResources.mockResolvedValue({ items: [resources[1]!, resources[0]!], total: 2, page: 1, pageSize: 20 });
    const auditResponse = deferred<IamPageResult<IamPermission>>();
    service.listPermissions.mockImplementation((query) => query.resource === 'iam.audit'
      ? auditResponse.promise
      : permissionPage(permissions.filter((permission) => permission.resource === 'iam.roles'), query));
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const rolesRegion = within(await screen.findByRole('region', { name: 'iam.roles' }));
    fireEvent.click(await rolesRegion.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    expect(screen.getByText('1 pending changes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false);

    fireEvent.click(await within(row('iam.audit')).findByRole('button', { name: 'Configure resource iam.audit' }));
    const discard = await screen.findByRole('alertdialog', { name: 'Discard unsaved permission changes?' });
    fireEvent.click(within(discard).getByRole('button', { name: 'Discard and switch' }));
    expect(screen.queryByText('Read roles')).toBeNull();
    expect(screen.queryByText('1 pending changes')).toBeNull();
    expect(screen.getByText('No unsaved changes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveProperty('disabled', true);
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledWith({ page: 1, pageSize: 20, resource: 'iam.audit', roleId: role.id }));

    await act(async () => {
      auditResponse.reject(new Error('resource switch failed'));
      await auditResponse.promise.catch(() => undefined);
    });
    expect(await screen.findByText('Failed to load role permissions')).toBeTruthy();
    expect(screen.queryByText('Failed to load roles')).toBeNull();
    expect(screen.queryByText(/raw|transport|switch failed/)).toBeNull();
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
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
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

  it('shows localized resource and permission load errors with independent retry', async () => {
    const service = resourceService();
    const resourcesResponse = deferred<IamPageResult<{ resource: string; permissionCount: number }>>();
    const permissionsResponse = deferred<IamPageResult<IamPermission>>();
    service.listPermissionResources.mockReturnValueOnce(resourcesResponse.promise).mockResolvedValue({ items: resources, total: resources.length, page: 1, pageSize: 20 });
    service.listPermissions.mockReturnValueOnce(permissionsResponse.promise).mockImplementation((query) => permissionPage(permissions.filter((permission) => permission.resource === query.resource), query));
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await act(async () => {
      resourcesResponse.resolve({ items: resources, total: resources.length, page: 1, pageSize: 20 });
      await resourcesResponse.promise;
    });
    expect(await screen.findByRole('region', { name: 'iam.audit' })).toBeTruthy();
    await act(async () => {
      permissionsResponse.reject(new EnterpriseAdminIamServiceError('TIMEOUT', 'raw permission detail', undefined));
      await permissionsResponse.promise.catch(() => undefined);
    });
    expect(await screen.findByText('Failed to load role permissions')).toBeTruthy();
    expect(screen.getByText('The IAM service timed out. Please try again.')).toBeTruthy();
    expect(screen.queryByText(/raw resource|raw permission/)).toBeNull();

    view.rerender(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByText('IAM 服务响应超时，请稍后重试。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('checkbox', { name: '配置 iam.audit.read' })).toBeTruthy();
    service.listPermissionResources.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw resource detail', undefined));
    view.rerender(<RoleResourcesPanel key="resource-retry" role={role} service={service as unknown as EnterpriseAdminIamService} locale="zh-CN" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    expect(await screen.findByText('角色资源加载失败')).toBeTruthy();
    expect(screen.getByText('当前账号无权配置角色权限。')).toBeTruthy();
    expect(screen.queryByText(/raw resource/)).toBeNull();
    const resourceLoadsBeforeRetry = service.listPermissionResources.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    await waitFor(() => expect(service.listPermissionResources).toHaveBeenCalledTimes(resourceLoadsBeforeRetry + 1));
    expect(await screen.findByRole('button', { name: '配置资源 iam.audit' })).toBeTruthy();
  });

  it('applies a resource search typed immediately before saving after the save completes', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    service.grantRolePermission.mockReturnValue(grant.promise);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search resources' }), { target: { value: 'iam.audit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm save' }));
    await act(async () => {
      grant.resolve();
      await grant.promise;
    });
    await advanceDebounce();
    await waitFor(() => expect(service.listPermissionResources).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'iam.audit' }));
  });

  it('persists checked grants and unchecked revocations through role permissions', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    const onAuthorizationChange = vi.fn();
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onAuthorizationChange={onAuthorizationChange} onNotice={onNotice} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement;
    const update = screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement;
    expect(read.checked).toBe(true);
    fireEvent.click(read);
    fireEvent.click(update);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith({ key: 'resourceSaved' }));
    expect(onAuthorizationChange).toHaveBeenCalledTimes(1);
    expect(service.grantRolePermission).toHaveBeenCalledWith('role-custom', 'roles-update');
    expect(service.revokeRolePermission).toHaveBeenCalledWith('role-custom', 'roles-read');
    expect(vi.mocked(service.grantRolePermission).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(service.revokeRolePermission).mock.invocationCallOrder[0]!);
  });

  it('reloads resource assignments once after save when the parent echoes the authorization revision', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    function Host() {
      const [authorizationRevision, setAuthorizationRevision] = useState(0);
      return (
        <RoleResourcesPanel
          role={role}
          service={service as unknown as EnterpriseAdminIamService}
          locale="en-US"
          permissions={fullRolePermissions}
          authorizationRevision={authorizationRevision}
          onAuthorizationChange={() => setAuthorizationRevision((value) => value + 1)}
          onNotice={onNotice}
          onError={vi.fn()}
        />
      );
    }
    render(<Host />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    const loadCountBeforeSave = service.listPermissions.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await within(screen.getByRole('alertdialog')).findByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith({ key: 'resourceSaved' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(service.listPermissions).toHaveBeenCalledTimes(loadCountBeforeSave + 1);
  });

  it('reloads actual assignments after a partial save and reports structured failure feedback', async () => {
    const service = resourceService();
    const onNotice = vi.fn();
    const onError = vi.fn();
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
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={onError} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }));
    const loadCountBeforeSave = service.listPermissions.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm save' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith({
      kind: 'message',
      notice: { key: 'resourcePartialFailure', values: { completed: 1, total: 2 } },
    }));
    await waitFor(() => expect(service.listPermissions).toHaveBeenCalledTimes(loadCountBeforeSave + 1));
    expect(checkbox('Configure iam.roles.read').checked).toBe(true);
    expect(checkbox('Configure iam.roles.update').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, resource: 'iam.roles', roleId: role.id });
    expect(onNotice).not.toHaveBeenCalled();
  });
  it('keeps resource controls locked while reloading grants and reports refresh failures honestly', async () => {
    const service = resourceService();
    const refresh = deferred<IamPageResult<IamPermission>>();
    const onNotice = vi.fn();
    const onError = vi.fn();
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={onError} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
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
    await waitFor(() => expect(onError).toHaveBeenCalledWith({
      kind: 'message',
      notice: { key: 'resourceRefreshFailure', values: { completed: 1, total: 1 } },
    }));
    expect(screen.queryByText('Permission changes saved. Reloading actual grants…')).toBeNull();
    expect(screen.queryByText(/Actual grants were reloaded/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onNotice).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });

  it('keeps permission drafts across pages, selects a page in one action, and reviews every change before saving', async () => {
    const pagePermissions: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `draft-${index + 1}`,
      code: `iam.roles.draft_${index + 1}`,
      name: `Draft permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], pagePermissions);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const detail = within(await screen.findByRole('region', { name: 'iam.roles' }));
    await detail.findByRole('checkbox', { name: 'Configure iam.roles.draft_1' });

    const selectAll = detail.getByRole('checkbox', { name: 'Select permissions on this page' }) as HTMLInputElement;
    expect(selectAll.checked).toBe(false);
    fireEvent.click(selectAll);
    expect(selectAll.checked).toBe(true);
    expect(detail.getByText('20 selected')).toBeTruthy();
    expect(detail.getByText('20 pending changes')).toBeTruthy();

    fireEvent.click(detail.getByRole('button', { name: 'Next' }));
    const last = await detail.findByRole('checkbox', { name: 'Configure iam.roles.draft_21' }) as HTMLInputElement;
    expect(last.checked).toBe(false);
    fireEvent.click(last);
    expect(detail.getByText('21 pending changes')).toBeTruthy();

    fireEvent.click(detail.getByRole('button', { name: 'Previous' }));
    expect((await detail.findByRole('checkbox', { name: 'Configure iam.roles.draft_1' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Save resource configuration' });
    expect(within(dialog).getByRole('region', { name: 'To grant' })).toBeTruthy();
    expect(within(dialog).getByText('Draft permission 1')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(service.grantRolePermission).toHaveBeenCalledTimes(21));
  });

  it('searches the current resource on the server and returns to the first page', async () => {
    const pagePermissions: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `search-${index + 1}`,
      code: `iam.roles.search_${index + 1}`,
      name: `Search permission ${index + 1}`,
      resource: 'iam.roles',
      action: 'read',
    }));
    const service = resourceService([], pagePermissions);
    service.listPermissions.mockImplementation((query) => {
      const keyword = (query.keyword ?? '').toLowerCase();
      const items = pagePermissions.filter((permission) => !keyword || `${permission.name} ${permission.code}`.toLowerCase().includes(keyword));
      return permissionPage(items, query);
    });
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const detail = within(await screen.findByRole('region', { name: 'iam.roles' }));
    await detail.findByRole('checkbox', { name: 'Configure iam.roles.search_1' });
    fireEvent.click(detail.getByRole('button', { name: 'Next' }));
    await detail.findByRole('checkbox', { name: 'Configure iam.roles.search_21' });

    fireEvent.change(detail.getByRole('textbox', { name: 'Search permissions in this resource' }), { target: { value: 'search_21' } });
    await advanceDebounce();
    await waitFor(() => expect(service.listPermissions).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 20,
      resource: 'iam.roles',
      roleId: role.id,
      keyword: 'search_21',
    }));
    expect(await detail.findByRole('checkbox', { name: 'Configure iam.roles.search_21' })).toBeTruthy();
    expect(screen.queryByText('Search permission 1')).toBeNull();
  });

  it('guards unsaved drafts before switching resources and lets the operator keep editing', async () => {
    const service = resourceService([], permissions);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));

    fireEvent.click(within(row('iam.audit')).getByRole('button', { name: 'Configure resource iam.audit' }));
    const guard = await screen.findByRole('alertdialog', { name: 'Discard unsaved permission changes?' });
    expect(within(guard).getByText(/1 unsaved changes/u)).toBeTruthy();
    fireEvent.click(within(guard).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect((screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('1 pending changes')).toBeTruthy();

    fireEvent.click(within(row('iam.audit')).getByRole('button', { name: 'Configure resource iam.audit' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Discard unsaved permission changes?' })).getByRole('button', { name: 'Discard and switch' }));
    await waitFor(() => expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, resource: 'iam.audit', roleId: role.id }));
    expect(await screen.findByRole('checkbox', { name: 'Configure iam.audit.read' })).toBeTruthy();
    expect(screen.queryByText('1 pending changes')).toBeNull();
  });
});

describe('roles page integration', () => {
  it('keeps one shared selector and loads only the selected role across tabs and locales', async () => {
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    const { service, mocks } = rolesPageService([role, otherRole]);
    const view = render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);

    expect(await screen.findByRole('heading', { name: 'Roles' })).toBeTruthy();
    expect(screen.getByText('Compose stable permissions into roles and assign them by organizational responsibility.')).toBeTruthy();
    await screen.findByRole('region', { name: 'Role permissions' });
    const englishTabs = within(screen.getByRole('tablist', { name: 'Role configuration' })).getAllByRole('tab');
    expect(englishTabs.map((tab) => tab.textContent)).toEqual(['Permissions & menu', 'Permission design', 'Role members']);
    expect(englishTabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('region', { name: 'Role members' })).toBeNull();
    expect(mocks.listRoleBindings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Role members' }));
    expect(await screen.findByText('Alice Example')).toBeTruthy();
    expect(screen.getAllByRole('region', { name: 'Roles' })).toHaveLength(1);
    expect(roleSelectionButton('Custom role').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    expect((await screen.findAllByRole('region', { name: 'Permission design' })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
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

    view.rerender(<RolesPage service={service} locale="zh-CN" permissionScopes={['*']} />);
    expect(within(screen.getByRole('tablist', { name: '角色配置' })).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '权限与菜单', '权限设计', '角色成员管理',
    ]);
    expect(screen.queryByRole('tablist', { name: '角色管理' })).toBeNull();
    expect(screen.queryByRole('tab', { name: '当前组织' })).toBeNull();
    expect(screen.queryByRole('tab', { name: '系统角色' })).toBeNull();
    expect(screen.getAllByRole('region', { name: '角色管理' })).toHaveLength(1);
    expect(screen.getByText('Bob Example')).toBeTruthy();
  });

  it('keeps role list loading, empty, filtered, and retry states available', async () => {
    const listRoles = vi.fn<EnterpriseAdminIamService['listRoles']>();
    const { service } = rolesPageService();
    const panelService = { ...service, listRoles } as unknown as EnterpriseAdminIamService;
    const onSelectionChange = vi.fn();
    const props = {
      service: panelService, messages: rolesMessagesFor('en-US'), locale: 'en-US' as const, permissions: fullRolePermissions,
      selectedRoleId: null, onSelectRole: vi.fn(), onSelectionChange,
      onPermissions: vi.fn(), onDetails: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(),
    };
    const loading = deferred<IamPageResult<IamRole>>();
    listRoles.mockReturnValueOnce(loading.promise);
    const view = render(<RoleListPanel {...props} />);
    expect(screen.getByText('Loading roles…')).toBeTruthy();
    await act(async () => { loading.resolve({ items: [], total: 0, page: 1, pageSize: 20 }); await loading.promise; });
    expect(await screen.findByText('No roles yet')).toBeTruthy();
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);

    listRoles.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw detail', undefined));
    view.rerender(<RoleListPanel {...props} revision={1} />);
    expect(await screen.findByText('Failed to load roles')).toBeTruthy();
    listRoles.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No roles yet')).toBeTruthy();
    expect(listRoles).toHaveBeenCalledTimes(3);

    listRoles.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search roles by name, code, or label' }), { target: { value: 'missing' } });
    await advanceDebounce();
    expect(await screen.findByText('No matching roles')).toBeTruthy();
    expect(listRoles).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'missing', organizationScope: 'current-organization' });
  });

  it('preserves visited-tab drafts until the selected role changes', async () => {
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    const { service, mocks } = rolesPageService([role, otherRole]);
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    expect(screen.getByText('1 pending changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    await screen.findByRole('region', { name: 'Assigned permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    expect(await screen.findByText('1 pending changes')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(roleSelectionButton('Other role'));
    await screen.findByText('No unsaved changes');
    expect(mocks.listPermissionResources.mock.calls.length).toBe(2);
  });

  it('refreshes an already visited permissions tab after resource grants', async () => {
    const { service, mocks } = authorizationService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const assignedBefore = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assignedBefore.findByText('Read roles')).toBeTruthy();
    const loadsBeforeSave = mocks.listRolePermissions.mock.calls.length;

    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await within(screen.getByRole('alertdialog')).findByRole('button', { name: 'Confirm save' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const assignedAfter = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assignedAfter.findByText('Update roles')).toBeTruthy();
    expect(mocks.listRolePermissions.mock.calls.length).toBeGreaterThan(loadsBeforeSave);
  });

  it('discards stale resource deltas after permission grants in the other tab', async () => {
    const { service } = authorizationService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement;
    fireEvent.click(read);
    expect(screen.getByText('1 pending changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const catalog = within(await screen.findByRole('region', { name: 'Permission catalog' }));
    const updateRow = (await catalog.findByText('Update roles')).closest('tr');
    if (updateRow === null) throw new Error('Missing update permission row');
    fireEvent.click(within(updateRow).getByRole('button', { name: 'Grant permission iam.roles.update' }));
    const assigned = within(screen.getByRole('region', { name: 'Assigned permissions' }));
    expect(await assigned.findByText('Update roles')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    expect(await screen.findByText('No unsaved changes')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: 'Configure iam.roles.update' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });

  it('refreshes visited permissions after a committed resource grant reports a client failure', async () => {
    const { service, mocks, assigned } = authorizationService();
    mocks.grantRolePermission.mockImplementation(async (_roleId: string, permissionId: string) => {
      assigned.add(permissionId);
      throw new Error('response lost after commit');
    });
    const onAuthorizationChange = vi.fn();
    const feedback = recordConsoleToasts();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} onAuthorizationChange={onAuthorizationChange} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const assignedBefore = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assignedBefore.findByText('Read roles')).toBeTruthy();
    const loadsBeforeSave = mocks.listRolePermissions.mock.calls.length;

    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await within(screen.getByRole('alertdialog')).findByRole('button', { name: 'Confirm save' }));

    await waitFor(() => expect(feedback.toasts).toHaveLength(1));
    expect(feedback.toasts[0]?.kind).toBe('error');
    expect(feedback.toasts[0]?.title).toBe('Operation failed. Please try again.');
    expect(feedback.toasts[0]?.description).toBe('Permission changes could not be completed (0 / 1). Actual grants were reloaded; review and retry.');
    expect(onAuthorizationChange).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const assignedAfter = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assignedAfter.findByText('Update roles')).toBeTruthy();
    expect(mocks.listRolePermissions.mock.calls.length).toBeGreaterThan(loadsBeforeSave);
    feedback.stop();
  });

  it('discards stale resource drafts after a committed permission revoke reports a client failure', async () => {
    const { service, mocks, assigned } = authorizationService();
    const failure = new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined);
    mocks.revokeRolePermission.mockImplementation(async (_roleId: string, permissionId: string) => {
      assigned.delete(permissionId);
      throw failure;
    });
    const feedback = recordConsoleToasts();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' }));
    expect(screen.getByText('1 pending changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Permissions & menu' }));
    const assignedPermissions = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assignedPermissions.findByRole('button', { name: 'Revoke permission iam.roles.read' }));
    await waitFor(() => expect(feedback.toasts).toHaveLength(1));
    expect(feedback.toasts[0]?.kind).toBe('error');
    expect(feedback.toasts[0]?.title).toBe('Operation failed. Please try again.');
    expect(feedback.toasts[0]?.description).toBe('Your account does not have permission to manage role permissions.');

    fireEvent.click(screen.getByRole('tab', { name: 'Permission design' }));
    expect(await screen.findByText('No unsaved changes')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Configure iam.roles.read' }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    feedback.stop();
  });

  it('shows member operation failures as a localized error toast without leaking transport detail', async () => {
    const { service, mocks } = rolesPageService();
    mocks.updateRoleBinding.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('CONFLICT', 'raw transport detail', undefined));
    const feedback = recordConsoleToasts();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });
    fireEvent.click(screen.getByRole('tab', { name: 'Role members' }));
    await screen.findByText('Alice Example');
    fireEvent.click(within(row('Alice Example')).getByRole('button', { name: 'Edit member Alice Example (membership-role-custom)' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit membership' })).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(feedback.toasts).toHaveLength(1));
    expect(feedback.toasts[0]?.kind).toBe('error');
    expect(feedback.toasts[0]?.title).toBe('Operation failed. Please try again.');
    expect(feedback.toasts[0]?.description).toBe('This member already has a role assignment in this scope, or the configuration violates separation of duties.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
    expect(document.querySelector('.ea-message.is-error')).toBeNull();
    feedback.stop();
  });

  it('creates, inspects, edits, and deletes a role through accessible dialogs', async () => {
    const { service, mocks } = rolesPageService();
    const toasts: Array<{ title: string; description?: string }> = [];
    const onToast = (event: Event): void => {
      if (event instanceof CustomEvent) toasts.push(event.detail as { title: string; description?: string });
    };
    window.addEventListener('sdkwork-enterprise-admin:toast', onToast);
    const view = render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    const create = screen.getByRole('button', { name: '+ Create role' });
    create.focus();
    await chooseRoleListAction('Create role');
    let dialog = await screen.findByRole('dialog', { name: 'Create role' });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'English name' }));
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(create);
    expect(view.container.inert).toBe(false);

    await chooseRoleListAction('Create role');
    dialog = await screen.findByRole('dialog', { name: 'Create role' });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing role form');
    expect(form.noValidate).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const validation = within(dialog).getByRole('alert');
    expect(validation.textContent).toBe('English name and Chinese name are required.');
    expect(within(dialog).getByRole('textbox', { name: 'English name' }).getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog).queryByRole('textbox', { name: 'Role code' })).toBeNull();
    view.rerender(<RolesPage service={service} locale="zh-CN" permissionScopes={['*']} />);
    expect(await within(dialog).findByText('请填写英文名称和中文名称。')).toBeTruthy();
    expect(screen.queryByText('English name and Chinese name are required.')).toBeNull();
    view.rerender(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'English name' }), { target: { value: 'Audit role' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Chinese name' }), { target: { value: '审计角色' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createRole).toHaveBeenCalledTimes(1));
    const generatedCode = mocks.createRole.mock.calls[0]?.[0].code as string;
    expect(generatedCode).toMatch(/^audit_role_[a-z0-9]{8}$/);
    expect(mocks.createRole).toHaveBeenCalledWith({ code: generatedCode, nameEn: 'Audit role', nameZh: '审计角色' });
    await waitFor(() => expect(toasts).toContainEqual(expect.objectContaining({ description: 'Role created.' })));
    expect(screen.queryByRole('dialog', { name: 'Create role' })).toBeNull();
    expect(view.container.inert).toBe(false);
    await waitFor(() => roleSelectionButton('Audit role'));
    expect(roleSelectionButton('Audit role').getAttribute('aria-pressed')).toBe('true');
    expect(roleSelectionButton('Audit role').textContent).toContain('审计角色');

    const details = screen.getByRole('button', { name: 'View details Audit role' });
    details.focus();
    fireEvent.click(details);
    dialog = await screen.findByRole('dialog', { name: 'Role details' });
    expect(within(dialog).getByText(generatedCode)).toBeTruthy();
    expect(within(dialog).getByText('审计角色')).toBeTruthy();
    expect(view.container.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(details);

    const edit = screen.getByRole('button', { name: 'Edit Audit role' });
    edit.focus();
    fireEvent.click(edit);
    dialog = await screen.findByRole('dialog', { name: 'Edit role' });
    expect(document.activeElement).toBe(within(dialog).getByRole('textbox', { name: 'English name' }));
    expect((within(dialog).getByRole('textbox', { name: 'Chinese name' }) as HTMLInputElement).value).toBe('审计角色');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'English name' }), { target: { value: 'Audit manager' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateRole).toHaveBeenCalledWith('role-created', { code: generatedCode, nameEn: 'Audit manager', nameZh: '审计角色', status: 'active' }));
    await waitFor(() => expect(toasts).toContainEqual(expect.objectContaining({ description: 'Role updated.' })));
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
    await waitFor(() => expect(toasts).toContainEqual(expect.objectContaining({ description: 'Role deleted.' })));
    expect(mocks.deleteRole).toHaveBeenCalledWith('role-created');
    await waitFor(() => expect(screen.queryAllByRole('button').filter((button) => button.hasAttribute('aria-pressed') && button.textContent?.includes('Audit manager'))).toHaveLength(0));
    expect(view.container.inert).toBe(false);
    window.removeEventListener('sdkwork-enterprise-admin:toast', onToast);
  });

  it('warns before submit when the typed role code or English name already exists', async () => {
    const { service, mocks } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    await chooseRoleListAction('Create role');
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'English name' }), { target: { value: 'Custom role' } });
    expect(await within(dialog).findByText('This English name already exists. Choose another name.')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Chinese name' }), { target: { value: '自定义角色' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('This English name already exists. Choose another name.');
    expect(mocks.createRole).not.toHaveBeenCalled();
  });

  it('generates a compliant role code automatically without asking the operator to type one', async () => {
    const { service, mocks } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    await chooseRoleListAction('Create role');
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    expect(within(dialog).queryByRole('textbox', { name: 'Role code' })).toBeNull();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'English name' }), { target: { value: 'Audit role' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Chinese name' }), { target: { value: '审计角色' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createRole).toHaveBeenCalledTimes(1));
    expect(mocks.createRole.mock.calls[0]?.[0].code).toMatch(/^audit_role_[a-z0-9]{8}$/);
  });

  it('confirms availability for a unique name before submit', async () => {
    const { service } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    await chooseRoleListAction('Create role');
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'English name' }), { target: { value: 'Brand New Role' } });
    expect(await within(dialog).findByText('This name is available.')).toBeTruthy();
  });

  it('allows personalizing the role code in edit with validation', async () => {
    const { service, mocks } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Custom role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit role' });
    const codeInput = within(dialog).getByRole('textbox', { name: 'Role code' }) as HTMLInputElement;
    expect(codeInput.value).toBe('custom_role');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Chinese name' }), { target: { value: '自定义角色' } });
    fireEvent.change(codeInput, { target: { value: 'Invalid Code' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Role code must be 2-64 characters: a lowercase letter followed by lowercase letters, digits, or underscores.');
    expect(mocks.updateRole).not.toHaveBeenCalled();

    fireEvent.change(codeInput, { target: { value: 'custom_operator' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateRole).toHaveBeenCalledWith('role-custom', {
      code: 'custom_operator',
      nameEn: 'Custom role',
      nameZh: '自定义角色',
      status: 'active',
    }));
  });

  it('copies the role code from the details drawer', async () => {
    const { service } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    fireEvent.click(screen.getByRole('button', { name: 'View details Custom role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Role details' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy code custom_role' }));
    expect(await within(dialog).findByText('Copied')).toBeTruthy();
  });

  it('merges create and initialize into one hover dropdown in the search row without scope tabs or an eyebrow', async () => {
    const { service } = rolesPageService();
    const view = render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    expect(screen.queryByRole('tablist', { name: 'Roles' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Current organization' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'System roles' })).toBeNull();
    expect(view.container.querySelector('.ea-role-scope-bar')).toBeNull();

    // One row only: the search field and the single dropdown trigger share
    // the list header; neither action is a standalone button any more.
    const trigger = screen.getByRole('button', { name: '+ Create role' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    const listHeader = trigger.closest('.ea-role-list-header');
    expect(listHeader).not.toBeNull();
    expect(listHeader?.contains(screen.getByRole('textbox', { name: 'Search roles by name, code, or label' }))).toBe(true);
    expect(screen.queryByRole('menuitem', { name: 'Create role' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Initialize roles' })).toBeNull();

    // Hover opens the merged menu (with aligned leading icons) without
    // moving focus; leaving the row closes it again.
    fireEvent.mouseOver(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const createItem = screen.getByRole('menuitem', { name: 'Create role' });
    const initializeItem = screen.getByRole('menuitem', { name: 'Initialize roles' });
    expect(createItem.querySelector('.ea-dropdown-item-icon')?.textContent).toBe('+');
    expect(initializeItem.querySelector('.ea-dropdown-item-icon')?.textContent).toBe('✦');
    expect(document.activeElement).not.toBe(createItem);
    fireEvent.mouseOut(trigger);
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
    expect(screen.queryByRole('menuitem', { name: 'Initialize roles' })).toBeNull();

    expect(view.container.querySelector('.ea-roles-page-header .ea-eyebrow')).toBeNull();
    expect(screen.queryByText('Identity and access management')).toBeNull();
  });

  it('shows localized role failures as an error toast without an inline banner', async () => {
    const { service, mocks } = rolesPageService();
    mocks.deleteRole.mockRejectedValueOnce(new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined));
    const feedback = recordConsoleToasts();
    const view = render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Custom role' }));
    const confirmation = await screen.findByRole('alertdialog', { name: 'Delete role' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete role' }));

    await waitFor(() => expect(feedback.toasts).toHaveLength(1));
    expect(feedback.toasts[0]?.kind).toBe('error');
    expect(feedback.toasts[0]?.title).toBe('Operation failed. Please try again.');
    expect(feedback.toasts[0]?.description).toBe('Your account does not have permission to manage roles.');
    expect(feedback.toasts[0]?.description).not.toContain('raw transport detail');
    expect(view.container.querySelector('.ea-page-stack > .ea-message.is-error')).toBeNull();
    expect(document.querySelector('.ea-message.is-error')).toBeNull();
    expect(view.container.inert).toBe(false);
    feedback.stop();
  });
});

describe('role permission catalog', () => {
  it('disables grant and revoke independently when the session lacks write scopes', async () => {
    const service = resourceService();
    const readOnly = resolveRoleActionPermissions(['iam.roles.read']);
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={readOnly} onNotice={vi.fn()} onError={vi.fn()} />);
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    const catalog = within(screen.getByRole('region', { name: 'Permission catalog' }));
    expect(await assigned.findByRole('button', { name: 'Revoke permission iam.roles.read' })).toHaveProperty('disabled', true);
    expect(await catalog.findByRole('button', { name: 'Grant permission iam.roles.update' })).toHaveProperty('disabled', true);
    expect(service.grantRolePermission).not.toHaveBeenCalled();
    expect(service.revokeRolePermission).not.toHaveBeenCalled();
  });

  it('keeps resource checkboxes read-only without either write scope', async () => {
    const service = resourceService();
    const readOnly = resolveRoleActionPermissions(['iam.roles.read']);
    render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={readOnly} onNotice={vi.fn()} onError={vi.fn()} />);
    await screen.findByRole('checkbox', { name: 'Configure iam.audit.read' });
    fireEvent.click(screen.getByRole('button', { name: 'Configure resource iam.roles' }));
    const detail = within(await screen.findByRole('region', { name: 'iam.roles' }));
    await detail.findByRole('checkbox', { name: 'Configure iam.roles.read' });
    expect(detail.getByRole('checkbox', { name: 'Configure iam.roles.read' })).toHaveProperty('disabled', true);
    expect(detail.getByRole('checkbox', { name: 'Configure iam.roles.update' })).toHaveProperty('disabled', true);
    expect(detail.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });

  it('reports a stored permission mutation failure without an inline banner', async () => {
    const service = resourceService();
    const failure = new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'raw transport detail', undefined);
    service.revokeRolePermission.mockRejectedValueOnce(failure);
    const onError = vi.fn();
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={onError} />);
    const assignedRegion = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assignedRegion.findByRole('button', { name: 'Revoke permission iam.roles.read' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith({ kind: 'service', reason: failure, context: 'permissions' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

  it('blocks stale debounce reads during a mutation and reloads the latest query afterward', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    const onNotice = vi.fn();
    service.grantRolePermission.mockReturnValue(grant.promise);
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={vi.fn()} />);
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
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'Update roles', roleId: role.id, assigned: false });
    expect(service.listPermissions).toHaveBeenCalledTimes(initialReadCount + 1);
  });

  it('reloads a pending query after mutation failure without discarding the error', async () => {
    const service = resourceService();
    const grant = deferred<void>();
    service.grantRolePermission.mockReturnValue(grant.promise);
    const onError = vi.fn();
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={onError} />);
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
    await waitFor(() => expect(onError).toHaveBeenCalledWith({
      kind: 'service',
      reason: expect.objectContaining({ code: 'PERMISSION_DENIED' }),
      context: 'permissions',
    }));
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'Update roles', roleId: role.id, assigned: false });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('raw transport detail')).toBeNull();
  });

  it('does not publish a stale permission mutation notice after the role changes', async () => {
    const service = resourceService();
    const revoke = deferred<void>();
    const onNotice = vi.fn();
    service.revokeRolePermission.mockReturnValue(revoke.promise);
    const view = render(<RolePermissionsPanel key={role.id} role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={vi.fn()} />);
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    fireEvent.click(await assigned.findByRole('button', { name: 'Revoke permission iam.roles.read' }));
    const otherRole: IamRole = { ...role, id: 'role-other', code: 'other_role', name: 'Other role' };
    view.rerender(<RolePermissionsPanel key={otherRole.id} role={otherRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={onNotice} onError={vi.fn()} />);
    await act(async () => {
      revoke.resolve();
      await revoke.promise;
    });
    expect(onNotice).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Role permissions' })).toBeTruthy();
  });

  it('paginates and filters assigned and catalog permissions independently on the server', async () => {
    const assignedItems: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
      id: `assigned-${index + 1}`,
      code: `iam.assigned_${index + 1}.read`,
      name: `Assigned permission ${index + 1}`,
      resource: `iam.assigned_${index + 1}`,
      action: 'read',
    }));
    const catalogItems: readonly IamPermission[] = Array.from({ length: 21 }, (_, index) => ({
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
    render(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await advanceDebounce();

    expect(service.listRolePermissions).toHaveBeenNthCalledWith(1, role.id, { page: 1, pageSize: 20, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(1, { page: 1, pageSize: 20, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 1')).toBeTruthy();
    expect(screen.getByText('Catalog permission 1')).toBeTruthy();
    expect(screen.queryByText('Assigned permission 21')).toBeNull();
    expect(screen.queryByText('Catalog permission 21')).toBeNull();

    const assignedRegion = within(screen.getByRole('region', { name: 'Assigned permissions' }));
    const catalogRegion = within(screen.getByRole('region', { name: 'Permission catalog' }));
    fireEvent.click(assignedRegion.getByRole('button', { name: 'Next' }));
    await settle();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(2, role.id, { page: 2, pageSize: 20, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(2, { page: 1, pageSize: 20, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 21')).toBeTruthy();
    expect(screen.queryByText('Assigned permission 1')).toBeNull();
    expect(screen.getByText('Catalog permission 1')).toBeTruthy();

    fireEvent.click(catalogRegion.getByRole('button', { name: 'Next' }));
    await settle();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(3, role.id, { page: 2, pageSize: 20, keyword: '' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(3, { page: 2, pageSize: 20, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Catalog permission 21')).toBeTruthy();
    expect(screen.queryByText('Catalog permission 1')).toBeNull();

    fireEvent.change(assignedRegion.getByRole('textbox', { name: 'Search assigned permissions' }), { target: { value: 'Assigned permission 21' } });
    await advanceDebounce();
    expect(service.listRolePermissions).toHaveBeenNthCalledWith(4, role.id, { page: 1, pageSize: 20, keyword: 'Assigned permission 21' });
    expect(service.listPermissions).toHaveBeenNthCalledWith(4, { page: 2, pageSize: 20, keyword: '', roleId: role.id, assigned: false });
    expect(screen.getByText('Assigned permission 21')).toBeTruthy();

    fireEvent.change(catalogRegion.getByRole('textbox', { name: 'Search permission code, name, resource, or action' }), { target: { value: 'Catalog permission 21' } });
    await advanceDebounce();
    await settle();
    expect(service.listRolePermissions).toHaveBeenLastCalledWith(role.id, { page: 1, pageSize: 20, keyword: 'Assigned permission 21' });
    expect(service.listPermissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'Catalog permission 21', roleId: role.id, assigned: false });
    expect(service.listRolePermissions).toHaveBeenCalledTimes(5);
    expect(service.listPermissions).toHaveBeenCalledTimes(5);
    expect(screen.getByText('Assigned permission 21')).toBeTruthy();
    expect(screen.getByText('Catalog permission 21')).toBeTruthy();
  });

  it('blocks new memberships for disabled roles while preserving cleanup of existing members', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([roleBinding(role.id, 'membership-1', 'Alice Example')], { page: 1, pageSize: 20 }));
    const disabledRole: IamRole = { ...role, status: 'disabled' };
    const view = render(<RoleMembersPanel role={disabledRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    await screen.findByText('Alice Example');
    const add = screen.getByRole('button', { name: '+ Add member' });
    expect(add).toHaveProperty('disabled', true);
    const hintId = add.getAttribute('aria-describedby');
    expect(hintId).not.toBeNull();
    expect(document.getElementById(hintId!)?.textContent).toContain('Disabled roles cannot receive new members');
    expect(screen.getByRole('button', { name: 'Edit member Alice Example (membership-1)' })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: 'Remove member Alice Example (membership-1)' })).toHaveProperty('disabled', false);

    const permissionService = resourceService();
    view.rerender(<RoleResourcesPanel role={disabledRole} service={permissionService as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    const read = await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' });
    expect(read).toHaveProperty('disabled', true);
    expect(screen.getByText('Permissions for a disabled role are read-only. Activate the role before making changes.')).toBeTruthy();

    view.rerender(<RolePermissionsPanel role={disabledRole} service={permissionService as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const assigned = within(await screen.findByRole('region', { name: 'Assigned permissions' }));
    expect(await assigned.findByRole('button', { name: 'Revoke permission iam.roles.read' })).toHaveProperty('disabled', true);
    expect(assigned.getByText('Read roles')).toBeTruthy();
    expect(permissionService.revokeRolePermission).not.toHaveBeenCalled();
  });

  it('keeps standard roles read-only in resource and permission configuration', async () => {
    const service = resourceService([permissions[0]!]);
    const standardRole: IamRole = { ...role, standard: true, organizationId: '0' };
    const view = render(<RoleResourcesPanel role={standardRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
    expect(await screen.findByRole('checkbox', { name: 'Configure iam.roles.read' })).toBeTruthy();

    expect(screen.getByText('Standard roles are platform-managed and read-only.')).toBeTruthy();
    const resourceCheckboxes = within(screen.getByRole('region', { name: 'iam.roles' })).getAllByRole('checkbox');
    expect(resourceCheckboxes).toHaveLength(3);
    for (const element of resourceCheckboxes) {
      if (!(element instanceof HTMLInputElement)) throw new Error('Expected a resource permission checkbox');
      expect(element.disabled).toBe(true);
      fireEvent.click(element);
    }
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.click(save);

    view.rerender(<RolePermissionsPanel role={standardRole} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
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
    const view = render(<RoleResourcesPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
    const resourcePanel = within(screen.getAllByRole('region', { name: 'Permission design' })[0]!);
    fireEvent.click(await resourcePanel.findByRole('button', { name: 'Configure resource iam.roles' }));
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

    view.rerender(<RolePermissionsPanel role={role} service={service as unknown as EnterpriseAdminIamService} locale="en-US" permissions={fullRolePermissions} onNotice={vi.fn()} onError={vi.fn()} />);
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

describe('roles page organization scope', () => {
  it('loads only current-organization roles and never requests the system scope', async () => {
    const { service, mocks } = rolesPageService([role, systemRole]);
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);

    expect((await screen.findAllByText('Custom role')).length).toBeGreaterThan(0);
    expect(screen.queryByText('System role')).toBeNull();
    expect(mocks.listRoles).toHaveBeenCalledWith(expect.objectContaining({ organizationScope: 'current-organization' }));
    expect(mocks.listRoles.mock.calls.some(([query]) => query.organizationScope === 'system')).toBe(false);
    expect(screen.queryByRole('tab', { name: 'Current organization' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'System roles' })).toBeNull();
    expect(screen.getByRole('button', { name: /Create role/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit Custom role' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete Custom role' })).toBeTruthy();
  });

  it('initializes current-organization roles from an industry template through the backend apply operation', async () => {
    const { service, mocks } = rolesPageService([role]);
    const feedback = recordConsoleToasts();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);
    await screen.findByRole('region', { name: 'Role permissions' });

    await chooseRoleListAction('Initialize roles');
    const dialog = await screen.findByRole('dialog', { name: 'Role templates' });
    expect(mocks.listRoleTemplates).toHaveBeenCalledTimes(1);
    expect(await within(dialog).findByRole('button', { name: /Internet company roles/u })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Financial institution roles/u })).toBeTruthy();

    // Industry filter narrows the catalog before a template is chosen.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Financial institution' }));
    expect(within(dialog).queryByRole('button', { name: /Internet company roles/u })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'All industries' }));
    expect(await within(dialog).findByRole('button', { name: /Internet company roles/u })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /Internet company roles/u }));
    expect(within(dialog).getByText('Product Manager')).toBeTruthy();
    expect(within(dialog).getByText('iam.roles.read')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize roles from template' }));
    await waitFor(() => expect(mocks.applyRoleTemplate).toHaveBeenCalledWith('iamrtpl-internet-company'));
    await waitFor(() => expect(feedback.toasts.some((toast) => `${toast.title} ${toast.description ?? ''}`.includes('Created 1 roles'))).toBe(true));
    expect((await screen.findAllByText('Product Manager')).length).toBeGreaterThan(0);
    expect(mocks.listRoles.mock.calls.some(([query]) => query.organizationScope === 'system')).toBe(false);
    feedback.stop();
  });

  it('offers edit and delete for enterprise-owned roles cloned from standard presets', async () => {
    const enterpriseClone: IamRole = {
      ...role, id: 'role-clone', code: 'org_admin', name: 'Organization Admin', labels: { 'en-US': 'Organization Admin', 'zh-CN': '组织管理员' },
    };
    const { service, mocks } = rolesPageService([enterpriseClone]);
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} />);

    const edit = await screen.findByRole('button', { name: 'Edit Organization Admin' });
    const remove = screen.getByRole('button', { name: 'Delete Organization Admin' });
    expect(edit).toHaveProperty('disabled', false);
    expect(remove).toHaveProperty('disabled', false);

    fireEvent.click(edit);
    expect(await screen.findByRole('dialog', { name: 'Edit role' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(remove);
    const confirmation = await screen.findByRole('alertdialog', { name: 'Delete role' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete role' }));
    await waitFor(() => expect(mocks.deleteRole).toHaveBeenCalledWith(enterpriseClone.id));
    await waitFor(() => expect(screen.queryAllByText('Organization Admin')).toHaveLength(0));
  });

  it('tenant sessions list the tenant-level role scope instead of current-organization', async () => {
    const { service, mocks } = rolesPageService();
    render(<RolesPage service={service} locale="en-US" permissionScopes={['*']} sessionLoginScope="TENANT" />);

    await waitFor(() => expect(mocks.listRoles).toHaveBeenCalledWith(expect.objectContaining({ organizationScope: 'system' })));
    expect(mocks.listRoles).not.toHaveBeenCalledWith(expect.objectContaining({ organizationScope: 'current-organization' }));
  });

  it('tenant sessions omit organization-membership principals and default to tenant scope', async () => {
    const service = roleMembersService();
    service.listRoleBindings.mockResolvedValue(bindingPage([], { page: 1, pageSize: 20, keyword: '' }));
    service.listRolePrincipalCandidates.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    render(
      <RoleMembersPanel
        role={systemRole}
        service={service as unknown as EnterpriseAdminIamService}
        locale="en-US"
        permissions={fullRolePermissions}
        sessionLoginScope="TENANT"
        onNotice={vi.fn()}
        onError={vi.fn()}
      />,
    );

    await screen.findByText('No role members yet');
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    const drawer = await screen.findByRole('dialog', { name: 'Add member' });
    expect(within(drawer).queryByRole('radio', { name: 'Organization member' })).toBeNull();
    expect((within(drawer).getByRole('radio', { name: 'User' }) as HTMLInputElement).checked).toBe(true);
    await waitFor(() => expect(service.listRolePrincipalCandidates).toHaveBeenCalledWith('user', expect.objectContaining({ page: 1 })));
    const scopeSelect = within(drawer).getByLabelText('Scope type') as HTMLSelectElement;
    expect(scopeSelect.value).toBe('tenant');
  });
});
