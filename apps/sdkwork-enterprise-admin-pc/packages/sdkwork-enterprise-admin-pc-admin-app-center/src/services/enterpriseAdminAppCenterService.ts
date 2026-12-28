import type {
  AppKind,
  AppPublishEnvironment,
  AppResponse,
  SdkworkAppClient as DeployAppClient,
} from '@sdkwork/deployments-app-sdk';
import type {
  CreateMerchantBindingCommand,
  CreatePaymentAppCommand,
  MerchantBinding,
  PaymentApp,
  PaymentMerchant,
  PaymentMethod,
  SdkworkBackendClient as PaymentBackendClient,
  UpdateMerchantBindingCommand,
} from '@sdkwork/payment-backend-sdk';

/**
 * Enterprise application center service.
 *
 * Owning module:
 * - `sdkwork-deployments` (`@sdkwork/deployments-app-sdk`) owns the deployed
 *   application ledger (`app.list`).
 * - `sdkwork-payment` (`@sdkwork/payment-backend-sdk`) owns the application
 *   payment identities (`paymentApps`), the payment merchants
 *   (`paymentMerchants`), the payment methods (`methods`) and the
 *   many-to-many merchant bindings (`merchantBindings`).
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

/** Canonical lifecycle environments a deploy application may target. */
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

export type EnterpriseAdminAppCenterPaymentApp = PaymentApp;
export type EnterpriseAdminAppCenterPaymentMerchant = PaymentMerchant;
export type EnterpriseAdminAppCenterPaymentMethod = PaymentMethod;
export type EnterpriseAdminAppCenterMerchantBinding = MerchantBinding;

export interface EnterpriseAdminAppCenterApis {
  readonly apps: Pick<DeployAppClient['app'], 'list'>;
  readonly paymentApps: Pick<PaymentBackendClient['payments']['paymentApps'], 'list' | 'create'>;
  readonly paymentMerchants: Pick<PaymentBackendClient['payments']['paymentMerchants'], 'list'>;
  readonly paymentMethods: Pick<PaymentBackendClient['payments']['methods'], 'list'>;
  readonly merchantBindings: Pick<
    PaymentBackendClient['payments']['merchantBindings'],
    'list' | 'create' | 'update' | 'delete'
  >;
}

export interface EnterpriseAdminAppCenterService {
  listApps(query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage>;
  listPaymentApps(deployApplicationId: string, signal?: AbortSignal): Promise<readonly EnterpriseAdminAppCenterPaymentApp[]>;
  listPaymentMerchants(
    providerCode: string,
    signal?: AbortSignal,
  ): Promise<readonly EnterpriseAdminAppCenterPaymentMerchant[]>;
  listPaymentMethods(signal?: AbortSignal): Promise<readonly EnterpriseAdminAppCenterPaymentMethod[]>;
  listMerchantBindings(
    paymentAppId: string,
    signal?: AbortSignal,
  ): Promise<readonly EnterpriseAdminAppCenterMerchantBinding[]>;
  createPaymentApp(
    command: CreatePaymentAppCommand,
    idempotencyKey: string,
  ): Promise<EnterpriseAdminAppCenterPaymentApp>;
  createMerchantBinding(
    command: CreateMerchantBindingCommand,
    idempotencyKey: string,
  ): Promise<EnterpriseAdminAppCenterMerchantBinding>;
  updateMerchantBinding(
    bindingId: string,
    command: UpdateMerchantBindingCommand,
    idempotencyKey: string,
  ): Promise<EnterpriseAdminAppCenterMerchantBinding>;
  deleteMerchantBinding(bindingId: string): Promise<void>;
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
    return new EnterpriseAdminAppCenterServiceError('NOT_FOUND', 'The deployed application or payment binding does not exist.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminAppCenterServiceError('VALIDATION_FAILED', 'The payment binding request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminAppCenterServiceError('CONFLICT', 'The payment binding changed since it was loaded.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminAppCenterServiceError('NETWORK_FAILED', 'The deployment or payment service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminAppCenterServiceError('TIMEOUT', 'The deployment or payment service timed out.', reason);
  }
  return new EnterpriseAdminAppCenterServiceError('SERVER_FAILED', 'The deployment or payment service is temporarily unavailable.', reason);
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

function requestOptions(signal: AbortSignal | undefined): { signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

/** Walks bounded server pages of a generated page-list operation without row fan-out. */
async function collectPages<T>(
  loadPage: (page: number, pageSize: number) => Promise<{ items?: readonly T[]; pageInfo?: unknown }>,
  label: string,
): Promise<readonly T[]> {
  const pageSize = 100;
  const maxPages = 20;
  const collected: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await request(() => loadPage(page, pageSize));
    if (!Array.isArray(result?.items)) {
      throw new EnterpriseAdminAppCenterValidationError(`${label} response is malformed.`);
    }
    collected.push(...result.items);
    const more = hasMoreOf(result.pageInfo, result.items.length >= pageSize);
    if (!more || result.items.length === 0) break;
  }
  return collected;
}

export function createEnterpriseAdminAppCenterService(
  apis: EnterpriseAdminAppCenterApis,
): EnterpriseAdminAppCenterService {
  const paymentApps = apis.paymentApps;
  const paymentMerchants = apis.paymentMerchants;
  const paymentMethods = apis.paymentMethods;
  const merchantBindings = apis.merchantBindings;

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
      }, requestOptions(query.signal)));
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

    async listPaymentApps(deployApplicationId, signal) {
      const sourceId = requiredText(deployApplicationId, 'deployApplicationId');
      return collectPages(
        (page, pageSize) => paymentApps.list({
          page,
          pageSize,
          sourceKind: 'deploy_application',
          sourceId,
        }, requestOptions(signal)),
        'The payment application list',
      );
    },

    async listPaymentMerchants(providerCode, signal) {
      const provider = requiredText(providerCode, 'providerCode').toLowerCase();
      return collectPages(
        (page, pageSize) => paymentMerchants.list({
          page,
          pageSize,
          providerCode: provider,
        }, requestOptions(signal)),
        'The payment merchant list',
      );
    },

    async listPaymentMethods(signal) {
      return collectPages(
        (page, pageSize) => paymentMethods.list({
          page,
          pageSize,
        }, requestOptions(signal)),
        'The payment method list',
      );
    },

    async listMerchantBindings(paymentAppId, signal) {
      const id = requiredText(paymentAppId, 'paymentAppId');
      return collectPages(
        (page, pageSize) => merchantBindings.list({
          page,
          pageSize,
          paymentAppId: id,
        }, requestOptions(signal)),
        'The merchant binding list',
      );
    },

    async createPaymentApp(command, idempotencyKey) {
      const providerCode = requiredText(command.providerCode, 'providerCode').toLowerCase();
      const providerAppId = requiredText(command.providerAppId, 'providerAppId');
      const sourceId = requiredText(command.sourceId, 'sourceId');
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const body: CreatePaymentAppCommand = {
        providerCode,
        providerAppId,
        appKind: command.appKind,
        sourceKind: command.sourceKind,
        sourceId,
        ...(command.displayName === undefined || command.displayName === null
          ? {}
          : { displayName: command.displayName.trim() }),
      };
      const created = await request(() => paymentApps.create(body, { idempotencyKey: key }));
      if (created === null || typeof created !== 'object' || typeof created.id !== 'string') {
        throw new EnterpriseAdminAppCenterValidationError('The created payment application response is malformed.');
      }
      return created;
    },

    async createMerchantBinding(command, idempotencyKey) {
      const paymentAppId = requiredText(command.paymentAppId, 'paymentAppId');
      const merchantId = requiredText(command.merchantId, 'merchantId');
      const productCodes = [...new Set(command.productCodes.map((code) => requiredText(code, 'productCode')))];
      if (productCodes.length === 0) {
        throw new EnterpriseAdminAppCenterValidationError('At least one payment product is required.');
      }
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const body: CreateMerchantBindingCommand = {
        paymentAppId,
        merchantId,
        productCodes,
        confirmed: command.confirmed === true,
      };
      const created = await request(() => merchantBindings.create(body, { idempotencyKey: key }));
      if (created === null || typeof created !== 'object' || typeof created.id !== 'string') {
        throw new EnterpriseAdminAppCenterValidationError('The created merchant binding response is malformed.');
      }
      return created;
    },

    async updateMerchantBinding(bindingId, command, idempotencyKey) {
      const id = requiredText(bindingId, 'bindingId');
      const key = requiredText(idempotencyKey, 'idempotencyKey');
      const body: UpdateMerchantBindingCommand = {
        ...(command.confirmed === undefined ? {} : { confirmed: command.confirmed }),
        ...(command.status === undefined ? {} : { status: command.status }),
        ...(command.productCodes === undefined
          ? {}
          : { productCodes: [...new Set(command.productCodes.map((code) => requiredText(code, 'productCode')))] }),
      };
      if (body.confirmed === undefined && body.status === undefined && body.productCodes === undefined) {
        throw new EnterpriseAdminAppCenterValidationError('No merchant binding fields were provided to update.');
      }
      const updated = await request(() => merchantBindings.update(id, body, { idempotencyKey: key }));
      if (updated === null || typeof updated !== 'object' || typeof updated.id !== 'string') {
        throw new EnterpriseAdminAppCenterValidationError('The updated merchant binding response is malformed.');
      }
      return updated;
    },

    async deleteMerchantBinding(bindingId) {
      const id = requiredText(bindingId, 'bindingId');
      await request(() => merchantBindings.delete(id));
    },
  };
}
