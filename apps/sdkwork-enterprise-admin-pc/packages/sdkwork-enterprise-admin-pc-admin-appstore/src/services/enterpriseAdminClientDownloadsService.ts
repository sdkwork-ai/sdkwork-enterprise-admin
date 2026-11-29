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

/**
 * Storefront release lifecycle codes read through the backend-admin release
 * namespace (`appstore.releases.list`), one per `ReleaseStatus` variant.
 */
export const CLIENT_RELEASE_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'published',
  'retired',
] as const;

export type ClientReleaseStatus = (typeof CLIENT_RELEASE_STATUSES)[number];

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

const RELEASE_STATUS_BY_WIRE_VALUE: Readonly<Record<string, ClientReleaseStatus>> = {
  draft: 'draft',
  submitted: 'submitted',
  approved: 'approved',
  published: 'published',
  retired: 'retired',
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

/**
 * One storefront release read through the backend-admin release namespace.
 * Every owning-module release state of the tenant is visible to operators.
 */
export interface ClientReleaseRecord {
  readonly id: string;
  readonly releaseNo: string;
  readonly listingId: string;
  readonly channelId: string;
  readonly versionName: string;
  readonly versionCode: string;
  readonly buildNumber: string | null;
  readonly releaseStatus: ClientReleaseStatus;
  readonly minimumOsVersion: string | null;
  readonly submittedAt: string | null;
  readonly approvedAt: string | null;
  readonly publishedAt: string | null;
  readonly retiredAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** One installer artifact of a release (`appstore.releases.artifacts.list`). */
export interface ClientReleaseArtifact {
  readonly id: string;
  readonly artifactNo: string;
  readonly releaseId: string;
  readonly platform: string;
  readonly architecture: string;
  readonly packageFormat: string;
  readonly artifactStatus: string;
  /** Raw byte count as published by the owning module (string, never rounded). */
  readonly fileSizeBytes: string;
  readonly contentType: string;
  readonly checksumSha256: string;
  readonly minOsVersion: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Server-issued installer location returned by `appstore.downloadGrants.create`.
 * `downloadUrl` is signed by the owning module and must never be derived
 * client-side.
 */
export interface ClientDownloadDelivery {
  readonly downloadUrl: string;
  readonly downloadUrlExpiresAt: string;
  readonly platform: string;
  readonly architecture: string;
  readonly packageFormat: string;
  readonly fileSizeBytes: string;
  readonly checksumSha256: string;
}

/** One audit-visible admin download grant with its resolved delivery. */
export interface ClientDownloadGrant {
  readonly id: string;
  readonly grantNo: string;
  readonly listingId: string;
  readonly releaseId: string;
  readonly artifactId: string;
  readonly grantStatus: string;
  readonly grantReason: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
  readonly downloadCount: number;
  readonly maxDownloadCount: number;
  readonly delivery: ClientDownloadDelivery;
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

export interface ClientReleaseRecordPage {
  readonly items: readonly ClientReleaseRecord[];
  readonly pageInfo: ClientReleasePageInfo;
}

export interface ClientReleaseArtifactPage {
  readonly items: readonly ClientReleaseArtifact[];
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

export interface ClientReleaseRecordQuery {
  /** Case-insensitive match on version name, version code, or release number. */
  readonly q?: string;
  /** Release lifecycle status filter; `all` or an omitted value lists every status. */
  readonly status?: ClientReleaseStatus | 'all';
  /** Only releases owning an artifact for this platform. */
  readonly platform?: string;
  readonly channelId?: string;
  readonly listingId?: string;
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ClientArtifactQuery {
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ClientDownloadGrantCommand {
  readonly artifactId: string;
  /**
   * Optional idempotency key; a random UUID is generated when omitted so a
   * double click cannot mint two grants.
   */
  readonly idempotencyKey?: string;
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
  readonly clientReleases: Pick<
    SdkworkBackendClient['releases']['appstore']['releases'],
    'list' | 'retrieve' | 'artifacts'
  >;
  readonly downloadGrants: Pick<
    SdkworkBackendClient['downloadGrants']['appstore']['downloadGrants'],
    'create'
  >;
}

export interface EnterpriseAdminClientDownloadsService {
  /** Market distribution projections (`appstore.marketReleases.list`). */
  listReleases(query?: ClientReleaseQuery): Promise<ClientReleasePage>;
  /** Market channel directory (`appstore.marketChannels.list`). */
  listChannels(query?: ClientChannelQuery): Promise<ClientChannelPage>;
  /** Storefront release inventory (`appstore.releases.list`). */
  listClientReleases(query?: ClientReleaseRecordQuery): Promise<ClientReleaseRecordPage>;
  /** One storefront release (`appstore.releases.retrieve`). */
  retrieveClientRelease(releaseId: string, signal?: AbortSignal): Promise<ClientReleaseRecord>;
  /** Installer artifacts of one release (`appstore.releases.artifacts.list`). */
  listReleaseArtifacts(
    releaseId: string,
    query?: ClientArtifactQuery,
  ): Promise<ClientReleaseArtifactPage>;
  /** Mint a short-lived admin download grant and resolve the signed URL. */
  createDownloadGrant(command: ClientDownloadGrantCommand): Promise<ClientDownloadGrant>;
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
type ClientReleasesListParams = NonNullable<
  Parameters<SdkworkBackendClient['releases']['appstore']['releases']['list']>[0]
>;
type ClientArtifactsListParams = NonNullable<
  Parameters<SdkworkBackendClient['releases']['appstore']['releases']['artifacts']['list']>[1]
>;
type ReleasesRequestOptions = Parameters<
  SdkworkBackendClient['market']['appstore']['marketReleases']['list']
>[1];
type ChannelsRequestOptions = Parameters<
  SdkworkBackendClient['market']['appstore']['marketChannels']['list']
>[1];
type ClientReleasesRequestOptions = Parameters<
  SdkworkBackendClient['releases']['appstore']['releases']['list']
>[1];
type ClientArtifactsRequestOptions = Parameters<
  SdkworkBackendClient['releases']['appstore']['releases']['artifacts']['list']
>[2];
type DownloadGrantRequestOptions = Parameters<
  SdkworkBackendClient['downloadGrants']['appstore']['downloadGrants']['create']
>[2];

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

function releaseStatusOf(value: unknown): ClientReleaseStatus {
  if (typeof value === 'string') {
    const status = RELEASE_STATUS_BY_WIRE_VALUE[value.trim().toLowerCase()];
    if (status !== undefined) return status;
  }
  throw new EnterpriseAdminClientDownloadsValidationError('The Appstore release status is not supported.');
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

/** Projects one generated storefront `Release` item into the console view type. */
export function parseClientReleaseRecord(value: unknown): ClientReleaseRecord {
  const record = recordOf(value, 'release');
  return {
    id: requiredText(record.id, 'id'),
    releaseNo: requiredText(record.releaseNo, 'releaseNo'),
    listingId: requiredText(record.listingId, 'listingId'),
    channelId: requiredText(record.channelId, 'channelId'),
    versionName: requiredText(record.versionName, 'versionName'),
    versionCode: requiredText(record.versionCode, 'versionCode'),
    buildNumber: optionalText(record.buildNumber),
    releaseStatus: releaseStatusOf(record.releaseStatus),
    minimumOsVersion: optionalText(record.minimumOsVersion),
    submittedAt: optionalText(record.submittedAt),
    approvedAt: optionalText(record.approvedAt),
    publishedAt: optionalText(record.publishedAt),
    retiredAt: optionalText(record.retiredAt),
    createdAt: requiredText(record.createdAt, 'createdAt'),
    updatedAt: requiredText(record.updatedAt, 'updatedAt'),
  };
}

/** Projects one generated `ReleaseArtifact` item into the console view type. */
export function parseReleaseArtifact(value: unknown): ClientReleaseArtifact {
  const record = recordOf(value, 'release artifact');
  return {
    id: requiredText(record.id, 'id'),
    artifactNo: requiredText(record.artifactNo, 'artifactNo'),
    releaseId: requiredText(record.releaseId, 'releaseId'),
    platform: requiredText(record.platform, 'platform'),
    architecture: requiredText(record.architecture, 'architecture'),
    packageFormat: requiredText(record.packageFormat, 'packageFormat'),
    artifactStatus: requiredText(record.artifactStatus, 'artifactStatus'),
    fileSizeBytes: requiredText(record.fileSizeBytes, 'fileSizeBytes'),
    contentType: requiredText(record.contentType, 'contentType'),
    checksumSha256: requiredText(record.checksumSha256, 'checksumSha256'),
    minOsVersion: optionalText(record.minOsVersion),
    createdAt: requiredText(record.createdAt, 'createdAt'),
    updatedAt: requiredText(record.updatedAt, 'updatedAt'),
  };
}

/** Projects the generated admin download grant (with server-issued URL). */
export function parseDownloadGrant(value: unknown): ClientDownloadGrant {
  const record = recordOf(value, 'download grant');
  const delivery = recordOf(record.delivery, 'download grant delivery');
  return {
    id: requiredText(record.id, 'id'),
    grantNo: requiredText(record.grantNo, 'grantNo'),
    listingId: requiredText(record.listingId, 'listingId'),
    releaseId: requiredText(record.releaseId, 'releaseId'),
    artifactId: requiredText(record.artifactId, 'artifactId'),
    grantStatus: requiredText(record.grantStatus, 'grantStatus'),
    grantReason: requiredText(record.grantReason, 'grantReason'),
    expiresAt: requiredText(record.expiresAt, 'expiresAt'),
    consumedAt: optionalText(record.consumedAt),
    downloadCount: optionalInteger(record.downloadCount) ?? 0,
    maxDownloadCount: optionalInteger(record.maxDownloadCount) ?? 0,
    delivery: {
      downloadUrl: requiredText(delivery.downloadUrl, 'delivery.downloadUrl'),
      downloadUrlExpiresAt: requiredText(delivery.downloadUrlExpiresAt, 'delivery.downloadUrlExpiresAt'),
      platform: requiredText(delivery.platform, 'delivery.platform'),
      architecture: requiredText(delivery.architecture, 'delivery.architecture'),
      packageFormat: requiredText(delivery.packageFormat, 'delivery.packageFormat'),
      fileSizeBytes: requiredText(delivery.fileSizeBytes, 'delivery.fileSizeBytes'),
      checksumSha256: requiredText(delivery.checksumSha256, 'delivery.checksumSha256'),
    },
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

function requestOptionsFor<T extends { signal?: AbortSignal } | undefined>(
  signal: AbortSignal | undefined,
): T | undefined {
  return signal === undefined ? undefined : ({ signal } as T);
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

function normalizeClientReleaseQuery(query: ClientReleaseRecordQuery): {
  readonly listParams: ClientReleasesListParams;
  readonly requestOptions: ClientReleasesRequestOptions;
} {
  const q = optionalFilter(query.q, 'q');
  const platform = optionalFilter(query.platform, 'platform');
  const channelId = optionalFilter(query.channelId, 'channelId');
  const listingId = optionalFilter(query.listingId, 'listingId');
  const cursor = optionalCursor(query.cursor);
  const pageSize = normalizePageSize(query.pageSize);
  const requestedStatus = query.status;
  let status: ClientReleaseStatus | undefined;
  if (requestedStatus !== undefined && requestedStatus !== 'all') {
    status = releaseStatusOf(requestedStatus);
  }
  return {
    listParams: {
      pageSize,
      ...(q === undefined ? {} : { q }),
      ...(status === undefined ? {} : { status }),
      ...(platform === undefined ? {} : { platform }),
      ...(channelId === undefined ? {} : { channelId }),
      ...(listingId === undefined ? {} : { listingId }),
      ...(cursor === undefined ? {} : { cursor }),
    },
    requestOptions: query.signal === undefined ? undefined : { signal: query.signal },
  };
}

function normalizeArtifactQuery(query: ClientArtifactQuery): {
  readonly listParams: ClientArtifactsListParams;
  readonly requestOptions: ClientArtifactsRequestOptions;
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

function normalizeArtifactId(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminClientDownloadsValidationError('The artifactId cannot be empty.');
  }
  return trimmed;
}

function normalizeIdempotencyKey(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed !== undefined && trimmed.length > 0) return trimmed;
  return globalThis.crypto.randomUUID();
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
  if (sdkCode === 'CONFLICT' || httpStatus === 409 || httpStatus === 422) {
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
 * Reads: `appstore.marketReleases.list` / `appstore.marketChannels.list` (market
 * distribution projections) and `appstore.releases.list` / `.retrieve` /
 * `.artifacts.list` (storefront release inventory, including artifacts).
 *
 * Download: `appstore.downloadGrants.create` mints a short-lived, single-use
 * grant and returns the owning module's signed installer URL. This service never
 * constructs a URL, checksum, or size itself.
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
    async listClientReleases(query = {}) {
      return request(async () => {
        const { listParams, requestOptions } = normalizeClientReleaseQuery(query);
        const page = await apis.clientReleases.list(listParams, requestOptions);
        const mapped = pageRecordOf(page);
        return {
          items: mapped.items.map(parseClientReleaseRecord),
          pageInfo: mapPageInfo(mapped.pageInfo, normalizePageSize(query.pageSize)),
        };
      });
    },
    async retrieveClientRelease(releaseId, signal) {
      return request(async () => {
        const id = commandText(releaseId, 'releaseId');
        const options = requestOptionsFor<ClientReleasesRequestOptions>(signal);
        const item = await apis.clientReleases.retrieve(id, options);
        return parseClientReleaseRecord(item);
      });
    },
    async listReleaseArtifacts(releaseId, query = {}) {
      return request(async () => {
        const id = commandText(releaseId, 'releaseId');
        const { listParams, requestOptions } = normalizeArtifactQuery(query);
        const page = await apis.clientReleases.artifacts.list(id, listParams, requestOptions);
        const mapped = pageRecordOf(page);
        return {
          items: mapped.items.map(parseReleaseArtifact),
          pageInfo: mapPageInfo(mapped.pageInfo, normalizePageSize(query.pageSize)),
        };
      });
    },
    async createDownloadGrant(command) {
      return request(async () => {
        const artifactId = normalizeArtifactId(command.artifactId);
        const idempotencyKey = normalizeIdempotencyKey(command.idempotencyKey);
        const options = requestOptionsFor<DownloadGrantRequestOptions>(command.signal);
        const grant = await apis.downloadGrants.create(
          { artifactId },
          { idempotencyKey },
          options,
        );
        return parseDownloadGrant(grant);
      });
    },
  };
}
