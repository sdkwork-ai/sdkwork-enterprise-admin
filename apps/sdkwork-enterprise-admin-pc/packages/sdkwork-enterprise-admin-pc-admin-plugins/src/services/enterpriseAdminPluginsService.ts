import { generateUniqueEntityCode } from '@sdkwork/enterprise-admin-pc-core';
import type {
  IndustryCategoryTemplateApplyResult,
  IndustryCategoryTemplateCatalog,
  IndustryDataTemplateApplyResult,
  IndustryDataTemplateCatalog,
} from '@sdkwork/enterprise-admin-pc-ui';
import type {
  CreatePluginCategoryCommand,
  CreatePluginCommand,
  MovePluginCategoryCommand,
  PluginArtifactSource,
  SdkworkBackendClient,
  SetPluginCategoriesStatusCommand,
  SetPluginsStatusCommand,
  UpdatePluginCategoryCommand,
  UpdatePluginCommand,
  UpdateVisibilityPolicyCommand,
  UpsertFeaturedShelfCommand,
} from '@sdkwork/plugins-backend-sdk';

export type EnterprisePluginLifecycleStatus = 'draft' | 'active' | 'disabled' | 'archived' | 'deleted';
export type EnterprisePluginVisibility = 'private' | 'organization' | 'tenant' | 'public';
export type EnterprisePluginImplementationType =
  | 'sdkwork-native'
  | 'rig-rust'
  | 'openai-agents'
  | 'langchain'
  | 'langgraph'
  | 'crewai'
  | 'autogen'
  | 'semantic-kernel'
  | 'custom';

/** Console input for one plugin artifact source; mirrors the generated `PluginArtifactSource` union. */
export type EnterprisePluginArtifactSourceInput =
  | { readonly kind: 'drive_file'; readonly driveUri: string; readonly checksumSha256: string; readonly sizeBytes?: string }
  | { readonly kind: 'drive_directory'; readonly driveUri: string }
  | { readonly kind: 'git'; readonly repositoryUrl: string; readonly repositoryPath: string; readonly gitRef?: string }
  | { readonly kind: 'upload'; readonly storageKey: string; readonly checksumSha256: string; readonly sizeBytes: string };

/**
 * Upper bound of one uploaded plugin ZIP archive in decoded bytes, mirroring
 * the owning module contract. `sizeBytes` stays a decimal string on the wire.
 */
export const ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Verified descriptor of a plugin archive that the browser uploaded to
 * sdkwork-drive through the generated Drive uploader. The Drive node is
 * attached as a `drive_file` artifact source. Manifest facts are null when
 * the archive declares no `plugin.json`/`manifest.json` name/description/version.
 */
export interface EnterpriseUploadedPluginArchive {
  readonly driveUri: string;
  readonly checksumSha256: string;
  /** Decimal-string byte count exactly as served; never converted to number. */
  readonly sizeBytes: string;
  readonly fileName: string;
  readonly manifestFilePath: string | null;
  readonly name: string | null;
  readonly description: string | null;
  readonly version: string | null;
}

/** Console projection of a managed enterprise plugin. */
export interface EnterprisePlugin {
  readonly id: string;
  readonly uuid: string;
  readonly pluginKey: string;
  readonly name: string;
  readonly description: string;
  readonly categoryId: string | null;
  readonly categoryCode: string | null;
  readonly versionLabel: string;
  readonly provider: string;
  readonly implementationType: string;
  readonly visibility: EnterprisePluginVisibility;
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly status: EnterprisePluginLifecycleStatus;
  readonly featured: boolean;
  readonly featuredOrder: number;
  readonly iconUrl: string | null;
  readonly usageCount: string;
  /** Served registry facts the client preview card prints (repository link, stars, downloads). */
  readonly repositoryUrl: string | null;
  readonly starsCount: string;
  readonly downloadsCount: string;
  /** Structured artifact source; null for manifest-only plugins. */
  readonly source: EnterprisePluginArtifactSourceInput | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Console projection of one plugin category. */
export interface EnterprisePluginCategory {
  readonly id: string;
  readonly uuid: string;
  readonly categoryCode: string;
  readonly name: string;
  readonly description: string;
  /** Localized display names keyed by BCP-47 locale, as served by the owning module. */
  readonly nameLocales: Readonly<Record<string, string>>;
  /** Localized descriptions keyed by BCP-47 locale, as served by the owning module. */
  readonly descriptionLocales: Readonly<Record<string, string>>;
  /** Parent category id; `0` is the top-level sentinel. */
  readonly parentId: string;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  readonly lifecycleStatus: EnterprisePluginLifecycleStatus;
  readonly version: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Writable lifecycle values for a plugin category (`deleted` has its own operation). */
export type EnterprisePluginCategoryLifecycleStatus = Exclude<EnterprisePluginLifecycleStatus, 'deleted'>;

/** Console command for `pluginsAdmin.createCategory`. */
export interface EnterprisePluginCategoryCreateCommand {
  readonly categoryCode: string;
  readonly name: string;
  readonly description?: string;
  readonly nameLocales?: Readonly<Record<string, string>>;
  readonly descriptionLocales?: Readonly<Record<string, string>>;
  /** Parent category id; omitted or `0` creates a top-level category. */
  readonly parentId?: string;
  readonly sortOrder?: number;
  readonly iconRef?: string;
  readonly tags?: readonly string[];
  readonly lifecycleStatus?: EnterprisePluginCategoryLifecycleStatus;
}

/** Console command for `pluginsAdmin.updateCategory`. */
export interface EnterprisePluginCategoryUpdateCommand {
  readonly name?: string;
  readonly description?: string;
  readonly nameLocales?: Readonly<Record<string, string>>;
  readonly descriptionLocales?: Readonly<Record<string, string>>;
  /** Parent category id; `0` moves the category to the top level. */
  readonly parentId?: string;
  readonly sortOrder?: number;
  readonly iconRef?: string | null;
  readonly tags?: readonly string[];
  readonly lifecycleStatus?: EnterprisePluginCategoryLifecycleStatus;
}

/** Neighbour direction for `pluginsAdmin.moveCategory`. */
export type EnterprisePluginCategoryMoveDirection = 'up' | 'down';

/** Console command for `pluginsAdmin.createPlugin`. */
export interface EnterprisePluginCreateCommand {
  readonly pluginKey: string;
  readonly name: string;
  readonly description?: string;
  readonly categoryCode?: string;
  readonly versionLabel?: string;
  readonly provider?: string;
  readonly implementationType: EnterprisePluginImplementationType;
  readonly visibility?: EnterprisePluginVisibility;
  readonly tags?: readonly string[];
  readonly allowedRoleCodes?: readonly string[];
  readonly featured?: boolean;
  readonly featuredOrder?: number;
  readonly iconUrl?: string;
  readonly source?: EnterprisePluginArtifactSourceInput;
}

/** Console command for `pluginsAdmin.updatePlugin`. */
export interface EnterprisePluginUpdateCommand {
  readonly name?: string;
  readonly description?: string;
  readonly categoryCode?: string;
  readonly versionLabel?: string;
  readonly provider?: string;
  readonly implementationType?: EnterprisePluginImplementationType;
  readonly visibility?: EnterprisePluginVisibility;
  readonly tags?: readonly string[];
  readonly allowedRoleCodes?: readonly string[];
  readonly lifecycleStatus?: Exclude<EnterprisePluginLifecycleStatus, 'deleted'>;
  readonly featured?: boolean;
  readonly featuredOrder?: number;
  readonly iconUrl?: string;
  /** Replacement artifact source; omitted leaves the stored source unchanged. */
  readonly source?: EnterprisePluginArtifactSourceInput;
}

export type EnterpriseFeaturedShelfKind = 'item' | 'collection';

/** Console projection of one member of a featured shelf. */
export interface EnterpriseFeaturedShelfMember {
  readonly itemKey: string;
  readonly sortOrder: number;
  readonly installWithCollection: boolean;
  readonly displayName: string | null;
  readonly displayDescription: string | null;
}

/** Console projection of one curated featured shelf (plugin scope). */
export interface EnterpriseFeaturedShelf {
  readonly shelfCode: string;
  readonly scope: string;
  readonly kind: EnterpriseFeaturedShelfKind;
  readonly title: string;
  readonly description: string;
  readonly artworkUrl: string | null;
  readonly sortOrder: number;
  readonly items: readonly EnterpriseFeaturedShelfMember[];
}

/** Console command for one shelf member (`FeaturedShelfMemberCommand`). */
export interface EnterpriseFeaturedShelfMemberCommand {
  readonly itemKey: string;
  readonly sortOrder?: number;
  readonly installWithCollection?: boolean;
  readonly displayName?: string;
  readonly displayDescription?: string;
}

/** Console command for `pluginsAdmin.featuredShelves.upsert`. */
export interface EnterpriseFeaturedShelfUpsertCommand {
  /** Omit on create so the service mints a unique shelf code. */
  readonly shelfCode?: string;
  /**
   * Existing shelf code when editing; a different `shelfCode` renames the
   * shelf by writing the new code first and removing the old one.
   */
  readonly previousShelfCode?: string;
  readonly kind: EnterpriseFeaturedShelfKind;
  readonly title: string;
  readonly description?: string;
  readonly artworkUrl?: string;
  readonly sortOrder?: number;
  readonly members: readonly EnterpriseFeaturedShelfMemberCommand[];
}

/** Console projection of the plugin catalog visibility policy. */
export interface EnterpriseVisibilityPolicy {
  readonly roleRestrictionEnabled: boolean;
  readonly version: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** Result of a tenant-wide bulk status flip. */
export interface EnterpriseBulkSetStatusResult {
  readonly updatedCount: number;
  readonly sourceStatus: string;
  readonly targetStatus: string;
}

export interface EnterpriseAdminPluginsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

/** Server-side filter scope for the tenant-wide plugin summary. */
export interface EnterpriseAdminPluginsSummaryQuery {
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

/** Counts of every plugin matching the filters, independent of pagination. */
export interface EnterprisePluginSummary {
  readonly total: number;
  readonly active: number;
  readonly draft: number;
  readonly featured: number;
}

export interface EnterpriseAdminPluginsPage {
  readonly items: readonly EnterprisePlugin[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market plugin (`pluginsAdmin.listPublicPlugins`). */
export interface EnterprisePublicMarketPlugin extends EnterprisePlugin {
  readonly sourceScope: 'tenant';
}

export interface EnterprisePublicPluginsPage {
  readonly items: readonly EnterprisePublicMarketPlugin[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market plugin category (`pluginsAdmin.listPublicCategories`). */
export interface EnterprisePublicMarketCategory extends EnterprisePluginCategory {
  readonly sourceScope: 'tenant';
}

export interface EnterprisePublicMarketCategoriesQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly lifecycleStatus?: EnterprisePluginCategoryLifecycleStatus;
  readonly signal?: AbortSignal;
}

export interface EnterprisePublicMarketCategoriesPage {
  readonly items: readonly EnterprisePublicMarketCategory[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market featured shelf (`featuredShelves.listPublic`). */
export interface EnterprisePublicMarketFeaturedShelf extends EnterpriseFeaturedShelf {
  readonly sourceScope: 'tenant';
}

export interface EnterprisePublicMarketFeaturedShelvesQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly signal?: AbortSignal;
}

export interface EnterprisePublicMarketFeaturedShelvesPage {
  readonly items: readonly EnterprisePublicMarketFeaturedShelf[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Structural slice of the generated plugins backend client consumed by this package.
 * The composition root supplies the `SdkworkBackendClient.pluginsAdmin` surface.
 */
type PluginsAdminClient = SdkworkBackendClient['pluginsAdmin'];

export interface EnterpriseAdminPluginsApis {
  readonly pluginsAdmin: {
    readonly plugins: Pick<
      PluginsAdminClient['plugins'],
      'list' | 'create' | 'update' | 'delete' | 'bulkStatus'
    > & {
      readonly summary: Pick<PluginsAdminClient['plugins']['summary'], 'retrieve'>;
    };
    readonly pluginCategories: Pick<
      PluginsAdminClient['pluginCategories'],
      'list' | 'create' | 'update' | 'delete' | 'moveCategory' | 'bulkStatus'
    > & {
      readonly templates: Pick<PluginsAdminClient['pluginCategories']['templates'], 'retrieve' | 'apply'>;
      readonly public: Pick<PluginsAdminClient['pluginCategories']['public'], 'list' | 'import'>;
    };
    readonly featuredShelves: Pick<
      PluginsAdminClient['featuredShelves'],
      'list' | 'update' | 'delete'
    > & {
      readonly public: Pick<PluginsAdminClient['featuredShelves']['public'], 'list' | 'import'>;
    };
    readonly visibilityPolicy: Pick<PluginsAdminClient['visibilityPolicy'], 'retrieve' | 'update'>;
    readonly marketplace: {
      readonly public: Pick<
        PluginsAdminClient['marketplace']['public'],
        'list' | 'import' | 'publish' | 'unpublish'
      > & {
        readonly publications: Pick<PluginsAdminClient['marketplace']['public']['publications'], 'list'>;
      };
    };
    readonly dataTemplates: Pick<PluginsAdminClient['dataTemplates'], 'retrieve' | 'apply'>;
  };
}

export interface EnterpriseAdminPluginsService {
  listPlugins(query: EnterpriseAdminPluginsListQuery): Promise<EnterpriseAdminPluginsPage>;
  /** Tenant-wide plugin counts matching the same filters as {@link listPlugins}. */
  retrievePluginSummary(query: EnterpriseAdminPluginsSummaryQuery): Promise<EnterprisePluginSummary>;
  createPlugin(command: EnterprisePluginCreateCommand): Promise<EnterprisePlugin>;
  updatePlugin(pluginKey: string, command: EnterprisePluginUpdateCommand): Promise<EnterprisePlugin>;
  deletePlugin(pluginKey: string): Promise<void>;
  /**
   * Plugin categories of the caller's tenant. The owning `sdkwork-plugins`
   * backend publishes category administration (`createCategory` /
   * `updateCategory` / `deleteCategory` / `moveCategory` /
   * `setCategoriesStatus`), and the console category-management tab mirrors
   * the experts page category surface on top of those operations.
   */
  listCategories(signal?: AbortSignal): Promise<readonly EnterprisePluginCategory[]>;
  /** Backend-maintained industry category template catalog for the categories tab. */
  listCategoryTemplates(signal?: AbortSignal): Promise<IndustryCategoryTemplateCatalog>;
  /** Initializes one industry category template into the resolved login scope (idempotent). */
  applyCategoryTemplate(templateCode: string, locale: string): Promise<IndustryCategoryTemplateApplyResult>;
  /** Backend-maintained industry plugin-data template catalog for the plugins tab. */
  listDataTemplates(signal?: AbortSignal): Promise<IndustryDataTemplateCatalog>;
  /** Imports one industry plugin-data template into the resolved login scope (idempotent). */
  applyDataTemplate(templateCode: string, locale: string): Promise<IndustryDataTemplateApplyResult>;
  createCategory(command: EnterprisePluginCategoryCreateCommand): Promise<EnterprisePluginCategory>;
  updateCategory(categoryCode: string, command: EnterprisePluginCategoryUpdateCommand): Promise<EnterprisePluginCategory>;
  deleteCategory(categoryCode: string): Promise<void>;
  /** Swaps the category with its previous (`up`) or next (`down`) sibling. */
  moveCategory(categoryCode: string, direction: EnterprisePluginCategoryMoveDirection): Promise<void>;
  /** Login-scope category flip: `active` enables every disabled category; `disabled` disables every active one. */
  setCategoriesStatus(status: 'active' | 'disabled'): Promise<EnterpriseBulkSetStatusResult>;
  /** Tenant-wide flip: `active` enables every disabled plugin; `disabled` disables every active one. */
  setPluginsStatus(status: 'active' | 'disabled', categoryCode?: string): Promise<EnterpriseBulkSetStatusResult>;
  listFeaturedShelves(signal?: AbortSignal): Promise<readonly EnterpriseFeaturedShelf[]>;
  upsertFeaturedShelf(command: EnterpriseFeaturedShelfUpsertCommand): Promise<EnterpriseFeaturedShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  /** Public-market plugin rows (`pluginsAdmin.listPublicPlugins`) for the import picker. */
  listPublicMarketPlugins(query: EnterpriseAdminPluginsListQuery): Promise<EnterprisePublicPluginsPage>;
  /** Clones one public-market plugin (with child targets/media/capabilities) into the caller's organization. */
  importPublicMarketPlugin(pluginKey: string): Promise<EnterprisePlugin>;
  /** Publishes one organization-owned plugin to the tenant-global public market (`pluginsAdmin.publishPublicPlugin`). */
  publishPluginToPublicMarket(pluginKey: string): Promise<void>;
  /** Unpublishes one organization-owned plugin from the public market (`pluginsAdmin.unpublishPublicPlugin`). */
  unpublishPluginFromPublicMarket(pluginKey: string): Promise<void>;
  /** Active public-market publication source plugin keys of the caller's organization (`pluginsAdmin.listPublicPluginPublications`). */
  listPublishedPublicMarketPluginKeys(signal?: AbortSignal): Promise<readonly string[]>;
  /** Public-market plugin category rows (`pluginsAdmin.listPublicCategories`). */
  listPublicMarketCategories(query: EnterprisePublicMarketCategoriesQuery): Promise<EnterprisePublicMarketCategoriesPage>;
  /** Clones one public-market plugin category (with its public ancestor chain) into the caller's organization. */
  importPublicMarketCategory(categoryCode: string): Promise<EnterprisePluginCategory>;
  /** Public-market featured shelves (`featuredShelves.listPublic`). */
  listPublicMarketFeaturedShelves(query: EnterprisePublicMarketFeaturedShelvesQuery): Promise<EnterprisePublicMarketFeaturedShelvesPage>;
  /** Clones one public-market featured shelf into the caller's organization. */
  importPublicMarketFeaturedShelf(shelfCode: string): Promise<EnterpriseFeaturedShelf>;
  retrieveVisibilityPolicy(signal?: AbortSignal): Promise<EnterpriseVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<EnterpriseVisibilityPolicy>;
}

export type EnterpriseAdminPluginsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminPluginsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_PLUGINS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminPluginsValidationError';
  }
}

export class EnterpriseAdminPluginsServiceError extends Error {
  readonly code: EnterpriseAdminPluginsServiceErrorCode;

  constructor(code: EnterpriseAdminPluginsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminPluginsServiceError';
    this.code = code;
  }
}

const PLUGIN_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{0,127}$/u;
const MAX_ALLOWED_ROLE_CODES = 64;

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminPluginsValidationError(`The plugin service response is missing the required field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function optionalBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function optionalNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function stringRecord(value: unknown): Readonly<Record<string, string>> {
  if (!isObject(value)) return {};
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' && entry.trim().length > 0) record[key] = entry;
  }
  return record;
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(reason: unknown): EnterpriseAdminPluginsValidationError | EnterpriseAdminPluginsServiceError {
  if (reason instanceof EnterpriseAdminPluginsValidationError || reason instanceof EnterpriseAdminPluginsServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (
    message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED'
    || sdkCode === 'TOKEN_EXPIRED'
    || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401
  ) {
    return new EnterpriseAdminPluginsServiceError(
      'AUTH_REQUIRED',
      'The current session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
  ) {
    return new EnterpriseAdminPluginsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'This plugin operation requires an organization login.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminPluginsServiceError(
      'PERMISSION_DENIED',
      'This account does not have permission to manage plugins.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminPluginsServiceError(
      'NOT_FOUND',
      'The plugin does not exist or has been removed.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminPluginsServiceError(
      'VALIDATION_FAILED',
      'The plugin configuration is invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminPluginsServiceError(
      'CONFLICT',
      'The plugin was updated by another operation. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminPluginsServiceError(
      'NETWORK_FAILED',
      'The plugin service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT') {
    return new EnterpriseAdminPluginsServiceError(
      'TIMEOUT',
      'The plugin service timed out. Retry later.',
      reason,
    );
  }
  return new EnterpriseAdminPluginsServiceError(
    'SERVER_FAILED',
    'The plugin service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestPlugins<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

function lifecycleStatusValue(value: unknown): EnterprisePluginLifecycleStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') {
    return value;
  }
  throw new EnterpriseAdminPluginsValidationError('The plugin lifecycle status is not supported.');
}

function visibilityValue(value: unknown): EnterprisePluginVisibility {
  if (value === 'private' || value === 'organization' || value === 'tenant' || value === 'public') {
    return value;
  }
  throw new EnterpriseAdminPluginsValidationError('The plugin visibility is not supported.');
}

function parseEnterprisePluginArtifactSource(value: unknown): EnterprisePluginArtifactSourceInput | null {
  if (value === null || value === undefined) return null;
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The plugin artifact source is invalid.');
  }
  switch (value.kind) {
    case 'drive_directory':
      return { kind: 'drive_directory', driveUri: requiredText(value.driveUri, 'source.driveUri') };
    case 'drive_file': {
      const sizeBytes = typeof value.sizeBytes === 'string' && value.sizeBytes.length > 0 ? value.sizeBytes : undefined;
      return {
        kind: 'drive_file',
        driveUri: requiredText(value.driveUri, 'source.driveUri'),
        checksumSha256: requiredText(value.checksumSha256, 'source.checksumSha256'),
        ...(sizeBytes === undefined ? {} : { sizeBytes }),
      };
    }
    case 'git': {
      const gitRef = typeof value.gitRef === 'string' && value.gitRef.length > 0 ? value.gitRef : undefined;
      return {
        kind: 'git',
        repositoryUrl: requiredText(value.repositoryUrl, 'source.repositoryUrl'),
        repositoryPath: requiredText(value.repositoryPath, 'source.repositoryPath'),
        ...(gitRef === undefined ? {} : { gitRef }),
      };
    }
    case 'upload': {
      const storageKey = requiredText(value.storageKey, 'source.storageKey');
      const checksumSha256 = requiredText(value.checksumSha256, 'source.checksumSha256');
      const sizeBytes = requiredText(value.sizeBytes, 'source.sizeBytes');
      if (!/^[0-9a-f]{64}\.zip$/u.test(storageKey) || storageKey !== `${checksumSha256}.zip`) {
        throw new EnterpriseAdminPluginsValidationError('The uploaded archive storageKey must match its checksum.');
      }
      if (!/^\d+$/u.test(sizeBytes)) {
        throw new EnterpriseAdminPluginsValidationError('The uploaded archive sizeBytes must be a decimal string.');
      }
      return { kind: 'upload', storageKey, checksumSha256, sizeBytes };
    }
    default:
      throw new EnterpriseAdminPluginsValidationError('The plugin artifact source kind is not supported.');
  }
}

export function parseEnterprisePlugin(value: unknown): EnterprisePlugin {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The plugin response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    uuid: requiredText(value.uuid, 'uuid'),
    pluginKey: requiredText(value.pluginKey, 'pluginKey'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    categoryId: nullableText(value.categoryId),
    categoryCode: nullableText(value.categoryCode),
    // Catalog rows legitimately carry an empty version label (the dsh-market
    // seed inserts '' when the registry publishes no version), so the label
    // is display-only projection, never a required field.
    versionLabel: optionalText(value.versionLabel),
    provider: optionalText(value.provider),
    implementationType: requiredText(value.implementationType, 'implementationType'),
    visibility: visibilityValue(value.visibility),
    tags: stringList(value.tags),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    status: lifecycleStatusValue(value.status),
    featured: optionalBoolean(value.featured),
    featuredOrder: optionalNumber(value.featuredOrder, 0),
    iconUrl: nullableText(value.iconUrl),
    usageCount: typeof value.usageCount === 'string' ? value.usageCount : '0',
    repositoryUrl: nullableText(value.repositoryUrl),
    starsCount: typeof value.starsCount === 'string' ? value.starsCount : '0',
    downloadsCount: typeof value.downloadsCount === 'string' ? value.downloadsCount : '0',
    source: parseEnterprisePluginArtifactSource(value.source),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

/** Parses one public-market plugin row and tags its tenant-global source tier. */
export function parseEnterprisePublicMarketPlugin(value: unknown): EnterprisePublicMarketPlugin {
  return {
    ...parseEnterprisePlugin(value),
    sourceScope: 'tenant',
  };
}

export function parseEnterprisePluginCategory(value: unknown): EnterprisePluginCategory {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The plugin category response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    uuid: requiredText(value.uuid, 'uuid'),
    categoryCode: requiredText(value.categoryCode, 'categoryCode'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    nameLocales: stringRecord(value.nameLocales),
    descriptionLocales: stringRecord(value.descriptionLocales),
    parentId: typeof value.parentId === 'string' && value.parentId.length > 0 ? value.parentId : '0',
    sortOrder: optionalNumber(value.sortOrder, 0),
    iconRef: nullableText(value.iconRef),
    tags: stringList(value.tags),
    lifecycleStatus: lifecycleStatusValue(value.lifecycleStatus),
    version: requiredText(value.version, 'version'),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
  };
}

/** Parses one public-market plugin category and tags its tenant-global tier. */
export function parseEnterprisePublicMarketCategory(value: unknown): EnterprisePublicMarketCategory {
  return {
    ...parseEnterprisePluginCategory(value),
    sourceScope: 'tenant',
  };
}

export function parseEnterpriseFeaturedShelf(value: unknown): EnterpriseFeaturedShelf {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The featured shelf response is not an object.');
  }
  const kind = value.kind;
  if (kind !== 'item' && kind !== 'collection') {
    throw new EnterpriseAdminPluginsValidationError('The featured shelf kind is not supported.');
  }
  return {
    shelfCode: requiredText(value.shelfCode, 'shelfCode'),
    scope: requiredText(value.scope, 'scope'),
    kind,
    title: requiredText(value.title, 'title'),
    description: optionalText(value.description),
    artworkUrl: nullableText(value.artworkUrl),
    sortOrder: optionalNumber(value.sortOrder, 0),
    items: Array.isArray(value.items) ? value.items.map(parseFeaturedShelfMember) : [],
  };
}

/** Parses one public-market featured shelf and tags its tenant-global tier. */
export function parseEnterprisePublicMarketFeaturedShelf(value: unknown): EnterprisePublicMarketFeaturedShelf {
  return {
    ...parseEnterpriseFeaturedShelf(value),
    sourceScope: 'tenant',
  };
}

function parseFeaturedShelfMember(value: unknown): EnterpriseFeaturedShelfMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The featured shelf member response is not an object.');
  }
  return {
    itemKey: requiredText(value.itemKey, 'itemKey'),
    sortOrder: optionalNumber(value.sortOrder, 0),
    installWithCollection: optionalBoolean(value.installWithCollection),
    displayName: nullableText(value.displayName),
    displayDescription: nullableText(value.displayDescription),
  };
}

export function parseEnterpriseVisibilityPolicy(value: unknown): EnterpriseVisibilityPolicy {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The visibility policy response is not an object.');
  }
  if (typeof value.roleRestrictionEnabled !== 'boolean') {
    throw new EnterpriseAdminPluginsValidationError('The visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: value.roleRestrictionEnabled,
    version: requiredText(value.version, 'version'),
    // A tenant that never configured a catalog policy legitimately serves an
    // empty `updatedAt` timestamp; the owning contract marks it as optional
    // display data rather than a required field.
    updatedAt: optionalText(value.updatedAt),
    updatedBy: requiredText(value.updatedBy, 'updatedBy'),
  };
}

export function parseEnterpriseBulkSetStatusResult(value: unknown): EnterpriseBulkSetStatusResult {
  if (!isObject(value)) {
    throw new EnterpriseAdminPluginsValidationError('The bulk status response is not an object.');
  }
  const updatedCount = value.updated_count;
  if (typeof updatedCount !== 'number' || !Number.isSafeInteger(updatedCount) || updatedCount < 0) {
    throw new EnterpriseAdminPluginsValidationError('The bulk status updated count is invalid.');
  }
  return {
    updatedCount,
    sourceStatus: requiredText(value.source_status, 'source_status'),
    targetStatus: requiredText(value.target_status, 'target_status'),
  };
}

interface PageContainer {
  readonly items: readonly unknown[];
  readonly pageInfo: {
    readonly page?: number;
    readonly pageSize?: number;
    readonly totalItems?: string;
  };
}

function pageNumbers(value: PageContainer, query: EnterpriseAdminPluginsListQuery): { total: number; page: number; pageSize: number } {
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminPluginsValidationError('The plugin pagination total is invalid.');
  }
  return {
    total,
    page: value.pageInfo.page ?? query.page,
    pageSize: value.pageInfo.pageSize ?? query.pageSize,
  };
}

/** Parses one int64-string aggregate counter while keeping it a safe JS integer. */
function summaryCount(value: string, field: string): number {
  if (!/^\d+$/u.test(value)) {
    throw new EnterpriseAdminPluginsValidationError(`The plugin summary ${field} count is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminPluginsValidationError(`The plugin summary ${field} count exceeds the supported range.`);
  }
  return parsed;
}

function parseEnterprisePluginSummary(value: {
  readonly total: string;
  readonly active: string;
  readonly draft: string;
  readonly featured: string;
}): EnterprisePluginSummary {
  return {
    total: summaryCount(value.total, 'total'),
    active: summaryCount(value.active, 'active'),
    draft: summaryCount(value.draft, 'draft'),
    featured: summaryCount(value.featured, 'featured'),
  };
}

function requestOptions(signal?: AbortSignal): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

function commandText(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = commandText(value);
  if (trimmed === undefined) {
    throw new EnterpriseAdminPluginsValidationError(`The ${field} is required.`);
  }
  return trimmed;
}

function stringListCommand(value: readonly string[] | undefined): readonly string[] | undefined {
  if (value === undefined) return undefined;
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
  return normalized;
}

function roleCodesCommand(value: readonly string[] | undefined): readonly string[] | undefined {
  const normalized = stringListCommand(value);
  if (normalized === undefined) return undefined;
  if (normalized.length > MAX_ALLOWED_ROLE_CODES) {
    throw new EnterpriseAdminPluginsValidationError(`allowedRoleCodes cannot contain more than ${MAX_ALLOWED_ROLE_CODES} entries.`);
  }
  for (const code of normalized) {
    if (!ROLE_CODE_PATTERN.test(code)) {
      throw new EnterpriseAdminPluginsValidationError(`Invalid allowed role code: ${code}.`);
    }
  }
  return normalized;
}

const IMPLEMENTATION_TYPES: readonly EnterprisePluginImplementationType[] = [
  'sdkwork-native',
  'rig-rust',
  'openai-agents',
  'langchain',
  'langgraph',
  'crewai',
  'autogen',
  'semantic-kernel',
  'custom',
];

function writableLifecycle(value: string | undefined): Exclude<EnterprisePluginLifecycleStatus, 'deleted'> | undefined {
  if (value === undefined) return undefined;
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived') return value;
  throw new EnterpriseAdminPluginsValidationError('The lifecycle status has an unsupported value.');
}

const PLUGIN_DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
const PLUGIN_SHA256_PATTERN = /^[0-9a-f]{64}$/u;

function pluginArtifactSourceCommand(source: EnterprisePluginArtifactSourceInput): PluginArtifactSource {
  switch (source.kind) {
    case 'drive_directory': {
      const driveUri = requiredCommandText(source.driveUri, 'driveUri');
      if (!PLUGIN_DRIVE_URI_PATTERN.test(driveUri)) {
        throw new EnterpriseAdminPluginsValidationError('The driveUri must be a drive://spaces/{spaceId}/nodes/{nodeId} reference.');
      }
      return { kind: 'drive_directory', driveUri };
    }
    case 'drive_file': {
      const driveUri = requiredCommandText(source.driveUri, 'driveUri');
      if (!PLUGIN_DRIVE_URI_PATTERN.test(driveUri)) {
        throw new EnterpriseAdminPluginsValidationError('The driveUri must be a drive://spaces/{spaceId}/nodes/{nodeId} reference.');
      }
      const checksumSha256 = requiredCommandText(source.checksumSha256, 'checksumSha256');
      if (!PLUGIN_SHA256_PATTERN.test(checksumSha256)) {
        throw new EnterpriseAdminPluginsValidationError('The checksumSha256 must be a lowercase SHA-256 hex digest.');
      }
      const sizeBytes = commandText(source.sizeBytes);
      if (sizeBytes !== undefined && !/^\d+$/u.test(sizeBytes)) {
        throw new EnterpriseAdminPluginsValidationError('The sizeBytes must be a decimal string.');
      }
      return { kind: 'drive_file', driveUri, checksumSha256, ...(sizeBytes === undefined ? {} : { sizeBytes }) };
    }
    case 'git': {
      const repositoryUrl = requiredCommandText(source.repositoryUrl, 'repositoryUrl');
      if (!/^https:\/\/\S+$/u.test(repositoryUrl)) {
        throw new EnterpriseAdminPluginsValidationError('The repositoryUrl must be an absolute https clone URL.');
      }
      const repositoryPath = requiredCommandText(source.repositoryPath, 'repositoryPath');
      const gitRef = commandText(source.gitRef);
      return gitRef !== undefined
        ? { kind: 'git', repositoryUrl, repositoryPath, gitRef }
        : { kind: 'git', repositoryUrl, repositoryPath };
    }
    case 'upload': {
      const storageKey = requiredCommandText(source.storageKey, 'storageKey');
      if (!/^[0-9a-f]{64}\.zip$/u.test(storageKey)) {
        throw new EnterpriseAdminPluginsValidationError('The storageKey must be the lowercase SHA-256 of the archive followed by .zip.');
      }
      const checksumSha256 = requiredCommandText(source.checksumSha256, 'checksumSha256');
      if (!PLUGIN_SHA256_PATTERN.test(checksumSha256)) {
        throw new EnterpriseAdminPluginsValidationError('The checksumSha256 must be a lowercase SHA-256 hex digest.');
      }
      if (storageKey !== `${checksumSha256}.zip`) {
        throw new EnterpriseAdminPluginsValidationError('The storageKey must be the checksumSha256 followed by .zip.');
      }
      const sizeBytes = requiredCommandText(source.sizeBytes, 'sizeBytes');
      if (!/^\d+$/u.test(sizeBytes) || BigInt(sizeBytes) < 1n || BigInt(sizeBytes) > BigInt(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES)) {
        throw new EnterpriseAdminPluginsValidationError('The sizeBytes must be a decimal string between 1 and the uploaded archive limit.');
      }
      return { kind: 'upload', storageKey, checksumSha256, sizeBytes };
    }
  }
}

function pluginCreateCommand(command: EnterprisePluginCreateCommand): CreatePluginCommand {
  const pluginKey = requiredCommandText(command.pluginKey, 'pluginKey');
  if (!PLUGIN_KEY_PATTERN.test(pluginKey)) {
    throw new EnterpriseAdminPluginsValidationError('The pluginKey must start with a lowercase letter or digit and use lowercase segments.');
  }
  if (!IMPLEMENTATION_TYPES.includes(command.implementationType)) {
    throw new EnterpriseAdminPluginsValidationError('The implementationType is not supported.');
  }
  const body: CreatePluginCommand = {
    pluginKey,
    name: requiredCommandText(command.name, 'name'),
    implementationType: command.implementationType,
  };
  const description = commandText(command.description);
  const categoryCode = commandText(command.categoryCode);
  const versionLabel = commandText(command.versionLabel);
  const provider = commandText(command.provider);
  const iconUrl = commandText(command.iconUrl);
  const tags = stringListCommand(command.tags);
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (description !== undefined) body.description = description;
  if (categoryCode !== undefined) body.categoryCode = categoryCode;
  if (versionLabel !== undefined) body.versionLabel = versionLabel;
  if (provider !== undefined) body.provider = provider;
  if (iconUrl !== undefined) body.iconUrl = iconUrl;
  if (command.visibility !== undefined) body.visibility = visibilityValue(command.visibility);
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  if (command.featured !== undefined) body.featured = command.featured;
  if (command.featuredOrder !== undefined) body.featuredOrder = command.featuredOrder;
  if (command.source !== undefined) body.source = pluginArtifactSourceCommand(command.source);
  return body;
}

function pluginUpdateCommand(command: EnterprisePluginUpdateCommand): UpdatePluginCommand {
  const body: UpdatePluginCommand = {};
  const name = commandText(command.name);
  const description = commandText(command.description);
  const categoryCode = commandText(command.categoryCode);
  const versionLabel = commandText(command.versionLabel);
  const provider = commandText(command.provider);
  const iconUrl = commandText(command.iconUrl);
  const tags = stringListCommand(command.tags);
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (name !== undefined) body.name = name;
  if (description !== undefined) body.description = description;
  if (categoryCode !== undefined) body.categoryCode = categoryCode;
  if (versionLabel !== undefined) body.versionLabel = versionLabel;
  if (provider !== undefined) body.provider = provider;
  if (iconUrl !== undefined) body.iconUrl = iconUrl;
  if (command.implementationType !== undefined) {
    if (!IMPLEMENTATION_TYPES.includes(command.implementationType)) {
      throw new EnterpriseAdminPluginsValidationError('The implementationType is not supported.');
    }
    body.implementationType = command.implementationType;
  }
  if (command.visibility !== undefined) body.visibility = visibilityValue(command.visibility);
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  const lifecycleStatus = writableLifecycle(command.lifecycleStatus);
  if (lifecycleStatus !== undefined) body.lifecycleStatus = lifecycleStatus;
  if (command.featured !== undefined) body.featured = command.featured;
  if (command.featuredOrder !== undefined) body.featuredOrder = command.featuredOrder;
  if (command.source !== undefined) body.source = pluginArtifactSourceCommand(command.source);
  if (Object.keys(body).length === 0) {
    throw new EnterpriseAdminPluginsValidationError('No plugin fields were provided to save.');
  }
  return body;
}

function validatedPluginKey(value: string): string {
  const pluginKey = requiredCommandText(value, 'pluginKey');
  if (!PLUGIN_KEY_PATTERN.test(pluginKey)) {
    throw new EnterpriseAdminPluginsValidationError('The pluginKey format is invalid.');
  }
  return pluginKey;
}

function parsePublicMarketPublicationKeys(value: unknown): readonly string[] {
  if (!isObject(value) || !Array.isArray(value.items)) {
    throw new EnterpriseAdminPluginsValidationError(
      'The public market publication response is missing the publication list.',
    );
  }
  const keys: string[] = [];
  for (const item of value.items) {
    if (!isObject(item)) {
      throw new EnterpriseAdminPluginsValidationError(
        'The public market publication entry is invalid.',
      );
    }
    const sourceKey = requiredText(item.sourceKey, 'sourceKey').trim();
    if (!PLUGIN_KEY_PATTERN.test(sourceKey)) {
      throw new EnterpriseAdminPluginsValidationError(
        'The public market publication sourceKey is invalid.',
      );
    }
    keys.push(sourceKey);
  }
  return [...new Set(keys)];
}

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

function validatedShelfCode(value: string): string {
  const shelfCode = requiredCommandText(value, 'shelfCode');
  if (!SHELF_CODE_PATTERN.test(shelfCode)) {
    throw new EnterpriseAdminPluginsValidationError('The shelfCode format is invalid.');
  }
  return shelfCode;
}

function featuredShelfUpsertCommand(
  command: EnterpriseFeaturedShelfUpsertCommand,
  shelfCode: string,
): UpsertFeaturedShelfCommand {
  if (command.kind !== 'item' && command.kind !== 'collection') {
    throw new EnterpriseAdminPluginsValidationError('The featured shelf kind is not supported.');
  }
  const members = command.members.map((member) => {
    const itemKey = requiredCommandText(member.itemKey, 'itemKey');
    const displayName = commandText(member.displayName);
    const displayDescription = commandText(member.displayDescription);
    return {
      itemKey,
      ...(member.sortOrder !== undefined ? { sortOrder: member.sortOrder } : {}),
      ...(member.installWithCollection !== undefined ? { installWithCollection: member.installWithCollection } : {}),
      ...(displayName !== undefined ? { displayName } : {}),
      ...(displayDescription !== undefined ? { displayDescription } : {}),
    };
  });
  if (members.length === 0) {
    throw new EnterpriseAdminPluginsValidationError('The featured shelf must contain at least one member.');
  }
  if (command.kind === 'item' && members.length !== 1) {
    throw new EnterpriseAdminPluginsValidationError('An item shelf must contain exactly one member.');
  }
  const body: UpsertFeaturedShelfCommand = {
    scope: 'plugin',
    shelfCode,
    kind: command.kind,
    title: requiredCommandText(command.title, 'title'),
    members,
  };
  const description = commandText(command.description);
  const artworkUrl = commandText(command.artworkUrl);
  if (description !== undefined) body.description = description;
  if (artworkUrl !== undefined) body.artworkUrl = artworkUrl;
  if (command.sortOrder !== undefined) body.sortOrder = command.sortOrder;
  return body;
}

const CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

function validatedCategoryCode(value: string): string {
  const categoryCode = requiredCommandText(value, 'categoryCode');
  if (!CATEGORY_CODE_PATTERN.test(categoryCode)) {
    throw new EnterpriseAdminPluginsValidationError('The categoryCode format is invalid.');
  }
  return categoryCode;
}

function localesCommand(
  value: Readonly<Record<string, string>> | undefined,
): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    const localeKey = key.trim();
    const text = commandText(entry);
    if (localeKey.length > 0 && text !== undefined) record[localeKey] = text;
  }
  return Object.keys(record).length > 0 ? record : undefined;
}

function sortOrderCommand(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnterpriseAdminPluginsValidationError('The sortOrder must be a non-negative integer.');
  }
  return value;
}

function categoryCreateCommand(command: EnterprisePluginCategoryCreateCommand): CreatePluginCategoryCommand {
  const body: CreatePluginCategoryCommand = {
    categoryCode: validatedCategoryCode(command.categoryCode),
    name: requiredCommandText(command.name, 'name'),
  };
  const description = commandText(command.description);
  const nameLocales = localesCommand(command.nameLocales);
  const descriptionLocales = localesCommand(command.descriptionLocales);
  const parentId = commandText(command.parentId);
  const iconRef = commandText(command.iconRef);
  const tags = stringListCommand(command.tags);
  if (description !== undefined) body.description = description;
  if (nameLocales !== undefined) body.nameLocales = nameLocales;
  if (descriptionLocales !== undefined) body.descriptionLocales = descriptionLocales;
  if (parentId !== undefined) body.parentId = parentId;
  const sortOrder = sortOrderCommand(command.sortOrder);
  if (sortOrder !== undefined) body.sortOrder = sortOrder;
  if (iconRef !== undefined) body.iconRef = iconRef;
  if (tags !== undefined) body.tags = [...tags];
  if (command.lifecycleStatus !== undefined) {
    const lifecycle = writableLifecycle(command.lifecycleStatus);
    if (lifecycle !== undefined) body.lifecycleStatus = lifecycle;
  }
  return body;
}

function categoryUpdateCommand(command: EnterprisePluginCategoryUpdateCommand): UpdatePluginCategoryCommand {
  const body: UpdatePluginCategoryCommand = {};
  const name = commandText(command.name);
  const description = commandText(command.description);
  const nameLocales = localesCommand(command.nameLocales);
  const descriptionLocales = localesCommand(command.descriptionLocales);
  const parentId = command.parentId === undefined ? undefined : commandText(command.parentId) ?? '0';
  if (name !== undefined) body.name = name;
  if (description !== undefined) body.description = description;
  if (nameLocales !== undefined) body.nameLocales = nameLocales;
  if (descriptionLocales !== undefined) body.descriptionLocales = descriptionLocales;
  if (parentId !== undefined) body.parentId = parentId;
  const sortOrder = sortOrderCommand(command.sortOrder);
  if (sortOrder !== undefined) body.sortOrder = sortOrder;
  if (command.iconRef !== undefined) {
    body.iconRef = command.iconRef === null ? null : commandText(command.iconRef) ?? null;
  }
  const tags = stringListCommand(command.tags);
  if (tags !== undefined) body.tags = [...tags];
  if (command.lifecycleStatus !== undefined) {
    const lifecycle = writableLifecycle(command.lifecycleStatus);
    if (lifecycle !== undefined) body.lifecycleStatus = lifecycle;
  }
  if (Object.keys(body).length === 0) {
    throw new EnterpriseAdminPluginsValidationError('No category fields were provided to save.');
  }
  return body;
}

export function createEnterpriseAdminPluginsService(
  apis: EnterpriseAdminPluginsApis,
): EnterpriseAdminPluginsService {
  const readFeaturedShelfCodes = async (): Promise<ReadonlySet<string>> => {
    const result = await apis.pluginsAdmin.featuredShelves.list({ scope: 'plugin' });
    return new Set(result.items.map((item) => parseEnterpriseFeaturedShelf(item).shelfCode));
  };
  return {
    async listPlugins(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.plugins.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePlugin),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async listPublicMarketPlugins(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.marketplace.public.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketPlugin),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketPlugin(pluginKey) {
      return requestPlugins(async () => {
        const key = validatedPluginKey(pluginKey);
        return parseEnterprisePlugin(await apis.pluginsAdmin.marketplace.public.import(key));
      });
    },

    async publishPluginToPublicMarket(pluginKey) {
      await requestPlugins(async () => {
        const key = validatedPluginKey(pluginKey);
        await apis.pluginsAdmin.marketplace.public.publish(key);
      });
    },

    async unpublishPluginFromPublicMarket(pluginKey) {
      await requestPlugins(async () => {
        const key = validatedPluginKey(pluginKey);
        await apis.pluginsAdmin.marketplace.public.unpublish(key);
      });
    },

    async listPublishedPublicMarketPluginKeys(signal) {
      return requestPlugins(async () => {
        const result = await apis.pluginsAdmin.marketplace.public.publications.list(
          requestOptions(signal),
        );
        return parsePublicMarketPublicationKeys(result);
      });
    },

    async listPublicMarketCategories(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.pluginCategories.public.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.lifecycleStatus !== undefined ? { lifecycleStatus: query.lifecycleStatus } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketCategory),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketCategory(categoryCode) {
      return requestPlugins(async () => {
        const code = validatedCategoryCode(categoryCode);
        return parseEnterprisePluginCategory(await apis.pluginsAdmin.pluginCategories.public.import(code));
      });
    },

    async retrievePluginSummary(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.plugins.summary.retrieve({
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        return parseEnterprisePluginSummary(result);
      });
    },

    async createPlugin(command) {
      return requestPlugins(async () => parseEnterprisePlugin(await apis.pluginsAdmin.plugins.create(pluginCreateCommand(command))));
    },

    async updatePlugin(pluginKey, command) {
      return requestPlugins(async () => {
        const key = validatedPluginKey(pluginKey);
        return parseEnterprisePlugin(await apis.pluginsAdmin.plugins.update(key, pluginUpdateCommand(command)));
      });
    },

    async deletePlugin(pluginKey) {
      await requestPlugins(async () => {
        await apis.pluginsAdmin.plugins.delete(validatedPluginKey(pluginKey));
      });
    },

    async listCategories(signal) {
      return requestPlugins(async () => {
        const categories: EnterprisePluginCategory[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.pluginsAdmin.pluginCategories.list({ page, pageSize: 200 }, requestOptions(signal));
          categories.push(...result.items.map(parseEnterprisePluginCategory));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminPluginsValidationError('The plugin category pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return categories;
          }
        }
        throw new EnterpriseAdminPluginsValidationError('The plugin category response exceeds the supported page limit.');
      });
    },

    async listCategoryTemplates(signal) {
      return requestPlugins(async () => apis.pluginsAdmin.pluginCategories.templates.retrieve(requestOptions(signal)));
    },

    async applyCategoryTemplate(templateCode, locale) {
      return requestPlugins(async () => {
        const code = validatedCategoryCode(templateCode);
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminPluginsValidationError('The category template locale is not supported.');
        }
        const result = await apis.pluginsAdmin.pluginCategories.templates.apply(code, { locale });
        return {
          templateCode: result.templateCode,
          templateVersion: result.templateVersion,
          industryCode: result.industryCode,
          createdCount: result.createdCount,
          reusedCount: result.reusedCount,
          totalCount: result.totalCount,
        };
      });
    },

    async listDataTemplates(signal) {
      return requestPlugins(async () => apis.pluginsAdmin.dataTemplates.retrieve(requestOptions(signal)));
    },

    async applyDataTemplate(templateCode, locale) {
      return requestPlugins(async () => {
        const code = validatedCategoryCode(templateCode);
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminPluginsValidationError('The data template locale is not supported.');
        }
        const result = await apis.pluginsAdmin.dataTemplates.apply(code, { locale });
        return {
          templateCode: result.templateCode,
          templateVersion: result.templateVersion,
          industryCode: result.industryCode,
          createdCount: result.createdCount,
          reusedCount: result.reusedCount,
          totalCount: result.totalCount,
        };
      });
    },

    async createCategory(command) {
      return requestPlugins(async () => parseEnterprisePluginCategory(await apis.pluginsAdmin.pluginCategories.create(categoryCreateCommand(command))));
    },

    async updateCategory(categoryCode, command) {
      return requestPlugins(async () => {
        const code = validatedCategoryCode(categoryCode);
        return parseEnterprisePluginCategory(await apis.pluginsAdmin.pluginCategories.update(code, categoryUpdateCommand(command)));
      });
    },

    async deleteCategory(categoryCode) {
      await requestPlugins(async () => {
        await apis.pluginsAdmin.pluginCategories.delete(validatedCategoryCode(categoryCode));
      });
    },

    async moveCategory(categoryCode, direction) {
      await requestPlugins(async () => {
        if (direction !== 'up' && direction !== 'down') {
          throw new EnterpriseAdminPluginsValidationError('The category move direction is not supported.');
        }
        const body: MovePluginCategoryCommand = { direction };
        await apis.pluginsAdmin.pluginCategories.moveCategory(validatedCategoryCode(categoryCode), body);
      });
    },

    async setCategoriesStatus(status) {
      return requestPlugins(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminPluginsValidationError('The bulk category target status is not supported.');
        }
        const body: SetPluginCategoriesStatusCommand = { lifecycleStatus: status };
        return parseEnterpriseBulkSetStatusResult(await apis.pluginsAdmin.pluginCategories.bulkStatus(body));
      });
    },

    async setPluginsStatus(status, categoryCode) {
      return requestPlugins(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminPluginsValidationError('The bulk plugin target status is not supported.');
        }
        const body: SetPluginsStatusCommand = { lifecycleStatus: status };
        const narrowed = commandText(categoryCode);
        if (narrowed !== undefined) body.categoryCode = narrowed;
        return parseEnterpriseBulkSetStatusResult(await apis.pluginsAdmin.plugins.bulkStatus(body));
      });
    },

    async listFeaturedShelves(signal) {
      return requestPlugins(async () => {
        // The owning list operation publishes no pagination parameters; it serves the shelf set for the scope.
        const result = await apis.pluginsAdmin.featuredShelves.list({ scope: 'plugin' }, requestOptions(signal));
        return result.items.map(parseEnterpriseFeaturedShelf);
      });
    },

    async listPublicMarketFeaturedShelves(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.featuredShelves.public.list({
          scope: 'plugin',
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketFeaturedShelf),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketFeaturedShelf(shelfCode) {
      return requestPlugins(async () => {
        const code = validatedShelfCode(shelfCode);
        const result = await apis.pluginsAdmin.featuredShelves.public.import(code);
        if (result.item === undefined) {
          throw new EnterpriseAdminPluginsValidationError('The imported featured shelf response is missing the item.');
        }
        return parseEnterpriseFeaturedShelf(result.item);
      });
    },

    async upsertFeaturedShelf(command) {
      return requestPlugins(async () => {
        const provided = command.shelfCode === undefined ? '' : validatedShelfCode(command.shelfCode);
        const previous = command.previousShelfCode === undefined ? '' : validatedShelfCode(command.previousShelfCode);
        if (provided.length > 0 && previous.length > 0 && previous !== provided) {
          const existingCodes = await readFeaturedShelfCodes();
          if (existingCodes.has(provided)) {
            throw new EnterpriseAdminPluginsValidationError('The shelfCode already exists.');
          }
        }
        const shelfCode = provided.length > 0
          ? provided
          : generateUniqueEntityCode(command.title, await readFeaturedShelfCodes(), {
              prefix: 'shelf-',
              fallback: 'shelf',
              maxBaseLength: 40,
            });
        const body = featuredShelfUpsertCommand(command, shelfCode);
        const result = await apis.pluginsAdmin.featuredShelves.update('plugin', shelfCode, body);
        const shelf = result.item !== undefined
          ? parseEnterpriseFeaturedShelf(result.item)
          : {
              shelfCode,
              scope: 'plugin',
              kind: command.kind,
              title: command.title.trim(),
              description: command.description?.trim() ?? '',
              artworkUrl: command.artworkUrl?.trim() ?? null,
              sortOrder: command.sortOrder ?? 0,
              items: command.members.map((member, index) => ({
                itemKey: member.itemKey.trim(),
                sortOrder: member.sortOrder ?? index,
                installWithCollection: member.installWithCollection ?? false,
                displayName: member.displayName?.trim() ?? null,
                displayDescription: member.displayDescription?.trim() ?? null,
              })),
            };
        if (provided.length > 0 && previous.length > 0 && previous !== provided) {
          await apis.pluginsAdmin.featuredShelves.delete('plugin', previous);
        }
        return shelf;
      });
    },

    async deleteFeaturedShelf(shelfCode) {
      await requestPlugins(async () => {
        await apis.pluginsAdmin.featuredShelves.delete('plugin', validatedShelfCode(shelfCode));
      });
    },

    async retrieveVisibilityPolicy(signal) {
      return requestPlugins(async () => parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.visibilityPolicy.retrieve(requestOptions(signal))));
    },

    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestPlugins(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminPluginsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.visibilityPolicy.retrieve());
        const body: UpdateVisibilityPolicyCommand = {
          roleRestrictionEnabled,
          expectedVersion: current.version,
        };
        return parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.visibilityPolicy.update(body));
      });
    },
  };
}
