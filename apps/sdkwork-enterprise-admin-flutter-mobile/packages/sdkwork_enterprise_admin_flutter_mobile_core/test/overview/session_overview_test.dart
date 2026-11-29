import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

void main() {
  group('SessionOverview projection', () {
    test('projects every session and runtime value reported by IAM', () {
      final EnterpriseAdminAppContext context = _context(
        organizationName: 'Operations',
        sessionExpiresAt: DateTime.utc(2027, 1, 2, 13, 45),
        userDisplayName: 'Ada Lovelace',
      );
      final SdkworkRuntimeConfig config = _config();

      final SessionOverview overview = SessionOverview.fromSession(
        context: context,
        config: config,
      );

      expect(overview.userId, 'user-1');
      expect(overview.userDisplayName, 'Ada Lovelace');
      expect(overview.tenantId, 'tenant-1');
      expect(overview.organizationId, 'organization-1');
      expect(overview.organizationName, 'Operations');
      expect(overview.loginScope, 'ORGANIZATION');
      expect(overview.sessionId, 'session-1');
      expect(overview.sessionExpiresAt, DateTime.utc(2027, 1, 2, 13, 45));
      expect(overview.profileId, 'standalone.development');
      expect(overview.deploymentProfile, 'standalone');
      expect(overview.environment, 'development');
      expect(overview.runtimeTarget, 'flutter-android');
    });

    test('leaves unreported session values null instead of inventing them', () {
      final SessionOverview overview = SessionOverview.fromSession(
        context: _context(),
        config: _config(),
      );

      expect(overview.userDisplayName, isNull);
      expect(overview.organizationName, isNull);
      expect(overview.sessionExpiresAt, isNull);
      // Required identity still projects real validated values.
      expect(overview.userId, 'user-1');
      expect(overview.organizationId, 'organization-1');
      expect(overview.tenantId, 'tenant-1');
      expect(overview.sessionId, 'session-1');
      expect(overview.loginScope, 'ORGANIZATION');
    });

    test('projects the runtime profile that produced the session', () {
      final SessionOverview overview = SessionOverview.fromSession(
        context: _context(),
        config: _config(
          profile: 'cloud',
          environment: 'production',
          runtimeTarget: 'flutter-ios',
        ),
      );

      expect(overview.profileId, 'cloud.production');
      expect(overview.deploymentProfile, 'cloud');
      expect(overview.environment, 'production');
      expect(overview.runtimeTarget, 'flutter-ios');
    });
  });

  group('session identity metadata', () {
    test(
      'round-trips optional identity fields through secure serialization',
      () {
        final SessionCredentials original = SessionCredentials.normalized(
          accessToken: _token(),
          authToken: _token(),
          tenantId: 'tenant-1',
          userId: 'user-1',
          organizationId: 'organization-1',
          loginScope: 'ORGANIZATION',
          sessionId: 'session-1',
          organizationName: 'Operations',
          sessionExpiresAt: DateTime.utc(2027, 1, 2, 13, 45),
          userDisplayName: 'Ada Lovelace',
          refreshToken: 'refresh-token',
        );

        final SessionCredentials restored = SessionCredentials.fromJson(
          original.toJson(),
        );

        expect(restored.organizationName, 'Operations');
        expect(restored.userDisplayName, 'Ada Lovelace');
        expect(restored.sessionExpiresAt, DateTime.utc(2027, 1, 2, 13, 45));
        expect(restored.organizationId, original.organizationId);
        expect(restored.userId, original.userId);
      },
    );

    test('app context carries the same optional identity metadata', () {
      final SessionCredentials session = SessionCredentials.normalized(
        accessToken: _token(),
        authToken: _token(),
        tenantId: 'tenant-1',
        userId: 'user-1',
        organizationId: 'organization-1',
        loginScope: 'ORGANIZATION',
        sessionId: 'session-1',
        organizationName: 'Operations',
        sessionExpiresAt: DateTime.utc(2027, 1, 2, 13, 45),
        userDisplayName: 'Ada Lovelace',
      );

      final EnterpriseAdminAppContext context =
          EnterpriseAdminAppContext.fromSession(session);

      expect(context.organizationName, 'Operations');
      expect(context.userDisplayName, 'Ada Lovelace');
      expect(context.sessionExpiresAt, DateTime.utc(2027, 1, 2, 13, 45));
    });
  });
}

EnterpriseAdminAppContext _context({
  String? organizationName,
  DateTime? sessionExpiresAt,
  String? userDisplayName,
}) => EnterpriseAdminAppContext(
  tenantId: 'tenant-1',
  userId: 'user-1',
  organizationId: 'organization-1',
  loginScope: 'ORGANIZATION',
  sessionId: 'session-1',
  organizationName: organizationName,
  sessionExpiresAt: sessionExpiresAt,
  userDisplayName: userDisplayName,
);

SdkworkRuntimeConfig _config({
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

String _segment(Map<String, Object?> value) =>
    base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');

String _token() {
  final String claims = _segment(<String, Object?>{
    'tenant_id': 'tenant-1',
    'organization_id': 'organization-1',
    'login_scope': 'ORGANIZATION',
    'user_id': 'user-1',
    'session_id': 'session-1',
  });
  return 'header.$claims.signature';
}
