import {
  createDriveAppClient,
  type SdkworkDriveAppClient,
} from "@sdkwork/drive-app-sdk";
import { createClient as createIamClient, type SdkworkAppClient } from "@sdkwork/iam-app-sdk";
import { createTokenManager, type AuthTokenManager } from "@sdkwork/sdk-common";
import type { MpRuntimeConfig } from "../config";

export interface MpSdkClients {
  readonly drive: SdkworkDriveAppClient;
  readonly iam: SdkworkAppClient;
  readonly tokenManager: AuthTokenManager;
}

export function createMpSdkClients(config: MpRuntimeConfig): MpSdkClients {
  const tokenManager = createTokenManager({ accessToken: config.accessToken });
  const sharedConfig = {
    baseUrl: config.apiBaseUrl,
    tokenManager,
  };
  return {
    drive: createDriveAppClient(sharedConfig),
    iam: createIamClient(sharedConfig),
    tokenManager,
  };
}
