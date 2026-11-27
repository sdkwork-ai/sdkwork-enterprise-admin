import 'dart:convert';

import '../config/runtime_config.dart';

/// OS-backed secure-storage boundary for private session state.
abstract interface class SessionStorage {
  /// Reads the encrypted session JSON record, or null when absent.
  Future<String?> read();

  /// Replaces the encrypted session JSON record atomically.
  Future<void> write(String value);

  /// Removes every persisted session field.
  Future<void> clear();
}

/// Secure-storage session key scoped to origin, profile, and runtime target.
String enterpriseAdminSessionStorageKey(SdkworkRuntimeConfig config) =>
    _secureStorageKey(config, 'session.v1');

/// Secure-storage upload-reference key scoped to the same runtime boundary.
String enterpriseAdminUploadReferenceStorageKey(SdkworkRuntimeConfig config) =>
    _secureStorageKey(config, 'upload_reference.v1');

String _secureStorageKey(SdkworkRuntimeConfig config, String namespace) {
  final String origin = Uri.parse(config.apiBaseUrl).origin;
  final String originKey = base64Url
      .encode(utf8.encode(origin))
      .replaceAll('=', '')
      .replaceAll('/', '_');
  return 'sdkwork.enterprise_admin.flutter_mobile.$namespace.'
      '${config.profileId}.${config.runtimeTarget}.$originKey';
}
