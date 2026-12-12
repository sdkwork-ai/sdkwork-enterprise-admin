import 'package:flutter/foundation.dart';

/// Sanitized session failures safe for presentation mapping.
sealed class SessionFailure implements Exception {
  const SessionFailure();

  /// Credentials were rejected; no account-enumeration detail is exposed.
  static const SessionFailure invalidCredentials = InvalidCredentialsFailure();

  /// IAM requires a tenant or organization selection flow.
  static const SessionFailure contextSelectionRequired =
      ContextSelectionFailure();

  /// The account belongs to no active organization (backend membership-required
  /// rejection), or personal login is disabled for this application.
  static const SessionFailure organizationRequired =
      OrganizationRequiredFailure();

  /// The current session is absent or no longer valid.
  static const SessionFailure unauthenticated = UnauthenticatedFailure();

  /// The platform could not reach IAM.
  static const SessionFailure offline = OfflineFailure();

  /// The caller is authenticated but not permitted.
  static const SessionFailure forbidden = ForbiddenFailure();

  /// IAM returned a response that cannot be normalized safely.
  static const SessionFailure invalidResponse = InvalidResponseFailure();

  /// An unexpected failure with no provider detail exposed.
  static const SessionFailure unknown = UnknownFailure();
}

/// Password or account credentials were rejected.
final class InvalidCredentialsFailure extends SessionFailure {
  const InvalidCredentialsFailure();
}

/// One organization explicitly offered by the IAM login-context challenge.
@immutable
class LoginContextOrganizationChoice {
  const LoginContextOrganizationChoice({
    required this.organizationId,
    this.displayName,
    this.name,
  });

  final String organizationId;
  final String? displayName;
  final String? name;

  /// Safe label fallback for presentation; never contains credential values.
  String get label => displayName?.trim().isNotEmpty == true
      ? displayName!.trim()
      : name?.trim().isNotEmpty == true
      ? name!.trim()
      : organizationId;
}

/// Private continuation metadata returned by IAM before a session exists.
///
/// The continuation token is never persisted or installed into SDK clients.
/// Widgets receive only [organizations], never this challenge or its token.
@immutable
class LoginContextSelectionChallenge {
  const LoginContextSelectionChallenge({
    required this.challengeType,
    required this.continuationToken,
    this.organizations = const <LoginContextOrganizationChoice>[],
  });

  final String challengeType;
  final String continuationToken;
  final List<LoginContextOrganizationChoice> organizations;

  LoginContextOrganizationChoice? organization(String organizationId) {
    final String normalized = organizationId.trim();
    for (final LoginContextOrganizationChoice choice in organizations) {
      if (choice.organizationId == normalized) return choice;
    }
    return null;
  }

  @override
  String toString() =>
      'LoginContextSelectionChallenge(type: $challengeType, '
      'organizations: ${organizations.length}, token: <redacted>)';
}

/// An organization continuation is required.
final class ContextSelectionFailure extends SessionFailure {
  const ContextSelectionFailure({this.challenge});

  final LoginContextSelectionChallenge? challenge;

  @override
  String toString() => 'ContextSelectionFailure(no session installed)';
}

/// The account has no active organization membership for this application.
final class OrganizationRequiredFailure extends SessionFailure {
  const OrganizationRequiredFailure();
}

/// No valid interactive session exists.
final class UnauthenticatedFailure extends SessionFailure {
  const UnauthenticatedFailure();
}

/// A network or timeout failure occurred.
final class OfflineFailure extends SessionFailure {
  const OfflineFailure();
}

/// The server denied the operation.
final class ForbiddenFailure extends SessionFailure {
  const ForbiddenFailure();
}

/// A generated response was incomplete or malformed.
final class InvalidResponseFailure extends SessionFailure {
  const InvalidResponseFailure();
}

/// An unexpected failure occurred.
final class UnknownFailure extends SessionFailure {
  const UnknownFailure();
}
