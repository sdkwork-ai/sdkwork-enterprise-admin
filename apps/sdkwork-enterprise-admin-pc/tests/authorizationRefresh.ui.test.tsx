import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import type { EnterpriseAdminAuthComposition } from '../src/composition/enterpriseAdminAuth.ts';
import EnterpriseAdminConsole from '../src/EnterpriseAdminConsole.tsx';

const mocks = vi.hoisted(() => ({
  bootstrap: vi.fn(),
  createRegistry: vi.fn(),
}));

vi.mock('@sdkwork/enterprise-admin-pc-shell', () => ({
  DEFAULT_CONSOLE_BRAND: { brandName: 'Enterprise Admin' },
  EnterpriseAdminApp: ({ pageRenderers }: {
    readonly pageRenderers: Record<string, (context: { readonly locale: 'en-US' | 'zh-CN'; readonly navigationPages: readonly never[] }) => React.ReactNode>;
  }) => <main>{pageRenderers.roles?.({ locale: 'en-US', navigationPages: [] })}</main>,
  useConsoleLocale: () => ({ locale: 'en-US' }),
}));

vi.mock('@sdkwork/enterprise-admin-pc-console-personalization', () => ({
  useWorkspacePreferences: () => ({
    status: 'ready',
    errorCode: null,
    preferences: { favoritePages: [], recentPages: [], density: 'comfortable' },
    saving: false,
    retry: () => undefined,
    update: async () => true,
    recordVisit: () => undefined,
  }),
  useConsoleMenuVisibilityPolicy: () => ({
    status: 'ready',
    errorCode: null,
    policy: { defaultVisibility: 'locked' },
    saving: false,
    retry: () => undefined,
    update: async () => true,
  }),
}));

vi.mock('../src/composition/consoleServiceRegistry.ts', () => ({
  createConsoleServiceRegistry: mocks.createRegistry,
}));

function createRegistryStub() {
  return {
    availability: {},
    personalizationService: null,
    menuVisibilityService: null,
    consolePort: {},
    organizationPort: {},
    agentEditorCatalogs: {},
    knowledgeMemberDirectory: { resolveNames: async () => new Map() },
    uploadPort: vi.fn(async () => null),
    drivePickerPort: vi.fn(async () => null),
    iamService: vi.fn(async () => ({})),
    roleOptionsPort: vi.fn(async () => ({})),
    iamCommerceService: vi.fn(async () => null),
    oauthAccountService: vi.fn(async () => null),
    agentsBundle: vi.fn(async () => ({
      agentsService: {},
      automationsService: {},
      agentsSessionService: null,
      sessionManagementService: null,
    })),
    automationsService: vi.fn(async () => ({})),
    agentsSessionService: vi.fn(async () => null),
    sessionManagementService: vi.fn(async () => null),
    expertsService: vi.fn(async () => null),
    appstoreServices: vi.fn(async () => ({ clientDownloadsService: null, applicationsService: null })),
    modelsServices: vi.fn(async () => ({ modelsService: null, modelGroupsService: null })),
    seatConsumptionService: vi.fn(async () => null),
    skillsService: vi.fn(async () => null),
    pluginsService: vi.fn(async () => null),
    connectorsService: vi.fn(async () => null),
    promptsService: vi.fn(async () => null),
    observabilityService: vi.fn(async () => null),
    knowledgeService: vi.fn(async () => null),
    memoryService: vi.fn(async () => null),
    paymentConfigService: vi.fn(async () => null),
    appCenterService: vi.fn(async () => null),
    commerceService: vi.fn(async () => null),
    subscriptionServices: vi.fn(async () => ({
      teamSeatCapabilities: {},
      teamSubscriptionService: null,
      teamSubscriptionPort: null,
      teamSubscriptionCommerce: null,
      readTeamSubscriptionPointsBalance: null,
    })),
    usageService: vi.fn(async () => null),
    overviewService: vi.fn(async () => null),
  };
}

vi.mock('@sdkwork/enterprise-admin-pc-admin-iam/roles', () => ({
  RolesPage: ({ onAuthorizationChange }: { readonly onAuthorizationChange?: () => void }) => (
    <button type="button" onClick={() => onAuthorizationChange?.()}>Refresh authorization</button>
  ),
}));

const account: EnterpriseAdminAccount = {
  status: 'ready',
  error: false,
  isSigningOut: false,
  authorization: { revision: 'one', permissionScopes: ['iam.roles.read', 'iam:self'] },
  organization: { id: 'org-1', name: 'QA Organization' },
  user: { displayName: 'QA Operator', email: 'qa@sdkwork.test', initials: 'QA' },
  retry: () => undefined,
  signOut: async () => undefined,
};

function createAuth(bootstrap: () => Promise<unknown>) {
  return {
    messagingClient: null,
    runtime: { profile: 'standalone', environment: 'test', apiBaseUrl: null, components: [] },
    authRuntime: {},
    authController: { bootstrap },
  } as unknown as EnterpriseAdminAuthComposition;
}

function renderConsole(bootstrap: () => Promise<unknown>) {
  return render(<EnterpriseAdminConsole account={account} auth={createAuth(bootstrap)} />);
}

beforeEach(() => {
  mocks.createRegistry.mockImplementation(() => createRegistryStub());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('console authorization refresh', () => {
  it('coalesces overlapping role refreshes into one trailing canonical read', async () => {
    let resolveBootstrap: (() => void) | undefined;
    const bootstrap = vi.fn(() => new Promise<void>((resolve) => {
      resolveBootstrap = resolve;
    }));
    renderConsole(bootstrap);
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh authorization' }));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh authorization' }));
    expect(bootstrap).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBootstrap?.();
      await Promise.resolve();
    });
    expect(bootstrap).toHaveBeenCalledTimes(2);
  });

  it('releases the refresh guard when canonical session re-reading fails', async () => {
    const bootstrap = vi.fn()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({});
    renderConsole(bootstrap);
    const button = await screen.findByRole('button', { name: 'Refresh authorization' });

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.click(button);
    expect(bootstrap).toHaveBeenCalledTimes(2);
  });

  it('rebuilds the service registry when the granted authorization scopes change', async () => {
    const bootstrap = vi.fn(async () => ({}));
    const auth = createAuth(bootstrap);
    const view = render(<EnterpriseAdminConsole account={account} auth={auth} />);
    await waitFor(() => expect(mocks.createRegistry).toHaveBeenCalledTimes(1));
    expect(mocks.createRegistry.mock.calls[0]?.[0]?.permissionScopes).toEqual(['iam.roles.read', 'iam:self']);

    const granted = {
      ...account,
      authorization: {
        revision: 'two',
        permissionScopes: ['commerce.memberships.seats.read', 'iam.roles.read'],
      },
    };
    view.rerender(<EnterpriseAdminConsole account={granted} auth={auth} />);
    await waitFor(() => expect(mocks.createRegistry).toHaveBeenCalledTimes(2));
    expect(mocks.createRegistry.mock.calls[1]?.[0]?.permissionScopes).toEqual([
      'commerce.memberships.seats.read',
      'iam.roles.read',
    ]);
  });

  it('builds the service registry for a TENANT session with no organization', async () => {
    const tenantAccount: EnterpriseAdminAccount = {
      ...account,
      organization: null,
      tenantId: 'tenant-1',
    };
    render(<EnterpriseAdminConsole account={tenantAccount} auth={createAuth(vi.fn(async () => ({})))} />);

    await waitFor(() => expect(mocks.createRegistry).toHaveBeenCalledTimes(1));
    expect(mocks.createRegistry.mock.calls[0]?.[0]?.organizationId).toBe('0');
    expect(mocks.createRegistry.mock.calls[0]?.[0]?.tenantId).toBe('tenant-1');
  });
});
