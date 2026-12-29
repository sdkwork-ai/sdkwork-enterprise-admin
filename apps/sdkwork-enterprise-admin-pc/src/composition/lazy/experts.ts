import {
  createEnterpriseAdminExpertsService,
  type EnterpriseAdminExpertsService,
} from '@sdkwork/enterprise-admin-pc-admin-experts';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type AgentsClient = NonNullable<EnterpriseAdminAuthClients['agentsBackendClient']>;

export function createLazyExpertsService(
  agentsClient: AgentsClient | null,
  uploadPort: DriveUploadPort | null,
): EnterpriseAdminExpertsService | null {
  if (agentsClient === null) return null;
  return createEnterpriseAdminExpertsService({
    agentCategories: agentsClient.ai.agentCategories,
    experts: agentsClient.ai.agents.experts,
    expertTeams: agentsClient.ai.agents.expertTeams,
    expertTeamRoles: agentsClient.ai.agents.expertTeamRoles,
    expertPersonas: agentsClient.ai.agents.expertPersonas,
    expertCollections: agentsClient.ai.agents.expertCollections,
    featuredShelves: agentsClient.ai.agents.featuredShelves,
    managedAgents: agentsClient.ai.agents,
    expertDataTemplates: agentsClient.ai.expertDataTemplates,
    visibilityPolicy: agentsClient.ai.agents.visibilityPolicy,
    usage: agentsClient.ai.agents.usage,
  }, uploadPort ?? undefined);
}
