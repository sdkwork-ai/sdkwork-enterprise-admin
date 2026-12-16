import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminPaymentConfigService,
  EnterpriseAdminPaymentConfigServiceError,
  EnterpriseAdminPaymentConfigValidationError,
} from '../src/services/enterpriseAdminPaymentConfigService.ts';

function account(overrides = {}) {
  return {
    id: 'pa-1',
    accountNo: 'alipay-production-abc123',
    providerCode: 'alipay',
    merchantId: '2088000000000001',
    accountName: 'Enterprise Alipay',
    accountMode: 'direct',
    environment: 'production',
    countryCode: 'CN',
    settlementCurrency: 'CNY',
    hasPrimarySecret: true,
    hasWebhookSecret: false,
    hasCertificate: false,
    credentialStorage: 'database_encrypted',
    capabilities: { pay: true, refund: true },
    status: 'active',
    metadata: { appId: 'app-1' },
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    ...overrides,
  };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    providerAccounts: {
      list: async (params) => {
        calls.push(['list', params]);
        return {
          items: [account()],
          pageInfo: { mode: 'offset', page: params?.page, pageSize: params?.pageSize, totalItems: '1', hasMore: false },
        };
      },
      create: async (body, params) => {
        calls.push(['create', body, params]);
        return account();
      },
      update: async (id, body, params) => {
        calls.push(['update', id, body, params]);
        return account({ id, accountName: body.accountName ?? 'Enterprise Alipay' });
      },
      delete: async (id) => {
        calls.push(['delete', id]);
      },
      test: async (id, params, body) => {
        calls.push(['test', id, params, body]);
        return { ok: true, providerCode: 'alipay', environment: 'production', pspResponseCode: '200', diagnostic: 'ok' };
      },
      credentials: {
        retrieve: async (id) => {
          calls.push(['credentials.retrieve', id]);
          return { providerAccountId: id, primarySecret: '****1234', webhookSecret: '', certificate: '****cert' };
        },
        rotate: async (id, body, params) => {
          calls.push(['credentials.rotate', id, body, params]);
          return account({ id });
        },
      },
      ...overrides,
    },
  };
  return { apis, calls };
}

test('payment config service lists provider accounts with server-side filters and keeps i64 totals as strings', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPaymentConfigService(apis);
  const page = await service.listAccounts({
    page: 2,
    pageSize: 10,
    q: '  alipay ',
    providerCode: 'alipay',
    environment: 'production',
    accountMode: 'direct',
    status: 'active',
  });
  assert.deepEqual(calls[0], ['list', {
    page: 2,
    pageSize: 10,
    q: 'alipay',
    providerCode: 'alipay',
    environment: 'production',
    accountMode: 'direct',
    status: 'active',
  }]);
  assert.equal(page.items.length, 1);
  assert.equal(page.totalItems, '1');
  assert.equal(page.hasMore, false);
  assert.equal(page.page, 2);
});

test('payment config service keeps a large i64 total as its decimal string', async () => {
  const { apis } = createApis({
    list: async () => ({
      items: [],
      pageInfo: { mode: 'offset', totalItems: '9223372036854775807', hasMore: true },
    }),
  });
  const service = createEnterpriseAdminPaymentConfigService(apis);
  const page = await service.listAccounts({ page: 1, pageSize: 20 });
  assert.equal(page.totalItems, '9223372036854775807');
  assert.equal(page.hasMore, true);
});

test('payment config service forwards create/update/delete/test/rotate with idempotency keys', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPaymentConfigService(apis);
  const createBody = {
    providerCode: 'alipay',
    merchantId: '2088000000000001',
    environment: 'production',
    countryCode: 'CN',
    settlementCurrency: 'CNY',
    primarySecret: 'secret',
  };
  await service.createAccount(createBody, 'key-create');
  assert.deepEqual(calls[0], ['create', createBody, { idempotencyKey: 'key-create' }]);

  await service.updateAccount('pa-1', { accountName: 'Renamed' }, 'key-update');
  assert.deepEqual(calls[1], ['update', 'pa-1', { accountName: 'Renamed' }, { idempotencyKey: 'key-update' }]);

  await service.deleteAccount('pa-1');
  assert.deepEqual(calls[2], ['delete', 'pa-1']);

  const result = await service.testAccount('pa-1', 'key-test');
  assert.equal(result.ok, true);
  assert.deepEqual(calls[3], ['test', 'pa-1', { idempotencyKey: 'key-test' }, undefined]);

  const rotated = await service.rotateCredentials('pa-1', { primarySecret: 'new-secret', invalidatePrevious: true }, 'key-rotate');
  assert.equal(rotated.id, 'pa-1');
  assert.deepEqual(calls[4], ['credentials.rotate', 'pa-1', { primarySecret: 'new-secret', invalidatePrevious: true }, { idempotencyKey: 'key-rotate' }]);
});

test('payment config service returns masked credential previews without plaintext', async () => {
  const { apis } = createApis();
  const service = createEnterpriseAdminPaymentConfigService(apis);
  const previews = await service.readCredentialPreviews('pa-1');
  assert.deepEqual(previews, {
    providerAccountId: 'pa-1',
    primarySecretPreview: '****1234',
    webhookSecretPreview: '',
    certificatePreview: '****cert',
  });
});

test('payment config service rejects empty ids and idempotency keys before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPaymentConfigService(apis);
  await assert.rejects(() => service.deleteAccount('  '), EnterpriseAdminPaymentConfigValidationError);
  await assert.rejects(() => service.createAccount({}, ''), EnterpriseAdminPaymentConfigValidationError);
  await assert.rejects(() => service.testAccount('pa-1', ' '), EnterpriseAdminPaymentConfigValidationError);
  assert.equal(calls.length, 0);
});

test('payment config service maps SDK failures to typed console error codes', async () => {
  const { apis } = createApis({
    async list() {
      throw Object.assign(new Error('forbidden'), { code: 'FORBIDDEN' });
    },
  });
  const service = createEnterpriseAdminPaymentConfigService(apis);
  await assert.rejects(
    () => service.listAccounts({ page: 1, pageSize: 20 }),
    (error) => error instanceof EnterpriseAdminPaymentConfigServiceError && error.code === 'PERMISSION_DENIED',
  );

  const conflict = createApis({
    async update() {
      throw Object.assign(new Error('conflict'), { httpStatus: 409 });
    },
  });
  const conflictService = createEnterpriseAdminPaymentConfigService(conflict.apis);
  await assert.rejects(
    () => conflictService.updateAccount('pa-1', {}, 'key'),
    (error) => error instanceof EnterpriseAdminPaymentConfigServiceError && error.code === 'CONFLICT',
  );
});

test('payment config service refuses malformed list and account responses', async () => {
  const malformedList = createApis({ list: async () => ({ items: undefined, pageInfo: null }) });
  const listService = createEnterpriseAdminPaymentConfigService(malformedList.apis);
  await assert.rejects(
    () => listService.listAccounts({ page: 1, pageSize: 20 }),
    EnterpriseAdminPaymentConfigValidationError,
  );

  const malformedCreate = createApis({ create: async () => ({}) });
  const createService = createEnterpriseAdminPaymentConfigService(malformedCreate.apis);
  await assert.rejects(
    () => createService.createAccount({}, 'key'),
    EnterpriseAdminPaymentConfigValidationError,
  );
});
