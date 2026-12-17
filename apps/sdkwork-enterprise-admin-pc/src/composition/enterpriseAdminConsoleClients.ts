import type {
  SdkworkAppbasePcAuthRuntimeComposition,
  SdkworkSdkClientWithHttp,
} from '@sdkwork/auth-runtime-pc-react';
import type { SdkworkAppClient as SettingsAppClient } from '@sdkwork/settings-app-sdk';
import type { SdkworkAppClient as MessagingAppClient } from '@sdkwork/messaging-app-sdk';
import type { SdkworkAppClient as MembershipAppClient } from '@sdkwork/membership-app-sdk';
import type { SdkworkAppClient as OrderAppClient } from '@sdkwork/order-app-sdk';
import { getConsoleLocale, normalizeOptionalText } from '@sdkwork/enterprise-admin-pc-core';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import { readAppRuntimeEnvironment } from '../appbase/runtime';
import type { EnterpriseAdminAuthClients } from './enterpriseAdminAuth.js';

const DUAL_TOKEN_CLIENT_CONFIG = {
  authMode: 'dual-token',
  tokenManager: sessionTokenManager,
} as const;

export async function createEnterpriseAdminConsoleClients(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  messagingClient: MessagingAppClient | null,
): Promise<EnterpriseAdminAuthClients> {
  const environment = readAppRuntimeEnvironment();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);
  const [driveSdk, settingsAppSdk, settingsSdk, iamSdk, agentsSdk, modelsSdk, skillsSdk, pluginsSdk, mcpSdk, promptsSdk, appstoreSdk, logSdk, cloudRouterSdk, orderSdk, paymentSdk, membershipSdk, promotionSdk, knowledgebaseSdk, memorySdk, deployAppSdk, membershipAppSdk, orderAppSdk] = await Promise.all([
    apiBaseUrl === null ? null : import('@sdkwork/drive-app-sdk'),
    apiBaseUrl === null ? null : import('@sdkwork/settings-app-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/settings-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/iam-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/agents-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/models-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/skills-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/plugins-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/mcp-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/prompts-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/appstore-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/log-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/cloudrouter-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/order-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/payment-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/membership-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/promotion-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/knowledgebase-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/memory-backend-sdk'),
    apiBaseUrl === null ? null : import('@sdkwork/deployments-app-sdk'),
    apiBaseUrl === null ? null : import('@sdkwork/membership-app-sdk'),
    apiBaseUrl === null ? null : import('@sdkwork/order-app-sdk'),
  ]);

  const driveClient = apiBaseUrl === null || driveSdk === null
    ? null
    : attachClient(authRuntime, driveSdk.createDriveAppClient({
        baseUrl: apiBaseUrl,
        tokenManager: sessionTokenManager,
      }));
  const settingsAppClient: SettingsAppClient | null = apiBaseUrl === null || settingsAppSdk === null
    ? null
    : attachClient(authRuntime, settingsAppSdk.createClient({
        baseUrl: apiBaseUrl,
        authMode: 'dual-token',
        tokenManager: sessionTokenManager,
      }));
  const settingsClient = backendApiBaseUrl === null || settingsSdk === null
    ? null
    : attachClient(authRuntime, settingsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const iamBackendClient = backendApiBaseUrl === null || iamSdk === null
    ? null
    : attachClient(authRuntime, iamSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const agentsBackendClient = backendApiBaseUrl === null || agentsSdk === null
    ? null
    : attachClient(authRuntime, agentsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const modelsBackendClient = backendApiBaseUrl === null || modelsSdk === null
    ? null
    : attachBackendClient(authRuntime, modelsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const skillsBackendClient = backendApiBaseUrl === null || skillsSdk === null
    ? null
    : attachBackendClient(authRuntime, skillsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const pluginsBackendClient = backendApiBaseUrl === null || pluginsSdk === null
    ? null
    : attachBackendClient(authRuntime, pluginsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const mcpBackendClient = backendApiBaseUrl === null || mcpSdk === null
    ? null
    : attachBackendClient(authRuntime, mcpSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const promptsBackendClient = backendApiBaseUrl === null || promptsSdk === null
    ? null
    : attachBackendClient(authRuntime, promptsSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const appstoreBackendClient = backendApiBaseUrl === null || appstoreSdk === null
    ? null
    : attachBackendClient(authRuntime, appstoreSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const logBackendClient = backendApiBaseUrl === null || logSdk === null
    ? null
    : attachBackendClient(authRuntime, logSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const cloudRouterBackendClient = backendApiBaseUrl === null || cloudRouterSdk === null
    ? null
    : attachBackendClient(authRuntime, cloudRouterSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));

  const orderBackendClient = backendApiBaseUrl === null || orderSdk === null
    ? null
    : attachClient(authRuntime, orderSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const paymentBackendClient = backendApiBaseUrl === null || paymentSdk === null
    ? null
    : attachClient(authRuntime, paymentSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const membershipBackendClient = backendApiBaseUrl === null || membershipSdk === null
    ? null
    : attachBackendClient(authRuntime, membershipSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const promotionBackendClient = backendApiBaseUrl === null || promotionSdk === null
    ? null
    : attachBackendClient(authRuntime, promotionSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const knowledgebaseBackendClient = backendApiBaseUrl === null || knowledgebaseSdk === null
    ? null
    : attachBackendClient(authRuntime, knowledgebaseSdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const memoryBackendClient = backendApiBaseUrl === null || memorySdk === null
    ? null
    : attachBackendClient(authRuntime, memorySdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const deployAppClient = apiBaseUrl === null || deployAppSdk === null
    ? null
    : attachClient(authRuntime, deployAppSdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const membershipAppClient: MembershipAppClient | null = apiBaseUrl === null || membershipAppSdk === null
    ? null
    : attachClient(authRuntime, membershipAppSdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
  const orderAppClient: OrderAppClient | null = apiBaseUrl === null || orderAppSdk === null
    ? null
    : attachClient(authRuntime, orderAppSdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));

  return {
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
    messagingClient,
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
  };
}

interface LocaleCapableHttp {
  setLocaleProvider(provider: () => string): void;
}

function hasLocaleProvider(http: object): http is LocaleCapableHttp {
  return 'setLocaleProvider' in http && typeof Reflect.get(http, 'setLocaleProvider') === 'function';
}

function attachClient<TClient extends SdkworkSdkClientWithHttp>(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  client: TClient,
): TClient {
  const http = client.http;
  if (!http || !hasLocaleProvider(http)) {
    throw new Error('The configured SDK does not support runtime locales.');
  }
  http.setLocaleProvider(getConsoleLocale);
  return authRuntime.attachSdkClient(client);
}

/**
 * Older generated backend SDK packages do not expose a runtime locale provider.
 * They still participate in the shared session auth boundary; the backend
 * applies its default locale. Regenerating those families with the current
 * generator restores the locale provider and this fallback can be removed.
 */
function attachBackendClient<TClient extends SdkworkSdkClientWithHttp>(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  client: TClient,
): TClient {
  const http = client.http;
  if (http && hasLocaleProvider(http)) http.setLocaleProvider(getConsoleLocale);
  return authRuntime.attachSdkClient(client);
}
