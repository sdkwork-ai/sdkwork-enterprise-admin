import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminModelGroupsService,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
} from '../src/services/enterpriseAdminModelGroupsService.ts';

const pageInfo = {
  mode: 'offset',
  page: 1,
  pageSize: 20,
  totalItems: '1',
  totalPages: 1,
  hasMore: false,
};

const supplierItem = {
  id: 'sup-1',
  supplierCode: 'openai-official',
  supplierName: 'OpenAI Official',
  displayName: 'OpenAI',
  supplierType: 'official',
  adapterCode: 'openai',
  defaultBaseUrl: 'https://api.openai.com/v1',
  defaultVendorCode: 'openai',
  supportedVendorCodes: ['openai'],
  description: 'Official OpenAI access',
  regionCode: 'us',
  websiteUrl: 'https://openai.com',
  docsUrl: null,
  environment: 1,
  sortOrder: 3,
  status: 1,
  healthStatus: 1,
  balanceAmount: '120.50',
  balanceCurrency: 'USD',
  protocols: [
    { protocolCode: 'openai_chat_completions', baseUrl: 'https://api.openai.com/v1' },
    { protocolCode: 'unknown_protocol', baseUrl: 'https://example.invalid' },
  ],
  modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
  modelBlacklist: [],
  version: '7',
};

const groupItem = {
  id: 'grp-1',
  groupCode: 'flagship-chat',
  groupName: 'Flagship Chat',
  groupType: 'llm',
  modalities: ['text', 'bogus-modality'],
  supportedVendors: ['openai', 'anthropic'],
  supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
  modelWhitelist: [],
  modelBlacklist: [{ vendorCode: 'bad-vendor', models: [] }],
  routingStrategy: 'weighted',
  fallbackMode: 'same_supplier',
  priority: 5,
  memberCount: 4,
  saleMultiplier: '1.20',
  tags: ['official', 'stable'],
  status: 1,
  isDefault: true,
  description: 'Flagship group',
  version: '11',
};

const accountItem = {
  id: 'acc-1',
  accountCode: 'openai-main',
  accountName: 'OpenAI Main',
  supplierCode: 'openai-official',
  supplierId: 'sup-1',
  authMethodCode: 'api_key',
  regionCode: 'us',
  mockEnabled: false,
  hasActiveCredential: true,
  testPassed: true,
  lastTestedAt: '2026-12-30T01:00:00.000Z',
  billingEnabled: true,
  organizationId: '42',
  status: 1,
  healthStatus: 1,
  version: '3',
  groupIds: ['grp-1', 'grp-2'],
  memberships: [
    {
      id: 'mem-1',
      accountGroupId: 'grp-1',
      enabled: true,
      priority: 2,
      routingWeight: 80,
      status: 1,
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    },
    {
      id: 'mem-2',
      accountGroupId: 'grp-2',
      enabled: false,
      priority: 20,
      routingWeight: 100,
      status: 1,
      supportedModels: [],
    },
  ],
};

const memberItem = {
  id: 'mem-1',
  accountId: 'acc-1',
  accountCode: 'openai-main',
  accountName: 'OpenAI Main',
  enabled: true,
  priority: 2,
  routingWeight: 80,
  status: 1,
  supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
};

function createApis() {
  const calls = [];
  const apis = {
    suppliers: {
      async list(params) {
        calls.push(['suppliers.list', params]);
        return { items: [supplierItem], pageInfo };
      },
      async create(body, params) {
        calls.push(['suppliers.create', body, params]);
        return { ...supplierItem, ...body, version: '8' };
      },
      async retrieve(id) {
        calls.push(['suppliers.retrieve', id]);
        return { ...supplierItem, id, supplierType: 'relay', defaultVendorCode: null, version: '9' };
      },
      async initialize() {
        calls.push(['suppliers.initialize']);
        return { total: 47, created: 31, updated: 2, skipped: 14 };
      },
      async update(id, body, params) {
        calls.push(['suppliers.update', id, body, params]);
        return { ...supplierItem, ...body, id };
      },
      async delete(id, params) {
        calls.push(['suppliers.delete', id, params]);
        return undefined;
      },
    },
    accountGroups: {
      async list(params) {
        calls.push(['accountGroups.list', params]);
        return { items: [groupItem], pageInfo };
      },
      async create(body, params) {
        calls.push(['accountGroups.create', body, params]);
        return { ...groupItem, ...body, id: 'grp-2', version: '1' };
      },
      async update(id, body, params) {
        calls.push(['accountGroups.update', id, body, params]);
        return { ...groupItem, ...body, id };
      },
      async delete(id, params) {
        calls.push(['accountGroups.delete', id, params]);
        return undefined;
      },
      async initializationPreview(body) {
        calls.push(['accountGroups.initializationPreview', body]);
        return { vendors: ['openai'], models: [{ vendorCode: 'openai', models: ['gpt-4o'] }] };
      },
      async initializeOfficial(body) {
        calls.push(['accountGroups.initializeOfficial', body]);
        return {
          dryRun: body?.dryRun === true,
          locale: body?.locale ?? 'en-US',
          planned: [{ groupCode: 'official.openai.llm.1x', groupName: 'OpenAI Official LLM 1.0x Group', vendorCode: 'openai', vendorName: 'OpenAI', groupType: 'llm' }],
          skipped: [],
          created: body?.dryRun === true ? [] : [{ groupCode: 'official.openai.llm.1x', groupName: 'OpenAI Official LLM 1.0x Group', vendorCode: 'openai', vendorName: 'OpenAI', groupType: 'llm' }],
          createdCount: body?.dryRun === true ? 0 : 1,
        };
      },
    },
    accounts: {
      async list(params) {
        calls.push(['accounts.list', params]);
        return { items: [accountItem], pageInfo };
      },
      async create(body, params) {
        calls.push(['accounts.create', body, params]);
        return { ...accountItem, ...body, memberships: accountItem.memberships, id: 'acc-2', accountCode: body.accountCode ?? 'generated-account', version: '1' };
      },
      async update(id, body, params) {
        calls.push(['accounts.update', id, body, params]);
        return { ...accountItem, ...body, memberships: accountItem.memberships, id };
      },
      async delete(id, params) {
        calls.push(['accounts.delete', id, params]);
        return undefined;
      },
      async discoverModels(body) {
        calls.push(['accounts.discoverModels', body]);
        return {
          supplierId: body.supplierId,
          supplierCode: 'openai-official',
          accountId: body.accountId ?? null,
          authMethodCode: body.authMethodCode,
          baseUrl: body.baseUrl,
          models: [' gpt-4o ', 'gpt-4o', 'gpt-4o-mini'],
          statusCode: 200,
          latencyMs: '42',
          discoveredAt: '2026-12-24T00:00:00Z',
        };
      },
      async verify(accountId, body, params) {
        calls.push(['accounts.verify', accountId, body, params]);
        return {
          id: 'verify-1',
          accountId,
          supplierCode: 'openai-official',
          endpointId: 'ep-1',
          credentialId: 'cred-1',
          success: true,
          statusCode: 200,
          latencyMs: '42',
          message: 'OK',
          verifiedAt: '2026-12-28T00:00:00Z',
        };
      },
      async initializeDefaults(body) {
        calls.push(['accounts.initializeDefaults', body]);
        return {
          locale: body?.locale ?? 'en-US',
          suppliersTotal: 47,
          suppliersCreated: 31,
          suppliersUpdated: 2,
          suppliersSkipped: 14,
          groupsCreated: 8,
          groupsSkipped: 1,
          accountsCreated: 6,
          accountsSkipped: 2,
          items: [
            {
              vendorCode: 'openai',
              vendorName: 'OpenAI',
              supplierCode: 'openai',
              supplierType: 'official',
              accountCode: 'openai-default',
              accountName: 'OpenAI Default',
              groupCodes: ['official.openai.llm.1x'],
              status: 'created',
            },
            {
              vendorCode: 'sdkwork-global',
              vendorName: 'SDKWork Relay (Global)',
              supplierCode: 'sdkwork-global',
              supplierType: 'relay',
              accountCode: 'sdkwork-global-default',
              accountName: 'SDKWork Relay (Global) Default',
              groupCodes: ['relay.sdkwork.llm.1x', 'relay.sdkwork.audio.1x'],
              status: 'skipped',
            },
          ],
        };
      },
    },
    accountCredentials: {
      async list(accountId, params, requestOptions) {
        calls.push(['accountCredentials.list', accountId, params, requestOptions]);
        return {
          items: [
            {
              id: 'cred-1',
              credentialName: 'primary',
              authMethodCode: 'api_key',
              credentialVersion: '1',
              maskedLabel: 'sk-***',
              priority: 100,
              isActive: true,
              status: 1,
              expiresAt: null,
              lastRotatedAt: null,
              lastVerifiedAt: null,
              lastUsedAt: null,
            },
          ],
        };
      },
      async create(accountId, body, params) {
        calls.push(['accountCredentials.create', accountId, body, params]);
        return {
          id: 'cred-1',
          credentialName: body.credentialName,
          authMethodCode: 'api_key',
          credentialVersion: '1',
          maskedLabel: 'sk-***',
          priority: body.priority ?? 100,
          isActive: true,
          status: 1,
          expiresAt: body.expiresAt ?? null,
          lastRotatedAt: null,
          lastVerifiedAt: null,
          lastUsedAt: null,
        };
      },
      async delete(accountId, credentialId) {
        calls.push(['accountCredentials.delete', accountId, credentialId]);
        return undefined;
      },
      async reactivate(accountId, credentialId, body, params) {
        calls.push(['accountCredentials.reactivate', accountId, credentialId, body, params]);
        return {
          id: 'cred-2',
          credentialName: body.credentialName,
          authMethodCode: 'api_key',
          credentialVersion: '1',
          maskedLabel: 'sk-***',
          priority: body.priority ?? 100,
          isActive: true,
          status: 1,
          expiresAt: null,
          lastRotatedAt: null,
          lastVerifiedAt: null,
          lastUsedAt: null,
        };
      },
    },
    accountResources: {
      async list(accountId, requestOptions) {
        calls.push(['accountResources.list', accountId, requestOptions]);
        return {
          items: [
            { id: 'ent-1', resourceCode: 'vendor.openai', resourceGroupCode: '', grantType: 'allow', priority: 10, status: 1 },
          ],
        };
      },
      async update(accountId, body, params) {
        calls.push(['accountResources.update', accountId, body, params]);
        return {
          id: accountId,
          items: body.items.map((item, index) => ({
            id: `ent-${index + 1}`,
            resourceCode: item.resourceCode ?? '',
            resourceGroupCode: item.resourceGroupCode ?? '',
            grantType: item.grantType ?? 'allow',
            priority: item.priority ?? 100,
            status: item.status ?? 1,
          })),
        };
      },
    },
    supplierAuthMethods: {
      async list(supplierId) {
        calls.push(['supplierAuthMethods.list', supplierId]);
        return { items: [{ id: 'auth-1', authMethodCode: 'api_key', authMethodName: 'API Key', authType: 'api_key', status: 1 }] };
      },
      async update(supplierId, body, params) {
        calls.push(['supplierAuthMethods.update', supplierId, body, params]);
        return { id: supplierId, items: body.items };
      },
    },
    supplierEndpoints: {
      async update(supplierId, body, params) {
        calls.push(['supplierEndpoints.update', supplierId, body, params]);
        return { id: supplierId, items: body.items };
      },
    },
    members: {
      async list(groupId) {
        calls.push(['members.list', groupId]);
        return { items: [memberItem], pageInfo };
      },
      async update(groupId, body, params) {
        calls.push(['members.update', groupId, body, params]);
        return { id: groupId, items: [memberItem] };
      },
    },
    prices: {
      async list(groupId) {
        calls.push(['prices.list', groupId]);
        return { items: [{ id: 'price-1', resourceType: 'model', catalogKey: 'openai/gpt-4o', operationCode: '', meterCode: 'input_tokens', regionCode: 'global', providerCode: '', priceMode: 'multiplier', multiplier: '1.5', markupAmount: '0', unitPriceOverride: null, currencyCode: 'USD', effectiveFrom: '2026-01-01T00:00:00Z', effectiveTo: null }] };
      },
      async update(groupId, body, params) {
        calls.push(['prices.update', groupId, body, params]);
        return { items: [] };
      },
    },
    groupTags: {
      async list(params) {
        calls.push(['groupTags.list', params]);
        return { items: [{ tagCode: 'stable', labelI18n: '{"zh-CN":"稳定","en-US":"Stable"}', colorToken: 'emerald', status: 1, system: true }] };
      },
    },
    officialRates: {
      async list(params) {
        calls.push(['officialRates.list', params]);
        return { items: [{ catalogKey: 'openai/gpt-4o', vendorCode: 'openai', meterCode: 'input_tokens', currencyCode: 'USD', unitPrice: '1' }] };
      },
    },
    resourceCatalog: {
      async retrieve(requestOptions) {
        calls.push(requestOptions === undefined ? ['resourceCatalog.retrieve'] : ['resourceCatalog.retrieve', requestOptions]);
        return {
          resources: [
            { resourceType: 'vendor', vendorCode: 'openai', displayName: 'OpenAI', resourceCode: 'vendor.openai' },
            { resourceType: 'model', vendorCode: 'anthropic', displayName: 'Claude', resourceCode: 'model.claude' },
          ],
          resourceGroups: [
            { groupCode: 'group.openai', groupName: 'OpenAI Group', groupType: 'vendor', vendorCodes: ['openai'] },
          ],
        };
      },
    },
    supplierRecharge: {
      async retrieve(supplierId) {
        calls.push(['supplierRecharge.retrieve', supplierId]);
        return { id: supplierId, supplierId, supplierType: 'relay', pointsUnit: 'TOKEN_BANK' };
      },
      orders: {
        async create(supplierId, body, params) {
          calls.push(['supplierRecharge.orders.create', supplierId, body, params]);
          return { orderId: 'RC0001', orderNo: 'RC0001', status: 'pending' };
        },
        async retrieve(supplierId, orderId) {
          calls.push(['supplierRecharge.orders.retrieve', supplierId, orderId]);
          return { orderId, orderNo: orderId, status: 'paid' };
        },
      },
      coupons: {
        async redeem(supplierId, body, params) {
          calls.push(['supplierRecharge.coupons.redeem', supplierId, body, params]);
          return { orderId: 'order-coupon', orderNo: 'CP0001', status: 'fulfilled', replayed: false, benefit: { kind: 'points_credit', grantPoints: '500' } };
        },
      },
      subscriptions: {
        plans: {
          async retrieve(supplierId) {
            calls.push(['supplierRecharge.subscriptions.plans.retrieve', supplierId]);
            return { items: [{ packageId: '101', name: 'Relay Pro Monthly' }] };
          },
        },
        orders: {
          async create(supplierId, body, params) {
            calls.push(['supplierRecharge.subscriptions.orders.create', supplierId, body, params]);
            return { orderId: 'MB0001', orderNo: 'MB0001', status: 'pending' };
          },
          async retrieve(supplierId, orderId) {
            calls.push(['supplierRecharge.subscriptions.orders.retrieve', supplierId, orderId]);
            return { orderId, orderNo: orderId, status: 'paid' };
          },
        },
      },
    },
  };
  return { apis, calls };
}

test('listSuppliers forwards pagination/search and maps official suppliers', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const result = await service.listSuppliers({ page: 1, pageSize: 20, keyword: '  openai  ' });

  assert.deepEqual(calls, [['suppliers.list', { page: 1, pageSize: 20, q: 'openai' }]]);
  const [supplier] = result.items;
  assert.equal(supplier.supplierType, 'official');
  assert.deepEqual(supplier.supportedVendorCodes, ['openai']);
  assert.equal(supplier.status, 'active');
  assert.equal(supplier.version, '7');
  // Unknown protocol codes are dropped instead of fabricated into the port.
  assert.deepEqual(supplier.protocols, [
    { protocolCode: 'openai_chat_completions', baseUrl: 'https://api.openai.com/v1' },
  ]);
  assert.deepEqual(supplier.modelWhitelist, [{ vendorCode: 'openai', models: ['gpt-4o'] }]);
});

test('listSuppliers forwards supplier type and vendor filters', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.listSuppliers({ page: 2, pageSize: 50, supplierType: 'relay', vendorCode: ' openai ' });

  assert.deepEqual(calls, [['suppliers.list', {
    page: 2,
    pageSize: 50,
    supplierType: 'relay',
    vendorCode: 'openai',
  }]]);
});

test('initializeSuppliers calls the idempotent bootstrap operation and validates counts', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const result = await service.initializeSuppliers();

  assert.deepEqual(calls, [['suppliers.initialize']]);
  assert.deepEqual(result, { total: 47, created: 31, updated: 2, skipped: 14 });
});

test('createSupplier sends an idempotency key and a typed relay command', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const created = await service.createSupplier({
    supplierName: 'Relay One',
    supplierType: 'relay',
    adapterCode: 'openai-compatible',
    protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://relay.example/v1' }],
    defaultVendorCode: 'openai',
    supportedVendorCodes: [' OpenAI ', 'anthropic', 'openai'],
  });

  assert.equal(calls.length, 1);
  const [name, body, params] = calls[0];
  assert.equal(name, 'suppliers.create');
  assert.match(String(params.idempotencyKey), /^create-upstream-supplier-/u);
  assert.equal(body.supplierType, 'relay');
  assert.equal(body.defaultVendorCode, 'openai');
  // Relay declarations normalize (trimmed, lowercased, deduplicated).
  assert.deepEqual(body.supportedVendorCodes, ['openai', 'anthropic']);
  assert.equal(created.supplierName, 'Relay One');
});

test('createSupplier derives the official supported vendors and rejects mismatches', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.createSupplier({
    supplierName: 'OpenAI Official',
    supplierType: 'official',
    adapterCode: 'openai',
    protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://api.openai.com/v1' }],
    defaultVendorCode: 'openai',
  });
  assert.deepEqual(calls[0][1].supportedVendorCodes, ['openai']);
  calls.length = 0;

  await assert.rejects(service.createSupplier({
    supplierName: 'Wrong Official',
    supplierType: 'official',
    adapterCode: 'openai',
    protocols: [{ protocolCode: 'anthropic_messages', baseUrl: 'https://api.anthropic.com' }],
    defaultVendorCode: 'openai',
    supportedVendorCodes: ['anthropic'],
  }), EnterpriseAdminModelGroupsValidationError);
  assert.deepEqual(calls, []);
});

test('createSupplier rejects missing names, adapters, and protocols before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await assert.rejects(service.createSupplier({
    supplierType: 'official',
    adapterCode: 'openai',
    protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://api.example/v1' }],
  }), EnterpriseAdminModelGroupsValidationError);
  await assert.rejects(service.createSupplier({
    supplierName: 'No Protocol',
    supplierType: 'relay',
    adapterCode: 'openai',
    protocols: [],
  }), EnterpriseAdminModelGroupsValidationError);
  // Official suppliers must name their vendor (mirrors the backend rule).
  await assert.rejects(service.createSupplier({
    supplierName: 'Orphan Official',
    supplierType: 'official',
    adapterCode: 'openai',
    protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://api.example/v1' }],
  }), EnterpriseAdminModelGroupsValidationError);
  assert.deepEqual(calls, []);
});

test('updateSupplier and deleteSupplier send If-Match with the loaded version', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.updateSupplier('sup-1', '7', { supplierName: 'Renamed', status: 'inactive' });
  await service.deleteSupplier('sup-1', '7');
  await assert.rejects(service.updateSupplier('sup-1', '7', {}), EnterpriseAdminModelGroupsValidationError);

  assert.deepEqual(calls, [
    ['suppliers.update', 'sup-1', { supplierName: 'Renamed', status: 0 }, { ifMatch: '7' }],
    ['suppliers.delete', 'sup-1', { ifMatch: '7' }],
  ]);
});

test('listAccountGroups maps capability declarations and drops unknown modalities', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const result = await service.listAccountGroups({ page: 1, pageSize: 100 });

  assert.deepEqual(calls, [['accountGroups.list', { page: 1, pageSize: 100 }]]);
  const [group] = result.items;
  assert.equal(group.groupType, 'llm');
  assert.deepEqual(group.modalities, ['text']);
  assert.deepEqual(group.supportedVendors, ['openai', 'anthropic']);
  assert.equal(group.isDefault, true);
  assert.equal(group.version, '11');
  assert.equal(group.memberCount, 4);
});

test('createAccountGroup sends idempotency and normalized capability fields', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.createAccountGroup({
    groupName: 'Image Group',
    groupCode: 'image-group',
    groupType: 'image',
    modalities: ['image'],
    supportedVendors: [' OpenAI ', 'openai', ''],
    supportedModels: [{ vendorCode: 'openai', models: ['gpt-image-1'] }],
    routingStrategy: 'least_cost',
    saleMultiplier: '0.90',
  });

  const [name, body, params] = calls[0];
  assert.equal(name, 'accountGroups.create');
  assert.match(String(params.idempotencyKey), /^create-upstream-account-group-/u);
  assert.deepEqual(body.supportedVendors, ['openai']);
  assert.deepEqual(body.supportedModels, [{ vendorCode: 'openai', models: ['gpt-image-1'] }]);
  assert.equal(body.saleMultiplier, '0.90');
});

test('updateAccountGroup sends If-Match and rejects empty commands', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.updateAccountGroup('grp-1', '11', { groupName: 'Renamed Group', isDefault: true });
  await assert.rejects(service.updateAccountGroup('grp-1', '11', {}), EnterpriseAdminModelGroupsValidationError);
  await assert.rejects(service.updateAccountGroup('grp-1', '11', { saleMultiplier: 'not-a-number' }), EnterpriseAdminModelGroupsValidationError);

  assert.deepEqual(calls, [
    ['accountGroups.update', 'grp-1', { groupName: 'Renamed Group', isDefault: true }, { ifMatch: '11' }],
  ]);
});

test('group editor operations use generated SDK contracts and loaded versions', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const preview = await service.previewGroupModels('llm', [' OpenAI ', 'openai']);
  const prices = await service.listGroupPrices('grp-1');
  await service.replaceGroupPrices('grp-1', '11', [{ resourceType: 'model', catalogKey: 'openai/gpt-4o', meterCode: 'input_tokens', regionCode: 'global', priceMode: 'multiplier', multiplier: '1.5' }]);
  const tags = await service.listGroupTags();
  const rates = await service.listOfficialRates();
  const vendors = await service.listResourceVendors();

  assert.deepEqual(preview, [{ vendorCode: 'openai', models: ['gpt-4o'] }]);
  assert.equal(prices[0].saleMultiplier, undefined);
  assert.equal(prices[0].priceMode, 'multiplier');
  assert.deepEqual(tags[0].labels, { 'zh-CN': '稳定', 'en-US': 'Stable' });
  assert.equal(rates[0].catalogKey, 'openai/gpt-4o');
  assert.deepEqual(vendors, [{ code: 'openai', label: 'OpenAI' }]);
  assert.deepEqual(calls, [
    ['accountGroups.initializationPreview', { groupType: 'llm', vendorCodes: ['openai'] }],
    ['prices.list', 'grp-1'],
    ['prices.update', 'grp-1', { items: [{ resourceType: 'model', catalogKey: 'openai/gpt-4o', meterCode: 'input_tokens', regionCode: 'global', priceMode: 'multiplier', multiplier: '1.5' }] }, { ifMatch: '11' }],
    ['groupTags.list', { includeDisabled: true }],
    ['officialRates.list', { page: 1, pageSize: 200 }],
    ['resourceCatalog.retrieve'],
  ]);
});

test('account list mutations and credential rotation use generated SDK contracts', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const created = await service.createAccount({
    accountName: 'OpenAI Backup',
    accountCode: 'openai-backup',
    supplierId: 'sup-1',
    authMethodCode: 'api_key',
    contractCostMultiplier: '1.2',
    quotaLimit: '100',
    rpmLimit: '60',
    status: 'active',
    mockEnabled: false,
    billingEnabled: false,
    organizationId: '42',
    apiKey: 'secret-token',
    memberships: [
      { groupId: 'grp-1', enabled: true, priority: 100, routingWeight: 100, supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] },
      { groupId: 'grp-2', supportedModels: [] },
    ],
  });
  assert.equal(created.accountName, 'OpenAI Backup');
  assert.equal(created.contractCostMultiplier, '1.2');
  assert.equal(created.mockEnabled, false);
  assert.equal(created.billingEnabled, false);
  assert.equal(created.organizationId, '42');

  await service.updateAccount('acc-1', '3', { contractCostMultiplier: '1.25', apiKey: 'rotated-secret' });
  await service.updateAccount('acc-1', '3', { billingEnabled: true });
  const methods = await service.listSupplierAuthMethods('sup-1');
  await service.deleteAccount('acc-1', '3');

  assert.deepEqual(methods, [{ id: 'auth-1', code: 'api_key', name: 'API Key', type: 'api_key', status: 1 }]);
  assert.equal(calls[0][0], 'accounts.create');
  assert.match(String(calls[0][2].idempotencyKey), /^create-upstream-account-/u);
  assert.equal(calls[0][1].apiKey, 'secret-token');
  assert.equal(calls[0][1].billingEnabled, false);
  assert.equal(calls[0][1].organizationId, '42');
  assert.deepEqual(calls[0][1].memberships, [
    { groupId: 'grp-1', enabled: true, priority: 100, routingWeight: 100, supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] },
    { groupId: 'grp-2', supportedModels: [] },
  ]);
  assert.deepEqual(calls[1], ['accounts.update', 'acc-1', { contractCostMultiplier: '1.25' }, { ifMatch: '3' }]);
  assert.deepEqual(calls[2], ['accountCredentials.create', 'acc-1', { credentialName: 'primary', secret: 'rotated-secret', priority: 100 }, calls[2][3]]);
  assert.match(String(calls[2][3].idempotencyKey), /^create-upstream-account-credential-/u);
  assert.deepEqual(calls[3], ['accounts.update', 'acc-1', { billingEnabled: true }, { ifMatch: '3' }]);
  assert.deepEqual(calls.slice(4), [
    ['supplierAuthMethods.list', 'sup-1'],
    ['accounts.delete', 'acc-1', { ifMatch: '3' }],
  ]);
});

test('account verification, credentials, resources and catalog use generated SDK contracts', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const verification = await service.verifyAccount('acc-1');
  assert.equal(verification.success, true);
  assert.equal(verification.statusCode, 200);
  assert.equal(verification.latencyMs, '42');

  const credentials = await service.listAccountCredentials('acc-1');
  assert.equal(credentials[0].credentialName, 'primary');
  assert.equal(credentials[0].maskedLabel, 'sk-***');

  const created = await service.createAccountCredential('acc-1', {
    credentialName: 'backup',
    secret: 'sk-new',
    priority: 10,
    expiresAt: '2027-01-01T00:00:00.000Z',
  });
  assert.equal(created.credentialName, 'backup');
  await service.deleteAccountCredential('acc-1', 'cred-1');
  const reactivated = await service.reactivateAccountCredential('acc-1', 'cred-1', {
    credentialName: 'Reactivated',
    priority: 20,
  });
  assert.equal(reactivated.credentialName, 'Reactivated');

  const resources = await service.listAccountResources('acc-1');
  assert.equal(resources[0].resourceCode, 'vendor.openai');
  const updated = await service.replaceAccountResources('acc-1', '3', [
    { resourceCode: 'vendor.openai', grantType: 'allow', priority: 10, status: 1 },
  ]);
  assert.equal(updated[0].resourceCode, 'vendor.openai');

  const catalog = await service.getResourceCatalog();
  assert.equal(catalog.resources.length, 2);
  assert.equal(catalog.resourceGroups[0].groupCode, 'group.openai');

  assert.deepEqual(calls[0], ['accounts.verify', 'acc-1', {}, undefined]);
  assert.deepEqual(calls[1], ['accountCredentials.list', 'acc-1', { page: 1, pageSize: 200 }, undefined]);
  assert.match(String(calls[2][3].idempotencyKey), /^create-upstream-account-credential-/u);
  assert.ok(calls.some((call) => call[0] === 'accountCredentials.delete' && call[1] === 'acc-1' && call[2] === 'cred-1'));
  const reactivateCall = calls.find((call) => call[0] === 'accountCredentials.reactivate');
  assert.ok(reactivateCall !== undefined);
  assert.match(String(reactivateCall[4].idempotencyKey), /^reactivate-upstream-account-credential-/u);
  assert.ok(calls.some((call) => call[0] === 'accountResources.update' && call[1] === 'acc-1' && call[3]?.ifMatch === '3'));

  const before = calls.length;
  await assert.rejects(
    service.createAccountCredential('acc-1', { credentialName: 'missing-secret', secret: '   ' }),
    EnterpriseAdminModelGroupsValidationError,
  );
  assert.equal(calls.length, before);
});

test('official group initialization previews and applies through the backend contract', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const preview = await service.previewOfficialGroups('en-US');
  assert.equal(preview.dryRun, true);
  assert.equal(preview.planned[0].groupCode, 'official.openai.llm.1x');
  assert.equal(preview.createdCount, 0);

  const applied = await service.initializeOfficialGroups('en-US');
  assert.equal(applied.dryRun, false);
  assert.equal(applied.createdCount, 1);
  assert.deepEqual(applied.created.map((item) => item.groupCode), ['official.openai.llm.1x']);
  assert.deepEqual(calls, [
    ['accountGroups.initializeOfficial', { dryRun: true, locale: 'en-US' }],
    ['accountGroups.initializeOfficial', { dryRun: false, locale: 'en-US' }],
  ]);
});

test('listAccounts and listMembers map pool candidates and members', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const accounts = await service.listAccounts({ page: 1, pageSize: 100, keyword: 'openai' });
  const members = await service.listMembers('grp-1');

  assert.equal(accounts.items[0].supplierCode, 'openai-official');
  assert.equal(accounts.items[0].organizationId, '42');
  assert.equal(accounts.items[0].billingEnabled, false);
  assert.equal(accounts.items[0].hasActiveCredential, true);
  assert.equal(accounts.items[0].testPassed, true);
  assert.equal(accounts.items[0].lastTestedAt, '2026-12-30T01:00:00.000Z');
  assert.deepEqual(accounts.items[0].groupIds, ['grp-1', 'grp-2']);
  assert.deepEqual(accounts.items[0].memberships, [
    {
      id: 'mem-1',
      accountGroupId: 'grp-1',
      enabled: true,
      priority: 2,
      routingWeight: 80,
      status: 1,
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    },
    {
      id: 'mem-2',
      accountGroupId: 'grp-2',
      enabled: false,
      priority: 20,
      routingWeight: 100,
      status: 1,
      supportedModels: [],
    },
  ]);
  assert.equal(members[0].accountId, 'acc-1');
  assert.equal(members[0].routingWeight, 80);
  assert.deepEqual(members[0].supportedModels, [{ vendorCode: 'openai', models: ['gpt-4o'] }]);
  assert.deepEqual(calls, [
    ['accounts.list', { page: 1, pageSize: 100, q: 'openai' }],
    ['members.list', 'grp-1'],
  ]);
});

test('listAccounts preserves the backend active credential and account test fields', async () => {
  const { apis } = createApis();
  apis.accounts.list = async () => ({
    items: [
      { ...accountItem, hasActiveCredential: false, testPassed: false, lastTestedAt: null },
      { ...accountItem, id: 'acc-2', hasActiveCredential: true, testPassed: true, lastTestedAt: '2026-12-30T02:00:00.000Z' },
      { ...accountItem, id: 'acc-legacy', healthStatus: 2, testPassed: undefined, lastTestedAt: undefined },
    ],
    pageInfo,
  });
  const service = createEnterpriseAdminModelGroupsService(apis);
  const accounts = await service.listAccounts({ page: 1, pageSize: 20 });
  assert.equal(accounts.items[0].hasActiveCredential, false);
  assert.equal(accounts.items[0].testPassed, false);
  assert.equal(accounts.items[0].lastTestedAt, null);
  assert.equal(accounts.items[1].testPassed, true);
  assert.equal(accounts.items[1].lastTestedAt, '2026-12-30T02:00:00.000Z');
  assert.equal(accounts.items[2].testPassed, false);
  assert.equal(accounts.items[2].lastTestedAt, null);
});

test('listAccounts derives groupIds from embedded memberships and rejects malformed memberships', async () => {
  const accountWithoutGroupIds = { ...accountItem };
  delete accountWithoutGroupIds.groupIds;
  accountWithoutGroupIds.memberships = accountItem.memberships.slice(0, 1);
  const { apis } = createApis();
  apis.accounts.list = async () => ({ items: [accountWithoutGroupIds], pageInfo });
  const service = createEnterpriseAdminModelGroupsService(apis);
  const accounts = await service.listAccounts({ page: 1, pageSize: 20 });
  assert.deepEqual(accounts.items[0].groupIds, ['grp-1']);

  apis.accounts.list = async () => ({ items: [{ ...accountItem, memberships: [{ id: 'mem-1' }] }], pageInfo });
  await assert.rejects(
    service.listAccounts({ page: 1, pageSize: 20 }),
    EnterpriseAdminModelGroupsValidationError,
  );
});

test('updateAccount sends a complete membership replacement with If-Match', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.updateAccount('acc-1', '3', {
    memberships: [
      { groupId: 'grp-2', enabled: false, priority: 20, routingWeight: 250, supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] },
      { groupId: 'grp-1' },
    ],
  });

  assert.deepEqual(calls, [
    ['accounts.update', 'acc-1', {
      memberships: [
        { groupId: 'grp-2', enabled: false, priority: 20, routingWeight: 250, supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] },
        { groupId: 'grp-1' },
      ],
    }, { ifMatch: '3' }],
  ]);
});

test('replaceMembers sends the full pool with If-Match and validates numbers', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const members = await service.replaceMembers('grp-1', '11', [
    { accountId: 'acc-1', enabled: true, priority: 2, routingWeight: 80 },
    { accountId: 'acc-2', enabled: false },
  ]);

  assert.equal(members[0].accountCode, 'openai-main');
  assert.deepEqual(calls, [
    ['members.update', 'grp-1', {
      items: [
        { accountId: 'acc-1', enabled: true, priority: 2, routingWeight: 80 },
        { accountId: 'acc-2', enabled: false },
      ],
    }, { ifMatch: '11' }],
  ]);

  await assert.rejects(
    service.replaceMembers('grp-1', '11', [{ accountId: 'acc-1', priority: -1 }]),
    EnterpriseAdminModelGroupsValidationError,
  );
  assert.equal(calls.length, 1);
});

test('replaceMembers carries per-membership supported models', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.replaceMembers('grp-1', '11', [
    {
      accountId: 'acc-1',
      enabled: true,
      priority: 2,
      routingWeight: 80,
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'o3'] }],
    },
  ]);

  assert.deepEqual(calls, [
    ['members.update', 'grp-1', {
      items: [{
        accountId: 'acc-1',
        enabled: true,
        priority: 2,
        routingWeight: 80,
        supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'o3'] }],
      }],
    }, { ifMatch: '11' }],
  ]);
});

test('maps upstream failures into typed service error codes', async () => {
  const cases = [
    [Object.assign(new Error('denied'), { code: 'FORBIDDEN' }), 'PERMISSION_DENIED'],
    [Object.assign(new Error('stale'), { httpStatus: 412 }), 'VALIDATION_FAILED'],
    [Object.assign(new Error('conflict'), { httpStatus: 409 }), 'CONFLICT'],
    [Object.assign(new Error('missing'), { httpStatus: 404 }), 'NOT_FOUND'],
    [Object.assign(new Error('upstream'), { httpStatus: 502 }), 'UPSTREAM_FAILED'],
    [new Error('unexpected upstream failure'), 'SERVER_FAILED'],
  ];
  for (const [reason, expected] of cases) {
    const { apis } = createApis();
    apis.suppliers.list = async () => { throw reason; };
    const service = createEnterpriseAdminModelGroupsService(apis);
    await assert.rejects(service.listSuppliers({ page: 1, pageSize: 20 }), (error) => {
      assert.ok(error instanceof EnterpriseAdminModelGroupsServiceError);
      assert.equal(error.code, expected);
      return true;
    });
  }
});

test('initializeDefaultAccounts forwards the locale and parses the backend-owned plan result', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const result = await service.initializeDefaultAccounts(' zh-CN ');

  assert.deepEqual(calls, [['accounts.initializeDefaults', { locale: 'zh-CN' }]]);
  assert.equal(result.suppliersCreated, 31);
  assert.equal(result.groupsCreated, 8);
  assert.equal(result.accountsCreated, 6);
  assert.equal(result.accountsSkipped, 2);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].accountCode, 'openai-default');
  assert.deepEqual(result.items[1].groupCodes, ['relay.sdkwork.llm.1x', 'relay.sdkwork.audio.1x']);

  apis.accounts.initializeDefaults = async () => ({ locale: 'zh-CN', items: 'invalid' });
  await assert.rejects(
    service.initializeDefaultAccounts('zh-CN'),
    EnterpriseAdminModelGroupsValidationError,
  );
  apis.accounts.initializeDefaults = async () => ({
    locale: 'en-US',
    suppliersTotal: 1,
    suppliersCreated: 1,
    suppliersUpdated: 0,
    suppliersSkipped: 0,
    groupsCreated: 0,
    groupsSkipped: 0,
    accountsCreated: 0,
    accountsSkipped: 0,
    items: [{
      vendorCode: 'openai',
      vendorName: 'OpenAI',
      supplierCode: 'openai',
      supplierType: 'relay',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupCodes: [],
      status: 'created',
    }],
  });
  const fallbackLocale = await service.initializeDefaultAccounts('   ');
  assert.equal(fallbackLocale.locale, 'en-US');
  apis.accounts.initializeDefaults = async () => ({
    locale: 'en-US',
    suppliersTotal: 1,
    suppliersCreated: 1,
    suppliersUpdated: 0,
    suppliersSkipped: 0,
    groupsCreated: 0,
    groupsSkipped: 0,
    accountsCreated: 0,
    accountsSkipped: 0,
    items: [{
      vendorCode: 'openai',
      vendorName: 'OpenAI',
      supplierCode: 'openai',
      supplierType: 'reseller',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupCodes: [],
      status: 'created',
    }],
  });
  await assert.rejects(
    service.initializeDefaultAccounts('en-US'),
    EnterpriseAdminModelGroupsValidationError,
  );

  apis.accounts.initializeDefaults = async () => ({
    locale: 'en-US',
    suppliersTotal: 1,
    suppliersCreated: 1,
    suppliersUpdated: 0,
    suppliersSkipped: 0,
    groupsCreated: 0,
    groupsSkipped: 0,
    accountsCreated: 0,
    accountsSkipped: 0,
    items: [{
      vendorCode: 'openai',
      vendorName: 'OpenAI',
      supplierCode: 'openai',
      supplierType: 'official',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupCodes: [],
      status: 'failed',
    }],
  });
  await assert.rejects(
    service.initializeDefaultAccounts('en-US'),
    EnterpriseAdminModelGroupsValidationError,
  );

  apis.accounts.initializeDefaults = async () => ({
    locale: 'en-US',
    suppliersTotal: -1,
    suppliersCreated: 1,
    suppliersUpdated: 0,
    suppliersSkipped: 0,
    groupsCreated: 0,
    groupsSkipped: 0,
    accountsCreated: 0,
    accountsSkipped: 0,
    items: [],
  });
  await assert.rejects(
    service.initializeDefaultAccounts('en-US'),
    EnterpriseAdminModelGroupsValidationError,
  );
});

test('discoverModels forwards a draft credential and normalizes discovered model ids', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  const result = await service.discoverModels({
    supplierId: 'sup-1',
    authMethodCode: 'api_key',
    baseUrl: ' https://api.openai.com/v1 ',
    apiKey: ' sk-draft ',
    timeoutMs: 5000,
  });

  assert.deepEqual(calls, [['accounts.discoverModels', {
    supplierId: 'sup-1',
    authMethodCode: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'sk-draft',
    timeoutMs: 5000,
  }]]);
  assert.equal(result.accountId, null);
  assert.equal(result.statusCode, 200);
  assert.equal(result.latencyMs, '42');
  assert.deepEqual(result.models, ['gpt-4o', 'gpt-4o-mini']);
});

test('discoverModels reuses a saved account credential without sending a draft key', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.discoverModels({
    supplierId: 'sup-1',
    accountId: 'acc-1',
    authMethodCode: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
  });

  assert.deepEqual(calls, [['accounts.discoverModels', {
    supplierId: 'sup-1',
    accountId: 'acc-1',
    authMethodCode: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
  }]]);
});

test('discoverModels validates its command before dispatch and maps upstream failures', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await assert.rejects(
    service.discoverModels({
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
    }),
    EnterpriseAdminModelGroupsValidationError,
  );
  await assert.rejects(
    service.discoverModels({
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      baseUrl: '   ',
      apiKey: 'sk-draft',
    }),
    EnterpriseAdminModelGroupsValidationError,
  );
  assert.equal(calls.length, 0);

  apis.accounts.discoverModels = async () => {
    throw Object.assign(new Error('bad gateway'), { httpStatus: 502 });
  };
  await assert.rejects(
    service.discoverModels({
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-draft',
    }),
    (error) => error instanceof EnterpriseAdminModelGroupsServiceError && error.code === 'UPSTREAM_FAILED',
  );
});

test('relay recharge, coupon and subscription methods dispatch through the generated SDK contract', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await service.getRelayRechargeOverview('sup-1');
  await service.createRelayRechargeOrder('sup-1', { packageId: 'pkg-100' });
  await service.getRelayRechargeOrder('sup-1', 'RC0001');
  const coupon = await service.redeemRelayCoupon('sup-1', { couponCode: ' WELCOME ', cityCode: ' 310000 ' });
  await service.listRelaySubscriptionPlans('sup-1');
  await service.createRelaySubscriptionOrder('sup-1', {
    packageId: '101',
    action: 'purchase',
    paymentMethod: 'wechat_pay',
  });
  await service.getRelaySubscriptionOrder('sup-1', 'MB0001');

  assert.equal(costs(calls, 'supplierRecharge.coupons.redeem').body.couponCode, 'WELCOME');
  assert.equal(costs(calls, 'supplierRecharge.coupons.redeem').body.cityCode, '310000');
  assert.match(costs(calls, 'supplierRecharge.coupons.redeem').params.idempotencyKey, /^relay-recharge-coupon-/u);
  assert.match(costs(calls, 'supplierRecharge.orders.create').params.idempotencyKey, /^relay-recharge-order-/u);
  assert.equal(costs(calls, 'supplierRecharge.subscriptions.orders.create').body.packageId, '101');
  assert.equal(costs(calls, 'supplierRecharge.subscriptions.orders.create').body.action, 'purchase');
  assert.match(costs(calls, 'supplierRecharge.subscriptions.orders.create').params.idempotencyKey, /^relay-recharge-subscription-/u);
  assert.equal(coupon.benefit.kind, 'points_credit');
  assert.deepEqual(calls.map((entry) => entry[0]), [
    'supplierRecharge.retrieve',
    'supplierRecharge.orders.create',
    'supplierRecharge.orders.retrieve',
    'supplierRecharge.coupons.redeem',
    'supplierRecharge.subscriptions.plans.retrieve',
    'supplierRecharge.subscriptions.orders.create',
    'supplierRecharge.subscriptions.orders.retrieve',
  ]);
});

test('relay coupon and subscription commands validate before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelGroupsService(apis);

  await assert.rejects(service.redeemRelayCoupon('sup-1', { couponCode: '   ' }), EnterpriseAdminModelGroupsValidationError);
  await assert.rejects(service.createRelaySubscriptionOrder('sup-1', { packageId: '  ' }), EnterpriseAdminModelGroupsValidationError);
  await assert.rejects(service.getRelaySubscriptionOrder('sup-1', ' '), EnterpriseAdminModelGroupsValidationError);
  assert.deepEqual(calls, []);
});

function costs(calls, name) {
  const entry = calls.find((item) => item[0] === name);
  if (entry === undefined) throw new Error(`missing call ${name}`);
  if (name === 'supplierRecharge.coupons.redeem') return { body: entry[2], params: entry[3] };
  if (name === 'supplierRecharge.subscriptions.orders.create') return { body: entry[2], params: entry[3] };
  return { body: entry[2], params: entry[3] };
}
