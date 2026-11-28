import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../generated/env_config.dart';
import '../providers/app_dependencies.dart';
import 'host_adapters.dart';

Future<AppDependencies> createAppDependencies() async {
  const Map<String, String> environment = <String, String>{
    'SDKWORK_API_BASE_URL': AppEnvConfig.applicationPublicHttpUrl,
    'SDKWORK_ACCESS_TOKEN': AppEnvConfig.accessToken,
    'SDKWORK_DEPLOYMENT_PROFILE': AppEnvConfig.deploymentProfile,
    'SDKWORK_ENVIRONMENT': AppEnvConfig.environment,
    'SDKWORK_PROFILE_ID': AppEnvConfig.profileId,
    'SDKWORK_RUNTIME_TARGET': AppEnvConfig.runtimeTarget,
  };
  final SdkworkRuntimeConfig config = SdkworkRuntimeConfig.fromEnvironment(
    environment: environment,
  );
  final iamClient = createIamAppClient(config);
  final driveClient = createDriveAppClient(config);
  final FlutterSecureUploadReferenceStore uploadReferences =
      FlutterSecureUploadReferenceStore(config);
  final IamDriveTokenSynchronizer tokens = createTokenSynchronizer(
    iamClient: iamClient,
    driveClient: driveClient,
    config: config,
  );
  final EnterpriseAdminSessionService session = EnterpriseAdminSessionService(
    iam: IamSessionAdapter(
      iamClient,
      restoreBootstrapCredentials: tokens.restoreIamBootstrap,
    ),
    storage: FlutterSecureSessionStorage(config),
    tokens: tokens,
    clearSensitiveState: uploadReferences.clear,
  );
  final SessionRecoveryCoordinator recovery = SessionRecoveryCoordinator(
    session,
  );
  return AppDependencies(
    componentRegistry: const EnterpriseAdminComponentRegistry.standard(),
    config: config,
    picker: const FlutterFilePickerAdapter(),
    session: session,
    uploader: DriveAttachmentUploader(driveClient, recovery: recovery),
    uploadReferences: uploadReferences,
  );
}
