import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadEnv, resolveConfig } from 'vite';
import { describeRuntime, readAppBrandIdentity, readAppRuntimeEnvironment, toIamEnvironment } from '../src/appbase/runtime.ts';

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
const appRoot = fileURLToPath(new URL('../', import.meta.url));

function readJson(relativePath) {
  return JSON.parse(readFileSync(join(repositoryRoot, relativePath), 'utf8'));
}

test('browser runtime shares one Router context across the application and auth package', async () => {
  const config = await resolveConfig({
    configFile: join(appRoot, 'vite.config.ts'),
    mode: 'cloud.development',
    root: appRoot,
  }, 'serve');

  assert.ok(config.resolve.dedupe.includes('react-router-dom'));
  assert.ok(config.optimizeDeps.include.includes('react-router-dom'));
});

test('dev server responses bypass the browser HTTP cache', async () => {
  const config = await resolveConfig({
    configFile: join(appRoot, 'vite.config.ts'),
    mode: 'cloud.development',
    root: appRoot,
  }, 'serve');

  // A stored dev module that fails to read back from the browser disk cache
  // surfaces as ERR_CACHE_READ_FAILURE on the ETag/304 revalidation path and
  // breaks lazy imports at startup; dev responses must never be stored.
  assert.equal(config.server.headers['Cache-Control'], 'no-store');
  // Legacy entries stored before no-store existed must also never reach the
  // 304 path: the dev plugin strips conditional headers up front so they
  // self-heal with a full response instead of a cache read.
  assert.ok(
    config.plugins.some((plugin) => plugin.name === 'sdkwork-dev-strip-conditional-cache-headers'),
    'dev server must strip conditional cache headers before Vite responds',
  );
});

test('browser builds use root-relative assets so direct deep links can bootstrap', async () => {
  for (const mode of ['standalone.production', 'cloud.production']) {
    const config = await resolveConfig({
      configFile: join(appRoot, 'vite.config.ts'),
      mode,
      root: appRoot,
    }, 'build');

    assert.equal(config.base, '/', `${mode} must resolve assets from the application origin root`);
  }
});

test('all ten browser profiles materialize app and backend API URLs', () => {
  const environments = ['development', 'test', 'staging', 'demo', 'production'];

  for (const profile of ['standalone', 'cloud']) {
    for (const environment of environments) {
      const profilePath = `apps/sdkwork-enterprise-admin-pc/config/browser/runtime-env.${profile}.${environment}.json`;
      const config = readJson(profilePath);
      assert.equal(config.deploymentProfile, profile);
      assert.equal(config.environment, environment);
      assert.equal(config.VITE_SDKWORK_API_BASE_URL, config.appApiBaseUrl);
      assert.equal(config.VITE_SDKWORK_BACKEND_API_BASE_URL, config.backendApiBaseUrl);
      assert.ok(config.VITE_SDKWORK_API_BASE_URL.length > 0);
      assert.ok(config.VITE_SDKWORK_BACKEND_API_BASE_URL.length > 0);

      if (profile === 'standalone') {
        assert.equal(config.VITE_SDKWORK_API_BASE_URL, '/');
        assert.equal(config.VITE_SDKWORK_BACKEND_API_BASE_URL, '/');
        assert.equal(config.browserOriginMode, 'same-origin');
      }
    }
  }
});

test('all ten profiles carry a public application token for the matching lifecycle', () => {
  const environments = ['development', 'test', 'staging', 'demo', 'production'];

  for (const profile of ['standalone', 'cloud']) {
    for (const environment of environments) {
      const mode = `${profile}.${environment}`;
      const env = loadEnv(mode, appRoot, ['SDKWORK_']);
      const token = env.SDKWORK_ACCESS_TOKEN;
      assert.equal(typeof token, 'string', `${mode} must define SDKWORK_ACCESS_TOKEN`);
      const segments = token.split('.');
      assert.equal(segments.length, 3, `${mode} token must be a compact JWT`);
      const header = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf8'));
      const payload = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
      assert.equal(header.alg, 'none');
      assert.equal(header.kid, 'public-app-token');
      assert.equal(segments[2], 'public');
      assert.equal(payload.token_class, 'application');
      assert.equal(payload.token_type, 'access');
      assert.equal(payload.environment, environment);
      assert.deepEqual(payload.permission_scope, ['iam:self']);
    }
  }
});

test('cloud environments retain distinct API hosts', () => {
  const expectedHosts = {
    development: 'https://api-dev.sdkwork.com',
    test: 'https://api-test.sdkwork.com',
    staging: 'https://api-staging.sdkwork.com',
    demo: 'https://api-demo.sdkwork.com',
    production: 'https://api.sdkwork.com',
  };

  for (const [environment, host] of Object.entries(expectedHosts)) {
    const config = readJson(
      `apps/sdkwork-enterprise-admin-pc/config/browser/runtime-env.cloud.${environment}.json`,
    );
    assert.equal(config.VITE_SDKWORK_API_BASE_URL, host);
    assert.equal(config.VITE_SDKWORK_BACKEND_API_BASE_URL, host);
    assert.equal(config.browserOriginMode, 'cross-origin');
  }
});

test('runtime environment separates profile and lifecycle and reports both API surfaces', () => {
  const environment = readAppRuntimeEnvironment({
    VITE_SDKWORK_API_BASE_URL: ' / ',
    VITE_SDKWORK_BACKEND_API_BASE_URL: ' https://api-test.sdkwork.com ',
    VITE_SDKWORK_DEPLOYMENT_PROFILE: ' cloud ',
    VITE_SDKWORK_ENVIRONMENT: ' staging ',
    MODE: 'development',
  });

  assert.equal(environment.apiBaseUrl, '/');
  assert.equal(environment.backendApiBaseUrl, 'https://api-test.sdkwork.com');
  assert.equal(environment.profile, 'cloud');
  assert.equal(environment.environment, 'staging');
  assert.match(describeRuntime(environment), /api-configured · backend-api-configured$/);

  const unconfigured = readAppRuntimeEnvironment({ MODE: 'test' });
  assert.equal(unconfigured.apiBaseUrl, null);
  assert.equal(unconfigured.backendApiBaseUrl, null);
  assert.match(describeRuntime(unconfigured), /api-unconfigured · backend-api-unconfigured$/);
});

test('IAM lifecycle mapping preserves staging and demo isolation', () => {
  assert.equal(toIamEnvironment('development'), 'dev');
  assert.equal(toIamEnvironment('dev'), 'dev');
  assert.equal(toIamEnvironment('test'), 'test');
  assert.equal(toIamEnvironment('staging'), 'test');
  assert.equal(toIamEnvironment('demo'), 'test');
  assert.equal(toIamEnvironment('production'), 'prod');
  assert.equal(toIamEnvironment('prod'), 'prod');
  assert.throws(() => toIamEnvironment('sandbox'), /Unsupported enterprise-admin IAM environment/);
});

test('client environment materialization requires the backend API key', () => {
  const materialization = readJson('etc/client-env.materialization.json');
  const pcSurface = materialization.surfaces.find(
    (surface) => surface.id === 'sdkwork-enterprise-admin-pc',
  );

  assert.equal(pcSurface.bindings.VITE_SDKWORK_BACKEND_API_BASE_URL.required, true);
  assert.ok(pcSurface.requiredOutputKeys.includes('VITE_SDKWORK_BACKEND_API_BASE_URL'));
  assert.ok(pcSurface.requiredOutputKeys.includes('VITE_SDKWORK_API_BASE_URL'));
});

test('OEM brand identity resolves base and per-locale names from materialized env', () => {
  const brand = readAppBrandIdentity({
    VITE_SDKWORK_BRAND_NAME: ' BirdCoder ',
    VITE_SDKWORK_OEM_LOCALES: ' zh-CN ; en-US ',
    VITE_SDKWORK_BRAND_NAME_ZH_CN: '鸟码',
    VITE_SDKWORK_BRAND_NAME_EN_US: 'BirdCoder',
  });
  assert.equal(brand.brandName, 'BirdCoder');
  assert.deepEqual(brand.brandNames, { 'zh-CN': '鸟码', 'en-US': 'BirdCoder' });

  const localizedOnly = readAppBrandIdentity({
    VITE_SDKWORK_OEM_LOCALES: 'zh-CN',
    VITE_SDKWORK_BRAND_NAME_ZH_CN: '爱大学生',
  });
  assert.equal(localizedOnly.brandName, '爱大学生');
  assert.deepEqual(localizedOnly.brandNames, { 'zh-CN': '爱大学生' });

  assert.equal(readAppBrandIdentity({}), undefined);
  assert.equal(readAppBrandIdentity({ VITE_SDKWORK_OEM_LOCALES: '' }), undefined);
});
