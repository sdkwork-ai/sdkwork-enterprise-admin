import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile/auth_gate.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile/providers/app_dependencies.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';
import 'support/app_test_support.dart';

void main() {
  final ShellMessages messages = EnterpriseAdminLocalizations(
    const ShellMessagesEnUs(),
  ).messages;

  testWidgets('renders restoring state then sign-in for an empty store', (
    WidgetTester tester,
  ) async {
    final _TestApp app = _TestApp();
    addTearDown(app.dispose);
    app.storage.readGate = Completer<String?>();

    await app.pump(tester);

    expect(find.text(messages.states_loadingTitle), findsOneWidget);
    expect(find.byType(LoginPage), findsNothing);
    expect(app.iam.currentCalls, 0);

    app.storage.readGate!.complete(null);
    await tester.pumpAndSettle();

    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.text(messages.states_loadingTitle), findsNothing);
    expect(app.iam.currentCalls, 0);
  });

  testWidgets('renders the authenticated shell from the restored session', (
    WidgetTester tester,
  ) async {
    final SessionCredentials credentials = createTestSession(
      sessionExpiresAt: DateTime.utc(2027, 1, 2, 13, 45),
    );
    final _TestApp app = _TestApp(storedSession: credentials.toJson());
    addTearDown(app.dispose);
    app.iam.currentResult = credentials;

    await app.pump(tester);
    await tester.pumpAndSettle();

    expect(find.byType(MobileHome), findsOneWidget);
    expect(find.byType(LoginPage), findsNothing);
    expect(app.iam.currentCalls, 1);
    // Overview data is the real restored session context, not static copy.
    expect(find.text('Ada Lovelace'), findsOneWidget);
    expect(find.text('Operations'), findsOneWidget);
    expect(find.text('organization-1'), findsOneWidget);
    expect(find.text('tenant-1'), findsOneWidget);
    expect(find.text('session-1'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('standalone.development'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('standalone.development'), findsOneWidget);
    expect(find.text(messages.overview_unavailableValue), findsNothing);
  });

  testWidgets('rejected stored session fails closed to sign-in', (
    WidgetTester tester,
  ) async {
    final _TestApp app = _TestApp(storedSession: createTestSession().toJson());
    addTearDown(app.dispose);
    app.iam.currentFailure = SessionFailure.offline;

    await app.pump(tester);
    await tester.pumpAndSettle();

    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.byType(MobileHome), findsNothing);
    expect(app.storage.value, isNull);
    expect(app.tokens.installCount, 0);
  });

  testWidgets('login form validates and shows sanitized failures off-network', (
    WidgetTester tester,
  ) async {
    final _TestApp app = _TestApp();
    addTearDown(app.dispose);

    await app.pump(tester);
    await tester.pumpAndSettle();
    expect(find.byType(LoginPage), findsOneWidget);

    await tester.tap(find.byType(FilledButton));
    await tester.pump();

    expect(find.text(messages.auth_validationAccountRequired), findsOneWidget);
    expect(find.text(messages.auth_validationPasswordRequired), findsOneWidget);
    expect(app.iam.loginCalls, 0);

    app.iam.loginFailure = SessionFailure.invalidCredentials;
    await tester.enterText(
      find.byType(TextFormField).at(0),
      'user@example.test',
    );
    await tester.enterText(find.byType(TextFormField).at(1), 'wrong-password');
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();

    expect(app.iam.loginCalls, 1);
    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.text(messages.auth_errorInvalidCredentials), findsOneWidget);
    expect(find.byType(MobileHome), findsNothing);
  });

  testWidgets('login route keeps sign-in visible for an authenticated user', (
    WidgetTester tester,
  ) async {
    final SessionCredentials credentials = createTestSession();
    final _TestApp app = _TestApp(storedSession: credentials.toJson());
    addTearDown(app.dispose);
    app.iam.currentResult = credentials;

    await app.pump(tester, initialTab: -1);
    await tester.pumpAndSettle();

    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.byType(MobileHome), findsNothing);
  });
}

class _TestApp {
  _TestApp({String? storedSession})
    : iam = FakeIamSessionPort(),
      storage = MemorySessionStorage(storedSession) {
    session = EnterpriseAdminSessionService(
      iam: iam,
      storage: storage,
      tokens: tokens,
    );
    dependencies = createTestDependencies(
      session: session,
      config: createTestRuntimeConfig(),
    );
    controller = LoginController(session);
  }

  final FakeIamSessionPort iam;
  final MemorySessionStorage storage;
  final RecordingTokenSynchronizer tokens = RecordingTokenSynchronizer();
  late final EnterpriseAdminSessionService session;
  late final AppDependencies dependencies;
  late final LoginController controller;

  Future<void> pump(WidgetTester tester, {int initialTab = 0}) async {
    await tester.pumpWidget(
      AppDependenciesScope(
        dependencies: dependencies,
        loginController: controller,
        child: MaterialApp(
          locale: const Locale('en', 'US'),
          localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            EnterpriseAdminLocalizationsDelegate(),
          ],
          supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
          home: AuthGate(initialTab: initialTab),
        ),
      ),
    );
  }

  void dispose() {
    controller.dispose();
    session.dispose();
  }
}
