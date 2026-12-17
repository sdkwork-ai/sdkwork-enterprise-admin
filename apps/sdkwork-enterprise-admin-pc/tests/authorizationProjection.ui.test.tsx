import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminApp,
  type ConsolePageRenderContext,
  type EnterpriseAdminAccount,
} from '@sdkwork/enterprise-admin-pc-shell';
import {
  setConsoleLocale,
  type ConsolePageId,
  type ConsolePort,
  type OrganizationPort,
  type WorkspacePreferenceController,
} from '@sdkwork/enterprise-admin-pc-core';

const runtime = { profile: 'standalone' as const, environment: 'test' as const, apiBaseUrl: null, components: [] };
const consolePort: ConsolePort = {
  list: async () => ({ items: [], total: 0, page: 1, pageSize: 8 }),
  create: async () => { throw new Error('unexpected'); },
  update: async () => { throw new Error('unexpected'); },
  remove: async () => { throw new Error('unexpected'); },
  readSettings: async () => ({ values: {} }),
  saveSettings: async () => ({ values: {} }),
};
const organizationPort: OrganizationPort = {
  listDepartments: async () => [],
  listDepartmentTemplates: async () => [],
  applyDepartmentTemplate: async () => ({ templateId: 'internet', rootDepartmentId: 'dept-1', createdCount: 0 }),
  listMembers: async () => ({ items: [], total: 0, page: 1, pageSize: 8 }),
  createDepartment: async () => { throw new Error('unexpected'); },
  updateDepartment: async () => { throw new Error('unexpected'); },
  removeDepartment: async () => { throw new Error('unexpected'); },
  createMember: async () => { throw new Error('unexpected'); },
  updateMember: async () => { throw new Error('unexpected'); },
  removeMember: async () => { throw new Error('unexpected'); },
  addMemberToDepartment: async () => { throw new Error('unexpected'); },
  removeMemberFromDepartment: async () => { throw new Error('unexpected'); },
  setMemberStatus: async () => { throw new Error('unexpected'); },
  resetMemberPassword: async () => { throw new Error('unexpected'); },
  setMemberDepartments: async () => { throw new Error('unexpected'); },
  listOrganizationRoles: async () => [],
  setMemberRoles: async () => { throw new Error('unexpected'); },
  listOrganizationPositions: async () => [],
  setMemberPositions: async () => { throw new Error('unexpected'); },
};

function account(permissionScopes: readonly string[]): EnterpriseAdminAccount {
  return {
    status: 'ready',
    error: false,
    isSigningOut: false,
    authorization: { revision: 'one', permissionScopes },
    organization: { id: 'org-1', name: 'QA Organization' },
    user: { displayName: 'QA Operator', email: 'qa@sdkwork.test', initials: 'QA' },
    retry: () => undefined,
    signOut: async () => undefined,
  };
}

function preferences(density: 'comfortable' | 'compact' = 'comfortable') {
  const value: WorkspacePreferenceController = {
    status: 'ready',
    errorCode: null,
    preferences: { favoritePages: [], recentPages: [], density },
    saving: false,
    retry: () => undefined,
    update: async () => true,
    recordVisit: vi.fn(),
  };
  return value;
}

function renderApp(
  permissionScopes: readonly string[],
  pageRenderers: Partial<Record<ConsolePageId, (context: ConsolePageRenderContext) => React.ReactNode>>,
  preferenceController = preferences(),
  menuVisibilityPolicy?: { readonly defaultVisibility: 'locked' | 'hidden'; readonly pages?: Partial<Record<ConsolePageId, 'locked' | 'hidden'>> },
) {
  return render(<EnterpriseAdminApp
    runtime={runtime}
    uploadPort={null}
    account={account(permissionScopes)}
    preferences={preferenceController}
    consolePort={consolePort}
    organizationPort={organizationPort}
    pageRenderers={pageRenderers}
    {...(menuVisibilityPolicy === undefined ? {} : { menuVisibilityPolicy })}
  />);
}

beforeEach(() => {
  setConsoleLocale('en-US');
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  setConsoleLocale('en-US');
  window.history.pushState({}, '', '/');
});

describe('authorization projection', () => {
  it('renders access denied in place for an unauthorized direct route without instantiating it', async () => {
    window.history.pushState({}, '', '/roles');
    const roles = vi.fn(() => <p>ROLES</p>);
    const firstAuthorized = vi.fn(() => <p>FIRST AUTHORIZED</p>);
    renderApp(['iam:self'], { roles, 'account-egress': firstAuthorized });

    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(window.location.pathname).toBe('/roles');
    expect(roles).not.toHaveBeenCalled();
    expect(firstAuthorized).not.toHaveBeenCalled();

    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    const rolesEntry = within(sidebar).getByRole('button', { name: /Role management/ });
    expect(rolesEntry.getAttribute('aria-disabled')).toBe('true');
    expect(rolesEntry.className).toContain('is-locked');
  });

  it('unmounts a revoked current page and shows access denied when the session projection changes', async () => {
    window.history.pushState({}, '', '/roles');
    const roles = vi.fn(() => <p>ROLES</p>);
    const fallback = vi.fn(() => <p>AUTHORIZED FALLBACK</p>);
    const app = (permissionScopes: readonly string[], revision: string) => <EnterpriseAdminApp
      runtime={runtime}
      uploadPort={null}
      account={{ ...account(permissionScopes), authorization: { revision, permissionScopes } }}
      preferences={preferences()}
      consolePort={consolePort}
      organizationPort={organizationPort}
      pageRenderers={{ roles, 'account-egress': fallback }}
    />;
    const view = render(app(['iam.roles.read'], 'one'));
    expect(await screen.findByText('ROLES')).toBeTruthy();

    view.rerender(app(['iam:self'], 'two'));

    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(screen.queryByText('ROLES')).toBeNull();
    expect(screen.queryByText('AUTHORIZED FALLBACK')).toBeNull();
    expect(window.location.pathname).toBe('/roles');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('navigates to an unauthorized page and renders access denied without instantiating it', async () => {
    window.history.pushState({}, '', '/workspace');
    const roles = vi.fn(() => <p>ROLES</p>);
    renderApp(['iam:self'], {
      workspace: ({ onNavigate }) => <button type="button" onClick={() => onNavigate('roles')}>Open roles</button>,
      roles,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Open roles' }));
    expect(window.location.pathname).toBe('/roles');
    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(screen.queryByText('ROLES')).toBeNull();
    expect(roles).not.toHaveBeenCalled();
  });

  it('shows the full sidebar with locked unauthorized entries, mirrored in the command palette', async () => {
    window.history.pushState({}, '', '/workspace');
    const roles = vi.fn(() => <p>ROLES</p>);
    renderApp(['iam:self'], { workspace: () => <p>WORKSPACE</p>, roles });
    await screen.findByText('WORKSPACE');

    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    const rolesEntry = within(sidebar).getByRole('button', { name: /Role management/ });
    expect(rolesEntry.getAttribute('aria-disabled')).toBe('true');
    expect(within(sidebar).getByRole('button', { name: 'Enterprise settings' }).getAttribute('aria-expanded')).toBe('true');
    expect(within(sidebar).getByRole('button', { name: 'Personal workspace' })).toBeTruthy();

    // Clicking a locked sidebar entry lands on the access-denied state.
    fireEvent.click(rolesEntry);
    expect(window.location.pathname).toBe('/roles');
    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(roles).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Search console' }));
    const palette = screen.getByRole('dialog', { name: 'Search console' });
    fireEvent.change(within(palette).getByRole('textbox'), { target: { value: 'role' } });
    const paletteRoles = await within(palette).findByRole('button', { name: /Role management/ });
    expect(paletteRoles.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(paletteRoles);
    expect(window.location.pathname).toBe('/roles');
    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(roles).not.toHaveBeenCalled();
  });

  it('keeps the full sidebar visible when the account has no authorized pages', async () => {
    window.history.pushState({}, '', '/');
    const overview = vi.fn(() => <p>OVERVIEW</p>);
    renderApp([], { overview });

    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(overview).not.toHaveBeenCalled();

    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    const overviewEntry = within(sidebar).getByRole('button', { name: /Organization overview/ });
    expect(overviewEntry.getAttribute('aria-disabled')).toBe('true');
    expect(within(sidebar).getByRole('button', { name: /Role management/ })).toBeTruthy();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Enterprise settings' }));
    const workspaceEntry = within(sidebar).getByRole('button', { name: /Personal workspace/ });
    expect(workspaceEntry.getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(workspaceEntry);
    expect(window.location.pathname).toBe('/workspace');
    expect(await screen.findByText('Access denied')).toBeTruthy();
  });

  it('hides policy-hidden pages from the sidebar and command palette', async () => {
    window.history.pushState({}, '', '/workspace');
    renderApp(
      ['iam:self'],
      { workspace: () => <p>WORKSPACE</p> },
      preferences(),
      { defaultVisibility: 'locked', pages: { roles: 'hidden' } },
    );
    await screen.findByText('WORKSPACE');

    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    expect(within(sidebar).queryByRole('button', { name: /Role management/ })).toBeNull();
    expect(within(sidebar).getByRole('button', { name: 'Personal workspace' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Search console' }));
    const palette = screen.getByRole('dialog', { name: 'Search console' });
    fireEvent.change(within(palette).getByRole('textbox'), { target: { value: 'role' } });
    expect(within(palette).queryByText('Role management')).toBeNull();
  });

  it('renders access denied for a direct route to a policy-hidden page even with permission', async () => {
    window.history.pushState({}, '', '/roles');
    const roles = vi.fn(() => <p>ROLES</p>);
    renderApp(
      ['*'],
      { roles },
      preferences(),
      { defaultVisibility: 'locked', pages: { roles: 'hidden' } },
    );

    expect(await screen.findByText('Access denied')).toBeTruthy();
    expect(window.location.pathname).toBe('/roles');
    expect(roles).not.toHaveBeenCalled();
    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    expect(within(sidebar).queryByRole('button', { name: /Role management/ })).toBeNull();
  });

  it('records the authorized route once and applies server-backed density at the shell boundary', async () => {
    window.history.pushState({}, '', '/roles');
    const controller = preferences('compact');
    renderApp(['iam.roles.read'], { roles: () => <p>ROLES</p> }, controller);

    expect(await screen.findByText('ROLES')).toBeTruthy();
    await waitFor(() => expect(controller.recordVisit).toHaveBeenCalledWith('roles'));
    expect(controller.recordVisit).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.ea-app')?.classList.contains('is-compact')).toBe(true);
  });
});
