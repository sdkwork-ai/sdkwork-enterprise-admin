import {
  createEnterpriseAdminAgentsService,
  EnterpriseAdminAgentsValidationError,
  type EnterpriseAdminAgentsService,
} from '@sdkwork/enterprise-admin-pc-admin-agents';
import { createEnterpriseAdminSettingsConsolePort } from '@sdkwork/enterprise-admin-pc-admin-settings';
import {
  createEnterpriseAdminIamConsolePort,
  createEnterpriseAdminIamService,
  createEnterpriseAdminOrganizationPort,
  EnterpriseAdminIamValidationError,
  type EnterpriseAdminIamService,
} from '@sdkwork/enterprise-admin-pc-admin-iam';
import {
  getConsoleLocale,
  type ConsoleLocale,
  type ConsolePort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type OrganizationPort,
} from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUploadPort } from '@sdkwork/enterprise-admin-pc-shell';
import { appRuntimeZhCn } from '../i18n/zh-CN/enterprise/app/runtime.js';
import { appRuntimeEnUs } from '../i18n/en-US/enterprise/app/runtime.js';
import type { EnterpriseAdminAuthClients } from './enterpriseAdminAuth.js';

export interface EnterpriseAdminConsoleComposition {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly iamService: EnterpriseAdminIamService;
  readonly agentsService: EnterpriseAdminAgentsService;
}

export function createEnterpriseAdminConsoleComposition({
  driveClient,
  settingsClient,
  iamBackendClient,
  agentsBackendClient,
}: EnterpriseAdminAuthClients, runtime: EnterpriseAdminRuntimeStatus, organizationId: string): EnterpriseAdminConsoleComposition {
  const uploadPort = driveClient === null ? null : createDriveUploadPort(driveClient);
  const agentsService = agentsBackendClient === null
    ? createUnavailableAgentsService()
    : createEnterpriseAdminAgentsService({
        agents: agentsBackendClient.ai.agents,
        categories: agentsBackendClient.ai.agentCategories,
      }, uploadPort ?? undefined);
  const unavailableConsolePort = createUnavailableConsolePort();
  const iamService = iamBackendClient === null
    ? createUnavailableIamService()
    : createEnterpriseAdminIamService({
        users: iamBackendClient.iam.users,
        roles: iamBackendClient.iam.roles,
        permissions: iamBackendClient.iam.permissions,
        roleBindings: iamBackendClient.iam.roleBindings,
        auditEvents: iamBackendClient.iam.auditEvents,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        enterpriseGrants: iamBackendClient.iam.enterpriseGrants,
        enterpriseOrders: iamBackendClient.iam.enterpriseOrders,
        enterpriseSeats: iamBackendClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamBackendClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamBackendClient.iam.enterpriseSeatBlacklist,
      }, { organizationId });
  const organizationPort = iamBackendClient === null
    ? createUnavailableOrganizationPort()
    : createEnterpriseAdminOrganizationPort({
        departments: iamBackendClient.iam.departments,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        users: iamBackendClient.iam.users,
      }, organizationId);
  const iamConsolePort = iamBackendClient === null
    ? unavailableConsolePort
    : createEnterpriseAdminIamConsolePort(unavailableConsolePort, {
        users: iamBackendClient.iam.users,
        roles: iamBackendClient.iam.roles,
        permissions: iamBackendClient.iam.permissions,
        roleBindings: iamBackendClient.iam.roleBindings,
        auditEvents: iamBackendClient.iam.auditEvents,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        enterpriseGrants: iamBackendClient.iam.enterpriseGrants,
        enterpriseOrders: iamBackendClient.iam.enterpriseOrders,
        enterpriseSeats: iamBackendClient.iam.enterpriseSeats,
        enterpriseSeatPolicies: iamBackendClient.iam.enterpriseSeatPolicies,
        enterpriseSeatBlacklist: iamBackendClient.iam.enterpriseSeatBlacklist,
      }, { locale: getConsoleLocale });
  const settingsConsolePort = settingsClient === null
    ? createUnavailableSettingsConsolePort(iamConsolePort)
    : createEnterpriseAdminSettingsConsolePort(iamConsolePort, settingsClient.enterpriseAdmin.preferences);

  return {
    runtime,
    uploadPort,
    consolePort: settingsConsolePort,
    organizationPort,
    iamService,
    agentsService,
  };
}

export function localizeEnterpriseAdminRuntimeStatus(
  runtime: EnterpriseAdminRuntimeStatus,
  locale: ConsoleLocale,
): EnterpriseAdminRuntimeStatus {
  const messages = locale === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
  const details: Readonly<Record<string, readonly [string, string]>> = {
    iam: [messages.iamConfigured, messages.iamUnconfigured],
    'iam-backend': [messages.iamBackendConfigured, messages.iamBackendUnconfigured],
    'agents-backend': [messages.agentsBackendConfigured, messages.agentsBackendUnconfigured],
    messaging: [messages.messagingConfigured, messages.messagingUnconfigured],
    'settings-backend': [messages.settingsBackendConfigured, messages.settingsBackendUnconfigured],
    appbase: [messages.appbaseConfigured, messages.appbaseUnconfigured],
    drive: [messages.driveConfigured, messages.driveUnconfigured],
  };
  return {
    ...runtime,
    components: runtime.components.map((component) => {
      const detail = details[component.id];
      if (detail === undefined) return component;
      return { ...component, detail: component.availability === 'ready' ? detail[0] : detail[1] };
    }),
  };
}

function getRuntimeMessages() {
  return getConsoleLocale() === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
}

function createConsoleUnavailableError(messageKey: 'settingsUnavailable' | 'collectionUnavailable'): Error & { readonly code: 'SERVER_FAILED' } {
  return Object.assign(
    new Error(getRuntimeMessages()[messageKey]),
    { code: 'SERVER_FAILED' as const },
  );
}

function createUnavailableConsolePort(): ConsolePort {
  const unavailable = async (): Promise<never> => {
    throw createConsoleUnavailableError('collectionUnavailable');
  };
  return {
    list: unavailable,
    create: unavailable,
    update: unavailable,
    remove: unavailable,
    readSettings: async () => { throw createConsoleUnavailableError('settingsUnavailable'); },
    saveSettings: async () => { throw createConsoleUnavailableError('settingsUnavailable'); },
    describeCollection: () => undefined,
  };
}

function createUnavailableSettingsConsolePort(delegate: ConsolePort): ConsolePort {
  const unavailable = async (): Promise<never> => {
    throw createConsoleUnavailableError('settingsUnavailable');
  };
  return {
    ...delegate,
    readSettings: unavailable,
    saveSettings: unavailable,
  };
}

function createUnavailableAgentsService(): EnterpriseAdminAgentsService {
  const unavailable = async (): Promise<never> => {
    throw new EnterpriseAdminAgentsValidationError(getRuntimeMessages().agentsUnavailable);
  };
  return {
    list: unavailable,
    retrieve: unavailable,
    create: unavailable,
    update: unavailable,
    archive: unavailable,
    restore: unavailable,
    setStatus: unavailable,
    listCategories: unavailable,
    uploadLocalPackage: unavailable,
    preview: unavailable,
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
    listPermissions: unavailable,
    listPermissionResources: unavailable,
    listRolePermissions: unavailable,
    grantRolePermission: unavailable,
    revokeRolePermission: unavailable,
    listRoleBindings: unavailable,
    createRoleBinding: unavailable,
    updateRoleBinding: unavailable,
    deleteRoleBinding: unavailable,
    listAuditEvents: unavailable,
    listEnterpriseOrders: unavailable,
    listOrganizationMembers: unavailable,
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
  };
}

function createUnavailableOrganizationPort(): OrganizationPort {
  const unavailable = async (): Promise<never> => {
    throw new Error(getRuntimeMessages().iamUnavailable);
  };
  return {
    listDepartments: unavailable,
    listMembers: unavailable,
    createDepartment: unavailable,
    updateDepartment: unavailable,
    removeDepartment: unavailable,
    createMember: unavailable,
    updateMember: unavailable,
    removeMember: unavailable,
    addMemberToDepartment: unavailable,
    removeMemberFromDepartment: unavailable,
  };
}
