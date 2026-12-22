import 'package:flutter/foundation.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

/// Presentation state for the password-login form.
class LoginController extends ChangeNotifier {
  LoginController(this._session);

  final EnterpriseAdminSessionService _session;
  bool _busy = false;
  SessionFailure? _failure;
  IamAccountScopePolicy? _accountScopePolicy;
  bool _accountScopeUnavailable = false;

  /// Whether a login request is in flight.
  bool get busy => _busy;

  /// Sanitized failure mapped to localized copy by the page.
  SessionFailure? get failure => _failure;

  /// Server-resolved account-scope policy, or null when the IAM port does not
  /// expose the generated runtime resource.
  IamAccountScopePolicy? get accountScopePolicy => _accountScopePolicy;

  /// True when the policy read failed or explicitly disabled both channels.
  bool get accountScopeUnavailable => _accountScopeUnavailable;

  /// Loads the runtime policy before the login form chooses its channels.
  Future<void> loadAccountScopePolicy() async {
    try {
      final IamAccountScopePolicy? policy =
          await _session.getAccountScopePolicy();
      _accountScopePolicy = policy;
      _accountScopeUnavailable = policy?.isUnavailable ?? false;
    } catch (_) {
      _accountScopePolicy = null;
      _accountScopeUnavailable = true;
    }
    notifyListeners();
  }

  /// Whether the session service is awaiting an explicit organization choice.
  bool get requiresOrganizationSelection =>
      _session.requiresOrganizationSelection;

  /// Token-free choices projected from the private core challenge.
  List<LoginContextOrganizationChoice> get organizationChoices =>
      _session.organizationChoices;

  /// Submits credentials through the one application session service.
  Future<bool> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async {
    if (_busy) return false;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      await _session.login(
        account: account,
        password: password,
        loginScope: loginScope,
      );
      return true;
    } on SessionFailure catch (failure) {
      _failure = failure;
      return false;
    } catch (_) {
      _failure = SessionFailure.unknown;
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  /// Continues the pending challenge with the tenant-global personal lane.
  Future<bool> continueWithPersonal() async {
    if (_busy) return false;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      await _session.continueWithPersonal();
      return true;
    } on SessionFailure catch (failure) {
      _failure = failure;
      return false;
    } catch (_) {
      _failure = SessionFailure.unknown;
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  /// Continues only the organization explicitly selected by the user.
  Future<bool> continueWithOrganization(String organizationId) async {
    if (_busy) return false;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      await _session.continueWithOrganization(organizationId);
      return true;
    } on SessionFailure catch (failure) {
      _failure = failure;
      return false;
    } catch (_) {
      _failure = SessionFailure.unknown;
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  /// Discards the private continuation and returns to password sign-in.
  Future<void> cancelOrganizationSelection() async {
    if (_busy) return;
    _failure = null;
    await _session.cancelOrganizationSelection();
    notifyListeners();
  }

  /// Requests a password-reset code for the given account.
  Future<bool> requestPasswordReset(String account) async {
    if (_busy) return false;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      await _session.requestPasswordReset(account);
      return true;
    } on SessionFailure catch (failure) {
      _failure = failure;
      return false;
    } catch (_) {
      _failure = SessionFailure.unknown;
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  /// Completes a password reset with the verification code.
  Future<bool> resetPassword({
    required String account,
    required String code,
    required String newPassword,
    required String confirmPassword,
  }) async {
    if (_busy) return false;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      await _session.resetPassword(
        account: account,
        code: code,
        confirmPassword: confirmPassword,
        newPassword: newPassword,
      );
      return true;
    } on SessionFailure catch (failure) {
      _failure = failure;
      return false;
    } catch (_) {
      _failure = SessionFailure.unknown;
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  /// Clears stale validation feedback before a new submission.
  void clearFailure() {
    if (_failure == null) return;
    _failure = null;
    notifyListeners();
  }
}
