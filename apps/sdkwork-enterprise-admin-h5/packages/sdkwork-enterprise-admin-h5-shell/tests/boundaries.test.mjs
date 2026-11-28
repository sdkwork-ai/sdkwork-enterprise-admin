import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const shellRoot = fileURLToPath(new URL('../', import.meta.url));

function readSource(relativePath) {
  return readFileSync(join(shellRoot, relativePath), 'utf8');
}

function listTypeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(path);
    return /\.tsx?$/u.test(entry.name) ? [path] : [];
  });
}

test('shell keeps Drive behavior in the capability and avoids generated SDK/raw HTTP imports', () => {
  assert.equal(
    readSource('src/services/driveUploadService.ts').trim(),
    "export { createDriveUploadPort } from '@sdkwork/enterprise-admin-h5-drive';",
  );
  for (const path of listTypeScriptFiles(join(shellRoot, 'src'))) {
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(source, /@sdkwork\/(?:iam|drive)-app-sdk/u, path);
    assert.doesNotMatch(source, /\bfetch\s*\(/u, path);
    assert.doesNotMatch(source, /['"]Authorization['"]/u, path);
  }
});

test('shell mounts Drive through its public entry and retains only compatibility re-exports', () => {
  assert.equal(
    readSource('src/pages/FilesPage.tsx').trim(),
    "export { FilesPage } from '@sdkwork/enterprise-admin-h5-drive';",
  );
  assert.equal(
    readSource('src/hooks/useDriveUpload.ts').trim(),
    "export { useDriveUpload, type DriveUploadState } from '@sdkwork/enterprise-admin-h5-drive';",
  );
  const shellSource = readSource('src/EnterpriseAdminShell.tsx');
  assert.match(shellSource, /import \{ FilesPage \} from '@sdkwork\/enterprise-admin-h5-drive'/u);
  assert.match(shellSource, /<FilesPage uploadPort=\{uploadPort\} \/>/u);
  assert.doesNotMatch(shellSource, /appResourceType|appResourceId|enterprise-admin-attachment/u);
  const indexSource = readSource('src/index.ts');
  assert.match(indexSource, /createDriveUploadService/u);
  assert.match(indexSource, /useDriveUpload/u);
});

test('logout remains local-first and handles remote rejection', () => {
  const source = readSource('src/EnterpriseAdminShell.tsx');
  assert.match(source, /void sessionService\.logout\(\)/u);
  assert.match(source, /\.catch\(\(\) => undefined\)/u);
  assert.match(source, /\.finally\(\(\) => setSignedIn\(false\)\)/u);
});

test('mobile styles retain safe areas, internal scrolling, and touch-sized controls', () => {
  const source = readSource('src/styles.css');
  assert.match(source, /height:\s*100dvh/u);
  assert.match(source, /env\(safe-area-inset-/u);
  assert.match(source, /min-height:\s*44px/u);
  assert.match(source, /touch-action:\s*manipulation/u);
  assert.match(source, /overflow-y:\s*auto/u);
});
