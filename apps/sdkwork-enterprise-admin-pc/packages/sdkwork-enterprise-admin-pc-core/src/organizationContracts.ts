export type OrganizationMemberStatus = 'active' | 'inactive' | 'locked';

export interface OrganizationDepartment {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly memberCount: number;
  readonly updatedAt: string;
}

export interface OrganizationDepartmentInput {
  readonly name: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
}

export interface OrganizationDepartmentTemplateNode {
  readonly nameZh: string;
  readonly nameEn: string;
  readonly children?: readonly OrganizationDepartmentTemplateNode[];
}

/**
 * One industry department template served by the IAM template catalog. The
 * backend owns the catalog; the console only renders and instantiates it.
 */
export interface OrganizationDepartmentTemplate {
  readonly id: string;
  readonly code: string;
  readonly industryCode: string;
  readonly industryZh: string;
  readonly industryEn: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
  readonly sortOrder: number;
  readonly status: 'active' | 'disabled';
  readonly builtIn: boolean;
  readonly root: OrganizationDepartmentTemplateNode;
}

export interface OrganizationDepartmentTemplateApplyInput {
  readonly templateId: string;
  readonly rootName: string;
  readonly mountParentId: string | null;
  readonly excludedTopLevelIndexes: readonly number[];
  /** Console locale used for the template's localized department names. */
  readonly locale: string;
}

export interface OrganizationDepartmentTemplateApplyResult {
  readonly templateId: string;
  readonly rootDepartmentId: string;
  readonly createdCount: number;
}

export interface OrganizationMemberPosition {
  readonly id: string;
  readonly name: string;
  readonly departmentId: string;
  readonly isPrimary: boolean;
}

export interface OrganizationMemberRole {
  readonly bindingId: string;
  readonly roleId: string;
  readonly roleCode: string;
  readonly scopeKind: string;
  readonly scopeId: string;
}

export interface OrganizationMember {
  readonly id: string;
  readonly name: string;
  readonly username: string;
  readonly email: string;
  readonly phone: string;
  readonly status: OrganizationMemberStatus;
  readonly departmentIds: readonly string[];
  readonly primaryDepartmentId: string | null;
  readonly positions: readonly OrganizationMemberPosition[];
  readonly roles: readonly OrganizationMemberRole[];
  readonly employeeNo: string;
  readonly lastActiveAt: string;
  readonly updatedAt: string;
}

export interface OrganizationRoleOption {
  readonly id: string;
  readonly code: string;
  /** Canonical (en-US) role name from the IAM role record. */
  readonly name: string;
  /**
   * Per-locale display names from the IAM role's localized `labels`
   * (`en-US` / `zh-CN`); absent when the backend serves no labels, in
   * which case {@link localizedOrganizationRoleName} falls back to `name`.
   */
  readonly labels?: Readonly<Record<string, string>>;
}

/**
 * Display name for one role option in `locale`: the option's localized
 * label for that locale (or its short `zh`/`en` key), then the
 * `en-US`/`zh-CN` authored labels, then the canonical `name`, then the
 * code. This mirrors `localizedRoleName` in the IAM roles service so the
 * member role transfer and the roles page name the same role identically
 * in either console locale.
 */
export function localizedOrganizationRoleName(option: OrganizationRoleOption, locale: string): string {
  const pick = (key: string): string => option.labels?.[key]?.trim() ?? '';
  const short = locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const localized = pick(locale) || pick(short) || pick('en-US') || pick('zh-CN');
  if (localized.length > 0) return localized;
  const canonical = option.name.trim();
  return canonical.length > 0 ? canonical : option.code;
}

export interface OrganizationPositionOption {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export interface OrganizationMemberInput {
  readonly name: string;
  readonly username: string;
  readonly email: string;
  readonly phone: string;
  readonly status: OrganizationMemberStatus;
  readonly departmentIds: readonly string[];
  readonly initialPassword?: string;
}

export interface OrganizationMemberQuery {
  readonly departmentId: string | null;
  readonly includeDescendants: boolean;
  readonly excludeDepartmentId?: string | null;
  /** Exact member user ids to resolve in one batch (at most 200). */
  readonly userIds?: readonly string[];
  readonly keyword: string;
  readonly status: OrganizationMemberStatus | 'all';
  readonly page: number;
  readonly pageSize: number;
}

export interface OrganizationListResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export type OrganizationErrorCode =
  | 'not_found'
  | 'invalid_name'
  | 'duplicate_name'
  | 'duplicate_username'
  | 'duplicate_email'
  | 'invalid_parent'
  | 'department_has_children'
  | 'department_has_members'
  | 'invalid_department'
  | 'invalid_member'
  | 'invalid_status';

export interface OrganizationPort {
  listDepartments(): Promise<readonly OrganizationDepartment[]>;
  listDepartmentTemplates(): Promise<readonly OrganizationDepartmentTemplate[]>;
  applyDepartmentTemplate(input: OrganizationDepartmentTemplateApplyInput): Promise<OrganizationDepartmentTemplateApplyResult>;
  listMembers(query: OrganizationMemberQuery): Promise<OrganizationListResult<OrganizationMember>>;
  createDepartment(input: OrganizationDepartmentInput): Promise<OrganizationDepartment>;
  updateDepartment(id: string, input: OrganizationDepartmentInput): Promise<OrganizationDepartment>;
  removeDepartment(id: string): Promise<void>;
  createMember(input: OrganizationMemberInput): Promise<OrganizationMember>;
  updateMember(id: string, input: OrganizationMemberInput): Promise<OrganizationMember>;
  removeMember(id: string): Promise<void>;
  addMemberToDepartment(departmentId: string, memberId: string): Promise<OrganizationMember>;
  removeMemberFromDepartment(departmentId: string, memberId: string): Promise<OrganizationMember>;
  setMemberStatus(memberId: string, status: OrganizationMemberStatus): Promise<OrganizationMember>;
  resetMemberPassword(memberId: string, password: string): Promise<OrganizationMember>;
  setMemberDepartments(memberId: string, departmentIds: readonly string[], primaryDepartmentId: string | null): Promise<OrganizationMember>;
  listOrganizationRoles(): Promise<readonly OrganizationRoleOption[]>;
  setMemberRoles(memberId: string, roleIds: readonly string[]): Promise<OrganizationMember>;
  listOrganizationPositions(): Promise<readonly OrganizationPositionOption[]>;
  setMemberPositions(memberId: string, departmentId: string, positionIds: readonly string[]): Promise<OrganizationMember>;
}
