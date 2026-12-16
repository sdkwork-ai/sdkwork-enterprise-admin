import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createEnterpriseAdminModelsService,
  ENTERPRISE_ADMIN_MODEL_CREATE_TYPES,
  ENTERPRISE_ADMIN_MODEL_TYPES,
  EnterpriseAdminModelsServiceError,
  EnterpriseAdminModelsValidationError,
} from '../src/services/enterpriseAdminModelsService.ts';

const SRC_ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const TEST_ROOT = fileURLToPath(new URL('.', import.meta.url));

const pageInfo = {
  mode: 'offset',
  page: 2,
  pageSize: 8,
  totalItems: '9',
  totalPages: 2,
  hasMore: false,
};

const modelItem = {
  id: '11',
  vendorId: '1',
  vendorCode: 'openai',
  model: 'gpt-4o-mini',
  name: 'gpt-4o-mini',
  displayName: 'GPT-4o mini',
  type: 'Chat',
  status: 'active',
  contextTokens: 128000,
  maxOutputTokens: 16384,
  description: 'Fast general chat model',
  apiFormat: 'openai',
  capabilityIntro: null,
  supportsStreaming: true,
  supportsTools: true,
  supportsJsonSchema: false,
  regionPrices: [
    {
      regionCode: 'global',
      currency: 'USD',
      priceIn: '0.15',
      priceOut: '0.6',
      cacheReadPrice: '0.075',
      cacheWritePrice: '0',
    },
  ],
  calls: '42',
  modalities: ['text'],
  inputModalities: ['text'],
  outputModalities: ['text'],
  limitations: [],
  supportedLanguages: [],
  useCases: [],
  trainingDataCutoff: null,
  replacementModel: null,
  releaseStage: null,
  shelfState: null,
  routingState: null,
};

const vendorItem = {
  id: '1',
  vendorCode: 'openai',
  name: 'OpenAI',
  status: 'active',
  color: 'bg-emerald-700',
  description: 'OpenAI models',
  supportedProtocols: ['openai'],
  clientApiCompatibility: {},
  modelCount: 12,
};

function createApis() {
  const calls = [];
  const apis = {
    models: {
      async list(params) {
        calls.push(['models.list', params]);
        return { items: [modelItem], pageInfo };
      },
      async create(body) {
        calls.push(['models.create', body]);
        return { ...modelItem, id: '12', displayName: body.displayName ?? body.model };
      },
      async update(modelId, body) {
        calls.push(['models.update', modelId, body]);
        return { ...modelItem, ...body, id: modelId };
      },
      async delete(modelId) {
        calls.push(['models.delete', modelId]);
        return { deleted: true };
      },
    },
    modelVendors: {
      async list() {
        calls.push(['modelVendors.list']);
        return { items: [vendorItem], pageInfo: { mode: 'offset', page: 1, pageSize: 200, totalItems: '1' } };
      },
    },
  };
  return { apis, calls };
}

test('listModels forwards server pagination and search keywords and maps the page', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  const result = await service.listModels({ page: 2, pageSize: 8, keyword: '  gpt-4o  ' });

  assert.deepEqual(calls, [['models.list', { page: 2, pageSize: 8, q: 'gpt-4o' }]]);
  assert.equal(result.total, 9);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 8);
  assert.equal(result.items.length, 1);
  const [model] = result.items;
  assert.equal(model.id, '11');
  assert.equal(model.type, 'chat');
  assert.equal(model.status, 'active');
  assert.equal(model.contextTokens, 128000);
  assert.equal(model.maxOutputTokens, 16384);
  assert.equal(model.calls, 42);
  assert.equal(model.apiFormat, 'openai');
  assert.equal(model.regionPrices[0].regionCode, 'global');
});

test('listModels omits blank keywords and passes the abort signal to the SDK', async () => {
  const { apis, calls } = createApis();
  let receivedOptions;
  apis.models.list = async (params, options) => {
    calls.push(['models.list', params, options]);
    receivedOptions = options;
    return { items: [], pageInfo: { ...pageInfo, totalItems: '0', page: 1 } };
  };
  const service = createEnterpriseAdminModelsService(apis);
  const controller = new AbortController();

  const result = await service.listModels({ page: 1, pageSize: 8, keyword: '   ', signal: controller.signal });

  assert.deepEqual(calls[0][1], { page: 1, pageSize: 8 });
  assert.equal(receivedOptions.signal, controller.signal);
  assert.equal(result.total, 0);
  assert.equal(result.page, 1);
});

test('listModels forwards the modality tab type as the generated modelType filter', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  await service.listModels({ page: 1, pageSize: 20, type: 'sound-effect' });
  await service.listModels({ page: 1, pageSize: 20, type: 'chat' });
  await service.listModels({ page: 1, pageSize: 20 });

  assert.deepEqual(calls, [
    ['models.list', { page: 1, pageSize: 20, modelType: 'sound-effect' }],
    ['models.list', { page: 1, pageSize: 20, modelType: 'chat' }],
    ['models.list', { page: 1, pageSize: 20 }],
  ]);
});

test('listModels accepts region prices with empty amount sides instead of failing the page', async () => {
  // The backend groups billing meters per region: a side with no meter row
  // (output price for embedding models, cache prices for models without
  // cache meters) is serialized as ''. The parser must project those empty
  // amounts as-is, not reject the whole list as a validation error.
  const { apis } = createApis();
  apis.models.list = async () => ({
    items: [
      {
        ...modelItem,
        id: '21',
        model: 'text-embedding-3-small',
        type: 'Embedding',
        regionPrices: [{
          regionCode: 'global', currency: 'USD', priceIn: '0.02', priceOut: '', cacheReadPrice: '', cacheWritePrice: '',
        }],
      },
      {
        ...modelItem,
        id: '22',
        model: 'no-cache-chat',
        regionPrices: [{
          regionCode: 'cn', currency: 'CNY', priceIn: '1.0', priceOut: '2.0', cacheReadPrice: '', cacheWritePrice: '',
        }],
      },
    ],
    pageInfo: { ...pageInfo, totalItems: '2' },
  });
  const service = createEnterpriseAdminModelsService(apis);

  const result = await service.listModels({ page: 1, pageSize: 20 });

  assert.equal(result.items.length, 2);
  assert.deepEqual(result.items[0].regionPrices, [{
    regionCode: 'global', currency: 'USD', priceIn: '0.02', priceOut: '', cacheReadPrice: '', cacheWritePrice: '',
  }]);
  assert.deepEqual(result.items[1].regionPrices, [{
    regionCode: 'cn', currency: 'CNY', priceIn: '1.0', priceOut: '2.0', cacheReadPrice: '', cacheWritePrice: '',
  }]);
});

test('listVendors maps flat vendor entries and tolerates the published nested wrapper', async () => {
  const { apis } = createApis();
  const service = createEnterpriseAdminModelsService(apis);
  const flat = await service.listVendors();
  assert.deepEqual(flat, [{
    id: '1',
    vendorCode: 'openai',
    name: 'OpenAI',
    status: 'active',
    color: 'bg-emerald-700',
    description: 'OpenAI models',
    supportedProtocols: ['openai'],
    modelCount: 12,
  }]);

  apis.modelVendors.list = async () => ({ items: [{ items: [vendorItem] }], pageInfo: { mode: 'offset' } });
  const nested = await service.listVendors();
  assert.equal(nested.length, 1);
  assert.equal(nested[0].vendorCode, 'openai');
});

test('createModel sends a typed create request with default empty region prices', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  const created = await service.createModel({
    vendorId: '1',
    model: 'gpt-4o',
    displayName: 'GPT-4o',
    type: 'chat',
    contextTokens: '128000',
    description: 'Flagship chat model',
  });

  assert.deepEqual(calls, [['models.create', {
    vendorId: '1',
    model: 'gpt-4o',
    displayName: 'GPT-4o',
    type: 'chat',
    regionPrices: [],
    contextTokens: '128000',
    description: 'Flagship chat model',
  }]]);
  assert.equal(created.id, '12');
  assert.equal(created.displayName, 'GPT-4o');
});

test('createModel validates required catalog fields before calling the SDK', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);
  const base = { vendorId: '1', model: 'gpt-4o', displayName: 'GPT-4o', type: 'chat', contextTokens: '128000' };

  await assert.rejects(service.createModel({ ...base, displayName: '  ' }), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.createModel({ ...base, model: '' }), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.createModel({ ...base, vendorId: ' ' }), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.createModel({ ...base, contextTokens: '0' }), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.createModel({ ...base, type: 'decision' }), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.createModel({ ...base, type: 'music' }), EnterpriseAdminModelsValidationError);
  assert.deepEqual(calls, []);
});

test('createModel accepts every model type declared by the generated SDK', async () => {
  for (const type of ENTERPRISE_ADMIN_MODEL_CREATE_TYPES) {
    const { apis, calls } = createApis();
    const service = createEnterpriseAdminModelsService(apis);

    await service.createModel({
      vendorId: '1',
      model: 'catalog-model',
      displayName: 'Catalog model',
      type,
      contextTokens: '8192',
    });

    assert.deepEqual(calls, [['models.create', {
      vendorId: '1',
      model: 'catalog-model',
      displayName: 'Catalog model',
      type,
      regionPrices: [],
      contextTokens: '8192',
    }]]);
  }
});

test('creatable model types are exactly the generated SDK wire enum', () => {
  const generatedTypeFile = path.join(
    SRC_ROOT,
    '../node_modules/@sdkwork/models-backend-sdk/generated/server-openapi/src/types/admin-ai-model-create-request.ts',
  );
  const generated = fs.readFileSync(generatedTypeFile, 'utf8');
  const union = generated.match(/type:\s*([^;]+);/u)?.[1] ?? '';
  const generatedTypes = [...union.matchAll(/'([a-z_]+)'/gu)].map((match) => match[1]);
  assert.ok(generatedTypes.length > 0, 'generated type union must declare wire values');
  assert.deepEqual(
    [...ENTERPRISE_ADMIN_MODEL_CREATE_TYPES],
    generatedTypes,
    'the create dialog must offer exactly the generated SDK model-type enum, in order',
  );
});

test('modality tab types are exactly the generated SDK list filter enum', () => {
  const generatedAiFile = path.join(
    SRC_ROOT,
    '../node_modules/@sdkwork/models-backend-sdk/generated/server-openapi/src/api/ai.ts',
  );
  const generated = fs.readFileSync(generatedAiFile, 'utf8');
  const union = generated.match(/modelType\?:\s*([^;]+);/u)?.[1] ?? '';
  const generatedTypes = [...union.matchAll(/'([a-z-]+)'/gu)].map((match) => match[1]);
  assert.ok(generatedTypes.length > 0, 'generated AiModelsListParams must declare modelType values');
  assert.deepEqual(
    [...ENTERPRISE_ADMIN_MODEL_TYPES].sort(),
    [...generatedTypes].sort(),
    'the modality tabs must cover exactly the generated modelType filter values',
  );
  assert.deepEqual(
    [...ENTERPRISE_ADMIN_MODEL_TYPES],
    ['chat', 'image', 'audio', 'video', 'embedding', 'music', 'sound-effect'],
  );
});

test('updateModel sends only the edited fields and clears an empty description', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  const updated = await service.updateModel('11', { displayName: '  Renamed  ', description: '  ', status: 'inactive' });

  assert.deepEqual(calls, [['models.update', '11', {
    displayName: 'Renamed',
    description: null,
    status: 'inactive',
  }]]);
  assert.equal(updated.displayName, 'Renamed');
  assert.equal(updated.status, 'inactive');
});

test('updateModel rejects empty commands and unsupported statuses', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  await assert.rejects(service.updateModel('11', {}), EnterpriseAdminModelsValidationError);
  await assert.rejects(service.updateModel('11', { status: 'archived' }), EnterpriseAdminModelsValidationError);
  assert.deepEqual(calls, []);
});

test('updateModel sends a status-only body for the row disable/enable toggle', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  const disabled = await service.updateModel('11', { status: 'inactive' });
  const enabled = await service.updateModel('11', { status: 'active' });

  assert.deepEqual(calls, [
    ['models.update', '11', { status: 'inactive' }],
    ['models.update', '11', { status: 'active' }],
  ]);
  assert.equal(disabled.status, 'inactive');
  assert.equal(enabled.status, 'active');
});

test('updateModel forwards a supported model type and rejects a legacy alias', async () => {
  const { apis, calls } = createApis();
  apis.models.update = async (modelId, body) => {
    calls.push(['models.update', modelId, body]);
    return { ...modelItem, type: 'Embedding' };
  };
  const service = createEnterpriseAdminModelsService(apis);

  const updated = await service.updateModel('11', { type: 'rerank' });

  assert.deepEqual(calls, [['models.update', '11', { type: 'rerank' }]]);
  assert.equal(updated.type, 'embedding');
  await assert.rejects(
    service.updateModel('11', { type: 'music' }),
    EnterpriseAdminModelsValidationError,
  );
});

test('deleteModel requires the fail-closed delete confirmation from the SDK', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminModelsService(apis);

  await service.deleteModel('11');
  assert.deepEqual(calls, [['models.delete', '11']]);

  apis.models.delete = async () => ({ deleted: false });
  await assert.rejects(service.deleteModel('11'), (error) => {
    assert.ok(error instanceof EnterpriseAdminModelsServiceError);
    assert.equal(error.code, 'NOT_FOUND');
    return true;
  });
});

test('maps generated SDK failures into typed service error codes', async () => {
  const cases = [
    [Object.assign(new Error('denied'), { code: 'FORBIDDEN' }), 'PERMISSION_DENIED'],
    [Object.assign(new Error('missing'), { httpStatus: 404 }), 'NOT_FOUND'],
    [Object.assign(new Error('bad'), { code: 'VALIDATION_ERROR' }), 'VALIDATION_FAILED'],
    [Object.assign(new Error('conflict'), { httpStatus: 409 }), 'CONFLICT'],
    [Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }), 'NETWORK_FAILED'],
    [Object.assign(new Error('slow'), { code: 'TIMEOUT' }), 'TIMEOUT'],
    [Object.assign(new Error('expired'), { httpStatus: 401 }), 'AUTH_REQUIRED'],
    [new Error('an unexpected catalog failure'), 'SERVER_FAILED'],
  ];

  for (const [reason, expected] of cases) {
    const { apis } = createApis();
    apis.models.list = async () => { throw reason; };
    const service = createEnterpriseAdminModelsService(apis);
    await assert.rejects(service.listModels({ page: 1, pageSize: 8 }), (error) => {
      assert.ok(error instanceof EnterpriseAdminModelsServiceError);
      assert.equal(error.code, expected);
      assert.doesNotMatch(error.message, /[\u3400-\u9fff\uf900-\ufaff]/u);
      return true;
    });
  }

  const { apis } = createApis();
  apis.models.list = async () => { throw new Error('non-open-api request requires Access-Token before request dispatch'); };
  const service = createEnterpriseAdminModelsService(apis);
  await assert.rejects(service.listModels({ page: 1, pageSize: 8 }), (error) => {
    assert.equal(error.code, 'AUTH_REQUIRED');
    return true;
  });
});

test('normalizes malformed SDK payloads instead of fabricating catalog data', async () => {
  const { apis } = createApis();
  apis.models.list = async () => ({ items: [{ id: '11' }], pageInfo });
  const service = createEnterpriseAdminModelsService(apis);
  await assert.rejects(service.listModels({ page: 1, pageSize: 8 }), EnterpriseAdminModelsValidationError);

  apis.models.list = async () => ({ items: [], pageInfo: { mode: 'cursor' } });
  await assert.rejects(service.listModels({ page: 1, pageSize: 8 }), EnterpriseAdminModelsValidationError);

  apis.modelVendors.list = async () => ({ items: [{ id: '1' }] });
  await assert.rejects(service.listVendors(), EnterpriseAdminModelsValidationError);
});

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

test('production sources avoid raw HTTP, local persistence, and generated transport imports', () => {
  const files = walk(SRC_ROOT).filter((file) => file.endsWith('.ts') || file.endsWith('.tsx'));
  assert.ok(files.length > 0);
  for (const file of files) {
    const relative = path.relative(SRC_ROOT, file).replaceAll('\\', '/');
    const source = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /\bfetch\s*\(/u, `${relative}: raw fetch is forbidden`);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, `${relative}: raw HTTP client is forbidden`);
    assert.doesNotMatch(source, /\bAuthorization\b/u, `${relative}: manual authorization headers are forbidden`);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, `${relative}: local business persistence is forbidden`);
    assert.doesNotMatch(source, /generated\//u, `${relative}: generated transport imports are forbidden`);
    assert.doesNotMatch(source, /@sdkwork\/enterprise-admin-pc-shell/u, `${relative}: shell imports would create a circular dependency`);
    if (!relative.startsWith('i18n/zh-CN/')) {
      assert.doesNotMatch(source, /[\u3400-\u9fff\uf900-\ufaff]/u, `${relative}: only the zh-CN i18n file may contain Han characters`);
    }
    for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/gu)) {
      const specifier = match[1] ?? '';
      if (specifier.includes('sdkwork-models')) {
        assert.equal(specifier, '@sdkwork/models-backend-sdk', `${relative}: only the package entrypoint may be imported`);
      }
    }
  }
});

test('the page UI test keeps the SDK mocked out and uses a plain fake service', () => {
  const source = fs.readFileSync(path.join(TEST_ROOT, 'modelsPage.ui.test.tsx'), 'utf8');
  assert.doesNotMatch(source, /\bvi\.mock\b/u);
  assert.doesNotMatch(source, /generated\//u);
  assert.doesNotMatch(source, /@sdkwork\/models-backend-sdk/u);
});
