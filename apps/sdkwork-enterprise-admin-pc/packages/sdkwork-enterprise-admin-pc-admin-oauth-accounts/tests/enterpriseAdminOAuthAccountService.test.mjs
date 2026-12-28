import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminOAuthAccountService,
  EnterpriseAdminOAuthAccountServiceError,
  EnterpriseAdminOAuthAccountValidationError,
  normalizeEnterpriseAdminOAuthAccount,
} from '../src/services/enterpriseAdminOAuthAccountService.ts';

function officialAccount(overrides = {}) {
  return {
    id: 'ora-1',
    integrationId: 'int-1',
    providerCode: 'wechat',
    resourceAccountCode: 'oa-wx123',
    resourceAccountKind: 'official_account',
    displayName: 'Enterprise Official',
    providerAccountId: 'wx123',
    providerAccountType: 'service',
    providerAccountOriginalId: 'gh_abc123',
    accessMode: 'operator_managed',
    enabled: 1,
    status: 'active',
    authorizationStatus: 'pending',
    verificationStatus: 'pending',
    lastVerifiedAt: null,
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    ...overrides,
  };
}

function miniProgram(overrides = {}) {
  return {
    ...officialAccount({ id: 'ora-2', integrationId: 'int-2', resourceAccountCode: 'mini-wx456', resourceAccountKind: 'mini_program', displayName: 'Enterprise Mini', providerAccountId: 'wx456', providerAccountType: null, providerAccountOriginalId: null })
    , providerCode: 'wechat_mini_program',
    ...overrides,
  };
}

function page(items, hasMore = false) {
  return { items, pageInfo: { mode: 'offset', page: 1, pageSize: 200, totalItems: String(items.length), hasMore } };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    resourceAccounts: {
      list: async (params, options) => {
        calls.push(['resourceAccounts.list', params, options]);
        return page([]);
      },
      create: async (body) => {
        calls.push(['resourceAccounts.create', body]);
        return officialAccount({
          id: 'ora-new',
          integrationId: body.integrationId,
          providerCode: body.providerCode,
          resourceAccountCode: body.resourceAccountCode,
          resourceAccountKind: body.resourceAccountKind,
          displayName: body.displayName,
          providerAccountId: body.providerAccountId,
          providerAccountType: body.providerAccountType ?? null,
          providerAccountOriginalId: body.providerAccountOriginalId ?? null,
          enabled: body.enabled ? 1 : 0,
        });
      },
      update: async (id, body) => {
        calls.push(['resourceAccounts.update', id, body]);
        return officialAccount({ id, ...body, enabled: body.enabled === undefined ? 1 : (body.enabled ? 1 : 0) });
      },
      delete: async (id) => {
        calls.push(['resourceAccounts.delete', id]);
      },
    },
    integrations: {
      list: async (params) => {
        calls.push(['integrations.list', params]);
        return page([]);
      },
      create: async (body) => {
        calls.push(['integrations.create', body]);
        return { id: 'int-new', ...body };
      },
      update: async (id, body) => {
        calls.push(['integrations.update', id, body]);
        return { id, ...body };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

test('normalizes raw resource account records tolerantly (camelCase / snake_case, numeric enabled)', () => {
  const account = normalizeEnterpriseAdminOAuthAccount({
    id: 'ora-1',
    integration_id: 'int-1',
    provider_code: 'wechat',
    resource_account_code: 'oa-wx123',
    resource_account_kind: 'official_account',
    display_name: 'Enterprise Official',
    provider_account_id: 'wx123',
    provider_account_type: 'service',
    provider_account_original_id: 'gh_abc123',
    access_mode: 'operator_managed',
    enabled: 1,
    last_verified_at: '2026-12-16T10:00:00Z',
  });
  assert.equal(account.id, 'ora-1');
  assert.equal(account.integrationId, 'int-1');
  assert.equal(account.resourceAccountKind, 'official_account');
  assert.equal(account.enabled, true);
  assert.equal(account.providerAccountOriginalId, 'gh_abc123');
  assert.equal(account.lastVerifiedAt, '2026-12-16T10:00:00Z');
});

test('lists one server-filtered resource-account page for kind, keyword and enabled', async () => {
  const { apis, calls } = createApis({
    resourceAccounts: {
      list: async (params) => {
        calls.push(['resourceAccounts.list', params]);
        if (params.page === 2) {
          return {
            items: [officialAccount({ id: 'ora-3' })],
            pageInfo: { mode: 'offset', page: 2, pageSize: params.pageSize, totalItems: '3', hasMore: false },
          };
        }
        return {
          items: [officialAccount(), officialAccount({ id: 'ora-off', enabled: 0 })],
          pageInfo: { mode: 'offset', page: 1, pageSize: params.pageSize, totalItems: '3', hasMore: true },
        };
      },
      create: async () => officialAccount(),
      update: async () => officialAccount(),
      delete: async () => undefined,
    },
  });
  const service = createEnterpriseAdminOAuthAccountService(apis);
  const result = await service.listAccounts({ kind: 'official_account', page: 1, pageSize: 2, q: ' enterprise ', enabled: true });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1], {
    page: 1,
    pageSize: 2,
    resourceAccountKind: 'official_account',
    q: 'enterprise',
    enabled: '1',
  });
  assert.equal(result.total, 3);
  assert.deepEqual(result.items.map((item) => item.id), ['ora-1', 'ora-off']);
  assert.equal(result.hasMore, true);
  assert.equal(result.truncated, false);

  const secondPage = await service.listAccounts({ kind: 'official_account', page: 2, pageSize: 1 });
  assert.deepEqual(calls[1][1], {
    page: 2,
    pageSize: 1,
    resourceAccountKind: 'official_account',
  });
  assert.equal(secondPage.total, 3);
  assert.deepEqual(secondPage.items.map((item) => item.id), ['ora-3']);
  assert.equal(secondPage.hasMore, false);
});

test('reports server pagination metadata without walking extra pages', async () => {
  const calls = [];
  const { apis } = createApis({
    resourceAccounts: {
      list: async (params) => {
        calls.push(params);
        return {
          items: [miniProgram({ id: `ora-${params.page}` })],
          pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '150', hasMore: true },
        };
      },
      create: async () => officialAccount(),
      update: async () => officialAccount(),
      delete: async () => undefined,
    },
  });
  const service = createEnterpriseAdminOAuthAccountService(apis);
  const result = await service.listAccounts({ kind: 'mini_program', page: 3, pageSize: 20 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { page: 3, pageSize: 20, resourceAccountKind: 'mini_program' });
  assert.equal(result.total, 150);
  assert.equal(result.hasMore, true);
  assert.equal(result.truncated, false);
});

test('creates the matching WeChat integration and resource account when none exists', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOAuthAccountService(apis);
  const created = await service.createAccount({
    kind: 'official_account',
    displayName: 'Enterprise Official',
    appId: 'wx123',
    appSecret: 'secret-123',
    accountType: 'subscription',
    originalId: 'gh_abc123',
    redirectUri: 'https://example.com/oauth/callback',
    enabled: true,
  });
  assert.equal(created.id, 'ora-new');
  const createIntegration = calls.find(([name]) => name === 'integrations.create');
  assert.ok(createIntegration);
  assert.deepEqual(createIntegration[1], {
    integrationCode: 'official-account-wx123',
    displayName: 'Enterprise Official',
    providerCode: 'wechat',
    providerClientId: 'wx123',
    providerClientSecret: 'secret-123',
    redirectUri: 'https://example.com/oauth/callback',
    surfaceKind: 'web',
    enabled: true,
  });
  const createAccount = calls.find(([name]) => name === 'resourceAccounts.create');
  assert.ok(createAccount);
  assert.deepEqual(createAccount[1], {
    integrationId: 'int-new',
    providerCode: 'wechat',
    resourceAccountCode: 'oa-wx123',
    resourceAccountKind: 'official_account',
    displayName: 'Enterprise Official',
    providerAccountId: 'wx123',
    providerAccountType: 'subscription',
    providerAccountOriginalId: 'gh_abc123',
    accessMode: 'operator_managed',
    enabled: true,
    config: { redirectUri: 'https://example.com/oauth/callback' },
  });
});

test('creates a mini program with the mini program provider, surface and code prefix', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOAuthAccountService(apis);
  await service.createAccount({
    kind: 'mini_program',
    displayName: 'Enterprise Mini',
    appId: 'wx456',
    appSecret: 'secret-456',
    enabled: false,
  });
  const createIntegration = calls.find(([name]) => name === 'integrations.create');
  assert.equal(createIntegration[1].providerCode, 'wechat_mini_program');
  assert.equal(createIntegration[1].surfaceKind, 'mini_program');
  assert.equal(createIntegration[1].integrationCode, 'mini-program-wx456');
  assert.equal(createIntegration[1].enabled, false);
  const createAccount = calls.find(([name]) => name === 'resourceAccounts.create');
  assert.equal(createAccount[1].resourceAccountCode, 'mini-wx456');
  assert.equal(createAccount[1].resourceAccountKind, 'mini_program');
  assert.equal(createAccount[1].providerAccountType, undefined);
  assert.equal(createAccount[1].providerAccountOriginalId, undefined);
});

test('reuses an existing integration for the same provider + AppID and syncs its state', async () => {
  const { apis, calls } = createApis({
    integrations: {
      list: async () => page([{ id: 'int-existing', providerCode: 'wechat', providerClientId: 'wx123' }]),
      create: async () => ({ id: 'should-not-create' }),
      update: async (id, body) => {
        calls.push(['integrations.update', id, body]);
        return { id, ...body };
      },
    },
  });
  const service = createEnterpriseAdminOAuthAccountService(apis);
  await service.createAccount({
    kind: 'official_account',
    displayName: 'Enterprise Official',
    appId: 'wx123',
    appSecret: 'secret-123',
    redirectUri: 'https://example.com/callback',
    enabled: true,
  });
  assert.equal(calls.some(([name]) => name === 'integrations.create'), false);
  assert.deepEqual(calls.find(([name]) => name === 'integrations.update'), [
    'integrations.update',
    'int-existing',
    { enabled: true, redirectUri: 'https://example.com/callback' },
  ]);
  assert.equal(calls.find(([name]) => name === 'resourceAccounts.create')[1].integrationId, 'int-existing');
});

test('refuses a duplicate AppID before creating any integration', async () => {
  const { apis, calls } = createApis({
    resourceAccounts: {
      list: async () => page([officialAccount({ providerAccountId: 'wx123' })]),
      create: async () => officialAccount(),
      update: async () => officialAccount(),
      delete: async () => undefined,
    },
  });
  const service = createEnterpriseAdminOAuthAccountService(apis);
  await assert.rejects(
    () => service.createAccount({ kind: 'official_account', displayName: 'Dup', appId: 'wx123', appSecret: 's', enabled: true }),
    (error) => error instanceof EnterpriseAdminOAuthAccountServiceError && error.code === 'DUPLICATE_APP_ID',
  );
  assert.equal(calls.some(([name]) => name === 'integrations.create'), false);
  assert.equal(calls.some(([name]) => name === 'resourceAccounts.create'), false);
});

test('validates required create input and the original ID format before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOAuthAccountService(apis);
  await assert.rejects(() => service.createAccount({ kind: 'official_account', displayName: '', appId: 'wx', appSecret: 's', enabled: true }), EnterpriseAdminOAuthAccountValidationError);
  await assert.rejects(() => service.createAccount({ kind: 'official_account', displayName: 'N', appId: '', appSecret: 's', enabled: true }), EnterpriseAdminOAuthAccountValidationError);
  await assert.rejects(() => service.createAccount({ kind: 'official_account', displayName: 'N', appId: 'wx', appSecret: '', enabled: true }), EnterpriseAdminOAuthAccountValidationError);
  await assert.rejects(() => service.createAccount({ kind: 'official_account', displayName: 'N', appId: 'wx', appSecret: 's', originalId: 'bad-id', enabled: true }), EnterpriseAdminOAuthAccountValidationError);
  await assert.rejects(() => service.createAccount({ kind: 'official_account', displayName: 'N', appId: 'wx', appSecret: 's', accountType: 'personal', enabled: true }), EnterpriseAdminOAuthAccountValidationError);
  assert.equal(calls.length, 0);
});

test('updates profile, credentials and enabled state and keeps the integration in sync', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOAuthAccountService(apis);
  const updated = await service.updateAccount('ora-1', 'int-1', {
    displayName: 'Renamed',
    appId: 'wx999',
    appSecret: 'new-secret',
    accountType: 'subscription',
    originalId: 'gh_xyz987',
    enabled: false,
  });
  assert.equal(updated.id, 'ora-1');
  assert.deepEqual(calls.find(([name]) => name === 'resourceAccounts.update'), [
    'resourceAccounts.update',
    'ora-1',
    {
      displayName: 'Renamed',
      providerAccountId: 'wx999',
      enabled: false,
      providerAccountType: 'subscription',
      providerAccountOriginalId: 'gh_xyz987',
      providerClientSecret: 'new-secret',
    },
  ]);
  assert.deepEqual(calls.find(([name]) => name === 'integrations.update'), [
    'integrations.update',
    'int-1',
    { displayName: 'Renamed', enabled: false },
  ]);

  const noSecret = createApis();
  const second = createEnterpriseAdminOAuthAccountService(noSecret.apis);
  await second.updateAccount('ora-1', 'int-1', { displayName: 'Renamed', appId: 'wx999', appSecret: '   ', enabled: true });
  const patch = noSecret.calls.find(([name]) => name === 'resourceAccounts.update')[2];
  assert.equal('providerClientSecret' in patch, false);
  assert.equal('providerAccountType' in patch, false);
});

test('enables/disables the account and its integration, and deletes only the account row', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOAuthAccountService(apis);
  const account = normalizeEnterpriseAdminOAuthAccount(officialAccount());
  await service.setAccountEnabled(account, false);
  assert.deepEqual(calls.find(([name]) => name === 'resourceAccounts.update'), [
    'resourceAccounts.update',
    'ora-1',
    { enabled: false },
  ]);
  assert.deepEqual(calls.find(([name]) => name === 'integrations.update'), [
    'integrations.update',
    'int-1',
    { enabled: false },
  ]);
  await service.deleteAccount('ora-1');
  assert.deepEqual(calls.find(([name]) => name === 'resourceAccounts.delete'), ['resourceAccounts.delete', 'ora-1']);
});

test('maps SDK failures to typed errors and refuses malformed list responses', async () => {
  const denied = createApis({
    resourceAccounts: {
      list: async () => {
        throw Object.assign(new Error('forbidden'), { code: 'FORBIDDEN' });
      },
      create: async () => officialAccount(),
      update: async () => officialAccount(),
      delete: async () => undefined,
    },
  });
  const service = createEnterpriseAdminOAuthAccountService(denied.apis);
  await assert.rejects(
    () => service.listAccounts({ kind: 'official_account', page: 1, pageSize: 20 }),
    (error) => error instanceof EnterpriseAdminOAuthAccountServiceError && error.code === 'PERMISSION_DENIED',
  );

  const malformed = createApis({
    resourceAccounts: {
      list: async () => ({ items: undefined, pageInfo: null }),
      create: async () => officialAccount(),
      update: async () => officialAccount(),
      delete: async () => undefined,
    },
  });
  const malformedService = createEnterpriseAdminOAuthAccountService(malformed.apis);
  await assert.rejects(
    () => malformedService.listAccounts({ kind: 'official_account', page: 1, pageSize: 20 }),
    EnterpriseAdminOAuthAccountValidationError,
  );
});
