import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  createSdkworkAuthController,
  type SdkworkAuthSession,
  type SdkworkAuthUser,
} from '@sdkwork/auth-pc-react';
import {
  ConsoleLocaleProvider,
  ConsoleThemeProvider,
  type EnterpriseAdminAccount,
} from '@sdkwork/enterprise-admin-pc-shell';
import { EnterpriseAdminAuthRoot } from '../src/auth/EnterpriseAdminAuthRoot';

vi.mock('@sdkwork/auth-pc-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sdkwork/auth-pc-react')>();
  return {
    ...actual,
    SdkworkAuthPage: ({ runtimeConfig }: {
      runtimeConfig?: {
        defaultAccountType?: string;
        requiredLoginScope?: string;
        accountScopePolicy?: { personalLoginEnabled?: boolean; enterpriseLoginEnabled?: boolean };
      };
    }) => (
      <main
        data-personal-login={String(runtimeConfig?.accountScopePolicy?.personalLoginEnabled)}
        data-enterprise-login={String(runtimeConfig?.accountScopePolicy?.enterpriseLoginEnabled)}
        data-required-login-scope={runtimeConfig?.requiredLoginScope}
        data-default-account-type={runtimeConfig?.defaultAccountType}
        data-policy-source={runtimeConfig?.accountScopePolicy ? 'static' : 'server'}
      >
        Official authentication page
      </main>
    ),
    SdkworkAuthOAuthCallbackPage: ({ runtimeConfig }: { runtimeConfig?: { requiredLoginScope?: string } }) => (
      <main data-required-login-scope={runtimeConfig?.requiredLoginScope}>Official OAuth callback</main>
    ),
  };
});

const authenticatedSession: SdkworkAuthSession = {
  accessToken: 'access-token',
  authToken: 'auth-token',
  sessionId: 'session-1',
  context: {
    loginScope: 'ORGANIZATION',
    organizationId: 'org-1',
    sessionId: 'session-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
  },
  user: createUser(),
};

function createUser(): SdkworkAuthUser {
  return {
    displayName: 'Ada Lovelace',
    email: 'ada@example.com',
    firstName: 'Ada',
    initials: 'AL',
    lastName: 'Lovelace',
    username: 'ada',
  };
}

function createOrganizationService() {
  return {
    iam: {
      organizations: {
        retrieve: vi.fn().mockResolvedValue({ id: 'org-1', organizationId: 'org-1', name: 'Analytical Engines Ltd' }),
      },
    },
  };
}

function renderAuthRoot({
  controller,
  initialPath = '/overview',
  hydrateTokenManager = vi.fn().mockResolvedValue({}),
  getOrganization = vi.fn().mockResolvedValue({ id: 'org-1', name: 'Analytical Engines Ltd' }),
  children,
}: {
  readonly controller: ReturnType<typeof createSdkworkAuthController>;
  readonly initialPath?: string;
  readonly hydrateTokenManager?: () => Promise<unknown>;
  readonly getOrganization?: (organizationId: string) => Promise<unknown>;
  readonly children?: (account: EnterpriseAdminAccount) => ReactNode;
}) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ConsoleLocaleProvider>
        <ConsoleThemeProvider>
          <EnterpriseAdminAuthRoot
            authRuntime={{ runtime: { hydrateTokenManager } }}
            controller={controller}
            getOrganization={getOrganization}
            locale="en-US"
          >
            {(account) => children?.(account) ?? <AccountProbe account={account} />}
          </EnterpriseAdminAuthRoot>
        </ConsoleThemeProvider>
      </ConsoleLocaleProvider>
    </MemoryRouter>,
  );
}

function AccountProbe({ account }: { readonly account: EnterpriseAdminAccount }) {
  return (
    <main>
      <output data-testid="account-name">{account.user?.displayName}</output>
      <output data-testid="account-email">{account.user?.email}</output>
      <output data-testid="account-organization">{account.organization?.name ?? account.organization?.id}</output>
      <output data-testid="account-status">{account.status}</output>
      <output data-testid="authorization-revision">{account.authorization.revision}</output>
      <output data-testid="permission-scopes">{account.authorization.permissionScopes.join(',')}</output>
      {account.error ? <button type="button" onClick={account.retry}>Retry profile</button> : null}
      <button type="button" onClick={() => { void account.signOut(); }}>Sign out</button>
    </main>
  );
}

function NavigateProbe({ to }: { readonly to: string }) {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(to)}>Navigate</button>;
}

function RemountProbe({
  account,
  mounts,
}: {
  readonly account: EnterpriseAdminAccount;
  readonly mounts: { current: number };
}) {
  useEffect(() => {
    mounts.current += 1;
  }, []);
  return <AccountProbe account={account} />;
}

describe('enterprise admin authentication boundary', () => {
  it('redirects anonymous console routes to the official authentication page', async () => {
    const controller = createSdkworkAuthController({
      service: { getCurrentSession: vi.fn().mockResolvedValue(null) },
    });

    renderAuthRoot({ controller });

    const authPage = await screen.findByText('Official authentication page');
    expect(authPage.getAttribute('data-required-login-scope')).toBe('ORGANIZATION');
    // The console no longer pins a static channel set: the IAM auth controller
    // reads the server-resolved policy from runtime metadata.
    expect(authPage.getAttribute('data-policy-source')).toBe('server');
    expect(authPage.getAttribute('data-default-account-type')).toBe('enterprise');
    expect(authPage.getAttribute('data-personal-login')).toBe('undefined');
    expect(authPage.getAttribute('data-enterprise-login')).toBe('undefined');
    expect(screen.queryByTestId('account-name')).toBeNull();
  });

  it('loads the canonical current user and exposes it to the console', async () => {
    const getCurrentUser = vi.fn().mockResolvedValue(createUser());
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser,
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller });

    await waitFor(() => expect(screen.getByTestId('account-name').textContent).toBe('Ada Lovelace'));
    expect(screen.getByTestId('account-email').textContent).toBe('ada@example.com');
    expect(screen.getByTestId('account-organization').textContent).toBe('Analytical Engines Ltd');
    expect(screen.getByTestId('account-status').textContent).toBe('ready');
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
  });

  it('presents the resolved organization name as the document title', async () => {
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller });

    await waitFor(() => expect(screen.getByTestId('account-status').textContent).toBe('ready'));
    expect(document.title).toBe('Analytical Engines Ltd');
  });

  it('reads the current session once across console route navigation', async () => {
    const getCurrentSession = vi.fn().mockResolvedValue(authenticatedSession);
    const getCurrentUser = vi.fn().mockResolvedValue(createUser());
    const controller = createSdkworkAuthController({
      service: {
        getCurrentSession,
        getCurrentUser,
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({
      controller,
      children: (account) => (
        <>
          <AccountProbe account={account} />
          <NavigateProbe to="/models" />
        </>
      ),
    });

    await screen.findByText('Ada Lovelace');
    expect(getCurrentSession).toHaveBeenCalledTimes(1);
    expect(getCurrentUser).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
    await waitFor(() => expect(controller.getState().isBootstrapped).toBe(true));
    expect(getCurrentSession).toHaveBeenCalledTimes(1);
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
  });

  it('updates the account authorization revision when the canonical session scopes change', async () => {
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller });
    await screen.findByText('Ada Lovelace');
    const initialRevision = screen.getByTestId('authorization-revision').textContent;

    act(() => {
      controller.applySession({
        ...authenticatedSession,
        context: {
          ...authenticatedSession.context,
          permissionScope: ['iam.roles.read', 'iam:self'],
        },
      });
    });

    await waitFor(() => expect(screen.getByTestId('permission-scopes').textContent).toBe('iam.roles.read,iam:self'));
    expect(screen.getByTestId('authorization-revision').textContent).not.toBe(initialRevision);
    expect(screen.getByTestId('authorization-revision').textContent).toContain('iam.roles.read,iam:self');
  });

  it('remounts authenticated children on session or organization change but not token refresh', async () => {
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        ...createOrganizationService(),
      },
    });
    const mounts = { current: 0 };

    renderAuthRoot({
      controller,
      children: (account) => <RemountProbe account={account} mounts={mounts} />,
    });
    await screen.findByText('Ada Lovelace');
    expect(mounts.current).toBe(1);

    act(() => {
      controller.applySession({ ...authenticatedSession, accessToken: 'refreshed-access-token' });
    });
    await waitFor(() => expect(controller.getState().session?.accessToken).toBe('refreshed-access-token'));
    expect(mounts.current).toBe(1);

    act(() => {
      controller.applySession({
        ...authenticatedSession,
        context: { ...authenticatedSession.context, organizationId: 'org-2' },
      });
    });
    await waitFor(() => expect(mounts.current).toBe(2));

    const mountsBeforeNewSession = mounts.current;
    act(() => {
      controller.applySession({
        ...authenticatedSession,
        sessionId: 'session-2',
        context: { ...authenticatedSession.context, sessionId: 'session-2', organizationId: 'org-2' },
      });
    });
    await waitFor(() => expect(mounts.current).toBeGreaterThan(mountsBeforeNewSession));
  });

  it('remounts authenticated children when switching between TENANT and ORGANIZATION scopes', async () => {
    const tenantSession: SdkworkAuthSession = {
      ...authenticatedSession,
      context: { ...authenticatedSession.context, loginScope: 'TENANT', organizationId: '0' },
    };
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: tenantSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(tenantSession),
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        ...createOrganizationService(),
      },
    });
    const mounts = { current: 0 };

    renderAuthRoot({
      controller,
      children: (account) => <RemountProbe account={account} mounts={mounts} />,
    });
    await screen.findByText('Ada Lovelace');
    expect(mounts.current).toBe(1);

    act(() => {
      controller.applySession({
        ...authenticatedSession,
        sessionId: tenantSession.sessionId,
      });
    });
    await waitFor(() => expect(mounts.current).toBe(2));
  });

  it('loads an authenticated personal TENANT session without fabricating an organization', async () => {
    const getCurrentUser = vi.fn().mockResolvedValue(createUser());
    const getOrganization = vi.fn().mockResolvedValue({ id: 'org-1', name: 'Analytical Engines Ltd' });
    const signOut = vi.fn().mockResolvedValue(undefined);
    const personalSession: SdkworkAuthSession = {
      ...authenticatedSession,
      context: { ...authenticatedSession.context, loginScope: 'TENANT', organizationId: '0' },
    };
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: personalSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(personalSession),
        getCurrentUser,
        signOut,
      },
    });

    renderAuthRoot({ controller, getOrganization });

    await waitFor(() => expect(screen.getByTestId('account-name').textContent).toBe('Ada Lovelace'));
    expect(screen.getByTestId('account-status').textContent).toBe('ready');
    expect(screen.getByTestId('account-organization').textContent).toBe('');
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
    expect(getOrganization).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('keeps protected content gated while the current-user request fails and supports retry', async () => {
    const getCurrentUser = vi.fn()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce(createUser());
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser,
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller });

    expect(await screen.findByRole('button', { name: 'Retry profile' })).toBeTruthy();
    expect(screen.queryByTestId('account-name')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry profile' }));
    await waitFor(() => expect(screen.getByTestId('account-status').textContent).toBe('ready'));
    expect(getCurrentUser).toHaveBeenCalledTimes(2);
  });

  it('enters the console when the organization profile lookup is unavailable', async () => {
    const getOrganization = vi.fn().mockRejectedValue(new Error('iam.organizations.retrieve is unavailable'));
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller, getOrganization });

    await waitFor(() => expect(screen.getByTestId('account-status').textContent).toBe('ready'));
    expect(screen.getByTestId('account-organization').textContent).toBe('org-1');
    expect(screen.queryByRole('button', { name: 'Retry profile' })).toBeNull();
  });

  it('offers sign out from the profile error screen so the person can sign in again', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession: vi.fn().mockResolvedValue(authenticatedSession),
        getCurrentUser: vi.fn().mockRejectedValue(new Error('unavailable')),
        signOut,
      },
    });

    renderAuthRoot({ controller });

    expect(await screen.findByRole('button', { name: 'Retry profile' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });

  it('does not treat the OAuth callback as a protected console route', async () => {
    const controller = createSdkworkAuthController({
      service: { getCurrentSession: vi.fn().mockResolvedValue(null) },
    });

    renderAuthRoot({ controller, initialPath: '/auth/oauth/callback?code=one-time-code' });

    expect(await screen.findByText('Official OAuth callback')).toBeTruthy();
    expect(screen.getByText('Official OAuth callback').getAttribute('data-required-login-scope')).toBe('ORGANIZATION');
    expect(screen.queryByText('Official authentication page')).toBeNull();
  });

  it('retries hydration before allowing authentication or console content', async () => {
    const hydrateTokenManager = vi.fn()
      .mockRejectedValueOnce(new Error('storage unavailable'))
      .mockResolvedValueOnce({});
    const controller = createSdkworkAuthController({
      service: { getCurrentSession: vi.fn().mockResolvedValue(null) },
    });

    renderAuthRoot({ controller, hydrateTokenManager });

    fireEvent.click(await screen.findByRole('button', { name: 'Reconnect' }));
    expect(await screen.findByText('Official authentication page')).toBeTruthy();
    expect(hydrateTokenManager).toHaveBeenCalledTimes(2);
  });

  it('signs out through the shared official controller', async () => {
    const getCurrentSession = vi.fn().mockResolvedValue(authenticatedSession);
    const signOut = vi.fn().mockImplementation(async () => {
      getCurrentSession.mockResolvedValue(null);
    });
    const controller = createSdkworkAuthController({
      initialState: { isBootstrapped: true, session: authenticatedSession },
      service: {
        getCurrentSession,
        getCurrentUser: vi.fn().mockResolvedValue(createUser()),
        signOut,
        ...createOrganizationService(),
      },
    });

    renderAuthRoot({ controller });
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Official authentication page')).toBeTruthy();
  });
});
