import {
  getConsoleLocale,
  type ConsolePort,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  createEnterpriseAdminIamConsolePort,
} from '@sdkwork/enterprise-admin-pc-admin-iam';
import {
  createEnterpriseAdminSettingsConsolePort,
} from '@sdkwork/enterprise-admin-pc-admin-settings';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';
import { getRuntimeMessages } from '../runtimeMessages.js';

type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;
type SettingsClient = NonNullable<EnterpriseAdminAuthClients['settingsClient']>;

export function createLazyConsolePortBundle(input: {
  readonly iamClient: IamClient | null;
  readonly settingsClient: SettingsClient | null;
  readonly organizationId: string;
}): ConsolePort {
  const { iamClient, settingsClient } = input;
  const unavailable = createUnavailableConsolePort();
  const iamConsolePort = iamClient === null
    ? unavailable
    : createEnterpriseAdminIamConsolePort(unavailable, {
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
      }, { locale: getConsoleLocale });
  return settingsClient === null
    ? createUnavailableSettingsConsolePort(iamConsolePort)
    : createEnterpriseAdminSettingsConsolePort(iamConsolePort, settingsClient.enterpriseAdmin.preferences);
}

function getMessages() {
  return getRuntimeMessages();
}

function createConsoleUnavailableError(messageKey: 'settingsUnavailable' | 'collectionUnavailable'): Error & { readonly code: 'SERVER_FAILED' } {
  return Object.assign(
    new Error(getMessages()[messageKey]),
    { code: 'SERVER_FAILED' as const },
  );
}

export function createUnavailableConsolePort(): ConsolePort {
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

export function createUnavailableSettingsConsolePort(delegate: ConsolePort): ConsolePort {
  const unavailable = async (): Promise<never> => {
    throw createConsoleUnavailableError('settingsUnavailable');
  };
  return {
    ...delegate,
    readSettings: unavailable,
    saveSettings: unavailable,
  };
}
