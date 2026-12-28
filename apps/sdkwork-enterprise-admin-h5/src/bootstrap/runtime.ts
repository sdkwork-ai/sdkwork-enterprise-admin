import manifest from '../../agent.app.config.json';
import uploadDeclaration from '../../specs/upload.declaration.json';
import {
  createBrowserH5SessionStorage,
  createDriveFilesPort,
  createDriveUploadPort,
  createH5SdkClients,
  createH5SessionService,
  ENTERPRISE_ADMIN_H5_ROUTES,
  readH5RuntimeConfig,
  type DriveFilesPort,
  type DriveUploadPort,
  type H5RuntimeConfig,
  type H5SdkClients,
  type H5SessionService,
} from '@sdkwork/enterprise-admin-h5-core';

export interface EnterpriseAdminH5DriveRuntime {
  readonly filesPort: DriveFilesPort;
  readonly uploadPort: DriveUploadPort;
}

export interface EnterpriseAdminH5Runtime {
  readonly config: H5RuntimeConfig;
  readonly clients: H5SdkClients;
  readonly sessionService: H5SessionService;
  readonly routes: typeof ENTERPRISE_ADMIN_H5_ROUTES;
  /** Lazily composes the Drive feature runtime when the Drive route opens. */
  ensureDriveRuntime(): Promise<EnterpriseAdminH5DriveRuntime>;
}

export class H5CompositionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'H5CompositionError';
  }
}

function resolveUploadAttribution() {
  if (uploadDeclaration.appId !== manifest.backend.appId) {
    throw new H5CompositionError('The Drive upload declaration does not match the application identity.');
  }
  const declaration = uploadDeclaration.declarations.find(
    (entry) => entry.uploadProfileCode === 'attachment',
  );
  if (!declaration || declaration.appResourceIdKind !== 'application') {
    throw new H5CompositionError('The H5 attachment upload declaration is missing or invalid.');
  }
  return {
    appResourceType: declaration.appResourceType,
    appResourceId: manifest.backend.appId,
    scene: declaration.scene,
    source: declaration.source,
  };
}

export async function createEnterpriseAdminH5Runtime(): Promise<EnterpriseAdminH5Runtime> {
  const config = readH5RuntimeConfig(import.meta.env);
  const clients = createH5SdkClients(config);
  const sessionService = createH5SessionService({
    client: clients.iam,
    tokenManager: clients.tokenManager,
    storage: createBrowserH5SessionStorage(),
    bootstrapAccessToken: clients.bootstrapAccessToken,
  });
  await sessionService.restore();

  let driveRuntimePromise: Promise<EnterpriseAdminH5DriveRuntime> | null = null;
  const ensureDriveRuntime = (): Promise<EnterpriseAdminH5DriveRuntime> => {
    if (driveRuntimePromise === null) {
      driveRuntimePromise = clients.ensureDriveClient()
        .then((drive) => ({
          filesPort: createDriveFilesPort(drive),
          uploadPort: createDriveUploadPort(drive, resolveUploadAttribution()),
        }))
        .catch((error: unknown) => {
          driveRuntimePromise = null;
          throw error;
        });
    }
    return driveRuntimePromise;
  };

  return {
    config,
    clients,
    sessionService,
    routes: ENTERPRISE_ADMIN_H5_ROUTES,
    ensureDriveRuntime,
  };
}
