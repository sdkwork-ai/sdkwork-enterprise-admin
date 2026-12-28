import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminOrganizationPort,
  EnterpriseAdminOrganizationError,
} from '../src/index.ts';

const organization = { id: 'org-1', organizationId: 'org-1', name: '星海科技' };
const departments = [
  { id: 'dept-1', departmentId: 'dept-1', organizationId: 'org-1', name: '产品技术中心', parentDepartmentId: null, sortOrder: 0, memberCount: 2 },
  { id: 'dept-2', departmentId: 'dept-2', organizationId: 'org-1', name: '平台研发部', parentDepartmentId: 'dept-1', sortOrder: 0, memberCount: 2 },
];
const users = [
  { id: 'user-1', username: 'lin', displayName: '林知远', email: 'lin@example.com', phone: '13800000000', status: 'active', lastLoginAt: '2026-11-28T09:00:00Z' },
  { id: 'user-2', username: 'zhou', displayName: '周子昂', email: 'zhou@example.com', phone: '13800000001', status: 'locked', lastLoginAt: '' },
];
const roster = [
  {
    membershipId: 'member-1', organizationId: 'org-1', userId: 'user-1', userStatus: 'active', lastLoginAt: '2026-11-28T09:00:00Z', displayName: '林知远', username: 'lin', employeeNo: 'E1001',
    departments: [{ departmentId: 'dept-1', isPrimary: true }, { departmentId: 'dept-2', isPrimary: false }],
    positions: [{ positionId: 'pos-1', name: '工程师', departmentId: 'dept-1', isPrimary: true }],
    roles: [{ roleBindingId: 'binding-1', roleId: 'role-1', roleCode: 'org_admin', scopeKind: 'organization', scopeId: 'org-1' }],
  },
  { membershipId: 'member-2', organizationId: 'org-1', userId: 'user-2', userStatus: 'locked', lastLoginAt: '', displayName: '周子昂', username: 'zhou', departments: [{ departmentId: 'dept-2' }] },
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
        async list(params) {
          calls.push(['roster.list', params]);
          let items = roster;
          if (params?.userId !== undefined) {
            items = items.filter((item) => item.userId === params.userId);
          }
          if (params?.userIds !== undefined) {
            items = items.filter((item) => params.userIds.includes(item.userId));
          }
          if (params?.status !== undefined && params.status !== 'all') {
            items = items.filter((item) => {
              const status = item.userStatus === 'locked' ? 'locked' : item.userStatus === 'active' ? 'active' : 'inactive';
              return status === params.status;
            });
          }
          if (params?.excludeDepartmentId !== undefined) {
            items = items.filter((item) => !item.departments.some((entry) => entry.departmentId === params.excludeDepartmentId));
          }
          return page(items, { page: params?.page ?? 1, pageSize: params?.pageSize ?? 100 });
        },
      },
    },
    users: {
      async list(params) { calls.push(['users.list', params]); return page(users); },
      async create(body) { calls.push(['users.create', body]); return { ...users[0], ...body, id: 'user-3' }; },
      async update(id, body) { calls.push(['users.update', id, body]); return { ...users[0], ...body, id, status: body.status ?? users[0].status }; },
      async delete(id) { calls.push(['users.delete', id]); },
    },
    roles: {
      async list(params) {
        calls.push(['roles.list', params]);
        return page([
          { id: 'role-1', roleId: 'role-1', code: 'org_admin', name: 'Organization admin', labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' }, status: 'active' },
          { id: 'role-2', roleId: 'role-2', code: 'developer', name: 'Developer', labels: { 'en-US': 'Developer', 'zh-CN': '开发者' }, status: 'active' },
          { id: 'role-3', roleId: 'role-3', code: 'legacy', name: '已停用角色', status: 'disabled' },
        ]);
      },
    },
    roleBindings: {
      async create(body) { calls.push(['roleBindings.create', body]); return { id: 'binding-new', ...body }; },
      async delete(id) { calls.push(['roleBindings.delete', id]); },
    },
    positions: {
      async list(params) {
        calls.push(['positions.list', params]);
        return page([
          { positionId: 'pos-1', id: 'pos-1', code: 'engineer', name: '工程师', organizationId: 'org-1', status: 'active' },
          { positionId: 'pos-2', id: 'pos-2', code: 'architect', name: '架构师', organizationId: 'org-1', status: 'active' },
          { positionId: 'pos-x', id: 'pos-x', code: 'other', name: '他组织岗位', organizationId: 'org-2', status: 'active' },
        ]);
      },
    },
    positionAssignments: {
      async list(params) {
        calls.push(['positionAssignments.list', params]);
        return page([{ assignmentId: 'passign-1', departmentAssignmentId: 'dassign-1', positionId: 'pos-1', userId: 'user-1', organizationId: 'org-1' }]);
      },
      async create(body) { calls.push(['positionAssignments.create', body]); return { assignmentId: 'passign-new', ...body }; },
      async update(id, body) { calls.push(['positionAssignments.update', id, body]); return { assignmentId: id, ...body }; },
    },
    departmentAssignments: {
      async list(params) {
        calls.push(['departmentAssignments.list', params]);
        return page([
          { assignmentId: 'dassign-1', userId: 'user-1', departmentId: 'dept-1', organizationId: 'org-1' },
          { assignmentId: 'dassign-2', userId: 'user-1', departmentId: 'dept-2', organizationId: 'org-1' },
        ]);
      },
    },
    departmentTemplates: {
      async list(params) {
        calls.push(['departmentTemplates.list', params]);
        return page([
          {
            id: 'tpl-1', code: 'internet', industryCode: 'internet',
            industryName: '互联网科技', industryNameEn: 'Internet & technology',
            name: '互联网科技公司模板', nameEn: 'Internet company template',
            description: '互联网组织模板', descriptionEn: 'Internet organization template',
            status: 'active', sortOrder: 10, builtIn: true,
            root: { name: '公司总部', nameEn: 'Head Office', children: [{ name: '产品部', nameEn: 'Product' }] },
          },
          { id: 'tpl-2', code: 'old', industryCode: 'general', industryName: '通用', name: '旧模板', status: 'disabled', sortOrder: 0, builtIn: false, root: { name: '总部', nameEn: 'HQ' } },
        ]);
      },
      async apply(templateId, body) {
        calls.push(['departmentTemplates.apply', templateId, body]);
        return { templateId, rootDepartmentId: 'dept-new-root', createdCount: 4 };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

const query = { departmentId: 'dept-1', includeDescendants: true, keyword: '', status: 'all', page: 1, pageSize: 8 };

test('reads active industry department templates from the IAM catalog in the console tree shape', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listDepartmentTemplates();
  assert.equal(result.length, 1);
  assert.equal(result[0].code, 'internet');
  assert.equal(result[0].industryZh, '互联网科技');
  assert.equal(result[0].nameZh, '互联网科技公司模板');
  assert.equal(result[0].builtIn, true);
  assert.equal(result[0].root.nameZh, '公司总部');
  assert.equal(result[0].root.nameEn, 'Head Office');
  assert.equal(result[0].root.children[0].nameZh, '产品部');
  assert.deepEqual(calls[0], ['departmentTemplates.list', { page: 1, pageSize: 100 }]);
});

test('maps IAM organization departments and member counts', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listDepartments();
  // Counts are projected by the IAM department list itself (subtree unique
  // members), so the console never scans the roster to compute them.
  assert.equal(result[0].memberCount, 2);
  assert.equal(result[1].memberCount, 2);
  assert.deepEqual(calls[0], ['departments.list', { organizationId: 'org-1', page: 1, pageSize: 100 }]);
  assert.equal(calls.filter(([name]) => name === 'roster.list').length, 0);
  assert.equal(calls.filter(([name]) => name === 'users.list').length, 0);
  assert.ok(calls.every(([name]) => name !== 'organizations.list'));
  assert.ok(calls.every(([, params]) => !('tenantId' in (params ?? {}))));
});

test('applies a department template through the backend-owned IAM operation', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.applyDepartmentTemplate({
    templateId: ' internet ',
    rootName: 'Acme Inc',
    mountParentId: null,
    excludedTopLevelIndexes: [1],
    locale: 'en-US',
  });
  assert.deepEqual(result, {
    templateId: 'internet',
    rootDepartmentId: 'dept-new-root',
    createdCount: 4,
  });
  assert.deepEqual(calls, [['departmentTemplates.apply', 'internet', {
    organizationId: 'org-1',
    rootName: 'Acme Inc',
    mountParentId: null,
    excludedTopLevelIndexes: [1],
    locale: 'en-US',
  }]]);
});

test('uses server roster pagination and embedded user projection for member queries', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listMembers(query);
  assert.equal(result.total, 2);
  assert.deepEqual(result.items[0].departmentIds, ['dept-1', 'dept-2']);
  assert.equal(result.items[0].status, 'active');
  assert.equal(result.items[0].lastActiveAt, '2026-11-28T09:00:00Z');
  assert.deepEqual(calls.find(([name]) => name === 'roster.list')[1], {
    organizationId: 'org-1', page: 1, pageSize: 8, departmentId: 'dept-1', includeDescendants: true,
  });
  await port.listMembers(query);
  assert.equal(calls.filter(([name]) => name === 'users.list').length, 0);
  assert.equal(calls.filter(([name]) => name === 'roster.list').length, 2);
});

test('forwards status and candidate exclusion filters to the server page', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listMembers({ ...query, departmentId: null, status: 'locked', excludeDepartmentId: 'dept-2', pageSize: 1 });
  assert.equal(result.total, 0);
  const lockedCall = calls.find(([name]) => name === 'roster.list')[1];
  assert.equal(lockedCall.status, 'locked');
  assert.equal(lockedCall.excludeDepartmentId, 'dept-2');
  assert.equal(lockedCall.pageSize, 1);
  const active = await port.listMembers({ ...query, departmentId: null, status: 'active', excludeDepartmentId: 'dept-missing', pageSize: 1 });
  assert.equal(active.total, 1);
  assert.equal(active.items[0].id, 'user-1');
  const callsBefore = calls.length;
  await port.listMembers({ ...query, departmentId: null, status: 'active', pageSize: 1 });
  assert.equal(calls.length, callsBefore + 1);
  const batch = await port.listMembers({
    ...query,
    departmentId: null,
    userIds: [' user-1 ', 'user-1', 'user-missing'],
    pageSize: 2,
  });
  assert.deepEqual(batch.items.map((member) => member.id), ['user-1']);
  assert.deepEqual(calls.at(-1)[1].userIds, ['user-1', 'user-missing']);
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
    organizationId: 'org-1', userId: 'user-1', page: 1, pageSize: 1,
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

test('blocks deleting a department subtree while any member remains in it', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await assert.rejects(port.removeDepartment('dept-1'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminOrganizationError);
    assert.equal(reason.code, 'department_has_members');
    return true;
  });
  assert.ok(!calls.some(([name]) => name === 'departments.delete'));
  assert.ok(!calls.some(([name]) => name === 'roster.list'));
});

test('deletes a department subtree deepest-first when no members remain', async () => {
  const { apis, calls } = createApis();
  apis.departments.list = async (params) => {
    calls.push(['departments.list', params]);
    return page(departments.map((department) => ({ ...department, memberCount: 0 })));
  };
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.removeDepartment('dept-1');
  assert.deepEqual(calls.filter(([name]) => name === 'departments.delete').map(([, id]) => id), ['dept-2', 'dept-1']);
  assert.ok(!calls.some(([name]) => name === 'roster.list'));
});

test('maps a concurrent backend assignment conflict to department_has_members', async () => {
  const { apis, calls } = createApis();
  apis.departments.list = async (params) => {
    calls.push(['departments.list', params]);
    return page(departments.map((department) => ({ ...department, memberCount: 0 })));
  };
  apis.departments.delete = async (id) => {
    calls.push(['departments.delete', id]);
    throw Object.assign(new Error('reassign or remove the active members before deleting this department'), { code: 'iam_department_has_assignments' });
  };
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await assert.rejects(port.removeDepartment('dept-2'), (reason) => {
    assert.equal(reason.code, 'department_has_members');
    return true;
  });
  assert.equal(calls.filter(([name]) => name === 'departments.delete').length, 1);
});

test('uses the organization selected by the login session without listing or auto-selecting organizations', async () => {
  const { apis, calls } = createApis({
    organizations: { async list() { throw new Error('Organization discovery must not run.'); } },
  });
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-2');
  await port.listDepartments();
  assert.ok(calls.every(([name, params]) => name !== 'organizations.list' && params?.organizationId === 'org-2'));
});

test('creates template departments parent-first with unique codes and sibling sort orders', async () => {
  const { apis, calls } = createApis();
  let sequence = 0;
  apis.departments.create = async (body) => {
    calls.push(['departments.create', body]);
    sequence += 1;
    return { id: `dept-seq-${sequence}`, departmentId: `dept-seq-${sequence}`, organizationId: 'org-1', name: body.name, parentDepartmentId: body.parentDepartmentId, sortOrder: body.sortOrder, code: body.code };
  };
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');

  const root = await port.createDepartment({ name: '总部', parentId: null, sortOrder: 0 });
  const child = await port.createDepartment({ name: '产品部', parentId: root.id, sortOrder: 0 });
  const sibling = await port.createDepartment({ name: '技术部', parentId: root.id, sortOrder: 1 });

  assert.equal(root.id, 'dept-seq-1');
  assert.equal(child.parentId, 'dept-seq-1');
  assert.equal(sibling.parentId, 'dept-seq-1');
  const bodies = calls.filter(([name]) => name === 'departments.create').map(([, body]) => body);
  assert.equal(bodies.length, 3);
  for (const body of bodies) {
    assert.equal(body.organizationId, 'org-1');
    assert.match(body.code, /^dept-[0-9a-f-]{36}$/u);
    assert.ok(body.name.trim().length > 0);
  }
  assert.equal(new Set(bodies.map((body) => body.code)).size, 3);
  assert.deepEqual(bodies.map((body) => [body.name, body.parentDepartmentId, body.sortOrder]), [
    ['总部', null, 0],
    ['产品部', 'dept-seq-1', 0],
    ['技术部', 'dept-seq-1', 1],
  ]);
});

test('fails closed when the login session has no eligible organization context', () => {
  const { apis } = createApis();
  assert.throws(() => createEnterpriseAdminOrganizationPort(apis, '0'), /organization context/i);
  assert.throws(() => createEnterpriseAdminOrganizationPort(apis, ''), /organization context/i);
});

test('projects primary department, positions, roles and employee number from the roster', async () => {
  const { apis } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const result = await port.listMembers(query);
  assert.equal(result.items[0].primaryDepartmentId, 'dept-1');
  assert.deepEqual(result.items[0].positions, [{ id: 'pos-1', name: '工程师', departmentId: 'dept-1', isPrimary: true }]);
  assert.deepEqual(result.items[0].roles, [{ bindingId: 'binding-1', roleId: 'role-1', roleCode: 'org_admin', scopeKind: 'organization', scopeId: 'org-1' }]);
  assert.equal(result.items[0].employeeNo, 'E1001');
});

test('maps member status operations onto IAM user status values', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.setMemberStatus('user-1', 'inactive');
  assert.equal(calls.find(([name]) => name === 'users.update')[2].status, 'disabled');
  await port.setMemberStatus('user-1', 'locked');
  assert.equal(calls.filter(([name]) => name === 'users.update').at(-1)[2].status, 'locked');
  await port.setMemberStatus('user-1', 'active');
  assert.equal(calls.filter(([name]) => name === 'users.update').at(-1)[2].status, 'active');
});

test('resets a member password through the IAM user update with only the initial password', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.resetMemberPassword('user-1', 'new-password-123');
  assert.deepEqual(calls.find(([name]) => name === 'users.update')[2], { initialPassword: 'new-password-123' });
});

test('replaces departments with the primary flag through department settings', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await port.setMemberDepartments('user-1', ['dept-2', 'dept-1'], 'dept-2');
  assert.deepEqual(calls.find(([name]) => name === 'memberships.departments.update')[2], {
    organizationId: 'org-1',
    departments: [{ departmentId: 'dept-2', isPrimary: true }, { departmentId: 'dept-1', isPrimary: false }],
  });
});

test('lists only active organization roles and diffs organization-scoped role bindings', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  const listedRoles = await port.listOrganizationRoles();
  assert.deepEqual(listedRoles.map((role) => role.code), ['developer', 'org_admin']);
  // The bilingual IAM `labels` ride along so pickers render the console
  // locale's name instead of always the canonical English `name`.
  assert.deepEqual(listedRoles.find((role) => role.code === 'org_admin'), {
    id: 'role-1',
    code: 'org_admin',
    name: 'Organization admin',
    labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' },
  });
  await port.setMemberRoles('user-1', ['role-2']);
  assert.deepEqual(calls.find(([name]) => name === 'roleBindings.delete'), ['roleBindings.delete', 'binding-1']);
  assert.deepEqual(calls.find(([name]) => name === 'roleBindings.create')[1], {
    roleId: 'role-2',
    principalKind: 'organization_membership',
    principalId: 'member-1',
    scopeKind: 'organization',
    scopeId: 'org-1',
    effect: 'allow',
    dataScopeKind: 'scope',
  });
});

test('lists only current-organization positions and diffs position assignments per department', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  assert.deepEqual((await port.listOrganizationPositions()).map((position) => position.id), ['pos-1', 'pos-2']);
  await port.setMemberPositions('user-1', 'dept-1', ['pos-2']);
  assert.deepEqual(calls.find(([name]) => name === 'positionAssignments.update').slice(1), ['passign-1', { organizationId: 'org-1', status: 'inactive' }]);
  assert.deepEqual(calls.find(([name]) => name === 'positionAssignments.create')[1], {
    organizationId: 'org-1',
    departmentAssignmentId: 'dassign-1',
    positionId: 'pos-2',
    userId: 'user-1',
  });
});

test('rejects position settings for a department the member does not belong to', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminOrganizationPort(apis, 'org-1');
  await assert.rejects(port.setMemberPositions('user-1', 'dept-missing', ['pos-1']), EnterpriseAdminOrganizationError);
  assert.ok(!calls.some(([name]) => name === 'positionAssignments.create'));
});
