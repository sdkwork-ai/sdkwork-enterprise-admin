// Windows drive-rooted WeChat DevTools CLI fixtures are intentionally asserted
// in this test to pin platform-specific CLI lookup behavior.
// WORKSPACE-PATH:allow-fixture
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { writeCredentialBundle } from '@sdkwork/iam-credential-entry/node-bootstrap';
import {
  createApplicationAccessToken,
  decodeApplicationAccessToken,
} from '../../sdkwork-specs/tools/app-access-token.mjs';
import {
  ONLINE_DEV_SURFACES,
  assertProductionApiOrigin,
  assertProductionApiReachable,
  buildFlutterDartDefines,
  buildFlutterRuntimeEnv,
  buildMiniProgramRuntimeEnv,
  buildOnlineDevPlan,
  findWechatDevtoolsCli,
  flutterDartDefineArgs,
  flutterRuntimeEnvPath,
  formatOnlineDevPlan,
  miniProgramRuntimeEnvPath,
  parseFlutterDevices,
  resolveOnlineDevSurfaceIds,
  resolveOemOnlineDevProfile,
  resolveProductionCredential,
  resolveProductionProxyTarget,
  resolveProductionProxyTargets,
  selectFlutterDevice,
} from '../scripts/sdkwork-command.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APPLICATION_ID = 'provisioned-enterprise-admin-pc';

function productionToken(overrides = {}) {
  return createApplicationAccessToken({
    appId: APPLICATION_ID,
    tenantId: '100001',
    organizationId: '0',
    ownershipScope: 'TENANT',
    loginScope: 'TENANT',
    deploymentProfile: 'cloud',
    environment: 'production',
    runtimeTarget: 'browser',
    ...overrides,
  });
}

function temporaryHome(t) {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enterprise-admin-production-'));
  const bundlePath = path.join(homeDir, '.sdkwork', 'enterprise-admin', 'credentials', 'cloud.production.json');
  t.after(() => {
    if (fs.existsSync(bundlePath)) fs.unlinkSync(bundlePath);
    for (const directory of [
      path.dirname(bundlePath),
      path.dirname(path.dirname(bundlePath)),
      path.dirname(path.dirname(path.dirname(bundlePath))),
      homeDir,
    ]) {
      if (fs.existsSync(directory)) fs.rmdirSync(directory);
    }
  });
  return { homeDir, bundlePath };
}

test('production proxy accepts only a domain-only HTTPS origin', () => {
  assert.equal(resolveProductionProxyTarget(' https://api.birdcoder.com/ '), 'https://api.birdcoder.com');
  assert.throws(() => resolveProductionProxyTarget(''), /is required/u);
  for (const value of [
    'api.birdcoder.com',
    'http://api.birdcoder.com',
    'https:api.birdcoder.com',
    'https://api.birdcoder.com/path',
    'https://api.birdcoder.com?probe=true',
    'https://api.birdcoder.com#fragment',
    'https://api.birdcoder.com:443',
    'https://api.birdcoder.com:8443',
    'https://user:secret@api.birdcoder.com',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'https://203.0.113.10',
  ]) {
    assert.throws(() => resolveProductionProxyTarget(value), /HTTPS origin/iu, value);
  }
});

test('an explicit production api origin must match the declared fan-out target', () => {
  assert.equal(
    assertProductionApiOrigin('https://api.birdcoder.com/', 'https://api.birdcoder.com'),
    'https://api.birdcoder.com',
  );
  assert.throws(
    () => assertProductionApiOrigin('https://api.sdkwork.com', 'https://api.birdcoder.com'),
    /does not match the cloud\.production fan-out target/u,
  );
  assert.throws(
    () => assertProductionApiOrigin('http://api.birdcoder.com', 'https://api.birdcoder.com'),
    /HTTPS origin/iu,
  );
});

test('production credential fails closed when private material is absent', async (t) => {
  const { homeDir } = temporaryHome(t);
  await assert.rejects(
    resolveProductionCredential({ env: {}, homeDir }),
    /provision it from a private secret source/u,
  );
});

test('production credential rejects placeholders and wrong-profile tokens', async (t) => {
  const { homeDir } = temporaryHome(t);
  await assert.rejects(
    resolveProductionCredential({
      env: { SDKWORK_ACCESS_TOKEN: productionToken(), SDKWORK_DEPLOY_APPLICATION_ID: '__SDKWORK_DEPLOY_APPLICATION_ID__' },
      homeDir,
    }),
    /provisioned SDKWORK_DEPLOY_APPLICATION_ID/u,
  );
  await assert.rejects(
    resolveProductionCredential({
      env: {
        SDKWORK_ACCESS_TOKEN: productionToken({ environment: 'development' }),
        SDKWORK_DEPLOY_APPLICATION_ID: APPLICATION_ID,
      },
      homeDir,
    }),
    /environment=development does not match production/u,
  );
});

test('production credential accepts a provisioned PC-scoped application token', async (t) => {
  const { homeDir } = temporaryHome(t);
  const accessToken = productionToken();
  assert.deepEqual(await resolveProductionCredential({
    env: {
      SDKWORK_ACCESS_TOKEN: accessToken,
      SDKWORK_DEPLOY_APPLICATION_ID: 'wrong-base-anchor',
      SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_PC: APPLICATION_ID,
    },
    homeDir,
  }), { accessToken, applicationId: APPLICATION_ID });
});

test('production credential rejects a signed operator token at the browser boundary', async (t) => {
  const { homeDir } = temporaryHome(t);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const accessToken = [
    encode({ alg: 'RS256', kid: 'operator', typ: 'JWT' }),
    encode({
      app_id: APPLICATION_ID,
      environment: 'production',
      exp: Math.floor(Date.now() / 1000) + 3600,
      organization_id: '0',
      tenant_id: '100001',
      token_class: 'operator',
      token_type: 'access',
    }),
    'signature',
  ].join('.');
  await assert.rejects(
    resolveProductionCredential({
      env: { SDKWORK_ACCESS_TOKEN: accessToken, SDKWORK_DEPLOY_APPLICATION_ID: APPLICATION_ID },
      homeDir,
    }),
    /header must declare alg=none and kid=public-app-token/u,
  );
});

test('production credential reads only a matching private bundle', async (t) => {
  const { homeDir, bundlePath } = temporaryHome(t);
  const accessToken = productionToken();
  writeCredentialBundle(bundlePath, {
    accessToken,
    appId: APPLICATION_ID,
    environment: 'production',
    deploymentProfile: 'cloud',
    source: 'test',
  });
  assert.deepEqual(await resolveProductionCredential({ env: {}, homeDir }), {
    accessToken,
    applicationId: APPLICATION_ID,
  });
  writeCredentialBundle(bundlePath, {
    accessToken,
    appId: APPLICATION_ID,
    environment: 'development',
    deploymentProfile: 'cloud',
    source: 'test',
  });
  await assert.rejects(
    resolveProductionCredential({ env: {}, homeDir }),
    /must declare environment=production and deploymentProfile=cloud/u,
  );
});

test('production health preflight uses the canonical remote health route', async () => {
  let request;
  await assertProductionApiReachable('https://api.birdcoder.com', async (url, options) => {
    request = { url, options };
    return new Response('{"status":"ok"}', { status: 200 });
  });
  assert.equal(request.url, 'https://api.birdcoder.com/healthz');
  assert.equal(request.options.cache, 'no-store');
  assert.equal(request.options.redirect, 'error');
  assert.ok(request.options.signal instanceof AbortSignal);
});

test('production health preflight fails without a local fallback', async () => {
  await assert.rejects(
    assertProductionApiReachable('https://api.birdcoder.com', async () => new Response(null, { status: 503 })),
    /health check failed.*HTTP 503/u,
  );
  await assert.rejects(
    assertProductionApiReachable('https://api.birdcoder.com', async () => {
      throw new Error('network unavailable');
    }),
    /production API is unreachable.*network unavailable/u,
  );
});

test('production startup contract keeps one client and a same-origin fan-out', () => {
  const rootPackage = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const pcPackage = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/sdkwork-enterprise-admin-pc/package.json'), 'utf8'));
  const topology = JSON.parse(fs.readFileSync(path.join(ROOT, 'specs/topology.spec.json'), 'utf8'));
  const override = fs.readFileSync(path.join(ROOT, 'etc/topology/overrides/cloud.production.env'), 'utf8');
  const viteConfig = fs.readFileSync(path.join(ROOT, 'apps/sdkwork-enterprise-admin-pc/vite.config.ts'), 'utf8');
  const command = fs.readFileSync(path.join(ROOT, 'scripts/sdkwork-command.mjs'), 'utf8');
  const profile = topology.orchestration.profiles['cloud.production'];

  assert.match(rootPackage.scripts.prod, /--deployment-profile cloud --environment production/u);
  assert.equal(pcPackage.scripts.prod, 'pnpm --dir ../.. prod');
  assert.equal(rootPackage.scripts['dev:online'], undefined);
  assert.equal(profile.processes.length, 1);
  assert.equal(profile.processes[0].role, 'client');
  assert.equal(profile.processes[0].bindEnv, 'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_INGRESS_BIND');
  assert.equal(profile.browserDeliveries[0].originMode, 'same-origin');
  assert.equal(profile.browserDeliveries[0].deliveryMode, 'dev-server-proxy');
  assert.equal(profile.browserDeliveries[0].preserveCanonicalPaths, true);
  assert.match(override, /^SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET=https:\/\/api\.birdcoder\.com$/mu);
  assert.match(override, /^SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_INGRESS_BIND=127\.0\.0\.1:4173$/mu);
  assert.match(override, /^SDKWORK_ENTERPRISE_ADMIN_PC_INTERNAL_DEV_PORT=4173$/mu);
  assert.match(viteConfig, /command === 'serve'/u);
  // Same-origin fan-out stays the default; the cross-origin browser base is an
  // explicit opt-in that only the cloud.production dev surface accepts.
  assert.match(viteConfig, /const sameOriginDev = !crossOriginDev && \(productionDev \|\| developmentDev\);/u);
  assert.match(viteConfig, /SDKWORK_BROWSER_API_ORIGIN/u);
  assert.match(viteConfig, /'\/app\/v3\/api': proxyOptions/u);
  assert.match(viteConfig, /'\/backend\/v3\/api': proxyOptions/u);
  assert.match(viteConfig, /changeOrigin: deploymentProfile === 'cloud'/u);
  assert.match(viteConfig, /secure: true/u);
  assert.match(viteConfig, /ws: false/u);
  assert.match(command, /browser-api-origin/u);
  assert.match(command, /assertProductionApiOrigin/u);
});

test('online dev registry covers every shipped client surface', () => {
  assert.deepEqual(
    ONLINE_DEV_SURFACES.map((surface) => surface.id),
    ['pc', 'h5', 'mini-program', 'flutter'],
  );
  for (const surface of ONLINE_DEV_SURFACES) {
    const appRoot = path.join(ROOT, surface.applicationRoot);
    assert.equal(fs.existsSync(appRoot), true, surface.id);
    const manifest = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.sdkwork.kind, surface.kind, surface.id);
    assert.equal(typeof surface.runner, 'string', surface.id);
    assert.equal(typeof surface.edgeInjection, 'string', surface.id);
    assert.equal(surface.browser, surface.id === 'pc' || surface.id === 'h5');
  }
});

test('online dev architecture selection keeps one surface or every runnable surface', () => {
  assert.deepEqual(resolveOnlineDevSurfaceIds(), ['pc']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('pc'), ['pc']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('h5'), ['h5']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('mini-program'), ['mini-program']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('flutter'), ['flutter']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('all'), ['pc', 'h5', 'mini-program', 'flutter']);
  assert.deepEqual(resolveOnlineDevSurfaceIds('pc,h5'), ['pc', 'h5']);
  assert.deepEqual(
    resolveOnlineDevSurfaceIds('browser,mini-program'),
    ['pc', 'h5', 'mini-program'],
  );
  assert.deepEqual(resolveOnlineDevSurfaceIds('h5,pc,h5'), ['h5', 'pc']);
  assert.throws(
    () => resolveOnlineDevSurfaceIds('harmony'),
    /pc, h5, mini-program, flutter, or all/u,
  );
  assert.throws(
    () => resolveOnlineDevSurfaceIds('pc,harmony'),
    /comma-separated list/u,
  );
});

test('the edge allow-list is the only source of acceptable production origins', () => {
  assert.deepEqual(
    resolveProductionProxyTargets('https://api.birdcoder.com', 'https://api.birdcoder.com'),
    ['https://api.birdcoder.com'],
  );
  assert.deepEqual(
    resolveProductionProxyTargets(
      'https://api.birdcoder.com, https://api.edge.example',
      'https://api.birdcoder.com',
    ),
    ['https://api.birdcoder.com', 'https://api.edge.example'],
  );
  assert.equal(
    assertProductionApiOrigin(
      'https://api.edge.example',
      'https://api.birdcoder.com',
      ['https://api.birdcoder.com', 'https://api.edge.example'],
    ),
    'https://api.edge.example',
  );
  assert.throws(
    () => assertProductionApiOrigin(
      'https://api.undeclared.example',
      'https://api.birdcoder.com',
      ['https://api.birdcoder.com'],
    ),
    /does not match the cloud\.production fan-out target/u,
  );
  assert.throws(
    () => resolveProductionProxyTargets('https://api.edge.example', 'https://api.birdcoder.com'),
    /must include the primary/u,
  );
});

test('the mini-program overlay pins the selected edge without editing the committed profile', () => {
  const sourcePath = path.join(
    ROOT,
    'apps/sdkwork-enterprise-admin-mini-program/config/mini-program/runtime-env.cloud.production.json',
  );
  const before = fs.readFileSync(sourcePath, 'utf8');
  const base = JSON.parse(before);
  const overlay = buildMiniProgramRuntimeEnv(base, { edge: 'https://api.birdcoder.com' });

  assert.equal(overlay.SDKWORK_API_BASE_URL, 'https://api.birdcoder.com');
  assert.equal(overlay.SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL, 'https://api.birdcoder.com');
  assert.equal(overlay.SDKWORK_DEPLOYMENT_PROFILE, 'cloud');
  assert.equal(overlay.SDKWORK_ENVIRONMENT, 'production');
  assert.equal(overlay.SDKWORK_PROFILE_ID, 'cloud.production');
  assert.equal(overlay.SDKWORK_RUNTIME_TARGET, 'mini-program');
  assert.equal(overlay.SDKWORK_ACCESS_TOKEN, base.SDKWORK_ACCESS_TOKEN);
  assert.equal(base.SDKWORK_API_BASE_URL, 'https://api.sdkwork.com');
  assert.equal(fs.readFileSync(sourcePath, 'utf8'), before);

  const generated = miniProgramRuntimeEnvPath();
  assert.equal(path.relative(ROOT, generated).replaceAll('\\', '/'), '.sdkwork/tmp/online-dev/mini-program/runtime-env.cloud.production.json');
});

test('Flutter online dev injects the canonical API selector and profile identities', () => {
  const defines = buildFlutterDartDefines({ edge: 'https://api.birdcoder.com' });
  assert.deepEqual(defines, {
    SDKWORK_API_BASE_URL: 'https://api.birdcoder.com/app/v3/api',
    SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
    SDKWORK_ENVIRONMENT: 'production',
    SDKWORK_PROFILE_ID: 'cloud.production',
  });
  assert.deepEqual(flutterDartDefineArgs(defines), [
    '--dart-define=SDKWORK_API_BASE_URL=https://api.birdcoder.com/app/v3/api',
    '--dart-define=SDKWORK_DEPLOYMENT_PROFILE=cloud',
    '--dart-define=SDKWORK_ENVIRONMENT=production',
    '--dart-define=SDKWORK_PROFILE_ID=cloud.production',
  ]);
});

test('the Flutter overlay pins the selected edge without editing the committed profile', () => {
  const sourcePath = path.join(
    ROOT,
    'apps/sdkwork-enterprise-admin-flutter-mobile/env/sdkwork.cloud.production.json',
  );
  const before = fs.readFileSync(sourcePath, 'utf8');
  const base = JSON.parse(before);
  const overlay = buildFlutterRuntimeEnv(base, { edge: 'https://api.birdcoder.com' });

  assert.equal(overlay.SDKWORK_API_BASE_URL, 'https://api.birdcoder.com/app/v3/api');
  assert.equal(
    overlay.SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL,
    'https://api.birdcoder.com/app/v3/api',
  );
  assert.equal(overlay.SDKWORK_DEPLOYMENT_PROFILE, 'cloud');
  assert.equal(overlay.SDKWORK_ENVIRONMENT, 'production');
  assert.equal(overlay.SDKWORK_PROFILE_ID, 'cloud.production');
  assert.equal(overlay.SDKWORK_ACCESS_TOKEN, base.SDKWORK_ACCESS_TOKEN);
  assert.equal(base.SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL, 'https://api.sdkwork.com');
  assert.equal(fs.readFileSync(sourcePath, 'utf8'), before);
  assert.equal(
    path.relative(ROOT, flutterRuntimeEnvPath()).replaceAll('\\', '/'),
    '.sdkwork/tmp/online-dev/flutter/sdkwork.cloud.production.json',
  );
});

test('Flutter device selection fails closed instead of guessing', () => {
  const devices = parseFlutterDevices(JSON.stringify([
    { id: 'emulator-5554', name: 'Android emulator', targetPlatform: 'android-arm64', isSupported: true },
    { id: 'macos', name: 'macOS', targetPlatform: 'darwin', isSupported: false },
  ]));
  assert.deepEqual(devices.map((device) => device.id), ['emulator-5554', 'macos']);
  assert.equal(selectFlutterDevice(devices, 'emulator-5554').id, 'emulator-5554');
  assert.throws(() => selectFlutterDevice(devices, 'iphone'), /not available to flutter run/u);
  assert.throws(() => selectFlutterDevice([], ''), /no available device/u);
  assert.throws(
    () => selectFlutterDevice([...devices, { id: 'second', name: 'Second', isSupported: true }], ''),
    /needs an explicit --device/u,
  );
});

test('WeChat DevTools lookup fails closed with guidance', () => {
  assert.throws(
    () => findWechatDevtoolsCli({ env: {}, exists: () => false, platform: 'win32' }),
    /WeChat DevTools CLI is required/u,
  );
  assert.equal(
    findWechatDevtoolsCli({
      env: { SDKWORK_WECHAT_DEVTOOLS_CLI: 'C:\\tools\\wechat\\cli.bat' },
      exists: (candidate) => candidate === 'C:\\tools\\wechat\\cli.bat',
      platform: 'win32',
    }),
    'C:\\tools\\wechat\\cli.bat',
  );
  assert.throws(
    () => findWechatDevtoolsCli({
      env: { SDKWORK_WECHAT_DEVTOOLS_CLI: 'C:\\missing\\cli.bat' },
      exists: () => false,
      platform: 'win32',
    }),
    /points at a missing path/u,
  );
});

test('all selects every runtime target in the dry-run plan', () => {
  const plan = buildOnlineDevPlan({
    architecture: 'all',
    edge: 'https://api.birdcoder.com',
    allowList: ['https://api.birdcoder.com'],
    ports: { pc: 4173, h5: 4174 },
  });
  assert.deepEqual(plan.surfaces.map((surface) => surface.id), [
    'pc',
    'h5',
    'mini-program',
    'flutter',
  ]);
  const pc = plan.surfaces[0];
  const h5 = plan.surfaces[1];
  const mini = plan.surfaces[2];
  const flutter = plan.surfaces[3];
  assert.equal(pc.port, 4173);
  assert.equal(h5.port, 4174);
  assert.equal(pc.originMode, 'same-origin');
  assert.equal(h5.originMode, 'same-origin');
  assert.equal(pc.injection.SDKWORK_DEV_API_PROXY_TARGET, 'https://api.birdcoder.com');
  assert.equal(pc.injection.SDKWORK_DEV_API_BASE_URL_OVERRIDE, '/');
  assert.equal(mini.generatedRuntimeEnvPath, '.sdkwork/tmp/online-dev/mini-program/runtime-env.cloud.production.json');
  assert.equal(mini.injection.SDKWORK_API_BASE_URL, 'https://api.birdcoder.com');
  assert.equal(flutter.command[0], 'flutter');
  assert.equal(flutter.command[1], 'run');
  assert.equal(flutter.command[2], '-d');
  assert.equal(flutter.command[3], '<device>');
  assert.ok(flutter.command.includes('--dart-define=SDKWORK_API_BASE_URL=https://api.birdcoder.com/app/v3/api'));
  assert.equal(flutter.generatedRuntimeEnvPath, '.sdkwork/tmp/online-dev/flutter/sdkwork.cloud.production.json');

  const rendered = formatOnlineDevPlan(plan);
  assert.match(rendered, /surfaces \(4\)/u);
  for (const id of ['pc', 'h5', 'mini-program', 'flutter']) {
    assert.match(rendered, new RegExp(`- ${id}:`, 'u'));
  }
  assert.doesNotMatch(rendered, /SDKWORK_ACCESS_TOKEN/u);
  assert.doesNotMatch(rendered, /eyJhbGciOiJub25l/u);
});

test('online dev plan fails closed for incompatible flags', () => {
  assert.throws(
    () => buildOnlineDevPlan({
      architecture: 'all',
      edge: 'https://api.birdcoder.com',
      ports: { pc: 4173, h5: 4174 },
      requestedPort: '5000',
    }),
    /--port applies to one browser surface/u,
  );
  assert.throws(
    () => buildOnlineDevPlan({
      architecture: 'mini-program',
      edge: 'https://api.birdcoder.com',
      browserApiOrigin: 'https://api.birdcoder.com',
    }),
    /applies only to browser surfaces/u,
  );
  assert.throws(
    () => buildOnlineDevPlan({
      architecture: 'h5',
      edge: 'https://api.birdcoder.com',
      browserApiOrigin: 'https://api.undeclared.example',
    }),
    /not declared by cloud\.production/u,
  );
});

test('online dev contract carriers declare the allow-list, H5 port, and fan-out wiring', () => {
  const override = fs.readFileSync(
    path.join(ROOT, 'etc/topology/overrides/cloud.production.env'),
    'utf8',
  );
  const resolved = fs.readFileSync(path.join(ROOT, 'etc/topology/cloud.production.env'), 'utf8');
  const h5Vite = fs.readFileSync(
    path.join(ROOT, 'apps/sdkwork-enterprise-admin-h5/vite.config.ts'),
    'utf8',
  );
  const miniBuild = fs.readFileSync(
    path.join(ROOT, 'apps/sdkwork-enterprise-admin-mini-program/scripts/build-runtime.mjs'),
    'utf8',
  );
  const flutterBootstrap = fs.readFileSync(
    path.join(ROOT, 'apps/sdkwork-enterprise-admin-flutter-mobile/lib/bootstrap/runtime.dart'),
    'utf8',
  );
  const flutterBuild = fs.readFileSync(
    path.join(ROOT, 'apps/sdkwork-enterprise-admin-flutter-mobile/scripts/build-runtime.mjs'),
    'utf8',
  );
  assert.match(override, /^SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGETS=https:\/\/api\.birdcoder\.com$/mu);
  assert.match(override, /^SDKWORK_ENTERPRISE_ADMIN_H5_INTERNAL_DEV_PORT=4174$/mu);
  assert.match(resolved, /^SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGETS=https:\/\/api\.birdcoder\.com$/mu);
  assert.match(resolved, /^SDKWORK_ENTERPRISE_ADMIN_H5_INTERNAL_DEV_PORT=4174$/mu);
  assert.match(h5Vite, /const sameOriginDev = productionDev && browserApiOrigin\.length === 0;/u);
  assert.match(h5Vite, /'\/app\/v3\/api': proxyOptions/u);
  assert.match(h5Vite, /'\/backend\/v3\/api': proxyOptions/u);
  assert.match(miniBuild, /--runtime-config|"runtime-config"/u);
  assert.match(flutterBuild, /--env-profile|"env-profile"/u);
  assert.match(flutterBootstrap, /AppEnvConfig\.applicationPublicHttpUrl/u);
  assert.doesNotMatch(flutterBootstrap, /String\.fromEnvironment/u);
});

test('OEM online dev resolves birdcoder.com from the verified domain surface config', () => {
  const profile = resolveOemOnlineDevProfile({
    flags: { 'oem-domain': 'birdcoder.com' },
    env: {},
  });
  assert.equal(profile.key, 'birdcoder');
  assert.equal(profile.domain, 'birdcoder.com');
  assert.equal(profile.edge, 'https://api.birdcoder.com');
  assert.equal(profile.applicationId, '390901993998127104');
  assert.equal(profile.profileId, 'cloud.production');
  assert.equal(profile.environment, 'production');
  assert.equal(profile.browserEnv.VITE_SDKWORK_API_BASE_URL, 'https://api.birdcoder.com');
  assert.equal(profile.browserEnv.VITE_SDKWORK_BRAND_NAME, 'BirdCoder');
  assert.equal(profile.browserEnv.VITE_SDKWORK_OEM, 'birdcoder');
  const { payload } = decodeApplicationAccessToken(profile.accessToken);
  assert.equal(payload.app_id, '390901993998127104');
  assert.equal(payload.environment, 'production');
  assert.equal(payload.deployment_profile, 'cloud');
  assert.equal(payload.tenant_id, '100001');

  const h5 = resolveOemOnlineDevProfile({
    flags: { 'oem-domain': 'birdcoder.com' },
    env: {},
    surfaceId: 'sdkwork-enterprise-admin-h5',
  });
  assert.equal(h5.edge, 'https://api.birdcoder.com');
  assert.equal(h5.browserEnv.VITE_SDKWORK_OEM, 'birdcoder');
  assert.notEqual(h5.applicationId, profile.applicationId);
  assert.notEqual(h5.accessToken, profile.accessToken);

  assert.equal(resolveOemOnlineDevProfile({ flags: {}, env: {} }), null);
  assert.equal(resolveOemOnlineDevProfile({ flags: { oem: 'birdcoder' }, env: {} }), null);
  assert.equal(resolveOemOnlineDevProfile({ flags: {}, env: { SDKWORK_OEM: 'birdcoder' } }), null);
  assert.equal(
    resolveOemOnlineDevProfile({ flags: {}, env: { SDKWORK_OEM_DOMAIN: 'birdcoder.com' } }).key,
    'birdcoder',
  );
});

test('OEM online dev rejects unknown domains and the removed key selector', () => {
  assert.throws(
    () => resolveOemOnlineDevProfile({ flags: { 'oem-domain': 'unknown.example' }, env: {} }),
    /not declared by any binding/u,
  );
  const rejected = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts', 'sdkwork-command.mjs'),
      'dev',
      '--deployment-profile', 'cloud',
      '--environment', 'production',
      '--oem-domain', 'birdcoder.com',
      '--oem', 'birdcoder',
      '--dry-run',
    ],
    { encoding: 'utf8' },
  );
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /--oem <key> is not supported/u);
});

test('OEM online dev plan targets the deployed API domain directly in the browser', () => {
  const edge = 'https://api.birdcoder.com';
  const plan = buildOnlineDevPlan({
    architecture: 'pc',
    edge,
    allowList: [edge],
    browserApiOrigin: edge,
    ports: { pc: 4173 },
  });
  assert.equal(plan.browserApiOrigin, edge);
  assert.equal(plan.surfaces[0].originMode, 'cross-origin');
  assert.equal(plan.surfaces[0].injection.SDKWORK_BROWSER_API_ORIGIN, edge);
  assert.equal(plan.surfaces[0].injection.VITE_SDKWORK_API_BASE_URL, edge);
  assert.equal(plan.surfaces[0].injection.VITE_SDKWORK_BACKEND_API_BASE_URL, edge);
  assert.equal(plan.surfaces[0].injection.SDKWORK_DEV_API_PROXY_TARGET, edge);
  assert.equal(plan.surfaces[0].injection.SDKWORK_DEV_API_BASE_URL_OVERRIDE, undefined);
});

test('OEM prod defaults to both verified PC and H5 renderers', () => {
  const result = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts', 'sdkwork-command.mjs'),
      'dev',
      '--deployment-profile', 'cloud',
      '--environment', 'production',
      '--oem-domain', 'birdcoder.com',
      '--dry-run',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /surfaces \(2\):/u);
  assert.match(result.stdout, /- pc: vite http:\/\/127\.0\.0\.1:4173/u);
  assert.match(result.stdout, /- h5: vite http:\/\/127\.0\.0\.1:4174/u);
  assert.match(result.stdout, /sdkwork-enterprise-admin-pc\.cloud\.production\.env/u);
  assert.match(result.stdout, /sdkwork-enterprise-admin-h5\.cloud\.production\.env/u);
});
