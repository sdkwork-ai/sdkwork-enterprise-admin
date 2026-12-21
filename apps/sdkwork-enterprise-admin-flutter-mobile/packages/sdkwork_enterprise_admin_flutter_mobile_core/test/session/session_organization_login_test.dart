import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

void main() {
  group('dual login-scope session validation', () {
    test(
      'accepts coherent TENANT and ORGANIZATION claims and rejects contradictions',
      () {
        expect(
          _credentials(organizationId: '0', loginScope: 'TENANT').loginScope,
          'TENANT',
        );
        expect(
          () => _credentials(organizationId: '0', loginScope: 'ORGANIZATION'),
          throwsFormatException,
        );
        expect(
          () => SessionCredentials.normalized(
            accessToken: _token('organization-1', 'ORGANIZATION'),
            authToken: _token('organization-2', 'ORGANIZATION'),
            tenantId: 'tenant-1',
            userId: 'user-1',
            organizationId: 'organization-1',
            loginScope: 'ORGANIZATION',
            sessionId: 'session-1',
          ),
          throwsFormatException,
        );
        expect(
          () => SessionCredentials.normalized(
            accessToken: _token('organization-1', 'TENANT'),
            authToken: _token('organization-1', 'TENANT'),
            tenantId: 'tenant-1',
            userId: 'user-1',
            organizationId: 'organization-1',
            loginScope: 'TENANT',
            sessionId: 'session-1',
          ),
          throwsFormatException,
        );
      },
    );

    test(
      'valid cached TENANT state is validated by IAM before restoration',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        harness.storage.value = jsonEncode(<String, Object?>{
          'accessToken': _token('0', 'TENANT'),
          'authToken': _token('0', 'TENANT'),
          'tenantId': 'tenant-1',
          'userId': 'user-1',
          'organizationId': '0',
          'loginScope': 'TENANT',
          'sessionId': 'session-1',
        });

        await harness.service.initialize();

        expect(harness.iam.currentCalls, 1);
        expect(harness.service.isAuthenticated, isTrue);
        expect(harness.service.appContext?.loginScope, 'TENANT');
        expect(harness.service.appContext?.organizationId, '0');
        expect(harness.tokens.installCount, 1);
      },
    );
  });

  group('explicit organization continuation', () {
    test(
      'keeps choices pending and rejects sentinel or unoffered selections',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);

        await expectLater(
          harness.service.login(
            account: 'user@example.test',
            password: 'password',
          ),
          throwsA(isA<ContextSelectionFailure>()),
        );

        expect(harness.service.requiresOrganizationSelection, isTrue);
        expect(
          harness.service.organizationChoices.map(
            (LoginContextOrganizationChoice choice) => choice.organizationId,
          ),
          <String>['organization-1', 'organization-2'],
        );
        expect(harness.service.isAuthenticated, isFalse);
        expect(harness.service.appContext, isNull);
        expect(harness.storage.value, isNull);
        expect(harness.tokens.installCount, 0);
        expect(harness.iam.continuationCalls, 0);

        for (final String organizationId in <String>[
          '0',
          '',
          'organization-9',
        ]) {
          await expectLater(
            harness.service.continueWithOrganization(organizationId),
            throwsA(same(SessionFailure.invalidResponse)),
          );
        }
        expect(harness.iam.continuationCalls, 0);
        expect(harness.service.requiresOrganizationSelection, isTrue);
      },
    );

    test(
      'commits the explicit organization before installing both SDK tokens',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await _challenge(harness.service);
        final SessionCredentials selected = _credentials(
          nonce: 'selected',
          organizationId: 'organization-2',
        );
        harness.iam.continued = selected;

        await harness.service.continueWithOrganization('organization-2');

        expect(harness.iam.continuationCalls, 1);
        expect(harness.iam.requestedOrganizationId, 'organization-2');
        expect(harness.service.isAuthenticated, isTrue);
        expect(harness.service.requiresOrganizationSelection, isFalse);
        expect(harness.service.appContext?.organizationId, 'organization-2');
        expect(harness.service.appContext?.loginScope, 'ORGANIZATION');
        expect(harness.storage.value, selected.toJson());
        expect(harness.storage.value, isNot(contains('continuation-token')));
        expect(harness.tokens.installed, same(selected));
        expect(harness.tokens.installCount, 1);
      },
    );

    test('rejects a final session for a different organization', () async {
      final _Harness harness = _Harness();
      addTearDown(harness.service.dispose);
      await _challenge(harness.service);
      harness.iam.continued = _credentials(organizationId: 'organization-1');

      await expectLater(
        harness.service.continueWithOrganization('organization-2'),
        throwsA(same(SessionFailure.invalidResponse)),
      );

      expect(harness.service.isAuthenticated, isFalse);
      expect(harness.storage.value, isNull);
      expect(harness.tokens.installCount, 0);
      expect(harness.tokens.installed, isNull);
    });

    test(
      'persistence failure never installs continuation credentials',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await _challenge(harness.service);
        harness.storage.failWrites = true;

        await expectLater(
          harness.service.continueWithOrganization('organization-1'),
          throwsA(same(SessionFailure.unknown)),
        );

        expect(harness.service.isAuthenticated, isFalse);
        expect(harness.tokens.installCount, 0);
        expect(harness.tokens.installed, isNull);
        expect(harness.storage.value, isNull);
      },
    );

    test(
      'a transient failure permits retry without auto-selecting an organization',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await _challenge(harness.service);
        harness.iam.continuationError = const OfflineFailure();

        await expectLater(
          harness.service.continueWithOrganization('organization-1'),
          throwsA(same(SessionFailure.offline)),
        );
        expect(harness.service.requiresOrganizationSelection, isTrue);
        expect(harness.service.isAuthenticated, isFalse);
        expect(harness.tokens.installCount, 0);

        harness.iam.continuationError = null;
        await harness.service.continueWithOrganization('organization-1');
        expect(harness.iam.continuationCalls, 2);
        expect(harness.service.appContext?.organizationId, 'organization-1');
      },
    );

    test('cancellation discards the private challenge', () async {
      final _Harness harness = _Harness();
      addTearDown(harness.service.dispose);
      await _challenge(harness.service);

      await harness.service.cancelOrganizationSelection();

      expect(harness.service.requiresOrganizationSelection, isFalse);
      expect(harness.service.organizationChoices, isEmpty);
      await expectLater(
        harness.service.continueWithOrganization('organization-1'),
        throwsA(same(SessionFailure.contextSelectionRequired)),
      );
    });
  });

  group('organization context coherence', () {
    test(
      'restoration rejects an IAM response that changes organization',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        final SessionCredentials original = _credentials(
          organizationId: 'organization-1',
        );
        harness.storage.value = original.toJson();
        harness.iam.currentResult = _credentials(
          organizationId: 'organization-2',
        );

        await harness.service.initialize();

        expect(harness.service.isAuthenticated, isFalse);
        expect(harness.storage.value, isNull);
        expect(harness.tokens.installCount, 0);
      },
    );

    test('refresh rejects an IAM response that changes organization', () async {
      final _Harness harness = _Harness(challengeOnLogin: false);
      addTearDown(harness.service.dispose);
      await harness.service.login(
        account: 'user@example.test',
        password: 'password',
      );
      harness.iam.refreshed = _credentials(organizationId: 'organization-2');

      await expectLater(
        harness.service.refresh(),
        throwsA(same(SessionFailure.invalidResponse)),
      );

      expect(harness.service.isAuthenticated, isFalse);
      expect(harness.storage.value, isNull);
      expect(harness.tokens.installed, isNull);
    });
  });
}

Future<void> _challenge(EnterpriseAdminSessionService service) async {
  await expectLater(
    service.login(account: 'user@example.test', password: 'password'),
    throwsA(isA<ContextSelectionFailure>()),
  );
}

class _Harness {
  _Harness({bool challengeOnLogin = true})
    : iam = _FakeIam(challengeOnLogin: challengeOnLogin),
      storage = _MemoryStorage(),
      tokens = _RecordingTokens() {
    service = EnterpriseAdminSessionService(
      iam: iam,
      storage: storage,
      tokens: tokens,
    );
  }

  late final _FakeIam iam;
  late final _MemoryStorage storage;
  late final _RecordingTokens tokens;
  late final EnterpriseAdminSessionService service;
}

class _FakeIam implements IamSessionPort {
  _FakeIam({required this.challengeOnLogin});

  final bool challengeOnLogin;
  final SessionCredentials initial = _credentials(nonce: 'initial');
  SessionCredentials continued = _credentials(nonce: 'continued');
  SessionCredentials refreshed = _credentials(nonce: 'refreshed');
  SessionCredentials? currentResult;
  SessionFailure? continuationError;
  int continuationCalls = 0;
  int currentCalls = 0;
  String? requestedOrganizationId;

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async {
    if (!challengeOnLogin) return initial;
    throw const ContextSelectionFailure(
      challenge: LoginContextSelectionChallenge(
        challengeType: 'LOGIN_CONTEXT_SELECTION',
        continuationToken: 'continuation-token',
        organizations: <LoginContextOrganizationChoice>[
          LoginContextOrganizationChoice(
            organizationId: 'organization-1',
            displayName: 'Operations',
          ),
          LoginContextOrganizationChoice(
            organizationId: 'organization-2',
            displayName: 'Engineering',
          ),
        ],
      ),
    );
  }

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) async {
    continuationCalls++;
    requestedOrganizationId = organizationId;
    final SessionFailure? error = continuationError;
    if (error != null) throw error;
    return continued;
  }

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) async {
    continuationCalls++;
    final SessionFailure? error = continuationError;
    if (error != null) throw error;
    return _credentials(organizationId: '0', loginScope: 'TENANT');
  }

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) async {
    currentCalls++;
    return currentResult ?? candidate;
  }

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) async =>
      refreshed;

  @override
  Future<void> logout(String refreshToken) async {}
}

class _MemoryStorage implements SessionStorage {
  String? value;
  bool failWrites = false;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String value) async {
    if (failWrites) throw StateError('secure storage unavailable');
    this.value = value;
  }

  @override
  Future<void> clear() async => value = null;
}

class _RecordingTokens implements SessionTokenSynchronizer {
  SessionCredentials? installed;
  int installCount = 0;

  @override
  void installSession(SessionCredentials session) {
    installed = session;
    installCount++;
  }

  @override
  void clearSession() => installed = null;
}

SessionCredentials _credentials({
  String nonce = 'nonce',
  String organizationId = 'organization-1',
  String loginScope = 'ORGANIZATION',
}) => SessionCredentials.normalized(
  accessToken: _token(organizationId, loginScope, nonce: nonce),
  authToken: _token(organizationId, loginScope, nonce: nonce),
  tenantId: 'tenant-1',
  userId: 'user-1',
  organizationId: organizationId,
  loginScope: loginScope,
  sessionId: 'session-1',
  refreshToken: 'refresh-$nonce',
);

String _token(
  String organizationId,
  String loginScope, {
  String nonce = 'nonce',
}) {
  final String encoded = base64Url
      .encode(
        utf8.encode(
          jsonEncode(<String, Object?>{
            'tenant_id': 'tenant-1',
            'organization_id': organizationId,
            'login_scope': loginScope,
            'user_id': 'user-1',
            'session_id': 'session-1',
            'nonce': nonce,
          }),
        ),
      )
      .replaceAll('=', '');
  return 'header.$encoded.signature';
}
