import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_iam_app_sdk/sdkwork_iam_app_sdk.dart' as iam;

void main() {
  test(
    'password login parses official organization choices with bootstrap only',
    () async {
      final _Server server = await _Server.start();
      addTearDown(server.close);
      server.responses.add(<String, Object?>{
        'code': 200,
        'data': <String, Object?>{
          'item': <String, Object?>{
            'challengeType': 'ORGANIZATION_SELECTION',
            'continuationToken': 'continuation-token',
            'organizations': <Object?>[
              <String, Object?>{
                'organization_id': 'organization-1',
                'display_name': 'Operations',
              },
              <String, Object?>{'id': '0', 'displayName': 'Personal'},
            ],
          },
        },
        'traceId': 'trace-1',
      });
      final iam.SdkworkAppClient client = iam.SdkworkAppClient.withBaseUrl(
        baseUrl: server.baseUrl,
        authToken: 'stale-auth-token',
        accessToken: 'stale-access-token',
      );
      int bootstrapResets = 0;
      final IamSessionAdapter adapter = IamSessionAdapter(
        client,
        restoreBootstrapCredentials: () {
          bootstrapResets++;
          client.setAuthToken('');
          client.setAccessToken('bootstrap-token');
        },
      );

      ContextSelectionFailure? failure;
      try {
        await adapter.login(account: 'user@example.test', password: 'password');
      } on ContextSelectionFailure catch (error) {
        failure = error;
      }

      expect(failure, isNotNull);
      expect(failure?.challenge?.challengeType, 'ORGANIZATION_SELECTION');
      expect(
        failure?.challenge?.organizations.map(
          (LoginContextOrganizationChoice choice) => choice.organizationId,
        ),
        <String>['organization-1'],
      );
      expect(failure?.challenge?.organizations.single.label, 'Operations');
      expect(bootstrapResets, 1);
      expect(server.requests, hasLength(1));
      final _Request request = server.requests.single;
      expect(request.path, endsWith('/auth/sessions'));
      expect(request.headers['access-token'], 'bootstrap-token');
      expect(request.headers['authorization'], isNull);
      expect(request.headers['x-organization-id'], isNull);
      expect(request.headers.toString(), isNot(contains('continuation-token')));
    },
  );

  test(
    'continuation uses canonical operation and never installs its credential',
    () async {
      final _Server server = await _Server.start();
      addTearDown(server.close);
      server.responses.add(_sessionResponse('organization-2'));
      final iam.SdkworkAppClient client = iam.SdkworkAppClient.withBaseUrl(
        baseUrl: server.baseUrl,
        authToken: 'stale-auth-token',
        accessToken: 'stale-access-token',
      );
      final IamSessionAdapter adapter = IamSessionAdapter(
        client,
        restoreBootstrapCredentials: () {
          client.setAuthToken('');
          client.setAccessToken('bootstrap-token');
        },
      );
      const LoginContextSelectionChallenge challenge =
          LoginContextSelectionChallenge(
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
          );

      final SessionCredentials session = await adapter.continueWithOrganization(
        challenge: challenge,
        organizationId: 'organization-2',
      );

      expect(session.organizationId, 'organization-2');
      expect(session.loginScope, 'ORGANIZATION');
      expect(server.requests, hasLength(1));
      final _Request request = server.requests.single;
      expect(request.path, endsWith('/auth/sessions/login_context_selection'));
      expect(request.body, <String, Object?>{
        'continuationToken': 'continuation-token',
        'loginScope': 'ORGANIZATION',
        'organizationId': 'organization-2',
      });
      expect(request.headers['access-token'], 'bootstrap-token');
      expect(request.headers['authorization'], isNull);
      expect(request.headers['x-organization-id'], isNull);
      expect(request.headers.toString(), isNot(contains('stale-auth-token')));
      expect(request.headers.toString(), isNot(contains('stale-access-token')));
    },
  );

  test(
    'continuation rejects personal or unoffered organizations before dispatch',
    () async {
      final _Server server = await _Server.start();
      addTearDown(server.close);
      final iam.SdkworkAppClient client = iam.SdkworkAppClient.withBaseUrl(
        baseUrl: server.baseUrl,
      );
      int bootstrapResets = 0;
      final IamSessionAdapter adapter = IamSessionAdapter(
        client,
        restoreBootstrapCredentials: () => bootstrapResets++,
      );
      const LoginContextSelectionChallenge challenge =
          LoginContextSelectionChallenge(
            challengeType: 'LOGIN_CONTEXT_SELECTION',
            continuationToken: 'continuation-token',
            organizations: <LoginContextOrganizationChoice>[
              LoginContextOrganizationChoice(organizationId: 'organization-1'),
            ],
          );

      for (final String organizationId in <String>['0', 'organization-2']) {
        await expectLater(
          adapter.continueWithOrganization(
            challenge: challenge,
            organizationId: organizationId,
          ),
          throwsA(same(SessionFailure.invalidResponse)),
        );
      }
      expect(bootstrapResets, 0);
      expect(server.requests, isEmpty);
    },
  );

  test('duplicate organization choices fail closed', () async {
    final _Server server = await _Server.start();
    addTearDown(server.close);
    server.responses.add(<String, Object?>{
      'code': 200,
      'data': <String, Object?>{
        'challengeType': 'LOGIN_CONTEXT_SELECTION',
        'continuationToken': 'continuation-token',
        'organizations': <Object?>[
          <String, Object?>{'organizationId': 'organization-1'},
          <String, Object?>{'organizationId': 'organization-1'},
        ],
      },
      'traceId': 'trace-1',
    });
    final iam.SdkworkAppClient client = iam.SdkworkAppClient.withBaseUrl(
      baseUrl: server.baseUrl,
    )..setAccessToken('bootstrap-token');
    final IamSessionAdapter adapter = IamSessionAdapter(
      client,
      restoreBootstrapCredentials: () {},
    );

    await expectLater(
      adapter.login(account: 'user@example.test', password: 'password'),
      throwsA(same(SessionFailure.invalidResponse)),
    );
  });

  test(
    'continuation rejects a final session for another organization',
    () async {
      final _Server server = await _Server.start();
      addTearDown(server.close);
      server.responses.add(_sessionResponse('organization-1'));
      final iam.SdkworkAppClient client = iam.SdkworkAppClient.withBaseUrl(
        baseUrl: server.baseUrl,
      )..setAccessToken('bootstrap-token');
      final IamSessionAdapter adapter = IamSessionAdapter(
        client,
        restoreBootstrapCredentials: () {},
      );
      const LoginContextSelectionChallenge challenge =
          LoginContextSelectionChallenge(
            challengeType: 'LOGIN_CONTEXT_SELECTION',
            continuationToken: 'continuation-token',
            organizations: <LoginContextOrganizationChoice>[
              LoginContextOrganizationChoice(organizationId: 'organization-2'),
            ],
          );

      await expectLater(
        adapter.continueWithOrganization(
          challenge: challenge,
          organizationId: 'organization-2',
        ),
        throwsA(same(SessionFailure.invalidResponse)),
      );
    },
  );
}

Map<String, Object?> _sessionResponse(String organizationId) {
  final Map<String, Object?> claims = <String, Object?>{
    'tenant_id': 'tenant-1',
    'organization_id': organizationId,
    'login_scope': 'ORGANIZATION',
    'user_id': 'user-1',
    'session_id': 'session-1',
  };
  final String encoded = base64Url
      .encode(utf8.encode(jsonEncode(claims)))
      .replaceAll('=', '');
  return <String, Object?>{
    'code': 200,
    'data': <String, Object?>{
      'item': <String, Object?>{
        'accessToken': 'header.$encoded.signature',
        'authToken': 'header.$encoded.signature',
        'refreshToken': 'refresh-token',
        'tenantId': 'tenant-1',
        'userId': 'user-1',
        'organizationId': organizationId,
        'loginScope': 'ORGANIZATION',
        'sessionId': 'session-1',
      },
    },
    'traceId': 'trace-1',
  };
}

class _Server {
  _Server(this._server) {
    _subscription = _server.listen((HttpRequest request) async {
      final String body = await utf8.decoder.bind(request).join();
      final Map<String, String> headers = <String, String>{};
      request.headers.forEach((String name, List<String> values) {
        headers[name.toLowerCase()] = values.join(',');
      });
      requests.add(
        _Request(
          path: request.uri.path,
          headers: headers,
          body: body.isEmpty ? null : jsonDecode(body) as Map<String, Object?>,
        ),
      );
      request.response.headers.contentType = ContentType.json;
      request.response.write(jsonEncode(responses.removeAt(0)));
      await request.response.close();
    });
  }

  final HttpServer _server;
  late final StreamSubscription<HttpRequest> _subscription;
  final List<Map<String, Object?>> responses = <Map<String, Object?>>[];
  final List<_Request> requests = <_Request>[];

  String get baseUrl => 'http://127.0.0.1:${_server.port}';

  static Future<_Server> start() async =>
      _Server(await HttpServer.bind(InternetAddress.loopbackIPv4, 0));

  Future<void> close() async {
    await _subscription.cancel();
    await _server.close(force: true);
  }
}

class _Request {
  const _Request({
    required this.path,
    required this.headers,
    required this.body,
  });

  final String path;
  final Map<String, String> headers;
  final Map<String, Object?>? body;
}
