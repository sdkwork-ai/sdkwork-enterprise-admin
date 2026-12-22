import 'package:sdkwork_iam_app_sdk/sdkwork_iam_app_sdk.dart' as iam;
import 'package:sdkwork_iam_flutter_mobile_auth/sdkwork_iam_flutter_mobile_auth.dart'
    as iam_auth;

import '../session/iam_session_port.dart';
import '../session/session_credentials.dart';
import '../session/session_failure.dart';

/// Generated IAM implementation of the application session port.
class IamSessionAdapter
    implements IamSessionPort, IamAccountScopePolicyPort, IamPasswordResetPort {
  const IamSessionAdapter(
    this._client, {
    required void Function() restoreBootstrapCredentials,
  }) : _restoreBootstrapCredentials = restoreBootstrapCredentials;

  final iam.SdkworkAppClient _client;
  final void Function() _restoreBootstrapCredentials;

  @override
  Future<void> requestPasswordReset({required String account}) async {
    final String normalizedAccount = account.trim();
    if (normalizedAccount.isEmpty) {
      throw SessionFailure.invalidCredentials;
    }
    try {
      _restoreBootstrapCredentials();
      final iam.SdkWorkResourceResponse? response = await _client
          .auth
          .passwordResetRequestsCreate(<String, dynamic>{
            'account': normalizedAccount,
            'channel': 'EMAIL',
          });
      if (response == null ||
          (response.code != null &&
              (response.code! < 200 || response.code! >= 300))) {
        throw SessionFailure.invalidResponse;
      }
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  @override
  Future<void> resetPassword({
    required String account,
    required String code,
    required String confirmPassword,
    required String newPassword,
  }) async {
    final String normalizedAccount = account.trim();
    final String normalizedCode = code.trim();
    if (normalizedAccount.isEmpty ||
        normalizedCode.isEmpty ||
        newPassword.isEmpty) {
      throw SessionFailure.invalidCredentials;
    }
    if (newPassword != confirmPassword) {
      throw SessionFailure.invalidCredentials;
    }
    try {
      _restoreBootstrapCredentials();
      final iam.SdkWorkResourceResponse? response = await _client
          .auth
          .passwordResetsCreate(<String, dynamic>{
            'account': normalizedAccount,
            'code': normalizedCode,
            'confirmPassword': confirmPassword,
            'newPassword': newPassword,
          });
      if (response == null ||
          (response.code != null &&
              (response.code! < 200 || response.code! >= 300))) {
        throw SessionFailure.invalidResponse;
      }
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  @override
  Future<IamAccountScopePolicy?> accountScopePolicy() async {
    try {
      _restoreBootstrapCredentials();
      final iam.SdkWorkResourceResponse? response =
          await _client.system.iamRuntimeRetrieve();
      if (response == null ||
          (response.code != null &&
              (response.code! < 200 || response.code! >= 300))) {
        throw SessionFailure.invalidResponse;
      }
      final Map<String, Object?> data = _asMap(response.data);
      final Map<String, Object?> auth = _asMap(data['auth']);
      final Map<String, Object?> policy = _asMap(data['accountScopePolicy']);
      final Map<String, Object?> nestedPolicy =
          _asMap(auth['accountScopePolicy']);
      final Map<String, Object?> resolved =
          policy.isNotEmpty ? policy : nestedPolicy;
      if (resolved.isEmpty) {
        return null;
      }
      bool enabled(String key) {
        final Object? value = resolved[key];
        return value is bool ? value : true;
      }

      final bool personalLoginEnabled = enabled('personalLoginEnabled');
      final bool enterpriseLoginEnabled = enabled('enterpriseLoginEnabled');
      return IamAccountScopePolicy(
        personalLoginEnabled: personalLoginEnabled,
        enterpriseLoginEnabled: enterpriseLoginEnabled,
        personalRegistrationEnabled:
            personalLoginEnabled && enabled('personalRegistrationEnabled'),
        enterpriseRegistrationEnabled:
            enterpriseLoginEnabled && enabled('enterpriseRegistrationEnabled'),
      );
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async {
    try {
      _restoreBootstrapCredentials();
      final iam.SdkWorkResourceResponse? response = await _client.auth
          .sessionsCreate(
            iam.AppbaseSessionCreateCommand(
              grantType: 'password',
              account: account,
              loginScope: loginScope,
              password: password,
            ),
          );
      return _normalizeResource(response);
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(error);
    }
  }

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) async {
    try {
      _restoreBootstrapCredentials();
      final iam.SdkWorkResourceResponse? response = await _client.auth
          .sessionsLoginContextSelectionCreate(<String, Object?>{
            'continuationToken': challenge.continuationToken,
            'loginScope': 'TENANT',
          });
      final SessionCredentials session = _normalizeResource(response);
      if (session.loginScope != 'TENANT' || session.organizationId != '0') {
        throw SessionFailure.invalidResponse;
      }
      return session;
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(
        error,
        unauthorized: SessionFailure.unauthenticated,
      );
    }
  }

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) async {
    final String normalizedOrganizationId = organizationId.trim();
    if (!iam_auth.isIamLoginEligibleOrganizationId(normalizedOrganizationId) ||
        challenge.organization(normalizedOrganizationId) == null) {
      throw SessionFailure.invalidResponse;
    }
    try {
      _restoreBootstrapCredentials();
      final Map<String, String> body = iam_auth
          .buildOrganizationLoginContextSelectionBody(
            challenge.continuationToken,
            normalizedOrganizationId,
          );
      final iam.SdkWorkResourceResponse? response = await _client.auth
          .sessionsLoginContextSelectionCreate(body);
      final SessionCredentials session = _normalizeResource(response);
      if (session.organizationId != normalizedOrganizationId) {
        throw SessionFailure.invalidResponse;
      }
      return session;
    } catch (error) {
      if (error is SessionFailure) rethrow;
      throw classifySessionFailure(
        error,
        unauthorized: SessionFailure.unauthenticated,
      );
    }
  }

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) async {
    try {
      _client.setAuthToken(candidate.authToken);
      _client.setAccessToken(candidate.accessToken);
      final iam.SdkWorkResourceResponse? response = await _client.auth
          .sessionsCurrentRetrieve();
      return _normalizeResource(
        response,
        fallbackRefreshToken: candidate.refreshToken,
      );
    } catch (error) {
      throw classifySessionFailure(
        error,
        unauthorized: SessionFailure.unauthenticated,
      );
    }
  }

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) async {
    final String? refreshToken = current.refreshToken;
    if (refreshToken == null) {
      throw SessionFailure.unauthenticated;
    }
    try {
      final iam.SdkWorkCommandResponse? response = await _client.auth
          .sessionsRefresh(<String, Object?>{'refreshToken': refreshToken});
      return _normalizeCommand(response, fallbackRefreshToken: refreshToken);
    } catch (error) {
      throw classifySessionFailure(
        error,
        unauthorized: SessionFailure.unauthenticated,
      );
    }
  }

  @override
  Future<void> logout(String refreshToken) async {
    try {
      await _client.auth.sessionsCurrentLogout(
        iam.SessionsCurrentLogoutRequest(refreshToken: refreshToken),
      );
    } catch (error) {
      throw classifySessionFailure(error);
    }
  }

  SessionCredentials _normalizeResource(
    iam.SdkWorkResourceResponse? response, {
    String? fallbackRefreshToken,
  }) {
    if (response == null || response.code < 200 || response.code >= 300) {
      throw SessionFailure.invalidResponse;
    }
    return _credentialsFromData(
      response.data,
      fallbackRefreshToken: fallbackRefreshToken,
    );
  }

  SessionCredentials _normalizeCommand(
    iam.SdkWorkCommandResponse? response, {
    String? fallbackRefreshToken,
  }) {
    if (response == null || response.code < 200 || response.code >= 300) {
      throw SessionFailure.invalidResponse;
    }
    return _credentialsFromData(
      response.data,
      fallbackRefreshToken: fallbackRefreshToken,
    );
  }

  SessionCredentials _credentialsFromData(
    Object? data, {
    String? fallbackRefreshToken,
  }) {
    final Map<String, Object?> payload = _asMap(data);
    final LoginContextSelectionChallenge? challenge = _challenge(payload);
    if (challenge != null) {
      throw ContextSelectionFailure(challenge: challenge);
    }
    final Map<String, Object?> item = _asMap(payload['item']);
    final Map<String, Object?> session = _asMap(payload['session']);
    final Map<String, Object?> context = _asMap(payload['context']);
    final Map<String, Object?> user = <String, Object?>{
      ..._asMap(item['user']),
      ..._asMap(payload['user']),
    };
    final Map<String, Object?> root = <String, Object?>{
      ...session,
      ...context,
      ...item,
      ...payload,
    };
    final String? accessToken = _readString(root, const <String>[
      'accessToken',
      'access_token',
    ]);
    final String? authToken = _readString(root, const <String>[
      'authToken',
      'auth_token',
    ]);
    final String? userId =
        _readString(root, const <String>['userId', 'user_id']) ??
        _readString(user, const <String>['userId', 'user_id', 'id']);
    final String? tenantId =
        _readString(root, const <String>['tenantId', 'tenant_id']) ??
        _readString(user, const <String>['tenantId', 'tenant_id']);
    final String? loginScope = _readString(root, const <String>[
      'loginScope',
      'login_scope',
    ]);
    final String? organizationId = _readString(root, const <String>[
          'organizationId',
          'organization_id',
        ]) ??
        (loginScope == 'TENANT' ? '0' : null);
    final String? sessionId = _readString(root, const <String>[
      'sessionId',
      'session_id',
    ]);
    if (accessToken == null ||
        authToken == null ||
        userId == null ||
        tenantId == null ||
        organizationId == null ||
        loginScope == null ||
        sessionId == null) {
      throw SessionFailure.invalidResponse;
    }
    try {
      return SessionCredentials.normalized(
        accessToken: accessToken,
        authToken: authToken,
        userId: userId,
        tenantId: tenantId,
        organizationId: organizationId,
        loginScope: loginScope,
        sessionId: sessionId,
        // Optional presentation metadata IAM reports alongside the session.
        // Absent values stay null; nothing is inferred from ids.
        organizationName:
            _readString(context, const <String>[
              'organizationName',
              'organization_name',
            ]) ??
            _readString(root, const <String>[
              'organizationName',
              'organization_name',
            ]),
        sessionExpiresAt: _parseDateTime(
          _readString(root, const <String>['expiresAt', 'expires_at']),
        ),
        userDisplayName: _readString(user, const <String>[
          'displayName',
          'display_name',
          'name',
        ]),
        refreshToken:
            _readString(root, const <String>[
              'refreshToken',
              'refresh_token',
            ]) ??
            fallbackRefreshToken,
      );
    } on FormatException {
      throw SessionFailure.invalidResponse;
    }
  }

  LoginContextSelectionChallenge? _challenge(Map<String, Object?> payload) {
    final List<Map<String, Object?>> candidates = <Map<String, Object?>>[
      payload,
      _asMap(payload['item']),
      _asMap(payload['data']),
    ];
    for (final Map<String, Object?> candidate in candidates) {
      final iam_auth.IamLoginContextSelectionChallenge? parsed;
      try {
        parsed = iam_auth.parseIamLoginContextSelectionChallenge(candidate);
      } on FormatException {
        throw SessionFailure.invalidResponse;
      }
      if (parsed == null) continue;
      final Set<String> organizationIds = <String>{};
      final List<LoginContextOrganizationChoice> organizations =
          <LoginContextOrganizationChoice>[];
      for (final iam_auth.IamLoginContextOrganizationChoice choice
          in parsed.organizations) {
        if (!organizationIds.add(choice.organizationId)) {
          throw SessionFailure.invalidResponse;
        }
        organizations.add(
          LoginContextOrganizationChoice(
            organizationId: choice.organizationId,
            displayName: choice.displayName,
            name: choice.name,
          ),
        );
      }
      return LoginContextSelectionChallenge(
        challengeType: parsed.challengeType,
        continuationToken: parsed.continuationToken,
        organizations: List<LoginContextOrganizationChoice>.unmodifiable(
          organizations,
        ),
      );
    }
    return null;
  }

  static Map<String, Object?> _asMap(Object? value) {
    if (value is Map<String, Object?>) return value;
    if (value is Map) {
      return value.map(
        (Object? key, Object? item) =>
            MapEntry<String, Object?>(key.toString(), item),
      );
    }
    return <String, Object?>{};
  }

  static String? _readString(Map<String, Object?> source, List<String> keys) {
    for (final String key in keys) {
      final Object? value = source[key];
      if (value is String && value.trim().isNotEmpty) return value.trim();
    }
    return null;
  }

  static DateTime? _parseDateTime(String? value) {
    if (value == null) return null;
    return DateTime.tryParse(value)?.toUtc();
  }
}
