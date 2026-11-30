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
  listMembers: async () => ({ items: [], total: 0, page: 1, pageSize: 8 }),
  createDepartment: async () => { throw new Error('unexpected'); },
  updateDepartment: async () => { throw new Error('unexpected'); },
  removeDepartment: async () => { throw new Error('unexpected'); },
  createMember: async () => { throw new Error('unexpected'); },
  updateMember: async () => { throw new Error('unexpected'); },
  removeMember: async () => { throw new Error('unexpected'); },
  addMemberToDepartment: async () => { throw new Error('unexpected'); },
  removeMemberFromDepartment: async () => { throw new Error('unexpected'); },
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
) {
  return render(<EnterpriseAdminApp
    runtime={runtime}
    uploadPort={null}
    sessionAuthenticated
    account={account(permissionScopes)}
    preferences={preferenceController}
    consolePort={consolePort}
    organizationPort={organizationPort}
    pageRenderers={pageRenderers}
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
  it('redirects an unauthorized direct route to the first authorized page without instantiating it', async () => {
    window.history.pushState({}, '', '/roles');
    const roles = vi.fn(() => <p>ROLES</p>);
    const firstAuthorized = vi.fn(() => <p>FIRST AUTHORIZED</p>);
    renderApp(['iam:self'], { roles, 'account-egress': firstAuthorized });

    expect(await screen.findByText('FIRST AUTHORIZED')).toBeTruthy();
    expect(window.location.pathname).toBe('/account-egress');
    expect(roles).not.toHaveBeenCalled();
    expect(firstAuthorized).toHaveBeenCalledWith(expect.objectContaining({ route: { pageId: 'account-egress' } }));
  });

  it('unmounts a revoked current page and falls back when the session projection changes', async () => {
    window.history.pushState({}, '', '/roles');
    const roles = vi.fn(() => <p>ROLES</p>);
    const fallback = vi.fn(() => <p>AUTHORIZED FALLBACK</p>);
    const app = (permissionScopes: readonly string[], revision: string) => <EnterpriseAdminApp
      runtime={runtime}
      uploadPort={null}
      sessionAuthenticated
      account={{ ...account(permissionScopes), authorization: { revision, permissionScopes } }}
      preferences={preferences()}
      consolePort={consolePort}
      organizationPort={organizationPort}
      pageRenderers={{ roles, 'account-egress': fallback }}
    />;
    const view = render(app(['iam.roles.read'], 'one'));
    expect(await screen.findByText('ROLES')).toBeTruthy();

    view.rerender(app(['iam:self'], 'two'));

    expect(await screen.findByText('AUTHORIZED FALLBACK')).toBeTruthy();
    expect(screen.queryByText('ROLES')).toBeNull();
    expect(window.location.pathname).toBe('/account-egress');
    expect(fallback).toHaveBeenCalledWith(expect.objectContaining({ route: { pageId: 'account-egress' } }));
  });

  it('blocks renderer navigation to an unauthorized page', async () => {
    window.history.pushState({}, '', '/workspace');
    renderApp(['iam:self'], {
      workspace: ({ onNavigate }) => <button type="button" onClick={() => onNavigate('roles')}>Open roles</button>,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Open roles' }));
    expect(window.location.pathname).toBe('/workspace');
    expect(screen.queryByText('ROLES')).toBeNull();
  });

  it('uses the same authorized navigation for the sidebar and command palette', async () => {
    window.history.pushState({}, '', '/workspace');
    renderApp(['iam:self'], { workspace: () => <p>WORKSPACE</p> });
    await screen.findByText('WORKSPACE');

    const sidebar = screen.getByRole('complementary', { name: 'Enterprise console navigation' });
    expect(within(sidebar).queryByRole('button', { name: 'Role management' })).toBeNull();
    expect(within(sidebar).getByRole('button', { name: 'Enterprise settings' }).getAttribute('aria-expanded')).toBe('true');
    expect(within(sidebar).getByRole('button', { name: 'Personal workspace' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Search console' }));
    const palette = screen.getByRole('dialog', { name: 'Search console' });
    expect(within(palette).queryByText('Role management')).toBeNull();
    fireEvent.change(within(palette).getByRole('textbox'), { target: { value: 'role' } });
    expect(within(palette).getByText('No matching features. Try another keyword.')).toBeTruthy();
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
