// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminIamService, IamPageResult, IamPermission, IamRole } from '../src/services/enterpriseAdminIamService.ts';
import { RolePermissionsPanel } from '../src/pages/RolePermissionsPanel.tsx';
import { resolveRoleActionPermissions } from '../src/pages/roleWorkspaceModel.ts';

const role: IamRole = {
  id: 'role-1',
  code: 'qa_operator',
  name: 'QA Operator',
  status: 'active',
  organizationId: 'org-1',
  roleClass: null,
  standard: false,
  labels: {},
  descriptions: {},
};

function permission(id: string, code: string): IamPermission {
  return { id, code, name: code, resource: code.split('.')[0] ?? code, action: 'read' };
}

function page(items: readonly IamPermission[]): IamPageResult<IamPermission> {
  return { items: [...items], total: items.length, page: 1, pageSize: 100 };
}

function fakeService(
  assigned: readonly IamPermission[],
  menuEntries: readonly { targetKind: 'default' | 'group' | 'page'; targetId: string; visibility: 'locked' | 'hidden' }[] = [],
): EnterpriseAdminIamService {
  return {
    listRolePermissions: vi.fn(async (_roleId: string, query: { page: number; pageSize: number }) =>
      query.pageSize > 20 ? page(assigned) : { ...page(assigned.slice(0, 20)), page: query.page, pageSize: query.pageSize }),
    listPermissions: vi.fn(async () => page([])),
    retrieveRoleMenuPolicy: vi.fn(async (roleId: string) => ({ roleId, entries: [...menuEntries] })),
    replaceRoleMenuPolicy: vi.fn(async (roleId: string, entries: typeof menuEntries) => ({ roleId, entries: [...entries] })),
  } as unknown as EnterpriseAdminIamService;
}

afterEach(cleanup);

describe('role menu access preview', () => {
  it('renders allowed pages and counts derived from the granted permission codes', async () => {
    const service = fakeService([
      permission('p1', 'iam.roles.read'),
      permission('p2', 'iam:self'),
    ]);
    render(
      <RolePermissionsPanel
        role={role}
        service={service}
        locale="en-US"
        permissions={resolveRoleActionPermissions(['*'])}
        navigationLabels={{
          pages: { roles: 'Role management', workspace: 'Personal workspace', appearance: 'Theme & appearance' },
          groups: { roles: 'Role management', settings: 'Enterprise settings' },
        }}
        onNotice={vi.fn()}
        onError={vi.fn()}
      />,
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'Menu access' }));
    expect(await screen.findByText('Menu access preview')).toBeTruthy();
    // iam.roles.read + iam:self => roles plus the six visible iam:self pages
    // (workspace, account-egress, oauth-official-accounts,
    // oauth-mini-program-accounts, client-capabilities, appearance) allowed
    // (7); `suites` and `agents` are product-hidden from the menu (52 declared
    // pages - 2 = 50 visible), and apps now requires
    // appstore.listings.admin.read, so it is locked with the other 43 pages.
    expect(await screen.findByText('7 allowed · 43 locked')).toBeTruthy();
    expect(screen.getByText('Role management', { selector: 'dt > span' }).closest('dt')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Role management (1/1)');
    expect(screen.getByText('Enterprise settings', { selector: 'dt > span' }).closest('dt')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Enterprise settings (2/6)');
    expect(screen.getByText(/Personal workspace, Theme & appearance/)).toBeTruthy();
  });

  it('edits and saves the role menu policy, then the preview follows the saved policy', async () => {
    const service = fakeService(
      [permission('p1', 'iam.roles.read'), permission('p2', 'iam:self')],
      [{ targetKind: 'page', targetId: 'seats', visibility: 'hidden' }],
    );
    const onNotice = vi.fn();
    render(
      <RolePermissionsPanel
        role={role}
        service={service}
        locale="en-US"
        permissions={resolveRoleActionPermissions(['*'])}
        navigationLabels={{
          pages: { roles: 'Role management', workspace: 'Personal workspace', appearance: 'Theme & appearance' },
          groups: { roles: 'Role management', settings: 'Enterprise settings' },
        }}
        onNotice={onNotice}
        onError={vi.fn()}
      />,
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'Menu access' }));
    expect(await screen.findByText('Role menu policy')).toBeTruthy();
    // Server policy hides seats: preview totals drop it (7 allowed, 42 locked).
    expect(await screen.findByText('7 allowed · 42 locked')).toBeTruthy();

    const saveButton = screen.getByRole('button', { name: 'Save menu policy' });
    expect(saveButton.hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Menu policy for Role management'), { target: { value: 'hidden' } });
    await waitFor(() => expect(saveButton.hasAttribute('disabled')).toBe(false));
    fireEvent.click(saveButton);

    await waitFor(() => expect(service.replaceRoleMenuPolicy).toHaveBeenCalledTimes(1));
    const entries = vi.mocked(service.replaceRoleMenuPolicy).mock.calls[0]?.[1] ?? [];
    expect(entries).toContainEqual({ targetKind: 'default', targetId: '*', visibility: 'locked' });
    expect(entries).toContainEqual({ targetKind: 'page', targetId: 'seats', visibility: 'hidden' });
    expect(entries).toContainEqual({ targetKind: 'page', targetId: 'roles', visibility: 'hidden' });
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith({ key: 'menuPolicySaved' }));
    // Roles page now hidden too (it was allowed): 6 allowed, 42 locked of 48 visible.
    expect(await screen.findByText('6 allowed · 42 locked')).toBeTruthy();
  });

  it('keeps permission grants visible by default and opens menu access as a separate tab', async () => {
    const service = fakeService([permission('p1', 'iam.roles.read')]);
    render(
      <RolePermissionsPanel
        role={role}
        service={service}
        locale="en-US"
        permissions={resolveRoleActionPermissions(['*'])}
        navigationLabels={{
          pages: { roles: 'Role management' },
          groups: { roles: 'Role management' },
        }}
        onNotice={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(await screen.findByText('Assigned permissions')).toBeTruthy();
    expect(screen.queryByText('Menu access preview')).toBeNull();
    const grantsTab = screen.getByRole('tab', { name: 'Permission grants' });
    const menuTab = screen.getByRole('tab', { name: 'Menu access' });
    expect(grantsTab.getAttribute('aria-selected')).toBe('true');
    expect(menuTab.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(menuTab);
    expect(await screen.findByText('Menu access preview')).toBeTruthy();
    expect(screen.queryByText('Assigned permissions')).toBeNull();
    expect(menuTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(menuTab, { key: 'ArrowLeft' });
    expect(await screen.findByText('Assigned permissions')).toBeTruthy();
    expect(grantsTab.getAttribute('aria-selected')).toBe('true');
  });

  it('stays hidden without navigation labels (standalone embeds)', async () => {
    const service = fakeService([permission('p1', 'iam.roles.read')]);
    render(
      <RolePermissionsPanel
        role={role}
        service={service}
        locale="en-US"
        permissions={resolveRoleActionPermissions(['*'])}
        onNotice={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(await screen.findByText('Assigned permissions')).toBeTruthy();
    expect(screen.queryByText('Menu access preview')).toBeNull();
    expect(service.listRolePermissions).toHaveBeenCalledTimes(1);
  });
});
