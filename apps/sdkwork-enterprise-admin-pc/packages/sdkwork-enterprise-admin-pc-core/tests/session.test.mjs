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

test('selects a tenant only from a well-formed token claim', async () => {
  const { parseSessionTenantId } = await import('../src/session/session.ts');
  const token = (payload) => [Buffer.from('{}').toString('base64url'), Buffer.from(JSON.stringify(payload)).toString('base64url'), 'public'].join('.');
  assert.equal(parseSessionTenantId(undefined), null);
  assert.equal(parseSessionTenantId('invalid'), null);
  assert.equal(parseSessionTenantId(token({ tenantId: 'wrong-plane' })), null);
  assert.equal(parseSessionTenantId(token({ tenant_id: ' ' })), null);
  assert.equal(parseSessionTenantId(token({ tenant_id: ' iamtenant-1 ' })), 'iamtenant-1');
});

test('resolves the tenant from the auth token first and falls back to the access token', async () => {
  const { resolveSessionTenantId, sessionTokenManager, getSessionTenantId } = await import('../src/session/session.ts');
  const token = (payload) => [Buffer.from('{}').toString('base64url'), Buffer.from(JSON.stringify(payload)).toString('base64url'), 'public'].join('.');
  const authTenantToken = token({ tenant_id: 'iamtenant-auth', token_type: 'auth' });
  const accessTenantToken = token({ tenant_id: 'iamtenant-access', token_type: 'access' });
  const publicApplicationToken = token({ token_class: 'application', token_type: 'access' });

  // IAM_SPEC §5: a claim carried by both tokens resolves from auth_token.
  assert.equal(resolveSessionTenantId(authTenantToken, accessTenantToken), 'iamtenant-auth');
  // A public/bootstrapped access token without a tenant claim must not hide
  // the signed-in tenant carried by the auth token.
  assert.equal(resolveSessionTenantId(authTenantToken, publicApplicationToken), 'iamtenant-auth');
  assert.equal(resolveSessionTenantId(authTenantToken, undefined), 'iamtenant-auth');
  // The access token remains the fallback when the auth token carries none.
  assert.equal(resolveSessionTenantId(undefined, accessTenantToken), 'iamtenant-access');
  assert.equal(resolveSessionTenantId('invalid', accessTenantToken), 'iamtenant-access');
  assert.equal(resolveSessionTenantId(undefined, undefined), null);
  assert.equal(resolveSessionTenantId(publicApplicationToken, publicApplicationToken), null);

  sessionTokenManager.setTokens({ authToken: authTenantToken, accessToken: publicApplicationToken });
  try {
    assert.equal(getSessionTenantId(), 'iamtenant-auth');
  } finally {
    sessionTokenManager.clearTokens();
  }
});
