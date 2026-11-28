# SDKWork Enterprise Admin Flutter Mobile Core

Runtime configuration, composition registries, generated SDK factories, route contracts, host ports, the single session service, 401 recovery, and the Drive Uploader adapter.

Public entrypoint:

```dart
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
```

Core alone constructs generated IAM and Drive clients. `EnterpriseAdminSessionService` validates restored sessions through IAM, refreshes concurrently waiting callers in one flight, and synchronizes both clients through one token synchronizer. `SessionRecoveryCoordinator` replays only explicitly idempotent reads; `DriveAttachmentUploader` always disables upload replay.

`PersistedUploadReference` stores only stable Drive identifiers, checksum, filename, and UTC recording time. It never persists bytes, presigned URLs, provider credentials, or upload-part state. Cross-package consumers must use this public entrypoint rather than `lib/src/` imports.

The root `pubspec.yaml` owns workspace resolution and generated SDK path overrides. Run package coverage with `pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile test` from the repository root.
