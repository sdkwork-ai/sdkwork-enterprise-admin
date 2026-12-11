import 'dart:convert';

import 'package:flutter/foundation.dart';

/// Immutable runtime values supplied by a canonical materialized profile.
@immutable
class SdkworkRuntimeConfig {
  const SdkworkRuntimeConfig._({
    required this.apiBaseUrl,
    required this.bootstrapAccessToken,
    required this.deploymentProfile,
    required this.environment,
    required this.profileId,
    required this.runtimeTarget,
  });

  /// Reads the six required canonical runtime keys and validates them.
  ///
  /// Missing or unresolved values throw [SdkworkRuntimeConfigException]. The
  /// public application token is bootstrap context, never a user session.
  factory SdkworkRuntimeConfig.fromEnvironment({
    Map<String, String> environment = const <String, String>{},
  }) {
    String requireValue(String key) {
      final String value = environment[key]?.trim() ?? '';
      if (value.isEmpty ||
          value.contains('__SDKWORK_') ||
          value.contains('__MATERIALIZE_')) {
        throw SdkworkRuntimeConfigException.missing(key);
      }
      return value;
    }

    final String baseUrl = requireValue('SDKWORK_API_BASE_URL');
    if (RegExp(r'[\u0000-\u0020\u007f]').hasMatch(baseUrl)) {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_API_BASE_URL must not contain whitespace or control characters.',
      );
    }
    final Uri? uri = Uri.tryParse(baseUrl);
    if (uri == null ||
        !uri.hasScheme ||
        !uri.hasAuthority ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment ||
        (uri.scheme != 'https' && uri.scheme != 'http')) {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_API_BASE_URL must be an absolute HTTP(S) URL without user '
        'information, query, or fragment.',
      );
    }

    final String profile = requireValue('SDKWORK_DEPLOYMENT_PROFILE');
    if (profile != 'standalone' && profile != 'cloud') {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_DEPLOYMENT_PROFILE must be standalone or cloud.',
      );
    }
    const Set<String> environments = <String>{
      'development',
      'test',
      'staging',
      'demo',
      'production',
    };
    final String environmentName = requireValue('SDKWORK_ENVIRONMENT');
    if (!environments.contains(environmentName)) {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_ENVIRONMENT is not canonical.',
      );
    }
    final String expectedProfileId = '$profile.$environmentName';
    final String profileId = requireValue('SDKWORK_PROFILE_ID');
    if (profileId != expectedProfileId) {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_PROFILE_ID must equal '
        '<deployment-profile>.<environment>.',
      );
    }
    final String runtimeTarget = requireValue('SDKWORK_RUNTIME_TARGET');
    if (runtimeTarget != 'flutter-android' &&
        runtimeTarget != 'flutter-ios') {
      throw const SdkworkRuntimeConfigException(
        'SDKWORK_RUNTIME_TARGET must be flutter-android or flutter-ios.',
      );
    }
    if (environmentName == 'production' &&
        uri.scheme != 'https' &&
        !_isLoopbackHost(uri.host)) {
      throw const SdkworkRuntimeConfigException(
        'Production API URLs must use HTTPS unless they target loopback.',
      );
    }

    final String bootstrapAccessToken = requireValue('SDKWORK_ACCESS_TOKEN');
    _validatePublicApplicationToken(
      token: bootstrapAccessToken,
      profileId: profileId,
      deploymentProfile: profile,
      environment: environmentName,
      runtimeTarget: runtimeTarget,
    );

    final String declaredPath = uri.path.replaceFirst(RegExp(r'/+$'), '');
    // `pnpm prod --architecture flutter` injects the canonical API selector
    // `<edge>/app/v3/api` as a compile-time define. Generated app SDK clients
    // already append that prefix to the base URL, so the runtime config exposes
    // the edge origin and avoids a duplicated `/app/v3/api/app/v3/api` path.
    final String normalizedPath = declaredPath == '/app/v3/api' ? '' : declaredPath;
    return SdkworkRuntimeConfig._(
      apiBaseUrl: uri.replace(path: normalizedPath).toString(),
      bootstrapAccessToken: bootstrapAccessToken,
      deploymentProfile: profile,
      environment: environmentName,
      profileId: profileId,
      runtimeTarget: runtimeTarget,
    );
  }

  /// API origin consumed by generated app SDK clients.
  final String apiBaseUrl;

  /// Public per-application isolation token; not a session credential.
  final String bootstrapAccessToken;

  /// Canonical deployment profile.
  final String deploymentProfile;

  /// Canonical deployment environment.
  final String environment;

  /// Explicit materialized profile identifier.
  final String profileId;

  /// Explicit Flutter runtime target declared by the profile.
  final String runtimeTarget;

  static bool _isLoopbackHost(String host) {
    return host == 'localhost' || host == '127.0.0.1' || host == '::1';
  }
}

void _validatePublicApplicationToken({
  required String token,
  required String profileId,
  required String deploymentProfile,
  required String environment,
  required String runtimeTarget,
}) {
  final List<String> parts = token.split('.');
  if (parts.length != 3 || parts.any((String part) => part.isEmpty)) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN must be a compact public application JWT.',
    );
  }
  if (parts[2] != 'public') {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN must use the canonical public signature marker.',
    );
  }
  final Map<String, Object?> header = _decodeJwtObject(parts[0]);
  if (header['alg'] != 'none' ||
      header['kid'] != 'public-app-token' ||
      header['typ'] != 'JWT') {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN header is not a canonical public application JWT.',
    );
  }
  final Map<String, Object?> claims = _decodeJwtObject(parts[1]);
  final Object? applicationIdValue = claims['app_id'];
  final Object? audienceValue = claims['aud'];
  final Object? tokenVersion = claims['token_version'];
  final Object? expiresAt = claims['exp'];
  if (applicationIdValue is! String ||
      audienceValue is! String ||
      claims['token_class'] != 'application' ||
      claims['token_type'] != 'access' ||
      tokenVersion != 1 ||
      claims['iss'] != 'sdkwork-iam-public' ||
      claims['deployment_profile'] != deploymentProfile ||
      claims['environment'] != environment ||
      claims['runtime_target'] != runtimeTarget ||
      applicationIdValue.isEmpty ||
      audienceValue.isEmpty ||
      _containsUnresolvedMarker(applicationIdValue) ||
      _containsUnresolvedMarker(audienceValue) ||
      expiresAt is! num ||
      expiresAt < 0) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN claims are invalid or not materialized for this '
      'profile and runtime target.',
    );
  }
  if (expiresAt > 0 &&
      expiresAt < DateTime.now().millisecondsSinceEpoch ~/ Duration.millisecondsPerSecond) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN has expired.',
    );
  }

  final Object? tokenProfileId = claims['profile_id'];
  if (tokenProfileId is String && tokenProfileId != profileId) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN profile claim does not match SDKWORK_PROFILE_ID.',
    );
  }
}

Map<String, Object?> _decodeJwtObject(String part) {
  if (!RegExp(r'^[A-Za-z0-9_-]+={0,2}$').hasMatch(part)) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN is not valid base64url.',
    );
  }
  final String normalized = part.replaceAll('=', '');
  final String padded = normalized.padRight(
    ((normalized.length + 3) ~/ 4) * 4,
    '=',
  );
  final Object? decoded = jsonDecode(utf8.decode(base64Url.decode(padded)));
  if (decoded is! Map<String, Object?>) {
    throw const SdkworkRuntimeConfigException(
      'SDKWORK_ACCESS_TOKEN JWT segments must contain JSON objects.',
    );
  }
  return decoded;
}

bool _containsUnresolvedMarker(String value) {
  return value.contains('__SDKWORK_') || value.contains('__MATERIALIZE_');
}

/// A fail-closed runtime configuration error without secret values.
class SdkworkRuntimeConfigException implements Exception {
  const SdkworkRuntimeConfigException(this.message);

  /// Creates an error naming a missing key without echoing its value.
  factory SdkworkRuntimeConfigException.missing(String key) =>
      SdkworkRuntimeConfigException('$key must be materialized and non-empty.');

  final String message;

  @override
  String toString() => 'SdkworkRuntimeConfigException: $message';
}
