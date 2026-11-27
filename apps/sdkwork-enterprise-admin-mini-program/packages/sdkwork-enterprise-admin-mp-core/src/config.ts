import { trim } from "@sdkwork/utils";

export interface MpRuntimeEnvironment {
  readonly SDKWORK_ACCESS_TOKEN: string;
  readonly SDKWORK_API_BASE_URL: string;
  readonly SDKWORK_DEPLOYMENT_PROFILE: string;
  readonly SDKWORK_ENVIRONMENT: string;
  readonly SDKWORK_PROFILE_ID: string;
  readonly SDKWORK_RUNTIME_TARGET: string;
}

export interface MpRuntimeConfig {
  readonly accessToken: string;
  readonly apiBaseUrl: string;
  readonly deploymentProfile: string;
  readonly environment: string;
  readonly profileId: string;
}

export function readMpRuntimeConfig(environment: MpRuntimeEnvironment): MpRuntimeConfig {
  const apiBaseUrl = trim(environment.SDKWORK_API_BASE_URL).replace(/\/+$/u, "");
  const accessToken = trim(environment.SDKWORK_ACCESS_TOKEN);
  const profileId = trim(environment.SDKWORK_PROFILE_ID);
  if (!apiBaseUrl) {
    throw new Error("SDKWork Enterprise Admin mini program requires SDKWORK_API_BASE_URL.");
  }
  if (!accessToken) {
    throw new Error("SDKWork Enterprise Admin mini program requires SDKWORK_ACCESS_TOKEN.");
  }
  if (environment.SDKWORK_RUNTIME_TARGET !== "mini-program") {
    throw new Error("SDKWork Enterprise Admin mini program profile has an invalid runtime target.");
  }
  return {
    accessToken,
    apiBaseUrl,
    deploymentProfile: trim(environment.SDKWORK_DEPLOYMENT_PROFILE),
    environment: trim(environment.SDKWORK_ENVIRONMENT),
    profileId,
  };
}
