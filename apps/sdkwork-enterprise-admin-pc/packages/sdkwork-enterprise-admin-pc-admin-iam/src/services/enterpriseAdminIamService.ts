import type {
  AppbaseOperationCommand,
  PageInfo,
  SdkworkBackendClient,
  SdkWorkPageData,
} from '@sdkwork/iam-backend-sdk';
import type {
  ConsoleListQuery,
  ConsoleListResult,
  ConsoleRecord,
  ConsoleRecordStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import type { IamLocale } from '../i18n.ts';

export type IamUserStatus = 'active' | 'banned' | 'disabled' | 'locked';

export interface IamUser {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly status: IamUserStatus;
  readonly email: string | null;
  readonly phone: string | null;
  readonly lastLoginAt: string | null;
  readonly createdAt: string | null;
}

export interface IamRole {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly status: string;
  readonly roleClass: string | null;
  readonly standard: boolean;
  readonly labels: Readonly<Record<string, string>>;
  readonly descriptions: Readonly<Record<string, string>>;
}

export interface IamPermission {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly resource: string;
  readonly action: string;
  readonly assigned?: boolean;
}

export interface IamPermissionResource {
  readonly resource: string;
  readonly permissionCount: number;
}

export type IamRoleBindingEffect = 'allow' | 'deny';
export type IamRoleBindingScopeKind = 'tenant' | 'organization' | 'department';
export type IamRoleBindingDataScope = 'scope' | 'self' | 'department' | 'department_and_children' | 'organization' | 'tenant';
export type IamRoleBindingPrincipalKind = 'user' | 'organization_membership' | 'group' | 'service_account';

export interface IamRoleBinding {
  readonly id: string;
  readonly roleId: string;
  readonly roleCode: string;
  readonly principalKind: IamRoleBindingPrincipalKind;
  readonly principalId: string;
  readonly principalDisplayName?: string | null;
  readonly principalUsername?: string | null;
  readonly scopeKind: IamRoleBindingScopeKind;
  readonly scopeId: string;
  readonly effect: IamRoleBindingEffect;
  readonly dataScopeKind: IamRoleBindingDataScope;
  readonly effectiveFrom: string | null;
  readonly effectiveTo: string | null;
  readonly status: 'active' | 'revoked';
}

export interface IamRoleBindingCreateCommand {
  readonly principalKind: IamRoleBindingPrincipalKind;
  readonly principalId: string;
  readonly scopeKind: IamRoleBindingScopeKind;
  readonly scopeId: string;
  readonly effect?: IamRoleBindingEffect;
  readonly dataScopeKind?: IamRoleBindingDataScope;
  readonly effectiveFrom?: string | null;
  readonly effectiveTo?: string | null;
}

export type IamRoleBindingUpdateCommand = Partial<IamRoleBindingCreateCommand>;

export interface IamEnterpriseOrder {
  readonly id: string;
  readonly orderNo: string;
  readonly applicationId: string;
  readonly enterpriseTenantId: string;
  readonly enterpriseOrganizationId: string;
  readonly enterpriseName: string | null;
  readonly authorizationMode: 'all_members' | 'seat';
  readonly seatName: string | null;
  readonly managementScope: 'tenant' | 'organization' | 'department' | 'department_and_children' | 'self';
  readonly seatCount: number | null;
  readonly activeSeatCount: number;
  readonly durationMonths: 3 | 6 | 12;
  readonly orderStatus: 'pending_authorization' | 'active' | 'pending_termination' | 'terminated' | 'cancelled';
  readonly expiresAt: string | null;
}

export type IamSeatAllocationMethod = 'manual' | 'department_auto' | 'department_login';
export type IamSeatAllocationType = 'auto' | 'login';

export interface IamEnterpriseSeat {
  readonly id: string;
  readonly orderId: string;
  readonly applicationId: string;
  readonly userId: string;
  readonly displayName: string;
  readonly oneIdId: string | null;
  readonly organizationId: string | null;
  readonly departmentId: string | null;
  readonly departmentName: string | null;
  readonly allocationMethod: IamSeatAllocationMethod;
  readonly policyId: string | null;
  readonly blacklisted: boolean;
  readonly seatStatus: 'active' | 'released';
  readonly assignedBy: string | null;
  readonly assignedAt: string | null;
  readonly releasedBy: string | null;
  readonly releasedAt: string | null;
  readonly version?: string;
}

export interface IamEnterpriseSeatPolicy {
  readonly id: string;
  readonly tenantId: string;
  readonly orderId: string;
  readonly applicationId: string;
  readonly organizationId: string;
  readonly departmentId: string;
  readonly departmentName: string;
  readonly allocationType: IamSeatAllocationType;
  readonly createdBy: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
  readonly version?: string;
}

export type IamEnterpriseSeatPolicyCreateCommand = Readonly<{
  departmentId: string;
  allocationType: IamSeatAllocationType;
}>;

export type IamEnterpriseSeatPolicyUpdateCommand = Readonly<{
  departmentId?: string;
  allocationType?: IamSeatAllocationType;
}>;

export interface IamEnterpriseSeatBlacklistEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly orderId: string;
  readonly applicationId: string;
  readonly userId: string;
  readonly displayName: string;
  readonly oneIdId: string | null;
  readonly departmentName: string | null;
  readonly reason: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string | null;
}

export interface IamEnterpriseSeatBlacklistCreateCommand {
  readonly userId: string;
  readonly reason?: string;
}

export interface IamEnterpriseSeatBatchReleaseCommand {
  readonly items: readonly { readonly seatId: string }[];
  readonly reason?: string;
}

export interface IamEnterpriseSeatBatchReleaseResult {
  readonly items: readonly { readonly seatId: string; readonly success: boolean }[];
  readonly allOrNothing: true;
}

export interface IamEnterpriseSeatExportCommand {
  readonly status?: 'active' | 'released';
  readonly keyword?: string;
}

export interface IamEnterpriseSeatExportResult {
  readonly fileName: string;
  readonly csv: string;
}

export interface IamEnterpriseOrderUpdateCommand {
  readonly seatName?: string;
  readonly seatCount?: number;
}

export interface IamOrganizationMember {
  readonly userId: string;
  readonly membershipId: string;
  readonly organizationId: string;
  readonly displayName: string;
  readonly username: string;
  readonly email: string | null;
  readonly phone: string | null;
}

export interface IamPageResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export const STANDARD_IAM_ROLE_CODES: ReadonlySet<string> = new Set([
  'app_user',
  'org_admin',
  'org_assistant',
  'org_auditor',
  'org_finance',
  'org_operations',
  'platform_system_admin',
  'platform_super_admin',
]);

export interface IamAuditEvent {
  readonly id: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly actorUserId: string | null;
  readonly environment: string | null;
  readonly createdAt: string | null;
}

export interface IamUserCreateCommand {
  readonly username: string;
  readonly displayName: string;
  readonly email?: string;
  readonly phone?: string;
  readonly initialPassword?: string;
}

export interface IamUserUpdateCommand {
  readonly username?: string;
  readonly displayName?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly status?: IamUserStatus;
  readonly initialPassword?: string;
}

export interface IamRoleCreateCommand {
  readonly code: string;
  readonly name: string;
}

export interface IamRoleUpdateCommand {
  readonly code?: string;
  readonly name?: string;
  readonly status?: 'active' | 'disabled';
}

export interface EnterpriseAdminIamService {
  listUsers(query: IamListQuery): Promise<ConsoleListResult>;
  createUser(command: IamUserCreateCommand): Promise<IamUser>;
  updateUser(userId: string, command: IamUserUpdateCommand): Promise<IamUser>;
  deleteUser(userId: string): Promise<void>;
  listRoles(query: IamListQuery): Promise<IamPageResult<IamRole>>;
  retrieveRole(roleId: string): Promise<IamRole>;
  createRole(command: IamRoleCreateCommand): Promise<IamRole>;
  updateRole(roleId: string, command: IamRoleUpdateCommand): Promise<IamRole>;
  deleteRole(roleId: string): Promise<void>;
  listPermissions(query: IamListQuery): Promise<IamPageResult<IamPermission>>;
  listPermissionResources(query: IamListQuery): Promise<IamPageResult<IamPermissionResource>>;
  listRolePermissions(roleId: string, query: IamListQuery): Promise<IamPageResult<IamPermission>>;
  grantRolePermission(roleId: string, permissionId: string): Promise<void>;
  revokeRolePermission(roleId: string, permissionId: string): Promise<void>;
  listRoleBindings(roleId: string, query: IamListQuery): Promise<IamPageResult<IamRoleBinding>>;
  createRoleBinding(roleId: string, command: IamRoleBindingCreateCommand): Promise<IamRoleBinding>;
  updateRoleBinding(roleBindingId: string, command: IamRoleBindingUpdateCommand): Promise<IamRoleBinding>;
  deleteRoleBinding(roleBindingId: string): Promise<void>;
  listAuditEvents(query: IamListQuery): Promise<ConsoleListResult>;
  listEnterpriseOrders(tenantId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseOrder>>;
  listOrganizationMembers(query: IamListQuery, organizationId?: string): Promise<IamPageResult<IamOrganizationMember>>;
  listSeats(tenantId: string, orderId: string, query: IamListQuery, status?: 'active' | 'released'): Promise<IamPageResult<IamEnterpriseSeat>>;
  assignSeat(tenantId: string, orderId: string, userId: string, organizationId?: string): Promise<IamEnterpriseSeat>;
  releaseSeat(tenantId: string, orderId: string, seatId: string): Promise<void>;
  bulkReleaseSeats(tenantId: string, orderId: string, command: IamEnterpriseSeatBatchReleaseCommand): Promise<IamEnterpriseSeatBatchReleaseResult>;
  listSeatPolicies(tenantId: string, orderId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseSeatPolicy>>;
  createSeatPolicy(tenantId: string, orderId: string, command: IamEnterpriseSeatPolicyCreateCommand): Promise<IamEnterpriseSeatPolicy>;
  updateSeatPolicy(tenantId: string, orderId: string, policyId: string, command: IamEnterpriseSeatPolicyUpdateCommand): Promise<IamEnterpriseSeatPolicy>;
  deleteSeatPolicy(tenantId: string, orderId: string, policyId: string, disposition: 'release' | 'keep'): Promise<void>;
  listSeatBlacklist(tenantId: string, orderId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseSeatBlacklistEntry>>;
  addSeatBlacklistEntry(tenantId: string, orderId: string, command: IamEnterpriseSeatBlacklistCreateCommand): Promise<IamEnterpriseSeatBlacklistEntry>;
  removeSeatBlacklistEntry(tenantId: string, orderId: string, entryId: string): Promise<void>;
  exportSeats(tenantId: string, orderId: string, command: IamEnterpriseSeatExportCommand): Promise<IamEnterpriseSeatExportResult>;
  updateEnterpriseOrder(tenantId: string, orderId: string, command: IamEnterpriseOrderUpdateCommand): Promise<IamEnterpriseOrder>;
}

export interface IamListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly status?: ConsoleRecordStatus | 'all';
  readonly resource?: string;
  readonly roleId?: string;
  readonly assigned?: boolean;
}

export interface EnterpriseAdminIamApis {
  readonly users: Pick<SdkworkBackendClient['iam']['users'], 'list' | 'create' | 'update' | 'delete'>;
  readonly roles: Pick<SdkworkBackendClient['iam']['roles'], 'list' | 'retrieve' | 'create' | 'update' | 'delete'> & {
    readonly permissions: Pick<SdkworkBackendClient['iam']['roles']['permissions'], 'list' | 'create' | 'delete'>;
  };
  readonly permissions: Pick<SdkworkBackendClient['iam']['permissions'], 'list'> & {
    readonly resources: Pick<SdkworkBackendClient['iam']['permissions']['resources'], 'list'>;
  };
  readonly roleBindings: Pick<SdkworkBackendClient['iam']['roleBindings'], 'list' | 'create' | 'update' | 'delete'>;
  readonly auditEvents: Pick<SdkworkBackendClient['iam']['auditEvents'], 'list'>;
}

export class EnterpriseAdminIamValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_IAM_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminIamValidationError';
  }
}

export type EnterpriseAdminIamServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminIamServiceError extends Error {
  readonly code: EnterpriseAdminIamServiceErrorCode;

  constructor(code: EnterpriseAdminIamServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminIamServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toIamServiceError(reason: unknown): EnterpriseAdminIamValidationError | EnterpriseAdminIamServiceError {
  if (reason instanceof EnterpriseAdminIamValidationError) return reason;
  if (reason instanceof EnterpriseAdminIamServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminIamServiceError('AUTH_REQUIRED', '当前会话缺少有效访问令牌，请重新登录后重试。', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminIamServiceError('PERMISSION_DENIED', '当前账号没有执行此操作的权限。', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminIamServiceError('NOT_FOUND', '请求的记录不存在或已被移除。', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminIamServiceError('VALIDATION_FAILED', '请求参数无效，请检查填写内容后重试。', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminIamServiceError('CONFLICT', '数据状态已变化，请刷新后重试。', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminIamServiceError('NETWORK_FAILED', '无法连接 IAM 服务，请检查网络后重试。', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminIamServiceError('TIMEOUT', 'IAM 服务响应超时，请稍后重试。', reason);
  }
  return new EnterpriseAdminIamServiceError('SERVER_FAILED', 'IAM 服务暂时不可用，请稍后重试。', reason);
}

async function requestIam<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toIamServiceError(reason);
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminIamValidationError(`IAM 响应缺少有效字段：${field}`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function optionalBoolean(value: unknown): boolean {
  return value === true;
}

function localeMap(value: unknown): Readonly<Record<string, string>> {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

function userStatus(value: unknown): IamUserStatus {
  if (value === 'active' || value === 'banned' || value === 'disabled' || value === 'locked') return value;
  throw new EnterpriseAdminIamValidationError('IAM 用户状态不受支持。');
}

function consoleStatus(value: string): ConsoleRecordStatus {
  if (value === 'active' || value === 'disabled') return value === 'active' ? 'active' : 'inactive';
  if (value === 'banned') return 'error';
  if (value === 'locked') return 'expired';
  return 'unknown';
}

export function parseIamUser(value: unknown): IamUser {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 用户响应格式无效。');
  return {
    id: requiredText(value.id ?? value.userId, 'id'),
    username: requiredText(value.username, 'username'),
    displayName: requiredText(value.displayName, 'displayName'),
    status: userStatus(value.status),
    email: optionalText(value.email),
    phone: optionalText(value.phone),
    lastLoginAt: optionalText(value.lastLoginAt),
    createdAt: optionalText(value.createdAt),
  };
}

export function isStandardIamRole(role: Pick<IamRole, 'code' | 'standard'>): boolean {
  return role.standard || STANDARD_IAM_ROLE_CODES.has(role.code);
}

export function parseIamRole(value: unknown): IamRole {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 角色响应格式无效。');
  const code = requiredText(value.code, 'code');
  return {
    id: requiredText(value.id ?? value.roleId, 'id'),
    code,
    name: requiredText(value.name, 'name'),
    status: requiredText(value.status, 'status'),
    roleClass: optionalText(value.roleClass),
    standard: optionalBoolean(value.standard) || STANDARD_IAM_ROLE_CODES.has(code),
    labels: localeMap(value.labels),
    descriptions: localeMap(value.descriptions),
  };
}

export function parseIamPermission(value: unknown): IamPermission {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 权限响应格式无效。');
  if (value.assigned !== undefined && typeof value.assigned !== 'boolean') {
    throw new EnterpriseAdminIamValidationError('IAM 权限授权状态无效。');
  }
  return {
    id: requiredText(value.id ?? value.permissionId, 'id'),
    code: requiredText(value.code, 'code'),
    name: requiredText(value.name, 'name'),
    resource: requiredText(value.resource, 'resource'),
    action: requiredText(value.action, 'action'),
    ...(value.assigned !== undefined ? { assigned: value.assigned } : {}),
  };
}

export function parseIamPermissionResource(value: unknown): IamPermissionResource {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 权限资源响应格式无效。');
  const permissionCount = Number(requiredText(value.permissionCount, 'permissionCount'));
  if (!Number.isSafeInteger(permissionCount) || permissionCount < 0) {
    throw new EnterpriseAdminIamValidationError('IAM 权限资源数量无效。');
  }
  return {
    resource: requiredText(value.resource, 'resource'),
    permissionCount,
  };
}

export function parseIamRoleBinding(value: unknown): IamRoleBinding {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 角色成员响应格式无效。');
  const principalKind = value.principalKind;
  const scopeKind = value.scopeKind;
  const effect = value.effect;
  const dataScopeKind = value.dataScopeKind;
  const status = value.status;
  if (principalKind !== 'user' && principalKind !== 'organization_membership' && principalKind !== 'group' && principalKind !== 'service_account') {
    throw new EnterpriseAdminIamValidationError('IAM 角色成员主体类型不受支持。');
  }
  if (scopeKind !== 'tenant' && scopeKind !== 'organization' && scopeKind !== 'department') {
    throw new EnterpriseAdminIamValidationError('IAM 角色成员范围类型不受支持。');
  }
  if (effect !== 'allow' && effect !== 'deny') throw new EnterpriseAdminIamValidationError('IAM 角色成员授权效果不受支持。');
  if (dataScopeKind !== 'scope' && dataScopeKind !== 'self' && dataScopeKind !== 'department'
    && dataScopeKind !== 'department_and_children' && dataScopeKind !== 'organization' && dataScopeKind !== 'tenant') {
    throw new EnterpriseAdminIamValidationError('IAM 角色成员数据范围不受支持。');
  }
  if (status !== 'active' && status !== 'revoked') throw new EnterpriseAdminIamValidationError('IAM 角色成员状态不受支持。');
  return {
    id: requiredText(value.id ?? value.roleBindingId, 'id'),
    roleId: requiredText(value.roleId, 'roleId'),
    roleCode: requiredText(value.roleCode, 'roleCode'),
    principalKind,
    principalId: requiredText(value.principalId, 'principalId'),
    principalDisplayName: optionalText(value.principalDisplayName),
    principalUsername: optionalText(value.principalUsername),
    scopeKind,
    scopeId: requiredText(value.scopeId, 'scopeId'),
    effect,
    dataScopeKind,
    effectiveFrom: optionalText(value.effectiveFrom),
    effectiveTo: optionalText(value.effectiveTo),
    status,
  };
}

export function parseIamEnterpriseOrder(value: unknown): IamEnterpriseOrder {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 企业授权订单响应格式无效。');
  const mode = value.authorizationMode;
  const status = value.orderStatus;
  const duration = value.durationMonths;
  if (mode !== 'all_members' && mode !== 'seat') throw new EnterpriseAdminIamValidationError('IAM 企业授权模式不受支持。');
  if (status !== 'pending_authorization' && status !== 'active' && status !== 'pending_termination' && status !== 'terminated' && status !== 'cancelled') {
    throw new EnterpriseAdminIamValidationError('IAM 企业授权状态不受支持。');
  }
  if (duration !== 3 && duration !== 6 && duration !== 12) throw new EnterpriseAdminIamValidationError('IAM 企业授权期限不受支持。');
  const managementScope = value.managementScope;
  if (managementScope !== 'tenant' && managementScope !== 'organization' && managementScope !== 'department' && managementScope !== 'department_and_children' && managementScope !== 'self') {
    throw new EnterpriseAdminIamValidationError('IAM 企业席位管理范围不受支持。');
  }
  if (value.activeSeatCount !== undefined && (typeof value.activeSeatCount !== 'number' || !Number.isSafeInteger(value.activeSeatCount) || value.activeSeatCount < 0)) {
    throw new EnterpriseAdminIamValidationError('IAM 企业已分配席位数无效。');
  }
  if (value.seatCount !== undefined && value.seatCount !== null && (typeof value.seatCount !== 'number' || !Number.isSafeInteger(value.seatCount) || value.seatCount < 0)) {
    throw new EnterpriseAdminIamValidationError('IAM 企业席位数无效。');
  }
  if (mode === 'seat' && (typeof value.seatCount !== 'number' || value.seatCount < 1)) {
    throw new EnterpriseAdminIamValidationError('IAM 按席位授权订单缺少有效席位数。');
  }
  return {
    id: requiredText(value.id, 'id'),
    orderNo: requiredText(value.orderNo, 'orderNo'),
    applicationId: requiredText(value.applicationId, 'applicationId'),
    enterpriseTenantId: requiredText(value.enterpriseTenantId, 'enterpriseTenantId'),
    enterpriseOrganizationId: optionalText(value.enterpriseOrganizationId) ?? '0',
    enterpriseName: optionalText(value.enterpriseName),
    authorizationMode: mode,
    seatName: optionalText(value.seatName),
    managementScope,
    seatCount: typeof value.seatCount === 'number' ? value.seatCount : null,
    activeSeatCount: typeof value.activeSeatCount === 'number' ? value.activeSeatCount : 0,
    durationMonths: duration,
    orderStatus: status,
    expiresAt: optionalText(value.expiresAt),
  };
}

export function parseIamEnterpriseSeat(value: unknown): IamEnterpriseSeat {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 企业席位响应格式无效。');
  if (value.seatStatus !== 'active' && value.seatStatus !== 'released') throw new EnterpriseAdminIamValidationError('IAM 企业席位状态不受支持。');
  const allocationMethod = value.allocationMethod;
  if (allocationMethod !== 'manual' && allocationMethod !== 'department_auto' && allocationMethod !== 'department_login') {
    throw new EnterpriseAdminIamValidationError('IAM 企业席位分配方式不受支持。');
  }
  return {
    id: requiredText(value.id, 'id'),
    orderId: requiredText(value.orderId, 'orderId'),
    applicationId: requiredText(value.applicationId, 'applicationId'),
    userId: requiredText(value.userId, 'userId'),
    displayName: optionalText(value.displayName) ?? requiredText(value.userId, 'userId'),
    oneIdId: optionalText(value.oneIdId),
    organizationId: optionalText(value.organizationId),
    departmentId: optionalText(value.departmentId),
    departmentName: optionalText(value.departmentName),
    allocationMethod,
    policyId: optionalText(value.policyId),
    blacklisted: value.blacklisted === true,
    seatStatus: value.seatStatus,
    assignedBy: optionalText(value.assignedBy),
    assignedAt: optionalText(value.assignedAt),
    releasedBy: optionalText(value.releasedBy),
    releasedAt: optionalText(value.releasedAt),
    ...(typeof value.version === 'string' && /^[0-9]+$/.test(value.version) ? { version: value.version } : {}),
  };
}

export function parseIamEnterpriseSeatPolicy(value: unknown): IamEnterpriseSeatPolicy {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 部门席位策略响应格式无效。');
  if (value.allocationType !== 'auto' && value.allocationType !== 'login') {
    throw new EnterpriseAdminIamValidationError('IAM 部门席位策略分配方式不受支持。');
  }
  return {
    id: requiredText(value.id, 'id'),
    tenantId: requiredText(value.tenantId, 'tenantId'),
    orderId: requiredText(value.orderId, 'orderId'),
    applicationId: requiredText(value.applicationId, 'applicationId'),
    organizationId: requiredText(value.organizationId, 'organizationId'),
    departmentId: requiredText(value.departmentId, 'departmentId'),
    departmentName: requiredText(value.departmentName, 'departmentName'),
    allocationType: value.allocationType,
    createdBy: optionalText(value.createdBy),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
    ...(typeof value.version === 'string' && /^[0-9]+$/.test(value.version) ? { version: value.version } : {}),
  };
}

export function parseIamEnterpriseSeatBlacklistEntry(value: unknown): IamEnterpriseSeatBlacklistEntry {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 席位黑名单响应格式无效。');
  return {
    id: requiredText(value.id, 'id'),
    tenantId: requiredText(value.tenantId, 'tenantId'),
    orderId: requiredText(value.orderId, 'orderId'),
    applicationId: requiredText(value.applicationId, 'applicationId'),
    userId: requiredText(value.userId, 'userId'),
    displayName: requiredText(value.displayName, 'displayName'),
    oneIdId: optionalText(value.oneIdId),
    departmentName: optionalText(value.departmentName),
    reason: optionalText(value.reason),
    createdBy: optionalText(value.createdBy),
    createdAt: optionalText(value.createdAt),
  };
}

export function parseIamOrganizationMember(value: unknown): IamOrganizationMember {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 组织成员响应格式无效。');
  return {
    userId: requiredText(value.userId, 'userId'),
    membershipId: requiredText(value.membershipId, 'membershipId'),
    organizationId: requiredText(value.organizationId, 'organizationId'),
    displayName: requiredText(value.displayName, 'displayName'),
    username: requiredText(value.username, 'username'),
    email: optionalText(value.email),
    phone: optionalText(value.phone),
  };
}

export function parseIamAuditEvent(value: unknown): IamAuditEvent {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('IAM 审计事件响应格式无效。');
  return {
    id: requiredText(value.id ?? value.auditEventId, 'id'),
    action: requiredText(value.action, 'action'),
    resourceType: requiredText(value.resourceType, 'resourceType'),
    resourceId: optionalText(value.resourceId),
    actorUserId: optionalText(value.actorUserId),
    environment: optionalText(value.environment),
    createdAt: optionalText(value.createdAt),
  };
}

export function toIamUserRecord(user: IamUser): ConsoleRecord {
  return {
    id: user.id,
    title: user.displayName,
    subtitle: user.username,
    status: consoleStatus(user.status),
    category: 'iam-users',
    owner: 'iam-users',
    meta: [user.email ?? '', user.phone ?? '', user.lastLoginAt ?? ''],
    updatedAt: user.lastLoginAt ?? user.createdAt ?? '',
  };
}

export function toIamRoleRecord(role: IamRole, locale: IamLocale = 'zh-CN'): ConsoleRecord {
  const localized = role.descriptions[locale]
    ?? role.descriptions[locale === 'zh-CN' ? 'zh' : 'en']
    ?? Object.values(role.descriptions)[0]
    ?? role.name;
  return {
    id: role.id,
    title: role.name,
    subtitle: role.code,
    status: consoleStatus(role.status),
    category: role.standard ? 'system' : role.roleClass ?? 'custom-role',
    owner: 'enterprise-roles',
    meta: [Object.keys(role.labels).length > 0 ? Object.values(role.labels).join(locale === 'zh-CN' ? '、' : ', ') : 'iam-role', localized],
    updatedAt: '',
  };
}

export function toIamAuditRecord(event: IamAuditEvent): ConsoleRecord {
  return {
    id: event.id,
    title: event.action,
    subtitle: event.resourceType,
    status: 'unknown',
    category: event.resourceType,
    owner: event.actorUserId ?? 'system-actor',
    meta: [event.resourceId ?? '', event.environment ?? ''],
    updatedAt: event.createdAt ?? '',
  };
}

function pageNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.floor(value);
}

function pageSize(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(200, Math.floor(value));
}

function totalItems(value: string | undefined): number {
  if (value === undefined) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function toTypedListResult<T>(
  page: { readonly items: readonly unknown[] },
  pageInfo: PageInfo,
  query: IamListQuery,
  parse: (value: unknown) => T,
): IamPageResult<T> {
  return {
    items: page.items.map(parse),
    total: totalItems(pageInfo.totalItems),
    page: pageInfo.mode === 'offset' ? pageNumber(pageInfo.page, query.page) : query.page,
    pageSize: pageSize(pageInfo.pageSize, query.pageSize),
  };
}

function toListResult<T>(
  page: SdkWorkPageData,
  pageInfo: PageInfo,
  query: IamListQuery,
  parse: (value: unknown) => T,
  project: (value: T) => ConsoleRecord,
): ConsoleListResult {
  return { ...toTypedListResult(page, pageInfo, query, parse), items: page.items.map((item) => project(parse(item))) };
}

function toListParams(query: IamListQuery): { readonly page: number; readonly pageSize: number; readonly q?: string; readonly resource?: string; readonly roleId?: string; readonly assigned?: boolean } {
  const keyword = query.keyword?.trim();
  const resource = query.resource?.trim();
  const roleId = query.roleId?.trim();
  return {
    page: query.page,
    pageSize: query.pageSize,
    ...(keyword ? { q: keyword } : {}),
    ...(resource ? { resource } : {}),
    ...(roleId ? { roleId } : {}),
    ...(query.assigned !== undefined ? { assigned: query.assigned } : {}),
  };
}

function toIamStatus(status: ConsoleRecordStatus | 'all' | undefined): string | undefined {
  if (status === undefined || status === 'all') return undefined;
  if (status === 'active') return 'active';
  if (status === 'inactive') return 'disabled';
  if (status === 'error') return 'banned';
  if (status === 'expired') return 'locked';
  return undefined;
}

function trimCommandText(value: string | undefined, field: string, required = false): string | undefined {
  if (value === undefined) {
    if (required) throw new EnterpriseAdminIamValidationError(`请填写${field}。`);
    return undefined;
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`请填写${field}。`);
  return trimmed.length > 0 ? trimmed : undefined;
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`请填写${field}。`);
  return trimmed;
}

function userCreateCommand(command: IamUserCreateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {
    username: trimCommandText(command.username, '用户名', true),
    displayName: trimCommandText(command.displayName, '姓名', true),
  };
  const email = trimCommandText(command.email, '邮箱');
  const phone = trimCommandText(command.phone, '手机号');
  const initialPassword = command.initialPassword;
  if (email !== undefined) result.email = email;
  if (phone !== undefined) result.phone = phone;
  if (initialPassword !== undefined) {
    if (initialPassword.length < 8 || initialPassword.length > 64) {
      throw new EnterpriseAdminIamValidationError('初始密码长度必须为 8–64 个字符。');
    }
    result.initialPassword = initialPassword;
  }
  return result;
}

function userUpdateCommand(command: IamUserUpdateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  const username = trimCommandText(command.username, '用户名');
  const displayName = trimCommandText(command.displayName, '姓名');
  const email = trimCommandText(command.email, '邮箱');
  const phone = trimCommandText(command.phone, '手机号');
  if (username !== undefined) result.username = username;
  if (displayName !== undefined) result.displayName = displayName;
  if (email !== undefined) result.email = email;
  if (phone !== undefined) result.phone = phone;
  if (command.status !== undefined) result.status = command.status;
  if (command.initialPassword !== undefined) {
    if (command.initialPassword.length < 8 || command.initialPassword.length > 64) {
      throw new EnterpriseAdminIamValidationError('初始密码长度必须为 8–64 个字符。');
    }
    result.initialPassword = command.initialPassword;
  }
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('没有可保存的 IAM 用户字段。');
  return result;
}

function roleCreateCommand(command: IamRoleCreateCommand): AppbaseOperationCommand {
  return {
    code: trimCommandText(command.code, '角色编码', true),
    name: trimCommandText(command.name, '角色名称', true),
  };
}

function roleUpdateCommand(command: IamRoleUpdateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  const code = trimCommandText(command.code, '角色编码');
  const name = trimCommandText(command.name, '角色名称');
  if (code !== undefined) result.code = code;
  if (name !== undefined) result.name = name;
  if (command.status !== undefined) result.status = command.status;
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('没有可保存的 IAM 角色字段。');
  return result;
}

function roleBindingCommand(command: IamRoleBindingCreateCommand | IamRoleBindingUpdateCommand, creating: boolean): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  if (command.principalKind !== undefined) {
    if (!['user', 'organization_membership', 'group', 'service_account'].includes(command.principalKind)) {
      throw new EnterpriseAdminIamValidationError('角色成员主体类型无效。');
    }
    result.principalKind = command.principalKind;
  }
  for (const field of ['principalId', 'scopeId'] as const) {
    const value = command[field];
    if (value !== undefined) result[field] = requiredCommandText(value, field === 'principalId' ? '成员标识' : '范围标识');
  }
  if (command.scopeKind !== undefined) {
    if (!['tenant', 'organization', 'department'].includes(command.scopeKind)) {
      throw new EnterpriseAdminIamValidationError('角色成员范围类型无效。');
    }
    result.scopeKind = command.scopeKind;
  }
  if (command.effect !== undefined) {
    if (command.effect !== 'allow' && command.effect !== 'deny') throw new EnterpriseAdminIamValidationError('角色成员授权效果无效。');
    result.effect = command.effect;
  }
  if (command.dataScopeKind !== undefined) {
    if (!['scope', 'self', 'department', 'department_and_children', 'organization', 'tenant'].includes(command.dataScopeKind)) {
      throw new EnterpriseAdminIamValidationError('角色成员数据范围无效。');
    }
    result.dataScopeKind = command.dataScopeKind;
  }
  for (const field of ['effectiveFrom', 'effectiveTo'] as const) {
    const value = command[field];
    if (value !== undefined) {
      if (value === null) result[field] = null;
      else {
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) throw new EnterpriseAdminIamValidationError('角色成员有效期无效。');
        result[field] = date.toISOString();
      }
    }
  }
  const from = typeof result.effectiveFrom === 'string' ? result.effectiveFrom : null;
  const to = typeof result.effectiveTo === 'string' ? result.effectiveTo : null;
  if (from !== null && to !== null && to < from) throw new EnterpriseAdminIamValidationError('结束时间不能早于开始时间。');
  if (creating) {
    if (typeof result.principalKind !== 'string' || typeof result.principalId !== 'string'
      || typeof result.scopeKind !== 'string' || typeof result.scopeId !== 'string') {
      throw new EnterpriseAdminIamValidationError('请选择成员并填写授权范围。');
    }
    if (result.scopeKind === 'tenant') result.scopeId = '0';
    result.effect ??= 'allow';
    result.dataScopeKind ??= 'scope';
  }
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('没有可保存的角色成员字段。');
  return result;
}

export type EnterpriseAdminIamServiceApis = EnterpriseAdminIamApis & {
  readonly organizationMemberships: Pick<SdkworkBackendClient['iam']['organizationMemberships'], 'list'>;
  readonly enterpriseGrants: Pick<SdkworkBackendClient['iam']['enterpriseGrants'], 'list'>;
  readonly enterpriseOrders: Pick<SdkworkBackendClient['iam']['enterpriseOrders'], 'update'>;
  readonly enterpriseSeats: Pick<SdkworkBackendClient['iam']['enterpriseSeats'], 'list' | 'create' | 'delete' | 'bulkRelease' | 'export'>;
  readonly enterpriseSeatPolicies: Pick<SdkworkBackendClient['iam']['enterpriseSeatPolicies'], 'list' | 'create' | 'retrieve' | 'update' | 'delete'>;
  readonly enterpriseSeatBlacklist: Pick<SdkworkBackendClient['iam']['enterpriseSeatBlacklist'], 'list' | 'create' | 'delete'>;
};

export interface CreateEnterpriseAdminIamServiceOptions {
  readonly organizationId?: string;
}

export function createEnterpriseAdminIamService(
  apis: EnterpriseAdminIamServiceApis,
  options: CreateEnterpriseAdminIamServiceOptions = {},
): EnterpriseAdminIamService {
  return {
    async listUsers(query) {
      return requestIam(async () => {
        const status = toIamStatus(query.status);
        const page = await apis.users.list({
          ...toListParams(query),
          ...(status !== undefined ? { status } : {}),
        });
        return toListResult(page, page.pageInfo, query, parseIamUser, toIamUserRecord);
      });
    },
    async createUser(command) {
      return requestIam(async () => parseIamUser(await apis.users.create(userCreateCommand(command))));
    },
    async updateUser(userId, command) {
      return requestIam(async () => parseIamUser(await apis.users.update(userId, userUpdateCommand(command))));
    },
    async deleteUser(userId) {
      await requestIam(async () => apis.users.delete(userId));
    },
    async listRoles(query) {
      return requestIam(async () => {
        const page = await apis.roles.list(toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamRole);
      });
    },
    async retrieveRole(roleId) {
      return requestIam(async () => parseIamRole(await apis.roles.retrieve(roleId)));
    },
    async createRole(command) {
      return requestIam(async () => parseIamRole(await apis.roles.create(roleCreateCommand(command))));
    },
    async updateRole(roleId, command) {
      return requestIam(async () => {
        const body = roleUpdateCommand(command);
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('系统预置角色为只读角色，不能修改。');
        }
        return parseIamRole(await apis.roles.update(roleId, body));
      });
    },
    async deleteRole(roleId) {
      await requestIam(async () => {
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('系统预置角色不能删除。');
        }
        await apis.roles.delete(roleId);
      });
    },
    async listPermissions(query) {
      return requestIam(async () => {
        const page = await apis.permissions.list(toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamPermission);
      });
    },
    async listPermissionResources(query) {
      return requestIam(async () => {
        const page = await apis.permissions.resources.list(toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamPermissionResource);
      });
    },
    async listRolePermissions(roleId, query) {
      return requestIam(async () => {
        const page = await apis.roles.permissions.list(roleId, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamPermission);
      });
    },
    async grantRolePermission(roleId, permissionId) {
      await requestIam(async () => {
        const id = requiredCommandText(permissionId, '权限标识');
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('系统预置角色的权限不能修改。');
        }
        await apis.roles.permissions.create(roleId, { permissionId: id });
      });
    },
    async revokeRolePermission(roleId, permissionId) {
      await requestIam(async () => {
        const id = requiredCommandText(permissionId, '权限标识');
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('系统预置角色的权限不能修改。');
        }
        await apis.roles.permissions.delete(roleId, id);
      });
    },
    async listRoleBindings(roleId, query) {
      return requestIam(async () => {
        const role = requiredCommandText(roleId, '角色标识');
        const page = await apis.roleBindings.list({ ...toListParams(query), roleId: role });
        return toTypedListResult(page, page.pageInfo, query, parseIamRoleBinding);
      });
    },
    async createRoleBinding(roleId, command) {
      return requestIam(async () => {
        const role = requiredCommandText(roleId, '角色标识');
        return parseIamRoleBinding(await apis.roleBindings.create({ roleId: role, ...roleBindingCommand(command, true) }));
      });
    },
    async updateRoleBinding(roleBindingId, command) {
      return requestIam(async () => {
        const id = requiredCommandText(roleBindingId, '角色成员标识');
        return parseIamRoleBinding(await apis.roleBindings.update(id, roleBindingCommand(command, false)));
      });
    },
    async deleteRoleBinding(roleBindingId) {
      await requestIam(async () => {
        const id = requiredCommandText(roleBindingId, '角色成员标识');
        await apis.roleBindings.delete(id);
      });
    },
    async listAuditEvents(query) {
      return requestIam(async () => {
        const page = await apis.auditEvents.list(toListParams(query));
        return toListResult(page, page.pageInfo, query, parseIamAuditEvent, toIamAuditRecord);
      });
    },
    async listEnterpriseOrders(tenantId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const page = await apis.enterpriseGrants.list(tenant, { ...toListParams(query), authorizationMode: 'seat' });
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseOrder);
      });
    },
    async listOrganizationMembers(query, organizationId) {
      return requestIam(async () => {
        const selectedOrganizationId = options.organizationId?.trim();
        const requestedOrganizationId = trimCommandText(organizationId, '组织标识');
        if (selectedOrganizationId === undefined || selectedOrganizationId.length === 0 || selectedOrganizationId === '0') {
          throw new EnterpriseAdminIamValidationError('当前会话没有有效的组织上下文，请重新选择组织登录。');
        }
        if (requestedOrganizationId !== undefined && requestedOrganizationId !== selectedOrganizationId) {
          throw new EnterpriseAdminIamValidationError('不能访问当前登录组织之外的组织成员。');
        }
        const page = await apis.organizationMemberships.list({
          ...toListParams(query),
          organizationId: selectedOrganizationId,
        });
        return toTypedListResult(page, page.pageInfo, query, parseIamOrganizationMember);
      });
    },
    async listSeats(tenantId, orderId, query, status) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const page = await apis.enterpriseSeats.list(tenant, order, { ...toListParams(query), ...(status !== undefined ? { status } : {}) });
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeat);
      });
    },
    async assignSeat(tenantId, orderId, userId, organizationId) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const user = requiredCommandText(userId, '成员标识');
        const organization = trimCommandText(organizationId, '部门标识');
        return parseIamEnterpriseSeat(await apis.enterpriseSeats.create(tenant, order, {
          userId: user,
          ...(organization !== undefined ? { organizationId: organization } : {}),
        }));
      });
    },
    async releaseSeat(tenantId, orderId, seatId) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const seat = requiredCommandText(seatId, '席位标识');
        await apis.enterpriseSeats.delete(tenant, order, seat);
      });
    },
    async bulkReleaseSeats(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        if (command.items.length === 0 || command.items.length > 200) {
          throw new EnterpriseAdminIamValidationError('批量回收必须选择 1–200 个席位。');
        }
        const items = command.items.map((item) => ({ seatId: requiredCommandText(item.seatId, '席位标识') }));
        if (new Set(items.map((item) => item.seatId)).size !== items.length) {
          throw new EnterpriseAdminIamValidationError('批量回收的席位不能重复。');
        }
        const reason = trimCommandText(command.reason, '回收原因');
        const result = await apis.enterpriseSeats.bulkRelease(tenant, order, {
          items,
          ...(reason !== undefined ? { reason } : {}),
        });
        if (!Array.isArray(result.items) || result.allOrNothing !== true) {
          throw new EnterpriseAdminIamValidationError('IAM 批量回收响应格式无效。');
        }
        return {
          allOrNothing: true,
          items: result.items.map((item: unknown) => {
            if (!isObject(item) || typeof item.success !== 'boolean') throw new EnterpriseAdminIamValidationError('IAM 批量回收结果格式无效。');
            return { seatId: requiredText(item.seatId, 'seatId'), success: item.success };
          }),
        };
      });
    },
    async listSeatPolicies(tenantId, orderId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const page = await apis.enterpriseSeatPolicies.list(tenant, order, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeatPolicy);
      });
    },
    async createSeatPolicy(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        if (command.allocationType !== 'auto' && command.allocationType !== 'login') {
          throw new EnterpriseAdminIamValidationError('部门席位策略分配方式无效。');
        }
        return parseIamEnterpriseSeatPolicy(await apis.enterpriseSeatPolicies.create(tenant, order, {
          departmentId: requiredCommandText(command.departmentId, '部门标识'),
          allocationType: command.allocationType,
        }));
      });
    },
    async updateSeatPolicy(tenantId, orderId, policyId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const policy = requiredCommandText(policyId, '策略标识');
        if (command.allocationType !== undefined && command.allocationType !== 'auto' && command.allocationType !== 'login') {
          throw new EnterpriseAdminIamValidationError('部门席位策略分配方式无效。');
        }
        const body: { departmentId?: string; allocationType?: 'auto' | 'login' } = {};
        if (command.departmentId !== undefined) body.departmentId = requiredCommandText(command.departmentId, '部门标识');
        if (command.allocationType !== undefined) body.allocationType = command.allocationType;
        if (Object.keys(body).length === 0) throw new EnterpriseAdminIamValidationError('没有可保存的部门席位策略字段。');
        return parseIamEnterpriseSeatPolicy(await apis.enterpriseSeatPolicies.update(tenant, order, policy, body));
      });
    },
    async deleteSeatPolicy(tenantId, orderId, policyId, disposition) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const policy = requiredCommandText(policyId, '策略标识');
        if (disposition !== 'release' && disposition !== 'keep') throw new EnterpriseAdminIamValidationError('部门席位策略删除方式无效。');
        await apis.enterpriseSeatPolicies.delete(tenant, order, policy, { disposition });
      });
    },
    async listSeatBlacklist(tenantId, orderId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const page = await apis.enterpriseSeatBlacklist.list(tenant, order, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeatBlacklistEntry);
      });
    },
    async addSeatBlacklistEntry(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const reason = trimCommandText(command.reason, '黑名单原因');
        if (reason !== undefined && reason.length > 500) throw new EnterpriseAdminIamValidationError('黑名单原因不能超过 500 个字符。');
        return parseIamEnterpriseSeatBlacklistEntry(await apis.enterpriseSeatBlacklist.create(tenant, order, {
          userId: requiredCommandText(command.userId, '成员标识'),
          ...(reason !== undefined ? { reason } : {}),
        }));
      });
    },
    async removeSeatBlacklistEntry(tenantId, orderId, entryId) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        const entry = requiredCommandText(entryId, '黑名单标识');
        await apis.enterpriseSeatBlacklist.delete(tenant, order, entry);
      });
    },
    async exportSeats(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        if (command.status !== undefined && command.status !== 'active' && command.status !== 'released') {
          throw new EnterpriseAdminIamValidationError('席位导出状态无效。');
        }
        const keyword = trimCommandText(command.keyword, '搜索关键词');
        const result = await apis.enterpriseSeats.export(tenant, order, {
          ...(command.status !== undefined ? { status: command.status } : {}),
          ...(keyword !== undefined ? { q: keyword } : {}),
        });
        return { fileName: requiredText(result.fileName, 'fileName'), csv: requiredText(result.csv, 'csv') };
      });
    },
    async updateEnterpriseOrder(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, '企业租户标识');
        const order = requiredCommandText(orderId, '授权订单标识');
        if (command.seatCount !== undefined && (!Number.isSafeInteger(command.seatCount) || command.seatCount < 1 || command.seatCount > 1_000_000)) {
          throw new EnterpriseAdminIamValidationError('席位数必须为 1–1,000,000 之间的正整数。');
        }
        const body: { seatName?: string; seatCount?: number } = {};
        if (command.seatName !== undefined) {
          const seatName = requiredCommandText(command.seatName, '席位名称');
          if (seatName.length > 100) throw new EnterpriseAdminIamValidationError('席位名称不能超过 100 个字符。');
          body.seatName = seatName;
        }
        if (command.seatCount !== undefined) body.seatCount = command.seatCount;
        if (Object.keys(body).length === 0) throw new EnterpriseAdminIamValidationError('没有可保存的席位配置字段。');
        return parseIamEnterpriseOrder(await apis.enterpriseOrders.update(tenant, order, body));
      });
    },
  };
}

/**
 * Shared normalization boundary for IAM backend-admin feature packages.
 * Commerce pages reuse the same typed error mapping instead of forking it.
 */
export {
  toIamServiceError as normalizeEnterpriseAdminIamError,
  requestIam as requestEnterpriseAdminIam,
};

export function toIamCollectionQuery(query: ConsoleListQuery): IamListQuery {
  if (query.collectionId !== 'accounts' && query.collectionId !== 'roles' && query.collectionId !== 'admin-logs') {
    throw new EnterpriseAdminIamValidationError('该集合不属于 IAM backend-admin 服务。');
  }
  return {
    page: query.page,
    pageSize: query.pageSize,
    keyword: query.keyword,
    status: query.collectionId === 'accounts' ? query.status : 'all',
  };
}
