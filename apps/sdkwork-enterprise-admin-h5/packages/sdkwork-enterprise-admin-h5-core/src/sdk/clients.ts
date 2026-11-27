import { createDriveAppClient, type SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import { createClient as createIamClient, type SdkworkAppClient } from '@sdkwork/iam-app-sdk';
import {
  initializeCredentialEntryTokenManager,
  readBootstrapAccessTokenFromProcessEnv,
  wrapCredentialEntryClient,
} from '@sdkwork/iam-credential-entry';
import { createTokenManager, type AuthTokenManager } from '@sdkwork/sdk-common';

import type { H5RuntimeConfig } from '../config.js';

export interface H5SdkClients {
  readonly iam: SdkworkAppClient;
  readonly drive: SdkworkDriveAppClient;
  readonly tokenManager: AuthTokenManager;
  readonly bootstrapAccessToken: string | undefined;
}

export function createH5SdkClients(config: H5RuntimeConfig): H5SdkClients {
  const bootstrapAccessToken = readBootstrapAccessTokenFromProcessEnv();
  const tokenManager = createTokenManager();
  initializeCredentialEntryTokenManager(tokenManager, () => bootstrapAccessToken);

  const sharedConfig = {
    baseUrl: config.apiBaseUrl,
    tokenManager,
  };
  const iam = wrapCredentialEntryClient(createIamClient(sharedConfig), {
    tokenManager,
    readBootstrapToken: () => bootstrapAccessToken,
  });
  const drive = createDriveAppClient(sharedConfig);

  return { iam, drive, tokenManager, bootstrapAccessToken };
}
