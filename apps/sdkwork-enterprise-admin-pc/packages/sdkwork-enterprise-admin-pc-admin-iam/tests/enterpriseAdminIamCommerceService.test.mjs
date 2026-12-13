import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createEnterpriseAdminIamCommerceService,
  EnterpriseAdminIamServiceError,
  EnterpriseAdminIamValidationError,
  parseIamApiKey,
  parseIamEnterpriseOrderEvent,
  parseIamInstallation,
  parseIamOauthClient,
} from '../src/index.ts';
import { ordersZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/orders/page.ts';
import { ordersEnUs } from '../src/i18n/en-US/enterprise/admin-iam/orders/page.ts';
import { subscriptionZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/subscription/page.ts';
import { subscriptionEnUs } from '../src/i18n/en-US/enterprise/admin-iam/subscription/page.ts';
import { openPlatformZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/open-platform/page.ts';
import { openPlatformEnUs } from '../src/i18n/en-US/enterprise/admin-iam/open-platform/page.ts';

const pageInfo = {
  mode: 'offset',
  page: 1,
  pageSize: 8,
  totalItems: '2',
  totalPages: 1,
  hasMore: false,
};

const activeOrder = {
  id: 'iaeo-active',
  orderNo: 'EO-2026-002',
  tenantId: 'tenant-1',
  applicationId: 'app-1',
  enterpriseTenantId: 'tenant-1',
  enterpriseOrganizationId: 'org-1',
  enterpriseName: 'Acme',
  authorizationMode: 'seat',
  seatName: 'Professional',
  managementScope: 'organization',
  seatCount: 10,
  activeSeatCount: 3,
  durationMonths: 12,
  orderStatus: 'active',
  expiresAt: '2027-11-28T00:00:00Z',
};

const pendingOrder = {
  ...activeOrder,
  id: 'iaeo-pending',
  orderNo: 'EO-2026-001',
  orderStatus: 'pending_authorization',
  activeSeatCount: 0,
  expiresAt: null,
};

const oauthClient = {
  id: 'iamoc-1',
  oauthClientId: 'iamoc-1',
  integrationId: 'iamoi-1',
  providerCode: 'wecom',
  clientCode: 'console_wecom',
  displayName: 'Console WeCom client',
  providerClientId: 'ww-app-1',
  providerAppId: null,
  providerTenantId: 'ww-tenant-1',
  providerAccountId: null,
  secretConfigStatus: 'configured',
  status: 'active',
  enabled: 1,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-02T00:00:00Z',
};

const apiKey = {
  id: 'iamk-1',
  apiKeyId: 'iamk-1',
  name: 'CI key',
  status: 'active',
  keyPrefix: 'sdkwork-ak-1234567',
  organizationId: 'org-1',
  tenantId: 'tenant-1',
  userId: 'user-1',
  expiresAt: null,
  revokedAt: null,
};

const apiKeySecret = {
  apiKeyId: 'iamk-2',
  apiKey: 'sdkwork-ak-secret-value',
  keyPrefix: 'sdkwork-ak-7654321',
  name: 'CI key',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  appId: 'app-1',
  environment: 'prod',
  expiresAt: null,
  permissionScope: ['iam.users.read'],
};

const installation = {
  installationId: 'iaminst-1',
  appId: 'app-1',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  instanceKey: 'console',
  displayName: 'Console installation',
  environment: 'production',
  status: 'enabled',
  primaryDomain: 'console.example.com',
  applicationType: 'pc',
  accessPermissions: ['iam.users.read'],
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-02T00:00:00Z',
};

const orderEvent = {
  id: 'iaee-1',
  orderId: activeOrder.id,
  eventType: 'seat_assigned',
  actorKind: 'enterprise_admin',
  actorId: 'user-admin',
  payload: { seatId: 'iaes-1' },
  createdAt: '2026-11-28T09:00:00Z',
};

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    enterpriseOrders: {
      async list(tenantId, applicationId, params) {
        calls.push(['enterpriseOrders.list', tenantId, applicationId, params]);
        return { items: [activeOrder], pageInfo };
      },
      async retrieve(tenantId, orderId) {
        calls.push(['enterpriseOrders.retrieve', tenantId, orderId]);
        return orderId === pendingOrder.id ? pendingOrder : activeOrder;
      },
      async update(tenantId, orderId, body) {
        calls.push(['enterpriseOrders.update', tenantId, orderId, body]);
        return { ...activeOrder, ...body };
      },
      async cancel(tenantId, applicationId, orderId, body) {
        calls.push(['enterpriseOrders.cancel', tenantId, applicationId, orderId, body]);
        return { ...pendingOrder, orderStatus: 'cancelled' };
      },
      async terminate(tenantId, applicationId, orderId, body) {
        calls.push(['enterpriseOrders.terminate', tenantId, applicationId, orderId, body]);
        return { ...activeOrder, orderStatus: 'pending_termination' };
      },
      events: {
        async list(tenantId, applicationId, orderId, params) {
          calls.push(['enterpriseOrders.events.list', tenantId, applicationId, orderId, params]);
          return { items: [orderEvent], pageInfo };
        },
      },
    },
    enterpriseGrants: {
      async list(tenantId, params) {
        calls.push(['enterpriseGrants.list', tenantId, params]);
        const items = params?.status ? [activeOrder, pendingOrder].filter((order) => order.orderStatus === params.status) : [activeOrder, pendingOrder];
        return { items, pageInfo };
      },
    },
    publisherEnterpriseOrders: {
      async list(tenantId, params) {
        calls.push(['publisherEnterpriseOrders.list', tenantId, params]);
        return { items: [activeOrder, pendingOrder], pageInfo };
      },
      async retrieve(tenantId, applicationId, orderId) {
        calls.push(['publisherEnterpriseOrders.retrieve', tenantId, applicationId, orderId]);
        return orderId === pendingOrder.id ? pendingOrder : activeOrder;
      },
    },
    oauthClients: {
      async list(params) {
        calls.push(['oauthClients.list', params]);
        return { items: [oauthClient], pageInfo };
      },
      async create(body) {
        calls.push(['oauthClients.create', body]);
        return { ...oauthClient, ...body, id: 'iamoc-2' };
      },
      async retrieve(clientId) {
        calls.push(['oauthClients.retrieve', clientId]);
        return oauthClient;
      },
      async update(clientId, body) {
        calls.push(['oauthClients.update', clientId, body]);
        return { ...oauthClient, ...body };
      },
      async delete(clientId) {
        calls.push(['oauthClients.delete', clientId]);
      },
    },
    apiKeys: {
      async list(params) {
        calls.push(['apiKeys.list', params]);
        return { items: [apiKey], pageInfo };
      },
      async create(body) {
        calls.push(['apiKeys.create', body]);
        return apiKeySecret;
      },
      async revoke(keyId, body) {
        calls.push(['apiKeys.revoke', keyId, body]);
        return { apiKeyId: keyId, status: 'revoked' };
      },
      async rotate(keyId, body) {
        calls.push(['apiKeys.rotate', keyId, body]);
        return { ...apiKeySecret, apiKeyId: keyId, rotatedAt: '2026-11-29T00:00:00Z' };
      },
    },
    installations: {
      async list(tenantId, params) {
        calls.push(['installations.list', tenantId, params]);
        return { items: [installation], pageInfo };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

function service(apis, options = { tenantId: 'tenant-1', organizationId: 'org-1' }) {
  return createEnterpriseAdminIamCommerceService(apis, options);
}

test('maps enterprise order lists with server pagination and keyword filters', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const result = await commerce.listOrders({ page: 2, pageSize: 8, keyword: ' EO ', status: 'active' });
  assert.deepEqual(calls[0], ['enterpriseGrants.list', 'tenant-1', { page: 2, pageSize: 8, q: 'EO', status: 'active' }]);
  assert.equal(result.items.length, 1);
  assert.ok(!('tenantId' in calls[0][2]));
  assert.equal(result.total, 2);
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 8);
  assert.equal(result.items[0].orderNo, 'EO-2026-002');
});

test('lists publisher enterprise orders through the tenant-wide operation', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const result = await commerce.listEnterpriseOrders({ page: 2, pageSize: 8, keyword: ' EO ', status: 'active', applicationId: ' app-1 ' });
  // The status filter is server side now; the application id is an optional filter.
  assert.deepEqual(calls[0], ['publisherEnterpriseOrders.list', 'tenant-1', {
    page: 2, pageSize: 8, q: 'EO', applicationId: 'app-1', status: 'active',
  }]);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].orderNo, 'EO-2026-002');
  assert.equal(result.total, 2);
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 8);
});

test('lists publisher orders without a publisher application id', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const result = await commerce.listEnterpriseOrders({ page: 1, pageSize: 8 });
  // No application id is injected: the tenant-wide collection is enough.
  assert.deepEqual(calls[0], ['publisherEnterpriseOrders.list', 'tenant-1', { page: 1, pageSize: 8 }]);
  assert.equal(result.items.length, 2);
});

test('retrieves, updates, cancels and terminates orders with evidenced command shapes', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  assert.equal((await commerce.retrieveOrder(' iaeo-active ', ' app-1 ')).id, activeOrder.id);
  const updated = await commerce.updateOrder('iaeo-active', { seatName: ' Enterprise ', seatCount: 20 });
  assert.equal(updated.seatName, 'Enterprise');
  const cancelled = await commerce.cancelOrder('iaeo-pending', 'app-1', { reason: ' duplicate purchase ' });
  assert.equal(cancelled.orderStatus, 'cancelled');
  const cancelledWithoutReason = await commerce.cancelOrder('iaeo-pending', 'app-1');
  assert.equal(cancelledWithoutReason.orderStatus, 'cancelled');
  const terminated = await commerce.terminateOrder('iaeo-active', 'app-1', ' contract ended ');
  assert.equal(terminated.orderStatus, 'pending_termination');
  assert.deepEqual(calls, [
    ['publisherEnterpriseOrders.retrieve', 'tenant-1', 'app-1', 'iaeo-active'],
    ['enterpriseOrders.update', 'tenant-1', 'iaeo-active', { seatName: 'Enterprise', seatCount: 20 }],
    ['enterpriseOrders.cancel', 'tenant-1', 'app-1', 'iaeo-pending', { reason: 'duplicate purchase' }],
    ['enterpriseOrders.cancel', 'tenant-1', 'app-1', 'iaeo-pending', {}],
    ['enterpriseOrders.terminate', 'tenant-1', 'app-1', 'iaeo-active', { reason: 'contract ended' }],
  ]);
});

test('rejects invalid order commands before SDK dispatch', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  await assert.rejects(commerce.updateOrder('iaeo-active', {}), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.updateOrder('iaeo-active', { seatCount: 0 }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.updateOrder('iaeo-active', { seatCount: 1_000_001 }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.updateOrder('iaeo-active', { seatName: '  ' }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.retrieveOrder(' '), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.retrieveOrder('iaeo-active', ' '), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.cancelOrder('iaeo-pending', 'app-1', { reason: '   ' }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.cancelOrder('iaeo-pending', 'app-1', { reason: 'x'.repeat(201) }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.cancelOrder('iaeo-pending', ''), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.terminateOrder('iaeo-active', 'app-1', '  '), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);
});

test('loads order events through the publisher application scope', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const events = await commerce.listOrderEvents('iaeo-active', 'app-1', { page: 1, pageSize: 50 });
  assert.equal(events.items[0].eventType, 'seat_assigned');
  assert.equal(events.items[0].actorKind, 'enterprise_admin');
  assert.deepEqual(calls, [
    ['enterpriseOrders.events.list', 'tenant-1', 'app-1', 'iaeo-active', { page: 1, pageSize: 50 }],
  ]);
});

test('maps grants, oauth clients, api keys and installations from the generated SDK', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const grants = await commerce.listGrants({ page: 1, pageSize: 8 });
  assert.equal(grants.items[0].orderNo, 'EO-2026-002');
  assert.deepEqual(calls[0], ['enterpriseGrants.list', 'tenant-1', { page: 1, pageSize: 8 }]);

  const clients = await commerce.listOauthClients({ page: 1, pageSize: 8, keyword: ' WeCom ' });
  assert.equal(clients.items[0].id, 'iamoc-1');
  assert.equal(clients.items[0].displayName, 'Console WeCom client');
  assert.equal(clients.items[0].enabled, true);
  assert.deepEqual(calls[1], ['oauthClients.list', { page: 1, pageSize: 8, q: 'WeCom' }]);
});

test('creates and mutates OAuth clients with only evidenced DTO fields', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const created = await commerce.createOauthClient({
    integrationId: ' iamoi-1 ',
    providerCode: 'wecom',
    clientCode: 'console_wecom',
    displayName: ' Console WeCom client ',
    providerClientId: 'ww-app-1',
  });
  assert.equal(created.id, 'iamoc-2');
  await commerce.updateOauthClient('iamoc-1', { displayName: 'Updated client', enabled: false, providerTenantId: 'ww-tenant-2' });
  await commerce.deleteOauthClient('iamoc-1');
  assert.deepEqual(calls, [
    ['oauthClients.create', {
      integrationId: 'iamoi-1', providerCode: 'wecom', clientCode: 'console_wecom',
      displayName: 'Console WeCom client', providerClientId: 'ww-app-1',
    }],
    ['oauthClients.update', 'iamoc-1', { displayName: 'Updated client', providerTenantId: 'ww-tenant-2', enabled: 0 }],
    ['oauthClients.delete', 'iamoc-1'],
  ]);
  await assert.rejects(commerce.createOauthClient({ integrationId: '', providerCode: 'wecom', clientCode: 'c', displayName: 'n', providerClientId: 'p' }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.updateOauthClient('iamoc-1', {}), EnterpriseAdminIamValidationError);
});

test('maps, creates, revokes and rotates API keys through IAM', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const keys = await commerce.listApiKeys({ page: 1, pageSize: 8, keyword: ' CI ' });
  assert.equal(keys.items[0].name, 'CI key');
  assert.deepEqual(calls[0], ['apiKeys.list', { page: 1, pageSize: 8, q: 'CI' }]);

  const created = await commerce.createApiKey({ name: ' CI key ', appId: ' app-1 ', permissionScope: [' iam.users.read '] });
  assert.equal(created.apiKey, 'sdkwork-ak-secret-value');
  assert.deepEqual(calls[1], ['apiKeys.create', {
    name: 'CI key', appId: 'app-1', permissionScope: ['iam.users.read'], organizationId: 'org-1',
  }]);

  await commerce.revokeApiKey('iamk-1');
  assert.deepEqual(calls[2], ['apiKeys.revoke', 'iamk-1', {}]);
  const rotated = await commerce.rotateApiKey('iamk-1');
  assert.equal(rotated.apiKeyId, 'iamk-1');
  assert.deepEqual(calls[3], ['apiKeys.rotate', 'iamk-1', {}]);

  await assert.rejects(commerce.createApiKey({ name: 'CI key', appId: 'app-1', permissionScope: [] }), EnterpriseAdminIamValidationError);
  await assert.rejects(commerce.revokeApiKey(' '), EnterpriseAdminIamValidationError);
});

test('lists installations with server pagination and filters', async () => {
  const { apis, calls } = createApis();
  const commerce = service(apis);
  const result = await commerce.listInstallations({ page: 2, pageSize: 8, keyword: 'console', status: 'enabled', applicationType: 'pc' });
  assert.equal(result.items[0].id, 'iaminst-1');
  assert.equal(result.items[0].displayName, 'Console installation');
  assert.deepEqual(calls[0], ['installations.list', 'tenant-1', {
    page: 2, pageSize: 8, q: 'console', status: 'enabled', applicationType: 'pc',
  }]);
});

test('fails closed without an enterprise tenant context', async () => {
  const { apis, calls } = createApis();
  const commerce = createEnterpriseAdminIamCommerceService(apis);
  await assert.rejects(commerce.listOrders({ page: 1, pageSize: 8 }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminIamServiceError);
    assert.equal(reason.code, 'AUTH_REQUIRED');
    return true;
  });
  await assert.rejects(commerce.listInstallations({ page: 1, pageSize: 8 }), EnterpriseAdminIamServiceError);
  await assert.rejects(commerce.listGrants({ page: 1, pageSize: 8 }), EnterpriseAdminIamServiceError);
  await assert.rejects(commerce.listEnterpriseOrders({ page: 1, pageSize: 8 }), EnterpriseAdminIamServiceError);
  await assert.rejects(commerce.listOrderEvents('iaeo-active', 'app-1'), EnterpriseAdminIamServiceError);
  assert.equal(calls.length, 0);
});

test('normalizes SDK transport failures into typed IAM service errors', async () => {
  const conflict = Object.assign(new Error('duplicate client'), { httpStatus: 409 });
  const { apis } = createApis({
    enterpriseGrants: {
      async list() { throw new Error('non-open-api request requires Access-Token before request dispatch'); },
    },
    oauthClients: {
      async list() { return { items: [], pageInfo }; },
      async create() { throw conflict; },
      async retrieve() { throw conflict; },
      async update() { throw conflict; },
      async delete() { throw conflict; },
    },
  });
  const commerce = service(apis);
  await assert.rejects(commerce.createOauthClient({
    integrationId: 'iamoi-1', providerCode: 'wecom', clientCode: 'console_wecom',
    displayName: 'Client', providerClientId: 'ww-app-1',
  }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminIamServiceError);
    assert.equal(reason.code, 'CONFLICT');
    assert.equal(reason.cause, conflict);
    return true;
  });
  await assert.rejects(commerce.listOrders({ page: 1, pageSize: 8 }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminIamServiceError);
    assert.equal(reason.code, 'AUTH_REQUIRED');
    return true;
  });
});

test('rejects invalid SDK DTO shapes instead of projecting partial records', () => {
  assert.throws(() => parseIamOauthClient({ ...oauthClient, displayName: '' }), EnterpriseAdminIamValidationError);
  assert.throws(() => parseIamEnterpriseOrderEvent({ ...orderEvent, actorKind: 'operator' }), EnterpriseAdminIamValidationError);
  assert.throws(() => parseIamInstallation({ ...installation, status: ' ' }), EnterpriseAdminIamValidationError);
  assert.equal(parseIamApiKey(apiKey).status, 'active');
  assert.equal(parseIamApiKey({ ...apiKey, id: undefined, apiKeyId: 'iamk-9' }).id, 'iamk-9');
  assert.equal(parseIamInstallation(installation).accessPermissions[0], 'iam.users.read');
});

const sourceRoot = new URL('../src/', import.meta.url);

async function readSource(relativePath) {
  return readFile(new URL(relativePath, sourceRoot), 'utf8');
}

test('commerce production sources stay on the generated SDK package boundary', async () => {
  const sources = await Promise.all([
    readSource('services/enterpriseAdminIamCommerceService.ts'),
    readSource('pages/OrdersPage.tsx'),
    readSource('pages/SubscriptionPage.tsx'),
    readSource('pages/OpenPlatformPage.tsx'),
    readSource('commerceView.ts'),
  ]);
  for (const source of sources) {
    assert.doesNotMatch(source, /\bfetch\s*\(/u);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u);
    assert.doesNotMatch(source, /\bAuthorization\b/u);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u);
    assert.doesNotMatch(source, /generated\//u);
    assert.doesNotMatch(source, /mock|fixture|seed/iu);
    assert.doesNotMatch(source, /[\u4E00-\u9FFF]/u);
  }
  const serviceSource = sources[0];
  assert.match(serviceSource, /from '@sdkwork\/iam-backend-sdk'/u);
  assert.match(serviceSource, /structural|structural|EnterpriseAdminIamCommerceApis/u);
});

test('commerce i18n catalogs are complete, localized and locale-parity checked', async () => {
  for (const [zh, en] of [
    [ordersZhCn, ordersEnUs],
    [subscriptionZhCn, subscriptionEnUs],
    [openPlatformZhCn, openPlatformEnUs],
  ]) {
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
    for (const key of Object.keys(zh)) {
      assert.ok(zh[key].trim().length > 0, `zh-CN: ${key}`);
      assert.ok(en[key].trim().length > 0, `en-US: ${key}`);
    }
    assert.ok(Object.values(zh).some((value) => /[\u4E00-\u9FFF]/u.test(value)));
    assert.ok(Object.values(en).every((value) => !/[\u4E00-\u9FFF]/u.test(value)));
  }
  const pages = await Promise.all([
    readSource('pages/OrdersPage.tsx'),
    readSource('pages/SubscriptionPage.tsx'),
    readSource('pages/OpenPlatformPage.tsx'),
  ]);
  for (const page of pages) {
    assert.match(page, /readonly locale: IamLocale/u);
    assert.doesNotMatch(page, /navigator\.language/u);
  }
});

test('commerce package publishes page subpaths and documented exports', async () => {
  const packageJson = JSON.parse(await readSource('../package.json'));
  for (const entrypoint of ['./orders', './subscription', './open-platform']) {
    assert.ok(packageJson.exports[entrypoint], `missing export ${entrypoint}`);
  }
  assert.equal(packageJson.exports['./orders'].import, './src/pages/OrdersPage.tsx');
  const spec = JSON.parse(await readSource('../specs/component.spec.json'));
  for (const entrypoint of ['./orders', './subscription', './open-platform']) {
    assert.ok(spec.contracts.publicExports.includes(entrypoint), `component.spec missing ${entrypoint}`);
  }
  assert.deepEqual(spec.contracts.sdkClients, []);
  const entries = await readdir(new URL('../tests/', import.meta.url));
  assert.ok(entries.includes('enterpriseAdminIamCommerceService.test.mjs'));
  assert.ok(fileURLToPath(sourceRoot).endsWith('src\\') || fileURLToPath(sourceRoot).endsWith('src/'));
});
