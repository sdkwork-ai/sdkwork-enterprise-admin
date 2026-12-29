import {
  createEnterpriseAdminPromptsService,
  type EnterpriseAdminPromptsService,
} from '@sdkwork/enterprise-admin-pc-admin-prompts';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type PromptsClient = NonNullable<EnterpriseAdminAuthClients['promptsBackendClient']>;

export function createLazyPromptsService(
  promptsClient: PromptsClient | null,
): EnterpriseAdminPromptsService | null {
  if (promptsClient === null) return null;
  return createEnterpriseAdminPromptsService(promptsClient.promptsAdmin.prompts.admin);
}
