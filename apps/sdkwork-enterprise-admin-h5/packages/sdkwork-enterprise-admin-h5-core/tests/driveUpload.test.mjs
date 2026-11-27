import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateUploadPercent,
  createDriveUploadPort,
  DriveUploadConfigurationError,
} from '../src/driveUpload.ts';

const attribution = {
  appResourceType: 'enterprise.attachment',
  appResourceId: 'sdkwork-enterprise-admin',
  scene: 'enterprise-admin-attachment',
  source: 'enterprise-admin-h5',
};

test('delegates file-only upload to Drive with declaration-bound attribution', async () => {
  const calls = [];
  const client = {
    uploader: {
      async uploadAttachment(request) {
        calls.push(request);
        return {
          uploadItem: { id: 'item-1', nodeId: 'node-1' },
          uploadSession: { id: 'session-1' },
        };
      },
    },
  };
  const port = createDriveUploadPort(client, attribution);
  const file = new Blob(['content'], { type: 'text/plain' });
  const controller = new AbortController();
  const progressEvents = [];
  const onProgress = (progress) => progressEvents.push(progress);

  const result = await port.uploadAttachment(
    { file, fileName: ' report.txt ', contentType: ' text/plain ' },
    { signal: controller.signal, onProgress },
  );

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    file,
    appResourceType: attribution.appResourceType,
    appResourceId: attribution.appResourceId,
    originalFileName: ' report.txt ',
    contentType: 'text/plain',
    scene: attribution.scene,
    source: attribution.source,
    signal: controller.signal,
    onProgress,
  });
  assert.deepEqual(progressEvents, []);
  assert.deepEqual(result, {
    uploadItemId: 'item-1',
    uploadSessionId: 'session-1',
    nodeId: 'node-1',
  });
});

test('uses Blob content type, omits absent options, and maps missing node ids to null', async () => {
  let request;
  const port = createDriveUploadPort({
    uploader: {
      async uploadAttachment(value) {
        request = value;
        return { uploadItem: { id: 'item-2' }, uploadSession: { id: 'session-2' } };
      },
    },
  }, attribution);
  const file = new Blob(['image'], { type: 'image/png' });

  const result = await port.uploadAttachment({ file, fileName: 'image.png', contentType: ' ' });

  assert.equal(request.contentType, 'image/png');
  assert.equal(Object.hasOwn(request, 'signal'), false);
  assert.equal(Object.hasOwn(request, 'onProgress'), false);
  assert.equal(result.nodeId, null);
});

test('rejects incomplete attribution before constructing an upload port', () => {
  assert.throws(
    () => createDriveUploadPort({ uploader: { uploadAttachment: async () => ({}) } }, {
      ...attribution,
      appResourceId: ' ',
    }),
    DriveUploadConfigurationError,
  );
});

test('calculates bounded upload percentages', () => {
  assert.equal(calculateUploadPercent({
    uploadedBytes: 1,
    totalBytes: 3,
    uploadedPartsCount: 1,
    totalParts: 3,
    status: 'uploading',
  }), 33);
  assert.equal(calculateUploadPercent({
    uploadedBytes: 10,
    totalBytes: 3,
    uploadedPartsCount: 3,
    totalParts: 3,
    status: 'completing',
  }), 100);
  assert.equal(calculateUploadPercent({
    uploadedBytes: 0,
    totalBytes: 0,
    uploadedPartsCount: 0,
    totalParts: 0,
    status: 'prepared',
  }), 0);
});
