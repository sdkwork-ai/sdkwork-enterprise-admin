import { generateUniqueEntityCode } from '@sdkwork/enterprise-admin-pc-core';
import type {
  IndustryCategoryTemplateApplyResult,
  IndustryCategoryTemplateCatalog,
  IndustryDataTemplateApplyResult,
  IndustryDataTemplateCatalog,
} from '@sdkwork/enterprise-admin-pc-ui';
import type {
  CreateSkillArtifactCommand,
  CreateSkillCapabilityCommand,
  CreateSkillCategoryCommand,
  CreateSkillPackageCommand,
  MoveSkillCategoryCommand,
  SdkworkBackendClient,
  SetSkillCategoriesStatusCommand,
  SetSkillPackagesStatusCommand,
  SkillArtifactSource,
  UpdateSkillArtifactCommand,
  UpdateSkillCapabilityCommand,
  UpdateSkillCategoryCommand,
  UpdateSkillPackageCommand,
  UpdateVisibilityPolicyCommand,
  UpsertFeaturedShelfCommand,
} from '@sdkwork/skills-backend-sdk';

export type EnterpriseSkillPackageStatus = 'draft' | 'active' | 'disabled' | 'archived' | 'deleted';
export type EnterpriseSkillPackageVisibility = 'private' | 'tenant' | 'organization' | 'public';
export type EnterpriseSkillCategoryType = 'skill_market' | 'skills_collection';
export type EnterpriseSkillArtifactStatus = 'draft' | 'published' | 'yanked';
export type EnterpriseSkillInvocationKind = 'local-workflow' | 'process-adapter' | 'mcp-tool' | 'kernel-provider';

/** Console projection of a managed enterprise skill package. */
export interface EnterpriseSkillPackage {
  readonly id: string;
  readonly code: string;
  readonly skillKey: string;
  readonly packageKey: string;
  readonly name: string;
  readonly summary: string;
  readonly description: string;
  readonly categories: readonly string[];
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly status: EnterpriseSkillPackageStatus;
  readonly visibility: EnterpriseSkillPackageVisibility;
  readonly featured: boolean;
  readonly sortWeight: number;
  readonly version: string;
  readonly ownerUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Console projection of a skill category owned by the resolved login scope.
 * The owning module serves the organization's own categories to an
 * ORGANIZATION login and the tenant-global (`organization_id = 0`) categories
 * to a TENANT login, so every served category row is editable here.
 */
export interface EnterpriseSkillCategory {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly categoryType: EnterpriseSkillCategoryType;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  /** Extension attributes keyed by name, as served by the owning module. */
  readonly attributes: Readonly<Record<string, string>>;
  readonly permissionCode: string;
  readonly visible: boolean;
  readonly active: boolean;
  /** Optimistic-concurrency version the owning module requires on update. */
  readonly version: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Console command for `skillCategories.create`. */
export interface EnterpriseSkillCategoryCreateCommand {
  readonly code: string;
  readonly name: string;
  readonly categoryType?: EnterpriseSkillCategoryType;
  readonly description?: string;
  readonly parentId?: string | null;
  readonly sortWeight?: number;
  readonly iconRef?: string;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly permissionCode?: string;
  readonly visible?: boolean;
  readonly status?: 0 | 1;
}

/** Console command for `skillCategories.update`; the service supplies the current version itself. */
export interface EnterpriseSkillCategoryUpdateCommand {
  readonly name?: string;
  readonly description?: string;
  /** Parent category id; `null` moves the category to the top level. */
  readonly parentId?: string | null;
  readonly sortWeight?: number;
  readonly iconRef?: string | null;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly permissionCode?: string;
  readonly visible?: boolean;
  readonly status?: 0 | 1;
}

/** Neighbour direction for `skillCategories.move`. */
export type EnterpriseSkillCategoryMoveDirection = 'up' | 'down';

export type EnterpriseSkillCapabilityRiskLevel = 'standard' | 'sensitive' | 'privileged';

/**
 * Server-projected login scope used only to classify shared reference rows for
 * presentation. It is never sent with a request: the backend resolves the
 * credential scope itself.
 */
export interface EnterpriseAdminSkillsViewerScope {
  readonly tenantId?: string | null;
  readonly organizationId?: string;
}

/** Console projection of one governed skill capability key. */
export interface EnterpriseSkillCapability {
  readonly id: string;
  readonly capabilityKey: string;
  readonly name: string;
  readonly description: string;
  readonly riskLevel: EnterpriseSkillCapabilityRiskLevel;
  readonly active: boolean;
  /** Shared tenant-global/platform-global capability catalog row (read-only here). */
  readonly shared: boolean;
  readonly version: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Console input for one artifact source; mirrors the generated `SkillArtifactSource` union. */
export type EnterpriseSkillArtifactSourceInput =
  | { readonly kind: 'drive_file'; readonly driveUri: string; readonly checksumSha256: string; readonly sizeBytes?: string }
  | { readonly kind: 'drive_directory'; readonly driveUri: string }
  | { readonly kind: 'git'; readonly repositoryUrl: string; readonly repositoryPath: string; readonly gitRef?: string }
  | { readonly kind: 'upload'; readonly storageKey: string; readonly checksumSha256: string; readonly sizeBytes: string };

/** Console command for `skillPackages.artifacts.create` and the package create initial artifact. */
export interface EnterpriseSkillArtifactCreateCommand {
  readonly versionLabel: string;
  readonly source: EnterpriseSkillArtifactSourceInput;
  readonly invocationKind: EnterpriseSkillInvocationKind;
  readonly entrypoint: string;
  readonly status?: EnterpriseSkillArtifactStatus;
  readonly capabilityKeys?: readonly string[];
}

/** Console command for `skillPackages.artifacts.update`; the service validates the same fields as create. */
export type EnterpriseSkillArtifactUpdateCommand = EnterpriseSkillArtifactCreateCommand;

/**
 * Upper bound of one uploaded skill ZIP archive in decoded bytes, mirroring
 * the owning module contract (`MAX_UPLOADED_ARCHIVE_BYTES`). The base64 wire
 * form is about 4/3 larger; `sizeBytes` itself stays a decimal string.
 */
export const ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Verified descriptor of a skill archive that the browser uploaded to
 * sdkwork-drive through the generated Drive uploader. The Drive node is
 * attached as a `drive_file` artifact source; `skillFilePath` is the entry
 * found inside the ZIP and `name`/`description` come from its SKILL.md
 * frontmatter. `checksumSha256` is computed locally over the same bytes.
 */
export interface EnterpriseUploadedSkillArchive {
  readonly driveUri: string;
  readonly checksumSha256: string;
  /** Decimal-string byte count of the uploaded archive. */
  readonly sizeBytes: string;
  readonly fileName: string;
  readonly skillFilePath: string;
  readonly name: string | null;
  readonly description: string | null;
}

/** Console command for `skillPackages.create`; the initial artifact is required by the owning contract. */
export interface EnterpriseSkillPackageCreateCommand {
  readonly skillKey: string;
  readonly packageKey?: string;
  readonly code: string;
  readonly displayName: string;
  readonly summary?: string;
  readonly description?: string;
  readonly categories?: readonly string[];
  readonly tags?: readonly string[];
  readonly allowedRoleCodes?: readonly string[];
  readonly status?: EnterpriseSkillPackageStatus;
  readonly visibility?: EnterpriseSkillPackageVisibility;
  readonly featured?: boolean;
  readonly sortWeight?: number;
  readonly initialArtifact: EnterpriseSkillArtifactCreateCommand;
}

/** Console command for `skillPackages.update`; the service supplies the current version itself. */
export interface EnterpriseSkillPackageUpdateCommand {
  readonly displayName?: string;
  readonly summary?: string;
  readonly description?: string;
  readonly categories?: readonly string[];
  readonly tags?: readonly string[];
  readonly allowedRoleCodes?: readonly string[];
  readonly status?: EnterpriseSkillPackageStatus;
  readonly visibility?: EnterpriseSkillPackageVisibility;
  readonly featured?: boolean;
  readonly sortWeight?: number;
}

/** Console command for `skillCapabilities.create`. */
export interface EnterpriseSkillCapabilityCreateCommand {
  readonly capabilityKey: string;
  readonly displayName: string;
  readonly description?: string;
  readonly riskLevel?: EnterpriseSkillCapabilityRiskLevel;
  readonly status?: 0 | 1;
}

/** Console command for `skillCapabilities.update`; the service supplies the current version itself. */
export interface EnterpriseSkillCapabilityUpdateCommand {
  readonly displayName?: string;
  readonly description?: string;
  readonly riskLevel?: EnterpriseSkillCapabilityRiskLevel;
  readonly status?: 0 | 1;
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

/** Console projection of one curated featured shelf (skill scope). */
export interface EnterpriseFeaturedShelf {
  readonly shelfCode: string;
  readonly scope: string;
  readonly kind: EnterpriseFeaturedShelfKind;
  readonly title: string;
  readonly description: string;
  readonly artworkUrl: string | null;
  readonly sortOrder: number;
  readonly visibility: EnterpriseSkillPackageVisibility;
  readonly allowedRoleCodes: readonly string[];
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

/** Console command for `featuredShelves.update` (upsert by scope + shelf code). */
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
  readonly visibility?: EnterpriseSkillPackageVisibility;
  readonly allowedRoleCodes?: readonly string[];
  readonly members: readonly EnterpriseFeaturedShelfMemberCommand[];
}

/** Console projection of the skill marketplace visibility policy. */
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

/** Console projection of one published package artifact version. */
export interface EnterpriseSkillArtifact {
  readonly id: string;
  readonly versionLabel: string;
  readonly source: EnterpriseSkillArtifactSourceInput;
  readonly invocationKind: EnterpriseSkillInvocationKind;
  readonly entrypoint: string;
  readonly status: EnterpriseSkillArtifactStatus;
  readonly capabilityKeys: readonly string[];
  readonly publishedAt: string | null;
  readonly createdAt: string;
}

export interface EnterpriseAdminSkillsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

/** Server-side filter scope for the tenant-wide package summary. */
export interface EnterpriseAdminSkillsSummaryQuery {
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

/** Counts of every package matching the filters, independent of pagination. */
export interface EnterpriseSkillPackageSummary {
  readonly total: number;
  readonly active: number;
  readonly disabled: number;
  readonly featured: number;
}

export interface EnterpriseAdminSkillsPage {
  readonly items: readonly EnterpriseSkillPackage[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Console projection of one client-facing marketplace skill (`marketplace.list`).
 * This is the record the member client renders as a storefront card, so the
 * client preview reads the same projection: `installCount` stays the served
 * decimal string (an int64 wire value, never converted to `number`).
 */
export interface EnterpriseMarketplaceSkill {
  readonly id: string;
  readonly skillKey: string;
  readonly packageId: string;
  readonly name: string;
  readonly summary: string;
  readonly description: string;
  readonly categories: readonly string[];
  readonly tags: readonly string[];
  readonly featured: boolean;
  readonly installCount: string;
  readonly version: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EnterpriseMarketplaceSkillsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

export interface EnterpriseMarketplaceSkillsPage {
  readonly items: readonly EnterpriseMarketplaceSkill[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Which shared tier one public-market row comes from: `tenant` is the
 * verified tenant's tenant-global bucket (`organization_id = 0`, the data a
 * `TENANT` login manages), `platform` is the platform-global catalog tier
 * (`tenant_id = 0`). Both tiers stay distinguishable through the served
 * `tenantId`/`organizationId` pair; an `ORGANIZATION` login reads the same
 * public tiers under the owning module's declared base-data fallback.
 */
export type EnterprisePublicSkillSourceScope = 'tenant' | 'platform';

/** Console projection of one public-market skill (`marketplace.public.list`). */
export interface EnterprisePublicMarketSkill extends EnterpriseMarketplaceSkill {
  readonly tenantId: string;
  readonly organizationId: string;
  readonly sourceScope: EnterprisePublicSkillSourceScope;
}

export interface EnterprisePublicMarketSkillsPage {
  readonly items: readonly EnterprisePublicMarketSkill[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market skill category (`skillCategories.public.list`). */
export interface EnterprisePublicMarketCategory extends EnterpriseSkillCategory {
  readonly tenantId: string;
  readonly organizationId: string;
  readonly sourceScope: EnterprisePublicSkillSourceScope;
}

export interface EnterprisePublicMarketCategoriesQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryType?: EnterpriseSkillCategoryType;
  readonly status?: 0 | 1;
  readonly signal?: AbortSignal;
}

export interface EnterprisePublicMarketCategoriesPage {
  readonly items: readonly EnterprisePublicMarketCategory[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market featured shelf (`featuredShelves.public.list`). */
export interface EnterprisePublicMarketFeaturedShelf extends EnterpriseFeaturedShelf {
  readonly sourceScope: EnterprisePublicSkillSourceScope;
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
 * Structural slice of the generated skills backend client consumed by this package.
 * The composition root supplies the `SdkworkBackendClient.skills` surface.
 */
export interface EnterpriseAdminSkillsApis {
  readonly marketplace: Pick<
    SdkworkBackendClient['skills']['marketplace'],
    'list'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['skills']['marketplace']['public'],
      'list' | 'import' | 'publish' | 'unpublish' | 'publications'
    >;
  };
  readonly packages: Pick<
    SdkworkBackendClient['skills']['skillPackages'],
    'list' | 'retrieve' | 'create' | 'update' | 'delete'
  > & {
    readonly artifacts: Pick<SdkworkBackendClient['skills']['skillPackages']['artifacts'], 'list' | 'create' | 'update'>;
    readonly artifactContent: Pick<SdkworkBackendClient['skills']['skillPackages']['artifactContent'], 'retrieve'>;
    readonly bulkStatus: SdkworkBackendClient['skills']['skillPackages']['bulkStatus'];
    readonly summary: Pick<SdkworkBackendClient['skills']['skillPackages']['summary'], 'retrieve'>;
    readonly templates: Pick<
      SdkworkBackendClient['skills']['skillPackages']['templates'],
      'retrieve' | 'apply'
    >;
  };
  readonly categories: Pick<
    SdkworkBackendClient['skills']['skillCategories'],
    'list' | 'retrieve' | 'create' | 'update' | 'delete' | 'move'
  > & {
    readonly bulkStatus: SdkworkBackendClient['skills']['skillCategories']['bulkStatus'];
    readonly public: Pick<
      SdkworkBackendClient['skills']['skillCategories']['public'],
      'list' | 'import'
    >;
    readonly templates: Pick<
      SdkworkBackendClient['skills']['skillCategories']['templates'],
      'retrieve' | 'apply'
    >;
  };
  readonly capabilities: Pick<
    SdkworkBackendClient['skills']['skillCapabilities'],
    'list' | 'retrieve' | 'create' | 'update'
  >;
  readonly featuredShelves: Pick<
    SdkworkBackendClient['skills']['featuredShelves'],
    'list' | 'update' | 'delete'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['skills']['featuredShelves']['public'],
      'list' | 'import'
    >;
  };
  readonly visibilityPolicy: Pick<
    SdkworkBackendClient['skills']['visibilityPolicy'],
    'retrieve' | 'update'
  >;
}

export interface EnterpriseAdminSkillsService {
  listPackages(query: EnterpriseAdminSkillsListQuery): Promise<EnterpriseAdminSkillsPage>;
  /** Tenant-wide package counts matching the same filters as {@link listPackages}. */
  retrievePackageSummary(query: EnterpriseAdminSkillsSummaryQuery): Promise<EnterpriseSkillPackageSummary>;
  /** Client-facing catalog rows (`marketplace.list`) backing the client preview grid. */
  listMarketplaceSkills(query: EnterpriseMarketplaceSkillsQuery): Promise<EnterpriseMarketplaceSkillsPage>;
  /**
   * Public-market catalog rows (`marketplace.public.list`): only the shared
   * tenant-global and platform-global tiers, readable under either login
   * scope. The request never carries a tenant or organization selector.
   */
  listPublicMarketSkills(query: EnterpriseMarketplaceSkillsQuery): Promise<EnterprisePublicMarketSkillsPage>;
  /**
   * Clones one public-market package into the caller's organization
   * (`marketplace.public.import`) and returns the created organization
   * package. A `TENANT` login is rejected server-side with
   * `ORGANIZATION_SCOPE_REQUIRED`.
   */
  importPublicMarketSkill(packageId: string): Promise<EnterpriseSkillPackage>;
  /** Publishes one organization-owned skill package to the tenant-global public market (`marketplace.public.publish`). */
  publishSkillPackageToPublicMarket(packageId: string): Promise<void>;
  /** Unpublishes one organization-owned skill package from the public market (`marketplace.public.unpublish`). */
  unpublishSkillPackageFromPublicMarket(packageId: string): Promise<void>;
  /** Active public-market publication source package ids of the caller's organization (`marketplace.public.publications`). */
  listPublicMarketSkillPublications(signal?: AbortSignal): Promise<readonly string[]>;
  /** Public-market category rows (`skillCategories.public.list`) for the category import picker. */
  listPublicMarketCategories(query: EnterprisePublicMarketCategoriesQuery): Promise<EnterprisePublicMarketCategoriesPage>;
  /**
   * Clones one public-market category (and its public ancestor chain) into
   * the caller's organization (`skillCategories.public.import`).
   */
  importPublicMarketCategory(categoryId: string): Promise<EnterpriseSkillCategory>;
  /** Public-market featured shelves (`featuredShelves.public.list`, tenant-global tier). */
  listPublicMarketFeaturedShelves(query: EnterprisePublicMarketFeaturedShelvesQuery): Promise<EnterprisePublicMarketFeaturedShelvesPage>;
  /**
   * Clones one public-market featured shelf into the caller's organization
   * (`featuredShelves.public.import`), resolving its members against the
   * organization's own packages.
   */
  importPublicMarketFeaturedShelf(shelfCode: string): Promise<EnterpriseFeaturedShelf>;
  retrievePackage(packageId: string, signal?: AbortSignal): Promise<EnterpriseSkillPackage>;
  createPackage(command: EnterpriseSkillPackageCreateCommand): Promise<EnterpriseSkillPackage>;
  updatePackage(packageId: string, command: EnterpriseSkillPackageUpdateCommand): Promise<EnterpriseSkillPackage>;
  /**
   * Tenant skill categories managed on the categories tab (mirroring the
   * plugins page): the owning module scopes categories to the caller's
   * tenant and publishes create/update/delete/move/bulk-status.
   */
  /** Backend-maintained industry category template catalog for the categories tab. */
  listCategoryTemplates(signal?: AbortSignal): Promise<IndustryCategoryTemplateCatalog>;
  /** Initializes one industry category template into the resolved login scope (idempotent). */
  applyCategoryTemplate(templateCode: string, locale: string): Promise<IndustryCategoryTemplateApplyResult>;
  /** Backend-maintained industry skill-data template catalog for the skills tab. */
  listDataTemplates(signal?: AbortSignal): Promise<IndustryDataTemplateCatalog>;
  /** Imports one industry skill-data template into the resolved login scope (idempotent). */
  applyDataTemplate(templateCode: string, locale: string): Promise<IndustryDataTemplateApplyResult>;
  listCategories(signal?: AbortSignal): Promise<readonly EnterpriseSkillCategory[]>;
  retrieveCategory(categoryId: string, signal?: AbortSignal): Promise<EnterpriseSkillCategory>;
  createCategory(command: EnterpriseSkillCategoryCreateCommand): Promise<EnterpriseSkillCategory>;
  updateCategory(categoryId: string, command: EnterpriseSkillCategoryUpdateCommand): Promise<EnterpriseSkillCategory>;
  deleteCategory(categoryId: string): Promise<void>;
  moveCategory(categoryId: string, direction: EnterpriseSkillCategoryMoveDirection): Promise<void>;
  /** Login-scope-wide flip: `active` enables every disabled category; `disabled` disables every active one. */
  setCategoriesStatus(status: 'active' | 'disabled', categoryType?: EnterpriseSkillCategoryType): Promise<EnterpriseBulkSetStatusResult>;
  listCapabilities(signal?: AbortSignal): Promise<readonly EnterpriseSkillCapability[]>;
  retrieveCapability(capabilityId: string, signal?: AbortSignal): Promise<EnterpriseSkillCapability>;
  createCapability(command: EnterpriseSkillCapabilityCreateCommand): Promise<EnterpriseSkillCapability>;
  updateCapability(capabilityId: string, command: EnterpriseSkillCapabilityUpdateCommand): Promise<EnterpriseSkillCapability>;
  listArtifacts(packageId: string, signal?: AbortSignal): Promise<readonly EnterpriseSkillArtifact[]>;
  createArtifact(packageId: string, command: EnterpriseSkillArtifactCreateCommand): Promise<EnterpriseSkillArtifact>;
  updateArtifact(packageId: string, artifactId: string, command: EnterpriseSkillArtifactUpdateCommand): Promise<EnterpriseSkillArtifact>;
  /** Raw ZIP bytes of one uploaded (`upload` source) artifact stored by the Skills service. */
  downloadArtifact(packageId: string, artifactId: string, signal?: AbortSignal): Promise<Blob>;
  updatePackageStatus(packageId: string, status: EnterpriseSkillPackageStatus): Promise<EnterpriseSkillPackage>;
  deletePackage(packageId: string): Promise<void>;
  /** Tenant-wide flip: `active` enables every disabled package; `disabled` disables every active one. */
  setPackagesStatus(status: 'active' | 'disabled'): Promise<EnterpriseBulkSetStatusResult>;
  listFeaturedShelves(signal?: AbortSignal): Promise<readonly EnterpriseFeaturedShelf[]>;
  upsertFeaturedShelf(command: EnterpriseFeaturedShelfUpsertCommand): Promise<EnterpriseFeaturedShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  retrieveVisibilityPolicy(signal?: AbortSignal): Promise<EnterpriseVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<EnterpriseVisibilityPolicy>;
}

export type EnterpriseAdminSkillsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_SCOPE_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminSkillsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_SKILLS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminSkillsValidationError';
  }
}

export class EnterpriseAdminSkillsServiceError extends Error {
  readonly code: EnterpriseAdminSkillsServiceErrorCode;

  constructor(code: EnterpriseAdminSkillsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminSkillsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminSkillsValidationError(`The skill service response is missing the required field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value : '';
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

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(
  reason: unknown,
  organizationErrorCode: 'ORGANIZATION_SCOPE_REQUIRED' | 'ORGANIZATION_LOGIN_REQUIRED' = 'ORGANIZATION_SCOPE_REQUIRED',
): EnterpriseAdminSkillsValidationError | EnterpriseAdminSkillsServiceError {
  if (reason instanceof EnterpriseAdminSkillsValidationError || reason instanceof EnterpriseAdminSkillsServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const problem = errorProperty(reason, 'problem');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(problem, 'status');
  const platformCode = errorProperty(problem, 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (platformCode === 40304) {
    return new EnterpriseAdminSkillsServiceError(
      organizationErrorCode,
      'This skill operation requires an organization login and an organization-owned target. Sign in to an organization and retry.',
      reason,
    );
  }
  if (
    message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED'
    || sdkCode === 'TOKEN_EXPIRED'
    || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401
  ) {
    return new EnterpriseAdminSkillsServiceError(
      'AUTH_REQUIRED',
      'The current session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminSkillsServiceError(
      'PERMISSION_DENIED',
      'This account does not have permission to manage skill packages.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminSkillsServiceError(
      'NOT_FOUND',
      'The skill package does not exist or has been removed.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminSkillsServiceError(
      'VALIDATION_FAILED',
      'The skill package configuration is invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminSkillsServiceError(
      'CONFLICT',
      'The skill package was updated by another operation. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminSkillsServiceError(
      'NETWORK_FAILED',
      'The skill service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT') {
    return new EnterpriseAdminSkillsServiceError(
      'TIMEOUT',
      'The skill service timed out. Retry later.',
      reason,
    );
  }
  return new EnterpriseAdminSkillsServiceError(
    'SERVER_FAILED',
    'The skill service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestSkills<T>(
  operation: () => Promise<T>,
  organizationErrorCode?: 'ORGANIZATION_SCOPE_REQUIRED' | 'ORGANIZATION_LOGIN_REQUIRED',
): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason, organizationErrorCode);
  }
}

function packageStatusValue(value: unknown): EnterpriseSkillPackageStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill package status is not supported.');
}

function packageVisibilityValue(value: unknown): EnterpriseSkillPackageVisibility {
  if (value === 'private' || value === 'tenant' || value === 'organization' || value === 'public') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill package visibility is not supported.');
}

function categoryTypeValue(value: unknown): EnterpriseSkillCategoryType {
  if (value === 'skill_market' || value === 'skills_collection') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill category type is not supported.');
}

function invocationKindValue(value: unknown): EnterpriseSkillInvocationKind {
  if (value === 'local-workflow' || value === 'process-adapter' || value === 'mcp-tool' || value === 'kernel-provider') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill artifact invocation kind is not supported.');
}

function artifactStatusValue(value: unknown): EnterpriseSkillArtifactStatus {
  if (value === 'draft' || value === 'published' || value === 'yanked') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill artifact status is not supported.');
}

export function parseEnterpriseSkillPackage(value: unknown): EnterpriseSkillPackage {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill package response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.code, 'code'),
    skillKey: optionalText(value.skillKey),
    packageKey: optionalText(value.packageKey),
    name: requiredText(value.displayName, 'displayName'),
    summary: optionalText(value.summary),
    description: optionalText(value.description),
    categories: stringList(value.categories),
    tags: stringList(value.tags),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    status: packageStatusValue(value.status),
    visibility: packageVisibilityValue(value.visibility),
    featured: optionalBoolean(value.featured),
    sortWeight: optionalNumber(value.sortWeight, 0),
    version: requiredText(value.version, 'version'),
    ownerUserId: optionalText(value.ownerUserId),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

const DECIMAL_DIGITS_PATTERN = /^\d+$/u;

export function parseEnterpriseMarketplaceSkill(value: unknown): EnterpriseMarketplaceSkill {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The marketplace skill response is not an object.');
  }
  const installCount = requiredText(value.installCount, 'installCount');
  if (!DECIMAL_DIGITS_PATTERN.test(installCount)) {
    throw new EnterpriseAdminSkillsValidationError('The marketplace skill installCount is not a decimal string.');
  }
  const name = typeof value.name === 'string' && value.name.trim().length > 0
    ? value.name
    : requiredText(value.displayName, 'name');
  return {
    id: requiredText(value.id, 'id'),
    skillKey: optionalText(value.skillKey),
    packageId: requiredText(value.packageId, 'packageId'),
    name,
    summary: optionalText(value.summary),
    description: optionalText(value.description),
    categories: stringList(value.categories),
    tags: stringList(value.tags),
    featured: optionalBoolean(value.featured),
    installCount,
    version: optionalText(value.version),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
  };
}

/**
 * Parses one `marketplace.public.list` row. The row must come from a shared
 * tier (`organizationId` is the tenant-global sentinel `0`); the platform
 * tier additionally carries `tenantId = 0`. Both ids stay decimal strings.
 */
export function parseEnterprisePublicMarketSkill(value: unknown): EnterprisePublicMarketSkill {
  const skill = parseEnterpriseMarketplaceSkill(value);
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace skill response is not an object.');
  }
  const tenantId = requiredText(value.tenantId, 'tenantId');
  const organizationId = requiredText(value.organizationId, 'organizationId');
  if (!DECIMAL_DIGITS_PATTERN.test(tenantId) || !DECIMAL_DIGITS_PATTERN.test(organizationId)) {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace skill scope ids must be decimal strings.');
  }
  if (organizationId !== '0') {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace skill is not in a shared tier.');
  }
  return {
    ...skill,
    tenantId,
    organizationId,
    sourceScope: tenantId === '0' ? 'platform' : 'tenant',
  };
}

/** Parses one `skillCategories.public.list` row and resolves its shared tier. */
export function parseEnterprisePublicMarketCategory(value: unknown): EnterprisePublicMarketCategory {
  const category = parseEnterpriseSkillCategory(value);
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace category response is not an object.');
  }
  const tenantId = requiredText(value.tenantId, 'tenantId');
  const organizationId = requiredText(value.organizationId, 'organizationId');
  if (!DECIMAL_DIGITS_PATTERN.test(tenantId) || !DECIMAL_DIGITS_PATTERN.test(organizationId)) {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace category scope ids must be decimal strings.');
  }
  if (organizationId !== '0') {
    throw new EnterpriseAdminSkillsValidationError('The public marketplace category is not in a shared tier.');
  }
  return {
    ...category,
    tenantId,
    organizationId,
    sourceScope: tenantId === '0' ? 'platform' : 'tenant',
  };
}

/** Parses one public-market featured shelf row (tenant-global tier). */
export function parseEnterprisePublicMarketFeaturedShelf(value: unknown): EnterprisePublicMarketFeaturedShelf {
  return {
    ...parseEnterpriseFeaturedShelf(value),
    sourceScope: 'tenant',
  };
}

function publicPackageId(value: string): string {
  const id = requiredText(value, 'packageId').trim();
  if (!/^[1-9]\d*$/u.test(id)) {
    throw new EnterpriseAdminSkillsValidationError('The skill package id must be a positive decimal string.');
  }
  return id;
}

/**
 * Parses one `marketplace.public.publications` page into the unique source
 * package ids the console marks as published; the source, key and clone ids
 * stay decimal strings without numeric conversion.
 */
function parsePublicMarketPublicationSourceIds(value: unknown): readonly string[] {
  if (!isObject(value) || !Array.isArray(value.items)) {
    throw new EnterpriseAdminSkillsValidationError(
      'The public market publication response is missing the publication list.',
    );
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!isObject(item)) {
      throw new EnterpriseAdminSkillsValidationError('The public market publication entry is invalid.');
    }
    const sourceId = requiredText(item.sourceId, 'sourceId').trim();
    const sourceKey = requiredText(item.sourceKey, 'sourceKey').trim();
    const publicId = requiredText(item.publicId, 'publicId').trim();
    if (!/^[1-9]\d*$/u.test(sourceId) || !/^[1-9]\d*$/u.test(publicId) || sourceKey.length === 0) {
      throw new EnterpriseAdminSkillsValidationError('The public market publication ids are invalid.');
    }
    if (!seen.has(sourceId)) {
      seen.add(sourceId);
      ids.push(sourceId);
    }
  }
  return ids;
}

function categoryAttributes(value: unknown): Readonly<Record<string, string>> {
  if (!isObject(value)) return {};
  const attributes: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key.trim().length > 0 && typeof entry === 'string') attributes[key] = entry;
  }
  return attributes;
}

/**
 * Read-only classification for the capability catalog, which keeps a declared
 * tenant-global/platform-global fallback in the owning module. Categories are
 * exact-scope resources and never use this classification.
 */
function sharedCapabilityRow(value: unknown, viewerScope?: EnterpriseAdminSkillsViewerScope): boolean {
  const record = isObject(value) ? value : {};
  const recordTenant = optionalText(record.tenantId);
  const recordOrganization = optionalText(record.organizationId);
  if (viewerScope?.organizationId !== undefined) {
    const ownTenant = viewerScope.tenantId === undefined
      || viewerScope.tenantId === null
      || viewerScope.tenantId === ''
      || recordTenant === viewerScope.tenantId;
    return !(ownTenant && recordOrganization === viewerScope.organizationId);
  }
  // Callers without a session projection (unit fixtures) keep the
  // organization-console default: tenant-global/platform rows are shared.
  return recordOrganization === '0';
}

function parseEnterpriseSkillCategory(value: unknown): EnterpriseSkillCategory {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill category response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.code, 'code'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    categoryType: categoryTypeValue(value.categoryType),
    parentId: typeof value.parentId === 'string' && value.parentId.trim().length > 0 ? value.parentId : null,
    sortOrder: optionalNumber(value.sortWeight, 0),
    iconRef: typeof value.iconRef === 'string' && value.iconRef.trim().length > 0 ? value.iconRef : null,
    tags: stringList(value.tags),
    attributes: categoryAttributes(value.attributes),
    permissionCode: optionalText(value.permissionCode),
    visible: optionalBoolean(value.visible, true),
    active: value.status === 1,
    version: requiredText(value.version, 'version'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

function capabilityRiskLevelValue(value: unknown): EnterpriseSkillCapabilityRiskLevel {
  if (value === 'standard' || value === 'sensitive' || value === 'privileged') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill capability risk level is not supported.');
}

export function parseEnterpriseSkillCapability(
  value: unknown,
  viewerScope?: EnterpriseAdminSkillsViewerScope,
): EnterpriseSkillCapability {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill capability response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    capabilityKey: requiredText(value.capabilityKey, 'capabilityKey'),
    name: requiredText(value.displayName, 'displayName'),
    description: optionalText(value.description),
    riskLevel: capabilityRiskLevelValue(value.riskLevel),
    active: value.status === 1,
    shared: sharedCapabilityRow(value, viewerScope),
    version: requiredText(value.version, 'version'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

export function parseEnterpriseFeaturedShelf(value: unknown): EnterpriseFeaturedShelf {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The featured shelf response is not an object.');
  }
  const kind = value.kind;
  if (kind !== 'item' && kind !== 'collection') {
    throw new EnterpriseAdminSkillsValidationError('The featured shelf kind is not supported.');
  }
  return {
    shelfCode: requiredText(value.shelfCode, 'shelfCode'),
    scope: requiredText(value.scope, 'scope'),
    kind,
    title: requiredText(value.title, 'title'),
    description: optionalText(value.description),
    artworkUrl: typeof value.artworkUrl === 'string' ? value.artworkUrl : null,
    sortOrder: optionalNumber(value.sortOrder, 0),
    visibility: packageVisibilityValue(value.visibility),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    items: Array.isArray(value.items) ? value.items.map(parseFeaturedShelfMember) : [],
  };
}

function parseFeaturedShelfMember(value: unknown): EnterpriseFeaturedShelfMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The featured shelf member response is not an object.');
  }
  return {
    itemKey: requiredText(value.itemKey, 'itemKey'),
    sortOrder: optionalNumber(value.sortOrder, 0),
    installWithCollection: optionalBoolean(value.installWithCollection),
    displayName: typeof value.displayName === 'string' ? value.displayName : null,
    displayDescription: typeof value.displayDescription === 'string' ? value.displayDescription : null,
  };
}

export function parseEnterpriseVisibilityPolicy(value: unknown): EnterpriseVisibilityPolicy {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The visibility policy response is not an object.');
  }
  if (typeof value.roleRestrictionEnabled !== 'boolean') {
    throw new EnterpriseAdminSkillsValidationError('The visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: value.roleRestrictionEnabled,
    version: requiredText(value.version, 'version'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    updatedBy: requiredText(value.updatedBy, 'updatedBy'),
  };
}

export function parseEnterpriseBulkSetStatusResult(value: unknown): EnterpriseBulkSetStatusResult {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The bulk status response is not an object.');
  }
  const updatedCount = value.updatedCount;
  if (typeof updatedCount !== 'number' || !Number.isSafeInteger(updatedCount) || updatedCount < 0) {
    throw new EnterpriseAdminSkillsValidationError('The bulk status updated count is invalid.');
  }
  return {
    updatedCount,
    sourceStatus: requiredText(value.sourceStatus, 'sourceStatus'),
    targetStatus: requiredText(value.targetStatus, 'targetStatus'),
  };
}

function parseEnterpriseSkillArtifact(value: unknown): EnterpriseSkillArtifact {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill artifact response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    versionLabel: requiredText(value.versionLabel, 'versionLabel'),
    source: parseEnterpriseSkillArtifactSource(value.source),
    invocationKind: invocationKindValue(value.invocationKind),
    entrypoint: requiredText(value.entrypoint, 'entrypoint'),
    status: artifactStatusValue(value.status),
    capabilityKeys: stringList(value.capabilityKeys),
    publishedAt: typeof value.publishedAt === 'string' ? value.publishedAt : null,
    createdAt: requiredText(value.createdAt, 'createdAt'),
  };
}

function parseEnterpriseSkillArtifactSource(value: unknown): EnterpriseSkillArtifactSourceInput {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill artifact source is missing.');
  }
  const driveUri = () => requiredText(value.driveUri, 'source.driveUri');
  switch (value.kind) {
    case 'drive_directory':
      return { kind: 'drive_directory', driveUri: driveUri() };
    case 'drive_file': {
      const sizeBytes = typeof value.sizeBytes === 'string' && value.sizeBytes.length > 0 ? value.sizeBytes : undefined;
      return {
        kind: 'drive_file',
        driveUri: driveUri(),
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
        throw new EnterpriseAdminSkillsValidationError('The uploaded archive storageKey must match its checksum.');
      }
      if (!/^\d+$/u.test(sizeBytes)) {
        throw new EnterpriseAdminSkillsValidationError('The uploaded archive sizeBytes must be a decimal string.');
      }
      return { kind: 'upload', storageKey, checksumSha256, sizeBytes };
    }
    default:
      throw new EnterpriseAdminSkillsValidationError('The skill artifact source kind is not supported.');
  }
}

interface PageContainer {
  readonly items: readonly unknown[];
  readonly pageInfo: {
    readonly page?: number;
    readonly pageSize?: number;
    readonly totalItems?: string;
  };
}

function pageNumbers(value: PageContainer, query: EnterpriseAdminSkillsListQuery): { total: number; page: number; pageSize: number } {
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminSkillsValidationError('The skill package pagination total is invalid.');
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
    throw new EnterpriseAdminSkillsValidationError(`The skill package summary ${field} count is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminSkillsValidationError(`The skill package summary ${field} count exceeds the supported range.`);
  }
  return parsed;
}

function parseEnterpriseSkillPackageSummary(value: {
  readonly total: string;
  readonly active: string;
  readonly disabled: string;
  readonly featured: string;
}): EnterpriseSkillPackageSummary {
  return {
    total: summaryCount(value.total, 'total'),
    active: summaryCount(value.active, 'active'),
    disabled: summaryCount(value.disabled, 'disabled'),
    featured: summaryCount(value.featured, 'featured'),
  };
}

function requestOptions(signal?: AbortSignal): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

const SKILL_KEY_PATTERN = /^skill\.[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/u;
const CAPABILITY_KEY_PATTERN = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/u;
const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{0,127}$/u;
const MAX_ALLOWED_ROLE_CODES = 64;

function commandText(value: string | undefined, _field?: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = commandText(value, field);
  if (trimmed === undefined) {
    throw new EnterpriseAdminSkillsValidationError(`The ${field} is required.`);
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
    throw new EnterpriseAdminSkillsValidationError(`allowedRoleCodes cannot contain more than ${MAX_ALLOWED_ROLE_CODES} entries.`);
  }
  for (const code of normalized) {
    if (!ROLE_CODE_PATTERN.test(code)) {
      throw new EnterpriseAdminSkillsValidationError(`Invalid allowed role code: ${code}.`);
    }
  }
  return normalized;
}

function artifactSourceCommand(source: EnterpriseSkillArtifactSourceInput): SkillArtifactSource {
  switch (source.kind) {
    case 'drive_file': {
      const driveUri = requiredCommandText(source.driveUri, 'driveUri');
      if (!DRIVE_URI_PATTERN.test(driveUri)) {
        throw new EnterpriseAdminSkillsValidationError('The driveUri must be a drive://spaces/{spaceId}/nodes/{nodeId} reference.');
      }
      const checksumSha256 = requiredCommandText(source.checksumSha256, 'checksumSha256');
      if (!SHA256_PATTERN.test(checksumSha256)) {
        throw new EnterpriseAdminSkillsValidationError('The checksumSha256 must be a lowercase SHA-256 hex digest.');
      }
      const sizeBytes = commandText(source.sizeBytes, 'sizeBytes');
      return sizeBytes !== undefined ? { kind: 'drive_file', driveUri, checksumSha256, sizeBytes } : { kind: 'drive_file', driveUri, checksumSha256 };
    }
    case 'drive_directory': {
      const driveUri = requiredCommandText(source.driveUri, 'driveUri');
      if (!DRIVE_URI_PATTERN.test(driveUri)) {
        throw new EnterpriseAdminSkillsValidationError('The driveUri must be a drive://spaces/{spaceId}/nodes/{nodeId} reference.');
      }
      return { kind: 'drive_directory', driveUri };
    }
    case 'git': {
      const repositoryUrl = requiredCommandText(source.repositoryUrl, 'repositoryUrl');
      if (!/^https:\/\/\S+$/u.test(repositoryUrl)) {
        throw new EnterpriseAdminSkillsValidationError('The repositoryUrl must be an absolute https clone URL.');
      }
      const repositoryPath = requiredCommandText(source.repositoryPath, 'repositoryPath');
      const gitRef = commandText(source.gitRef, 'gitRef');
      return gitRef !== undefined
        ? { kind: 'git', repositoryUrl, repositoryPath, gitRef }
        : { kind: 'git', repositoryUrl, repositoryPath };
    }
    case 'upload': {
      const storageKey = requiredCommandText(source.storageKey, 'storageKey');
      if (!/^[0-9a-f]{64}\.zip$/u.test(storageKey)) {
        throw new EnterpriseAdminSkillsValidationError('The storageKey must be the lowercase SHA-256 of the archive followed by .zip.');
      }
      const checksumSha256 = requiredCommandText(source.checksumSha256, 'checksumSha256');
      if (!SHA256_PATTERN.test(checksumSha256)) {
        throw new EnterpriseAdminSkillsValidationError('The checksumSha256 must be a lowercase SHA-256 hex digest.');
      }
      if (storageKey !== `${checksumSha256}.zip`) {
        throw new EnterpriseAdminSkillsValidationError('The storageKey must be the checksumSha256 followed by .zip.');
      }
      const sizeBytes = requiredCommandText(source.sizeBytes, 'sizeBytes');
      if (!/^\d+$/u.test(sizeBytes) || BigInt(sizeBytes) < 1n || BigInt(sizeBytes) > BigInt(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES)) {
        throw new EnterpriseAdminSkillsValidationError('The sizeBytes must be a decimal string between 1 and the uploaded archive limit.');
      }
      return { kind: 'upload', storageKey, checksumSha256, sizeBytes };
    }
  }
}

function artifactCreateCommand(command: EnterpriseSkillArtifactCreateCommand): CreateSkillArtifactCommand {
  const body: CreateSkillArtifactCommand = {
    versionLabel: requiredCommandText(command.versionLabel, 'versionLabel'),
    source: artifactSourceCommand(command.source),
    invocationKind: invocationKindValue(command.invocationKind),
    entrypoint: requiredCommandText(command.entrypoint, 'entrypoint'),
  };
  if (command.status !== undefined) body.status = artifactStatusValue(command.status);
  const capabilityKeys = stringListCommand(command.capabilityKeys);
  if (capabilityKeys !== undefined) body.capabilityKeys = [...capabilityKeys];
  return body;
}

function artifactUpdateCommand(command: EnterpriseSkillArtifactUpdateCommand): UpdateSkillArtifactCommand {
  const body: UpdateSkillArtifactCommand = {
    versionLabel: requiredCommandText(command.versionLabel, 'versionLabel'),
    source: artifactSourceCommand(command.source),
    invocationKind: invocationKindValue(command.invocationKind),
    entrypoint: requiredCommandText(command.entrypoint, 'entrypoint'),
  };
  if (command.status !== undefined) body.status = artifactStatusValue(command.status);
  const capabilityKeys = stringListCommand(command.capabilityKeys);
  if (capabilityKeys !== undefined) body.capabilityKeys = [...capabilityKeys];
  return body;
}

function packageCreateCommand(command: EnterpriseSkillPackageCreateCommand): CreateSkillPackageCommand {
  const skillKey = requiredCommandText(command.skillKey, 'skillKey');
  if (!SKILL_KEY_PATTERN.test(skillKey)) {
    throw new EnterpriseAdminSkillsValidationError('The skillKey must start with skill. and use dotted lowercase segments.');
  }
  const body: CreateSkillPackageCommand = {
    skillKey,
    code: requiredCommandText(command.code, 'code'),
    displayName: requiredCommandText(command.displayName, 'displayName'),
    initialArtifact: artifactCreateCommand(command.initialArtifact),
  };
  const packageKey = commandText(command.packageKey, 'packageKey');
  const summary = commandText(command.summary, 'summary');
  const description = commandText(command.description, 'description');
  const categories = stringListCommand(command.categories);
  const tags = stringListCommand(command.tags);
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (packageKey !== undefined) body.packageKey = packageKey;
  if (summary !== undefined) body.summary = summary;
  if (description !== undefined) body.description = description;
  if (categories !== undefined) body.categories = [...categories];
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  if (command.status !== undefined) body.status = packageStatusValue(command.status);
  if (command.visibility !== undefined) body.visibility = packageVisibilityValue(command.visibility);
  if (command.featured !== undefined) body.featured = command.featured;
  if (command.sortWeight !== undefined) body.sortWeight = command.sortWeight;
  return body;
}

function packageUpdateCommand(version: string, command: EnterpriseSkillPackageUpdateCommand): UpdateSkillPackageCommand {
  const body: UpdateSkillPackageCommand = { version };
  const displayName = commandText(command.displayName, 'displayName');
  const summary = commandText(command.summary, 'summary');
  const description = commandText(command.description, 'description');
  const categories = stringListCommand(command.categories);
  const tags = stringListCommand(command.tags);
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (displayName !== undefined) body.displayName = displayName;
  if (summary !== undefined) body.summary = summary;
  if (description !== undefined) body.description = description;
  if (categories !== undefined) body.categories = [...categories];
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  if (command.status !== undefined) body.status = packageStatusValue(command.status);
  if (command.visibility !== undefined) body.visibility = packageVisibilityValue(command.visibility);
  if (command.featured !== undefined) body.featured = command.featured;
  if (command.sortWeight !== undefined) body.sortWeight = command.sortWeight;
  return body;
}

function capabilityCreateCommand(command: EnterpriseSkillCapabilityCreateCommand): CreateSkillCapabilityCommand {
  const capabilityKey = requiredCommandText(command.capabilityKey, 'capabilityKey');
  if (!CAPABILITY_KEY_PATTERN.test(capabilityKey)) {
    throw new EnterpriseAdminSkillsValidationError('The capabilityKey must contain at least one dot between lowercase segments.');
  }
  const body: CreateSkillCapabilityCommand = {
    capabilityKey,
    displayName: requiredCommandText(command.displayName, 'displayName'),
  };
  const description = commandText(command.description, 'description');
  if (description !== undefined) body.description = description;
  if (command.riskLevel !== undefined) body.riskLevel = capabilityRiskLevelValue(command.riskLevel);
  if (command.status !== undefined) body.status = command.status;
  return body;
}

function capabilityUpdateCommand(version: string, command: EnterpriseSkillCapabilityUpdateCommand): UpdateSkillCapabilityCommand {
  const body: UpdateSkillCapabilityCommand = { version };
  const displayName = commandText(command.displayName, 'displayName');
  const description = commandText(command.description, 'description');
  if (displayName !== undefined) body.displayName = displayName;
  if (description !== undefined) body.description = description;
  if (command.riskLevel !== undefined) body.riskLevel = capabilityRiskLevelValue(command.riskLevel);
  if (command.status !== undefined) body.status = command.status;
  return body;
}

const CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;
const CATEGORY_ICON_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
const CATEGORY_PARENT_PATTERN = /^[0-9]+$/u;

function validatedCategoryCode(value: string): string {
  const code = requiredCommandText(value, 'code');
  if (!CATEGORY_CODE_PATTERN.test(code)) {
    throw new EnterpriseAdminSkillsValidationError('The category code format is invalid.');
  }
  return code;
}

function categorySortWeightCommand(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnterpriseAdminSkillsValidationError('The sortWeight must be a non-negative integer.');
  }
  return value;
}

function categoryAttributesCommand(
  value: Readonly<Record<string, string>> | undefined,
): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  const attributes: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    const attributeKey = key.trim();
    const text = commandText(entry);
    if (attributeKey.length > 0 && text !== undefined) attributes[attributeKey] = text;
  }
  return Object.keys(attributes).length > 0 ? attributes : undefined;
}

function categoryIconRefCommand(value: string | undefined): string | undefined {
  const iconRef = commandText(value);
  if (iconRef === undefined) return undefined;
  if (!CATEGORY_ICON_PATTERN.test(iconRef)) {
    throw new EnterpriseAdminSkillsValidationError('The iconRef must be a drive://spaces/{spaceId}/nodes/{nodeId} reference.');
  }
  return iconRef;
}

function categoryParentValue(value: string): string {
  if (!CATEGORY_PARENT_PATTERN.test(value)) {
    throw new EnterpriseAdminSkillsValidationError('The parentId must be a decimal category id.');
  }
  return value;
}

function categoryStatusCommand(value: 0 | 1 | undefined): 0 | 1 | undefined {
  if (value === undefined) return undefined;
  if (value !== 0 && value !== 1) {
    throw new EnterpriseAdminSkillsValidationError('The category status must be 0 or 1.');
  }
  return value;
}

function categoryCreateCommand(command: EnterpriseSkillCategoryCreateCommand): CreateSkillCategoryCommand {
  const body: CreateSkillCategoryCommand = {
    code: validatedCategoryCode(command.code),
    name: requiredCommandText(command.name, 'name'),
  };
  if (command.categoryType !== undefined) body.categoryType = categoryTypeValue(command.categoryType);
  const description = commandText(command.description);
  if (description !== undefined) body.description = description;
  if (command.parentId !== undefined && command.parentId !== null) {
    body.parentId = categoryParentValue(requiredCommandText(command.parentId, 'parentId'));
  }
  const sortWeight = categorySortWeightCommand(command.sortWeight);
  if (sortWeight !== undefined) body.sortWeight = sortWeight;
  const iconRef = categoryIconRefCommand(command.iconRef);
  if (iconRef !== undefined) body.iconRef = iconRef;
  const tags = stringListCommand(command.tags);
  if (tags !== undefined) body.tags = [...tags];
  const attributes = categoryAttributesCommand(command.attributes);
  if (attributes !== undefined) body.attributes = attributes;
  const permissionCode = commandText(command.permissionCode);
  if (permissionCode !== undefined) body.permissionCode = permissionCode;
  if (command.visible !== undefined) body.visible = command.visible;
  const status = categoryStatusCommand(command.status);
  if (status !== undefined) body.status = status;
  return body;
}

function categoryUpdateCommand(version: string, command: EnterpriseSkillCategoryUpdateCommand): UpdateSkillCategoryCommand {
  const body: UpdateSkillCategoryCommand = { version };
  const name = commandText(command.name);
  if (name !== undefined) body.name = name;
  const description = commandText(command.description);
  if (description !== undefined) body.description = description;
  if (command.parentId !== undefined) {
    const parentId = command.parentId === null ? undefined : commandText(command.parentId);
    body.parentId = parentId === undefined ? null : categoryParentValue(parentId);
  }
  const sortWeight = categorySortWeightCommand(command.sortWeight);
  if (sortWeight !== undefined) body.sortWeight = sortWeight;
  if (command.iconRef !== undefined) {
    body.iconRef = command.iconRef === null ? null : categoryIconRefCommand(command.iconRef) ?? null;
  }
  const tags = stringListCommand(command.tags);
  if (tags !== undefined) body.tags = [...tags];
  const attributes = categoryAttributesCommand(command.attributes);
  if (attributes !== undefined) body.attributes = attributes;
  const permissionCode = commandText(command.permissionCode);
  if (permissionCode !== undefined) body.permissionCode = permissionCode;
  if (command.visible !== undefined) body.visible = command.visible;
  const status = categoryStatusCommand(command.status);
  if (status !== undefined) body.status = status;
  if (Object.keys(body).length === 1) {
    throw new EnterpriseAdminSkillsValidationError('No category fields were provided to save.');
  }
  return body;
}

/** Upper bound of skills one featured shelf presents in the client (mirrors the documented 20-card cap). */
export const ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS = 20;

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

function featuredShelfUpsertCommand(
  command: EnterpriseFeaturedShelfUpsertCommand,
  shelfCode: string,
): UpsertFeaturedShelfCommand {
  if (!SHELF_CODE_PATTERN.test(shelfCode)) {
    throw new EnterpriseAdminSkillsValidationError('The shelfCode format is invalid.');
  }
  if (command.kind !== 'item' && command.kind !== 'collection') {
    throw new EnterpriseAdminSkillsValidationError('The featured shelf kind is not supported.');
  }
  const members = command.members.map((member) => {
    const itemKey = requiredCommandText(member.itemKey, 'itemKey');
    const displayName = commandText(member.displayName, 'displayName');
    const displayDescription = commandText(member.displayDescription, 'displayDescription');
    return {
      itemKey,
      ...(member.sortOrder !== undefined ? { sortOrder: member.sortOrder } : {}),
      ...(member.installWithCollection !== undefined ? { installWithCollection: member.installWithCollection } : {}),
      ...(displayName !== undefined ? { displayName } : {}),
      ...(displayDescription !== undefined ? { displayDescription } : {}),
    };
  });
  if (members.length === 0) {
    throw new EnterpriseAdminSkillsValidationError('The featured shelf must contain at least one member.');
  }
  if (members.length > ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS) {
    throw new EnterpriseAdminSkillsValidationError(`A featured shelf cannot contain more than ${ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS} members.`);
  }
  if (command.kind === 'item' && members.length !== 1) {
    throw new EnterpriseAdminSkillsValidationError('An item shelf must contain exactly one member.');
  }
  const body: UpsertFeaturedShelfCommand = {
    kind: command.kind,
    title: requiredCommandText(command.title, 'title'),
    members,
  };
  const description = commandText(command.description, 'description');
  const artworkUrl = commandText(command.artworkUrl, 'artworkUrl');
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (description !== undefined) body.description = description;
  if (artworkUrl !== undefined) body.artworkUrl = artworkUrl;
  if (command.sortOrder !== undefined) body.sortOrder = command.sortOrder;
  if (command.visibility !== undefined) body.visibility = packageVisibilityValue(command.visibility);
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  return body;
}

export function createEnterpriseAdminSkillsService(
  apis: EnterpriseAdminSkillsApis,
  viewerScope?: EnterpriseAdminSkillsViewerScope,
): EnterpriseAdminSkillsService {
  const readFeaturedShelfCodes = async (): Promise<ReadonlySet<string>> => {
    const shelves: string[] = [];
    for (let page = 1; page <= 100; page += 1) {
      const result = await apis.featuredShelves.list({ scope: 'skill', page, pageSize: 200 });
      shelves.push(...result.items.map((item) => parseEnterpriseFeaturedShelf(item).shelfCode));
      const total = Number(result.pageInfo.totalItems ?? result.items.length);
      if (!Number.isSafeInteger(total) || total < 0) {
        throw new EnterpriseAdminSkillsValidationError('The featured shelf pagination total is invalid.');
      }
      if (page >= Math.max(1, Math.ceil(total / 200))) return new Set(shelves);
    }
    throw new EnterpriseAdminSkillsValidationError('The featured shelf response exceeds the supported page limit.');
  };
  const listArtifactsViaSdk = async (id: string, signal?: AbortSignal): Promise<readonly EnterpriseSkillArtifact[]> => {
    const artifacts: EnterpriseSkillArtifact[] = [];
    for (let page = 1; page <= 50; page += 1) {
      const result = await apis.packages.artifacts.list(id, { page, pageSize: 100 }, requestOptions(signal));
      artifacts.push(...result.items.map(parseEnterpriseSkillArtifact));
      const total = Number(result.pageInfo.totalItems ?? result.items.length);
      if (!Number.isSafeInteger(total) || total < 0) {
        throw new EnterpriseAdminSkillsValidationError('The skill artifact pagination total is invalid.');
      }
      if (page >= Math.max(1, Math.ceil(total / 100))) return artifacts;
    }
    throw new EnterpriseAdminSkillsValidationError('The skill artifact response exceeds the supported page limit.');
  };
  /**
   * An active skill package requires at least one published artifact. When an
   * operator publishes a package whose served artifacts are all draft or
   * yanked, promote the newest draft (or newest yanked) through the owning
   * `skillPackages.artifacts.update` contract before the package update so the
   * publish action succeeds instead of surfacing the backend invariant as a 400.
   */
  const ensurePublishedArtifactBeforeActivation = async (id: string): Promise<void> => {
    const artifacts = await listArtifactsViaSdk(id);
    if (artifacts.some((artifact) => artifact.status === 'published')) return;
    const candidate = artifacts.find((artifact) => artifact.status === 'draft') ?? artifacts[0];
    if (candidate === undefined) {
      throw new EnterpriseAdminSkillsValidationError('The skill package has no artifact version to publish.');
    }
    await apis.packages.artifacts.update(id, candidate.id, artifactUpdateCommand({
      versionLabel: candidate.versionLabel,
      entrypoint: candidate.entrypoint,
      invocationKind: candidate.invocationKind,
      status: 'published',
      capabilityKeys: candidate.capabilityKeys,
      source: candidate.source,
    }));
  };
  return {
    async listPackages(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.packages.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterpriseSkillPackage),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async retrievePackageSummary(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.packages.summary.retrieve({
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        return parseEnterpriseSkillPackageSummary(result);
      });
    },

    async listMarketplaceSkills(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.marketplace.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterpriseMarketplaceSkill),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async listPublicMarketSkills(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.marketplace.public.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketSkill),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketSkill(packageId) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        if (!DECIMAL_DIGITS_PATTERN.test(id)) {
          throw new EnterpriseAdminSkillsValidationError('The public skill packageId must be a decimal string.');
        }
        return parseEnterpriseSkillPackage(await apis.marketplace.public.import(id));
      });
    },

    async publishSkillPackageToPublicMarket(packageId) {
      await requestSkills(async () => {
        await apis.marketplace.public.publish(publicPackageId(packageId));
      }, 'ORGANIZATION_LOGIN_REQUIRED');
    },

    async unpublishSkillPackageFromPublicMarket(packageId) {
      await requestSkills(async () => {
        await apis.marketplace.public.unpublish(publicPackageId(packageId));
      }, 'ORGANIZATION_LOGIN_REQUIRED');
    },

    async listPublicMarketSkillPublications(signal) {
      return requestSkills(async () => {
        const ids: string[] = [];
        const seen = new Set<string>();
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.marketplace.public.publications.list(
            { page, pageSize: 200 },
            requestOptions(signal),
          );
          const pageIds = parsePublicMarketPublicationSourceIds(result);
          for (const id of pageIds) {
            if (!seen.has(id)) {
              seen.add(id);
              ids.push(id);
            }
          }
          const totalText = isObject(result) && isObject(result.pageInfo)
            ? result.pageInfo.totalItems
            : undefined;
          const total = Number(typeof totalText === 'string' ? totalText : pageIds.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The public market publication pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return ids;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The public market publication response exceeds the supported page limit.');
      }, 'ORGANIZATION_LOGIN_REQUIRED');
    },

    async listPublicMarketCategories(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.categories.public.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryType !== undefined ? { categoryType: categoryTypeValue(query.categoryType) } : {}),
          ...(query.status !== undefined ? { status: query.status } : {}),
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

    async importPublicMarketCategory(categoryId) {
      return requestSkills(async () => {
        const id = requiredText(categoryId, 'categoryId').trim();
        if (!DECIMAL_DIGITS_PATTERN.test(id)) {
          throw new EnterpriseAdminSkillsValidationError('The public skill categoryId must be a decimal string.');
        }
        return parseEnterpriseSkillCategory(await apis.categories.public.import(id));
      });
    },

    async retrievePackage(packageId, signal) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        return parseEnterpriseSkillPackage(await apis.packages.retrieve(id, requestOptions(signal)));
      });
    },

    async createPackage(command) {
      return requestSkills(async () => parseEnterpriseSkillPackage(await apis.packages.create(packageCreateCommand(command))));
    },

    async updatePackage(packageId, command) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const current = parseEnterpriseSkillPackage(await apis.packages.retrieve(id));
        const body = packageUpdateCommand(current.version, command);
        if (command.status === 'active' && current.status !== 'active') {
          await ensurePublishedArtifactBeforeActivation(id);
        }
        const updated = await apis.packages.update(id, body);
        return parseEnterpriseSkillPackage(updated);
      });
    },

    async listCategoryTemplates(signal) {
      return requestSkills(async () => apis.categories.templates.retrieve(requestOptions(signal)));
    },

    async applyCategoryTemplate(templateCode, locale) {
      return requestSkills(async () => {
        const code = requiredCommandText(templateCode, 'templateCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminSkillsValidationError('The category template code format is invalid.');
        }
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminSkillsValidationError('The category template locale is not supported.');
        }
        const result = await apis.categories.templates.apply(code, { locale });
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
      return requestSkills(async () => apis.packages.templates.retrieve(requestOptions(signal)));
    },

    async applyDataTemplate(templateCode, locale) {
      return requestSkills(async () => {
        const code = requiredCommandText(templateCode, 'templateCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminSkillsValidationError('The data template code format is invalid.');
        }
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminSkillsValidationError('The data template locale is not supported.');
        }
        const result = await apis.packages.templates.apply(code, { locale });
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

    async listCategories(signal) {
      return requestSkills(async () => {
        const categories: EnterpriseSkillCategory[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.categories.list({ page, pageSize: 200 }, requestOptions(signal));
          categories.push(...result.items.map((item) => parseEnterpriseSkillCategory(item)));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The skill category pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return categories;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The skill category response exceeds the supported page limit.');
      });
    },

    async retrieveCategory(categoryId, signal) {
      return requestSkills(async () => {
        const id = requiredText(categoryId, 'categoryId').trim();
        return parseEnterpriseSkillCategory(await apis.categories.retrieve(id, requestOptions(signal)));
      });
    },

    async createCategory(command) {
        return requestSkills(async () => parseEnterpriseSkillCategory(await apis.categories.create(categoryCreateCommand(command))));
    },

    async updateCategory(categoryId, command) {
      return requestSkills(async () => {
        const id = requiredText(categoryId, 'categoryId').trim();
        const current = parseEnterpriseSkillCategory(await apis.categories.retrieve(id));
        const updated = await apis.categories.update(id, categoryUpdateCommand(current.version, command));
        return parseEnterpriseSkillCategory(updated);
      });
    },

    async deleteCategory(categoryId) {
      await requestSkills(async () => {
        await apis.categories.delete(requiredText(categoryId, 'categoryId').trim());
      });
    },

    async moveCategory(categoryId, direction) {
      await requestSkills(async () => {
        if (direction !== 'up' && direction !== 'down') {
          throw new EnterpriseAdminSkillsValidationError('The category move direction is not supported.');
        }
        const body: MoveSkillCategoryCommand = { direction };
        await apis.categories.move(requiredText(categoryId, 'categoryId').trim(), body);
      });
    },

    async setCategoriesStatus(status, categoryType) {
      return requestSkills(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminSkillsValidationError('The bulk category target status is not supported.');
        }
        const body: SetSkillCategoriesStatusCommand = {
          status: status === 'active' ? 1 : 0,
          ...(categoryType !== undefined ? { categoryType: categoryTypeValue(categoryType) } : {}),
        };
        return parseEnterpriseBulkSetStatusResult(await apis.categories.bulkStatus(body));
      });
    },

    async listCapabilities(signal) {
      return requestSkills(async () => {
        const capabilities: EnterpriseSkillCapability[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.capabilities.list({ page, pageSize: 200 }, requestOptions(signal));
          capabilities.push(...result.items.map((item) => parseEnterpriseSkillCapability(item, viewerScope)));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The skill capability pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return capabilities;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The skill capability response exceeds the supported page limit.');
      });
    },

    async retrieveCapability(capabilityId, signal) {
      return requestSkills(async () => {
        const id = requiredText(capabilityId, 'capabilityId').trim();
        return parseEnterpriseSkillCapability(await apis.capabilities.retrieve(id, requestOptions(signal)), viewerScope);
      });
    },

    async createCapability(command) {
        return requestSkills(async () => parseEnterpriseSkillCapability(await apis.capabilities.create(capabilityCreateCommand(command)), viewerScope));
    },

    async updateCapability(capabilityId, command) {
      return requestSkills(async () => {
        const id = requiredText(capabilityId, 'capabilityId').trim();
        const current = parseEnterpriseSkillCapability(await apis.capabilities.retrieve(id), viewerScope);
        const updated = await apis.capabilities.update(id, capabilityUpdateCommand(current.version, command));
        return parseEnterpriseSkillCapability(updated, viewerScope);
      });
    },

    async listArtifacts(packageId, signal) {
      return requestSkills(() => listArtifactsViaSdk(requiredText(packageId, 'packageId').trim(), signal));
    },

    async createArtifact(packageId, command) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        return parseEnterpriseSkillArtifact(await apis.packages.artifacts.create(id, artifactCreateCommand(command)));
      });
    },

    async updateArtifact(packageId, artifactId, command) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const artifact = requiredText(artifactId, 'artifactId').trim();
        return parseEnterpriseSkillArtifact(await apis.packages.artifacts.update(id, artifact, artifactUpdateCommand(command)));
      });
    },

    async downloadArtifact(packageId, artifactId, signal) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const artifact = requiredText(artifactId, 'artifactId').trim();
        const archive = await apis.packages.artifactContent.retrieve(id, artifact, requestOptions(signal));
        if (!(archive instanceof Blob)) {
          throw new EnterpriseAdminSkillsValidationError('The downloaded skill artifact is not a ZIP archive.');
        }
        return archive;
      });
    },

    async updatePackageStatus(packageId, status) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const current = parseEnterpriseSkillPackage(await apis.packages.retrieve(id));
        const nextStatus = packageStatusValue(status);
        if (nextStatus === 'active' && current.status !== 'active') {
          await ensurePublishedArtifactBeforeActivation(id);
        }
        const updated = await apis.packages.update(id, {
          version: current.version,
          status: nextStatus,
        });
        return parseEnterpriseSkillPackage(updated);
      });
    },

    async deletePackage(packageId) {
      await requestSkills(async () => {
        await apis.packages.delete(requiredText(packageId, 'packageId').trim());
      });
    },

    async setPackagesStatus(status) {
      return requestSkills(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminSkillsValidationError('The bulk package target status is not supported.');
        }
        const body: SetSkillPackagesStatusCommand = { status };
        return parseEnterpriseBulkSetStatusResult(await apis.packages.bulkStatus(body));
      });
    },

    async listFeaturedShelves(signal) {
      return requestSkills(async () => {
        const shelves: EnterpriseFeaturedShelf[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.featuredShelves.list({ scope: 'skill', page, pageSize: 200 }, requestOptions(signal));
          shelves.push(...result.items.map(parseEnterpriseFeaturedShelf));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The featured shelf pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return shelves;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The featured shelf response exceeds the supported page limit.');
      });
    },

    async listPublicMarketFeaturedShelves(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.featuredShelves.public.list({
          scope: 'skill',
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
      return requestSkills(async () => {
        const code = requiredCommandText(shelfCode, 'shelfCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminSkillsValidationError('The shelfCode format is invalid.');
        }
        return parseEnterpriseFeaturedShelf(await apis.featuredShelves.public.import(code));
      });
    },

    async upsertFeaturedShelf(command) {
      return requestSkills(async () => {
        const provided = command.shelfCode === undefined ? '' : requiredCommandText(command.shelfCode, 'shelfCode');
        if (provided.length > 0) {
          if (!SHELF_CODE_PATTERN.test(provided)) {
            throw new EnterpriseAdminSkillsValidationError('The shelfCode format is invalid.');
          }
          const previous = command.previousShelfCode === undefined ? '' : requiredCommandText(command.previousShelfCode, 'shelfCode');
          if (previous.length > 0 && previous !== provided) {
            if (!SHELF_CODE_PATTERN.test(previous)) {
              throw new EnterpriseAdminSkillsValidationError('The shelfCode format is invalid.');
            }
            const existingCodes = await readFeaturedShelfCodes();
            if (existingCodes.has(provided)) {
              throw new EnterpriseAdminSkillsValidationError('The shelfCode already exists.');
            }
            const updated = parseEnterpriseFeaturedShelf(
              await apis.featuredShelves.update('skill', provided, featuredShelfUpsertCommand(command, provided)),
            );
            await apis.featuredShelves.delete('skill', previous);
            return updated;
          }
          return parseEnterpriseFeaturedShelf(await apis.featuredShelves.update('skill', provided, featuredShelfUpsertCommand(command, provided)));
        }
        const shelfCode = generateUniqueEntityCode(command.title, await readFeaturedShelfCodes(), {
          prefix: 'featured-',
          fallback: 'shelf',
          maxBaseLength: 40,
        });
        return parseEnterpriseFeaturedShelf(await apis.featuredShelves.update('skill', shelfCode, featuredShelfUpsertCommand(command, shelfCode)));
      });
    },

    async deleteFeaturedShelf(shelfCode) {
      await requestSkills(async () => {
        const code = requiredCommandText(shelfCode, 'shelfCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminSkillsValidationError('The shelfCode format is invalid.');
        }
        await apis.featuredShelves.delete('skill', code);
      });
    },

    async retrieveVisibilityPolicy(signal) {
      return requestSkills(async () => parseEnterpriseVisibilityPolicy(await apis.visibilityPolicy.retrieve(requestOptions(signal))));
    },

    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestSkills(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminSkillsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseEnterpriseVisibilityPolicy(await apis.visibilityPolicy.retrieve());
        const body: UpdateVisibilityPolicyCommand = {
          roleRestrictionEnabled,
          expectedVersion: current.version,
        };
        return parseEnterpriseVisibilityPolicy(await apis.visibilityPolicy.update(body));
      });
    },
  };
}
