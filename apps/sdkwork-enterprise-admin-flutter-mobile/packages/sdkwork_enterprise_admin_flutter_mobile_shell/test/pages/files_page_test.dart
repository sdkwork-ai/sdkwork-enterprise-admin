import 'dart:async';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_shell/sdkwork_enterprise_admin_flutter_mobile_shell.dart';

void main() {
  final ShellMessages messages = EnterpriseAdminLocalizations(
    const ShellMessagesEnUs(),
  ).messages;

  testWidgets('renders empty state and delegates file selection', (
    WidgetTester tester,
  ) async {
    final _FakeFilePickerPort picker = _FakeFilePickerPort(selection: _file());
    final AttachmentUploadController controller = await _pumpFilesPage(
      tester,
      picker: picker,
    );

    expect(find.text(messages.files_emptyTitle), findsOneWidget);
    expect(find.text(messages.files_emptyBody), findsOneWidget);
    expect(find.text(messages.files_choose), findsOneWidget);

    await tester.tap(find.text(messages.files_choose));
    await tester.pumpAndSettle();

    expect(picker.calls, 1);
    expect(find.text(messages.files_successTitle), findsOneWidget);
    expect(find.text('invoice.pdf'), findsOneWidget);
    expect(
      find.text(
        messages.files_successBody.replaceAll(
          '{uri}',
          'drive://spaces/space-1/nodes/node-1',
        ),
      ),
      findsOneWidget,
    );

    await tester.tap(find.text(messages.files_chooseAnother));
    await tester.pumpAndSettle();
    expect(picker.calls, 2);
    expect(controller.state, isA<UploadSuccessState>());
  });

  testWidgets('renders picker loading and returns to empty on cancellation', (
    WidgetTester tester,
  ) async {
    final Completer<SelectedFile?> selection = Completer<SelectedFile?>();
    final Completer<void> started = Completer<void>();
    await _pumpFilesPage(
      tester,
      picker: _FakeFilePickerPort(
        selectionFlight: selection.future,
        started: started,
      ),
    );

    await tester.tap(find.text(messages.files_choose));
    await started.future;
    await tester.pump();

    expect(find.text(messages.states_loadingTitle), findsOneWidget);
    expect(find.text(messages.files_choose), findsOneWidget);

    selection.complete(null);
    await tester.pumpAndSettle();
    expect(find.text(messages.files_emptyTitle), findsOneWidget);
  });

  testWidgets('renders determinate progress and cancels without persistence', (
    WidgetTester tester,
  ) async {
    final Completer<void> started = Completer<void>();
    final Completer<void> release = Completer<void>();
    final _FakeUploadReferenceStore store = _FakeUploadReferenceStore();
    final SelectedFile file = _file();
    await _pumpFilesPage(
      tester,
      picker: _FakeFilePickerPort(selection: file),
      uploader: _FakeAttachmentUploader(
        operation:
            (
              SelectedFile selected, {
              void Function(UploadProgress progress)? onProgress,
              bool Function()? shouldAbort,
            }) async {
              onProgress?.call(
                const UploadProgress(uploadedBytes: 2, totalBytes: 4),
              );
              started.complete();
              await release.future;
              return _result();
            },
      ),
      store: store,
    );

    await tester.tap(find.text(messages.files_choose));
    await started.future;
    await tester.pump();
    await tester.pump();

    expect(find.text('invoice.pdf'), findsOneWidget);
    expect(
      find.text(messages.files_progress.replaceAll('{progress}', '50')),
      findsOneWidget,
    );
    expect(find.byType(LinearProgressIndicator), findsOneWidget);

    await tester.tap(find.text(messages.files_cancel));
    release.complete();
    await tester.pumpAndSettle();

    expect(store.writeCalls, 0);
    expect(find.text(messages.files_emptyTitle), findsOneWidget);
  });

  testWidgets('renders sanitized failures and retries the selected file', (
    WidgetTester tester,
  ) async {
    final Map<Object, String> cases = <Object, String>{
      UploadPermissionFailure(): messages.files_permissionTitle,
      UploadOfflineFailure(): messages.files_offlineTitle,
      UploadRejectedFailure(): messages.files_rejectedTitle,
      StateError('provider detail'): messages.files_unknownTitle,
    };

    for (final MapEntry<Object, String> entry in cases.entries) {
      final SelectedFile file = _file();
      final _FakeFilePickerPort picker = _FakeFilePickerPort(selection: file);
      final _FakeAttachmentUploader uploader = _FakeAttachmentUploader(
        failure: entry.key,
      );
      final AttachmentUploadController controller = await _pumpFilesPage(
        tester,
        picker: picker,
        uploader: uploader,
      );

      await tester.tap(find.text(messages.files_choose));
      await tester.pumpAndSettle();

      expect(find.text(entry.value), findsOneWidget);
      expect(find.text('invoice.pdf'), findsOneWidget);
      expect(find.text('3 bytes'), findsOneWidget);
      expect(find.text(messages.files_retry), findsOneWidget);

      uploader.failure = null;
      await tester.tap(find.text(messages.files_retry));
      await tester.pumpAndSettle();

      expect(picker.calls, 1);
      expect(uploader.calls, 2);
      expect(controller.state, isA<UploadSuccessState>());
      expect(find.text(messages.files_successTitle), findsOneWidget);
    }
  });
}

Future<AttachmentUploadController> _pumpFilesPage(
  WidgetTester tester, {
  _FakeFilePickerPort? picker,
  _FakeAttachmentUploader? uploader,
  _FakeUploadReferenceStore? store,
}) async {
  final AttachmentUploadController controller = AttachmentUploadController(
    picker: picker ?? _FakeFilePickerPort(),
    uploader: uploader ?? _FakeAttachmentUploader(),
    uploadReferences: store ?? _FakeUploadReferenceStore(),
  );
  addTearDown(controller.dispose);
  await tester.pumpWidget(
    MaterialApp(
      locale: const Locale('en', 'US'),
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        EnterpriseAdminLocalizationsDelegate(),
      ],
      supportedLocales: EnterpriseAdminLocalizations.supportedLocales,
      home: Scaffold(body: FilesPage(controller: controller)),
    ),
  );
  return controller;
}

SelectedFile _file() => SelectedFile(
  bytes: Uint8List.fromList(<int>[1, 2, 3]),
  contentType: 'application/pdf',
  fileName: 'invoice.pdf',
);

AttachmentUploadResult _result() => const AttachmentUploadResult(
  checksumSha256Hex:
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  driveUri: 'drive://spaces/space-1/nodes/node-1',
  fileName: 'invoice.pdf',
  nodeId: 'node-1',
  spaceId: 'space-1',
  uploadItemId: 'item-1',
  uploadSessionId: 'upload-1',
);

typedef _UploadOperation =
    Future<AttachmentUploadResult> Function(
      SelectedFile file, {
      void Function(UploadProgress progress)? onProgress,
      bool Function()? shouldAbort,
    });

class _FakeFilePickerPort implements FilePickerPort {
  _FakeFilePickerPort({this.selection, this.selectionFlight, this.started});

  SelectedFile? selection;
  final Future<SelectedFile?>? selectionFlight;
  final Completer<void>? started;
  int calls = 0;

  @override
  Future<SelectedFile?> pickAttachment() async {
    calls++;
    started?.complete();
    return selectionFlight ?? selection;
  }
}

class _FakeAttachmentUploader implements AttachmentUploader {
  _FakeAttachmentUploader({this.failure, this.operation});

  Object? failure;
  final _UploadOperation? operation;
  int calls = 0;

  @override
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) async {
    calls++;
    final _UploadOperation? active = operation;
    if (active != null) {
      return active(file, onProgress: onProgress, shouldAbort: shouldAbort);
    }
    final Object? error = failure;
    if (error != null) throw error;
    return _result();
  }
}

class _FakeUploadReferenceStore implements UploadReferenceStore {
  int writeCalls = 0;

  @override
  Future<List<PersistedUploadReference>> read() async =>
      <PersistedUploadReference>[];

  @override
  Future<void> write(List<PersistedUploadReference> references) async {
    writeCalls++;
  }

  @override
  Future<void> clear() async {}
}
