import type {
  AppEnvironmentResponse,
  AppKind,
  AppPublishEnvironment,
  AppResourceLinkResponse,
  AppResponse,
  SdkworkAppClient as DeployAppClient,
  UpsertAppResourceLinkRequest,
} from '@sdkwork/deployments-app-sdk';
import type {
  ProviderAccount,
  SdkworkBackendClient as PaymentBackendClient,
} from '@sdkwork/payment-backend-sdk';

/**
 * Enterprise application center service.
 *
 * Owning modules:
 * - `sdkwork-deployments` (`@sdkwork/deployments-app-sdk`) owns the deployed
 *   application ledger and the authoritative `deploy_application_resource_link`
 *   account bindings (`app.resourceLinks.*`).
 * - `sdkwork-payment` (`@sdkwork/payment-backend-sdk`) owns the payment provider
 *   accounts an application may bind.
 *
 * Both owning servers scope rows from the verified credential. The console never
 * sends its own tenant/organization id and never constructs raw HTTP requests.
 */

/** Canonical lifecycle environments a resource binding may target (deploy contract order). */
export const ENTERPRISE_ADMIN_APP_ENVIRONMENTS: readonly AppPublishEnvironment[] = [
  'development',
  'test',
  'staging',
  'demo',
  'production',
];

export interface EnterpriseAdminAppCenterQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly appKind?: AppKind;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminAppCenterPage {
  readonly items: readonly AppResponse[];
  readonly page: number;
  readonly pageSize: number;
  /** Server-reported i64 decimal string (API_SPEC §13.6); never converted to Number. */
  readonly totalItems: string | null;
  readonly hasMore: boolean;
}

/** One bindable publishing environment of an application. */
export interface EnterpriseAdminAppCenterEnvironment {
  readonly key: AppPublishEnvironment;
  readonly name: string;
  readonly level: string;
}

export type EnterpriseAdminAppCenterLink = AppResourceLinkResponse;
export type EnterpriseAdminAppCenterPaymentAccount = ProviderAccount;

export interface EnterpriseAdminAppCenterPaymentAccountsResult {
  readonly items: readonly ProviderAccount[];
  /** True when the owning backend reports more rows than the single bounded page. */
  readonly truncated: boolean;
}

export interface EnterpriseAdminAppCenterApis {
  readonly apps: Pick<DeployAppClient['app'], 'list'>;
  readonly resourceLinks: Pick<DeployAppClient['app']['resourceLinks'], 'list' | 'update' | 'delete'>;
  readonly appEnvironments: Pick<DeployAppClient['appEnvironment'], 'list'>;
  readonly paymentAccounts: Pick<PaymentBackendClient['payments']['providerAccounts'], 'list'>;
}

export interface EnterpriseAdminAppCenterService {
  listApps(query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage>;
  listEnvironments(appId: string, defaultEnvironment?: string): Promise<readonly EnterpriseAdminAppCenterEnvironment[]>;
  listPaymentLinks(appId: string): Promise<readonly EnterpriseAdminAppCenterLink[]>;
  listPaymentAccounts(signal?: AbortSignal): Promise<EnterpriseAdminAppCenterPaymentAccountsResult>;
  bindPaymentAccount(
    appId: string,
    environment: AppPublishEnvironment,
    account: EnterpriseAdminAppCenterPaymentAccount,
    isDefault: boolean,
  ): Promise<EnterpriseAdminAppCenterLink>;
  unbindPaymentAccount(appId: string, resourceLinkId: string): Promise<void>;
}

export type EnterpriseAdminAppCenterServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminAppCenterValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_APP_CENTER_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminAppCenterValidationError';
  }
}

export class EnterpriseAdminAppCenterServiceError extends Error {
  readonly code: EnterpriseAdminAppCenterServiceErrorCode;

  constructor(code: EnterpriseAdminAppCenterServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminAppCenterServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toAppCenterError(
  reason: unknown,
): EnterpriseAdminAppCenterValidationError | EnterpriseAdminAppCenterServiceError {
  if (reason instanceof EnterpriseAdminAppCenterValidationError || reason instanceof EnterpriseAdminAppCenterServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminAppCenterServiceError('AUTH_REQUIRED', 'The current session has no valid access token.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
    || problemCode === 'organization_context_required'
    || problemCode === 'iam_organization_login_required'
  ) {
    return new EnterpriseAdminAppCenterServiceError('ORGANIZATION_LOGIN_REQUIRED', 'Deployed applications require an organization login.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminAppCenterServiceError('PERMISSION_DENIED', 'The current account cannot manage deployed applications.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminAppCenterServiceError('NOT_FOUND', 'The deployed application or payment account does not exist.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminAppCenterServiceError('VALIDATION_FAILED', 'The application binding request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminAppCenterServiceError('CONFLICT', 'The application binding changed since it was loaded.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminAppCenterServiceError('NETWORK_FAILED', 'The deployment service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminAppCenterServiceError('TIMEOUT', 'The deployment service timed out.', reason);
  }
  return new EnterpriseAdminAppCenterServiceError('SERVER_FAILED', 'The deployment service is temporarily unavailable.', reason);
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toAppCenterError(reason);
  }
}

function requiredText(value: string | undefined, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAppCenterValidationError(`${field} is required.`);
  }
  return value.trim();
}

function optionalPositiveInteger(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  return fallback;
}

function totalItemsOf(value: unknown): string | null {
  if (typeof value === 'string' && /^[0-9]+$/u.test(value)) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  return typeof value === 'object' && value !== null ? totalItemsOf(Reflect.get(value, 'totalItems')) : null;
}

function hasMoreOf(value: unknown, fallback: boolean): boolean {
  return typeof value === 'object' && value !== null && typeof Reflect.get(value, 'hasMore') === 'boolean'
    ? Reflect.get(value, 'hasMore') === true
    : fallback;
}

function isPublishEnvironment(value: string): value is AppPublishEnvironment {
  return (ENTERPRISE_ADMIN_APP_ENVIRONMENTS as readonly string[]).includes(value);
}

const ENVIRONMENT_ORDER: Readonly<Record<AppPublishEnvironment, number>> = {
  development: 0,
  test: 1,
  staging: 2,
  demo: 3,
  production: 4,
};

export function createEnterpriseAdminAppCenterService(
  apis: EnterpriseAdminAppCenterApis,
): EnterpriseAdminAppCenterService {
  const resourceLinks = apis.resourceLinks;

  return {
    async listApps(query) {
      const page = optionalPositiveInteger(query.page, 1);
      const pageSize = optionalPositiveInteger(query.pageSize, 20);
      const keyword = query.keyword?.trim() ?? '';
      const result = await request(() => apis.apps.list({
        page,
        pageSize,
        // Organization-owned applications only: the caller's organization is
        // resolved by the owning server from the verified credential, so this
        // is a narrowing facet and never an organization selector.
        ownershipScope: 'ORGANIZATION',
        ...(keyword.length > 0 ? { keyword } : {}),
        ...(query.appKind === undefined ? {} : { appKind: [query.appKind] }),
      }, query.signal === undefined ? undefined : { signal: query.signal }));
      if (!Array.isArray(result?.items)) {
        throw new EnterpriseAdminAppCenterValidationError('The deployed application list response is malformed.');
      }
      return {
        items: result.items,
        page,
        pageSize,
        totalItems: totalItemsOf(result.pageInfo),
        hasMore: hasMoreOf(result.pageInfo, result.items.length >= pageSize),
      };
    },

    async listEnvironments(appId, defaultEnvironment) {
      const id = requiredText(appId, 'appId');
      const result = await request(() => apis.appEnvironments.list(id, { page: 1, pageSize: 50 }));
      if (!Array.isArray(result?.items)) {
        throw new EnterpriseAdminAppCenterValidationError('The application environment list response is malformed.');
      }
      const byKey = new Map<AppPublishEnvironment, EnterpriseAdminAppCenterEnvironment>();
      for (const item of result.items as AppEnvironmentResponse[]) {
        const key = typeof item?.envKey === 'string' ? item.envKey.trim().toLowerCase() : '';
        if (!isPublishEnvironment(key) || byKey.has(key)) continue;
        byKey.set(key, {
          key,
          name: typeof item.envName === 'string' && item.envName.trim().length > 0 ? item.envName.trim() : key,
          level: typeof item.envLevel === 'string' ? item.envLevel : '',
        });
      }
      if (byKey.size === 0 && defaultEnvironment !== undefined) {
        const fallback = defaultEnvironment.trim().toLowerCase();
        if (isPublishEnvironment(fallback)) {
          byKey.set(fallback, { key: fallback, name: fallback, level: '' });
        }
      }
      return [...byKey.values()].sort((left, right) => ENVIRONMENT_ORDER[left.key] - ENVIRONMENT_ORDER[right.key]);
    },

    async listPaymentLinks(appId) {
      const id = requiredText(appId, 'appId');
      const collected: AppResourceLinkResponse[] = [];
      const pageSize = 200;
      for (let page = 1; page <= 20; page += 1) {
        const result = await request(() => resourceLinks.list(id, {
          page,
          pageSize,
          resourceKind: 'payment_account',
        }));
        if (!Array.isArray(result?.items)) {
          throw new EnterpriseAdminAppCenterValidationError('The application payment binding list response is malformed.');
        }
        collected.push(...result.items);
        const more = hasMoreOf(result.pageInfo, result.items.length >= pageSize);
        if (!more || result.items.length === 0) break;
      }
      return collected;
    },

    async listPaymentAccounts(signal) {
      const result = await request(() => apis.paymentAccounts.list(
        { page: 1, pageSize: 200 },
        signal === undefined ? undefined : { signal },
      ));
      if (!Array.isArray(result?.items)) {
        throw new EnterpriseAdminAppCenterValidationError('The payment account list response is malformed.');
      }
      return {
        items: result.items,
        truncated: hasMoreOf(result.pageInfo, result.items.length >= 200),
      };
    },

    async bindPaymentAccount(appId, environment, account, isDefault) {
      const id = requiredText(appId, 'appId');
      const accountNo = requiredText(account.accountNo, 'accountNo');
      const providerCode = requiredText(account.providerCode, 'providerCode');
      if (!isPublishEnvironment(environment)) {
        throw new EnterpriseAdminAppCenterValidationError('environment must be a lifecycle environment.');
      }
      const body: UpsertAppResourceLinkRequest = {
        environment,
        resourceKind: 'payment_account',
        resourceRef: accountNo,
        providerCode,
        isDefault,
        bindingStatus: 'ACTIVE',
        metadata: {
          accountId: account.id,
          ...(account.accountName === undefined || account.accountName.trim().length === 0 ? {} : { accountName: account.accountName }),
          accountMode: account.accountMode,
          environment: account.environment,
          ...(account.settlementCurrency === undefined || account.settlementCurrency.length === 0 ? {} : { settlementCurrency: account.settlementCurrency }),
          ...(account.countryCode === undefined || account.countryCode.length === 0 ? {} : { countryCode: account.countryCode }),
          source: 'sdkwork-enterprise-admin',
        },
      };
      return request(() => resourceLinks.update(id, body));
    },

    async unbindPaymentAccount(appId, resourceLinkId) {
      const id = requiredText(appId, 'appId');
      const linkId = requiredText(resourceLinkId, 'resourceLinkId');
      await request(() => resourceLinks.delete(id, linkId));
    },
  };
}
