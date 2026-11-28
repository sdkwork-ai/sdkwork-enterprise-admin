# SDKWork Enterprise Admin Flutter Mobile Drive

Drive attachment upload presentation state and controller for the Enterprise Admin Flutter mobile application.

Public entrypoint:

```dart
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';
```

`AttachmentUploadController` consumes only the core package's public `FilePickerPort`, `AttachmentUploader`, and `UploadReferenceStore` ports. It owns picker/upload presentation state, progress, retry, cancellation, sensitive-state clearing, and bounded stable-reference history. `DriveAttachmentUploader` remains in core and is the only adapter allowed to call the composed Drive Uploader.

This package does not construct SDK clients, perform raw HTTP calls, assemble auth headers, implement presigning or object-key/provider lifecycle logic, or persist upload bytes. Shell pages render the exported state and delegate actions to the controller.

Run application coverage from the repository root:

```bash
pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile check
pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile test
```
