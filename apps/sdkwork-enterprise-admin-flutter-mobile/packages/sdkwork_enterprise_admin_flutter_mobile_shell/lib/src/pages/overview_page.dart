import 'package:flutter/material.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';

import '../i18n/manifest.dart';

/// Authenticated overview with no business-service dependency.
class OverviewPage extends StatelessWidget {
  const OverviewPage({
    required this.onOpenFiles,
    required this.onOpenComponents,
    super.key,
  });

  final VoidCallback onOpenFiles;
  final VoidCallback onOpenComponents;

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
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
                Text(messages.overview_welcomeBody),
              ],
            ),
          ),
        ),
        AppContentCard(
          child: ListTile(
            leading: const Icon(Icons.verified_user_outlined),
            title: Text(messages.overview_sessionTitle),
            subtitle: Text(messages.overview_sessionBody),
          ),
        ),
        AppContentCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
                child: Text(
                  messages.overview_routesTitle,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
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
