import assert from 'node:assert/strict';
import test from 'node:test';

import { createLocalOrganizationService, OrganizationError } from '../src/services/localOrganizationService.ts';

function installMemoryStorage(initial) {
  const values = new Map(initial === undefined ? [] : [['sdkwork.enterprise-admin.organization.v1', JSON.stringify(initial)]]);
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
  };
  return values;
}

function query(overrides = {}) {
  return {
    departmentId: 'dept-product',
    includeDescendants: false,
    keyword: '',
    status: 'all',
    page: 1,
    pageSize: 8,
    ...overrides,
  };
}

async function expectCode(action, code) {
  await assert.rejects(action, (error) => error instanceof OrganizationError && error.code === code);
}

test('organization seed exposes a department tree and direct member counts', async () => {
  installMemoryStorage();
  const port = createLocalOrganizationService({ now: () => '2026-11-28 10:00' });
  const departments = await port.listDepartments();
  assert.equal(departments.length, 9);
  assert.equal(departments.find((department) => department.id === 'dept-company').memberCount, 1);
  assert.equal(departments.find((department) => department.id === 'dept-product').memberCount, 1);
  assert.equal(departments.find((department) => department.id === 'dept-platform').memberCount, 2);

  const direct = await port.listMembers(query());
  assert.deepEqual(direct.items.map((member) => member.id), ['member-lin']);
  const withChildren = await port.listMembers(query({ includeDescendants: true }));
  assert.equal(withChildren.total, 3);
  assert.equal(withChildren.items.find((member) => member.id === 'member-zhou').departmentIds.includes('dept-frontend'), true);
});

test('department CRUD validates siblings, parent cycles, and child deletion', async () => {
  installMemoryStorage();
  const port = createLocalOrganizationService({ now: () => '2026-11-28 10:00' });
  const created = await port.createDepartment({ name: '客户成功部', parentId: 'dept-company', sortOrder: 5 });
  assert.equal(created.name, '客户成功部');
  assert.equal(created.memberCount, 0);

  await expectCode(
    () => port.createDepartment({ name: '客户成功部', parentId: 'dept-company', sortOrder: 6 }),
    'duplicate_name',
  );
  await port.updateDepartment(created.id, { name: '客户成功与交付部', parentId: 'dept-sales', sortOrder: 1 });
  await expectCode(
    () => port.updateDepartment('dept-company', { name: '星海科技有限公司', parentId: created.id, sortOrder: 0 }),
    'invalid_parent',
  );
  await expectCode(() => port.removeDepartment('dept-company'), 'department_has_children');

  await port.removeDepartment(created.id);
  await expectCode(() => port.updateDepartment(created.id, { name: '不存在', parentId: null, sortOrder: 0 }), 'not_found');
});

test('member CRUD persists multiple departments and rejects duplicate identities', async () => {
  const storage = installMemoryStorage();
  const port = createLocalOrganizationService({ now: () => '2026-11-28 10:00' });
  const created = await port.createMember({
    name: '测试成员',
    username: 'test.member',
    email: 'test.member@acme.cn',
    phone: '13900000000',
    status: 'active',
    departmentIds: ['dept-platform', 'dept-data'],
    initialPassword: 'password123',
  });
  assert.deepEqual(created.departmentIds, ['dept-platform', 'dept-data']);
  assert.equal([...storage.values()].some((value) => value.includes('password123')), false);

  await expectCode(() => port.createMember({
    name: '重复用户名', username: 'TEST.MEMBER', email: 'other@acme.cn', phone: '', status: 'active', departmentIds: [],
  }), 'duplicate_username');
  await expectCode(() => port.createMember({
    name: '重复邮箱', username: 'other.member', email: 'TEST.MEMBER@acme.cn', phone: '', status: 'active', departmentIds: [],
  }), 'duplicate_email');

  const updated = await port.updateMember(created.id, {
    name: '测试成员已更新', username: 'test.member', email: 'test.member@acme.cn', phone: '13900000000', status: 'inactive', departmentIds: ['dept-market'],
  });
  assert.deepEqual(updated.departmentIds, ['dept-market']);
  assert.equal(updated.status, 'inactive');

  const recreated = createLocalOrganizationService();
  const persisted = await recreated.listMembers(query({ departmentId: 'dept-market' }));
  assert.equal(persisted.items.some((member) => member.id === created.id && member.name === '测试成员已更新'), true);

  await recreated.removeMember(created.id);
  await expectCode(() => recreated.removeMember(created.id), 'not_found');
});

test('membership commands add existing members and clean relationships on department deletion', async () => {
  installMemoryStorage();
  const port = createLocalOrganizationService({ now: () => '2026-11-28 10:00' });
  const added = await port.addMemberToDepartment('dept-market', 'member-zhou');
  assert.equal(added.departmentIds.includes('dept-market'), true);

  const candidates = await port.listMembers(query({ departmentId: null, excludeDepartmentId: 'dept-market' }));
  assert.equal(candidates.items.some((member) => member.id === 'member-zhou'), false);

  const removed = await port.removeMemberFromDepartment('dept-market', 'member-zhou');
  assert.equal(removed.departmentIds.includes('dept-market'), false);

  const department = await port.createDepartment({ name: '临时部门', parentId: 'dept-company', sortOrder: 9 });
  await port.addMemberToDepartment(department.id, 'member-gu');
  await port.removeDepartment(department.id);
  const afterDelete = await port.listMembers(query({ departmentId: 'dept-hr' }));
  assert.equal(afterDelete.items.find((member) => member.id === 'member-gu').departmentIds.includes(department.id), false);
});

test('member search, status filters, and pagination are server-side', async () => {
  installMemoryStorage();
  const port = createLocalOrganizationService();
  const all = await port.listMembers(query({ departmentId: null, pageSize: 3 }));
  assert.equal(all.total, 8);
  assert.equal(all.items.length, 3);
  assert.equal(all.pageSize, 3);

  const second = await port.listMembers(query({ departmentId: null, page: 2, pageSize: 3 }));
  assert.equal(second.items.length, 3);
  assert.equal(second.items.some((member) => all.items.some((first) => first.id === member.id)), false);

  const filtered = await port.listMembers(query({ departmentId: null, keyword: 'zhou.ziang', status: 'active' }));
  assert.deepEqual(filtered.items.map((member) => member.id), ['member-zhou']);
  const inactive = await port.listMembers(query({ departmentId: null, status: 'inactive' }));
  assert.deepEqual(inactive.items.map((member) => member.id), ['member-shen']);
});

test('invalid persisted organization data falls back to the seed without throwing', async () => {
  installMemoryStorage({ version: 1, departments: [{ id: 'broken' }], members: [] });
  const port = createLocalOrganizationService();
  const departments = await port.listDepartments();
  assert.equal(departments.length, 9);
});
