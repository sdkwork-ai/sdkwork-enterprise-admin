import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import type { EnterpriseAdminAuthComposition } from '../src/composition/enterpriseAdminAuth.ts';
import EnterpriseAdminConsole from '../src/EnterpriseAdminConsole.tsx';

const mocks = vi.hoisted(() => ({
  bootstrap: vi.fn(),
  createClients: vi.fn(),
}));

vi.mock('@sdkwork/enterprise-admin-pc-shell', () => ({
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

vi.mock('../src/composition/enterpriseAdminConsoleClients.ts', () => ({
  createEnterpriseAdminConsoleClients: mocks.createClients,
}));

vi.mock('../src/composition/enterpriseAdminRuntime.ts', () => ({
  localizeEnterpriseAdminRuntimeStatus: (runtime: unknown) => runtime,
  createEnterpriseAdminConsoleComposition: () => ({
    runtime: { profile: 'standalone', environment: 'test', apiBaseUrl: null, components: [] },
    uploadPort: null,
    consolePort: {},
    organizationPort: {},
    iamService: {},
    iamCommerceService: null,
    commerceService: null,
    agentsService: {},
    agentsSessionService: null,
    connectorsService: null,
    modelsService: null,
    modelGroupsService: null,
    skillsService: null,
    promptsService: null,
    observabilityService: null,
    seatConsumptionService: null,
    overviewService: null,
    clientDownloadsService: null,
    usageService: null,
    expertsService: null,
    personalizationService: null,
  }),
}));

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

function renderConsole(bootstrap: () => Promise<unknown>) {
  const auth = {
    messagingClient: null,
    runtime: { profile: 'standalone', environment: 'test', apiBaseUrl: null, components: [] },
    authRuntime: {},
    authController: { bootstrap },
  } as unknown as EnterpriseAdminAuthComposition;
  return render(<EnterpriseAdminConsole account={account} auth={auth} />);
}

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
    mocks.createClients.mockResolvedValue({});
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
    mocks.createClients.mockResolvedValue({});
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
});
