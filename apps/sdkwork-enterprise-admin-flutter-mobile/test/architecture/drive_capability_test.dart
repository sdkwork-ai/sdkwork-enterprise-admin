import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final Directory appRoot = _findAppRoot();
  final Directory drive = Directory(
    '${appRoot.path}/packages/sdkwork_enterprise_admin_flutter_mobile_drive',
  );
  final Directory shell = Directory(
    '${appRoot.path}/packages/sdkwork_enterprise_admin_flutter_mobile_shell',
  );

  test('Drive is a lower snake case Flutter workspace capability', () {
    final Map<String, Object?> pubspec = _readYamlIdentity(
      File('${drive.path}/pubspec.yaml'),
    );
    final Map<String, Object?> component =
        _readJson(File('${drive.path}/specs/component.spec.json'))['component']
            as Map<String, Object?>;

    expect(pubspec['name'], 'sdkwork_enterprise_admin_flutter_mobile_drive');
    expect(component['name'], pubspec['name']);
    expect(component['capability'], 'drive');
    expect(component['surface'], 'app');
    expect(component['type'], 'flutter-package');
    expect(
      RegExp(r'^[a-z][a-z0-9_]*$').hasMatch(pubspec['name']! as String),
      isTrue,
    );

    final String rootPubspec = File(
      '${appRoot.path}/pubspec.yaml',
    ).readAsStringSync();
    expect(
      rootPubspec,
      contains('  - packages/sdkwork_enterprise_admin_flutter_mobile_drive'),
    );
    expect(
      rootPubspec,
      contains('  sdkwork_enterprise_admin_flutter_mobile_drive: ^0.1.0'),
    );
    expect(
      File('${shell.path}/pubspec.yaml').readAsStringSync(),
      contains('  sdkwork_enterprise_admin_flutter_mobile_drive: ^0.1.0'),
    );
  });

  test('Drive public barrel owns controller and state exports', () {
    final String barrel = File(
      '${drive.path}/lib/sdkwork_enterprise_admin_flutter_mobile_drive.dart',
    ).readAsStringSync();

    expect(
      barrel,
      contains("export 'src/controllers/attachment_upload_controller.dart';"),
    );
    expect(barrel, contains("export 'src/state/upload_state.dart';"));
    expect(barrel, isNot(contains('class ')));
    expect(barrel, isNot(contains('Future<')));
  });

  test(
    'legacy shell files are thin exports and shell pages consume Drive publicly',
    () {
      _expectThinExport(
        File(
          '${shell.path}/lib/src/controllers/attachment_upload_controller.dart',
        ),
      );
      _expectThinExport(File('${shell.path}/lib/src/state/upload_state.dart'));

      final String filesPage = File(
        '${shell.path}/lib/src/pages/files_page.dart',
      ).readAsStringSync();
      expect(
        filesPage,
        contains(
          "import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';",
        ),
      );
      expect(
        filesPage,
        isNot(contains("'../controllers/attachment_upload_controller.dart'")),
      );
      expect(filesPage, isNot(contains("'../state/upload_state.dart'")));

      final String shellBarrel = File(
        '${shell.path}/lib/sdkwork_enterprise_admin_flutter_mobile_shell.dart',
      ).readAsStringSync();
      expect(
        shellBarrel,
        isNot(contains('src/controllers/attachment_upload_controller.dart')),
      );
      expect(shellBarrel, isNot(contains('src/state/upload_state.dart')));
    },
  );

  test(
    'Drive implementation uses core public ports without transport ownership',
    () {
      final Iterable<File> sources = _dartFiles(Directory('${drive.path}/lib'));
      expect(sources, isNotEmpty);

      for (final File source in sources) {
        final String content = source.readAsStringSync();
        expect(
          content,
          isNot(contains("import 'package:http/")),
          reason: source.path,
        );
        expect(
          content,
          isNot(contains('drive_uploader_composed')),
          reason: source.path,
        );
        expect(
          content,
          isNot(contains('sdkwork_drive_app_sdk_generated_flutter')),
          reason: source.path,
        );
        expect(content, isNot(contains('Authorization')), reason: source.path);
        expect(content, isNot(contains('Access-Token')), reason: source.path);
        expect(
          RegExp(r"import\s+'package:[^']+/lib/src/").hasMatch(content),
          isFalse,
          reason: source.path,
        );
      }

      final String controller = File(
        '${drive.path}/lib/src/controllers/attachment_upload_controller.dart',
      ).readAsStringSync();
      expect(
        controller,
        contains(
          "import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';",
        ),
      );
      expect(controller, contains('required AttachmentUploader uploader'));
      expect(
        controller,
        contains('required UploadReferenceStore uploadReferences'),
      );
    },
  );

  test(
    'component contracts register the Drive capability and shell dependency',
    () {
      final Map<String, Object?> app = _readJson(
        File('${appRoot.path}/specs/component.spec.json'),
      );
      final Map<String, Object?> appContracts =
          app['contracts'] as Map<String, Object?>;
      expect(appContracts['packageCount'], 4);
      expect(
        (appContracts['requiredPorts'] as List<Object?>).where(
          (Object? port) =>
              (port as Map<String, Object?>)['provider'] ==
              'sdkwork_enterprise_admin_flutter_mobile_drive',
        ),
        hasLength(1),
      );

      final Map<String, Object?> shellSpec = _readJson(
        File('${shell.path}/specs/component.spec.json'),
      );
      final Map<String, Object?> shellContracts =
          shellSpec['contracts'] as Map<String, Object?>;
      expect(
        (shellContracts['requiredPorts'] as List<Object?>).where(
          (Object? port) =>
              (port as Map<String, Object?>)['provider'] ==
              'sdkwork_enterprise_admin_flutter_mobile_drive',
        ),
        hasLength(1),
      );
    },
  );
}

void _expectThinExport(File file) {
  final List<String> active = file
      .readAsLinesSync()
      .where((String line) => !line.trimLeft().startsWith('//'))
      .where((String line) => line.trim().isNotEmpty)
      .toList();
  expect(active, hasLength(1), reason: file.path);
  expect(
    active.single.trim(),
    "export 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';",
    reason: file.path,
  );
}

Map<String, Object?> _readJson(File file) =>
    jsonDecode(file.readAsStringSync()) as Map<String, Object?>;

Map<String, Object?> _readYamlIdentity(File file) => <String, Object?>{
  'name': file
      .readAsLinesSync()
      .singleWhere((String line) => line.startsWith('name: '))
      .substring('name: '.length),
};

Iterable<File> _dartFiles(Directory directory) => directory
    .listSync(recursive: true)
    .whereType<File>()
    .where((File file) => file.path.endsWith('.dart'));

Directory _findAppRoot() {
  Directory current = Directory.current.absolute;
  for (int depth = 0; depth < 8; depth++) {
    final File pubspec = File('${current.path}/pubspec.yaml');
    if (pubspec.existsSync()) {
      final Map<String, Object?> identity = _readYamlIdentity(pubspec);
      if (identity['name'] == 'sdkwork_enterprise_admin_flutter_mobile') {
        return current;
      }
    }
    final Directory parent = current.parent;
    if (parent.path == current.path) break;
    current = parent;
  }
  throw StateError('Flutter mobile application root was not found.');
}
