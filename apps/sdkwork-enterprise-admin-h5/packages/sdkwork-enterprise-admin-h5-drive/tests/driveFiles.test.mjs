import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createDriveFilesService } from '../src/services/driveFilesService.ts';

const driveRoot = fileURLToPath(new URL('../', import.meta.url));
const readSource = (relativePath) => readFileSync(join(driveRoot, relativePath), 'utf8');

const entry = {
  id: 'node-1',
  name: 'report.txt',
  kind: 'file',
  mimeType: 'text/plain',
  size: 2048,
  updatedAt: '2026-11-02T03:04:05.000Z',
  parentId: null,
};

test('files service forwards the query and preserves the SDK page token', async () => {
  const calls = [];
  const service = createDriveFilesService({
    async list(query) {
      calls.push(query);
      return { items: [entry], nextPageToken: 'cursor-2' };
    },
  });

  const outcome = await service.list({ pageSize: 20 });

  assert.deepEqual(calls, [{ pageSize: 20 }]);
  assert.deepEqual(outcome, {
    status: 'loaded',
    items: [entry],
    nextPageToken: 'cursor-2',
  });
});

test('files service omits an absent page token and reports an empty page honestly', async () => {
  const service = createDriveFilesService({
    async list() {
      return { items: [] };
    },
  });

  assert.deepEqual(await service.list({ pageSize: 20 }), { status: 'loaded', items: [] });
});

test('files service normalizes failures without leaking transport details', async () => {
  const service = createDriveFilesService({
    async list() {
      throw new Error('provider secret and internal response');
    },
  });

  const outcome = await service.list({ pageSize: 20 });

  assert.deepEqual(outcome, {
    status: 'failed',
    code: 'LOAD_FAILED',
    message: 'Drive files could not be loaded',
  });
  assert.doesNotMatch(JSON.stringify(outcome), /provider secret|internal response/u);
});

test('files service recognizes typed permission failures', async () => {
  for (const reason of [
    { code: 'FORBIDDEN', message: 'provider secret' },
    { httpStatus: 403, message: 'provider secret' },
    { problem: { status: 403 }, message: 'provider secret' },
  ]) {
    const service = createDriveFilesService({
      async list() {
        throw reason;
      },
    });
    const outcome = await service.list({ pageSize: 20 });
    assert.deepEqual(outcome, {
      status: 'failed',
      code: 'PERMISSION_DENIED',
      message: 'You do not have permission to view Drive files',
    });
    assert.doesNotMatch(JSON.stringify(outcome), /provider secret/u);
  }
});

test('files hook owns transient load state, appends token pages, and reuses one request id', () => {
  const source = readSource('src/hooks/useDriveFiles.ts');
  assert.match(source, /createDriveFilesService\(filesPort\)/u);
  assert.match(source, /service\.list\(\{ pageSize: DRIVE_FILES_PAGE_SIZE \}\)/u);
  assert.match(source, /service\.list\(\{ pageSize: DRIVE_FILES_PAGE_SIZE, pageToken \}\)/u);
  assert.match(source, /state\.nextPageToken === null/u);
  assert.match(source, /new Set\(current\.items\.map\(\(item\) => item\.id\)\)/u);
  assert.match(source, /requestRef\.current/u);
  assert.match(source, /useEffect\(\(\) => \{\s*void reload\(\);\s*\}, \[reload\]\);/u);
  assert.doesNotMatch(source, /\bfetch\s*\(|localStorage|Authorization|@sdkwork\/(?:iam|drive)-app-sdk/u);
});

test('files page renders the real list with loading, empty, error, retry, load-more, and upload refresh', () => {
  const source = readSource('src/pages/FilesPage.tsx');
  assert.match(source, /useDriveFiles\(filesPort\)/u);
  assert.match(source, /filesState\.items\.map/u);
  assert.match(source, /filesState\.status === 'loading'/u);
  assert.match(source, /filesState\.status === 'empty'/u);
  assert.match(source, /filesState\.status === 'error'/u);
  assert.match(source, /filesState\.nextPageToken !== null/u);
  assert.match(source, /onClick=\{\(\) => void loadMore\(\)\}/u);
  assert.match(source, /onClick=\{\(\) => void reload\(\)\}/u);
  assert.match(source, /if \(state\.status === 'completed'\) void reload\(\);/u);
  assert.match(source, /role="alert"/u);
  assert.match(source, /role="status"/u);
  assert.match(source, /enterprise\.admin\.h5\.files\.listEmpty/u);
  assert.match(source, /enterprise\.admin\.h5\.files\.loadMore/u);
  assert.doesNotMatch(source, /appResourceType|appResourceId|fetch\s*\(|Authorization|localStorage/u);
});

test('capability files modules never import generated SDKs or implement transport internals', () => {
  for (const relativePath of [
    'src/index.ts',
    'src/hooks/useDriveFiles.ts',
    'src/pages/FilesPage.tsx',
    'src/services/driveFilesService.ts',
  ]) {
    const source = readSource(relativePath);
    assert.doesNotMatch(source, /@sdkwork\/(?:iam|drive)-app-sdk|\bfetch\s*\(|axios|Authorization|Access-Token|X-API-Key/u, relativePath);
    assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB/iu, relativePath);
  }
});

test('new files message keys are authored in the H5 message catalog', () => {
  const messages = readSource('../sdkwork-enterprise-admin-h5-commons/src/index.ts');
  for (const key of [
    'enterprise.admin.h5.files.listTitle',
    'enterprise.admin.h5.files.loading',
    'enterprise.admin.h5.files.loadingMore',
    'enterprise.admin.h5.files.loadMore',
    'enterprise.admin.h5.files.loadFailed',
    'enterprise.admin.h5.files.listPermissionDenied',
    'enterprise.admin.h5.files.listEmpty',
    'enterprise.admin.h5.files.kindFile',
    'enterprise.admin.h5.files.kindFolder',
    'enterprise.admin.h5.files.unknownSize',
    'enterprise.admin.h5.files.updated',
  ]) {
    assert.ok(messages.includes(`'${key}':`), `Missing H5 message key: ${key}`);
  }
});
