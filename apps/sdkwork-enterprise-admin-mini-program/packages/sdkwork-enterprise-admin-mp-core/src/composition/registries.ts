import type { SdkworkDriveAppClient } from "@sdkwork/drive-app-sdk";
import type { SdkworkAppClient } from "@sdkwork/iam-app-sdk";
import type { AuthTokenManager } from "@sdkwork/sdk-common";
import type { MpSdkClients } from "../sdk";

export interface MpSdkRegistry {
  get(name: "drive" | "iam"): SdkworkDriveAppClient | SdkworkAppClient;
}

export function createMpSdkRegistry(clients: MpSdkClients): MpSdkRegistry {
  const registry: Record<string, SdkworkDriveAppClient | SdkworkAppClient> = {
    drive: clients.drive,
    iam: clients.iam,
  };
  return {
    get(name) {
      const client = registry[name];
      if (!client) {
        throw new Error(`Unknown mini program SDK: ${name}`);
      }
      return client;
    },
  };
}

export function createMpComposition(clients: MpSdkClients) {
  return {
    clients,
    sdkRegistry: createMpSdkRegistry(clients),
    tokenManager: clients.tokenManager satisfies AuthTokenManager,
  };
}
