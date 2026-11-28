import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';

void main() {
  group('AttachmentUploadController', () {
    test(
      'starts idle and exposes an unmodifiable reference snapshot',
      () async {
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore(
          references: <PersistedUploadReference>[_reference(1)],
        );
        final AttachmentUploadController controller = _controller(store: store);
        addTearDown(controller.dispose);

        expect(controller.state, isA<UploadIdleState>());
        expect(controller.busy, isFalse);
        expect(controller.references, isEmpty);

        await controller.initialize();

        expect(store.readCalls, 1);
        expect(controller.references.single.nodeId, 'node-1');
        expect(
          () => controller.references.add(_reference(2)),
          throwsUnsupportedError,
        );
      },
    );

    test(
      'initializes in one flight and bounds persisted history to twenty',
      () async {
        final Completer<List<PersistedUploadReference>> read =
            Completer<List<PersistedUploadReference>>();
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore(
          readFlight: read.future,
        );
        final AttachmentUploadController controller = _controller(store: store);
        addTearDown(controller.dispose);

        final Future<void> first = controller.initialize();
        final Future<void> second = controller.initialize();
        expect(identical(first, second), isTrue);
        expect(store.readCalls, 1);

        read.complete(<PersistedUploadReference>[
          for (int index = 0; index < 25; index++) _reference(index),
        ]);
        await Future.wait(<Future<void>>[first, second]);

        expect(controller.references, hasLength(20));
        expect(controller.references.first.nodeId, 'node-0');
        expect(controller.references.last.nodeId, 'node-19');
      },
    );

    test(
      'clears unreadable history and fails closed when clearing also fails',
      () async {
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore(
          readFailure: const FormatException('invalid history'),
          clearFailure: StateError('storage unavailable'),
        );
        final AttachmentUploadController controller = _controller(store: store);
        addTearDown(controller.dispose);

        await controller.initialize();

        expect(store.clearCalls, 1);
        expect(controller.references, isEmpty);
        expect(controller.state, isA<UploadIdleState>());
      },
    );

    test('returns to idle when the picker is cancelled', () async {
      final _FakeFilePickerPort picker = _FakeFilePickerPort();
      final AttachmentUploadController controller = _controller(picker: picker);
      addTearDown(controller.dispose);
      final List<UploadViewState> states = <UploadViewState>[];
      controller.addListener(() => states.add(controller.state));

      await controller.pickAndUpload();

      expect(picker.calls, 1);
      expect(states.first, const UploadPickingState());
      expect(states.last, const UploadIdleState());
      expect(controller.busy, isFalse);
    });

    test(
      'ignores concurrent selection while a picker flight is active',
      () async {
        final Completer<SelectedFile?> selection = Completer<SelectedFile?>();
        final Completer<void> started = Completer<void>();
        final _FakeFilePickerPort picker = _FakeFilePickerPort(
          selectionFlight: selection.future,
          started: started,
        );
        final AttachmentUploadController controller = _controller(
          picker: picker,
        );
        addTearDown(controller.dispose);

        final Future<void> first = controller.pickAndUpload();
        await started.future;
        await controller.pickAndUpload();
        expect(picker.calls, 1);
        expect(controller.busy, isTrue);

        selection.complete(null);
        await first;
        expect(controller.state, isA<UploadIdleState>());
      },
    );

    test(
      'delegates selected bytes, publishes progress, and persists success',
      () async {
        final SelectedFile file = _file();
        final _FakeFilePickerPort picker = _FakeFilePickerPort(selection: file);
        final _FakeAttachmentUploader uploader = _FakeAttachmentUploader(
          operation:
              (
                SelectedFile selected, {
                void Function(UploadProgress progress)? onProgress,
                bool Function()? shouldAbort,
              }) async {
                expect(selected, same(file));
                expect(shouldAbort?.call(), isFalse);
                onProgress?.call(
                  UploadProgress(uploadedBytes: 2, totalBytes: file.sizeBytes),
                );
                return _result();
              },
        );
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore();
        final AttachmentUploadController controller = _controller(
          picker: picker,
          uploader: uploader,
          store: store,
        );
        addTearDown(controller.dispose);
        final List<UploadViewState> states = <UploadViewState>[];
        controller.addListener(() => states.add(controller.state));

        await controller.pickAndUpload();

        expect(uploader.calls, 1);
        expect(store.writeCalls, 1);
        expect(store.references.single.nodeId, 'node-1');
        expect(controller.references.single.nodeId, 'node-1');
        expect(controller.state, isA<UploadSuccessState>());
        expect(states.whereType<UploadReadyState>().single.file, same(file));
        expect(
          states.whereType<UploadUploadingState>().single.progress.fraction,
          closeTo(2 / 3, 0.0001),
        );
        expect(controller.busy, isFalse);
      },
    );

    test(
      'keeps only the twenty newest stable references after success',
      () async {
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore(
          references: <PersistedUploadReference>[
            for (int index = 0; index < 20; index++) _reference(index),
          ],
        );
        final AttachmentUploadController controller = _controller(
          picker: _FakeFilePickerPort(selection: _file()),
          store: store,
        );
        addTearDown(controller.dispose);
        await controller.initialize();

        await controller.pickAndUpload();

        expect(controller.references, hasLength(20));
        expect(controller.references.first.nodeId, 'node-1');
        expect(controller.references.last.nodeId, 'node-18');
        expect(store.references, hasLength(20));
      },
    );

    test('maps picker failures to sanitized retryable state', () async {
      final Map<Object, UploadViewFailureKind> cases =
          <Object, UploadViewFailureKind>{
            FilePermissionFailure(): UploadViewFailureKind.permission,
            FilePickerUnavailableFailure(): UploadViewFailureKind.offline,
            FileSelectionRejectedFailure(): UploadViewFailureKind.rejected,
            StateError('platform detail'): UploadViewFailureKind.unknown,
          };

      for (final MapEntry<Object, UploadViewFailureKind> entry
          in cases.entries) {
        final AttachmentUploadController controller = _controller(
          picker: _FakeFilePickerPort(failure: entry.key),
        );
        addTearDown(controller.dispose);

        await controller.pickAndUpload();

        expect(controller.state, isA<UploadFailureState>());
        expect(
          (controller.state as UploadFailureState).failure,
          entry.value,
          reason: entry.key.runtimeType.toString(),
        );
        expect(controller.busy, isFalse);
      }
    });

    test('maps uploader failures without exposing provider messages', () async {
      final Map<Object, UploadViewFailureKind> cases =
          <Object, UploadViewFailureKind>{
            UploadPermissionFailure(): UploadViewFailureKind.permission,
            UploadOfflineFailure(): UploadViewFailureKind.offline,
            UploadRejectedFailure(): UploadViewFailureKind.rejected,
            StateError('provider detail'): UploadViewFailureKind.unknown,
          };

      for (final MapEntry<Object, UploadViewFailureKind> entry
          in cases.entries) {
        final SelectedFile file = _file();
        final AttachmentUploadController controller = _controller(
          picker: _FakeFilePickerPort(selection: file),
          uploader: _FakeAttachmentUploader(failure: entry.key),
        );
        addTearDown(controller.dispose);

        await controller.pickAndUpload();

        final UploadFailureState state = controller.state as UploadFailureState;
        expect(state.file, same(file));
        expect(state.failure, entry.value);
      }
    });

    test(
      'retries the last selected file without opening the picker again',
      () async {
        final SelectedFile file = _file();
        final _FakeFilePickerPort picker = _FakeFilePickerPort(selection: file);
        final _FakeAttachmentUploader uploader = _FakeAttachmentUploader(
          failure: const UploadOfflineFailure(),
        );
        final AttachmentUploadController controller = _controller(
          picker: picker,
          uploader: uploader,
        );
        addTearDown(controller.dispose);
        await controller.pickAndUpload();
        expect(controller.state, isA<UploadFailureState>());

        uploader.failure = null;
        await controller.retry();

        expect(picker.calls, 1);
        expect(uploader.calls, 2);
        expect(
          uploader.files.every(
            (SelectedFile selected) => identical(selected, file),
          ),
          isTrue,
        );
        expect(controller.state, isA<UploadSuccessState>());
      },
    );

    test('retry opens the picker when no file was selected', () async {
      final _FakeFilePickerPort picker = _FakeFilePickerPort();
      final AttachmentUploadController controller = _controller(picker: picker);
      addTearDown(controller.dispose);

      await controller.retry();

      expect(picker.calls, 1);
      expect(controller.state, isA<UploadIdleState>());
    });

    test(
      'cancel aborts at the uploader boundary without persisting a result',
      () async {
        final Completer<void> started = Completer<void>();
        final Completer<void> release = Completer<void>();
        bool? abortObserved = false;
        final _FakeUploadReferenceStore store = _FakeUploadReferenceStore();
        final AttachmentUploadController controller = _controller(
          picker: _FakeFilePickerPort(selection: _file()),
          uploader: _FakeAttachmentUploader(
            operation:
                (
                  SelectedFile file, {
                  void Function(UploadProgress progress)? onProgress,
                  bool Function()? shouldAbort,
                }) async {
                  started.complete();
                  await release.future;
                  abortObserved = shouldAbort?.call();
                  return _result();
                },
          ),
          store: store,
        );
        addTearDown(controller.dispose);

        final Future<void> upload = controller.pickAndUpload();
        await started.future;
        controller.cancel();
        release.complete();
        await upload;

        expect(abortObserved, isTrue);
        expect(store.writeCalls, 0);
        expect(controller.references, isEmpty);
        expect(controller.state, isA<UploadIdleState>());
        expect(controller.busy, isFalse);
      },
    );

    test(
      'clears selected bytes and references from capability memory',
      () async {
        final _FakeFilePickerPort picker = _FakeFilePickerPort(
          selection: _file(),
        );
        final AttachmentUploadController controller = _controller(
          picker: picker,
        );
        addTearDown(controller.dispose);
        await controller.pickAndUpload();
        expect(controller.state, isA<UploadSuccessState>());

        controller.clearSensitiveState();

        expect(controller.state, isA<UploadIdleState>());
        expect(controller.references, isEmpty);
        picker.selection = null;
        await controller.retry();
        expect(picker.calls, 2);
      },
    );

    test('dispose drops retained reference history', () async {
      final _FakeUploadReferenceStore store = _FakeUploadReferenceStore(
        references: <PersistedUploadReference>[_reference(1)],
      );
      final AttachmentUploadController controller = _controller(store: store);
      await controller.initialize();

      controller.dispose();

      expect(controller.references, isEmpty);
    });
  });
}

AttachmentUploadController _controller({
  _FakeFilePickerPort? picker,
  _FakeAttachmentUploader? uploader,
  _FakeUploadReferenceStore? store,
}) => AttachmentUploadController(
  picker: picker ?? _FakeFilePickerPort(),
  uploader: uploader ?? _FakeAttachmentUploader(),
  uploadReferences: store ?? _FakeUploadReferenceStore(),
);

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

PersistedUploadReference _reference(int index) =>
    PersistedUploadReference.fromResult(
      AttachmentUploadResult(
        checksumSha256Hex:
            'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        driveUri: 'drive://spaces/space-1/nodes/node-$index',
        fileName: 'invoice-$index.pdf',
        nodeId: 'node-$index',
        spaceId: 'space-1',
        uploadItemId: 'item-$index',
        uploadSessionId: 'upload-$index',
      ),
      recordedAt: DateTime.utc(2026, 1, 1).add(Duration(seconds: index)),
    );

typedef _UploadOperation =
    Future<AttachmentUploadResult> Function(
      SelectedFile file, {
      void Function(UploadProgress progress)? onProgress,
      bool Function()? shouldAbort,
    });

class _FakeFilePickerPort implements FilePickerPort {
  _FakeFilePickerPort({
    this.selection,
    this.failure,
    this.selectionFlight,
    this.started,
  });

  SelectedFile? selection;
  Object? failure;
  final Future<SelectedFile?>? selectionFlight;
  final Completer<void>? started;
  int calls = 0;

  @override
  Future<SelectedFile?> pickAttachment() async {
    calls++;
    started?.complete();
    final Object? error = failure;
    if (error != null) throw error;
    return selectionFlight ?? selection;
  }
}

class _FakeAttachmentUploader implements AttachmentUploader {
  _FakeAttachmentUploader({this.failure, this.operation});

  Object? failure;
  final _UploadOperation? operation;
  final List<SelectedFile> files = <SelectedFile>[];
  int calls = 0;

  @override
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) async {
    calls++;
    files.add(file);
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
  _FakeUploadReferenceStore({
    List<PersistedUploadReference>? references,
    this.readFailure,
    this.clearFailure,
    this.readFlight,
  }) : references = List<PersistedUploadReference>.of(
         references ?? <PersistedUploadReference>[],
       );

  List<PersistedUploadReference> references;
  final Object? readFailure;
  final Object? clearFailure;
  final Future<List<PersistedUploadReference>>? readFlight;
  int readCalls = 0;
  int writeCalls = 0;
  int clearCalls = 0;

  @override
  Future<List<PersistedUploadReference>> read() async {
    readCalls++;
    final Object? error = readFailure;
    if (error != null) throw error;
    return readFlight ?? List<PersistedUploadReference>.of(references);
  }

  @override
  Future<void> write(List<PersistedUploadReference> references) async {
    writeCalls++;
    this.references = List<PersistedUploadReference>.of(references);
  }

  @override
  Future<void> clear() async {
    clearCalls++;
    final Object? error = clearFailure;
    if (error != null) throw error;
    references = <PersistedUploadReference>[];
  }
}
