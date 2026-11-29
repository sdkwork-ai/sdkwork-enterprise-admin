import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

void main() {
  test('SDK registry resolves IAM and Drive ownership', () {
    expect(enterpriseAdminSdkRegistry.keys, <String>{'iam', 'drive'});
    expect(
      enterpriseAdminSdkRegistry['drive']?.packageName,
      'drive_uploader_composed',
    );
  });

  test('Drive route does not claim an unsupported global permission', () {
    expect(EnterpriseAdminRouteCatalog.files.permissionHints, isEmpty);
  });

  test('module registry contains every selected application component', () {
    expect(enterpriseAdminModuleRegistry.keys, <String>{
      'iam',
      'appbase',
      'drive',
      'commons',
    });
  });

  test('host registry exposes only typed adapter ports', () {
    expect(enterpriseAdminHostRegistry['filePicker']?.portType, FilePickerPort);
    expect(
      enterpriseAdminHostRegistry['sessionStorage']?.portType,
      SessionStorage,
    );
    expect(
      enterpriseAdminHostRegistry['uploadReferences']?.portType,
      UploadReferenceStore,
    );
  });
}
