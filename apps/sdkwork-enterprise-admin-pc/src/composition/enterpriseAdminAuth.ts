import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import { createClient as createEnterpriseAdminBackendClient, type SdkworkBackendClient } from '@sdkwork/enterprise-admin-backend-sdk';
import { createClient as createAgentsBackendClient, type SdkworkBackendClient as AgentsBackendClient } from '@sdkwork/agents-backend-sdk';
import { createSdkworkIamRuntimeAuthController, type SdkworkAuthController } from '@sdkwork/auth-pc-react';
import { createDriveAppClient, type SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import { createClient as createIamBackendClient, type SdkworkBackendClient as IamBackendClient } from '@sdkwork/iam-backend-sdk';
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
import { createEnterpriseAdminAuthSessionStore } from './authSession';

export interface EnterpriseAdminAuthClients {
  readonly driveClient: SdkworkDriveAppClient | null;
  readonly backendClient: SdkworkBackendClient | null;
  readonly iamBackendClient: IamBackendClient | null;
  readonly agentsBackendClient: AgentsBackendClient | null;
}

export interface EnterpriseAdminAuthComposition extends EnterpriseAdminAuthClients {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition | null;
  readonly authController: SdkworkAuthController | null;
}

export function createEnterpriseAdminAuthComposition(): EnterpriseAdminAuthComposition {
  const environment = readAppRuntimeEnvironment();
  const messages = getRuntimeMessages();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);
  const driveClient = apiBaseUrl === null ? null : createDriveClient(apiBaseUrl);
  const backendClient = backendApiBaseUrl === null ? null : createBackendClient(backendApiBaseUrl);
  const iamBackendClient = backendApiBaseUrl === null ? null : createIamClient(backendApiBaseUrl);
  const agentsBackendClient = backendApiBaseUrl === null ? null : createAgentsClient(backendApiBaseUrl);
  const authRuntime = apiBaseUrl === null
    ? null
    : createAuthRuntime(apiBaseUrl, driveClient, backendClient, iamBackendClient, agentsBackendClient, environment);
  const authController = authRuntime === null
    ? null
    : createSdkworkIamRuntimeAuthController({ getRuntime: () => authRuntime.runtime });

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
          available: iamBackendClient !== null,
          configuredDetail: messages.iamBackendConfigured,
          unconfiguredDetail: messages.iamBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'agents-backend',
          label: 'Agents Backend',
          available: agentsBackendClient !== null,
          configuredDetail: messages.agentsBackendConfigured,
          unconfiguredDetail: messages.agentsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'enterprise-backend',
          label: 'Enterprise Backend',
          available: backendClient !== null,
          configuredDetail: messages.enterpriseBackendConfigured,
          unconfiguredDetail: messages.enterpriseBackendUnconfigured,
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
          available: driveClient !== null,
          configuredDetail: messages.driveConfigured,
          unconfiguredDetail: messages.driveUnconfigured,
        }),
      ],
    },
    driveClient,
    backendClient,
    iamBackendClient,
    agentsBackendClient,
    authRuntime,
    authController,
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

function createBackendClient(baseUrl: string): SdkworkBackendClient {
  const client = createEnterpriseAdminBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createIamClient(baseUrl: string): IamBackendClient {
  const client = createIamBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createAgentsClient(baseUrl: string): AgentsBackendClient {
  const client = createAgentsBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createDriveClient(baseUrl: string): SdkworkDriveAppClient {
  const client = createDriveAppClient({
    baseUrl,
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createAuthRuntime(
  baseUrl: string,
  driveClient: SdkworkDriveAppClient | null,
  backendClient: SdkworkBackendClient | null,
  iamBackendClient: IamBackendClient | null,
  agentsBackendClient: AgentsBackendClient | null,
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
    localeProvider: getConsoleLocale,
    sessionBridge: createEnterpriseAdminAuthSessionStore(),
    sdkClients: [driveClient, backendClient, iamBackendClient, agentsBackendClient].filter(
      (client): client is SdkworkDriveAppClient | SdkworkBackendClient | IamBackendClient | AgentsBackendClient => client !== null,
    ),
    sessionAuth: true,
  });
}
