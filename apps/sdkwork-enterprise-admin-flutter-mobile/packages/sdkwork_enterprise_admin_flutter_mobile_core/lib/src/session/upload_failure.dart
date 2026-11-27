/// Sanitized attachment-upload failures for UI state mapping.
sealed class UploadFailure implements Exception {
  const UploadFailure();
}

/// The selected file violates host or upload constraints.
final class UploadRejectedFailure extends UploadFailure {
  const UploadRejectedFailure();
}

/// The session cannot perform the upload.
final class UploadPermissionFailure extends UploadFailure {
  const UploadPermissionFailure();
}

/// Drive rejected the credential as expired or invalid.
///
/// The shared session coordinator handles recovery. The upload itself is never
/// replayed automatically because it is a mutation.
final class UploadUnauthorizedFailure extends UploadFailure {
  const UploadUnauthorizedFailure();
}

/// The device or Drive service is unreachable.
final class UploadOfflineFailure extends UploadFailure {
  const UploadOfflineFailure();
}

/// Drive returned an unexpected or incomplete result.
final class UploadUnknownFailure extends UploadFailure {
  const UploadUnknownFailure();
}
