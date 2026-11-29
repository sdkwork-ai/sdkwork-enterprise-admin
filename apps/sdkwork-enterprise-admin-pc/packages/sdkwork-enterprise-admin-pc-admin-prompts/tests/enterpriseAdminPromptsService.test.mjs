import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminPromptsService,
  EnterpriseAdminPromptsServiceError,
  EnterpriseAdminPromptsValidationError,
  parseEnterpriseAdminPromptDefinition,
  toEnterpriseAdminPromptKey,
} from '../src/services/enterpriseAdminPromptsService.ts';
import { instructionsEnUs } from '../src/i18n/en-US/enterprise/instructions/page.ts';
import { instructionsZhCn } from '../src/i18n/zh-CN/enterprise/instructions/page.ts';
import { messagesFor } from '../src/i18n/manifest.ts';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_ROOT = path.join(PACKAGE_ROOT, 'src');
const HAN_PATTERN = /\p{Script=Han}/u;

function definitionRecord(overrides = {}) {
  return {
    id: 'prompt-1',
    uuid: '018f0000-0000-7000-8000-000000000001',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    promptKey: 'customer-support-0a1b2c3d',
    name: 'Customer support',
    description: 'Support reply policy',
    categoryId: 'cat-support',
    categoryCode: 'support',
    promptType: 'instruction',
    visibility: 'organization',
    status: '1',
    tags: ['support', 'reply'],
    latestVersionId: 'version-1',
    publishedVersionId: null,
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

function versionRecord(overrides = {}) {
  return {
    id: 'version-1',
    uuid: '018f0000-0000-7000-8000-000000000002',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    promptId: 'prompt-1',
    versionNo: '1',
    title: 'Customer support',
    content: 'Answer politely and cite the policy.',
    lifecycleStatus: 'draft',
    reviewStatus: 'pending',
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

function bindingRecord(overrides = {}) {
  return {
    id: 'binding-1',
    uuid: '018f0000-0000-7000-8000-000000000003',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    promptId: 'prompt-1',
    promptVersionId: 'version-1',
    ownerType: 'agent',
    ownerId: 'agent-1',
    bindingRole: 'system',
    priority: 10,
    enabled: true,
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

function pageData(items, pageInfo = {}) {
  return {
    items,
    pageInfo: {
      mode: 'offset',
      page: 1,
      pageSize: 8,
      totalItems: String(items.length),
      totalPages: 1,
      hasMore: false,
      nextCursor: null,
      ...pageInfo,
    },
  };
}

function createApis(options = {}) {
  const calls = {
    definitionsList: [],
    definitionsCreate: [],
    versionsList: [],
    versionsCreate: [],
    versionsPublish: [],
    bindingsList: [],
  };
  const apis = {
    definitions: {
      async list(params) {
        calls.definitionsList.push(params);
        return options.definitionsList ? options.definitionsList(params) : pageData([definitionRecord()]);
      },
      async create(body) {
        calls.definitionsCreate.push(body);
        return options.definitionsCreate ? options.definitionsCreate(body) : definitionRecord();
      },
    },
    versions: {
      async list(promptId) {
        calls.versionsList.push(promptId);
        return options.versionsList ? options.versionsList(promptId) : pageData([versionRecord()]);
      },
      async create(promptId, body) {
        calls.versionsCreate.push([promptId, body]);
        return options.versionsCreate ? options.versionsCreate(promptId, body) : versionRecord();
      },
      async publish(versionId) {
        calls.versionsPublish.push(versionId);
        return options.versionsPublish
          ? options.versionsPublish(versionId)
          : versionRecord({ id: versionId, lifecycleStatus: 'published', publishedAt: '2026-11-28T11:00:00Z' });
      },
    },
    bindings: {
      async list(promptId) {
        calls.bindingsList.push(promptId);
        return options.bindingsList ? options.bindingsList(promptId) : pageData([bindingRecord()]);
      },
    },
  };
  return { apis, calls };
}

function listSourceFiles(directory) {
  const results = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...listSourceFiles(absolute));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(absolute);
    }
  }
  return results;
}

test('listDefinitions forwards server pagination and keyword search, then maps the page', async () => {
  const { apis, calls } = createApis({
    definitionsList: () => pageData([definitionRecord()], { page: 2, pageSize: 8, totalItems: '12', totalPages: 2 }),
  });
  const service = createEnterpriseAdminPromptsService(apis);

  const page = await service.listDefinitions({ page: 2, pageSize: 8, keyword: '  support  ' });

  assert.deepEqual(calls.definitionsList, [{ page: 2, pageSize: 8, q: 'support' }]);
  assert.equal(page.total, 12);
  assert.equal(page.page, 2);
  assert.equal(page.pageSize, 8);
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].id, 'prompt-1');
  assert.equal(page.items[0].name, 'Customer support');
  assert.equal(page.items[0].categoryCode, 'support');
  assert.deepEqual(page.items[0].tags, ['support', 'reply']);
  assert.equal(page.items[0].latestVersionId, 'version-1');
  assert.equal(page.items[0].publishedVersionId, null);
});

test('listDefinitions clamps unsafe paging input and omits a blank keyword', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPromptsService(apis);

  await service.listDefinitions({ page: 0, pageSize: 500, keyword: '   ' });

  assert.deepEqual(calls.definitionsList, [{ page: 1, pageSize: 100 }]);
});

test('createDefinition maps the command to the definition DTO plus an initial draft version', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPromptsService(apis);

  const created = await service.createDefinition({
    name: 'Customer Instructions',
    description: '  Reply policy  ',
    content: 'Be kind and precise.',
    category: '  cat-9  ',
  });

  assert.equal(calls.definitionsCreate.length, 1);
  const request = calls.definitionsCreate[0];
  assert.equal(request.name, 'Customer Instructions');
  assert.match(request.promptKey, /^customer-instructions-[0-9a-f]{8}$/u);
  assert.equal(request.description, 'Reply policy');
  assert.equal(request.categoryId, 'cat-9');
  assert.deepEqual(calls.versionsCreate, [['prompt-1', {
    versionNo: '1',
    title: 'Customer Instructions',
    content: 'Be kind and precise.',
  }]]);
  assert.equal(created.id, 'prompt-1');
  assert.equal(created.latestVersionId, 'version-1');
});

test('createDefinition rejects blank required content before calling the SDK', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPromptsService(apis);

  await assert.rejects(
    service.createDefinition({ name: '   ', content: 'Be kind.' }),
    (error) => error instanceof EnterpriseAdminPromptsValidationError,
  );
  await assert.rejects(
    service.createDefinition({ name: 'Named', content: '   ' }),
    (error) => error instanceof EnterpriseAdminPromptsValidationError,
  );
  assert.deepEqual(calls.definitionsCreate, []);
  assert.deepEqual(calls.versionsCreate, []);
});

test('publishVersion calls the version publish endpoint and verifies ownership', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPromptsService(apis);

  const published = await service.publishVersion('prompt-1', 'version-9');

  assert.deepEqual(calls.versionsPublish, ['version-9']);
  assert.equal(published.id, 'version-9');
  assert.equal(published.lifecycleStatus, 'published');
  assert.equal(published.publishedAt, '2026-11-28T11:00:00Z');
});

test('publishVersion rejects a version that belongs to another definition', async () => {
  const { apis } = createApis({
    versionsPublish: (versionId) => versionRecord({ id: versionId, promptId: 'prompt-other' }),
  });
  const service = createEnterpriseAdminPromptsService(apis);

  await assert.rejects(
    service.publishVersion('prompt-1', 'version-9'),
    (error) => error instanceof EnterpriseAdminPromptsValidationError,
  );
});

test('listVersions and listBindings project the generated page payloads', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminPromptsService(apis);

  const versions = await service.listVersions('prompt-1');
  const bindings = await service.listBindings('prompt-1');

  assert.deepEqual(calls.versionsList, ['prompt-1']);
  assert.deepEqual(calls.bindingsList, ['prompt-1']);
  assert.equal(versions.length, 1);
  assert.equal(versions[0].versionNo, '1');
  assert.equal(versions[0].content, 'Answer politely and cite the policy.');
  assert.equal(bindings.length, 1);
  assert.equal(bindings[0].bindingRole, 'system');
  assert.equal(bindings[0].priority, 10);
  assert.equal(bindings[0].enabled, true);
});

test('toEnterpriseAdminPromptKey derives a stable ASCII key for every name', () => {
  assert.equal(toEnterpriseAdminPromptKey('Customer Instructions'), toEnterpriseAdminPromptKey('Customer Instructions'));
  assert.match(toEnterpriseAdminPromptKey('Customer Instructions'), /^customer-instructions-[0-9a-f]{8}$/u);
  assert.match(toEnterpriseAdminPromptKey('客服回复规范'), /^prompt-[0-9a-f]{8}$/u);
});

test('parseEnterpriseAdminPromptDefinition normalizes scalar server fields', () => {
  const parsed = parseEnterpriseAdminPromptDefinition(definitionRecord({ status: 2, visibility: 1, latestVersionId: null }));
  assert.equal(parsed.status, '2');
  assert.equal(parsed.visibility, '1');
  assert.equal(parsed.latestVersionId, null);
  assert.throws(() => parseEnterpriseAdminPromptDefinition({}), EnterpriseAdminPromptsValidationError);
});

test('SDK failures are normalized into stable typed service error codes', async () => {
  const cases = [
    [{ code: 'UNAUTHORIZED' }, 'AUTH_REQUIRED'],
    [new Error('requires Access-Token before request dispatch'), 'AUTH_REQUIRED'],
    [{ code: 'FORBIDDEN', httpStatus: 403 }, 'PERMISSION_DENIED'],
    [{ code: 'NOT_FOUND', httpStatus: 404 }, 'NOT_FOUND'],
    [{ code: 'VALIDATION_ERROR', httpStatus: 400 }, 'VALIDATION_FAILED'],
    [{ code: 'CONFLICT', httpStatus: 409 }, 'CONFLICT'],
    [{ code: 'NETWORK_ERROR' }, 'NETWORK_FAILED'],
    [{ code: 'TIMEOUT' }, 'TIMEOUT'],
    [{ code: 'INTERNAL' }, 'SERVER_FAILED'],
    [new TypeError('unexpected failure'), 'SERVER_FAILED'],
  ];

  for (const [failure, expectedCode] of cases) {
    const { apis } = createApis({
      definitionsList: () => {
        throw failure;
      },
    });
    const service = createEnterpriseAdminPromptsService(apis);
    await assert.rejects(
      service.listDefinitions({ page: 1, pageSize: 8 }),
      (error) => error instanceof EnterpriseAdminPromptsServiceError && error.code === expectedCode,
      `expected ${expectedCode} for ${String(failure)}`,
    );
  }
});

test('production source stays on the generated SDK package entrypoint without raw transport', () => {
  const sources = listSourceFiles(SRC_ROOT);
  assert.ok(sources.length > 0);
  for (const sourcePath of sources) {
    const source = readFileSync(sourcePath, 'utf8');
    const relative = path.relative(PACKAGE_ROOT, sourcePath);
    assert.doesNotMatch(source, /\bfetch\s*\(/u, `${relative}: raw fetch is forbidden`);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, `${relative}: raw HTTP client is forbidden`);
    assert.doesNotMatch(source, /\bAuthorization\b/u, `${relative}: manual authorization headers are forbidden`);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, `${relative}: local business persistence is forbidden`);
    assert.doesNotMatch(source, /@sdkwork\/prompts-backend-sdk\//u, `${relative}: generated SDK subpath imports are forbidden`);
    assert.doesNotMatch(source, /\bgenerated\//u, `${relative}: generated transport imports are forbidden`);
    assert.doesNotMatch(source, /enterprise-admin-pc-shell/u, `${relative}: the shell package must not be a dependency`);
    assert.doesNotMatch(source, /\bmock\b|\bseed\b/iu, `${relative}: mock or seed business data is forbidden`);
  }
});

test('only the supported SDK package entrypoint is imported, and only as types', () => {
  const serviceSource = readFileSync(
    path.join(SRC_ROOT, 'services', 'enterpriseAdminPromptsService.ts'),
    'utf8',
  );
  assert.match(serviceSource, /^import type \{/u);
  assert.match(serviceSource, /\} from '@sdkwork\/prompts-backend-sdk';/u);
  const importLines = serviceSource.split(/\r?\n/u).filter((line) => line.includes('@sdkwork/prompts-backend-sdk'));
  assert.equal(importLines.length, 1);
  assert.doesNotMatch(serviceSource, /\bcreateClient\b|\bnew SdkworkPromptsBackendClient\b/u);
});

test('localized copy exists for both locales and keeps Han inside zh-CN only', () => {
  assert.equal(messagesFor('zh-CN'), instructionsZhCn);
  assert.equal(messagesFor('en-US'), instructionsEnUs);
  assert.deepEqual(Object.keys(instructionsZhCn).sort(), Object.keys(instructionsEnUs).sort());
  assert.equal(instructionsZhCn.locale, 'zh-CN');
  assert.equal(instructionsEnUs.locale, 'en-US');
  for (const [key, value] of Object.entries(instructionsEnUs)) {
    assert.equal(HAN_PATTERN.test(String(value)), false, `en-US copy "${key}" must not contain Han characters`);
  }

  for (const sourcePath of listSourceFiles(SRC_ROOT)) {
    if (sourcePath.includes(`${path.sep}i18n${path.sep}zh-CN${path.sep}`)) continue;
    assert.equal(
      HAN_PATTERN.test(readFileSync(sourcePath, 'utf8')),
      false,
      `${path.relative(PACKAGE_ROOT, sourcePath)}: Han copy must live under src/i18n/zh-CN`,
    );
  }
});

test('the instructions page renders live data through the injected service port', () => {
  const pageSource = readFileSync(
    path.join(SRC_ROOT, 'pages', 'AdminInstructionsPage.tsx'),
    'utf8',
  );
  for (const contract of [
    'export function AdminInstructionsPage({ service, locale }: AdminInstructionsPageProps)',
    'export interface AdminInstructionsPageProps',
    'service.listDefinitions(',
    'service.createDefinition(',
    'service.listVersions(',
    'service.publishVersion(',
    'pageSize: PAGE_SIZE',
    'const PAGE_SIZE = 8;',
    'SEARCH_DEBOUNCE_MS',
  ]) {
    assert.ok(pageSource.includes(contract), `missing page contract: ${contract}`);
  }
  assert.doesNotMatch(pageSource, /\bany\b/u, 'page source must not use any');
});
