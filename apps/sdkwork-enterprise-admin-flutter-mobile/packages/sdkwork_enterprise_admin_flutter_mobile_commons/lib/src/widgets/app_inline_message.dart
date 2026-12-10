import 'package:material_ui/material_ui.dart';

import 'app_state_view.dart';

/// Compact localized feedback used inside forms and content cards.
class AppInlineMessage extends StatelessWidget {
  const AppInlineMessage({
    required this.kind,
    required this.message,
    required this.title,
    super.key,
    this.onAction,
    this.actionLabel,
  });

  final AppStateKind kind;
  final String message;
  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final ColorScheme colors = Theme.of(context).colorScheme;
    final IconData icon = switch (kind) {
      AppStateKind.loading => Icons.hourglass_empty_rounded,
      AppStateKind.empty => Icons.inbox_outlined,
      AppStateKind.error => Icons.error_outline_rounded,
      AppStateKind.permission => Icons.lock_outline_rounded,
      AppStateKind.offline => Icons.cloud_off_outlined,
      AppStateKind.unknown => Icons.help_outline_rounded,
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: colors.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(icon, color: colors.primary),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(title, style: Theme.of(context).textTheme.titleSmall),
                  const SizedBox(height: 4),
                  Text(message, style: Theme.of(context).textTheme.bodySmall),
                  if (onAction != null && actionLabel != null) ...<Widget>[
                    const SizedBox(height: 8),
                    TextButton(onPressed: onAction, child: Text(actionLabel!)),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
