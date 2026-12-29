import type { SdkworkAppbasePcAuthRuntimeComposition } from '@sdkwork/auth-runtime-pc-react';
import type {
  ConsoleCollectionCapabilities,
  ConsoleCollectionId,
  ConsoleListQuery,
  ConsoleListResult,
  ConsolePort,
  ConsoleRecord,
  ConsoleSettingValue,
  ConsoleSettings,
  DrivePickerPort,
  DriveUploadPort,
  OrganizationPort,
  RoleOptionsPort,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  createDrivePickerPort,
  createDriveUploadPort,
} from '@sdkwork/enterprise-admin-pc-shell';
import {
  createEnterpriseAdminMenuVisibilityService,
  createEnterpriseAdminPersonalizationService,
  EnterpriseAdminMenuVisibilityError,
  EnterpriseAdminPersonalizationError,
  type EnterpriseAdminMenuVisibilityService,
  type EnterpriseAdminPersonalizationService,
} from '@sdkwork/enterprise-admin-pc-console-personalization';
import type { EnterpriseAgentEditorCatalogs } from '@sdkwork/enterprise-admin-pc-admin-agents';
import type { KnowledgeMemberDirectory } from '@sdkwork/enterprise-admin-pc-admin-knowledge';
import type { EnterpriseAdminAgentsService, EnterpriseAdminAgentsSessionService, EnterpriseAdminAutomationsService, EnterpriseAdminSessionManagementService } from '@sdkwork/enterprise-admin-pc-admin-agents';
import type { EnterpriseAdminApplicationsService, EnterpriseAdminClientDownloadsService } from '@sdkwork/enterprise-admin-pc-admin-appstore';
import type { EnterpriseAdminAppCenterService } from '@sdkwork/enterprise-admin-pc-admin-app-center';
import type { EnterpriseAdminCommerceService } from '@sdkwork/enterprise-admin-pc-admin-commerce';
import type { EnterpriseAdminConnectorsService } from '@sdkwork/enterprise-admin-pc-admin-connectors';
import type { EnterpriseAdminExpertsService } from '@sdkwork/enterprise-admin-pc-admin-experts';
import type { EnterpriseAdminIamCommerceService, EnterpriseAdminIamService } from '@sdkwork/enterprise-admin-pc-admin-iam';
import type { EnterpriseAdminKnowledgeService, EnterpriseAdminMemoryService } from '@sdkwork/enterprise-admin-pc-admin-knowledge';
import type { EnterpriseAdminModelGroupsService, EnterpriseAdminModelsService } from '@sdkwork/enterprise-admin-pc-admin-models';
import type { EnterpriseAdminOAuthAccountService } from '@sdkwork/enterprise-admin-pc-admin-oauth-accounts';
import type { EnterpriseAdminObservabilityService } from '@sdkwork/enterprise-admin-pc-admin-observability';
import type { EnterpriseAdminOverviewService } from '@sdkwork/enterprise-admin-pc-admin-overview';
import type { EnterpriseAdminPaymentConfigService } from '@sdkwork/enterprise-admin-pc-admin-payment-config';
import type { EnterpriseAdminPluginsService } from '@sdkwork/enterprise-admin-pc-admin-plugins';
import type { EnterpriseAdminPromptsService } from '@sdkwork/enterprise-admin-pc-admin-prompts';
import type { EnterpriseAdminSeatConsumptionService } from '@sdkwork/enterprise-admin-pc-admin-cloudrouter';
import type { EnterpriseAdminSkillsService } from '@sdkwork/enterprise-admin-pc-admin-skills';
import type { EnterpriseAdminUsageService } from '@sdkwork/enterprise-admin-pc-admin-usage';
import type { EnterpriseAdminSubscriptionCommerce } from '@sdkwork/enterprise-admin-pc-admin-subscription/checkout';
import type { EnterpriseAdminTeamSubscriptionService, TeamSeatCapabilities } from '@sdkwork/enterprise-admin-pc-admin-subscription';
import type { SdkworkTeamSubscriptionPort } from '@sdkwork/membership-pc-subscription/team';
import { readAppRuntimeEnvironment } from '../appbase/runtime.js';
import { getRuntimeMessages } from './runtimeMessages.js';
import { createLazyConsoleClients, type LazyConsoleClients } from './lazy/clients.js';
import { isOrganizationSession } from './lazy/organizationScope.js';

export interface ConsoleServiceAvailability {
  readonly api: boolean;
  readonly backend: boolean;
  readonly organizationSession: boolean;
  readonly drive: boolean;
  readonly settingsApp: boolean;
  readonly iam: boolean;
  readonly agents: boolean;
  readonly models: boolean;
  readonly skills: boolean;
  readonly plugins: boolean;
  readonly connectors: boolean;
  readonly prompts: boolean;
  readonly observability: boolean;
  readonly appstore: boolean;
  readonly knowledge: boolean;
  readonly memory: boolean;
  readonly usage: boolean;
  readonly experts: boolean;
  readonly iamCommerce: boolean;
  readonly commerce: boolean;
  readonly paymentConfig: boolean;
  readonly appCenter: boolean;
  readonly oauthAccounts: boolean;
  readonly overview: boolean;
}

export interface LazyAgentsServices {
  readonly agentsService: EnterpriseAdminAgentsService;
  readonly automationsService: EnterpriseAdminAutomationsService;
  readonly agentsSessionService: EnterpriseAdminAgentsSessionService | null;
  readonly sessionManagementService: EnterpriseAdminSessionManagementService | null;
}

export interface LazyModelsServices {
  readonly modelsService: EnterpriseAdminModelsService | null;
  readonly modelGroupsService: EnterpriseAdminModelGroupsService | null;
}

export interface LazyAppstoreServices {
  readonly clientDownloadsService: EnterpriseAdminClientDownloadsService | null;
  readonly applicationsService: EnterpriseAdminApplicationsService | null;
}

export interface LazySubscriptionServices {
  readonly teamSeatCapabilities: TeamSeatCapabilities;
  readonly teamSubscriptionService: EnterpriseAdminTeamSubscriptionService | null;
  readonly teamSubscriptionPort: SdkworkTeamSubscriptionPort | null;
  readonly teamSubscriptionCommerce: EnterpriseAdminSubscriptionCommerce | null;
  readonly readTeamSubscriptionPointsBalance: (() => Promise<number | null>) | null;
}

export interface ConsoleServiceRegistry {
  readonly availability: ConsoleServiceAvailability;
  readonly personalizationService: EnterpriseAdminPersonalizationService | null;
  readonly menuVisibilityService: EnterpriseAdminMenuVisibilityService | null;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly agentEditorCatalogs: EnterpriseAgentEditorCatalogs;
  readonly knowledgeMemberDirectory: KnowledgeMemberDirectory;
  uploadPort(): Promise<DriveUploadPort | null>;
  drivePickerPort(): Promise<DrivePickerPort | null>;
  iamService(): Promise<EnterpriseAdminIamService>;
  roleOptionsPort(): Promise<RoleOptionsPort>;
  iamCommerceService(): Promise<EnterpriseAdminIamCommerceService | null>;
  oauthAccountService(): Promise<EnterpriseAdminOAuthAccountService | null>;
  agentsBundle(): Promise<LazyAgentsServices>;
  automationsService(): Promise<EnterpriseAdminAutomationsService>;
  agentsSessionService(): Promise<EnterpriseAdminAgentsSessionService | null>;
  sessionManagementService(): Promise<EnterpriseAdminSessionManagementService | null>;
  expertsService(): Promise<EnterpriseAdminExpertsService | null>;
  appstoreServices(): Promise<LazyAppstoreServices>;
  modelsServices(): Promise<LazyModelsServices>;
  seatConsumptionService(): Promise<EnterpriseAdminSeatConsumptionService | null>;
  skillsService(): Promise<EnterpriseAdminSkillsService | null>;
  pluginsService(): Promise<EnterpriseAdminPluginsService | null>;
  connectorsService(): Promise<EnterpriseAdminConnectorsService | null>;
  promptsService(): Promise<EnterpriseAdminPromptsService | null>;
  observabilityService(): Promise<EnterpriseAdminObservabilityService | null>;
  knowledgeService(): Promise<EnterpriseAdminKnowledgeService | null>;
  memoryService(): Promise<EnterpriseAdminMemoryService | null>;
  paymentConfigService(): Promise<EnterpriseAdminPaymentConfigService | null>;
  appCenterService(): Promise<EnterpriseAdminAppCenterService | null>;
  commerceService(): Promise<EnterpriseAdminCommerceService | null>;
  subscriptionServices(): Promise<LazySubscriptionServices>;
  usageService(): Promise<EnterpriseAdminUsageService | null>;
  overviewService(): Promise<EnterpriseAdminOverviewService | null>;
}

export interface CreateConsoleServiceRegistryInput {
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition;
  readonly organizationId: string;
  readonly tenantId: string | null;
  readonly organizationName: string | undefined;
  readonly permissionScopes: readonly string[];
}

function memoizeAsync<T>(loader: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | undefined;
  return () => {
    if (cached === undefined) {
      cached = loader().catch((error: unknown) => {
        cached = undefined;
        throw error;
      });
    }
    return cached;
  };
}

const IAM_COLLECTION_CAPABILITIES: Readonly<Partial<Record<ConsoleCollectionId, ConsoleCollectionCapabilities>>> = {
  accounts: {
    source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
    canSearch: true, canFilterStatus: true, canFilterCategory: false,
  },
  roles: {
    source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
    canSearch: true, canFilterStatus: false, canFilterCategory: false,
  },
  'admin-logs': {
    source: 'backend', canCreate: false, canUpdate: false, canRemove: false,
    canSearch: true, canFilterStatus: false, canFilterCategory: false,
  },
};

function normalizeOptionalText(value: string | null): string | null {
  const normalized = value?.trim();
  return normalized === undefined || normalized.length === 0 ? null : normalized;
}

export function createConsoleServiceRegistry(input: CreateConsoleServiceRegistryInput): ConsoleServiceRegistry {
  const environment = readAppRuntimeEnvironment();
  const api = normalizeOptionalText(environment.apiBaseUrl) !== null;
  const backend = normalizeOptionalText(environment.backendApiBaseUrl) !== null;
  const organizationSession = isOrganizationSession(input.organizationId);
  const organizationId = input.organizationId;
  const tenantId = input.tenantId;
  const organizationName = input.organizationName;
  const permissionScopes = input.permissionScopes;
  const clients: LazyConsoleClients = createLazyConsoleClients(input.authRuntime);

  const availability: ConsoleServiceAvailability = {
    api,
    backend,
    organizationSession,
    drive: api,
    settingsApp: api,
    iam: backend,
    agents: backend,
    models: backend,
    skills: backend,
    plugins: backend,
    connectors: backend,
    prompts: backend,
    observability: backend,
    appstore: backend,
    knowledge: backend,
    memory: backend,
    usage: backend,
    experts: backend,
    iamCommerce: backend,
    commerce: backend,
    paymentConfig: backend,
    appCenter: api && backend,
    oauthAccounts: backend,
    overview: backend && organizationSession,
  };

  const loadIamCoreModule = memoizeAsync(() => import('./lazy/iamCore.js'));
  const loadAgentsModule = memoizeAsync(() => import('./lazy/agents.js'));
  const loadModelsModule = memoizeAsync(() => import('./lazy/models.js'));
  const loadAppstoreModule = memoizeAsync(() => import('./lazy/appstore.js'));
  const loadSubscriptionModule = memoizeAsync(() => import('./lazy/subscription.js'));
  const loadConsolePortModule = memoizeAsync(() => import('./lazy/consolePort.js'));

  const uploadPort = memoizeAsync(async (): Promise<DriveUploadPort | null> => {
    const driveClient = await clients.drive();
    return driveClient === null ? null : createDriveUploadPort(driveClient);
  });
  const drivePickerPort = memoizeAsync(async (): Promise<DrivePickerPort | null> => {
    const driveClient = await clients.drive();
    return driveClient === null ? null : createDrivePickerPort(driveClient);
  });

  const settingsAppPersonalization = memoizeAsync(async () => {
    const client = await clients.settingsApp();
    return client === null ? null : createEnterpriseAdminPersonalizationService(client.settings.preferences.entries);
  });
  const settingsAppMenuVisibility = memoizeAsync(async () => {
    const client = await clients.settingsApp();
    return client === null ? null : createEnterpriseAdminMenuVisibilityService(client.settings.preferences.entries);
  });

  const personalizationService: EnterpriseAdminPersonalizationService | null = api ? {
    async retrieve(options) {
      const service = await settingsAppPersonalization();
      if (service === null) throw new EnterpriseAdminPersonalizationError('UNAVAILABLE');
      return service.retrieve(options);
    },
    async save(value, options) {
      const service = await settingsAppPersonalization();
      if (service === null) throw new EnterpriseAdminPersonalizationError('UNAVAILABLE');
      return service.save(value, options);
    },
  } : null;
  const menuVisibilityService: EnterpriseAdminMenuVisibilityService | null = api ? {
    async retrieve(options) {
      const service = await settingsAppMenuVisibility();
      if (service === null) throw new EnterpriseAdminMenuVisibilityError('UNAVAILABLE');
      return service.retrieve(options);
    },
    async save(policy, options) {
      const service = await settingsAppMenuVisibility();
      if (service === null) throw new EnterpriseAdminMenuVisibilityError('UNAVAILABLE');
      return service.save(policy, options);
    },
  } : null;

  const consolePortTarget = memoizeAsync(async () => {
    const [iamClient, settingsClient, module] = await Promise.all([
      clients.iam(),
      clients.settings(),
      loadConsolePortModule(),
    ]);
    return module.createLazyConsolePortBundle({ iamClient, settingsClient, organizationId });
  });

  function consoleUnavailableError(messageKey: 'settingsUnavailable' | 'collectionUnavailable'): Error & { readonly code: 'SERVER_FAILED' } {
    return Object.assign(new Error(getRuntimeMessages()[messageKey]), { code: 'SERVER_FAILED' as const });
  }

  function requireConsoleBackend(messageKey: 'settingsUnavailable' | 'collectionUnavailable'): void {
    if (!backend) throw consoleUnavailableError(messageKey);
  }

  const consolePort: ConsolePort = {
    async list(query: ConsoleListQuery): Promise<ConsoleListResult> {
      requireConsoleBackend('collectionUnavailable');
      return (await consolePortTarget()).list(query);
    },
    async create(collectionId: ConsoleCollectionId, values: Readonly<Record<string, string>>): Promise<ConsoleRecord> {
      requireConsoleBackend('collectionUnavailable');
      return (await consolePortTarget()).create(collectionId, values);
    },
    async update(record: ConsoleRecord, values?: Readonly<Record<string, string>>): Promise<ConsoleRecord> {
      requireConsoleBackend('collectionUnavailable');
      return (await consolePortTarget()).update(record, values);
    },
    async remove(collectionId: ConsoleCollectionId, ids: readonly string[]): Promise<void> {
      requireConsoleBackend('collectionUnavailable');
      return (await consolePortTarget()).remove(collectionId, ids);
    },
    async readSettings(): Promise<ConsoleSettings> {
      requireConsoleBackend('settingsUnavailable');
      return (await consolePortTarget()).readSettings();
    },
    async saveSettings(values: Readonly<Record<string, ConsoleSettingValue>>): Promise<ConsoleSettings> {
      requireConsoleBackend('settingsUnavailable');
      return (await consolePortTarget()).saveSettings(values);
    },
    describeCollection(collectionId: ConsoleCollectionId): ConsoleCollectionCapabilities | undefined {
      if (!backend) return undefined;
      const capabilities = IAM_COLLECTION_CAPABILITIES[collectionId];
      return capabilities === undefined ? undefined : { ...capabilities };
    },
  };

  const organizationPortTarget = memoizeAsync(async () => {
    const [iamClient, module] = await Promise.all([clients.iam(), loadIamCoreModule()]);
    return module.createLazyOrganizationPort(iamClient, organizationId);
  });

  async function requireOrganizationPort(): Promise<OrganizationPort> {
    if (!backend) throw new Error(getRuntimeMessages().iamUnavailable);
    if (!organizationSession) {
      throw Object.assign(
        new Error(getRuntimeMessages().organizationLoginRequired),
        { code: 'ORGANIZATION_LOGIN_REQUIRED' as const },
      );
    }
    return organizationPortTarget();
  }

  const organizationPort: OrganizationPort = {
    async listDepartments(...args) { return (await requireOrganizationPort()).listDepartments(...args); },
    async listDepartmentTemplates(...args) { return (await requireOrganizationPort()).listDepartmentTemplates(...args); },
    async applyDepartmentTemplate(...args) { return (await requireOrganizationPort()).applyDepartmentTemplate(...args); },
    async listMembers(...args) { return (await requireOrganizationPort()).listMembers(...args); },
    async createDepartment(...args) { return (await requireOrganizationPort()).createDepartment(...args); },
    async updateDepartment(...args) { return (await requireOrganizationPort()).updateDepartment(...args); },
    async removeDepartment(...args) { return (await requireOrganizationPort()).removeDepartment(...args); },
    async createMember(...args) { return (await requireOrganizationPort()).createMember(...args); },
    async updateMember(...args) { return (await requireOrganizationPort()).updateMember(...args); },
    async removeMember(...args) { return (await requireOrganizationPort()).removeMember(...args); },
    async addMemberToDepartment(...args) { return (await requireOrganizationPort()).addMemberToDepartment(...args); },
    async removeMemberFromDepartment(...args) { return (await requireOrganizationPort()).removeMemberFromDepartment(...args); },
    async setMemberStatus(...args) { return (await requireOrganizationPort()).setMemberStatus(...args); },
    async resetMemberPassword(...args) { return (await requireOrganizationPort()).resetMemberPassword(...args); },
    async setMemberDepartments(...args) { return (await requireOrganizationPort()).setMemberDepartments(...args); },
    async listOrganizationRoles(...args) { return (await requireOrganizationPort()).listOrganizationRoles(...args); },
    async setMemberRoles(...args) { return (await requireOrganizationPort()).setMemberRoles(...args); },
    async listOrganizationPositions(...args) { return (await requireOrganizationPort()).listOrganizationPositions(...args); },
    async setMemberPositions(...args) { return (await requireOrganizationPort()).setMemberPositions(...args); },
  };

  const iamService = memoizeAsync(async (): Promise<EnterpriseAdminIamService> => {
    const [iamClient, module] = await Promise.all([clients.iam(), loadIamCoreModule()]);
    return module.createLazyIamService(iamClient, organizationId);
  });

  const roleOptionsPort = memoizeAsync(async (): Promise<RoleOptionsPort> => {
    const [service, module] = await Promise.all([iamService(), loadIamCoreModule()]);
    return module.createRoleOptionsPort(service, organizationId);
  });

  const iamCommerceService = memoizeAsync(async (): Promise<EnterpriseAdminIamCommerceService | null> => {
    if (!backend) return null;
    const [iamClient, module] = await Promise.all([clients.iam(), import('./lazy/iamCommerce.js')]);
    return module.createLazyIamCommerceService(iamClient, organizationId, tenantId);
  });

  const oauthAccountService = memoizeAsync(async (): Promise<EnterpriseAdminOAuthAccountService | null> => {
    if (!backend) return null;
    const [iamClient, module] = await Promise.all([clients.iam(), import('./lazy/oauthAccounts.js')]);
    return module.createLazyOAuthAccountService(iamClient);
  });

  const agentsBundle = memoizeAsync(async (): Promise<LazyAgentsServices> => {
    const [agentsClient, driveUpload, module] = await Promise.all([
      clients.agents(),
      uploadPort(),
      loadAgentsModule(),
    ]);
    const bundle = module.createLazyAgentsBundle(agentsClient, driveUpload);
    return bundle;
  });

  const automationsService = memoizeAsync(async (): Promise<EnterpriseAdminAutomationsService> => {
    const [agentsClient, module] = await Promise.all([clients.agents(), loadAgentsModule()]);
    return module.createLazyAutomationsService(agentsClient);
  });

  const agentsSessionService = memoizeAsync(async (): Promise<EnterpriseAdminAgentsSessionService | null> => {
    if (!backend) return null;
    const [agentsClient, module] = await Promise.all([clients.agents(), loadAgentsModule()]);
    return module.createLazyAgentsSessionService(agentsClient);
  });

  const sessionManagementService = memoizeAsync(async (): Promise<EnterpriseAdminSessionManagementService | null> => {
    if (!backend) return null;
    const [agentsClient, module] = await Promise.all([clients.agents(), loadAgentsModule()]);
    return module.createLazySessionManagementService(agentsClient);
  });

  const expertsService = memoizeAsync(async (): Promise<EnterpriseAdminExpertsService | null> => {
    if (!backend) return null;
    const [agentsClient, driveUpload, module] = await Promise.all([
      clients.agents(),
      uploadPort(),
      import('./lazy/experts.js'),
    ]);
    return module.createLazyExpertsService(agentsClient, driveUpload);
  });

  const appstoreServices = memoizeAsync(async (): Promise<LazyAppstoreServices> => {
    if (!backend) return { clientDownloadsService: null, applicationsService: null };
    const [appstoreClient, module] = await Promise.all([clients.appstore(), loadAppstoreModule()]);
    return module.createLazyAppstoreBundle(appstoreClient);
  });

  const modelsServices = memoizeAsync(async (): Promise<LazyModelsServices> => {
    if (!backend) return { modelsService: null, modelGroupsService: null };
    const [modelsClient, cloudRouterClient, module] = await Promise.all([
      clients.models(),
      clients.cloudRouter(),
      loadModelsModule(),
    ]);
    return module.createLazyModelsBundle(modelsClient, cloudRouterClient);
  });

  const seatConsumptionService = memoizeAsync(async (): Promise<EnterpriseAdminSeatConsumptionService | null> => {
    if (!backend) return null;
    const [cloudRouterClient, module] = await Promise.all([clients.cloudRouter(), import('./lazy/seatConsumption.js')]);
    return module.createLazySeatConsumptionService(cloudRouterClient);
  });

  const skillsService = memoizeAsync(async (): Promise<EnterpriseAdminSkillsService | null> => {
    if (!backend) return null;
    const [skillsClient, module] = await Promise.all([clients.skills(), import('./lazy/skills.js')]);
    return module.createLazySkillsService(skillsClient, tenantId, organizationId);
  });

  const pluginsService = memoizeAsync(async (): Promise<EnterpriseAdminPluginsService | null> => {
    if (!backend) return null;
    const [pluginsClient, module] = await Promise.all([clients.plugins(), import('./lazy/plugins.js')]);
    return module.createLazyPluginsService(pluginsClient);
  });

  const connectorsService = memoizeAsync(async (): Promise<EnterpriseAdminConnectorsService | null> => {
    if (!backend) return null;
    const [mcpClient, module] = await Promise.all([clients.mcp(), import('./lazy/connectors.js')]);
    return module.createLazyConnectorsService(mcpClient);
  });

  const promptsService = memoizeAsync(async (): Promise<EnterpriseAdminPromptsService | null> => {
    if (!backend) return null;
    const [promptsClient, module] = await Promise.all([clients.prompts(), import('./lazy/prompts.js')]);
    return module.createLazyPromptsService(promptsClient);
  });

  const observabilityService = memoizeAsync(async (): Promise<EnterpriseAdminObservabilityService | null> => {
    if (!backend) return null;
    const [logClient, module] = await Promise.all([clients.log(), import('./lazy/observability.js')]);
    return module.createLazyObservabilityService(logClient);
  });

  const knowledgeService = memoizeAsync(async (): Promise<EnterpriseAdminKnowledgeService | null> => {
    if (!backend) return null;
    const [knowledgebaseClient, module] = await Promise.all([clients.knowledgebase(), import('./lazy/knowledge.js')]);
    return module.createLazyKnowledgeService(knowledgebaseClient);
  });

  const memoryService = memoizeAsync(async (): Promise<EnterpriseAdminMemoryService | null> => {
    if (!backend) return null;
    const [memoryClient, module] = await Promise.all([clients.memory(), import('./lazy/memory.js')]);
    return module.createLazyMemoryService(memoryClient);
  });

  const paymentConfigService = memoizeAsync(async (): Promise<EnterpriseAdminPaymentConfigService | null> => {
    if (!backend) return null;
    const [paymentClient, module] = await Promise.all([clients.payment(), import('./lazy/paymentConfig.js')]);
    return module.createLazyPaymentConfigService(paymentClient);
  });

  const appCenterService = memoizeAsync(async (): Promise<EnterpriseAdminAppCenterService | null> => {
    if (!api || !backend) return null;
    const [deployAppClient, paymentClient, module] = await Promise.all([
      clients.deployApp(),
      clients.payment(),
      import('./lazy/appCenter.js'),
    ]);
    return module.createLazyAppCenterService(deployAppClient, paymentClient);
  });

  const commerceService = memoizeAsync(async (): Promise<EnterpriseAdminCommerceService | null> => {
    if (!backend) return null;
    const [orderClient, paymentClient, membershipClient, promotionClient, module] = await Promise.all([
      clients.order(),
      clients.payment(),
      clients.membership(),
      clients.promotion(),
      import('./lazy/commerce.js'),
    ]);
    return module.createLazyCommerceService({ orderClient, paymentClient, membershipClient, promotionClient });
  });

  const subscriptionServices = memoizeAsync(async (): Promise<LazySubscriptionServices> => {
    const [membershipAppClient, orderAppClient, iamClient, module] = await Promise.all([
      clients.membershipApp(),
      clients.orderApp(),
      clients.iam(),
      loadSubscriptionModule(),
    ]);
    return module.createLazySubscriptionBundle({
      membershipAppClient,
      orderAppClient,
      iamClient,
      organizationId,
      organizationName,
      permissionScopes,
    });
  });

  const usageService = memoizeAsync(async (): Promise<EnterpriseAdminUsageService | null> => {
    if (!backend) return null;
    const [agentsClient, iamClient, module] = await Promise.all([
      clients.agents(),
      clients.iam(),
      import('./lazy/usage.js'),
    ]);
    return module.createLazyUsageService(agentsClient, iamClient, organizationId);
  });

  const overviewService = memoizeAsync(async (): Promise<EnterpriseAdminOverviewService | null> => {
    if (!organizationSession || !backend) return null;
    const [iamClient, agentsClient, module] = await Promise.all([
      clients.iam(),
      clients.agents(),
      import('./lazy/overview.js'),
    ]);
    if (iamClient === null || agentsClient === null) return null;
    // Optional cross-domain overview sections load their service and generated
    // SDK chunks only when the overview page actually invokes that port, so the
    // route shell paints before the optional domain graphs are fetched.
    const requireService = async <T,>(loader: () => Promise<T | null>, name: string): Promise<T> => {
      const service = await loader();
      if (service === null) throw new Error(`The overview ${name} service is unavailable.`);
      return service;
    };
    const optionalPorts: Pick<
      import('@sdkwork/enterprise-admin-pc-admin-overview').EnterpriseAdminOverviewApis,
      'usage' | 'requests' | 'skills' | 'plugins' | 'connectors' | 'models' | 'commerce'
    > = {
      usage: {
        async retrieveSummary(query) {
          return (await requireService(usageService, 'usage')).retrieveSummary(query);
        },
        async listRecords(query) {
          return (await requireService(usageService, 'usage')).listRecords(query);
        },
        async buildAnalytics(query) {
          return (await requireService(usageService, 'usage')).buildAnalytics(query);
        },
      },
      requests: {
        async summarizeRequests(query) {
          return (await requireService(observabilityService, 'observability')).summarizeRequests(query);
        },
      },
      skills: {
        async listPackages(query) {
          return (await requireService(skillsService, 'skills')).listPackages(query);
        },
        async retrievePackageSummary(query) {
          return (await requireService(skillsService, 'skills')).retrievePackageSummary(query);
        },
      },
      plugins: {
        async listPlugins(query) {
          return (await requireService(pluginsService, 'plugins')).listPlugins(query);
        },
        async retrievePluginSummary(query) {
          return (await requireService(pluginsService, 'plugins')).retrievePluginSummary(query);
        },
      },
      connectors: {
        async listServers(query) {
          return (await requireService(connectorsService, 'connectors')).listServers(query);
        },
        async retrieveServerSummary(query) {
          return (await requireService(connectorsService, 'connectors')).retrieveServerSummary(query);
        },
      },
      models: {
        async listModels(query) {
          return (await requireService(async () => (await modelsServices()).modelsService, 'models')).listModels(query);
        },
      },
      commerce: {
        async listOrders(query) {
          return (await requireService(commerceService, 'commerce')).listOrders(query);
        },
        async listRefunds(query) {
          return (await requireService(commerceService, 'commerce')).listRefunds(query);
        },
      },
    };
    return module.createLazyOverviewService({
      iamClient,
      agentsClient,
      organizationId,
      tenantId,
      optionalPorts,
    });
  });

  const knowledgeMemberNameCache = new Map<string, string>();
  const knowledgeMemberProbedIds = new Set<string>();
  const knowledgeMemberDirectory: KnowledgeMemberDirectory = {
    async resolveNames(userIds) {
      const requestedIds = [...new Set(userIds.map((id) => id.trim()).filter((id) => id.length > 0 && id !== '0'))];
      if (requestedIds.length === 0) return new Map();
      const resolved = new Map<string, string>();
      for (const id of requestedIds) {
        const cached = knowledgeMemberNameCache.get(id);
        if (cached !== undefined) resolved.set(id, cached);
      }
      const ids = requestedIds.filter((id) => !resolved.has(id) && !knowledgeMemberProbedIds.has(id));
      if (ids.length === 0) return resolved;
      const idSet = new Set(ids);
      let fallbackComplete = true;
      if (organizationSession && backend) {
        for (let index = 0; index < ids.length; index += 200) {
          const chunk = ids.slice(index, index + 200);
          try {
            const result = await organizationPort.listMembers({
              departmentId: null,
              includeDescendants: false,
              keyword: '',
              status: 'all',
              userIds: chunk,
              page: 1,
              pageSize: chunk.length,
            });
            for (const member of result.items) {
              const name = member.name.trim();
              if (idSet.has(member.id) && name.length > 0) resolved.set(member.id, name);
            }
          } catch {
            // Fall through to the tenant user directory.
          }
        }
      }
      if (ids.some((id) => !resolved.has(id)) && backend) {
        const service = await iamService();
        for (let page = 1; page <= 25; page += 1) {
          const missing = ids.some((id) => !resolved.has(id));
          if (!missing) break;
          try {
            const result = await service.listUsers({ page, pageSize: 100, status: 'all' });
            for (const user of result.items) {
              if (idSet.has(user.id) && !resolved.has(user.id)) {
                const name = user.title.trim();
                if (name.length > 0) resolved.set(user.id, name);
              }
            }
            if (result.items.length === 0 || page * result.pageSize >= result.total) break;
          } catch {
            fallbackComplete = false;
            break;
          }
        }
      }
      for (const [id, name] of resolved) knowledgeMemberNameCache.set(id, name);
      if (fallbackComplete) {
        for (const id of ids) knowledgeMemberProbedIds.add(id);
      }
      return resolved;
    },
  };

  const agentEditorCatalogs: EnterpriseAgentEditorCatalogs = {
    ...(availability.models ? {
      listModels: async (signal?: AbortSignal) => {
        const models = await modelsServices();
        const service = models.modelsService;
        if (service === null) return [];
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await service.listModels({ page, pageSize: 100, ...(signal ? { signal } : {}) });
          options.push(...result.items.map((model) => ({
            id: model.model,
            label: model.displayName || model.model,
            ...(model.description ? { description: model.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    } : {}),
    ...(availability.skills ? {
      listSkills: async (signal?: AbortSignal) => {
        const service = await skillsService();
        if (service === null) return [];
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await service.listPackages({ page, pageSize: 100, ...(signal ? { signal } : {}) });
          options.push(...result.items.map((pkg) => ({
            id: pkg.skillKey || pkg.id,
            label: pkg.name,
            ...((pkg.summary || pkg.description) ? { description: pkg.summary || pkg.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    } : {}),
    ...(availability.connectors ? {
      listMcpServers: async () => {
        const service = await connectorsService();
        if (service === null) return [];
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await service.listServers({ page, pageSize: 100 });
          options.push(...result.items.map((server) => ({
            id: server.serverKey,
            label: server.name,
            ...(server.description ? { description: server.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    } : {}),
    ...(availability.knowledge ? {
      listKnowledgeBases: async (signal?: AbortSignal) => {
        const service = await knowledgeService();
        if (service === null) return [];
        const options: { id: string; label: string; description?: string }[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 50; page += 1) {
          const result = await service.listSpaces({ pageSize: 100, ...(cursor ? { cursor } : {}), ...(signal ? { signal } : {}) });
          options.push(...result.items.map((space) => ({
            id: space.id,
            label: space.name,
            ...(space.description ? { description: space.description } : {}),
          })));
          if (!result.hasMore || result.nextCursor === null) break;
          cursor = result.nextCursor;
        }
        return options;
      },
    } : {}),
    ...(availability.memory ? {
      listMemorySpaces: async (signal?: AbortSignal) => {
        const service = await memoryService();
        if (service === null) return [];
        const options: { id: string; label: string; description?: string }[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 50; page += 1) {
          const result = await service.listSpaces({ pageSize: 100, ...(cursor ? { cursor } : {}), ...(signal ? { signal } : {}) });
          options.push(...result.items.map((space) => ({ id: space.spaceId, label: space.displayName })));
          if (!result.hasMore || result.nextCursor === null) break;
          cursor = result.nextCursor;
        }
        return options;
      },
    } : {}),
  };

  return {
    availability,
    personalizationService,
    menuVisibilityService,
    consolePort,
    organizationPort,
    agentEditorCatalogs,
    knowledgeMemberDirectory,
    uploadPort,
    drivePickerPort,
    iamService,
    roleOptionsPort,
    iamCommerceService,
    oauthAccountService,
    agentsBundle,
    automationsService,
    agentsSessionService,
    sessionManagementService,
    expertsService,
    appstoreServices,
    modelsServices,
    seatConsumptionService,
    skillsService,
    pluginsService,
    connectorsService,
    promptsService,
    observabilityService,
    knowledgeService,
    memoryService,
    paymentConfigService,
    appCenterService,
    commerceService,
    subscriptionServices,
    usageService,
    overviewService,
  };
}
