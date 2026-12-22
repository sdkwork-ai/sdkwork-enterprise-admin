import 'session_credentials.dart';
import 'session_failure.dart';

/// Server-resolved account-scope policy for this runtime application.
class IamAccountScopePolicy {
  const IamAccountScopePolicy({
    required this.personalLoginEnabled,
    required this.enterpriseLoginEnabled,
    required this.personalRegistrationEnabled,
    required this.enterpriseRegistrationEnabled,
  });

  final bool personalLoginEnabled;
  final bool enterpriseLoginEnabled;
  final bool personalRegistrationEnabled;
  final bool enterpriseRegistrationEnabled;

  /// Login scopes the surface may offer. Empty means the policy is
  /// explicitly unavailable (both login channels disabled).
  List<String> get allowedLoginScopes => <String>[
        if (enterpriseLoginEnabled) 'ORGANIZATION',
        if (personalLoginEnabled) 'TENANT',
      ];

  bool get isUnavailable =>
      !personalLoginEnabled && !enterpriseLoginEnabled;
}

/// Optional IAM capability for reading the runtime account-scope policy.
///
/// Kept separate from [IamSessionPort] so existing test doubles and hosts
/// without the generated runtime resource keep compiling; the session service
/// falls back to the historical both-channel surface when the port is absent.
abstract interface class IamAccountScopePolicyPort {
  Future<IamAccountScopePolicy?> accountScopePolicy();
}

/// Optional IAM capability for password recovery through the generated SDK.
abstract interface class IamPasswordResetPort {
  Future<void> requestPasswordReset({required String account});
  Future<void> resetPassword({
    required String account,
    required String code,
    required String confirmPassword,
    required String newPassword,
  });
}

/// Generated-IAM boundary used by the single application session service.
abstract interface class IamSessionPort {
  /// Signs in with the generated password command shape.
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  });

  /// Continues a login-context challenge for one explicitly offered organization.
  ///
  /// Implementations use the generated canonical login-context operation with
  /// bootstrap credentials. The continuation token is not a business API token.
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  });

  /// Continues a login-context challenge with the tenant-global personal lane.
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  });

  /// Validates a restored session through the generated current-session API.
  Future<SessionCredentials> current(SessionCredentials candidate);

  /// Refreshes tokens through the generated IAM refresh operation.
  Future<SessionCredentials> refresh(SessionCredentials current);

  /// Revokes the current session when a refresh token is available.
  Future<void> logout(String refreshToken);
}

/// Converts generated transport failures into sanitized session failures.
SessionFailure classifySessionFailure(
  Object error, {
  SessionFailure unauthorized = SessionFailure.invalidCredentials,
}) {
  if (error is SessionFailure) return error;
  if (error is FormatException || error is TypeError) {
    return SessionFailure.invalidResponse;
  }
  final String message = error.toString();
  if (message.contains('iam_enterprise_membership_required') ||
      message.contains('iam_personal_login_disabled')) {
    return SessionFailure.organizationRequired;
  }
  if (message.contains('401') || message.contains('403')) {
    return message.contains('403') ? SessionFailure.forbidden : unauthorized;
  }
  if (message.contains('SocketException') ||
      message.contains('TimeoutException') ||
      message.contains('HttpException') ||
      message.contains('ClientException')) {
    return SessionFailure.offline;
  }
  return SessionFailure.unknown;
}
