import 'package:flutter/foundation.dart';

import 'iam_session_port.dart';
import 'session_credentials.dart';
import 'session_failure.dart';
import 'session_storage.dart';
import 'token_synchronizer.dart';

/// Lifecycle state exposed to widgets; it never contains credential values.
enum SessionStatus {
  /// Bootstrap has not completed.
  uninitialized,

  /// Secure storage and IAM validation are in progress.
  restoring,

  /// A complete validated interactive session exists.
  authenticated,

  /// Only the public application bootstrap credential is installed.
  unauthenticated,
}

/// The application's one interactive-session service and token authority.
class EnterpriseAdminSessionService extends ChangeNotifier {
  EnterpriseAdminSessionService({
    required IamSessionPort iam,
    required SessionStorage storage,
    required SessionTokenSynchronizer tokens,
    Future<void> Function()? clearSensitiveState,
  }) : _iam = iam,
       _storage = storage,
       _tokens = tokens,
       _clearSensitiveState = clearSensitiveState;

  final IamSessionPort _iam;
  final SessionStorage _storage;
  final SessionTokenSynchronizer _tokens;
  final Future<void> Function()? _clearSensitiveState;
  SessionCredentials? _session;
  LoginContextSelectionChallenge? _pendingChallenge;
  SessionStatus _status = SessionStatus.uninitialized;
  bool _initializing = false;
  bool _continuationInFlight = false;
  bool _disposed = false;
  Future<void>? _refreshFlight;
  Future<IamAccountScopePolicy?>? _accountScopePolicyFlight;

  /// Current public lifecycle state.
  SessionStatus get status => _status;

  /// Whether a validated interactive session is installed.
  bool get isAuthenticated => _status == SessionStatus.authenticated;

  /// Token-free AppContext projection of the installed session.
  EnterpriseAdminAppContext? get appContext {
    final SessionCredentials? session = _session;
    return session == null
        ? null
        : EnterpriseAdminAppContext.fromSession(session);
  }

  /// Whether IAM is waiting for an explicit organization choice.
  bool get requiresOrganizationSelection => _pendingChallenge != null;

  /// Reads the server-resolved account-scope policy for this runtime
  /// application. Returns null when the IAM port does not expose the generated
  /// runtime resource (the host then keeps the historical both-channel form).
  Future<IamAccountScopePolicy?> getAccountScopePolicy() {
    final IamSessionPort port = _iam;
    if (port is! IamAccountScopePolicyPort) {
      return Future<IamAccountScopePolicy?>.value();
    }
    final Future<IamAccountScopePolicy?>? activeFlight =
        _accountScopePolicyFlight;
    if (activeFlight != null) return activeFlight;
    late final Future<IamAccountScopePolicy?> flight;
    flight = (port as IamAccountScopePolicyPort).accountScopePolicy()
        .whenComplete(() {
          if (identical(_accountScopePolicyFlight, flight)) {
            _accountScopePolicyFlight = null;
          }
        });
    _accountScopePolicyFlight = flight;
    return flight;
  }

  /// Requests a password-reset code through the generated IAM app SDK.
  Future<void> requestPasswordReset(String account) async {
    final IamSessionPort port = _iam;
    if (port is! IamPasswordResetPort) {
      throw SessionFailure.unknown;
    }
    await (port as IamPasswordResetPort).requestPasswordReset(
      account: account,
    );
  }

  /// Completes a password reset through the generated IAM app SDK.
  Future<void> resetPassword({
    required String account,
    required String code,
    required String confirmPassword,
    required String newPassword,
  }) async {
    final IamSessionPort port = _iam;
    if (port is! IamPasswordResetPort) {
      throw SessionFailure.unknown;
    }
    await (port as IamPasswordResetPort).resetPassword(
      account: account,
      code: code,
      confirmPassword: confirmPassword,
      newPassword: newPassword,
    );
  }

  /// Organization choices only; the private continuation token stays in core.
  List<LoginContextOrganizationChoice> get organizationChoices =>
      _pendingChallenge?.organizations ??
      const <LoginContextOrganizationChoice>[];

  /// Restores and validates secure-storage state exactly once.
  ///
  /// Missing, malformed, revoked, incomplete, or unreachable persisted state
  /// fails closed to public bootstrap context.
  Future<void> initialize() async {
    if (_status != SessionStatus.uninitialized || _initializing) return;
    _initializing = true;
    _setStatus(SessionStatus.restoring);
    try {
      final String? record = await _storage.read();
      if (record == null || record.trim().isEmpty) {
        await _clearLocalState();
        return;
      }
      final SessionCredentials candidate = SessionCredentials.fromJson(record);
      final SessionCredentials validated = await _iam.current(candidate);
      await _install(
        validated,
        expectedOrganizationId: candidate.organizationId,
      );
    } catch (_) {
      await _clearLocalState();
    } finally {
      _initializing = false;
    }
  }

  /// Signs in with the generated password command and installs one session.
  Future<void> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async {
    final String normalizedAccount = account.trim();
    if (normalizedAccount.isEmpty || password.isEmpty) {
      throw SessionFailure.invalidCredentials;
    }
    _pendingChallenge = null;
    try {
      final SessionCredentials session = await _iam.login(
        account: normalizedAccount,
        password: password,
        loginScope: loginScope,
      );
      await _install(session);
    } on ContextSelectionFailure catch (failure) {
      await _clearLocalState();
      _pendingChallenge = failure.challenge;
      rethrow;
    } catch (error) {
      await _clearLocalState();
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  /// Continues the current challenge with the tenant-global personal lane.
  Future<void> continueWithPersonal() async {
    final LoginContextSelectionChallenge? challenge = _pendingChallenge;
    if (challenge == null) {
      throw SessionFailure.contextSelectionRequired;
    }
    if (_continuationInFlight) {
      throw SessionFailure.invalidResponse;
    }
    _continuationInFlight = true;
    try {
      _tokens.clearSession();
      final SessionCredentials session = await _iam.continueWithPersonal(
        challenge: challenge,
      );
      if (session.loginScope != 'TENANT' || session.organizationId != '0') {
        throw SessionFailure.invalidResponse;
      }
      await _install(session, expectedOrganizationId: '0');
    } catch (error) {
      await _clearLocalState(
        clearPendingChallenge: error is ContextSelectionFailure,
      );
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    } finally {
      _continuationInFlight = false;
    }
  }

  /// Continues the current challenge only for an explicitly offered organization.
  Future<void> continueWithOrganization(String organizationId) async {
    final LoginContextSelectionChallenge? challenge = _pendingChallenge;
    if (challenge == null) {
      throw SessionFailure.contextSelectionRequired;
    }
    final String normalizedOrganizationId = organizationId.trim();
    if (challenge.organization(normalizedOrganizationId) == null) {
      throw SessionFailure.invalidResponse;
    }
    if (_continuationInFlight) {
      throw SessionFailure.invalidResponse;
    }
    _continuationInFlight = true;
    try {
      // Continuation is credential entry: never retain a previous business token.
      _tokens.clearSession();
      final SessionCredentials session = await _iam.continueWithOrganization(
        challenge: challenge,
        organizationId: normalizedOrganizationId,
      );
      await _install(session, expectedOrganizationId: normalizedOrganizationId);
    } catch (error) {
      // Preserve the in-memory challenge for a transient retry, but never keep
      // partial credentials. A second challenge cannot be chained implicitly.
      await _clearLocalState(
        clearPendingChallenge: error is ContextSelectionFailure,
      );
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    } finally {
      _continuationInFlight = false;
    }
  }

  /// Cancels an in-memory challenge and returns to public bootstrap context.
  Future<void> cancelOrganizationSelection() => _clearLocalState();

  /// Refreshes the current session; concurrent callers share one IAM request.
  ///
  /// Any failure clears credentials, persisted state, and sensitive host state
  /// through the same terminal path used by logout and failed restoration.
  Future<void> refresh() {
    final Future<void>? activeFlight = _refreshFlight;
    if (activeFlight != null) return activeFlight;
    final SessionCredentials? current = _session;
    if (current == null || current.refreshToken == null) {
      return Future<void>.error(SessionFailure.unauthenticated);
    }
    late final Future<void> flight;
    flight = _refreshAndInstall(current).whenComplete(() {
      if (identical(_refreshFlight, flight)) {
        _refreshFlight = null;
      }
    });
    _refreshFlight = flight;
    return flight;
  }

  Future<void> _refreshAndInstall(SessionCredentials current) async {
    try {
      final SessionCredentials refreshed = await _iam.refresh(current);
      await _install(refreshed, expectedOrganizationId: current.organizationId);
    } catch (error) {
      await _clearLocalState();
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  /// Clears a rejected session locally without issuing another remote request.
  ///
  /// Shared recovery uses this terminal path when a refreshed credential is
  /// rejected again. No caller may install partial credentials around it.
  Future<void> invalidate() => _clearLocalState();

  /// Revokes the server session when possible and always clears local state.
  Future<void> logout() async {
    final String? refreshToken = _session?.refreshToken;
    if (refreshToken != null) {
      try {
        await _iam.logout(refreshToken);
      } catch (_) {
        // Local logout must succeed even when the server is unreachable.
      }
    }
    await _clearLocalState();
  }

  Future<void> _install(
    SessionCredentials session, {
    String? expectedOrganizationId,
  }) async {
    if (expectedOrganizationId != null &&
        session.organizationId != expectedOrganizationId) {
      throw SessionFailure.invalidResponse;
    }
    // Persistence is the commit gate: no new in-memory credential is installed
    // until the normalized session has been durably accepted by the host.
    await _storage.write(session.toJson());
    try {
      _tokens.installSession(session);
    } catch (_) {
      throw SessionFailure.invalidResponse;
    }
    _session = session;
    _pendingChallenge = null;
    _setStatus(SessionStatus.authenticated);
  }

  Future<void> _clearLocalState({bool clearPendingChallenge = true}) async {
    _session = null;
    if (clearPendingChallenge) _pendingChallenge = null;
    try {
      _tokens.clearSession();
    } catch (_) {
      // Continue clearing every independent host surface.
    }
    try {
      await _storage.clear();
    } catch (_) {
      // In-memory credentials are already gone. A later launch retries cleanup.
    }
    final Future<void> Function()? clearSensitiveState = _clearSensitiveState;
    if (clearSensitiveState != null) {
      try {
        await clearSensitiveState();
      } catch (_) {
        // Sensitive in-memory UI state is also cleared by shell disposal.
      }
    }
    _setStatus(SessionStatus.unauthenticated);
  }

  void _setStatus(SessionStatus value) {
    if (_status == value) return;
    _status = value;
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _session = null;
    _pendingChallenge = null;
    _tokens.clearSession();
    super.dispose();
  }
}
