import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { writeCredentialBundle } from '@sdkwork/iam-credential-entry/node-bootstrap';
import { createApplicationAccessToken } from '../../sdkwork-specs/tools/app-access-token.mjs';
import {
  assertProductionApiOrigin,
  assertProductionApiReachable,
  resolveProductionCredential,
  resolveProductionProxyTarget,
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
