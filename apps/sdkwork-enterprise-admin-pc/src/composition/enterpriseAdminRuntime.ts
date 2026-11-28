import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import { createDriveAppClient, type SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import {
  createRuntimeComponentStatus,
  normalizeOptionalText,
  type DriveUploadPort,
  type ConsolePort,
  type EnterpriseAdminRuntimeStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUploadPort, createLocalConsoleService } from '@sdkwork/enterprise-admin-pc-shell';
import { readAppRuntimeEnvironment } from '../appbase/runtime';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';

export interface EnterpriseAdminComposition {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition | null;
  readonly consolePort: ConsolePort;
}

export function createEnterpriseAdminComposition(): EnterpriseAdminComposition {
  const environment = readAppRuntimeEnvironment();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const driveClient = apiBaseUrl === null ? null : createDriveClient(apiBaseUrl);
  const authRuntime = apiBaseUrl === null ? null : createAuthRuntime(apiBaseUrl, driveClient, environment);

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
          configuredDetail: 'Canonical IAM runtime composed with the shared token manager',
          unconfiguredDetail: 'Set VITE_SDKWORK_API_BASE_URL to start the IAM runtime',
        }),
        createRuntimeComponentStatus({
          id: 'appbase',
          label: 'Appbase',
          available: true,
          configuredDetail: 'Appbase error boundary is mounted at the application root',
          unconfiguredDetail: 'Appbase error boundary is unavailable',
        }),
        createRuntimeComponentStatus({
          id: 'drive',
          label: 'Drive',
          available: driveClient !== null,
          configuredDetail: 'Drive app SDK uploader is ready',
          unconfiguredDetail: 'Set VITE_SDKWORK_API_BASE_URL to enable Drive uploads',
        }),
      ],
    },
    uploadPort: driveClient === null ? null : createDriveUploadPort(driveClient),
    authRuntime,
    consolePort: createLocalConsoleService(),
  };
}

function createDriveClient(baseUrl: string): SdkworkDriveAppClient {
  return createDriveAppClient({
    baseUrl,
    tokenManager: sessionTokenManager,
  });
}

function createAuthRuntime(
  baseUrl: string,
  driveClient: SdkworkDriveAppClient | null,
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
    localeProvider: () => navigator.language,
    sdkClients: driveClient === null ? [] : [driveClient],
    sessionAuth: true,
  });
}

function toIamEnvironment(environment: string): 'dev' | 'test' | 'prod' {
  if (environment === 'prod' || environment === 'production') return 'prod';
  if (environment === 'test') return 'test';
  return 'dev';
}
