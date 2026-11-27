# SDKWork Enterprise Admin Flutter Mobile Shell

Login, overview, components, files, navigation, presentation controllers, upload view state, Appbase error presentation, and thin localization aggregation.

Public entrypoint:

```dart
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';
```

Shell consumes injected core and commons public ports. It does not construct generated SDK clients, assemble auth headers, implement upload transport, or import another package's `lib/src/` internals. Controllers own presentation orchestration; widgets render state and delegate actions.

Authored translations remain under `lib/src/i18n/<locale>/<domain>/<capability>/`; generated `lib/l10n` output is owned by the root i18n generator. Run package coverage with `pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile test` from the repository root.
