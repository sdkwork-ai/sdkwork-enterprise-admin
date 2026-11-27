# SDKWork Enterprise Admin Flutter Mobile Commons

Domain-neutral theme, card, page-body, inline-message, and state-view primitives for the Enterprise Admin Flutter surface.

Public entrypoint:

```dart
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
```

Commons owns no SDK clients, session state, upload orchestration, business screens, or platform-plugin calls. Shell packages consume these primitives through the public entrypoint and keep authored copy in package-local i18n fragments.

Run package coverage with `pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile test` from the repository root.
