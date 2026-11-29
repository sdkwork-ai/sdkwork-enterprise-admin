import type {
  AppbaseOperationCommand,
  PageInfo,
  SdkworkBackendClient,
} from '@sdkwork/iam-backend-sdk';
import {
  EnterpriseAdminIamServiceError,
  EnterpriseAdminIamValidationError,
  parseIamEnterpriseOrder,
  requestEnterpriseAdminIam,
  type IamEnterpriseOrder,
  type IamPageResult,
} from './enterpriseAdminIamService.ts';

/** Enterprise authorization order lifecycle, as published by the IAM backend. */
export type IamEnterpriseOrderStatus = IamEnterpriseOrder['orderStatus'];
export type IamEnterpriseAuthorizationMode = IamEnterpriseOrder['authorizationMode'];
export type IamEnterpriseManagementScope = IamEnterpriseOrder['managementScope'];

export type IamEnterpriseOrderEventActorKind = 'publisher' | 'enterprise_admin' | 'system';

export interface IamEnterpriseOrderEvent {
  readonly id: string;
  readonly orderId: string;
  readonly eventType: string;
  readonly actorKind: IamEnterpriseOrderEventActorKind;
  readonly actorId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly createdAt: string | null;
}

export interface IamOauthClient {
  readonly id: string;
  readonly integrationId: string;
  readonly providerCode: string;
  readonly clientCode: string;
  readonly displayName: string;
  readonly providerClientId: string;
  readonly providerAppId: string | null;
  readonly providerTenantId: string | null;
  readonly providerAccountId: string | null;
  readonly secretConfigStatus: string | null;
  readonly status: string;
  readonly enabled: boolean;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface IamApiKey {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly keyPrefix: string;
  readonly organizationId: string | null;
  readonly tenantId: string | null;
  readonly userId: string | null;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
}

/** One-time plaintext secret plus its metadata; only a hash is stored by IAM. */
export interface IamApiKeySecret {
  readonly apiKeyId: string;
  readonly apiKey: string;
  readonly keyPrefix: string;
  readonly name: string | null;
  readonly tenantId: string | null;
  readonly organizationId: string | null;
  readonly appId: string | null;
  readonly environment: string | null;
  readonly expiresAt: string | null;
  readonly permissionScope: readonly string[];
  readonly rotatedAt: string | null;
}

export interface IamInstallation {
  readonly id: string;
  readonly appId: string;
  readonly tenantId: string | null;
  readonly organizationId: string | null;
  readonly instanceKey: string;
  readonly displayName: string;
  readonly environment: string;
  readonly status: string;
  readonly primaryDomain: string | null;
  readonly applicationType: string | null;
  readonly accessPermissions: readonly string[];
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface IamCommercePageQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
}

export interface IamCommerceOrderQuery extends IamCommercePageQuery {
  readonly status?: IamEnterpriseOrderStatus | 'all';
}

/**
 * Publisher-plane order query.
 *
 * The tenant-wide publisher collection lists every order the signed-in tenant
 * published; `applicationId` is an optional exact filter, never a required
 * selector, so the console can list orders without a configured application id.
 */
export interface IamCommercePublisherOrderQuery extends IamCommercePageQuery {
  readonly status?: IamEnterpriseOrderStatus | 'all';
  readonly applicationId?: string;
}

/** Optional cancellation justification (1..=200 characters after trimming). */
export interface IamCommerceOrderCancelCommand {
  readonly reason?: string;
}

export interface IamCommerceInstallationQuery extends IamCommercePageQuery {
  readonly status?: string;
  readonly environment?: string;
  readonly applicationType?: string;
}

export interface IamCommerceOrderUpdateCommand {
  readonly seatName?: string;
  readonly seatCount?: number;
}

/** Tenant-scoped OAuth provider client registration fields published by the SDK DTO. */
export interface IamOauthClientCreateInput {
  readonly integrationId: string;
  readonly providerCode: string;
  readonly clientCode: string;
  readonly displayName: string;
  readonly providerClientId: string;
  readonly providerTenantId?: string;
}

export interface IamOauthClientUpdateInput {
  readonly displayName?: string;
  readonly providerClientId?: string;
  readonly providerAppId?: string;
  readonly providerTenantId?: string;
  readonly providerAccountId?: string;
  readonly status?: string;
  readonly enabled?: boolean;
}

export interface IamApiKeyCreateInput {
  readonly name: string;
  readonly appId: string;
  readonly permissionScope: readonly string[];
  readonly organizationId?: string;
  readonly environment?: string;
  readonly expiresAt?: string;
}

export interface EnterpriseAdminIamCommerceService {
  listOrders(query: IamCommerceOrderQuery): Promise<IamPageResult<IamEnterpriseOrder>>;
  listEnterpriseOrders(query: IamCommercePublisherOrderQuery): Promise<IamPageResult<IamEnterpriseOrder>>;
  retrieveOrder(orderId: string, applicationId: string): Promise<IamEnterpriseOrder>;
  updateOrder(orderId: string, command: IamCommerceOrderUpdateCommand): Promise<IamEnterpriseOrder>;
  cancelOrder(orderId: string, applicationId: string, command?: IamCommerceOrderCancelCommand): Promise<IamEnterpriseOrder>;
  terminateOrder(orderId: string, applicationId: string, reason: string): Promise<IamEnterpriseOrder>;
  listOrderEvents(orderId: string, applicationId: string, query?: IamCommercePageQuery): Promise<IamPageResult<IamEnterpriseOrderEvent>>;
  listGrants(query: IamCommercePageQuery): Promise<IamPageResult<IamEnterpriseOrder>>;
  listOauthClients(query: IamCommercePageQuery): Promise<IamPageResult<IamOauthClient>>;
  createOauthClient(command: IamOauthClientCreateInput): Promise<IamOauthClient>;
  updateOauthClient(clientId: string, command: IamOauthClientUpdateInput): Promise<IamOauthClient>;
  deleteOauthClient(clientId: string): Promise<void>;
  listApiKeys(query: IamCommercePageQuery): Promise<IamPageResult<IamApiKey>>;
  createApiKey(command: IamApiKeyCreateInput): Promise<IamApiKeySecret>;
  revokeApiKey(keyId: string): Promise<void>;
  rotateApiKey(keyId: string): Promise<IamApiKeySecret>;
  listInstallations(query: IamCommerceInstallationQuery): Promise<IamPageResult<IamInstallation>>;
}

/** Structural slices of the generated IAM backend client wired by the composition root. */
export interface EnterpriseAdminIamCommerceApis {
  readonly enterpriseOrders: Pick<SdkworkBackendClient['iam']['enterpriseOrders'], 'list' | 'retrieve' | 'update' | 'cancel' | 'terminate'> & {
    readonly events: Pick<SdkworkBackendClient['iam']['enterpriseOrders']['events'], 'list'>;
  };
  /**
   * Tenant-wide publisher collection: lists the orders this tenant published.
   * The publisher application id is an optional filter on this operation, so the
   * console never needs a manually injected publisher application id.
   */
  readonly publisherEnterpriseOrders: Pick<SdkworkBackendClient['iam']['publisherEnterpriseOrders'], 'list' | 'retrieve'>;
  readonly enterpriseGrants: Pick<SdkworkBackendClient['iam']['enterpriseGrants'], 'list'>;
  readonly oauthClients: Pick<SdkworkBackendClient['iamOauth']['iam']['oauth']['clients'], 'list' | 'create' | 'retrieve' | 'update' | 'delete'>;
  readonly apiKeys: Pick<SdkworkBackendClient['iam']['apiKeys'], 'list' | 'create' | 'revoke' | 'rotate'>;
  readonly installations: Pick<SdkworkBackendClient['iam']['installations'], 'list'>;
}

export type IamCommerceTenantId = string | null | (() => string | null);

export interface CreateEnterpriseAdminIamCommerceServiceOptions {
  readonly organizationId?: string;
  /** Tenant resolved from the signed-in IAM session; read lazily so re-login is honored. */
  readonly tenantId?: IamCommerceTenantId;
}

const MAX_PAGE_SIZE = 200;
/** Mirrors the IAM `IamEnterpriseOrderCancelCommand.reason` bound (`maxLength: 200`). */
const MAX_ORDER_REASON_LENGTH = 200;

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown): Readonly<Record<string, unknown>> {
  if (!isObject(value)) throw new EnterpriseAdminIamValidationError('The IAM response payload is not an object.');
  return value;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminIamValidationError(`The IAM response is missing the field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function optionalBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return false;
}

function stringList(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function payloadRecord(value: unknown): Readonly<Record<string, unknown>> {
  return isObject(value) ? value : {};
}

function commandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`The ${field} field is required.`);
  return trimmed;
}

function commandInteger(value: number, field: string, minimum: number, maximum: number): number {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new EnterpriseAdminIamValidationError(`The ${field} field must be an integer between ${minimum} and ${maximum}.`);
  }
  return value;
}

function optionalCommandText(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new EnterpriseAdminIamValidationError(`The ${field} field cannot be empty.`);
  return trimmed;
}

/**
 * Optional bounded command text: trimmed, rejected when blank or above the
 * published wire `maxLength`. The IAM service applies the same bound, so the
 * console never sends a reason the module must reject.
 */
function optionalBoundedCommandText(
  value: string | undefined,
  field: string,
  maxLength: number,
): string | undefined {
  const trimmed = optionalCommandText(value, field);
  if (trimmed !== undefined && trimmed.length > maxLength) {
    throw new EnterpriseAdminIamValidationError(`The ${field} field must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

function pageNumberOf(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.floor(value);
}

function pageSizeOf(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(MAX_PAGE_SIZE, Math.floor(value));
}

function totalOf(value: string | undefined): number {
  if (value === undefined) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function normalizeQuery(query: IamCommercePageQuery): { readonly page: number; readonly pageSize: number; readonly q?: string } {
  const page = commandInteger(query.page, 'page', 1, Number.MAX_SAFE_INTEGER);
  const pageSize = commandInteger(query.pageSize, 'pageSize', 1, MAX_PAGE_SIZE);
  const keyword = query.keyword?.trim();
  return {
    page,
    pageSize,
    ...(keyword !== undefined && keyword.length > 0 ? { q: keyword } : {}),
  };
}

interface CommercePagePayload {
  readonly items: readonly unknown[];
  readonly pageInfo: PageInfo;
}

function mapPage<T>(
  page: CommercePagePayload,
  pageInfo: PageInfo,
  query: IamCommercePageQuery,
  parse: (value: unknown) => T,
): IamPageResult<T> {
  return {
    items: page.items.map(parse),
    total: totalOf(pageInfo.totalItems),
    page: pageInfo.mode === 'offset' ? pageNumberOf(pageInfo.page, query.page) : query.page,
    pageSize: pageSizeOf(pageInfo.pageSize, query.pageSize),
  };
}

export function parseIamEnterpriseOrderEvent(value: unknown): IamEnterpriseOrderEvent {
  const record = recordOf(value);
  const actorKind = record.actorKind;
  if (actorKind !== 'publisher' && actorKind !== 'enterprise_admin' && actorKind !== 'system') {
    throw new EnterpriseAdminIamValidationError('The IAM order event actor kind is not supported.');
  }
  return {
    id: requiredText(record.id, 'id'),
    orderId: requiredText(record.orderId, 'orderId'),
    eventType: requiredText(record.eventType, 'eventType'),
    actorKind,
    actorId: optionalText(record.actorId),
    payload: payloadRecord(record.payload),
    createdAt: optionalText(record.createdAt),
  };
}

export function parseIamOauthClient(value: unknown): IamOauthClient {
  const record = recordOf(value);
  return {
    id: requiredText(record.id ?? record.oauthClientId, 'id'),
    integrationId: requiredText(record.integrationId, 'integrationId'),
    providerCode: requiredText(record.providerCode, 'providerCode'),
    clientCode: requiredText(record.clientCode, 'clientCode'),
    displayName: requiredText(record.displayName, 'displayName'),
    providerClientId: requiredText(record.providerClientId, 'providerClientId'),
    providerAppId: optionalText(record.providerAppId),
    providerTenantId: optionalText(record.providerTenantId),
    providerAccountId: optionalText(record.providerAccountId),
    secretConfigStatus: optionalText(record.secretConfigStatus),
    status: requiredText(record.status, 'status'),
    enabled: optionalBoolean(record.enabled),
    createdAt: optionalText(record.createdAt),
    updatedAt: optionalText(record.updatedAt),
  };
}

export function parseIamApiKey(value: unknown): IamApiKey {
  const record = recordOf(value);
  return {
    id: requiredText(record.id ?? record.apiKeyId, 'id'),
    name: requiredText(record.name, 'name'),
    status: requiredText(record.status, 'status'),
    keyPrefix: optionalText(record.keyPrefix) ?? '',
    organizationId: optionalText(record.organizationId),
    tenantId: optionalText(record.tenantId),
    userId: optionalText(record.userId),
    expiresAt: optionalText(record.expiresAt),
    revokedAt: optionalText(record.revokedAt),
  };
}

export function parseIamApiKeySecret(value: unknown): IamApiKeySecret {
  const record = recordOf(value);
  return {
    apiKeyId: requiredText(record.apiKeyId ?? record.id, 'apiKeyId'),
    apiKey: requiredText(record.apiKey, 'apiKey'),
    keyPrefix: optionalText(record.keyPrefix) ?? '',
    name: optionalText(record.name),
    tenantId: optionalText(record.tenantId),
    organizationId: optionalText(record.organizationId),
    appId: optionalText(record.appId),
    environment: optionalText(record.environment),
    expiresAt: optionalText(record.expiresAt),
    permissionScope: stringList(record.permissionScope),
    rotatedAt: optionalText(record.rotatedAt),
  };
}

export function parseIamInstallation(value: unknown): IamInstallation {
  const record = recordOf(value);
  const instanceKey = optionalText(record.instanceKey) ?? '';
  return {
    id: requiredText(record.installationId ?? record.id, 'installationId'),
    appId: requiredText(record.appId, 'appId'),
    tenantId: optionalText(record.tenantId),
    organizationId: optionalText(record.organizationId),
    instanceKey,
    displayName: optionalText(record.displayName) ?? (instanceKey.length > 0 ? instanceKey : requiredText(record.appId, 'appId')),
    environment: optionalText(record.environment) ?? '',
    status: requiredText(record.status, 'status'),
    primaryDomain: optionalText(record.primaryDomain),
    applicationType: optionalText(record.applicationType),
    accessPermissions: stringList(record.accessPermissions),
    createdAt: optionalText(record.createdAt),
    updatedAt: optionalText(record.updatedAt),
  };
}

function tenantResolver(value: IamCommerceTenantId | undefined): () => string | null {
  if (typeof value === 'function') return () => value();
  const fixed = typeof value === 'string' ? value.trim() : '';
  return () => (fixed.length > 0 ? fixed : null);
}

interface IamOauthClientCreateCommandShape {
  readonly integrationId: string;
  readonly providerCode: string;
  readonly clientCode: string;
  readonly displayName: string;
  readonly providerClientId: string;
  readonly providerTenantId?: string;
}

function createOauthClientCommand(command: IamOauthClientCreateInput): IamOauthClientCreateCommandShape {
  const providerTenantId = optionalCommandText(command.providerTenantId, 'providerTenantId');
  return {
    integrationId: commandText(command.integrationId, 'integrationId'),
    providerCode: commandText(command.providerCode, 'providerCode'),
    clientCode: commandText(command.clientCode, 'clientCode'),
    displayName: commandText(command.displayName, 'displayName'),
    providerClientId: commandText(command.providerClientId, 'providerClientId'),
    ...(providerTenantId !== undefined ? { providerTenantId } : {}),
  };
}

function updateOauthClientCommand(command: IamOauthClientUpdateInput): AppbaseOperationCommand {
  const body: AppbaseOperationCommand = {};
  const displayName = optionalCommandText(command.displayName, 'displayName');
  const providerClientId = optionalCommandText(command.providerClientId, 'providerClientId');
  const providerAppId = optionalCommandText(command.providerAppId, 'providerAppId');
  const providerTenantId = optionalCommandText(command.providerTenantId, 'providerTenantId');
  const providerAccountId = optionalCommandText(command.providerAccountId, 'providerAccountId');
  if (displayName !== undefined) body.displayName = displayName;
  if (providerClientId !== undefined) body.providerClientId = providerClientId;
  if (providerAppId !== undefined) body.providerAppId = providerAppId;
  if (providerTenantId !== undefined) body.providerTenantId = providerTenantId;
  if (providerAccountId !== undefined) body.providerAccountId = providerAccountId;
  if (command.status !== undefined) body.status = commandText(command.status, 'status');
  if (command.enabled !== undefined) body.enabled = command.enabled ? 1 : 0;
  if (Object.keys(body).length === 0) throw new EnterpriseAdminIamValidationError('No OAuth client field to update.');
  return body;
}

function createApiKeyCommand(command: IamApiKeyCreateInput): AppbaseOperationCommand {
  const scopes = command.permissionScope.map((scope) => commandText(scope, 'permissionScope'));
  if (scopes.length === 0) throw new EnterpriseAdminIamValidationError('At least one permission scope is required.');
  const organizationId = optionalCommandText(command.organizationId, 'organizationId');
  const environment = optionalCommandText(command.environment, 'environment');
  const expiresAt = optionalCommandText(command.expiresAt, 'expiresAt');
  const body: AppbaseOperationCommand = {
    name: commandText(command.name, 'name'),
    appId: commandText(command.appId, 'appId'),
    permissionScope: scopes,
  };
  if (organizationId !== undefined) body.organizationId = organizationId;
  if (environment !== undefined) body.environment = environment;
  if (expiresAt !== undefined) {
    if (!Number.isFinite(Date.parse(expiresAt))) throw new EnterpriseAdminIamValidationError('The expiresAt field must be an ISO-8601 timestamp.');
    body.expiresAt = expiresAt;
  }
  return body;
}

export function createEnterpriseAdminIamCommerceService(
  apis: EnterpriseAdminIamCommerceApis,
  options: CreateEnterpriseAdminIamCommerceServiceOptions = {},
): EnterpriseAdminIamCommerceService {
  const resolveTenant = tenantResolver(options.tenantId);
  const organizationId = options.organizationId?.trim();

  const currentTenant = (): string => {
    const tenantId = resolveTenant();
    if (tenantId === null || tenantId.length === 0) {
      throw new EnterpriseAdminIamServiceError('AUTH_REQUIRED', 'The session has no enterprise tenant context.', undefined);
    }
    return tenantId;
  };

  /** Resolves and validates the publisher application a mutating order operation is scoped to. */
  const orderApplication = (applicationId: string): string => commandText(applicationId, 'applicationId');

  return {
    async listOrders(query) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const params = normalizeQuery(query);
        const page = await apis.enterpriseGrants.list(tenantId, params);
        const result = mapPage(page, page.pageInfo, query, parseIamEnterpriseOrder);
        const status = query.status;
        if (status === undefined || status === 'all') return result;
        // The published SDK list contract carries no status parameter; refine the fetched page.
        return { ...result, items: result.items.filter((order) => order.orderStatus === status) };
      });
    },
    async listEnterpriseOrders(query) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const params = normalizeQuery(query);
        // The application id is an optional filter on the tenant-wide publisher
        // collection; the status filter is applied server side.
        const applicationId = optionalCommandText(query.applicationId, 'applicationId');
        const status = query.status === undefined || query.status === 'all' ? undefined : query.status;
        const page = await apis.publisherEnterpriseOrders.list(tenantId, {
          page: params.page,
          pageSize: params.pageSize,
          ...(params.q !== undefined ? { q: params.q } : {}),
          ...(applicationId !== undefined ? { applicationId } : {}),
          ...(status !== undefined ? { status } : {}),
        });
        return mapPage(page, page.pageInfo, query, parseIamEnterpriseOrder);
      });
    },
    async retrieveOrder(orderId, applicationId) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const id = commandText(orderId, 'orderId');
        const application = orderApplication(applicationId);
        return parseIamEnterpriseOrder(await apis.publisherEnterpriseOrders.retrieve(tenantId, application, id));
      });
    },
    async updateOrder(orderId, command) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const id = commandText(orderId, 'orderId');
        const seatName = optionalCommandText(command.seatName, 'seatName');
        const seatCount = command.seatCount === undefined
          ? undefined
          : commandInteger(command.seatCount, 'seatCount', 1, 1_000_000);
        if (seatName === undefined && seatCount === undefined) {
          throw new EnterpriseAdminIamValidationError('No enterprise order field to update.');
        }
        const body: { seatName?: string | null; seatCount?: number | null } = {};
        if (seatName !== undefined) body.seatName = seatName;
        if (seatCount !== undefined) body.seatCount = seatCount;
        return parseIamEnterpriseOrder(await apis.enterpriseOrders.update(tenantId, id, body));
      });
    },
    async cancelOrder(orderId, applicationId, command = {}) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const id = commandText(orderId, 'orderId');
        const application = orderApplication(applicationId);
        const reason = optionalBoundedCommandText(command.reason, 'reason', MAX_ORDER_REASON_LENGTH);
        const body = reason === undefined ? {} : { reason };
        return parseIamEnterpriseOrder(await apis.enterpriseOrders.cancel(tenantId, application, id, body));
      });
    },
    async terminateOrder(orderId, applicationId, reason) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const id = commandText(orderId, 'orderId');
        const application = orderApplication(applicationId);
        const body = { reason: commandText(reason, 'reason') };
        const order = await apis.enterpriseOrders.terminate(tenantId, application, id, body);
        return parseIamEnterpriseOrder(order);
      });
    },
    async listOrderEvents(orderId, applicationId, query = { page: 1, pageSize: 50 }) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const id = commandText(orderId, 'orderId');
        const application = orderApplication(applicationId);
        const params = normalizeQuery(query);
        const page = await apis.enterpriseOrders.events.list(tenantId, application, id, {
          page: params.page,
          pageSize: params.pageSize,
          ...(params.q !== undefined ? { q: params.q } : {}),
        });
        return mapPage(page, page.pageInfo, query, parseIamEnterpriseOrderEvent);
      });
    },
    async listGrants(query) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const params = normalizeQuery(query);
        const page = await apis.enterpriseGrants.list(tenantId, params);
        return mapPage(page, page.pageInfo, query, parseIamEnterpriseOrder);
      });
    },
    async listOauthClients(query) {
      return requestEnterpriseAdminIam(async () => {
        const params = normalizeQuery(query);
        const page = await apis.oauthClients.list(params);
        return mapPage(page, page.pageInfo, query, parseIamOauthClient);
      });
    },
    async createOauthClient(command) {
      return requestEnterpriseAdminIam(async () => {
        return parseIamOauthClient(await apis.oauthClients.create(createOauthClientCommand(command)));
      });
    },
    async updateOauthClient(clientId, command) {
      return requestEnterpriseAdminIam(async () => {
        const id = commandText(clientId, 'clientId');
        return parseIamOauthClient(await apis.oauthClients.update(id, updateOauthClientCommand(command)));
      });
    },
    async deleteOauthClient(clientId) {
      await requestEnterpriseAdminIam(async () => {
        await apis.oauthClients.delete(commandText(clientId, 'clientId'));
      });
    },
    async listApiKeys(query) {
      return requestEnterpriseAdminIam(async () => {
        const params = normalizeQuery(query);
        const page = await apis.apiKeys.list(params);
        return mapPage(page, page.pageInfo, query, parseIamApiKey);
      });
    },
    async createApiKey(command) {
      return requestEnterpriseAdminIam(async () => {
        const body = createApiKeyCommand({
          ...command,
          ...(command.organizationId === undefined && organizationId !== undefined ? { organizationId } : {}),
        });
        return parseIamApiKeySecret(await apis.apiKeys.create(body));
      });
    },
    async revokeApiKey(keyId) {
      await requestEnterpriseAdminIam(async () => {
        await apis.apiKeys.revoke(commandText(keyId, 'keyId'), {});
      });
    },
    async rotateApiKey(keyId) {
      return requestEnterpriseAdminIam(async () => {
        return parseIamApiKeySecret(await apis.apiKeys.rotate(commandText(keyId, 'keyId'), {}));
      });
    },
    async listInstallations(query) {
      return requestEnterpriseAdminIam(async () => {
        const tenantId = currentTenant();
        const params = normalizeQuery(query);
        const status = query.status?.trim();
        const environment = query.environment?.trim();
        const applicationType = query.applicationType?.trim();
        const page = await apis.installations.list(tenantId, {
          page: params.page,
          pageSize: params.pageSize,
          ...(params.q !== undefined ? { q: params.q } : {}),
          ...(status !== undefined && status.length > 0 ? { status } : {}),
          ...(environment !== undefined && environment.length > 0 ? { environment } : {}),
          ...(applicationType !== undefined && applicationType.length > 0 ? { applicationType } : {}),
        });
        return mapPage(page, page.pageInfo, query, parseIamInstallation);
      });
    },
  };
}
