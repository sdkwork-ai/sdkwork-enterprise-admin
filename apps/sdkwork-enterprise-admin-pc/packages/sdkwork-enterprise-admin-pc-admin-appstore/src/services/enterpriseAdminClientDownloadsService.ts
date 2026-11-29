import type { SdkworkBackendClient } from '@sdkwork/appstore-backend-sdk';

/**
 * Market release lifecycle codes published by the Appstore backend market API.
 *
 * The owning module stores and filters releases by these lowercase codes
 * (`MarketStatus::as_str`). Its generated response schema is an untyped
 * `additionalProperties: true` item, so the Rust enum may also appear by
 * serde variant name (`Published`); both wire forms normalize to one code.
 */
export const CLIENT_RELEASE_MARKET_STATUSES = [
  'draft',
  'submitted',
  'in_review',
  'approved',
  'rejected',
  'published',
  'retired',
] as const;

export type ClientReleaseMarketStatus = (typeof CLIENT_RELEASE_MARKET_STATUSES)[number];

const MARKET_STATUS_BY_WIRE_VALUE: Readonly<Record<string, ClientReleaseMarketStatus>> = {
  draft: 'draft',
  Draft: 'draft',
  submitted: 'submitted',
  Submitted: 'submitted',
  in_review: 'in_review',
  InReview: 'in_review',
  approved: 'approved',
  Approved: 'approved',
  rejected: 'rejected',
  Rejected: 'rejected',
  published: 'published',
  Published: 'published',
  retired: 'retired',
  Retired: 'retired',
};

/** One client release distribution record projected from `MarketRelease`. */
export interface ClientRelease {
  readonly id: string;
  readonly appId: string;
  readonly listingId: string;
  readonly releaseId: string;
  readonly channelId: string;
  readonly marketReleaseNo: string;
  readonly marketStatus: ClientReleaseMarketStatus;
  readonly rolloutPercent: number | null;
  readonly countries: readonly string[];
  readonly storeUrl: string | null;
  readonly externalReleaseId: string | null;
  readonly submittedAt: string | null;
  readonly approvedAt: string | null;
  readonly releasedAt: string | null;
  readonly rejectedAt: string | null;
  readonly lastSyncedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** One Appstore market channel from the channel directory read. */
export interface ClientChannel {
  readonly id: string;
  readonly channelCode: string;
  readonly provider: string;
}

export interface ClientReleasePageInfo {
  readonly mode: 'offset' | 'cursor';
  readonly pageSize: number;
  readonly totalItems: number | null;
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

export interface ClientReleasePage {
  readonly items: readonly ClientRelease[];
  readonly pageInfo: ClientReleasePageInfo;
}

export interface ClientChannelPage {
  readonly items: readonly ClientChannel[];
  readonly pageInfo: ClientReleasePageInfo;
}

export interface ClientReleaseQuery {
  /** Owning-module release id; sent as the backend `release_id` filter. */
  readonly releaseId?: string;
  /** Owning-module market channel id; sent as the backend `channel_id` filter. */
  readonly channelId?: string;
  /** Distribution status filter; `all` or an omitted value lists every status. */
  readonly marketStatus?: ClientReleaseMarketStatus | 'all';
  /** Cursor returned by the previous page; omit for the first page. */
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ClientChannelQuery {
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

/** Structural slices of the generated Appstore backend client wired by the composition root. */
export interface EnterpriseAdminClientDownloadsApis {
  readonly marketReleases: Pick<
    SdkworkBackendClient['market']['appstore']['marketReleases'],
    'list'
  >;
  readonly marketChannels: Pick<
    SdkworkBackendClient['market']['appstore']['marketChannels'],
    'list'
  >;
}

export interface EnterpriseAdminClientDownloadsService {
  listReleases(query?: ClientReleaseQuery): Promise<ClientReleasePage>;
  listChannels(query?: ClientChannelQuery): Promise<ClientChannelPage>;
}

export type EnterpriseAdminClientDownloadsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminClientDownloadsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_CLIENT_DOWNLOADS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminClientDownloadsValidationError';
  }
}

export class EnterpriseAdminClientDownloadsServiceError extends Error {
  readonly code: EnterpriseAdminClientDownloadsServiceErrorCode;

  constructor(code: EnterpriseAdminClientDownloadsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminClientDownloadsServiceError';
    this.code = code;
  }
}

type MarketReleasesListParams = NonNullable<
  Parameters<SdkworkBackendClient['market']['appstore']['marketReleases']['list']>[0]
>;
type MarketChannelsListParams = NonNullable<
  Parameters<SdkworkBackendClient['market']['appstore']['marketChannels']['list']>[0]
>;
type ReleasesRequestOptions = Parameters<
  SdkworkBackendClient['market']['appstore']['marketReleases']['list']
>[1];
type ChannelsRequestOptions = Parameters<
  SdkworkBackendClient['market']['appstore']['marketChannels']['list']
>[1];

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 200;

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown, label: string): Readonly<Record<string, unknown>> {
  if (!isObject(value)) {
    throw new EnterpriseAdminClientDownloadsValidationError(`The ${label} Appstore payload is not an object.`);
  }
  return value;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminClientDownloadsValidationError(`The Appstore response is missing the field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function optionalInteger(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.trunc(value);
}

function stringList(value: unknown, field: string): readonly string[] {
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminClientDownloadsValidationError(
      `The Appstore response field ${field} is not a string array.`,
    );
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function marketStatusOf(value: unknown): ClientReleaseMarketStatus {
  if (typeof value === 'string') {
    const status = MARKET_STATUS_BY_WIRE_VALUE[value.trim()];
    if (status !== undefined) return status;
  }
  throw new EnterpriseAdminClientDownloadsValidationError('The Appstore release market status is not supported.');
}

function pageItemsOf(value: unknown): readonly unknown[] {
  const record = recordOf(value, 'list');
  const items = record.items;
  if (!Array.isArray(items)) {
    throw new EnterpriseAdminClientDownloadsValidationError('The Appstore list response has no items array.');
  }
  return items;
}

function mapPageInfo(value: unknown, fallbackPageSize: number): ClientReleasePageInfo {
  const record = recordOf(value, 'pageInfo');
  const mode = record.mode;
  if (mode !== 'offset' && mode !== 'cursor') {
    throw new EnterpriseAdminClientDownloadsValidationError('The Appstore page info mode is not supported.');
  }
  const totalItemsRaw = record.totalItems;
  const totalItems = typeof totalItemsRaw === 'string'
    ? Number.parseInt(totalItemsRaw, 10)
    : typeof totalItemsRaw === 'number'
      ? totalItemsRaw
      : null;
  return {
    mode,
    pageSize: optionalInteger(record.pageSize) ?? fallbackPageSize,
    totalItems: totalItems !== null && Number.isSafeInteger(totalItems) && totalItems >= 0 ? totalItems : null,
    hasMore: record.hasMore === true,
    nextCursor: optionalText(record.nextCursor),
  };
}

function pageRecordOf(value: unknown): { readonly items: readonly unknown[]; readonly pageInfo: unknown } {
  const record = recordOf(value, 'list');
  const pageInfo = record.pageInfo;
  if (!isObject(pageInfo)) {
    throw new EnterpriseAdminClientDownloadsValidationError('The Appstore list response has no pageInfo object.');
  }
  return { items: pageItemsOf(record), pageInfo };
}

/** Projects one generated `MarketRelease` item into the console view type. */
export function parseClientRelease(value: unknown): ClientRelease {
  const record = recordOf(value, 'market release');
  return {
    id: requiredText(record.id, 'id'),
    appId: requiredText(record.app_id, 'app_id'),
    listingId: requiredText(record.listing_id, 'listing_id'),
    releaseId: requiredText(record.release_id, 'release_id'),
    channelId: requiredText(record.channel_id, 'channel_id'),
    marketReleaseNo: requiredText(record.market_release_no, 'market_release_no'),
    marketStatus: marketStatusOf(record.market_status),
    rolloutPercent: optionalInteger(record.rollout_percent),
    countries: stringList(record.countries, 'countries'),
    storeUrl: optionalText(record.store_url),
    externalReleaseId: optionalText(record.external_release_id),
    submittedAt: optionalText(record.submitted_at),
    approvedAt: optionalText(record.approved_at),
    releasedAt: optionalText(record.released_at),
    rejectedAt: optionalText(record.rejected_at),
    lastSyncedAt: optionalText(record.last_synced_at),
    createdAt: requiredText(record.created_at, 'created_at'),
    updatedAt: requiredText(record.updated_at, 'updated_at'),
  };
}

/** Projects one generated `MarketChannel` item into the console channel view type. */
export function parseClientChannel(value: unknown): ClientChannel {
  const record = recordOf(value, 'market channel');
  return {
    id: requiredText(record.id, 'id'),
    channelCode: requiredText(record.channel_code, 'channel_code'),
    provider: requiredText(record.provider, 'provider'),
  };
}

function commandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminClientDownloadsValidationError(`The ${field} filter cannot be empty.`);
  }
  return trimmed;
}

function normalizePageSize(value: number | undefined): number {
  if (value === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new EnterpriseAdminClientDownloadsValidationError(
      `The pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}.`,
    );
  }
  return value;
}

function optionalFilter(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : commandText(trimmed, field);
}

function optionalCursor(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function normalizeReleaseQuery(query: ClientReleaseQuery): {
  readonly listParams: MarketReleasesListParams;
  readonly requestOptions: ReleasesRequestOptions;
} {
  const releaseId = optionalFilter(query.releaseId, 'releaseId');
  const channelId = optionalFilter(query.channelId, 'channelId');
  const cursor = optionalCursor(query.cursor);
  const pageSize = normalizePageSize(query.pageSize);
  const requestedStatus = query.marketStatus;
  let marketStatus: ClientReleaseMarketStatus | undefined;
  if (requestedStatus !== undefined && requestedStatus !== 'all') {
    marketStatus = marketStatusOf(requestedStatus);
  }
  return {
    listParams: {
      pageSize,
      ...(releaseId === undefined ? {} : { releaseId }),
      ...(channelId === undefined ? {} : { channelId }),
      ...(marketStatus === undefined ? {} : { marketStatus }),
      ...(cursor === undefined ? {} : { cursor }),
    },
    requestOptions: query.signal === undefined ? undefined : { signal: query.signal },
  };
}

function normalizeChannelQuery(query: ClientChannelQuery): {
  readonly listParams: MarketChannelsListParams;
  readonly requestOptions: ChannelsRequestOptions;
} {
  const cursor = optionalCursor(query.cursor);
  const pageSize = normalizePageSize(query.pageSize);
  return {
    listParams: {
      pageSize,
      ...(cursor === undefined ? {} : { cursor }),
    },
    requestOptions: query.signal === undefined ? undefined : { signal: query.signal },
  };
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(
  reason: unknown,
): EnterpriseAdminClientDownloadsValidationError | EnterpriseAdminClientDownloadsServiceError {
  if (reason instanceof EnterpriseAdminClientDownloadsValidationError) return reason;
  if (reason instanceof EnterpriseAdminClientDownloadsServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus')
    ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401) {
    return new EnterpriseAdminClientDownloadsServiceError(
      'AUTH_REQUIRED',
      'The session has no valid access token.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminClientDownloadsServiceError(
      'PERMISSION_DENIED',
      'The account cannot read Appstore release records.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminClientDownloadsServiceError(
      'NOT_FOUND',
      'The requested Appstore record was not found.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminClientDownloadsServiceError(
      'VALIDATION_FAILED',
      'The Appstore request parameters are invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminClientDownloadsServiceError(
      'CONFLICT',
      'The Appstore record state changed.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR' || sdkCode === 'CANCELLED') {
    return new EnterpriseAdminClientDownloadsServiceError(
      'NETWORK_FAILED',
      'The Appstore service is unreachable.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminClientDownloadsServiceError(
      'TIMEOUT',
      'The Appstore service timed out.',
      reason,
    );
  }
  return new EnterpriseAdminClientDownloadsServiceError(
    'SERVER_FAILED',
    'The Appstore service is temporarily unavailable.',
    reason,
  );
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

/**
 * Builds the client-downloads service from the generated Appstore backend client slices.
 *
 * Only the two published read operations exist on the backend admin API:
 * `appstore.marketReleases.list` and `appstore.marketChannels.list`. The page needs
 * release artifact reads and download URL resolution, which the backend admin API does
 * not publish; this service therefore never exposes `retrieveRelease`, `listArtifacts`,
 * or `resolveDownloadUrl` and never infers an artifact URL or checksum.
 */
export function createEnterpriseAdminClientDownloadsService(
  apis: EnterpriseAdminClientDownloadsApis,
): EnterpriseAdminClientDownloadsService {
  return {
    async listReleases(query = {}) {
      return request(async () => {
        const { listParams, requestOptions } = normalizeReleaseQuery(query);
        const page = await apis.marketReleases.list(listParams, requestOptions);
        const mapped = pageRecordOf(page);
        return {
          items: mapped.items.map(parseClientRelease),
          pageInfo: mapPageInfo(mapped.pageInfo, normalizePageSize(query.pageSize)),
        };
      });
    },
    async listChannels(query = {}) {
      return request(async () => {
        const { listParams, requestOptions } = normalizeChannelQuery(query);
        const page = await apis.marketChannels.list(listParams, requestOptions);
        const mapped = pageRecordOf(page);
        return {
          items: mapped.items.map(parseClientChannel),
          pageInfo: mapPageInfo(mapped.pageInfo, normalizePageSize(query.pageSize)),
        };
      });
    },
  };
}
