import 'package:flutter/foundation.dart';

import '../src/platform/file_picker_port.dart';
import '../src/session/session_storage.dart';
import '../src/session/upload_reference_store.dart';

@immutable
class EnterpriseAdminSdkRegistryEntry {
  const EnterpriseAdminSdkRegistryEntry({
    required this.name,
    required this.packageName,
    required this.apiAuthority,
  });

  final String name;
  final String packageName;
  final String apiAuthority;
}

@immutable
class EnterpriseAdminModuleRegistryEntry {
  const EnterpriseAdminModuleRegistryEntry({
    required this.id,
    required this.packageName,
  });

  final String id;
  final String packageName;
}

@immutable
class EnterpriseAdminHostRegistryEntry {
  const EnterpriseAdminHostRegistryEntry({
    required this.name,
    required this.portType,
  });

  final String name;
  final Type portType;
}

Map<String, EnterpriseAdminSdkRegistryEntry> createEnterpriseAdminSdkRegistry(
  Iterable<EnterpriseAdminSdkRegistryEntry> entries,
) => Map<String, EnterpriseAdminSdkRegistryEntry>.unmodifiable(
  Map<String, EnterpriseAdminSdkRegistryEntry>.fromEntries(
    entries.map(
      (entry) =>
          MapEntry<String, EnterpriseAdminSdkRegistryEntry>(entry.name, entry),
    ),
  ),
);

Map<String, EnterpriseAdminModuleRegistryEntry>
createEnterpriseAdminModuleRegistry(
  Iterable<EnterpriseAdminModuleRegistryEntry> entries,
) => Map<String, EnterpriseAdminModuleRegistryEntry>.unmodifiable(
  Map<String, EnterpriseAdminModuleRegistryEntry>.fromEntries(
    entries.map(
      (entry) =>
          MapEntry<String, EnterpriseAdminModuleRegistryEntry>(entry.id, entry),
    ),
  ),
);

Map<String, EnterpriseAdminHostRegistryEntry> createEnterpriseAdminHostRegistry(
  Iterable<EnterpriseAdminHostRegistryEntry> entries,
) => Map<String, EnterpriseAdminHostRegistryEntry>.unmodifiable(
  Map<String, EnterpriseAdminHostRegistryEntry>.fromEntries(
    entries.map(
      (entry) =>
          MapEntry<String, EnterpriseAdminHostRegistryEntry>(entry.name, entry),
    ),
  ),
);

final enterpriseAdminSdkRegistry =
    createEnterpriseAdminSdkRegistry(<EnterpriseAdminSdkRegistryEntry>[
      EnterpriseAdminSdkRegistryEntry(
        name: 'iam',
        packageName: 'sdkwork_iam_app_sdk',
        apiAuthority: 'sdkwork-iam-app-api',
      ),
      EnterpriseAdminSdkRegistryEntry(
        name: 'drive',
        packageName: 'drive_uploader_composed',
        apiAuthority: 'sdkwork-drive-app-api',
      ),
    ]);

final enterpriseAdminModuleRegistry =
    createEnterpriseAdminModuleRegistry(<EnterpriseAdminModuleRegistryEntry>[
      EnterpriseAdminModuleRegistryEntry(
        id: 'iam',
        packageName: 'sdkwork_iam_app_sdk',
      ),
      EnterpriseAdminModuleRegistryEntry(
        id: 'appbase',
        packageName: 'sdkwork_appbase_flutter',
      ),
      EnterpriseAdminModuleRegistryEntry(
        id: 'drive',
        packageName: 'drive_uploader_composed',
      ),
      EnterpriseAdminModuleRegistryEntry(
        id: 'commons',
        packageName: 'sdkwork_enterprise_admin_flutter_mobile_commons',
      ),
    ]);

final enterpriseAdminHostRegistry =
    createEnterpriseAdminHostRegistry(<EnterpriseAdminHostRegistryEntry>[
      EnterpriseAdminHostRegistryEntry(
        name: 'filePicker',
        portType: FilePickerPort,
      ),
      EnterpriseAdminHostRegistryEntry(
        name: 'sessionStorage',
        portType: SessionStorage,
      ),
      EnterpriseAdminHostRegistryEntry(
        name: 'uploadReferences',
        portType: UploadReferenceStore,
      ),
    ]);
