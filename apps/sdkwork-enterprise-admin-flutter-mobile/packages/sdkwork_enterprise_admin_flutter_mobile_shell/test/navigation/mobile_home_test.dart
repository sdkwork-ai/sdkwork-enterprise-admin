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

  testWidgets('renders tab labels and the injected overview projection', (
    WidgetTester tester,
  ) async {
    await _pumpHome(tester, theme: EnterpriseAdminTheme.light());

    expect(_destinationLabels(), <String>[
      messages.navigation_overview,
      messages.navigation_components,
      messages.navigation_files,
    ]);
    expect(_appBarTitle(), messages.overview_title);
    // The overview renders the real session value, not static copy.
    expect(find.text('Ada Lovelace'), findsOneWidget);
    expect(find.text('Operations'), findsOneWidget);
    expect(find.text(messages.overview_unavailableValue), findsNothing);
  });

  testWidgets('switches tab roots and keeps filled/outline icon pairing', (
    WidgetTester tester,
  ) async {
    await _pumpHome(tester, theme: EnterpriseAdminTheme.light());

    _expectDestinationIcons(selectedIndex: 0);
    expect(find.byIcon(Icons.dashboard_rounded), findsOneWidget);

    await tester.tap(_destination(messages.navigation_components));
    await tester.pumpAndSettle();

    expect(_appBarTitle(), messages.components_title);
    _expectDestinationIcons(selectedIndex: 1);

    await tester.tap(_destination(messages.navigation_files));
    await tester.pumpAndSettle();

    expect(_appBarTitle(), messages.files_title);
    _expectDestinationIcons(selectedIndex: 2);
  });

  testWidgets('renders the filled/outline tab pairing in dark theme too', (
    WidgetTester tester,
  ) async {
    await _pumpHome(tester, theme: EnterpriseAdminTheme.dark());

    _expectDestinationIcons(selectedIndex: 0);

    await tester.tap(_destination(messages.navigation_files));
    await tester.pumpAndSettle();

    _expectDestinationIcons(selectedIndex: 2);
  });

  testWidgets('honors the initial tab dispatched by the app router', (
    WidgetTester tester,
  ) async {
    await _pumpHome(tester, theme: EnterpriseAdminTheme.light(), initialTab: 1);

    expect(_appBarTitle(), messages.components_title);
    _expectDestinationIcons(selectedIndex: 1);
  });
}

Future<void> _pumpHome(
  WidgetTester tester, {
  required ThemeData theme,
  int initialTab = 0,
}) async {
  final EnterpriseAdminSessionService session = EnterpriseAdminSessionService(
    iam: _UnusedIamPort(),
    storage: _MemorySessionStorage(),
    tokens: _NoopTokenSynchronizer(),
  );
  addTearDown(session.dispose);
  await tester.pumpWidget(
    MaterialApp(
      locale: const Locale('en', 'US'),
      theme: theme,
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        EnterpriseAdminLocalizationsDelegate(),
      ],
      supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
      home: MobileHome(
        picker: _NoopFilePickerPort(),
        session: session,
        overview: _overview(),
        uploader: _NoopAttachmentUploader(),
        uploadReferences: _EmptyUploadReferenceStore(),
        componentRegistry: const EnterpriseAdminComponentRegistry.standard(),
        initialTab: initialTab,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

String _appBarTitle() {
  final Finder title = find.descendant(
    of: find.byType(AppBar),
    matching: find.byType(Text),
  );
  return (title.evaluate().single.widget as Text).data!;
}

List<String> _destinationLabels() {
  final Finder labels = find.descendant(
    of: find.byType(NavigationBar),
    matching: find.byType(Text),
  );
  return labels
      .evaluate()
      .map((Element element) => (element.widget as Text).data!)
      .toList(growable: false);
}

Finder _destination(String label) =>
    find.descendant(of: find.byType(NavigationBar), matching: find.text(label));

void _expectDestinationIcons({required int selectedIndex}) {
  const List<(IconData outline, IconData filled)> icons =
      <(IconData, IconData)>[
        (Icons.dashboard_outlined, Icons.dashboard_rounded),
        (Icons.widgets_outlined, Icons.widgets_rounded),
        (Icons.folder_outlined, Icons.folder_rounded),
      ];
  for (int index = 0; index < icons.length; index++) {
    final (IconData outline, IconData filled) = icons[index];
    final Finder outlineInBar = find.descendant(
      of: find.byType(NavigationBar),
      matching: find.byIcon(outline),
    );
    final Finder filledInBar = find.descendant(
      of: find.byType(NavigationBar),
      matching: find.byIcon(filled),
    );
    if (index == selectedIndex) {
      expect(
        filledInBar,
        findsOneWidget,
        reason: 'selected destination $index',
      );
      expect(outlineInBar, findsNothing, reason: 'selected destination $index');
    } else {
      expect(outlineInBar, findsOneWidget, reason: 'idle destination $index');
      expect(filledInBar, findsNothing, reason: 'idle destination $index');
    }
  }
}

SessionOverview _overview() => SessionOverview(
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

class _UnusedIamPort implements IamSessionPort {
  @override
  Future<SessionCredentials> login({
    required String account,
    required String password,
    String loginScope = 'ORGANIZATION',
  }) => throw UnimplementedError();

  @override
  Future<SessionCredentials> continueWithOrganization({
    required LoginContextSelectionChallenge challenge,
    required String organizationId,
  }) => throw UnimplementedError();

  @override
  Future<SessionCredentials> continueWithPersonal({
    required LoginContextSelectionChallenge challenge,
  }) => throw UnimplementedError();

  @override
  Future<SessionCredentials> current(SessionCredentials candidate) =>
      throw UnimplementedError();

  @override
  Future<SessionCredentials> refresh(SessionCredentials current) =>
      throw UnimplementedError();

  @override
  Future<void> logout(String refreshToken) async {}
}

class _MemorySessionStorage implements SessionStorage {
  @override
  Future<String?> read() async => null;

  @override
  Future<void> write(String value) async {}

  @override
  Future<void> clear() async {}
}

class _NoopTokenSynchronizer implements SessionTokenSynchronizer {
  @override
  void installSession(SessionCredentials session) {}

  @override
  void clearSession() {}
}

class _NoopFilePickerPort implements FilePickerPort {
  @override
  Future<SelectedFile?> pickAttachment() async => null;
}

class _NoopAttachmentUploader implements AttachmentUploader {
  @override
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) => throw UnimplementedError();
}

class _EmptyUploadReferenceStore implements UploadReferenceStore {
  @override
  Future<List<PersistedUploadReference>> read() async =>
      const <PersistedUploadReference>[];

  @override
  Future<void> write(List<PersistedUploadReference> references) async {}

  @override
  Future<void> clear() async {}
}
