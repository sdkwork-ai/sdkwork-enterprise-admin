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
  /** Owning organization id; `'0'` denotes a tenant-level role. */
  readonly organizationId: string;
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

export type IamRoleMenuPolicyTargetKind = 'default' | 'group' | 'page';
export type IamRoleMenuPolicyVisibility = 'locked' | 'hidden';

export interface IamRoleMenuPolicyEntry {
  readonly targetKind: IamRoleMenuPolicyTargetKind;
  readonly targetId: string;
  readonly visibility: IamRoleMenuPolicyVisibility;
}

export interface IamRoleMenuPolicy {
  readonly roleId: string;
  readonly entries: readonly IamRoleMenuPolicyEntry[];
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
  /** Publisher tenant that owns the application ('' on legacy payloads). */
  readonly tenantId: string;
  readonly applicationId: string;
  readonly enterpriseTenantId: string;
  readonly enterpriseOrganizationId: string;
  readonly enterpriseName: string | null;
  readonly authorizationMode: 'all_members' | 'seat';
  readonly seatName: string | null;
  /**
   * Server-resolved seat management scope. Only the enterprise (grantee) plane
   * fills it; the publisher-plane order list omits it, so it is nullable.
   */
  readonly managementScope: 'tenant' | 'organization' | 'department' | 'department_and_children' | 'self' | null;
  readonly seatCount: number | null;
  readonly activeSeatCount: number;
  /** In-scope active seats; only the grants list fills it for non-tenant scopes. */
  readonly scopedActiveSeatCount?: number | null;
  readonly durationMonths: 3 | 6 | 12;
  readonly orderStatus: 'pending_authorization' | 'active' | 'pending_termination' | 'terminated' | 'cancelled';
  readonly expiresAt: string | null;
  /** Recorded only when a pending order was cancelled with a reason. */
  readonly cancellationReason: string | null;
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

export interface IamEnterpriseOrderSubscribeCommand {
  readonly publisherTenantId: string;
  readonly applicationId: string;
  readonly seatName?: string;
  readonly seatCount: number;
  readonly durationMonths: 3 | 6 | 12;
}

export interface IamEnterpriseApplicationOption {
  readonly publisherTenantId: string;
  readonly applicationId: string;
  readonly displayName: string;
}

export type IamEnterpriseOrderEventActorKind = 'publisher' | 'enterprise_admin' | 'system';

/**
 * One append-only enterprise-order lifecycle event (seat assigned/released,
 * policy or blocklist changes, capacity resized, exports and more), read from
 * `iam.enterpriseOrders.events.list`. The payload is preserved as plain data;
 * unknown event types stay visible as their raw type instead of being hidden.
 */
export interface IamEnterpriseOrderEvent {
  readonly id: string;
  readonly orderId: string;
  readonly eventType: string;
  readonly actorKind: IamEnterpriseOrderEventActorKind;
  readonly actorId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly createdAt: string | null;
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

export interface IamRolePrincipalCandidate {
  readonly id: string;
  readonly kind: IamRoleBindingPrincipalKind;
  readonly displayName: string;
  readonly subtitle: string;
  readonly organizationId: string | null;
}

export interface IamPageResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export const STANDARD_IAM_ROLE_CODES: ReadonlySet<string> = new Set([
  'app_creator',
  'app_guest',
  'app_user',
  'org_admin',
  'org_ai_operator',
  'org_assistant',
  'org_auditor',
  'org_commerce_operator',
  'org_content_creator',
  'org_customer_service',
  'org_data_analyst',
  'org_finance',
  'org_live_host',
  'org_marketing_operator',
  'org_merchant_admin',
  'org_moderator',
  'org_operations',
  'org_seat_admin',
  'org_team_seat_admin',
  'platform_ai_operator',
  'platform_auditor',
  'platform_commerce_operator',
  'platform_content_operator',
  'platform_data_analyst',
  'platform_developer',
  'platform_finance',
  'platform_media_operator',
  'platform_moderator',
  'platform_ops',
  'platform_security_admin',
  'platform_support',
  'platform_super_admin',
  'platform_system_admin',
  'open_platform_developer',
]);

/**
 * The standard seat-administrator role. Its member bindings carry a department
 * management scope (whole enterprise / member's department and children / specific
 * departments) that the IAM backend resolves into the seat management
 * scope; the roles workspace renders that scope as the preset radio group
 * in the member drawer instead of the generic scope/data-scope selects.
 */
export const ORG_SEAT_ADMIN_ROLE_CODE = 'org_seat_admin';

export interface IamAuditEvent {
  readonly id: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly environment: string | null;
  readonly createdAt: string | null;
}

/**
 * One IAM audit event read from `iam.auditEvents.retrieve`.
 *
 * The generated operation returns an untyped `Record<string, unknown>`; the known
 * columns are projected with the same parsers as the list projection, and the raw
 * event payload is preserved as plain data so the console can show exactly what the
 * owning module returned without inventing fields.
 */
export interface IamAuditEventDetail {
  readonly id: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly actorUserId: string | null;
  readonly actorName: string | null;
  readonly environment: string | null;
  readonly createdAt: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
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
  /** Canonical English role name (`iam_role.name`, `labels['en-US']`). */
  readonly nameEn: string;
  /** Chinese role name (`labels['zh-CN']`). */
  readonly nameZh: string;
}

export interface IamRoleUpdateCommand {
  readonly code?: string;
  readonly nameEn?: string;
  readonly nameZh?: string;
  readonly status?: 'active' | 'disabled';
}

export interface IamRoleTemplateItem {
  readonly roleCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly sortOrder: number;
  readonly permissionPatterns: readonly string[];
}

export interface IamRoleTemplate {
  readonly id: string;
  readonly code: string;
  readonly industryCode: string;
  readonly industryName: string;
  readonly industryNameEn: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly status: 'active' | 'disabled';
  readonly sortOrder: number;
  readonly builtIn: boolean;
  readonly items: readonly IamRoleTemplateItem[];
}

export interface IamRoleTemplateAppliedRole {
  readonly roleId: string;
  readonly roleCode: string;
  readonly name: string;
  readonly permissionPatterns: readonly string[];
}

export interface IamRoleTemplateApplyResult {
  readonly templateId: string;
  readonly templateCode: string;
  readonly organizationId: string;
  readonly created: readonly IamRoleTemplateAppliedRole[];
  readonly existing: readonly IamRoleTemplateAppliedRole[];
  readonly permissionGrants: number;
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
  listRoleTemplates(): Promise<readonly IamRoleTemplate[]>;
  applyRoleTemplate(templateId: string): Promise<IamRoleTemplateApplyResult>;
  listPermissions(query: IamListQuery): Promise<IamPageResult<IamPermission>>;
  listPermissionResources(query: IamListQuery): Promise<IamPageResult<IamPermissionResource>>;
  listRolePermissions(roleId: string, query: IamListQuery): Promise<IamPageResult<IamPermission>>;
  grantRolePermission(roleId: string, permissionId: string): Promise<void>;
  revokeRolePermission(roleId: string, permissionId: string): Promise<void>;
  retrieveRoleMenuPolicy(roleId: string): Promise<IamRoleMenuPolicy>;
  replaceRoleMenuPolicy(roleId: string, entries: readonly IamRoleMenuPolicyEntry[]): Promise<IamRoleMenuPolicy>;
  listRoleBindings(roleId: string, query: IamListQuery): Promise<IamPageResult<IamRoleBinding>>;
  createRoleBinding(roleId: string, command: IamRoleBindingCreateCommand): Promise<IamRoleBinding>;
  updateRoleBinding(roleBindingId: string, command: IamRoleBindingUpdateCommand): Promise<IamRoleBinding>;
  deleteRoleBinding(roleBindingId: string): Promise<void>;
  listAuditEvents(query: IamListQuery): Promise<ConsoleListResult>;
  retrieveAuditEvent(auditEventId: string): Promise<IamAuditEventDetail>;
  listEnterpriseOrders(tenantId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseOrder>>;
  listOrganizationMembers(query: IamListQuery, organizationId?: string): Promise<IamPageResult<IamOrganizationMember>>;
  listRolePrincipalCandidates(kind: IamRoleBindingPrincipalKind, query: IamListQuery): Promise<IamPageResult<IamRolePrincipalCandidate>>;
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
  subscribeEnterpriseOrder(tenantId: string, command: IamEnterpriseOrderSubscribeCommand): Promise<IamEnterpriseOrder>;
  listEnterpriseApplications(tenantId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseApplicationOption>>;
  listOrderEvents(tenantId: string, applicationId: string, orderId: string, query: IamListQuery): Promise<IamPageResult<IamEnterpriseOrderEvent>>;
}

export type IamRoleOrganizationScope = 'current-organization' | 'system';

export interface IamListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly status?: ConsoleRecordStatus | 'all';
  readonly resource?: string;
  readonly roleId?: string;
  readonly assigned?: boolean;
  /**
   * Roles-list organization scope. `current-organization` resolves the
   * caller's organization server-side from the verified credential and is
   * rejected for a tenant-level session. `system` lists the tenant-level
   * roles (`organization_id` 0) and is rejected for an organization-level
   * session (API_SPEC section 10.4). Omitted binds the verified login scope.
   */
  readonly organizationScope?: IamRoleOrganizationScope;
}

export interface EnterpriseAdminIamApis {
  readonly users: Pick<SdkworkBackendClient['iam']['users'], 'list' | 'create' | 'update' | 'delete'>;
  readonly roles: Pick<SdkworkBackendClient['iam']['roles'], 'list' | 'retrieve' | 'create' | 'update' | 'delete'> & {
    readonly permissions: Pick<SdkworkBackendClient['iam']['roles']['permissions'], 'list' | 'create' | 'delete'>;
    readonly menuPolicy: Pick<SdkworkBackendClient['iam']['roles']['menuPolicy'], 'retrieve' | 'update'>;
  };
  readonly roleTemplates: Pick<SdkworkBackendClient['iam']['roleTemplates'], 'list' | 'apply'>;
  readonly permissions: Pick<SdkworkBackendClient['iam']['permissions'], 'list'> & {
    readonly resources: Pick<SdkworkBackendClient['iam']['permissions']['resources'], 'list'>;
  };
  readonly roleBindings: Pick<SdkworkBackendClient['iam']['roleBindings'], 'list' | 'create' | 'update' | 'delete'>;
  readonly auditEvents: Pick<SdkworkBackendClient['iam']['auditEvents'], 'list' | 'retrieve'>;
}

/**
 * Typed IAM backend-admin failures.
 *
 * User-facing copy is resolved from the stable typed `code` by the console error
 * mapping (`consoleErrors.ts` in the shell); the `message` payload is an English
 * developer diagnostic and MUST NOT be rendered to users. Keeping these
 * diagnostics locale-neutral is required by `I18N_SPEC.md` §1/§8 and the shell
 * `i18nParity` gate.
 */
export class EnterpriseAdminIamValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_IAM_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminIamValidationError';
  }
}

export type EnterpriseAdminIamServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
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
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminIamServiceError('AUTH_REQUIRED', 'The session has no valid access token. Sign in again and retry.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
    || problemCode === 'organization_context_required'
    || problemCode === 'iam_organization_login_required'
    || problemCode === 'iam_membership_organization_scope_required'
  ) {
    return new EnterpriseAdminIamServiceError('ORGANIZATION_LOGIN_REQUIRED', 'This IAM operation requires an organization login.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminIamServiceError('PERMISSION_DENIED', 'The current account is not allowed to perform this action.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminIamServiceError('NOT_FOUND', 'The requested record does not exist or has been removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminIamServiceError('VALIDATION_FAILED', 'The request parameters are invalid. Check the input and retry.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminIamServiceError('CONFLICT', 'The data state changed. Refresh and retry.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminIamServiceError('NETWORK_FAILED', 'Could not reach the IAM service. Check the network and retry.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminIamServiceError('TIMEOUT', 'The IAM service timed out. Retry later.', reason);
  }
  return new EnterpriseAdminIamServiceError('SERVER_FAILED', 'The IAM service is temporarily unavailable. Retry later.', reason);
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

/**
 * Accepts only object literals and null-prototype records, so SDK responses that
 * happen to be arrays, class instances, or transport wrappers are rejected instead
 * of being projected as audit event fields.
 */
function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (!isObject(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Recursively copies JSON-like data, dropping every non-plain value (functions, undefined, symbols). */
function plainValueCopy(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (depth > 32) return null;
  if (Array.isArray(value)) return value.map((entry: unknown) => plainValueCopy(entry, depth + 1));
  if (isPlainRecord(value)) return plainRecordCopy(value, depth + 1);
  return null;
}

function plainRecordCopy(value: Readonly<Record<string, unknown>>, depth = 0): Readonly<Record<string, unknown>> {
  const copy: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined || typeof entry === 'function') continue;
    copy[key] = plainValueCopy(entry, depth);
  }
  return copy;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminIamValidationError(`IAM response is missing a valid field: ${field}`);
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
  throw new EnterpriseAdminIamValidationError('The IAM user status is not supported.');
}

function consoleStatus(value: string): ConsoleRecordStatus {
  if (value === 'active' || value === 'disabled') return value === 'active' ? 'active' : 'inactive';
  if (value === 'banned') return 'error';
  if (value === 'locked') return 'expired';
  return 'unknown';
}

export function parseIamUser(value: unknown): IamUser {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM user response is not a valid object.');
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

/** Tenant-level (system) roles carry the platform sentinel organization `0`. */
export function isSystemIamRole(role: Pick<IamRole, 'organizationId'>): boolean {
  return role.organizationId === '0';
}

/**
 * Platform-managed standard roles: tenant-level preset templates
 * (`organizationId === '0'`) whose code or flag marks them standard.
 * Enterprise-owned roles keep editable even when they carry a standard
 * code — organization initialization clones those presets into the
 * organization, and the owning organization administers its clones.
 */
export function isPlatformStandardIamRole(role: Pick<IamRole, 'code' | 'standard' | 'organizationId'>): boolean {
  return isSystemIamRole(role) && isStandardIamRole(role);
}

export function isStandardIamRole(role: Pick<IamRole, 'code' | 'standard'>): boolean {
  return role.standard || STANDARD_IAM_ROLE_CODES.has(role.code);
}

export function parseIamRole(value: unknown): IamRole {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role response is not a valid object.');
  const code = requiredText(value.code, 'code');
  return {
    id: requiredText(value.id ?? value.roleId, 'id'),
    code,
    name: requiredText(value.name, 'name'),
    status: requiredText(value.status, 'status'),
    organizationId: optionalText(value.organizationId ?? value.organization_id) ?? '0',
    roleClass: optionalText(value.roleClass),
    standard: optionalBoolean(value.standard) || STANDARD_IAM_ROLE_CODES.has(code),
    labels: localeMap(value.labels),
    descriptions: localeMap(value.descriptions),
  };
}

function parseIamRoleTemplateItem(value: unknown): IamRoleTemplateItem {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role template item is not a valid object.');
  return {
    roleCode: requiredText(value.roleCode, 'roleCode'),
    name: requiredText(value.name, 'name'),
    nameEn: optionalText(value.nameEn) ?? '',
    description: optionalText(value.description) ?? '',
    descriptionEn: optionalText(value.descriptionEn) ?? '',
    sortOrder: typeof value.sortOrder === 'number' && Number.isFinite(value.sortOrder) ? value.sortOrder : 0,
    permissionPatterns: Array.isArray(value.permissionPatterns)
      ? value.permissionPatterns.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      : [],
  };
}

function parseIamRoleTemplate(value: unknown): IamRoleTemplate {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role template response is not a valid object.');
  const status = optionalText(value.status);
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.code, 'code'),
    industryCode: requiredText(value.industryCode, 'industryCode'),
    industryName: requiredText(value.industryName, 'industryName'),
    industryNameEn: optionalText(value.industryNameEn) ?? requiredText(value.industryName, 'industryName'),
    name: requiredText(value.name, 'name'),
    nameEn: optionalText(value.nameEn) ?? requiredText(value.name, 'name'),
    description: optionalText(value.description) ?? '',
    descriptionEn: optionalText(value.descriptionEn) ?? optionalText(value.description) ?? '',
    status: status === 'disabled' ? 'disabled' : 'active',
    sortOrder: typeof value.sortOrder === 'number' && Number.isFinite(value.sortOrder) ? value.sortOrder : 0,
    builtIn: value.builtIn === true,
    items: Array.isArray(value.items) ? value.items.map(parseIamRoleTemplateItem) : [],
  };
}

function parseIamRoleTemplateAppliedRoles(value: unknown): readonly IamRoleTemplateAppliedRole[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (!isObject(entry)) throw new EnterpriseAdminIamValidationError('The IAM role template apply entry is not a valid object.');
    return {
      roleId: requiredText(entry.roleId, 'roleId'),
      roleCode: requiredText(entry.roleCode, 'roleCode'),
      name: optionalText(entry.name) ?? '',
      permissionPatterns: Array.isArray(entry.permissionPatterns)
        ? entry.permissionPatterns.filter((pattern): pattern is string => typeof pattern === 'string')
        : [],
    };
  });
}

function parseIamRoleTemplateApplyResult(value: unknown, templateId: string): IamRoleTemplateApplyResult {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role template apply result is not a valid object.');
  const created = parseIamRoleTemplateAppliedRoles(value.created);
  const existing = parseIamRoleTemplateAppliedRoles(value.existing);
  return {
    templateId: optionalText(value.templateId) ?? templateId,
    templateCode: optionalText(value.templateCode) ?? '',
    organizationId: optionalText(value.organizationId) ?? '0',
    created,
    existing,
    permissionGrants: typeof value.permissionGrants === 'number' && Number.isFinite(value.permissionGrants) ? value.permissionGrants : 0,
  };
}

/**
 * Role code shape enforced by the owning IAM module
 * (`sdkwork-iam` `is_valid_role_code`): 2-64 characters, a lowercase
 * letter followed by lowercase letters, digits, or underscores.
 */
export const IAM_ROLE_CODE_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

/**
 * Resolves the display name for one locale: the role's localized label
 * for the locale, then the other authored locale, then the canonical
 * `name`. Tenant-authored roles always carry both `en-US` and `zh-CN`
 * labels; standard roles fall back to the canonical name.
 */
export function localizedRoleName(role: Pick<IamRole, 'name' | 'labels'>, locale: IamLocale): string {
  const short = locale === 'zh-CN' ? 'zh' : 'en';
  return role.labels[locale]
    ?? role.labels[short]
    ?? role.labels['en-US']
    ?? role.labels['zh-CN']
    ?? role.name;
}

/**
 * Mints a role code from the English name when creating a role: the
 * name slugified to snake_case plus an 8-character random suffix, so
 * regenerating (or two same-named roles) practically never collides
 * with the tenant+organization uniqueness the backend enforces. The
 * result always matches `IAM_ROLE_CODE_PATTERN`; the operator may
 * personalize it in the edit drawer.
 */
export function generateRoleCode(englishName: string): string {
  const slug = englishName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 40)
    .replace(/_+$/g, '');
  const base = slug.length === 0 ? 'role' : /^[a-z]/.test(slug) ? slug : `role_${slug}`;
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const randomText = (): string => {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi !== undefined && typeof cryptoApi.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      cryptoApi.getRandomValues(bytes);
      return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
    }
    return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  };
  return `${base}_${randomText()}`;
}

export function parseIamPermission(value: unknown): IamPermission {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM permission response is not a valid object.');
  if (value.assigned !== undefined && typeof value.assigned !== 'boolean') {
    throw new EnterpriseAdminIamValidationError('The IAM permission assignment state is invalid.');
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

export function parseIamRoleMenuPolicy(value: unknown): IamRoleMenuPolicy {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role menu policy response is not a valid object.');
  const item = isObject(value.item) ? value.item : undefined;
  const entryValues = value.entries ?? item?.entries;
  if (!Array.isArray(entryValues)) {
    throw new EnterpriseAdminIamValidationError('The IAM role menu policy entries are invalid.');
  }
  return {
    roleId: requiredText(value.roleId ?? item?.roleId, 'roleId'),
    entries: entryValues.map(parseIamRoleMenuPolicyEntry),
  };
}

function parseIamRoleMenuPolicyEntry(value: unknown): IamRoleMenuPolicyEntry {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role menu policy entry is not a valid object.');
  const targetKind = requiredText(value.targetKind ?? value.target_kind, 'targetKind');
  if (targetKind !== 'default' && targetKind !== 'group' && targetKind !== 'page') {
    throw new EnterpriseAdminIamValidationError('The IAM role menu policy target kind is invalid.');
  }
  const visibility = requiredText(value.visibility, 'visibility');
  if (visibility !== 'locked' && visibility !== 'hidden') {
    throw new EnterpriseAdminIamValidationError('The IAM role menu policy visibility is invalid.');
  }
  return {
    targetKind,
    targetId: targetKind === 'default' ? '*' : requiredText(value.targetId ?? value.target_id, 'targetId'),
    visibility,
  };
}

export function parseIamPermissionResource(value: unknown): IamPermissionResource {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM permission resource response is not a valid object.');
  const permissionCount = Number(requiredText(value.permissionCount, 'permissionCount'));
  if (!Number.isSafeInteger(permissionCount) || permissionCount < 0) {
    throw new EnterpriseAdminIamValidationError('The IAM permission resource count is invalid.');
  }
  return {
    resource: requiredText(value.resource, 'resource'),
    permissionCount,
  };
}

export function parseIamRoleBinding(value: unknown): IamRoleBinding {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role binding response is not a valid object.');
  const principalKind = value.principalKind;
  const scopeKind = value.scopeKind;
  const effect = value.effect;
  const dataScopeKind = value.dataScopeKind;
  const status = value.status;
  if (principalKind !== 'user' && principalKind !== 'organization_membership' && principalKind !== 'group' && principalKind !== 'service_account') {
    throw new EnterpriseAdminIamValidationError('The IAM role binding principal kind is not supported.');
  }
  if (scopeKind !== 'tenant' && scopeKind !== 'organization' && scopeKind !== 'department') {
    throw new EnterpriseAdminIamValidationError('The IAM role binding scope kind is not supported.');
  }
  if (effect !== 'allow' && effect !== 'deny') throw new EnterpriseAdminIamValidationError('The IAM role binding effect is not supported.');
  if (dataScopeKind !== 'scope' && dataScopeKind !== 'self' && dataScopeKind !== 'department'
    && dataScopeKind !== 'department_and_children' && dataScopeKind !== 'organization' && dataScopeKind !== 'tenant') {
    throw new EnterpriseAdminIamValidationError('The IAM role binding data scope is not supported.');
  }
  if (status !== 'active' && status !== 'revoked') throw new EnterpriseAdminIamValidationError('The IAM role binding status is not supported.');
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
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM enterprise order response is not a valid object.');
  const mode = value.authorizationMode;
  const status = value.orderStatus;
  const duration = value.durationMonths;
  if (mode !== 'all_members' && mode !== 'seat') throw new EnterpriseAdminIamValidationError('The IAM enterprise authorization mode is not supported.');
  if (status !== 'pending_authorization' && status !== 'active' && status !== 'pending_termination' && status !== 'terminated' && status !== 'cancelled') {
    throw new EnterpriseAdminIamValidationError('The IAM enterprise order status is not supported.');
  }
  if (duration !== 3 && duration !== 6 && duration !== 12) throw new EnterpriseAdminIamValidationError('The IAM enterprise order duration is not supported.');
  const managementScope = value.managementScope ?? null;
  if (managementScope !== null && managementScope !== 'tenant' && managementScope !== 'organization'
    && managementScope !== 'department' && managementScope !== 'department_and_children' && managementScope !== 'self') {
    throw new EnterpriseAdminIamValidationError('The IAM enterprise seat management scope is not supported.');
  }
  if (value.activeSeatCount !== undefined && (typeof value.activeSeatCount !== 'number' || !Number.isSafeInteger(value.activeSeatCount) || value.activeSeatCount < 0)) {
    throw new EnterpriseAdminIamValidationError('The IAM active seat count is invalid.');
  }
  if (value.seatCount !== undefined && value.seatCount !== null && (typeof value.seatCount !== 'number' || !Number.isSafeInteger(value.seatCount) || value.seatCount < 0)) {
    throw new EnterpriseAdminIamValidationError('The IAM seat count is invalid.');
  }
  if (mode === 'seat' && (typeof value.seatCount !== 'number' || value.seatCount < 1)) {
    throw new EnterpriseAdminIamValidationError('The IAM seat-based order is missing a valid seat count.');
  }
  return {
    id: requiredText(value.id, 'id'),
    orderNo: requiredText(value.orderNo, 'orderNo'),
    tenantId: optionalText(value.tenantId) ?? '',
    applicationId: requiredText(value.applicationId, 'applicationId'),
    enterpriseTenantId: requiredText(value.enterpriseTenantId, 'enterpriseTenantId'),
    enterpriseOrganizationId: optionalText(value.enterpriseOrganizationId) ?? '0',
    enterpriseName: optionalText(value.enterpriseName),
    authorizationMode: mode,
    seatName: optionalText(value.seatName),
    managementScope,
    seatCount: typeof value.seatCount === 'number' ? value.seatCount : null,
    activeSeatCount: typeof value.activeSeatCount === 'number' ? value.activeSeatCount : 0,
    scopedActiveSeatCount: typeof value.scopedActiveSeatCount === 'number' ? value.scopedActiveSeatCount : null,
    durationMonths: duration,
    orderStatus: status,
    expiresAt: optionalText(value.expiresAt),
    cancellationReason: optionalText(value.cancellationReason),
  };
}

export function parseIamEnterpriseApplicationOption(value: unknown): IamEnterpriseApplicationOption {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM enterprise application response is not a valid object.');
  return {
    publisherTenantId: requiredText(value.publisherTenantId, 'publisherTenantId'),
    applicationId: requiredText(value.applicationId, 'applicationId'),
    displayName: requiredText(value.displayName, 'displayName'),
  };
}

export function parseIamEnterpriseOrderEvent(value: unknown): IamEnterpriseOrderEvent {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM enterprise order event response is not a valid object.');
  const actorKind = value.actorKind;
  if (actorKind !== 'publisher' && actorKind !== 'enterprise_admin' && actorKind !== 'system') {
    throw new EnterpriseAdminIamValidationError('The IAM enterprise order event actor kind is not supported.');
  }
  return {
    id: requiredText(value.id, 'id'),
    orderId: requiredText(value.orderId, 'orderId'),
    eventType: requiredText(value.eventType, 'eventType'),
    actorKind,
    actorId: optionalText(value.actorId),
    payload: isPlainRecord(value.payload) ? value.payload : {},
    createdAt: optionalText(value.createdAt),
  };
}

export function parseIamEnterpriseSeat(value: unknown): IamEnterpriseSeat {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM enterprise seat response is not a valid object.');
  if (value.seatStatus !== 'active' && value.seatStatus !== 'released') throw new EnterpriseAdminIamValidationError('The IAM enterprise seat status is not supported.');
  const allocationMethod = value.allocationMethod;
  if (allocationMethod !== 'manual' && allocationMethod !== 'department_auto' && allocationMethod !== 'department_login') {
    throw new EnterpriseAdminIamValidationError('The IAM enterprise seat allocation method is not supported.');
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
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM department seat policy response is not a valid object.');
  if (value.allocationType !== 'auto' && value.allocationType !== 'login') {
    throw new EnterpriseAdminIamValidationError('The IAM department seat policy allocation type is not supported.');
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
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM seat blacklist response is not a valid object.');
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
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM organization member response is not a valid object.');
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

function parseIamRolePrincipalCandidate(value: unknown, kind: IamRoleBindingPrincipalKind): IamRolePrincipalCandidate {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM role principal response is not a valid object.');
  const subtitle = [value.username, value.code, value.email].find((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
  return {
    id: requiredText(value.id ?? value.membershipId ?? value.userId, 'id'),
    kind,
    displayName: requiredText(value.displayName ?? value.name, 'displayName'),
    subtitle: subtitle ?? requiredText(value.id ?? value.membershipId ?? value.userId, 'id'),
    organizationId: optionalText(value.organizationId),
  };
}

export function parseIamAuditEvent(value: unknown): IamAuditEvent {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM audit event response is not a valid object.');
  return {
    id: requiredText(value.id ?? value.auditEventId, 'id'),
    action: requiredText(value.action, 'action'),
    resourceType: requiredText(value.resourceType, 'resourceType'),
    resourceId: optionalText(value.resourceId),
    actorUserId: optionalText(value.actorUserId),
    actorName: optionalText(value.actorName),
    environment: optionalText(value.environment),
    createdAt: optionalText(value.createdAt),
  };
}

/**
 * Projects `iam.auditEvents.retrieve` onto the known audit columns while keeping the
 * raw event payload.
 *
 * The generated operation returns `Record<string, unknown>`; the response must be a
 * plain object. When the response omits both `id` and `auditEventId`, the requested
 * id is used so the drawer always has a stable identity. A nested `payload` object is
 * preserved as-is; otherwise the whole response body is the payload.
 */
export function parseIamAuditEventDetail(value: unknown, requestedId: string): IamAuditEventDetail {
  if (!isPlainRecord(value)) throw new EnterpriseAdminIamValidationError('The IAM audit event detail response is not a valid object.');
  const identified: Readonly<Record<string, unknown>> = value.id === undefined && value.auditEventId === undefined
    ? { ...value, id: requestedId }
    : value;
  const event = parseIamAuditEvent(identified);
  const payload = isPlainRecord(value.payload) ? value.payload : value;
  return {
    id: event.id,
    action: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    actorUserId: event.actorUserId,
    actorName: event.actorName,
    environment: event.environment,
    createdAt: event.createdAt,
    payload: plainRecordCopy(payload),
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
    title: localizedRoleName(role, locale),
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
    owner: event.actorName ?? event.actorUserId ?? 'system-actor',
    meta: [event.resourceId ?? '', event.environment ?? '', event.actorUserId ?? ''],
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
    if (required) throw new EnterpriseAdminIamValidationError(`Fill in ${field}.`);
    return undefined;
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`Fill in ${field}.`);
  return trimmed.length > 0 ? trimmed : undefined;
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`Fill in ${field}.`);
  return trimmed;
}

function userCreateCommand(command: IamUserCreateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {
    username: trimCommandText(command.username, 'username', true),
    displayName: trimCommandText(command.displayName, 'display name', true),
  };
  const email = trimCommandText(command.email, 'email');
  const phone = trimCommandText(command.phone, 'phone');
  const initialPassword = command.initialPassword;
  if (email !== undefined) result.email = email;
  if (phone !== undefined) result.phone = phone;
  if (initialPassword !== undefined) {
    if (initialPassword.length < 8 || initialPassword.length > 64) {
      throw new EnterpriseAdminIamValidationError('The initial password must be 8-64 characters long.');
    }
    result.initialPassword = initialPassword;
  }
  return result;
}

function userUpdateCommand(command: IamUserUpdateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  const username = trimCommandText(command.username, 'username');
  const displayName = trimCommandText(command.displayName, 'display name');
  const email = trimCommandText(command.email, 'email');
  const phone = trimCommandText(command.phone, 'phone');
  if (username !== undefined) result.username = username;
  if (displayName !== undefined) result.displayName = displayName;
  if (email !== undefined) result.email = email;
  if (phone !== undefined) result.phone = phone;
  if (command.status !== undefined) result.status = command.status;
  if (command.initialPassword !== undefined) {
    if (command.initialPassword.length < 8 || command.initialPassword.length > 64) {
      throw new EnterpriseAdminIamValidationError('The initial password must be 8-64 characters long.');
    }
    result.initialPassword = command.initialPassword;
  }
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('There are no IAM user fields to save.');
  return result;
}

function validRoleCode(code: string): string {
  if (!IAM_ROLE_CODE_PATTERN.test(code)) {
    throw new EnterpriseAdminIamValidationError('The role code must be 2-64 characters: a lowercase letter followed by lowercase letters, digits, or underscores.');
  }
  return code;
}

function roleCreateCommand(command: IamRoleCreateCommand): AppbaseOperationCommand {
  const nameEn = requiredCommandText(command.nameEn, 'English role name');
  const nameZh = requiredCommandText(command.nameZh, 'Chinese role name');
  return {
    code: validRoleCode(requiredCommandText(command.code, 'role code')),
    name: nameEn,
    labels: { 'en-US': nameEn, 'zh-CN': nameZh },
  };
}

function roleUpdateCommand(command: IamRoleUpdateCommand): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  const code = trimCommandText(command.code, 'role code');
  const nameEn = trimCommandText(command.nameEn, 'English role name');
  const nameZh = trimCommandText(command.nameZh, 'Chinese role name');
  if (code !== undefined) result.code = validRoleCode(code);
  const labels: Record<string, string> = {};
  if (nameEn !== undefined) {
    result.name = nameEn;
    labels['en-US'] = nameEn;
  }
  if (nameZh !== undefined) labels['zh-CN'] = nameZh;
  if (Object.keys(labels).length > 0) result.labels = labels;
  if (command.status !== undefined) result.status = command.status;
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('There are no IAM role fields to save.');
  return result;
}

function roleBindingCommand(command: IamRoleBindingCreateCommand | IamRoleBindingUpdateCommand, creating: boolean): AppbaseOperationCommand {
  const result: AppbaseOperationCommand = {};
  if (command.principalKind !== undefined) {
    if (!['user', 'organization_membership', 'group', 'service_account'].includes(command.principalKind)) {
      throw new EnterpriseAdminIamValidationError('The role binding principal kind is invalid.');
    }
    result.principalKind = command.principalKind;
  }
  for (const field of ['principalId', 'scopeId'] as const) {
    const value = command[field];
    if (value !== undefined) result[field] = requiredCommandText(value, field === 'principalId' ? 'member ID' : 'scope ID');
  }
  if (command.scopeKind !== undefined) {
    if (!['tenant', 'organization', 'department'].includes(command.scopeKind)) {
      throw new EnterpriseAdminIamValidationError('The role binding scope kind is invalid.');
    }
    result.scopeKind = command.scopeKind;
  }
  if (command.effect !== undefined) {
    if (command.effect !== 'allow' && command.effect !== 'deny') throw new EnterpriseAdminIamValidationError('The role binding effect is invalid.');
    result.effect = command.effect;
  }
  if (command.dataScopeKind !== undefined) {
    if (!['scope', 'self', 'department', 'department_and_children', 'organization', 'tenant'].includes(command.dataScopeKind)) {
      throw new EnterpriseAdminIamValidationError('The role binding data scope is invalid.');
    }
    result.dataScopeKind = command.dataScopeKind;
  }
  for (const field of ['effectiveFrom', 'effectiveTo'] as const) {
    const value = command[field];
    if (value !== undefined) {
      if (value === null) result[field] = null;
      else {
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) throw new EnterpriseAdminIamValidationError('The role binding validity period is invalid.');
        result[field] = date.toISOString();
      }
    }
  }
  const from = typeof result.effectiveFrom === 'string' ? result.effectiveFrom : null;
  const to = typeof result.effectiveTo === 'string' ? result.effectiveTo : null;
  if (from !== null && to !== null && to < from) throw new EnterpriseAdminIamValidationError('The end time cannot be earlier than the start time.');
  if (creating) {
    if (typeof result.principalKind !== 'string' || typeof result.principalId !== 'string'
      || typeof result.scopeKind !== 'string' || typeof result.scopeId !== 'string') {
      throw new EnterpriseAdminIamValidationError('Select a member and fill in the authorization scope.');
    }
    if (result.scopeKind === 'tenant') result.scopeId = '0';
    result.effect ??= 'allow';
    result.dataScopeKind ??= 'scope';
  }
  if (Object.keys(result).length === 0) throw new EnterpriseAdminIamValidationError('There are no role binding fields to save.');
  return result;
}

export type EnterpriseAdminIamServiceApis = EnterpriseAdminIamApis & {
  readonly groups: Pick<SdkworkBackendClient['iam']['groups'], 'list'>;
  readonly serviceAccounts: Pick<SdkworkBackendClient['iam']['serviceAccounts'], 'list'>;
  readonly organizationMemberships: Pick<SdkworkBackendClient['iam']['organizationMemberships'], 'list'>;
  readonly enterpriseGrants: Pick<SdkworkBackendClient['iam']['enterpriseGrants'], 'list'>;
  readonly enterpriseOrders: Pick<SdkworkBackendClient['iam']['enterpriseOrders'], 'update' | 'subscribe'> & {
    readonly events: Pick<SdkworkBackendClient['iam']['enterpriseOrders']['events'], 'list'>;
  };
  readonly enterpriseApplications: Pick<SdkworkBackendClient['iam']['enterpriseApplications'], 'list'>;
  readonly enterpriseSeats: Pick<SdkworkBackendClient['iam']['enterpriseSeats'], 'list' | 'create' | 'delete' | 'bulkRelease' | 'export'>;
  readonly enterpriseSeatPolicies: Pick<SdkworkBackendClient['iam']['enterpriseSeatPolicies'], 'list' | 'create' | 'update' | 'delete'>;
  readonly enterpriseSeatBlacklist: Pick<SdkworkBackendClient['iam']['enterpriseSeatBlacklist'], 'list' | 'create' | 'delete'>;
};

export interface CreateEnterpriseAdminIamServiceOptions {
  readonly organizationId?: string;
}

export function createEnterpriseAdminIamService(
  apis: EnterpriseAdminIamServiceApis,
  options: CreateEnterpriseAdminIamServiceOptions = {},
): EnterpriseAdminIamService {
  const listOrganizationMembers = async (query: IamListQuery, organizationId?: string): Promise<IamPageResult<IamOrganizationMember>> => requestIam(async () => {
    const selectedOrganizationId = options.organizationId?.trim();
    const requestedOrganizationId = trimCommandText(organizationId, 'organization ID');
    if (selectedOrganizationId === undefined || selectedOrganizationId.length === 0 || selectedOrganizationId === '0') {
      throw new EnterpriseAdminIamValidationError('The current session has no valid organization context. Select an organization and sign in again.');
    }
    if (requestedOrganizationId !== undefined && requestedOrganizationId !== selectedOrganizationId) {
      throw new EnterpriseAdminIamValidationError('Organization members outside the signed-in organization cannot be accessed.');
    }
    const page = await apis.organizationMemberships.list({
      ...toListParams(query),
      organizationId: selectedOrganizationId,
    });
    return toTypedListResult(page, page.pageInfo, query, parseIamOrganizationMember);
  });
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
        const page = await apis.roles.list({
          ...toListParams(query),
          ...(query.organizationScope !== undefined
            ? { organizationScope: query.organizationScope === 'current-organization' ? 'current_organization' as const : 'system' as const }
            : {}),
        });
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
        if (isPlatformStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('System preset roles are read-only and cannot be modified.');
        }
        return parseIamRole(await apis.roles.update(roleId, body));
      });
    },
    async deleteRole(roleId) {
      await requestIam(async () => {
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isPlatformStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('System preset roles cannot be deleted.');
        }
        await apis.roles.delete(roleId);
      });
    },
    async listRoleTemplates() {
      return requestIam(async () => {
        const templates: IamRoleTemplate[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await apis.roleTemplates.list({ page, pageSize: 100 });
          templates.push(...result.items.map(parseIamRoleTemplate));
          const totalPages = result.pageInfo.totalPages;
          if (totalPages !== undefined) {
            if (page >= totalPages) break;
            continue;
          }
          if (result.pageInfo.hasMore === false || result.items.length === 0) break;
        }
        return templates.filter((template) => template.status === 'active');
      });
    },
    async applyRoleTemplate(templateId) {
      return requestIam(async () => {
        const id = requiredText(templateId, 'role template ID');
        return parseIamRoleTemplateApplyResult(await apis.roleTemplates.apply(id, {}), id);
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
        const id = requiredCommandText(permissionId, 'permission ID');
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isPlatformStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('Permissions of system preset roles cannot be modified.');
        }
        await apis.roles.permissions.create(roleId, { permissionId: id });
      });
    },
    async retrieveRoleMenuPolicy(roleId) {
      return requestIam(async () => parseIamRoleMenuPolicy(await apis.roles.menuPolicy.retrieve(roleId)));
    },
    async replaceRoleMenuPolicy(roleId, entries) {
      return requestIam(async () => {
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isPlatformStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('Menu policies of system preset roles cannot be modified.');
        }
        return parseIamRoleMenuPolicy(await apis.roles.menuPolicy.update(roleId, {
          entries: entries.map((entry) => ({
            targetKind: entry.targetKind,
            targetId: entry.targetId,
            visibility: entry.visibility,
          })),
        }));
      });
    },
    async revokeRolePermission(roleId, permissionId) {
      await requestIam(async () => {
        const id = requiredCommandText(permissionId, 'permission ID');
        const current = parseIamRole(await apis.roles.retrieve(roleId));
        if (isPlatformStandardIamRole(current)) {
          throw new EnterpriseAdminIamValidationError('Permissions of system preset roles cannot be modified.');
        }
        await apis.roles.permissions.delete(roleId, id);
      });
    },
    async listRoleBindings(roleId, query) {
      return requestIam(async () => {
        const role = requiredCommandText(roleId, 'role ID');
        const page = await apis.roleBindings.list({ ...toListParams(query), roleId: role });
        return toTypedListResult(page, page.pageInfo, query, parseIamRoleBinding);
      });
    },
    async createRoleBinding(roleId, command) {
      return requestIam(async () => {
        const role = requiredCommandText(roleId, 'role ID');
        return parseIamRoleBinding(await apis.roleBindings.create({ roleId: role, ...roleBindingCommand(command, true) }));
      });
    },
    async updateRoleBinding(roleBindingId, command) {
      return requestIam(async () => {
        const id = requiredCommandText(roleBindingId, 'role binding ID');
        return parseIamRoleBinding(await apis.roleBindings.update(id, roleBindingCommand(command, false)));
      });
    },
    async deleteRoleBinding(roleBindingId) {
      await requestIam(async () => {
        const id = requiredCommandText(roleBindingId, 'role binding ID');
        await apis.roleBindings.delete(id);
      });
    },
    async listAuditEvents(query) {
      return requestIam(async () => {
        const page = await apis.auditEvents.list(toListParams(query));
        return toListResult(page, page.pageInfo, query, parseIamAuditEvent, toIamAuditRecord);
      });
    },
    async retrieveAuditEvent(auditEventId) {
      return requestIam(async () => {
        const id = requiredCommandText(auditEventId, 'audit event ID');
        return parseIamAuditEventDetail(await apis.auditEvents.retrieve(id), id);
      });
    },
    async listEnterpriseOrders(tenantId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const page = await apis.enterpriseGrants.list(tenant, { ...toListParams(query), authorizationMode: 'seat' });
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseOrder);
      });
    },
    async listOrganizationMembers(query, organizationId) {
      return listOrganizationMembers(query, organizationId);
    },
    async listRolePrincipalCandidates(kind, query) {
      return requestIam(async () => {
        if (kind === 'organization_membership') {
          const result = await listOrganizationMembers(query);
          return {
            ...result,
            items: result.items.map((member) => ({
              id: member.membershipId,
              kind,
              displayName: member.displayName,
              subtitle: [member.username, member.email].filter((entry): entry is string => entry !== null && entry.length > 0).join(' · '),
              organizationId: member.organizationId,
            })),
          };
        }
        if (kind === 'user') {
          const sessionOrganizationId = options.organizationId?.trim();
          if (sessionOrganizationId !== undefined && sessionOrganizationId.length > 0 && sessionOrganizationId !== '0') {
            // An ORGANIZATION session picks role-binding users from its own
            // organization's roster; the tenant-wide user directory is not
            // exposed as a candidate source for another organization's admin.
            const result = await listOrganizationMembers(query);
            return {
              ...result,
              items: result.items.map((member) => ({
                id: member.userId,
                kind,
                displayName: member.displayName,
                subtitle: [member.username, member.email].filter((entry): entry is string => entry !== null && entry.length > 0).join(' · '),
                organizationId: member.organizationId,
              })),
            };
          }
          const page = await apis.users.list(toListParams(query));
          return toTypedListResult(page, page.pageInfo, query, (value) => parseIamRolePrincipalCandidate(parseIamUser(value), kind));
        }
        const page = kind === 'group'
          ? await apis.groups.list(toListParams(query))
          : await apis.serviceAccounts.list(toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, (value) => parseIamRolePrincipalCandidate(value, kind));
      });
    },
    async listSeats(tenantId, orderId, query, status) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const page = await apis.enterpriseSeats.list(tenant, order, { ...toListParams(query), ...(status !== undefined ? { status } : {}) });
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeat);
      });
    },
    async assignSeat(tenantId, orderId, userId, organizationId) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const user = requiredCommandText(userId, 'member ID');
        const organization = trimCommandText(organizationId, 'department ID');
        return parseIamEnterpriseSeat(await apis.enterpriseSeats.create(tenant, order, {
          userId: user,
          ...(organization !== undefined ? { organizationId: organization } : {}),
        }));
      });
    },
    async releaseSeat(tenantId, orderId, seatId) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const seat = requiredCommandText(seatId, 'seat ID');
        await apis.enterpriseSeats.delete(tenant, order, seat);
      });
    },
    async bulkReleaseSeats(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        if (command.items.length === 0 || command.items.length > 200) {
          throw new EnterpriseAdminIamValidationError('Bulk release requires 1-200 seats.');
        }
        const items = command.items.map((item) => ({ seatId: requiredCommandText(item.seatId, 'seat ID') }));
        if (new Set(items.map((item) => item.seatId)).size !== items.length) {
          throw new EnterpriseAdminIamValidationError('Bulk release seats must not contain duplicates.');
        }
        const reason = trimCommandText(command.reason, 'release reason');
        const result = await apis.enterpriseSeats.bulkRelease(tenant, order, {
          items,
          ...(reason !== undefined ? { reason } : {}),
        });
        if (!Array.isArray(result.items) || result.allOrNothing !== true) {
          throw new EnterpriseAdminIamValidationError('The IAM bulk release response is not a valid object.');
        }
        return {
          allOrNothing: true,
          items: result.items.map((item: unknown) => {
            if (!isObject(item) || typeof item.success !== 'boolean') throw new EnterpriseAdminIamValidationError('The IAM bulk release result is not a valid object.');
            return { seatId: requiredText(item.seatId, 'seatId'), success: item.success };
          }),
        };
      });
    },
    async listSeatPolicies(tenantId, orderId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const page = await apis.enterpriseSeatPolicies.list(tenant, order, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeatPolicy);
      });
    },
    async createSeatPolicy(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        if (command.allocationType !== 'auto' && command.allocationType !== 'login') {
          throw new EnterpriseAdminIamValidationError('The department seat policy allocation type is invalid.');
        }
        return parseIamEnterpriseSeatPolicy(await apis.enterpriseSeatPolicies.create(tenant, order, {
          departmentId: requiredCommandText(command.departmentId, 'department ID'),
          allocationType: command.allocationType,
        }));
      });
    },
    async updateSeatPolicy(tenantId, orderId, policyId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const policy = requiredCommandText(policyId, 'policy ID');
        if (command.allocationType !== undefined && command.allocationType !== 'auto' && command.allocationType !== 'login') {
          throw new EnterpriseAdminIamValidationError('The department seat policy allocation type is invalid.');
        }
        const body: { departmentId?: string; allocationType?: 'auto' | 'login' } = {};
        if (command.departmentId !== undefined) body.departmentId = requiredCommandText(command.departmentId, 'department ID');
        if (command.allocationType !== undefined) body.allocationType = command.allocationType;
        if (Object.keys(body).length === 0) throw new EnterpriseAdminIamValidationError('There are no department seat policy fields to save.');
        return parseIamEnterpriseSeatPolicy(await apis.enterpriseSeatPolicies.update(tenant, order, policy, body));
      });
    },
    async deleteSeatPolicy(tenantId, orderId, policyId, disposition) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const policy = requiredCommandText(policyId, 'policy ID');
        if (disposition !== 'release' && disposition !== 'keep') throw new EnterpriseAdminIamValidationError('The department seat policy disposition is invalid.');
        await apis.enterpriseSeatPolicies.delete(tenant, order, policy, { disposition });
      });
    },
    async listSeatBlacklist(tenantId, orderId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const page = await apis.enterpriseSeatBlacklist.list(tenant, order, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseSeatBlacklistEntry);
      });
    },
    async addSeatBlacklistEntry(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const reason = trimCommandText(command.reason, 'blacklist reason');
        if (reason !== undefined && reason.length > 500) throw new EnterpriseAdminIamValidationError('The blacklist reason cannot exceed 500 characters.');
        return parseIamEnterpriseSeatBlacklistEntry(await apis.enterpriseSeatBlacklist.create(tenant, order, {
          userId: requiredCommandText(command.userId, 'member ID'),
          ...(reason !== undefined ? { reason } : {}),
        }));
      });
    },
    async removeSeatBlacklistEntry(tenantId, orderId, entryId) {
      await requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        const entry = requiredCommandText(entryId, 'blacklist entry ID');
        await apis.enterpriseSeatBlacklist.delete(tenant, order, entry);
      });
    },
    async exportSeats(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        if (command.status !== undefined && command.status !== 'active' && command.status !== 'released') {
          throw new EnterpriseAdminIamValidationError('The seat export status is invalid.');
        }
        const keyword = trimCommandText(command.keyword, 'search keyword');
        const result = await apis.enterpriseSeats.export(tenant, order, {
          ...(command.status !== undefined ? { status: command.status } : {}),
          ...(keyword !== undefined ? { q: keyword } : {}),
        });
        return { fileName: requiredText(result.fileName, 'fileName'), csv: requiredText(result.csv, 'csv') };
      });
    },
    async updateEnterpriseOrder(tenantId, orderId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const order = requiredCommandText(orderId, 'order ID');
        if (command.seatCount !== undefined && (!Number.isSafeInteger(command.seatCount) || command.seatCount < 1 || command.seatCount > 1_000_000)) {
          throw new EnterpriseAdminIamValidationError('The seat count must be a positive integer between 1 and 1,000,000.');
        }
        const body: { seatName?: string; seatCount?: number } = {};
        if (command.seatName !== undefined) {
          const seatName = requiredCommandText(command.seatName, 'seat name');
          if (seatName.length > 100) throw new EnterpriseAdminIamValidationError('The seat name cannot exceed 100 characters.');
          body.seatName = seatName;
        }
        if (command.seatCount !== undefined) body.seatCount = command.seatCount;
        if (Object.keys(body).length === 0) throw new EnterpriseAdminIamValidationError('There are no seat configuration fields to save.');
        return parseIamEnterpriseOrder(await apis.enterpriseOrders.update(tenant, order, body));
      });
    },
    async subscribeEnterpriseOrder(tenantId, command) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const publisherTenantId = requiredCommandText(command.publisherTenantId, 'publisher tenant ID');
        const applicationId = requiredCommandText(command.applicationId, 'application ID');
        if (!Number.isSafeInteger(command.seatCount) || command.seatCount < 1 || command.seatCount > 1_000_000) {
          throw new EnterpriseAdminIamValidationError('The seat count must be a positive integer between 1 and 1,000,000.');
        }
        if (command.durationMonths !== 3 && command.durationMonths !== 6 && command.durationMonths !== 12) {
          throw new EnterpriseAdminIamValidationError('The subscription duration must be 3, 6 or 12 months.');
        }
        const seatName = trimCommandText(command.seatName, 'seat name');
        if (seatName !== undefined && seatName.length > 200) {
          throw new EnterpriseAdminIamValidationError('The seat name cannot exceed 200 characters.');
        }
        return parseIamEnterpriseOrder(await apis.enterpriseOrders.subscribe(tenant, {
          publisherTenantId,
          applicationId,
          ...(seatName !== undefined ? { seatName } : {}),
          seatCount: command.seatCount,
          durationMonths: command.durationMonths,
        }));
      });
    },
    async listEnterpriseApplications(tenantId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const page = await apis.enterpriseApplications.list(tenant, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseApplicationOption);
      });
    },
    async listOrderEvents(tenantId, applicationId, orderId, query) {
      return requestIam(async () => {
        const tenant = requiredCommandText(tenantId, 'enterprise tenant ID');
        const application = requiredCommandText(applicationId, 'application ID');
        const order = requiredCommandText(orderId, 'order ID');
        const page = await apis.enterpriseOrders.events.list(tenant, application, order, toListParams(query));
        return toTypedListResult(page, page.pageInfo, query, parseIamEnterpriseOrderEvent);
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
    throw new EnterpriseAdminIamValidationError('The collection does not belong to the IAM backend-admin service.');
  }
  return {
    page: query.page,
    pageSize: query.pageSize,
    keyword: query.keyword,
    status: query.collectionId === 'accounts' ? query.status : 'all',
  };
}
