import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../auth_gate.dart';
import '../providers/app_dependencies.dart';

/// Canonical route id to authenticated tab index dispatch.
///
/// `0`, `1`, and `2` select overview, components, and files. `-1` keeps the
/// sign-in screen visible even when a session is already authenticated; any
/// unknown or absent route id falls back to the overview tab root.
int initialTabForRoute(String? name) => switch (name) {
  EnterpriseAdminRouteCatalog.componentsId => 1,
  EnterpriseAdminRouteCatalog.filesId => 2,
  EnterpriseAdminRouteCatalog.loginId => -1,
  _ => 0,
};

/// Maps canonical SDKWork route ids to the guarded mobile shell.
Route<dynamic> createAppRoute(
  RouteSettings settings,
  AppDependencies dependencies,
) {
  return MaterialPageRoute<void>(
    settings: settings,
    builder: (BuildContext context) =>
        AuthGate(initialTab: initialTabForRoute(settings.name)),
  );
}
