import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminObservabilityService,
  EnterpriseAdminObservabilityServiceError,
  EnterpriseAdminObservabilityValidationError,
  parseEnterpriseAdminRequestLog,
  parseEnterpriseAdminRequestStatusSummary,
} from '../src/services/enterpriseAdminObservabilityService.ts';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_ROOT = join(PACKAGE_ROOT, 'src');

function createWireRow(overrides = {}) {
  return {
    id: 'log-1',
    traceId: 'trace-1',
    requestId: 'req-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    userName: 'Ada Lovelace',
    apiSurface: 'backend-api',
    path: '/backend/v3/api/iam/users',
    method: 'GET',
    operationId: 'users.list',
    service: 'svc-iam',
    environment: 'prod',
    authMode: 'dual-token',
    statusCode: 200,
    durationMs: '42',
    errorCode: null,
    failedStage: null,
    queryParams: 'page=1',
    requestHeaders: null,
    clientIpMasked: '203.0.113.x',
    createdAt: '1700000000',
    expiresAt: '1700086400',
    ...overrides,
  };
}

function createWireDetail(overrides = {}) {
  return {
    ...createWireRow(overrides),
    requestBody: '{"page":1}',
    responseBody: '{"data":[]}',
  };
}

function createListPage(items, params = {}, pageInfo = {}) {
  return {
    items,
    pageInfo: {
      mode: 'offset',
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      totalItems: String(items.length),
      hasMore: false,
      ...pageInfo,
    },
  };
}

function createWireDurationSummary(overrides = {}) {
  return {
    count: '8',
    avgDurationMs: '250',
    maxDurationMs: '1200',
    p95DurationMs: '980',
    ...overrides,
  };
}

function createWireStatusSummary(overrides = {}) {
  const counts = {
    '2xx': '8',
    '3xx': '1',
    '4xx': '2',
    '5xx': '1',
    ...(overrides.counts ?? {}),
  };
  const unclassified = overrides.unclassified ?? '0';
  const classed = ['2xx', '3xx', '4xx', '5xx']
    .reduce((sum, statusClass) => sum + Number(counts[statusClass]), 0);
  const summary = {
    total: overrides.total ?? String(classed + Number(unclassified)),
    statusClasses: ['2xx', '3xx', '4xx', '5xx'].map((statusClass) => ({
      statusClass,
      count: counts[statusClass],
    })),
    unclassified,
  };
  if ('duration' in overrides) {
    if (overrides.duration !== undefined) summary.duration = overrides.duration;
  } else {
    summary.duration = createWireDurationSummary(overrides.durationOverrides ?? {});
  }
  return summary;
}

function createRequestLogsApis(handlers = {}) {
  const calls = [];
  const apis = {
    requestLogs: {
      async list(params, options) {
        calls.push(['requestLogs.list', params, options]);
        return handlers.list
          ? handlers.list(params, options)
          : createListPage([createWireRow()], params);
      },
      async retrieve(id, options) {
        calls.push(['requestLogs.retrieve', id, options]);
        return handlers.retrieve
          ? handlers.retrieve(id, options)
          : createWireDetail();
      },
      statusSummary: {
        async retrieve(params, options) {
          calls.push(['requestLogs.statusSummary.retrieve', params, options]);
          return handlers.statusSummary
            ? handlers.statusSummary(params, options)
            : createWireStatusSummary();
        },
      },
    },
  };
  return { apis, calls };
}

function boundarySeconds(date, endOfDay) {
  const parsed = Date.parse(`${date}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  return String(Math.floor(parsed / 1000));
}

function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(absolute));
    } else if (/\.(?:ts|tsx)$/u.test(entry.name)) {
      files.push(absolute);
    }
  }
  return files;
}

test('listRequests maps every filter onto requestLogs.list and keeps server pagination', async () => {
  const { apis, calls } = createRequestLogsApis({
    list: async () => createListPage(
      [createWireRow(), createWireRow({ id: 'log-2', traceId: 'trace-2', requestId: 'req-2' })],
      {},
      { page: 3, pageSize: 2, totalItems: '7', hasMore: true },
    ),
  });
  const service = createEnterpriseAdminObservabilityService(apis);
  const controller = new AbortController();

  const result = await service.listRequests({
    page: 2,
    pageSize: 2,
    keyword: '  /backend/v3/api/iam  ',
    method: '  GET ',
    status: 404,
    statusClass: '4xx',
    traceId: ' trace-1 ',
    requestId: ' req-1 ',
    apiSurface: 'backend-api',
    from: '2026-11-01',
    to: '2026-11-30',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], ['requestLogs.list', {
    page: 2,
    pageSize: 2,
    path: '/backend/v3/api/iam',
    method: 'GET',
    status: 404,
    statusClass: '4xx',
    traceId: 'trace-1',
    requestId: 'req-1',
    apiSurface: 'backend-api',
    createdFrom: boundarySeconds('2026-11-01', false),
    createdTo: boundarySeconds('2026-11-30', true),
  }, { signal: controller.signal }]);
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 2);
  assert.equal(result.total, 7);
  assert.deepEqual(result.items.map((item) => item.id), ['log-1', 'log-2']);
});

test('listRequests omits empty filters and accepts ISO-8601 range bounds', async () => {
  const { apis, calls } = createRequestLogsApis();
  const service = createEnterpriseAdminObservabilityService(apis);

  await service.listRequests({ page: 1, pageSize: 10, keyword: '   ' });
  assert.deepEqual(calls[0], ['requestLogs.list', { page: 1, pageSize: 10 }, {}]);

  await service.listRequests({
    page: 1,
    pageSize: 10,
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-30T12:00:00.000Z',
  });
  const params = calls[1][1];
  assert.equal(params.createdFrom, String(Math.floor(Date.parse('2026-11-01T00:00:00.000Z') / 1000)));
  assert.equal(params.createdTo, String(Math.floor(Date.parse('2026-11-30T12:00:00.000Z') / 1000)));
});

test('listRequests serializes sort keys onto the server sort parameter', async () => {
  const { apis, calls } = createRequestLogsApis();
  const service = createEnterpriseAdminObservabilityService(apis);

  await service.listRequests({
    page: 1,
    pageSize: 10,
    sort: [
      { field: 'durationMs', direction: 'desc' },
      { field: 'statusCode', direction: 'asc' },
    ],
  });
  assert.equal(calls[0][1].sort, '-durationMs,statusCode');

  await service.listRequests({ page: 1, pageSize: 10, sort: [{ field: 'durationMs', direction: 'asc' }] });
  assert.equal(calls[1][1].sort, 'durationMs');

  // An empty sort list omits the parameter so the server default order applies.
  await service.listRequests({ page: 1, pageSize: 10, sort: [] });
  assert.equal('sort' in calls[2][1], false);
});

test('listRequests rejects invalid sort keys before dispatch', async () => {
  const { apis, calls } = createRequestLogsApis({ list: async () => { throw new Error('must not dispatch'); } });
  const service = createEnterpriseAdminObservabilityService(apis);

  const invalidSorts = [
    [{ field: 'bogus', direction: 'desc' }],
    [{ field: 'durationMs', direction: 'up' }],
    [
      { field: 'durationMs', direction: 'desc' },
      { field: 'durationMs', direction: 'asc' },
    ],
    [
      { field: 'durationMs', direction: 'desc' },
      { field: 'createdAt', direction: 'desc' },
      { field: 'statusCode', direction: 'asc' },
      { field: 'createdAt', direction: 'asc' },
    ],
  ];
  for (const sort of invalidSorts) {
    await assert.rejects(
      service.listRequests({ page: 1, pageSize: 10, sort }),
      EnterpriseAdminObservabilityValidationError,
    );
  }
  assert.deepEqual(calls, []);
});

test('listRequests projects only request-log fields the SDK returns', async () => {
  const { apis } = createRequestLogsApis({
    list: async () => createListPage([
      createWireRow({ apiSurface: 'unsupported-surface', statusCode: 503, durationMs: null, expiresAt: null }),
      createWireRow({ id: 'log-2', statusCode: null, userId: null, userName: null }),
    ]),
  });
  const service = createEnterpriseAdminObservabilityService(apis);

  const result = await service.listRequests({ page: 1, pageSize: 10 });

  assert.deepEqual(result.items[0], {
    id: 'log-1',
    traceId: 'trace-1',
    requestId: 'req-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    userName: 'Ada Lovelace',
    apiSurface: 'unknown',
    path: '/backend/v3/api/iam/users',
    method: 'GET',
    operationId: 'users.list',
    service: 'svc-iam',
    environment: 'prod',
    authMode: 'dual-token',
    statusCode: 503,
    durationMs: null,
    errorCode: null,
    failedStage: null,
    queryParams: 'page=1',
    requestHeaders: null,
    clientIpMasked: '203.0.113.x',
    createdAt: '2023-11-14T22:13:20.000Z',
    expiresAt: null,
  });
  assert.equal(result.items[1].statusCode, null);
  assert.equal(result.items[1].userId, null);
});

test('listRequests rejects invalid paging, status, and date ranges before dispatch', async () => {
  const { apis, calls } = createRequestLogsApis({ list: async () => { throw new Error('must not dispatch'); } });
  const service = createEnterpriseAdminObservabilityService(apis);

  await assert.rejects(service.listRequests({ page: 0, pageSize: 10 }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(service.listRequests({ page: 1, pageSize: 0 }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(service.listRequests({ page: 1, pageSize: 201 }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(service.listRequests({ page: 1, pageSize: 10, status: 99 }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(service.listRequests({ page: 1, pageSize: 10, statusClass: '6xx' }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(service.listRequests({ page: 1, pageSize: 10, from: 'not-a-date' }), EnterpriseAdminObservabilityValidationError);
  await assert.rejects(
    service.listRequests({ page: 1, pageSize: 10, from: '2026-12-01', to: '2026-11-01' }),
    EnterpriseAdminObservabilityValidationError,
  );
  assert.deepEqual(calls, []);
});

test('listRequests rejects a list response without a server total', async () => {
  const { apis } = createRequestLogsApis({
    list: async () => ({ items: [], pageInfo: { mode: 'offset', page: 1, pageSize: 10 } }),
  });
  const service = createEnterpriseAdminObservabilityService(apis);

  await assert.rejects(service.listRequests({ page: 1, pageSize: 10 }), EnterpriseAdminObservabilityValidationError);
});

test('summarizeRequests maps the filters onto requestLogs.statusSummary.retrieve without pagination', async () => {
  const { apis, calls } = createRequestLogsApis();
  const service = createEnterpriseAdminObservabilityService(apis);
  const controller = new AbortController();

  const result = await service.summarizeRequests({
    keyword: ' /backend/v3/api/iam ',
    method: ' POST ',
    status: 500,
    statusClass: '5xx',
    traceId: ' trace-1 ',
    requestId: ' req-1 ',
    apiSurface: 'backend-api',
    from: '2026-11-01',
    to: '2026-11-30',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], ['requestLogs.statusSummary.retrieve', {
    path: '/backend/v3/api/iam',
    method: 'POST',
    status: 500,
    statusClass: '5xx',
    traceId: 'trace-1',
    requestId: 'req-1',
    apiSurface: 'backend-api',
    createdFrom: boundarySeconds('2026-11-01', false),
    createdTo: boundarySeconds('2026-11-30', true),
  }, { signal: controller.signal }]);
  assert.equal('page' in calls[0][1], false);
  assert.equal('pageSize' in calls[0][1], false);
  assert.deepEqual(result, {
    total: 12,
    unclassified: 0,
    counts: { '2xx': 8, '3xx': 1, '4xx': 2, '5xx': 1 },
    duration: { count: 8, avgDurationMs: 250, maxDurationMs: 1200, p95DurationMs: 980 },
  });
});

test('summarizeRequests omits empty filters and accepts ISO-8601 range bounds', async () => {
  const { apis, calls } = createRequestLogsApis();
  const service = createEnterpriseAdminObservabilityService(apis);

  await service.summarizeRequests({ keyword: '   ', statusClass: '2xx' });
  assert.deepEqual(calls[0], ['requestLogs.statusSummary.retrieve', { statusClass: '2xx' }, {}]);

  await service.summarizeRequests({
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-30T12:00:00.000Z',
  });
  const params = calls[1][1];
  assert.equal(params.createdFrom, String(Math.floor(Date.parse('2026-11-01T00:00:00.000Z') / 1000)));
  assert.equal(params.createdTo, String(Math.floor(Date.parse('2026-11-30T12:00:00.000Z') / 1000)));
});

test('parseEnterpriseAdminRequestStatusSummary rejects inconsistent aggregates instead of inventing counts', () => {
  assert.deepEqual(parseEnterpriseAdminRequestStatusSummary(createWireStatusSummary()), {
    total: 12,
    unclassified: 0,
    counts: { '2xx': 8, '3xx': 1, '4xx': 2, '5xx': 1 },
    duration: { count: 8, avgDurationMs: 250, maxDurationMs: 1200, p95DurationMs: 980 },
  });

  const cases = [
    null,
    {},
    { ...createWireStatusSummary(), statusClasses: 'not-an-array' },
    {
      ...createWireStatusSummary(),
      statusClasses: createWireStatusSummary().statusClasses.filter((entry) => entry.statusClass !== '3xx'),
    },
    {
      ...createWireStatusSummary(),
      statusClasses: [...createWireStatusSummary().statusClasses, { statusClass: '4xx', count: '2' }],
    },
    {
      ...createWireStatusSummary(),
      statusClasses: [{ statusClass: '6xx', count: '1' }, { statusClass: '2xx', count: '1' }],
    },
    { ...createWireStatusSummary(), total: '99' },
    {
      ...createWireStatusSummary(),
      statusClasses: [
        { statusClass: '2xx', count: '-1' },
        { statusClass: '3xx', count: '1' },
        { statusClass: '4xx', count: '2' },
        { statusClass: '5xx', count: '1' },
      ],
    },
  ];
  for (const value of cases) {
    assert.throws(
      () => parseEnterpriseAdminRequestStatusSummary(value),
      EnterpriseAdminObservabilityValidationError,
      JSON.stringify(value),
    );
  }
});

test('parseEnterpriseAdminRequestStatusSummary keeps absent or empty duration metrics honest', () => {
  // An older server/SDK response omits the duration aggregate entirely: the page must be able to
  // render "not available" instead of zero.
  const older = createWireStatusSummary({ duration: undefined });
  assert.deepEqual(parseEnterpriseAdminRequestStatusSummary(older), {
    total: 12,
    unclassified: 0,
    counts: { '2xx': 8, '3xx': 1, '4xx': 2, '5xx': 1 },
    duration: null,
  });

  // A filtered set where nothing recorded a duration reports the sample count only; no statistic
  // is invented.
  assert.deepEqual(
    parseEnterpriseAdminRequestStatusSummary(createWireStatusSummary({ duration: { count: '0' } })),
    {
      total: 12,
      unclassified: 0,
      counts: { '2xx': 8, '3xx': 1, '4xx': 2, '5xx': 1 },
      duration: { count: 0, avgDurationMs: null, maxDurationMs: null, p95DurationMs: null },
    },
  );
});

test('parseEnterpriseAdminRequestStatusSummary rejects contract drift in the duration aggregate', () => {
  const drift = [
    { duration: 'not-an-object' },
    { duration: { count: '8' } },
    { duration: createWireDurationSummary({ count: '-1' }) },
    { duration: createWireDurationSummary({ count: '13' }) },
    { duration: createWireDurationSummary({ avgDurationMs: 'not-a-number' }) },
    { duration: createWireDurationSummary({ avgDurationMs: '1300' }) },
    { duration: createWireDurationSummary({ p95DurationMs: '1300' }) },
    { duration: { count: '0', avgDurationMs: '1', maxDurationMs: '2', p95DurationMs: '3' } },
  ];
  for (const overrides of drift) {
    const value = createWireStatusSummary(overrides);
    assert.throws(
      () => parseEnterpriseAdminRequestStatusSummary(value),
      EnterpriseAdminObservabilityValidationError,
      JSON.stringify(value),
    );
  }
});

test('summarizeRequests rejects invalid filters before dispatch and normalizes transport failures', async () => {
  const invalid = createRequestLogsApis({ statusSummary: async () => { throw new Error('must not dispatch'); } });
  const invalidService = createEnterpriseAdminObservabilityService(invalid.apis);
  await assert.rejects(
    invalidService.summarizeRequests({ statusClass: '4xx', status: 99 }),
    EnterpriseAdminObservabilityValidationError,
  );
  await assert.rejects(
    invalidService.summarizeRequests({ from: '2026-12-01', to: '2026-11-01' }),
    EnterpriseAdminObservabilityValidationError,
  );
  assert.deepEqual(invalid.calls, []);

  for (const [reason, code] of [
    [Object.assign(new Error('forbidden'), { httpStatus: 403 }), 'PERMISSION_DENIED'],
    [Object.assign(new Error('invalid'), { httpStatus: 400 }), 'VALIDATION_FAILED'],
    [Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }), 'NETWORK_FAILED'],
    [Object.assign(new Error('boom'), { code: 'SERVER_ERROR' }), 'SERVER_FAILED'],
  ]) {
    const { apis } = createRequestLogsApis({ statusSummary: async () => { throw reason; } });
    const service = createEnterpriseAdminObservabilityService(apis);
    await assert.rejects(service.summarizeRequests({}), (error) => {
      assert.ok(error instanceof EnterpriseAdminObservabilityServiceError);
      assert.equal(error.code, code);
      assert.equal(error.cause, reason);
      return true;
    });
  }
});

test('summarizeRequests rejects a malformed aggregate as a validation failure', async () => {
  const { apis } = createRequestLogsApis({
    statusSummary: async () => ({ total: '3', unclassified: '0', statusClasses: [] }),
  });
  const service = createEnterpriseAdminObservabilityService(apis);

  await assert.rejects(
    service.summarizeRequests({}),
    EnterpriseAdminObservabilityValidationError,
  );
});

test('retrieveRequest loads the redacted body detail by request-log row id', async () => {
  const { apis, calls } = createRequestLogsApis();
  const service = createEnterpriseAdminObservabilityService(apis);
  const controller = new AbortController();

  const result = await service.retrieveRequest({ id: 'log-1' }, controller.signal);

  assert.deepEqual(calls, [['requestLogs.retrieve', 'log-1', { signal: controller.signal }]]);
  assert.equal(result.traceId, 'trace-1');
  assert.equal(result.requestBody, '{"page":1}');
  assert.equal(result.responseBody, '{"data":[]}');
});

test('retrieveRequest resolves a trace id through the list filter before retrieve', async () => {
  const { apis, calls } = createRequestLogsApis({
    list: async () => createListPage([createWireRow({ id: 'log-trace' })]),
    retrieve: async (id) => createWireDetail({ id }),
  });
  const service = createEnterpriseAdminObservabilityService(apis);

  const result = await service.retrieveRequest({ traceId: 'trace-1' });

  assert.deepEqual(calls.map(([operation]) => operation), ['requestLogs.list', 'requestLogs.retrieve']);
  assert.deepEqual(calls[0][1], { traceId: 'trace-1', page: 1, pageSize: 1 });
  assert.equal(calls[1][1], 'log-trace');
  assert.equal(result.id, 'log-trace');
});

test('retrieveRequest resolves a request id and reports NOT_FOUND when nothing matches', async () => {
  const { apis, calls } = createRequestLogsApis({
    list: async () => createListPage([createWireRow({ id: 'log-request' })]),
    retrieve: async (id) => createWireDetail({ id }),
  });
  const service = createEnterpriseAdminObservabilityService(apis);

  const result = await service.retrieveRequest({ requestId: 'req-1' });
  assert.deepEqual(calls[0][1], { requestId: 'req-1', page: 1, pageSize: 1 });
  assert.equal(result.id, 'log-request');

  const missing = createRequestLogsApis({ list: async () => createListPage([]) });
  const missingService = createEnterpriseAdminObservabilityService(missing.apis);
  await assert.rejects(missingService.retrieveRequest({ traceId: 'trace-missing' }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminObservabilityServiceError);
    assert.equal(reason.code, 'NOT_FOUND');
    return true;
  });
});

test('parseEnterpriseAdminRequestLog rejects malformed rows instead of inventing fields', () => {
  assert.throws(() => parseEnterpriseAdminRequestLog(null), EnterpriseAdminObservabilityValidationError);
  assert.throws(() => parseEnterpriseAdminRequestLog({}), EnterpriseAdminObservabilityValidationError);
  assert.throws(
    () => parseEnterpriseAdminRequestLog(createWireRow({ durationMs: 'not-a-number' })),
    EnterpriseAdminObservabilityValidationError,
  );
  assert.throws(
    () => parseEnterpriseAdminRequestLog(createWireRow({ statusCode: 700 })),
    EnterpriseAdminObservabilityValidationError,
  );
});

const serviceErrorCases = [
  {
    name: '401',
    reason: Object.assign(new Error('unauthorized'), { problem: { status: 401 } }),
    code: 'AUTH_REQUIRED',
  },
  {
    name: 'missing access token',
    reason: new Error('non-open-api request requires Access-Token before request dispatch'),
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
    reason: Object.assign(new Error('invalid'), { httpStatus: 400 }),
    code: 'VALIDATION_FAILED',
  },
  {
    name: '409',
    reason: Object.assign(new Error('conflict'), { httpStatus: 409 }),
    code: 'CONFLICT',
  },
  {
    name: 'network error',
    reason: Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }),
    code: 'NETWORK_FAILED',
  },
  {
    name: 'timeout',
    reason: Object.assign(new Error('deadline exceeded'), { code: 'TIMEOUT' }),
    code: 'TIMEOUT',
  },
  {
    name: 'gateway timeout',
    reason: Object.assign(new Error('gateway timeout'), { code: 'GATEWAY_TIMEOUT' }),
    code: 'TIMEOUT',
  },
  {
    name: 'server error',
    reason: Object.assign(new Error('server error'), { code: 'SERVER_ERROR' }),
    code: 'SERVER_FAILED',
  },
];

for (const errorCase of serviceErrorCases) {
  test(`maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createRequestLogsApis({
      list: async () => { throw errorCase.reason; },
    });
    const service = createEnterpriseAdminObservabilityService(apis);

    await assert.rejects(service.listRequests({ page: 1, pageSize: 10 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminObservabilityServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.ok(reason.message.length > 0);
      return true;
    });
  });
}

test('maps malformed responses to the validation error and keeps not-found detail failures typed', async () => {
  const malformed = createRequestLogsApis({ list: async () => ({ items: [{}], pageInfo: { mode: 'offset', totalItems: '1' } }) });
  const malformedService = createEnterpriseAdminObservabilityService(malformed.apis);
  await assert.rejects(malformedService.listRequests({ page: 1, pageSize: 10 }), EnterpriseAdminObservabilityValidationError);

  const notFound = createRequestLogsApis({
    retrieve: async () => { throw Object.assign(new Error('missing'), { httpStatus: 404 }); },
  });
  const notFoundService = createEnterpriseAdminObservabilityService(notFound.apis);
  await assert.rejects(notFoundService.retrieveRequest({ id: 'log-1' }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminObservabilityServiceError);
    assert.equal(reason.code, 'NOT_FOUND');
    return true;
  });
});

test('only owned request-log DTO fields reach the console view model', () => {
  const row = parseEnterpriseAdminRequestLog(createWireRow());
  assert.deepEqual(Object.keys(row).sort(), [
    'apiSurface',
    'authMode',
    'clientIpMasked',
    'createdAt',
    'durationMs',
    'environment',
    'errorCode',
    'expiresAt',
    'failedStage',
    'id',
    'method',
    'operationId',
    'path',
    'queryParams',
    'requestHeaders',
    'requestId',
    'service',
    'statusCode',
    'tenantId',
    'traceId',
    'userId',
    'userName',
  ]);
});

test('production source has no raw transport, storage, manual auth, or generated imports', () => {
  const rules = [
    [/\bfetch\s*\(/u, 'raw fetch'],
    [/\bXMLHttpRequest\b/u, 'XMLHttpRequest'],
    [/\baxios\b/u, 'axios'],
    [/\blocalStorage\b/u, 'localStorage'],
    [/\bsessionStorage\b/u, 'sessionStorage'],
    [/\bindexedDB\b/u, 'indexedDB'],
    [/\bAuthorization\b/u, 'manual Authorization header'],
    [/['"]Access-Token['"]\s*:/u, 'manual access-token header'],
    [/generated\//u, 'generated transport import'],
    [/\/backend\/v3\/api/u, 'hard-coded backend API path'],
    [/\bhttps?:\/\//u, 'hard-coded URL'],
    [/\bmock(?:ed|s)?\b/u, 'mock data'],
    [/\bfixtures?\b/u, 'fixture data'],
    [/\bseed(?:ed)?\b/u, 'seed data'],
  ];
  const violations = [];
  for (const file of collectSourceFiles(SRC_ROOT)) {
    const source = readFileSync(file, 'utf8');
    const rel = relative(SRC_ROOT, file).replace(/\\/gu, '/');
    for (const [pattern, label] of rules) {
      if (pattern.test(source)) violations.push(`${rel}: ${label}`);
    }
  }
  assert.deepEqual(violations, []);
});

test('production source imports only the owning SDK entrypoint and local modules', () => {
  const allowedPackages = new Set(['@sdkwork/log-backend-sdk', '@sdkwork/enterprise-admin-pc-core', 'react']);
  const violations = [];
  for (const file of collectSourceFiles(SRC_ROOT)) {
    const source = readFileSync(file, 'utf8');
    const rel = relative(SRC_ROOT, file).replace(/\\/gu, '/');
    for (const match of source.matchAll(/from\s+'([^']+)'/gu)) {
      const specifier = match[1];
      if (specifier.startsWith('.')) continue;
      if (allowedPackages.has(specifier)) continue;
      if (specifier.startsWith('@sdkwork/')) {
        violations.push(`${rel}: unsupported SDK import ${specifier}`);
      } else {
        violations.push(`${rel}: unexpected external import ${specifier}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('non-zh-CN source contains no Han characters', () => {
  const violations = [];
  for (const file of collectSourceFiles(SRC_ROOT)) {
    const rel = relative(SRC_ROOT, file).replace(/\\/gu, '/');
    if (rel.startsWith('i18n/zh-CN/')) continue;
    const source = readFileSync(file, 'utf8');
    if (/\p{Script=Han}/u.test(source)) violations.push(rel);
  }
  assert.deepEqual(violations, []);
});

test('package manifest and component spec declare the sdkwork-log dependency', () => {
  const manifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  assert.equal(manifest.name, '@sdkwork/enterprise-admin-pc-admin-observability');
  assert.equal(manifest.dependencies['@sdkwork/log-backend-sdk'], 'workspace:*');
  assert.equal(manifest.dependencies['@sdkwork/enterprise-admin-pc-core'], 'workspace:*');
  assert.deepEqual(manifest.sdkwork, {
    workspace: 'sdkwork-enterprise-admin',
    architecture: 'pc-react',
    domain: 'enterprise',
    capability: 'admin-observability',
    surface: 'backend-admin',
    status: 'ready',
  });

  const spec = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'specs', 'component.spec.json'), 'utf8'));
  assert.deepEqual(spec.contracts.sdkDependencies, [{
    workspace: 'sdkwork-log-backend-sdk',
    permissionModuleId: 'log',
    surface: 'backend-api',
    credentialMode: 'dual-token',
    packageName: '@sdkwork/log-backend-sdk',
    architecture: 'pc',
  }]);
});
