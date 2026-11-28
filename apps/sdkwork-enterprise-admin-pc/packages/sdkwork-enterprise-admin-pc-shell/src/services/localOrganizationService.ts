import type {
  OrganizationDepartment,
  OrganizationDepartmentInput,
  OrganizationErrorCode,
  OrganizationListResult,
  OrganizationMember,
  OrganizationMemberInput,
  OrganizationMemberQuery,
  OrganizationMemberStatus,
  OrganizationPort,
} from '@sdkwork/enterprise-admin-pc-core';

export class OrganizationError extends Error {
  readonly code: OrganizationErrorCode;

  constructor(code: OrganizationErrorCode) {
    super(code);
    this.name = 'OrganizationError';
    this.code = code;
  }
}

const STORAGE_KEY = 'sdkwork.enterprise-admin.organization.v1';
const MAX_PAGE_SIZE = 100;

interface StoredDepartment {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly updatedAt: string;
}

interface StoredMember {
  readonly id: string;
  readonly name: string;
  readonly username: string;
  readonly email: string;
  readonly phone: string;
  readonly status: OrganizationMemberStatus;
  readonly departmentIds: readonly string[];
  readonly lastActiveAt: string;
  readonly updatedAt: string;
}

interface OrganizationStore {
  readonly version: 1;
  readonly departments: readonly StoredDepartment[];
  readonly members: readonly StoredMember[];
}

export interface LocalOrganizationServiceOptions {
  readonly now?: () => string;
}

export function createOrganizationSeed(): OrganizationStore {
  const timestamp = '2026-11-28T09:30:00.000Z';
  return {
    version: 1,
    departments: [
      { id: 'dept-company', name: '星海科技有限公司', parentId: null, sortOrder: 0, updatedAt: timestamp },
      { id: 'dept-product', name: '产品技术中心', parentId: 'dept-company', sortOrder: 0, updatedAt: timestamp },
      { id: 'dept-platform', name: '平台研发部', parentId: 'dept-product', sortOrder: 0, updatedAt: timestamp },
      { id: 'dept-frontend', name: '前端工程部', parentId: 'dept-product', sortOrder: 1, updatedAt: timestamp },
      { id: 'dept-data', name: '数据平台部', parentId: 'dept-product', sortOrder: 2, updatedAt: timestamp },
      { id: 'dept-market', name: '品牌市场部', parentId: 'dept-company', sortOrder: 1, updatedAt: timestamp },
      { id: 'dept-design', name: '设计中心', parentId: 'dept-company', sortOrder: 2, updatedAt: timestamp },
      { id: 'dept-sales', name: '销售事业部', parentId: 'dept-company', sortOrder: 3, updatedAt: timestamp },
      { id: 'dept-hr', name: '人力资源部', parentId: 'dept-company', sortOrder: 4, updatedAt: timestamp },
    ],
    members: [
      {
        id: 'member-lin', name: '林知远', username: 'lin.zhiyuan', email: 'lin.zhiyuan@acme.cn', phone: '13800000001',
        status: 'active', departmentIds: ['dept-company', 'dept-product', 'dept-platform'], lastActiveAt: '2026-11-28T09:42:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-chen', name: '陈雨桐', username: 'chen.yutong', email: 'chen.yutong@acme.cn', phone: '13800000002',
        status: 'active', departmentIds: ['dept-market', 'dept-design'], lastActiveAt: '2026-11-28T09:18:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-zhou', name: '周子昂', username: 'zhou.ziang', email: 'zhou.ziang@acme.cn', phone: '13800000003',
        status: 'active', departmentIds: ['dept-platform', 'dept-frontend'], lastActiveAt: '2026-11-27T18:36:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-su', name: '苏念', username: 'su.nian', email: 'su.nian@acme.cn', phone: '13800000004',
        status: 'active', departmentIds: ['dept-sales'], lastActiveAt: '2026-11-27T17:20:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-xu', name: '许清和', username: 'xu.qinghe', email: 'xu.qinghe@acme.cn', phone: '13800000005',
        status: 'active', departmentIds: ['dept-data'], lastActiveAt: '2026-11-27T16:04:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-shen', name: '沈星野', username: 'shen.xingye', email: 'shen.xingye@acme.cn', phone: '13800000006',
        status: 'inactive', departmentIds: ['dept-design'], lastActiveAt: '2026-11-25T14:10:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-gu', name: '顾言', username: 'gu.yan', email: 'gu.yan@acme.cn', phone: '13800000007',
        status: 'active', departmentIds: ['dept-hr'], lastActiveAt: '2026-11-25T11:30:00.000Z', updatedAt: timestamp,
      },
      {
        id: 'member-tang', name: '唐可', username: 'tang.ke', email: 'tang.ke@acme.cn', phone: '13800000008',
        status: 'locked', departmentIds: ['dept-sales'], lastActiveAt: '2026-11-24T16:48:00.000Z', updatedAt: timestamp,
      },
    ],
  };
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

function isStatus(value: unknown): value is OrganizationMemberStatus {
  return value === 'active' || value === 'inactive' || value === 'locked';
}

function isStoredDepartment(value: unknown): value is StoredDepartment {
  return isObject(value)
    && isText(value.id)
    && isText(value.name)
    && (value.parentId === null || isText(value.parentId))
    && typeof value.sortOrder === 'number'
    && Number.isFinite(value.sortOrder)
    && isText(value.updatedAt);
}

function isStoredMember(value: unknown): value is StoredMember {
  return isObject(value)
    && isText(value.id)
    && isText(value.name)
    && isText(value.username)
    && isText(value.email)
    && isText(value.phone)
    && isStatus(value.status)
    && Array.isArray(value.departmentIds)
    && value.departmentIds.every(isText)
    && isText(value.lastActiveAt)
    && isText(value.updatedAt);
}

function hasValidRelationships(store: OrganizationStore): boolean {
  const departmentIds = new Set(store.departments.map((department) => department.id));
  if (departmentIds.size !== store.departments.length) return false;
  const memberIds = new Set(store.members.map((member) => member.id));
  if (memberIds.size !== store.members.length) return false;
  if (store.departments.some((department) => department.parentId !== null && !departmentIds.has(department.parentId))) return false;
  if (store.members.some((member) => member.departmentIds.some((id) => !departmentIds.has(id)))) return false;

  const parentById = new Map(store.departments.map((department) => [department.id, department.parentId]));
  for (const department of store.departments) {
    const visited = new Set<string>();
    let currentId: string | null = department.id;
    while (currentId !== null) {
      if (visited.has(currentId)) return false;
      visited.add(currentId);
      currentId = parentById.get(currentId) ?? null;
    }
  }
  return true;
}

function isOrganizationStore(value: unknown): value is OrganizationStore {
  return isObject(value)
    && value.version === 1
    && Array.isArray(value.departments)
    && value.departments.every(isStoredDepartment)
    && Array.isArray(value.members)
    && value.members.every(isStoredMember)
    && hasValidRelationships({ version: 1, departments: value.departments, members: value.members });
}

function readStore(): OrganizationStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return createOrganizationSeed();
    const parsed: unknown = JSON.parse(raw);
    if (!isOrganizationStore(parsed)) return createOrganizationSeed();
    return {
      version: 1,
      departments: parsed.departments.map((department) => ({ ...department, updatedAt: normalizeTimestamp(department.updatedAt) })),
      members: parsed.members.map((member) => ({
        ...member,
        lastActiveAt: member.lastActiveAt.length > 0 ? normalizeTimestamp(member.lastActiveAt) : member.lastActiveAt,
        updatedAt: normalizeTimestamp(member.updatedAt),
      })),
    };
  } catch {
    return createOrganizationSeed();
  }
}

function writeStore(store: OrganizationStore): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function normalizeTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : value;
}

function currentTimestamp(): string {
  return new Date().toISOString();
}

function cleanText(value: string): string {
  return value.trim();
}

function cleanSortOrder(value: number): number {
  return Number.isFinite(value) ? Math.min(9999, Math.max(0, Math.floor(value))) : 0;
}

function cloneMember(member: StoredMember): OrganizationMember {
  return { ...member, departmentIds: [...member.departmentIds] };
}

function toDepartment(department: StoredDepartment, members: readonly StoredMember[]): OrganizationDepartment {
  return {
    ...department,
    memberCount: members.filter((member) => member.departmentIds.includes(department.id)).length,
  };
}

function descendantIds(departments: readonly StoredDepartment[], departmentId: string): ReadonlySet<string> {
  const ids = new Set<string>([departmentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const department of departments) {
      if (department.parentId !== null && ids.has(department.parentId) && !ids.has(department.id)) {
        ids.add(department.id);
        changed = true;
      }
    }
  }
  return ids;
}

function assertDepartmentExists(store: OrganizationStore, departmentId: string): StoredDepartment {
  const department = store.departments.find((entry) => entry.id === departmentId);
  if (department === undefined) throw new OrganizationError('not_found');
  return department;
}

function assertDepartmentsExist(store: OrganizationStore, departmentIds: readonly string[]): void {
  const ids = new Set(store.departments.map((department) => department.id));
  if (departmentIds.some((id) => !ids.has(id))) throw new OrganizationError('invalid_department');
}

function normalizeDepartmentInput(input: OrganizationDepartmentInput): OrganizationDepartmentInput {
  return {
    name: cleanText(input.name),
    parentId: input.parentId,
    sortOrder: cleanSortOrder(input.sortOrder),
  };
}

function validateDepartmentInput(store: OrganizationStore, input: OrganizationDepartmentInput, currentId?: string): void {
  if (input.name.length === 0) throw new OrganizationError('invalid_name');
  if (input.parentId !== null) assertDepartmentExists(store, input.parentId);
  const duplicate = store.departments.some((department) => (
    department.id !== currentId
    && department.parentId === input.parentId
    && normalize(department.name) === normalize(input.name)
  ));
  if (duplicate) throw new OrganizationError('duplicate_name');
  if (currentId !== undefined && input.parentId !== null) {
    if (input.parentId === currentId || descendantIds(store.departments, currentId).has(input.parentId)) {
      throw new OrganizationError('invalid_parent');
    }
  }
}

function normalizeMemberInput(input: OrganizationMemberInput): OrganizationMemberInput {
  return {
    name: cleanText(input.name),
    username: cleanText(input.username),
    email: cleanText(input.email),
    phone: cleanText(input.phone),
    status: input.status,
    departmentIds: [...new Set(input.departmentIds)],
  };
}

function validateMemberInput(store: OrganizationStore, input: OrganizationMemberInput, currentId?: string): void {
  if (input.name.length === 0 || input.username.length === 0) throw new OrganizationError('invalid_member');
  if (!isStatus(input.status)) throw new OrganizationError('invalid_status');
  assertDepartmentsExist(store, input.departmentIds);
  if (store.members.some((member) => member.id !== currentId && normalize(member.username) === normalize(input.username))) {
    throw new OrganizationError('duplicate_username');
  }
  if (input.email.length > 0 && store.members.some((member) => member.id !== currentId && normalize(member.email) === normalize(input.email))) {
    throw new OrganizationError('duplicate_email');
  }
}

export function createLocalOrganizationService(options: LocalOrganizationServiceOptions = {}): OrganizationPort {
  const now = options.now ?? currentTimestamp;

  const listDepartments = async (): Promise<readonly OrganizationDepartment[]> => {
    const store = readStore();
    return [...store.departments]
      .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'zh-CN'))
      .map((department) => toDepartment(department, store.members));
  };

  const listMembers = async (query: OrganizationMemberQuery): Promise<OrganizationListResult<OrganizationMember>> => {
    const store = readStore();
    const keyword = normalize(query.keyword);
    const departmentIds = query.departmentId === null
      ? null
      : query.includeDescendants
        ? descendantIds(store.departments, query.departmentId)
        : new Set([query.departmentId]);
    const filtered = store.members.filter((member) => {
      const matchesDepartment = departmentIds === null || member.departmentIds.some((id) => departmentIds.has(id));
      const matchesExclusion = query.excludeDepartmentId === undefined
        || query.excludeDepartmentId === null
        || !member.departmentIds.includes(query.excludeDepartmentId);
      const matchesKeyword = keyword.length === 0 || normalize([member.name, member.username, member.email, member.phone].join(' ')).includes(keyword);
      return matchesDepartment && matchesExclusion && matchesKeyword && (query.status === 'all' || member.status === query.status);
    });
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(query.pageSize)));
    const page = Math.max(1, Math.floor(query.page));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize).map(cloneMember),
      total: filtered.length,
      page,
      pageSize,
    };
  };

  return {
    listDepartments,
    listMembers,
    async createDepartment(input): Promise<OrganizationDepartment> {
      const store = readStore();
      const normalized = normalizeDepartmentInput(input);
      validateDepartmentInput(store, normalized);
      const created: StoredDepartment = {
        id: `dept-${crypto.randomUUID()}`,
        ...normalized,
        updatedAt: now(),
      };
      writeStore({ ...store, departments: [...store.departments, created] });
      return toDepartment(created, store.members);
    },
    async updateDepartment(id, input): Promise<OrganizationDepartment> {
      const store = readStore();
      assertDepartmentExists(store, id);
      const normalized = normalizeDepartmentInput(input);
      validateDepartmentInput(store, normalized, id);
      const updated: StoredDepartment = { id, ...normalized, updatedAt: now() };
      writeStore({
        ...store,
        departments: store.departments.map((department) => department.id === id ? updated : department),
      });
      return toDepartment(updated, store.members);
    },
    async removeDepartment(id): Promise<void> {
      const store = readStore();
      assertDepartmentExists(store, id);
      if (store.departments.some((department) => department.parentId === id)) {
        throw new OrganizationError('department_has_children');
      }
      writeStore({
        ...store,
        departments: store.departments.filter((department) => department.id !== id),
        members: store.members.map((member) => ({
          ...member,
          departmentIds: member.departmentIds.filter((departmentId) => departmentId !== id),
        })),
      });
    },
    async createMember(input): Promise<OrganizationMember> {
      const store = readStore();
      const normalized = normalizeMemberInput(input);
      validateMemberInput(store, normalized);
      const created: StoredMember = {
        id: `member-${crypto.randomUUID()}`,
        ...normalized,
        lastActiveAt: '尚未登录',
        updatedAt: now(),
      };
      writeStore({ ...store, members: [created, ...store.members] });
      return cloneMember(created);
    },
    async updateMember(id, input): Promise<OrganizationMember> {
      const store = readStore();
      const current = store.members.find((member) => member.id === id);
      if (current === undefined) throw new OrganizationError('not_found');
      const normalized = normalizeMemberInput(input);
      validateMemberInput(store, normalized, id);
      const updated: StoredMember = { ...current, ...normalized, updatedAt: now() };
      writeStore({
        ...store,
        members: store.members.map((member) => member.id === id ? updated : member),
      });
      return cloneMember(updated);
    },
    async removeMember(id): Promise<void> {
      const store = readStore();
      if (!store.members.some((member) => member.id === id)) throw new OrganizationError('not_found');
      writeStore({ ...store, members: store.members.filter((member) => member.id !== id) });
    },
    async addMemberToDepartment(departmentId, memberId): Promise<OrganizationMember> {
      const store = readStore();
      assertDepartmentExists(store, departmentId);
      const member = store.members.find((entry) => entry.id === memberId);
      if (member === undefined) throw new OrganizationError('not_found');
      if (member.departmentIds.includes(departmentId)) return cloneMember(member);
      const updated: StoredMember = {
        ...member,
        departmentIds: [...member.departmentIds, departmentId],
        updatedAt: now(),
      };
      writeStore({ ...store, members: store.members.map((entry) => entry.id === memberId ? updated : entry) });
      return cloneMember(updated);
    },
    async removeMemberFromDepartment(departmentId, memberId): Promise<OrganizationMember> {
      const store = readStore();
      assertDepartmentExists(store, departmentId);
      const member = store.members.find((entry) => entry.id === memberId);
      if (member === undefined) throw new OrganizationError('not_found');
      const updated: StoredMember = {
        ...member,
        departmentIds: member.departmentIds.filter((id) => id !== departmentId),
        updatedAt: now(),
      };
      writeStore({ ...store, members: store.members.map((entry) => entry.id === memberId ? updated : entry) });
      return cloneMember(updated);
    },
  };
}

export function getOrganizationErrorMessage(code: OrganizationErrorCode): string {
  switch (code) {
    case 'not_found': return '记录不存在或已被移除，请刷新后重试。';
    case 'invalid_name': return '请填写部门名称。';
    case 'duplicate_name': return '同一层级下已存在同名部门。';
    case 'duplicate_username': return '用户名已存在，请更换后重试。';
    case 'duplicate_email': return '邮箱已被其他成员使用。';
    case 'invalid_parent': return '不能将部门移动到自身或其子部门。';
    case 'department_has_children': return '该部门仍包含子部门，请先移动或删除子部门。';
    case 'invalid_department': return '选择的部门不存在，请刷新后重试。';
    case 'invalid_member': return '请填写成员姓名和用户名。';
    case 'invalid_status': return '成员状态无效。';
  }
}
