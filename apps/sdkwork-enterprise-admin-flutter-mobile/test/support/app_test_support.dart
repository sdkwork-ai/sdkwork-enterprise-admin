import 'dart:async';
import 'dart:convert';

import 'package:sdkwork_enterprise_admin_flutter_mobile/providers/app_dependencies.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

/// Builds a real [SdkworkRuntimeConfig] from a syntactically valid public
/// application token so composition tests never read generated env output.
SdkworkRuntimeConfig createTestRuntimeConfig({
  String profile = 'standalone',
  String environment = 'development',
  String runtimeTarget = 'flutter-android',
}) {
  return SdkworkRuntimeConfig.fromEnvironment(
    environment: <String, String>{
      'SDKWORK_API_BASE_URL': 'https://api.example.test',
      'SDKWORK_ACCESS_TOKEN': _publicToken(
        profile: profile,
        environment: environment,
        runtimeTarget: runtimeTarget,
      ),
      'SDKWORK_DEPLOYMENT_PROFILE': profile,
      'SDKWORK_ENVIRONMENT': environment,
      'SDKWORK_PROFILE_ID': '$profile.$environment',
      'SDKWORK_RUNTIME_TARGET': runtimeTarget,
    },
  );
}

/// Builds a coherent organization-scoped session for fake IAM ports.
SessionCredentials createTestSession({
  String organizationId = 'organization-1',
  String? organizationName = 'Operations',
  DateTime? sessionExpiresAt,
  String? userDisplayName = 'Ada Lovelace',
  String userId = 'user-1',
  String tenantId = 'tenant-1',
}) {
  return SessionCredentials.normalized(
    accessToken: _sessionToken(
      organizationId: organizationId,
      sessionId: 'session-1',
      tenantId: tenantId,
      userId: userId,
    ),
    authToken: _sessionToken(
      organizationId: organizationId,
      sessionId: 'session-1',
      tenantId: tenantId,
      userId: userId,
    ),
    tenantId: tenantId,
    userId: userId,
    organizationId: organizationId,
    loginScope: 'ORGANIZATION',
    sessionId: 'session-1',
    organizationName: organizationName,
    sessionExpiresAt: sessionExpiresAt,
    userDisplayName: userDisplayName,
    refreshToken: 'refresh-token',
  );
}

/// Composition result backed only by fake host ports.
AppDependencies createTestDependencies({
  required EnterpriseAdminSessionService session,
  required SdkworkRuntimeConfig config,
}) {
  return AppDependencies(
    componentRegistry: const EnterpriseAdminComponentRegistry.standard(),
    config: config,
    picker: _UnusedFilePickerPort(),
    session: session,
    uploader: _UnusedAttachmentUploader(),
    uploadReferences: _EmptyUploadReferenceStore(),
  );
}

/// Fake IAM port with explicit call counters and no transport.
class FakeIamSessionPort implements IamSessionPort {
  SessionCredentials? loginResult;
  SessionFailure? loginFailure;
  SessionCredentials? currentResult;
  SessionFailure? currentFailure;
  SessionFailure? refreshFailure;
  int loginCalls = 0;
  int currentCalls = 0;
  int refreshCalls = 0;
  int logoutCalls = 0;

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async {
    loginCalls++;
    final SessionFailure? failure = loginFailure;
    if (failure != null) throw failure;
    final SessionCredentials? result = loginResult;
    if (result == null) throw SessionFailure.invalidCredentials;
    return result;
  }

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) async => throw SessionFailure.contextSelectionRequired;

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) async => throw SessionFailure.contextSelectionRequired;

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) async {
    currentCalls++;
    final SessionFailure? failure = currentFailure;
    if (failure != null) throw failure;
    return currentResult ?? candidate;
  }

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) async {
    refreshCalls++;
    final SessionFailure? failure = refreshFailure;
    if (failure != null) throw failure;
    return currentResult ?? current;
  }

  @override
  Future<void> logout(String refreshToken) async {
    logoutCalls++;
  }
}

/// In-memory session storage, optionally gated to observe the restoring state.
class MemorySessionStorage implements SessionStorage {
  MemorySessionStorage([this.value]);

  String? value;
  Completer<String?>? readGate;

  @override
  Future<String?> read() async {
    final Completer<String?>? gate = readGate;
    if (gate != null) return gate.future;
    return value;
  }

  @override
  Future<void> write(String value) async => this.value = value;

  @override
  Future<void> clear() async => value = null;
}

/// Recording token synchronizer fake.
class RecordingTokenSynchronizer implements SessionTokenSynchronizer {
  SessionCredentials? installed;
  int installCount = 0;

  @override
  void installSession(SessionCredentials session) {
    installed = session;
    installCount++;
  }

  @override
  void clearSession() => installed = null;
}

class _UnusedFilePickerPort implements FilePickerPort {
  @override
  Future<SelectedFile?> pickAttachment() async => null;
}

class _UnusedAttachmentUploader implements AttachmentUploader {
  @override
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) => throw UnimplementedError();
}

class _EmptyUploadReferenceStore implements UploadReferenceStore {
  @override
  Future<List<PersistedUploadReference>> read() async =>
      const <PersistedUploadReference>[];

  @override
  Future<void> write(List<PersistedUploadReference> references) async {}

  @override
  Future<void> clear() async {}
}

String _publicToken({
  required String profile,
  required String environment,
  required String runtimeTarget,
}) {
  final String header = _segment(<String, Object?>{
    'alg': 'none',
    'kid': 'public-app-token',
    'typ': 'JWT',
  });
  final String claims = _segment(<String, Object?>{
    'app_id': 'app-1',
    'aud': 'app-1',
    'deployment_profile': profile,
    'environment': environment,
    'exp': 0,
    'iss': 'sdkwork-iam-public',
    'profile_id': '$profile.$environment',
    'runtime_target': runtimeTarget,
    'token_class': 'application',
    'token_type': 'access',
    'token_version': 1,
  });
  return '$header.$claims.public';
}

String _sessionToken({
  required String organizationId,
  required String sessionId,
  required String tenantId,
  required String userId,
}) {
  final String claims = _segment(<String, Object?>{
    'tenant_id': tenantId,
    'organization_id': organizationId,
    'login_scope': 'ORGANIZATION',
    'user_id': userId,
    'session_id': sessionId,
  });
  return 'header.$claims.signature';
}

String _segment(Map<String, Object?> value) =>
    base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
