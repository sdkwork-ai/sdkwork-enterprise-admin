import 'package:flutter/widgets.dart';

import 'app.dart';
import 'bootstrap/runtime.dart';
import 'bootstrap/sdkwork_tls_trust.dart';
import 'providers/app_dependencies.dart';

/// Application entrypoint. Canonical TLS trust is installed before any binding,
/// SDK client, or application widget is constructed.
Future<void> main() async {
  SdkworkTlsTrust.installForApp();
  WidgetsFlutterBinding.ensureInitialized();
  final AppDependencies dependencies = await createAppDependencies();
  runApp(EnterpriseAdminApp(dependencies: dependencies));
}
