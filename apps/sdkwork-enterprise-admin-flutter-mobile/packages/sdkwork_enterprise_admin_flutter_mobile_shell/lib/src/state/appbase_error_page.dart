import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_appbase_flutter/sdkwork_appbase_flutter.dart';

import '../i18n/manifest.dart';

/// Localized Appbase error page without provider messages or stack traces.
class AppbaseErrorPage extends StatelessWidget {
  const AppbaseErrorPage({
    required this.localizations,
    required this.onRetry,
    super.key,
    this.onGoHome,
  });

  final EnterpriseAdminLocalizations localizations;
  final VoidCallback onRetry;
  final VoidCallback? onGoHome;

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = localizations.messages;
    return SdkworkAppErrorPage(
      labels: SdkworkAppErrorPageLabels(
        title: messages.states_boundaryTitle,
        description: messages.states_boundaryBody,
        retry: messages.states_retry,
        home: onGoHome == null ? null : messages.states_home,
        reference: messages.states_reference,
      ),
      onRetry: onRetry,
      onGoHome: onGoHome,
    );
  }
}

/// Builds the Appbase error boundary used by the composition root.
ErrorWidgetBuilder createAppbaseErrorWidgetBuilder({
  required EnterpriseAdminLocalizations localizations,
  required VoidCallback onRetry,
}) {
  return (FlutterErrorDetails details) =>
      AppbaseErrorPage(localizations: localizations, onRetry: onRetry);
}
