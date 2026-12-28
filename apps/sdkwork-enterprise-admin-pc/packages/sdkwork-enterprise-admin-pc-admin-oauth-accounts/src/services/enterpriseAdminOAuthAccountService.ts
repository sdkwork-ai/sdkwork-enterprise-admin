import type {
  AppbaseOperationCommand,
  SdkworkBackendClient as IamBackendClient,
} from '@sdkwork/iam-backend-sdk';

/**
 * Enterprise OAuth account center service.
 *
 * Owning module: `sdkwork-iam` — the unified `iam_oauth_resource_account`
 * aggregate (kind `official_account` / `mini_program`) and the login
 * integrations (`iam_oauth_integration`). The generated
 * `@sdkwork/iam-backend-sdk` publishes both namespaces on `client.iamOauth`.
 *
 * The create path mirrors the CloudRouter OAuth account center's one-click
 * setup: reuse (or create) the matching WeChat login integration, then create
 * the resource account linked to it. Tenant / organization scope is resolved by
 * the owning server from the verified credential; the console never sends its
 * own id. Account maintenance operations are tenant-member operations (they
 * require only a signed-in member on the IAM surface), so no extra permission
 * code is introduced.
 */

export const ENTERPRISE_ADMIN_OAUTH_ACCOUNT_KINDS = ['official_account', 'mini_program'] as const;
export type EnterpriseAdminOAuthAccountKind = (typeof ENTERPRISE_ADMIN_OAUTH_ACCOUNT_KINDS)[number];

export const ENTERPRISE_ADMIN_OAUTH_ACCOUNT_TYPES = ['service', 'subscription'] as const;
export type EnterpriseAdminOAuthAccountType = (typeof ENTERPRISE_ADMIN_OAUTH_ACCOUNT_TYPES)[number];

export const ENTERPRISE_ADMIN_OAUTH_KIND_PROVIDERS: Readonly<Record<
  EnterpriseAdminOAuthAccountKind,
  { readonly providerCode: string; readonly surfaceKind: string; readonly codePrefix: string; readonly integrationPrefix: string }
>> = {
  official_account: {
    providerCode: 'wechat',
    surfaceKind: 'web',
    codePrefix: 'oa',
    integrationPrefix: 'official-account',
  },
  mini_program: {
    providerCode: 'wechat_mini_program',
    surfaceKind: 'mini_program',
    codePrefix: 'mini',
    integrationPrefix: 'mini-program',
  },
};

/** Normalized console projection of an `iam_oauth_resource_account` row. */
export interface EnterpriseAdminOAuthAccount {
  readonly id: string;
  readonly integrationId: string;
  readonly providerCode: string;
  readonly resourceAccountCode: string;
  readonly resourceAccountKind: EnterpriseAdminOAuthAccountKind;
  readonly displayName: string;
  readonly providerAccountId: string;
  readonly providerAccountType: string | null;
  readonly providerAccountOriginalId: string | null;
  readonly accessMode: string;
  readonly enabled: boolean;
  readonly status: string;
  readonly authorizationStatus: string | null;
  readonly verificationStatus: string | null;
  readonly lastVerifiedAt: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface EnterpriseAdminOAuthAccountsQuery {
  readonly kind: EnterpriseAdminOAuthAccountKind;
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly enabled?: boolean;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminOAuthAccountsPage {
  readonly items: readonly EnterpriseAdminOAuthAccount[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly hasMore: boolean;
  /** True when the bounded server scan stopped before every page was read. */
  readonly truncated: boolean;
}

export interface EnterpriseAdminOAuthAccountCreateInput {
  readonly kind: EnterpriseAdminOAuthAccountKind;
  readonly displayName: string;
  readonly appId: string;
  readonly appSecret: string;
  readonly accountType?: EnterpriseAdminOAuthAccountType | null;
  readonly originalId?: string | null;
  readonly redirectUri?: string | null;
  readonly enabled: boolean;
}

export interface EnterpriseAdminOAuthAccountUpdateInput {
  readonly displayName: string;
  readonly appId: string;
  /** Empty keeps the stored provider client secret untouched. */
  readonly appSecret?: string | null;
  readonly accountType?: EnterpriseAdminOAuthAccountType | null;
  readonly originalId?: string | null;
  readonly enabled: boolean;
}

export interface EnterpriseAdminOAuthAccountApis {
  readonly resourceAccounts: Pick<
    IamBackendClient['iamOauth']['iam']['oauth']['resourceAccounts'],
    'list' | 'create' | 'update' | 'delete'
  >;
  readonly integrations: Pick<
    IamBackendClient['iamOauth']['iam']['oauth']['integrations'],
    'list' | 'create' | 'update'
  >;
}

export interface EnterpriseAdminOAuthAccountService {
  listAccounts(query: EnterpriseAdminOAuthAccountsQuery): Promise<EnterpriseAdminOAuthAccountsPage>;
  createAccount(input: EnterpriseAdminOAuthAccountCreateInput): Promise<EnterpriseAdminOAuthAccount>;
  updateAccount(
    accountId: string,
    integrationId: string,
    input: EnterpriseAdminOAuthAccountUpdateInput,
  ): Promise<EnterpriseAdminOAuthAccount>;
  setAccountEnabled(account: EnterpriseAdminOAuthAccount, enabled: boolean): Promise<void>;
  deleteAccount(accountId: string): Promise<void>;
}

export type EnterpriseAdminOAuthAccountServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'DUPLICATE_APP_ID'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminOAuthAccountValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_OAUTH_ACCOUNT_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminOAuthAccountValidationError';
  }
}

export class EnterpriseAdminOAuthAccountServiceError extends Error {
  readonly code: EnterpriseAdminOAuthAccountServiceErrorCode;

  constructor(code: EnterpriseAdminOAuthAccountServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminOAuthAccountServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toOAuthAccountError(
  reason: unknown,
): EnterpriseAdminOAuthAccountValidationError | EnterpriseAdminOAuthAccountServiceError {
  if (reason instanceof EnterpriseAdminOAuthAccountValidationError || reason instanceof EnterpriseAdminOAuthAccountServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminOAuthAccountServiceError('AUTH_REQUIRED', 'The current session has no valid access token.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminOAuthAccountServiceError('PERMISSION_DENIED', 'The current account cannot manage OAuth accounts.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminOAuthAccountServiceError('NOT_FOUND', 'The OAuth account does not exist or was removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminOAuthAccountServiceError('VALIDATION_FAILED', 'The OAuth account request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminOAuthAccountServiceError('CONFLICT', 'The OAuth account conflicts with an existing account or integration.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminOAuthAccountServiceError('NETWORK_FAILED', 'The IAM service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminOAuthAccountServiceError('TIMEOUT', 'The IAM service timed out.', reason);
  }
  return new EnterpriseAdminOAuthAccountServiceError('SERVER_FAILED', 'The IAM service is temporarily unavailable.', reason);
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toOAuthAccountError(reason);
  }
}

type UnknownRecord = Readonly<Record<string, unknown>>;

function asRecord(value: unknown): UnknownRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new EnterpriseAdminOAuthAccountValidationError('The OAuth account response is malformed.');
  }
  return value as UnknownRecord;
}

function pick(record: UnknownRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function pickString(record: UnknownRecord, ...keys: string[]): string | undefined {
  const value = pick(record, ...keys);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function pickBoolean(record: UnknownRecord, ...keys: string[]): boolean | undefined {
  const value = pick(record, ...keys);
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'enabled', 'active'].includes(normalized)) return true;
    if (['0', 'false', 'disabled', 'inactive'].includes(normalized)) return false;
  }
  return undefined;
}

function requiredText(value: string | undefined | null, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminOAuthAccountValidationError(`${field} is required.`);
  }
  return value.trim();
}

function optionalText(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function positiveInteger(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  return fallback;
}

function assertKind(value: unknown): EnterpriseAdminOAuthAccountKind {
  if (value === 'official_account' || value === 'mini_program') return value;
  throw new EnterpriseAdminOAuthAccountValidationError('kind must be official_account or mini_program.');
}

function assertAccountType(
  kind: EnterpriseAdminOAuthAccountKind,
  value: string | null | undefined,
): EnterpriseAdminOAuthAccountType | undefined {
  if (kind !== 'official_account') return undefined;
  const normalized = optionalText(value);
  if (normalized === undefined) return 'service';
  if (normalized === 'service' || normalized === 'subscription') return normalized;
  throw new EnterpriseAdminOAuthAccountValidationError('accountType must be service or subscription.');
}

function normalizeOriginalId(value: string | null | undefined): string | undefined {
  const normalized = optionalText(value);
  if (normalized === undefined) return undefined;
  if (!/^gh_[A-Za-z0-9]+$/u.test(normalized)) {
    throw new EnterpriseAdminOAuthAccountValidationError('originalId must look like gh_xxxxxxxxxxxx.');
  }
  return normalized;
}

/** Normalize one raw `iam_oauth_resource_account` record into the console projection. */
export function normalizeEnterpriseAdminOAuthAccount(value: unknown): EnterpriseAdminOAuthAccount {
  const record = asRecord(value);
  const kind = pickString(record, 'resourceAccountKind', 'resource_account_kind');
  if (kind !== 'official_account' && kind !== 'mini_program') {
    throw new EnterpriseAdminOAuthAccountValidationError('The OAuth resource account kind is unknown.');
  }
  const id = pickString(record, 'id', 'resourceAccountId', 'resource_account_id');
  if (id === undefined) {
    throw new EnterpriseAdminOAuthAccountValidationError('The OAuth resource account id is missing.');
  }
  return {
    id,
    integrationId: pickString(record, 'integrationId', 'integration_id') ?? '',
    providerCode: pickString(record, 'providerCode', 'provider_code') ?? '',
    resourceAccountCode: pickString(record, 'resourceAccountCode', 'resource_account_code') ?? '',
    resourceAccountKind: kind,
    displayName: pickString(record, 'displayName', 'display_name') ?? '',
    providerAccountId: pickString(record, 'providerAccountId', 'provider_account_id') ?? '',
    providerAccountType: pickString(record, 'providerAccountType', 'provider_account_type') ?? null,
    providerAccountOriginalId: pickString(record, 'providerAccountOriginalId', 'provider_account_original_id') ?? null,
    accessMode: pickString(record, 'accessMode', 'access_mode') ?? '',
    enabled: pickBoolean(record, 'enabled') ?? false,
    status: pickString(record, 'status') ?? '',
    authorizationStatus: pickString(record, 'authorizationStatus', 'authorization_status') ?? null,
    verificationStatus: pickString(record, 'verificationStatus', 'verification_status') ?? null,
    lastVerifiedAt: pickString(record, 'lastVerifiedAt', 'last_verified_at') ?? null,
    createdAt: pickString(record, 'createdAt', 'created_at') ?? null,
    updatedAt: pickString(record, 'updatedAt', 'updated_at') ?? null,
  };
}

function pageItems(result: unknown): readonly unknown[] {
  const record = result as UnknownRecord | null | undefined;
  const items = record === null || record === undefined ? undefined : record.items;
  if (!Array.isArray(items)) {
    throw new EnterpriseAdminOAuthAccountValidationError('The OAuth account list response is malformed.');
  }
  return items;
}

function pageHasMore(result: unknown, fallback: boolean): boolean {
  const record = result as UnknownRecord | null | undefined;
  const pageInfo = record === null || record === undefined ? undefined : record.pageInfo;
  if (typeof pageInfo === 'object' && pageInfo !== null && typeof Reflect.get(pageInfo, 'hasMore') === 'boolean') {
    return Reflect.get(pageInfo, 'hasMore') === true;
  }
  return fallback;
}

function pageTotal(result: unknown, fallback: number): number {
  const record = result as UnknownRecord | null | undefined;
  const pageInfo = record === null || record === undefined ? undefined : record.pageInfo;
  if (typeof pageInfo !== 'object' || pageInfo === null) return fallback;
  const raw = Reflect.get(pageInfo, 'totalItems') ?? Reflect.get(pageInfo, 'total');
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) return raw;
  if (typeof raw === 'string' && /^\d+$/u.test(raw.trim())) {
    const parsed = Number(raw.trim());
    return Number.isSafeInteger(parsed) ? parsed : fallback;
  }
  return fallback;
}

function integrationRecordId(value: unknown): string | undefined {
  const record = asRecord(value);
  return pickString(record, 'id', 'integrationId', 'integration_id');
}

function integrationMatches(value: unknown, providerCode: string, appId: string): boolean {
  const record = asRecord(value);
  return pickString(record, 'providerCode', 'provider_code') === providerCode
    && (pickString(record, 'providerClientId', 'provider_client_id', 'providerAccountId', 'provider_account_id') === appId);
}

export function createEnterpriseAdminOAuthAccountService(
  apis: EnterpriseAdminOAuthAccountApis,
): EnterpriseAdminOAuthAccountService {
  const resourceAccounts = apis.resourceAccounts;
  const integrations = apis.integrations;
  const SERVER_PAGE_SIZE = 200;

  const findIntegration = async (providerCode: string, appId: string): Promise<string | undefined> => {
    const result = await request(() => integrations.list({ page: 1, pageSize: SERVER_PAGE_SIZE, q: providerCode }));
    for (const raw of pageItems(result)) {
      if (integrationMatches(raw, providerCode, appId)) return integrationRecordId(raw);
    }
    return undefined;
  };

  const findDuplicateAccount = async (providerCode: string, appId: string): Promise<boolean> => {
    const result = await request(() => resourceAccounts.list({ page: 1, pageSize: SERVER_PAGE_SIZE, q: appId }));
    for (const raw of pageItems(result)) {
      const record = asRecord(raw);
      if (pickString(record, 'providerCode', 'provider_code') === providerCode
        && pickString(record, 'providerAccountId', 'provider_account_id') === appId) {
        return true;
      }
    }
    return false;
  };

  return {
    async listAccounts(query) {
      const kind = assertKind(query.kind);
      const page = positiveInteger(query.page, 1);
      const pageSize = Math.min(200, positiveInteger(query.pageSize, 20));
      const q = query.q?.trim();
      const result = await request(() => resourceAccounts.list(
        {
          page,
          pageSize,
          resourceAccountKind: kind,
          ...(q === undefined || q.length === 0 ? {} : { q }),
          ...(query.enabled === undefined ? {} : { enabled: query.enabled ? '1' : '0' }),
        },
        query.signal === undefined ? undefined : { signal: query.signal },
      ));
      const items = pageItems(result).map(normalizeEnterpriseAdminOAuthAccount);
      const total = pageTotal(result, items.length);
      return {
        items,
        page,
        pageSize,
        total,
        hasMore: pageHasMore(result, page * pageSize < total),
        truncated: false,
      };
    },

    async createAccount(input) {
      const kind = assertKind(input.kind);
      const displayName = requiredText(input.displayName, 'displayName');
      const appId = requiredText(input.appId, 'appId');
      const appSecret = requiredText(input.appSecret, 'appSecret');
      const accountType = assertAccountType(kind, input.accountType);
      const originalId = kind === 'official_account' ? normalizeOriginalId(input.originalId) : undefined;
      const redirectUri = optionalText(input.redirectUri);
      const enabled = input.enabled !== false;
      const provider = ENTERPRISE_ADMIN_OAUTH_KIND_PROVIDERS[kind];
      const { providerCode, surfaceKind, codePrefix, integrationPrefix } = provider;

      if (await findDuplicateAccount(providerCode, appId)) {
        throw new EnterpriseAdminOAuthAccountServiceError(
          'DUPLICATE_APP_ID',
          `An OAuth account with AppID ${appId} already exists for provider ${providerCode}.`,
          undefined,
        );
      }

      let integrationId = await findIntegration(providerCode, appId);
      if (integrationId === undefined) {
        const created = await request(() => integrations.create({
          integrationCode: `${integrationPrefix}-${appId}`,
          displayName,
          providerCode,
          providerClientId: appId,
          providerClientSecret: appSecret,
          ...(redirectUri === undefined ? {} : { redirectUri }),
          surfaceKind,
          enabled,
        }));
        integrationId = integrationRecordId(created);
        if (integrationId === undefined) {
          throw new EnterpriseAdminOAuthAccountValidationError('The integration create response is malformed.');
        }
      } else {
        const patch: AppbaseOperationCommand = {
          enabled,
          ...(redirectUri === undefined ? {} : { redirectUri }),
        };
        await request(() => integrations.update(integrationId as string, patch));
      }

      const created = await request(() => resourceAccounts.create({
        integrationId,
        providerCode,
        resourceAccountCode: `${codePrefix}-${appId}`,
        resourceAccountKind: kind,
        displayName,
        providerAccountId: appId,
        ...(accountType === undefined ? {} : { providerAccountType: accountType }),
        ...(originalId === undefined ? {} : { providerAccountOriginalId: originalId }),
        accessMode: 'operator_managed',
        enabled,
        ...(redirectUri === undefined ? {} : { config: { redirectUri } }),
      }));
      return normalizeEnterpriseAdminOAuthAccount(created);
    },

    async updateAccount(accountId, integrationId, input) {
      const id = requiredText(accountId, 'resourceAccountId');
      const displayName = requiredText(input.displayName, 'displayName');
      const appId = requiredText(input.appId, 'appId');
      const enabled = input.enabled !== false;
      const patch: AppbaseOperationCommand = {
        displayName,
        providerAccountId: appId,
        enabled,
      };
      if (input.accountType !== undefined) patch.providerAccountType = input.accountType ?? '';
      if (input.originalId !== undefined) patch.providerAccountOriginalId = normalizeOriginalId(input.originalId) ?? '';
      const appSecret = optionalText(input.appSecret);
      if (appSecret !== undefined) patch.providerClientSecret = appSecret;

      const updated = await request(() => resourceAccounts.update(id, patch));
      const normalizedIntegrationId = optionalText(integrationId);
      if (normalizedIntegrationId !== undefined) {
        await request(() => integrations.update(normalizedIntegrationId, { displayName, enabled }));
      }
      return normalizeEnterpriseAdminOAuthAccount(updated);
    },

    async setAccountEnabled(account, enabled) {
      const id = requiredText(account.id, 'resourceAccountId');
      await request(() => resourceAccounts.update(id, { enabled }));
      const integrationId = optionalText(account.integrationId);
      if (integrationId !== undefined) {
        await request(() => integrations.update(integrationId, { enabled }));
      }
    },

    async deleteAccount(accountId) {
      const id = requiredText(accountId, 'resourceAccountId');
      await request(() => resourceAccounts.delete(id));
    },
  };
}
