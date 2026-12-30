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
    modelWhitelist: [],
    modelBlacklist: [],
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

test('an unrestricted valid group uses the supplier allow-list and merges duplicate vendor entries', () => {
  const providers = preview({
    suppliers: [supplier({
      modelWhitelist: [
        { vendorCode: 'OpenAI', models: ['gpt-4o', ' gpt-4o-mini '] },
        { vendorCode: 'openai', models: ['gpt-4o', 'o3'] },
      ],
    })],
    accounts: [account({ memberships: [membership()] })],
    groups: [group()],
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

test('an unrestricted valid group falls back to the declared vendor catalog, then the deny-list applies', () => {
  const providers = preview({
    suppliers: [supplier({
      defaultVendorCode: 'openai',
      supportedVendorCodes: ['openai', 'anthropic'],
      modelBlacklist: [
        { vendorCode: 'openai', models: ['gpt-4o'] },
        { vendorCode: 'anthropic', models: [] },
      ],
    })],
    accounts: [account({ memberships: [membership()] })],
    groups: [group()],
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

test('inactive suppliers and suppliers without a usable account in a valid group are not projected', () => {
  const providers = preview({
    suppliers: [
      supplier({ id: 'sup-inactive', supplierCode: 'inactive', status: 'inactive' }),
      supplier({ id: 'sup-no-account', supplierCode: 'no-account' }),
      supplier({ id: 'sup-no-group', supplierCode: 'no-group' }),
      supplier({ id: 'sup-active', supplierCode: 'active', modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }] }),
    ],
    accounts: [
      account({ id: 'acc-inactive-supplier', supplierId: 'sup-inactive', memberships: [membership()] }),
      account({ id: 'acc-disabled', supplierId: 'sup-no-account', status: 'inactive', memberships: [membership()] }),
      account({ id: 'acc-no-group', supplierId: 'sup-no-group', memberships: [], groupIds: [] }),
      account({ id: 'acc-active', supplierId: 'sup-active', memberships: [membership()] }),
    ],
    groups: [group()],
  });
  assert.deepEqual(providers.map((provider) => provider.id), ['active']);
});

test('a group without an active account contributes no models and does not fall back to the catalog', () => {
  const providers = preview({
    suppliers: [supplier({ modelWhitelist: [] })],
    accounts: [account({ memberships: [], groupIds: [] })],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    catalog: [{ vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' }],
  });
  assert.deepEqual(providers, []);
});

test('a group with accounts but no passed account test is not projected', () => {
  const providers = preview({
    suppliers: [supplier({ modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    accounts: [
      account({ id: 'acc-untested', testPassed: false, lastTestedAt: null, healthStatus: 0, memberships: [membership()] }),
      account({ id: 'acc-failed', testPassed: false, lastTestedAt: '2026-12-30T00:00:00.000Z', healthStatus: 2, memberships: [membership()] }),
    ],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    catalog: [{ vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' }],
  });
  assert.deepEqual(providers, []);
});

test('a passed account test enables the valid group models while failed accounts are ignored', () => {
  const providers = preview({
    suppliers: [supplier({ modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    accounts: [
      account({ id: 'acc-failed', testPassed: false, lastTestedAt: '2026-12-30T00:00:00.000Z', healthStatus: 2, memberships: [membership()] }),
      account({ id: 'acc-passed', testPassed: true, lastTestedAt: '2026-12-30T01:00:00.000Z', healthStatus: 1, memberships: [membership()] }),
    ],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    catalog: [{ vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' }],
  });
  assert.deepEqual(providers[0].models, [{ id: 'openai/gpt-4o', name: 'gpt-4o' }]);
});

test('accounts without a configured API key credential do not project models', () => {
  const providers = preview({
    suppliers: [
      supplier({ id: 'sup-1', supplierCode: 'no-key' }),
      supplier({ id: 'sup-2', supplierCode: 'no-auth' }),
    ],
    accounts: [
      account({ id: 'acc-1', supplierId: 'sup-1', hasActiveCredential: false, memberships: [membership()] }),
      account({ id: 'acc-2', supplierId: 'sup-2', authMethodCode: '', memberships: [membership()] }),
    ],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }] })],
    catalog: [{ vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' }],
  });
  assert.deepEqual(providers, []);
});

test('only models declared by valid groups are listed and group/member/blacklist rules apply', () => {
  const providers = preview({
    suppliers: [supplier({
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'o3', 'gpt-4o-mini', 'member-model'] }],
    })],
    accounts: [account({
      memberships: [
        membership({ id: 'mem-1', accountGroupId: 'grp-1' }),
        membership({
          id: 'mem-2',
          accountGroupId: 'grp-2',
          supportedModels: [{ vendorCode: 'openai', models: ['member-model'] }],
        }),
      ],
    })],
    groups: [
      group({
        id: 'grp-1',
        supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
        modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
        modelBlacklist: [{ vendorCode: 'openai', models: ['gpt-4o-mini'] }],
      }),
      group({
        id: 'grp-2',
        supportedModels: [{ vendorCode: 'openai', models: ['ignored-group-model'] }],
      }),
      group({
        id: 'grp-empty',
        supportedModels: [{ vendorCode: 'openai', models: ['ghost-group-model'] }],
      }),
    ],
    catalog: [
      { vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' },
      { vendorCode: 'openai', model: 'o3', displayName: 'o3' },
    ],
  });
  assert.deepEqual(providers[0].models, [
    { id: 'openai/gpt-4o', name: 'gpt-4o' },
    { id: 'openai/member-model', name: 'member-model' },
  ]);
});

test('a whole-vendor group declaration expands the catalog for that vendor only', () => {
  const providers = preview({
    suppliers: [supplier({ supportedVendorCodes: ['openai', 'anthropic'], defaultVendorCode: 'openai' })],
    accounts: [account({ memberships: [membership()] })],
    groups: [group({ supportedModels: [{ vendorCode: 'openai', models: [] }] })],
    catalog: [
      { vendorCode: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' },
      { vendorCode: 'anthropic', model: 'claude-3-5-sonnet', displayName: 'Claude 3.5 Sonnet' },
    ],
  });
  assert.deepEqual(providers[0].models, [{ id: 'openai/gpt-4o', name: 'GPT-4o' }]);
});

test('organization pool merges provider models under the organization id while per-upstream keeps separate providers', () => {
  const input = {
    suppliers: [
      supplier({ id: 'sup-1', supplierCode: 'openai-official', displayName: 'OpenAI', sortOrder: 1, modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }] }),
      supplier({ id: 'sup-2', supplierCode: 'anthropic-official', displayName: 'Anthropic', defaultVendorCode: 'anthropic', supportedVendorCodes: ['anthropic'], sortOrder: 0, modelWhitelist: [{ vendorCode: 'anthropic', models: ['claude-3-5-sonnet'] }] }),
      supplier({ id: 'sup-3', supplierCode: '  ', displayName: '', supplierName: 'Blank Code', sortOrder: 2, modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'o3'] }] }),
    ],
    accounts: [
      account({ id: 'acc-1', supplierId: 'sup-1', memberships: [membership()] }),
      account({ id: 'acc-2', supplierId: 'sup-2', memberships: [membership()] }),
      account({ id: 'acc-3', supplierId: 'sup-3', memberships: [membership()] }),
    ],
    groups: [group()],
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
    accounts: [account({ memberships: [membership()] })],
    groups: [group()],
  });
  assert.equal(providers[0].models.length, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS);
});

test('resolves customized localized group names for pool and per-upstream previews', () => {
  const input = {
    suppliers: [supplier({ supplierCode: 'openai-official', displayName: 'OpenAI' })],
    accounts: [account({ memberships: [membership()] })],
    groups: [group()],
    catalog: [{ vendorCode: 'openai', model: 'gpt-4o' }],
    poolId: '42',
    poolName: 'Organization model pool',
    groupNames: [
      {
        providerKey: 'organization_pool',
        displayName: 'Pool base',
        displayNameI18n: { 'zh-CN': '组织池' },
      },
      {
        providerKey: 'openai-official',
        displayName: 'OpenAI base',
        displayNameI18n: { 'zh-CN': '开放AI' },
      },
    ],
  };
  const poolEn = buildModelProviderPreview({ ...input, strategy: 'organization_pool', locale: 'en-US' });
  assert.equal(poolEn.length, 1);
  assert.equal(poolEn[0].name, 'Pool base');
  const poolZh = buildModelProviderPreview({ ...input, strategy: 'organization_pool', locale: 'zh-CN' });
  assert.equal(poolZh[0].name, '组织池');
  const perEn = buildModelProviderPreview({ ...input, strategy: 'per_upstream', locale: 'en-US' });
  assert.equal(perEn[0].name, 'OpenAI base');
  const perZh = buildModelProviderPreview({ ...input, strategy: 'per_upstream', locale: 'zh-CN' });
  assert.equal(perZh[0].name, '开放AI');
});
