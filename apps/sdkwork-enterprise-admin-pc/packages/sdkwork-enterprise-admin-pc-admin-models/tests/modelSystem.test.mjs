import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminModelGroupsService,
  EnterpriseAdminModelGroupsValidationError,
} from '../src/services/enterpriseAdminModelGroupsService.ts';

function serviceWith(update) {
  const calls = [];
  const apis = {
    suppliers: {
      async update(id, body, options) {
        calls.push({ id, body, options });
        return {
          id,
          supplierCode: 'sdkwork',
          supplierName: 'SDKWork',
          displayName: 'SDKWork',
          supplierType: 'relay',
          adapterCode: 'openai',
          defaultBaseUrl: 'https://api.sdkwork.com/v1',
          defaultVendorCode: 'deepseek',
          supportedVendorCodes: ['deepseek'],
          description: '',
          regionCode: null,
          websiteUrl: null,
          docsUrl: null,
          environment: 1,
          sortOrder: 0,
          status: 1,
          healthStatus: 0,
          balanceAmount: null,
          balanceCurrency: null,
          protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://api.sdkwork.com/v1' }],
          modelWhitelist: body.modelWhitelist ?? [],
          modelBlacklist: [],
          version: '2',
        };
      },
    },
    accountGroups: {},
    accounts: {},
    members: {},
    accountCredentials: {},
    accountResources: {},
    supplierAuthMethods: {},
    prices: {},
    groupTags: {},
    officialRates: {},
    resourceCatalog: {},
    supplierRecharge: {},
  };
  return { service: createEnterpriseAdminModelGroupsService(apis), calls };
}

test('updateSupplier sends the upstream model whitelist with If-Match', async () => {
  const { service, calls } = serviceWith();
  const updated = await service.updateSupplier('sup-1', '7', {
    modelWhitelist: [{ vendorCode: 'DeepSeek', models: ['deepseek-flash', ' deepseek-v4 '] }],
  });
  assert.deepEqual(calls[0].body, {
    modelWhitelist: [{ vendorCode: 'DeepSeek', models: ['deepseek-flash', 'deepseek-v4'] }],
  });
  assert.deepEqual(calls[0].options, { ifMatch: '7' });
  assert.deepEqual(updated.modelWhitelist, [
    { vendorCode: 'DeepSeek', models: ['deepseek-flash', 'deepseek-v4'] },
  ]);
});

test('updateSupplier validates model whitelist entries before dispatch', async () => {
  const { service, calls } = serviceWith();
  await assert.rejects(
    service.updateSupplier('sup-1', '7', {
      modelWhitelist: [{ vendorCode: '', models: ['model'] }],
    }),
    EnterpriseAdminModelGroupsValidationError,
  );
  assert.equal(calls.length, 0);
});

test('reads and saves the organization model provider download strategy', async () => {
  const calls = [];
  const service = createEnterpriseAdminModelGroupsService({
    providers: undefined,
    providerSettings: {
      async retrieve() {
        calls.push(['retrieve']);
        return { downloadStrategy: 'organization_pool', groups: [] };
      },
      async update(body) {
        calls.push(['update', body]);
        return { downloadStrategy: body.downloadStrategy, groups: body.groups ?? [] };
      },
    },
  });
  assert.deepEqual(await service.getModelProviderSettings(), { downloadStrategy: 'organization_pool', groups: [] });
  assert.deepEqual(await service.updateModelProviderSettings('per_upstream'), { downloadStrategy: 'per_upstream', groups: [] });
  assert.deepEqual(calls, [
    ['retrieve'],
    ['update', { downloadStrategy: 'per_upstream' }],
  ]);
});

test('reads, validates and saves customized localized model group names', async () => {
  const calls = [];
  const service = createEnterpriseAdminModelGroupsService({
    providers: undefined,
    providerSettings: {
      async retrieve() {
        calls.push(['retrieve']);
        return {
          downloadStrategy: 'organization_pool',
          groups: [{
            providerKey: ' Organization_Pool ',
            displayName: ' Primary pool ',
            displayNameI18n: { 'zh-CN': ' 主模型池 ' },
          }],
        };
      },
      async update(body) {
        calls.push(['update', body]);
        return { item: { downloadStrategy: body.downloadStrategy, groups: body.groups ?? [] } };
      },
    },
  });
  assert.deepEqual(await service.getModelProviderSettings(), {
    downloadStrategy: 'organization_pool',
    groups: [{ providerKey: 'organization_pool', displayName: 'Primary pool', displayNameI18n: { 'zh-CN': '主模型池' } }],
  });
  assert.deepEqual(await service.updateModelProviderSettings('per_upstream', [{
    providerKey: ' OpenAI-Official ',
    displayName: ' OpenAI Custom ',
    displayNameI18n: { 'en-US': ' OpenAI Custom ', 'zh-CN': ' 自定义 OpenAI ' },
  }]), {
    downloadStrategy: 'per_upstream',
    groups: [{
      providerKey: 'openai-official',
      displayName: 'OpenAI Custom',
      displayNameI18n: { 'en-US': 'OpenAI Custom', 'zh-CN': '自定义 OpenAI' },
    }],
  });
  assert.deepEqual(calls[1], ['update', {
    downloadStrategy: 'per_upstream',
    groups: [{
      providerKey: 'openai-official',
      displayName: 'OpenAI Custom',
      displayNameI18n: { 'en-US': 'OpenAI Custom', 'zh-CN': '自定义 OpenAI' },
    }],
  }]);

  const beforeInvalid = calls.length;
  for (const invalid of [
    [{ providerKey: 'Bad Key', displayName: 'Name', displayNameI18n: {} }],
    [{ providerKey: 'openai', displayName: ' ', displayNameI18n: {} }],
    [{ providerKey: 'openai', displayName: 'Name', displayNameI18n: { 'zh-CN': ' ' } }],
    [
      { providerKey: 'openai', displayName: 'One', displayNameI18n: {} },
      { providerKey: 'OpenAI', displayName: 'Two', displayNameI18n: {} },
    ],
  ]) {
    await assert.rejects(
      service.updateModelProviderSettings('per_upstream', invalid),
      EnterpriseAdminModelGroupsValidationError,
    );
  }
  assert.equal(calls.length, beforeInvalid);
});
