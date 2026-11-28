import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';

void main() {
  group('mapUploadFailure', () {
    final Map<Object, UploadViewFailureKind> cases =
        <Object, UploadViewFailureKind>{
          FilePermissionFailure(): UploadViewFailureKind.permission,
          UploadPermissionFailure(): UploadViewFailureKind.permission,
          FilePickerUnavailableFailure(): UploadViewFailureKind.offline,
          UploadOfflineFailure(): UploadViewFailureKind.offline,
          FileSelectionRejectedFailure(): UploadViewFailureKind.rejected,
          UploadRejectedFailure(): UploadViewFailureKind.rejected,
          UploadUnauthorizedFailure(): UploadViewFailureKind.unknown,
          UploadUnknownFailure(): UploadViewFailureKind.unknown,
          StateError('provider detail'): UploadViewFailureKind.unknown,
        };

    for (final MapEntry<Object, UploadViewFailureKind> entry in cases.entries) {
      test('maps ${entry.key.runtimeType} to ${entry.value.name}', () {
        expect(mapUploadFailure(entry.key), entry.value);
      });
    }
  });

  group('UploadViewState', () {
    test('factories preserve selected content, progress, and result', () {
      final SelectedFile file = _file();
      const UploadProgress progress = UploadProgress(
        uploadedBytes: 2,
        totalBytes: 4,
      );
      final AttachmentUploadResult result = _result();

      expect(const UploadViewState.idle(), isA<UploadIdleState>());
      expect(const UploadViewState.picking(), isA<UploadPickingState>());
      final UploadReadyState ready =
          UploadViewState.ready(file) as UploadReadyState;
      final UploadUploadingState uploading =
          UploadViewState.uploading(file, progress) as UploadUploadingState;
      final UploadSuccessState success =
          UploadViewState.success(file, result) as UploadSuccessState;
      final UploadFailureState failure =
          UploadViewState.failure(file, UploadViewFailureKind.rejected)
              as UploadFailureState;

      expect(ready.file, same(file));
      expect(uploading.file, same(file));
      expect(uploading.progress, same(progress));
      expect(success.file, same(file));
      expect(success.result, same(result));
      expect(failure.file, same(file));
      expect(failure.failure, UploadViewFailureKind.rejected);
      expect(
        const UploadViewState.failure(null, UploadViewFailureKind.unknown),
        isA<UploadFailureState>(),
      );
    });
  });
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
