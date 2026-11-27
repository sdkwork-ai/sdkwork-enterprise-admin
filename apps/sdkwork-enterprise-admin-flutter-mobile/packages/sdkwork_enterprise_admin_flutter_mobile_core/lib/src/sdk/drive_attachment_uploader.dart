import 'dart:async';
import 'dart:io';

import 'package:drive_uploader_composed/drive_uploader_composed.dart';

import '../../generated/upload_declaration.dart';
import '../platform/file_picker_port.dart';
import '../session/session_recovery_coordinator.dart';
import '../session/upload_failure.dart';

/// Application upload intent delegated to the composed Drive Uploader.
class DriveAttachmentUploader implements AttachmentUploader {
  const DriveAttachmentUploader(
    this._client, {
    SessionRecoveryCoordinator? recovery,
  }) : _recovery = recovery;

  final DriveAppClient _client;
  final SessionRecoveryCoordinator? _recovery;

  @override
  Future<AttachmentUploadResult> upload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) async {
    if (file.bytes.isEmpty ||
        file.bytes.length > enterpriseAdminMaxAttachmentBytes) {
      throw const UploadRejectedFailure();
    }
    try {
      Future<AttachmentUploadResult> operation() => _performUpload(
        file,
        onProgress: onProgress,
        shouldAbort: shouldAbort,
      );
      final SessionRecoveryCoordinator? recovery = _recovery;
      if (recovery == null) return await operation();
      return await recovery.execute<AttachmentUploadResult>(
        operation,
        isUnauthorized: (Object error) =>
            error is UploadUnauthorizedFailure ||
            (error is DriveUploaderException && error.code == 401),
        replayAfterRefresh: false,
      );
    } on UploadFailure {
      rethrow;
    } on DriveUploaderException catch (error) {
      throw _classify(error.code);
    } on SocketException {
      throw const UploadOfflineFailure();
    } on TimeoutException {
      throw const UploadOfflineFailure();
    } on HttpException {
      throw const UploadOfflineFailure();
    } catch (error) {
      final String message = error.toString();
      if (_looksLikeStatus(message, 401)) {
        throw const UploadUnauthorizedFailure();
      }
      if (_looksLikeStatus(message, 403)) {
        throw const UploadPermissionFailure();
      }
      if (_looksLikeStatus(message, 400) ||
          _looksLikeStatus(message, 413) ||
          _looksLikeStatus(message, 415)) {
        throw const UploadRejectedFailure();
      }
      if (message.contains('SocketException') ||
          message.contains('TimeoutException')) {
        throw const UploadOfflineFailure();
      }
      throw const UploadUnknownFailure();
    }
  }

  Future<AttachmentUploadResult> _performUpload(
    SelectedFile file, {
    void Function(UploadProgress progress)? onProgress,
    bool Function()? shouldAbort,
  }) async {
    final EnterpriseAdminUploadDeclaration declaration =
        EnterpriseAdminUploadDeclaration.attachment;
    final DriveUploaderUploadResult result = await _client.uploader
        .uploadAttachment(
          DriveUploaderRequest(
            blob: DriveUploaderBlob(
              bytes: file.bytes,
              fileName: file.fileName,
              contentType: file.contentType,
            ),
            appResourceType: declaration.appResourceType,
            appResourceId: declaration.appResourceId,
            scene: declaration.scene,
            source: declaration.source,
            uploadProfileCode: declaration.uploadProfileCode,
            onProgress: onProgress == null
                ? null
                : (DriveUploaderProgress value) => onProgress(
                    UploadProgress(
                      uploadedBytes: value.uploadedBytes,
                      totalBytes: value.totalBytes,
                    ),
                  ),
            shouldAbort: shouldAbort,
          ),
        );
    final String driveUri =
        'drive://spaces/${result.spaceId}/nodes/${result.nodeId}';
    if (result.uploadItemId.isEmpty ||
        result.uploadSessionId.isEmpty ||
        result.spaceId.isEmpty ||
        result.nodeId.isEmpty ||
        result.checksumSha256Hex.isEmpty ||
        !RegExp(r'^[A-Fa-f0-9]{64}$').hasMatch(result.checksumSha256Hex) ||
        result.driveUri != driveUri) {
      throw const UploadUnknownFailure();
    }
    return AttachmentUploadResult(
      checksumSha256Hex: result.checksumSha256Hex.toLowerCase(),
      driveUri: driveUri,
      fileName: file.fileName,
      nodeId: result.nodeId,
      spaceId: result.spaceId,
      uploadItemId: result.uploadItemId,
      uploadSessionId: result.uploadSessionId,
      storageProviderId: result.storageProviderId,
    );
  }

  static bool _looksLikeStatus(String message, int status) {
    return message.contains('HTTP $status:') ||
        message.contains('statusCode: $status') ||
        message.contains('status: $status');
  }

  UploadFailure _classify(int? code) {
    if (code == 401) return const UploadUnauthorizedFailure();
    if (code == 403) return const UploadPermissionFailure();
    if (code == 400 ||
        code == 408 ||
        code == 413 ||
        code == 415 ||
        code == 422) {
      return const UploadRejectedFailure();
    }
    if (code == 502 || code == 503 || code == 504) {
      return const UploadOfflineFailure();
    }
    return const UploadUnknownFailure();
  }
}
