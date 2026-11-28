import 'package:drive_uploader_composed/drive_uploader_composed.dart';
import 'package:sdkwork_iam_app_sdk/sdkwork_iam_app_sdk.dart' as iam;

import '../config/runtime_config.dart';
import 'session_credentials.dart';

/// Session-token boundary used by the application session service.
abstract interface class SessionTokenSynchronizer {
  void installSession(SessionCredentials session);
  void clearSession();
}

/// Keeps the independent generated IAM and Drive clients token-aligned.
///
/// The Flutter SDKs do not expose a shared TokenManager. Empty strings are
/// intentional: both generated clients use them to remove credential headers.
class IamDriveTokenSynchronizer implements SessionTokenSynchronizer {
  const IamDriveTokenSynchronizer({
    required iam.SdkworkAppClient iamClient,
    required DriveAppClient driveClient,
    required SdkworkRuntimeConfig config,
  }) : _iamClient = iamClient,
       _driveClient = driveClient,
       _config = config;

  final iam.SdkworkAppClient _iamClient;
  final DriveAppClient _driveClient;
  final SdkworkRuntimeConfig _config;

  /// Installs a validated session in both generated clients.
  @override
  void installSession(SessionCredentials session) {
    _iamClient.setAuthToken(session.authToken);
    _iamClient.setAccessToken(session.accessToken);
    _driveClient.updateTokens(
      authToken: session.authToken,
      accessToken: session.accessToken,
    );
  }

  /// Restores IAM credential-entry context without exposing continuation values.
  void restoreIamBootstrap() {
    _iamClient.setAuthToken('');
    _iamClient.setAccessToken(_config.bootstrapAccessToken);
  }

  /// Removes private credentials and restores public bootstrap context in both
  /// independent clients.
  @override
  void clearSession() {
    restoreIamBootstrap();
    _driveClient.updateTokens(
      authToken: '',
      accessToken: _config.bootstrapAccessToken,
    );
  }
}
