import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  createEnterpriseAdminAgentsSessionService,
  ENTERPRISE_ADMIN_SESSION_STATUSES,
} from '../src/services/enterpriseAdminAgentsSessionService.ts';
import {
  EnterpriseAdminAgentsServiceError,
  EnterpriseAdminAgentsValidationError,
} from '../src/services/enterpriseAdminAgentsService.ts';
import { conversationLogsZhCn } from '../src/i18n/zh-CN/enterprise/agents/conversation-logs/page.ts';
import { conversationLogsEnUs } from '../src/i18n/en-US/enterprise/agents/conversation-logs/page.ts';

const sessionServiceSource = readFileSync(new URL('../src/services/enterpriseAdminAgentsSessionService.ts', import.meta.url), 'utf8');
const conversationLogsPageSource = readFileSync(new URL('../src/pages/ConversationLogsPage.tsx', import.meta.url), 'utf8');
const conversationLogsStylesSource = readFileSync(new URL('../src/pages/conversationLogs.css', import.meta.url), 'utf8');
const manifestSource = readFileSync(new URL('../src/i18n/manifest.ts', import.meta.url), 'utf8');
const packageManifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const componentSpec = JSON.parse(readFileSync(new URL('../specs/component.spec.json', import.meta.url), 'utf8'));

function createSessionRecord(overrides = {}) {
  return {
    sessionId: 'session-1',
    tenantId: '1',
    organizationId: '2',
    agentId: 'agent-1',
    ownerUserId: '101',
    sessionKind: 'assistant',
    entrySurface: 'pc',
    sourceModule: 'enterprise-admin',
    title: 'Support onboarding',
    status: 'active',
    itemCount: '4',
    lastItemSequence: '4',
    totalInputTokens: '120',
    totalOutputTokens: '240',
    createdBy: '101',
    updatedBy: '101',
    version: '1',
    createdAt: '2026-11-28T10:00:00.000Z',
    updatedAt: '2026-11-28T10:05:00.000Z',
    ...overrides,
  };
}

function createItemRecord(overrides = {}) {
  return {
    tenantId: '1',
    organizationId: '2',
    sessionId: 'session-1',
    itemId: 'item-1',
    kind: 'user_input',
    content: 'How do I invite a member?',
    contentType: 'text/plain',
    status: 'completed',
    sequence: '1',
    inputTokens: '12',
    outputTokens: '0',
    driveRefs: [],
    createdBy: '101',
    version: '1',
    createdAt: '2026-11-28T10:00:10.000Z',
    updatedAt: '2026-11-28T10:00:11.000Z',
    ...overrides,
  };
}

function createTurnRecord(overrides = {}) {
  return {
    turnId: 'turn-1',
    tenantId: '1',
    organizationId: '2',
    sessionId: 'session-1',
    agentId: 'agent-1',
    ownerUserId: '101',
    idempotencyKey: 'idem-1',
    payloadHash: 'a'.repeat(64),
    requestItemId: 'item-1',
    responseItemId: 'item-2',
    turnMode: 'interactive',
    status: 'completed',
    inputTokens: '12',
    outputTokens: '24',
    cachedTokens: '0',
    attemptCount: 1,
    maxAttempts: 3,
    availableAt: '2026-11-28T10:00:10.000Z',
    fencingToken: '0',
    version: '1',
    createdAt: '2026-11-28T10:00:10.000Z',
    updatedAt: '2026-11-28T10:00:14.000Z',
    startedAt: '2026-11-28T10:00:11.000Z',
    ...overrides,
  };
}

function cursorPage(items, overrides = {}) {
  return { items, pageInfo: { mode: 'cursor', pageSize: 200, hasMore: false, ...overrides } };
}

function createSessionApis(handlers = {}) {
  const calls = [];
  const call = (operation, ...args) => calls.push([operation, ...args]);
  const sessionList = handlers.listSessions ?? (() => cursorPage([createSessionRecord()]));
  const apis = {
    sessions: {
      async list(agentId, params, options) {
        call('sessions.list', agentId, params, options);
        return sessionList(agentId, params, options);
      },
      async retrieve(agentId, sessionId, options) {
        call('sessions.retrieve', agentId, sessionId, options);
        return handlers.retrieveSession ? handlers.retrieveSession(agentId, sessionId, options) : createSessionRecord({ sessionId });
      },
    },
    sessionItems: {
      async list(agentId, sessionId, params, options) {
        call('sessionItems.list', agentId, sessionId, params, options);
        return handlers.listSessionItems ? handlers.listSessionItems(agentId, sessionId, params, options) : cursorPage([createItemRecord()]);
      },
    },
    turns: {
      async list(agentId, sessionId, params, options) {
        call('turns.list', agentId, sessionId, params, options);
        return handlers.listTurns ? handlers.listTurns(agentId, sessionId, params, options) : cursorPage([createTurnRecord()]);
      },
    },
  };
  return { apis, calls };
}

test('session list reads every cursor page, filters keyword and status, and slices the requested page', async () => {
  const records = [
    createSessionRecord(),
    createSessionRecord({
      sessionId: 'session-2',
      ownerUserId: '102',
      title: 'Billing question',
      status: 'closed',
      createdAt: '2026-11-29T11:00:00.000Z',
      updatedAt: '2026-11-29T11:10:00.000Z',
    }),
    createSessionRecord({
      sessionId: 'session-3',
      ownerUserId: '103',
      title: 'Support renewal',
      status: 'active',
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:10:00.000Z',
    }),
  ];
  const { apis, calls } = createSessionApis({
    listSessions: (agentId, params) => params.cursor === undefined
      ? cursorPage([records[0], records[1]], { nextCursor: 'cursor-2', hasMore: true })
      : cursorPage([records[2]]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  const result = await service.listSessions({ agentId: ' agent-1 ', keyword: ' SUPPORT ', status: 'active', page: 2, pageSize: 1 });

  assert.deepEqual(calls, [
    ['sessions.list', 'agent-1', { pageSize: 200 }, {}],
    ['sessions.list', 'agent-1', { pageSize: 200, cursor: 'cursor-2' }, {}],
  ]);
  assert.equal(result.total, 2);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 1);
  assert.deepEqual(result.items, [
    {
      sessionId: 'session-1',
      agentId: 'agent-1',
      ownerUserId: '101',
      title: 'Support onboarding',
      status: 'active',
      sessionKind: 'assistant',
      entrySurface: 'pc',
      sourceModule: 'enterprise-admin',
      itemCount: 4,
      totalInputTokens: 120,
      totalOutputTokens: 240,
      startedAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:05:00.000Z',
      lastItemAt: null,
      closedAt: null,
      archivedAt: null,
    },
  ]);
});

test('session list orders newest first and reports the exact filtered total without filters', async () => {
  const records = [
    createSessionRecord(),
    createSessionRecord({
      sessionId: 'session-2',
      title: 'Billing question',
      createdAt: '2026-11-29T11:00:00.000Z',
      updatedAt: '2026-11-29T11:10:00.000Z',
    }),
  ];
  const { apis } = createSessionApis({ listSessions: () => cursorPage(records) });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  const result = await service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 8 });

  assert.deepEqual(result.items.map((session) => session.sessionId), ['session-2', 'session-1']);
  assert.equal(result.total, 2);
});

test('session list deduplicates overlapping cursor pages by session id', async () => {
  const record = createSessionRecord();
  const { apis } = createSessionApis({
    listSessions: (agentId, params) => params.cursor === undefined
      ? cursorPage([record], { nextCursor: 'cursor-2', hasMore: true })
      : cursorPage([record]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  const result = await service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 8 });

  assert.equal(result.total, 1);
  assert.equal(result.items.length, 1);
});

test('session list requires an agent scope and valid page bounds before dispatch', async () => {
  const { apis, calls } = createSessionApis();
  const service = createEnterpriseAdminAgentsSessionService(apis);

  await assert.rejects(service.listSessions({ agentId: '   ', page: 1, pageSize: 8 }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 0, pageSize: 8 }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 0 }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 201 }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 1.5, pageSize: 8 }), EnterpriseAdminAgentsValidationError);
  assert.equal(calls.length, 0);
});

test('retrieveSession projects the SDK session record and forwards the abort signal', async () => {
  const { apis, calls } = createSessionApis({
    retrieveSession: () => createSessionRecord({ sessionId: 'session-7', lastItemAt: '2026-11-28T10:06:00.000Z', closedAt: '2026-11-28T11:00:00.000Z' }),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);
  const controller = new AbortController();

  const result = await service.retrieveSession('agent-1', 'session-7', controller.signal);

  assert.deepEqual(calls, [['sessions.retrieve', 'agent-1', 'session-7', { signal: controller.signal }]]);
  assert.equal(result.sessionId, 'session-7');
  assert.equal(result.itemCount, 4);
  assert.equal(result.lastItemAt, '2026-11-28T10:06:00.000Z');
  assert.equal(result.closedAt, '2026-11-28T11:00:00.000Z');

  await service.retrieveSession('agent-1', 'session-7');
  assert.deepEqual(calls[1], ['sessions.retrieve', 'agent-1', 'session-7', undefined]);
});

test('retrieveSession rejects an empty session id before dispatch', async () => {
  const { apis, calls } = createSessionApis();
  const service = createEnterpriseAdminAgentsSessionService(apis);

  await assert.rejects(service.retrieveSession('agent-1', '  '), EnterpriseAdminAgentsValidationError);
  assert.equal(calls.length, 0);
});

test('listSessionItems follows cursors, sorts by sequence, slices pages, and maps tokens', async () => {
  const records = [
    createItemRecord({ itemId: 'item-2', kind: 'assistant_output', sequence: '2', content: null, outputTokens: '24' }),
    createItemRecord({ itemId: 'item-1', sequence: '1' }),
    createItemRecord({ itemId: 'item-3', kind: 'tool_call', sequence: '3', toolName: 'search', status: 'failed' }),
  ];
  const { apis, calls } = createSessionApis({
    listSessionItems: (agentId, sessionId, params) => params.cursor === undefined
      ? cursorPage([records[0], records[1]], { nextCursor: 'items-2', hasMore: true })
      : cursorPage([records[2]]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);
  const controller = new AbortController();

  const result = await service.listSessionItems('agent-1', 'session-1', { page: 2, pageSize: 2, signal: controller.signal });

  assert.deepEqual(calls, [
    ['sessionItems.list', 'agent-1', 'session-1', { pageSize: 200, sort: 'sequence' }, { signal: controller.signal }],
    ['sessionItems.list', 'agent-1', 'session-1', { pageSize: 200, sort: 'sequence', cursor: 'items-2' }, { signal: controller.signal }],
  ]);
  assert.equal(result.total, 3);
  assert.deepEqual(result.items, [{
    itemId: 'item-3',
    sessionId: 'session-1',
    kind: 'tool_call',
    status: 'failed',
    sequence: 3,
    content: 'How do I invite a member?',
    contentType: 'text/plain',
    modelId: null,
    providerId: null,
    toolName: 'search',
    toolCallId: null,
    toolArguments: null,
    toolResult: null,
    parentItemId: null,
    driveRefs: [],
    turnId: null,
    inputTokens: 12,
    outputTokens: 0,
    createdAt: '2026-11-28T10:00:10.000Z',
    completedAt: null,
    redactedAt: null,
  }]);
});

test('listSessionItems maps nullable content to an explicit null instead of empty text', async () => {
  const { apis } = createSessionApis({
    listSessionItems: () => cursorPage([createItemRecord({ content: null, contentType: null, parentItemId: null })]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  const result = await service.listSessionItems('agent-1', 'session-1', { page: 1, pageSize: 8 });

  assert.equal(result.items[0].content, null);
  assert.equal(result.items[0].contentType, null);
});

test('listTurns follows cursors, sorts oldest first, and maps usage fields', async () => {
  const records = [
    createTurnRecord({ turnId: 'turn-2', createdAt: '2026-11-28T10:01:00.000Z', errorCode: 'PROVIDER_TIMEOUT', status: 'failed', finishReason: null }),
    createTurnRecord({ turnId: 'turn-1' }),
  ];
  const { apis, calls } = createSessionApis({
    listTurns: (agentId, sessionId, params) => params.cursor === undefined
      ? cursorPage([records[0]], { nextCursor: 'turns-2', hasMore: true })
      : cursorPage([records[1]]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  const result = await service.listTurns('agent-1', 'session-1', { page: 1, pageSize: 8 });

  assert.deepEqual(calls, [
    ['turns.list', 'agent-1', 'session-1', { pageSize: 200 }, {}],
    ['turns.list', 'agent-1', 'session-1', { pageSize: 200, cursor: 'turns-2' }, {}],
  ]);
  assert.equal(result.total, 2);
  assert.deepEqual(result.items.map((turn) => turn.turnId), ['turn-1', 'turn-2']);
  assert.deepEqual(result.items[1], {
    turnId: 'turn-2',
    sessionId: 'session-1',
    agentId: 'agent-1',
    ownerUserId: '101',
    turnMode: 'interactive',
    status: 'failed',
    modelId: null,
    providerId: null,
    inputTokens: 12,
    outputTokens: 24,
    cachedTokens: 0,
    finishReason: null,
    errorCode: 'PROVIDER_TIMEOUT',
    attemptCount: 1,
    createdAt: '2026-11-28T10:01:00.000Z',
    startedAt: '2026-11-28T10:00:11.000Z',
    completedAt: null,
  });
});

test('session service rejects unsupported enum values and numeric payloads from the SDK', async () => {
  const { apis } = createSessionApis({
    listSessions: () => cursorPage([createSessionRecord({ status: 'deleted', itemCount: 'not-a-number' })]),
  });
  const service = createEnterpriseAdminAgentsSessionService(apis);

  await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 8 }), EnterpriseAdminAgentsValidationError);

  const { apis: numericApis } = createSessionApis({
    listSessions: () => cursorPage([createSessionRecord({ itemCount: 'not-a-number' })]),
  });
  await assert.rejects(createEnterpriseAdminAgentsSessionService(numericApis).listSessions({ agentId: 'agent-1', page: 1, pageSize: 8 }), EnterpriseAdminAgentsValidationError);
});

const serviceErrorCases = [
  { name: '401', reason: Object.assign(new Error('unauthorized'), { problem: { status: 401 } }), code: 'AUTH_REQUIRED' },
  { name: '403', reason: Object.assign(new Error('forbidden'), { httpStatus: 403 }), code: 'PERMISSION_DENIED' },
  { name: '404', reason: Object.assign(new Error('missing'), { code: 'NOT_FOUND' }), code: 'NOT_FOUND' },
  { name: '400', reason: Object.assign(new Error('invalid'), { code: 'VALIDATION_ERROR' }), code: 'VALIDATION_FAILED' },
  { name: '409', reason: Object.assign(new Error('conflict'), { httpStatus: 409 }), code: 'CONFLICT' },
  { name: 'NETWORK_ERROR', reason: Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }), code: 'NETWORK_FAILED' },
  { name: 'TIMEOUT', reason: Object.assign(new Error('deadline exceeded'), { code: 'TIMEOUT' }), code: 'TIMEOUT' },
  { name: 'unknown', reason: new Error('boom'), code: 'SERVER_FAILED' },
];

for (const errorCase of serviceErrorCases) {
  test(`session service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createSessionApis({
      listSessions: () => { throw errorCase.reason; },
    });
    const service = createEnterpriseAdminAgentsSessionService(apis);

    await assert.rejects(service.listSessions({ agentId: 'agent-1', page: 1, pageSize: 8 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.ok(reason.message.length > 0);
      return true;
    });
  });
}

test('session service exposes the backend session status filter set', () => {
  assert.deepEqual(ENTERPRISE_ADMIN_SESSION_STATUSES, ['active', 'idle', 'closed', 'archived']);
});

test('conversation-logs production source has no raw transport, local persistence, or generated imports', () => {
  const sources = [sessionServiceSource, conversationLogsPageSource, conversationLogsStylesSource, manifestSource];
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
  for (const source of sources) {
    for (const fragment of forbidden) {
      assert.ok(!source.includes(fragment), `Forbidden source fragment: ${fragment}`);
    }
  }
  assert.ok(sessionServiceSource.includes("from '@sdkwork/agents-backend-sdk'"));
  assert.ok(!conversationLogsPageSource.includes('@sdkwork/agents-backend-sdk'));
  assert.ok(!sessionServiceSource.includes('@sdkwork/agents-app-sdk'));
  assert.ok(conversationLogsPageSource.includes('const RECORD_PAGE_SIZE = 20;'));
  assert.ok(conversationLogsPageSource.includes('service.listSessions({'));
  assert.ok(conversationLogsPageSource.includes('service.retrieveSession(agentId, sessionId, controller.signal)'));
  assert.ok(conversationLogsPageSource.includes('service.listSessionItems(agentId, sessionId,'));
  assert.ok(conversationLogsPageSource.includes('service.listTurns(agentId, sessionId,'));
  assert.ok(conversationLogsPageSource.includes('role="dialog" aria-modal="true" aria-labelledby={titleId}'));
  assert.ok(conversationLogsPageSource.includes("event.key === 'Escape'"));
});

test('conversation-logs copy stays localized outside the zh-CN fragments', () => {
  for (const source of [sessionServiceSource, conversationLogsPageSource, conversationLogsStylesSource, manifestSource]) {
    assert.doesNotMatch(source, /\p{Script=Han}/u);
    assert.doesNotMatch(source, /\bany\b/u);
  }
  assert.doesNotMatch(JSON.stringify(conversationLogsEnUs), /\p{Script=Han}/u);
});

test('conversation-logs zh-CN and en-US fragments keep identical non-empty keys', () => {
  assert.deepEqual(Object.keys(conversationLogsEnUs).sort(), Object.keys(conversationLogsZhCn).sort());
  assert.ok(Object.keys(conversationLogsZhCn).length > 80);
  for (const [key, value] of Object.entries(conversationLogsZhCn)) {
    assert.ok(value.trim().length > 0, `Empty zh-CN copy: ${key}`);
    assert.ok(conversationLogsEnUs[key].trim().length > 0, `Empty en-US copy: ${key}`);
  }
  assert.equal(conversationLogsZhCn.locale, 'zh-CN');
  assert.equal(conversationLogsEnUs.locale, 'en-US');
  assert.notEqual(conversationLogsZhCn.title, conversationLogsEnUs.title);
});

test('conversation-logs page and session service are published package entrypoints', () => {
  assert.equal(packageManifest.exports['./conversation-logs'].types, './src/pages/ConversationLogsPage.tsx');
  assert.ok(componentSpec.contracts.publicExports.includes('./conversation-logs'));
  assert.ok(componentSpec.contracts.providedPorts.some((port) => port.name === 'enterprise-admin-conversation-logs-page' && port.export === './conversation-logs'));
  assert.ok(componentSpec.contracts.providedPorts.some((port) => port.name === 'enterprise-admin-agents-session-service' && port.export === '.'));
  assert.ok(componentSpec.contracts.sdkDependencies.some((dependency) => dependency.packageName === '@sdkwork/agents-backend-sdk'));
});
