import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

void main() {
  final ShellMessages messages = EnterpriseAdminLocalizations(
    const ShellMessagesEnUs(),
  ).messages;

  testWidgets(
    'multiple organizations require an explicit choice and one call',
    (WidgetTester tester) async {
      final _FakeIam iam = _FakeIam();
      final LoginController controller = await _pumpLogin(tester, iam: iam);

      await _signIn(tester);
      await tester.pumpAndSettle();

      expect(find.byType(OrganizationSelectionPage), findsOneWidget);
      expect(find.text('Operations'), findsOneWidget);
      expect(find.text('Engineering'), findsOneWidget);
      expect(find.textContaining('Personal'), findsNothing);
      expect(find.textContaining('continuation-token'), findsNothing);
      final RadioGroup<String> group = tester.widget<RadioGroup<String>>(
        find.byWidgetPredicate((Widget widget) => widget is RadioGroup<String>),
      );
      expect(group.groupValue, isNull);
      final FilledButton continueButton = tester.widget<FilledButton>(
        find.widgetWithText(
          FilledButton,
          messages.auth_organizationSelectionContinue,
        ),
      );
      expect(continueButton.onPressed, isNull);
      expect(iam.continuationCalls, 0);
      final Completer<SessionCredentials> completion =
          Completer<SessionCredentials>();
      final Completer<void> started = Completer<void>();
      iam.continuationGate = completion.future;
      iam.continuationStarted = started;
      await tester.tap(find.text('Engineering'));
      await tester.pump();
      await tester.tap(
        find.widgetWithText(
          FilledButton,
          messages.auth_organizationSelectionContinue,
        ),
      );
      await started.future;
      await tester.pump();

      expect(find.byType(LinearProgressIndicator), findsOneWidget);
      expect(
        find.text(messages.auth_organizationSelectionContinuing),
        findsOneWidget,
      );
      expect(iam.continuationCalls, 1);
      expect(iam.requestedOrganizationId, 'organization-2');

      completion.complete(_credentials(organizationId: 'organization-2'));
      await tester.pumpAndSettle();

      expect(controller.busy, isFalse);
      expect(controller.requiresOrganizationSelection, isFalse);
      expect(iam.continuationCalls, 1);
      expect(find.byType(OrganizationSelectionPage), findsNothing);
      final TextFormField password = tester.widget<TextFormField>(
        find.byType(TextFormField).last,
      );
      expect(password.controller?.text, isEmpty);
    },
  );

  testWidgets('empty organization choices offer only a return to sign-in', (
    WidgetTester tester,
  ) async {
    final _FakeIam iam = _FakeIam(emptyChoices: true);
    final LoginController controller = await _pumpLogin(tester, iam: iam);

    await _signIn(tester);
    await tester.pumpAndSettle();

    expect(
      find.text(messages.auth_organizationSelectionEmptyTitle),
      findsOneWidget,
    );
    expect(find.byType(RadioGroup<String>), findsNothing);
    expect(iam.continuationCalls, 0);

    await tester.tap(
      find.widgetWithText(
        OutlinedButton,
        messages.auth_organizationSelectionBack,
      ),
    );
    await tester.pumpAndSettle();

    expect(controller.requiresOrganizationSelection, isFalse);
    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.byType(OrganizationSelectionPage), findsNothing);
  });

  testWidgets(
    'sanitized continuation failure keeps choices and supports retry',
    (WidgetTester tester) async {
      final _FakeIam iam = _FakeIam()
        ..continuationError = const OfflineFailure();
      await _pumpLogin(tester, iam: iam);
      await _signIn(tester);
      await tester.pumpAndSettle();

      await tester.tap(find.text('Operations'));
      await tester.pump();
      await tester.tap(
        find.widgetWithText(
          FilledButton,
          messages.auth_organizationSelectionContinue,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(messages.auth_errorOffline), findsOneWidget);
      expect(find.text('Operations'), findsOneWidget);
      expect(find.text('Engineering'), findsOneWidget);
      expect(iam.continuationCalls, 1);

      iam.continuationError = null;
      await tester.tap(find.text(messages.states_retry));
      await tester.pumpAndSettle();

      expect(iam.continuationCalls, 2);
      expect(iam.requestedOrganizationId, 'organization-1');
      expect(find.byType(OrganizationSelectionPage), findsNothing);
    },
  );
}

Future<LoginController> _pumpLogin(
  WidgetTester tester, {
  required _FakeIam iam,
}) async {
  final EnterpriseAdminSessionService session = EnterpriseAdminSessionService(
    iam: iam,
    storage: _MemoryStorage(),
    tokens: _RecordingTokens(),
  );
  final LoginController controller = LoginController(session);
  addTearDown(controller.dispose);
  addTearDown(session.dispose);
  await tester.pumpWidget(
    MaterialApp(
      locale: const Locale('en', 'US'),
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        EnterpriseAdminLocalizationsDelegate(),
      ],
      supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
      home: LoginPage(controller: controller),
    ),
  );
  return controller;
}

Future<void> _signIn(WidgetTester tester) async {
  await tester.enterText(find.byType(TextFormField).at(0), 'user@example.test');
  await tester.enterText(find.byType(TextFormField).at(1), 'password');
  await tester.tap(find.byType(FilledButton));
  await tester.pumpAndSettle();
}

class _FakeIam implements IamSessionPort {
  _FakeIam({this.emptyChoices = false});

  final bool emptyChoices;
  SessionFailure? continuationError;
  Future<SessionCredentials>? continuationGate;
  Completer<void>? continuationStarted;
  int continuationCalls = 0;
  String? requestedOrganizationId;

  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) async => throw ContextSelectionFailure(
    challenge: LoginContextSelectionChallenge(
      challengeType: 'LOGIN_CONTEXT_SELECTION',
      continuationToken: 'continuation-token',
      organizations: emptyChoices
          ? const <LoginContextOrganizationChoice>[]
          : const <LoginContextOrganizationChoice>[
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

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) async {
    continuationCalls++;
    requestedOrganizationId = organizationId;
    continuationStarted?.complete();
    final SessionFailure? error = continuationError;
    if (error != null) throw error;
    return continuationGate ?? _credentials(organizationId: organizationId);
  }

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) async {
    continuationCalls++;
    final SessionFailure? error = continuationError;
    if (error != null) throw error;
    return continuationGate ?? _credentials(organizationId: '0', loginScope: 'TENANT');
  }

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) async =>
      candidate;

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) async =>
      current;

  @override
  Future<void> logout(String refreshToken) async {}
}

class _MemoryStorage implements SessionStorage {
  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String value) async => this.value = value;

  @override
  Future<void> clear() async => value = null;
}

class _RecordingTokens implements SessionTokenSynchronizer {
  @override
  void installSession(SessionCredentials session) {}

  @override
  void clearSession() {}
}

SessionCredentials _credentials({
  required String organizationId,
  String loginScope = 'ORGANIZATION',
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
          }),
        ),
      )
      .replaceAll('=', '');
  return SessionCredentials.normalized(
    accessToken: 'header.$encoded.signature',
    authToken: 'header.$encoded.signature',
    tenantId: 'tenant-1',
    userId: 'user-1',
    organizationId: organizationId,
    loginScope: loginScope,
    sessionId: 'session-1',
  );
}
