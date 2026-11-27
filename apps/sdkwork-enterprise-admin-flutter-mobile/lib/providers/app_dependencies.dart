import 'package:flutter/widgets.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

/// Immutable composition result passed from bootstrap to providers.
class AppDependencies {
  const AppDependencies({
    required this.componentRegistry,
    required this.config,
    required this.picker,
    required this.session,
    required this.uploader,
    required this.uploadReferences,
  });

  final EnterpriseAdminComponentRegistry componentRegistry;
  final SdkworkRuntimeConfig config;
  final FilePickerPort picker;
  final EnterpriseAdminSessionService session;
  final AttachmentUploader uploader;
  final UploadReferenceStore uploadReferences;
}

/// Inherited composition scope that keeps the application shell free of a
/// third-party service locator while exposing the same immutable dependencies.
class AppDependenciesScope extends InheritedWidget {
  const AppDependenciesScope({
    required this.dependencies,
    required this.loginController,
    super.key,
    required super.child,
  });

  final AppDependencies dependencies;
  final LoginController loginController;

  static AppDependenciesScope? of(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<AppDependenciesScope>();
  }

  @override
  bool updateShouldNotify(AppDependenciesScope oldWidget) {
    return !identical(dependencies, oldWidget.dependencies) ||
        !identical(loginController, oldWidget.loginController);
  }
}
