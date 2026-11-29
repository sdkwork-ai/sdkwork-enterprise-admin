import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createEnterpriseAdminOverviewService,
  ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES,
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
      async list(params, requestOptions) {
        calls.push(['agents.list', params, requestOptions]);
        return page(agentRecords, { page: params?.page ?? 1, pageSize: params?.pageSize ?? 100 });
      },
    },
    auditEvents: {
      async list(params, requestOptions) {
        calls.push(['auditEvents.list', params, requestOptions]);
        return page(auditRecords, { pageSize: params?.pageSize ?? 8 });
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
    active: 12, released: 3, total: 15, source: 'iam.enterpriseSeats.list', complete: true,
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

test('forwards the caller abort signal to every SDK operation', async () => {
  const { apis, calls } = createApis();
  const controller = new AbortController();
  const service = createEnterpriseAdminOverviewService(apis, context);
  await service.loadOverview(controller.signal);

  assert.ok(calls.length > 0);
  for (const call of calls) {
    const requestOptions = call[call.length - 1];
    assert.equal(requestOptions?.signal, controller.signal);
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
    ['membersUnavailable', 'ordersUnavailable', 'seatsContextMissing'].sort(),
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
    [{ agents: { async list() { throw { httpStatus: 401 }; } } }, 'AUTH_REQUIRED'],
    [{ auditEvents: { async list() { throw new Error('backend exploded'); } } }, 'SERVER_FAILED'],
    [{ organization: { async retrieve() { throw { code: 'NETWORK_ERROR' }; } } }, 'NETWORK_FAILED'],
    [{ agents: { async list() { throw { code: 'TIMEOUT' }; } } }, 'TIMEOUT'],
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

test('marks the agent breakdown incomplete when pagination reaches the safety cap', async () => {
  const fullPage = Array.from({ length: 100 }, (_, index) => ({ agentId: `agent-${index}`, status: 'active' }));
  const { apis } = createApis({
    agents: {
      async list(params) {
        return {
          items: fullPage,
          pageInfo: {
            mode: 'offset', page: params?.page ?? 1, pageSize: 100,
            totalItems: '5000', totalPages: 50, hasMore: true,
          },
        };
      },
    },
  });
  const service = createEnterpriseAdminOverviewService(apis, { organizationId: 'org-1' });
  const overview = await service.loadOverview();

  assert.equal(overview.agents.total, 5000);
  assert.equal(overview.agents.complete, false);
  assert.equal(overview.agents.countsByStatus.active, 2000);
  assert.ok(overview.limitations.some((limitation) => limitation.code === 'agentsPartial'));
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
