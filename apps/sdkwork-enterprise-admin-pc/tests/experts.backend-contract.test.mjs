import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  parseEnterpriseExpert,
  parseEnterpriseExpertCollection,
  parseEnterpriseExpertDetail,
  parseEnterpriseExpertDivision,
  parseEnterpriseExpertPersona,
  parseEnterpriseExpertTeam,
} from '../packages/sdkwork-enterprise-admin-pc-admin-experts/src/services/enterpriseAdminExpertsService.ts';

/**
 * Frontend/backend alignment for the expert catalog (`sdkwork-agents`).
 *
 * This suite is the machine-checked half of the FE↔BE contract: it reads the
 * owning module's backend OpenAPI authority, the generated backend SDK the
 * console consumes, and the console service/parsers, then proves that
 *
 *   1. every expert operation the console calls is published by the owning
 *      module with the expected method, path, dual-token auth, and
 *      `ai.agents.read` permission;
 *   2. the generated SDK maps those paths and query parameters exactly;
 *   3. the generated response DTOs carry every field the console parsers read,
 *      and the parsers project a DTO built from that schema without inventing
 *      or dropping data.
 *
 * It intentionally reads the sibling module from the workspace, like
 * `tests/repository-contract.test.mjs` does for IAM and Settings. A route or
 * field rename in the owning module therefore fails here instead of surfacing
 * as a runtime 404 in the console.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_ROOT = path.resolve(APP_ROOT, '../../../sdkwork-agents');
const OPENAPI_PATH = path.join(
  MODULE_ROOT,
  'crates/sdkwork-intelligence-agents-service/specs/openapi/agents-backend-api.openapi.yaml',
);
const SDK_PACKAGE_ROOT = realpathSync(path.resolve(APP_ROOT, 'node_modules/@sdkwork/agents-backend-sdk'));
const SDK_ROOT = path.join(SDK_PACKAGE_ROOT, 'generated', 'server-openapi');
const SDK_API_PATH = path.join(SDK_ROOT, 'src/api/ai.ts');
const SDK_TYPES_ROOT = path.join(SDK_ROOT, 'src/types');
const SERVICE_PATH = path.join(
  APP_ROOT,
  'packages/sdkwork-enterprise-admin-pc-admin-experts/src/services/enterpriseAdminExpertsService.ts',
);

const openapi = readFileSync(OPENAPI_PATH, 'utf8').replaceAll('\r\n', '\n');
const sdkApi = readFileSync(SDK_API_PATH, 'utf8').replaceAll('\r\n', '\n');
const serviceSource = readFileSync(SERVICE_PATH, 'utf8').replaceAll('\r\n', '\n');

function operationBlock(pathName) {
  const header = `\n  ${pathName}:\n`;
  const start = openapi.indexOf(header);
  assert.ok(start >= 0, `${pathName} must be declared by the sdkwork-agents backend authority`);
  const bodyStart = start + header.length;
  const nextPath = openapi.indexOf('\n  /backend/v3/api/', bodyStart);
  const components = openapi.indexOf('\ncomponents:', bodyStart);
  assert.ok(components > bodyStart, 'the backend authority must declare a components section');
  return openapi.slice(bodyStart, nextPath >= 0 && nextPath < components ? nextPath : components);
}

function schemaBlock(schemaName) {
  const header = `\n    ${schemaName}:\n`;
  const start = openapi.indexOf(header);
  assert.ok(start >= 0, `${schemaName} must be declared by the sdkwork-agents backend authority`);
  const bodyStart = start + header.length;
  const next = openapi.slice(bodyStart).search(/\n {4}[A-Za-z][A-Za-z0-9]*:\n/u);
  assert.ok(next >= 0, `${schemaName} must be followed by another schema`);
  return openapi.slice(bodyStart, bodyStart + next);
}

function classBlock(className) {
  const header = `export class ${className} {`;
  const start = sdkApi.indexOf(header);
  assert.ok(start >= 0, `${className} must exist in the generated agents backend SDK`);
  const next = sdkApi.indexOf('\nexport class ', start + header.length);
  return sdkApi.slice(start, next < 0 ? sdkApi.length : next);
}

function interfaceProperties(typeFile) {
  const source = readFileSync(path.join(SDK_TYPES_ROOT, typeFile), 'utf8');
  return new Set(
    [...source.matchAll(/^\s{2}([A-Za-z][A-Za-z0-9]*)\??\s*:/gmu)].map((match) => match[1]),
  );
}

function assertProperties(typeFile, expected) {
  const properties = interfaceProperties(typeFile);
  for (const field of expected) {
    assert.ok(properties.has(field), `${typeFile} must declare the "${field}" field the console reads`);
  }
}

const EXPERT_OPERATIONS = [
  {
    path: '/backend/v3/api/ai/expert_divisions',
    operationId: 'agents.experts.divisions.list',
    response: 'ExpertDivisionListResponse',
    parameters: ['Page', 'PageSize', 'SearchQ'],
  },
  {
    path: '/backend/v3/api/ai/experts',
    operationId: 'agents.experts.list',
    response: 'ExpertListResponse',
    parameters: ['Page', 'PageSize', 'SearchQ'],
    inlineParameters: ['division'],
  },
  {
    path: '/backend/v3/api/ai/experts/{slug}',
    operationId: 'agents.experts.retrieve',
    response: 'ExpertDetailResponse',
    inlineParameters: ['slug', 'locale'],
    pathParameter: 'slug',
  },
  {
    path: '/backend/v3/api/ai/expert_teams',
    operationId: 'agents.expertTeams.list',
    response: 'ExpertTeamListResponse',
    parameters: ['Page', 'PageSize', 'SearchQ'],
    inlineParameters: ['locale'],
  },
  {
    path: '/backend/v3/api/ai/expert_personas',
    operationId: 'agents.expertPersonas.list',
    response: 'ExpertPersonaListResponse',
    parameters: ['Page', 'PageSize'],
    inlineParameters: ['locale'],
  },
  {
    path: '/backend/v3/api/ai/expert_collections',
    operationId: 'agents.expertCollections.list',
    response: 'ExpertCollectionListResponse',
    parameters: ['Page', 'PageSize', 'SearchQ'],
    inlineParameters: ['locale'],
  },
];

test('sdkwork-agents publishes every expert operation with dual-token auth and ai.agents.read', () => {
  for (const operation of EXPERT_OPERATIONS) {
    const block = operationBlock(operation.path);
    assert.match(block, new RegExp(`operationId: ${operation.operationId.replaceAll('.', '\\.')}`, 'u'));
    assert.match(block, /^ {4}get:$/mu, `${operation.path} must be a GET operation`);
    assert.match(block, /x-sdkwork-permission: ai\.agents\.read/u, `${operation.path} permission`);
    assert.match(block, /- AuthToken: \[\]/u, `${operation.path} AuthToken security`);
    assert.match(block, /AccessToken: \[\]/u, `${operation.path} AccessToken security`);
    assert.match(block, /x-sdkwork-tenant-scope: tenant/u, `${operation.path} tenant scope`);
    assert.ok(block.includes(`$ref: '#/components/schemas/${operation.response}'`), `${operation.path} response schema`);
    for (const parameter of operation.parameters ?? []) {
      assert.ok(
        block.includes(`$ref: '#/components/parameters/${parameter}'`),
        `${operation.path} must reuse the ${parameter} parameter`,
      );
    }
    for (const parameter of operation.inlineParameters ?? []) {
      assert.match(block, new RegExp(`name: ${parameter}\\n`, 'u'), `${operation.path} ${parameter} parameter`);
    }
    if (operation.pathParameter !== undefined) {
      assert.match(block, new RegExp(`name: ${operation.pathParameter}\\n\\s+in: path`, 'u'));
    }
  }
  assert.match(operationBlock('/backend/v3/api/ai/experts'), /name: division\n/u);
  assert.match(operationBlock('/backend/v3/api/ai/experts/{slug}'), /name: locale\n[\s\S]*?- zh-CN\n\s+- en-US/u);
});

test('the generated backend SDK maps the expert paths and query parameters', () => {
  assert.ok(sdkApi.includes('backendApiPath(`/ai/expert_divisions`)'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/experts`)'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/experts/${serializePathParameter(slug'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/expert_teams`)'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/expert_teams/${serializePathParameter(teamId'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/expert_personas`)'));
  assert.ok(sdkApi.includes('backendApiPath(`/ai/expert_collections`)'));

  const experts = classBlock('AiAgentsExpertsApi');
  for (const query of ['page', 'page_size', 'q', 'division']) {
    assert.ok(experts.includes(`name: '${query}'`), `experts list must send ${query}`);
  }
  assert.ok(experts.includes(`name: 'locale'`), 'experts retrieve must send locale');
  assert.match(experts, /sdkworkUnwrapKind: 'page'/u, 'the expert list must unwrap the page envelope');
  assert.match(experts, /sdkworkUnwrapKind: 'item'/u, 'the expert detail must unwrap the item envelope');

  // Expert call statistics ride the turn-usage summary/export operations:
  // application groups joined to catalog agents, department groups per
  // expert, and the bounded audited CSV export.
  const usageSummary = classBlock('AiAgentsUsageSummaryApi');
  for (const query of ['agent_id', 'application_id', 'from', 'to', 'group_by']) {
    assert.ok(usageSummary.includes(`name: '${query}'`), `AiAgentsUsageSummaryApi must send ${query}`);
  }
  assert.match(sdkApi, /groupBy\?: 'user' \| 'department' \| 'application'/u);
  const usageExports = classBlock('AiAgentsUsageExportsApi');
  assert.ok(usageExports.includes('backendApiPath(`/ai/usage/exports`)'), 'usage exports must map the exports path');

  for (const [className, queries] of [
    ['AiAgentsExpertsDivisionsApi', ['page', 'page_size', 'q']],
    ['AiAgentsExpertTeamsApi', ['page', 'page_size', 'q', 'locale']],
    ['AiAgentsExpertPersonasApi', ['page', 'page_size', 'locale']],
    ['AiAgentsExpertCollectionsApi', ['page', 'page_size', 'q', 'locale']],
  ]) {
    const block = classBlock(className);
    for (const query of queries) {
      assert.ok(block.includes(`name: '${query}'`), `${className} must send ${query}`);
    }
    assert.match(block, /sdkworkUnwrapKind: 'page'/u, `${className} must unwrap the page envelope`);
  }
});

test('the generated DTOs carry every field the console parsers read', () => {
  assertProperties('expert-record.ts', [
    'slug', 'agentId', 'name', 'nameEn', 'description', 'descriptionEn', 'emoji', 'divisionCode',
    'tags', 'usageCount', 'badgeCode', 'sortOrder', 'publishedAt',
  ]);
  assertProperties('expert-detail-record.ts', [
    'slug', 'agentId', 'name', 'nameEn', 'description', 'descriptionEn', 'emoji', 'divisionCode',
    'tags', 'usageCount', 'badgeCode', 'sortOrder', 'publishedAt',
    'persona', 'personaLocale', 'personaLocales', 'contentSha256',
  ]);
  assertProperties('expert-division-record.ts', ['code', 'name', 'nameEn', 'sortOrder', 'expertCount']);
  assertProperties('backend-agent-usage-summary.ts', ['turnCount', 'sessionCount', 'groups']);
  assertProperties('backend-agent-usage-group.ts', ['key', 'label', 'turnCount', 'sessionCount']);
  assertProperties('backend-agent-usage-export.ts', ['csv', 'rowCount', 'truncated']);
  assertProperties('expert-team-record.ts', [
    'teamId', 'avatarUri', 'name', 'description', 'tags', 'goal', 'constraints', 'deliveryRequirements',
    'examples', 'coordinatorMode', 'coordinatorTemplateId', 'coordinatorPrompt', 'locale', 'members',
  ]);
  assertProperties('expert-team-upsert-request.ts', ['teamId', 'divisionCode', 'avatarUri', 'name', 'members']);
  assertProperties('expert-team-member.ts', ['expertSlug', 'expertAgentId', 'duty', 'instructions']);
  assertProperties('expert-persona-record.ts', ['expertSlug', 'agentId', 'locale', 'persona', 'contentSha256']);
  assertProperties('expert-collection-record.ts', [
    'collectionCode', 'name', 'nameEn', 'description', 'descriptionEn', 'coverKey', 'sortOrder', 'experts',
  ]);
  assertProperties('expert-collection-member.ts', ['expertSlug', 'expertAgentId', 'label', 'labelEn']);
});

test('the console service calls the generated expert namespaces with the aligned arguments', () => {
  for (const call of [
    'apis.experts.list(',
    'apis.experts.retrieve(',
    'apis.experts.divisions.list(',
    'apis.expertTeams.list(',
    'apis.expertTeams.create(',
    'apis.expertTeams.retrieve(',
    'apis.expertTeams.update(',
    'apis.expertTeams.delete(',
    'apis.expertTeamRoles.update(',
    'apis.expertPersonas.list(',
    'apis.expertCollections.list(',
    'apis.usage.summary.retrieve(',
    'apis.usage.exports.create(',
  ]) {
    assert.ok(serviceSource.includes(call), `the experts service must call ${call}`);
  }
  assert.doesNotMatch(serviceSource, /\/backend\/v3\/api/u, 'the console must not build backend paths itself');
});

test('parsers project a DTO built from the owning module schema without inventing data', () => {
  const expertRecord = {
    slug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    name: 'Interface designer',
    nameEn: 'Interface designer',
    description: 'Designs interfaces.',
    descriptionEn: 'Designs interfaces.',
    emoji: '🎨',
    divisionCode: 'design',
    tags: ['ui', 'ux'],
    usageCount: 12,
    badgeCode: null,
    sortOrder: 3,
    publishedAt: null,
  };
  assert.deepEqual(parseEnterpriseExpert(expertRecord), expertRecord);

  const detailRecord = {
    ...expertRecord,
    persona: '# Interface designer',
    personaLocale: 'en-US',
    personaLocales: ['zh-CN', 'en-US'],
    contentSha256: 'a'.repeat(64),
  };
  assert.deepEqual(parseEnterpriseExpertDetail(detailRecord), detailRecord);

  const divisionRecord = { code: 'expert-design', name: 'Design', nameEn: 'Design', sortOrder: 1, expertCount: 2 };
  assert.deepEqual(parseEnterpriseExpertDivision(divisionRecord), divisionRecord);

  const teamRecord = {
    teamId: 'team-product',
    divisionCode: 'design',
    avatarUri: 'drive://spaces/space-1/nodes/avatar-1',
    name: 'Product review team',
    description: 'Reviews product plans.',
    tags: ['product'],
    goal: 'Approve the plan.',
    constraints: 'Review only.',
    deliveryRequirements: 'One decision.',
    examples: ['Review this plan.'],
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    coordinatorPrompt: '',
    allowedRoleCodes: ['org_admin'],
    locale: 'en-US',
    members: [{ expertSlug: 'design-ui', expertAgentId: 'agent.expert.design-ui', duty: 'UX', instructions: 'Check flows.' }],
  };
  assert.deepEqual(parseEnterpriseExpertTeam(teamRecord), teamRecord);

  const personaRecord = {
    expertSlug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    locale: 'en-US',
    persona: '# Interface designer',
    contentSha256: 'b'.repeat(64),
  };
  assert.deepEqual(parseEnterpriseExpertPersona(personaRecord), personaRecord);

  const collectionRecord = {
    collectionCode: 'market-featured',
    name: 'Featured experts',
    nameEn: 'Featured experts',
    description: 'Editorial picks.',
    descriptionEn: 'Editorial picks.',
    coverKey: 'market-featured',
    sortOrder: 5,
    experts: [{ expertSlug: 'design-ui', expertAgentId: 'agent.expert.design-ui', label: 'Interface designer', labelEn: 'Interface designer' }],
  };
  assert.deepEqual(parseEnterpriseExpertCollection(collectionRecord), collectionRecord);
});

test('the page envelope the SDK unwraps declares items and the page metadata the service reads', () => {
  const pageData = schemaBlock('SdkWorkPageData');
  assert.match(pageData, /items:/u);
  assert.match(pageData, /pageInfo:/u);
  const pageInfo = schemaBlock('PageInfo');
  for (const field of ['mode', 'page', 'pageSize', 'totalItems', 'totalPages', 'nextCursor', 'hasMore']) {
    assert.match(pageInfo, new RegExp(`\\n {8}${field}:`, 'u'), `PageInfo must declare ${field}`);
  }
  const listResponse = schemaBlock('ExpertListResponse');
  assert.match(listResponse, /SdkWorkPageData/u);
  assert.match(listResponse, /ExpertRecord/u);
  const detailResponse = schemaBlock('ExpertDetailResponse');
  assert.match(detailResponse, /SdkWorkResourceData/u);
  assert.match(detailResponse, /ExpertDetailRecord/u);
});
