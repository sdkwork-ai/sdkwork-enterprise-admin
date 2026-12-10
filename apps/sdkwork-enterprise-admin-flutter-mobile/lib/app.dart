import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

import 'providers/app_dependencies.dart';
import 'routes/app_router.dart';

/// Thin application composition: providers, localization, theme, routes, and
/// the Appbase error boundary.
class EnterpriseAdminApp extends StatefulWidget {
  const EnterpriseAdminApp({required this.dependencies, super.key});

  final AppDependencies dependencies;

  @override
  State<EnterpriseAdminApp> createState() => _EnterpriseAdminAppState();
}

class _EnterpriseAdminAppState extends State<EnterpriseAdminApp> {
  int _generation = 0;
  late final LoginController _loginController;
  late final ErrorWidgetBuilder _previousErrorWidgetBuilder;

  @override
  void initState() {
    super.initState();
    _loginController = LoginController(widget.dependencies.session);
    _previousErrorWidgetBuilder = ErrorWidget.builder;
  }

  @override
  void dispose() {
    _loginController.dispose();
    ErrorWidget.builder = _previousErrorWidgetBuilder;
    super.dispose();
  }

  void _recover() {
    if (!mounted) return;
    setState(() => _generation++);
  }

  @override
  Widget build(BuildContext context) {
    return AppDependenciesScope(
      dependencies: widget.dependencies,
      loginController: _loginController,
      child: MaterialApp(
        key: ValueKey<int>(_generation),
        debugShowCheckedModeBanner: false,
        theme: EnterpriseAdminTheme.light(),
        darkTheme: EnterpriseAdminTheme.dark(),
        themeMode: ThemeMode.system,
        supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
        localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
          EnterpriseAdminLocalizationsDelegate(),
        ],
        onGenerateTitle: (BuildContext context) =>
            EnterpriseAdminLocalizations.of(
              context,
            ).messages.navigation_appTitle,
        onGenerateRoute: (RouteSettings settings) =>
            createAppRoute(settings, widget.dependencies),
        builder: (BuildContext context, Widget? child) {
          ErrorWidget.builder = createAppbaseErrorWidgetBuilder(
            localizations: EnterpriseAdminLocalizations.of(context),
            onRetry: _recover,
          );
          return child ?? const SizedBox.shrink();
        },
      ),
    );
  }
}
