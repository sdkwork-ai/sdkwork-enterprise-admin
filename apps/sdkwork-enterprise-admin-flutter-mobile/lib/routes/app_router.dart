import 'package:flutter/material.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../auth_gate.dart';
import '../providers/app_dependencies.dart';

/// Maps canonical SDKWork route ids to the guarded mobile shell.
Route<dynamic> createAppRoute(
  RouteSettings settings,
  AppDependencies dependencies,
) {
  final int initialTab = switch (settings.name) {
    EnterpriseAdminRouteCatalog.componentsId => 1,
    EnterpriseAdminRouteCatalog.filesId => 2,
    EnterpriseAdminRouteCatalog.loginId => -1,
    _ => 0,
  };
  return MaterialPageRoute<void>(
    settings: settings,
    builder: (BuildContext context) => AuthGate(initialTab: initialTab),
  );
}
