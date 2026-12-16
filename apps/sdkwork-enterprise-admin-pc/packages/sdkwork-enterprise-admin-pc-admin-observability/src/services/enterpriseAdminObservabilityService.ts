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

/** HTTP status class published by `requestLogs.list` and `requestLogs.statusSummary.retrieve`. */
export type EnterpriseAdminRequestStatusClass = '2xx' | '3xx' | '4xx' | '5xx';

/** Filters accepted by the observability list and status-summary ports. */
export interface EnterpriseAdminRequestLogFilterQuery {
  /** Literal path prefix (`requestLogs.list` `path` filter, including nested paths). */
  readonly keyword?: string;
  readonly method?: string;
  /** Exact HTTP status code (`100..=599`). */
  readonly status?: number;
  /** Server-side HTTP status class filter (`2xx`..`5xx`). */
  readonly statusClass?: EnterpriseAdminRequestStatusClass;
  readonly traceId?: string;
  readonly requestId?: string;
  readonly apiSurface?: EnterpriseAdminRequestApiSurface;
  /** Inclusive lower bound: `YYYY-MM-DD` (local day) or an ISO-8601 instant. */
  readonly from?: string;
  /** Inclusive upper bound: `YYYY-MM-DD` (local day) or an ISO-8601 instant. */
  readonly to?: string;
}

/** Sortable request-log fields, named by their API schema field names (`API_SPEC.md` §16.5). */
export type EnterpriseAdminRequestLogSortField = 'createdAt' | 'durationMs' | 'statusCode';

/** One sort key: `desc` is the wire `-field` form (for example `-durationMs`, slowest first). */
export interface EnterpriseAdminRequestLogSort {
  readonly field: EnterpriseAdminRequestLogSortField;
  readonly direction: 'asc' | 'desc';
}

/** Maximum sort keys one list query may carry (`API_SPEC.md` §16.5). */
export const MAX_REQUEST_LOG_SORT_FIELDS = 3;

/** Filters accepted by the observability list port. */
export interface EnterpriseAdminRequestLogListQuery extends EnterpriseAdminRequestLogFilterQuery {
  readonly page: number;
  readonly pageSize: number;
  /**
   * Server-side sort keys in priority order. Omitted means the documented
   * default `-createdAt` (newest first). Sorting is pushed to the owning
   * module's SQL `ORDER BY`; it is never applied to a page sample here.
   */
  readonly sort?: readonly EnterpriseAdminRequestLogSort[];
  readonly signal?: AbortSignal;
}

/** Filters accepted by the observability server-side aggregate port. */
export interface EnterpriseAdminRequestLogSummaryQuery extends EnterpriseAdminRequestLogFilterQuery {
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminRequestLogPage {
  readonly items: readonly EnterpriseAdminRequestLog[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Server-side duration metrics projected from
 * `requestLogs.statusSummary.retrieve`. `count` is the number of matching
 * requests that recorded a duration. The statistics are `null` exactly when the
 * filtered set recorded no duration: an average over zero samples does not
 * exist, so it is never rendered as a fabricated `0`.
 */
export interface EnterpriseAdminRequestDurationSummary {
  /** Matching requests with a recorded duration (`<= total`). */
  readonly count: number;
  /** Mean recorded duration in milliseconds; `null` when nothing was recorded. */
  readonly avgDurationMs: number | null;
  /** Largest recorded duration in milliseconds; `null` when nothing was recorded. */
  readonly maxDurationMs: number | null;
  /** Nearest-rank p95 recorded duration in milliseconds; `null` when nothing was recorded. */
  readonly p95DurationMs: number | null;
}

/**
 * Server-side request-log aggregate projected from
 * `requestLogs.statusSummary.retrieve`. Every count and duration statistic is
 * computed by the owning module over the complete filtered set; nothing is
 * derived from a page sample.
 */
export interface EnterpriseAdminRequestStatusSummary {
  /** Rows matching the filters (`sum(counts) + unclassified`). */
  readonly total: number;
  /** Rows whose status code is absent or outside `200..=599`. */
  readonly unclassified: number;
  readonly counts: Readonly<Record<EnterpriseAdminRequestStatusClass, number>>;
  /**
   * Duration metrics over the same filtered set, or `null` when the response
   * shape does not publish them (older server or generated SDK). The page must
   * render `null` as an explicit "not available" state, never as zero.
   */
  readonly duration: EnterpriseAdminRequestDurationSummary | null;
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
  readonly requestLogs: Pick<
    SdkworkBackendClient['log']['requestLogs'],
    'list' | 'retrieve' | 'statusSummary'
  >;
}

export interface EnterpriseAdminObservabilityService {
  listRequests(query: EnterpriseAdminRequestLogListQuery): Promise<EnterpriseAdminRequestLogPage>;
  /** Server-side status-class aggregate for a filter set (no page sample). */
  summarizeRequests(
    query: EnterpriseAdminRequestLogSummaryQuery,
  ): Promise<EnterpriseAdminRequestStatusSummary>;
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

const STATUS_CLASSES: readonly EnterpriseAdminRequestStatusClass[] = [
  '2xx',
  '3xx',
  '4xx',
  '5xx',
];

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const INTEGER_TEXT_PATTERN = /^-?\d+$/u;

const SORT_FIELDS: readonly EnterpriseAdminRequestLogSortField[] = [
  'createdAt',
  'durationMs',
  'statusCode',
];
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

function statusClassValue(value: unknown): EnterpriseAdminRequestStatusClass {
  const statusClass = requiredText(value, 'statusClass');
  const known = STATUS_CLASSES.find((candidate) => candidate === statusClass);
  if (known === undefined) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log response statusClass is not a known HTTP status class',
    );
  }
  return known;
}

function requiredNonNegativeInteger(value: unknown, field: string): number {
  const parsed = nonNegativeInteger(value, field);
  if (parsed === null) {
    throw new EnterpriseAdminObservabilityValidationError(`request log response is missing ${field}`);
  }
  return parsed;
}

/**
 * Projects the optional `duration` aggregate of a status summary.
 *
 * An absent object means the response shape does not publish duration metrics
 * (older server or generated SDK); it is reported as `null` so the page can
 * render an explicit "not available" state instead of a fabricated zero. When
 * the object is present its statistics are validated strictly: the sample count
 * is a non-negative integer no larger than the filtered total, and the
 * statistics are present exactly when at least one duration was sampled.
 */
function durationSummaryValue(
  value: unknown,
  total: number,
): EnterpriseAdminRequestDurationSummary | null {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary duration is not an object',
    );
  }
  const count = requiredNonNegativeInteger(value.count, 'duration.count');
  if (count > total) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary duration sample count exceeds the filtered total',
    );
  }
  const avgDurationMs = nonNegativeInteger(value.avgDurationMs, 'duration.avgDurationMs');
  const maxDurationMs = nonNegativeInteger(value.maxDurationMs, 'duration.maxDurationMs');
  const p95DurationMs = nonNegativeInteger(value.p95DurationMs, 'duration.p95DurationMs');
  if (count === 0) {
    if (avgDurationMs !== null || maxDurationMs !== null || p95DurationMs !== null) {
      throw new EnterpriseAdminObservabilityValidationError(
        'request log status summary duration reports statistics without any recorded duration',
      );
    }
    return { count, avgDurationMs: null, maxDurationMs: null, p95DurationMs: null };
  }
  if (avgDurationMs === null || maxDurationMs === null) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary duration is missing its recorded statistics',
    );
  }
  if (avgDurationMs > maxDurationMs) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary duration average exceeds the maximum',
    );
  }
  if (p95DurationMs !== null && p95DurationMs > maxDurationMs) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary duration p95 exceeds the maximum',
    );
  }
  return { count, avgDurationMs, maxDurationMs, p95DurationMs };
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

/**
 * Projects one `requestLogs.statusSummary.retrieve` item; exported for contract tests. The
 * aggregate is validated for internal consistency so an inconsistent server response (including
 * an incoherent duration aggregate) is reported as a typed validation failure instead of being
 * rendered as fabricated counts. A response without the duration aggregate keeps `duration: null`
 * so the page can state that the metric is not available.
 */
export function parseEnterpriseAdminRequestStatusSummary(
  value: unknown,
): EnterpriseAdminRequestStatusSummary {
  if (!isObject(value)) {
    throw new EnterpriseAdminObservabilityValidationError('request log status summary response is not an object');
  }
  const total = requiredNonNegativeInteger(value.total, 'total');
  const unclassified = requiredNonNegativeInteger(value.unclassified, 'unclassified');
  if (!Array.isArray(value.statusClasses)) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary response is missing statusClasses',
    );
  }
  const counts: Record<EnterpriseAdminRequestStatusClass, number> = {
    '2xx': 0,
    '3xx': 0,
    '4xx': 0,
    '5xx': 0,
  };
  const seen = new Set<EnterpriseAdminRequestStatusClass>();
  for (const entry of value.statusClasses) {
    if (!isObject(entry)) {
      throw new EnterpriseAdminObservabilityValidationError(
        'request log status summary statusClasses entry is not an object',
      );
    }
    const statusClass = statusClassValue(entry.statusClass);
    if (seen.has(statusClass)) {
      throw new EnterpriseAdminObservabilityValidationError(
        `request log status summary repeats the ${statusClass} class`,
      );
    }
    seen.add(statusClass);
    counts[statusClass] = requiredNonNegativeInteger(entry.count, 'count');
  }
  for (const statusClass of STATUS_CLASSES) {
    if (!seen.has(statusClass)) {
      throw new EnterpriseAdminObservabilityValidationError(
        `request log status summary is missing the ${statusClass} class`,
      );
    }
  }
  const classed = STATUS_CLASSES.reduce((sum, statusClass) => sum + counts[statusClass], 0);
  if (classed + unclassified !== total) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log status summary counts do not add up to the total',
    );
  }
  return { total, unclassified, counts, duration: durationSummaryValue(value.duration, total) };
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

type RequestLogListParams = NonNullable<
  Parameters<EnterpriseAdminObservabilityApis['requestLogs']['list']>[0]
>;

/** Filter-only parameter object shared by `requestLogs.list` and `requestLogs.statusSummary.retrieve`. */
type RequestLogFilterParams = Pick<
  RequestLogListParams,
  | 'path'
  | 'method'
  | 'status'
  | 'statusClass'
  | 'traceId'
  | 'requestId'
  | 'apiSurface'
  | 'createdFrom'
  | 'createdTo'
>;

/**
 * Validates structured sort keys against the published wire grammar
 * (`API_SPEC.md` §14.1.1: at most three fields, no field repeated) and
 * serializes them (`-durationMs` for slowest first, `durationMs` ascending).
 * An empty list omits the parameter so the server default order applies.
 */
function buildSortClause(
  sort: readonly EnterpriseAdminRequestLogSort[] | undefined,
): string | undefined {
  if (sort === undefined || sort.length === 0) return undefined;
  if (sort.length > MAX_REQUEST_LOG_SORT_FIELDS) {
    throw new EnterpriseAdminObservabilityValidationError(
      `request log query sort must not exceed ${MAX_REQUEST_LOG_SORT_FIELDS} fields`,
    );
  }
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const entry of sort) {
    if (
      entry === null
      || typeof entry !== 'object'
      || !SORT_FIELDS.some((field) => field === entry.field)
      || (entry.direction !== 'asc' && entry.direction !== 'desc')
    ) {
      throw new EnterpriseAdminObservabilityValidationError(
        'request log query sort field must be createdAt, durationMs, or statusCode with an asc or desc direction',
      );
    }
    if (seen.has(entry.field)) {
      throw new EnterpriseAdminObservabilityValidationError(
        'request log query sort must not repeat a field',
      );
    }
    seen.add(entry.field);
    parts.push(entry.direction === 'desc' ? `-${entry.field}` : entry.field);
  }
  return parts.join(',');
}

/** Validates and maps the shared list/aggregate filters onto the generated SDK parameter names. */
function buildFilterParams(query: EnterpriseAdminRequestLogFilterQuery): RequestLogFilterParams {
  if (query.status !== undefined) {
    if (!Number.isSafeInteger(query.status) || query.status < MIN_STATUS || query.status > MAX_STATUS) {
      throw new EnterpriseAdminObservabilityValidationError(
        `request log query status must be an HTTP status code in ${MIN_STATUS}..${MAX_STATUS}`,
      );
    }
  }
  if (
    query.statusClass !== undefined
    && !STATUS_CLASSES.some((candidate) => candidate === query.statusClass)
  ) {
    throw new EnterpriseAdminObservabilityValidationError(
      'request log query statusClass must be one of 2xx, 3xx, 4xx, 5xx',
    );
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
    ...(keyword === undefined ? {} : { path: keyword }),
    ...(method === undefined ? {} : { method }),
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.statusClass === undefined ? {} : { statusClass: query.statusClass }),
    ...(traceId === undefined ? {} : { traceId }),
    ...(requestId === undefined ? {} : { requestId }),
    ...(query.apiSurface === undefined ? {} : { apiSurface: query.apiSurface }),
    ...(createdFrom === undefined ? {} : { createdFrom }),
    ...(createdTo === undefined ? {} : { createdTo }),
  };
}

function buildListParams(query: EnterpriseAdminRequestLogListQuery): RequestLogListParams {
  const page = positiveInteger(query.page, 'page');
  const pageSize = positiveInteger(query.pageSize, 'pageSize');
  if (pageSize > MAX_PAGE_SIZE) {
    throw new EnterpriseAdminObservabilityValidationError(
      `request log query pageSize must not exceed ${MAX_PAGE_SIZE}`,
    );
  }
  const sort = buildSortClause(query.sort);
  return {
    page,
    pageSize,
    ...buildFilterParams(query),
    ...(sort === undefined ? {} : { sort }),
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

    async summarizeRequests(query) {
      return requestObservability(async () => {
        const params = buildFilterParams(query);
        const result = await apis.requestLogs.statusSummary.retrieve(
          params,
          { ...(query.signal === undefined ? {} : { signal: query.signal }) },
        );
        return parseEnterpriseAdminRequestStatusSummary(result);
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
