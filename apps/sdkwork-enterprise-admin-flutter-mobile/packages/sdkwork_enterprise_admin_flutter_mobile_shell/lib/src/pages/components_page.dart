import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../i18n/manifest.dart';

/// Static component inventory for the foundation application.
class ComponentsPage extends StatelessWidget {
  const ComponentsPage({required this.registry, super.key});

  final EnterpriseAdminComponentRegistry registry;

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    final List<(String, String, IconData)> items = registry.components
        .map((EnterpriseAdminComponent component) {
          return switch (component.id) {
            EnterpriseAdminComponentId.iam => (
              messages.components_iamTitle,
              messages.components_iamBody,
              Icons.verified_user_outlined,
            ),
            EnterpriseAdminComponentId.drive => (
              messages.components_driveTitle,
              messages.components_driveBody,
              Icons.cloud_upload_outlined,
            ),
            EnterpriseAdminComponentId.appbase => (
              messages.components_appbaseTitle,
              messages.components_appbaseBody,
              Icons.widgets_outlined,
            ),
            EnterpriseAdminComponentId.commons => (
              messages.components_commonsTitle,
              messages.components_commonsBody,
              Icons.palette_outlined,
            ),
          };
        })
        .toList(growable: false);
    return AppPageBody(
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(messages.components_subtitle),
        ),
        for (final (String title, String body, IconData icon) in items)
          AppContentCard(
            child: ListTile(
              leading: Icon(icon),
              title: Text(title),
              subtitle: Text(body),
            ),
          ),
      ],
    );
  }
}
