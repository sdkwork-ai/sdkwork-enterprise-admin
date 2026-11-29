import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createDriveUploadService } from '../src/services/driveUploadService.ts';

const driveRoot = fileURLToPath(new URL('../', import.meta.url));
const readSource = (relativePath) => readFileSync(join(driveRoot, relativePath), 'utf8');

const input = {
  file: new Blob(['attachment'], { type: 'text/plain' }),
  fileName: 'attachment.txt',
  contentType: 'text/plain',
};
const result = {
  uploadItemId: 'item-1',
  uploadSessionId: 'session-1',
  nodeId: 'node-1',
};

test('upload service delegates to the injected port and preserves options and progress', async () => {
  const calls = [];
  const progressEvents = [];
  const controller = new AbortController();
  const onProgress = (progress) => progressEvents.push(progress);
  const service = createDriveUploadService({
    async uploadAttachment(value, options) {
      calls.push({ value, options });
      options.onProgress({
        uploadedBytes: 4,
        totalBytes: 10,
        uploadedPartsCount: 1,
        totalParts: 1,
        status: 'uploading',
      });
      return result;
    },
  });

  const outcome = await service.uploadAttachment(input, { signal: controller.signal, onProgress });

  assert.deepEqual(calls, [{ value: input, options: { signal: controller.signal, onProgress } }]);
  assert.equal(progressEvents[0].uploadedBytes, 4);
  assert.deepEqual(outcome, { status: 'completed', result });
});

test('upload service normalizes port failures without leaking details', async () => {
  const service = createDriveUploadService({
    async uploadAttachment() {
      throw new Error('provider secret and internal response');
    },
  });

  const outcome = await service.uploadAttachment(input);

  assert.deepEqual(outcome, {
    status: 'failed',
    code: 'UPLOAD_FAILED',
    message: 'Upload failed',
  });
  assert.doesNotMatch(JSON.stringify(outcome), /provider secret|internal response/u);
});

test('upload service recognizes typed permission failures without exposing transport details', async () => {
  for (const reason of [
    { code: 'FORBIDDEN', message: 'provider secret' },
    { httpStatus: 403, message: 'provider secret' },
    { problem: { status: 403 }, message: 'provider secret' },
  ]) {
    const service = createDriveUploadService({
      async uploadAttachment() {
        throw reason;
      },
    });
    const outcome = await service.uploadAttachment(input);
    assert.deepEqual(outcome, {
      status: 'failed',
      code: 'PERMISSION_DENIED',
      message: 'You do not have permission to upload attachments',
    });
    assert.doesNotMatch(JSON.stringify(outcome), /provider secret/u);
  }
});

test('capability exposes one public entry and shell-compatible adapter', () => {
  const packageJson = JSON.parse(readSource('package.json'));
  assert.equal(packageJson.name, '@sdkwork/enterprise-admin-h5-drive');
  assert.equal(packageJson.sdkwork.capability, 'drive');
  assert.deepEqual(Object.keys(packageJson.exports), ['.']);
  const index = readSource('src/index.ts');
  assert.match(index, /export \* from '\.\/pages\/FilesPage\.js'/u);
  assert.match(index, /export \* from '\.\/hooks\/useDriveUpload\.js'/u);
  assert.match(index, /export \* from '\.\/services\/driveUploadService\.js'/u);
  assert.match(index, /export \{ createDriveFilesPort, createDriveUploadPort \} from '@sdkwork\/enterprise-admin-h5-core'/u);
  assert.match(index, /export \* from '\.\/hooks\/useDriveFiles\.js'/u);
  assert.match(index, /export \* from '\.\/services\/driveFilesService\.js'/u);
  const contract = JSON.parse(readSource('specs/component.spec.json'));
  assert.equal(contract.component.capability, 'drive');
  assert.equal(contract.contracts.layerRole, 'frontend-feature');
  assert.deepEqual(contract.contracts.providedPorts, [{ name: 'enterprise-admin-h5-drive', export: '.' }]);
  assert.deepEqual(contract.contracts.runtimeEntrypoints, ['src/index.ts']);
});

test('hook owns transient upload state and consumes the capability service', () => {
  const source = readSource('src/hooks/useDriveUpload.ts');
  assert.match(source, /createDriveUploadService\(uploadPort\)/u);
  assert.match(source, /uploadService\.uploadAttachment\(input,/u);
  assert.match(source, /calculateUploadPercent\(progress\)/u);
  assert.match(source, /setState\(\{ status: 'idle' \}\)/u);
  assert.doesNotMatch(source, /error\.message|fetch\s*\(|Authorization/u);
});

test('files page remains presentation over the injected port without attribution or transport', () => {
  const source = readSource('src/pages/FilesPage.tsx');
  assert.match(source, /useDriveUpload\(uploadPort, input\)/u);
  assert.match(source, /role="progressbar"/u);
  assert.match(source, /role="alert"/u);
  assert.match(source, /role="status"/u);
  assert.match(source, /enterprise\.admin\.h5\.files\.empty/u);
  assert.match(source, /enterprise\.admin\.h5\.files\.upload'/u);
  assert.match(source, /state\.code === 'UPLOAD_FAILED'/u);
  assert.doesNotMatch(source, /appResourceType|appResourceId|enterprise-admin-attachment|fetch\s*\(|Authorization/u);
});

test('capability never imports generated SDKs or implements upload transport internals', () => {
  for (const relativePath of ['src/index.ts', 'src/hooks/useDriveUpload.ts', 'src/pages/FilesPage.tsx', 'src/services/driveUploadService.ts']) {
    const source = readSource(relativePath);
    assert.doesNotMatch(source, /@sdkwork\/(?:iam|drive)-app-sdk|\bfetch\s*\(|axios|Authorization|Access-Token|X-API-Key/u, relativePath);
    assert.doesNotMatch(source, /presign|objectKey|object-key|uploadSessions|upload_session/u, relativePath);
  }
});
