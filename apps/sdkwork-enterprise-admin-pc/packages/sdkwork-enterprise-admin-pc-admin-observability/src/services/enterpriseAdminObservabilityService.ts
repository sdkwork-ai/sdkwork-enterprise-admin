import type { SdkWorkPageData, SdkworkBackendClient } from '@sdkwork/log-backend-sdk';

/**
 * Request-log api surfaces published by the owning `sdkwork-log` module
 * (`requestLogs.list` / `requestLogs.retrieve`).
 */
export type EnterpriseAdminRequestApiSurface =
  | 'open-api'
  | 'app-api'
  | 'backend-api'
  | 'internal-api'
  | 'gateway-api'
  | 'unknown';

/**
 * One request-log row projected from `requestLogs.list`. Every field maps a field the owning
 * module actually returns; nothing is synthesized.
 */
export interface EnterpriseAdminRequestLog {
  readonly id: string;
  readonly traceId: string;
  readonly requestId: string;
  readonly tenantId: string | null;
  readonly userId: string | null;
  readonly userName: string | null;
  readonly apiSurface: EnterpriseAdminRequestApiSurface;
  readonly path: string;
  readonly method: string;
  readonly operationId: string | null;
  readonly service: string | null;
  readonly environment: string | null;
  readonly authMode: string | null;
  readonly statusCode: number | null;
  readonly durationMs: number | null;
  readonly errorCode: number | null;
  readonly failedStage: string | null;
  readonly queryParams: string | null;
  readonly requestHeaders: string | null;
  readonly clientIpMasked: string | null;
  /** ISO-8601 timestamp derived from the wire epoch-seconds `createdAt`. */
  readonly createdAt: string;
  readonly expiresAt: string | null;
}

/** One request-log row with the redacted bodies served by `requestLogs.retrieve`. */
export interface EnterpriseAdminRequestLogDetail extends EnterpriseAdminRequestLog {
  readonly requestBody: string | null;
  readonly responseBody: string | null;
}

/** Filters accepted by the observability list port. */
export interface EnterpriseAdminRequestLogListQuery {
  /** Literal path prefix (`requestLogs.list` `path` filter, including nested paths). */
  readonly keyword?: string;
  readonly method?: string;
  /** Exact HTTP status code (`100..=599`); the owning API has no status-class filter. */
  readonly status?: number;
  readonly traceId?: string;
  readonly requestId?: string;
  readonly apiSurface?: EnterpriseAdminRequestApiSurface;
  /** Inclusive lower bound: `YYYY-MM-DD` (local day) or an ISO-8601 instant. */
  readonly from?: string;
  /** Inclusive upper bound: `YYYY-MM-DD` (local day) or an ISO-8601 instant. */
  readonly to?: string;
  readonly page: number;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminRequestLogPage {
  readonly items: readonly EnterpriseAdminRequestLog[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Detail lookup reference. The owning retrieve route is keyed by the request-log row id; a trace or
 * request id is resolved through `requestLogs.list` first.
 */
export type EnterpriseAdminRequestLogReference =
  | { readonly id: string }
  | { readonly traceId: string }
  | { readonly requestId: string };

/** Structural subset of the generated client this feature depends on. */
export interface EnterpriseAdminObservabilityApis {
  readonly requestLogs: Pick<SdkworkBackendClient['log']['requestLogs'], 'list' | 'retrieve'>;
}

export interface EnterpriseAdminObservabilityService {
  listRequests(query: EnterpriseAdminRequestLogListQuery): Promise<EnterpriseAdminRequestLogPage>;
  retrieveRequest(
    reference: EnterpriseAdminRequestLogReference,
    signal?: AbortSignal,
  ): Promise<EnterpriseAdminRequestLogDetail>;
}

export type EnterpriseAdminObservabilityServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

/** Raised when a response or a query does not match the published request-log contract. */
export class EnterpriseAdminObservabilityValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_OBSERVABILITY_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminObservabilityValidationError';
  }
}

/** Typed, locale-neutral transport failure surfaced to the page for localized copy. */
export class EnterpriseAdminObservabilityServiceError extends Error {
  readonly code: EnterpriseAdminObservabilityServiceErrorCode;

  constructor(code: EnterpriseAdminObservabilityServiceErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'EnterpriseAdminObservabilityServiceError';
    this.code = code;
  }
}

type UnknownRecord = Readonly<Record<string, unknown>>;

const API_SURFACES: readonly EnterpriseAdminRequestApiSurface[] = [
  'open-api',
  'app-api',
  'backend-api',
  'internal-api',
  'gateway-api',
  'unknown',
];

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const INTEGER_TEXT_PATTERN = /^-?\d+$/u;
const MAX_PAGE_SIZE = 200;
const MIN_STATUS = 100;
const MAX_STATUS = 599;

function isObject(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminObservabilityValidationError(`request log response is missing ${field}`);
  }
  return value;
}

function optionalText(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new EnterpriseAdminObservabilityValidationError(`request log response field ${field} is not text`);
  }
  return value;
}

function optionalInteger(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && INTEGER_TEXT_PATTERN.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  throw new EnterpriseAdminObservabilityValidationError(`request log response field ${field} is not an integer`);
}

function requireInteger(value: unknown, field: string): number {
  const parsed = optionalInteger(value, field);
  if (parsed === null) {
    throw new EnterpriseAdminObservabilityValidationError(`request log response is missing ${field}`);
  }
  return parsed;
}

function statusCodeValue(value: unknown): number | null {
  const parsed = optionalInteger(value, 'statusCode');
  if (parsed === null) return null;
  if (parsed < MIN_STATUS || parsed > MAX_STATUS) {
    throw new EnterpriseAdminObservabilityValidationError('request log response statusCode is out of range');
  }
  return parsed;
}

function nonNegativeInteger(value: unknown, field: string): number | null {
  const parsed = optionalInteger(value, field);
  if (parsed === null) return null;
  if (parsed < 0) {
    throw new EnterpriseAdminObservabilityValidationError(`request log response field ${field} is negative`);
  }
  return parsed;
}

function epochSecondsIso(value: unknown, field: string): string {
  const seconds = requireInteger(value, field);
  return new Date(seconds * 1000).toISOString();
}

function optionalEpochSecondsIso(value: unknown, field: string): string | null {
  const seconds = optionalInteger(value, field);
  return seconds === null ? null : new Date(seconds * 1000).toISOString();
}

function apiSurfaceValue(value: unknown): EnterpriseAdminRequestApiSurface {
  const surface = requiredText(value, 'apiSurface');
  return API_SURFACES.find((candidate) => candidate === surface) ?? 'unknown';
}

function parseRequestLogRecord(record: UnknownRecord): EnterpriseAdminRequestLog {
  return {
    id: requiredText(record.id, 'id'),
    traceId: requiredText(record.traceId, 'traceId'),
    requestId: requiredText(record.requestId, 'requestId'),
    tenantId: optionalText(record.tenantId, 'tenantId'),
    userId: optionalText(record.userId, 'userId'),
    userName: optionalText(record.userName, 'userName'),
    apiSurface: apiSurfaceValue(record.apiSurface),
    path: requiredText(record.path, 'path'),
    method: requiredText(record.method, 'method'),
    operationId: optionalText(record.operationId, 'operationId'),
    service: optionalText(record.service, 'service'),
    environment: optionalText(record.environment, 'environment'),
    authMode: optionalText(record.authMode, 'authMode'),
    statusCode: statusCodeValue(record.statusCode),
    durationMs: nonNegativeInteger(record.durationMs, 'durationMs'),
    errorCode: optionalInteger(record.errorCode, 'errorCode'),
    failedStage: optionalText(record.failedStage, 'failedStage'),
    queryParams: optionalText(record.queryParams, 'queryParams'),
    requestHeaders: optionalText(record.requestHeaders, 'requestHeaders'),
    clientIpMasked: optionalText(record.clientIpMasked, 'clientIpMasked'),
    createdAt: epochSecondsIso(record.createdAt, 'createdAt'),
    expiresAt: optionalEpochSecondsIso(record.expiresAt, 'expiresAt'),
  };
}

/** Projects one `requestLogs.list` item; exported for contract tests. */
export function parseEnterpriseAdminRequestLog(value: unknown): EnterpriseAdminRequestLog {
  if (!isObject(value)) {
    throw new EnterpriseAdminObservabilityValidationError('request log response item is not an object');
  }
  return parseRequestLogRecord(value);
}

/** Projects one `requestLogs.retrieve` item; exported for contract tests. */
export function parseEnterpriseAdminRequestLogDetail(value: unknown): EnterpriseAdminRequestLogDetail {
  if (!isObject(value)) {
    throw new EnterpriseAdminObservabilityValidationError('request log detail response is not an object');
  }
  return {
    ...parseRequestLogRecord(value),
    requestBody: optionalText(value.requestBody, 'requestBody'),
    responseBody: optionalText(value.responseBody, 'responseBody'),
  };
}

function toServiceError(
  reason: unknown,
): EnterpriseAdminObservabilityValidationError | EnterpriseAdminObservabilityServiceError {
  if (
    reason instanceof EnterpriseAdminObservabilityValidationError
    || reason instanceof EnterpriseAdminObservabilityServiceError
  ) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus')
    ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (
    message.includes('Access-Token')
    || sdkCode === 'UNAUTHORIZED'
    || sdkCode === 'TOKEN_EXPIRED'
    || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401
  ) {
    return new EnterpriseAdminObservabilityServiceError(
      'AUTH_REQUIRED',
      'The session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminObservabilityServiceError(
      'PERMISSION_DENIED',
      'This account cannot read request logs.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminObservabilityServiceError(
      'NOT_FOUND',
      'The request log was not found.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminObservabilityServiceError(
      'VALIDATION_FAILED',
      'The request log query was rejected. Adjust the filters and retry.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminObservabilityServiceError(
      'CONFLICT',
      'The request log changed while it was being read. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminObservabilityServiceError(
      'NETWORK_FAILED',
      'The request log service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT' || httpStatus === 504) {
    return new EnterpriseAdminObservabilityServiceError(
      'TIMEOUT',
      'The request log service timed out. Retry shortly.',
      reason,
    );
  }
  return new EnterpriseAdminObservabilityServiceError(
    'SERVER_FAILED',
    'The request log service is unavailable. Retry shortly.',
    reason,
  );
}

async function requestObservability<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

function positiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new EnterpriseAdminObservabilityValidationError(`request log query ${field} must be a positive integer`);
  }
  return value;
}

/** `YYYY-MM-DD` becomes a local day boundary; any other value must parse as an ISO-8601 instant. */
function epochSecondsBoundary(value: string, boundary: 'start' | 'end', field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminObservabilityValidationError(`request log query ${field} is empty`);
  }
  const candidate = DATE_ONLY_PATTERN.test(trimmed)
    ? `${trimmed}T${boundary === 'start' ? '00:00:00.000' : '23:59:59.999'}`
    : trimmed;
  const parsed = Date.parse(candidate);
  if (Number.isNaN(parsed)) {
    throw new EnterpriseAdminObservabilityValidationError(`request log query ${field} is not a valid date`);
  }
  return String(Math.floor(parsed / 1000));
}

function trimmedFilter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function buildListParams(query: EnterpriseAdminRequestLogListQuery): NonNullable<
  Parameters<EnterpriseAdminObservabilityApis['requestLogs']['list']>[0]
> {
  const page = positiveInteger(query.page, 'page');
  const pageSize = positiveInteger(query.pageSize, 'pageSize');
  if (pageSize > MAX_PAGE_SIZE) {
    throw new EnterpriseAdminObservabilityValidationError(
      `request log query pageSize must not exceed ${MAX_PAGE_SIZE}`,
    );
  }
  if (query.status !== undefined) {
    if (!Number.isSafeInteger(query.status) || query.status < MIN_STATUS || query.status > MAX_STATUS) {
      throw new EnterpriseAdminObservabilityValidationError(
        `request log query status must be an HTTP status code in ${MIN_STATUS}..${MAX_STATUS}`,
      );
    }
  }
  const keyword = trimmedFilter(query.keyword);
  const method = trimmedFilter(query.method);
  const traceId = trimmedFilter(query.traceId);
  const requestId = trimmedFilter(query.requestId);
  const from = trimmedFilter(query.from);
  const to = trimmedFilter(query.to);
  const createdFrom = from === undefined ? undefined : epochSecondsBoundary(from, 'start', 'from');
  const createdTo = to === undefined ? undefined : epochSecondsBoundary(to, 'end', 'to');
  if (createdFrom !== undefined && createdTo !== undefined && Number(createdFrom) > Number(createdTo)) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log query from must not be later than to',
    );
  }
  return {
    page,
    pageSize,
    ...(keyword === undefined ? {} : { path: keyword }),
    ...(method === undefined ? {} : { method }),
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(traceId === undefined ? {} : { traceId }),
    ...(requestId === undefined ? {} : { requestId }),
    ...(query.apiSurface === undefined ? {} : { apiSurface: query.apiSurface }),
    ...(createdFrom === undefined ? {} : { createdFrom }),
    ...(createdTo === undefined ? {} : { createdTo }),
  };
}

function toPage(
  data: SdkWorkPageData,
  query: EnterpriseAdminRequestLogListQuery,
): EnterpriseAdminRequestLogPage {
  if (!isObject(data) || !Array.isArray(data.items) || !isObject(data.pageInfo)) {
    throw new EnterpriseAdminObservabilityValidationError('request log list response is invalid');
  }
  const pageInfo = data.pageInfo;
  const totalText = pageInfo.totalItems;
  if (typeof totalText !== 'string') {
    throw new EnterpriseAdminObservabilityValidationError('request log list response is missing the total');
  }
  const total = Number(totalText);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminObservabilityValidationError('request log list response total is invalid');
  }
  const page = pageInfo.page ?? query.page;
  const pageSize = pageInfo.pageSize ?? query.pageSize;
  return {
    items: data.items.map(parseEnterpriseAdminRequestLog),
    total,
    page,
    pageSize,
  };
}

async function resolveReferenceId(
  apis: EnterpriseAdminObservabilityApis,
  reference: EnterpriseAdminRequestLogReference,
  signal: AbortSignal | undefined,
): Promise<string> {
  if ('id' in reference) {
    return requiredText(reference.id, 'id');
  }
  const filter = 'traceId' in reference
    ? { traceId: requiredText(reference.traceId, 'traceId') }
    : { requestId: requiredText(reference.requestId, 'requestId') };
  const page = await apis.requestLogs.list(
    { ...filter, page: 1, pageSize: 1 },
    { ...(signal === undefined ? {} : { signal }) },
  );
  const first = page.items[0];
  if (first === undefined) {
    throw new EnterpriseAdminObservabilityServiceError(
      'NOT_FOUND',
      'No request log matches the supplied reference.',
    );
  }
  return requiredText(first['id'], 'id');
}

/**
 * Creates the observability service over the owning module's generated request-log operations.
 * The service never constructs HTTP requests, URLs, or credentials.
 */
export function createEnterpriseAdminObservabilityService(
  apis: EnterpriseAdminObservabilityApis,
): EnterpriseAdminObservabilityService {
  return {
    async listRequests(query) {
      return requestObservability(async () => {
        const params = buildListParams(query);
        const result = await apis.requestLogs.list(
          params,
          { ...(query.signal === undefined ? {} : { signal: query.signal }) },
        );
        return toPage(result, query);
      });
    },

    async retrieveRequest(reference, signal) {
      return requestObservability(async () => {
        const id = await resolveReferenceId(apis, reference, signal);
        const item = await apis.requestLogs.retrieve(
          id,
          { ...(signal === undefined ? {} : { signal }) },
        );
        return parseEnterpriseAdminRequestLogDetail(item);
      });
    },
  };
}
