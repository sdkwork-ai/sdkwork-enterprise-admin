import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

import 'providers/app_dependencies.dart';

AppDependenciesScope _scope(BuildContext context) {
  final AppDependenciesScope? scope = context
      .getInheritedWidgetOfExactType<AppDependenciesScope>();
  if (scope == null) {
    throw StateError('AppDependenciesScope is missing above AuthGate.');
  }
  return scope;
}

/// Projects the installed session and runtime configuration for the shell.
SessionOverview? _sessionOverview(AppDependencies dependencies) {
  final EnterpriseAdminAppContext? context = dependencies.session.appContext;
  if (context == null) return null;
  return SessionOverview.fromSession(
    context: context,
    config: dependencies.config,
  );
}

/// Restores one session and selects login or authenticated navigation.
class AuthGate extends StatefulWidget {
  const AuthGate({required this.initialTab, super.key});

  final int initialTab;

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  @override
  void initState() {
    super.initState();
    final EnterpriseAdminSessionService session = _scope(
      context,
    ).dependencies.session;
    unawaited(session.initialize());
  }

  @override
  Widget build(BuildContext context) {
    final AppDependenciesScope scope = AppDependenciesScope.of(context)!;
    final AppDependencies dependencies = scope.dependencies;
    final EnterpriseAdminSessionService session = dependencies.session;
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    return ListenableBuilder(
      listenable: session,
      builder: (BuildContext context, Widget? child) =>
          switch (session.status) {
            SessionStatus.uninitialized || SessionStatus.restoring => Scaffold(
              body: AppStateView(
                kind: AppStateKind.loading,
                title: messages.states_loadingTitle,
                message: messages.states_loadingBody,
              ),
            ),
            SessionStatus.unauthenticated => LoginPage(
              controller: scope.loginController,
            ),
            SessionStatus.authenticated =>
              widget.initialTab < 0
                  ? LoginPage(controller: scope.loginController)
                  : MobileHome(
                      overview: _sessionOverview(dependencies),
                      picker: dependencies.picker,
                      session: session,
                      uploader: dependencies.uploader,
                      uploadReferences: dependencies.uploadReferences,
                      componentRegistry: dependencies.componentRegistry,
                      initialTab: widget.initialTab,
                    ),
          },
    );
  }
}
