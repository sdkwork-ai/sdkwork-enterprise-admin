import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile/auth_gate.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile/providers/app_dependencies.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile/routes/app_router.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

import '../support/app_test_support.dart';

void main() {
  test('canonical route ids dispatch to the mobile tab roots', () {
    expect(initialTabForRoute(null), 0);
    expect(initialTabForRoute('unregistered.route'), 0);
    expect(initialTabForRoute(EnterpriseAdminRouteCatalog.overviewId), 0);
    expect(initialTabForRoute(EnterpriseAdminRouteCatalog.componentsId), 1);
    expect(initialTabForRoute(EnterpriseAdminRouteCatalog.filesId), 2);
    expect(initialTabForRoute(EnterpriseAdminRouteCatalog.loginId), -1);
  });

  test('createAppRoute preserves settings and builds the guarded shell', () {
    final _RouteHarness harness = _RouteHarness();
    addTearDown(harness.dispose);
    const RouteSettings settings = RouteSettings(
      name: EnterpriseAdminRouteCatalog.filesId,
    );

    final Route<dynamic> route = createAppRoute(settings, harness.dependencies);

    expect(route, isA<MaterialPageRoute<void>>());
    expect(route.settings.name, EnterpriseAdminRouteCatalog.filesId);
  });

  testWidgets('app router dispatches every canonical route to its tab root', (
    WidgetTester tester,
  ) async {
    final _RouteHarness harness = _RouteHarness();
    addTearDown(harness.dispose);
    final Map<String, int> expectedTabs = <String, int>{
      EnterpriseAdminRouteCatalog.overviewId: 0,
      EnterpriseAdminRouteCatalog.componentsId: 1,
      EnterpriseAdminRouteCatalog.filesId: 2,
      EnterpriseAdminRouteCatalog.loginId: -1,
    };

    for (final MapEntry<String, int> entry in expectedTabs.entries) {
      await harness.pump(tester, routeName: entry.key);

      final AuthGate gate = tester.widget<AuthGate>(find.byType(AuthGate));
      expect(gate.initialTab, entry.value, reason: entry.key);
      expect(
        ModalRoute.of(tester.element(find.byType(AuthGate)))?.settings.name,
        entry.key,
      );
    }
  });
}

class _RouteHarness {
  _RouteHarness() {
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

  final FakeIamSessionPort iam = FakeIamSessionPort();
  final MemorySessionStorage storage = MemorySessionStorage();
  final RecordingTokenSynchronizer tokens = RecordingTokenSynchronizer();
  late final EnterpriseAdminSessionService session;
  late final AppDependencies dependencies;
  late final LoginController controller;

  Future<void> pump(WidgetTester tester, {required String routeName}) async {
    await tester.pumpWidget(
      AppDependenciesScope(
        dependencies: dependencies,
        loginController: controller,
        child: MaterialApp(
          key: ValueKey<String>(routeName),
          locale: const Locale('en', 'US'),
          localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            EnterpriseAdminLocalizationsDelegate(),
          ],
          supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
          initialRoute: routeName,
          onGenerateRoute: (RouteSettings settings) =>
              createAppRoute(settings, dependencies),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  void dispose() {
    controller.dispose();
    session.dispose();
  }
}
