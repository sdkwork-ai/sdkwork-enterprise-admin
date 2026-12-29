import {
  createEnterpriseAdminKnowledgeService,
  type EnterpriseAdminKnowledgeService,
} from '@sdkwork/enterprise-admin-pc-admin-knowledge';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type KnowledgebaseClient = NonNullable<EnterpriseAdminAuthClients['knowledgebaseBackendClient']>;

export function createLazyKnowledgeService(
  knowledgebaseClient: KnowledgebaseClient | null,
): EnterpriseAdminKnowledgeService | null {
  if (knowledgebaseClient === null) return null;
  return createEnterpriseAdminKnowledgeService({
    spaces: knowledgebaseClient.knowledge.spaces,
    spaceBrowser: knowledgebaseClient.knowledge.spaces.browser,
    spaceMembers: knowledgebaseClient.knowledge.spaces.members,
    spaceProviderBindings: knowledgebaseClient.knowledge.spaces.providerBindings,
    documentContent: knowledgebaseClient.knowledge.documents.content,
    providerCatalog: knowledgebaseClient.knowledge.providerCatalog,
    providerDefault: knowledgebaseClient.knowledge.providerDefault,
    providerCredentialReferences: knowledgebaseClient.knowledge.providerCredentialReferences,
    providerHealth: knowledgebaseClient.knowledge.providerHealth,
  });
}
