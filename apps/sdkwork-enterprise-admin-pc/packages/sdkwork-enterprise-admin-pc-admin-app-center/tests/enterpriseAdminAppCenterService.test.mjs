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

function paymentApp(overrides = {}) {
  return {
    id: 'pay-app-1',
    providerCode: 'wechat_pay',
    providerAppId: 'wx-app-1',
    appKind: 'web_app',
    sourceKind: 'deploy_application',
    sourceId: '390908567244247040',
    displayName: 'Enterprise Portal',
    status: 'active',
    bindingCount: 1,
    version: '1',
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    ...overrides,
  };
}

function paymentMerchant(overrides = {}) {
  return {
    id: 'merchant-1',
    providerCode: 'wechat_pay',
    providerAccountId: 'pa-1',
    merchantNo: 'mch-1',
    accountMode: 'direct',
    displayName: 'WeChat Production',
    environment: 'production',
    settlementCurrency: 'CNY',
    status: 'active',
    accountNo: 'wechat-prod',
    accountName: 'WeChat Production',
    version: '1',
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    ...overrides,
  };
}

function paymentMethod(overrides = {}) {
  return {
    id: 'method-1',
    methodKey: 'wechat_jsapi',
    displayName: 'WeChat JSAPI',
    providerCode: 'wechat_pay',
    status: 'active',
    ...overrides,
  };
}

function merchantBinding(overrides = {}) {
  return {
    id: 'binding-1',
    paymentAppId: 'pay-app-1',
    merchantId: 'merchant-1',
    status: 'active',
    confirmationStatus: 'confirmed',
    products: [{ productCode: 'wechat_jsapi', priority: 1, status: 'active' }],
    version: '1',
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    providerCode: 'wechat_pay',
    merchantNo: 'mch-1',
    merchantName: 'WeChat Production',
    environment: 'production',
    merchantStatus: 'active',
    providerAccountId: 'pa-1',
    ...overrides,
  };
}

function createPage(items, params, overrides = {}) {
  return {
    items,
    pageInfo: {
      mode: 'offset',
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 20,
      totalItems: String(items.length),
      hasMore: false,
      ...overrides,
    },
  };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    apps: {
      list: async (params, options) => {
        calls.push(['apps.list', params, options]);
        return createPage([app()], params, { page: params?.page, pageSize: params?.pageSize });
      },
    },
    paymentApps: {
      list: async (params, options) => {
        calls.push(['paymentApps.list', params, options]);
        return createPage([paymentApp()], params);
      },
      create: async (body, options) => {
        calls.push(['paymentApps.create', body, options]);
        return paymentApp({
          id: 'pay-app-created',
          providerCode: body.providerCode,
          providerAppId: body.providerAppId,
          appKind: body.appKind,
          sourceKind: body.sourceKind,
          sourceId: body.sourceId,
          displayName: body.displayName ?? null,
        });
      },
    },
    paymentMerchants: {
      list: async (params, options) => {
        calls.push(['paymentMerchants.list', params, options]);
        return createPage([paymentMerchant()], params);
      },
    },
    paymentMethods: {
      list: async (params, options) => {
        calls.push(['paymentMethods.list', params, options]);
        return createPage([paymentMethod()], params);
      },
    },
    merchantBindings: {
      list: async (params, options) => {
        calls.push(['merchantBindings.list', params, options]);
        return createPage([merchantBinding()], params);
      },
      create: async (body, options) => {
        calls.push(['merchantBindings.create', body, options]);
        return merchantBinding({
          id: 'binding-created',
          paymentAppId: body.paymentAppId,
          merchantId: body.merchantId,
          confirmationStatus: body.confirmed ? 'confirmed' : 'pending',
          products: body.productCodes.map((productCode) => ({ productCode, priority: 1, status: 'active' })),
        });
      },
      update: async (bindingId, body, options) => {
        calls.push(['merchantBindings.update', bindingId, body, options]);
        return merchantBinding({
          id: bindingId,
          ...(body.confirmed === undefined ? {} : { confirmationStatus: body.confirmed ? 'confirmed' : 'pending' }),
          ...(body.status === undefined ? {} : { status: body.status }),
        });
      },
      delete: async (bindingId) => {
        calls.push(['merchantBindings.delete', bindingId]);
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

test('app center service walks all payment application pages scoped to the deploy application', async () => {
  let pageCall = 0;
  const { apis, calls } = createApis({
    paymentApps: {
      list: async (params, options) => {
        calls.push(['paymentApps.list', params, options]);
        pageCall += 1;
        return {
          items: [paymentApp({ id: `pay-app-${pageCall}` })],
          pageInfo: { mode: 'offset', page: pageCall, pageSize: 100, hasMore: pageCall < 2 },
        };
      },
      create: async () => paymentApp(),
    },
  });
  const service = createEnterpriseAdminAppCenterService(apis);
  const apps = await service.listPaymentApps('  390908567244247040  ');
  assert.equal(apps.length, 2);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][1], {
    page: 1,
    pageSize: 100,
    sourceKind: 'deploy_application',
    sourceId: '390908567244247040',
  });
  assert.equal(calls[1][1].page, 2);
});

test('app center service lists payment merchants and methods through their generated namespaces', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const merchants = await service.listPaymentMerchants(' WeChat_Pay ');
  const methods = await service.listPaymentMethods();
  assert.equal(merchants[0].merchantNo, 'mch-1');
  assert.equal(methods[0].methodKey, 'wechat_jsapi');
  assert.deepEqual(calls[0][1], { page: 1, pageSize: 100, providerCode: 'wechat_pay' });
  assert.deepEqual(calls[1][1], { page: 1, pageSize: 100 });
});

test('app center service walks all merchant binding pages for one payment application', async () => {
  let pageCall = 0;
  const { apis, calls } = createApis();
  apiOverride(apis, 'merchantBindings', {
    ...apis.merchantBindings,
    list: async (params, options) => {
      calls.push(['merchantBindings.list', params, options]);
      pageCall += 1;
      return {
        items: [merchantBinding({ id: `binding-${pageCall}` })],
        pageInfo: { mode: 'offset', page: pageCall, pageSize: 100, hasMore: pageCall < 2 },
      };
    },
  });
  const service = createEnterpriseAdminAppCenterService(apis);
  const bindings = await service.listMerchantBindings('pay-app-1');
  assert.equal(bindings.length, 2);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][1], { page: 1, pageSize: 100, paymentAppId: 'pay-app-1' });
  assert.equal(calls[1][1].page, 2);
});

function apiOverride(apis, key, value) {
  Object.defineProperty(apis, key, { value, enumerable: true, configurable: true });
}

test('app center service creates a payment application identity with idempotency and normalized fields', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const created = await service.createPaymentApp({
    providerCode: ' WeChat_Pay ',
    providerAppId: ' wx-app-2 ',
    appKind: 'web_app',
    sourceKind: 'deploy_application',
    sourceId: ' 390908567244247040 ',
    displayName: '  Enterprise Portal  ',
  }, 'idem-1');
  assert.equal(created.id, 'pay-app-created');
  assert.deepEqual(calls[0], ['paymentApps.create', {
    providerCode: 'wechat_pay',
    providerAppId: 'wx-app-2',
    appKind: 'web_app',
    sourceKind: 'deploy_application',
    sourceId: '390908567244247040',
    displayName: 'Enterprise Portal',
  }, { idempotencyKey: 'idem-1' }]);
});

test('app center service creates and updates merchant bindings with validated payloads', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  const created = await service.createMerchantBinding({
    paymentAppId: ' pay-app-1 ',
    merchantId: ' merchant-1 ',
    productCodes: ['wechat_jsapi', 'wechat_jsapi', 'wechat_h5'],
    confirmed: true,
  }, 'idem-bind');
  assert.equal(created.id, 'binding-created');
  assert.deepEqual(calls[0], ['merchantBindings.create', {
    paymentAppId: 'pay-app-1',
    merchantId: 'merchant-1',
    productCodes: ['wechat_jsapi', 'wechat_h5'],
    confirmed: true,
  }, { idempotencyKey: 'idem-bind' }]);

  const updated = await service.updateMerchantBinding(' binding-1 ', {
    confirmed: true,
    status: 'active',
  }, 'idem-update');
  assert.equal(updated.confirmationStatus, 'confirmed');
  assert.deepEqual(calls[1], ['merchantBindings.update', 'binding-1', {
    confirmed: true,
    status: 'active',
  }, { idempotencyKey: 'idem-update' }]);
});

test('app center service deletes a merchant binding and rejects empty identifiers before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAppCenterService(apis);
  await service.deleteMerchantBinding(' binding-1 ');
  assert.deepEqual(calls[0], ['merchantBindings.delete', 'binding-1']);

  const countBefore = calls.length;
  await assert.rejects(
    () => service.listPaymentApps('  '),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.listPaymentMerchants(' '),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.listMerchantBindings(' '),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.createPaymentApp({
      providerCode: 'wechat_pay',
      providerAppId: 'wx',
      appKind: 'web_app',
      sourceKind: 'deploy_application',
      sourceId: ' ',
    }, 'idem'),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.createPaymentApp({
      providerCode: 'wechat_pay',
      providerAppId: 'wx',
      appKind: 'web_app',
      sourceKind: 'deploy_application',
      sourceId: 'app-1',
    }, ' '),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.createMerchantBinding({
      paymentAppId: 'pay-app-1',
      merchantId: 'merchant-1',
      productCodes: [],
      confirmed: false,
    }, 'idem'),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.updateMerchantBinding('binding-1', {}, 'idem'),
    EnterpriseAdminAppCenterValidationError,
  );
  await assert.rejects(
    () => service.deleteMerchantBinding(' '),
    EnterpriseAdminAppCenterValidationError,
  );
  assert.equal(calls.length, countBefore);
});

test('app center service maps SDK failures to typed console errors', async () => {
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

  const orgRequired = createApis({
    paymentApps: {
      list: async () => {
        throw Object.assign(new Error('org required'), { code: 40304 });
      },
      create: async () => paymentApp(),
    },
  });
  const orgService = createEnterpriseAdminAppCenterService(orgRequired.apis);
  await assert.rejects(
    () => orgService.listPaymentApps('app-1'),
    (error) => error instanceof EnterpriseAdminAppCenterServiceError && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
});

test('app center service refuses malformed responses', async () => {
  const malformed = createApis({
    apps: { list: async () => ({ items: undefined, pageInfo: null }) },
  });
  const service = createEnterpriseAdminAppCenterService(malformed.apis);
  await assert.rejects(() => service.listApps({ page: 1, pageSize: 20 }), EnterpriseAdminAppCenterValidationError);

  const malformedBinding = createApis({
    merchantBindings: {
      ...createApis().apis.merchantBindings,
      create: async () => ({ id: undefined }),
    },
  });
  const malformedService = createEnterpriseAdminAppCenterService(malformedBinding.apis);
  await assert.rejects(
    () => malformedService.createMerchantBinding({
      paymentAppId: 'pay-app-1',
      merchantId: 'merchant-1',
      productCodes: ['wechat_jsapi'],
      confirmed: false,
    }, 'idem'),
    EnterpriseAdminAppCenterValidationError,
  );
});
