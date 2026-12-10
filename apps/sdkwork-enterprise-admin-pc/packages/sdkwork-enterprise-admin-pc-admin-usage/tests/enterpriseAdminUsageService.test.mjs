import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  createEnterpriseAdminUsageService,
  EnterpriseAdminUsageServiceError,
  EnterpriseAdminUsageValidationError,
  USAGE_AGGREGATION_MAX_PAGES,
  USAGE_AGGREGATION_PAGE_SIZE,
  USAGE_DIRECTORY_MAX_PAGES,
  USAGE_DIRECTORY_PAGE_SIZE,
} from '../src/services/enterpriseAdminUsageService.ts';

const SOURCE_ROOT = new URL('../src/', import.meta.url);

function createSummaryRecord(overrides = {}) {
  return {
    turnCount: '12',
    sessionCount: '4',
    inputTokens: '1200',
    outputTokens: '800',
    cachedTokens: '100',
    ...overrides,
  };
}

function createRecord(overrides = {}) {
  return {
    turnId: 'turn-1',
    sessionId: 'session-1',
    agentId: 'agent-1',
    agentName: 'Support agent',
    modelId: 'model-1',
    ownerUserId: 'user-1',
    userDisplayName: 'Alice',
    departmentId: 'dept-1',
    departmentName: 'Product',
    applicationId: 'app-1',
    applicationName: 'Chat',
    status: 'completed',
    inputTokens: '10',
    outputTokens: '5',
    cachedTokens: '2',
    createdAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createUsageApis(handlers = {}) {
  const calls = [];
  const api = {
    usage: {
      async summary(params) {
        calls.push(['usage.summary', params]);
        return handlers.summary ? handlers.summary(params) : createSummaryRecord();
      },
      async records(params) {
        calls.push(['usage.records', params]);
        return handlers.records
          ? handlers.records(params)
          : createPage([], { mode: 'offset', page: 1, pageSize: params.pageSize, totalItems: '0' });
      },
      async exports(params) {
        calls.push(['usage.exports', params]);
        return handlers.exports
          ? handlers.exports(params)
          : { csv: 'turn_id\nturn-1\n', rowCount: '1', truncated: false };
      },
    },
  };
  return { apis: api, calls };
}

function createRecords(count, overrides = {}) {
  return Array.from({ length: count }, (_, index) => createRecord({
    turnId: `turn-${overrides.turnPrefix ?? 'x'}-${index}`,
    ...overrides,
  }));
}

function createRosterEntry(userId, departmentIds, displayName) {
  return {
    userId,
    ...(displayName === undefined ? {} : { displayName }),
    departments: departmentIds.map((departmentId) => ({ departmentId })),
  };
}

function createDepartmentEntry(departmentId, name) {
  return { departmentId, name };
}

function createDirectoryApis(handlers = {}) {
  const calls = [];
  const api = {
    members: {
      async list(params) {
        calls.push(['directory.members.list', params]);
        return handlers.members
          ? handlers.members(params)
          : createPage([], { mode: 'offset', page: 1, pageSize: params.pageSize, totalItems: '0' });
      },
    },
    departments: {
      async list(params) {
        calls.push(['directory.departments.list', params]);
        return handlers.departments
          ? handlers.departments(params)
          : createPage([], { mode: 'offset', page: 1, pageSize: params.pageSize, totalItems: '0' });
      },
    },
  };
  return { apis: api, calls };
}

function callCount(calls, operation) {
  return calls.filter(([name]) => name === operation).length;
}

test('retrieveSummary maps int64 strings, derives the token total, and forwards trimmed filters', async () => {
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(apis);

  const summary = await service.retrieveSummary({
    from: ' 2026-11-01T00:00:00.000Z ',
    to: '2026-12-01T00:00:00.000Z',
    agentId: ' agent-1 ',
    modelId: 'model-1',
    userId: 'user-1',
    departmentId: 'dept-1',
    applicationId: 'app-1',
  });

  assert.deepEqual(calls, [['usage.summary', {
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-12-01T00:00:00.000Z',
    agentId: 'agent-1',
    modelId: 'model-1',
    userId: 'user-1',
    departmentId: 'dept-1',
    applicationId: 'app-1',
  }]]);
  assert.deepEqual(summary, {
    turns: 12,
    sessionCount: 4,
    tokens: { input: 1200, output: 800, cached: 100, total: 2000 },
    cost: null,
  });
});

test('retrieveSummary rejects an empty time window before dispatching any request', async () => {
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(apis);

  await assert.rejects(
    service.retrieveSummary({ from: '2026-12-01T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' }),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminUsageValidationError);
      return true;
    },
  );
  assert.equal(calls.length, 0);
});

test('listRecords maps a cursor page with identity, token, and status projection', async () => {
  const { apis, calls } = createUsageApis({
    records: async () => createPage([createRecord()], { mode: 'cursor', pageSize: 2, nextCursor: 'cursor-2', hasMore: true }),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listRecords({ pageSize: 2 });

  assert.deepEqual(calls, [['usage.records', { pageSize: 2, page: 1 }]]);
  assert.equal(result.total, null);
  assert.equal(result.page, null);
  assert.equal(result.pageSize, 2);
  assert.equal(result.nextCursor, 'cursor-2');
  assert.deepEqual(result.items, [{
    id: 'turn-1',
    occurredAt: '2026-11-20T10:00:00.000Z',
    status: 'completed',
    turns: 1,
    tokens: { input: 10, output: 5, cached: 2, total: 15 },
    userId: 'user-1',
    userDisplayName: 'Alice',
    departmentId: 'dept-1',
    departmentName: 'Product',
    agentId: 'agent-1',
    agentName: 'Support agent',
    applicationId: 'app-1',
    applicationName: 'Chat',
    modelId: 'model-1',
  }]);
});

test('listRecords keeps offset totals and forwards an explicit page', async () => {
  const { apis, calls } = createUsageApis({
    records: async () => createPage([createRecord({ id: undefined })], {
      mode: 'offset',
      page: 2,
      pageSize: 10,
      totalItems: '25',
    }),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listRecords({ page: 2, pageSize: 10 });

  assert.deepEqual(calls, [['usage.records', { pageSize: 10, page: 2 }]]);
  assert.equal(result.total, 25);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 10);
  assert.equal(result.nextCursor, null);
  assert.equal(result.items[0].id, 'turn-1');
});

test('listUsageByDimension prefers backend grouped totals and computes token shares', async () => {
  const groups = [
    { key: 'user-1', label: 'Alice', turnCount: '7', inputTokens: '1000', outputTokens: '500', totalTokens: '1500' },
    { key: 'user-2', label: 'Bob', turnCount: '5', inputTokens: '300', outputTokens: '200' },
  ];
  const { apis, calls } = createUsageApis({
    summary: async () => createSummaryRecord({ inputTokens: '1300', outputTokens: '700', groups }),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listUsageByDimension('user', { from: '2026-11-01T00:00:00.000Z' });

  assert.deepEqual(calls.map(([operation]) => operation), ['usage.summary']);
  assert.equal(calls[0][1].groupBy, 'user');
  assert.equal(result.aggregation, 'server');
  assert.equal(result.truncated, false);
  assert.equal(result.totalTurns, 12);
  assert.equal(result.totalTokens, 2000);
  assert.deepEqual(result.items.map((row) => row.label), ['Alice', 'Bob']);
  assert.equal(result.items[0].tokens.total, 1500);
  assert.equal(result.items[0].share, 0.75);
  assert.equal(result.items[1].share, 0.25);
});

test('listUsageByDimension falls back to a bounded client aggregation of at most five pages', async () => {
  const totalRecords = 800;
  let recordsCallCount = 0;
  const { apis, calls } = createUsageApis({
    summary: async () => createSummaryRecord({
      turnCount: String(totalRecords),
      inputTokens: '1600',
      outputTokens: '1600',
      cachedTokens: undefined,
    }),
    records: async () => {
      recordsCallCount += 1;
      const items = Array.from({ length: USAGE_AGGREGATION_PAGE_SIZE }, (_, index) => createRecord({
        turnId: `turn-${recordsCallCount}-${index}`,
        userId: index % 2 === 0 ? 'user-1' : 'user-2',
        userDisplayName: index % 2 === 0 ? 'Alice' : 'Bob',
        inputTokens: '1',
        outputTokens: '1',
        cachedTokens: undefined,
      }));
      return createPage(items, {
        mode: 'cursor',
        pageSize: USAGE_AGGREGATION_PAGE_SIZE,
        nextCursor: `cursor-${recordsCallCount + 1}`,
      });
    },
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listUsageByDimension('user', { from: '2026-11-01T00:00:00.000Z' });

  assert.equal(USAGE_AGGREGATION_MAX_PAGES, 5);
  assert.equal(recordsCallCount, USAGE_AGGREGATION_MAX_PAGES);
  assert.deepEqual(
    calls.filter(([operation]) => operation === 'usage.records').map(([, params]) => params.pageSize),
    [USAGE_AGGREGATION_PAGE_SIZE, USAGE_AGGREGATION_PAGE_SIZE, USAGE_AGGREGATION_PAGE_SIZE, USAGE_AGGREGATION_PAGE_SIZE, USAGE_AGGREGATION_PAGE_SIZE],
  );
  assert.equal(result.aggregation, 'client');
  assert.equal(result.truncated, true);
  assert.equal(result.items.length, 2);
  assert.equal(result.totalTurns, 500);
  assert.equal(result.totalTokens, 1000);
  assert.deepEqual(result.items.map((row) => [row.label, row.turns, row.tokens.total, row.share]), [
    ['Alice', 250, 500, 0.5],
    ['Bob', 250, 500, 0.5],
  ]);
});

test('listUsageByDimension stops the client aggregation once the reported total is reached', async () => {
  let recordsCallCount = 0;
  const { apis } = createUsageApis({
    summary: async () => createSummaryRecord({ turnCount: '2', groups: undefined }),
    records: async (params) => {
      recordsCallCount += 1;
      return createPage(
        [createRecord({ turnId: 'turn-1' }), createRecord({ turnId: 'turn-2', userId: 'user-2', userDisplayName: 'Bob' })],
        { mode: 'offset', page: params.page, pageSize: USAGE_AGGREGATION_PAGE_SIZE, totalItems: '2' },
      );
    },
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listUsageByDimension('department', {});

  assert.equal(recordsCallCount, 1);
  assert.equal(result.aggregation, 'client');
  assert.equal(result.truncated, false);
  assert.equal(result.totalTurns, 2);
  assert.deepEqual(result.items.map((row) => [row.key, row.label, row.turns, row.tokens.total]), [
    ['dept-1', 'Product', 2, 30],
  ]);
});

test('listUsageByDimension returns empty rows when the backend reports no usage', async () => {
  const { apis, calls } = createUsageApis({
    summary: async () => createSummaryRecord({ turnCount: '0', sessionCount: '0', inputTokens: '0', outputTokens: '0', cachedTokens: '0', groups: [] }),
    records: async () => createPage([], { mode: 'cursor', pageSize: USAGE_AGGREGATION_PAGE_SIZE, nextCursor: null }),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listUsageByDimension('application', {});

  assert.equal(result.aggregation, 'server');
  assert.equal(result.truncated, false);
  assert.deepEqual(result.items, []);
  assert.equal(result.totalTurns, 0);
  assert.equal(result.totalTokens, 0);
  assert.deepEqual(calls.map(([operation]) => operation), ['usage.summary']);
});

test('listUsageByDimension composes department rows from usage records and the IAM roster', async () => {
  const directory = createDirectoryApis({
    members: async () => createPage(
      [
        createRosterEntry('user-1', ['dept-1', 'dept-2'], 'Alice'),
        { userId: 'user-2', displayName: 'Bob', departmentIds: ['dept-1'] },
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '2' },
    ),
    departments: async () => createPage(
      [
        createDepartmentEntry('dept-1', 'Product'),
        createDepartmentEntry('dept-2', 'Engineering'),
        createDepartmentEntry('dept-3', 'Sales'),
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '3' },
    ),
  });
  const { apis, calls } = createUsageApis({
    summary: async () => createSummaryRecord({ groups: undefined }),
    records: async () => createPage(
      [
        createRecord({ turnId: 'turn-1', userId: 'user-1', ownerUserId: undefined, departmentId: undefined, departmentName: undefined, inputTokens: '10', outputTokens: '5', cachedTokens: '2' }),
        createRecord({ turnId: 'turn-2', userId: 'user-2', ownerUserId: undefined, departmentId: undefined, departmentName: undefined, inputTokens: '20', outputTokens: '10', cachedTokens: undefined }),
        createRecord({ turnId: 'turn-3', userId: undefined, ownerUserId: undefined, departmentId: undefined, departmentName: undefined }),
        createRecord({ turnId: 'turn-4', userId: 'user-removed', ownerUserId: undefined, departmentId: undefined, departmentName: undefined }),
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_AGGREGATION_PAGE_SIZE, totalItems: '4' },
    ),
  });
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  const result = await service.listUsageByDimension('department', {});

  assert.equal(result.aggregation, 'client-directory');
  assert.equal(result.directory, 'composed');
  assert.equal(result.recordCount, 4);
  assert.equal(result.truncated, false);
  assert.deepEqual(result.items.map((row) => [row.key, row.label, row.turns, row.tokens.total]), [
    ['dept-1', 'Product', 2, 45],
    ['unattributed', null, 2, 30],
    ['dept-2', 'Engineering', 1, 15],
  ]);
  // A member in two departments is counted in each: summed rows exceed the 75-token record window.
  assert.equal(result.totalTokens, 90);
  assert.equal(result.totalTurns, 5);
  assert.ok(result.items.every((row) => row.key !== 'dept-3'), 'departments without usage must not be fabricated');
  assert.deepEqual(calls.map(([operation]) => operation), ['usage.records']);
});

test('listUsageByDimension pages the IAM directory and caches it for the service lifetime', async () => {
  const directory = createDirectoryApis({
    members: async (params) => createPage(
      params.page === 1
        ? [createRosterEntry('user-1', ['dept-1'], 'Alice')]
        : [createRosterEntry('user-2', ['dept-2'], 'Bob')],
      { mode: 'offset', page: params.page, pageSize: params.pageSize, totalPages: 2 },
    ),
    departments: async () => createPage(
      [createDepartmentEntry('dept-1', 'Product'), createDepartmentEntry('dept-2', 'Engineering')],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalPages: 1 },
    ),
  });
  const { apis } = createUsageApis({
    records: async () => createPage(
      [createRecord({ turnId: 'turn-1', userId: 'user-1' }), createRecord({ turnId: 'turn-2', userId: 'user-2' })],
      { mode: 'offset', page: 1, pageSize: USAGE_AGGREGATION_PAGE_SIZE, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  const first = await service.listUsageByDimension('department', {});
  const second = await service.listUsageByDimension('department', {});

  assert.equal(callCount(directory.calls, 'directory.members.list'), 2);
  assert.equal(callCount(directory.calls, 'directory.departments.list'), 1);
  assert.deepEqual(first.items.map((row) => row.label).sort(), ['Engineering', 'Product']);
  assert.deepEqual(second.items.map((row) => row.label).sort(), ['Engineering', 'Product']);
});

test('listUsageByDimension fails honestly when the IAM directory exceeds the bounded page limit', async () => {
  const directory = createDirectoryApis({
    members: async (params) => createPage(
      [createRosterEntry(`user-${params.page}`, ['dept-1'])],
      { mode: 'offset', page: params.page, pageSize: params.pageSize, hasMore: true },
    ),
    departments: async () => createPage(
      [createDepartmentEntry('dept-1', 'Product')],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalPages: 1 },
    ),
  });
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  await assert.rejects(service.listUsageByDimension('department', {}), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminUsageServiceError);
    assert.equal(reason.code, 'SERVER_FAILED');
    assert.match(reason.message, /bounded load limit/u);
    return true;
  });
  assert.equal(callCount(directory.calls, 'directory.members.list'), USAGE_DIRECTORY_MAX_PAGES);
  assert.equal(calls.length, 0);
});

test('listUsageByDimension keeps the honest backend grouping when no directory is injected', async () => {
  const groups = [
    { key: 'unattributed', label: 'Unattributed', turnCount: '4', inputTokens: '40', outputTokens: '20' },
  ];
  const { apis, calls } = createUsageApis({
    summary: async () => createSummaryRecord({ groups }),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const result = await service.listUsageByDimension('department', {});

  assert.equal(result.aggregation, 'server');
  assert.equal(result.directory, 'unavailable');
  assert.deepEqual(result.items.map((row) => [row.key, row.label]), [['unattributed', 'Unattributed']]);
  assert.deepEqual(calls.map(([operation]) => operation), ['usage.summary']);
});

test('listUsageByDimension ignores the directory when the organization context is blank', async () => {
  const directory = createDirectoryApis();
  const groups = [
    { key: 'unattributed', label: 'Unattributed', turnCount: '2', inputTokens: '20', outputTokens: '10' },
  ];
  const { apis } = createUsageApis({
    summary: async () => createSummaryRecord({ groups }),
  });
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: '  ' },
  );

  const result = await service.listUsageByDimension('department', {});

  assert.equal(result.aggregation, 'server');
  assert.equal(result.directory, 'unavailable');
  assert.equal(directory.calls.length, 0);
});

test('listUsageByDimension propagates IAM directory failures through the typed error contract', async () => {
  const reason = Object.assign(new Error('forbidden'), { httpStatus: 403 });
  const directory = createDirectoryApis({
    members: async () => { throw reason; },
  });
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  await assert.rejects(service.listUsageByDimension('department', {}), (error) => {
    assert.ok(error instanceof EnterpriseAdminUsageServiceError);
    assert.equal(error.code, 'PERMISSION_DENIED');
    assert.equal(error.cause, reason);
    return true;
  });
  assert.equal(calls.length, 0);
});

test('listUsageByDimension applies the department filter through the directory mapping', async () => {
  const directory = createDirectoryApis({
    members: async () => createPage(
      [
        createRosterEntry('user-1', ['dept-1', 'dept-2'], 'Alice'),
        createRosterEntry('user-2', ['dept-2'], 'Bob'),
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '2' },
    ),
    departments: async () => createPage(
      [createDepartmentEntry('dept-1', 'Product'), createDepartmentEntry('dept-2', 'Engineering')],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '2' },
    ),
  });
  const { apis, calls } = createUsageApis({
    records: async () => createPage(
      [
        createRecord({ turnId: 'turn-1', userId: 'user-1', departmentId: undefined, departmentName: undefined }),
        createRecord({ turnId: 'turn-2', userId: 'user-2', departmentId: undefined, departmentName: undefined }),
        createRecord({ turnId: 'turn-3', userId: undefined, ownerUserId: undefined }),
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_AGGREGATION_PAGE_SIZE, totalItems: '3' },
    ),
  });
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  const result = await service.listUsageByDimension('department', { departmentId: 'dept-1' });

  assert.deepEqual(result.items.map((row) => [row.key, row.turns, row.tokens.total]), [['dept-1', 1, 15]]);
  const recordsCall = calls.find(([operation]) => operation === 'usage.records');
  assert.equal(Object.hasOwn(recordsCall[1], 'departmentId'), false);
});

test('listUsageByDimension reports a truncated composed window instead of a complete total', async () => {
  const directory = createDirectoryApis({
    members: async () => createPage(
      [createRosterEntry('user-1', ['dept-1'], 'Alice')],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '1' },
    ),
    departments: async () => createPage(
      [createDepartmentEntry('dept-1', 'Product')],
      { mode: 'offset', page: 1, pageSize: USAGE_DIRECTORY_PAGE_SIZE, totalItems: '1' },
    ),
  });
  let recordsCallCount = 0;
  const { apis } = createUsageApis({
    records: async () => {
      recordsCallCount += 1;
      return createPage(
        createRecords(USAGE_AGGREGATION_PAGE_SIZE, { userId: 'user-1', inputTokens: '1', outputTokens: '1', cachedTokens: undefined }),
        { mode: 'cursor', pageSize: USAGE_AGGREGATION_PAGE_SIZE, nextCursor: `cursor-${recordsCallCount + 1}` },
      );
    },
  });
  const service = createEnterpriseAdminUsageService(
    { ...apis, directory: directory.apis },
    { organizationId: 'org-1' },
  );

  const result = await service.listUsageByDimension('department', {});

  assert.equal(recordsCallCount, USAGE_AGGREGATION_MAX_PAGES);
  assert.equal(result.aggregation, 'client-directory');
  assert.equal(result.truncated, true);
  assert.equal(result.recordCount, USAGE_AGGREGATION_MAX_PAGES * USAGE_AGGREGATION_PAGE_SIZE);
  assert.deepEqual(result.items.map((row) => [row.key, row.turns]), [['dept-1', 500]]);
});

test('buildAnalytics derives the daily series and top lists from the fetched record window', async () => {
  const { apis } = createUsageApis({
    summary: async () => createSummaryRecord({ turnCount: '3', inputTokens: '60', outputTokens: '30' }),
    records: async () => createPage(
      [
        createRecord({ turnId: 'turn-1', createdAt: '2026-11-20T08:00:00.000Z', agentId: 'agent-1', agentName: 'Support', modelId: 'model-1', inputTokens: '10', outputTokens: '5' }),
        createRecord({ turnId: 'turn-2', createdAt: '2026-11-20T09:00:00.000Z', agentId: 'agent-2', agentName: 'Sales', modelId: 'model-2', inputTokens: '40', outputTokens: '20' }),
        createRecord({ turnId: 'turn-3', createdAt: '2026-11-21T09:00:00.000Z', agentId: 'agent-2', agentName: 'Sales', modelId: 'model-2', inputTokens: '10', outputTokens: '5' }),
      ],
      { mode: 'offset', page: 1, pageSize: USAGE_AGGREGATION_PAGE_SIZE, totalItems: '3' },
    ),
  });
  const service = createEnterpriseAdminUsageService(apis);

  const snapshot = await service.buildAnalytics({ from: '2026-11-01T00:00:00.000Z' });

  assert.equal(snapshot.recordCount, 3);
  assert.equal(snapshot.truncated, false);
  assert.deepEqual(snapshot.daily.map((point) => [point.date, point.turns, point.tokens.total]), [
    ['2026-11-20', 2, 75],
    ['2026-11-21', 1, 15],
  ]);
  assert.deepEqual(snapshot.topAgents.map((entry) => [entry.label, entry.tokens.total]), [
    ['Sales', 75],
    ['Support', 15],
  ]);
  assert.deepEqual(snapshot.topModels.map((entry) => [entry.key, entry.tokens.total]), [
    ['model-2', 75],
    ['model-1', 15],
  ]);
});

const serviceErrorCases = [
  { name: '401', reason: Object.assign(new Error('unauthorized'), { problem: { status: 401 } }), code: 'AUTH_REQUIRED' },
  { name: '403', reason: Object.assign(new Error('forbidden'), { httpStatus: 403 }), code: 'PERMISSION_DENIED' },
  { name: '404', reason: Object.assign(new Error('missing'), { code: 'NOT_FOUND' }), code: 'NOT_FOUND' },
  { name: '400', reason: Object.assign(new Error('bad request'), { code: 'VALIDATION_ERROR' }), code: 'VALIDATION_FAILED' },
  { name: '409', reason: Object.assign(new Error('conflict'), { httpStatus: 409 }), code: 'CONFLICT' },
  { name: 'NETWORK_ERROR', reason: Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }), code: 'NETWORK_FAILED' },
  { name: 'TIMEOUT', reason: Object.assign(new Error('deadline'), { code: 'TIMEOUT' }), code: 'TIMEOUT' },
  { name: 'unknown', reason: new Error('boom'), code: 'SERVER_FAILED' },
];

for (const errorCase of serviceErrorCases) {
  test(`usage service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createUsageApis({
      summary: async () => { throw errorCase.reason; },
    });
    const service = createEnterpriseAdminUsageService(apis);

    await assert.rejects(service.retrieveSummary({}), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminUsageServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.equal(reason.message.length > 0, true);
      return true;
    });
  });
}

test('usage service rejects invalid page and page-size input before dispatch', async () => {
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(apis);

  await assert.rejects(service.listRecords({ page: 0 }), EnterpriseAdminUsageValidationError);
  await assert.rejects(service.listRecords({ pageSize: 0 }), EnterpriseAdminUsageValidationError);
  await assert.rejects(service.listUsageByDimension('user', { from: 'not-a-date' }), EnterpriseAdminUsageValidationError);
  assert.equal(calls.length, 0);
});

async function sourceFiles(directory = SOURCE_ROOT) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, directory));
    const url = new URL(entry.name, directory);
    return /\.tsx?$/u.test(entry.name) ? [url] : [];
  }));
  return nested.flat();
}

test('production source stays inside the injected-SDK boundary with no local persistence or raw HTTP', async () => {
  const forbidden = [
    { pattern: /\bfetch\s*\(/u, label: 'raw fetch' },
    { pattern: /\bXMLHttpRequest\b|\baxios\b/u, label: 'raw HTTP client' },
    { pattern: /\bAuthorization\b/u, label: 'manual authorization header' },
    { pattern: /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, label: 'local business persistence' },
    { pattern: /from\s+['"][^'"]*generated\//u, label: 'generated transport import' },
    { pattern: /@sdkwork\/[a-z0-9-]+-app-sdk/u, label: 'app-surface SDK import' },
  ];
  for (const file of await sourceFiles()) {
    const relativePath = fileURLToPath(file).replaceAll('\\', '/');
    const source = await readFile(file, 'utf8');
    for (const { pattern, label } of forbidden) {
      assert.doesNotMatch(source, pattern, `${relativePath}: ${label} is forbidden`);
    }
  }
});

test('all usage copy is localized under the locale catalogs', async () => {
  const hanPattern = /[\u4e00-\u9fff]/u;
  for (const file of await sourceFiles()) {
    const relativePath = fileURLToPath(file).replaceAll('\\', '/');
    const source = await readFile(file, 'utf8');
    if (relativePath.includes('/i18n/zh-CN/')) continue;
    assert.doesNotMatch(source, hanPattern, `${relativePath}: Han copy is only allowed under i18n/zh-CN`);
  }
  const catalogs = [
    '../src/i18n/zh-CN/enterprise/usage/page.ts',
    '../src/i18n/en-US/enterprise/usage/page.ts',
  ];
  const [zh, en] = await Promise.all(catalogs.map((path) => readFile(new URL(path, import.meta.url), 'utf8')));
  assert.match(zh, /export const usageZhCn/u);
  assert.match(en, /export const usageEnUs/u);
  assert.match(zh, hanPattern);
  assert.doesNotMatch(en, hanPattern);
});

test('exports usage records through the audited export port with summary filters only', async () => {
  const { apis, calls } = createUsageApis();
  const service = createEnterpriseAdminUsageService(apis);
  const result = await service.exportUsageRecords({ agentId: 'agent-1', userId: ' 42 ', groupBy: 'user', pageSize: 5 });
  assert.deepEqual(result, { csv: 'turn_id\nturn-1\n', rowCount: 1, truncated: false });
  assert.deepEqual(calls[0], ['usage.exports', { agentId: 'agent-1', userId: '42' }]);
});

test('export rejects malformed responses and reports unavailability without the export port', async () => {
  const malformed = createUsageApis({
    exports: async () => ({ csv: 'x\n', rowCount: 'not-a-number', truncated: false }),
  });
  await assert.rejects(
    createEnterpriseAdminUsageService(malformed.apis).exportUsageRecords({}),
    (reason) => reason instanceof EnterpriseAdminUsageValidationError,
  );

  const withoutExports = createUsageApis();
  delete withoutExports.apis.usage.exports;
  await assert.rejects(
    createEnterpriseAdminUsageService(withoutExports.apis).exportUsageRecords({}),
    (reason) => reason instanceof EnterpriseAdminUsageServiceError && reason.code === 'SERVER_FAILED',
  );
});
