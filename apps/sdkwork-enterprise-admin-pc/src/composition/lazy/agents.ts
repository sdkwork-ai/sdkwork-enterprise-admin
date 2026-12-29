import {
  createEnterpriseAdminAgentsService,
  createEnterpriseAdminAgentsSessionService,
  createEnterpriseAdminAutomationsService,
  createEnterpriseAdminSessionManagementService,
  EnterpriseAdminAgentsValidationError,
  type EnterpriseAdminAgentsService,
  type EnterpriseAdminAgentsSessionService,
  type EnterpriseAdminAutomationsService,
  type EnterpriseAdminSessionManagementService,
} from '@sdkwork/enterprise-admin-pc-admin-agents';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';
import { getRuntimeMessages } from '../runtimeMessages.js';

type AgentsClient = NonNullable<EnterpriseAdminAuthClients['agentsBackendClient']>;

export interface LazyAgentsBundle {
  readonly agentsService: EnterpriseAdminAgentsService;
  readonly automationsService: EnterpriseAdminAutomationsService;
  readonly agentsSessionService: EnterpriseAdminAgentsSessionService | null;
  readonly sessionManagementService: EnterpriseAdminSessionManagementService | null;
}

export function createLazyAgentsBundle(
  agentsClient: AgentsClient | null,
  uploadPort: DriveUploadPort | null,
): LazyAgentsBundle {
  const agentsService = agentsClient === null
    ? createUnavailableAgentsService()
    : createEnterpriseAdminAgentsService({
        agents: agentsClient.ai.agents,
        categories: agentsClient.ai.agentCategories,
        tools: agentsClient.ai.agents.tools,
        auditEvents: agentsClient.ai.agents.auditEvents,
        compositionSlots: agentsClient.ai.agents.compositionSlots,
      }, uploadPort ?? undefined);
  const automationsService = agentsClient === null
    ? createUnavailableAutomationsService()
    : createEnterpriseAdminAutomationsService({
        agents: agentsClient.ai.agents,
        tasks: agentsClient.ai.agents.tasks,
        taskRuns: agentsClient.ai.agents.taskRuns,
      });
  const agentsSessionService = createLazyAgentsSessionService(agentsClient);
  const sessionManagementService = createLazySessionManagementService(agentsClient);
  return { agentsService, automationsService, agentsSessionService, sessionManagementService };
}

export function createLazyAutomationsService(agentsClient: AgentsClient | null): EnterpriseAdminAutomationsService {
  return agentsClient === null
    ? createUnavailableAutomationsService()
    : createEnterpriseAdminAutomationsService({
        agents: agentsClient.ai.agents,
        tasks: agentsClient.ai.agents.tasks,
        taskRuns: agentsClient.ai.agents.taskRuns,
      });
}

export function createLazyAgentsSessionService(agentsClient: AgentsClient | null): EnterpriseAdminAgentsSessionService | null {
  if (agentsClient === null) return null;
  return createEnterpriseAdminAgentsSessionService({
    organizationSessions: agentsClient.ai.agents.organizationSessions,
    sessions: agentsClient.ai.agents.sessions,
    sessionItems: agentsClient.ai.agents.sessionItems,
    turns: agentsClient.ai.agents.turns,
  });
}

export function createLazySessionManagementService(
  agentsClient: AgentsClient | null,
): EnterpriseAdminSessionManagementService | null {
  if (agentsClient === null) return null;
  return createEnterpriseAdminSessionManagementService({
    organizationSessions: agentsClient.ai.agents.organizationSessions,
    sessions: agentsClient.ai.agents.sessions,
    sessionItems: agentsClient.ai.agents.sessionItems,
    agents: agentsClient.ai.agents,
  });
}

function createUnavailableAgentsService(): EnterpriseAdminAgentsService {
  const unavailable = async (): Promise<never> => {
    throw new EnterpriseAdminAgentsValidationError(getRuntimeMessages().agentsUnavailable);
  };
  return {
    list: unavailable,
    retrieveAgentSummary: unavailable,
    retrieve: unavailable,
    create: unavailable,
    update: unavailable,
    archive: unavailable,
    restore: unavailable,
    setStatus: unavailable,
    bulkSetStatus: unavailable,
    retrieveVisibilityPolicy: unavailable,
    updateVisibilityPolicy: unavailable,
    listCategories: unavailable,
    createCategory: unavailable,
    updateCategory: unavailable,
    deleteCategory: unavailable,
    moveCategory: unavailable,
    setCategoriesStatus: unavailable,
    uploadLocalPackage: unavailable,
    preview: unavailable,
    listMediaTools: unavailable,
    updateMediaTool: unavailable,
    listAuditEvents: unavailable,
  };
}

function createUnavailableAutomationsService(): EnterpriseAdminAutomationsService {
  const unavailable = async (): Promise<never> => {
    throw new EnterpriseAdminAgentsValidationError(getRuntimeMessages().agentsUnavailable);
  };
  return {
    listAgentOptions: unavailable,
    listSessionOptions: unavailable,
    listTasks: unavailable,
    createTask: unavailable,
    pauseTask: unavailable,
    resumeTask: unavailable,
    cancelTask: unavailable,
    executeTask: unavailable,
    listRuns: unavailable,
    retryRun: unavailable,
    cancelRun: unavailable,
  };
}
