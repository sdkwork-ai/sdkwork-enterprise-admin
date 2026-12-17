import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import type { SdkworkAppClient as SettingsAppClient } from '@sdkwork/settings-app-sdk';
import type { SdkworkBackendClient as SettingsBackendClient } from '@sdkwork/settings-backend-sdk';
import type { SdkworkBackendClient as AgentsBackendClient } from '@sdkwork/agents-backend-sdk';
import type { SdkworkBackendClient as ModelsBackendClient } from '@sdkwork/models-backend-sdk';
import type { SdkworkSkillsBackendClient as SkillsBackendClient } from '@sdkwork/skills-backend-sdk';
import type { SdkworkPluginsBackendClient as PluginsBackendClient } from '@sdkwork/plugins-backend-sdk';
import type { SdkworkMcpBackendClient as McpBackendClient } from '@sdkwork/mcp-backend-sdk';
import type { SdkworkPromptsBackendClient as PromptsBackendClient } from '@sdkwork/prompts-backend-sdk';
import type { SdkworkAppstoreBackendClient as AppstoreBackendClient } from '@sdkwork/appstore-backend-sdk';
import type { SdkworkBackendClient as LogBackendClient } from '@sdkwork/log-backend-sdk';
import type { SdkworkBackendClient as CloudRouterBackendClient } from '@sdkwork/cloudrouter-backend-sdk';
import type { SdkworkAppClient as DeployAppClient } from '@sdkwork/deployments-app-sdk';
import { createSdkworkIamRuntimeAuthController, type SdkworkAuthController } from '@sdkwork/auth-pc-react';
import type { SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import type { SdkworkBackendClient as IamBackendClient } from '@sdkwork/iam-backend-sdk';
import type { SdkworkBackendClient as OrderBackendClient } from '@sdkwork/order-backend-sdk';
import type { SdkworkBackendClient as PaymentBackendClient } from '@sdkwork/payment-backend-sdk';
import type { SdkworkBackendClient as MembershipBackendClient } from '@sdkwork/membership-backend-sdk';
import type { SdkworkAppClient as MembershipAppClient } from '@sdkwork/membership-app-sdk';
import type { SdkworkAppClient as OrderAppClient } from '@sdkwork/order-app-sdk';
import type { SdkworkBackendClient as PromotionBackendClient } from '@sdkwork/promotion-backend-sdk';
import type { SdkworkKnowledgebaseBackendClient as KnowledgebaseBackendClient } from '@sdkwork/knowledgebase-backend-sdk';
import type { SdkworkBackendClient as MemoryBackendClient } from '@sdkwork/memory-backend-sdk';
import { createClient as createMessagingClient, type SdkworkAppClient as MessagingAppClient } from '@sdkwork/messaging-app-sdk';
import {
  createRuntimeComponentStatus,
  getConsoleLocale,
  normalizeOptionalText,
  type EnterpriseAdminRuntimeStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import { readAppRuntimeEnvironment, toIamEnvironment } from '../appbase/runtime';
import { appRuntimeZhCn } from '../i18n/zh-CN/enterprise/app/runtime.js';
import { appRuntimeEnUs } from '../i18n/en-US/enterprise/app/runtime.js';
import { createEnterpriseAdminOrganizationReader } from './authOrganization';
import { createEnterpriseAdminAuthSessionStore, ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE } from './authSession';

export interface EnterpriseAdminAuthClients {
  readonly driveClient: SdkworkDriveAppClient | null;
  readonly settingsClient: SettingsBackendClient | null;
  readonly settingsAppClient: SettingsAppClient | null;
  readonly iamBackendClient: IamBackendClient | null;
  readonly orderBackendClient: OrderBackendClient | null;
  readonly paymentBackendClient: PaymentBackendClient | null;
  readonly membershipBackendClient: MembershipBackendClient | null;
  readonly membershipAppClient: MembershipAppClient | null;
  readonly orderAppClient: OrderAppClient | null;
  readonly promotionBackendClient: PromotionBackendClient | null;
  readonly knowledgebaseBackendClient: KnowledgebaseBackendClient | null;
  readonly memoryBackendClient: MemoryBackendClient | null;
  readonly messagingClient: MessagingAppClient | null;
  readonly agentsBackendClient: AgentsBackendClient | null;
  readonly modelsBackendClient: ModelsBackendClient | null;
  readonly skillsBackendClient: SkillsBackendClient | null;
  readonly pluginsBackendClient: PluginsBackendClient | null;
  readonly mcpBackendClient: McpBackendClient | null;
  readonly promptsBackendClient: PromptsBackendClient | null;
  readonly appstoreBackendClient: AppstoreBackendClient | null;
  readonly logBackendClient: LogBackendClient | null;
  readonly cloudRouterBackendClient: CloudRouterBackendClient | null;
  readonly deployAppClient: DeployAppClient | null;
}

export interface EnterpriseAdminAuthComposition {
  readonly messagingClient: MessagingAppClient | null;
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition | null;
  readonly authController: SdkworkAuthController | null;
  readonly organizationReader: (organizationId: string) => Promise<unknown>;
}

export function createEnterpriseAdminAuthComposition(): EnterpriseAdminAuthComposition {
  const environment = readAppRuntimeEnvironment();
  const messages = getRuntimeMessages();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);
  const messagingClient = apiBaseUrl === null ? null : createMessagingAppClient(apiBaseUrl);
  const authRuntime = apiBaseUrl === null
    ? null
    : createAuthRuntime(apiBaseUrl, messagingClient, environment);
  const authController = authRuntime === null
    ? null
    : createSdkworkIamRuntimeAuthController({ getRuntime: () => authRuntime.runtime });
  const organizationReader = createEnterpriseAdminOrganizationReader(authController);

  return {
    runtime: {
      profile: environment.profile,
      environment: environment.environment,
      apiBaseUrl,
      components: [
        createRuntimeComponentStatus({
          id: 'iam',
          label: 'IAM',
          available: authRuntime !== null,
          configuredDetail: messages.iamConfigured,
          unconfiguredDetail: messages.iamUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'iam-backend',
          label: 'IAM Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.iamBackendConfigured,
          unconfiguredDetail: messages.iamBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'agents-backend',
          label: 'Agents Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.agentsBackendConfigured,
          unconfiguredDetail: messages.agentsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'models-backend',
          label: 'Models Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.modelsBackendConfigured,
          unconfiguredDetail: messages.modelsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'skills-backend',
          label: 'Skills Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.skillsBackendConfigured,
          unconfiguredDetail: messages.skillsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'plugins-backend',
          label: 'Plugins Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.pluginsBackendConfigured,
          unconfiguredDetail: messages.pluginsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'mcp-backend',
          label: 'MCP Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.mcpBackendConfigured,
          unconfiguredDetail: messages.mcpBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'prompts-backend',
          label: 'Prompts Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.promptsBackendConfigured,
          unconfiguredDetail: messages.promptsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'appstore-backend',
          label: 'App Store Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.appstoreBackendConfigured,
          unconfiguredDetail: messages.appstoreBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'log-backend',
          label: 'Request Log Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.logBackendConfigured,
          unconfiguredDetail: messages.logBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'messaging',
          label: 'Messaging',
          available: messagingClient !== null,
          configuredDetail: messages.messagingConfigured,
          unconfiguredDetail: messages.messagingUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'settings-backend',
          label: 'Settings Backend',
          available: backendApiBaseUrl !== null,
          configuredDetail: messages.settingsBackendConfigured,
          unconfiguredDetail: messages.settingsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'appbase',
          label: 'Appbase',
          available: true,
          configuredDetail: messages.appbaseConfigured,
          unconfiguredDetail: messages.appbaseUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'drive',
          label: 'Drive',
          available: apiBaseUrl !== null,
          configuredDetail: messages.driveConfigured,
          unconfiguredDetail: messages.driveUnconfigured,
        }),
      ],
    },
    messagingClient,
    authRuntime,
    authController,
    organizationReader,
  };
}

function getRuntimeMessages() {
  return getConsoleLocale() === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
}

function configureSdkLocale(client: { readonly http: object }): void {
  if (!('setLocaleProvider' in client.http) || typeof client.http.setLocaleProvider !== 'function') {
    throw new Error('The configured SDK does not support runtime locales.');
  }
  client.http.setLocaleProvider(getConsoleLocale);
}

function createMessagingAppClient(baseUrl: string): MessagingAppClient {
  const client = createMessagingClient({
    baseUrl,
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createAuthRuntime(
  baseUrl: string,
  messagingClient: MessagingAppClient | null,
  environment: ReturnType<typeof readAppRuntimeEnvironment>,
): SdkworkAppbasePcAuthRuntimeComposition {
  return createSdkworkAppbasePcAuthRuntime({
    app: {
      appId: 'sdkwork-enterprise-admin',
      deploymentMode: environment.profile === 'cloud' ? 'saas' : 'local',
      environment: toIamEnvironment(environment.environment),
      platform: 'pc',
    },
    baseUrls: { appbaseAppApiBaseUrl: baseUrl },
    tokenManager: sessionTokenManager,
    requiredLoginScope: ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE,
    localeProvider: getConsoleLocale,
    ...(messagingClient === null ? {} : { messagingClient }),
    sessionBridge: createEnterpriseAdminAuthSessionStore(),
    sessionAuth: true,
  });
}
