import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../i18n/manifest.dart';

/// Authenticated overview projected from the live IAM session and the
/// materialized runtime profile.
///
/// The screen never reads secure storage or builds SDK clients; the token-free
/// [SessionOverview] is injected by the authenticated shell.
class OverviewPage extends StatelessWidget {
  const OverviewPage({
    required this.onOpenComponents,
    required this.onOpenFiles,
    this.overview,
    super.key,
  });

  /// Opens the components tab.
  final VoidCallback onOpenComponents;

  /// Opens the files tab.
  final VoidCallback onOpenFiles;

  /// Real session projection; null when no validated session was injected.
  final SessionOverview? overview;

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    final SessionOverview? session = overview;
    if (session == null) {
      return AppStateView(
        kind: AppStateKind.unknown,
        title: messages.overview_unavailableTitle,
        message: messages.overview_unavailableBody,
      );
    }
    final String unavailableValue = messages.overview_unavailableValue;
    final String? displayName = session.userDisplayName;
    return AppPageBody(
      children: <Widget>[
        AppContentCard(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  messages.overview_welcomeTitle,
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                const SizedBox(height: 8),
                Text(
                  displayName == null
                      ? messages.overview_welcomeBody
                      : messages.overview_welcomeNamedBody.replaceAll(
                          '{name}',
                          displayName,
                        ),
                ),
              ],
            ),
          ),
        ),
        AppContentCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _SectionHeader(title: messages.overview_identityTitle),
              _DetailRow(
                label: messages.overview_userLabel,
                value: displayName ?? unavailableValue,
              ),
              _DetailRow(
                label: messages.overview_userIdLabel,
                value: session.userId,
              ),
              _DetailRow(
                label: messages.overview_organizationLabel,
                value: session.organizationName ?? unavailableValue,
              ),
              _DetailRow(
                label: messages.overview_organizationIdLabel,
                value: session.organizationId,
              ),
              _DetailRow(
                label: messages.overview_tenantLabel,
                value: session.tenantId,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
        AppContentCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _SectionHeader(title: messages.overview_sessionTitle),
              _DetailRow(
                label: messages.overview_sessionIdLabel,
                value: session.sessionId,
              ),
              _DetailRow(
                label: messages.overview_loginScopeLabel,
                value: session.loginScope,
              ),
              _DetailRow(
                label: messages.overview_expiryLabel,
                value: session.sessionExpiresAt == null
                    ? unavailableValue
                    : _formatExpiry(context, session.sessionExpiresAt!),
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
        AppContentCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _SectionHeader(title: messages.overview_runtimeTitle),
              _DetailRow(
                label: messages.overview_profileLabel,
                value: session.profileId,
              ),
              _DetailRow(
                label: messages.overview_deploymentProfileLabel,
                value: session.deploymentProfile,
              ),
              _DetailRow(
                label: messages.overview_environmentLabel,
                value: session.environment,
              ),
              _DetailRow(
                label: messages.overview_runtimeTargetLabel,
                value: session.runtimeTarget,
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
        AppContentCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _SectionHeader(title: messages.overview_routesTitle),
              ListTile(
                leading: const Icon(Icons.widgets_outlined),
                title: Text(messages.navigation_components),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: onOpenComponents,
              ),
              ListTile(
                leading: const Icon(Icons.folder_outlined),
                title: Text(messages.navigation_files),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: onOpenFiles,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

String _formatExpiry(BuildContext context, DateTime value) {
  final MaterialLocalizations localizations = MaterialLocalizations.of(context);
  final DateTime local = value.toLocal();
  final String date = localizations.formatMediumDate(local);
  final String time = localizations.formatTimeOfDay(
    TimeOfDay.fromDateTime(local),
    alwaysUse24HourFormat: true,
  );
  return '$date $time';
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
      child: Text(title, style: Theme.of(context).textTheme.titleMedium),
    ),
  );
}

/// Label/value row with a combined screen-reader announcement.
class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ColorScheme colors = theme.colorScheme;
    return Semantics(
      container: true,
      excludeSemantics: true,
      label: '$label: $value',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Expanded(
              flex: 2,
              child: Text(
                label,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: colors.onSurfaceVariant,
                ),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              flex: 3,
              child: Text(
                value,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
