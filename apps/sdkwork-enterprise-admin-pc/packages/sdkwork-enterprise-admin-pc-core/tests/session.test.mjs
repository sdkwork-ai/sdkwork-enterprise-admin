import assert from 'node:assert/strict';
import test from 'node:test';

const bootstrapKey = '__SDKWORK_CREDENTIAL_ENTRY_BOOTSTRAP_ACCESS_TOKEN__';
const publicToken = [
  Buffer.from(JSON.stringify({ alg: 'none', kid: 'public-app-token' })).toString('base64url'),
  Buffer.from(JSON.stringify({ token_class: 'application', token_type: 'access', exp: 0 })).toString('base64url'),
  'public',
].join('.');

test('initializes the shared token manager from the injected public application token', async () => {
  globalThis[bootstrapKey] = publicToken;
  const { sessionTokenManager, getSessionSnapshot } = await import('../src/session/session.ts');

  assert.equal(sessionTokenManager.getAccessToken(), publicToken);
  assert.equal(getSessionSnapshot(), false);
  delete globalThis[bootstrapKey];
});

test('uses the server-projected tenant and never decodes a token for scope', async () => {
  const { getSessionTenantId, setProjectedSessionTenantId } = await import('../src/session/session.ts');
  assert.equal(getSessionTenantId(), null);
  setProjectedSessionTenantId('  iamtenant-1  ');
  assert.equal(getSessionTenantId(), 'iamtenant-1');
  setProjectedSessionTenantId(null);
  assert.equal(getSessionTenantId(), null);
});
