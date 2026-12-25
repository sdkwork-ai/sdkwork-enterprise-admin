import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  createEnterpriseAdminSessionManagementService,
} from '../src/services/enterpriseAdminSessionManagementService.ts';
import {
  EnterpriseAdminAgentsServiceError,
  EnterpriseAdminAgentsValidationError,
} from '../src/services/enterpriseAdminAgentsService.ts';
import { sessionManagementZhCn } from '../src/i18n/zh-CN/enterprise/agents/session-management/page.ts';
import { sessionManagementEnUs } from '../src/i18n/en-US/enterprise/agents/session-management/page.ts';

const serviceSource = readFileSync(new URL('../src/services/enterpriseAdminSessionManagementService.ts', import.meta.url), 'utf8');
const pageSource = readFileSync(new URL('../src/pages/SessionManagementPage.tsx', import.meta.url), 'utf8');
const cardSource = readFileSync(new URL('../src/pages/sessionMessageCard.tsx', import.meta.url), 'utf8');
const markdownSource = readFileSync(new URL('../src/pages/sessionMarkdown.tsx', import.meta.url), 'utf8');
const stylesSource = readFileSync(new URL('../src/pages/sessionManagement.css', import.meta.url), 'utf8');
const packageManifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const componentSpec = JSON.parse(readFileSync(new URL('../specs/component.spec.json', import.meta.url), 'utf8'));

function sessionRecord(overrides = {}) {
  return {
    id: '1',
    sessionId: 'session.one',
    tenantId: '1',
    organizationId: '2',
    agentId: 'agent.one',
    ownerUserId: '101',
    sessionKind: 'assistant',
    entrySurface: 'pc',
    sourceModule: 'enterprise-admin',
    title: 'Quarterly planning',
    status: 'active',
    itemCount: '2',
    lastItemSequence: '2',
    totalInputTokens: '120',
    totalOutputTokens: '240',
    createdBy: '101',
    updatedBy: '101',
    version: '1',
    createdAt: '2026-11-28T10:00:00.000Z',
    updatedAt: '2026-11-28T10:05:00.000Z',
    lastItemAt: '2026-11-28T10:04:00.000Z',
    closedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

function itemRecord(overrides = {}) {
  return {
    tenantId: '1',
    organizationId: '2',
    sessionId: 'session.one',
    itemId: 'item.one',
    kind: 'assistant_output',
    content: 'Hello **world**',
    contentType: 'text/markdown',
    status: 'completed',
    sequence: '2',
    inputTokens: '12',
    outputTokens: '24',
    modelId: 'model.one',
    providerId: 'provider.one',
    toolName: null,
    toolCallId: null,
    toolArguments: null,
    toolResult: null,
    parentItemId: null,
    turnId: 'turn.one',
    driveRefs: [],
    createdBy: '101',
    version: '1',
    createdAt: '2026-11-28T10:00:10.000Z',
    updatedAt: '2026-11-28T10:00:11.000Z',
    completedAt: '2026-11-28T10:00:11.000Z',
    redactedAt: null,
    ...overrides,
  };
}

function page(items, pageInfo = {}) {
  return {
    items,
    pageInfo: {
      mode: 'cursor',
      pageSize: 50,
      nextCursor: null,
      hasMore: false,
      ...pageInfo,
    },
  };
}

function createApis(handlers = {}) {
  const calls = [];
  const apis = {
    organizationSessions: {
      list: handlers.listOrganization ?? (async (params) => {
        calls.push(['organizationSessions.list', params]);
        return page([sessionRecord()]);
      }),
    },
    sessions: {
      retrieve: handlers.retrieve ?? (async (agentId, sessionId) => {
        calls.push(['sessions.retrieve', agentId, sessionId]);
        return sessionRecord({ sessionId, agentId });
      }),
    },
    sessionItems: {
      list: handlers.listSessionItems ?? (async (agentId, sessionId, params) => {
        calls.push(['sessionItems.list', agentId, sessionId, params]);
        return page([itemRecord()]);
      }),
    },
    agents: {
      list: handlers.listAgents ?? (async (params) => {
        calls.push(['agents.list', params]);
        return page([{ agentId: 'agent.one', code: 'one', displayName: 'Support Agent', description: 'Answers questions', status: 'active', visibility: 'organization' }], { mode: 'offset', totalItems: '1', page: 1, pageSize: 100 });
      }),
    },
  };
  return { apis, calls };
}

test('listOrganizationSessions forwards member, agent, keyword, status, archive, cursor and parses sessions', async () => {
  const { apis, calls } = createApis({
    listOrganization: async (params) => {
      calls.push(['organizationSessions.list', params]);
      return page([sessionRecord()], { nextCursor: 'cursor-2', hasMore: true });
    },
  });
  const service = createEnterpriseAdminSessionManagementService(apis);
  const controller = new AbortController();
  const result = await service.listOrganizationSessions({
    ownerUserId: '101',
    agentId: 'agent.one',
    keyword: '  planning ',
    status: 'active',
    includeArchived: true,
    pageSize: 30,
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], ['organizationSessions.list', {
    pageSize: 30,
    ownerUserId: '101',
    agentId: 'agent.one',
    q: 'planning',
    status: 'active',
    includeArchived: true,
  }]);
  assert.equal(calls[0][1].cursor, undefined);
  assert.equal(result.nextCursor, 'cursor-2');
  assert.equal(result.hasMore, true);
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.items[0], {
    sessionId: 'session.one',
    agentId: 'agent.one',
    ownerUserId: '101',
    title: 'Quarterly planning',
    status: 'active',
    sessionKind: 'assistant',
    entrySurface: 'pc',
    sourceModule: 'enterprise-admin',
    itemCount: 2,
    totalInputTokens: 120,
    totalOutputTokens: 240,
    startedAt: '2026-11-28T10:00:00.000Z',
    updatedAt: '2026-11-28T10:05:00.000Z',
    lastItemAt: '2026-11-28T10:04:00.000Z',
    closedAt: null,
    archivedAt: null,
  });
});

test('listOrganizationSessions forwards cursor and rejects invalid page sizes before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminSessionManagementService(apis);
  await service.listOrganizationSessions({ cursor: 'cursor-2', pageSize: 20 });
  assert.equal(calls[0][1].cursor, 'cursor-2');
  assert.equal(calls[0][1].ownerUserId, undefined);
  await assert.rejects(service.listOrganizationSessions({ pageSize: 0 }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listOrganizationSessions({ pageSize: 201 }), EnterpriseAdminAgentsValidationError);
  assert.equal(calls.length, 1);
});

test('retrieveSession validates identifiers and maps one session', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminSessionManagementService(apis);
  const session = await service.retrieveSession('agent.one', 'session.one');
  assert.equal(session.sessionId, 'session.one');
  assert.equal(calls[0][0], 'sessions.retrieve');
  await assert.rejects(service.retrieveSession(' ', 'session.one'), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.retrieveSession('agent.one', ''), EnterpriseAdminAgentsValidationError);
});

test('listSessionMessages requests newest sequence pages and projects tool arguments, results, and drive refs', async () => {
  const driveRef = {
    resourceRole: 'generated_output',
    driveSpaceId: 'space-1',
    driveNodeId: 'node-1',
    mediaResourceId: 'media-1',
    objectBlobId: null,
    resourceHash: 'sha256:abc',
    altText: 'Quarterly report',
    sortOrder: 0,
    status: 'active',
    createdBy: '101',
    createdAt: '2026-11-28T10:00:10.000Z',
    updatedAt: '2026-11-28T10:00:10.000Z',
  };
  const { apis, calls } = createApis({
    listSessionItems: async (agentId, sessionId, params) => {
      calls.push(['sessionItems.list', agentId, sessionId, params]);
      return page([
        itemRecord({
          itemId: 'item.two',
          kind: 'tool_result',
          sequence: '2',
          toolName: 'search',
          toolCallId: 'call-1',
          toolResult: { matches: 2 },
          driveRefs: [driveRef],
        }),
        itemRecord({ itemId: 'item.one', kind: 'tool_call', sequence: '1', toolName: 'search', toolArguments: { query: 'plan' } }),
      ], { nextCursor: 'older-1', hasMore: true });
    },
  });
  const service = createEnterpriseAdminSessionManagementService(apis);
  const result = await service.listSessionMessages('agent.one', 'session.one', { cursor: 'newest-1', pageSize: 50 });

  assert.deepEqual(calls[0], ['sessionItems.list', 'agent.one', 'session.one', { pageSize: 50, sort: '-sequence', cursor: 'newest-1' }]);
  assert.deepEqual(result.items.map((item) => item.itemId), ['item.one', 'item.two']);
  assert.deepEqual(result.items[0].toolArguments, { query: 'plan' });
  assert.deepEqual(result.items[1].toolResult, { matches: 2 });
  assert.deepEqual(result.items[1].driveRefs, [{
    resourceRole: 'generated_output',
    driveSpaceId: 'space-1',
    driveNodeId: 'node-1',
    mediaResourceId: 'media-1',
    objectBlobId: null,
    resourceHash: 'sha256:abc',
    altText: 'Quarterly report',
    sortOrder: 0,
    status: 'active',
  }]);
  assert.equal(result.nextCursor, 'older-1');
  assert.equal(result.hasMore, true);
});

test('listAgentDirectory walks bounded pages, deduplicates agents and falls back to code or id', async () => {
  const pages = [
    page([
      { agentId: 'agent.one', code: 'one', displayName: 'Support Agent', status: 'active', visibility: 'organization' },
      { agentId: 'agent.two', code: 'two', displayName: '   ', status: 'active', visibility: 'organization' },
    ], { mode: 'offset', totalItems: '3', page: 1, pageSize: 2 }),
    page([
      { agentId: 'agent.one', code: 'one', displayName: 'Support Agent', status: 'active', visibility: 'organization' },
      { agentId: 'agent.three', code: 'three', displayName: 'Sales Agent', status: 'draft', visibility: 'private', description: 'Sales helper' },
    ], { mode: 'offset', totalItems: '3', page: 2, pageSize: 2, hasMore: false }),
  ];
  const { apis } = createApis({
    listAgents: async () => pages.shift() ?? page([], { mode: 'offset', totalItems: '3' }),
  });
  const service = createEnterpriseAdminSessionManagementService(apis);
  const agents = await service.listAgentDirectory();
  assert.deepEqual(agents.map((agent) => [agent.agentId, agent.name]), [
    ['agent.three', 'Sales Agent'],
    ['agent.one', 'Support Agent'],
    ['agent.two', 'two'],
  ]);
  assert.equal(agents.find((agent) => agent.agentId === 'agent.three')?.description, 'Sales helper');
});

test('session management service normalizes generated SDK failures', async () => {
  const reason = Object.assign(new Error('forbidden'), { httpStatus: 403 });
  const { apis } = createApis({ listOrganization: async () => { throw reason; } });
  const service = createEnterpriseAdminSessionManagementService(apis);
  await assert.rejects(service.listOrganizationSessions({ pageSize: 20 }), (error) => {
    assert.ok(error instanceof EnterpriseAdminAgentsServiceError);
    assert.equal(error.code, 'PERMISSION_DENIED');
    assert.equal(error.cause, reason);
    return true;
  });
});

test('session-management production source obeys SDK and transport boundaries', () => {
  const forbidden = [
    'fetch(',
    'XMLHttpRequest',
    'axios',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'Authorization',
    'generated/server-openapi',
    '/src/http/',
    '/src/api/',
    '@sdkwork/enterprise-admin-pc-shell',
    '@sdkwork/agents-app-sdk',
  ];
  for (const source of [serviceSource, pageSource, cardSource, markdownSource, stylesSource]) {
    for (const fragment of forbidden) {
      assert.ok(!source.includes(fragment), `Forbidden source fragment: ${fragment}`);
    }
  }
  assert.ok(serviceSource.includes("from '@sdkwork/agents-backend-sdk'"));
  assert.ok(!pageSource.includes('@sdkwork/agents-backend-sdk'));
  assert.ok(serviceSource.includes('apis.organizationSessions.list'));
  assert.ok(serviceSource.includes('apis.sessionItems.list'));
  assert.ok(serviceSource.includes('apis.agents.list'));
  assert.ok(pageSource.includes('service.listOrganizationSessions'));
  assert.ok(pageSource.includes('service.listSessionMessages'));
  assert.ok(pageSource.includes('service.retrieveSession'));
  assert.ok(pageSource.includes('organizationPort.listMembers'));
  assert.ok(cardSource.includes('SessionMarkdown'));
  assert.ok(!cardSource.includes('dangerouslySetInnerHTML'));
});

test('session-management copy keeps zh-CN and en-US parity with localized-only Chinese', () => {
  assert.deepEqual(Object.keys(sessionManagementEnUs).sort(), Object.keys(sessionManagementZhCn).sort());
  assert.ok(Object.keys(sessionManagementZhCn).length > 90);
  for (const [key, value] of Object.entries(sessionManagementZhCn)) {
    assert.ok(value.trim().length > 0, `Empty zh-CN copy: ${key}`);
    assert.ok(sessionManagementEnUs[key].trim().length > 0, `Empty en-US copy: ${key}`);
  }
  assert.equal(sessionManagementZhCn.locale, 'zh-CN');
  assert.equal(sessionManagementEnUs.locale, 'en-US');
  assert.doesNotMatch(JSON.stringify(sessionManagementEnUs), /\p{Script=Han}/u);
  for (const source of [serviceSource, pageSource, cardSource, markdownSource, stylesSource]) {
    assert.doesNotMatch(source, /\p{Script=Han}/u);
  }
  assert.doesNotMatch(stylesSource, /font-size:\s*(?:9|10)(?:\.\d+)?px\b/u, 'metadata typography floor is 11px');
});

test('session-management page, service and copy catalogs are published package entrypoints', () => {
  assert.equal(packageManifest.exports['./session-management'].types, './src/pages/SessionManagementPage.tsx');
  assert.ok(componentSpec.contracts.publicExports.includes('./session-management'));
  assert.ok(componentSpec.contracts.providedPorts.some((port) => port.name === 'enterprise-admin-session-management-page' && port.export === './session-management'));
  assert.ok(componentSpec.contracts.providedPorts.some((port) => port.name === 'enterprise-admin-session-management-service' && port.export === '.'));
  assert.ok(componentSpec.contracts.sdkDependencies.some((dependency) => dependency.packageName === '@sdkwork/agents-backend-sdk'));
});
