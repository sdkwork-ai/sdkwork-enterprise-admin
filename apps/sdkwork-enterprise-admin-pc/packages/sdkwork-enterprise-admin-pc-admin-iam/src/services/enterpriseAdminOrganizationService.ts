import type { AppbaseOperationCommand, SdkworkBackendClient } from '@sdkwork/iam-backend-sdk';
import type {
  OrganizationDepartment,
  OrganizationListResult,
  OrganizationMember,
  OrganizationMemberInput,
  OrganizationMemberQuery,
  OrganizationMemberStatus,
  OrganizationPort,
} from '@sdkwork/enterprise-admin-pc-core';

export interface EnterpriseAdminOrganizationApis {
  readonly departments: Pick<SdkworkBackendClient['iam']['departments'], 'list' | 'create' | 'update' | 'delete'>;
  readonly organizationMemberships: Pick<
    SdkworkBackendClient['iam']['organizationMemberships'],
    'list' | 'create' | 'update' | 'delete'
  > & {
    readonly departments: Pick<SdkworkBackendClient['iam']['organizationMemberships']['departments'], 'update'>;
    readonly roster: Pick<SdkworkBackendClient['iam']['organizationMemberships']['roster'], 'list'>;
  };
  readonly users: Pick<SdkworkBackendClient['iam']['users'], 'list' | 'create' | 'update' | 'delete'>;
}

interface PageResult {
  readonly items: readonly Record<string, unknown>[];
  readonly pageInfo: {
    readonly page?: number;
    readonly pageSize?: number;
    readonly totalItems?: string;
    readonly totalPages?: number;
    readonly hasMore?: boolean;
  };
}

interface DepartmentRecord {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
}

interface MembershipRecord {
  readonly id: string;
  readonly userId: string;
  readonly organizationId: string;
}

interface UserRecord {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly status: OrganizationMemberStatus;
  readonly email: string;
  readonly phone: string;
  readonly lastLoginAt: string;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

/**
 * Organization port failure.
 *
 * The console maps this failure through `consoleErrors.ts` and never renders the
 * `message`; the payload is an English developer diagnostic only. Keeping it
 * locale-neutral is required by `I18N_SPEC.md` §1/§8 and the shell `i18nParity`
 * gate.
 */
export class EnterpriseAdminOrganizationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'EnterpriseAdminOrganizationError';
  }
}

export function createEnterpriseAdminOrganizationPort(
  apis: EnterpriseAdminOrganizationApis,
  organizationId: string,
): OrganizationPort {
  const selectedOrganizationId = organizationId.trim();
  if (selectedOrganizationId.length === 0 || selectedOrganizationId === '0') {
    throw new EnterpriseAdminOrganizationError('The current session has no valid organization context. Select an organization and sign in again.');
  }
  const resolveOrganizationId = async (): Promise<string> => selectedOrganizationId;
  const listDepartments = async (): Promise<readonly OrganizationDepartment[]> => {
    const organizationId = await resolveOrganizationId();
    const [departments, members] = await Promise.all([
      readAllPages((page) => apis.departments.list({ organizationId, page, pageSize: PAGE_SIZE })),
      readAllPages((page) => apis.organizationMemberships.roster.list({ organizationId, page, pageSize: PAGE_SIZE })),
    ]);
    return departments.map(parseDepartment).map((department) => ({
      ...department,
      memberCount: members.filter((member) => readDepartmentIds(member).includes(department.id)).length,
      updatedAt: '',
    }));
  };

  const listMembers = async (query: OrganizationMemberQuery): Promise<OrganizationListResult<OrganizationMember>> => {
    const organizationId = await resolveOrganizationId();
    const users = new Map((await readAllPages((page) => apis.users.list({ page, pageSize: PAGE_SIZE })))
      .map(parseUser)
      .map((user) => [user.id, user]));
    const rosterParams = {
      organizationId,
      page: query.page,
      pageSize: query.pageSize,
      ...(query.departmentId === null ? {} : { departmentId: query.departmentId }),
      ...(query.departmentId === null ? {} : { includeDescendants: query.includeDescendants }),
      ...(query.keyword.trim().length === 0 ? {} : { q: query.keyword.trim() }),
    };

    if (query.status === 'all' && (query.excludeDepartmentId === undefined || query.excludeDepartmentId === null)) {
      const result = await apis.organizationMemberships.roster.list(rosterParams);
      return {
        items: result.items.map((item) => toMember(item, users.get(text(item, 'userId')))).map((member) => ({
          ...member,
          status: users.get(member.id)?.status ?? member.status,
        })),
        total: totalItems(result),
        page: result.pageInfo.page ?? query.page,
        pageSize: result.pageInfo.pageSize ?? query.pageSize,
      };
    }

    const roster = await readAllPages((page) => apis.organizationMemberships.roster.list({
      ...rosterParams,
      page,
      pageSize: PAGE_SIZE,
    }));
    const filtered = roster
      .map((item) => {
        const user = users.get(text(item, 'userId'));
        return {
          ...toMember(item, user),
          status: user?.status ?? toMember(item, user).status,
        };
      })
      .filter((member) => query.status === 'all' || member.status === query.status)
      .filter((member) => query.excludeDepartmentId === undefined
        || query.excludeDepartmentId === null
        || !member.departmentIds.includes(query.excludeDepartmentId));
    const pageSize = Math.min(PAGE_SIZE, Math.max(1, Math.floor(query.pageSize)));
    const page = Math.max(1, Math.floor(query.page));
    const start = (page - 1) * pageSize;
    return { items: filtered.slice(start, start + pageSize), total: filtered.length, page, pageSize };
  };

  const findMembership = async (organizationId: string, userId: string): Promise<MembershipRecord> => {
    const memberships = await readAllPages((page) => apis.organizationMemberships.list({ organizationId, page, pageSize: PAGE_SIZE }));
    const membership = memberships.map(parseMembership).find((item) => item.userId === userId);
    if (membership === undefined) {
      throw new EnterpriseAdminOrganizationError('The member does not belong to the current organization. Refresh and retry.');
    }
    return membership;
  };

  const replaceDepartments = async (organizationId: string, membershipId: string, departmentIds: readonly string[]): Promise<void> => {
    await apis.organizationMemberships.departments.update(membershipId, {
      organizationId,
      departments: departmentIds.map((departmentId) => ({ departmentId, isPrimary: false })),
    });
  };

  const createMember = async (input: OrganizationMemberInput): Promise<OrganizationMember> => {
    const organizationId = await resolveOrganizationId();
    const command = memberCommand(input, true);
    const created = parseUser(await apis.users.create(command));
    try {
      const membershipResponse = await apis.organizationMemberships.create({
        organizationId,
        userId: created.id,
        membershipKind: 'employee',
      });
      const membershipId = requiredTextOr(membershipResponse, 'membershipId', 'id');
      await replaceDepartments(organizationId, membershipId, input.departmentIds);
    } catch (reason) {
      let cleanupFailure: unknown;
      try {
        await apis.users.delete(created.id);
      } catch (cleanupReason) {
        cleanupFailure = cleanupReason;
      }
      const cause = cleanupFailure === undefined
        ? reason
        : new AggregateError([reason, cleanupFailure], 'Compensating deletion of the member account failed.');
      throw new EnterpriseAdminOrganizationError('The member account was created but writing the organization membership failed. Retry with the existing-member flow.', { cause });
    }
    return {
      ...toMember({ userId: created.id, displayName: created.displayName, username: created.username, email: created.email, phone: created.phone }, created),
      status: input.status,
      departmentIds: [...input.departmentIds],
    };
  };

  const updateMember = async (id: string, input: OrganizationMemberInput): Promise<OrganizationMember> => {
    const organizationId = await resolveOrganizationId();
    const membership = await findMembership(organizationId, id);
    const updated = parseUser(await apis.users.update(id, memberCommand(input, false)));
    await replaceDepartments(organizationId, membership.id, input.departmentIds);
    return {
      ...toMember({ userId: updated.id, displayName: updated.displayName, username: updated.username, email: updated.email, phone: updated.phone }, updated),
      status: input.status,
      departmentIds: [...input.departmentIds],
    };
  };

  return {
    listDepartments,
    listMembers,
    async createDepartment(input): Promise<OrganizationDepartment> {
      const organizationId = await resolveOrganizationId();
      const created = parseDepartment(await apis.departments.create({
        organizationId,
        name: input.name.trim(),
        code: `dept-${crypto.randomUUID()}`,
        parentDepartmentId: input.parentId,
        sortOrder: input.sortOrder,
      }));
      return { ...created, memberCount: 0, updatedAt: '' };
    },
    async updateDepartment(id, input): Promise<OrganizationDepartment> {
      const organizationId = await resolveOrganizationId();
      const updated = parseDepartment(await apis.departments.update(id, {
        organizationId,
        name: input.name.trim(),
        parentDepartmentId: input.parentId,
        sortOrder: input.sortOrder,
      }));
      return { ...updated, memberCount: 0, updatedAt: '' };
    },
    async removeDepartment(id): Promise<void> {
      const organizationId = await resolveOrganizationId();
      const departments = await readAllPages((page) => apis.departments.list({ organizationId, page, pageSize: PAGE_SIZE }));
      if (departments.some((department) => text(department, 'parentDepartmentId') === id)) {
        throw new EnterpriseAdminOrganizationError('The department still has child departments. Move or delete them first.');
      }
      await apis.departments.delete(id);
    },
    createMember,
    updateMember,
    async removeMember(id): Promise<void> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, id);
      await apis.organizationMemberships.delete(membership.id);
    },
    async addMemberToDepartment(departmentId, memberId): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, memberId);
      const current = await readAllPages((page) => apis.organizationMemberships.roster.list({ organizationId, page, pageSize: PAGE_SIZE }));
      const item = current.find((entry) => text(entry, 'userId') === memberId);
      if (item === undefined) throw new EnterpriseAdminOrganizationError('The member does not exist or has been removed.');
      const nextIds = [...new Set([...readDepartmentIds(item), departmentId])];
      await replaceDepartments(organizationId, membership.id, nextIds);
      return toMember({ ...item, departments: nextIds.map((id) => ({ departmentId: id })) });
    },
    async removeMemberFromDepartment(departmentId, memberId): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, memberId);
      const current = await readAllPages((page) => apis.organizationMemberships.roster.list({ organizationId, page, pageSize: PAGE_SIZE }));
      const item = current.find((entry) => text(entry, 'userId') === memberId);
      if (item === undefined) throw new EnterpriseAdminOrganizationError('The member does not exist or has been removed.');
      const nextIds = readDepartmentIds(item).filter((id) => id !== departmentId);
      await replaceDepartments(organizationId, membership.id, nextIds);
      return toMember({ ...item, departments: nextIds.map((id) => ({ departmentId: id })) });
    },
  };
}

async function readAllPages<T>(fetchPage: (page: number) => Promise<{
  readonly items: readonly T[];
  readonly pageInfo: PageResult['pageInfo'];
}>): Promise<readonly T[]> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await fetchPage(page);
    items.push(...result.items);
    const totalPages = result.pageInfo.totalPages;
    if (totalPages !== undefined) {
      if (page >= totalPages) return items;
      continue;
    }
    if (result.pageInfo.hasMore === false || result.items.length === 0) return items;
  }
  throw new EnterpriseAdminOrganizationError('Organization data exceeds the single-load limit. Narrow the query and retry.');
}

function totalItems(result: PageResult): number {
  const parsed = Number(result.pageInfo.totalItems ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, key: string): string {
  return isRecord(value) && typeof value[key] === 'string' ? value[key].trim() : '';
}

function requiredText(value: unknown, key: string): string {
  const result = text(value, key);
  if (result.length === 0) throw new EnterpriseAdminOrganizationError(`IAM response is missing a valid field: ${key}`);
  return result;
}

function requiredTextOr(value: unknown, primaryKey: string, fallbackKey: string): string {
  const result = text(value, primaryKey) || text(value, fallbackKey);
  if (result.length === 0) {
    throw new EnterpriseAdminOrganizationError(`IAM response is missing a valid field: ${primaryKey} or ${fallbackKey}`);
  }
  return result;
}

function parseDepartment(value: unknown): DepartmentRecord {
  const sortOrder = isRecord(value) && typeof value.sortOrder === 'number' && Number.isFinite(value.sortOrder)
    ? value.sortOrder
    : 0;
  return {
    id: requiredTextOr(value, 'departmentId', 'id'),
    name: requiredText(value, 'name'),
    parentId: text(value, 'parentDepartmentId') || null,
    sortOrder,
  };
}

function parseMembership(value: unknown): MembershipRecord {
  return {
    id: requiredTextOr(value, 'membershipId', 'id'),
    userId: requiredText(value, 'userId'),
    organizationId: requiredText(value, 'organizationId'),
  };
}

function parseUser(value: unknown): UserRecord {
  const status = text(value, 'status');
  return {
    id: requiredTextOr(value, 'id', 'userId'),
    username: requiredText(value, 'username'),
    displayName: requiredText(value, 'displayName'),
    status: status === 'locked' ? 'locked' : status === 'active' ? 'active' : 'inactive',
    email: text(value, 'email'),
    phone: text(value, 'phone'),
    lastLoginAt: text(value, 'lastLoginAt'),
  };
}

function memberCommand(input: OrganizationMemberInput, includeInitialPassword: boolean): AppbaseOperationCommand {
  const initialPassword = includeInitialPassword ? input.initialPassword?.trim() : undefined;
  return {
    username: input.username.trim(),
    displayName: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    status: input.status === 'inactive' ? 'disabled' : input.status,
    ...(initialPassword === undefined || initialPassword.length === 0 ? {} : { initialPassword }),
  };
}

function readDepartmentIds(value: unknown): readonly string[] {
  if (!isRecord(value) || !Array.isArray(value.departments)) return [];
  return value.departments.map((entry) => text(entry, 'departmentId')).filter((id) => id.length > 0);
}

function toMember(value: unknown, user?: UserRecord): OrganizationMember {
  return {
    id: requiredText(value, 'userId'),
    name: text(value, 'displayName') || user?.displayName || '',
    username: text(value, 'username') || user?.username || '',
    email: text(value, 'email') || user?.email || '',
    phone: text(value, 'phone') || user?.phone || '',
    status: user?.status ?? 'inactive',
    departmentIds: readDepartmentIds(value),
    lastActiveAt: user?.lastLoginAt ?? '',
    updatedAt: '',
  };
}
