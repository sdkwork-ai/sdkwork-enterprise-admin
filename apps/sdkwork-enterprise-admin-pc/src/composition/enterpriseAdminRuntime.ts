import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import { createClient as createEnterpriseAdminBackendClient, type SdkworkBackendClient } from '@sdkwork/enterprise-admin-backend-sdk';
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
import { createClient as createAgentsBackendClient, type SdkworkBackendClient as AgentsBackendClient } from '@sdkwork/agents-backend-sdk';
import { createSdkworkIamRuntimeAuthController, type SdkworkAuthController } from '@sdkwork/auth-pc-react';
import { createDriveAppClient, type SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import { createClient as createIamBackendClient, type SdkworkBackendClient as IamBackendClient } from '@sdkwork/iam-backend-sdk';
import {
  createRuntimeComponentStatus,
  getConsoleLocale,
  normalizeOptionalText,
  type DriveUploadPort,
  type ConsoleLocale,
  type ConsolePort,
  type OrganizationPort,
  type EnterpriseAdminRuntimeStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUploadPort, createLocalConsoleService } from '@sdkwork/enterprise-admin-pc-shell';
import { readAppRuntimeEnvironment, toIamEnvironment } from '../appbase/runtime';
import { appRuntimeZhCn } from '../i18n/zh-CN/enterprise/app/runtime.js';
import { appRuntimeEnUs } from '../i18n/en-US/enterprise/app/runtime.js';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import { createEnterpriseAdminAuthSessionStore } from './authSession';

export { toIamEnvironment } from '../appbase/runtime';

export interface EnterpriseAdminComposition {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly authRuntime: SdkworkAppbasePcAuthRuntimeComposition | null;
  readonly authController: SdkworkAuthController | null;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly iamService: EnterpriseAdminIamService;
  readonly agentsService: EnterpriseAdminAgentsService;
}

export function createEnterpriseAdminComposition(): EnterpriseAdminComposition {
  const environment = readAppRuntimeEnvironment();
  const messages = getRuntimeMessages();
  const apiBaseUrl = normalizeOptionalText(environment.apiBaseUrl);
  const backendApiBaseUrl = normalizeOptionalText(environment.backendApiBaseUrl);
  const backendClient = backendApiBaseUrl === null ? null : createBackendClient(backendApiBaseUrl);
  const iamBackendClient = backendApiBaseUrl === null ? null : createIamClient(backendApiBaseUrl);
  const agentsBackendClient = backendApiBaseUrl === null ? null : createAgentsClient(backendApiBaseUrl);
  const driveClient = apiBaseUrl === null ? null : createDriveClient(apiBaseUrl);
  const uploadPort = driveClient === null ? null : createDriveUploadPort(driveClient);
  const agentsService = agentsBackendClient === null
    ? createUnavailableAgentsService()
    : createEnterpriseAdminAgentsService({
        agents: agentsBackendClient.ai.agents,
        categories: agentsBackendClient.ai.agentCategories,
      }, uploadPort ?? undefined);
  const localConsolePort = createLocalConsoleService({ locale: getConsoleLocale });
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
      });
  const organizationPort = iamBackendClient === null
    ? createUnavailableOrganizationPort()
    : createEnterpriseAdminOrganizationPort({
        organizations: iamBackendClient.iam.organizations,
        departments: iamBackendClient.iam.departments,
        organizationMemberships: iamBackendClient.iam.organizationMemberships,
        users: iamBackendClient.iam.users,
      });
  const iamConsolePort = iamBackendClient === null
    ? localConsolePort
    : createEnterpriseAdminIamConsolePort(localConsolePort, {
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
  const settingsConsolePort = backendClient === null
    ? localConsolePort
    : createEnterpriseAdminSettingsConsolePort(iamConsolePort, backendClient.enterpriseAdmin.preferences);
  const consolePort = settingsConsolePort;
  const authRuntime = apiBaseUrl === null ? null : createAuthRuntime(apiBaseUrl, driveClient, backendClient, iamBackendClient, agentsBackendClient, environment);
  const authController = authRuntime === null
    ? null
    : createSdkworkIamRuntimeAuthController({ getRuntime: () => authRuntime.runtime });

  return {
    runtime: {
      profile: environment.profile,
      environment: environment.environment,
      apiBaseUrl,
      components: [
        createRuntimeComponentStatus({
          id: 'iam',
          label: 'IAM',
          available: authRuntime !== null,
          configuredDetail: messages.iamConfigured,
          unconfiguredDetail: messages.iamUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'iam-backend',
          label: 'IAM Backend',
          available: iamBackendClient !== null,
          configuredDetail: messages.iamBackendConfigured,
          unconfiguredDetail: messages.iamBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'agents-backend',
          label: 'Agents Backend',
          available: agentsBackendClient !== null,
          configuredDetail: messages.agentsBackendConfigured,
          unconfiguredDetail: messages.agentsBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'enterprise-backend',
          label: 'Enterprise Backend',
          available: backendClient !== null,
          configuredDetail: messages.enterpriseBackendConfigured,
          unconfiguredDetail: messages.enterpriseBackendUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'appbase',
          label: 'Appbase',
          available: true,
          configuredDetail: messages.appbaseConfigured,
          unconfiguredDetail: messages.appbaseUnconfigured,
        }),
        createRuntimeComponentStatus({
          id: 'drive',
          label: 'Drive',
          available: driveClient !== null,
          configuredDetail: messages.driveConfigured,
          unconfiguredDetail: messages.driveUnconfigured,
        }),
      ],
    },
    uploadPort,
    authRuntime,
    authController,
    consolePort,
    organizationPort,
    iamService,
    agentsService,
  };
}

function getRuntimeMessages() {
  return getConsoleLocale() === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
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
    'enterprise-backend': [messages.enterpriseBackendConfigured, messages.enterpriseBackendUnconfigured],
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

function configureSdkLocale(client: { readonly http: object }): void {
  if (!('setLocaleProvider' in client.http) || typeof client.http.setLocaleProvider !== 'function') {
    throw new Error('The configured SDK does not support runtime locales.');
  }
  client.http.setLocaleProvider(getConsoleLocale);
}

function createBackendClient(baseUrl: string): SdkworkBackendClient {
  const client = createEnterpriseAdminBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createIamClient(baseUrl: string): IamBackendClient {
  const client = createIamBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createAgentsClient(baseUrl: string): AgentsBackendClient {
  const client = createAgentsBackendClient({
    baseUrl,
    authMode: 'dual-token',
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createDriveClient(baseUrl: string): SdkworkDriveAppClient {
  const client = createDriveAppClient({
    baseUrl,
    tokenManager: sessionTokenManager,
  });
  configureSdkLocale(client);
  return client;
}

function createAuthRuntime(
  baseUrl: string,
  driveClient: SdkworkDriveAppClient | null,
  backendClient: SdkworkBackendClient | null,
  iamBackendClient: IamBackendClient | null,
  agentsBackendClient: AgentsBackendClient | null,
  environment: ReturnType<typeof readAppRuntimeEnvironment>,
): SdkworkAppbasePcAuthRuntimeComposition {
  return createSdkworkAppbasePcAuthRuntime({
    app: {
      appId: 'sdkwork-enterprise-admin',
      deploymentMode: environment.profile === 'cloud' ? 'saas' : 'local',
      environment: toIamEnvironment(environment.environment),
      platform: 'pc',
    },
    baseUrls: { appbaseAppApiBaseUrl: baseUrl },
    tokenManager: sessionTokenManager,
    localeProvider: getConsoleLocale,
    sessionBridge: createEnterpriseAdminAuthSessionStore(),
    sdkClients: [driveClient, backendClient, iamBackendClient, agentsBackendClient].filter(
      (client): client is SdkworkDriveAppClient | SdkworkBackendClient | IamBackendClient | AgentsBackendClient => client !== null,
    ),
    sessionAuth: true,
  });
}
