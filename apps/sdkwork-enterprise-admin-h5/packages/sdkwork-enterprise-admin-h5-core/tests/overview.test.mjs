import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createH5OverviewModel } from '../src/overview.ts';

const config = {
  apiBaseUrl: 'https://api-test.sdkwork.com',
  deploymentProfile: 'cloud',
  environment: 'test',
  profileId: 'cloud.test',
  runtimeTarget: 'browser',
  browserOriginMode: 'cross-origin',
};

test('projects the canonical IAM session into the overview model', () => {
  const model = createH5OverviewModel(config, {
    accessToken: 'access',
    authToken: 'auth',
    organizationId: 'org-42',
    tenantId: '100001',
    expiresAt: '2026-11-29T12:00:00.000Z',
    user: { displayName: '林知远', email: 'lin.zhiyuan@acme.cn' },
  });

  assert.equal(model.signedIn, true);
  assert.deepEqual(model.member, { displayName: '林知远', account: 'lin.zhiyuan@acme.cn' });
  assert.equal(model.organizationId, 'org-42');
  assert.equal(model.tenantId, '100001');
  assert.equal(model.sessionExpiresAt, '2026-11-29T12:00:00.000Z');
  assert.equal(model.profileId, 'cloud.test');
  assert.equal(model.deploymentProfile, 'cloud');
  assert.equal(model.environment, 'test');
});

test('falls back to the account when the session has no display name', () => {
  const model = createH5OverviewModel(config, {
    accessToken: 'access',
    authToken: 'auth',
    user: { email: 'ops@acme.cn' },
  });

  assert.deepEqual(model.member, { displayName: 'ops@acme.cn', account: 'ops@acme.cn' });
  assert.equal(model.organizationId, null);
  assert.equal(model.tenantId, null);
  assert.equal(model.sessionExpiresAt, null);
});

test('never fabricates member data when the session is absent or empty', () => {
  const signedOut = createH5OverviewModel(config, null);
  assert.equal(signedOut.signedIn, false);
  assert.equal(signedOut.member, null);
  assert.equal(signedOut.organizationId, null);
  assert.equal(signedOut.profileId, 'cloud.test');

  const emptyUser = createH5OverviewModel(config, { accessToken: 'access', authToken: 'auth', user: {} });
  assert.equal(emptyUser.signedIn, true);
  assert.equal(emptyUser.member, null);
});

test('overview and shell source contain no fabricated metrics or raw HTTP', () => {
  const read = (relativePath) => readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');
  const overview = read('../src/overview.ts');
  assert.doesNotMatch(overview, /\bfetch\s*\(/u);
  assert.doesNotMatch(overview, /localStorage/u);
  assert.doesNotMatch(overview, /Authorization/u);

  const page = read('../../sdkwork-enterprise-admin-h5-shell/src/pages/OverviewPage.tsx');
  assert.doesNotMatch(page, />\s*3\s*</u);
  assert.doesNotMatch(page, /Stable node references/u);
  assert.match(page, /createH5OverviewModel/u);
});
