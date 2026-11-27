import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

void main() {
  group('PersistedUploadReference', () {
    test('serializes stable Drive identity in a fixed key order', () {
      final PersistedUploadReference reference =
          PersistedUploadReference.fromResult(
            _result(),
            recordedAt: DateTime.utc(2026, 2, 3, 4, 5, 6, 789),
          );

      expect(reference.toJson().keys, <String>[
        'checksumSha256Hex',
        'fileName',
        'nodeId',
        'recordedAt',
        'spaceId',
        'uploadItemId',
        'uploadSessionId',
        'storageProviderId',
      ]);
      expect(
        jsonEncode(reference.toJson()),
        '{"checksumSha256Hex":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",'
        '"fileName":"invoice.pdf","nodeId":"node-1",'
        '"recordedAt":"2026-02-03T04:05:06.789Z","spaceId":"space-1",'
        '"uploadItemId":"item-1","uploadSessionId":"upload-1",'
        '"storageProviderId":null}',
      );
      expect(jsonEncode(reference.toJson()), isNot(contains('drive://')));
    });

    test('normalizes timestamps to UTC and round-trips provider identity', () {
      final PersistedUploadReference reference =
          PersistedUploadReference.fromJson(
            jsonEncode(
              _validReferenceJson(
                recordedAt: '2026-02-03T12:05:06.789+08:00',
                storageProviderId: 'provider-1',
              ),
            ),
          );

      expect(reference.recordedAt, DateTime.utc(2026, 2, 3, 4, 5, 6, 789));
      expect(reference.storageProviderId, 'provider-1');
      final PersistedUploadReference restored =
          PersistedUploadReference.fromJson(jsonEncode(reference.toJson()));
      expect(restored.toJson(), reference.toJson());
    });

    test('normalizes surrounding whitespace in persisted string fields', () {
      final PersistedUploadReference reference =
          PersistedUploadReference.fromJson(
            jsonEncode(_validReferenceJson(fileName: '  invoice.pdf  ')),
          );

      expect(reference.fileName, 'invoice.pdf');
    });

    test('rejects malformed, non-object, and incomplete records', () {
      const List<String> invalidSources = <String>[
        '{',
        'null',
        '[]',
        '"reference"',
        '{}',
      ];

      for (final String source in invalidSources) {
        expect(
          () => PersistedUploadReference.fromJson(source),
          throwsA(isA<FormatException>()),
          reason: source,
        );
      }
    });

    test('rejects invalid checksums and invalid recording times', () {
      final List<String> invalidChecksums = <String>[
        'A' * 64,
        'a' * 63,
        'g' * 64,
        '',
      ];
      for (final String checksum in invalidChecksums) {
        expect(
          () => PersistedUploadReference.fromJson(
            jsonEncode(_validReferenceJson(checksumSha256Hex: checksum)),
          ),
          throwsA(isA<FormatException>()),
          reason: checksum,
        );
      }
      expect(
        () => PersistedUploadReference.fromJson(
          jsonEncode(_validReferenceJson(recordedAt: 'not-a-date')),
        ),
        throwsA(isA<FormatException>()),
      );
    });

    test('rejects blank required identifiers and wrong field types', () {
      for (final String field in <String>[
        'fileName',
        'nodeId',
        'spaceId',
        'uploadItemId',
        'uploadSessionId',
      ]) {
        expect(
          () => PersistedUploadReference.fromJson(
            jsonEncode(_validReferenceJson()..[field] = '   '),
          ),
          throwsA(isA<FormatException>()),
          reason: field,
        );
      }
      for (final Object invalidValue in <Object>[42, true, <String>[]]) {
        expect(
          () => PersistedUploadReference.fromJson(
            jsonEncode(_validReferenceJson()..['nodeId'] = invalidValue),
          ),
          throwsA(isA<FormatException>()),
          reason: invalidValue.toString(),
        );
      }
    });
  });
}

Map<String, Object?> _validReferenceJson({
  String checksumSha256Hex =
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  String fileName = 'invoice.pdf',
  String recordedAt = '2026-02-03T04:05:06.789Z',
  String? storageProviderId,
}) => <String, Object?>{
  'checksumSha256Hex': checksumSha256Hex,
  'fileName': fileName,
  'nodeId': 'node-1',
  'recordedAt': recordedAt,
  'spaceId': 'space-1',
  'uploadItemId': 'item-1',
  'uploadSessionId': 'upload-1',
  'storageProviderId': storageProviderId,
};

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
