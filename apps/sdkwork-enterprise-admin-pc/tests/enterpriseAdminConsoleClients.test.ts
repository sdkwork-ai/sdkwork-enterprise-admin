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

const BACKEND_CLIENT_COUNT = 17;

describe('enterprise admin real SDK client construction', () => {
  it('constructs and attaches only the Drive client for an app-API-only runtime', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue(apiEnvironment);

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).not.toBeNull();
    expect(clients.driveClient?.http).toBeDefined();
    expect(clients.settingsClient).toBeNull();
    expect(clients.settingsAppClient).not.toBeNull();
    expect(clients.iamBackendClient).toBeNull();
    expect(clients.agentsBackendClient).toBeNull();
    expect(clients.modelsBackendClient).toBeNull();
    expect(clients.skillsBackendClient).toBeNull();
    expect(clients.mcpBackendClient).toBeNull();
    expect(clients.promptsBackendClient).toBeNull();
    expect(clients.appstoreBackendClient).toBeNull();
    expect(clients.logBackendClient).toBeNull();
    expect(clients.cloudRouterBackendClient).toBeNull();
    expect(clients.orderBackendClient).toBeNull();
    expect(clients.paymentBackendClient).toBeNull();
    expect(clients.membershipBackendClient).toBeNull();
    expect(clients.promotionBackendClient).toBeNull();
    expect(clients.knowledgebaseBackendClient).toBeNull();
    expect(clients.memoryBackendClient).toBeNull();
    expect(clients.deployAppClient).not.toBeNull();
    expect(clients.membershipAppClient).not.toBeNull();
    expect(clients.orderAppClient).not.toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(5);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.driveClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.settingsAppClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.deployAppClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.membershipAppClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.orderAppClient);
  });

  it('constructs and attaches every owning-module backend client for a backend-API-only runtime', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue({
      ...apiEnvironment,
      apiBaseUrl: null,
      backendApiBaseUrl: '/',
    });

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).toBeNull();
    expect(clients.deployAppClient).toBeNull();
    expect(clients.settingsClient).not.toBeNull();
    expect(clients.iamBackendClient).not.toBeNull();
    expect(clients.agentsBackendClient).not.toBeNull();
    expect(clients.modelsBackendClient).not.toBeNull();
    expect(clients.skillsBackendClient).not.toBeNull();
    expect(clients.mcpBackendClient).not.toBeNull();
    expect(clients.promptsBackendClient).not.toBeNull();
    expect(clients.appstoreBackendClient).not.toBeNull();
    expect(clients.logBackendClient).not.toBeNull();
    expect(clients.cloudRouterBackendClient).not.toBeNull();
    expect(clients.orderBackendClient).not.toBeNull();
    expect(clients.paymentBackendClient).not.toBeNull();
    expect(clients.membershipBackendClient).not.toBeNull();
    expect(clients.promotionBackendClient).not.toBeNull();
    expect(clients.knowledgebaseBackendClient).not.toBeNull();
    expect(clients.memoryBackendClient).not.toBeNull();
    expect(clients.membershipAppClient).toBeNull();
    expect(clients.orderAppClient).toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(BACKEND_CLIENT_COUNT);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.iamBackendClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.modelsBackendClient);
    expect(runtime.attachSdkClient).toHaveBeenCalledWith(clients.logBackendClient);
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
    expect(clients.modelsBackendClient).not.toBeNull();
    expect(clients.settingsAppClient).not.toBeNull();
    expect(clients.deployAppClient).not.toBeNull();
    expect(clients.membershipAppClient).not.toBeNull();
    expect(clients.orderAppClient).not.toBeNull();
    expect(runtime.attachSdkClient).toHaveBeenCalledTimes(BACKEND_CLIENT_COUNT + 5);
  });

  it('constructs no SDK clients when neither API surface is configured', async () => {
    vi.mocked(readAppRuntimeEnvironment).mockReturnValue({
      ...apiEnvironment,
      apiBaseUrl: null,
    });

    const clients = await createEnterpriseAdminConsoleClients(runtime, null);

    expect(clients.driveClient).toBeNull();
    expect(clients.deployAppClient).toBeNull();
    expect(clients.settingsClient).toBeNull();
    expect(clients.settingsAppClient).toBeNull();
    expect(clients.iamBackendClient).toBeNull();
    expect(clients.agentsBackendClient).toBeNull();
    expect(clients.modelsBackendClient).toBeNull();
    expect(clients.skillsBackendClient).toBeNull();
    expect(clients.mcpBackendClient).toBeNull();
    expect(clients.promptsBackendClient).toBeNull();
    expect(clients.appstoreBackendClient).toBeNull();
    expect(clients.logBackendClient).toBeNull();
    expect(clients.cloudRouterBackendClient).toBeNull();
    expect(clients.orderBackendClient).toBeNull();
    expect(clients.paymentBackendClient).toBeNull();
    expect(clients.membershipBackendClient).toBeNull();
    expect(clients.promotionBackendClient).toBeNull();
    expect(clients.knowledgebaseBackendClient).toBeNull();
    expect(clients.memoryBackendClient).toBeNull();
    expect(clients.membershipAppClient).toBeNull();
    expect(clients.orderAppClient).toBeNull();
    expect(runtime.attachSdkClient).not.toHaveBeenCalled();
  });
});
