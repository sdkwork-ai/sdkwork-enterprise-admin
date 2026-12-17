import { describe, expect, it } from 'vitest';
import { createEnterpriseAdminConsoleComposition } from '../src/composition/enterpriseAdminRuntime.ts';

const runtime = {
  profile: 'standalone' as const,
  environment: 'development' as const,
  apiBaseUrl: null,
  components: [],
};

describe('enterprise admin runtime availability', () => {
  it('fails closed instead of serving local preview data when SDK clients are absent', async () => {
    const composition = createEnterpriseAdminConsoleComposition({
      driveClient: null,
      settingsClient: null,
      settingsAppClient: null,
      iamBackendClient: null,
      messagingClient: null,
      agentsBackendClient: null,
      modelsBackendClient: null,
      skillsBackendClient: null,
      pluginsBackendClient: null,
      mcpBackendClient: null,
      promptsBackendClient: null,
      appstoreBackendClient: null,
      logBackendClient: null,
      cloudRouterBackendClient: null,
      orderBackendClient: null,
      paymentBackendClient: null,
      membershipBackendClient: null,
      membershipAppClient: null,
      orderAppClient: null,
      promotionBackendClient: null,
      knowledgebaseBackendClient: null,
      memoryBackendClient: null,
      deployAppClient: null,
    }, runtime, 'org-1');

    await expect(composition.consolePort.list({
      collectionId: 'models', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 20,
    })).rejects.toMatchObject({
      code: 'SERVER_FAILED',
      message: 'The collection backend is not configured. Set the backend API URL and sign in.',
    });
    await expect(composition.consolePort.readSettings()).rejects.toMatchObject({
      code: 'SERVER_FAILED',
      message: 'The Settings backend is not configured. Set the backend API URL and sign in.',
    });
    await expect(composition.consolePort.saveSettings({ companyName: 'Acme' })).rejects.toMatchObject({
      code: 'SERVER_FAILED',
      message: 'The Settings backend is not configured. Set the backend API URL and sign in.',
    });
    await expect(composition.iamService.listUsers({ page: 1, pageSize: 20 })).rejects.toMatchObject({
      code: 'ENTERPRISE_ADMIN_IAM_VALIDATION_ERROR',
    });
    await expect(composition.agentsService.list({ page: 1, pageSize: 20 })).rejects.toMatchObject({
      code: 'ENTERPRISE_ADMIN_AGENTS_VALIDATION_ERROR',
    });
  });
});
