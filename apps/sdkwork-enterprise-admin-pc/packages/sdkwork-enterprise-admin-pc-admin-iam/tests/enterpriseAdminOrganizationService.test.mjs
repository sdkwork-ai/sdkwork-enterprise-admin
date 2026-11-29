import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminOrganizationPort,
  EnterpriseAdminOrganizationError,
} from '../src/index.ts';

const organization = { id: 'org-1', organizationId: 'org-1', name: '星海科技' };
const departments = [
  { id: 'dept-1', departmentId: 'dept-1', organizationId: 'org-1', name: '产品技术中心', parentDepartmentId: null, sortOrder: 0 },
  { id: 'dept-2', departmentId: 'dept-2', organizationId: 'org-1', name: '平台研发部', parentDepartmentId: 'dept-1', sortOrder: 0 },
];
const users = [
  { id: 'user-1', username: 'lin', displayName: '林知远', email: 'lin@example.com', phone: '13800000000', status: 'active', lastLoginAt: '2026-11-28T09:00:00Z' },
  { id: 'user-2', username: 'zhou', displayName: '周子昂', email: 'zhou@example.com', phone: '13800000001', status: 'locked', lastLoginAt: '' },
];
const roster = [
  { membershipId: 'member-1', organizationId: 'org-1', userId: 'user-1', displayName: '林知远', username: 'lin', departments: [{ departmentId: 'dept-1' }, { departmentId: 'dept-2' }] },
  { membershipId: 'member-2', organizationId: 'org-1', userId: 'user-2', displayName: '周子昂', username: 'zhou', departments: [{ departmentId: 'dept-2' }] },
];

function page(items, pageInfo = {}) {
  return {
    items,
    pageInfo: { mode: 'offset', page: 1, pageSize: 100, totalItems: String(items.length), totalPages: 1, hasMore: false, ...pageInfo },
  };
}

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    organizations: {
      async list(params) { calls.push(['organizations.list', params]); return page([organization]); },
    },
    departments: {
      async list(params) { calls.push(['departments.list', params]); return page(departments); },
      async create(body) { calls.push(['departments.create', body]); return { ...departments[0], ...body, id: 'dept-3', departmentId: 'dept-3' }; },
      async update(id, body) { calls.push(['departments.update', id, body]); return { ...departments[0], ...body, id, departmentId: id }; },
      async delete(id) { calls.push(['departments.delete', id]); },
    },
    organizationMemberships: {
      async list(params) { calls.push(['memberships.list', params]); return page(roster); },
      async create(body) { calls.push(['memberships.create', body]); return { membershipId: 'member-3', ...body }; },
      async delete(id) { calls.push(['memberships.delete', id]); },
      async update(id, body) { calls.push(['memberships.update', id, body]); return { membershipId: id, ...body }; },
      departments: {
        async update(id, body) { calls.push(['memberships.departments.update', id, body]); return { membershipId: id }; },
      },
      roster: {
        async list(params) { calls.push(['roster.list', params]); return page(roster, { page: params?.page ?? 1, pageSize: params?.pageSize ?? 100 }); },
      },
    },
    users: {
      async list(params) { calls.push(['users.list', params]); return page(users); },
      async create(body) { calls.push(['users.create', body]); return { ...users[0], ...body, id: 'user-3' }; },
      async update(id, body) { calls.push(['users.update', id, body]); return { ...users[0], ...body, id }; },
      async delete(id) { calls.push(['users.delete', id]); },
    },
    ...overrides,
  };
  return { apis, calls };
}

const query = { departmentId: 'dept-1', includeDescendants: true, keyword: '', status: 'all', page: 1, pageSize: 8 };

test('maps IAM organization departments and member counts', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listDepartments();
  assert.equal(result[0].memberCount, 1);
  assert.equal(result[1].memberCount, 2);
  assert.deepEqual(calls[0], ['departments.list', { organizationId: 'org-1', page: 1, pageSize: 100 }]);
  assert.ok(calls.every(([name]) => name !== 'organizations.list'));
  assert.ok(calls.every(([, params]) => !('tenantId' in (params ?? {}))));
});

test('uses server roster pagination for unfiltered member queries', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listMembers(query);
  assert.equal(result.total, 2);
  assert.deepEqual(result.items[0].departmentIds, ['dept-1', 'dept-2']);
  assert.equal(result.items[0].lastActiveAt, '2026-11-28T09:00:00Z');
  assert.deepEqual(calls.find(([name]) => name === 'roster.list')[1], {
    organizationId: 'org-1', page: 1, pageSize: 8, departmentId: 'dept-1', includeDescendants: true,
  });
});

test('filters status and candidate exclusions before client-side pagination', async () => {
  const { apis } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listMembers({ ...query, departmentId: null, status: 'locked', excludeDepartmentId: 'dept-2', pageSize: 1 });
  assert.equal(result.total, 0);
  const active = await port.listMembers({ ...query, departmentId: null, status: 'active', excludeDepartmentId: 'dept-missing', pageSize: 1 });
  assert.equal(active.total, 1);
  assert.equal(active.items[0].id, 'user-1');
});

test('creates a user, organization membership and department assignments through IAM', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.createMember({
    name: '新成员', username: 'new.user', email: 'new@example.com', phone: '', status: 'active', departmentIds: ['dept-2'], initialPassword: 'password123',
  });
  assert.equal(result.id, 'user-3');
  assert.deepEqual(calls.find(([name]) => name === 'users.create')[1], {
    username: 'new.user', displayName: '新成员', email: 'new@example.com', phone: '', status: 'active', initialPassword: 'password123',
  });
  assert.deepEqual(calls.find(([name]) => name === 'memberships.create')[1], {
    organizationId: 'org-1', userId: 'user-3', membershipKind: 'employee',
  });
  assert.deepEqual(calls.find(([name]) => name === 'memberships.departments.update')[2], {
    organizationId: 'org-1', departments: [{ departmentId: 'dept-2', isPrimary: false }],
  });
});

test('accepts alternate IAM identity fields without abandoning the valid fallback', async () => {
  const { apis, calls } = createApis();
  apis.departments.create = async (body) => ({ id: 'dept-alt', organizationId: 'org-1', name: body.name });
  apis.organizationMemberships.list = async () => page([{ id: 'member-alt', organizationId: 'org-1', userId: 'user-1' }]);
  apis.users.list = async () => page([{ userId: 'user-1', username: 'lin', displayName: '林知远', status: 'active' }]);
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');

  assert.equal((await port.createDepartment({ name: '备用部门', parentId: null, sortOrder: 0 })).id, 'dept-alt');
  assert.equal((await port.listMembers(query)).items[0].id, 'user-1');
  await port.updateMember('user-1', {
    name: '林知远', username: 'lin', email: 'lin@example.com', phone: '', status: 'active', departmentIds: ['dept-1'], initialPassword: '',
  });
  assert.deepEqual(calls.find(([name]) => name === 'memberships.departments.update')[1], 'member-alt');
});

test('uses a membership id fallback and retains compensation failures in the error cause', async () => {
  const { apis, calls } = createApis();
  apis.organizationMemberships.create = async (body) => ({ id: 'member-alt', ...body });
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.createMember({
    name: '新成员', username: 'new.user', email: 'new@example.com', phone: '', status: 'active', departmentIds: ['dept-2'], initialPassword: 'password123',
  });
  assert.deepEqual(calls.find(([name]) => name === 'memberships.departments.update')[1], 'member-alt');

  const membershipFailure = new Error('membership unavailable');
  const cleanupFailure = new Error('delete denied');
  apis.organizationMemberships.create = async () => { throw membershipFailure; };
  apis.users.delete = async () => { throw cleanupFailure; };
  await assert.rejects(port.createMember({
    name: '新成员', username: 'new.user', email: 'new@example.com', phone: '', status: 'active', departmentIds: [], initialPassword: 'password123',
  }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminOrganizationError);
    assert.ok(reason.cause instanceof AggregateError);
    assert.deepEqual(reason.cause.errors, [membershipFailure, cleanupFailure]);
    return true;
  });
});

test('updates user details and replaces department relationships', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.updateMember('user-1', {
    name: '林知远', username: 'lin', email: 'lin@example.com', phone: '', status: 'inactive', departmentIds: ['dept-1'], initialPassword: 'must-not-reset',
  });
  assert.equal(calls.find(([name]) => name === 'users.update')[2].status, 'disabled');
  assert.ok(!('initialPassword' in calls.find(([name]) => name === 'users.update')[2]));
  assert.deepEqual(calls.find(([name]) => name === 'memberships.departments.update')[2].departments, [
    { departmentId: 'dept-1', isPrimary: false },
  ]);
});

test('adds and removes one department without dropping other memberships', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const added = await port.addMemberToDepartment('dept-2', 'user-1');
  assert.deepEqual(added.departmentIds, ['dept-1', 'dept-2']);
  const removed = await port.removeMemberFromDepartment('dept-1', 'user-1');
  assert.deepEqual(removed.departmentIds, ['dept-2']);
  assert.equal(calls.filter(([name]) => name === 'memberships.departments.update').length, 2);
});

test('removes only the resolved organization membership and preserves the global account', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');

  await port.removeMember('user-1');

  assert.deepEqual(calls.find(([name]) => name === 'memberships.list')[1], {
    organizationId: 'org-1', page: 1, pageSize: 100,
  });
  assert.deepEqual(calls.find(([name]) => name === 'memberships.delete'), ['memberships.delete', 'member-1']);
  assert.ok(!calls.some(([name]) => name === 'users.delete'));
});

test('surfaces membership removal failures without deleting the global account', async () => {
  const { apis, calls } = createApis();
  const failure = new Error('membership deactivation denied');
  apis.organizationMemberships.delete = async () => { throw failure; };
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');

  await assert.rejects(port.removeMember('user-1'), (reason) => reason === failure);
  assert.ok(!calls.some(([name]) => name === 'users.delete'));
});

test('does not remove a membership when the user is outside the selected organization', async () => {
  const { apis, calls } = createApis();
  apis.organizationMemberships.list = async () => page([]);
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');

  await assert.rejects(port.removeMember('user-1'), EnterpriseAdminOrganizationError);
  assert.ok(!calls.some(([name]) => name === 'memberships.delete'));
  assert.ok(!calls.some(([name]) => name === 'users.delete'));
});

test('rejects deleting a department that still has children', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await assert.rejects(port.removeDepartment('dept-1'), EnterpriseAdminOrganizationError);
  assert.ok(!calls.some(([name]) => name === 'departments.delete'));
});

test('uses the organization selected by the login session without listing or auto-selecting organizations', async () => {
  const { apis, calls } = createApis({
    organizations: { async list() { throw new Error('Organization discovery must not run.'); } },
  });
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-2');
  await port.listDepartments();
  assert.ok(calls.every(([name, params]) => name !== 'organizations.list' && params?.organizationId === 'org-2'));
});

test('fails closed when the login session has no eligible organization context', () => {
  const { apis } = createApis();
  assert.throws(() => createEnterpriseAdminOrganizationPort(apis, '0'), /organization context/i);
  assert.throws(() => createEnterpriseAdminOrganizationPort(apis, ''), /organization context/i);
});
