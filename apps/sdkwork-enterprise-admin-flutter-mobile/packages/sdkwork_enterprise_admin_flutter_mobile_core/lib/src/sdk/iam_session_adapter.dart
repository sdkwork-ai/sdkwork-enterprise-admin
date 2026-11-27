import 'package:sdkwork_iam_app_sdk/sdkwork_iam_app_sdk.dart' as iam;

import '../session/iam_session_port.dart';
import '../session/session_credentials.dart';
import '../session/session_failure.dart';

/// Generated IAM implementation of the application session port.
class IamSessionAdapter implements IamSessionPort {
  const IamSessionAdapter(this._client);

  final iam.SdkworkAppClient _client;

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
  }) async {
    try {
      final iam.SdkWorkResourceResponse? response = await _client.auth
          .sessionsCreate(
            iam.AppbaseSessionCreateCommand(
              grantType: 'password',
              account: account,
              password: password,
            ),
          );
      return _normalizeResource(response);
    } catch (error) {
      throw classifySessionFailure(error);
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
      return _normalizeCommand(
        response,
        fallbackRefreshToken: refreshToken,
      );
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
    final Map<String, Object?> user = _asMap(payload['user']);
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
    final String? organizationId = _readString(root, const <String>[
      'organizationId',
      'organization_id',
    ]);
    final String? loginScope = _readString(root, const <String>[
      'loginScope',
      'login_scope',
    ]);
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
      final String? challengeType = _readString(candidate, const <String>[
        'challengeType',
        'challenge_type',
      ]);
      if (challengeType == null ||
          (challengeType != 'LOGIN_CONTEXT_SELECTION' &&
              challengeType != 'ORGANIZATION_SELECTION')) {
        continue;
      }
      final String? continuationToken = _readString(candidate, const <String>[
        'continuationToken',
        'continuation_token',
      ]);
      if (continuationToken == null) {
        throw SessionFailure.invalidResponse;
      }
      final String validatedChallengeType = challengeType;
      return LoginContextSelectionChallenge(
        challengeType: validatedChallengeType,
        continuationToken: continuationToken,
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
}
