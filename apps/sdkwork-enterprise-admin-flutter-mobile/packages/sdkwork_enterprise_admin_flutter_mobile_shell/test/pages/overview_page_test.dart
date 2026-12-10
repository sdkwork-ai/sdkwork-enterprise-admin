import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

void main() {
  final ShellMessages messages = EnterpriseAdminLocalizations(
    const ShellMessagesEnUs(),
  ).messages;

  testWidgets('renders the real session projection with accessible rows', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    int componentsOpened = 0;
    int filesOpened = 0;

    await tester.pumpWidget(
      _app(
        OverviewPage(
          overview: _fullOverview(),
          onOpenComponents: () => componentsOpened++,
          onOpenFiles: () => filesOpened++,
        ),
      ),
    );

    try {
      expect(find.text(messages.overview_welcomeTitle), findsOneWidget);
      expect(
        find.text(
          messages.overview_welcomeNamedBody.replaceAll(
            '{name}',
            'Ada Lovelace',
          ),
        ),
        findsOneWidget,
      );
      expect(find.text(messages.overview_identityTitle), findsOneWidget);
      expect(find.text(messages.overview_userLabel), findsOneWidget);
      expect(find.text('Ada Lovelace'), findsOneWidget);
      expect(find.text('user-1'), findsOneWidget);
      expect(find.text('Operations'), findsOneWidget);
      expect(find.text('organization-1'), findsOneWidget);
      expect(find.text('tenant-1'), findsOneWidget);
      expect(find.text('session-1'), findsOneWidget);
      expect(find.text('ORGANIZATION'), findsOneWidget);
      expect(find.text('standalone.development'), findsOneWidget);
      expect(find.text('standalone'), findsOneWidget);
      expect(find.text('development'), findsOneWidget);
      expect(find.text('flutter-android'), findsOneWidget);
      expect(
        find.text(_expectedExpiry(tester, DateTime.utc(2027, 1, 2, 13, 45))),
        findsOneWidget,
      );
      expect(find.text(messages.overview_unavailableValue), findsNothing);
      expect(find.bySemanticsLabel('User: Ada Lovelace'), findsOneWidget);
    } finally {
      semantics.dispose();
    }

    await tester.drag(find.byType(ListView), const Offset(0, -700));
    await tester.pumpAndSettle();
    await tester.tap(find.text(messages.navigation_components));
    await tester.tap(find.text(messages.navigation_files));
    expect(componentsOpened, 1);
    expect(filesOpened, 1);
  });

  testWidgets('renders honest unavailable placeholders for absent values', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();

    await tester.pumpWidget(
      _app(
        OverviewPage(
          overview: _partialOverview(),
          onOpenComponents: () {},
          onOpenFiles: () {},
        ),
      ),
    );

    try {
      // Display name, organization name, and expiry are not reported by IAM.
      expect(find.text(messages.overview_unavailableValue), findsNWidgets(3));
      expect(
        find.bySemanticsLabel('User: ${messages.overview_unavailableValue}'),
        findsOneWidget,
      );
      expect(
        find.bySemanticsLabel(
          'Organization: ${messages.overview_unavailableValue}',
        ),
        findsOneWidget,
      );
      // Identifiers and the runtime profile are real and still rendered.
      expect(find.text('user-1'), findsOneWidget);
      expect(find.text('organization-1'), findsOneWidget);
      expect(find.text('tenant-1'), findsOneWidget);
      expect(find.text('session-1'), findsOneWidget);
      expect(find.text('cloud.production'), findsOneWidget);
      expect(find.text('flutter-ios'), findsOneWidget);
      expect(find.text(messages.overview_welcomeBody), findsOneWidget);
      expect(find.textContaining('Signed in as'), findsNothing);
    } finally {
      semantics.dispose();
    }
  });

  testWidgets('renders the unavailable state without a session projection', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      _app(OverviewPage(onOpenComponents: () {}, onOpenFiles: () {})),
    );

    expect(find.text(messages.overview_unavailableTitle), findsOneWidget);
    expect(find.text(messages.overview_unavailableBody), findsOneWidget);
    expect(find.text(messages.overview_userLabel), findsNothing);
    expect(find.text(messages.navigation_components), findsNothing);
  });
}

Widget _app(OverviewPage page) => MaterialApp(
  locale: const Locale('en', 'US'),
  theme: EnterpriseAdminTheme.light(),
  localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
    GlobalMaterialLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    EnterpriseAdminLocalizationsDelegate(),
  ],
  supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
  home: Scaffold(body: page),
);

String _expectedExpiry(WidgetTester tester, DateTime value) {
  final BuildContext context = tester.element(find.byType(OverviewPage));
  final MaterialLocalizations localizations = MaterialLocalizations.of(context);
  final DateTime local = value.toLocal();
  final String date = localizations.formatMediumDate(local);
  final String time = localizations.formatTimeOfDay(
    TimeOfDay.fromDateTime(local),
    alwaysUse24HourFormat: true,
  );
  return '$date $time';
}

SessionOverview _fullOverview() => SessionOverview(
  deploymentProfile: 'standalone',
  environment: 'development',
  loginScope: 'ORGANIZATION',
  organizationId: 'organization-1',
  organizationName: 'Operations',
  profileId: 'standalone.development',
  runtimeTarget: 'flutter-android',
  sessionExpiresAt: DateTime.utc(2027, 1, 2, 13, 45),
  sessionId: 'session-1',
  tenantId: 'tenant-1',
  userDisplayName: 'Ada Lovelace',
  userId: 'user-1',
);

SessionOverview _partialOverview() => const SessionOverview(
  deploymentProfile: 'cloud',
  environment: 'production',
  loginScope: 'ORGANIZATION',
  organizationId: 'organization-1',
  profileId: 'cloud.production',
  runtimeTarget: 'flutter-ios',
  sessionId: 'session-1',
  tenantId: 'tenant-1',
  userId: 'user-1',
);
