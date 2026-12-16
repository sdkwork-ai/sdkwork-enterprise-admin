import assert from 'node:assert/strict';
import test from 'node:test';

import { createDrivePickerPort, createDriveUploadPort } from '../src/services/driveUploadService.ts';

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

test('Drive picker port maps spaces, nodes, and latest-version checksum from the SDK', async () => {
  const calls = [];
  const client = {
    drive: {
      spaces: {
        list: async (params) => {
          calls.push(['spaces.list', params]);
          return { items: [{ id: 'space-1', displayName: 'Team space' }], pageInfo: {} };
        },
      },
      nodes: {
        list: async (spaceId, params) => {
          calls.push(['nodes.list', spaceId, params]);
          return {
            items: [
              { id: 'folder-1', spaceId, nodeType: 'folder', nodeName: 'Packages', lifecycleStatus: 'active', version: '1', spaceType: 'team', createdAt: '', updatedAt: '' },
              { id: 'archive-1', spaceId, parentNodeId: 'folder-1', nodeType: 'file', nodeName: 'plugin.zip', contentLength: '2048', lifecycleStatus: 'active', version: '1', spaceType: 'team', createdAt: '', updatedAt: '' },
            ],
            pageInfo: {},
          };
        },
        retrieve: async (nodeId) => ({
          id: nodeId, spaceId: 'space-1', nodeType: 'file', nodeName: 'plugin.zip', contentLength: '2048',
          lifecycleStatus: 'active', version: '1', spaceType: 'team', createdAt: '', updatedAt: '',
        }),
      },
      versions: {
        list: async (nodeId, params) => {
          calls.push(['versions.list', nodeId, params]);
          return { items: [{ checksumSha256Hex: 'a'.repeat(64), contentLength: '2048' }], pageInfo: {} };
        },
      },
    },
  };

  const port = createDrivePickerPort(client);
  assert.deepEqual(await port.listSpaces(), [{ id: 'space-1', displayName: 'Team space' }]);
  assert.deepEqual(await port.listNodes('space-1', 'folder-1'), [
    { id: 'folder-1', spaceId: 'space-1', parentNodeId: null, name: 'Packages', kind: 'folder' },
    { id: 'archive-1', spaceId: 'space-1', parentNodeId: 'folder-1', name: 'plugin.zip', kind: 'file', sizeBytes: '2048' },
  ]);
  assert.equal((await port.readNode('archive-1'))?.name, 'plugin.zip');
  assert.deepEqual(await port.readNodeChecksum('archive-1'), { checksumSha256: 'a'.repeat(64), sizeBytes: '2048' });
  assert.deepEqual(calls[1], ['nodes.list', 'space-1', { pageSize: '100', sortBy: 'name', sortOrder: 'asc', parentNodeId: 'folder-1' }]);
});
