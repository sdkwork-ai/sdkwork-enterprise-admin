import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createH5SessionService,
  createMemoryH5SessionContextStore,
  H5SessionError,
  normalizeH5Session,
} from '../src/session/session.ts';

const validSession = {
  accessToken: 'access-test',
  authToken: 'auth-test',
  refreshToken: 'refresh-test',
};

function createTokenManager(initialAccessToken = 'bootstrap-test') {
  let accessToken = initialAccessToken;
  let authToken;
  let refreshToken;
  return {
    getAccessToken: () => accessToken,
    getAuthToken: () => authToken,
    getRefreshToken: () => refreshToken,
    setAccessToken(value) {
      accessToken = value;
    },
    setTokens(value) {
      accessToken = value.accessToken;
      authToken = value.authToken;
      refreshToken = value.refreshToken;
    },
    clearTokens() {
      accessToken = undefined;
      authToken = undefined;
      refreshToken = undefined;
    },
  };
}

function createStorage(initialValue = null) {
  let value = initialValue;
  return {
    read: () => value,
    write(next) {
      value = next;
    },
    clear() {
      value = null;
    },
  };
}

function createClient({ createResponse = validSession, retrieveResponse = validSession, deleteError } = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      sessions: {
        async create(body) {
          calls.push(['create', body]);
          return createResponse;
        },
        current: {
          async retrieve() {
            calls.push(['retrieve']);
            if (retrieveResponse instanceof Error) throw retrieveResponse;
            return retrieveResponse;
          },
          async delete() {
            calls.push(['delete']);
            if (deleteError) throw deleteError;
          },
        },
      },
    },
  };
}

function createHarness(options = {}) {
  const events = [];
  const storage = createStorage(options.stored);
  const originalWrite = storage.write;
  storage.write = (value) => {
    events.push('persist');
    originalWrite(value);
  };
  const contextStore = createMemoryH5SessionContextStore();
  const originalSetContext = contextStore.setAppContext;
  contextStore.setAppContext = (value) => {
    events.push('context');
    originalSetContext(value);
  };
  const tokenManager = createTokenManager();
  const originalSetTokens = tokenManager.setTokens;
  tokenManager.setTokens = (value) => {
    events.push('tokens');
    originalSetTokens(value);
  };
  const service = createH5SessionService({
    client: options.client ?? createClient(),
    tokenManager,
    storage,
    contextStore,
    bootstrapAccessToken: 'bootstrap-test',
  });
  return { service, storage, contextStore, tokenManager, events };
}

test('normalizes nested sessions and omits absent optional properties', () => {
  const normalized = normalizeH5Session({
    data: {
      item: {
        accessToken: ' access ',
        authToken: ' auth ',
        refreshToken: ' ',
        context: { sessionId: 42, tenantId: 100001, organizationId: 0 },
        user: { id: 'user-1' },
      },
    },
  });

  assert.deepEqual(normalized, {
    accessToken: 'access',
    authToken: 'auth',
    sessionId: '42',
    tenantId: '100001',
    organizationId: '0',
    user: { id: 'user-1' },
    context: { sessionId: 42, tenantId: 100001, organizationId: 0 },
  });
  assert.equal(Object.hasOwn(normalized, 'refreshToken'), false);
  assert.equal(Object.hasOwn(normalized, 'expiresAt'), false);
  assert.equal(normalizeH5Session({ accessToken: 'only-one-token' }), null);
  assert.equal(normalizeH5Session(null), null);
});

test('login persists, propagates context, then synchronizes the injected TokenManager', async () => {
  const client = createClient({
    createResponse: { session: { ...validSession, context: { tenantId: 100001 } } },
  });
  const { service, contextStore, tokenManager, events } = createHarness({ client });

  const result = await service.login('  account@example.test  ', 'password-test');

  assert.deepEqual(events, ['persist', 'context', 'tokens']);
  assert.deepEqual(client.calls[0], ['create', {
    grantType: 'password',
    account: 'account@example.test',
    password: 'password-test',
  }]);
  assert.equal(contextStore.current().tenantId, 100001);
  assert.equal(tokenManager.getAccessToken(), 'access-test');
  assert.equal(service.current(), result);
});

test('persistence failure does not update authenticated context or tokens', async () => {
  const tokenManager = createTokenManager();
  const contextStore = createMemoryH5SessionContextStore();
  const service = createH5SessionService({
    client: createClient(),
    tokenManager,
    bootstrapAccessToken: 'bootstrap-test',
    contextStore,
    storage: {
      read: () => null,
      write() {
        throw new Error('quota-test');
      },
      clear() {},
    },
  });

  await assert.rejects(service.login('account', 'password'), (error) => {
    assert.ok(error instanceof H5SessionError);
    assert.equal(error.code, 'session-persistence-failed');
    return true;
  });
  assert.equal(service.current(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('context propagation failure clears persisted state without syncing tokens', async () => {
  const tokenManager = createTokenManager();
  let stored = null;
  const service = createH5SessionService({
    client: createClient({ createResponse: { ...validSession, context: { tenantId: 100001 } } }),
    tokenManager,
    bootstrapAccessToken: 'bootstrap-test',
    storage: {
      read: () => stored,
      write: (value) => { stored = value; },
      clear: () => { stored = null; },
    },
    contextStore: {
      setAppContext() {
        throw new Error('context-test');
      },
      clear() {},
    },
  });

  await assert.rejects(service.login('account', 'password'), (error) => {
    assert.ok(error instanceof H5SessionError);
    assert.equal(error.code, 'context-propagation-failed');
    return true;
  });
  assert.equal(stored, null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
});

test('restore validates the cached session through IAM and preserves an approved refresh continuation', async () => {
  const client = createClient({ retrieveResponse: { accessToken: 'current-access', authToken: 'current-auth' } });
  const { service, storage, tokenManager } = createHarness({
    client,
    stored: JSON.stringify(validSession),
  });

  const restored = await service.restore();

  assert.deepEqual(client.calls, [['retrieve']]);
  assert.equal(restored.accessToken, 'current-access');
  assert.equal(restored.refreshToken, 'refresh-test');
  assert.equal(tokenManager.getAccessToken(), 'current-access');
  assert.equal(tokenManager.getRefreshToken(), 'refresh-test');
  assert.deepEqual(JSON.parse(storage.read()), restored);
});

test('restore fails closed when current-session validation fails', async () => {
  const client = createClient({ retrieveResponse: new Error('expired-test') });
  const { service, storage, contextStore, tokenManager } = createHarness({
    client,
    stored: JSON.stringify({ ...validSession, context: { tenantId: 100001 } }),
  });
  contextStore.setAppContext({ tenantId: 100001 });

  assert.equal(await service.restore(), null);
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('empty or corrupt caches never authenticate and never call IAM', async () => {
  for (const stored of [null, '{not-json', JSON.stringify({ accessToken: 'incomplete' })]) {
    const client = createClient();
    const { service, storage, tokenManager } = createHarness({ client, stored });
    assert.equal(await service.restore(), null);
    assert.deepEqual(client.calls, []);
    assert.equal(storage.read(), null);
    assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  }
});

test('logout clears local state even when remote deletion fails', async () => {
  const remoteError = new Error('offline-test');
  const client = createClient({ deleteError: remoteError });
  const { service, storage, contextStore, tokenManager } = createHarness({
    client,
    stored: JSON.stringify(validSession),
  });
  await service.login('account', 'password');
  contextStore.setAppContext({ tenantId: 100001 });

  await assert.rejects(service.logout(), (error) => error === remoteError);
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getRefreshToken(), undefined);
});
