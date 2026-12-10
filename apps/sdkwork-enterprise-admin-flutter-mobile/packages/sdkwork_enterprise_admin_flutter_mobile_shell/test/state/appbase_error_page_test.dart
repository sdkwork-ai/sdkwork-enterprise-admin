import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

void main() {
  const EnterpriseAdminLocalizations localizations =
      EnterpriseAdminLocalizations(ShellMessagesEnUs());
  final ShellMessages messages = localizations.messages;

  testWidgets(
    'boundary recovery exposes retry without an unavailable home action',
    (WidgetTester tester) async {
      int retryCalls = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: AppbaseErrorPage(
            localizations: localizations,
            onRetry: () => retryCalls++,
          ),
        ),
      );

      expect(find.text(messages.states_boundaryTitle), findsOneWidget);
      expect(find.text(messages.states_boundaryBody), findsOneWidget);
      expect(find.text(messages.states_retry), findsOneWidget);
      expect(find.text(messages.states_home), findsNothing);
      expect(find.text(messages.states_reference), findsNothing);

      await tester.tap(find.text(messages.states_retry));
      await tester.pump();
      expect(retryCalls, 1);
    },
  );

  testWidgets(
    'boundary recovery invokes home only when composition supplies it',
    (WidgetTester tester) async {
      int homeCalls = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: AppbaseErrorPage(
            localizations: localizations,
            onRetry: () {},
            onGoHome: () => homeCalls++,
          ),
        ),
      );

      expect(find.text(messages.states_home), findsOneWidget);
      await tester.tap(find.text(messages.states_home));
      await tester.pump();
      expect(homeCalls, 1);
    },
  );
}
