import 'package:drive_uploader_composed/drive_uploader_composed.dart';
import 'package:sdkwork_iam_app_sdk/sdkwork_iam_app_sdk.dart' as iam;

import '../config/runtime_config.dart';
import '../session/token_synchronizer.dart';

/// Constructs the generated IAM app client with public bootstrap context only.
iam.SdkworkAppClient createIamAppClient(SdkworkRuntimeConfig config) {
  return iam.SdkworkAppClient.withBaseUrl(
    baseUrl: config.apiBaseUrl,
    accessToken: config.bootstrapAccessToken,
  );
}

/// Constructs the composed Drive client; Uploader remains the upload authority.
DriveAppClient createDriveAppClient(SdkworkRuntimeConfig config) {
  return DriveAppClient.withBaseUrl(
    baseUrl: config.apiBaseUrl,
    accessToken: config.bootstrapAccessToken,
  );
}

/// Creates the one synchronizer used by the application session service.
IamDriveTokenSynchronizer createTokenSynchronizer({
  required iam.SdkworkAppClient iamClient,
  required DriveAppClient driveClient,
  required SdkworkRuntimeConfig config,
}) => IamDriveTokenSynchronizer(
  iamClient: iamClient,
  driveClient: driveClient,
  config: config,
);
