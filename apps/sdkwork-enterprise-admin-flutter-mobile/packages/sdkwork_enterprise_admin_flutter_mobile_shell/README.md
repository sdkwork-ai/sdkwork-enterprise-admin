# SDKWork Enterprise Admin Flutter Mobile Shell

Login, overview, components, files presentation, navigation, authentication presentation state, Appbase error presentation, and thin localization aggregation.

The `drive` capability owns `AttachmentUploadController` and `UploadViewState`; `FilesPage` renders those states through the Drive package public entrypoint.

Public entrypoint:

```dart
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';
```

Shell consumes injected core, commons, and Drive capability public ports. It does not construct generated SDK clients, assemble auth headers, implement upload transport, or import another package's `lib/src/` internals. Widgets render capability state and delegate actions; shell-owned authentication presentation remains in `LoginController`.

Authored translations remain under `lib/src/i18n/<locale>/<domain>/<capability>/`; generated `lib/l10n` output is owned by the root i18n generator. Run package coverage with `pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile test` from the repository root.
