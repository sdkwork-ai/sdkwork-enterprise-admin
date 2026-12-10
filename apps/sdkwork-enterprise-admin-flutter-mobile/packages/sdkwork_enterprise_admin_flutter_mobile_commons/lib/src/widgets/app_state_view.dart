import 'package:material_ui/material_ui.dart';

/// Presentation states supported by every screen.
enum AppStateKind { loading, empty, error, permission, offline, unknown }

/// Localized, accessible state surface with optional retry.
class AppStateView extends StatelessWidget {
  const AppStateView({
    required this.kind,
    required this.message,
    required this.title,
    super.key,
    this.onRetry,
    this.retryLabel,
  });

  final AppStateKind kind;
  final String message;
  final String title;
  final VoidCallback? onRetry;
  final String? retryLabel;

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
      label: '$title. $message',
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (kind == AppStateKind.loading)
              const SizedBox(
                width: 28,
                height: 28,
                child: CircularProgressIndicator(strokeWidth: 3),
              )
            else
              Icon(icon, size: 40, color: colors.primary),
            const SizedBox(height: 16),
            Text(
              title,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: colors.onSurfaceVariant),
            ),
            if (onRetry != null && retryLabel != null) ...<Widget>[
              const SizedBox(height: 20),
              FilledButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh_rounded),
                label: Text(retryLabel!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
