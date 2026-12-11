import assert from 'node:assert/strict';
import test from 'node:test';

import { createDriveUploadPort } from '../src/services/driveUploadService.ts';

test('Drive upload port delegates to the SDK uploader with stable resource context', async () => {
  const calls = [];
  const client = {
    uploader: {
      uploadAttachment: async (request) => {
        calls.push(request);
        return {
          uploadItem: { id: 'upload-item-1', nodeId: 'node-1', spaceId: 'space-1' },
          uploadSession: { id: 'upload-session-1' },
          parts: [],
        };
      },
    },
  };

  const port = createDriveUploadPort(client);
  const file = new Blob(['hello'], { type: 'text/plain' });
  const result = await port.uploadAttachment({
    file,
    fileName: 'hello.txt',
    contentType: 'text/plain',
    appResourceType: 'enterprise_admin_attachment',
    appResourceId: 'sdkwork-enterprise-admin-pc',
    scene: 'enterprise_admin_file_center',
    source: 'sdkwork-enterprise-admin-pc',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].file, file);
  assert.equal(calls[0].appResourceType, 'enterprise_admin_attachment');
  assert.equal(calls[0].appResourceId, 'sdkwork-enterprise-admin-pc');
  assert.equal(calls[0].originalFileName, 'hello.txt');
  assert.deepEqual(result, {
    uploadItemId: 'upload-item-1',
    uploadSessionId: 'upload-session-1',
    nodeId: 'node-1',
    spaceId: 'space-1',
  });
});

test('Drive upload port resolves drive:// locators through the node download URL operation', async () => {
  const calls = [];
  const client = {
    uploader: { uploadAttachment: async () => { throw new Error('unused'); } },
    drive: {
      nodes: {
        downloadUrls: {
          retrieve: async (nodeId, params, options) => {
            calls.push([nodeId, params, options]);
            return { downloadUrl: 'https://cdn.example/node-9', signedSourceUrl: '', expiresAtEpochMs: '1', method: 'GET' };
          },
        },
      },
    },
  };

  const port = createDriveUploadPort(client);
  const url = await port.resolveDownloadUrl('drive://spaces/space-9/nodes/node-9');

  assert.equal(url, 'https://cdn.example/node-9');
  assert.deepEqual(calls, [['node-9', undefined, {}]]);
  await assert.rejects(port.resolveDownloadUrl('https://example.test/file.png'));
});
