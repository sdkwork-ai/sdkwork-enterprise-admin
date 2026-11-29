import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminExpertsService,
  EnterpriseAdminExpertsServiceError,
  EnterpriseAdminExpertsValidationError,
} from '../src/services/enterpriseAdminExpertsService.ts';

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function createExpertRecord(overrides = {}) {
  return {
    slug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    name: '界面设计师',
    description: '设计界面与视觉系统。',
    emoji: '🎨',
    divisionCode: 'design',
    tags: ['界面', '视觉'],
    usageCount: 12345,
    badgeCode: 'leader',
    sortOrder: 3,
    publishedAt: '2026-11-19T16:00:00Z',
    ...overrides,
  };
}

function createDivisionRecord(overrides = {}) {
  return {
    code: 'expert-design',
    name: '设计',
    sortOrder: 10,
    expertCount: 2,
    ...overrides,
  };
}

function createTeamRecord(overrides = {}) {
  return {
    teamId: 'team-product',
    name: '产品评审团',
    description: '评审产品方案。',
    tags: ['产品'],
    goal: '给出评审结论。',
    constraints: 'Only review.',
    deliveryRequirements: '一份结论。',
    examples: ['评审这份方案。'],
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    coordinatorPrompt: '',
    locale: 'zh-CN',
    members: [
      {
        expertSlug: 'design-ui',
        expertAgentId: 'agent.expert.design-ui',
        duty: '体验',
        instructions: '检查流程。',
      },
    ],
    ...overrides,
  };
}

function createPersonaRecord(overrides = {}) {
  return {
    expertSlug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    locale: 'zh-CN',
    persona: '# 界面设计师',
    contentSha256: 'a'.repeat(64),
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createExpertsApis(handlers = {}) {
  const calls = [];
  const call = (operation, ...args) => calls.push([operation, ...args]);

  const apis = {
    experts: {
      async list(params, options) {
        call('experts.list', params, options);
        return handlers.list
          ? handlers.list(params, options)
          : createPage([createExpertRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async retrieve(slug, options) {
        call('experts.retrieve', slug, options);
        return handlers.retrieve ? handlers.retrieve(slug, options) : createExpertRecord();
      },
      divisions: {
        async list(params, options) {
          call('experts.divisions.list', params, options);
          return handlers.listDivisions
            ? handlers.listDivisions(params, options)
            : createPage([createDivisionRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
      },
    },
    expertTeams: {
      async list(params, options) {
        call('expertTeams.list', params, options);
        return handlers.listTeams
          ? handlers.listTeams(params, options)
          : createPage([createTeamRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
    },
    expertPersonas: {
      async list(params, options) {
        call('expertPersonas.list', params, options);
        return handlers.listPersonas
          ? handlers.listPersonas(params, options)
          : createPage([createPersonaRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
    },
  };

  return { apis, calls };
}

test('listExperts maps keyword, division, abort signal, and server pagination', async () => {
  const records = [
    createExpertRecord(),
    createExpertRecord({
      slug: 'engineering-api',
      agentId: 'agent.expert.engineering-api',
      name: '接口工程师',
      divisionCode: 'engineering',
      tags: [],
      badgeCode: null,
      publishedAt: null,
    }),
  ];
  const { apis, calls } = createExpertsApis({
    list: async () => createPage(records, { page: 3, pageSize: 2, totalItems: '5', totalPages: 3 }),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listExperts({
    page: 2,
    pageSize: 2,
    keyword: '  design  ',
    divisionCode: 'expert-design',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], [
    'experts.list',
    { page: 2, pageSize: 2, q: 'design', division: 'expert-design' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result.items[0], {
    slug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    name: '界面设计师',
    description: '设计界面与视觉系统。',
    emoji: '🎨',
    divisionCode: 'design',
    tags: ['界面', '视觉'],
    usageCount: 12345,
    badgeCode: 'leader',
    sortOrder: 3,
    publishedAt: '2026-11-19T16:00:00Z',
  });
  assert.deepEqual(result.items[1], {
    slug: 'engineering-api',
    agentId: 'agent.expert.engineering-api',
    name: '接口工程师',
    description: '设计界面与视觉系统。',
    emoji: '🎨',
    divisionCode: 'engineering',
    tags: [],
    usageCount: 12345,
    badgeCode: null,
    sortOrder: 3,
    publishedAt: null,
  });
  assert.deepEqual(result.items.map((item) => item.slug), ['design-ui', 'engineering-api']);
  assert.equal(result.total, 5);
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 2);

  await service.listExperts({ page: 1, pageSize: 8, keyword: '   ' });
  assert.deepEqual(calls[1], ['experts.list', { page: 1, pageSize: 8 }, undefined]);
});

test('listDivisions walks every server page and projects the console division view', async () => {
  const firstPage = Array.from({ length: 200 }, (_, index) => createDivisionRecord({
    code: `expert-division-${index}`,
    name: `Division ${index}`,
  }));
  const lastDivision = createDivisionRecord({
    code: 'expert-data',
    name: '数据',
    sortOrder: 30,
    expertCount: 9,
  });
  const { apis, calls } = createExpertsApis({
    listDivisions: async (params) => createPage(
      params.page === 1 ? firstPage : [lastDivision],
      { page: params.page, pageSize: params.pageSize, totalItems: '201' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listDivisions(controller.signal);

  assert.equal(result.length, 201);
  assert.deepEqual(result[0], {
    code: 'expert-division-0',
    name: 'Division 0',
    sortOrder: 10,
    expertCount: 2,
  });
  assert.deepEqual(result[200], {
    code: 'expert-data',
    name: '数据',
    sortOrder: 30,
    expertCount: 9,
  });
  assert.deepEqual(calls, [
    ['experts.divisions.list', { page: 1, pageSize: 200 }, { signal: controller.signal }],
    ['experts.divisions.list', { page: 2, pageSize: 200 }, { signal: controller.signal }],
  ]);
});

test('listTeams forwards the locale and projects ordered members', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listTeams('en-US', controller.signal);

  assert.deepEqual(calls[0], [
    'expertTeams.list',
    { page: 1, pageSize: 200, locale: 'en-US' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result[0], {
    teamId: 'team-product',
    name: '产品评审团',
    description: '评审产品方案。',
    tags: ['产品'],
    goal: '给出评审结论。',
    constraints: 'Only review.',
    deliveryRequirements: '一份结论。',
    examples: ['评审这份方案。'],
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    coordinatorPrompt: '',
    locale: 'zh-CN',
    members: [{
      expertSlug: 'design-ui',
      expertAgentId: 'agent.expert.design-ui',
      duty: '体验',
      instructions: '检查流程。',
    }],
  });
});

test('listPersonas forwards the locale and projects persona bodies', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.listPersonas('zh-CN');

  assert.deepEqual(calls[0], [
    'expertPersonas.list',
    { page: 1, pageSize: 200, locale: 'zh-CN' },
    undefined,
  ]);
  assert.deepEqual(result, [{
    expertSlug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    locale: 'zh-CN',
    persona: '# 界面设计师',
    contentSha256: 'a'.repeat(64),
  }]);
});

test('malformed expert responses fail with a typed validation error', async () => {
  const { apis } = createExpertsApis({
    list: async () => createPage([{ slug: 'design-ui' }], { totalItems: '1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    service.listExperts({ page: 1, pageSize: 8 }),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
});

test('an invalid catalog pagination total fails instead of silently truncating', async () => {
  const { apis } = createExpertsApis({
    listDivisions: async () => createPage([createDivisionRecord()], { totalItems: '-1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    service.listDivisions(),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
});

const serviceErrorCases = [
  {
    name: '401',
    reason: Object.assign(new Error('unauthorized'), { problem: { status: 401 } }),
    code: 'AUTH_REQUIRED',
  },
  {
    name: '403',
    reason: Object.assign(new Error('forbidden'), { httpStatus: 403 }),
    code: 'PERMISSION_DENIED',
  },
  {
    name: '404',
    reason: Object.assign(new Error('missing'), { code: 'NOT_FOUND' }),
    code: 'NOT_FOUND',
  },
  {
    name: '400',
    reason: Object.assign(new Error('invalid'), { code: 'VALIDATION_ERROR' }),
    code: 'VALIDATION_FAILED',
  },
  {
    name: '409',
    reason: Object.assign(new Error('conflict'), { httpStatus: 409 }),
    code: 'CONFLICT',
  },
  {
    name: 'NETWORK_ERROR',
    reason: Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }),
    code: 'NETWORK_FAILED',
  },
  {
    name: 'TIMEOUT',
    reason: Object.assign(new Error('deadline exceeded'), { code: 'TIMEOUT' }),
    code: 'TIMEOUT',
  },
  {
    name: 'unexpected',
    reason: new Error('unexpected failure'),
    code: 'SERVER_FAILED',
  },
];

for (const errorCase of serviceErrorCases) {
  test(`expert service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createExpertsApis({
      list: async () => {
        throw errorCase.reason;
      },
    });
    const service = createEnterpriseAdminExpertsService(apis);

    await assert.rejects(service.listExperts({ page: 1, pageSize: 8 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.equal(reason.message.length > 0, true);
      return true;
    });
  });
}

function listSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(directory, entry.name);
    return entry.isDirectory() ? listSourceFiles(relative) : [relative];
  });
}

test('production source consumes only the generated agents backend SDK entrypoint', () => {
  const files = listSourceFiles(SOURCE_ROOT);
  const serviceFile = files.find((file) => file.endsWith('enterpriseAdminExpertsService.ts'));
  assert.ok(serviceFile, 'the package must ship the expert catalog service');
  const forbidden = [
    { pattern: /\bfetch\s*\(/u, reason: 'raw HTTP fetch' },
    { pattern: /\bXMLHttpRequest\b/u, reason: 'XMLHttpRequest' },
    { pattern: /\baxios\b/u, reason: 'axios' },
    { pattern: /\blocalStorage\b/u, reason: 'localStorage business persistence' },
    { pattern: /\bsessionStorage\b/u, reason: 'sessionStorage business persistence' },
    { pattern: /\bindexedDB\b/u, reason: 'IndexedDB business persistence' },
    { pattern: /\bAuthorization\b/u, reason: 'manual authorization header' },
    { pattern: /generated\//u, reason: 'generated transport import path' },
    { pattern: /@sdkwork\/enterprise-admin-pc-shell/u, reason: 'shell package dependency' },
    { pattern: /\/src\/composition\//u, reason: 'composition root dependency' },
    { pattern: /:\s*any\b/u, reason: 'explicit any type' },
    { pattern: /\bas\s+any\b/u, reason: 'any type assertion' },
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const { pattern, reason } of forbidden) {
      assert.doesNotMatch(source, pattern, `${path.relative(SOURCE_ROOT, file)}: ${reason}`);
    }
  }
  const serviceSource = readFileSync(serviceFile, 'utf8');
  assert.match(serviceSource, /from '@sdkwork\/agents-backend-sdk'/u);
  assert.doesNotMatch(serviceSource, /from '@sdkwork\/agents-backend-sdk\/generated/u);
  // The port is a structural Pick of the real generated backend client, so a
  // contract change in the owning module surfaces here at typecheck time.
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['experts'\]/u);
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['expertTeams'\]/u);
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['expertPersonas'\]/u);
});
