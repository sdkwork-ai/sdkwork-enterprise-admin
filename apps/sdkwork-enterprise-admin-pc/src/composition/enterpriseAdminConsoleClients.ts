import type {
  SdkworkAppbasePcAuthRuntimeComposition,
  SdkworkSdkClientWithHttp,
} from '@sdkwork/auth-runtime-pc-react';
import type { SdkworkAppClient as MessagingAppClient } from '@sdkwork/messaging-app-sdk';
import { getConsoleLocale, normalizeOptionalText } from '@sdkwork/enterprise-admin-pc-core';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import { readAppRuntimeEnvironment } from '../appbase/runtime';
import type { EnterpriseAdminAuthClients } from './enterpriseAdminAuth.js';

export async function createEnterpriseAdminConsoleClients(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  messagingClient: MessagingAppClient | null,
): Promise<EnterpriseAdminAuthClients> {
  const environment = readAppRuntimeEnvironment();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);
  const [driveSdk, backendSdk, iamSdk, agentsSdk] = await Promise.all([
    apiBaseUrl === null ? null : import('@sdkwork/drive-app-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/enterprise-admin-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/iam-backend-sdk'),
    backendApiBaseUrl === null ? null : import('@sdkwork/agents-backend-sdk'),
  ]);

  const driveClient = apiBaseUrl === null || driveSdk === null
    ? null
    : attachClient(authRuntime, driveSdk.createDriveAppClient({
        baseUrl: apiBaseUrl,
        tokenManager: sessionTokenManager,
      }));
  const backendClient = backendApiBaseUrl === null || backendSdk === null
    ? null
    : attachClient(authRuntime, backendSdk.createClient({
        baseUrl: backendApiBaseUrl,
        authMode: 'dual-token',
        tokenManager: sessionTokenManager,
      }));
  const iamBackendClient = backendApiBaseUrl === null || iamSdk === null
    ? null
    : attachClient(authRuntime, iamSdk.createClient({
        baseUrl: backendApiBaseUrl,
        authMode: 'dual-token',
        tokenManager: sessionTokenManager,
      }));
  const agentsBackendClient = backendApiBaseUrl === null || agentsSdk === null
    ? null
    : attachClient(authRuntime, agentsSdk.createClient({
        baseUrl: backendApiBaseUrl,
        authMode: 'dual-token',
        tokenManager: sessionTokenManager,
      }));

  return {
    driveClient,
    backendClient,
    iamBackendClient,
    messagingClient,
    agentsBackendClient,
  };
}

function attachClient<TClient extends SdkworkSdkClientWithHttp>(
  authRuntime: SdkworkAppbasePcAuthRuntimeComposition,
  client: TClient,
): TClient {
  const http = client.http;
  if (!http || !('setLocaleProvider' in http) || typeof http.setLocaleProvider !== 'function') {
    throw new Error('The configured SDK does not support runtime locales.');
  }
  http.setLocaleProvider(getConsoleLocale);
  return authRuntime.attachSdkClient(client);
}
