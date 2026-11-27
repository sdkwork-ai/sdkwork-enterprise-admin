import 'package:flutter/foundation.dart';

/// Stable identifiers for components presented by the mobile surface.
enum EnterpriseAdminComponentId { iam, drive, appbase, commons }

/// Typed component inventory owned by core rather than by a screen.
@immutable
class EnterpriseAdminComponent {
  const EnterpriseAdminComponent({
    required this.id,
    required this.packageName,
  });

  final EnterpriseAdminComponentId id;
  final String packageName;
}

/// Immutable registry injected into the components screen.
@immutable
class EnterpriseAdminComponentRegistry {
  const EnterpriseAdminComponentRegistry({
    required this.components,
  });

  const EnterpriseAdminComponentRegistry.standard()
    : components = const <EnterpriseAdminComponent>[
        EnterpriseAdminComponent(
          id: EnterpriseAdminComponentId.iam,
          packageName: 'sdkwork_iam_app_sdk',
        ),
        EnterpriseAdminComponent(
          id: EnterpriseAdminComponentId.drive,
          packageName: 'drive_uploader_composed',
        ),
        EnterpriseAdminComponent(
          id: EnterpriseAdminComponentId.appbase,
          packageName: 'sdkwork_appbase_flutter',
        ),
        EnterpriseAdminComponent(
          id: EnterpriseAdminComponentId.commons,
          packageName: 'sdkwork_enterprise_admin_flutter_mobile_commons',
        ),
      ];

  final List<EnterpriseAdminComponent> components;
}
