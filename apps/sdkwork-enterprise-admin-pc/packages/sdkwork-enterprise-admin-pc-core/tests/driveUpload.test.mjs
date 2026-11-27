import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateUploadPercent } from '../src/driveUpload.ts';

test('calculateUploadPercent returns a bounded integer', () => {
  assert.equal(calculateUploadPercent({
    uploadedBytes: 25,
    totalBytes: 100,
    uploadedPartsCount: 1,
    totalParts: 4,
    status: 'uploading',
  }), 25);
  assert.equal(calculateUploadPercent({
    uploadedBytes: 150,
    totalBytes: 100,
    uploadedPartsCount: 2,
    totalParts: 2,
    status: 'completed',
  }), 100);
  assert.equal(calculateUploadPercent({
    uploadedBytes: 0,
    totalBytes: 0,
    uploadedPartsCount: 0,
    totalParts: 0,
    status: 'prepared',
  }), 0);
});
