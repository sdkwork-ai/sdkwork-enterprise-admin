import { describe, expect, it, vi } from 'vitest';
import { createEnterpriseAdminConsoleClients } from '../src/composition/enterpriseAdminConsoleClients.ts';
import { readAppRuntimeEnvironment } from '../src/appbase/runtime.ts';

vi.mock('../src/appbase/runtime.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/appbase/runtime.ts')>();
  return { ...actual, readAppRuntimeEnvironment: vi.fn() };
});

const runtime = {
  attachSdkClient: vi.fn((client) => client),
};

const apiEnvironment = {
  appCode: 'sdkwork-enterprise-admin',
  architecture: 'pc',
  profile: 'standalone',
  environment: 'development',
  apiBaseUrl: '/',
  backendApiBaseUrl: null,
};

describe('enterprise admin real SDK client construction', () => {
  it('constructs and attaches only the Drive client for an app-API-only runtime', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue(apiEnvironment);

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).not.toBeNull();
    expect(clients.driveClient?.http).toBeDefined();
    expect(clients.settingsClient).toBeNull();
    expect(clients.iamBackendClient).toBeNull();
    expect(clients.agentsBackendClient).toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(1);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.driveClient);
  });

  it('constructs and attaches all backend clients for a backend-API-only runtime', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue({
      ...apiEnvironment,
      apiBaseUrl: null,
      backendApiBaseUrl: '/',
    });

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).toBeNull();
    expect(clients.settingsClient).not.toBeNull();
    expect(clients.iamBackendClient).not.toBeNull();
    expect(clients.agentsBackendClient).not.toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(3);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.settingsClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.iamBackendClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.agentsBackendClient);
  });

  it('constructs all clients when both API surfaces are configured', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue({
      ...apiEnvironment,
      backendApiBaseUrl: '/',
    });

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).not.toBeNull();
    expect(clients.settingsClient).not.toBeNull();
    expect(clients.iamBackendClient).not.toBeNull();
    expect(clients.agentsBackendClient).not.toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(4);
  });

  it('constructs no SDK clients when neither API surface is configured', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue({
      ...apiEnvironment,
      apiBaseUrl: null,
    });

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).toBeNull();
    expect(clients.settingsClient).toBeNull();
    expect(clients.iamBackendClient).toBeNull();
    expect(clients.agentsBackendClient).toBeNull();
    expect(runtime.attachSdkClient).not.toHaveBeenCalled();
  });
});
