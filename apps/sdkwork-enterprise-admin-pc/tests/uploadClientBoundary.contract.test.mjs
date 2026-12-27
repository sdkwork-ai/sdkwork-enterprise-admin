import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Upload-boundary regression guard for the PC console.
 *
 * All local-file bytes must go straight to sdkwork-drive through the injected
 * DriveUploadPort (generated `client.uploader.uploadAttachment`; the Drive
 * backend issues the signed upload URLs). The console must never dispatch a
 * base64 archive upload through the skills/plugins backend operations again.
 */

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function collectProductionSources(relativeDir) {
  const absoluteDir = path.join(appRoot, relativeDir);
  const out = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (['node_modules', 'dist', 'tests', 'test', 'generated'].includes(entry.name)) continue;
        walk(path.join(directory, entry.name));
      } else if (/\.(ts|tsx)$/u.test(entry.name) && !/\.(test|spec)\./u.test(entry.name)) {
        out.push(path.relative(appRoot, path.join(directory, entry.name)).replaceAll('\\', '/'));
      }
    }
  };
  walk(absoluteDir);
  return out;
}

const packageDirs = readdirSync(path.join(appRoot, 'packages'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => {
    try {
      readdirSync(path.join(appRoot, 'packages', name, 'src'));
      return true;
    } catch {
      return false;
    }
  });
const sources = [
  ...collectProductionSources('src'),
  ...packageDirs.flatMap((name) => collectProductionSources(`packages/${name}/src`)),
].sort();
const read = (relativePath) => readFileSync(path.join(appRoot, relativePath), 'utf8');

const DRIVE_PORT_ADAPTER = 'packages/sdkwork-enterprise-admin-pc-shell/src/services/driveUploadService.ts';
const EXPECTED_FILE_INPUT_FILES = [
  'packages/sdkwork-enterprise-admin-pc-admin-agents/src/pages/AgentEditorPage.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-agents/src/pages/AgentPackageUpload.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-agents/src/pages/AgentsPage.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-experts/src/pages/AdminExpertsPage.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-experts/src/pages/ExpertEditorPage.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-payment-config/src/components/PaymentAccountWizard.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-plugins/src/components/PluginArchiveUploadField.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-plugins/src/pages/AdminPluginsPage.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-skills/src/components/SkillArchiveUploadField.tsx',
  'packages/sdkwork-enterprise-admin-pc-admin-skills/src/components/SkillImportDialog.tsx',
  'packages/sdkwork-enterprise-admin-pc-shell/src/components/DriveUploadPanel.tsx',
];
const PAYMENT_CREDENTIAL_READER = 'packages/sdkwork-enterprise-admin-pc-admin-payment-config/src/components/PaymentAccountWizard.tsx';

test('console production source never dispatches a server-side archive upload', () => {
  for (const relativePath of sources) {
    const source = read(relativePath);
    assert.doesNotMatch(
      source,
      /\.uploadArchive\s*\(/u,
      `${relativePath} must not call the backend uploadArchive operation; upload through DriveUploadPort instead`,
    );
    for (const forbidden of ['archiveBase64', 'readBlobAsBase64']) {
      assert.ok(!source.includes(forbidden), `${relativePath} must not carry the server-upload marker ${forbidden}`);
    }
  }
  for (const relativePath of [
    'packages/sdkwork-enterprise-admin-pc-admin-skills/src/services/enterpriseAdminSkillsService.ts',
    'packages/sdkwork-enterprise-admin-pc-admin-plugins/src/services/enterpriseAdminPluginsService.ts',
  ]) {
    const source = read(relativePath);
    assert.ok(!source.includes("'uploadArchive'"), `${relativePath} must not select the backend uploadArchive operation`);
  }
});

test('generated Drive uploader is touched only by the shell DriveUploadPort adapter', () => {
  for (const relativePath of sources) {
    const source = read(relativePath);
    if (relativePath === DRIVE_PORT_ADAPTER) {
      assert.match(source, /client\.uploader\.uploadAttachment\s*\(/u);
      continue;
    }
    assert.doesNotMatch(
      source,
      /client\.uploader\.uploadAttachment\s*\(/u,
      `${relativePath} must go through the injected DriveUploadPort, not the generated uploader directly`,
    );
    const withoutPortCalls = source.replaceAll('uploadPort.uploadAttachment(', '');
    assert.ok(
      !withoutPortCalls.includes('.uploadAttachment('),
      `${relativePath} must call uploadAttachment only through the injected upload port`,
    );
  }
});

test('every file input in the PC console is an inventoried upload entry', () => {
  const fileInputFiles = sources.filter((relativePath) => /type=["']file["']/u.test(read(relativePath)));
  assert.deepEqual(fileInputFiles, EXPECTED_FILE_INPUT_FILES);

  const uploadPackages = new Set(
    fileInputFiles
      .filter((relativePath) => relativePath !== PAYMENT_CREDENTIAL_READER)
      .map((relativePath) => relativePath.split('/')[1]),
  );
  for (const packageName of uploadPackages) {
    const packageSources = sources.filter((relativePath) => relativePath.startsWith(`packages/${packageName}/`));
    const combined = packageSources.map(read).join('\n');
    assert.ok(
      combined.includes('DriveUploadPort'),
      `${packageName} selects files but does not consume the injected DriveUploadPort`,
    );
    assert.ok(
      /uploadPort\.uploadAttachment\(|uploadLocalPackage\(|uploadExpertPackage\(/u.test(combined),
      `${packageName} selects files but has no Drive-backed upload path`,
    );
  }
});

test('payment configuration credential files are read locally into secret fields, not uploaded', () => {
  const source = read(PAYMENT_CREDENTIAL_READER);
  assert.ok(source.includes('void file.text()'), 'credential files must stay a local text read');
  assert.ok(!source.includes('uploadAttachment('), 'payment credential files must not be sent to Drive');
  assert.ok(!source.includes('uploadLocalPackage(') && !source.includes('uploadExpertPackage('));
});
