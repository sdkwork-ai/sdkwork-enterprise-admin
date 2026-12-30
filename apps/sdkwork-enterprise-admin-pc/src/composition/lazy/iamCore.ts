import {
  createEnterpriseAdminIamService,
  createEnterpriseAdminOrganizationPort,
  EnterpriseAdminIamValidationError,
  localizedRoleName,
  type EnterpriseAdminIamService,
} from '@sdkwork/enterprise-admin-pc-admin-iam';
import {
  getConsoleLocale,
  type OrganizationPort,
  type RoleOptionsPort,
  type RoleVisibilityOption,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';
import { getRuntimeMessages } from '../runtimeMessages.js';
import { isOrganizationSession } from './organizationScope.js';

type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;

export interface LazyIamCoreBundle {
  readonly iamService: EnterpriseAdminIamService;
  readonly organizationPort: OrganizationPort;
  readonly roleOptionsPort: RoleOptionsPort;
}

export function createLazyIamCoreBundle(input: {
  readonly iamClient: IamClient | null;
  readonly organizationId: string;
}): LazyIamCoreBundle {
  const { iamClient, organizationId } = input;
  const organizationSession = isOrganizationSession(organizationId);
  const iamService = iamClient === null
    ? createUnavailableIamService()
    : createEnterpriseAdminIamService({
        users: iamClient.iam.users,
        roles: iamClient.iam.roles,
        roleTemplates: iamClient.iam.roleTemplates,
        permissions: iamClient.iam.permissions,
        roleBindings: iamClient.iam.roleBindings,
        auditEvents: iamClient.iam.auditEvents,
        groups: iamClient.iam.groups,
        serviceAccounts: iamClient.iam.serviceAccounts,
        organizationMemberships: iamClient.iam.organizationMemberships,
        enterpriseGrants: iamClient.iam.enterpriseGrants,
        enterpriseOrders: iamClient.iam.enterpriseOrders,
        enterpriseApplications: iamClient.iam.enterpriseApplications,
        enterpriseSeats: iamClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamClient.iam.enterpriseSeatBlacklist,
      }, { organizationId });
  const roleOptionsPort = createRoleOptionsPort(iamService, organizationId);
  const organizationPort = iamClient === null
    ? createUnavailableOrganizationPort()
    : !organizationSession
      ? createOrganizationRequiredPort()
      : createEnterpriseAdminOrganizationPort({
        departments: iamClient.iam.departments,
        departmentTemplates: iamClient.iam.departmentTemplates,
        organizationMemberships: iamClient.iam.organizationMemberships,
        users: iamClient.iam.users,
        roles: iamClient.iam.roles,
        roleBindings: iamClient.iam.roleBindings,
        positions: iamClient.iam.positions,
        positionAssignments: iamClient.iam.positionAssignments,
        departmentAssignments: iamClient.iam.departmentAssignments,
      }, organizationId);
  return { iamService, organizationPort, roleOptionsPort };
}

export function createLazyIamService(iamClient: IamClient | null, organizationId: string): EnterpriseAdminIamService {
  return iamClient === null
    ? createUnavailableIamService()
    : createEnterpriseAdminIamService({
        users: iamClient.iam.users,
        roles: iamClient.iam.roles,
        roleTemplates: iamClient.iam.roleTemplates,
        permissions: iamClient.iam.permissions,
        roleBindings: iamClient.iam.roleBindings,
        auditEvents: iamClient.iam.auditEvents,
        groups: iamClient.iam.groups,
        serviceAccounts: iamClient.iam.serviceAccounts,
        organizationMemberships: iamClient.iam.organizationMemberships,
        enterpriseGrants: iamClient.iam.enterpriseGrants,
        enterpriseOrders: iamClient.iam.enterpriseOrders,
        enterpriseApplications: iamClient.iam.enterpriseApplications,
        enterpriseSeats: iamClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamClient.iam.enterpriseSeatBlacklist,
      }, { organizationId });
}

export function createLazyOrganizationPort(
  iamClient: IamClient | null,
  organizationId: string,
): OrganizationPort {
  const organizationSession = isOrganizationSession(organizationId);
  if (iamClient === null) return createUnavailableOrganizationPort();
  if (!organizationSession) return createOrganizationRequiredPort();
  return createEnterpriseAdminOrganizationPort({
    departments: iamClient.iam.departments,
    departmentTemplates: iamClient.iam.departmentTemplates,
    organizationMemberships: iamClient.iam.organizationMemberships,
    users: iamClient.iam.users,
    roles: iamClient.iam.roles,
    roleBindings: iamClient.iam.roleBindings,
    positions: iamClient.iam.positions,
    positionAssignments: iamClient.iam.positionAssignments,
    departmentAssignments: iamClient.iam.departmentAssignments,
  }, organizationId);
}

export function createRoleOptionsPort(
  iamService: Pick<EnterpriseAdminIamService, 'listRoles'>,
  organizationId: string,
): RoleOptionsPort {
  return {
    async listRoleOptions() {
      const options: RoleVisibilityOption[] = [];
      const seen = new Set<string>();
      // Role visibility holds exactly the roles of the verified login scope:
      // an ORGANIZATION session lists only its current organization's roles;
      // a TENANT session lists only the tenant-level system roles. The backend
      // rejects any scope request that disagrees with the verified credential.
      const organizationScope = isOrganizationSession(organizationId)
        ? 'current-organization' as const
        : 'system' as const;
      for (let page = 1; page <= 50; page += 1) {
        const result = await iamService.listRoles({ page, pageSize: 100, organizationScope });
        for (const role of result.items) {
          const code = role.code.trim();
          if (code.length === 0 || seen.has(code)) continue;
          seen.add(code);
          const labels: Record<string, string> = {};
          for (const [locale, name] of Object.entries(role.labels)) {
            const trimmed = name.trim();
            if (trimmed.length > 0) labels[locale] = trimmed;
          }
          const label = localizedRoleName(role, getConsoleLocale()).trim() || code;
          options.push({ code, label, ...(Object.keys(labels).length > 0 ? { labels } : {}) });
        }
        if (result.items.length === 0 || page * result.pageSize >= result.total) break;
      }
      return options;
    },
  };
}

function createUnavailableIamService(): EnterpriseAdminIamService {
  const unavailable = async (): Promise<never> => {
    throw new EnterpriseAdminIamValidationError(getRuntimeMessages().iamUnavailable);
  };
  return {
    listUsers: unavailable,
    createUser: unavailable,
    updateUser: unavailable,
    deleteUser: unavailable,
    listRoles: unavailable,
    retrieveRole: unavailable,
    createRole: unavailable,
    updateRole: unavailable,
    deleteRole: unavailable,
    listRoleTemplates: unavailable,
    applyRoleTemplate: unavailable,
    listPermissions: unavailable,
    listPermissionResources: unavailable,
    listRolePermissions: unavailable,
    grantRolePermission: unavailable,
    revokeRolePermission: unavailable,
    retrieveRoleMenuPolicy: unavailable,
    replaceRoleMenuPolicy: unavailable,
    listRoleBindings: unavailable,
    createRoleBinding: unavailable,
    updateRoleBinding: unavailable,
    deleteRoleBinding: unavailable,
    listAuditEvents: unavailable,
    retrieveAuditEvent: unavailable,
    listEnterpriseOrders: unavailable,
    listOrganizationMembers: unavailable,
    listRolePrincipalCandidates: unavailable,
    listSeats: unavailable,
    assignSeat: unavailable,
    releaseSeat: unavailable,
    bulkReleaseSeats: unavailable,
    listSeatPolicies: unavailable,
    createSeatPolicy: unavailable,
    updateSeatPolicy: unavailable,
    deleteSeatPolicy: unavailable,
    listSeatBlacklist: unavailable,
    addSeatBlacklistEntry: unavailable,
    removeSeatBlacklistEntry: unavailable,
    exportSeats: unavailable,
    updateEnterpriseOrder: unavailable,
    subscribeEnterpriseOrder: unavailable,
    listEnterpriseApplications: unavailable,
    listOrderEvents: unavailable,
  };
}

function createUnavailableOrganizationPort(): OrganizationPort {
  const unavailable = async (): Promise<never> => {
    throw new Error(getRuntimeMessages().iamUnavailable);
  };
  return {
    listDepartments: unavailable,
    listDepartmentTemplates: unavailable,
    applyDepartmentTemplate: unavailable,
    listMembers: unavailable,
    createDepartment: unavailable,
    updateDepartment: unavailable,
    removeDepartment: unavailable,
    createMember: unavailable,
    updateMember: unavailable,
    removeMember: unavailable,
    addMemberToDepartment: unavailable,
    removeMemberFromDepartment: unavailable,
    setMemberStatus: unavailable,
    resetMemberPassword: unavailable,
    setMemberDepartments: unavailable,
    listOrganizationRoles: unavailable,
    setMemberRoles: unavailable,
    listOrganizationPositions: unavailable,
    setMemberPositions: unavailable,
  };
}

function createOrganizationRequiredPort(): OrganizationPort {
  const organizationRequired = async (): Promise<never> => {
    throw Object.assign(
      new Error(getRuntimeMessages().organizationLoginRequired),
      { code: 'ORGANIZATION_LOGIN_REQUIRED' as const },
    );
  };
  return {
    listDepartments: organizationRequired,
    listDepartmentTemplates: organizationRequired,
    applyDepartmentTemplate: organizationRequired,
    listMembers: organizationRequired,
    createDepartment: organizationRequired,
    updateDepartment: organizationRequired,
    removeDepartment: organizationRequired,
    createMember: organizationRequired,
    updateMember: organizationRequired,
    removeMember: organizationRequired,
    addMemberToDepartment: organizationRequired,
    removeMemberFromDepartment: organizationRequired,
    setMemberStatus: organizationRequired,
    resetMemberPassword: organizationRequired,
    setMemberDepartments: organizationRequired,
    listOrganizationRoles: organizationRequired,
    setMemberRoles: organizationRequired,
    listOrganizationPositions: organizationRequired,
    setMemberPositions: organizationRequired,
  };
}
