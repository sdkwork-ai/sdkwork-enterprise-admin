import type { AppbaseOperationCommand, SdkworkBackendClient } from '@sdkwork/iam-backend-sdk';
import type {
  OrganizationDepartment,
  OrganizationDepartmentTemplate,
  OrganizationDepartmentTemplateApplyInput,
  OrganizationDepartmentTemplateApplyResult,
  OrganizationDepartmentTemplateNode,
  OrganizationListResult,
  OrganizationMember,
  OrganizationMemberInput,
  OrganizationMemberPosition,
  OrganizationMemberQuery,
  OrganizationMemberRole,
  OrganizationMemberStatus,
  OrganizationPort,
  OrganizationPositionOption,
  OrganizationRoleOption,
} from '@sdkwork/enterprise-admin-pc-core';

export interface EnterpriseAdminOrganizationApis {
  readonly departments: Pick<SdkworkBackendClient['iam']['departments'], 'list' | 'create' | 'update' | 'delete'>;
  readonly departmentTemplates: Pick<SdkworkBackendClient['iam']['departmentTemplates'], 'list' | 'apply'>;
  readonly organizationMemberships: Pick<
    SdkworkBackendClient['iam']['organizationMemberships'],
    'list' | 'create' | 'update' | 'delete'
  > & {
    readonly departments: Pick<SdkworkBackendClient['iam']['organizationMemberships']['departments'], 'update'>;
    readonly roster: Pick<SdkworkBackendClient['iam']['organizationMemberships']['roster'], 'list'>;
  };
  readonly users: Pick<SdkworkBackendClient['iam']['users'], 'list' | 'create' | 'update' | 'delete'>;
  readonly roles: Pick<SdkworkBackendClient['iam']['roles'], 'list'>;
  readonly roleBindings: Pick<SdkworkBackendClient['iam']['roleBindings'], 'create' | 'delete'>;
  readonly positions: Pick<SdkworkBackendClient['iam']['positions'], 'list'>;
  readonly positionAssignments: Pick<SdkworkBackendClient['iam']['positionAssignments'], 'list' | 'create' | 'update'>;
  readonly departmentAssignments: Pick<SdkworkBackendClient['iam']['departmentAssignments'], 'list'>;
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
  readonly memberCount: number;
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
    const departments = await readAllPages((page) => apis.departments.list({ organizationId, page, pageSize: PAGE_SIZE }));
    return departments.map((department) => ({
      ...parseDepartment(department),
      updatedAt: '',
    }));
  };

  const listMembers = async (query: OrganizationMemberQuery): Promise<OrganizationListResult<OrganizationMember>> => {
    const organizationId = await resolveOrganizationId();
    const page = Math.max(1, Math.floor(query.page));
    const pageSize = Math.min(PAGE_SIZE, Math.max(1, Math.floor(query.pageSize)));
    const userIds = normalizeUserIds(query.userIds);
    const rosterParams = {
      organizationId,
      ...(query.departmentId === null ? {} : { departmentId: query.departmentId }),
      ...(query.departmentId === null ? {} : { includeDescendants: query.includeDescendants }),
      ...(query.keyword.trim().length === 0 ? {} : { q: query.keyword.trim() }),
    };
    const needsClientFiltering = query.status !== 'all'
      || (query.excludeDepartmentId !== undefined && query.excludeDepartmentId !== null)
      || userIds.length > 0;
    if (!needsClientFiltering) {
      const result = await apis.organizationMemberships.roster.list({ ...rosterParams, page, pageSize });
      return {
        items: result.items.map((item) => toMember(item)),
        total: totalItems(result),
        page: result.pageInfo.page ?? page,
        pageSize: result.pageInfo.pageSize ?? pageSize,
      };
    }
    // The current IAM contract exposes server-side organization, department,
    // and keyword filters. Exact identity batches, lifecycle status, and a
    // candidate department exclusion remain console projections over bounded
    // live pages; never forward unsupported query keys that the generated SDK
    // would silently drop.
    const visible = (await readAllPages((requestedPage) => (
      apis.organizationMemberships.roster.list({ ...rosterParams, page: requestedPage, pageSize: PAGE_SIZE })
    )))
      .map((item) => toMember(item))
      .filter((member) => query.status === 'all' || member.status === query.status)
      .filter((member) => (
        query.excludeDepartmentId === undefined
        || query.excludeDepartmentId === null
        || !member.departmentIds.includes(query.excludeDepartmentId)
      ))
      .filter((member) => userIds.length === 0 || userIds.includes(member.id));
    const offset = (page - 1) * pageSize;
    return {
      items: visible.slice(offset, offset + pageSize),
      total: visible.length,
      page,
      pageSize,
    };
  };

  const findMembership = async (organizationId: string, userId: string): Promise<MembershipRecord> => {
    const memberships = await readAllPages((page) => apis.organizationMemberships.list({
      organizationId,
      page,
      pageSize: PAGE_SIZE,
    }));
    const membership = memberships.map(parseMembership).find((item) => item.userId === userId);
    if (membership === undefined) {
      throw new EnterpriseAdminOrganizationError('The member does not belong to the current organization. Refresh and retry.');
    }
    return membership;
  };

  const replaceDepartments = async (organizationId: string, membershipId: string, departmentIds: readonly string[], primaryDepartmentId: string | null = null): Promise<void> => {
    await apis.organizationMemberships.departments.update(membershipId, {
      organizationId,
      departments: departmentIds.map((departmentId) => ({ departmentId, isPrimary: primaryDepartmentId !== null && departmentId === primaryDepartmentId })),
    });
  };

  const fetchRosterItem = async (organizationId: string, userId: string): Promise<Record<string, unknown>> => {
    const items = await readAllPages((page) => apis.organizationMemberships.roster.list({
      organizationId,
      page,
      pageSize: PAGE_SIZE,
    }));
    const item = items.find((entry) => text(entry, 'userId') === userId);
    if (item === undefined) throw new EnterpriseAdminOrganizationError('The member does not exist or has been removed from the organization.');
    return item;
  };

  const fetchMember = async (organizationId: string, userId: string): Promise<OrganizationMember> => {
    const item = await fetchRosterItem(organizationId, userId);
    return toMember(item);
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
      primaryDepartmentId: null,
      positions: [],
      roles: [],
      employeeNo: '',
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
      primaryDepartmentId: null,
      positions: [],
      roles: [],
      employeeNo: '',
    };
  };

  return {
    listDepartments,
    async listDepartmentTemplates(): Promise<readonly OrganizationDepartmentTemplate[]> {
      const templates = await readAllPages((page) => apis.departmentTemplates.list({ page, pageSize: PAGE_SIZE }));
      return templates
        .map(parseDepartmentTemplate)
        .filter((template) => template.status === 'active');
    },
    async applyDepartmentTemplate(input: OrganizationDepartmentTemplateApplyInput): Promise<OrganizationDepartmentTemplateApplyResult> {
      const organizationId = await resolveOrganizationId();
      const templateId = input.templateId.trim();
      if (templateId.length === 0) {
        throw new EnterpriseAdminOrganizationError('Choose a department template to apply.');
      }
      const body: AppbaseOperationCommand = {
        organizationId,
        rootName: input.rootName.trim(),
        mountParentId: input.mountParentId,
        excludedTopLevelIndexes: [...input.excludedTopLevelIndexes],
        locale: input.locale,
      };
      const result = await apis.departmentTemplates.apply(templateId, body);
      const rootDepartmentId = requiredText(result, 'rootDepartmentId');
      const createdValue = isRecord(result) ? result.createdCount : undefined;
      if (typeof createdValue !== 'number' || !Number.isSafeInteger(createdValue) || createdValue < 0) {
        throw new EnterpriseAdminOrganizationError('IAM response is missing a valid field: createdCount');
      }
      return { templateId, rootDepartmentId, createdCount: createdValue };
    },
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
      const departments = (await readAllPages((page) => apis.departments.list({ organizationId, page, pageSize: PAGE_SIZE })))
        .map(parseDepartment);
      const parentById = new Map<string, string | null>();
      const childrenByParent = new Map<string | null, string[]>();
      for (const department of departments) {
        parentById.set(department.id, department.parentId);
        const siblings = childrenByParent.get(department.parentId) ?? [];
        siblings.push(department.id);
        childrenByParent.set(department.parentId, siblings);
      }
      const target = departments.find((department) => department.id === id);
      if (target === undefined) {
        throw Object.assign(new EnterpriseAdminOrganizationError('The department does not exist or was already removed.'), { code: 'not_found' as const });
      }
      // The department list projects the unique active-member count of each
      // subtree, so the whole subtree is gated without scanning the roster.
      if (target.memberCount > 0) {
        throw Object.assign(new EnterpriseAdminOrganizationError('The department or one of its sub-departments still has members.'), { code: 'department_has_members' as const });
      }
      const subtreeIds: string[] = [];
      const collect = (departmentId: string): void => {
        subtreeIds.push(departmentId);
        for (const childId of childrenByParent.get(departmentId) ?? []) collect(childId);
      };
      collect(id);
      const depthOf = (departmentId: string): number => {
        let depth = 0;
        let current: string | null = parentById.get(departmentId) ?? null;
        const seen = new Set<string>([departmentId]);
        while (current !== null && !seen.has(current)) {
          seen.add(current);
          depth += 1;
          current = parentById.get(current) ?? null;
        }
        return depth;
      };
      // Deepest first: the backend refuses a department that still has active
      // children, and re-checks active assignments per node, so a member
      // added concurrently still fails closed with a typed error.
      const ordered = [...subtreeIds].sort((left, right) => depthOf(right) - depthOf(left));
      for (const departmentId of ordered) {
        try {
          await apis.departments.delete(departmentId);
        } catch (reason) {
          if (errorMentions(reason, 'has_assignments')) {
            throw Object.assign(new EnterpriseAdminOrganizationError('The department or one of its sub-departments still has members.'), { code: 'department_has_members' as const, cause: reason });
          }
          if (errorMentions(reason, 'has_children')) {
            throw Object.assign(new EnterpriseAdminOrganizationError('The department still has child departments. Move or delete them first.'), { code: 'department_has_children' as const, cause: reason });
          }
          throw reason;
        }
      }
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
      const item = await fetchRosterItem(organizationId, memberId);
      const nextIds = [...new Set([...readDepartmentIds(item), departmentId])];
      await replaceDepartments(organizationId, membership.id, nextIds);
      return toMember({ ...item, departments: nextIds.map((id) => ({ departmentId: id })) });
    },
    async removeMemberFromDepartment(departmentId, memberId): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, memberId);
      const item = await fetchRosterItem(organizationId, memberId);
      const nextIds = readDepartmentIds(item).filter((id) => id !== departmentId);
      await replaceDepartments(organizationId, membership.id, nextIds);
      return toMember({ ...item, departments: nextIds.map((id) => ({ departmentId: id })) });
    },
    async setMemberStatus(memberId, status): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      await findMembership(organizationId, memberId);
      parseUser(await apis.users.update(memberId, { status: userStatusCommand(status) }));
      return fetchMember(organizationId, memberId);
    },
    async resetMemberPassword(memberId, password): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      await findMembership(organizationId, memberId);
      parseUser(await apis.users.update(memberId, { initialPassword: password }));
      return fetchMember(organizationId, memberId);
    },
    async setMemberDepartments(memberId, departmentIds, primaryDepartmentId): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, memberId);
      const nextIds = [...new Set(departmentIds)];
      await replaceDepartments(organizationId, membership.id, nextIds, primaryDepartmentId !== null && nextIds.includes(primaryDepartmentId) ? primaryDepartmentId : null);
      return fetchMember(organizationId, memberId);
    },
    async listOrganizationRoles(): Promise<readonly OrganizationRoleOption[]> {
      await resolveOrganizationId();
      const roles = await readAllPages((page) => apis.roles.list({ page, pageSize: PAGE_SIZE }));
      const seen = new Set<string>();
      const options: OrganizationRoleOption[] = [];
      for (const role of roles) {
        const status = text(role, 'status').toLowerCase();
        if (status.length > 0 && status !== 'active') continue;
        const id = text(role, 'roleId') || text(role, 'id');
        const code = text(role, 'code');
        if (id.length === 0 || code.length === 0 || seen.has(id)) continue;
        seen.add(id);
        // The IAM role record carries bilingual `labels` (en-US/zh-CN)
        // beside the canonical English `name`; keep both so pickers can
        // render the console-locale name instead of always the English one.
        const labels = localeLabels(role, 'labels');
        options.push({ id, code, name: text(role, 'name') || code, ...(labels !== undefined ? { labels } : {}) });
      }
      return options.sort((left, right) => left.code.localeCompare(right.code));
    },
    async setMemberRoles(memberId, roleIds): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      const membership = await findMembership(organizationId, memberId);
      const current = toMember(await fetchRosterItem(organizationId, memberId));
      const managed = current.roles.filter((role) => role.scopeKind === 'organization' && role.scopeId === organizationId);
      const selected = new Set(roleIds);
      const managedRoleIds = new Set(managed.map((role) => role.roleId));
      for (const binding of managed) {
        if (!selected.has(binding.roleId)) await apis.roleBindings.delete(binding.bindingId);
      }
      for (const roleId of selected) {
        if (!managedRoleIds.has(roleId)) {
          await apis.roleBindings.create({
            roleId,
            principalKind: 'organization_membership',
            principalId: membership.id,
            scopeKind: 'organization',
            scopeId: organizationId,
            effect: 'allow',
            dataScopeKind: 'scope',
          });
        }
      }
      return fetchMember(organizationId, memberId);
    },
    async listOrganizationPositions(): Promise<readonly OrganizationPositionOption[]> {
      const organizationId = await resolveOrganizationId();
      const positions = await readAllPages((page) => apis.positions.list({ page, pageSize: PAGE_SIZE }));
      const seen = new Set<string>();
      const options: OrganizationPositionOption[] = [];
      for (const position of positions) {
        const positionOrg = text(position, 'organizationId');
        if (positionOrg.length > 0 && positionOrg !== '0' && positionOrg !== organizationId) continue;
        const status = text(position, 'status').toLowerCase();
        if (status.length > 0 && status !== 'active') continue;
        const id = text(position, 'positionId') || text(position, 'id');
        const code = text(position, 'code');
        const name = text(position, 'name');
        if (id.length === 0 || name.length === 0 || seen.has(id)) continue;
        seen.add(id);
        options.push({ id, code, name });
      }
      return options.sort((left, right) => left.name.localeCompare(right.name));
    },
    async setMemberPositions(memberId, departmentId, positionIds): Promise<OrganizationMember> {
      const organizationId = await resolveOrganizationId();
      await findMembership(organizationId, memberId);
      const departmentAssignments = await readAllPages((page) => apis.departmentAssignments.list({
        organizationId, page, pageSize: PAGE_SIZE, q: memberId,
      }));
      const assignment = departmentAssignments.find((entry) => text(entry, 'userId') === memberId && text(entry, 'departmentId') === departmentId);
      const departmentAssignmentId = assignment === undefined ? '' : text(assignment, 'assignmentId') || text(assignment, 'id');
      if (departmentAssignmentId.length === 0) {
        throw new EnterpriseAdminOrganizationError('The member does not belong to the selected department. Refresh and retry.');
      }
      const assignments = await readAllPages((page) => apis.positionAssignments.list({ page, pageSize: PAGE_SIZE, q: memberId }));
      const current = assignments.filter((entry) => text(entry, 'userId') === memberId && text(entry, 'departmentAssignmentId') === departmentAssignmentId);
      const selected = new Set(positionIds);
      const currentByPosition = new Map(current.map((entry) => [text(entry, 'positionId'), entry]));
      for (const [positionId, entry] of currentByPosition) {
        if (!selected.has(positionId)) {
          const assignmentId = text(entry, 'assignmentId') || text(entry, 'id');
          if (assignmentId.length > 0) await apis.positionAssignments.update(assignmentId, { organizationId, status: 'inactive' });
        }
      }
      for (const positionId of selected) {
        if (!currentByPosition.has(positionId)) {
          await apis.positionAssignments.create({
            organizationId,
            departmentAssignmentId,
            positionId,
            userId: memberId,
          });
        }
      }
      return fetchMember(organizationId, memberId);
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

/** Trimmed per-locale strings of one record field, or undefined when empty. */
function localeLabels(value: unknown, key: string): Readonly<Record<string, string>> | undefined {
  if (!isRecord(value) || !isRecord(value[key])) return undefined;
  const labels: Record<string, string> = {};
  for (const [locale, entry] of Object.entries(value[key])) {
    if (typeof entry === 'string' && entry.trim().length > 0) labels[locale] = entry.trim();
  }
  return Object.keys(labels).length > 0 ? labels : undefined;
}

function errorMentions(reason: unknown, fragment: string): boolean {
  if (reason === null || typeof reason !== 'object') return false;
  const record = reason as Readonly<Record<string, unknown>>;
  const haystack = [record.code, record.message, record.detail, record.title]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase();
  return haystack.includes(fragment);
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
  const sortOrderValue = isRecord(value) && typeof value.sortOrder === 'number' && Number.isFinite(value.sortOrder)
    ? value.sortOrder
    : 0;
  return {
    id: requiredTextOr(value, 'departmentId', 'id'),
    name: requiredText(value, 'name'),
    parentId: text(value, 'parentDepartmentId') || null,
    sortOrder: sortOrderValue,
    memberCount: nonNegativeInteger(isRecord(value) ? value.memberCount : undefined),
  };
}

function normalizeUserIds(values: readonly string[] | undefined): string[] {
  if (values === undefined) return [];
  const unique: string[] = [];
  for (const value of values) {
    const id = value.trim();
    if (id.length === 0 || unique.includes(id)) continue;
    if (unique.length >= 200) {
      throw new EnterpriseAdminOrganizationError('The member user id filter accepts at most 200 ids.');
    }
    unique.push(id);
  }
  return unique;
}

function nonNegativeInteger(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/u.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : 0;
  }
  return 0;
}

function memberStatus(raw: string): OrganizationMemberStatus {
  return raw === 'locked' ? 'locked' : raw === 'active' ? 'active' : 'inactive';
}

function parseTemplateNode(value: unknown): OrganizationDepartmentTemplateNode {
  if (!isRecord(value)) throw new EnterpriseAdminOrganizationError('IAM department template node is not an object.');
  const children = Array.isArray(value.children) ? value.children.map(parseTemplateNode) : [];
  return {
    nameZh: requiredText(value, 'name'),
    nameEn: text(value, 'nameEn'),
    ...(children.length > 0 ? { children } : {}),
  };
}

function parseDepartmentTemplate(value: unknown): OrganizationDepartmentTemplate {
  if (!isRecord(value)) throw new EnterpriseAdminOrganizationError('IAM department template is not an object.');
  const sortOrder = typeof value.sortOrder === 'number' && Number.isFinite(value.sortOrder) ? value.sortOrder : 0;
  const status = text(value, 'status');
  const root = parseTemplateNode(value.root);
  const nameZh = requiredText(value, 'name');
  return {
    id: requiredText(value, 'id'),
    code: requiredText(value, 'code'),
    industryCode: requiredText(value, 'industryCode'),
    industryZh: requiredText(value, 'industryName'),
    industryEn: text(value, 'industryNameEn') || text(value, 'industryName'),
    nameZh,
    nameEn: text(value, 'nameEn') || nameZh,
    descriptionZh: text(value, 'description'),
    descriptionEn: text(value, 'descriptionEn') || text(value, 'description'),
    sortOrder,
    status: status === 'disabled' ? 'disabled' : 'active',
    builtIn: value.builtIn === true,
    root,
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
  return {
    id: requiredTextOr(value, 'id', 'userId'),
    username: requiredText(value, 'username'),
    displayName: requiredText(value, 'displayName'),
    status: memberStatus(text(value, 'status')),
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

function readRecordArray(value: unknown, key: string): readonly Readonly<Record<string, unknown>>[] {
  if (!isRecord(value) || !Array.isArray(value[key])) return [];
  return (value[key] as unknown[]).filter(isRecord);
}

function flag(value: Readonly<Record<string, unknown>>, key: string): boolean {
  return value[key] === true || value[key] === 1 || value[key] === '1';
}

function userStatusCommand(status: OrganizationMemberStatus): string {
  return status === 'inactive' ? 'disabled' : status;
}

function toMember(value: unknown, user?: UserRecord): OrganizationMember {
  const departmentEntries = readRecordArray(value, 'departments');
  const primary = departmentEntries.find((entry) => flag(entry, 'isPrimary'));
  const positions: OrganizationMemberPosition[] = readRecordArray(value, 'positions')
    .map((entry) => ({
      id: text(entry, 'positionId') || text(entry, 'id'),
      name: text(entry, 'name') || text(entry, 'positionName'),
      departmentId: text(entry, 'departmentId'),
      isPrimary: flag(entry, 'isPrimary'),
    }))
    .filter((position) => position.id.length > 0 && position.name.length > 0);
  const roles: OrganizationMemberRole[] = readRecordArray(value, 'roles')
    .map((entry) => ({
      bindingId: text(entry, 'roleBindingId') || text(entry, 'bindingId') || text(entry, 'id'),
      roleId: text(entry, 'roleId'),
      roleCode: text(entry, 'roleCode') || text(entry, 'code'),
      scopeKind: text(entry, 'scopeKind'),
      scopeId: text(entry, 'scopeId'),
    }))
    .filter((role) => role.bindingId.length > 0 && role.roleId.length > 0);
  return {
    id: requiredText(value, 'userId'),
    name: text(value, 'displayName') || user?.displayName || '',
    username: text(value, 'username') || user?.username || '',
    email: text(value, 'email') || user?.email || '',
    phone: text(value, 'phone') || user?.phone || '',
    status: memberStatus(text(value, 'userStatus') || text(value, 'status') || user?.status || ''),
    departmentIds: readDepartmentIds(value),
    primaryDepartmentId: primary === undefined ? null : text(primary, 'departmentId') || null,
    positions,
    roles,
    employeeNo: text(value, 'employeeNo'),
    lastActiveAt: text(value, 'lastLoginAt') || user?.lastLoginAt || '',
    updatedAt: '',
  };
}
