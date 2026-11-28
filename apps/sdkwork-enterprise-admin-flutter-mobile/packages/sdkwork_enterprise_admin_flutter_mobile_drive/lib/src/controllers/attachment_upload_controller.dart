import 'package:flutter/foundation.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../state/upload_state.dart';

/// Coordinates host selection and injected Drive Uploader presentation state.
class AttachmentUploadController extends ChangeNotifier {
  AttachmentUploadController({
    required FilePickerPort picker,
    required AttachmentUploader uploader,
    required UploadReferenceStore uploadReferences,
  }) : _picker = picker,
       _uploader = uploader,
       _uploadReferences = uploadReferences;

  final FilePickerPort _picker;
  final AttachmentUploader _uploader;
  final UploadReferenceStore _uploadReferences;
  UploadViewState _state = const UploadIdleState();
  SelectedFile? _lastFile;
  List<PersistedUploadReference> _references =
      const <PersistedUploadReference>[];
  Future<void>? _initializationFlight;
  bool _busy = false;
  bool _abortRequested = false;
  bool _disposed = false;

  /// Current immutable view state.
  UploadViewState get state => _state;

  /// Whether selection or upload is active.
  bool get busy => _busy;

  /// Stable upload references loaded from secure host storage.
  List<PersistedUploadReference> get references =>
      List<PersistedUploadReference>.unmodifiable(_references);

  /// Loads stable references without performing IO during widget builds.
  Future<void> initialize() {
    final Future<void>? active = _initializationFlight;
    if (active != null) return active;
    late final Future<void> flight;
    flight = _loadReferences().whenComplete(() {
      if (identical(_initializationFlight, flight)) {
        _initializationFlight = null;
      }
    });
    _initializationFlight = flight;
    return flight;
  }

  Future<void> _loadReferences() async {
    try {
      final List<PersistedUploadReference> loaded = await _uploadReferences
          .read();
      _references = loaded.take(20).toList(growable: false);
    } catch (_) {
      _references = const <PersistedUploadReference>[];
      try {
        await _uploadReferences.clear();
      } catch (_) {
        // In-memory history remains empty and fail-closed.
      }
    }
    _notify();
  }

  /// Clears sensitive bytes and references from capability memory.
  void clearSensitiveState() {
    _references = const <PersistedUploadReference>[];
    _lastFile = null;
    _setState(const UploadIdleState());
    _notify();
  }

  /// Selects bytes and delegates the transfer to Drive Uploader.
  Future<void> pickAndUpload() async {
    if (_busy) return;
    _busy = true;
    _abortRequested = false;
    _setState(const UploadPickingState());
    try {
      final SelectedFile? file = await _picker.pickAttachment();
      if (file == null) {
        _setState(const UploadIdleState());
        return;
      }
      _lastFile = file;
      await _upload(file);
    } on FileSelectionFailure catch (failure) {
      _setState(UploadFailureState(_lastFile, mapUploadFailure(failure)));
    } on UploadFailure catch (failure) {
      _setState(UploadFailureState(_lastFile, mapUploadFailure(failure)));
    } catch (_) {
      _setState(UploadFailureState(_lastFile, UploadViewFailureKind.unknown));
    } finally {
      _busy = false;
      _notify();
    }
  }

  /// Retries the last selected file, or opens the picker when none exists.
  Future<void> retry() async {
    final SelectedFile? file = _lastFile;
    if (file == null) {
      await pickAndUpload();
      return;
    }
    if (_busy) return;
    _busy = true;
    _abortRequested = false;
    try {
      await _upload(file);
    } on UploadFailure catch (failure) {
      _setState(UploadFailureState(file, mapUploadFailure(failure)));
    } catch (_) {
      _setState(UploadFailureState(file, UploadViewFailureKind.unknown));
    } finally {
      _busy = false;
      _notify();
    }
  }

  /// Requests cancellation at the next Drive Uploader part boundary.
  void cancel() {
    if (!_busy) return;
    _abortRequested = true;
  }

  Future<void> _upload(SelectedFile file) async {
    _setState(UploadReadyState(file));
    try {
      final AttachmentUploadResult result = await _uploader.upload(
        file,
        onProgress: (UploadProgress progress) {
          if (!_abortRequested) _setState(UploadUploadingState(file, progress));
        },
        shouldAbort: () => _abortRequested,
      );
      if (_abortRequested) {
        _setState(const UploadIdleState());
      } else {
        final PersistedUploadReference reference =
            PersistedUploadReference.fromResult(result);
        final List<PersistedUploadReference> updated =
            <PersistedUploadReference>[
              reference,
              ..._references,
            ].take(20).toList(growable: false);
        await _uploadReferences.write(updated);
        _references = updated;
        _setState(UploadSuccessState(file, result));
      }
    } catch (_) {
      if (_abortRequested) {
        _setState(const UploadIdleState());
      } else {
        rethrow;
      }
    }
  }

  void _setState(UploadViewState state) {
    if (_disposed || _state == state) return;
    _state = state;
    _notify();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _abortRequested = true;
    _lastFile = null;
    _references = const <PersistedUploadReference>[];
    super.dispose();
  }
}
