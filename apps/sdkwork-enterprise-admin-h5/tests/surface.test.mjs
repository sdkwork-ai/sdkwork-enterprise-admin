import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const readJson = (relativePath) => JSON.parse(readFileSync(join(appRoot, relativePath), 'utf8'));

test('manifest declares only the canonical browser H5 runtime and backend identity', () => {
  const manifest = readJson('agent.app.config.json');
  assert.equal(manifest.schemaVersion, 3);
  assert.equal(manifest.app.appType, 'APP_REACT');
  assert.equal(manifest.backend.appId, 'sdkwork-enterprise-admin');
  assert.equal(manifest.backend.tenantId, '100001');
  assert.equal(manifest.backend.organizationId, '0');
  assert.deepEqual(manifest.backend.accessTokenPermissionScope, ['iam:self']);
  assert.equal(manifest.runtime.family, 'mobile');
  assert.equal(manifest.runtime.framework, 'react-h5');
  assert.deepEqual(manifest.runtime.clientArchitectures, ['h5']);
  assert.equal(manifest.runtime.defaultPlatform, 'H5');
  assert.deepEqual(manifest.publish.platforms, ['H5']);
  assert.equal(manifest.publish.config.framework, 'react-h5');
  assert.equal(manifest.artifacts.installConfig.metadata.releaseBuildDeferred, true);
});

test('core publishes the six required package entrypoints', () => {
  const corePackage = readJson('packages/sdkwork-enterprise-admin-h5-core/package.json');
  assert.deepEqual(Object.keys(corePackage.exports).sort(), [
    '.', './composition', './host', './modules', './sdk', './session',
  ].sort());
  for (const entry of Object.values(corePackage.exports)) {
    assert.ok(existsSync(join(appRoot, 'packages/sdkwork-enterprise-admin-h5-core', entry.import)));
  }
});

test('all authored packages and the application root have component contracts', () => {
  const contracts = [
    'specs/component.spec.json',
    'packages/sdkwork-enterprise-admin-h5-core/specs/component.spec.json',
    'packages/sdkwork-enterprise-admin-h5-commons/specs/component.spec.json',
    'packages/sdkwork-enterprise-admin-h5-shell/specs/component.spec.json',
  ];
  for (const path of contracts) {
    const contract = readJson(path);
    assert.ok(contract.component.name, path);
    assert.ok(contract.component.type, path);
  }
  assert.equal(readJson('specs/component.spec.json').component.type, 'h5-app');
});

test('all ten browser contracts are public, internally consistent, and token-free', () => {
  const directory = join(appRoot, 'config/browser');
  const files = readdirSync(directory).filter((name) => name.endsWith('.json')).sort();
  const environments = ['development', 'test', 'staging', 'demo', 'production'];
  const expected = ['standalone', 'cloud'].flatMap((profile) => (
    environments.map((environment) => `runtime-env.${profile}.${environment}.json`)
  )).sort();
  assert.deepEqual(files, expected);

  for (const file of files) {
    const source = readFileSync(join(directory, file), 'utf8');
    const config = JSON.parse(source);
    assert.equal(config.profileId, `${config.deploymentProfile}.${config.environment}`);
    assert.equal(config.runtimeTarget, 'browser');
    assert.equal(config.browserOriginMode, config.deploymentProfile === 'standalone' ? 'same-origin' : 'cross-origin');
    assert.equal(config.appApiBaseUrl, config.VITE_SDKWORK_API_BASE_URL);
    assert.equal(config.driveAppApiBaseUrl, config.VITE_SDKWORK_API_BASE_URL);
    assert.equal(config.appbaseAppApiBaseUrl, config.VITE_SDKWORK_API_BASE_URL);
    assert.doesNotMatch(source, /(?:access|auth|refresh)?token|secret|password|authorization/iu);
  }
});

test('component config and integration plan select H5 IAM, Appbase, and Drive', () => {
  const plan = readJson('specs/integration.plan.json');
  assert.equal(plan.architecture, 'h5');
  assert.deepEqual(plan.components.map((component) => component.packageName), [
    '@sdkwork/iam-app-sdk',
    '@sdkwork/appbase-mobile-react',
    '@sdkwork/drive-app-sdk',
  ]);
  for (const id of ['iam', 'appbase', 'drive']) {
    const config = readJson(`config/components/${id}.json`);
    assert.equal(config.runtime.architecture, 'h5');
    assert.equal(config.enabled, true);
  }
  assert.equal(readJson('config/components/drive.json').config.uploadProfile, 'attachment');
});

test('upload declaration binds one attachment profile to the backend application id', () => {
  const declaration = readJson('specs/upload.declaration.json');
  const manifest = readJson('agent.app.config.json');
  assert.equal(declaration.appId, manifest.backend.appId);
  assert.equal(declaration.declarations.length, 1);
  assert.equal(declaration.declarations[0].uploadProfileCode, 'attachment');
  assert.equal(declaration.declarations[0].appResourceIdKind, 'application');
  assert.ok(declaration.declarations[0].appResourceType);
  assert.ok(declaration.declarations[0].scene);
  assert.ok(declaration.declarations[0].source);
});

test('bootstrap uses the canonical public-token plugin without exposing its token through define', () => {
  const source = readFileSync(join(appRoot, 'vite.config.ts'), 'utf8');
  assert.match(source, /createSdkworkPublicApplicationAccessTokenVitePlugin\(/u);
  assert.match(source, /applicationId:\s*'sdkwork-enterprise-admin'/u);
  assert.doesNotMatch(source, /SDKWORK_ACCESS_TOKEN[^\n]*JSON\.stringify/u);
  assert.doesNotMatch(source, /['"]import\.meta\.env\.SDKWORK_ACCESS_TOKEN['"]/u);
});

test('browser-only workspace does not fabricate native host JSON', () => {
  const hostFiles = readdirSync(join(appRoot, 'config/host'));
  assert.deepEqual(hostFiles, ['README.md']);
});
