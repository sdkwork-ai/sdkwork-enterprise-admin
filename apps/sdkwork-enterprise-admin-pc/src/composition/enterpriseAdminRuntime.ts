import {
  createEnterpriseAdminMenuVisibilityService,
  createEnterpriseAdminPersonalizationService,
  type EnterpriseAdminMenuVisibilityService,
  type EnterpriseAdminPersonalizationService,
} from '@sdkwork/enterprise-admin-pc-console-personalization';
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
  type EnterpriseAgentEditorCatalogs,
} from '@sdkwork/enterprise-admin-pc-admin-agents';
import {
  createEnterpriseAdminApplicationsService,
  createEnterpriseAdminClientDownloadsService,
  type EnterpriseAdminApplicationsService,
  type EnterpriseAdminClientDownloadsService,
} from '@sdkwork/enterprise-admin-pc-admin-appstore';
import {
  createEnterpriseAdminAppCenterService,
  type EnterpriseAdminAppCenterService,
} from '@sdkwork/enterprise-admin-pc-admin-app-center';
import {
  createEnterpriseAdminPaymentConfigService,
  type EnterpriseAdminPaymentConfigService,
} from '@sdkwork/enterprise-admin-pc-admin-payment-config';
import {
  createEnterpriseAdminOAuthAccountService,
  type EnterpriseAdminOAuthAccountService,
} from '@sdkwork/enterprise-admin-pc-admin-oauth-accounts';
import {
  createEnterpriseAdminKnowledgeService,
  createEnterpriseAdminMemoryService,
  type EnterpriseAdminKnowledgeService,
  type EnterpriseAdminMemoryService,
  type KnowledgeMemberDirectory,
} from '@sdkwork/enterprise-admin-pc-admin-knowledge';
import {
  createEnterpriseAdminCommerceService,
  type EnterpriseAdminCommerceService,
} from '@sdkwork/enterprise-admin-pc-admin-commerce';
import {
  createEnterpriseAdminTeamSubscriptionService,
  createEnterpriseAdminTeamSubscriptionPort,
  resolveTeamSeatCapabilities,
  type TeamSeatCapabilities,
  type EnterpriseAdminTeamSubscriptionService,
} from '@sdkwork/enterprise-admin-pc-admin-subscription';
import {
  createEnterpriseAdminSubscriptionCommerce,
  type EnterpriseAdminSubscriptionCommerce,
} from '@sdkwork/enterprise-admin-pc-admin-subscription/checkout';
import type { SdkworkTeamSubscriptionPort } from '@sdkwork/membership-pc-subscription/team';
import {
  createEnterpriseAdminConnectorsService,
  type EnterpriseAdminConnectorsService,
} from '@sdkwork/enterprise-admin-pc-admin-connectors';
import {
  createEnterpriseAdminExpertsService,
  type EnterpriseAdminExpertsService,
} from '@sdkwork/enterprise-admin-pc-admin-experts';
import {
  createEnterpriseAdminModelGroupsService,
  createEnterpriseAdminModelsService,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminModelsService,
} from '@sdkwork/enterprise-admin-pc-admin-models';
import {
  createEnterpriseAdminObservabilityService,
  type EnterpriseAdminObservabilityService,
} from '@sdkwork/enterprise-admin-pc-admin-observability';
import {
  createEnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewService,
} from '@sdkwork/enterprise-admin-pc-admin-overview';
import {
  createEnterpriseAdminPromptsService,
  type EnterpriseAdminPromptsService,
} from '@sdkwork/enterprise-admin-pc-admin-prompts';
import {
  createEnterpriseAdminSkillsService,
  type EnterpriseAdminSkillsService,
} from '@sdkwork/enterprise-admin-pc-admin-skills';
import {
  createEnterpriseAdminPluginsService,
  type EnterpriseAdminPluginsService,
} from '@sdkwork/enterprise-admin-pc-admin-plugins';
import {
  createEnterpriseAdminUsageService,
  type EnterpriseAdminUsageService,
} from '@sdkwork/enterprise-admin-pc-admin-usage';
import { createEnterpriseAdminSettingsConsolePort } from '@sdkwork/enterprise-admin-pc-admin-settings';
import {
  createEnterpriseAdminIamConsolePort,
  createEnterpriseAdminIamCommerceService,
  createEnterpriseAdminIamService,
  createEnterpriseAdminOrganizationPort,
  EnterpriseAdminIamValidationError,
  localizedRoleName,
  type EnterpriseAdminIamCommerceService,
  type EnterpriseAdminIamService,
} from '@sdkwork/enterprise-admin-pc-admin-iam';
import {
  getConsoleLocale,
  type ConsoleLocale,
  type ConsolePort,
  type DrivePickerPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type OrganizationPort,
  type RoleOptionsPort,
  type RoleVisibilityOption,
} from '@sdkwork/enterprise-admin-pc-core';
import { createDrivePickerPort, createDriveUploadPort } from '@sdkwork/enterprise-admin-pc-shell';
import {
  createEnterpriseAdminSeatConsumptionService,
  type EnterpriseAdminSeatConsumptionService,
} from '@sdkwork/enterprise-admin-pc-admin-cloudrouter';
import { appRuntimeZhCn } from '../i18n/zh-CN/enterprise/app/runtime.js';
import { appRuntimeEnUs } from '../i18n/en-US/enterprise/app/runtime.js';
import type { EnterpriseAdminAuthClients } from './enterpriseAdminAuth.js';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';

export interface EnterpriseAdminConsoleComposition {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  /** Drive directory read surface for the locator pickers; null without a Drive client. */
  readonly drivePickerPort: DrivePickerPort | null;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly iamService: EnterpriseAdminIamService;
  /** IAM role directory adapted for the catalog role-visibility pickers. */
  readonly roleOptionsPort: RoleOptionsPort;
  readonly iamCommerceService: EnterpriseAdminIamCommerceService | null;
  readonly commerceService: EnterpriseAdminCommerceService | null;
  /** Token Plan enterprise subscription and seat management for this organization. */
  readonly teamSubscriptionService: EnterpriseAdminTeamSubscriptionService | null;
  /** Seat capabilities resolved from the verified session permission projection. */
  readonly teamSeatCapabilities: TeamSeatCapabilities;
  /**
   * Port consumed by the shared membership team subscription surface (the same
   * surface Cloud Router renders): fixed current organization, no org picker.
   */
  readonly teamSubscriptionPort: SdkworkTeamSubscriptionPort | null;
  /** Order-owned points recharge and coupon exchange used by the subscription page. */
  readonly teamSubscriptionCommerce: EnterpriseAdminSubscriptionCommerce | null;
  /** Reads the signed-in member's membership-points balance for the recharge dialog. */
  readonly readTeamSubscriptionPointsBalance: (() => Promise<number | null>) | null;
  readonly paymentConfigService: EnterpriseAdminPaymentConfigService | null;
  readonly appCenterService: EnterpriseAdminAppCenterService | null;
  readonly oauthAccountService: EnterpriseAdminOAuthAccountService | null;
  readonly agentsService: EnterpriseAdminAgentsService;
  readonly automationsService: EnterpriseAdminAutomationsService;
  readonly agentsSessionService: EnterpriseAdminAgentsSessionService | null;
  readonly sessionManagementService: EnterpriseAdminSessionManagementService | null;
  readonly connectorsService: EnterpriseAdminConnectorsService | null;
  readonly modelsService: EnterpriseAdminModelsService | null;
  readonly modelGroupsService: EnterpriseAdminModelGroupsService | null;
  readonly skillsService: EnterpriseAdminSkillsService | null;
  readonly pluginsService: EnterpriseAdminPluginsService | null;
  readonly promptsService: EnterpriseAdminPromptsService | null;
  readonly observabilityService: EnterpriseAdminObservabilityService | null;
  readonly seatConsumptionService: EnterpriseAdminSeatConsumptionService | null;
  readonly overviewService: EnterpriseAdminOverviewService | null;
  readonly clientDownloadsService: EnterpriseAdminClientDownloadsService | null;
  readonly applicationsService: EnterpriseAdminApplicationsService | null;
  readonly usageService: EnterpriseAdminUsageService | null;
  readonly expertsService: EnterpriseAdminExpertsService | null;
  readonly knowledgeService: EnterpriseAdminKnowledgeService | null;
  readonly knowledgeMemberDirectory: KnowledgeMemberDirectory;
  readonly memoryService: EnterpriseAdminMemoryService | null;
  readonly agentEditorCatalogs: EnterpriseAgentEditorCatalogs;
  readonly personalizationService: EnterpriseAdminPersonalizationService | null;
  readonly menuVisibilityService: EnterpriseAdminMenuVisibilityService | null;
}

export function createEnterpriseAdminConsoleComposition({
  driveClient,
  settingsClient,
  settingsAppClient,
  iamBackendClient,
  orderBackendClient,
  paymentBackendClient,
  membershipBackendClient,
  membershipAppClient,
  orderAppClient,
  promotionBackendClient,
  knowledgebaseBackendClient,
  memoryBackendClient,
  agentsBackendClient,
  modelsBackendClient,
  skillsBackendClient,
  pluginsBackendClient,
  mcpBackendClient,
  promptsBackendClient,
  appstoreBackendClient,
  logBackendClient,
  cloudRouterBackendClient,
  deployAppClient,
}: EnterpriseAdminAuthClients, runtime: EnterpriseAdminRuntimeStatus, organizationId: string, tenantId: string | null, organizationName?: string, permissionScopes: readonly string[] = []): EnterpriseAdminConsoleComposition {
  const teamSeatCapabilities = resolveTeamSeatCapabilities(permissionScopes);
  // The server resolves the data lane from the verified credential. A TENANT
  // session projects the tenant-global sentinel '0'; organization-bound
  // capability ports are not composed for it so pages render an honest
  // organization-login-required state instead of sending a sentinel target.
  const organizationSession = organizationId.trim().length > 0 && organizationId.trim() !== '0';
  const uploadPort = driveClient === null ? null : createDriveUploadPort(driveClient);
  const drivePickerPort = driveClient === null ? null : createDrivePickerPort(driveClient);
  const agentsService = agentsBackendClient === null
    ? createUnavailableAgentsService()
    : createEnterpriseAdminAgentsService({
        agents: agentsBackendClient.ai.agents,
        categories: agentsBackendClient.ai.agentCategories,
        tools: agentsBackendClient.ai.agents.tools,
        auditEvents: agentsBackendClient.ai.agents.auditEvents,
        compositionSlots: agentsBackendClient.ai.agents.compositionSlots,
      }, uploadPort ?? undefined);
  const automationsService = agentsBackendClient === null
    ? createUnavailableAutomationsService()
    : createEnterpriseAdminAutomationsService({
        agents: agentsBackendClient.ai.agents,
        tasks: agentsBackendClient.ai.agents.tasks,
        taskRuns: agentsBackendClient.ai.agents.taskRuns,
      });
  const agentsSessionService = agentsBackendClient === null
    ? null
    : createEnterpriseAdminAgentsSessionService({
        organizationSessions: agentsBackendClient.ai.agents.organizationSessions,
        sessions: agentsBackendClient.ai.agents.sessions,
        sessionItems: agentsBackendClient.ai.agents.sessionItems,
        turns: agentsBackendClient.ai.agents.turns,
      });
  const sessionManagementService = agentsBackendClient === null
    ? null
    : createEnterpriseAdminSessionManagementService({
        organizationSessions: agentsBackendClient.ai.agents.organizationSessions,
        sessions: agentsBackendClient.ai.agents.sessions,
        sessionItems: agentsBackendClient.ai.agents.sessionItems,
        agents: agentsBackendClient.ai.agents,
      });
  const connectorsService = mcpBackendClient === null
    ? null
    : createEnterpriseAdminConnectorsService({ mcpAdmin: mcpBackendClient.mcp });
  const commerceService = orderBackendClient === null || paymentBackendClient === null
    ? null
    : createEnterpriseAdminCommerceService({
        orders: orderBackendClient.orders.admin,
        orderRefundRequests: orderBackendClient.backend.refundRequests,
        attempts: paymentBackendClient.payments.attempts,
        refunds: paymentBackendClient.payments.refunds,
        ...(membershipBackendClient === null ? {} : {
          memberships: {
            teamSubscriptions: membershipBackendClient.memberships.teamSubscriptions,
            plans: membershipBackendClient.memberships.plans,
          },
        }),
        ...(promotionBackendClient === null ? {} : {
          promotions: {
            campaigns: promotionBackendClient.promotions.campaigns,
            offers: promotionBackendClient.promotions.offers,
          },
        }),
      });
  // Token Plan enterprise subscription and seats are owned by sdkwork-membership
  // and billed through sdkwork-order. The organization is resolved by the
  // owning service from the verified session; no tenant/org selector is sent.
  const teamSubscriptionCommerce = orderAppClient === null
    ? null
    : createEnterpriseAdminSubscriptionCommerce(
      orderAppClient,
      () => sessionTokenManager.getTokens(),
    );
  const readTeamSubscriptionPointsBalance: (() => Promise<number | null>) | null = membershipAppClient === null
    ? null
    : async () => {
      try {
        const balance = await membershipAppClient.memberships.points.balance.retrieve();
        const value = Number(balance?.availablePoints ?? balance?.points);
        return Number.isFinite(value) ? value : null;
      } catch {
        // The page keeps the action usable; the dialog shows "--" when the
        // balance cannot be read and still refreshes after a successful top-up.
        return null;
      }
    };
  const teamSubscriptionService = membershipAppClient === null || teamSubscriptionCommerce === null
    ? null
    : createEnterpriseAdminTeamSubscriptionService({
        memberships: membershipAppClient.memberships,
        checkout: teamSubscriptionCommerce.checkout,
      });
  const teamSubscriptionPort = teamSubscriptionService === null
    || membershipAppClient === null
    || iamBackendClient === null
    || !organizationSession
    ? null
    : createEnterpriseAdminTeamSubscriptionPort({
        service: teamSubscriptionService,
        teamSubscription: membershipAppClient.memberships.teamSubscription,
        organizationId,
        organizationName: organizationName ?? organizationId,
        roster: iamBackendClient.iam.organizationMemberships.roster,
        seatCapabilities: teamSeatCapabilities,
      });
  // Enterprise payment configuration: the sdkwork-payment provider-account
  // contract is already scoped to the caller's organization by the owning
  // server, so the console only injects the generated client namespace.
  const paymentConfigService = paymentBackendClient === null
    ? null
    : createEnterpriseAdminPaymentConfigService({ providerAccounts: paymentBackendClient.payments.providerAccounts });
  // Application center: deployed apps come from the sdkwork-deployments app
  // SDK; payment identities, merchants, methods and merchant bindings are
  // owned by the sdkwork-payment relationship contract.
  const appCenterService = deployAppClient === null || paymentBackendClient === null
    ? null
    : createEnterpriseAdminAppCenterService({
        apps: deployAppClient.app,
        paymentApps: paymentBackendClient.payments.paymentApps,
        paymentMerchants: paymentBackendClient.payments.paymentMerchants,
        paymentMethods: paymentBackendClient.payments.methods,
        merchantBindings: paymentBackendClient.payments.merchantBindings,
      });
  // OAuth account center: tenant-owned official account / mini program login
  // accounts and their WeChat login integrations, owned by sdkwork-iam.
  const oauthAccountService = iamBackendClient === null
    ? null
    : createEnterpriseAdminOAuthAccountService({
        resourceAccounts: iamBackendClient.iamOauth.iam.oauth.resourceAccounts,
        integrations: iamBackendClient.iamOauth.iam.oauth.integrations,
      });
  const iamCommerceService = iamBackendClient === null
    ? null
    : createEnterpriseAdminIamCommerceService({
        enterpriseOrders: iamBackendClient.iam.enterpriseOrders,
        publisherEnterpriseOrders: iamBackendClient.iam.publisherEnterpriseOrders,
        enterpriseGrants: iamBackendClient.iam.enterpriseGrants,
        oauthClients: iamBackendClient.iamOauth.iam.oauth.clients,
        apiKeys: iamBackendClient.iam.apiKeys,
        installations: iamBackendClient.iam.installations,
      }, { ...(organizationSession ? { organizationId } : {}), tenantId });
  const modelsService = modelsBackendClient === null
    ? null
    : createEnterpriseAdminModelsService({
        models: modelsBackendClient.ai.models,
        modelVendors: modelsBackendClient.ai.modelVendors,
      });
  // Model grouping (account groups, suppliers, account pools) is owned by
  // cloudrouter; the models page consumes it as a second injected port.
  const modelGroupsService = cloudRouterBackendClient === null
    ? null
    : createEnterpriseAdminModelGroupsService({
        suppliers: cloudRouterBackendClient.ai.upstreamSuppliers,
        accountGroups: cloudRouterBackendClient.ai.upstreamAccountGroups,
        accounts: cloudRouterBackendClient.ai.upstreamAccounts,
        members: cloudRouterBackendClient.ai.upstreamAccountGroups.members,
        accountCredentials: cloudRouterBackendClient.ai.upstreamAccounts.credentials,
        accountResources: cloudRouterBackendClient.ai.upstreamAccounts.resources,
        supplierAuthMethods: cloudRouterBackendClient.ai.upstreamSuppliers.authMethods,
        prices: cloudRouterBackendClient.ai.upstreamAccountGroups.prices,
        groupTags: cloudRouterBackendClient.ai.upstreamAccountGroupTags,
        officialRates: cloudRouterBackendClient.pricing.officialRates,
        resourceCatalog: cloudRouterBackendClient.ai.upstreamResourceCatalog,
        supplierRecharge: cloudRouterBackendClient.ai.upstreamSuppliers.recharge,
        providerSettings: cloudRouterBackendClient.ai.modelProviderSettings,
      });
  const skillsService = skillsBackendClient === null
    ? null
    : createEnterpriseAdminSkillsService(
        {
          marketplace: skillsBackendClient.skills.marketplace,
          packages: skillsBackendClient.skills.skillPackages,
          categories: skillsBackendClient.skills.skillCategories,
          capabilities: skillsBackendClient.skills.skillCapabilities,
          featuredShelves: skillsBackendClient.skills.featuredShelves,
          visibilityPolicy: skillsBackendClient.skills.visibilityPolicy,
        },
        { tenantId, organizationId },
      );
  const pluginsService = pluginsBackendClient === null
    ? null
    : createEnterpriseAdminPluginsService({
        pluginsAdmin: pluginsBackendClient.pluginsAdmin,
      });
  const promptsService = promptsBackendClient === null
    ? null
    : createEnterpriseAdminPromptsService(promptsBackendClient.promptsAdmin.prompts.admin);
  const observabilityService = logBackendClient === null
    ? null
    : createEnterpriseAdminObservabilityService({ requestLogs: logBackendClient.log.requestLogs });
  const seatConsumptionService = cloudRouterBackendClient === null
    ? null
    : createEnterpriseAdminSeatConsumptionService({ records: cloudRouterBackendClient.system.records });
  const clientDownloadsService = appstoreBackendClient === null
    ? null
    : createEnterpriseAdminClientDownloadsService({
        marketReleases: appstoreBackendClient.market.appstore.marketReleases,
        marketChannels: appstoreBackendClient.market.appstore.marketChannels,
        clientReleases: appstoreBackendClient.releases.appstore.releases,
        downloadGrants: appstoreBackendClient.downloadGrants.appstore.downloadGrants,
      });
  const applicationsService = appstoreBackendClient === null
    ? null
    : createEnterpriseAdminApplicationsService({
        listings: appstoreBackendClient.listings.appstore.listings.admin,
        catalogAdmin: appstoreBackendClient.catalog.appstore.catalog.admin,
        visibilityPolicy: appstoreBackendClient.catalog.appstore.catalog.visibilityPolicy,
        categories: appstoreBackendClient.catalog.appstore.catalog.categories,
        collections: appstoreBackendClient.catalog.appstore.catalog.collections,
        featured: appstoreBackendClient.catalog.appstore.catalog.featured,
        metrics: appstoreBackendClient.metrics.appstore.metrics.listings,
        operatorDashboard: appstoreBackendClient.analytics.appstore.analytics.operator.dashboard,
        clientReleases: appstoreBackendClient.releases.appstore.releases,
        downloadGrants: appstoreBackendClient.downloadGrants.appstore.downloadGrants,
      });
  const usageService = agentsBackendClient === null
    ? null
    : createAgentsUsageService(agentsBackendClient, iamBackendClient, organizationId);
  // Overview composes the already-built console services through structural ports:
  // usage summary, request-log aggregate, catalog counters and commerce finance are
  // optional sections (absent service -> honest limitation, never a fabricated zero).
  // Enterprise grants + publisher orders need only the session-resolved tenant, so
  // subscription/seat panels resolve without a manually injected application/order id.
  const overviewService = !organizationSession || iamBackendClient === null || agentsBackendClient === null
    ? null
    : createEnterpriseAdminOverviewService({
        organization: iamBackendClient.iam.organizations,
        members: iamBackendClient.iam.organizationMemberships.roster,
        ...(teamSubscriptionService === null ? {} : { seatOverview: teamSubscriptionService }),
        seats: iamBackendClient.iam.enterpriseSeats,
        grants: iamBackendClient.iam.enterpriseGrants,
        publisherOrders: iamBackendClient.iam.publisherEnterpriseOrders,
        agents: agentsBackendClient.ai.agents,
        auditEvents: iamBackendClient.iam.auditEvents,
        ...(usageService === null ? {} : { usage: usageService }),
        ...(observabilityService === null ? {} : { requests: observabilityService }),
        ...(skillsService === null ? {} : { skills: skillsService }),
        ...(pluginsService === null ? {} : { plugins: pluginsService }),
        ...(connectorsService === null ? {} : { connectors: connectorsService }),
        ...(modelsService === null ? {} : { models: modelsService }),
        ...(commerceService === null ? {} : { commerce: commerceService }),
      }, { organizationId, tenantId, auditEventLimit: 8 });
  const expertsService = agentsBackendClient === null
    ? null
    : createEnterpriseAdminExpertsService({
        agentCategories: agentsBackendClient.ai.agentCategories,
        experts: agentsBackendClient.ai.agents.experts,
        expertTeams: agentsBackendClient.ai.agents.expertTeams,
        expertTeamRoles: agentsBackendClient.ai.agents.expertTeamRoles,
        expertPersonas: agentsBackendClient.ai.agents.expertPersonas,
        expertCollections: agentsBackendClient.ai.agents.expertCollections,
        featuredShelves: agentsBackendClient.ai.agents.featuredShelves,
        managedAgents: agentsBackendClient.ai.agents,
        expertDataTemplates: agentsBackendClient.ai.expertDataTemplates,
        visibilityPolicy: agentsBackendClient.ai.agents.visibilityPolicy,
        usage: agentsBackendClient.ai.agents.usage,
      }, uploadPort ?? undefined);
  const knowledgeService = knowledgebaseBackendClient === null
    ? null
    : createEnterpriseAdminKnowledgeService({
        spaces: knowledgebaseBackendClient.knowledge.spaces,
        spaceBrowser: knowledgebaseBackendClient.knowledge.spaces.browser,
        spaceMembers: knowledgebaseBackendClient.knowledge.spaces.members,
        spaceProviderBindings: knowledgebaseBackendClient.knowledge.spaces.providerBindings,
        documentContent: knowledgebaseBackendClient.knowledge.documents.content,
        providerCatalog: knowledgebaseBackendClient.knowledge.providerCatalog,
        providerDefault: knowledgebaseBackendClient.knowledge.providerDefault,
        providerCredentialReferences: knowledgebaseBackendClient.knowledge.providerCredentialReferences,
        providerHealth: knowledgebaseBackendClient.knowledge.providerHealth,
      });
  const memoryService = memoryBackendClient === null
    ? null
    : createEnterpriseAdminMemoryService({
        spaces: memoryBackendClient.memory.spaces,
        memories: memoryBackendClient.memory,
      });
  const agentEditorCatalogs: EnterpriseAgentEditorCatalogs = {
    ...(modelsService === null ? {} : {
      listModels: async (signal?: AbortSignal) => {
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await modelsService.listModels({ page, pageSize: 100, ...(signal ? { signal } : {}) });
          options.push(...result.items.map((model) => ({
            id: model.model,
            label: model.displayName || model.model,
            ...(model.description ? { description: model.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    }),
    ...(skillsService === null ? {} : {
      listSkills: async (signal?: AbortSignal) => {
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await skillsService.listPackages({ page, pageSize: 100, ...(signal ? { signal } : {}) });
          options.push(...result.items.map((pkg) => ({
            id: pkg.skillKey || pkg.id,
            label: pkg.name,
            ...((pkg.summary || pkg.description) ? { description: pkg.summary || pkg.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    }),
    ...(connectorsService === null ? {} : {
      listMcpServers: async () => {
        const options: { id: string; label: string; description?: string }[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await connectorsService.listServers({ page, pageSize: 100 });
          options.push(...result.items.map((server) => ({
            id: server.serverKey,
            label: server.name,
            ...(server.description ? { description: server.description } : {}),
          })));
          if (result.items.length === 0 || options.length >= result.total) break;
        }
        return options;
      },
    }),
    ...(knowledgeService === null ? {} : {
      listKnowledgeBases: async (signal?: AbortSignal) => {
        const options: { id: string; label: string; description?: string }[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 50; page += 1) {
          const result = await knowledgeService.listSpaces({ pageSize: 100, ...(cursor ? { cursor } : {}), ...(signal ? { signal } : {}) });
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
    }),
    ...(memoryService === null ? {} : {
      listMemorySpaces: async (signal?: AbortSignal) => {
        const options: { id: string; label: string; description?: string }[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 50; page += 1) {
          const result = await memoryService.listSpaces({ pageSize: 100, ...(cursor ? { cursor } : {}), ...(signal ? { signal } : {}) });
          options.push(...result.items.map((space) => ({ id: space.spaceId, label: space.displayName })));
          if (!result.hasMore || result.nextCursor === null) break;
          cursor = result.nextCursor;
        }
        return options;
      },
    }),
  };
  const unavailableConsolePort = createUnavailableConsolePort();
  const iamService = iamBackendClient === null
    ? createUnavailableIamService()
    : createEnterpriseAdminIamService({
        users: iamBackendClient.iam.users,
        roles: iamBackendClient.iam.roles,
        roleTemplates: iamBackendClient.iam.roleTemplates,
        permissions: iamBackendClient.iam.permissions,
        roleBindings: iamBackendClient.iam.roleBindings,
        auditEvents: iamBackendClient.iam.auditEvents,
        groups: iamBackendClient.iam.groups,
        serviceAccounts: iamBackendClient.iam.serviceAccounts,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        enterpriseGrants: iamBackendClient.iam.enterpriseGrants,
        enterpriseOrders: iamBackendClient.iam.enterpriseOrders,
        enterpriseApplications: iamBackendClient.iam.enterpriseApplications,
        enterpriseSeats: iamBackendClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamBackendClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamBackendClient.iam.enterpriseSeatBlacklist,
      }, { organizationId });
  // Role-visibility pickers read the IAM role directory through this port:
  // pages stay free of the IAM SDK. Each option carries the role's
  // per-locale `labels` plus a canonical `label` already resolved for the
  // current console locale, so pickers that render `label` directly —
  // and pickers that resolve `labels` per rendered locale — both show
  // the role's own localized name instead of its English canonical name.
  // The list is collected page by page (bounded) and de-duplicated by code;
  // a failing directory surfaces in each picker, which falls back to manual
  // role-code entry instead of inventing roles.
  const roleOptionsPort: RoleOptionsPort = {
    async listRoleOptions() {
      const options: RoleVisibilityOption[] = [];
      const seen = new Set<string>();
      // An ORGANIZATION session reads its own organization's roles plus the
      // read-only tenant-level system roles, each through an explicit scope;
      // the roles.list default no longer merges the two scopes.
      const sessionOrganization = organizationId.trim();
      const scopes = sessionOrganization.length > 0 && sessionOrganization !== '0'
        ? ['current-organization' as const, 'system' as const]
        : ['system' as const];
      for (const organizationScope of scopes) {
        for (let page = 1; page <= 50; page += 1) {
          const result = await iamService.listRoles({ page, pageSize: 100, organizationScope });
          for (const role of result.items) {
            const code = role.code.trim();
            if (code.length === 0 || seen.has(code)) continue;
            seen.add(code);
            const labels: Record<string, string> = {};
            for (const [locale, name] of Object.entries(role.labels)) {
              const trimmed = name.trim();
              if (trimmed.length > 0) labels[locale] = trimmed;
            }
            const label = localizedRoleName(role, getConsoleLocale()).trim() || code;
            options.push({ code, label, ...(Object.keys(labels).length > 0 ? { labels } : {}) });
          }
          if (result.items.length === 0 || page * result.pageSize >= result.total) break;
        }
      }
      return options;
    },
  };
  const organizationPort = iamBackendClient === null
    ? createUnavailableOrganizationPort()
    : !organizationSession
      ? createOrganizationRequiredPort()
      : createEnterpriseAdminOrganizationPort({
        departments: iamBackendClient.iam.departments,
        departmentTemplates: iamBackendClient.iam.departmentTemplates,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        users: iamBackendClient.iam.users,
        roles: iamBackendClient.iam.roles,
        roleBindings: iamBackendClient.iam.roleBindings,
        positions: iamBackendClient.iam.positions,
        positionAssignments: iamBackendClient.iam.positionAssignments,
        departmentAssignments: iamBackendClient.iam.departmentAssignments,
      }, organizationId);
  // Creator display names for the knowledge list are resolved in bounded
  // batches: the organization roster first (exact user-id batch), then the IAM
  // tenant user directory when the session or permission has no organization
  // roster. A directory failure returns the names it resolved and never blocks
  // the space list.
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
      if (organizationSession) {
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
      if (ids.some((id) => !resolved.has(id))) {
        for (let page = 1; page <= 25; page += 1) {
          const missing = ids.some((id) => !resolved.has(id));
          if (!missing) break;
          try {
            const result = await iamService.listUsers({ page, pageSize: 100, status: 'all' });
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
      for (const [id, name] of resolved) {
        knowledgeMemberNameCache.set(id, name);
      }
      if (fallbackComplete) {
        for (const id of ids) knowledgeMemberProbedIds.add(id);
      }
      return resolved;
    },
  };
  const iamConsolePort = iamBackendClient === null
    ? unavailableConsolePort
    : createEnterpriseAdminIamConsolePort(unavailableConsolePort, {
        users: iamBackendClient.iam.users,
        roles: iamBackendClient.iam.roles,
        roleTemplates: iamBackendClient.iam.roleTemplates,
        permissions: iamBackendClient.iam.permissions,
        roleBindings: iamBackendClient.iam.roleBindings,
        auditEvents: iamBackendClient.iam.auditEvents,
        groups: iamBackendClient.iam.groups,
        serviceAccounts: iamBackendClient.iam.serviceAccounts,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        enterpriseGrants: iamBackendClient.iam.enterpriseGrants,
        enterpriseOrders: iamBackendClient.iam.enterpriseOrders,
        enterpriseApplications: iamBackendClient.iam.enterpriseApplications,
        enterpriseSeats: iamBackendClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamBackendClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamBackendClient.iam.enterpriseSeatBlacklist,
      }, { locale: getConsoleLocale });
  const settingsConsolePort = settingsClient === null
    ? createUnavailableSettingsConsolePort(iamConsolePort)
    : createEnterpriseAdminSettingsConsolePort(iamConsolePort, settingsClient.enterpriseAdmin.preferences);

  return {
    runtime,
    uploadPort,
    drivePickerPort,
    consolePort: settingsConsolePort,
    organizationPort,
    iamService,
    roleOptionsPort,
    iamCommerceService,
    commerceService,
    teamSubscriptionService,
    teamSeatCapabilities,
    teamSubscriptionPort,
    teamSubscriptionCommerce,
    readTeamSubscriptionPointsBalance,
    paymentConfigService,
    appCenterService,
    oauthAccountService,
    agentsService,
    automationsService,
    agentsSessionService,
    sessionManagementService,
    connectorsService,
    modelsService,
    modelGroupsService,
    skillsService,
    pluginsService,
    promptsService,
    observabilityService,
    seatConsumptionService,
    overviewService,
    clientDownloadsService,
    applicationsService,
    usageService,
    expertsService,
    knowledgeService,
    knowledgeMemberDirectory,
    memoryService,
    agentEditorCatalogs,
    personalizationService: settingsAppClient === null
      ? null
      : createEnterpriseAdminPersonalizationService(settingsAppClient.settings.preferences.entries),
    menuVisibilityService: settingsAppClient === null
      ? null
      : createEnterpriseAdminMenuVisibilityService(settingsAppClient.settings.preferences.entries),
  };
}

/**
 * Adapts the generated agents backend usage namespace to the console usage port.
 * The generated query parameter for the window start is `from_` (OpenAPI `from`),
 * which would otherwise be silently dropped.
 */
function createAgentsUsageService(
  client: NonNullable<EnterpriseAdminAuthClients['agentsBackendClient']>,
  iamClient: EnterpriseAdminAuthClients['iamBackendClient'],
  organizationId: string,
): EnterpriseAdminUsageService {
  const filters = (query: {
    readonly from?: string;
    readonly to?: string;
    readonly agentId?: string;
    readonly modelId?: string;
    readonly userId?: string;
    readonly departmentId?: string;
    readonly applicationId?: string;
    readonly groupBy?: 'user' | 'department' | 'application';
  }) => ({
    ...(query.agentId === undefined ? {} : { agentId: query.agentId }),
    ...(query.modelId === undefined ? {} : { modelId: query.modelId }),
    ...(query.userId === undefined ? {} : { userId: query.userId }),
    ...(query.departmentId === undefined ? {} : { departmentId: query.departmentId }),
    ...(query.applicationId === undefined ? {} : { applicationId: query.applicationId }),
    ...(query.from === undefined ? {} : { from_: query.from }),
    ...(query.to === undefined ? {} : { to: query.to }),
    ...(query.groupBy === undefined ? {} : { groupBy: query.groupBy }),
  });
  return createEnterpriseAdminUsageService({
    usage: {
      summary: (query) => client.ai.agents.usage.summary.retrieve(filters(query)),
      records: (query) => client.ai.agents.usage.records.list({
        ...filters(query),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        ...(query.pageSize === undefined ? {} : { pageSize: query.pageSize }),
      }),
      exports: (query) => client.ai.agents.usage.exports.create(filters(query)),
    },
    ...(iamClient === null ? {} : {
      directory: {
        members: iamClient.iam.organizationMemberships.roster,
        departments: iamClient.iam.departments,
      },
    }),
  }, { organizationId });
}

export function localizeEnterpriseAdminRuntimeStatus(
  runtime: EnterpriseAdminRuntimeStatus,
  locale: ConsoleLocale,
): EnterpriseAdminRuntimeStatus {
  const messages = locale === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
  const details: Readonly<Record<string, readonly [string, string]>> = {
    iam: [messages.iamConfigured, messages.iamUnconfigured],
    'iam-backend': [messages.iamBackendConfigured, messages.iamBackendUnconfigured],
    'agents-backend': [messages.agentsBackendConfigured, messages.agentsBackendUnconfigured],
    'models-backend': [messages.modelsBackendConfigured, messages.modelsBackendUnconfigured],
    'skills-backend': [messages.skillsBackendConfigured, messages.skillsBackendUnconfigured],
    'plugins-backend': [messages.pluginsBackendConfigured, messages.pluginsBackendUnconfigured],
    'mcp-backend': [messages.mcpBackendConfigured, messages.mcpBackendUnconfigured],
    'prompts-backend': [messages.promptsBackendConfigured, messages.promptsBackendUnconfigured],
    'appstore-backend': [messages.appstoreBackendConfigured, messages.appstoreBackendUnconfigured],
    'log-backend': [messages.logBackendConfigured, messages.logBackendUnconfigured],
    messaging: [messages.messagingConfigured, messages.messagingUnconfigured],
    'settings-backend': [messages.settingsBackendConfigured, messages.settingsBackendUnconfigured],
    appbase: [messages.appbaseConfigured, messages.appbaseUnconfigured],
    drive: [messages.driveConfigured, messages.driveUnconfigured],
  };
  return {
    ...runtime,
    components: runtime.components.map((component) => {
      const detail = details[component.id];
      if (detail === undefined) return component;
      return { ...component, detail: component.availability === 'ready' ? detail[0] : detail[1] };
    }),
  };
}

function getRuntimeMessages() {
  return getConsoleLocale() === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
}

function createConsoleUnavailableError(messageKey: 'settingsUnavailable' | 'collectionUnavailable'): Error & { readonly code: 'SERVER_FAILED' } {
  return Object.assign(
    new Error(getRuntimeMessages()[messageKey]),
    { code: 'SERVER_FAILED' as const },
  );
}

function createUnavailableConsolePort(): ConsolePort {
  const unavailable = async (): Promise<never> => {
    throw createConsoleUnavailableError('collectionUnavailable');
  };
  return {
    list: unavailable,
    create: unavailable,
    update: unavailable,
    remove: unavailable,
    readSettings: async () => { throw createConsoleUnavailableError('settingsUnavailable'); },
    saveSettings: async () => { throw createConsoleUnavailableError('settingsUnavailable'); },
    describeCollection: () => undefined,
  };
}

function createUnavailableSettingsConsolePort(delegate: ConsolePort): ConsolePort {
  const unavailable = async (): Promise<never> => {
    throw createConsoleUnavailableError('settingsUnavailable');
  };
  return {
    ...delegate,
    readSettings: unavailable,
    saveSettings: unavailable,
  };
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

function createUnavailableIamService(): EnterpriseAdminIamService {
  const unavailable = async (): Promise<never> => {
    throw new EnterpriseAdminIamValidationError(getRuntimeMessages().iamUnavailable);
  };
  return {
    listUsers: unavailable,
    createUser: unavailable,
    updateUser: unavailable,
    deleteUser: unavailable,
    listRoles: unavailable,
    retrieveRole: unavailable,
    createRole: unavailable,
    updateRole: unavailable,
    deleteRole: unavailable,
    listRoleTemplates: unavailable,
    applyRoleTemplate: unavailable,
    listPermissions: unavailable,
    listPermissionResources: unavailable,
    listRolePermissions: unavailable,
    grantRolePermission: unavailable,
    revokeRolePermission: unavailable,
    retrieveRoleMenuPolicy: unavailable,
    replaceRoleMenuPolicy: unavailable,
    listRoleBindings: unavailable,
    createRoleBinding: unavailable,
    updateRoleBinding: unavailable,
    deleteRoleBinding: unavailable,
    listAuditEvents: unavailable,
    retrieveAuditEvent: unavailable,
    listEnterpriseOrders: unavailable,
    listOrganizationMembers: unavailable,
    listRolePrincipalCandidates: unavailable,
    listSeats: unavailable,
    assignSeat: unavailable,
    releaseSeat: unavailable,
    bulkReleaseSeats: unavailable,
    listSeatPolicies: unavailable,
    createSeatPolicy: unavailable,
    updateSeatPolicy: unavailable,
    deleteSeatPolicy: unavailable,
    listSeatBlacklist: unavailable,
    addSeatBlacklistEntry: unavailable,
    removeSeatBlacklistEntry: unavailable,
    exportSeats: unavailable,
    updateEnterpriseOrder: unavailable,
    subscribeEnterpriseOrder: unavailable,
    listEnterpriseApplications: unavailable,
    listOrderEvents: unavailable,
  };
}

function createUnavailableOrganizationPort(): OrganizationPort {
  const unavailable = async (): Promise<never> => {
    throw new Error(getRuntimeMessages().iamUnavailable);
  };
  return {
    listDepartments: unavailable,
    listDepartmentTemplates: unavailable,
    applyDepartmentTemplate: unavailable,
    listMembers: unavailable,
    createDepartment: unavailable,
    updateDepartment: unavailable,
    removeDepartment: unavailable,
    createMember: unavailable,
    updateMember: unavailable,
    removeMember: unavailable,
    addMemberToDepartment: unavailable,
    removeMemberFromDepartment: unavailable,
    setMemberStatus: unavailable,
    resetMemberPassword: unavailable,
    setMemberDepartments: unavailable,
    listOrganizationRoles: unavailable,
    setMemberRoles: unavailable,
    listOrganizationPositions: unavailable,
    setMemberPositions: unavailable,
  };
}

/**
 * Port for organization-bound directory operations under a TENANT session.
 * The console never selects an organization on the caller's behalf: every
 * method fails with the typed organization-login-required code so the UI can
 * render the honest state instead of a fake tenant-level directory.
 */
function createOrganizationRequiredPort(): OrganizationPort {
  const organizationRequired = async (): Promise<never> => {
    throw Object.assign(
      new Error(getRuntimeMessages().organizationLoginRequired),
      { code: 'ORGANIZATION_LOGIN_REQUIRED' as const },
    );
  };
  return {
    listDepartments: organizationRequired,
    listDepartmentTemplates: organizationRequired,
    applyDepartmentTemplate: organizationRequired,
    listMembers: organizationRequired,
    createDepartment: organizationRequired,
    updateDepartment: organizationRequired,
    removeDepartment: organizationRequired,
    createMember: organizationRequired,
    updateMember: organizationRequired,
    removeMember: organizationRequired,
    addMemberToDepartment: organizationRequired,
    removeMemberFromDepartment: organizationRequired,
    setMemberStatus: organizationRequired,
    resetMemberPassword: organizationRequired,
    setMemberDepartments: organizationRequired,
    listOrganizationRoles: organizationRequired,
    setMemberRoles: organizationRequired,
    listOrganizationPositions: organizationRequired,
    setMemberPositions: organizationRequired,
  };
}
