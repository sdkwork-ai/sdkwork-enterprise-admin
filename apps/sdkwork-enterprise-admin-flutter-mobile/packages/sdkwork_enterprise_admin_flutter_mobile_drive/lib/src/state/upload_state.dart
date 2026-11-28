import 'package:flutter/foundation.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

/// Sanitized upload failure categories used by the files screen.
enum UploadViewFailureKind { permission, offline, rejected, unknown }

/// Immutable upload screen state.
@immutable
sealed class UploadViewState {
  const UploadViewState();

  const factory UploadViewState.idle() = UploadIdleState;
  const factory UploadViewState.picking() = UploadPickingState;
  const factory UploadViewState.ready(SelectedFile file) = UploadReadyState;
  const factory UploadViewState.uploading(
    SelectedFile file,
    UploadProgress progress,
  ) = UploadUploadingState;
  const factory UploadViewState.success(
    SelectedFile file,
    AttachmentUploadResult result,
  ) = UploadSuccessState;
  const factory UploadViewState.failure(
    SelectedFile? file,
    UploadViewFailureKind failure,
  ) = UploadFailureState;
}

/// No selection or transfer is active.
final class UploadIdleState extends UploadViewState {
  const UploadIdleState();
}

/// The host picker is open.
final class UploadPickingState extends UploadViewState {
  const UploadPickingState();
}

/// Bytes are selected and ready for Drive Uploader.
final class UploadReadyState extends UploadViewState {
  const UploadReadyState(this.file);

  /// Selected bytes and safe host metadata.
  final SelectedFile file;
}

/// Drive Uploader is transferring the selected bytes.
final class UploadUploadingState extends UploadViewState {
  const UploadUploadingState(this.file, this.progress);

  /// Selected bytes and safe host metadata.
  final SelectedFile file;

  /// Coarse progress projected by the injected uploader.
  final UploadProgress progress;
}

/// Drive returned a stable resource reference.
final class UploadSuccessState extends UploadViewState {
  const UploadSuccessState(this.file, this.result);

  /// Selected bytes and safe host metadata.
  final SelectedFile file;

  /// Stable Drive identity and integrity metadata.
  final AttachmentUploadResult result;
}

/// A sanitized picker or uploader failure is available for retry.
final class UploadFailureState extends UploadViewState {
  const UploadFailureState(this.file, this.failure);

  /// Last selected file, when selection completed.
  final SelectedFile? file;

  /// User-safe failure category.
  final UploadViewFailureKind failure;
}

/// Maps core failures without exposing provider messages.
UploadViewFailureKind mapUploadFailure(Object failure) => switch (failure) {
  FilePermissionFailure() ||
  UploadPermissionFailure() => UploadViewFailureKind.permission,
  FilePickerUnavailableFailure() ||
  UploadOfflineFailure() => UploadViewFailureKind.offline,
  FileSelectionRejectedFailure() ||
  UploadRejectedFailure() => UploadViewFailureKind.rejected,
  _ => UploadViewFailureKind.unknown,
};
