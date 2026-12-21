import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:sdkwork_iam_flutter_mobile_auth/sdkwork_iam_flutter_mobile_auth.dart'
    as iam_auth;

/// Private session snapshot persisted only through secure storage.
///
/// This is an application-domain normalization of generated response data, not
/// a copied wire DTO. Tokens are redacted from [toString]. Token claims are used
/// only for coherence checks; IAM current-session validation remains the trust
/// boundary for restored sessions.
@immutable
class SessionCredentials {
  const SessionCredentials._({
    required this.accessToken,
    required this.authToken,
    required this.tenantId,
    required this.userId,
    required this.organizationId,
    required this.loginScope,
    required this.sessionId,
    this.organizationName,
    this.sessionExpiresAt,
    this.userDisplayName,
    this.refreshToken,
  });

  /// Validates a normalized application-domain session snapshot.
  factory SessionCredentials.normalized({
    required String accessToken,
    required String authToken,
    required String tenantId,
    required String userId,
    required String organizationId,
    required String loginScope,
    required String sessionId,
    String? organizationName,
    DateTime? sessionExpiresAt,
    String? userDisplayName,
    String? refreshToken,
  }) {
    final String? normalizedAccessToken = _string(accessToken);
    final String? normalizedAuthToken = _string(authToken);
    final String? normalizedTenantId = _string(tenantId);
    final String? normalizedUserId = _string(userId);
    final String? normalizedOrganizationId = _string(organizationId);
    final String? normalizedLoginScope = _string(loginScope);
    final String? normalizedSessionId = _string(sessionId);
    if (normalizedAccessToken == null ||
        normalizedAuthToken == null ||
        normalizedTenantId == null ||
        normalizedUserId == null ||
        normalizedOrganizationId == null ||
        normalizedLoginScope == null ||
        normalizedSessionId == null) {
      throw const FormatException('Session snapshot is incomplete.');
    }
    _validateLoginScope(
      loginScope: normalizedLoginScope,
      organizationId: normalizedOrganizationId,
    );
    final SessionCredentials credentials = SessionCredentials._(
      accessToken: normalizedAccessToken,
      authToken: normalizedAuthToken,
      tenantId: normalizedTenantId,
      userId: normalizedUserId,
      organizationId: normalizedOrganizationId,
      loginScope: normalizedLoginScope,
      sessionId: normalizedSessionId,
      organizationName: _string(organizationName),
      sessionExpiresAt: sessionExpiresAt?.toUtc(),
      userDisplayName: _string(userDisplayName),
      refreshToken: _string(refreshToken),
    );
    credentials._validateTokenCoherence();
    return credentials;
  }

  /// Restores a session from its secure-storage JSON record.
  factory SessionCredentials.fromJson(String source) {
    final Object? decoded = jsonDecode(source);
    if (decoded is! Map<String, Object?>) {
      throw const FormatException('Session record must be an object.');
    }
    final String? accessToken = _string(decoded['accessToken']);
    final String? authToken = _string(decoded['authToken']);
    final String? userId = _string(decoded['userId']);
    final String? tenantId = _string(decoded['tenantId']);
    final String? organizationId = _string(decoded['organizationId']);
    final String? loginScope = _string(decoded['loginScope']);
    final String? sessionId = _string(decoded['sessionId']);
    if (accessToken == null ||
        authToken == null ||
        userId == null ||
        tenantId == null ||
        organizationId == null ||
        loginScope == null ||
        sessionId == null) {
      throw const FormatException('Session record is incomplete.');
    }
    return SessionCredentials.normalized(
      accessToken: accessToken,
      authToken: authToken,
      userId: userId,
      tenantId: tenantId,
      organizationId: organizationId,
      loginScope: loginScope,
      sessionId: sessionId,
      organizationName: _string(decoded['organizationName']),
      sessionExpiresAt: _date(decoded['sessionExpiresAt']),
      userDisplayName: _string(decoded['userDisplayName']),
      refreshToken: _string(decoded['refreshToken']),
    );
  }

  /// Session access token used by IAM and Drive protected calls.
  final String accessToken;

  /// Session authorization token used by IAM and Drive.
  final String authToken;

  /// Tenant identity validated by IAM.
  final String tenantId;

  /// User identity validated by IAM.
  final String userId;

  /// Explicit verified IAM organization context; "0" is the tenant-global
  /// sentinel for a personal TENANT session.
  final String organizationId;

  /// Server-projected login scope (`TENANT` or `ORGANIZATION`).
  final String loginScope;

  /// IAM session identifier used for token/context coherence checks.
  final String sessionId;

  /// Organization display name reported by IAM when the response includes it.
  ///
  /// The current IAM session resource does not always carry a display name, so
  /// this remains null instead of being inferred from the organization id.
  final String? organizationName;

  /// Session expiry reported by IAM when the response includes it.
  ///
  /// Null means the authenticated session snapshot did not report an expiry;
  /// no client-side default is substituted.
  final DateTime? sessionExpiresAt;

  /// User display name reported by the IAM user resource when present.
  final String? userDisplayName;

  /// Private refresh token; never exposed to widgets.
  final String? refreshToken;

  /// Serializes private values for the secure-storage adapter only.
  String toJson() => jsonEncode(<String, Object?>{
    'accessToken': accessToken,
    'authToken': authToken,
    'tenantId': tenantId,
    'userId': userId,
    'organizationId': organizationId,
    'loginScope': loginScope,
    'sessionId': sessionId,
    'organizationName': organizationName,
    'sessionExpiresAt': sessionExpiresAt?.toUtc().toIso8601String(),
    'userDisplayName': userDisplayName,
    'refreshToken': refreshToken,
  });

  static String? _string(Object? value) {
    if (value is! String) return null;
    final String normalized = value.trim();
    return normalized.isEmpty ? null : normalized;
  }

  static DateTime? _date(Object? value) {
    final String? normalized = _string(value);
    return normalized == null ? null : DateTime.tryParse(normalized)?.toUtc();
  }

  static void _validateLoginScope({
    required String loginScope,
    required String organizationId,
  }) {
    if (loginScope == 'ORGANIZATION' &&
        iam_auth.isIamLoginEligibleOrganizationId(organizationId)) {
      return;
    }
    if (loginScope == 'TENANT' && organizationId == '0') {
      return;
    }
    throw const FormatException(
      'Enterprise Admin requires a coherent TENANT or ORGANIZATION login scope.',
    );
  }

  void _validateTokenCoherence() {
    final Map<String, Object?> authClaims = _decodeClaims(authToken);
    final Map<String, Object?> accessClaims = _decodeClaims(accessToken);
    final Map<String, String> expected = <String, String>{
      'tenant_id': tenantId,
      'organization_id': organizationId,
      'login_scope': loginScope,
      'user_id': userId,
      'session_id': sessionId,
    };
    for (final MapEntry<String, String> claim in expected.entries) {
      final Object? authValue = authClaims[claim.key];
      final Object? accessValue = accessClaims[claim.key];
      if (claim.key == 'organization_id' && loginScope == 'TENANT') {
        // A TENANT token may omit the organization claim or carry sentinel 0.
        if ((authValue != null && authValue != '0') ||
            (accessValue != null && accessValue != '0')) {
          throw const FormatException(
            'Session tokens and AppContext identity claims disagree.',
          );
        }
        continue;
      }
      if (authValue != claim.value || accessValue != claim.value) {
        throw const FormatException(
          'Session tokens and AppContext identity claims disagree.',
        );
      }
    }
    const List<String> sharedScopeClaims = <String>[
      'app_id',
      'environment',
      'deployment_profile',
      'runtime_target',
      'profile_id',
    ];
    for (final String key in sharedScopeClaims) {
      final Object? authValue = authClaims[key];
      final Object? accessValue = accessClaims[key];
      if (authValue != null &&
          accessValue != null &&
          authValue != accessValue) {
        throw const FormatException(
          'Session token application scope claims disagree.',
        );
      }
    }
  }

  static Map<String, Object?> _decodeClaims(String token) {
    final List<String> parts = token.split('.');
    if (parts.length != 3) {
      throw const FormatException('Session tokens must be compact JWTs.');
    }
    final String normalized = parts[1].replaceAll('=', '');
    final String padded = normalized.padRight(
      ((normalized.length + 3) ~/ 4) * 4,
      '=',
    );
    final Object? decoded = jsonDecode(utf8.decode(base64Url.decode(padded)));
    if (decoded is! Map<String, Object?>) {
      throw const FormatException('Session token claims must be an object.');
    }
    return decoded;
  }

  @override
  String toString() =>
      'SessionCredentials(userId: $userId, tenantId: $tenantId, '
      'organizationId: $organizationId, tokens: <redacted>)';
}

/// Token-free application context projected from the validated session.
///
/// The same fields are persisted in [SessionCredentials]; this projection does
/// not create a second context store or require manual SDK context headers.
@immutable
class EnterpriseAdminAppContext {
  const EnterpriseAdminAppContext({
    required this.tenantId,
    required this.userId,
    required this.organizationId,
    required this.loginScope,
    required this.sessionId,
    this.organizationName,
    this.sessionExpiresAt,
    this.userDisplayName,
  });

  factory EnterpriseAdminAppContext.fromSession(SessionCredentials session) =>
      EnterpriseAdminAppContext(
        tenantId: session.tenantId,
        userId: session.userId,
        organizationId: session.organizationId,
        loginScope: session.loginScope,
        sessionId: session.sessionId,
        organizationName: session.organizationName,
        sessionExpiresAt: session.sessionExpiresAt,
        userDisplayName: session.userDisplayName,
      );

  final String tenantId;
  final String userId;
  final String organizationId;
  final String loginScope;
  final String sessionId;

  /// Organization display name, when IAM reported one.
  final String? organizationName;

  /// Session expiry, when IAM reported one.
  final DateTime? sessionExpiresAt;

  /// User display name, when IAM reported one.
  final String? userDisplayName;
}
