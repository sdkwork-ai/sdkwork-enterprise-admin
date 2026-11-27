import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../platform/file_picker_port.dart';

/// Stable Drive identity persisted for completed uploads.
///
/// This model deliberately excludes presigned URLs, provider credentials, and
/// upload bytes. Only identifiers and integrity metadata are serialized.
@immutable
class PersistedUploadReference {
  const PersistedUploadReference._({
    required this.checksumSha256Hex,
    required this.fileName,
    required this.nodeId,
    required this.recordedAt,
    required this.spaceId,
    required this.uploadItemId,
    required this.uploadSessionId,
    this.storageProviderId,
  });

  factory PersistedUploadReference.fromResult(
    AttachmentUploadResult result, {
    DateTime? recordedAt,
  }) {
    return PersistedUploadReference._(
      checksumSha256Hex: result.checksumSha256Hex,
      fileName: result.fileName,
      nodeId: result.nodeId,
      recordedAt: (recordedAt ?? DateTime.now()).toUtc(),
      spaceId: result.spaceId,
      uploadItemId: result.uploadItemId,
      uploadSessionId: result.uploadSessionId,
      storageProviderId: result.storageProviderId,
    );
  }

  factory PersistedUploadReference.fromJson(String source) {
    final Object? decoded = jsonDecode(source);
    if (decoded is! Map<String, Object?>) {
      throw const FormatException('Upload reference must be an object.');
    }
    final String? checksum = _string(decoded['checksumSha256Hex']);
    final String? fileName = _string(decoded['fileName']);
    final String? nodeId = _string(decoded['nodeId']);
    final String? recordedAtSource = _string(decoded['recordedAt']);
    final String? spaceId = _string(decoded['spaceId']);
    final String? uploadItemId = _string(decoded['uploadItemId']);
    final String? uploadSessionId = _string(decoded['uploadSessionId']);
    if (checksum == null ||
        !RegExp(r'^[a-f0-9]{64}$').hasMatch(checksum) ||
        fileName == null ||
        nodeId == null ||
        recordedAtSource == null ||
        spaceId == null ||
        uploadItemId == null ||
        uploadSessionId == null) {
      throw const FormatException('Upload reference is incomplete.');
    }
    final DateTime recordedAt = DateTime.parse(recordedAtSource).toUtc();
    return PersistedUploadReference._(
      checksumSha256Hex: checksum,
      fileName: fileName,
      nodeId: nodeId,
      recordedAt: recordedAt,
      spaceId: spaceId,
      uploadItemId: uploadItemId,
      uploadSessionId: uploadSessionId,
      storageProviderId: _string(decoded['storageProviderId']),
    );
  }

  final String checksumSha256Hex;
  final String fileName;
  final String nodeId;
  final DateTime recordedAt;
  final String spaceId;
  final String uploadItemId;
  final String uploadSessionId;
  final String? storageProviderId;

  Map<String, Object?> toJson() => <String, Object?>{
    'checksumSha256Hex': checksumSha256Hex,
    'fileName': fileName,
    'nodeId': nodeId,
    'recordedAt': recordedAt.toUtc().toIso8601String(),
    'spaceId': spaceId,
    'uploadItemId': uploadItemId,
    'uploadSessionId': uploadSessionId,
    'storageProviderId': storageProviderId,
  };

  static String? _string(Object? value) {
    if (value is! String) return null;
    final String normalized = value.trim();
    return normalized.isEmpty ? null : normalized;
  }
}

/// Secure host persistence for stable upload references only.
abstract interface class UploadReferenceStore {
  Future<List<PersistedUploadReference>> read();
  Future<void> write(List<PersistedUploadReference> references);
  Future<void> clear();
}
