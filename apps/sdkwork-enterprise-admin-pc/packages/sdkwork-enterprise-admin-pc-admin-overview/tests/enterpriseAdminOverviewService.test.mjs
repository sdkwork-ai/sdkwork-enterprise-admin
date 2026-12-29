import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createEnterpriseAdminOverviewService,
  ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES,
  ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_MAX_PAGES,
  EnterpriseAdminOverviewServiceError,
  EnterpriseAdminOverviewValidationError,
  overviewMessagesFor,
} from '../src/index.ts';
import { overviewEnUs } from '../src/i18n/en-US/enterprise/overview/page.ts';
import { overviewZhCn } from '../src/i18n/zh-CN/enterprise/overview/page.ts';

const sourceRoot = new URL('../src/', import.meta.url);

async function sourceFiles(directory = sourceRoot) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const url = new URL(entry.name, directory);
    if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, directory));
    return /\.tsx?$/.test(entry.name) ? [url] : [];
  }));
  return nested.flat();
}

const agentRecords = [
  { agentId: 'agent-1', status: 'active' },
  { agentId: 'agent-2', status: 'active' },
  { agentId: 'agent-3', status: 'draft' },
  { agentId: 'agent-4', status: 'disabled' },
  { agentId: 'agent-5', status: 'archived' },
];

const auditRecords = [
  {
    id: 'audit-1', action: 'iam.user.create', resourceType: 'user', resourceId: 'user-9',
    actorUserId: 'admin-1', createdAt: '2026-11-29T08:00:00Z',
  },
  {
    auditEventId: 'audit-2', action: 'iam.role.update', resourceType: 'role', resourceId: 'role-1',
    actorUserId: null, createdAt: '2026-11-29T09:00:00Z',
  },
  {
    id: 'audit-3', action: 'iam.seat.assign', resourceType: 'enterprise_seat',
    actorUserId: 'admin-2', createdAt: '2026-11-29T10:00:00Z',
  },
];

function page(items, pageInfo = {}) {
  return {
    items,
    pageInfo: {
      mode: 'offset',
      page: 1,
      pageSize: items.length,
      totalItems: String(items.length),
      totalPages: 1,
      hasMore: false,
      ...pageInfo,
    },
  };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    organization: {
      async retrieve(organizationId, requestOptions) {
        calls.push(['organizations.retrieve', organizationId, requestOptions]);
        return { organizationId, name: 'Acme Enterprise', status: 'active' };
      },
    },
    members: {
      async list(params, requestOptions) {
        calls.push(['members.list', params, requestOptions]);
        return page([], { pageSize: 1, totalItems: '42', totalPages: 1, hasMore: false });
      },
    },
    seats: {
      async list(tenantId, orderId, params, requestOptions) {
        calls.push(['seats.list', tenantId, orderId, params, requestOptions]);
        const totalItems = params?.status === 'active' ? '12' : '3';
        return {
          items: [],
          pageInfo: { mode: 'offset', page: 1, pageSize: 1, totalItems, totalPages: 1, hasMore: false },
        };
      },
    },
    orders: {
      async list(tenantId, applicationId, params, requestOptions) {
        calls.push(['orders.list', tenantId, applicationId, params, requestOptions]);
        return {
          items: [
            { id: 'order-1', orderNo: 'EO-1', orderStatus: 'active' },
            { id: 'order-2', orderNo: 'EO-2', orderStatus: 'cancelled' },
          ],
          pageInfo: {
            mode: 'offset', page: 1, pageSize: params?.pageSize ?? 20,
            totalItems: '2', totalPages: 1, hasMore: false,
          },
        };
      },
    },
    agents: {
      summary: {
        async retrieve(params, requestOptions) {
          calls.push(['agents.summary.retrieve', params, requestOptions]);
          return {
            total: String(agentRecords.length),
            active: String(agentRecords.filter((record) => record.status === 'active').length),
            archived: String(agentRecords.filter((record) => record.status === 'archived').length),
            localExecution: '0',
          };
        },
      },
      async list(params, requestOptions) {
        calls.push(['agents.list', params, requestOptions]);
        if (params?.status === 'draft' || params?.status === 'disabled') {
          const count = agentRecords.filter((record) => record.status === params.status).length;
          return page([], {
            page: 1,
            pageSize: params?.pageSize ?? 1,
            totalItems: String(count),
            totalPages: count > 0 ? 1 : 0,
            hasMore: false,
          });
        }
        return page(agentRecords, { page: params?.page ?? 1, pageSize: params?.pageSize ?? 100 });
      },
    },
    auditEvents: {
      async list(params, requestOptions) {
        calls.push(['auditEvents.list', params, requestOptions]);
        return page(auditRecords, { pageSize: params?.pageSize ?? 8 });
      },
    },
    grants: {
      async list(tenantId, params, requestOptions) {
        calls.push(['grants.list', tenantId, params, requestOptions]);
        const items = [
          { id: 'grant-1', orderStatus: 'active', seatCount: 15, activeSeatCount: 12 },
          { id: 'grant-2', orderStatus: 'cancelled', seatCount: 5, activeSeatCount: 0 },
        ];
        return { items, pageInfo: { mode: 'offset', page: 1, pageSize: params?.pageSize ?? 100, totalItems: '2', totalPages: 1, hasMore: false } };
      },
    },
    publisherOrders: {
      async list(tenantId, params, requestOptions) {
        calls.push(['publisherOrders.list', tenantId, params, requestOptions]);
        const items = [{ id: 'pub-1', orderStatus: 'active', seatCount: 100, activeSeatCount: 80 }];
        return { items, pageInfo: { mode: 'offset', page: 1, pageSize: params?.pageSize ?? 100, totalItems: '1', totalPages: 1, hasMore: false } };
      },
    },
    usage: {
      async retrieveSummary(query) {
        calls.push(['usage.retrieveSummary', query]);
        return {
          turns: 10, sessionCount: 3,
          tokens: { input: 100, output: 50, cached: 5, total: 150 },
          cost: 1.5,
        };
      },
      async buildAnalytics(query) {
        calls.push(['usage.buildAnalytics', query]);
        return {
          topModels: [
            { key: 'model-b', label: 'model-b', turns: 2, tokens: { input: 30, output: 20, cached: null, total: 50 } },
            { key: 'model-a', label: 'model-a', turns: 10, tokens: { input: 100, output: 50, cached: 5, total: 150 } },
          ],
          truncated: false,
        };
      },
    },
    requests: {
      async summarizeRequests(query) {
        calls.push(['requests.summarizeRequests', query]);
        return {
          total: 20, unclassified: 1,
          counts: { '2xx': 15, '3xx': 1, '4xx': 3, '5xx': 1 },
          duration: { count: 19, avgDurationMs: 10, maxDurationMs: 100, p95DurationMs: 90 },
        };
      },
    },
    skills: {
      async listPackages(query) {
        calls.push(['skills.listPackages', query]);
        return { items: [{ status: 'active' }, { status: 'disabled' }], total: 2, page: 1, pageSize: 100 };
      },
    },
    plugins: {
      async listPlugins(query) {
        calls.push(['plugins.listPlugins', query]);
        return { items: [{ status: 'active' }], total: 1, page: 1, pageSize: 100 };
      },
    },
    connectors: {
      async listServers(query) {
        calls.push(['connectors.listServers', query]);
        return { items: [{ lifecycleStatus: 'active' }, { lifecycleStatus: 'draft' }], total: 2, page: 1, pageSize: 100 };
      },
    },
    models: {
      async listModels(query) {
        calls.push(['models.listModels', query]);
        return {
          items: [
            { status: 'active', id: 'model-a', model: 'model-a', displayName: 'Model A' },
            { status: 'inactive', id: 'model-b', displayName: 'Model B' },
          ],
          total: 2, page: 1, pageSize: 100,
        };
      },
    },
    commerce: {
      async listOrders(query) {
        calls.push(['commerce.listOrders', query]);
        return {
          items: [
            { status: 'paid', totalAmount: '10000', paidAmount: '10000', currencyCode: 'USD' },
            { status: 'pending_payment', totalAmount: '5000', currencyCode: 'USD' },
          ],
          total: 2, page: 1, pageSize: 100,
        };
      },
      async listRefunds(query) {
        calls.push(['commerce.listRefunds', query]);
        return {
          items: [{ status: 'succeeded', amount: '2000', currencyCode: 'USD' }],
          total: 1, page: 1, pageSize: 100,
        };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

const context = { organizationId: 'org-1', tenantId: 'tenant-1', applicationId: 'app-1', orderId: 'order-1' };

test('maps organization, member, seat, order and agent totals from live SDK operations', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOverviewService(apis, context);
  const overview = await service.loadOverview();

  assert.equal(overview.organization.id, 'org-1');
  assert.equal(overview.organization.name, 'Acme Enterprise');
  assert.equal(overview.organization.status, 'active');
  assert.deepEqual(overview.members, {
    value: 42, source: 'iam.organizationMemberships.roster.list', complete: true,
  });
  assert.deepEqual(overview.seats, {
    used: 12, available: 3, total: 15, source: 'iam.enterpriseSeats.list', complete: true,
  });
  assert.deepEqual(overview.orders, {
    total: 2, active: 1, source: 'iam.enterpriseOrders.list', complete: true,
  });
  assert.equal(overview.agents.total, 5);
  assert.equal(overview.agents.complete, true);
  assert.deepEqual(overview.agents.countsByStatus, {
    draft: 1, active: 2, disabled: 1, archived: 1, deleted: 0,
  });
  assert.equal(overview.auditActivity.value, 3);
  assert.equal(overview.recentAuditEvents[0].action, 'iam.user.create');
  assert.deepEqual(overview.aiUsage, {
    turns: 10, sessionCount: 3, inputTokens: 100, outputTokens: 50, cachedTokens: 5,
    totalTokens: 150, cost: 1.5, source: 'ai.agents.usage.summary.retrieve',
  });
  assert.deepEqual(overview.requests, {
    total: 20, unclassified: 1,
    counts: { '2xx': 15, '3xx': 1, '4xx': 3, '5xx': 1 },
    duration: { count: 19, avgDurationMs: 10, maxDurationMs: 100, p95DurationMs: 90 },
    source: 'log.requestLogs.statusSummary.retrieve',
  });
  assert.deepEqual(overview.skills, { total: 2, active: 1, complete: true, source: 'skills.skillPackages.list' });
  assert.deepEqual(overview.plugins, { total: 1, active: 1, complete: true, source: 'plugins.pluginsAdmin.listPlugins' });
  assert.deepEqual(overview.connectors, { total: 2, active: 1, complete: true, source: 'mcp.servers.list' });
  assert.deepEqual(overview.models, { total: 2, active: 1, complete: true, source: 'ai.models.list' });
  assert.deepEqual(overview.finance, {
    ordersTotal: 2, refundsTotal: 1, loadedOrders: 2, loadedRefunds: 1, complete: true,
    currencies: [{
      currency: 'USD', orderAmountMinor: '15000', paidMinor: '10000',
      refundSucceededMinor: '2000', netPaidMinor: '8000', paidOrderCount: 1,
    }],
    source: 'order.orders.admin.list',
  });
  assert.deepEqual(overview.entitlements, {
    total: 2, active: 1, seatsPurchased: 15, seatsInUse: 12, complete: true, source: 'iam.enterpriseGrants.list',
  });
  assert.deepEqual(overview.publisherSales, {
    total: 1, active: 1, seatsPurchased: 100, seatsInUse: 80, complete: true, source: 'iam.publisherEnterpriseOrders.list',
  });
  assert.deepEqual(overview.modelRanking, {
    entries: [
      { key: 'model-a', label: 'Model A', turns: 10, totalTokens: 150, inputTokens: 100, outputTokens: 50 },
      { key: 'model-b', label: 'Model B', turns: 2, totalTokens: 50, inputTokens: 30, outputTokens: 20 },
    ],
    truncated: false,
    source: 'ai.agents.usage.records.list',
  });
  assert.deepEqual(overview.limitations, []);
  assert.deepEqual(ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES, ['draft', 'active', 'disabled', 'archived', 'deleted']);

  const memberCall = calls.find(([name]) => name === 'members.list');
  assert.ok(memberCall);
  assert.deepEqual(memberCall[1], { organizationId: 'org-1', page: 1, pageSize: 1 });
  assert.ok(calls.some(([name, tenantId, orderId, params]) => name === 'seats.list'
    && tenantId === 'tenant-1' && orderId === 'order-1' && params.status === 'active'));
  assert.ok(calls.some(([name, tenantId, applicationId]) => name === 'orders.list'
    && tenantId === 'tenant-1' && applicationId === 'app-1'));
  assert.ok(!calls.some(([, , , params]) => params !== null && typeof params === 'object' && 'tenantId' in params));
});

test('uses owning catalog summary counters instead of sampling first list pages', async () => {
  const { apis, calls } = createApis({
    skills: {
      async retrievePackageSummary(query) {
        calls.push(['skills.retrievePackageSummary', query]);
        return { total: 250, active: 180, disabled: 70, featured: 3 };
      },
      async listPackages() { throw new Error('skills list must not be called when summary exists'); },
    },
    plugins: {
      async retrievePluginSummary(query) {
        calls.push(['plugins.retrievePluginSummary', query]);
        return { total: 30, active: 20, draft: 10, featured: 2 };
      },
      async listPlugins() { throw new Error('plugins list must not be called when summary exists'); },
    },
    connectors: {
      async retrieveServerSummary(query) {
        calls.push(['connectors.retrieveServerSummary', query]);
        return { total: 40, active: 35, disabled: 5 };
      },
      async listServers() { throw new Error('connectors list must not be called when summary exists'); },
    },
  });
  const overview = await createEnterpriseAdminOverviewService(apis, context).loadOverview();

  assert.deepEqual(overview.skills, {
    total: 250, active: 180, complete: true, source: 'skills.skillPackages.summary.retrieve',
  });
  assert.deepEqual(overview.plugins, {
    total: 30, active: 20, complete: true, source: 'plugins.pluginsAdmin.summarizePlugins',
  });
  assert.deepEqual(overview.connectors, {
    total: 40, active: 35, complete: true, source: 'mcp.servers.summary.retrieve',
  });
  assert.equal(calls.filter(([name]) => [
    'skills.retrievePackageSummary',
    'plugins.retrievePluginSummary',
    'connectors.retrieveServerSummary',
  ].includes(name)).length, 3);
});

test('forwards the caller abort signal to every SDK operation', async () => {
  const { apis, calls } = createApis();
  const controller = new AbortController();
  const service = createEnterpriseAdminOverviewService(apis, context);
  await service.loadOverview(controller.signal);

  assert.ok(calls.length > 0);
  for (const call of calls) {
    // The usage port contract carries no abort signal (the console usage service
    // signature has none); every other port receives the caller's signal.
    if (call[0] === 'usage.retrieveSummary' || call[0] === 'usage.buildAnalytics') continue;
    const requestOptions = call[call.length - 1];
    assert.equal(requestOptions?.signal, controller.signal, call[0]);
  }
});

test('maps and limits administrator audit rows without inventing fields', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1', auditEventLimit: 2 });
  const overview = await service.loadOverview();

  assert.equal(overview.recentAuditEvents.length, 2);
  assert.equal(overview.auditActivity.value, 2);
  assert.deepEqual(overview.recentAuditEvents[0], {
    id: 'audit-1',
    action: 'iam.user.create',
    resourceType: 'user',
    resourceId: 'user-9',
    actorUserId: 'admin-1',
    createdAt: '2026-11-29T08:00:00Z',
    source: 'iam.auditEvents.list',
  });
  assert.deepEqual(overview.recentAuditEvents[1], {
    id: 'audit-2',
    action: 'iam.role.update',
    resourceType: 'role',
    resourceId: 'role-1',
    actorUserId: null,
    createdAt: '2026-11-29T09:00:00Z',
    source: 'iam.auditEvents.list',
  });
  const auditCall = calls.find(([name]) => name === 'auditEvents.list');
  assert.ok(auditCall);
  assert.deepEqual(auditCall[1], { page: 1, pageSize: 2 });
});

test('skips audit rows without an action instead of fabricating an event', async () => {
  const { apis } = createApis({
    auditEvents: {
      async list() {
        return page([{ id: 'audit-missing-action' }, { id: 'audit-9', action: 'iam.user.disable' }]);
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1' });
  const overview = await service.loadOverview();

  assert.equal(overview.recentAuditEvents.length, 1);
  assert.equal(overview.recentAuditEvents[0].id, 'audit-9');
  assert.equal(overview.recentAuditEvents[0].resourceType, null);
  assert.equal(overview.recentAuditEvents[0].actorUserId, null);
});

test('omits member, seat and order metrics when their ports or context are absent', async () => {
  const { apis, calls } = createApis();
  const apisWithoutOptionalPorts = { ...apis, members: undefined, orders: undefined };
  const service = createEnterpriseAdminOverviewService(apisWithoutOptionalPorts, { organizationId: 'org-1' });
  const overview = await service.loadOverview();

  assert.equal(overview.members, null);
  assert.equal(overview.seats, null);
  assert.equal(overview.orders, null);
  assert.deepEqual(
    overview.limitations.map((limitation) => limitation.code).sort(),
    ['entitlementsUnavailable', 'membersUnavailable', 'ordersUnavailable', 'publisherSalesUnavailable', 'seatsContextMissing'].sort(),
  );
  assert.ok(!calls.some(([name]) => name === 'seats.list'));
  assert.equal(overview.agents.total, 5);
  assert.equal(overview.auditActivity.value, 3);
});

test('keeps required metrics when optional SDK operations fail and reports limitations', async () => {
  const { apis } = createApis({
    members: { async list() { throw new Error('members unavailable'); } },
    seats: { async list() { throw new Error('seats unavailable'); } },
    orders: { async list() { throw new Error('orders unavailable'); } },
  });
  const service = createEnterpriseAdminOverviewService(apis, context);
  const overview = await service.loadOverview();

  assert.equal(overview.members, null);
  assert.equal(overview.seats, null);
  assert.equal(overview.orders, null);
  assert.deepEqual(
    overview.limitations.map((limitation) => limitation.code).sort(),
    ['membersUnavailable', 'ordersUnavailable', 'seatsUnavailable'].sort(),
  );
  assert.equal(overview.agents.total, 5);
  assert.equal(overview.auditActivity.value, 3);
});

test('reports unavailable totals when the SDK omits page totals', async () => {
  const { apis } = createApis({
    members: {
      async list() {
        return { items: [], pageInfo: { mode: 'cursor', hasMore: true } };
      },
    },
    seats: {
      async list() {
        return { items: [], pageInfo: { mode: 'cursor', hasMore: true } };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, context);
  const overview = await service.loadOverview();

  assert.equal(overview.members, null);
  assert.equal(overview.seats, null);
  const codes = overview.limitations.map((limitation) => limitation.code);
  assert.ok(codes.includes('membersTotalUnavailable'));
  assert.ok(codes.includes('seatTotalsUnavailable'));
});

test('normalizes required SDK failures into typed overview errors', async () => {
  const cases = [
    [{ organization: { async retrieve() { throw { code: 'FORBIDDEN' }; } } }, 'PERMISSION_DENIED'],
    [{ agents: { summary: { async retrieve() { throw { httpStatus: 401 }; } }, async list() { throw { httpStatus: 401 }; } } }, 'AUTH_REQUIRED'],
    [{ auditEvents: { async list() { throw new Error('backend exploded'); } } }, 'SERVER_FAILED'],
    [{ organization: { async retrieve() { throw { code: 'NETWORK_ERROR' }; } } }, 'NETWORK_FAILED'],
    [{ agents: { summary: { async retrieve() { throw { code: 'TIMEOUT' }; } }, async list() { throw { code: 'TIMEOUT' }; } } }, 'TIMEOUT'],
    [{ auditEvents: { async list() { throw { code: 'VALIDATION_ERROR' }; } } }, 'VALIDATION_FAILED'],
  ];

  for (const [overrides, expectedCode] of cases) {
    const { apis } = createApis(overrides);
    const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1' });
    await assert.rejects(service.loadOverview(), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminOverviewServiceError);
      assert.equal(reason.code, expectedCode);
      return true;
    });
  }
});

test('fails closed without a valid organization context', () => {
  const { apis } = createApis();
  assert.throws(
    () => createEnterpriseAdminOverviewService(apis, { organizationId: '' }),
    EnterpriseAdminOverviewValidationError,
  );
  assert.throws(
    () => createEnterpriseAdminOverviewService(apis, { organizationId: '0' }),
    EnterpriseAdminOverviewValidationError,
  );
});

test('resolves a lazy tenant id on every load', async () => {
  let tenantId = 'tenant-1';
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOverviewService(apis, {
    organizationId: 'org-1', tenantId: () => tenantId, orderId: 'order-1',
  });
  await service.loadOverview();
  tenantId = 'tenant-2';
  await service.loadOverview();

  const seatCalls = calls.filter(([name]) => name === 'seats.list');
  assert.equal(seatCalls.length, 4);
  assert.equal(seatCalls[0][1], 'tenant-1');
  assert.equal(seatCalls[2][1], 'tenant-2');
});

test('reads the agent breakdown from the server summary with a constant request count', async () => {
  const calls = [];
  const { apis } = createApis({
    agents: {
      summary: {
        async retrieve(params, requestOptions) {
          calls.push(['agents.summary.retrieve', params, requestOptions]);
          return { total: '5000', active: '3000', archived: '200', localExecution: '0' };
        },
      },
      async list(params, requestOptions) {
        calls.push(['agents.list', params, requestOptions]);
        const totals = { draft: '1000', disabled: '800' };
        const total = totals[params?.status] ?? '0';
        return {
          items: [],
          pageInfo: {
            mode: 'offset', page: 1, pageSize: params?.pageSize ?? 1,
            totalItems: total, totalPages: 1, hasMore: false,
          },
        };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1' });
  const overview = await service.loadOverview();

  assert.equal(overview.agents.total, 5000);
  assert.equal(overview.agents.complete, true);
  assert.deepEqual(overview.agents.countsByStatus, {
    draft: 1000, active: 3000, disabled: 800, archived: 200, deleted: 0,
  });
  assert.equal(calls.filter(([name]) => name.startsWith('agents.')).length, 3);
  assert.ok(!overview.limitations.some((limitation) => limitation.code === 'agentsPartial'));
});

test('derives the seat order from the first active grant when no order id is injected', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1', tenantId: 'tenant-1' });
  const overview = await service.loadOverview();

  assert.deepEqual(overview.seats, {
    used: 12, available: 3, total: 15, source: 'iam.enterpriseSeats.list', complete: true,
  });
  assert.ok(calls.some(([name, tenantId, orderId]) => name === 'seats.list' && tenantId === 'tenant-1' && orderId === 'grant-1'));
});

test('prefers the membership team seat overview without requiring an IAM enterprise order', async () => {
  const calls = [];
  const { apis } = createApis({
    seatOverview: {
      async getSeatOverview() {
        calls.push(['teamSeatOverview.retrieve']);
        return {
          hasSubscription: true,
          seatsPurchased: 5,
          seatsUsed: 2,
          organizationSeatsAvailable: 3,
        };
      },
    },
    grants: {
      async list(tenantId, params, requestOptions) {
        calls.push(['grants.list', tenantId, params, requestOptions]);
        return { items: [], pageInfo: { mode: 'offset', page: 1, pageSize: 100, totalItems: '0', totalPages: 0, hasMore: false } };
      },
    },
    publisherOrders: {
      async list(tenantId, params, requestOptions) {
        calls.push(['publisherOrders.list', tenantId, params, requestOptions]);
        return { items: [], pageInfo: { mode: 'offset', page: 1, pageSize: 100, totalItems: '0', totalPages: 0, hasMore: false } };
      },
    },
  });
  const overview = await createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1', tenantId: 'tenant-1' }).loadOverview();

  assert.deepEqual(overview.seats, {
    used: 2, available: 3, total: 5, source: 'membership.teamSeatOverview.retrieve', complete: true,
  });
  assert.equal(calls.filter(([name]) => name === 'teamSeatOverview.retrieve').length, 1);
  assert.equal(calls.filter(([name]) => name === 'seats.list').length, 0);
  assert.equal(overview.limitations.some((limitation) => limitation.code === 'seatsContextMissing'), false);
});

test('reports the membership team seat query failure without fabricating a zero', async () => {
  const { apis } = createApis({
    seatOverview: {
      async getSeatOverview() {
        throw new Error('team seat overview unavailable');
      },
    },
  });
  const overview = await createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1', tenantId: 'tenant-1' }).loadOverview();

  assert.equal(overview.seats, null);
  assert.ok(overview.limitations.some((limitation) => (
    limitation.code === 'seatsUnavailable'
    && limitation.source === 'membership.teamSeatOverview.retrieve'
  )));
});

test('reports malformed membership team seat totals as unavailable', async () => {
  const { apis } = createApis({
    seatOverview: {
      async getSeatOverview() {
        return { seatsPurchased: 5, seatsUsed: '2' };
      },
    },
  });
  const overview = await createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1', tenantId: 'tenant-1' }).loadOverview();

  assert.equal(overview.seats, null);
  assert.ok(overview.limitations.some((limitation) => (
    limitation.code === 'seatsUnavailable'
    && limitation.source === 'membership.teamSeatOverview.retrieve'
  )));
});

test('reports extension sections unavailable instead of fabricated zeros when ports are absent', async () => {
  const { apis } = createApis();
  const bareApis = {
    organization: apis.organization,
    members: apis.members,
    seats: apis.seats,
    agents: apis.agents,
    auditEvents: apis.auditEvents,
  };
  const service = createEnterpriseAdminOverviewService(bareApis, { organizationId: 'org-1' });
  const overview = await service.loadOverview();

  assert.equal(overview.aiUsage, null);
  assert.equal(overview.requests, null);
  assert.equal(overview.skills, null);
  assert.equal(overview.plugins, null);
  assert.equal(overview.connectors, null);
  assert.equal(overview.models, null);
  assert.equal(overview.finance, null);
  assert.equal(overview.entitlements, null);
  assert.equal(overview.publisherSales, null);
  assert.equal(overview.modelRanking, null);
  const codes = overview.limitations.map((limitation) => limitation.code);
  for (const code of [
    'usageUnavailable', 'requestsUnavailable', 'skillsUnavailable', 'pluginsUnavailable',
    'connectorsUnavailable', 'modelsUnavailable', 'financeUnavailable',
    'entitlementsUnavailable', 'publisherSalesUnavailable', 'modelRankingUnavailable',
  ]) {
    assert.ok(codes.includes(code), code);
  }
});

test('marks finance sums partial when the bounded window does not cover the ledger', async () => {
  const { apis } = createApis({
    commerce: {
      async listOrders() {
        return {
          items: [{ status: 'paid', totalAmount: '10000', paidAmount: '10000', currencyCode: 'USD' }],
          total: 500, page: 1, pageSize: 100,
        };
      },
      async listRefunds() {
        return { items: [], total: 0, page: 1, pageSize: 100 };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, context);
  const overview = await service.loadOverview();

  assert.equal(overview.finance.complete, false);
  assert.equal(overview.finance.ordersTotal, 500);
  assert.equal(overview.finance.loadedOrders, 1);
  assert.ok(overview.limitations.some((limitation) => limitation.code === 'financePartial'));
});

test('marks the model ranking partial when the analytics window is truncated and unavailable when it fails', async () => {
  const summaryStub = async () => ({
    turns: 10, sessionCount: 3,
    tokens: { input: 100, output: 50, cached: 5, total: 150 },
    cost: 1.5,
  });
  const entry = { key: 'model-a', label: 'model-a', turns: 10, tokens: { input: 100, output: 50, cached: 5, total: 150 } };

  const partialApis = createApis({
    usage: {
      retrieveSummary: summaryStub,
      async buildAnalytics() {
        return { topModels: [entry], truncated: true };
      },
    },
  }).apis;
  const partialOverview = await createEnterpriseAdminOverviewService(partialApis, context).loadOverview();
  assert.equal(partialOverview.modelRanking?.truncated, true);
  assert.equal(partialOverview.modelRanking?.entries[0]?.label, 'Model A');
  assert.ok(partialOverview.limitations.some((limitation) => limitation.code === 'modelRankingPartial'));

  const failingApis = createApis({
    usage: {
      retrieveSummary: summaryStub,
      async buildAnalytics() {
        throw new Error('analytics down');
      },
    },
  }).apis;
  const failingOverview = await createEnterpriseAdminOverviewService(failingApis, context).loadOverview();
  assert.equal(failingOverview.modelRanking, null);
  assert.ok(failingOverview.limitations.some((limitation) => limitation.code === 'modelRankingUnavailable'));
  // The summary section still renders from its own operation.
  assert.equal(failingOverview.aiUsage?.totalTokens, 150);
});

test('reuses the analytics snapshot summary for AI usage instead of issuing a second summary request', async () => {
  let summaryCalls = 0;
  const { apis } = createApis({
    usage: {
      async retrieveSummary() {
        summaryCalls += 1;
        throw new Error('the dedicated usage summary should not be called');
      },
      async buildAnalytics() {
        return {
          summary: {
            turns: 10, sessionCount: 3,
            tokens: { input: 100, output: 50, cached: 5, total: 150 },
            cost: 1.5,
          },
          topModels: [
            { key: 'model-a', label: 'model-a', turns: 10, tokens: { input: 100, output: 50, cached: 5, total: 150 } },
          ],
          truncated: false,
        };
      },
    },
  });
  const overview = await createEnterpriseAdminOverviewService(apis, context).loadOverview();

  assert.equal(summaryCalls, 0);
  assert.equal(overview.aiUsage?.totalTokens, 150);
  assert.equal(overview.modelRanking?.entries[0]?.totalTokens, 150);
});

test('loadTrends sums one bounded usage-record walk into UTC buckets without per-bucket summary calls', async () => {
  const recordQueries = [];
  let summaryCalls = 0;
  const { apis } = createApis({
    usage: {
      async retrieveSummary() {
        summaryCalls += 1;
        throw new Error('the dedicated usage summary should not be called for trends');
      },
      async listRecords(query) {
        recordQueries.push(query);
        return {
          items: [
            { occurredAt: '2026-12-12T01:00:00.000Z', turns: 2, tokens: { total: 100 } },
            { occurredAt: '2026-12-11T23:30:00.000Z', turns: 1, tokens: { total: 50 } },
          ],
          total: 2,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 100,
          nextCursor: null,
        };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, {
    organizationId: 'org-1',
    now: () => new Date('2026-12-12T10:30:00.000Z'),
  });

  const trends = await service.loadTrends('day');

  assert.equal(summaryCalls, 0);
  assert.equal(recordQueries.length, 1);
  assert.deepEqual(recordQueries[0], {
    from: trends.buckets[0].start,
    to: trends.windowEnd,
    pageSize: 100,
    page: 1,
  });
  assert.equal(trends.buckets.length, 30);
  assert.equal(trends.usageComplete, true);
  const pointAt = (bucketStart) => trends.usage.find((point) => point.bucketStart === bucketStart);
  assert.deepEqual(pointAt('2026-12-12T00:00:00.000Z'), {
    bucketStart: '2026-12-12T00:00:00.000Z', tokens: 100, calls: 2,
  });
  assert.deepEqual(pointAt('2026-12-11T00:00:00.000Z'), {
    bucketStart: '2026-12-11T00:00:00.000Z', tokens: 50, calls: 1,
  });
  assert.deepEqual(pointAt('2026-12-10T00:00:00.000Z'), {
    bucketStart: '2026-12-10T00:00:00.000Z', tokens: 0, calls: 0,
  });
  assert.deepEqual(
    trends.limitations.filter((limitation) => limitation.code.startsWith('usageTrend')),
    [],
  );
});

test('loadTrends marks usage partial when the bounded usage-record walk hits its page cap', async () => {
  let queries = 0;
  const { apis } = createApis({
    usage: {
      async retrieveSummary() {
        throw new Error('the dedicated usage summary should not be called for trends');
      },
      async listRecords(query) {
        queries += 1;
        return {
          items: Array.from({ length: 100 }, () => ({
            occurredAt: '2026-12-12T01:00:00.000Z',
            turns: 1,
            tokens: { total: 1 },
          })),
          total: 1000,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 100,
          nextCursor: `cursor-${queries}`,
        };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, {
    organizationId: 'org-1',
    now: () => new Date('2026-12-12T10:30:00.000Z'),
  });

  const trends = await service.loadTrends('day');

  assert.equal(queries, ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_MAX_PAGES);
  assert.equal(trends.usageComplete, false);
  assert.deepEqual(
    trends.limitations.filter((limitation) => limitation.code.startsWith('usageTrend')),
    [{ code: 'usageTrendPartial', source: 'ai.agents.usage.records.list' }],
  );
});

test('loadTrends reports usage unavailable when the usage records port is absent', async () => {
  const summary = {
    turns: 10, sessionCount: 3,
    tokens: { input: 100, output: 50, cached: 5, total: 150 },
    cost: 1.5,
  };
  const { apis } = createApis({
    usage: {
      async retrieveSummary() { return summary; },
      async buildAnalytics() { return { summary, topModels: [], truncated: false }; },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1' });

  const trends = await service.loadTrends('day');

  assert.equal(trends.usage, null);
  assert.equal(trends.usageComplete, false);
  assert.ok(trends.limitations.some((limitation) => (
    limitation.code === 'usageTrendUnavailable'
    && limitation.source === 'ai.agents.usage.records.list'
  )));
});

test('production sources stay inside generated SDK entrypoints and away from raw HTTP or local persistence', async () => {
  for (const file of await sourceFiles()) {
    const relativePath = fileURLToPath(file).replaceAll('\\', '/');
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /\bfetch\s*\(/u, relativePath);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, relativePath);
    assert.doesNotMatch(source, /\bAuthorization\b/u, relativePath);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, relativePath);
    assert.doesNotMatch(source, /generated\/server-openapi/u, relativePath);
    assert.doesNotMatch(source, /@sdkwork\/[a-z0-9-]+-app-sdk/u, relativePath);
    assert.doesNotMatch(source, /from\s+['"][^'"]*\/generated\//u, relativePath);
  }
});

test('all copy lives in the zh-CN and en-US catalogs with identical key sets', async () => {
  assert.deepEqual(Object.keys(overviewZhCn).sort(), Object.keys(overviewEnUs).sort());
  assert.equal(overviewMessagesFor('zh-CN'), overviewZhCn);
  assert.equal(overviewMessagesFor('en-US'), overviewEnUs);
  assert.notEqual(overviewZhCn.title, overviewEnUs.title);

  for (const file of await sourceFiles()) {
    const relativePath = fileURLToPath(file).replaceAll('\\', '/');
    if (relativePath.includes('/i18n/zh-CN/')) continue;
    assert.doesNotMatch(await readFile(file, 'utf8'), /[\u4E00-\u9FFF]/u, relativePath);
  }
});
