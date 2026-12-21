import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:drive_uploader_composed/drive_uploader_composed.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

void main() {
  group('401 recovery', () {
    test(
      'concurrent idempotent reads share one refresh and replay once',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await harness.service.login(
          account: 'user@example.test',
          password: 'password',
        );
        harness.iam.refreshGate = Completer<SessionCredentials>();

        int firstCalls = 0;
        int secondCalls = 0;
        Future<String> firstRead() =>
            harness.recovery.execute<String>(() async {
              firstCalls++;
              if (firstCalls == 1) throw const UnauthenticatedFailure();
              return 'first';
            }, replayAfterRefresh: true);
        Future<String> secondRead() =>
            harness.recovery.execute<String>(() async {
              secondCalls++;
              if (secondCalls == 1) throw const UnauthenticatedFailure();
              return 'second';
            }, replayAfterRefresh: true);

        final Future<List<String>> pending = Future.wait<String>(
          <Future<String>>[firstRead(), secondRead()],
        );
        await Future<void>.delayed(Duration.zero);
        expect(harness.iam.refreshCalls, 1);
        harness.iam.refreshGate!.complete(harness.iam.refreshed);

        expect(await pending, <String>['first', 'second']);
        expect(firstCalls, 2);
        expect(secondCalls, 2);
        expect(harness.tokens.installCount, 2);
        expect(harness.tokens.clearCount, 0);
        expect(harness.storage.value, harness.iam.refreshed.toJson());
      },
    );

    test(
      'mutations refresh but rethrow the original failure without replay',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await harness.service.login(
          account: 'user@example.test',
          password: 'password',
        );
        final UnauthenticatedFailure original = UnauthenticatedFailure();
        int calls = 0;

        await expectLater(
          harness.recovery.execute<void>(() async {
            calls++;
            throw original;
          }, isUnauthorized: (Object error) => identical(error, original)),
          throwsA(same(original)),
        );
        expect(calls, 1);
        expect(harness.iam.refreshCalls, 1);
        expect(harness.service.isAuthenticated, isTrue);
      },
    );

    test(
      'Drive uploads refresh but never replay the uploader mutation',
      () async {
        final _Harness harness = _Harness();
        addTearDown(harness.service.dispose);
        await harness.service.login(
          account: 'user@example.test',
          password: 'password',
        );
        final _UnauthorizedUploader uploader = _UnauthorizedUploader();
        final DriveAttachmentUploader adapter = DriveAttachmentUploader(
          _FakeDriveAppClient(uploader),
          recovery: harness.recovery,
        );

        await expectLater(
          adapter.upload(
            SelectedFile(
              bytes: Uint8List(0),
              contentType: 'application/pdf',
              fileName: 'invoice.pdf',
            ),
          ),
          throwsA(isA<UploadRejectedFailure>()),
        );
        expect(uploader.calls, 0);
        expect(harness.iam.refreshCalls, 0);

        await expectLater(
          adapter.upload(
            SelectedFile(
              bytes: Uint8List.fromList(<int>[1]),
              contentType: 'application/pdf',
              fileName: 'invoice.pdf',
            ),
          ),
          throwsA(isA<UploadUnauthorizedFailure>()),
        );
        expect(uploader.calls, 1);
        expect(harness.iam.refreshCalls, 1);
      },
    );

    test(
      'a second replayed 401 invalidates and clears every local surface',
      () async {
        int sensitiveStateClears = 0;
        final _Harness harness = _Harness(
          clearSensitiveState: () async {
            sensitiveStateClears++;
          },
        );
        addTearDown(harness.service.dispose);
        await harness.service.login(
          account: 'user@example.test',
          password: 'password',
        );
        int calls = 0;

        await expectLater(
          harness.recovery.execute<void>(() async {
            calls++;
            throw const UnauthenticatedFailure();
          }, replayAfterRefresh: true),
          throwsA(isA<UnauthenticatedFailure>()),
        );
        expect(calls, 2);
        expect(harness.iam.refreshCalls, 1);
        expect(harness.service.isAuthenticated, isFalse);
        expect(harness.storage.value, isNull);
        expect(harness.tokens.clearCount, 1);
        expect(sensitiveStateClears, 1);
      },
    );

    test('non-401 failures do not refresh or clear the session', () async {
      final _Harness harness = _Harness();
      addTearDown(harness.service.dispose);
      await harness.service.login(
        account: 'user@example.test',
        password: 'password',
      );
      final StateError original = StateError('HTTP 409: conflict');

      await expectLater(
        harness.recovery.execute<void>(() async => throw original),
        throwsA(same(original)),
      );
      expect(harness.iam.refreshCalls, 0);
      expect(harness.tokens.clearCount, 0);
      expect(harness.service.isAuthenticated, isTrue);
    });

    test('refresh failure clears local state and never replays', () async {
      final _Harness harness = _Harness();
      addTearDown(harness.service.dispose);
      await harness.service.login(
        account: 'user@example.test',
        password: 'password',
      );
      harness.iam.refreshError = const OfflineFailure();
      int calls = 0;

      await expectLater(
        harness.recovery.execute<void>(() async {
          calls++;
          throw const UnauthenticatedFailure();
        }, replayAfterRefresh: true),
        throwsA(isA<OfflineFailure>()),
      );
      expect(calls, 1);
      expect(harness.iam.refreshCalls, 1);
      expect(harness.service.isAuthenticated, isFalse);
      expect(harness.storage.value, isNull);
      expect(harness.tokens.clearCount, 1);
    });
  });
}

class _Harness {
  _Harness({Future<void> Function()? clearSensitiveState})
    : iam = _FakeIam(),
      storage = _MemorySessionStorage(),
      tokens = _RecordingTokenSynchronizer() {
    service = EnterpriseAdminSessionService(
      iam: iam,
      storage: storage,
      tokens: tokens,
      clearSensitiveState: clearSensitiveState,
    );
    recovery = SessionRecoveryCoordinator(service);
  }

  late final _FakeIam iam;
  late final _MemorySessionStorage storage;
  late final _RecordingTokenSynchronizer tokens;
  late final EnterpriseAdminSessionService service;
  late final SessionRecoveryCoordinator recovery;
}

class _FakeIam implements IamSessionPort {
  final SessionCredentials initial = _credentials('initial');
  final SessionCredentials refreshed = _credentials('refreshed');
  int refreshCalls = 0;
  Completer<SessionCredentials>? refreshGate;
  SessionFailure? refreshError;

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async => initial;

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) async => _credentials('continued');

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) async => _credentials('continued');

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) async =>
      candidate;

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) async {
    refreshCalls++;
    final SessionFailure? error = refreshError;
    if (error != null) throw error;
    final Completer<SessionCredentials>? gate = refreshGate;
    if (gate != null) return gate.future;
    return refreshed;
  }

  @override
  Future<void> logout(String refreshToken) async {}
}

class _MemorySessionStorage implements SessionStorage {
  String? value;
  int clearCalls = 0;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String value) async => this.value = value;

  @override
  Future<void> clear() async {
    value = null;
    clearCalls++;
  }
}

class _RecordingTokenSynchronizer implements SessionTokenSynchronizer {
  int installCount = 0;
  int clearCount = 0;
  SessionCredentials? installed;

  @override
  void installSession(SessionCredentials session) {
    installed = session;
    installCount++;
  }

  @override
  void clearSession() {
    installed = null;
    clearCount++;
  }
}

class _FakeDriveAppClient implements DriveAppClient {
  _FakeDriveAppClient(this.uploader);

  @override
  final DriveUploaderClient uploader;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _UnauthorizedUploader implements DriveUploaderClient {
  int calls = 0;

  @override
  Future<DriveUploaderUploadResult> uploadAttachment(
    DriveUploaderRequest request,
  ) async {
    calls++;
    throw DriveUploaderException('Unauthorized upload.', code: 401);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

SessionCredentials _credentials(String nonce) {
  final Map<String, Object?> claims = <String, Object?>{
    'tenant_id': 'tenant-1',
    'organization_id': 'organization-1',
    'login_scope': 'ORGANIZATION',
    'user_id': 'user-1',
    'session_id': 'session-1',
    'nonce': nonce,
  };
  final String encoded = base64Url
      .encode(utf8.encode(jsonEncode(claims)))
      .replaceAll('=', '');
  return SessionCredentials.normalized(
    accessToken: 'header.$encoded.signature',
    authToken: 'header.$encoded.signature',
    tenantId: 'tenant-1',
    userId: 'user-1',
    organizationId: 'organization-1',
    loginScope: 'ORGANIZATION',
    sessionId: 'session-1',
    refreshToken: 'refresh-$nonce',
  );
}
