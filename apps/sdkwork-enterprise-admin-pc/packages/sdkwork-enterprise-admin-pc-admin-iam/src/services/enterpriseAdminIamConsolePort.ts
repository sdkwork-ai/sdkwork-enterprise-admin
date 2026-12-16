import type {
  ConsoleCollectionCapabilities,
  ConsoleCollectionId,
  ConsoleListQuery,
  ConsoleListResult,
  ConsolePort,
  ConsoleRecord,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  createEnterpriseAdminIamService,
  EnterpriseAdminIamValidationError,
  toIamCollectionQuery,
  toIamRoleRecord,
  toIamUserRecord,
  type EnterpriseAdminIamServiceApis,
  type IamRoleCreateCommand,
  type IamRoleUpdateCommand,
  type IamUserCreateCommand,
  type IamUserStatus,
  type IamUserUpdateCommand,
} from './enterpriseAdminIamService.ts';
import type { IamLocale } from '../i18n.js';

const IAM_COLLECTIONS = new Set<ConsoleCollectionId>(['accounts', 'roles', 'admin-logs']);

const userCapabilities: ConsoleCollectionCapabilities = {
  source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
  canSearch: true, canFilterStatus: true, canFilterCategory: false,
};
const roleCapabilities: ConsoleCollectionCapabilities = {
  source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
  canSearch: true, canFilterStatus: false, canFilterCategory: false,
};
const auditCapabilities: ConsoleCollectionCapabilities = {
  source: 'backend', canCreate: false, canUpdate: false, canRemove: false,
  canSearch: true, canFilterStatus: false, canFilterCategory: false,
};

function optionalCommandText(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized === undefined || normalized.length === 0 ? undefined : normalized;
}

function createUserCommand(values: Readonly<Record<string, string>>): IamUserCreateCommand {
  const email = optionalCommandText(values.email);
  const phone = optionalCommandText(values.phone ?? values.meta1);
  const initialPassword = values.initialPassword;
  return {
    username: values.username?.trim() || values.subtitle?.trim() || '',
    displayName: values.title?.trim() || '',
    ...(email !== undefined ? { email } : {}),
    ...(phone !== undefined ? { phone } : {}),
    ...(initialPassword !== undefined && initialPassword.length > 0 ? { initialPassword } : {}),
  };
}

function userStatus(status: ConsoleRecord['status']): IamUserStatus | undefined {
  if (status === 'inactive') return 'disabled';
  if (status === 'error') return 'banned';
  if (status === 'expired') return 'locked';
  if (status === 'active') return 'active';
  return undefined;
}

function updateUserCommand(record: ConsoleRecord, values: Readonly<Record<string, string>>): IamUserUpdateCommand {
  const email = optionalCommandText(values.email);
  const phone = optionalCommandText(values.phone);
  const status = userStatus(record.status);
  const initialPassword = values.initialPassword;
  return {
    username: values.subtitle?.trim() || record.subtitle,
    displayName: values.title?.trim() || record.title,
    ...(status !== undefined ? { status } : {}),
    ...(email !== undefined && email.length > 0 ? { email } : {}),
    ...(phone !== undefined && phone.length > 0 ? { phone } : {}),
    ...(initialPassword !== undefined && initialPassword.length > 0 ? { initialPassword } : {}),
  };
}

function createRoleCommand(values: Readonly<Record<string, string>>): IamRoleCreateCommand {
  return {
    nameEn: values.title?.trim() || '',
    nameZh: values.titleZh?.trim() || values.roleNameZh?.trim() || '',
    code: values.code?.trim() || values.subtitle?.trim() || '',
  };
}

function updateRoleCommand(record: ConsoleRecord, values: Readonly<Record<string, string>>): IamRoleUpdateCommand {
  const status = record.status === 'inactive' ? 'disabled' : record.status === 'active' ? 'active' : undefined;
  const nameZh = optionalCommandText(values.titleZh ?? values.roleNameZh);
  return {
    code: values.subtitle?.trim() || record.subtitle,
    nameEn: values.title?.trim() || record.title,
    ...(nameZh !== undefined ? { nameZh } : {}),
    ...(status !== undefined ? { status } : {}),
  };
}

function assertMutationSupported(collectionId: ConsoleCollectionId): void {
  if (collectionId === 'admin-logs') {
    throw new EnterpriseAdminIamValidationError('IAM audit logs are read-only; they cannot be created, modified, or deleted.');
  }
}

export interface EnterpriseAdminIamConsolePortOptions {
  readonly locale?: () => IamLocale;
}

export function createEnterpriseAdminIamConsolePort(
  delegate: ConsolePort,
  apis: EnterpriseAdminIamServiceApis,
  options: EnterpriseAdminIamConsolePortOptions = {},
): ConsolePort {
  const service = createEnterpriseAdminIamService(apis);
  const locale = (): IamLocale => options.locale?.() ?? 'zh-CN';
  const collectionById = new Map<string, ConsoleCollectionId>();

  const list = async (query: ConsoleListQuery): Promise<ConsoleListResult> => {
    if (query.collectionId === 'roles') {
      const result = await service.listRoles(toIamCollectionQuery(query));
      const items = result.items.map((role) => toIamRoleRecord(role, locale()));
      for (const item of items) collectionById.set(item.id, query.collectionId);
      return { ...result, items };
    }
    const result = query.collectionId === 'accounts'
      ? await service.listUsers(toIamCollectionQuery(query))
      : await service.listAuditEvents(toIamCollectionQuery(query));
    for (const item of result.items) collectionById.set(item.id, query.collectionId);
    return result;
  };

  return {
    list(query) {
      return IAM_COLLECTIONS.has(query.collectionId) ? list(query) : delegate.list(query);
    },
    async create(collectionId, values) {
      if (!IAM_COLLECTIONS.has(collectionId)) return delegate.create(collectionId, values);
      assertMutationSupported(collectionId);
      const normalized = values;
      const record = collectionId === 'accounts'
        ? toIamUserRecord(await service.createUser(createUserCommand(normalized)))
        : toIamRoleRecord(await service.createRole(createRoleCommand(normalized)), locale());
      collectionById.set(record.id, collectionId);
      return record;
    },
    async update(record, values = {}) {
      const collectionId = collectionById.get(record.id);
      if (collectionId === undefined) {
        throw new EnterpriseAdminIamValidationError('The collection context for this IAM record was not found. Refresh and retry.');
      }
      assertMutationSupported(collectionId);
      const changes: Readonly<Record<string, string>> = {
        ...values,
        title: values.title ?? record.title,
        subtitle: values.subtitle ?? record.subtitle,
        email: values.email ?? record.meta[0] ?? '',
        phone: values.phone ?? values.meta1 ?? record.meta[1] ?? '',
      };
      return collectionId === 'accounts'
        ? toIamUserRecord(await service.updateUser(record.id, updateUserCommand(record, changes)))
        : toIamRoleRecord(await service.updateRole(record.id, updateRoleCommand(record, changes)), locale());
    },
    async remove(collectionId, ids) {
      if (!IAM_COLLECTIONS.has(collectionId)) return delegate.remove(collectionId, ids);
      assertMutationSupported(collectionId);
      for (const id of ids) {
        if (collectionId === 'accounts') await service.deleteUser(id);
        else await service.deleteRole(id);
        collectionById.delete(id);
      }
    },
    readSettings: () => delegate.readSettings(),
    saveSettings: (values) => delegate.saveSettings(values),
    describeCollection(collectionId) {
      if (collectionId === 'accounts') return userCapabilities;
      if (collectionId === 'roles') return roleCapabilities;
      if (collectionId === 'admin-logs') return auditCapabilities;
      return delegate.describeCollection?.(collectionId);
    },
  };
}
