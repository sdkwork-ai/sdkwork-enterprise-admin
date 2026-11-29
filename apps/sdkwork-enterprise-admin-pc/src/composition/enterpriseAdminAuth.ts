import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import type { SdkworkBackendClient as SettingsBackendClient } from '@sdkwork/settings-backend-sdk';
import type { SdkworkBackendClient as AgentsBackendClient } from '@sdkwork/agents-backend-sdk';
import { createSdkworkIamRuntimeAuthController, type SdkworkAuthController } from '@sdkwork/auth-pc-react';
import type { SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import type { SdkworkBackendClient as IamBackendClient } from '@sdkwork/iam-backend-sdk';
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
import { createEnterpriseAdminAuthSessionStore, ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE } from './authSession';

export interface EnterpriseAdminAuthClients {
  readonly driveClient: SdkworkDriveAppClient | null;
  readonly settingsClient: SettingsBackendClient | null;
  readonly iamBackendClient: IamBackendClient | null;
  readonly messagingClient: MessagingAppClient | null;
  readonly agentsBackendClient: AgentsBackendClient | null;
}

export interface EnterpriseAdminAuthComposition {
  readonly messagingClient: MessagingAppClient | null;
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition | null;
  readonly authController: SdkworkAuthController | null;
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
