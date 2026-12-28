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
