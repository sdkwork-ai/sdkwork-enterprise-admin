import manifest from "../../agent.app.config.json";
import iamIntegration from "../../config/components/iam.json";
import uploadDeclaration from "../../specs/upload.declaration.json";
import {
  createWeixinCodeHost,
  createWeixinMediaHost,
  createWeixinNavigationHost,
  createWeixinSessionStorage,
  installWeixinFetchRuntime,
} from "@sdkwork/enterprise-admin-mp-host";
import {
  createDriveFilesPort,
  createMpSdkClients,
  createMpSessionService,
  ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_ROUTES,
  readMpRuntimeConfig,
  resolveMpRoutePagePath,
  type DriveFilesPort,
  type MpNavigationHost,
  type MpRuntimeConfig,
  type MpRuntimeEnvironment,
  type MpSessionService,
} from "@sdkwork/enterprise-admin-mp-core";
import {
  createDriveCapability,
  createDriveUploadPort,
} from "@sdkwork/enterprise-admin-mp-drive";
import { createMpPageFactory } from "@sdkwork/enterprise-admin-mp-shell";

export interface EnterpriseAdminMpRuntime {
  readonly config: MpRuntimeConfig;
  readonly createPage: ReturnType<typeof createMpPageFactory>;
  readonly driveFiles: DriveFilesPort;
  readonly navigation: MpNavigationHost;
  readonly routes: typeof ENTERPRISE_ADMIN_MP_ROUTES;
  readonly sessionService: MpSessionService;
}

export class MpCompositionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MpCompositionError";
  }
}

function resolveRequiredLoginScope(): "ORGANIZATION" {
  const scope: unknown = iamIntegration.config.requiredLoginScope;
  if (scope !== "ORGANIZATION") {
    throw new MpCompositionError("Enterprise Admin requires organization-only IAM login.");
  }
  return scope;
}

function resolveUploadAttribution() {
  if (uploadDeclaration.appId !== manifest.backend.appId) {
    throw new MpCompositionError("The Drive upload declaration does not match the application identity.");
  }
  const declaration = uploadDeclaration.declarations.find(
    (entry) => entry.uploadProfileCode === "attachment",
  );
  if (!declaration || declaration.appResourceIdKind !== "application") {
    throw new MpCompositionError("The mini program attachment upload declaration is missing or invalid.");
  }
  return {
    appResourceType: declaration.appResourceType,
    appResourceId: manifest.backend.appId,
    scene: declaration.scene,
    source: declaration.source,
  };
}

let runtime: EnterpriseAdminMpRuntime | undefined;

export function bootstrapEnterpriseAdminMpRuntime(
  environment: MpRuntimeEnvironment,
): EnterpriseAdminMpRuntime {
  if (runtime) {
    return runtime;
  }
  installWeixinFetchRuntime();
  const config = readMpRuntimeConfig(environment);
  const clients = createMpSdkClients(config);
  const navigation = createWeixinNavigationHost();
  const media = createWeixinMediaHost();
  const sessionService = createMpSessionService({
    applicationAccessToken: config.accessToken,
    client: clients.iam,
    codeHost: createWeixinCodeHost(),
    requiredLoginScope: resolveRequiredLoginScope(),
    storage: createWeixinSessionStorage(),
    tokenManager: clients.tokenManager,
  });
  const uploadPort = createDriveUploadPort(clients.drive, resolveUploadAttribution());
  const drive = createDriveCapability({ media, uploadPort });
  const driveFiles = createDriveFilesPort(clients.drive);
  runtime = {
    config,
    createPage: createMpPageFactory({ config, drive, driveFiles, navigation, sessionService }),
    driveFiles,
    navigation,
    routes: ENTERPRISE_ADMIN_MP_ROUTES,
    sessionService,
  };
  return runtime;
}

export function getEnterpriseAdminMpRuntime(): EnterpriseAdminMpRuntime {
  if (!runtime) {
    throw new Error("Enterprise admin mini program runtime has not been bootstrapped.");
  }
  return runtime;
}

export function resolveEnterpriseAdminMpLaunchPagePath(authenticated: boolean): string {
  return authenticated ? ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH : ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH;
}

export function resolveEnterpriseAdminMpRoutePagePath(routeId: string): string {
  return resolveMpRoutePagePath(routeId);
}

export { ENTERPRISE_ADMIN_MP_ROUTES };
