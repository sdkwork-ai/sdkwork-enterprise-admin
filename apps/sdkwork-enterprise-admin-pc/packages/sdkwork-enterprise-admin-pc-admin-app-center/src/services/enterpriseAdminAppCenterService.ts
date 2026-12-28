import type {
  AppKind,
  AppPublishEnvironment,
  AppResponse,
  SdkworkAppClient as DeployAppClient,
} from '@sdkwork/deployments-app-sdk';

/**
 * Enterprise application center service.
 *
 * Owning module:
 * - `sdkwork-deployments` (`@sdkwork/deployments-app-sdk`) owns the deployed
 *   application ledger this console lists (`app.list`).
 *
 * Payment-account-to-application bindings are no longer a deployments
 * resource-link capability: the owning module removed the `payment_account`
 * resource kind (its contract and database constraint now admit only
 * `official_account` and `mini_program` channel links), and payment
 * merchants are related to payment application identities inside the
 * payment domain (`merchant_bindings`). This service therefore exposes the
 * application ledger only; the console navigates to the Payment
 * Configuration page for payment-domain configuration instead of presenting
 * a binding command the owning contract no longer admits.
 *
 * The owning server scopes rows from the verified credential. The console
 * never sends its own tenant/organization id and never constructs raw HTTP
 * requests.
 */

/** Canonical lifecycle environments an application may publish to (deploy contract order). */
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

export interface EnterpriseAdminAppCenterApis {
  readonly apps: Pick<DeployAppClient['app'], 'list'>;
}

export interface EnterpriseAdminAppCenterService {
  listApps(query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage>;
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
    return new EnterpriseAdminAppCenterServiceError('NOT_FOUND', 'The deployed application does not exist.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminAppCenterServiceError('VALIDATION_FAILED', 'The deployed application request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminAppCenterServiceError('CONFLICT', 'The deployed application changed since it was loaded.', reason);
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

export function createEnterpriseAdminAppCenterService(
  apis: EnterpriseAdminAppCenterApis,
): EnterpriseAdminAppCenterService {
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
  };
}
