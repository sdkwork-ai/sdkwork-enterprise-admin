import type { SdkworkBackendClient } from '@sdkwork/appstore-backend-sdk';
import {
  parseClientReleaseRecord,
  parseDownloadGrant,
  parseReleaseArtifact,
  type ClientDownloadGrant,
  type ClientDownloadGrantCommand,
  type ClientReleaseArtifactPage,
  type ClientReleaseRecordPage,
} from './enterpriseAdminClientDownloadsService.ts';

/**
 * Published-application lifecycle codes of the Appstore listing inventory
 * (`appstore.listings.admin.list`). The Rust enum serializes by variant name
 * (`Active`), so both wire forms normalize to one lowercase code here.
 */
export const APPLICATION_STATUSES = ['draft', 'active', 'suspended', 'delisted', 'deleted'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Storefront visibility codes accepted by `appstore.listings.admin.visibility.update`. */
export const APPLICATION_VISIBILITIES = ['visible', 'hidden', 'featured'] as const;
export type ApplicationVisibility = (typeof APPLICATION_VISIBILITIES)[number];

export const APPLICATION_REVIEW_STATUSES = ['not_submitted', 'pending', 'in_review', 'approved', 'rejected'] as const;
export type ApplicationReviewStatus = (typeof APPLICATION_REVIEW_STATUSES)[number];

export const APPLICATION_TYPES = ['app', 'game', 'plugin', 'extension'] as const;
export type ApplicationType = (typeof APPLICATION_TYPES)[number];

export const APPLICATION_PRICING_MODELS = ['free', 'paid', 'freemium', 'subscription'] as const;
export type ApplicationPricingModel = (typeof APPLICATION_PRICING_MODELS)[number];

/** Operator-owned lifecycle targets of `appstore.listings.admin.status.update`. */
export const APPLICATION_LIFECYCLE_STATUSES = ['active', 'suspended', 'delisted'] as const;
export type ApplicationLifecycleStatus = (typeof APPLICATION_LIFECYCLE_STATUSES)[number];

export const APPLICATION_CATEGORY_STATUSES = ['active', 'inactive', 'deleted'] as const;
export type ApplicationCategoryStatus = (typeof APPLICATION_CATEGORY_STATUSES)[number];

/** One category binding projected onto an operator inventory row. */
export interface ApplicationCategoryBinding {
  readonly categoryId: string;
  readonly categoryCode: string;
  readonly displayName: string;
  readonly isPrimary: boolean;
}

/**
 * One published storefront application (`appstore.listings.admin.*`): the raw
 * listing fields plus the operator display projection (`displayName`,
 * `iconMediaResourceId`, `categories`). `iconMediaResourceId` is a media
 * resource reference, never a URL the console may build.
 */
export interface PublishedApplication {
  readonly id: string;
  readonly appId: string;
  readonly appKey: string;
  readonly listingNo: string;
  readonly listingSlug: string;
  readonly displayName: string;
  readonly iconMediaResourceId: string | null;
  readonly listingType: ApplicationType;
  readonly pricingModel: ApplicationPricingModel;
  readonly listingStatus: ApplicationStatus;
  readonly storefrontVisibility: ApplicationVisibility;
  readonly reviewStatus: ApplicationReviewStatus;
  /** Optimistic-concurrency listing version; required by the role-grant replace operation. */
  readonly version: number;
  /** Canonical IAM role codes granted to this listing; empty means open to every role. */
  readonly allowedRoleCodes: readonly string[];
  readonly publisherId: string;
  readonly primaryCategoryId: string | null;
  readonly categories: readonly ApplicationCategoryBinding[];
  readonly defaultLocale: string;
  readonly ageRatingCode: string | null;
  readonly officialWebsiteUrl: string | null;
  readonly supportUrl: string | null;
  readonly privacyPolicyUrl: string | null;
  readonly currentReleaseId: string | null;
  readonly platforms: readonly string[];
  readonly accessUrl: string | null;
  readonly remixable: boolean;
  readonly featuredScore: number;
  /** Raw i64 decimal string as published (API_SPEC §13.6); never round-tripped through Number. */
  readonly downloadCount: string;
  readonly averageRating: string | null;
  readonly ratingCount: number;
  readonly submittedAt: string | null;
  readonly publishedAt: string | null;
  readonly delistedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Console projection of the Appstore catalog role-visibility policy. */
export interface ApplicationVisibilityPolicy {
  readonly roleRestrictionEnabled: boolean;
  readonly version: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

export interface ApplicationPageInfo {
  readonly mode: 'offset' | 'cursor';
  readonly pageSize: number;
  readonly totalItems: number | null;
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

export interface ApplicationPage {
  readonly items: readonly PublishedApplication[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationListQuery {
  /** Case-insensitive match on slug, listing number, or app key (server-side). */
  readonly q?: string;
  readonly status?: ApplicationStatus | 'all';
  readonly reviewStatus?: ApplicationReviewStatus | 'all';
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

/** Filter scope for the tenant-wide operator listing summary. */
export interface ApplicationSummaryQuery {
  readonly q?: string;
  readonly status?: ApplicationStatus | 'all';
  readonly reviewStatus?: ApplicationReviewStatus | 'all';
  readonly signal?: AbortSignal;
}

/** Counts of every listing matching the filters, independent of cursor pagination. */
export interface ApplicationListingSummary {
  readonly total: number;
  readonly published: number;
  readonly inReview: number;
  readonly featured: number;
}

export interface ApplicationVisibilityCommand {
  readonly listingId: string;
  readonly visibility: ApplicationVisibility;
  readonly reason?: string;
  readonly signal?: AbortSignal;
}

export interface ApplicationStatusCommand {
  readonly listingId: string;
  readonly status: ApplicationLifecycleStatus;
  /** Stable machine-readable reason; required with `reasonDetail` absent for suspend/delist. */
  readonly reasonCode?: string;
  /** Operator note; required with `reasonCode` absent for suspend/delist. */
  readonly reasonDetail?: string;
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
}

export interface ApplicationCategoryLocalization {
  readonly locale: string;
  readonly displayName: string;
  readonly description: string | null;
}

/** One operator category (`appstore.catalog.admin.categories.list`). */
export interface ApplicationCategory {
  readonly id: string;
  readonly categoryCode: string;
  readonly parentCategoryId: string | null;
  readonly categoryLevel: number;
  readonly status: ApplicationCategoryStatus;
  readonly sortOrder: number;
  readonly iconMediaResourceId: string | null;
  readonly localizations: readonly ApplicationCategoryLocalization[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApplicationCategoryPage {
  readonly items: readonly ApplicationCategory[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationCategoryListQuery {
  readonly cursor?: string | null;
  readonly parentCategoryId?: string;
  readonly rootOnly?: boolean;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ApplicationCategoryCreateCommand {
  /** Omit to let the backend derive a unique code from the display name. */
  readonly categoryCode?: string;
  readonly parentCategoryId?: string;
  readonly sortOrder?: number;
  readonly iconMediaResourceId?: string;
  readonly localizations: readonly ApplicationCategoryLocalizationInput[];
  readonly signal?: AbortSignal;
}

export interface ApplicationCategoryUpdateCommand {
  readonly categoryId: string;
  readonly parentCategoryId?: string;
  readonly sortOrder?: number;
  readonly iconMediaResourceId?: string;
  readonly status?: ApplicationCategoryStatus;
  readonly localizations?: readonly ApplicationCategoryLocalizationInput[];
  readonly signal?: AbortSignal;
}

export interface ApplicationCategoryLocalizationInput {
  readonly locale: string;
  readonly displayName: string;
  readonly description?: string;
}

/** One featured slot (`appstore.catalog.admin.featured.list`). */
export interface ApplicationFeaturedSlot {
  readonly id: string | null;
  readonly slotCode: string;
  readonly listingId: string;
  readonly status: string;
  readonly audienceScope: string;
  readonly platformScope: string;
  readonly startsAt: string;
  readonly endsAt: string;
}

export interface ApplicationFeaturedSlotUpsertCommand {
  readonly slotCode: string;
  readonly listingId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  /** Wire token normalized to the lowercase backend codes (`active`/`paused`/`expired`). */
  readonly slotStatus?: string;
  readonly signal?: AbortSignal;
}

export interface ApplicationCollectionItem {
  readonly listingId: string;
  readonly sortOrder: number;
}

/** One editorial collection (`appstore.catalog.admin.collections.list`). */
export interface ApplicationCollection {
  readonly id: string;
  readonly collectionCode: string;
  readonly collectionType: string;
  readonly status: string;
  readonly audienceScope: string;
  readonly sortOrder: number;
  readonly localizations: readonly ApplicationCategoryLocalization[];
  readonly items: readonly ApplicationCollectionItem[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApplicationCollectionPage {
  readonly items: readonly ApplicationCollection[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationCollectionListQuery {
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ApplicationCollectionCreateCommand {
  readonly collectionCode: string;
  readonly collectionType: string;
  readonly audienceScope?: string;
  readonly signal?: AbortSignal;
}

export interface ApplicationCollectionUpdateCommand {
  readonly collectionId: string;
  readonly collectionStatus?: string;
  readonly sortOrder?: number;
  readonly signal?: AbortSignal;
}

export interface ApplicationCollectionItemsCommand {
  readonly collectionId: string;
  readonly items: readonly ApplicationCollectionItem[];
  readonly signal?: AbortSignal;
}

/** One daily listing metric snapshot (`appstore.metrics.listings.retrieve`). */
export interface ApplicationMetricSnapshot {
  readonly listingId: string;
  readonly snapshotDate: string;
  readonly impressionCount: number;
  readonly detailViewCount: number;
  readonly installCount: number;
  readonly uninstallCount: number;
  readonly updateCount: number;
  /** Decimal ratio as published by the owning module; never recomputed locally. */
  readonly conversionRate: string | null;
}

/** Operator dashboard counters (`appstore.analytics.operator.dashboard.retrieve`). */
export interface ApplicationOperatorDashboard {
  readonly listingCount: number;
  readonly publisherCount: number;
  readonly pendingReviewCount: number;
}

export interface ApplicationDateRangeQuery {
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly signal?: AbortSignal;
}

/** Query for public-market list operations (server cursor pagination). */
export interface ApplicationPublicMarketQuery {
  readonly keyword?: string;
  readonly cursor?: string | null;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface ApplicationPublicMarketPage {
  readonly items: readonly PublishedApplication[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationPublicMarketCategoryPage {
  readonly items: readonly ApplicationCategory[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationPublicMarketCollectionPage {
  readonly items: readonly ApplicationCollection[];
  readonly pageInfo: ApplicationPageInfo;
}

export interface ApplicationPublicMarketFeaturedSlotPage {
  readonly items: readonly ApplicationFeaturedSlot[];
  readonly pageInfo: ApplicationPageInfo;
}

/** Structural slices of the generated Appstore backend client wired by the composition root. */
export interface EnterpriseAdminApplicationsApis {
  readonly listings: Pick<
    SdkworkBackendClient['listings']['appstore']['listings']['admin'],
    'list' | 'retrieve' | 'visibility' | 'status' | 'roleGrants' | 'summary'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['listings']['appstore']['listings']['admin']['public'],
      'list' | 'import'
    >;
  };
  readonly catalogAdmin: Pick<
    SdkworkBackendClient['catalog']['appstore']['catalog']['admin'],
    'categories' | 'collections' | 'featured'
  > & {
    readonly categories: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['categories'],
      'list'
    > & {
      readonly public: Pick<
        SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['categories']['public'],
        'list'
      >;
    };
    readonly collections: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['collections'],
      'list'
    > & {
      readonly public: Pick<
        SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['collections']['public'],
        'list'
      >;
    };
    readonly featured: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['featured'],
      'list'
    > & {
      readonly public: Pick<
        SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['featured']['public'],
        'list'
      >;
    };
  };
  readonly visibilityPolicy: Pick<
    SdkworkBackendClient['catalog']['appstore']['catalog']['visibilityPolicy'],
    'retrieve' | 'update'
  >;
  readonly categories: Pick<
    SdkworkBackendClient['catalog']['appstore']['catalog']['categories'],
    'create' | 'update'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['categories']['public'],
      'import'
    >;
  };
  readonly collections: Pick<
    SdkworkBackendClient['catalog']['appstore']['catalog']['collections'],
    'create' | 'update' | 'items'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['collections']['public'],
      'import'
    >;
  };
  readonly featured: Pick<
    SdkworkBackendClient['catalog']['appstore']['catalog']['featured'],
    'update'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['catalog']['appstore']['catalog']['featured']['public'],
      'import'
    >;
  };
  readonly metrics: Pick<
    SdkworkBackendClient['metrics']['appstore']['metrics']['listings'],
    'retrieve'
  >;
  readonly operatorDashboard: Pick<
    SdkworkBackendClient['analytics']['appstore']['analytics']['operator']['dashboard'],
    'retrieve'
  >;
  readonly clientReleases: Pick<
    SdkworkBackendClient['releases']['appstore']['releases'],
    'list' | 'artifacts'
  >;
  readonly downloadGrants: Pick<
    SdkworkBackendClient['downloadGrants']['appstore']['downloadGrants'],
    'create'
  >;
}

export interface EnterpriseAdminApplicationsService {
  /** Published storefront inventory (`appstore.listings.admin.list`). */
  listApplications(query?: ApplicationListQuery): Promise<ApplicationPage>;
  /** Tenant-wide listing counts matching the same filters as {@link listApplications}. */
  retrieveApplicationSummary(query?: ApplicationSummaryQuery): Promise<ApplicationListingSummary>;
  /** One operator inventory row (`appstore.listings.admin.retrieve`). */
  retrieveApplication(listingId: string, signal?: AbortSignal): Promise<PublishedApplication>;
  /** Storefront visibility transition (`appstore.listings.admin.visibility.update`). */
  updateApplicationVisibility(command: ApplicationVisibilityCommand): Promise<void>;
  /** Operator lifecycle transition (`appstore.listings.admin.status.update`). */
  updateApplicationStatus(command: ApplicationStatusCommand): Promise<void>;
  /**
   * Replace one listing's IAM role grants (`appstore.listings.admin.roleGrants.update`).
   * An empty list clears all grants (open to every role); `409` means the
   * listing version changed since the caller read it.
   */
  updateApplicationRoleGrants(
    listingId: string,
    allowedRoleCodes: readonly string[],
    expectedVersion: number,
    signal?: AbortSignal,
  ): Promise<PublishedApplication>;
  /** Tenant catalog role-visibility policy (`appstore.catalog.visibilityPolicy.retrieve`). */
  getVisibilityPolicy(signal?: AbortSignal): Promise<ApplicationVisibilityPolicy>;
  /** Public-market listing page (`appstore.listings.admin.public.list`). */
  listPublicMarketApplications(query?: ApplicationPublicMarketQuery): Promise<ApplicationPublicMarketPage>;
  /** Clone one public-market listing into the caller organization. */
  importPublicMarketApplication(listingId: string): Promise<void>;
  /** Public-market category page (`appstore.catalog.admin.categories.public.list`). */
  listPublicMarketCategories(query?: ApplicationPublicMarketQuery): Promise<ApplicationPublicMarketCategoryPage>;
  /** Clone one public-market category and its ancestor chain into the caller organization. */
  importPublicMarketCategory(categoryCode: string): Promise<void>;
  /** Public-market featured slot page (`appstore.catalog.admin.featured.public.list`). */
  listPublicMarketFeaturedSlots(query?: ApplicationPublicMarketQuery): Promise<ApplicationPublicMarketFeaturedSlotPage>;
  /** Clone one public-market featured slot into the caller organization. */
  importPublicMarketFeaturedSlot(slotCode: string): Promise<void>;
  /** Public-market collection page (`appstore.catalog.admin.collections.public.list`). */
  listPublicMarketCollections(query?: ApplicationPublicMarketQuery): Promise<ApplicationPublicMarketCollectionPage>;
  /** Clone one public-market collection into the caller organization. */
  importPublicMarketCollection(collectionCode: string): Promise<void>;
  /** Update the tenant role-visibility policy (`appstore.catalog.visibilityPolicy.update`). */
  updateVisibilityPolicy(
    roleRestrictionEnabled: boolean,
    expectedVersion: string,
    signal?: AbortSignal,
  ): Promise<ApplicationVisibilityPolicy>;
  /** Operator categories, every non-deleted status (`appstore.catalog.admin.categories.list`). */
  listCategories(query?: ApplicationCategoryListQuery): Promise<ApplicationCategoryPage>;
  createCategory(command: ApplicationCategoryCreateCommand): Promise<void>;
  updateCategory(command: ApplicationCategoryUpdateCommand): Promise<void>;
  /** Featured slots for operators (`appstore.catalog.admin.featured.list`). */
  listFeaturedSlots(signal?: AbortSignal): Promise<readonly ApplicationFeaturedSlot[]>;
  /** Upsert one featured slot (`appstore.catalog.featured.update`). */
  upsertFeaturedSlot(command: ApplicationFeaturedSlotUpsertCommand): Promise<void>;
  /** Editorial collections for operators (`appstore.catalog.admin.collections.list`). */
  listCollections(query?: ApplicationCollectionListQuery): Promise<ApplicationCollectionPage>;
  createCollection(command: ApplicationCollectionCreateCommand): Promise<void>;
  updateCollection(command: ApplicationCollectionUpdateCommand): Promise<void>;
  updateCollectionItems(command: ApplicationCollectionItemsCommand): Promise<void>;
  /** Storefront releases of one listing (`appstore.releases.list` with `listingId`). */
  listListingReleases(
    listingId: string,
    query?: { readonly cursor?: string | null; readonly pageSize?: number; readonly signal?: AbortSignal },
  ): Promise<ClientReleaseRecordPage>;
  /** Installer artifacts of one release (`appstore.releases.artifacts.list`). */
  listReleaseArtifacts(
    releaseId: string,
    query?: { readonly cursor?: string | null; readonly pageSize?: number; readonly signal?: AbortSignal },
  ): Promise<ClientReleaseArtifactPage>;
  /** Mint a short-lived admin download grant and resolve the signed URL. */
  createDownloadGrant(command: ClientDownloadGrantCommand): Promise<ClientDownloadGrant>;
  /** Daily metric snapshots of one listing (`appstore.metrics.listings.retrieve`). */
  retrieveListingMetrics(
    listingId: string,
    query?: ApplicationDateRangeQuery,
  ): Promise<readonly ApplicationMetricSnapshot[]>;
  /** Operator dashboard counters (`appstore.analytics.operator.dashboard.retrieve`). */
  retrieveOperatorDashboard(query?: ApplicationDateRangeQuery): Promise<ApplicationOperatorDashboard>;
}

export type EnterpriseAdminApplicationsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminApplicationsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_APPLICATIONS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminApplicationsValidationError';
  }
}

export class EnterpriseAdminApplicationsServiceError extends Error {
  readonly code: EnterpriseAdminApplicationsServiceErrorCode;

  constructor(code: EnterpriseAdminApplicationsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminApplicationsServiceError';
    this.code = code;
  }
}

type ListingsListParams = NonNullable<
  Parameters<SdkworkBackendClient['listings']['appstore']['listings']['admin']['list']>[0]
>;
type CategoriesListParams = NonNullable<
  Parameters<SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['categories']['list']>[0]
>;
type CollectionsListParams = NonNullable<
  Parameters<SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['collections']['list']>[0]
>;
type MetricsRetrieveParams = NonNullable<
  Parameters<SdkworkBackendClient['metrics']['appstore']['metrics']['listings']['retrieve']>[1]
>;
type DashboardRetrieveParams = NonNullable<
  Parameters<SdkworkBackendClient['analytics']['appstore']['analytics']['operator']['dashboard']['retrieve']>[0]
>;
type ReleasesListParams = NonNullable<
  Parameters<SdkworkBackendClient['releases']['appstore']['releases']['list']>[0]
>;
type ArtifactsListParams = NonNullable<
  Parameters<SdkworkBackendClient['releases']['appstore']['releases']['artifacts']['list']>[1]
>;
type PublicListingsListParams = NonNullable<
  Parameters<SdkworkBackendClient['listings']['appstore']['listings']['admin']['public']['list']>[0]
>;
type PublicCategoriesListParams = NonNullable<
  Parameters<SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['categories']['public']['list']>[0]
>;
type PublicCollectionsListParams = NonNullable<
  Parameters<SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['collections']['public']['list']>[0]
>;
type PublicFeaturedListParams = NonNullable<
  Parameters<SdkworkBackendClient['catalog']['appstore']['catalog']['admin']['featured']['public']['list']>[0]
>;

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 200;
const MAX_ALLOWED_ROLE_CODES = 64;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{0,127}$/u;

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown, label: string): Readonly<Record<string, unknown>> {
  if (!isObject(value)) {
    throw new EnterpriseAdminApplicationsValidationError(`The ${label} Appstore payload is not an object.`);
  }
  return value;
}

function summaryCount(value: unknown, field: string): number {
  if (typeof value !== 'string' || !/^\d+$/u.test(value)) {
    throw new EnterpriseAdminApplicationsValidationError(`The Appstore summary field ${field} is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminApplicationsValidationError(`The Appstore summary field ${field} exceeds the supported range.`);
  }
  return parsed;
}

function parseApplicationListingSummary(value: unknown): ApplicationListingSummary {
  const record = recordOf(value, 'summary');
  return {
    total: summaryCount(record.total, 'total'),
    published: summaryCount(record.published, 'published'),
    inReview: summaryCount(record.inReview, 'inReview'),
    featured: summaryCount(record.featured, 'featured'),
  };
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminApplicationsValidationError(`The Appstore response is missing the field: ${field}.`);
  }
  return value;
}

/** Listing/category ids arrive as plain strings; tolerate a one-element newtype wrapper. */
function idText(value: unknown, field: string): string {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string' && value[0].trim().length > 0) {
    return value[0];
  }
  throw new EnterpriseAdminApplicationsValidationError(`The Appstore response is missing the field: ${field}.`);
}

function firstText(record: Readonly<Record<string, unknown>>, ...fields: string[]): string | null {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return null;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** Reads an i64 wire value as its raw decimal string (number or string form). */
function int64Text(value: unknown): string {
  if (typeof value === 'string' && /^[+-]?\d+$/u.test(value.trim())) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  return '0';
}

function optionalInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^[+-]?\d+$/u.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function requiredInteger(value: unknown, field: string): number {
  const parsed = optionalInteger(value);
  if (parsed === null) {
    throw new EnterpriseAdminApplicationsValidationError(`The Appstore response field ${field} is not an integer.`);
  }
  return parsed;
}

function stringList(value: unknown): readonly string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminApplicationsValidationError('The Appstore response field is not a string array.');
  }
  return value.filter((item): item is string => typeof item === 'string');
}

/** Trims, drops empties, and de-duplicates role codes case-insensitively (first casing wins). */
function roleCodesCommand(value: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of value) {
    const trimmed = entry.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(trimmed);
  }
  if (normalized.length > MAX_ALLOWED_ROLE_CODES) {
    throw new EnterpriseAdminApplicationsValidationError(`allowedRoleCodes cannot contain more than ${MAX_ALLOWED_ROLE_CODES} entries.`);
  }
  for (const code of normalized) {
    if (!ROLE_CODE_PATTERN.test(code)) {
      throw new EnterpriseAdminApplicationsValidationError(`Invalid allowed role code: ${code}.`);
    }
  }
  return normalized;
}

function loweredToken(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminApplicationsValidationError(`The Appstore response is missing the field: ${field}.`);
  }
  return value.trim().toLowerCase();
}

function enumOf<T extends string>(value: unknown, allowed: readonly T[], field: string, aliases?: Readonly<Record<string, T>>): T {
  const token = loweredToken(value, field);
  const alias = aliases?.[token];
  if (alias !== undefined) return alias;
  if ((allowed as readonly string[]).includes(token)) return token as T;
  throw new EnterpriseAdminApplicationsValidationError(`The Appstore response field ${field} has an unsupported value.`);
}

function pageMappingOf(value: unknown, fallbackPageSize: number): { readonly items: readonly unknown[]; readonly pageInfo: ApplicationPageInfo } {
  const record = recordOf(value, 'list');
  const items = record.items;
  if (!Array.isArray(items)) {
    throw new EnterpriseAdminApplicationsValidationError('The Appstore list response has no items array.');
  }
  const pageInfoRecord = recordOf(record.pageInfo, 'pageInfo');
  const mode = pageInfoRecord.mode;
  if (mode !== 'offset' && mode !== 'cursor') {
    throw new EnterpriseAdminApplicationsValidationError('The Appstore page info mode is not supported.');
  }
  const totalRaw = pageInfoRecord.totalItems;
  const total = typeof totalRaw === 'string'
    ? Number.parseInt(totalRaw, 10)
    : typeof totalRaw === 'number' ? totalRaw : null;
  return {
    items,
    pageInfo: {
      mode,
      pageSize: optionalInteger(pageInfoRecord.pageSize) ?? fallbackPageSize,
      totalItems: total !== null && Number.isSafeInteger(total) && total >= 0 ? total : null,
      hasMore: pageInfoRecord.hasMore === true,
      nextCursor: optionalText(pageInfoRecord.nextCursor),
    },
  };
}

function singleRecordOf(value: unknown): Readonly<Record<string, unknown>> {
  const record = recordOf(value, 'retrieve');
  const item = record.item;
  if (isObject(item)) return item;
  const items = record.items;
  if (Array.isArray(items)) {
    const first = items.find((entry): entry is Readonly<Record<string, unknown>> => isObject(entry));
    if (first !== undefined) return first;
  }
  return record;
}

function parseApplicationCategoryBinding(value: unknown): ApplicationCategoryBinding {
  const record = recordOf(value, 'application category');
  return {
    categoryId: idText(record.categoryId ?? record.category_id, 'categoryId'),
    categoryCode: requiredText(record.categoryCode ?? record.category_code, 'categoryCode'),
    displayName: requiredText(record.displayName ?? record.display_name, 'displayName'),
    isPrimary: record.isPrimary === true || record.is_primary === true,
  };
}

/** Projects one generated operator inventory row into the console view type. */
export function parsePublishedApplication(value: unknown): PublishedApplication {
  const record = recordOf(value, 'application');
  const id = idText(record.id, 'id');
  const categoriesRaw = record.categories;
  return {
    id,
    appId: requiredText(record.appId ?? record.app_id, 'appId'),
    appKey: requiredText(record.appKey ?? record.app_key, 'appKey'),
    listingNo: requiredText(record.listingNo ?? record.listing_no, 'listingNo'),
    listingSlug: requiredText(record.listingSlug ?? record.listing_slug, 'listingSlug'),
    displayName: firstText(record, 'displayName', 'display_name', 'appKey', 'app_key', 'listingSlug', 'listing_slug') ?? id,
    iconMediaResourceId: optionalText(record.iconMediaResourceId ?? record.icon_media_resource_id),
    listingType: enumOf(record.listingType ?? record.listing_type, APPLICATION_TYPES, 'listingType'),
    pricingModel: enumOf(record.pricingModel ?? record.pricing_model, APPLICATION_PRICING_MODELS, 'pricingModel'),
    listingStatus: enumOf(record.listingStatus ?? record.listing_status, APPLICATION_STATUSES, 'listingStatus', { published: 'active' }),
    storefrontVisibility: enumOf(record.storefrontVisibility ?? record.storefront_visibility, APPLICATION_VISIBILITIES, 'storefrontVisibility'),
    reviewStatus: enumOf(record.reviewStatus ?? record.review_status, APPLICATION_REVIEW_STATUSES, 'reviewStatus', {
      notsubmitted: 'not_submitted',
      inreview: 'in_review',
    }),
    version: optionalInteger(record.version) ?? 0,
    allowedRoleCodes: stringList(record.allowedRoleCodes ?? record.allowed_role_codes),
    publisherId: requiredText(record.publisherId ?? record.publisher_id, 'publisherId'),
    primaryCategoryId: optionalText(record.primaryCategoryId ?? record.primary_category_id),
    categories: Array.isArray(categoriesRaw) ? categoriesRaw.map(parseApplicationCategoryBinding) : [],
    defaultLocale: requiredText(record.defaultLocale ?? record.default_locale, 'defaultLocale'),
    ageRatingCode: optionalText(record.ageRatingCode ?? record.age_rating_code),
    officialWebsiteUrl: optionalText(record.officialWebsiteUrl ?? record.official_website_url),
    supportUrl: optionalText(record.supportUrl ?? record.support_url),
    privacyPolicyUrl: optionalText(record.privacyPolicyUrl ?? record.privacy_policy_url),
    currentReleaseId: optionalText(record.currentReleaseId ?? record.current_release_id),
    platforms: stringList(record.platforms),
    accessUrl: optionalText(record.accessUrl ?? record.access_url),
    remixable: record.remixable === true,
    featuredScore: optionalInteger(record.featuredScore ?? record.featured_score) ?? 0,
    downloadCount: int64Text(record.downloadCount ?? record.download_count),
    averageRating: optionalText(record.averageRating ?? record.average_rating),
    ratingCount: optionalInteger(record.ratingCount ?? record.rating_count) ?? 0,
    submittedAt: optionalText(record.submittedAt ?? record.submitted_at),
    publishedAt: optionalText(record.publishedAt ?? record.published_at),
    delistedAt: optionalText(record.delistedAt ?? record.delisted_at),
    createdAt: requiredText(record.createdAt ?? record.created_at, 'createdAt'),
    updatedAt: requiredText(record.updatedAt ?? record.updated_at, 'updatedAt'),
  };
}

/** Projects the tenant Appstore catalog role-visibility policy. */
export function parseApplicationVisibilityPolicy(value: unknown): ApplicationVisibilityPolicy {
  const record = recordOf(value, 'visibility policy');
  if (typeof record.roleRestrictionEnabled !== 'boolean') {
    throw new EnterpriseAdminApplicationsValidationError('The visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: record.roleRestrictionEnabled,
    version: requiredText(record.version, 'version'),
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt.trim() : '',
    updatedBy: typeof record.updatedBy === 'string' ? record.updatedBy.trim() : '',
  };
}

function parseLocalizations(value: unknown): readonly ApplicationCategoryLocalization[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminApplicationsValidationError('The Appstore localizations field is not an array.');
  }
  return value.map((entry) => {
    const record = recordOf(entry, 'localization');
    return {
      locale: requiredText(record.locale, 'locale'),
      displayName: requiredText(record.displayName ?? record.display_name, 'displayName'),
      description: optionalText(record.description),
    };
  });
}

/** Projects one generated category wrapper (`{category, localizations}`) or flat row. */
export function parseApplicationCategory(value: unknown): ApplicationCategory {
  const wrapper = recordOf(value, 'category');
  const category = isObject(wrapper.category) ? wrapper.category : wrapper;
  const localizationsRaw = wrapper.localizations ?? category.localizations;
  return {
    id: idText(category.id ?? category.categoryId, 'id'),
    categoryCode: requiredText(category.categoryCode ?? category.category_code, 'categoryCode'),
    parentCategoryId: optionalText(category.parentCategoryId ?? category.parent_category_id),
    categoryLevel: optionalInteger(category.categoryLevel ?? category.category_level) ?? 1,
    status: enumOf(category.status, APPLICATION_CATEGORY_STATUSES, 'status'),
    sortOrder: optionalInteger(category.sortOrder ?? category.sort_order) ?? 0,
    iconMediaResourceId: optionalText(category.iconMediaResourceId ?? category.icon_media_resource_id),
    localizations: parseLocalizations(localizationsRaw),
    createdAt: requiredText(category.createdAt ?? category.created_at, 'createdAt'),
    updatedAt: requiredText(category.updatedAt ?? category.updated_at, 'updatedAt'),
  };
}

/** Projects one generated featured slot row. */
export function parseApplicationFeaturedSlot(value: unknown): ApplicationFeaturedSlot {
  const record = recordOf(value, 'featured slot');
  const slotCode = firstText(record, 'slotCode', 'slot_code');
  const listingId = firstText(record, 'listingId', 'listing_id');
  if (slotCode === null && listingId === null) {
    throw new EnterpriseAdminApplicationsValidationError('The Appstore featured slot has neither slotCode nor listingId.');
  }
  return {
    id: optionalText(record.id),
    slotCode: slotCode ?? listingId ?? '',
    listingId: listingId ?? '',
    status: optionalText(record.status)?.toLowerCase() ?? '',
    audienceScope: optionalText(record.audienceScope ?? record.audience_scope)?.toLowerCase() ?? '',
    platformScope: optionalText(record.platformScope ?? record.platform_scope) ?? '',
    startsAt: optionalText(record.startsAt ?? record.starts_at) ?? '',
    endsAt: optionalText(record.endsAt ?? record.ends_at) ?? '',
  };
}

/** Projects one generated collection wrapper (`{collection, localizations, items}`) or flat row. */
export function parseApplicationCollection(value: unknown): ApplicationCollection {
  const wrapper = recordOf(value, 'collection');
  const collection = isObject(wrapper.collection) ? wrapper.collection : wrapper;
  const itemsRaw = wrapper.items ?? collection.items;
  const items: ApplicationCollectionItem[] = [];
  if (itemsRaw !== undefined && itemsRaw !== null) {
    if (!Array.isArray(itemsRaw)) {
      throw new EnterpriseAdminApplicationsValidationError('The Appstore collection items field is not an array.');
    }
    for (const entry of itemsRaw) {
      const item = recordOf(entry, 'collection item');
      items.push({
        listingId: idText(item.listingId ?? item.listing_id, 'listingId'),
        sortOrder: optionalInteger(item.sortOrder ?? item.sort_order) ?? 0,
      });
    }
  }
  return {
    id: idText(collection.id ?? collection.collectionId, 'id'),
    collectionCode: requiredText(collection.collectionCode ?? collection.collection_code, 'collectionCode'),
    collectionType: loweredToken(collection.collectionType ?? collection.collection_type, 'collectionType'),
    status: optionalText(collection.status)?.toLowerCase() ?? '',
    audienceScope: optionalText(collection.audienceScope ?? collection.audience_scope)?.toLowerCase() ?? '',
    sortOrder: optionalInteger(collection.sortOrder ?? collection.sort_order) ?? 0,
    localizations: parseLocalizations(wrapper.localizations ?? collection.localizations),
    items,
    createdAt: requiredText(collection.createdAt ?? collection.created_at, 'createdAt'),
    updatedAt: requiredText(collection.updatedAt ?? collection.updated_at, 'updatedAt'),
  };
}

/** Projects one generated metric snapshot row. */
export function parseApplicationMetricSnapshot(value: unknown): ApplicationMetricSnapshot {
  const record = recordOf(value, 'metric snapshot');
  return {
    listingId: idText(record.listingId ?? record.listing_id, 'listingId'),
    snapshotDate: requiredText(record.snapshotDate ?? record.snapshot_date, 'snapshotDate'),
    impressionCount: requiredInteger(record.impressionCount ?? record.impression_count, 'impressionCount'),
    detailViewCount: requiredInteger(record.detailViewCount ?? record.detail_view_count, 'detailViewCount'),
    installCount: requiredInteger(record.installCount ?? record.install_count, 'installCount'),
    uninstallCount: requiredInteger(record.uninstallCount ?? record.uninstall_count, 'uninstallCount'),
    updateCount: requiredInteger(record.updateCount ?? record.update_count, 'updateCount'),
    conversionRate: optionalText(record.conversionRate ?? record.conversion_rate),
  };
}

/** Projects the operator dashboard item (direct stats or a `{dashboard}` wrapper). */
export function parseApplicationOperatorDashboard(value: unknown): ApplicationOperatorDashboard {
  const record = recordOf(value, 'operator dashboard');
  const stats = isObject(record.dashboard) ? record.dashboard : record;
  return {
    listingCount: requiredInteger(stats.listingCount ?? stats.listing_count, 'listingCount'),
    publisherCount: requiredInteger(stats.publisherCount ?? stats.publisher_count, 'publisherCount'),
    pendingReviewCount: requiredInteger(stats.pendingReviewCount ?? stats.pending_review_count, 'pendingReviewCount'),
  };
}

function commandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminApplicationsValidationError(`The ${field} cannot be empty.`);
  }
  return trimmed;
}

function optionalCommandText(value: string | undefined, field: string): string | undefined {
  void field;
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function normalizePageSize(value: number | undefined): number {
  if (value === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new EnterpriseAdminApplicationsValidationError(`The pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}.`);
  }
  return value;
}

function optionalCursor(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function normalizeIdempotencyKey(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed !== undefined && trimmed.length > 0) return trimmed;
  return globalThis.crypto.randomUUID();
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason ? Reflect.get(reason, key) : undefined;
}

function toServiceError(
  reason: unknown,
): EnterpriseAdminApplicationsValidationError | EnterpriseAdminApplicationsServiceError {
  if (reason instanceof EnterpriseAdminApplicationsValidationError) return reason;
  if (reason instanceof EnterpriseAdminApplicationsServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401) {
    return new EnterpriseAdminApplicationsServiceError('AUTH_REQUIRED', 'The session has no valid access token.', reason);
  }
  if (sdkCode === 40304 || sdkCode === 'organization_context_required' || problemCode === 40304) {
    return new EnterpriseAdminApplicationsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'This operation requires an organization login.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminApplicationsServiceError('PERMISSION_DENIED', 'The account cannot operate published applications.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminApplicationsServiceError('NOT_FOUND', 'The requested application was not found.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminApplicationsServiceError('VALIDATION_FAILED', 'The application request parameters are invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409 || httpStatus === 422) {
    return new EnterpriseAdminApplicationsServiceError('CONFLICT', 'The application state changed.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR' || sdkCode === 'CANCELLED') {
    return new EnterpriseAdminApplicationsServiceError('NETWORK_FAILED', 'The Appstore service is unreachable.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminApplicationsServiceError('TIMEOUT', 'The Appstore service timed out.', reason);
  }
  return new EnterpriseAdminApplicationsServiceError('SERVER_FAILED', 'The Appstore service is temporarily unavailable.', reason);
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

function localizationInputs(
  localizations: readonly ApplicationCategoryLocalizationInput[],
): { locale: string; displayName: string; description?: string }[] {
  return localizations
    .map((entry) => ({
      locale: commandText(entry.locale, 'localizations.locale'),
      displayName: commandText(entry.displayName, 'localizations.displayName'),
      ...(entry.description?.trim() ? { description: entry.description.trim() } : {}),
    }))
    .filter((entry) => entry.displayName.length > 0);
}

function dateRangeParams(query: ApplicationDateRangeQuery | undefined): { dateFrom?: string; dateTo?: string } {
  const dateFrom = optionalCommandText(query?.dateFrom, 'dateFrom');
  const dateTo = optionalCommandText(query?.dateTo, 'dateTo');
  if (dateFrom !== undefined && dateTo !== undefined && dateFrom > dateTo) {
    throw new EnterpriseAdminApplicationsValidationError('The dateFrom filter cannot be after dateTo.');
  }
  return {
    ...(dateFrom === undefined ? {} : { dateFrom }),
    ...(dateTo === undefined ? {} : { dateTo }),
  };
}

/**
 * Builds the published-applications service from the generated Appstore backend client slices.
 *
 * Reads: `appstore.listings.admin.list/retrieve`, `appstore.catalog.admin.categories/collections/featured.list`,
 * `appstore.metrics.listings.retrieve`, `appstore.analytics.operator.dashboard.retrieve`, and the
 * storefront release inventory (`appstore.releases.list/artifacts.list`) for one listing, plus the
 * tenant `appstore.catalog.visibilityPolicy.retrieve` role-restriction policy.
 * Writes: listing visibility/status transitions, category create/update, featured-slot upsert,
 * collection create/update/items, listing role grants, the visibility policy, and server-issued
 * download grants. Tenant/organization scope is resolved by the owning server from the verified
 * credential; this service never sends it.
 */
export function createEnterpriseAdminApplicationsService(
  apis: EnterpriseAdminApplicationsApis,
): EnterpriseAdminApplicationsService {
  return {
    async listApplications(query = {}) {
      return request(async () => {
        const status = query.status !== undefined && query.status !== 'all'
          ? enumOf(query.status, APPLICATION_STATUSES, 'status', { published: 'active' })
          : undefined;
        const reviewStatus = query.reviewStatus !== undefined && query.reviewStatus !== 'all'
          ? enumOf(query.reviewStatus, APPLICATION_REVIEW_STATUSES, 'reviewStatus', { notsubmitted: 'not_submitted', inreview: 'in_review' })
          : undefined;
        const q = optionalCommandText(query.q, 'q');
        const cursor = optionalCursor(query.cursor);
        const params: ListingsListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(q === undefined ? {} : { q }),
          ...(status === undefined ? {} : { statusFilter: status }),
          ...(reviewStatus === undefined ? {} : { reviewStatusFilter: reviewStatus }),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.listings.list(params, query.signal === undefined ? undefined : { signal: query.signal });
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parsePublishedApplication), pageInfo: mapped.pageInfo };
      });
    },
    async retrieveApplicationSummary(query = {}) {
      return request(async () => {
        const status = query.status !== undefined && query.status !== 'all'
          ? enumOf(query.status, APPLICATION_STATUSES, 'status', { published: 'active' })
          : undefined;
        const reviewStatus = query.reviewStatus !== undefined && query.reviewStatus !== 'all'
          ? enumOf(query.reviewStatus, APPLICATION_REVIEW_STATUSES, 'reviewStatus', { notsubmitted: 'not_submitted', inreview: 'in_review' })
          : undefined;
        const q = optionalCommandText(query.q, 'q');
        const params = {
          ...(q === undefined ? {} : { q }),
          ...(status === undefined ? {} : { statusFilter: status }),
          ...(reviewStatus === undefined ? {} : { reviewStatusFilter: reviewStatus }),
        };
        const result = await apis.listings.summary.retrieve(
          params,
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        return parseApplicationListingSummary(result);
      });
    },
    async retrieveApplication(listingId, signal) {
      return request(async () => {
        const id = commandText(listingId, 'listingId');
        const item = await apis.listings.retrieve(id, signal === undefined ? undefined : { signal });
        return parsePublishedApplication(singleRecordOf(item));
      });
    },
    async updateApplicationVisibility(command) {
      return request(async () => {
        const id = commandText(command.listingId, 'listingId');
        const visibility = enumOf(command.visibility, APPLICATION_VISIBILITIES, 'visibility');
        const reason = optionalCommandText(command.reason, 'reason');
        await apis.listings.visibility.update(
          id,
          {
            storefrontVisibility: visibility,
            ...(reason === undefined ? {} : { reason }),
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async updateApplicationStatus(command) {
      return request(async () => {
        const id = commandText(command.listingId, 'listingId');
        const status = enumOf(command.status, APPLICATION_LIFECYCLE_STATUSES, 'status');
        const reasonCode = optionalCommandText(command.reasonCode, 'reasonCode');
        const reasonDetail = optionalCommandText(command.reasonDetail, 'reasonDetail');
        if (status !== 'active' && reasonCode === undefined && reasonDetail === undefined) {
          throw new EnterpriseAdminApplicationsValidationError('A reason is required to suspend or delist an application.');
        }
        await apis.listings.status.update(
          id,
          {
            listingStatus: status,
            ...(reasonCode === undefined ? {} : { reasonCode }),
            ...(reasonDetail === undefined ? {} : { reasonDetail }),
          },
          { idempotencyKey: normalizeIdempotencyKey(command.idempotencyKey) },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async updateApplicationRoleGrants(listingId, allowedRoleCodes, expectedVersion, signal) {
      return request(async () => {
        const id = commandText(listingId, 'listingId');
        const codes = roleCodesCommand(allowedRoleCodes);
        if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
          throw new EnterpriseAdminApplicationsValidationError('The expectedVersion must be a non-negative integer.');
        }
        const updated = await apis.listings.roleGrants.update(
          id,
          { allowedRoleCodes: [...codes], expectedVersion },
          signal === undefined ? undefined : { signal },
        );
        return parsePublishedApplication(singleRecordOf(updated));
      });
    },
    async getVisibilityPolicy(signal) {
      return request(async () => parseApplicationVisibilityPolicy(
        await apis.visibilityPolicy.retrieve(signal === undefined ? undefined : { signal }),
      ));
    },
    async updateVisibilityPolicy(roleRestrictionEnabled, expectedVersion, signal) {
      return request(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminApplicationsValidationError('The role restriction flag must be a boolean.');
        }
        const version = commandText(expectedVersion, 'expectedVersion');
        return parseApplicationVisibilityPolicy(
          await apis.visibilityPolicy.update(
            { roleRestrictionEnabled, expectedVersion: version },
            signal === undefined ? undefined : { signal },
          ),
        );
      });
    },
    async listPublicMarketApplications(query = {}) {
      return request(async () => {
        const keyword = optionalCommandText(query.keyword, 'keyword');
        const cursor = optionalCursor(query.cursor);
        const params: PublicListingsListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(keyword === undefined ? {} : { q: keyword }),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.listings.public.list(
          params,
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parsePublishedApplication), pageInfo: mapped.pageInfo };
      });
    },
    async importPublicMarketApplication(listingId) {
      return request(async () => {
        const id = commandText(listingId, 'listingId');
        await apis.listings.public.import(id);
      });
    },
    async listPublicMarketCategories(query = {}) {
      return request(async () => {
        const keyword = optionalCommandText(query.keyword, 'keyword');
        const cursor = optionalCursor(query.cursor);
        const params: PublicCategoriesListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(keyword === undefined ? {} : { q: keyword }),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.catalogAdmin.categories.public.list(
          params,
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseApplicationCategory), pageInfo: mapped.pageInfo };
      });
    },
    async importPublicMarketCategory(categoryCode) {
      return request(async () => {
        const code = commandText(categoryCode, 'categoryCode');
        await apis.categories.public.import(code);
      });
    },
    async listPublicMarketFeaturedSlots(query = {}) {
      return request(async () => {
        const keyword = optionalCommandText(query.keyword, 'keyword');
        const params: PublicFeaturedListParams = keyword === undefined ? {} : { q: keyword };
        const page = await apis.catalogAdmin.featured.public.list(
          params,
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseApplicationFeaturedSlot), pageInfo: mapped.pageInfo };
      });
    },
    async importPublicMarketFeaturedSlot(slotCode) {
      return request(async () => {
        const code = commandText(slotCode, 'slotCode');
        await apis.featured.public.import(code);
      });
    },
    async listPublicMarketCollections(query = {}) {
      return request(async () => {
        const keyword = optionalCommandText(query.keyword, 'keyword');
        const cursor = optionalCursor(query.cursor);
        const params: PublicCollectionsListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(keyword === undefined ? {} : { q: keyword }),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.catalogAdmin.collections.public.list(
          params,
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseApplicationCollection), pageInfo: mapped.pageInfo };
      });
    },
    async importPublicMarketCollection(collectionCode) {
      return request(async () => {
        const code = commandText(collectionCode, 'collectionCode');
        await apis.collections.public.import(code);
      });
    },
    async listCategories(query = {}) {
      return request(async () => {
        const cursor = optionalCursor(query.cursor);
        const parentCategoryId = optionalCommandText(query.parentCategoryId, 'parentCategoryId');
        const params: CategoriesListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(cursor === undefined ? {} : { cursor }),
          ...(parentCategoryId === undefined ? {} : { parentCategoryId }),
          ...(query.rootOnly === true ? { rootOnly: true } : {}),
        };
        const page = await apis.catalogAdmin.categories.list(params, query.signal === undefined ? undefined : { signal: query.signal });
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseApplicationCategory), pageInfo: mapped.pageInfo };
      });
    },
    async createCategory(command) {
      return request(async () => {
        const localizations = localizationInputs(command.localizations);
        if (localizations.length === 0) {
          throw new EnterpriseAdminApplicationsValidationError('At least one category display name is required.');
        }
        const categoryCode = optionalCommandText(command.categoryCode, 'categoryCode');
        const parentCategoryId = optionalCommandText(command.parentCategoryId, 'parentCategoryId');
        const iconMediaResourceId = optionalCommandText(command.iconMediaResourceId, 'iconMediaResourceId');
        await apis.categories.create(
          {
            ...(categoryCode === undefined ? {} : { categoryCode }),
            ...(parentCategoryId === undefined ? {} : { parentCategoryId }),
            ...(command.sortOrder === undefined ? {} : { sortOrder: command.sortOrder }),
            ...(iconMediaResourceId === undefined ? {} : { iconMediaResourceId }),
            localizations,
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async updateCategory(command) {
      return request(async () => {
        const id = commandText(command.categoryId, 'categoryId');
        const parentCategoryId = optionalCommandText(command.parentCategoryId, 'parentCategoryId');
        const iconMediaResourceId = optionalCommandText(command.iconMediaResourceId, 'iconMediaResourceId');
        await apis.categories.update(
          id,
          {
            ...(parentCategoryId === undefined ? {} : { parentCategoryId }),
            ...(command.sortOrder === undefined ? {} : { sortOrder: command.sortOrder }),
            ...(iconMediaResourceId === undefined ? {} : { iconMediaResourceId }),
            ...(command.status === undefined ? {} : { status: enumOf(command.status, APPLICATION_CATEGORY_STATUSES, 'status') }),
            ...(command.localizations === undefined ? {} : { localizations: localizationInputs(command.localizations) }),
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async listFeaturedSlots(signal) {
      return request(async () => {
        const page = await apis.catalogAdmin.featured.list(signal === undefined ? undefined : { signal });
        const mapped = pageMappingOf(page, DEFAULT_PAGE_SIZE);
        return mapped.items.map(parseApplicationFeaturedSlot);
      });
    },
    async upsertFeaturedSlot(command) {
      return request(async () => {
        const slotCode = commandText(command.slotCode, 'slotCode');
        const listingId = commandText(command.listingId, 'listingId');
        const startsAt = commandText(command.startsAt, 'startsAt');
        const endsAt = commandText(command.endsAt, 'endsAt');
        if (Number.isNaN(Date.parse(startsAt)) || Number.isNaN(Date.parse(endsAt))) {
          throw new EnterpriseAdminApplicationsValidationError('The featured window must be a valid date range.');
        }
        if (startsAt >= endsAt) {
          throw new EnterpriseAdminApplicationsValidationError('The featured window end must be after its start.');
        }
        const slotStatus = optionalCommandText(command.slotStatus, 'slotStatus')?.toLowerCase();
        await apis.featured.update(
          slotCode,
          {
            listingId,
            startsAt,
            endsAt,
            ...(slotStatus === undefined ? {} : { slotStatus }),
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async listCollections(query = {}) {
      return request(async () => {
        const cursor = optionalCursor(query.cursor);
        const params: CollectionsListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.catalogAdmin.collections.list(params, query.signal === undefined ? undefined : { signal: query.signal });
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseApplicationCollection), pageInfo: mapped.pageInfo };
      });
    },
    async createCollection(command) {
      return request(async () => {
        const audienceScope = optionalCommandText(command.audienceScope, 'audienceScope');
        await apis.collections.create(
          {
            collectionCode: commandText(command.collectionCode, 'collectionCode'),
            collectionType: commandText(command.collectionType, 'collectionType'),
            ...(audienceScope === undefined ? {} : { audienceScope }),
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async updateCollection(command) {
      return request(async () => {
        const id = commandText(command.collectionId, 'collectionId');
        const collectionStatus = optionalCommandText(command.collectionStatus, 'collectionStatus');
        await apis.collections.update(
          id,
          {
            ...(collectionStatus === undefined ? {} : { collectionStatus }),
            ...(command.sortOrder === undefined ? {} : { sortOrder: command.sortOrder }),
          },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async updateCollectionItems(command) {
      return request(async () => {
        const id = commandText(command.collectionId, 'collectionId');
        if (command.items.length === 0) {
          throw new EnterpriseAdminApplicationsValidationError('At least one collection item is required.');
        }
        const seen = new Set<string>();
        const items = command.items.map((item) => {
          const listingId = commandText(item.listingId, 'items.listingId');
          if (seen.has(listingId)) {
            throw new EnterpriseAdminApplicationsValidationError('The same application cannot appear twice in one collection.');
          }
          seen.add(listingId);
          return {
            listingId,
            ...(item.sortOrder === undefined ? {} : { sortOrder: item.sortOrder }),
          };
        });
        await apis.collections.items.update(
          id,
          { items },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
      });
    },
    async listListingReleases(listingId, query = {}) {
      return request(async () => {
        const id = commandText(listingId, 'listingId');
        const cursor = optionalCursor(query.cursor);
        const params: ReleasesListParams = {
          pageSize: normalizePageSize(query.pageSize),
          listingId: id,
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.clientReleases.list(params, query.signal === undefined ? undefined : { signal: query.signal });
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseClientReleaseRecord), pageInfo: mapped.pageInfo };
      });
    },
    async listReleaseArtifacts(releaseId, query = {}) {
      return request(async () => {
        const id = commandText(releaseId, 'releaseId');
        const cursor = optionalCursor(query.cursor);
        const params: ArtifactsListParams = {
          pageSize: normalizePageSize(query.pageSize),
          ...(cursor === undefined ? {} : { cursor }),
        };
        const page = await apis.clientReleases.artifacts.list(id, params, query.signal === undefined ? undefined : { signal: query.signal });
        const mapped = pageMappingOf(page, normalizePageSize(query.pageSize));
        return { items: mapped.items.map(parseReleaseArtifact), pageInfo: mapped.pageInfo };
      });
    },
    async createDownloadGrant(command) {
      return request(async () => {
        const artifactId = commandText(command.artifactId, 'artifactId');
        const grant = await apis.downloadGrants.create(
          { artifactId },
          { idempotencyKey: normalizeIdempotencyKey(command.idempotencyKey) },
          command.signal === undefined ? undefined : { signal: command.signal },
        );
        return parseDownloadGrant(grant);
      });
    },
    async retrieveListingMetrics(listingId, query = {}) {
      return request(async () => {
        const id = commandText(listingId, 'listingId');
        const params: MetricsRetrieveParams = { ...dateRangeParams(query) };
        const page = await apis.metrics.retrieve(id, params, query.signal === undefined ? undefined : { signal: query.signal });
        const record = recordOf(page, 'metrics');
        const items = record.items;
        if (!Array.isArray(items)) {
          // Some revisions return the raw result object; only its `metrics` array is meaningful.
          const metrics = record.metrics;
          if (Array.isArray(metrics)) return metrics.map(parseApplicationMetricSnapshot);
          throw new EnterpriseAdminApplicationsValidationError('The Appstore metrics response has no items array.');
        }
        return items.map(parseApplicationMetricSnapshot);
      });
    },
    async retrieveOperatorDashboard(query = {}) {
      return request(async () => {
        const params: DashboardRetrieveParams = { ...dateRangeParams(query) };
        const stats = await apis.operatorDashboard.retrieve(params, query.signal === undefined ? undefined : { signal: query.signal });
        return parseApplicationOperatorDashboard(singleRecordOf(stats));
      });
    },
  };
}
