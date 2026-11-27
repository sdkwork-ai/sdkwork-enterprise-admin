import 'package:flutter/foundation.dart';

/// Bytes and safe metadata returned by a host file picker.
@immutable
class SelectedFile {
  const SelectedFile({
    required this.bytes,
    required this.contentType,
    required this.fileName,
  });

  /// Selected bytes; the host does not implement an upload protocol.
  final Uint8List bytes;

  /// MIME type supplied by the host or a safe fallback.
  final String contentType;

  /// Display filename; never used as a filesystem path.
  final String fileName;

  /// Selected byte count.
  int get sizeBytes => bytes.length;
}

/// Host capability that only selects a file and returns its bytes.
abstract interface class FilePickerPort {
  /// Returns null when the user cancels selection.
  Future<SelectedFile?> pickAttachment();
}

/// Sanitized host picker failures.
sealed class FileSelectionFailure implements Exception {
  const FileSelectionFailure();
}

/// The user denied the platform picker permission.
final class FilePermissionFailure extends FileSelectionFailure {
  const FilePermissionFailure();
}

/// The picker is unavailable on this host.
final class FilePickerUnavailableFailure extends FileSelectionFailure {
  const FilePickerUnavailableFailure();
}

/// The selection is empty, too large, or has unsafe metadata.
final class FileSelectionRejectedFailure extends FileSelectionFailure {
  const FileSelectionRejectedFailure();
}

/// Coarse progress projected from Drive Uploader.
@immutable
class UploadProgress {
  const UploadProgress({required this.totalBytes, required this.uploadedBytes});

  final int totalBytes;
  final int uploadedBytes;

  /// Completion fraction clamped to the zero-to-one range.
  double get fraction =>
      totalBytes <= 0 ? 0 : (uploadedBytes / totalBytes).clamp(0, 1).toDouble();
}

/// Stable reference returned by Drive after upload completion.
@immutable
class AttachmentUploadResult {
  const AttachmentUploadResult({
    required this.checksumSha256Hex,
    required this.driveUri,
    required this.fileName,
    required this.nodeId,
    required this.spaceId,
    required this.uploadItemId,
    required this.uploadSessionId,
    this.storageProviderId,
  });

  final String checksumSha256Hex;
  final String driveUri;
  final String fileName;
  final String nodeId;
  final String spaceId;
  final String uploadItemId;
  final String uploadSessionId;
  final String? storageProviderId;
}

/// Upload boundary implemented only by the Drive Uploader adapter.
abstract interface class AttachmentUploader {
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  });
}

/// Maximum attachment size accepted by this foundation screen.
const int enterpriseAdminMaxAttachmentBytes = 50 * 1024 * 1024;
