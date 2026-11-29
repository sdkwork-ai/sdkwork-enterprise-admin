import 'package:flutter/foundation.dart';

import '../config/runtime_config.dart';
import '../session/session_credentials.dart';

/// Honest, token-free projection of the authenticated IAM session.
///
/// Every value comes either from the validated [EnterpriseAdminAppContext] or
/// from the materialized [SdkworkRuntimeConfig] that produced the session.
/// Optional fields stay null when their source did not report them; screens
/// render their localized unavailable placeholder instead of inferring,
/// defaulting, or inventing a value.
@immutable
class SessionOverview {
  const SessionOverview({
    required this.deploymentProfile,
    required this.environment,
    required this.loginScope,
    required this.organizationId,
    required this.profileId,
    required this.runtimeTarget,
    required this.sessionId,
    required this.tenantId,
    required this.userId,
    this.organizationName,
    this.sessionExpiresAt,
    this.userDisplayName,
  });

  /// Projects the installed session context and the runtime profile.
  ///
  /// Missing optional session values are preserved as null. Identity fields
  /// validated by the session service are always present.
  factory SessionOverview.fromSession({
    required EnterpriseAdminAppContext context,
    required SdkworkRuntimeConfig config,
  }) {
    return SessionOverview(
      deploymentProfile: config.deploymentProfile,
      environment: config.environment,
      loginScope: context.loginScope,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      profileId: config.profileId,
      runtimeTarget: config.runtimeTarget,
      sessionExpiresAt: context.sessionExpiresAt,
      sessionId: context.sessionId,
      tenantId: context.tenantId,
      userDisplayName: context.userDisplayName,
      userId: context.userId,
    );
  }

  /// Canonical deployment profile from the materialized runtime configuration.
  final String deploymentProfile;

  /// Canonical deployment environment from the runtime configuration.
  final String environment;

  /// Login scope enforced by IAM for this session.
  final String loginScope;

  /// Active, verified IAM organization id.
  final String organizationId;

  /// Organization display name; null when IAM did not report one.
  final String? organizationName;

  /// Materialized runtime profile id, for example `standalone.development`.
  final String profileId;

  /// Flutter runtime target declared by the profile.
  final String runtimeTarget;

  /// Session expiry; null when the session snapshot did not report one.
  final DateTime? sessionExpiresAt;

  /// IAM session identifier.
  final String sessionId;

  /// Tenant identity validated by IAM.
  final String tenantId;

  /// User display name; null when IAM did not report one.
  final String? userDisplayName;

  /// User identity validated by IAM.
  final String userId;
}
