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
  assert.doesNotMatch(shellSource, /import \{ FilesPage \} from '@sdkwork\/enterprise-admin-h5-drive'/u);
  assert.match(shellSource, /lazy\(\(\) => import\('@sdkwork\/enterprise-admin-h5-drive'\)/u);
  assert.match(shellSource, /lazy\(\(\) => import\('\.\/pages\/OverviewPage\.js'\)/u);
  assert.match(shellSource, /lazy\(\(\) => import\('\.\/pages\/ComponentsPage\.js'\)/u);
  assert.match(shellSource, /lazy\(\(\) => import\('\.\/pages\/LoginPage\.js'\)/u);
  assert.match(shellSource, /ensureDriveRuntime/u);
  assert.match(shellSource, /<FilesPage uploadPort=\{drivePorts\.uploadPort\} filesPort=\{drivePorts\.filesPort\} \/>/u);
  assert.match(shellSource, /type DriveFilesPort/u);
  assert.doesNotMatch(shellSource, /appResourceType|appResourceId|enterprise-admin-attachment/u);
  const indexSource = readSource('src/index.ts');
  assert.match(indexSource, /createDriveUploadService/u);
  assert.match(indexSource, /createDriveFilesService/u);
  assert.match(indexSource, /useDriveUpload/u);
  assert.match(indexSource, /useDriveFiles/u);
  assert.match(indexSource, /createDriveFilesPort/u);
});

test('shell retains visited tabs hidden so switching back does not remount and refetch pages', () => {
  const source = readSource('src/EnterpriseAdminShell.tsx');
  assert.match(source, /visitedTabs/u);
  assert.match(source, /visitedTabs\.has\('overview'\)/u);
  assert.match(source, /hidden=\{tab !== 'overview'\}/u);
  assert.match(source, /visitedTabs\.has\('components'\)/u);
  assert.match(source, /hidden=\{tab !== 'components'\}/u);
  assert.match(source, /visitedTabs\.has\('files'\)/u);
  assert.match(source, /hidden=\{tab !== 'files'\}/u);
});

test('shell delegates canonical browser history and deep-link restoration to core', () => {
  const source = readSource('src/EnterpriseAdminShell.tsx');
  assert.match(source, /createH5RouteController\(window\)/u);
  assert.match(source, /useSyncExternalStore\(/u);
  assert.match(source, /routeController\.connect\(\)/u);
  assert.match(source, /return \(\) => routeController\.disconnect\(\)/u);
  assert.match(source, /onClick=\{\(\) => routeController\.navigate\(route\.tab\)\}/u);
  assert.doesNotMatch(source, /window\.history|resolveH5RouteTab/u);

  const routesSource = readSource('../sdkwork-enterprise-admin-h5-core/src/routes.ts');
  assert.match(routesSource, /browser\.history\.pushState/u);
  assert.match(routesSource, /browser\.history\.replaceState/u);
  assert.match(routesSource, /browser\.addEventListener\('popstate'/u);
  assert.match(routesSource, /browser\.removeEventListener\('popstate'/u);
});

test('logout remains local-first and handles remote rejection', () => {
  const source = readSource('src/EnterpriseAdminShell.tsx');
  assert.match(source, /void sessionService\.logout\(\)/u);
  assert.match(source, /\.catch\(\(\) => undefined\)/u);
  assert.match(source, /\.finally\(\(\) => setSignedIn\(false\)\)/u);
});

test('login waits for explicit organization selection before entering the authenticated shell', () => {
  const source = readSource('src/pages/LoginPage.tsx');
  assert.match(source, /result\.kind === 'session'/u);
  assert.match(source, /setSelectedOrganizationId\(''\)/u);
  assert.match(source, /selection\.organizations\.map/u);
  assert.match(source, /checked=\{selectedOrganizationId === organization\.organizationId\}/u);
  assert.match(source, /disabled=\{pending \|\| !selectedOrganizationId\}/u);
  assert.match(source, /await sessionService\.selectOrganization\(selectedOrganizationId\)/u);
  assert.match(source, /sessionService\.cancelLogin\(\)/u);
  assert.doesNotMatch(source, /organizations\[0\]/u);
  assert.doesNotMatch(source, /continuationToken/u);
  assert.doesNotMatch(source, /@sdkwork\/(?:iam|drive)-app-sdk/u);
  assert.equal((source.match(/onSignedIn\(\)/gu) ?? []).length, 3);
});

test('dual-scope login offers personal and organization account types with accessible choice states', () => {
  const source = readSource('src/pages/LoginPage.tsx');
  assert.match(source, /<fieldset className="organization-choices"/u);
  assert.match(source, /<legend>/u);
  assert.doesNotMatch(source, /value="TENANT" disabled/u);
  assert.match(source, /value="enterprise"/u);
  assert.match(source, /value="personal"/u);
  assert.match(source, /await sessionService\.continueWithPersonal\(\)/u);
  assert.match(source, /sessionService\.login\(account, password, loginScope\)/u);
  assert.match(source, /role="alert"/u);
  assert.match(source, /role="status"/u);
  assert.match(source, /organization-choice\$\{selectedOrganizationId === organization\.organizationId \? ' is-selected'/u);

  const styles = readSource('src/styles.css');
  assert.match(styles, /\.organization-choice input/u);
  assert.match(styles, /\.organization-choice\.is-selected/u);
  assert.match(styles, /\.organization-choice:focus-within/u);
});

test('all login-page message keys are authored in the H5 message catalog', () => {
  const source = readSource('src/pages/LoginPage.tsx');
  const messages = readSource('../sdkwork-enterprise-admin-h5-commons/src/index.ts');
  for (const match of source.matchAll(/h5Message\('([^']+)'\)/gu)) {
    assert.ok(messages.includes(`'${match[1]}':`), `Missing message key: ${match[1]}`);
  }
});

test('mobile styles retain safe areas, internal scrolling, and touch-sized controls', () => {
  const source = readSource('src/styles.css');
  assert.match(source, /height:\s*100dvh/u);
  assert.match(source, /env\(safe-area-inset-/u);
  assert.match(source, /min-height:\s*44px/u);
  assert.match(source, /touch-action:\s*manipulation/u);
  assert.match(source, /overflow-y:\s*auto/u);
});
