import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminAppCenterService,
  EnterpriseAdminAppCenterServiceError,
  EnterpriseAdminAppCenterValidationError,
} from '../src/services/enterpriseAdminAppCenterService.ts';

function app(overrides = {}) {
  return {
    id: 'app-uuid-1',
    deployApplicationId: '390908567244247040',
    name: 'Enterprise Portal',
    slug: 'enterprise-portal',
    appKind: 'H5_WEB',
    appStatus: 'ACTIVE',
    defaultEnvironment: 'production',
    ownerType: 'ORGANIZATION',
    ownershipScope: 'ORGANIZATION',
    organizationId: '9001',
    tenantId: '100001',
    nginxConfigOverridden: false,
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    version: '1',
    ...overrides,
  };
}

function environment(envKey) {
  return {
    id: `env-${envKey}`,
    appId: 'app-uuid-1',
    envKey,
    envName: envKey,
    envLevel: 'standard',
    approvalRequired: false,
    envStatus: 'ACTIVE',
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    version: '1',
  };
}

function link(overrides = {}) {
  return {
    id: 'link-1',
    appId: 'app-uuid-1',
    environment: 'production',
    resourceKind: 'payment_account',
    resourceRef: 'alipay-production-abc123',
    providerCode: 'alipay',
    isDefault: true,
    bindingStatus: 'ACTIVE',
    metadata: { accountId: 'pa-1', accountName: 'Enterprise Alipay' },
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    version: '1',
    ...overrides,
  };
}

function paymentAccount(overrides = {}) {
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
    capabilities: {},
    status: 'active',
    metadata: {},
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
    ...overrides,
  };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    apps: {
      list: async (params, options) => {
        calls.push(['apps.list', params, options]);
        return {
          items: [app()],
          pageInfo: { mode: 'offset', page: params?.page, pageSize: params?.pageSize, totalItems: '1', hasMore: false },
        };
      },
    },
    resourceLinks: {
      list: async (appId, params) => {
        calls.push(['resourceLinks.list', appId, params]);
        return {
          items: [link()],
          pageInfo: { mode: 'offset', page: params?.page, pageSize: params?.pageSize, totalItems: '1', hasMore: false },
        };
      },
      update: async (appId, body) => {
        calls.push(['resourceLinks.update', appId, body]);
        return link({ resourceRef: body.resourceRef });
      },
      delete: async (appId, linkId) => {
        calls.push(['resourceLinks.delete', appId, linkId]);
      },
    },
    appEnvironments: {
      list: async (appId, params) => {
        calls.push(['appEnvironments.list', appId, params]);
        return {
          items: [environment('production'), environment('development'), environment('staging')],
          pageInfo: { mode: 'offset', page: 1, pageSize: 50, totalItems: '3', hasMore: false },
        };
      },
    },
    paymentAccounts: {
      list: async (params, options) => {
        calls.push(['paymentAccounts.list', params, options]);
        return {
          items: [paymentAccount()],
          pageInfo: { mode: 'offset', page: 1, pageSize: 200, totalItems: '1', hasMore: false },
        };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

test('app center service lists organization-owned deploy apps with server-side filters and keeps i64 totals', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const page = await service.listApps({ page: 2, pageSize: 10, keyword: '  portal ', appKind: 'H5_WEB' });
  assert.equal(calls[0][0], 'apps.list');
  assert.deepEqual(calls[0][1], {
    page: 2,
    pageSize: 10,
    ownershipScope: 'ORGANIZATION',
    keyword: 'portal',
    appKind: ['H5_WEB'],
  });
  assert.equal(page.items.length, 1);
  assert.equal(page.totalItems, '1');
  assert.equal(page.hasMore, false);

  const large = createApis({
    apps: { list: async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '9223372036854775807', hasMore: true } }) },
  });
  const largeService = createEnterpriseAdminAppCenterService(large.apis);
  const largePage = await largeService.listApps({ page: 1, pageSize: 20 });
  assert.equal(largePage.totalItems, '9223372036854775807');
  assert.equal(largePage.hasMore, true);
});

test('app center service normalizes lifecycle environments in promotion order and falls back to the default environment', async () => {
  const { apis } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const environments = await service.listEnvironments('app-uuid-1', 'production');
  assert.deepEqual(environments.map((entry) => entry.key), ['development', 'staging', 'production']);

  const fallbackApis = createApis({
    appEnvironments: { list: async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '0', hasMore: false } }) },
  });
  const fallbackService = createEnterpriseAdminAppCenterService(fallbackApis.apis);
  assert.deepEqual(
    await fallbackService.listEnvironments('app-uuid-1', 'production'),
    [{ key: 'production', name: 'production', level: '' }],
  );
  assert.deepEqual(await fallbackService.listEnvironments('app-uuid-1', 'custom-env'), []);
});

test('app center service walks all payment link pages and filters to payment_account', async () => {
  let pageCall = 0;
  const { apis, calls } = createApis({
    resourceLinks: {
      list: async (_appId, params) => {
        calls.push(['resourceLinks.list', _appId, params]);
        pageCall += 1;
        return {
          items: [link({ id: `link-${pageCall}` })],
          pageInfo: { mode: 'offset', page: pageCall, pageSize: 200, hasMore: pageCall < 2 },
        };
      },
      update: async () => link(),
      delete: async () => undefined,
    },
  });
  const service = createEnterpriseAdminAppCenterService(apis);
  const links = await service.listPaymentLinks('app-uuid-1');
  assert.equal(links.length, 2);
  assert.ok(calls.every((call) => call[0] !== 'resourceLinks.list' || call[2].resourceKind === 'payment_account'));
});

test('app center service maps payment accounts and reports truncation', async () => {
  const { apis, calls } = createApis({
    paymentAccounts: {
      list: async (params, options) => {
        calls.push(['paymentAccounts.list', params, options]);
        return { items: [paymentAccount()], pageInfo: { mode: 'offset', page: 1, pageSize: 200, hasMore: true } };
      },
    },
  });
  const service = createEnterpriseAdminAppCenterService(apis);
  const result = await service.listPaymentAccounts();
  assert.equal(result.items.length, 1);
  assert.equal(result.truncated, true);
  assert.deepEqual(calls[0][1], { page: 1, pageSize: 200 });
});

test('app center service binds a payment account with the cloudrouter-aligned resource link payload', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const account = paymentAccount({ id: 'pa-2', accountNo: 'wechat-production-xyz', providerCode: 'wechat_pay', accountName: 'Enterprise WeChat' });
  const created = await service.bindPaymentAccount('app-uuid-1', 'production', account, true);
  assert.equal(created.resourceRef, 'wechat-production-xyz');
  const [, appId, body] = calls[0];
  assert.equal(appId, 'app-uuid-1');
  assert.deepEqual(body, {
    environment: 'production',
    resourceKind: 'payment_account',
    resourceRef: 'wechat-production-xyz',
    providerCode: 'wechat_pay',
    isDefault: true,
    bindingStatus: 'ACTIVE',
    metadata: {
      accountId: 'pa-2',
      accountName: 'Enterprise WeChat',
      accountMode: 'direct',
      environment: 'production',
      settlementCurrency: 'CNY',
      countryCode: 'CN',
      source: 'sdkwork-enterprise-admin',
    },
  });
});

test('app center service rejects non-lifecycle environments and empty identifiers before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  await assert.rejects(
    () => service.bindPaymentAccount('app-uuid-1', 'custom-env', paymentAccount(), false),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(() => service.unbindPaymentAccount('app-uuid-1', '  '), EnterpriseAdminAppCenterValidationError);
  await assert.rejects(() => service.listPaymentLinks(''), EnterpriseAdminAppCenterValidationError);
  assert.equal(calls.length, 0);
});

test('app center service retires one binding and maps SDK failures to typed console errors', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  await service.unbindPaymentAccount('app-uuid-1', 'link-1');
  assert.deepEqual(calls[0], ['resourceLinks.delete', 'app-uuid-1', 'link-1']);

  const denied = createApis({
    apps: {
      list: async () => {
        throw Object.assign(new Error('forbidden'), { code: 'FORBIDDEN' });
      },
    },
  });
  const deniedService = createEnterpriseAdminAppCenterService(denied.apis);
  await assert.rejects(
    () => deniedService.listApps({ page: 1, pageSize: 20 }),
    (error) => error instanceof EnterpriseAdminAppCenterServiceError && error.code === 'PERMISSION_DENIED',
  );
});

test('app center service refuses malformed responses', async () => {
  const malformed = createApis({
    apps: { list: async () => ({ items: undefined, pageInfo: null }) },
  });
  const service = createEnterpriseAdminAppCenterService(malformed.apis);
  await assert.rejects(() => service.listApps({ page: 1, pageSize: 20 }), EnterpriseAdminAppCenterValidationError);
});
