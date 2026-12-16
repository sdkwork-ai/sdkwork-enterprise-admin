import type {
  CreateProviderAccountCommand,
  CredentialRotateCommand,
  ProviderAccount,
  ProviderAccountTestResult,
  SdkworkBackendClient as PaymentBackendClient,
  UpdateProviderAccountCommand,
} from '@sdkwork/payment-backend-sdk';

/**
 * Enterprise payment configuration service.
 *
 * The owning independent module is `sdkwork-payment`: its generated
 * `@sdkwork/payment-backend-sdk` publishes the provider-account CRUD, the
 * credential previews, the connectivity test and the credential rotation.
 * Every row is scoped by the owning server from the verified credential
 * (tenant + resolved organization), so the console never sends its own
 * tenant/organization id and never calls a raw HTTP endpoint.
 */

/** Provider codes published by the payment backend provider-account contract. */
export const ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES: readonly ProviderAccount['providerCode'][] = [
  'stripe',
  'alipay',
  'wechat_pay',
  'sandbox',
];

/** Account environments published by the provider-account contract. */
export const ENTERPRISE_ADMIN_PAYMENT_ENVIRONMENTS: readonly ProviderAccount['environment'][] = [
  'development',
  'sandbox',
  'production',
];

/** Account modes published by the provider-account contract. */
export const ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_MODES: readonly ProviderAccount['accountMode'][] = [
  'direct',
  'partner',
];

/** Account statuses published by the provider-account contract. */
export const ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_STATUSES: readonly ProviderAccount['status'][] = [
  'active',
  'inactive',
  'suspended',
  'deprecated',
];

export type EnterpriseAdminPaymentProviderCode = ProviderAccount['providerCode'];
export type EnterpriseAdminPaymentEnvironment = ProviderAccount['environment'];
export type EnterpriseAdminPaymentAccountMode = ProviderAccount['accountMode'];
export type EnterpriseAdminPaymentAccountStatus = ProviderAccount['status'];
export type EnterpriseAdminPaymentAccount = ProviderAccount;
export type EnterpriseAdminPaymentTestResult = ProviderAccountTestResult;

export interface EnterpriseAdminPaymentAccountsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly providerCode?: EnterpriseAdminPaymentProviderCode;
  readonly environment?: EnterpriseAdminPaymentEnvironment;
  readonly accountMode?: EnterpriseAdminPaymentAccountMode;
  readonly status?: EnterpriseAdminPaymentAccountStatus;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminPaymentAccountsPage {
  readonly items: readonly ProviderAccount[];
  readonly page: number;
  readonly pageSize: number;
  /** Server-reported i64 decimal string (API_SPEC §13.6); never converted to Number. */
  readonly totalItems: string | null;
  readonly hasMore: boolean;
}

/** Masked `****last4` previews; the backend never returns plaintext secrets. */
export interface EnterpriseAdminPaymentCredentialPreviews {
  readonly providerAccountId: string;
  readonly primarySecretPreview: string;
  readonly webhookSecretPreview: string;
  readonly certificatePreview: string;
}

export interface EnterpriseAdminPaymentConfigApis {
  readonly providerAccounts: Pick<
    PaymentBackendClient['payments']['providerAccounts'],
    'list' | 'create' | 'update' | 'delete' | 'test'
  > & {
    readonly credentials: Pick<
      PaymentBackendClient['payments']['providerAccounts']['credentials'],
      'retrieve' | 'rotate'
    >;
  };
}

export interface EnterpriseAdminPaymentConfigService {
  listAccounts(query: EnterpriseAdminPaymentAccountsQuery): Promise<EnterpriseAdminPaymentAccountsPage>;
  createAccount(command: CreateProviderAccountCommand, idempotencyKey: string): Promise<ProviderAccount>;
  updateAccount(accountId: string, command: UpdateProviderAccountCommand, idempotencyKey: string): Promise<ProviderAccount>;
  deleteAccount(accountId: string): Promise<void>;
  testAccount(accountId: string, idempotencyKey: string): Promise<ProviderAccountTestResult>;
  readCredentialPreviews(accountId: string): Promise<EnterpriseAdminPaymentCredentialPreviews>;
  rotateCredentials(accountId: string, command: CredentialRotateCommand, idempotencyKey: string): Promise<ProviderAccount>;
}

export type EnterpriseAdminPaymentConfigServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminPaymentConfigValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_PAYMENT_CONFIG_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminPaymentConfigValidationError';
  }
}

export class EnterpriseAdminPaymentConfigServiceError extends Error {
  readonly code: EnterpriseAdminPaymentConfigServiceErrorCode;

  constructor(code: EnterpriseAdminPaymentConfigServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminPaymentConfigServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toPaymentConfigError(
  reason: unknown,
): EnterpriseAdminPaymentConfigValidationError | EnterpriseAdminPaymentConfigServiceError {
  if (reason instanceof EnterpriseAdminPaymentConfigValidationError || reason instanceof EnterpriseAdminPaymentConfigServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminPaymentConfigServiceError('AUTH_REQUIRED', 'The current session has no valid access token.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminPaymentConfigServiceError('PERMISSION_DENIED', 'The current account cannot configure payment accounts.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminPaymentConfigServiceError('NOT_FOUND', 'The payment account does not exist or was removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminPaymentConfigServiceError('VALIDATION_FAILED', 'The payment account request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminPaymentConfigServiceError('CONFLICT', 'The payment account changed since it was loaded.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminPaymentConfigServiceError('NETWORK_FAILED', 'The payment service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminPaymentConfigServiceError('TIMEOUT', 'The payment service timed out.', reason);
  }
  return new EnterpriseAdminPaymentConfigServiceError('SERVER_FAILED', 'The payment service is temporarily unavailable.', reason);
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toPaymentConfigError(reason);
  }
}

function requiredText(value: string | undefined, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminPaymentConfigValidationError(`${field} is required.`);
  }
  return value.trim();
}

function optionalPositiveInteger(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  return fallback;
}

function pageTotalItems(value: unknown): string | null {
  if (typeof value === 'string' && /^[0-9]+$/u.test(value)) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  return null;
}

function previewText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function assertAccount(value: ProviderAccount | undefined | null, operation: string): ProviderAccount {
  if (value === undefined || value === null || typeof value.id !== 'string' || value.id.length === 0) {
    throw new EnterpriseAdminPaymentConfigValidationError(`The payment account ${operation} response is malformed.`);
  }
  return value;
}

export function createEnterpriseAdminPaymentConfigService(
  apis: EnterpriseAdminPaymentConfigApis,
): EnterpriseAdminPaymentConfigService {
  const accounts = apis.providerAccounts;

  return {
    async listAccounts(query) {
      const page = optionalPositiveInteger(query.page, 1);
      const pageSize = optionalPositiveInteger(query.pageSize, 20);
      const result = await request(() => accounts.list({
        page,
        pageSize,
        ...(query.q?.trim() ? { q: query.q.trim() } : {}),
        ...(query.providerCode === undefined ? {} : { providerCode: query.providerCode }),
        ...(query.environment === undefined ? {} : { environment: query.environment }),
        ...(query.accountMode === undefined ? {} : { accountMode: query.accountMode }),
        ...(query.status === undefined ? {} : { status: query.status }),
      }, query.signal === undefined ? undefined : { signal: query.signal }));
      if (!Array.isArray(result?.items)) {
        throw new EnterpriseAdminPaymentConfigValidationError('The payment account list response is malformed.');
      }
      const pageInfo: unknown = result.pageInfo;
      const totalItems = typeof pageInfo === 'object' && pageInfo !== null
        ? pageTotalItems(Reflect.get(pageInfo, 'totalItems'))
        : null;
      const hasMore = typeof pageInfo === 'object' && pageInfo !== null
        ? Reflect.get(pageInfo, 'hasMore') === true
        : result.items.length >= pageSize;
      return {
        items: result.items,
        page,
        pageSize,
        totalItems,
        hasMore,
      };
    },

    async createAccount(command, idempotencyKey) {
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const result = await request(() => accounts.create(command, { idempotencyKey: key }));
      return assertAccount(result, 'create');
    },

    async updateAccount(accountId, command, idempotencyKey) {
      const id = requiredText(accountId, 'providerAccountId');
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const result = await request(() => accounts.update(id, command, { idempotencyKey: key }));
      return assertAccount(result, 'update');
    },

    async deleteAccount(accountId) {
      const id = requiredText(accountId, 'providerAccountId');
      await request(() => accounts.delete(id));
    },

    async testAccount(accountId, idempotencyKey) {
      const id = requiredText(accountId, 'providerAccountId');
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      return request(() => accounts.test(id, { idempotencyKey: key }));
    },

    async readCredentialPreviews(accountId) {
      const id = requiredText(accountId, 'providerAccountId');
      const result = await request(() => accounts.credentials.retrieve(id));
      const record: unknown = result;
      const read = (field: string): unknown => (typeof record === 'object' && record !== null ? Reflect.get(record, field) : undefined);
      return {
        providerAccountId: typeof read('providerAccountId') === 'string' ? String(read('providerAccountId')) : id,
        primarySecretPreview: previewText(read('primarySecret')),
        webhookSecretPreview: previewText(read('webhookSecret')),
        certificatePreview: previewText(read('certificate')),
      };
    },

    async rotateCredentials(accountId, command, idempotencyKey) {
      const id = requiredText(accountId, 'providerAccountId');
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const result = await request(() => accounts.credentials.rotate(id, command, { idempotencyKey: key }));
      return assertAccount(result, 'credential rotation');
    },
  };
}
