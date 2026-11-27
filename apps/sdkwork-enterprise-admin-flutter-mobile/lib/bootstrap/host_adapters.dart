import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

/// Host adapter that selects bytes only and never implements upload transport.
class FlutterFilePickerAdapter implements FilePickerPort {
  const FlutterFilePickerAdapter();

  @override
  Future<SelectedFile?> pickAttachment() async {
    try {
      final FilePickerResult? result = await FilePicker.platform.pickFiles(
        allowMultiple: false,
        withData: true,
        type: FileType.any,
      );
      final PlatformFile? file = result?.files.singleOrNull;
      if (file == null) return null;
      final Uint8List? bytes = file.bytes;
      final String name = file.name.trim();
      if (bytes == null ||
          bytes.isEmpty ||
          bytes.length > enterpriseAdminMaxAttachmentBytes ||
          name.isEmpty) {
        throw const FileSelectionRejectedFailure();
      }
      return SelectedFile(
        bytes: bytes,
        fileName: name,
        contentType: _lookupMimeType(name),
      );
    } on FileSelectionFailure {
      rethrow;
    } on PlatformException catch (error) {
      final String code = error.code.toLowerCase();
      if (code.contains('permission') || code.contains('denied')) {
        throw const FilePermissionFailure();
      }
      throw const FilePickerUnavailableFailure();
    } catch (_) {
      throw const FilePickerUnavailableFailure();
    }
  }
}

String _lookupMimeType(String name) {
  final int separator = name.lastIndexOf('.');
  if (separator < 0 || separator == name.length - 1) {
    return 'application/octet-stream';
  }
  return switch (name.substring(separator + 1).toLowerCase()) {
    'csv' => 'text/csv',
    'gif' => 'image/gif',
    'jpeg' || 'jpg' => 'image/jpeg',
    'json' => 'application/json',
    'mov' => 'video/quicktime',
    'mp3' => 'audio/mpeg',
    'mp4' => 'video/mp4',
    'pdf' => 'application/pdf',
    'png' => 'image/png',
    'txt' => 'text/plain',
    'webp' => 'image/webp',
    'zip' => 'application/zip',
    _ => 'application/octet-stream',
  };
}

/// OS-backed secure storage for the single private session record.
class FlutterSecureSessionStorage implements SessionStorage {
  const FlutterSecureSessionStorage(this._config);

  final SdkworkRuntimeConfig _config;

  static const FlutterSecureStorage _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  String get _key => enterpriseAdminSessionStorageKey(_config);

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String value) => _storage.write(key: _key, value: value);

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

/// Secure host persistence for stable Drive upload references only.
class FlutterSecureUploadReferenceStore implements UploadReferenceStore {
  const FlutterSecureUploadReferenceStore(this._config);

  final SdkworkRuntimeConfig _config;

  static const FlutterSecureStorage _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  String get _key => enterpriseAdminUploadReferenceStorageKey(_config);

  @override
  Future<List<PersistedUploadReference>> read() async {
    final String? source = await _storage.read(key: _key);
    if (source == null || source.trim().isEmpty) {
      return const <PersistedUploadReference>[];
    }
    final Object? decoded = jsonDecode(source);
    if (decoded is! List) {
      throw const FormatException('Upload reference store must be an array.');
    }
    return decoded.map((Object? item) {
      if (item is! Map) {
        throw const FormatException('Upload reference entry must be an object.');
      }
      return PersistedUploadReference.fromJson(jsonEncode(item));
    }).toList(growable: false);
  }

  @override
  Future<void> write(List<PersistedUploadReference> references) =>
      _storage.write(
        key: _key,
        value: jsonEncode(
          references.map((PersistedUploadReference item) => item.toJson()).toList(),
        ),
      );

  @override
  Future<void> clear() => _storage.delete(key: _key);
}
