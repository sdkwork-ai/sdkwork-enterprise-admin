import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';

void main() {
  testWidgets(
    'loading state exposes progress without an unavailable retry action',
    (WidgetTester tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: AppStateView(
              kind: AppStateKind.loading,
              title: 'Loading',
              message: 'Restoring the workspace.',
            ),
          ),
        ),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Loading'), findsOneWidget);
      expect(find.text('Restoring the workspace.'), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
    },
  );

  testWidgets('offline state exposes localized retry and invokes it once', (
    WidgetTester tester,
  ) async {
    int retryCalls = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppStateView(
            kind: AppStateKind.offline,
            title: 'Offline',
            message: 'The network is unavailable.',
            retryLabel: 'Try again',
            onRetry: () => retryCalls++,
          ),
        ),
      ),
    );

    expect(find.byIcon(Icons.cloud_off_outlined), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pump();
    expect(retryCalls, 1);
  });
}
