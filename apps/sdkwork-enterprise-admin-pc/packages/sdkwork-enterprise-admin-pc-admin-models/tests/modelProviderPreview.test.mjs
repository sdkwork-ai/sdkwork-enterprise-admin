import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildModelProviderPreview,
  ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS,
} from '../src/services/modelProviderPreview.ts';

function supplier(overrides = {}) {
  return {
    id: 'sup-1',
    supplierCode: 'openai-official',
    supplierName: 'OpenAI Official',
    displayName: 'OpenAI',
    supplierType: 'official',
    adapterCode: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultVendorCode: 'openai',
    supportedVendorCodes: ['openai'],
    description: '',
    regionCode: null,
    websiteUrl: null,
    docsUrl: null,
    environment: 1,
    sortOrder: 0,
    status: 'active',
    healthStatus: 1,
    balanceAmount: null,
    balanceCurrency: null,
    protocols: [],
    modelWhitelist: [],
    modelBlacklist: [],
    version: '1',
    ...overrides,
  };
}

function account(overrides = {}) {
  return {
    id: 'acc-1',
    accountCode: 'openai-main',
    accountName: 'OpenAI Main',
    supplierCode: 'openai-official',
    supplierId: 'sup-1',
    authMethodCode: 'api_key',
    accountType: 'api_key',
    contractCostMultiplier: '1',
    defaultBaseUrl: null,
    quotaLimit: null,
    quotaUsed: null,
    rpmLimit: null,
    mockEnabled: false,
    billingEnabled: true,
    organizationId: '42',
    timeoutMs: null,
    regionCode: null,
    status: 'active',
    healthStatus: 1,
    version: '1',
    groupIds: [],
    memberships: [],
    ...overrides,
  };
}

function membership(overrides = {}) {
  return {
    id: 'mem-1',
    accountGroupId: 'grp-1',
    enabled: true,
    priority: 0,
    routingWeight: 1,
    status: 1,
    supportedModels: [],
    ...overrides,
  };
}

function group(overrides = {}) {
  return {
    id: 'grp-1',
    groupCode: 'flagship-chat',
    groupName: 'Flagship Chat',
    status: 'active',
    supportedModels: [],
    ...overrides,
  };
}

function preview(overrides = {}) {
  return buildModelProviderPreview({
    strategy: 'per_upstream',
    suppliers: [],
    accounts: [],
    groups: [],
    catalog: [],
    poolId: '42',
    poolName: 'Organization model pool',
    ...overrides,
  });
}

test('supplier allow-list wins over group declarations and merges duplicate vendor entries', () => {
  const providers = preview({
    suppliers: [supplier({
      modelWhitelist: [
        { vendorCode: 'OpenAI', models: ['gpt-4o', ' gpt-4o-mini '] },
        { vendorCode: 'openai', models: ['gpt-4o', 'o3'] },
      ],
    })],
    accounts: [account({ memberships: [membership()] })],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: ['ignored-group-model'] }] })],
    catalog: [{ vendorCode: 'openai', model: 'catalog-model', displayName: 'Catalog Model' }],
  });
  assert.equal(providers.length, 1);
  assert.deepEqual(providers[0].models, [
    { id: 'openai/gpt-4o', name: 'gpt-4o' },
    { id: 'openai/gpt-4o-mini', name: 'gpt-4o-mini' },
    { id: 'openai/o3', name: 'o3' },
  ]);
});

test('empty allow-list falls back to enabled membership declarations, then to the group declaration', () => {
  const providers = preview({
    suppliers: [supplier()],
    accounts: [account({
      memberships: [
        membership({ id: 'mem-disabled', enabled: false }),
        membership({ id: 'mem-inactive-group', accountGroupId: 'grp-inactive' }),
        membership({ id: 'mem-enabled', accountGroupId: 'grp-1' }),
        membership({
          id: 'mem-override',
          accountGroupId: 'grp-2',
          supportedModels: [{ vendorCode: 'openai', models: ['member-model'] }],
        }),
      ],
    })],
    groups: [
      group({ id: 'grp-1', supportedModels: [{ vendorCode: 'openai', models: ['group-model'] }] }),
      group({
        id: 'grp-2',
        status: 'active',
        supportedModels: [{ vendorCode: 'openai', models: ['ignored-group-model'] }],
      }),
      group({ id: 'grp-inactive', status: 'inactive', supportedModels: [{ vendorCode: 'openai', models: ['inactive-group-model'] }] }),
    ],
  });
  assert.deepEqual(providers[0].models, [
    { id: 'openai/group-model', name: 'group-model' },
    { id: 'openai/member-model', name: 'member-model' },
  ]);
});

test('empty allow-list and no group declaration fall back to the vendor catalog, then the deny-list applies', () => {
  const providers = preview({
    suppliers: [supplier({
      defaultVendorCode: 'openai',
      supportedVendorCodes: ['openai', 'anthropic'],
      modelBlacklist: [
        { vendorCode: 'openai', models: ['gpt-4o'] },
        { vendorCode: 'anthropic', models: [] },
      ],
    })],
    accounts: [account()],
    catalog: [
      { vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' },
      { vendorCode: 'openai', model: 'o3', displayName: 'o3' },
      { vendorCode: 'openai', model: 'vendor/model-x', displayName: 'Model X' },
      { vendorCode: 'anthropic', model: 'claude-3-5-sonnet', displayName: 'Claude 3.5 Sonnet' },
    ],
  });
  assert.deepEqual(providers[0].models, [
    { id: 'openai/o3', name: 'o3' },
    { id: 'vendor/model-x', name: 'Model X' },
  ]);
});

test('inactive suppliers and suppliers without an enabled account are not projected', () => {
  const providers = preview({
    suppliers: [
      supplier({ id: 'sup-inactive', supplierCode: 'inactive', status: 'inactive' }),
      supplier({ id: 'sup-no-account', supplierCode: 'no-account' }),
      supplier({ id: 'sup-active', supplierCode: 'active' }),
    ],
    accounts: [
      account({ id: 'acc-inactive-supplier', supplierId: 'sup-inactive' }),
      account({ id: 'acc-disabled', supplierId: 'sup-no-account', status: 'inactive' }),
      account({ id: 'acc-active', supplierId: 'sup-active' }),
    ],
  });
  assert.deepEqual(providers.map((provider) => provider.id), ['active']);
});

test('organization pool merges provider models under the organization id while per-upstream keeps separate providers', () => {
  const input = {
    suppliers: [
      supplier({ id: 'sup-1', supplierCode: 'openai-official', displayName: 'OpenAI', sortOrder: 1, modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }] }),
      supplier({ id: 'sup-2', supplierCode: 'anthropic-official', displayName: 'Anthropic', defaultVendorCode: 'anthropic', supportedVendorCodes: ['anthropic'], sortOrder: 0, modelWhitelist: [{ vendorCode: 'anthropic', models: ['claude-3-5-sonnet'] }] }),
      supplier({ id: 'sup-3', supplierCode: '  ', displayName: '', supplierName: 'Blank Code', sortOrder: 2, modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'o3'] }] }),
    ],
    accounts: [
      account({ id: 'acc-1', supplierId: 'sup-1' }),
      account({ id: 'acc-2', supplierId: 'sup-2' }),
      account({ id: 'acc-3', supplierId: 'sup-3' }),
    ],
  };
  const perUpstream = preview({ ...input, strategy: 'per_upstream' });
  assert.deepEqual(perUpstream.map((provider) => ({ id: provider.id, name: provider.name })), [
    { id: 'anthropic-official', name: 'Anthropic' },
    { id: 'openai-official', name: 'OpenAI' },
    { id: 'upstream-sup-3', name: 'Blank Code' },
  ]);
  const pool = preview({ ...input, strategy: 'organization_pool', poolId: 'org-7', poolName: 'Organization model pool' });
  assert.equal(pool.length, 1);
  assert.equal(pool[0].id, 'org-7');
  assert.equal(pool[0].name, 'Organization model pool');
  assert.deepEqual(pool[0].models.map((model) => model.id), [
    'anthropic/claude-3-5-sonnet',
    'openai/gpt-4o',
    'openai/o3',
  ]);
  assert.deepEqual(preview({ ...input, suppliers: [], strategy: 'organization_pool' }), []);
});

test('each provider is capped at the server model limit', () => {
  const models = Array.from({ length: ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS + 5 }, (_, index) => `model-${String(index).padStart(4, '0')}`);
  const providers = preview({
    suppliers: [supplier({ modelWhitelist: [{ vendorCode: 'openai', models }] })],
    accounts: [account()],
  });
  assert.equal(providers[0].models.length, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS);
});
