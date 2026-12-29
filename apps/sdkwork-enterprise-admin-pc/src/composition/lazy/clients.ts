import type {
  SdkworkAppbasePcAuthRuntimeComposition,
  SdkworkSdkClientWithHttp,
} from '@sdkwork/auth-runtime-pc-react';
import { getConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import { readAppRuntimeEnvironment } from '../../appbase/runtime.js';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type ResolvedClient<K extends keyof EnterpriseAdminAuthClients> = NonNullable<EnterpriseAdminAuthClients[K]>;

/**
 * On-demand generated-SDK client loader for the authenticated console.
 *
 * Every getter dynamically imports only the owning SDK package the first time
 * the active route (or a route-triggered helper) needs it. Nothing here is
 * evaluated eagerly during console boot, so opening one admin page no longer
 * downloads and constructs the generated SDK graph of every other page.
 */
export interface LazyConsoleClients {
  drive(): Promise<ResolvedClient<'driveClient'> | null>;
  settingsApp(): Promise<ResolvedClient<'settingsAppClient'> | null>;
  settings(): Promise<ResolvedClient<'settingsClient'> | null>;
  iam(): Promise<ResolvedClient<'iamBackendClient'> | null>;
  agents(): Promise<ResolvedClient<'agentsBackendClient'> | null>;
  models(): Promise<ResolvedClient<'modelsBackendClient'> | null>;
  skills(): Promise<ResolvedClient<'skillsBackendClient'> | null>;
  plugins(): Promise<ResolvedClient<'pluginsBackendClient'> | null>;
  mcp(): Promise<ResolvedClient<'mcpBackendClient'> | null>;
  prompts(): Promise<ResolvedClient<'promptsBackendClient'> | null>;
  appstore(): Promise<ResolvedClient<'appstoreBackendClient'> | null>;
  log(): Promise<ResolvedClient<'logBackendClient'> | null>;
  cloudRouter(): Promise<ResolvedClient<'cloudRouterBackendClient'> | null>;
  order(): Promise<ResolvedClient<'orderBackendClient'> | null>;
  payment(): Promise<ResolvedClient<'paymentBackendClient'> | null>;
  membership(): Promise<ResolvedClient<'membershipBackendClient'> | null>;
  promotion(): Promise<ResolvedClient<'promotionBackendClient'> | null>;
  knowledgebase(): Promise<ResolvedClient<'knowledgebaseBackendClient'> | null>;
  memory(): Promise<ResolvedClient<'memoryBackendClient'> | null>;
  deployApp(): Promise<ResolvedClient<'deployAppClient'> | null>;
  membershipApp(): Promise<ResolvedClient<'membershipAppClient'> | null>;
  orderApp(): Promise<ResolvedClient<'orderAppClient'> | null>;
}

const DUAL_TOKEN_CLIENT_CONFIG = {
  authMode: 'dual-token',
  tokenManager: sessionTokenManager,
} as const;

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

export function createLazyConsoleClients(authRuntime: SdkworkAppbasePcAuthRuntimeComposition): LazyConsoleClients {
  const environment = readAppRuntimeEnvironment();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);

  return {
    drive: memoizeAsync(async () => {
      if (apiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/drive-app-sdk');
      return attachClient(authRuntime, sdk.createDriveAppClient({ baseUrl: apiBaseUrl, tokenManager: sessionTokenManager }));
    }),
    settingsApp: memoizeAsync(async () => {
      if (apiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/settings-app-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    settings: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/settings-backend-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    iam: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/iam-backend-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    agents: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/agents-backend-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    models: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/models-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    skills: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/skills-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    plugins: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/plugins-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    mcp: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/mcp-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    prompts: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/prompts-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    appstore: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/appstore-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    log: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/log-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    cloudRouter: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/cloudrouter-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    order: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/order-backend-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    payment: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/payment-backend-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    membership: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/membership-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    promotion: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/promotion-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    knowledgebase: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/knowledgebase-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    memory: memoizeAsync(async () => {
      if (backendApiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/memory-backend-sdk');
      return attachBackendClient(authRuntime, sdk.createClient({ baseUrl: backendApiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    deployApp: memoizeAsync(async () => {
      if (apiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/deployments-app-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    membershipApp: memoizeAsync(async () => {
      if (apiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/membership-app-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
    orderApp: memoizeAsync(async () => {
      if (apiBaseUrl === null) return null;
      const sdk = await import('@sdkwork/order-app-sdk');
      return attachClient(authRuntime, sdk.createClient({ baseUrl: apiBaseUrl, ...DUAL_TOKEN_CLIENT_CONFIG }));
    }),
  };
}

function normalizeOptionalText(value: string | null): string | null {
  const normalized = value?.trim();
  return normalized === undefined || normalized.length === 0 ? null : normalized;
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
 * applies its default locale.
 */
function attachBackendClient<TClient extends SdkworkSdkClientWithHttp>(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  client: TClient,
): TClient {
  const http = client.http;
  if (http && hasLocaleProvider(http)) http.setLocaleProvider(getConsoleLocale);
  return authRuntime.attachSdkClient(client);
}
