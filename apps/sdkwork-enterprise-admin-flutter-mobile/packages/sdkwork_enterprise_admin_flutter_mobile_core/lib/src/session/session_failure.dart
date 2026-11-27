import 'package:flutter/foundation.dart';

/// Sanitized session failures safe for presentation mapping.
sealed class SessionFailure implements Exception {
  const SessionFailure();

  /// Credentials were rejected; no account-enumeration detail is exposed.
  static const SessionFailure invalidCredentials = InvalidCredentialsFailure();

  /// IAM requires a tenant or organization selection flow.
  static const SessionFailure contextSelectionRequired =
      ContextSelectionFailure();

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

/// Private continuation metadata returned by IAM before a session exists.
///
/// The continuation token is never persisted or installed into SDK clients.
@immutable
class LoginContextSelectionChallenge {
  const LoginContextSelectionChallenge({
    required this.challengeType,
    required this.continuationToken,
  });

  final String challengeType;
  final String continuationToken;

  @override
  String toString() =>
      'LoginContextSelectionChallenge(type: $challengeType, token: <redacted>)';
}

/// A tenant or organization continuation is required.
final class ContextSelectionFailure extends SessionFailure {
  const ContextSelectionFailure({this.challenge});

  final LoginContextSelectionChallenge? challenge;

  @override
  String toString() => 'ContextSelectionFailure(no session installed)';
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
