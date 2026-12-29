import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && specifier.endsWith('.js')) {
      try {
        return nextResolve(`${specifier.slice(0, -3)}.ts`, context);
      } catch {
        // Preserve normal resolution for runtime JavaScript dependencies.
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  createH5SessionService,
  createMemoryH5SessionContextStore,
  H5SessionError,
  normalizeH5Session,
  resolveH5AccountScopePolicyFromRuntimeMetadata,
  resolveH5AllowedLoginScopes,
  resolveH5LoginMode,
} = await import('../src/session/session.ts');

const validSession = {
  accessToken: 'access-test',
  authToken: 'auth-test',
  refreshToken: 'refresh-test',
  loginScope: 'ORGANIZATION',
  organizationId: 'org-1',
  context: {
    tenantId: 100001,
    organizationId: 'org-1',
    loginScope: 'ORGANIZATION',
  },
};

const personalSession = {
  ...validSession,
  loginScope: 'TENANT',
  organizationId: '0',
  context: {
    tenantId: 100001,
    organizationId: '0',
    loginScope: 'TENANT',
  },
};

const loginChallenge = {
  accessToken: null,
  authToken: null,
  challengeType: 'LOGIN_CONTEXT_SELECTION',
  continuationToken: 'continuation-test',
  expiresAt: 0,
  organizations: [
    {
      organizationId: 'org-1',
      displayName: 'North organization',
      membershipKind: 'owner',
      tenantId: '100001',
    },
    {
      organization_id: 'org-2',
      display_name: 'South organization',
      name: 'south',
      tenant_id: 100001,
    },
  ],
};

function organizationSession(organizationId = 'org-1', overrides = {}) {
  return {
    ...validSession,
    organizationId,
    context: { ...validSession.context, organizationId },
    ...overrides,
  };
}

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

function createClient({
  createResponse = validSession,
  retrieveResponse = validSession,
  selectionResponse = organizationSession('org-2'),
  createError,
  selectionError,
  deleteError,
} = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      passwordResetRequests: {
        async create(body) {
          calls.push(['password-reset-request', body]);
        },
      },
      passwordResets: {
        async create(body) {
          calls.push(['password-reset', body]);
        },
      },
      sessions: {
        async create(body) {
          calls.push(['create', body]);
          if (createError) throw createError;
          return createResponse;
        },
        loginContextSelection: {
          async create(body) {
            calls.push(['select-organization', body]);
            if (selectionError) throw selectionError;
            return selectionResponse;
          },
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

async function assertSessionError(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof H5SessionError);
    assert.equal(error.code, code);
    return true;
  });
}

test('normalizes nested sessions, login scope, and absent optional properties', () => {
  const normalized = normalizeH5Session({
    data: {
      item: {
        accessToken: ' access ',
        authToken: ' auth ',
        refreshToken: ' ',
        loginScope: 'TENANT',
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
    loginScope: 'TENANT',
    user: { id: 'user-1' },
    context: { sessionId: 42, tenantId: 100001, organizationId: 0 },
  });
  assert.equal(Object.hasOwn(normalized, 'refreshToken'), false);
  assert.equal(Object.hasOwn(normalized, 'expiresAt'), false);
  assert.equal(normalizeH5Session({ accessToken: 'only-one-token' }), null);
  assert.equal(normalizeH5Session(null), null);
});

test('login persists, propagates the selected context, then synchronizes the TokenManager', async () => {
  const client = createClient();
  const { service, contextStore, tokenManager, events } = createHarness({ client });

  const result = await service.login('  account@example.test  ', 'password-test');

  assert.equal(result.kind, 'session');
  assert.equal(result.session, service.current());
  assert.deepEqual(events, ['persist', 'context', 'tokens']);
  assert.deepEqual(client.calls[0], ['create', {
    grantType: 'password',
    account: 'account@example.test',
    loginScope: 'ORGANIZATION',
    password: 'password-test',
  }]);
  assert.equal(contextStore.current().organizationId, 'org-1');
  assert.equal(contextStore.current().loginScope, 'ORGANIZATION');
  assert.equal(tokenManager.getAccessToken(), 'access-test');
  assert.equal(tokenManager.getAuthToken(), 'auth-test');
});

test('credential request failures remain typed and do not commit session state', async () => {
  const cause = new Error('offline-test');
  const client = createClient({ createError: cause });
  const { service, storage, tokenManager } = createHarness({ client });

  await assertSessionError(service.login('account', 'password'), 'login-request-failed');
  assert.equal(storage.read(), null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('backend enterprise membership rejection maps to the organization-required state', async () => {
  const cause = new Error('This account does not belong to an active organization.');
  cause.code = 'iam_enterprise_membership_required';
  const client = createClient({ createError: cause });
  const { service, storage, tokenManager } = createHarness({ client });

  await assertSessionError(service.login('account', 'password'), 'invalid-session');
  assert.equal(storage.read(), null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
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

  await assertSessionError(service.login('account', 'password'), 'session-persistence-failed');
  assert.equal(service.current(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('context propagation failure clears persisted state without syncing tokens', async () => {
  const tokenManager = createTokenManager();
  let stored = null;
  const service = createH5SessionService({
    client: createClient(),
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

  await assertSessionError(service.login('account', 'password'), 'context-propagation-failed');
  assert.equal(stored, null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
});

test('login returns every organization choice without committing challenge credentials', async () => {
  const client = createClient({ createResponse: loginChallenge });
  const { service, storage, contextStore, tokenManager, events } = createHarness({ client });

  const result = await service.login('account', 'password');

  assert.deepEqual(result, {
    kind: 'organization-selection',
    challengeType: 'LOGIN_CONTEXT_SELECTION',
    organizations: [
      {
        organizationId: 'org-1',
        displayName: 'North organization',
        membershipKind: 'owner',
        tenantId: '100001',
      },
      {
        organizationId: 'org-2',
        displayName: 'South organization',
        name: 'south',
        tenantId: '100001',
      },
    ],
    expiresAt: 0,
  });
  assert.equal(Object.hasOwn(result, 'continuationToken'), false);
  assert.equal(result.organizations.length, 2);
  assert.deepEqual(client.calls.map(([name]) => name), ['create']);
  assert.deepEqual(events, []);
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
  assert.equal(tokenManager.getRefreshToken(), undefined);
});

test('accepts legacy organization-selection challenges and excludes zero or malformed choices', async () => {
  const client = createClient({
    createResponse: {
      data: {
        item: {
          challenge_type: 'ORGANIZATION_SELECTION',
          continuation_token: ' legacy-continuation ',
          organizations: [
            { id: '0', displayName: 'Personal' },
            { displayName: 'Missing id' },
            { id: 42, displayName: 'Organization 42' },
          ],
        },
      },
    },
  });
  const { service } = createHarness({ client });

  const result = await service.login('account', 'password');

  assert.equal(result.kind, 'organization-selection');
  assert.equal(result.challengeType, 'ORGANIZATION_SELECTION');
  assert.deepEqual(result.organizations, [{ organizationId: '42', displayName: 'Organization 42' }]);
});

test('rejects challenges without a usable continuation token', async () => {
  for (const createResponse of [
    { ...loginChallenge, continuationToken: ' ' },
    { ...loginChallenge, continuationToken: undefined },
    { ...loginChallenge, challengeType: 'UNKNOWN' },
    { ...loginChallenge, challengeType: 'UNKNOWN', accessToken: 'access-test', authToken: 'auth-test' },
  ]) {
    const { service, storage } = createHarness({ client: createClient({ createResponse }) });
    await assertSessionError(service.login('account', 'password'), 'invalid-session');
    assert.equal(storage.read(), null);
  }
});

test('organization continuation uses the generated canonical resource and commits only the selected context', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionResponse: organizationSession('org-2'),
  });
  const { service, storage, contextStore, tokenManager, events } = createHarness({ client });

  const challenge = await service.login('account', 'password');
  assert.equal(challenge.kind, 'organization-selection');
  const selected = await service.selectOrganization('org-2');

  assert.deepEqual(client.calls[1], ['select-organization', {
    continuationToken: 'continuation-test',
    loginScope: 'ORGANIZATION',
    organizationId: 'org-2',
  }]);
  assert.equal(selected.organizationId, 'org-2');
  assert.equal(selected.context.organizationId, 'org-2');
  assert.equal(service.current(), selected);
  assert.equal(contextStore.current().organizationId, 'org-2');
  assert.equal(tokenManager.getAccessToken(), 'access-test');
  assert.deepEqual(events, ['persist', 'context', 'tokens']);
  const persisted = storage.read();
  assert.equal(persisted.includes('continuation-test'), false);
  assert.deepEqual(JSON.parse(persisted), selected);
  await assertSessionError(service.selectOrganization('org-2'), 'organization-selection-required');
  assert.equal(client.calls.length, 2);
});

test('organization continuation rejects unlisted, personal, and blank ids without dispatching', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionResponse: organizationSession('org-1'),
  });
  const { service } = createHarness({ client });
  await service.login('account', 'password');

  for (const organizationId of ['org-unknown', '0', '', '   ']) {
    await assertSessionError(service.selectOrganization(organizationId), 'invalid-login-context');
  }
  assert.equal(client.calls.length, 1);

  const selected = await service.selectOrganization('org-1');
  assert.equal(selected.organizationId, 'org-1');
  assert.equal(client.calls.length, 2);
});

test('organization continuation fails closed when no selection is pending', async () => {
  const { service } = createHarness();
  await assertSessionError(service.selectOrganization('org-1'), 'organization-selection-required');
});

test('continuation request failure is typed and consumes the single-purpose challenge', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionError: new Error('expired-continuation'),
  });
  const { service, storage, tokenManager } = createHarness({ client });
  await service.login('account', 'password');

  await assertSessionError(service.selectOrganization('org-1'), 'organization-selection-failed');
  await assertSessionError(service.selectOrganization('org-1'), 'organization-selection-required');
  assert.equal(client.calls.length, 2);
  assert.equal(storage.read(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('continuation rejects a final session for a different organization', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionResponse: organizationSession('org-1'),
  });
  const { service, storage, contextStore, tokenManager } = createHarness({ client });
  await service.login('account', 'password');

  await assertSessionError(service.selectOrganization('org-2'), 'invalid-session');
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('direct login rejects missing-scope, zero, and incoherent organization sessions', async () => {
  const invalidSessions = [
    { ...validSession, context: undefined },
    { ...validSession, loginScope: undefined, context: { ...validSession.context, loginScope: undefined } },
    { ...validSession, organizationId: '0', context: { ...validSession.context, organizationId: '0' } },
    { ...validSession, context: { ...validSession.context, organizationId: 'org-2' } },
    { ...validSession, context: { tenant_id: 100001, organization_id: 'org-1', login_scope: 'ORGANIZATION' } },
  ];

  for (const createResponse of invalidSessions) {
    const { service, storage, contextStore, tokenManager } = createHarness({
      client: createClient({ createResponse }),
    });
    await assertSessionError(service.login('account', 'password'), 'invalid-session');
    assert.equal(storage.read(), null);
    assert.equal(contextStore.current(), null);
    assert.equal(service.current(), null);
    assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
    assert.equal(tokenManager.getAuthToken(), undefined);
  }
});

test('organization continuation rejects a personal final session', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionResponse: personalSession,
  });
  const { service, storage, tokenManager } = createHarness({ client });
  await service.login('account', 'password');

  await assertSessionError(service.selectOrganization('org-1'), 'invalid-session');
  assert.equal(storage.read(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('cancel and logout discard pending continuation credentials', async () => {
  for (const action of ['cancel', 'logout']) {
    const client = createClient({ createResponse: loginChallenge });
    const { service } = createHarness({ client });
    await service.login('account', 'password');

    if (action === 'cancel') {
      service.cancelLogin();
    } else {
      await service.logout();
    }
    await assertSessionError(service.selectOrganization('org-1'), 'organization-selection-required');
  }
});

test('restore validates the cached organization session through IAM and preserves its refresh token', async () => {
  const client = createClient({
    retrieveResponse: {
      ...organizationSession(),
      accessToken: 'current-access',
      authToken: 'current-auth',
      refreshToken: undefined,
    },
  });
  const { service, storage, contextStore, tokenManager } = createHarness({
    client,
    stored: JSON.stringify(validSession),
  });

  const restored = await service.restore();

  assert.deepEqual(client.calls, [['retrieve']]);
  assert.equal(restored.accessToken, 'current-access');
  assert.equal(restored.refreshToken, 'refresh-test');
  assert.equal(restored.organizationId, 'org-1');
  assert.equal(contextStore.current().organizationId, 'org-1');
  assert.equal(tokenManager.getAccessToken(), 'current-access');
  assert.equal(tokenManager.getRefreshToken(), 'refresh-test');
  assert.deepEqual(JSON.parse(storage.read()), restored);
});

test('restore fails closed when current-session validation fails', async () => {
  const client = createClient({ retrieveResponse: new Error('expired-test') });
  const { service, storage, contextStore, tokenManager } = createHarness({
    client,
    stored: JSON.stringify(validSession),
  });
  contextStore.setAppContext(validSession.context);

  assert.equal(await service.restore(), null);
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getAuthToken(), undefined);
});

test('restore rejects missing-scope, zero, and incoherent current sessions', async () => {
  const invalidSessions = [
    { ...validSession, context: undefined },
    { ...validSession, loginScope: undefined, context: { ...validSession.context, loginScope: undefined } },
    { ...validSession, organizationId: '0', context: { ...validSession.context, organizationId: '0' } },
    { ...validSession, context: { ...validSession.context, organizationId: 'org-2' } },
  ];

  for (const retrieveResponse of invalidSessions) {
    const client = createClient({ retrieveResponse });
    const { service, storage, contextStore, tokenManager } = createHarness({
      client,
      stored: JSON.stringify(validSession),
    });
    contextStore.setAppContext(validSession.context);

    assert.equal(await service.restore(), null);
    assert.deepEqual(client.calls, [['retrieve']]);
    assert.equal(storage.read(), null);
    assert.equal(contextStore.current(), null);
    assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
    assert.equal(tokenManager.getAuthToken(), undefined);
  }
});

test('invalid cached organization sessions never authenticate and never call IAM', async () => {
  for (const cached of [{ ...validSession, context: undefined }, { ...validSession, organizationId: '0' }]) {
    const client = createClient();
    const { service, storage, tokenManager } = createHarness({ client, stored: JSON.stringify(cached) });
    assert.equal(await service.restore(), null);
    assert.deepEqual(client.calls, []);
    assert.equal(storage.read(), null);
    assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  }
});

test('personal login with explicit TENANT scope commits the tenant-global session', async () => {
  const client = createClient({ createResponse: personalSession });
  const { service, storage, contextStore, tokenManager, events } = createHarness({ client });

  const result = await service.login('account', 'password', 'TENANT');

  assert.equal(result.kind, 'session');
  assert.equal(result.session.loginScope, 'TENANT');
  assert.equal(result.session.organizationId, '0');
  assert.deepEqual(client.calls[0], ['create', {
    grantType: 'password',
    account: 'account',
    loginScope: 'TENANT',
    password: 'password',
  }]);
  assert.equal(contextStore.current().loginScope, 'TENANT');
  assert.equal(contextStore.current().organizationId, '0');
  assert.equal(tokenManager.getAccessToken(), 'access-test');
  assert.deepEqual(events, ['persist', 'context', 'tokens']);
  assert.deepEqual(JSON.parse(storage.read()), result.session);
});

test('personal login rejects a session that does not match the requested scope', async () => {
  const client = createClient({ createResponse: validSession });
  const { service, storage, tokenManager } = createHarness({ client });

  await assertSessionError(service.login('account', 'password', 'TENANT'), 'invalid-session');
  assert.equal(storage.read(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
});

test('login-context challenge can continue with a personal TENANT session', async () => {
  const client = createClient({
    createResponse: loginChallenge,
    selectionResponse: personalSession,
  });
  const { service, storage, contextStore, events } = createHarness({ client });

  const challenge = await service.login('account', 'password');
  assert.equal(challenge.kind, 'organization-selection');
  const session = await service.continueWithPersonal();

  assert.deepEqual(client.calls[1], ['select-organization', {
    continuationToken: 'continuation-test',
    loginScope: 'TENANT',
  }]);
  assert.equal(session.loginScope, 'TENANT');
  assert.equal(session.organizationId, '0');
  assert.equal(contextStore.current().loginScope, 'TENANT');
  assert.deepEqual(events, ['persist', 'context', 'tokens']);
  assert.deepEqual(JSON.parse(storage.read()), session);
  await assertSessionError(service.continueWithPersonal(), 'organization-selection-required');
});

test('restore accepts a personal TENANT session validated by IAM', async () => {
  const client = createClient({
    retrieveResponse: { ...personalSession, accessToken: 'current-access', authToken: 'current-auth' },
  });
  const { service, contextStore, tokenManager } = createHarness({
    client,
    stored: JSON.stringify(personalSession),
  });

  const restored = await service.restore();

  assert.equal(restored.loginScope, 'TENANT');
  assert.equal(restored.organizationId, '0');
  assert.equal(contextStore.current().loginScope, 'TENANT');
  assert.equal(tokenManager.getAccessToken(), 'current-access');
  assert.equal(tokenManager.getAuthToken(), 'current-auth');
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

  await assert.rejects(service.logout(), (error) => error === remoteError);
  assert.equal(storage.read(), null);
  assert.equal(contextStore.current(), null);
  assert.equal(service.current(), null);
  assert.equal(tokenManager.getAccessToken(), 'bootstrap-test');
  assert.equal(tokenManager.getRefreshToken(), undefined);
});

test('reads the IAM runtime account-scope policy and derives allowed login scopes', async () => {
  const enterpriseOnlyPolicy = resolveH5AccountScopePolicyFromRuntimeMetadata({
    auth: {
      accountScopePolicy: {
        personalLoginEnabled: false,
        enterpriseLoginEnabled: true,
        personalRegistrationEnabled: true,
        enterpriseRegistrationEnabled: true,
      },
    },
  });
  assert.deepEqual(enterpriseOnlyPolicy, {
    personalLoginEnabled: false,
    enterpriseLoginEnabled: true,
    personalRegistrationEnabled: false,
    enterpriseRegistrationEnabled: true,
  });
  assert.deepEqual(resolveH5AllowedLoginScopes(enterpriseOnlyPolicy), ['ORGANIZATION']);
  assert.equal(resolveH5LoginMode(enterpriseOnlyPolicy), 'ENTERPRISE_ONLY');

  const bothDisabled = resolveH5AccountScopePolicyFromRuntimeMetadata({
    accountScopePolicy: {
      personalLoginEnabled: false,
      enterpriseLoginEnabled: false,
    },
  });
  assert.equal(resolveH5LoginMode(bothDisabled), 'UNAVAILABLE');
  assert.deepEqual(resolveH5AllowedLoginScopes(bothDisabled), []);
});

test('session service exposes the account-scope policy through the runtime resource', async () => {
  const retrieve = async () => ({
    accountScopePolicy: {
      personalLoginEnabled: true,
      enterpriseLoginEnabled: false,
      personalRegistrationEnabled: true,
      enterpriseRegistrationEnabled: false,
    },
  });
  const client = { ...createClient(), system: { iam: { runtime: { retrieve } } } };
  const { service } = createHarness({ client });
  assert.deepEqual(await service.getAccountScopePolicy(), {
    personalLoginEnabled: true,
    enterpriseLoginEnabled: false,
    personalRegistrationEnabled: true,
    enterpriseRegistrationEnabled: false,
  });
});

test('concurrent account-scope policy reads share one in-flight runtime request', async () => {
  let reads = 0;
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const retrieve = async () => {
    reads += 1;
    await gate;
    return {
      accountScopePolicy: {
        personalLoginEnabled: true,
        enterpriseLoginEnabled: false,
      },
    };
  };
  const client = { ...createClient(), system: { iam: { runtime: { retrieve } } } };
  const { service } = createHarness({ client });
  const first = service.getAccountScopePolicy();
  const second = service.getAccountScopePolicy();
  release();
  const [firstPolicy, secondPolicy] = await Promise.all([first, second]);
  assert.equal(reads, 1);
  assert.deepEqual(firstPolicy, secondPolicy);
  assert.equal(firstPolicy?.enterpriseLoginEnabled, false);

  await service.getAccountScopePolicy();
  assert.equal(reads, 2);
});

test('password reset requests and resets go through the generated IAM app SDK', async () => {
  const client = createClient();
  const { service } = createHarness({ client });
  await service.requestPasswordReset(' owner@example.com ', 'EMAIL');
  assert.deepEqual(client.calls.at(-1), [
    'password-reset-request',
    { account: 'owner@example.com', channel: 'EMAIL' },
  ]);

  await service.resetPassword({
    account: ' owner@example.com ',
    code: ' 123456 ',
    confirmPassword: 'NewPassw0rd!',
    newPassword: 'NewPassw0rd!',
  });
  assert.deepEqual(client.calls.at(-1), [
    'password-reset',
    {
      account: 'owner@example.com',
      code: '123456',
      confirmPassword: 'NewPassw0rd!',
      newPassword: 'NewPassw0rd!',
    },
  ]);
});

test('password reset rejects mismatched confirmation before calling IAM', async () => {
  const client = createClient();
  const { service } = createHarness({ client });
  await assert.rejects(
    service.resetPassword({
      account: 'owner@example.com',
      code: '123456',
      confirmPassword: 'Different1!',
      newPassword: 'NewPassw0rd!',
    }),
    /do not match/u,
  );
  assert.equal(client.calls.some(([name]) => name === 'password-reset'), false);
});
