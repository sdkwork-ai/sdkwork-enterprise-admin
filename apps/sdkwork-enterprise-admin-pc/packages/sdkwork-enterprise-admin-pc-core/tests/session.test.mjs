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
  const { sessionTokenManager, getSessionSnapshot, parseSessionTenantId } = await import('../src/session/session.ts');

  assert.equal(sessionTokenManager.getAccessToken(), publicToken);
  assert.equal(getSessionSnapshot(), false);
  delete globalThis[bootstrapKey];
});

test('selects a tenant only from a well-formed access-token claim', async () => {
  const { parseSessionTenantId } = await import('../src/session/session.ts');
  const token = (payload) => [Buffer.from('{}').toString('base64url'), Buffer.from(JSON.stringify(payload)).toString('base64url'), 'public'].join('.');
  assert.equal(parseSessionTenantId(undefined), null);
  assert.equal(parseSessionTenantId('invalid'), null);
  assert.equal(parseSessionTenantId(token({ tenantId: 'wrong-plane' })), null);
  assert.equal(parseSessionTenantId(token({ tenant_id: ' ' })), null);
  assert.equal(parseSessionTenantId(token({ tenant_id: ' iamtenant-1 ' })), 'iamtenant-1');
});
