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

export interface OrganizationMember {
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
  | 'invalid_department'
  | 'invalid_member'
  | 'invalid_status';

export interface OrganizationPort {
  listDepartments(): Promise<readonly OrganizationDepartment[]>;
  listMembers(query: OrganizationMemberQuery): Promise<OrganizationListResult<OrganizationMember>>;
  createDepartment(input: OrganizationDepartmentInput): Promise<OrganizationDepartment>;
  updateDepartment(id: string, input: OrganizationDepartmentInput): Promise<OrganizationDepartment>;
  removeDepartment(id: string): Promise<void>;
  createMember(input: OrganizationMemberInput): Promise<OrganizationMember>;
  updateMember(id: string, input: OrganizationMemberInput): Promise<OrganizationMember>;
  removeMember(id: string): Promise<void>;
  addMemberToDepartment(departmentId: string, memberId: string): Promise<OrganizationMember>;
  removeMemberFromDepartment(departmentId: string, memberId: string): Promise<OrganizationMember>;
}
