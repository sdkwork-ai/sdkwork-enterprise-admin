import type {
  AgentCategoryUpsertRequest,
  AgentCompositionSlotKind,
  AgentCompositionSlotRecord,
  AgentCompositionTargetModule,
  AgentManagementProfile,
  CreateAgentCompositionSlotRequest,
  CreateAgentRequest,
  ExpertTeamUpsertRequest,
  SdkworkBackendClient,
  UpdateAgentCompositionSlotRequest,
  UpdateAgentRequest,
  UpdateAgentVisibilityPolicyRequest,
  UpsertFeaturedShelfCommand,
} from '@sdkwork/agents-backend-sdk';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import type {
  IndustryCategoryTemplateApplyResult,
  IndustryCategoryTemplateCatalog,
  IndustryDataTemplateApplyResult,
  IndustryDataTemplateCatalog,
} from '@sdkwork/enterprise-admin-pc-ui';
import {
  EnterpriseExpertPackageValidationError,
  isValidEnterpriseExpertPackageVersion,
  mergeEnterpriseExpertPackageIntoConfig,
  parseEnterpriseExpertPackage,
  type EnterpriseExpertPackageParseResult,
} from './enterpriseExpertPackage.ts';

export type {
  EnterpriseExpertPackageAttributes,
  EnterpriseExpertPackageParseResult,
} from './enterpriseExpertPackage.ts';

/**
 * Console projection of one expert catalog record.
 *
 * These fields are exactly the fields the owning `sdkwork-agents` backend
 * catalog operation returns for an expert. The console never derives,
 * guesses, or fabricates a value the backend did not send.
 */
export interface EnterpriseExpert {
  readonly slug: string;
  readonly agentId: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly emoji: string;
  readonly divisionCode: string;
  readonly tags: readonly string[];
  readonly usageCount: number;
  readonly badgeCode: string | null;
  readonly sortOrder: number;
  readonly publishedAt: string | null;
}

/**
 * Console projection of one expert detail record.
 *
 * The detail read adds the persona the owning module serves for the resolved
 * locale to the catalog summary. The console renders `persona` verbatim: an
 * empty persona stays empty and is never replaced by generated copy.
 */
export interface EnterpriseExpertDetail extends EnterpriseExpert {
  readonly persona: string;
  readonly personaLocale: 'zh-CN' | 'en-US';
  readonly personaLocales: readonly ('zh-CN' | 'en-US')[];
  readonly contentSha256: string;
}

/** Console projection of one ordered curated-collection member. */
export interface EnterpriseExpertCollectionMember {
  readonly expertSlug: string;
  readonly expertAgentId: string;
  readonly label: string;
  readonly labelEn: string;
}

/**
 * Console projection of one curated expert collection.
 *
 * `name`, `description`, and each member `label` are already resolved for the
 * requested locale by the owning module; the console never re-localizes them.
 */
export interface EnterpriseExpertCollection {
  readonly collectionCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly coverKey: string;
  readonly sortOrder: number;
  readonly experts: readonly EnterpriseExpertCollectionMember[];
}

/** Console projection of one expert catalog division. */
export interface EnterpriseExpertDivision {
  readonly code: string;
  readonly name: string;
  readonly nameEn: string;
  readonly sortOrder: number;
  readonly expertCount: number;
}

/** Lifecycle values an expert division (an `expert-*` agent category) may carry. */
export type EnterpriseExpertDivisionStatus = 'draft' | 'active' | 'disabled' | 'archived';

/** Where the visible division row comes from: the seeded org-0 taxonomy or this tenant's own category row. */
export type EnterpriseExpertDivisionSource = 'platform' | 'tenant';

/**
 * One manageable expert division: the merged view of the catalog division
 * read (active divisions with localized names and expert counts) and the
 * caller's own `expert-*` agent categories (every lifecycle state). A
 * `platform` row is a seeded division this tenant has not overridden; a
 * `tenant` row is governed by the tenant's own category row, which wins
 * over the seeded row of the same code.
 */
export interface EnterpriseExpertDivisionCategory {
  /** Bare division code (`design`), matching an expert record's `divisionCode`. */
  readonly code: string;
  /** Storage category code (`expert-design`). */
  readonly categoryCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  readonly attributes: Readonly<Record<string, string>>;
  readonly status: EnterpriseExpertDivisionStatus;
  readonly source: EnterpriseExpertDivisionSource;
  /** Served count for visible divisions; `null` when the division is not in the active catalog read. */
  readonly expertCount: number | null;
  /** Optimistic-concurrency version of the tenant row; `null` for platform-only divisions. */
  readonly version: string | null;
}

/** Console command to create one tenant expert division (`expert-<code>` upsert). */
export interface EnterpriseExpertDivisionCreateCommand {
  /** Bare division code (`design`) or catalog category code (`expert-design`). */
  readonly code: string;
  readonly name: string;
  readonly description?: string;
  readonly sortOrder?: number;
  readonly iconRef?: string;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly status?: EnterpriseExpertDivisionStatus;
}

/** Console command to replace one expert division through the category upsert. */
export interface EnterpriseExpertDivisionUpdateCommand {
  readonly name: string;
  readonly description?: string;
  readonly parentId?: string | null;
  readonly sortOrder?: number;
  readonly iconRef?: string | null;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly status?: EnterpriseExpertDivisionStatus;
  readonly expectedVersion?: string | null;
}

/** Neighbour direction for `moveDivisionCategory`. */
export type EnterpriseExpertDivisionMoveDirection = 'up' | 'down';

/** Console projection of one ordered expert-team member. */
export interface EnterpriseExpertTeamMember {
  readonly expertSlug: string;
  readonly expertAgentId: string;
  readonly duty: string;
  readonly instructions: string;
}

/** Console projection of one localized expert team. */
export interface EnterpriseExpertTeam {
  readonly teamId: string;
  readonly divisionCode: string | null;
  /**
   * The team's own avatar locator (a Drive node reference or an `https://`
   * URL), or `null` when no avatar was uploaded; the page then renders the
   * deterministic fallback instead of inventing an image.
   */
  readonly avatarUri: string | null;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly goal: string;
  readonly constraints: string;
  readonly deliveryRequirements: string;
  readonly examples: readonly string[];
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId: string;
  readonly coordinatorPrompt: string;
  readonly allowedRoleCodes: readonly string[];
  readonly locale: EnterpriseAdminExpertsLocale;
  readonly members: readonly EnterpriseExpertTeamMember[];
}

export type EnterpriseExpertCoordinatorTemplateId =
  | 'general'
  | 'product'
  | 'technical'
  | 'content'
  | 'data'
  | 'research';

/** Console command for one ordered expert-team member (`ExpertTeamMemberCommand`). */
export interface EnterpriseExpertTeamMemberCommand {
  readonly expertSlug: string;
  readonly duty: string;
  readonly instructions: string;
}

/**
 * Console command for `agents.expertTeams.create` / `update`.
 *
 * The owning contract replaces the whole team (single-language body selected
 * by the request locale); members are the full ordered roster.
 */
export interface EnterpriseExpertTeamUpsertCommand {
  readonly teamId?: string;
  readonly divisionCode?: string;
  /**
   * The team's avatar locator. Tri-state, mirroring the owning contract:
   * omitted keeps the stored avatar on update, an empty string clears it,
   * and a value must be a Drive node reference or an `https://` URL.
   */
  readonly avatarUri?: string;
  readonly name: string;
  readonly description: string;
  readonly tags?: readonly string[];
  readonly goal: string;
  readonly constraints?: string;
  readonly deliveryRequirements: string;
  readonly examples?: readonly string[];
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId?: EnterpriseExpertCoordinatorTemplateId;
  readonly coordinatorPrompt?: string;
  readonly allowedRoleCodes?: readonly string[];
  readonly members: readonly EnterpriseExpertTeamMemberCommand[];
}

export type EnterpriseExpertShelfKind = 'item' | 'collection';

/** Console projection of one member of a curated expert shelf. */
export interface EnterpriseExpertShelfMember {
  readonly itemKey: string;
  readonly sortOrder: number;
  readonly installWithCollection: boolean;
  readonly displayName: string | null;
  readonly displayDescription: string | null;
}

/** Console projection of one curated expert featured shelf. */
export interface EnterpriseExpertShelf {
  readonly shelfCode: string;
  readonly scope: string;
  readonly kind: EnterpriseExpertShelfKind;
  readonly title: string;
  readonly description: string;
  readonly artworkUrl: string | null;
  readonly sortOrder: number;
  readonly visibility: string;
  readonly allowedRoleCodes: readonly string[];
  readonly version: string;
  readonly items: readonly EnterpriseExpertShelfMember[];
}

/** Console command for one shelf member (`FeaturedShelfMemberCommand`); `itemKey` is the expert agent id. */
export interface EnterpriseExpertShelfMemberCommand {
  readonly itemKey: string;
  readonly sortOrder?: number;
  readonly installWithCollection?: boolean;
  readonly displayName?: string;
  readonly displayDescription?: string;
}

/** Console command for `agents.featuredShelves.update` (upsert by scope + shelf code). */
export interface EnterpriseExpertShelfUpsertCommand {
  /**
   * Explicit `collection-` shelf code for replacing an existing shelf. Omit it
   * when creating a shelf: the service mints a unique `collection-` code and
   * checks it against the organization's existing shelves.
   */
  readonly shelfCode?: string;
  /**
   * Existing shelf code when editing; a different `shelfCode` renames the
   * shelf by creating the new code first and removing the old one.
   */
  readonly previousShelfCode?: string;
  readonly kind: EnterpriseExpertShelfKind;
  readonly title: string;
  readonly description?: string;
  readonly artworkUrl?: string;
  readonly sortOrder?: number;
  readonly visibility?: string;
  readonly allowedRoleCodes?: readonly string[];
  readonly members: readonly EnterpriseExpertShelfMemberCommand[];
}

export type EnterpriseExpertKind = 'conversation' | 'local-execution';

/**
 * Console command for creating one tenant expert through the shared agent
 * creation flow (`agents.create` over the backend-admin surface).
 *
 * A created expert is an ordinary managed agent owned by the tenant; the
 * service stamps the expert-catalog manifest identity (`domain: experts`) and
 * the chosen division on it and activates it, so it joins the expert list
 * under that division exactly like a catalog row. The seeded catalog data
 * itself stays read-only (`EXPERTS_CATALOG_SPEC.md` section 3 rule 6).
 */
export interface EnterpriseExpertCreateCommand {
  readonly name: string;
  readonly description?: string;
  readonly kind: EnterpriseExpertKind;
  /** Bare division code (`design`) or catalog category code (`expert-design`). */
  readonly divisionCode: string;
  /** Harness engine for local-execution experts; ignored for conversation experts. */
  readonly runtimeEngine?: string;
  /**
   * The expert slug is deliberately not part of this command: the service
   * generates it (name-derived token plus a high-entropy suffix, retried on
   * a server-side uniqueness conflict) so operators never choose or collide
   * on the catalog identity the expert is served under.
   */
  /** IAM role codes allowed to use the expert; empty/omitted allows every tenant role. */
  readonly allowedRoleCodes?: readonly string[];
}

/** The created expert as the creation flow hands it back to the page. */
export interface EnterpriseCreatedExpert {
  readonly agentId: string;
  readonly slug: string;
  readonly name: string;
  readonly kind: EnterpriseExpertKind;
  /** Bare division code the expert joined. */
  readonly divisionCode: string;
  readonly version: string;
}

export type EnterpriseExpertEditorStatus = 'draft' | 'active' | 'disabled' | 'archived' | 'deleted';
export type EnterpriseExpertExecutionRoute = 'in_process' | 'cloud' | 'host';

/** Console projection of the advanced policy stored on the managed agent manifest. */
export interface EnterpriseExpertAdvancedConfig {
  readonly webSearch: boolean;
  readonly vectorMemory: boolean;
  readonly longTermMemory: boolean;
  readonly showSuggestedPrompts: boolean;
  readonly maxTokens: number;
}

/**
 * Editable configuration of one conversation expert, projected from the
 * managed-agent record and its composition slots. The expert editor reads and
 * writes exactly this shape; untouched profile/manifest fields stay with the
 * owning module.
 */
export interface EnterpriseExpertEditorConfig {
  readonly name: string;
  readonly description: string;
  readonly avatar: string;
  readonly divisionCode: string;
  readonly model: string;
  readonly systemPrompt: string;
  readonly temperature: number;
  readonly memoryEnabled: boolean;
  readonly memorySpaceId: string;
  readonly knowledgeBaseIds: readonly string[];
  readonly knowledgeTopK: number | null;
  readonly knowledgeMinScore: number | null;
  readonly toolIds: readonly string[];
  readonly skillIds: readonly string[];
  readonly mcpServerKeys: readonly string[];
  readonly voiceIds: readonly string[];
  readonly welcomeMessage: string;
  readonly suggestedPrompts: readonly string[];
  readonly debugMode: boolean;
  readonly jsonMode: boolean;
  readonly executionRoute: EnterpriseExpertExecutionRoute;
  readonly allowedRoleCodes: readonly string[];
  readonly advanced: EnterpriseExpertAdvancedConfig;
}

/** Complete read projection of one editable conversation expert. */
export interface EnterpriseExpertEditorRecord {
  readonly agentId: string;
  readonly slug: string;
  readonly kind: EnterpriseExpertKind;
  readonly status: EnterpriseExpertEditorStatus;
  readonly version: string;
  readonly categoryCode: string;
  readonly divisionCode: string;
  readonly config: EnterpriseExpertEditorConfig;
  /** Archive distribution of a local-execution expert, absent for hosted experts. */
  readonly localPackage?: EnterpriseExpertLocalPackage | null;
}

export interface EnterpriseExpertEditorUpdateCommand {
  readonly config: EnterpriseExpertEditorConfig;
  readonly expectedVersion: string;
}

export interface EnterpriseExpertPreviewResult {
  readonly sessionId: string;
  readonly text: string;
}

/** Structural catalog option the expert editor pickers consume. */
export interface EnterpriseExpertEditorCatalogOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

/**
 * Optional catalog ports injected by the composition root. A host that cannot
 * serve a catalog omits it and the editor hides that picker instead of
 * rendering a dead control.
 */
export interface EnterpriseExpertEditorCatalogs {
  readonly listModels?: (signal?: AbortSignal) => Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
  readonly listKnowledgeBases?: (signal?: AbortSignal) => Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
  readonly listSkills?: (signal?: AbortSignal) => Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
  readonly listMcpServers?: (signal?: AbortSignal) => Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
  readonly listMemorySpaces?: (signal?: AbortSignal) => Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
}

/** Drive registration of one local-execution expert package (zip archive). */
export interface EnterpriseExpertLocalPackage {
  readonly kind: 'archive';
  readonly format: 'zip';
  readonly archiveRef?: string;
  readonly driveUri: string;
  readonly fileName: string;
  readonly sizeBytes: string;
  readonly checksum: string | null;
  readonly version?: string;
  readonly entrypoint?: string;
  readonly installMode?: 'extract';
  /** Parsed package manifest and instructions; present on a fresh upload. */
  readonly parsed?: EnterpriseExpertPackageParseResult;
}

/** One local Harness engine a local-execution expert archive can install under. */
export interface EnterpriseExpertLocalEngine {
  readonly id: string;
  /** Product label; rendered as-is in every locale. */
  readonly label: string;
  readonly implementationKind: 'process-adapter' | 'protocol-adapter';
  readonly archiveRef: string;
  readonly entrypoint: string;
}

/**
 * Local harness engines, mirroring the owning sdkwork-agents runtime catalog
 * (the same catalog the managed-agent creation flow binds). The manifest
 * runtime and archive descriptor are derived from the chosen engine, so the
 * catalog lives beside the service that writes them.
 */
export const ENTERPRISE_EXPERT_LOCAL_ENGINES: readonly EnterpriseExpertLocalEngine[] = [
  { id: 'openclaw', label: 'OpenClaw', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.openclaw', entrypoint: 'openclaw/manifest.json' },
  { id: 'workbuddy', label: 'WorkBuddy', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.workbuddy', entrypoint: 'workbuddy/manifest.json' },
  { id: 'codex', label: 'Codex CLI', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.codex-cli', entrypoint: 'codex/manifest.json' },
  { id: 'claude-code', label: 'Claude Code', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.claude-code', entrypoint: 'claude-code/manifest.json' },
  { id: 'gemini-cli', label: 'Gemini CLI', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.gemini-cli', entrypoint: 'gemini-cli/manifest.json' },
  { id: 'opencode', label: 'OpenCode', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.opencode', entrypoint: 'opencode/manifest.json' },
  { id: 'hermes', label: 'Hermes', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.hermes-agent', entrypoint: 'hermes-agent/manifest.json' },
  { id: 'deepseek-harness', label: 'DeepSeek Harness', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.deepseek-harness', entrypoint: 'deepseek-harness/manifest.json' },
];

export const ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID = 'openclaw';

/** Largest local-execution archive the platform accepts (512 MiB). */
export const ENTERPRISE_EXPERT_ARCHIVE_MAX_BYTES = 512 * 1024 * 1024;

/** True when the file is a non-empty zip within the size limit. */
export function isEnterpriseExpertArchiveFile(file: Pick<File, 'name' | 'size'>): boolean {
  return /\.zip$/iu.test(file.name) && file.size > 0 && file.size <= ENTERPRISE_EXPERT_ARCHIVE_MAX_BYTES;
}

/** Console projection of one localized expert persona body. */
export interface EnterpriseExpertPersona {
  readonly expertSlug: string;
  readonly agentId: string;
  readonly locale: EnterpriseAdminExpertsLocale;
  readonly persona: string;
  readonly contentSha256: string;
}

export type EnterpriseAdminExpertsLocale = 'zh-CN' | 'en-US';

export interface EnterpriseAdminExpertsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly divisionCode?: string;
  readonly signal?: AbortSignal;
}

/** Server-side filter scope for the tenant-wide expert summary. */
export interface EnterpriseAdminExpertsSummaryQuery {
  readonly keyword?: string;
  readonly divisionCode?: string;
  readonly signal?: AbortSignal;
}

/** Counts of every expert matching the filters, independent of pagination. */
export interface EnterpriseExpertSummary {
  readonly total: number;
  readonly featured: number;
}

export interface EnterpriseAdminExpertsPage {
  readonly items: readonly EnterpriseExpert[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Console projection of one public-market expert (`agents.experts.public.list`). */
export interface EnterprisePublicMarketExpert extends EnterpriseExpert {
  readonly sourceScope: 'tenant';
}

/** Console projection of one public-market expert category (`agentCategories.public.list`). */
export interface EnterprisePublicMarketCategory {
  readonly id: string;
  readonly categoryCode: string;
  readonly name: string;
  readonly description: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly status: EnterpriseExpertDivisionStatus;
  readonly version: string;
  readonly sourceScope: 'tenant';
}

/** Console projection of one public-market expert shelf (`agents.featuredShelves.public.list`). */
export interface EnterprisePublicMarketShelf extends EnterpriseExpertShelf {
  readonly sourceScope: 'tenant';
}

/** Console projection of one organization expert publication link. */
export interface EnterprisePublicMarketExpertPublication {
  readonly sourceSlug: string;
  readonly sourceAgentId: string;
  readonly publicSlug: string;
  readonly publicAgentId: string;
}

/** Server-side paging/search query for the public-market import pickers. */
export interface EnterprisePublicMarketQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly signal?: AbortSignal;
}

export interface EnterprisePublicMarketExpertsPage {
  readonly items: readonly EnterprisePublicMarketExpert[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface EnterprisePublicMarketCategoriesPage {
  readonly items: readonly EnterprisePublicMarketCategory[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface EnterprisePublicMarketShelvesPage {
  readonly items: readonly EnterprisePublicMarketShelf[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Inclusive turn-usage window (`from`/`to` ISO timestamps) for expert call statistics. */
export interface EnterpriseExpertUsageWindow {
  readonly from: string;
  readonly to: string;
}

/**
 * One expert's turn-usage totals inside the window, projected from the
 * application-grouped `agents.usage.summary` groups. These are turn counts
 * recorded by the Agents backend, never the catalog's editorial
 * `usageCount` figure and never summon telemetry (which the backend does
 * not collect).
 */
export interface EnterpriseExpertUsageRow {
  readonly agentId: string;
  readonly turns: number;
  readonly sessions: number;
}

/** Expert-scoped turn-usage totals: only groups whose application is a catalog expert agent contribute. */
export interface EnterpriseExpertUsageSummary {
  readonly totalTurns: number;
  readonly totalSessions: number;
  readonly rows: readonly EnterpriseExpertUsageRow[];
}

/** One department-grouped turn-usage row; `unattributed` rows carry no department snapshot. */
export interface EnterpriseExpertDepartmentUsageRow {
  readonly departmentKey: string;
  readonly turns: number;
  readonly sessions: number;
}

/** Bounded audited CSV export of one expert's turn-usage records. */
export interface EnterpriseExpertUsageExport {
  readonly csv: string;
  readonly rowCount: number;
  readonly truncated: boolean;
}

/**
 * Structural slice of the generated agents backend client consumed by this package.
 *
 * The composition root supplies the generated `SdkworkBackendClient.ai.agents`
 * namespace. Every method is a `Pick` of the real generated client, so this
 * package cannot drift from the owning module's contract without failing
 * typechecking at the composition boundary.
 */
export interface EnterpriseAdminExpertsApis {
  readonly experts: Pick<SdkworkBackendClient['ai']['agents']['experts'], 'list' | 'retrieve'> & {
    readonly divisions: Pick<
      SdkworkBackendClient['ai']['agents']['experts']['divisions'],
      'list'
    >;
    readonly summary: Pick<SdkworkBackendClient['ai']['agents']['experts']['summary'], 'retrieve'>;
    readonly public: Pick<
      SdkworkBackendClient['ai']['agents']['experts']['public'],
      'list' | 'import' | 'publish' | 'unpublish'
    > & {
      readonly publications: Pick<
        SdkworkBackendClient['ai']['agents']['experts']['public']['publications'],
        'list'
      >;
    };
  };
  /**
   * Managed agent categories behind division administration. Expert
   * divisions are the `expert-*` rows of this tenant-scoped taxonomy, so
   * creates/edits/deletes ride the same generated upsert/delete operations
   * the Agents page uses, narrowed to `expert-*` codes by this service.
   */
  readonly agentCategories: Pick<
    SdkworkBackendClient['ai']['agentCategories'],
    'list' | 'update' | 'delete'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['ai']['agentCategories']['public'],
      'list' | 'import'
    >;
    readonly templates: Pick<
      SdkworkBackendClient['ai']['agentCategories']['templates'],
      'retrieve' | 'apply'
    >;
  };
  /** Backend-maintained industry expert-data template catalog and idempotent import. */
  readonly expertDataTemplates: Pick<
    SdkworkBackendClient['ai']['expertDataTemplates'],
    'retrieve' | 'apply'
  >;
  readonly expertTeams: Pick<
    SdkworkBackendClient['ai']['agents']['expertTeams'],
    'list' | 'create' | 'retrieve' | 'update' | 'delete'
  >;
  readonly expertTeamRoles: Pick<SdkworkBackendClient['ai']['agents']['expertTeamRoles'], 'update'>;
  readonly expertPersonas: Pick<SdkworkBackendClient['ai']['agents']['expertPersonas'], 'list'>;
  readonly expertCollections: Pick<SdkworkBackendClient['ai']['agents']['expertCollections'], 'list'>;
  readonly featuredShelves: Pick<
    SdkworkBackendClient['ai']['agents']['featuredShelves'],
    'list' | 'update' | 'delete'
  > & {
    readonly public: Pick<
      SdkworkBackendClient['ai']['agents']['featuredShelves']['public'],
      'list' | 'import'
    >;
  };
  /**
   * Managed-agent create/update/status surface behind the shared creation
   * flow and the conversation-expert settings page. One tenant expert is one
   * managed agent; editor reads, writes, slot sync and preview all bind the
   * same generated namespace the Agents page uses, never a second transport.
   */
  readonly managedAgents: Pick<SdkworkBackendClient['ai']['agents'], 'create' | 'retrieve' | 'update'> & {
    readonly status: Pick<SdkworkBackendClient['ai']['agents']['status'], 'create'>;
    readonly sessions?: Pick<SdkworkBackendClient['ai']['agents']['sessions'], 'create'>;
    readonly turns?: Pick<SdkworkBackendClient['ai']['agents']['turns'], 'stream'>;
    readonly tools?: Pick<SdkworkBackendClient['ai']['agents']['tools'], 'list'>;
    readonly compositionSlots?: Pick<
      SdkworkBackendClient['ai']['agents']['compositionSlots'],
      'list' | 'create' | 'update' | 'delete'
    >;
  };
  /**
   * Agent catalog role-visibility policy (`agents.visibilityPolicy`): the
   * same tenant switch that governs managed-agent grants and, through the
   * app-api catalog, which experts each role can summon.
   */
  readonly visibilityPolicy: Pick<SdkworkBackendClient['ai']['agents']['visibilityPolicy'], 'retrieve' | 'update'>;
  /**
   * Turn-level usage surface behind the expert call statistics. The summary
   * groups by application (the managed-agent definition id, which for a
   * catalog expert is its `agentId`); the service joins those groups back
   * to the catalog rows instead of presenting tenant-wide agent usage as
   * expert statistics.
   */
  readonly usage: Pick<SdkworkBackendClient['ai']['agents']['usage'], 'summary' | 'exports'>;
}

/**
 * Expert catalog service.
 *
 * The seeded catalog experts/personas/collections stay read-only, but
 * expert divisions are administered like the tenant's own agent categories:
 * a division is an `expert-*` category row, platform divisions live at
 * organization `0`, and the caller's own row wins over the seeded row.
 * Tenant-owned
 * expert teams are managed through the owning module's backend-admin team
 * operations (create/retrieve/update/delete plus the roles update), and a
 * tenant expert created from this page is an ordinary managed agent stamped
 * with the expert-catalog identity (`EXPERTS_CATALOG_SPEC.md` section 3
 * rule 6), created and activated through the managed-agent operations.
 *
 * `listPersonas` is the catalog locale sync read: it returns every persona body
 * for one locale and is intentionally not used by the page (the payload is the
 * whole catalog). The page consumes the paginated expert list, the small
 * division/team/collection catalogs, and one expert detail read per opened
 * drawer.
 */
export interface EnterpriseAdminExpertsService {
  listExperts(query: EnterpriseAdminExpertsListQuery): Promise<EnterpriseAdminExpertsPage>;
  /** Tenant-wide expert counts matching the same filters as {@link listExperts}. */
  retrieveExpertSummary(query: EnterpriseAdminExpertsSummaryQuery): Promise<EnterpriseExpertSummary>;
  retrieveExpert(
    slug: string,
    locale: EnterpriseAdminExpertsLocale,
    signal?: AbortSignal,
  ): Promise<EnterpriseExpertDetail>;
  listDivisions(signal?: AbortSignal): Promise<readonly EnterpriseExpertDivision[]>;
  /**
   * Merged division administration view: every visible catalog division
   * plus this tenant's non-active `expert-*` categories, with the tenant
   * row governing status/sort when both scopes carry the same code.
   */
  listDivisionCategories(signal?: AbortSignal): Promise<readonly EnterpriseExpertDivisionCategory[]>;
  /** Backend-maintained industry expert-category template catalog for the categories tab. */
  listCategoryTemplates(signal?: AbortSignal): Promise<IndustryCategoryTemplateCatalog>;
  /** Initializes one industry expert-category template into the resolved login scope (idempotent). */
  applyCategoryTemplate(templateCode: string, locale: string): Promise<IndustryCategoryTemplateApplyResult>;
  /** Backend-maintained industry expert-data template catalog for the experts tab. */
  listDataTemplates(signal?: AbortSignal): Promise<IndustryDataTemplateCatalog>;
  /** Imports one industry expert-data template into the resolved login scope (idempotent). */
  applyDataTemplate(templateCode: string, locale: string): Promise<IndustryDataTemplateApplyResult>;
  /** Creates one tenant division through the `agentCategories.update` upsert (`expert-<code>`). */
  createDivisionCategory(command: EnterpriseExpertDivisionCreateCommand): Promise<EnterpriseExpertDivisionCategory>;
  /** Replaces one division through the category upsert (full round-trip; `name` is required). */
  updateDivisionCategory(
    code: string,
    command: EnterpriseExpertDivisionUpdateCommand,
  ): Promise<EnterpriseExpertDivisionCategory>;
  /**
   * Deletes one division. A tenant-owned division is soft-deleted through
   * `agentCategories.delete`; a platform-seeded division cannot be deleted
   * by a tenant, so deleting it writes this tenant's archived override,
   * which hides the division for this organization only.
   */
  deleteDivisionCategory(code: string): Promise<void>;
  /**
   * Moves one division among its visible siblings by swapping sort orders
   * through the category upsert (the owning move operation only renumbers
   * caller-org siblings, which cannot reorder seeded divisions).
   */
  moveDivisionCategory(code: string, direction: EnterpriseExpertDivisionMoveDirection): Promise<void>;
  listTeams(locale: EnterpriseAdminExpertsLocale, signal?: AbortSignal): Promise<readonly EnterpriseExpertTeam[]>;
  retrieveTeam(
    teamId: string,
    locale: EnterpriseAdminExpertsLocale,
    signal?: AbortSignal,
  ): Promise<EnterpriseExpertTeam>;
  createTeam(
    command: EnterpriseExpertTeamUpsertCommand,
    locale: EnterpriseAdminExpertsLocale,
  ): Promise<EnterpriseExpertTeam>;
  updateTeam(
    teamId: string,
    command: EnterpriseExpertTeamUpsertCommand,
    locale: EnterpriseAdminExpertsLocale,
  ): Promise<EnterpriseExpertTeam>;
  deleteTeam(teamId: string): Promise<void>;
  updateTeamRoles(
    teamId: string,
    allowedRoleCodes: readonly string[],
    locale: EnterpriseAdminExpertsLocale,
  ): Promise<EnterpriseExpertTeam>;
  listPersonas(locale: EnterpriseAdminExpertsLocale, signal?: AbortSignal): Promise<readonly EnterpriseExpertPersona[]>;
  listCollections(
    locale: EnterpriseAdminExpertsLocale,
    signal?: AbortSignal,
  ): Promise<readonly EnterpriseExpertCollection[]>;
  listFeaturedShelves(signal?: AbortSignal): Promise<readonly EnterpriseExpertShelf[]>;
  /**
   * Replaces the shelf named by `command.shelfCode`, or creates a new shelf
   * with a service-generated unique `collection-` code when `shelfCode` is
   * omitted.
   */
  upsertFeaturedShelf(command: EnterpriseExpertShelfUpsertCommand): Promise<EnterpriseExpertShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  /** Public-market expert rows (`agents.experts.public.list`) for the import picker. */
  listPublicMarketExperts(query: EnterprisePublicMarketQuery): Promise<EnterprisePublicMarketExpertsPage>;
  /** Clones one public-market expert (with persona and configuration) into the caller's organization. */
  importPublicMarketExpert(slug: string): Promise<EnterpriseExpert>;
  /** Public-market expert category rows (`agentCategories.public.list`). */
  listPublicMarketCategories(query: EnterprisePublicMarketQuery): Promise<EnterprisePublicMarketCategoriesPage>;
  /** Clones one public-market expert category (with its public ancestor chain) into the caller's organization. */
  importPublicMarketCategory(categoryCode: string): Promise<EnterprisePublicMarketCategory>;
  /** Public-market featured shelves (`agents.featuredShelves.public.list`). */
  listPublicMarketFeaturedShelves(query: EnterprisePublicMarketQuery): Promise<EnterprisePublicMarketShelvesPage>;
  /** Clones one public-market featured shelf into the caller's organization. */
  importPublicMarketFeaturedShelf(shelfCode: string): Promise<EnterpriseExpertShelf>;
  /** Organization-owned experts currently linked to active public-market clones. */
  listPublicMarketExpertPublications(signal?: AbortSignal): Promise<readonly EnterprisePublicMarketExpertPublication[]>;
  /** Publishes one organization-owned active expert into the tenant-global public market. */
  publishPublicMarketExpert(slug: string): Promise<void>;
  /** Unpublishes the tenant-global public clone of one organization-owned expert. */
  unpublishPublicMarketExpert(slug: string): Promise<void>;
  /**
   * Creates one tenant expert through the managed-agent create operation,
   * stamps the expert-catalog identity and division on its manifest, and
   * activates it so it joins the expert list under that division.
   */
  createExpert(command: EnterpriseExpertCreateCommand): Promise<EnterpriseCreatedExpert>;
  /** Persists a Drive avatar locator on the created expert (read-modify-write). */
  updateExpertAvatar(agentId: string, avatarUri: string): Promise<void>;
  /** Reads one conversation expert's editable managed-agent configuration. */
  retrieveExpertEditor(agentId: string, signal?: AbortSignal): Promise<EnterpriseExpertEditorRecord>;
  /** Persists one conversation expert's edited configuration and composition slots. */
  updateExpertEditor(
    agentId: string,
    command: EnterpriseExpertEditorUpdateCommand,
  ): Promise<EnterpriseExpertEditorRecord>;
  /** Activates one conversation expert after its configuration was saved. */
  publishExpertEditor(agentId: string, expectedVersion: string): Promise<EnterpriseExpertEditorRecord>;
  /** Runs one real preview turn through the owning agents runtime. */
  previewExpert(
    agentId: string,
    content: string,
    sessionId?: string,
    signal?: AbortSignal,
  ): Promise<EnterpriseExpertPreviewResult>;
  /** Media-tool directory entries the expert editor's tool picker can attach. */
  listMediaTools(signal?: AbortSignal): Promise<readonly EnterpriseExpertEditorCatalogOption[]>;
  /**
   * Reads the visible-role grants of one tenant-created expert through the
   * managed-agent record. Seeded catalog experts have no managed record, so
   * the read fails with the typed error the drawer renders honestly.
   */
  retrieveExpertRoleVisibility(agentId: string): Promise<readonly string[]>;
  /** Replaces the visible-role grants of one tenant-created expert (empty = all roles). */
  updateExpertRoleVisibility(agentId: string, allowedRoleCodes: readonly string[]): Promise<void>;
  /** Agent catalog role-visibility policy (shared with the Agents surface). */
  retrieveVisibilityPolicy(signal?: AbortSignal): Promise<EnterpriseExpertVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<EnterpriseExpertVisibilityPolicy>;
  /** Uploads the zip archive of a local-execution expert to Drive. */
  uploadExpertPackage(
    agentId: string,
    file: File,
    onProgress?: (ratio: number) => void,
  ): Promise<EnterpriseExpertLocalPackage>;
  /** Registers an uploaded archive on the expert's manifest distribution. */
  attachExpertPackage(agentId: string, localPackage: EnterpriseExpertLocalPackage): Promise<void>;
  /**
   * Turn-usage totals grouped by application, restricted to the supplied
   * catalog expert agent ids. Applications that are not catalog experts
   * never contribute, so the totals are expert call turns only.
   */
  retrieveExpertUsage(
    window: EnterpriseExpertUsageWindow,
    expertAgentIds: readonly string[],
    signal?: AbortSignal,
  ): Promise<EnterpriseExpertUsageSummary>;
  /** Department-grouped turn usage for one expert application inside the window. */
  retrieveExpertDepartmentUsage(
    agentId: string,
    window: EnterpriseExpertUsageWindow,
    signal?: AbortSignal,
  ): Promise<readonly EnterpriseExpertDepartmentUsageRow[]>;
  /** Bounded audited CSV export of one expert application's turn records in the window. */
  exportExpertUsage(
    agentId: string,
    window: EnterpriseExpertUsageWindow,
  ): Promise<EnterpriseExpertUsageExport>;
}

export type EnterpriseAdminExpertsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'CATALOG_UNAVAILABLE'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminExpertsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_EXPERTS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminExpertsValidationError';
  }
}

export class EnterpriseAdminExpertsServiceError extends Error {
  readonly code: EnterpriseAdminExpertsServiceErrorCode;

  constructor(code: EnterpriseAdminExpertsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminExpertsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert catalog response is missing the required field: ${field}.`);
  }
  return value;
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * Reads a required free-text field.
 *
 * Unlike `requiredText` an empty value is legitimate here and stays empty: the
 * console must render exactly the persona the owning module serves and must
 * never substitute copy of its own.
 */
function requiredFreeText(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new EnterpriseAdminExpertsValidationError(`The expert catalog response is missing the required text field: ${field}.`);
  }
  return value;
}

function optionalNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalNonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert catalog field is not a non-negative integer: ${field}.`);
  }
  return value;
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function localeValue(value: unknown): EnterpriseAdminExpertsLocale {
  if (value === 'zh-CN' || value === 'en-US') return value;
  throw new EnterpriseAdminExpertsValidationError('The expert catalog locale is not supported.');
}

/** Reads the persona locale list; an unsupported entry is a contract drift, not a gap to guess. */
function localeList(value: unknown): readonly EnterpriseAdminExpertsLocale[] {
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert persona locale list is not an array.');
  }
  return value.map((entry) => localeValue(entry));
}

function coordinatorModeValue(value: unknown): 'template' | 'custom' {
  if (value === 'template' || value === 'custom') return value;
  throw new EnterpriseAdminExpertsValidationError('The expert team coordinator mode is not supported.');
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(reason: unknown): EnterpriseAdminExpertsValidationError | EnterpriseAdminExpertsServiceError {
  if (reason instanceof EnterpriseAdminExpertsValidationError || reason instanceof EnterpriseAdminExpertsServiceError) {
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
    return new EnterpriseAdminExpertsServiceError(
      'AUTH_REQUIRED',
      'The current session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (
    sdkCode === 40304
    || sdkCode === 'ORGANIZATION_ACCESS_DENIED'
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
  ) {
    return new EnterpriseAdminExpertsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'This expert operation requires an organization login.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminExpertsServiceError(
      'PERMISSION_DENIED',
      'This account does not have permission to read the expert catalog.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminExpertsServiceError(
      'NOT_FOUND',
      'The expert does not exist or has been removed.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminExpertsServiceError(
      'VALIDATION_FAILED',
      'The expert catalog request is invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminExpertsServiceError(
      'CONFLICT',
      'The expert catalog was updated by another operation. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminExpertsServiceError(
      'NETWORK_FAILED',
      'The Agents service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT') {
    return new EnterpriseAdminExpertsServiceError(
      'TIMEOUT',
      'The Agents service timed out. Retry later.',
      reason,
    );
  }
  return new EnterpriseAdminExpertsServiceError(
    'SERVER_FAILED',
    'The Agents service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestExperts<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

/**
 * Runs one catalog *list* operation.
 *
 * A 404 from a list endpoint cannot mean "the expert is gone": the owning list
 * handlers answer an empty catalog with `200` and an empty `items` list. A 404
 * therefore means the backend-admin route is not published by the deployment
 * (the production cloud gateway answers `404 / 40401 "route is not registered in
 * the gateway route manifest"` when the module's expert routes are not in its
 * route manifest). Reporting that as `NOT_FOUND` would tell the operator an
 * expert was removed when the deployment is simply missing the route, so list
 * operations surface a distinct, actionable code instead.
 */
async function requestCatalog<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    if (reason instanceof EnterpriseAdminExpertsServiceError || reason instanceof EnterpriseAdminExpertsValidationError) {
      throw reason;
    }
    const sdkCode = errorProperty(reason, 'code');
    const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
    if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
      throw new EnterpriseAdminExpertsServiceError(
        'CATALOG_UNAVAILABLE',
        'The expert catalog backend route is not available in this deployment. Verify the sdkwork-agents backend-admin routes are deployed.',
        reason,
      );
    }
    throw toServiceError(reason);
  }
}

export function parseEnterpriseExpert(value: unknown): EnterpriseExpert {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert catalog record is not an object.');
  }
  return {
    slug: requiredText(value.slug, 'slug'),
    agentId: requiredText(value.agentId, 'agentId'),
    name: requiredText(value.name, 'name'),
    nameEn: textValue(value.nameEn),
    description: textValue(value.description),
    descriptionEn: textValue(value.descriptionEn),
    emoji: textValue(value.emoji),
    divisionCode: requiredText(value.divisionCode, 'divisionCode'),
    tags: stringList(value.tags),
    usageCount: optionalNonNegativeInteger(value.usageCount, 'usageCount'),
    badgeCode: nullableText(value.badgeCode),
    sortOrder: optionalNonNegativeInteger(value.sortOrder, 'sortOrder'),
    publishedAt: nullableText(value.publishedAt),
  };
}

export function parseEnterpriseExpertDetail(value: unknown): EnterpriseExpertDetail {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert detail record is not an object.');
  }
  return {
    ...parseEnterpriseExpert(value),
    persona: requiredFreeText(value.persona, 'persona'),
    personaLocale: localeValue(value.personaLocale),
    personaLocales: localeList(value.personaLocales),
    contentSha256: requiredText(value.contentSha256, 'contentSha256'),
  };
}

export function parseEnterpriseExpertDivision(value: unknown): EnterpriseExpertDivision {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert division record is not an object.');
  }
  return {
    code: requiredText(value.code, 'code'),
    name: requiredText(value.name, 'name'),
    nameEn: textValue(value.nameEn),
    sortOrder: optionalNumber(value.sortOrder, 0),
    expertCount: optionalNumber(value.expertCount, 0),
  };
}

function divisionStatusValue(value: unknown): EnterpriseExpertDivisionStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived') {
    return value;
  }
  throw new EnterpriseAdminExpertsValidationError('The expert division lifecycle status is not supported.');
}

function stringRecordValue(value: unknown): Readonly<Record<string, string>> {
  if (!isObject(value)) return {};
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') record[key] = entry;
  }
  return record;
}

/** Caller-organization `expert-*` category row behind one tenant division. */
interface TenantDivisionCategoryRow {
  readonly id: string;
  readonly categoryCode: string;
  readonly name: string;
  readonly description: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  readonly attributes: Readonly<Record<string, string>>;
  readonly status: EnterpriseExpertDivisionStatus;
  readonly version: string;
}

function parseTenantDivisionCategoryRow(value: unknown): TenantDivisionCategoryRow {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert division category record is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    categoryCode: requiredText(value.categoryCode, 'categoryCode'),
    name: requiredText(value.name, 'name'),
    description: textValue(value.description),
    parentId: typeof value.parentId === 'string' && value.parentId.trim().length > 0 ? value.parentId : null,
    sortOrder: optionalNumber(value.sortOrder, 0),
    iconRef: nullableText(value.iconRef),
    tags: stringList(value.tags),
    attributes: stringRecordValue(value.attributes),
    status: divisionStatusValue(value.lifecycleStatus),
    version: requiredText(value.version, 'version'),
  };
}

function bareCodeOf(categoryCode: string): string {
  return categoryCode.startsWith('expert-') ? categoryCode.slice('expert-'.length) : categoryCode;
}

function projectTenantDivisionRow(
  row: TenantDivisionCategoryRow,
  division: EnterpriseExpertDivision | null,
): EnterpriseExpertDivisionCategory {
  return {
    code: bareCodeOf(row.categoryCode),
    categoryCode: row.categoryCode,
    name: division?.name ?? row.name,
    nameEn: division?.nameEn ?? row.name,
    description: row.description,
    parentId: row.parentId,
    sortOrder: division?.sortOrder ?? row.sortOrder,
    iconRef: row.iconRef,
    tags: row.tags,
    attributes: row.attributes,
    status: row.status,
    source: 'tenant',
    expertCount: division?.expertCount ?? null,
    version: row.version,
  };
}

function projectPlatformDivisionRow(division: EnterpriseExpertDivision): EnterpriseExpertDivisionCategory {
  return {
    code: bareCodeOf(division.code),
    categoryCode: `expert-${bareCodeOf(division.code)}`,
    name: division.name,
    nameEn: division.nameEn,
    description: '',
    parentId: null,
    sortOrder: division.sortOrder,
    iconRef: null,
    tags: [],
    attributes: {},
    status: 'active',
    source: 'platform',
    expertCount: division.expertCount,
    version: null,
  };
}

function mergeDivisionCategories(
  divisions: readonly EnterpriseExpertDivision[],
  tenantRows: readonly TenantDivisionCategoryRow[],
): readonly EnterpriseExpertDivisionCategory[] {
  const tenantByBare = new Map<string, TenantDivisionCategoryRow>();
  for (const row of tenantRows) tenantByBare.set(bareCodeOf(row.categoryCode), row);
  const merged: EnterpriseExpertDivisionCategory[] = [];
  const seen = new Set<string>();
  for (const division of divisions) {
    const bare = bareCodeOf(division.code);
    seen.add(bare);
    const tenant = tenantByBare.get(bare);
    merged.push(tenant === undefined ? projectPlatformDivisionRow(division) : projectTenantDivisionRow(tenant, division));
  }
  for (const row of tenantRows) {
    const bare = bareCodeOf(row.categoryCode);
    if (!seen.has(bare)) merged.push(projectTenantDivisionRow(row, null));
  }
  return merged.sort((left, right) => left.sortOrder - right.sortOrder || left.code.localeCompare(right.code));
}

const DIVISION_STATUSES: readonly EnterpriseExpertDivisionStatus[] = ['draft', 'active', 'disabled', 'archived'];

function divisionUpsertBody(command: {
  readonly name: string;
  readonly description?: string | undefined;
  readonly parentId?: string | null | undefined;
  readonly sortOrder?: number | undefined;
  readonly iconRef?: string | null | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly attributes?: Readonly<Record<string, string>> | undefined;
  readonly status?: EnterpriseExpertDivisionStatus | undefined;
  readonly expectedVersion?: string | null | undefined;
}): AgentCategoryUpsertRequest {
  const body: AgentCategoryUpsertRequest = { name: commandText(command.name, 'name') };
  const description = optionalCommandText(command.description);
  if (description !== undefined) body.description = description;
  if (command.parentId !== undefined) body.parentId = command.parentId;
  const sortOrder = command.sortOrder ?? 0;
  if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) {
    throw new EnterpriseAdminExpertsValidationError('The expert division sort order must be a non-negative whole number.');
  }
  body.sortOrder = sortOrder;
  const iconRef = optionalCommandText(command.iconRef ?? undefined);
  if (iconRef !== undefined) body.iconRef = iconRef;
  const tags = stringListCommand(command.tags);
  if (tags !== undefined) body.tags = [...tags];
  if (command.attributes !== undefined) {
    const attributes: Record<string, string> = {};
    for (const [key, entry] of Object.entries(command.attributes)) {
      const attributeName = key.trim();
      if (attributeName.length === 0 || typeof entry !== 'string') {
        throw new EnterpriseAdminExpertsValidationError('Expert division attributes require a non-empty name and a text value.');
      }
      attributes[attributeName] = entry;
    }
    body.attributes = attributes;
  }
  if (command.status !== undefined) {
    if (!DIVISION_STATUSES.includes(command.status)) {
      throw new EnterpriseAdminExpertsValidationError('The expert division status is not supported.');
    }
    body.status = command.status;
  }
  const expectedVersion = optionalCommandText(command.expectedVersion ?? undefined);
  if (expectedVersion !== undefined) body.expectedVersion = expectedVersion;
  return body;
}

function divisionCategoryUpsertFromRow(
  row: EnterpriseExpertDivisionCategory,
  overrides: Partial<EnterpriseExpertDivisionUpdateCommand> = {},
): AgentCategoryUpsertRequest {
  return divisionUpsertBody({
    name: row.name,
    description: row.description,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    iconRef: row.iconRef ?? undefined,
    tags: row.tags,
    attributes: row.attributes,
    status: row.status,
    expectedVersion: row.version,
    ...overrides,
  });
}

function parseEnterpriseExpertTeamMember(value: unknown): EnterpriseExpertTeamMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert team member record is not an object.');
  }
  return {
    expertSlug: requiredText(value.expertSlug, 'expertSlug'),
    expertAgentId: requiredText(value.expertAgentId, 'expertAgentId'),
    duty: textValue(value.duty),
    instructions: textValue(value.instructions),
  };
}

export function parseEnterpriseExpertTeam(value: unknown): EnterpriseExpertTeam {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert team record is not an object.');
  }
  return {
    teamId: requiredText(value.teamId, 'teamId'),
    divisionCode: typeof value.divisionCode === 'string' && value.divisionCode.trim().length > 0 ? value.divisionCode : null,
    avatarUri: typeof value.avatarUri === 'string' && value.avatarUri.trim().length > 0 ? value.avatarUri : null,
    name: requiredText(value.name, 'name'),
    description: textValue(value.description),
    tags: stringList(value.tags),
    goal: textValue(value.goal),
    constraints: textValue(value.constraints),
    deliveryRequirements: textValue(value.deliveryRequirements),
    examples: stringList(value.examples),
    coordinatorMode: coordinatorModeValue(value.coordinatorMode),
    coordinatorTemplateId: textValue(value.coordinatorTemplateId),
    coordinatorPrompt: textValue(value.coordinatorPrompt),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    locale: localeValue(value.locale),
    members: Array.isArray(value.members) ? value.members.map(parseEnterpriseExpertTeamMember) : [],
  };
}

export function parseEnterpriseExpertPersona(value: unknown): EnterpriseExpertPersona {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert persona record is not an object.');
  }
  return {
    expertSlug: requiredText(value.expertSlug, 'expertSlug'),
    agentId: requiredText(value.agentId, 'agentId'),
    locale: localeValue(value.locale),
    persona: textValue(value.persona),
    contentSha256: requiredText(value.contentSha256, 'contentSha256'),
  };
}

function parseEnterpriseExpertCollectionMember(value: unknown): EnterpriseExpertCollectionMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert collection member record is not an object.');
  }
  return {
    expertSlug: requiredText(value.expertSlug, 'expertSlug'),
    expertAgentId: requiredText(value.expertAgentId, 'expertAgentId'),
    label: requiredText(value.label, 'label'),
    labelEn: textValue(value.labelEn),
  };
}

export function parseEnterpriseExpertCollection(value: unknown): EnterpriseExpertCollection {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert collection record is not an object.');
  }
  return {
    collectionCode: requiredText(value.collectionCode, 'collectionCode'),
    name: requiredText(value.name, 'name'),
    nameEn: textValue(value.nameEn),
    description: textValue(value.description),
    descriptionEn: textValue(value.descriptionEn),
    coverKey: textValue(value.coverKey),
    sortOrder: optionalNumber(value.sortOrder, 0),
    experts: Array.isArray(value.experts) ? value.experts.map(parseEnterpriseExpertCollectionMember) : [],
  };
}

/** Console projection of the agent catalog role-visibility policy (`agents.visibilityPolicy`). */
export interface EnterpriseExpertVisibilityPolicy {
  readonly roleRestrictionEnabled: boolean;
  readonly version: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

export function parseEnterpriseExpertVisibilityPolicy(value: unknown): EnterpriseExpertVisibilityPolicy {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The agent visibility policy response is not an object.');
  }
  if (typeof value.roleRestrictionEnabled !== 'boolean') {
    throw new EnterpriseAdminExpertsValidationError('The agent visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: value.roleRestrictionEnabled,
    version: requiredText(value.version, 'version'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    updatedBy: requiredText(value.updatedBy, 'updatedBy'),
  };
}

export function parseEnterpriseExpertShelf(value: unknown): EnterpriseExpertShelf {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert shelf record is not an object.');
  }
  const kind = value.kind;
  if (kind !== 'item' && kind !== 'collection') {
    throw new EnterpriseAdminExpertsValidationError('The expert shelf kind is not supported.');
  }
  return {
    shelfCode: requiredText(value.shelfCode, 'shelfCode'),
    scope: requiredText(value.scope, 'scope'),
    kind,
    title: requiredText(value.title, 'title'),
    description: textValue(value.description),
    artworkUrl: nullableText(value.artworkUrl),
    sortOrder: optionalNumber(value.sortOrder, 0),
    visibility: textValue(value.visibility),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    version: textValue(value.version),
    items: Array.isArray(value.items) ? value.items.map(parseEnterpriseExpertShelfMember) : [],
  };
}

function parseEnterpriseExpertShelfMember(value: unknown): EnterpriseExpertShelfMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert shelf member record is not an object.');
  }
  return {
    itemKey: requiredText(value.itemKey, 'itemKey'),
    sortOrder: optionalNumber(value.sortOrder, 0),
    installWithCollection: value.installWithCollection === true,
    displayName: nullableText(value.displayName),
    displayDescription: nullableText(value.displayDescription),
  };
}

/** Parses one public-market expert and tags its tenant-global tier. */
export function parseEnterprisePublicMarketExpertPublication(
  value: unknown,
): EnterprisePublicMarketExpertPublication {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert publication record is not an object.');
  }
  return {
    sourceSlug: requiredText(value.sourceSlug, 'sourceSlug'),
    sourceAgentId: requiredText(value.sourceAgentId, 'sourceAgentId'),
    publicSlug: requiredText(value.publicSlug, 'publicSlug'),
    publicAgentId: requiredText(value.publicAgentId, 'publicAgentId'),
  };
}

export function parseEnterprisePublicMarketExpert(value: unknown): EnterprisePublicMarketExpert {
  return {
    ...parseEnterpriseExpert(value),
    sourceScope: 'tenant',
  };
}

/** Parses one public-market expert category and tags its tenant-global tier. */
export function parseEnterprisePublicMarketCategory(value: unknown): EnterprisePublicMarketCategory {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The public expert category record is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    categoryCode: requiredText(value.categoryCode, 'categoryCode'),
    name: requiredText(value.name, 'name'),
    description: textValue(value.description),
    parentId: typeof value.parentId === 'string' && value.parentId.trim().length > 0 ? value.parentId : null,
    sortOrder: optionalNumber(value.sortOrder, 0),
    status: divisionStatusValue(value.lifecycleStatus),
    version: requiredText(value.version, 'version'),
    sourceScope: 'tenant',
  };
}

/** Parses one public-market expert shelf and tags its tenant-global tier. */
export function parseEnterprisePublicMarketShelf(value: unknown): EnterprisePublicMarketShelf {
  return {
    ...parseEnterpriseExpertShelf(value),
    sourceScope: 'tenant',
  };
}

/**
 * Reads one backend int64 counter (decimal string or number) as a safe
 * non-negative integer. A value outside the safe range is a contract drift,
 * never a silently rounded figure.
 */
function usageCountValue(value: unknown, field: string): number {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^\d+$/u.test(value.trim())
      ? Number(value.trim())
      : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert usage field is not a non-negative integer: ${field}.`);
  }
  return parsed;
}

function parseUsageGroup(value: unknown): { key: string; turns: number; sessions: number } {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert usage group record is not an object.');
  }
  return {
    key: requiredText(value.key, 'key'),
    turns: usageCountValue(value.turnCount, 'turnCount'),
    sessions: usageCountValue(value.sessionCount, 'sessionCount'),
  };
}

function validatedUsageWindow(window: EnterpriseExpertUsageWindow): { from: string; to: string } {
  const from = commandText(window.from, 'from');
  const to = commandText(window.to, 'to');
  if (from > to) {
    throw new EnterpriseAdminExpertsValidationError('The expert usage window start must not be after its end.');
  }
  return { from, to };
}

/** The largest page the catalog list operations accept (`page_size` maximum). */
const CATALOG_PAGE_SIZE = 200;
/** Bounded catalog walk: the shipped catalog is far below this ceiling. */
const CATALOG_PAGE_LIMIT = 100;

interface CatalogPage<Item> {
  readonly items: readonly Item[];
  readonly pageInfo: {
    readonly totalItems?: string;
    readonly page?: number;
  };
}

/**
 * Reads one bounded page-walk over an offset-paginated catalog list.
 *
 * The walk is bounded so a backend that keeps reporting `hasMore` cannot make
 * the console page loop forever; exceeding the bound is a typed validation
 * failure rather than a silent partial list.
 */
async function readCatalogPages<Item>(
  label: string,
  readPage: (page: number, pageSize: number) => Promise<CatalogPage<Item>>,
): Promise<readonly Item[]> {
  const items: Item[] = [];
  for (let page = 1; page <= CATALOG_PAGE_LIMIT; page += 1) {
    const result = await readPage(page, CATALOG_PAGE_SIZE);
    items.push(...result.items);
    const total = Number(result.pageInfo.totalItems ?? result.items.length);
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new EnterpriseAdminExpertsValidationError(`The ${label} pagination total is invalid.`);
    }
    if (page >= Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE))) {
      return items;
    }
  }
  throw new EnterpriseAdminExpertsValidationError(`The ${label} response exceeds the supported page limit.`);
}

function requestOptions(signal?: AbortSignal): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

function pageNumbers(
  value: CatalogPage<unknown>,
  query: EnterpriseAdminExpertsListQuery,
): { total: number; page: number; pageSize: number } {
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminExpertsValidationError('The expert catalog pagination total is invalid.');
  }
  return {
    total,
    page: value.pageInfo.page ?? query.page,
    pageSize: query.pageSize,
  };
}

/** Parses one int64-string aggregate counter while keeping it a safe JS integer. */
function summaryCount(value: string, field: string): number {
  if (!/^\d+$/u.test(value)) {
    throw new EnterpriseAdminExpertsValidationError(`The expert summary ${field} count is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminExpertsValidationError(`The expert summary ${field} count exceeds the supported range.`);
  }
  return parsed;
}

function parseEnterpriseExpertSummary(value: {
  readonly total: string;
  readonly featured: string;
}): EnterpriseExpertSummary {
  return {
    total: summaryCount(value.total, 'total'),
    featured: summaryCount(value.featured, 'featured'),
  };
}

const TEAM_ID_PATTERN = /^team-[a-z][a-z0-9-]{0,63}$/u;
/** Avatar locators the owning contract accepts: a Drive node reference or an `https://` URL. */
const TEAM_AVATAR_URI_PATTERN = /^(?:drive:\/\/spaces\/[^/\s]+\/nodes\/[^/\s]+|https:\/\/\S+)$/u;
/** Longest avatar locator the owning `avatar_uri` column accepts. */
const TEAM_AVATAR_URI_MAX_LENGTH = 2048;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{0,127}$/u;
const MAX_ALLOWED_ROLE_CODES = 64;
const COORDINATOR_TEMPLATE_IDS: readonly EnterpriseExpertCoordinatorTemplateId[] = [
  'general',
  'product',
  'technical',
  'content',
  'data',
  'research',
];

function commandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert team field is required: ${field}.`);
  }
  return trimmed;
}

function optionalCommandText(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validatedTeamId(value: string): string {
  const teamId = commandText(value, 'teamId');
  if (!TEAM_ID_PATTERN.test(teamId)) {
    throw new EnterpriseAdminExpertsValidationError('The expert team id must match team-<name> with lowercase letters, digits, or hyphens.');
  }
  return teamId;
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
    throw new EnterpriseAdminExpertsValidationError(`allowedRoleCodes cannot contain more than ${MAX_ALLOWED_ROLE_CODES} entries.`);
  }
  for (const code of normalized) {
    if (!ROLE_CODE_PATTERN.test(code)) {
      throw new EnterpriseAdminExpertsValidationError(`Invalid allowed role code: ${code}.`);
    }
  }
  return normalized;
}

function teamUpsertCommand(
  command: EnterpriseExpertTeamUpsertCommand,
  teamId: string | undefined,
): ExpertTeamUpsertRequest {
  const members = command.members.map((member) => ({
    expertSlug: commandText(member.expertSlug, 'expertSlug'),
    duty: member.duty.trim(),
    instructions: member.instructions.trim(),
  }));
  if (members.length === 0) {
    throw new EnterpriseAdminExpertsValidationError('The expert team must contain at least one member.');
  }
  const slugs = new Set(members.map((member) => member.expertSlug));
  if (slugs.size !== members.length) {
    throw new EnterpriseAdminExpertsValidationError('Each expert may appear only once in a team.');
  }
  if (command.coordinatorMode !== 'template' && command.coordinatorMode !== 'custom') {
    throw new EnterpriseAdminExpertsValidationError('The coordinator mode is not supported.');
  }
  const body: ExpertTeamUpsertRequest = {
    name: commandText(command.name, 'name'),
    description: command.description.trim(),
    goal: commandText(command.goal, 'goal'),
    deliveryRequirements: commandText(command.deliveryRequirements, 'deliveryRequirements'),
    coordinatorMode: command.coordinatorMode,
    members,
  };
  const resolvedTeamId = teamId !== undefined ? validatedTeamId(teamId) : optionalCommandText(command.teamId) !== undefined ? validatedTeamId(command.teamId ?? '') : undefined;
  if (resolvedTeamId !== undefined) body.teamId = resolvedTeamId;
  const divisionCode = optionalCommandText(command.divisionCode);
  if (divisionCode !== undefined) body.divisionCode = divisionCode;
  if (command.avatarUri !== undefined) {
    const avatarUri = command.avatarUri.trim();
    if (
      avatarUri.length > TEAM_AVATAR_URI_MAX_LENGTH
      || (avatarUri.length > 0 && !TEAM_AVATAR_URI_PATTERN.test(avatarUri))
    ) {
      throw new EnterpriseAdminExpertsValidationError('The expert team avatar must be a drive://spaces/<space>/nodes/<node> reference or an https:// URL.');
    }
    body.avatarUri = avatarUri;
  }
  const tags = stringListCommand(command.tags);
  if (tags !== undefined) body.tags = [...tags];
  const constraints = optionalCommandText(command.constraints);
  if (constraints !== undefined) body.constraints = constraints;
  const examples = stringListCommand(command.examples);
  if (examples !== undefined) body.examples = [...examples];
  if (command.coordinatorMode === 'template') {
    const templateId = command.coordinatorTemplateId;
    if (templateId === undefined || !COORDINATOR_TEMPLATE_IDS.includes(templateId)) {
      throw new EnterpriseAdminExpertsValidationError('A template coordinator requires a coordinator template.');
    }
    body.coordinatorTemplateId = templateId;
  } else {
    body.coordinatorPrompt = commandText(command.coordinatorPrompt ?? '', 'coordinatorPrompt');
  }
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  return body;
}

/** Upper bound of experts one featured shelf presents in the client (mirrors the documented 20-card cap). */
export const ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS = 20;

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;
/**
 * The expert catalog stores curated shelves as `collection-<slug>` rows
 * (suffix starts with a lowercase letter, then lowercase letters/digits/
 * hyphens, at most 64 suffix characters).
 */
const EXPERT_SHELF_CODE_PATTERN = /^collection-[a-z][a-z0-9-]{0,63}$/u;
const EXPERT_SHELF_CODE_ATTEMPTS = 5;
const SHELF_VISIBILITIES = ['private', 'organization', 'tenant', 'public'] as const;

function validatedShelfCode(value: string): string {
  const shelfCode = commandText(value, 'shelfCode');
  if (!EXPERT_SHELF_CODE_PATTERN.test(shelfCode)) {
    throw new EnterpriseAdminExpertsValidationError('The shelfCode format is invalid.');
  }
  return shelfCode;
}

/**
 * Generates the catalog code of a created expert shelf; operators never
 * choose one. The backend requires the `collection-` prefix followed by a
 * letter-led slug; a name-derived token plus 16 hex characters of
 * `crypto.randomUUID()` entropy keeps same-titled shelves distinct, and
 * `upsertFeaturedShelf` additionally checks the live shelf codes before
 * writing so a collision never overwrites an existing shelf.
 */
function generateExpertShelfCode(title: string): string {
  const token = title.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 40).replace(/-+$/gu, '');
  const base = /^[a-z]/u.test(token) ? token : 'shelf';
  const suffix = crypto.randomUUID().replace(/-/gu, '').slice(0, 16);
  return `collection-${base}-${suffix}`;
}

const PUBLIC_EXPERT_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,127}$/u;
const PUBLIC_CATEGORY_CODE_PATTERN = /^expert-[a-z0-9][a-z0-9_-]{0,120}$/u;

function validatedPublicExpertSlug(value: string): string {
  const slug = commandText(value, 'slug');
  if (!PUBLIC_EXPERT_SLUG_PATTERN.test(slug)) {
    throw new EnterpriseAdminExpertsValidationError('The expert slug format is invalid.');
  }
  return slug;
}

function validatedPublicCategoryCode(value: string): string {
  const categoryCode = commandText(value, 'categoryCode');
  if (!PUBLIC_CATEGORY_CODE_PATTERN.test(categoryCode)) {
    throw new EnterpriseAdminExpertsValidationError('The expert category code format is invalid.');
  }
  return categoryCode;
}

function expertShelfUpsertCommand(
  command: EnterpriseExpertShelfUpsertCommand,
  shelfCode: string,
): UpsertFeaturedShelfCommand {
  if (command.kind !== 'item' && command.kind !== 'collection') {
    throw new EnterpriseAdminExpertsValidationError('The expert shelf kind is not supported.');
  }
  const members = command.members.map((member) => {
    const itemKey = commandText(member.itemKey, 'itemKey');
    const displayName = optionalCommandText(member.displayName);
    const displayDescription = optionalCommandText(member.displayDescription);
    return {
      itemKey,
      ...(member.sortOrder !== undefined ? { sortOrder: member.sortOrder } : {}),
      ...(member.installWithCollection !== undefined ? { installWithCollection: member.installWithCollection } : {}),
      ...(displayName !== undefined ? { displayName } : {}),
      ...(displayDescription !== undefined ? { displayDescription } : {}),
    };
  });
  if (members.length === 0) {
    throw new EnterpriseAdminExpertsValidationError('The expert shelf must contain at least one member.');
  }
  if (members.length > ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS) {
    throw new EnterpriseAdminExpertsValidationError(`An expert featured shelf cannot contain more than ${ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS} members.`);
  }
  if (command.kind === 'item' && members.length !== 1) {
    throw new EnterpriseAdminExpertsValidationError('An item shelf must contain exactly one member.');
  }
  const body: UpsertFeaturedShelfCommand = {
    scope: 'expert',
    shelfCode,
    kind: command.kind,
    title: commandText(command.title, 'title'),
    members,
  };
  const description = optionalCommandText(command.description);
  const artworkUrl = optionalCommandText(command.artworkUrl);
  const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes);
  if (description !== undefined) body.description = description;
  if (artworkUrl !== undefined) body.artworkUrl = artworkUrl;
  if (command.sortOrder !== undefined) body.sortOrder = command.sortOrder;
  if (command.visibility !== undefined) {
    const visibility = (SHELF_VISIBILITIES as readonly string[]).includes(command.visibility)
      ? command.visibility as (typeof SHELF_VISIBILITIES)[number]
      : undefined;
    if (visibility === undefined) {
      throw new EnterpriseAdminExpertsValidationError('The expert shelf visibility is not supported.');
    }
    body.visibility = visibility;
  }
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  return body;
}

function findExpertLocalAgentEngine(engineId: string | undefined): EnterpriseExpertLocalEngine {
  return ENTERPRISE_EXPERT_LOCAL_ENGINES.find((engine) => engine.id === engineId)
    ?? ENTERPRISE_EXPERT_LOCAL_ENGINES[0] as EnterpriseExpertLocalEngine;
}

function expertConversationRuntime(): Readonly<Record<string, unknown>> {
  return {
    family: 'rig',
    engine: 'rig',
    implementation_kind: 'typed-local-provider',
    implementation_type: 'rig-rust',
    provider_id: 'provider.rig.rust',
    capabilities: ['model.chat', 'tool.invoke', 'knowledge.retrieve', 'memory.retrieve', 'session.resume'],
  };
}

function expertLocalRuntime(engineId: string): Readonly<Record<string, unknown>> {
  const engine = findExpertLocalAgentEngine(engineId);
  return {
    family: 'harness',
    engine: engine.id,
    protocol: 'harness.agent.runtime.v1',
    implementation_kind: engine.implementationKind,
    implementation_type: 'custom',
    provider_id: 'provider.harness.local',
    capabilities: ['tool.invoke', 'shell.exec', 'file.read', 'file.write', 'process.manage', 'session.resume'],
  };
}

function expertLocalArchiveDistribution(engineId: string): Readonly<Record<string, unknown>> {
  const engine = findExpertLocalAgentEngine(engineId);
  return {
    kind: 'archive',
    format: 'zip',
    archiveRef: engine.archiveRef,
    version: '1.0.0',
    entrypoint: engine.entrypoint,
    installMode: 'extract',
    checksum: null,
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

async function sha256(value: Blob): Promise<string> {
  const bytes = new Uint8Array(await value.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((entry) => entry.toString(16).padStart(2, '0')).join('');
}

const BARE_DIVISION_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;

/**
 * Create attempts before a slug-collision streak is surfaced to the caller.
 * Each attempt mints a fresh slug (see `generateExpertSlug`).
 */
const EXPERT_SLUG_CREATE_ATTEMPTS = 5;

/**
 * True when a create was rejected because the generated identifier already
 * exists (the owning backend answers `409` / `CONFLICT`). Only a create can
 * collide this way: it carries no expected version, so a conflict here is
 * never a lost update — regenerating the identifier and retrying is safe.
 */
function isBackendConflict(reason: unknown): boolean {
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  return sdkCode === 'CONFLICT' || httpStatus === 409;
}

/** Normalizes a bare division code or catalog category code to the bare code. */
function bareDivisionCode(value: string): string {
  const trimmed = value.trim();
  const bare = trimmed.startsWith('expert-') ? trimmed.slice('expert-'.length) : trimmed;
  if (!BARE_DIVISION_PATTERN.test(bare)) {
    throw new EnterpriseAdminExpertsValidationError(`The expert division code is invalid: ${value}.`);
  }
  return bare;
}

/**
 * Generates the catalog slug of a created expert; operators never choose one.
 *
 * The slug is a name-derived token (when the name slugifies to a letter-led
 * Latin token) plus 16 hex characters of `crypto.randomUUID()` entropy
 * (64 bits), so two same-named experts — or non-Latin names that slugify to
 * nothing and fall back to `expert` — do not collide in practice. The
 * atomic uniqueness guarantee is the owning backend's: the slug feeds the
 * agent business id (`agent.expert.<slug>`) and code (`expert-<slug>`), and
 * the backend rejects a duplicate create with `409 CONFLICT`; `createExpert`
 * retries with a freshly generated slug on that conflict.
 */
function generateExpertSlug(name: string): string {
  const token = name.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 40).replace(/-+$/gu, '');
  const base = /^[a-z]/u.test(token) ? token : 'expert';
  const suffix = crypto.randomUUID().replace(/-/gu, '').slice(0, 16);
  return `${base}-${suffix}`;
}

type ManagedAgentRecord = Awaited<ReturnType<SdkworkBackendClient['ai']['agents']['retrieve']>>;

function managedAgentVersion(record: unknown): string {
  const version: unknown = isObject(record) ? record.version : undefined;
  if (typeof version === 'string' && version.trim().length > 0) return version.trim();
  if (typeof version === 'number' && Number.isFinite(version)) return String(version);
  throw new EnterpriseAdminExpertsValidationError('The managed agent response is missing its version.');
}

function editorStatusValue(value: unknown): EnterpriseExpertEditorStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') {
    return value;
  }
  throw new EnterpriseAdminExpertsValidationError('The managed agent status is not supported.');
}

function nullableNumberValue(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim().length > 0 ? Number(value.trim()) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

async function sha256Text(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((entry) => entry.toString(16).padStart(2, '0')).join('');
}

const EXPERT_MEMORY_SLOT_ID = 'slot.agent.memory';
const EXPERT_MANAGED_SLOT_KINDS: readonly AgentCompositionSlotKind[] = ['memory', 'knowledge', 'skill', 'tool', 'mcp'];

type ExpertSlotMemoryDirective =
  | { readonly kind: 'clear' }
  | { readonly kind: 'set'; readonly spaceId: string }
  | { readonly kind: 'preserve' };

interface ExpertDesiredCompositionSlot {
  readonly slotId: string;
  readonly slotKind: AgentCompositionSlotKind;
  readonly targetModule: AgentCompositionTargetModule;
  readonly targetRef: string;
  readonly policyJson: string;
}

interface ExpertCompositionSlotProjection {
  readonly memorySpaceId: string;
  readonly mcpServerKeys: readonly string[];
  readonly knowledgeTopK: number | null;
  readonly knowledgeMinScore: number | null;
}

const EMPTY_EXPERT_SLOT_PROJECTION: ExpertCompositionSlotProjection = {
  memorySpaceId: '',
  mcpServerKeys: [],
  knowledgeTopK: null,
  knowledgeMinScore: null,
};

function expertSlotIdForRef(targetRef: string): string {
  const normalized = targetRef.replace(/[^a-zA-Z0-9._-]+/gu, '-').replace(/^-+|-+$/gu, '');
  return `slot.${normalized || 'resource'}`;
}

function expertSlotMemoryDirective(config: EnterpriseExpertEditorConfig): ExpertSlotMemoryDirective {
  if (!config.memoryEnabled) return { kind: 'clear' };
  const spaceId = config.memorySpaceId.trim();
  return spaceId.length > 0 ? { kind: 'set', spaceId } : { kind: 'preserve' };
}

function expertKnowledgePolicyJson(config: EnterpriseExpertEditorConfig): string {
  const policy: Record<string, number> = {};
  if (config.knowledgeTopK !== null && Number.isFinite(config.knowledgeTopK)) {
    policy.topK = Math.min(32, Math.max(1, Math.round(config.knowledgeTopK)));
  }
  if (config.knowledgeMinScore !== null && Number.isFinite(config.knowledgeMinScore)) {
    policy.minScore = Math.min(1, Math.max(0, config.knowledgeMinScore));
  }
  return Object.keys(policy).length > 0 ? JSON.stringify(policy) : '{}';
}

function buildExpertDesiredSlots(
  config: EnterpriseExpertEditorConfig,
  memory: ExpertSlotMemoryDirective,
): ExpertDesiredCompositionSlot[] {
  const slots: ExpertDesiredCompositionSlot[] = [];
  if (memory.kind === 'set') {
    slots.push({
      slotId: EXPERT_MEMORY_SLOT_ID,
      slotKind: 'memory',
      targetModule: 'memory',
      targetRef: memory.spaceId,
      policyJson: '{}',
    });
  }
  const knowledgePolicy = expertKnowledgePolicyJson(config);
  for (const knowledgeId of config.knowledgeBaseIds) {
    const targetRef = knowledgeId.startsWith('kb.') ? knowledgeId : `kb.space.${knowledgeId}`;
    slots.push({
      slotId: expertSlotIdForRef(targetRef),
      slotKind: 'knowledge',
      targetModule: 'knowledgebase',
      targetRef,
      policyJson: knowledgePolicy,
    });
  }
  for (const skillId of config.skillIds) {
    const targetRef = skillId.startsWith('skill.') ? skillId : `skill.${skillId}`;
    slots.push({
      slotId: expertSlotIdForRef(targetRef),
      slotKind: 'skill',
      targetModule: 'skills',
      targetRef,
      policyJson: '{}',
    });
  }
  for (const toolId of config.toolIds) {
    const targetRef = toolId.includes('.') ? toolId : `tool.${toolId}`;
    slots.push({
      slotId: expertSlotIdForRef(targetRef),
      slotKind: 'tool',
      targetModule: 'tools',
      targetRef,
      policyJson: '{}',
    });
  }
  for (const serverKey of config.mcpServerKeys) {
    slots.push({
      slotId: expertSlotIdForRef(`mcp.${serverKey}`),
      slotKind: 'mcp',
      targetModule: 'mcp',
      targetRef: serverKey,
      policyJson: '{}',
    });
  }
  return slots;
}

function parseExpertKnowledgePolicy(policyJson: string): { readonly topK: number | null; readonly minScore: number | null } {
  try {
    const parsed: unknown = JSON.parse(policyJson);
    if (!isObject(parsed)) return { topK: null, minScore: null };
    const topK = nullableNumberValue(parsed.topK);
    const minScore = nullableNumberValue(parsed.minScore);
    return {
      topK: topK === null ? null : Math.min(32, Math.max(1, Math.round(topK))),
      minScore: minScore === null ? null : Math.min(1, Math.max(0, minScore)),
    };
  } catch {
    return { topK: null, minScore: null };
  }
}

function projectExpertSlots(slots: readonly AgentCompositionSlotRecord[]): ExpertCompositionSlotProjection {
  const memory = slots.find((slot) => slot.enabled && slot.slotId === EXPERT_MEMORY_SLOT_ID)
    ?? slots.find((slot) => slot.enabled && slot.slotKind === 'memory');
  const knowledge = slots.find((slot) => slot.enabled && slot.slotKind === 'knowledge');
  const policy = knowledge === undefined
    ? { topK: null, minScore: null }
    : parseExpertKnowledgePolicy(knowledge.policyJson);
  return {
    memorySpaceId: memory?.targetRef ?? '',
    mcpServerKeys: slots.filter((slot) => slot.enabled && slot.slotKind === 'mcp').map((slot) => slot.targetRef),
    knowledgeTopK: policy.topK,
    knowledgeMinScore: policy.minScore,
  };
}

type ExpertCompositionSlotApis = NonNullable<EnterpriseAdminExpertsApis['managedAgents']['compositionSlots']>;

async function syncExpertCompositionSlots(
  slotApis: ExpertCompositionSlotApis,
  agentId: string,
  config: EnterpriseExpertEditorConfig,
): Promise<string> {
  const memory = expertSlotMemoryDirective(config);
  const desired = buildExpertDesiredSlots(config, memory);
  let existing: readonly AgentCompositionSlotRecord[];
  let truncated = false;
  try {
    const page = await slotApis.list(agentId);
    existing = page.items;
    const total = Number(page.pageInfo.totalItems ?? existing.length);
    truncated = Number.isSafeInteger(total) && total > existing.length;
  } catch (reason) {
    if (desired.length > 0) throw reason;
    return '';
  }
  const desiredIds = new Set(desired.map((slot) => slot.slotId));
  if (!truncated) {
    for (const item of existing) {
      if (desiredIds.has(item.slotId) || !EXPERT_MANAGED_SLOT_KINDS.includes(item.slotKind)) continue;
      if (item.slotId === EXPERT_MEMORY_SLOT_ID && memory.kind === 'preserve') continue;
      await slotApis.delete(agentId, item.slotId);
    }
  }
  const existingById = new Map(existing.map((item) => [item.slotId, item]));
  for (const [index, slot] of desired.entries()) {
    const current = existingById.get(slot.slotId);
    if (current !== undefined) {
      const policyChanged = slot.slotKind === 'knowledge' && current.policyJson !== slot.policyJson;
      if (current.targetRef !== slot.targetRef || !current.enabled || policyChanged) {
        const body: UpdateAgentCompositionSlotRequest = {
          slotKind: slot.slotKind,
          targetModule: slot.targetModule,
          targetRef: slot.targetRef,
          priority: index + 1,
          enabled: true,
          ...(slot.slotKind === 'knowledge' ? { policyJson: slot.policyJson } : {}),
          requestedAt: nowIso(),
        };
        await slotApis.update(agentId, slot.slotId, body);
      }
      continue;
    }
    const body: CreateAgentCompositionSlotRequest = {
      slotId: slot.slotId,
      slotKind: slot.slotKind,
      targetModule: slot.targetModule,
      targetRef: slot.targetRef,
      priority: index + 1,
      enabled: true,
      policyJson: slot.policyJson,
      requestedAt: nowIso(),
    };
    await slotApis.create(agentId, body);
  }
  if (memory.kind === 'set') return memory.spaceId;
  if (memory.kind === 'clear') return '';
  return existing.find((slot) => slot.enabled && slot.slotId === EXPERT_MEMORY_SLOT_ID)?.targetRef ?? '';
}

async function projectExpertSlotsForAgent(
  slotApis: ExpertCompositionSlotApis | undefined,
  agentId: string,
): Promise<ExpertCompositionSlotProjection> {
  if (slotApis === undefined) return EMPTY_EXPERT_SLOT_PROJECTION;
  try {
    const page = await slotApis.list(agentId);
    return projectExpertSlots(page.items);
  } catch {
    return EMPTY_EXPERT_SLOT_PROJECTION;
  }
}

function parseExpertLocalPackage(manifest: Readonly<Record<string, unknown>>): EnterpriseExpertLocalPackage | null {
  const distribution = isObject(manifest.distribution) ? manifest.distribution : null;
  if (distribution === null || distribution.kind !== 'archive' || distribution.format !== 'zip') return null;
  const driveUri = textValue(distribution.driveUri);
  const fileName = textValue(distribution.fileName);
  if (driveUri.length === 0 && textValue(distribution.archiveRef).length === 0) return null;
  const installMode = distribution.installMode === 'extract' ? 'extract' as const : undefined;
  const archiveRef = textValue(distribution.archiveRef);
  const version = textValue(distribution.version);
  const entrypoint = textValue(distribution.entrypoint);
  const checksum = textValue(distribution.checksum);
  return {
    kind: 'archive',
    format: 'zip',
    ...(archiveRef.length > 0 ? { archiveRef } : {}),
    driveUri,
    fileName,
    sizeBytes: textValue(distribution.sizeBytes),
    checksum: checksum.length > 0 ? checksum : null,
    ...(version.length > 0 ? { version } : {}),
    ...(entrypoint.length > 0 ? { entrypoint } : {}),
    ...(installMode !== undefined ? { installMode } : {}),
  };
}

function parseExpertEditorRecord(
  value: unknown,
  slots: ExpertCompositionSlotProjection,
): EnterpriseExpertEditorRecord {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert editor record is not an object.');
  }
  const manifest = isObject(value.manifest) ? value.manifest : {};
  const profile = isObject(value.managementProfile) ? value.managementProfile : {};
  const expertMeta = isObject(manifest.expert) ? manifest.expert : {};
  const advanced = isObject(manifest.enterprise_admin) ? manifest.enterprise_admin : {};
  const agentId = requiredText(value.agentId, 'agentId');
  const expertDivision = textValue(expertMeta.division_code);
  const categoryCode = textValue(profile.categoryId)
    || textValue(manifest.category_code)
    || (expertDivision.length > 0 ? `expert-${bareCodeOf(expertDivision)}` : '');
  const divisionCode = expertDivision.length > 0 ? bareCodeOf(expertDivision) : bareCodeOf(categoryCode);
  const slug = textValue(expertMeta.slug)
    || (agentId.startsWith('agent.expert.') ? agentId.slice('agent.expert.'.length) : agentId);
  const executionRoute: EnterpriseExpertExecutionRoute = profile.executionRoute === 'cloud' || profile.executionRoute === 'host'
    ? profile.executionRoute
    : 'in_process';
  const kind = manifest.agent_kind === 'local-execution' ? 'local-execution' : 'conversation';
  const localPackage = kind === 'local-execution' ? parseExpertLocalPackage(manifest) : null;
  return {
    agentId,
    slug,
    kind,
    status: editorStatusValue(value.status),
    version: managedAgentVersion(value),
    categoryCode,
    divisionCode,
    ...(localPackage === null ? {} : { localPackage }),
    config: {
      name: requiredText(value.displayName, 'displayName'),
      description: textValue(value.description),
      avatar: textValue(profile.avatar),
      divisionCode,
      model: textValue(profile.model),
      systemPrompt: textValue(profile.systemPrompt),
      temperature: optionalNumber(profile.temperature, 0.7),
      memoryEnabled: typeof profile.memoryEnabled === 'boolean' ? profile.memoryEnabled : true,
      memorySpaceId: slots.memorySpaceId || textValue(profile.memorySpaceId),
      knowledgeBaseIds: stringList(profile.knowledgeBaseIds),
      knowledgeTopK: slots.knowledgeTopK ?? nullableNumberValue(profile.knowledgeTopK),
      knowledgeMinScore: slots.knowledgeMinScore ?? nullableNumberValue(profile.knowledgeMinScore),
      toolIds: stringList(profile.toolIds),
      skillIds: stringList(profile.skillIds),
      mcpServerKeys: slots.mcpServerKeys.length > 0 ? slots.mcpServerKeys : stringList(profile.mcpServerKeys),
      voiceIds: stringList(profile.voiceIds),
      welcomeMessage: textValue(profile.welcomeMessage),
      suggestedPrompts: stringList(profile.suggestedPrompts),
      debugMode: typeof profile.debugMode === 'boolean' ? profile.debugMode : false,
      jsonMode: typeof profile.jsonMode === 'boolean' ? profile.jsonMode : false,
      executionRoute,
      allowedRoleCodes: stringList(value.allowedRoleCodes),
      advanced: {
        webSearch: typeof advanced.webSearch === 'boolean' ? advanced.webSearch : false,
        vectorMemory: typeof advanced.vectorMemory === 'boolean' ? advanced.vectorMemory : true,
        longTermMemory: typeof advanced.longTermMemory === 'boolean' ? advanced.longTermMemory : false,
        showSuggestedPrompts: typeof advanced.showSuggestedPrompts === 'boolean' ? advanced.showSuggestedPrompts : true,
        maxTokens: Math.max(256, Math.min(32768, optionalNumber(advanced.maxTokens, 4096))),
      },
    },
  };
}

function validateExpertEditorConfig(config: EnterpriseExpertEditorConfig): {
  readonly name: string;
  readonly divisionCode: string;
  readonly suggestedPrompts: readonly string[];
} {
  const name = commandText(config.name, 'name');
  const divisionCode = bareDivisionCode(commandText(config.divisionCode, 'divisionCode'));
  if (!Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2) {
    throw new EnterpriseAdminExpertsValidationError('The expert temperature must be between 0 and 2.');
  }
  const maxTokens = config.advanced.maxTokens;
  if (!Number.isSafeInteger(maxTokens) || maxTokens < 256 || maxTokens > 32768) {
    throw new EnterpriseAdminExpertsValidationError('The expert maximum token count must be between 256 and 32768.');
  }
  if (config.knowledgeTopK !== null && (!Number.isSafeInteger(config.knowledgeTopK) || config.knowledgeTopK < 1 || config.knowledgeTopK > 32)) {
    throw new EnterpriseAdminExpertsValidationError('The expert knowledge retrieval count must be between 1 and 32.');
  }
  if (config.knowledgeMinScore !== null && (!Number.isFinite(config.knowledgeMinScore) || config.knowledgeMinScore < 0 || config.knowledgeMinScore > 1)) {
    throw new EnterpriseAdminExpertsValidationError('The expert knowledge minimum relevance must be between 0 and 1.');
  }
  const suggestedPrompts = config.suggestedPrompts
    .map((prompt) => prompt.trim())
    .filter((prompt) => prompt.length > 0);
  return { name, divisionCode, suggestedPrompts };
}

export function createEnterpriseAdminExpertsService(
  apis: EnterpriseAdminExpertsApis,
  uploadPort?: DriveUploadPort,
): EnterpriseAdminExpertsService {
  /**
   * Read-modify-write one managed agent record: narrow patches (avatar,
   * archive distribution, visible-role grants) ride on the record the
   * backend returns, so the expert identity and division stamped at
   * creation survive the update. Other governance fields are never
   * rewritten here.
   */
  const patchManagedAgent = async (
    agentId: string,
    patch: (current: ManagedAgentRecord) => Pick<UpdateAgentRequest, 'manifest' | 'managementProfile' | 'allowedRoleCodes'>,
  ): Promise<void> => {
    const id = requiredText(agentId, 'agentId').trim();
    const current = await apis.managedAgents.retrieve(id);
    const changes = patch(current);
    const body: UpdateAgentRequest = {
      displayName: current.displayName,
      description: current.description ?? null,
      ...(changes.manifest !== undefined ? { manifest: changes.manifest } : {}),
      ...(changes.managementProfile !== undefined ? { managementProfile: changes.managementProfile } : {}),
      ...(changes.allowedRoleCodes !== undefined ? { allowedRoleCodes: [...changes.allowedRoleCodes] } : {}),
      expectedVersion: managedAgentVersion(current),
      requestedAt: nowIso(),
    };
    await apis.managedAgents.update(id, body);
  };

  const readFeaturedShelfCodes = async (): Promise<ReadonlySet<string>> => {
    const shelves = await readCatalogPages<unknown>('expert featured shelf', (page, pageSize) => (
      apis.featuredShelves.list({ scope: 'expert', page, pageSize })
    ));
    return new Set(shelves.map((row) => parseEnterpriseExpertShelf(row).shelfCode));
  };

  const readCatalogDivisions = async (signal?: AbortSignal): Promise<readonly EnterpriseExpertDivision[]> => {
    const divisions = await readCatalogPages<unknown>('expert division', (page, pageSize) => (
      apis.experts.divisions.list({ page, pageSize }, requestOptions(signal))
    ));
    return divisions.map(parseEnterpriseExpertDivision);
  };

  const readTenantDivisionRows = async (signal?: AbortSignal): Promise<readonly TenantDivisionCategoryRow[]> => {
    const rows = await readCatalogPages<unknown>('expert division category', (page, pageSize) => (
      apis.agentCategories.list({ page, pageSize }, requestOptions(signal))
    ));
    return rows
      .map(parseTenantDivisionCategoryRow)
      .filter((row) => row.categoryCode.startsWith('expert-'));
  };

  const listMergedDivisionCategories = async (signal?: AbortSignal): Promise<readonly EnterpriseExpertDivisionCategory[]> => {
    const divisions = await readCatalogDivisions(signal);
    const tenantRows = await readTenantDivisionRows(signal);
    return mergeDivisionCategories(divisions, tenantRows);
  };

  return {
    async listExperts(query) {
      return requestCatalog(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const divisionCode = query.divisionCode?.trim() ?? '';
        const result = await apis.experts.list(
          {
            page: query.page,
            pageSize: query.pageSize,
            ...(keyword.length > 0 ? { q: keyword } : {}),
            ...(divisionCode.length > 0 ? { division: divisionCode } : {}),
          },
          requestOptions(query.signal),
        );
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterpriseExpert),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async retrieveExpertSummary(query) {
      return requestCatalog(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const divisionCode = query.divisionCode?.trim() ?? '';
        const result = await apis.experts.summary.retrieve(
          {
            ...(keyword.length > 0 ? { q: keyword } : {}),
            ...(divisionCode.length > 0 ? { division: divisionCode } : {}),
          },
          requestOptions(query.signal),
        );
        return parseEnterpriseExpertSummary(result);
      });
    },

    async retrieveExpert(slug, locale, signal) {
      return requestExperts(async () => {
        if (typeof slug !== 'string' || slug.trim().length === 0) {
          throw new EnterpriseAdminExpertsValidationError('The expert slug is required to read one expert detail.');
        }
        const record = await apis.experts.retrieve(slug, { locale: localeValue(locale) }, requestOptions(signal));
        return parseEnterpriseExpertDetail(record);
      });
    },

    async listDivisions(signal) {
      return requestCatalog(async () => readCatalogDivisions(signal));
    },

    async listDivisionCategories(signal) {
      return requestCatalog(async () => listMergedDivisionCategories(signal));
    },

    async listCategoryTemplates(signal) {
      return requestCatalog(async () => apis.agentCategories.templates.retrieve(requestOptions(signal)));
    },

    async applyCategoryTemplate(templateCode, locale) {
      return requestExperts(async () => {
        const code = commandText(templateCode, 'templateCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminExpertsValidationError('The expert category template code format is invalid.');
        }
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminExpertsValidationError('The expert category template locale is not supported.');
        }
        const result = await apis.agentCategories.templates.apply(code, { locale });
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
      return requestCatalog(async () => apis.expertDataTemplates.retrieve(requestOptions(signal)));
    },

    async applyDataTemplate(templateCode, locale) {
      return requestExperts(async () => {
        const code = commandText(templateCode, 'templateCode');
        if (!SHELF_CODE_PATTERN.test(code)) {
          throw new EnterpriseAdminExpertsValidationError('The expert data template code format is invalid.');
        }
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminExpertsValidationError('The expert data template locale is not supported.');
        }
        const result = await apis.expertDataTemplates.apply(code, { locale });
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

    async createDivisionCategory(command) {
      return requestExperts(async () => {
        const bare = bareDivisionCode(command.code);
        const saved = parseTenantDivisionCategoryRow(
          await apis.agentCategories.update(`expert-${bare}`, divisionUpsertBody({
            name: command.name,
            description: command.description,
            sortOrder: command.sortOrder,
            iconRef: command.iconRef,
            tags: command.tags,
            attributes: command.attributes,
            status: command.status,
          })),
        );
        return projectTenantDivisionRow(saved, null);
      });
    },

    async updateDivisionCategory(code, command) {
      return requestExperts(async () => {
        const bare = bareDivisionCode(code);
        const saved = parseTenantDivisionCategoryRow(
          await apis.agentCategories.update(`expert-${bare}`, divisionUpsertBody(command)),
        );
        return projectTenantDivisionRow(saved, null);
      });
    },

    async deleteDivisionCategory(code) {
      await requestExperts(async () => {
        const bare = bareDivisionCode(code);
        const categoryCode = `expert-${bare}`;
        const tenantRows = await readTenantDivisionRows();
        const tenant = tenantRows.find((row) => row.categoryCode === categoryCode);
        if (tenant !== undefined) {
          await apis.agentCategories.delete(categoryCode);
          return;
        }
        // Platform-seeded divisions live at organization 0 and cannot be
        // deleted by a tenant; an archived tenant override hides the
        // division for this organization only (the backend picks the
        // caller's row as the scope winner before filtering).
        const divisions = await readCatalogDivisions();
        const division = divisions.find((entry) => bareCodeOf(entry.code) === bare);
        if (division === undefined) {
          throw new EnterpriseAdminExpertsValidationError(`The expert division does not exist: ${bare}.`);
        }
        await apis.agentCategories.update(categoryCode, divisionUpsertBody({
          name: division.name,
          sortOrder: division.sortOrder,
          status: 'archived',
        }));
      });
    },

    async moveDivisionCategory(code, direction) {
      await requestExperts(async () => {
        const bare = bareDivisionCode(code);
        if (direction !== 'up' && direction !== 'down') {
          throw new EnterpriseAdminExpertsValidationError('The expert division move direction is not supported.');
        }
        const merged = await listMergedDivisionCategories();
        const index = merged.findIndex((entry) => entry.code === bare);
        if (index < 0) {
          throw new EnterpriseAdminExpertsValidationError(`The expert division does not exist: ${bare}.`);
        }
        const neighborIndex = direction === 'up' ? index - 1 : index + 1;
        const neighbor = merged[neighborIndex];
        const current = merged[index];
        if (neighbor === undefined || current === undefined) {
          throw new EnterpriseAdminExpertsValidationError('The expert division is already first or last among its siblings.');
        }
        if (current.sortOrder !== neighbor.sortOrder) {
          await apis.agentCategories.update(current.categoryCode, divisionCategoryUpsertFromRow(current, { sortOrder: neighbor.sortOrder }));
          await apis.agentCategories.update(neighbor.categoryCode, divisionCategoryUpsertFromRow(neighbor, { sortOrder: current.sortOrder }));
          return;
        }
        // Equal sort orders cannot be swapped; renumber the visible order.
        for (const [position, entry] of merged.entries()) {
          const targetSortOrder = position * 10;
          if (entry.sortOrder === targetSortOrder) continue;
          await apis.agentCategories.update(entry.categoryCode, divisionCategoryUpsertFromRow(entry, { sortOrder: targetSortOrder }));
        }
      });
    },

    async listTeams(locale, signal) {
      return requestCatalog(async () => {
        const teams = await readCatalogPages('expert team', (page, pageSize) => (
          apis.expertTeams.list({ page, pageSize, locale }, requestOptions(signal))
        ));
        return teams.map(parseEnterpriseExpertTeam);
      });
    },

    async retrieveTeam(teamId, locale, signal) {
      return requestExperts(async () => {
        const id = validatedTeamId(teamId);
        const record = await apis.expertTeams.retrieve(id, { locale: localeValue(locale) }, requestOptions(signal));
        return parseEnterpriseExpertTeam(record);
      });
    },

    async createTeam(command, locale) {
      return requestExperts(async () => {
        const resolvedLocale = localeValue(locale);
        if (optionalCommandText(command.teamId) === undefined) {
          throw new EnterpriseAdminExpertsValidationError('The expert team id is required to create a team.');
        }
        const record = await apis.expertTeams.create(
          teamUpsertCommand(command, undefined),
          { locale: resolvedLocale },
        );
        return parseEnterpriseExpertTeam(record);
      });
    },

    async updateTeam(teamId, command, locale) {
      return requestExperts(async () => {
        const id = validatedTeamId(teamId);
        const record = await apis.expertTeams.update(
          id,
          teamUpsertCommand(command, id),
          { locale: localeValue(locale) },
        );
        return parseEnterpriseExpertTeam(record);
      });
    },

    async deleteTeam(teamId) {
      await requestExperts(async () => {
        await apis.expertTeams.delete(validatedTeamId(teamId));
      });
    },

    async updateTeamRoles(teamId, allowedRoleCodes, locale) {
      return requestExperts(async () => {
        const id = validatedTeamId(teamId);
        const roles = roleCodesCommand(allowedRoleCodes) ?? [];
        const record = await apis.expertTeamRoles.update(
          id,
          { allowedRoleCodes: [...roles] },
          { locale: localeValue(locale) },
        );
        return parseEnterpriseExpertTeam(record);
      });
    },

    async listPersonas(locale, signal) {
      return requestCatalog(async () => {
        const personas = await readCatalogPages('expert persona', (page, pageSize) => (
          apis.expertPersonas.list({ page, pageSize, locale }, requestOptions(signal))
        ));
        return personas.map(parseEnterpriseExpertPersona);
      });
    },

    async listFeaturedShelves(signal) {
      return requestCatalog(async () => {
        const shelves = await readCatalogPages('expert featured shelf', (page, pageSize) => (
          apis.featuredShelves.list({ scope: 'expert', page, pageSize }, requestOptions(signal))
        ));
        return shelves.map(parseEnterpriseExpertShelf);
      });
    },

    async upsertFeaturedShelf(command) {
      return requestExperts(async () => {
        const providedCode = command.shelfCode?.trim() ?? '';
        if (providedCode.length > 0) {
          const shelfCode = validatedShelfCode(providedCode);
          const previousCode = command.previousShelfCode?.trim() ?? '';
          if (previousCode.length > 0 && previousCode !== shelfCode) {
            const previousShelfCode = validatedShelfCode(previousCode);
            const existingCodes = await readFeaturedShelfCodes();
            if (existingCodes.has(shelfCode)) {
              throw new EnterpriseAdminExpertsValidationError('The shelfCode already exists.');
            }
            const record = await apis.featuredShelves.update('expert', shelfCode, expertShelfUpsertCommand(command, shelfCode));
            await apis.featuredShelves.delete('expert', previousShelfCode);
            return parseEnterpriseExpertShelf(record);
          }
          const record = await apis.featuredShelves.update('expert', shelfCode, expertShelfUpsertCommand(command, shelfCode));
          return parseEnterpriseExpertShelf(record);
        }
        // Validate the full command before reading the live shelf codes.
        let shelfCode = generateExpertShelfCode(command.title);
        let body = expertShelfUpsertCommand(command, shelfCode);
        const existingCodes = await readFeaturedShelfCodes();
        for (let attempt = 1; attempt <= EXPERT_SHELF_CODE_ATTEMPTS; attempt += 1) {
          if (!existingCodes.has(shelfCode)) {
            try {
              const record = await apis.featuredShelves.update('expert', shelfCode, body);
              return parseEnterpriseExpertShelf(record);
            } catch (reason) {
              if (attempt === EXPERT_SHELF_CODE_ATTEMPTS || !isBackendConflict(reason)) throw reason;
            }
          }
          shelfCode = generateExpertShelfCode(command.title);
          body = expertShelfUpsertCommand(command, shelfCode);
        }
        throw new EnterpriseAdminExpertsValidationError('The expert shelf could not be created with a unique code.');
      });
    },

    async deleteFeaturedShelf(shelfCode) {
      await requestExperts(async () => {
        await apis.featuredShelves.delete('expert', validatedShelfCode(shelfCode));
      });
    },

    async listPublicMarketExperts(query) {
      return requestCatalog(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.experts.public.list(
          {
            page: query.page,
            pageSize: query.pageSize,
            ...(keyword.length > 0 ? { q: keyword } : {}),
          },
          requestOptions(query.signal),
        );
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketExpert),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketExpert(slug) {
      return requestExperts(async () => {
        const sourceSlug = validatedPublicExpertSlug(slug);
        return parseEnterpriseExpert(await apis.experts.public.import(sourceSlug));
      });
    },

    async listPublicMarketExpertPublications(signal) {
      return requestCatalog(async () => {
        const collected: EnterprisePublicMarketExpertPublication[] = [];
        const pageSize = 200;
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.experts.public.publications.list(
            { page, pageSize },
            requestOptions(signal),
          );
          for (const item of result.items) {
            collected.push(parseEnterprisePublicMarketExpertPublication(item));
          }
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (
            !Number.isSafeInteger(total)
            || total < 0
          ) {
            throw new EnterpriseAdminExpertsValidationError('The expert publication pagination total is invalid.');
          }
          if (result.items.length === 0 || page >= Math.max(1, Math.ceil(total / pageSize))) {
            return collected;
          }
        }
        return collected;
      });
    },

    async publishPublicMarketExpert(slug) {
      await requestExperts(async () => {
        const sourceSlug = validatedPublicExpertSlug(slug);
        await apis.experts.public.publish(sourceSlug);
      });
    },

    async unpublishPublicMarketExpert(slug) {
      await requestExperts(async () => {
        const sourceSlug = validatedPublicExpertSlug(slug);
        await apis.experts.public.unpublish(sourceSlug);
      });
    },

    async listPublicMarketCategories(query) {
      return requestCatalog(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.agentCategories.public.list(
          {
            page: query.page,
            pageSize: query.pageSize,
            ...(keyword.length > 0 ? { q: keyword } : {}),
          },
          requestOptions(query.signal),
        );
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
      return requestExperts(async () => {
        const code = validatedPublicCategoryCode(categoryCode);
        return parseEnterprisePublicMarketCategory(await apis.agentCategories.public.import(code));
      });
    },

    async listPublicMarketFeaturedShelves(query) {
      return requestCatalog(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.featuredShelves.public.list(
          {
            scope: 'expert',
            page: query.page,
            pageSize: query.pageSize,
            ...(keyword.length > 0 ? { q: keyword } : {}),
          },
          requestOptions(query.signal),
        );
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterprisePublicMarketShelf),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async importPublicMarketFeaturedShelf(shelfCode) {
      return requestExperts(async () => {
        const code = validatedShelfCode(shelfCode);
        return parseEnterpriseExpertShelf(await apis.featuredShelves.public.import(code));
      });
    },

    async listCollections(locale, signal) {
      return requestCatalog(async () => {
        const resolvedLocale = localeValue(locale);
        const collections = await readCatalogPages('expert collection', (page, pageSize) => (
          apis.expertCollections.list({ page, pageSize, locale: resolvedLocale }, requestOptions(signal))
        ));
        return collections.map(parseEnterpriseExpertCollection);
      });
    },

    async createExpert(command) {
      return requestExperts(async () => {
        const name = commandText(command.name, 'name');
        if (command.kind !== 'conversation' && command.kind !== 'local-execution') {
          throw new EnterpriseAdminExpertsValidationError('The expert kind is not supported.');
        }
        const kind = command.kind;
        const division = bareDivisionCode(command.divisionCode);
        const categoryCode = `expert-${division}`;
        const allowedRoleCodes = roleCodesCommand(command.allowedRoleCodes) ?? [];
        const engine = kind === 'local-execution' ? findExpertLocalAgentEngine(command.runtimeEngine) : null;
        const description = command.description?.trim() ?? '';
        const createBody = (slug: string): CreateAgentRequest => {
          const agentId = `agent.expert.${slug}`;
          return {
            agentId,
            code: `expert-${slug}`,
            displayName: name,
            description: description.length > 0 ? description : null,
            // The kernel fields come first and in canonical order: the owning
            // backend parses the manifest with first-match key extraction, so
            // nested extension keys (distribution.version) must not shadow them.
            manifest: {
              schema_version: '1.0.0',
              manifest_type: 'agent',
              agent_id: agentId,
              name: agentId,
              display_name: name,
              description,
              version: '0.1.0',
              domain: 'experts',
              required_capabilities: engine === null ? [{ capability_id: 'model.chat' }] : [],
              optional_capabilities: [],
              event_families: ['agent.lifecycle'],
              owner: { name: 'sdkwork' },
              status: 'active',
              agent_kind: kind,
              runtime: engine === null ? expertConversationRuntime() : expertLocalRuntime(engine.id),
              ...(engine === null ? {} : { distribution: expertLocalArchiveDistribution(engine.id) }),
              category_code: categoryCode,
              expert: {
                slug,
                division_code: division,
                emoji: '',
                persona_locales: [],
              },
              enterprise_admin: {},
            },
            managementProfile: {
              categoryId: categoryCode,
              suggestedPrompts: [],
              ...(kind === 'local-execution' ? { executionRoute: 'host' as const } : {}),
            },
            implementationType: kind === 'local-execution' ? 'custom' : 'rig-rust',
            implementationKind: engine === null ? 'typed-local-provider' : engine.implementationKind,
            implementationProviderId: kind === 'local-execution' ? 'provider.harness.local' : 'provider.rig.rust',
            visibility: 'tenant',
            tags: ['expert', kind === 'conversation' ? 'conversation' : 'local-execution', division],
            allowedRoleCodes: [...allowedRoleCodes],
            requestedAt: nowIso(),
          };
        };
        // The slug is system-generated per attempt. A duplicate business id
        // is rejected by the owning backend with 409, never silently merged,
        // so a collision simply retries with a freshly generated slug.
        let created: ManagedAgentRecord | undefined;
        let slug = '';
        for (let attempt = 1; attempt <= EXPERT_SLUG_CREATE_ATTEMPTS; attempt += 1) {
          slug = generateExpertSlug(name);
          try {
            created = await apis.managedAgents.create(createBody(slug));
            break;
          } catch (reason) {
            if (attempt === EXPERT_SLUG_CREATE_ATTEMPTS || !isBackendConflict(reason)) throw reason;
          }
        }
        if (created === undefined) {
          throw new EnterpriseAdminExpertsValidationError('The expert could not be created with a unique slug.');
        }
        const createdId = requiredText(created.agentId, 'agentId').trim();
        // A fresh managed agent is a draft; the expert catalog reads only
        // active rows, so activation is part of creating an expert here.
        const activated = await apis.managedAgents.status.create(createdId, {
          targetStatus: 'active',
          expectedVersion: managedAgentVersion(created),
          requestedAt: nowIso(),
        });
        return {
          agentId: createdId,
          slug,
          name,
          kind,
          divisionCode: division,
          version: managedAgentVersion(activated),
        };
      });
    },

    async updateExpertAvatar(agentId, avatarUri) {
      await requestExperts(async () => {
        const uri = commandText(avatarUri, 'avatar');
        await patchManagedAgent(agentId, (current) => ({
          managementProfile: { ...(current.managementProfile ?? {}), avatar: uri },
        }));
      });
    },

    async retrieveExpertEditor(agentId, signal) {
      return requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const record = await apis.managedAgents.retrieve(id, requestOptions(signal));
        const slots = await projectExpertSlotsForAgent(apis.managedAgents.compositionSlots, id);
        return parseExpertEditorRecord(record, slots);
      });
    },

    async updateExpertEditor(agentId, command) {
      return requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const expectedVersion = commandText(command.expectedVersion, 'expectedVersion');
        const config = command.config;
        const validated = validateExpertEditorConfig(config);
        const categoryCode = `expert-${validated.divisionCode}`;
        const current = await apis.managedAgents.retrieve(id);
        const currentManifest = isObject(current.manifest) ? current.manifest : {};
        const currentProfile = isObject(current.managementProfile) ? current.managementProfile : {};
        const currentExpert = isObject(currentManifest.expert) ? currentManifest.expert : {};
        const currentDivisionSource = textValue(currentExpert.division_code)
          || textValue(currentProfile.categoryId)
          || textValue(currentManifest.category_code);
        const currentDivision = currentDivisionSource.length > 0 ? bareCodeOf(currentDivisionSource) : '';
        const currentCategory = textValue(currentManifest.category_code) || textValue(currentProfile.categoryId);
        const currentSlug = textValue(currentExpert.slug)
          || (current.agentId.startsWith('agent.expert.') ? current.agentId.slice('agent.expert.'.length) : current.agentId);
        const kind = textValue(currentManifest.agent_kind) || 'conversation';
        const manifest = {
          ...currentManifest,
          agent_id: current.agentId,
          name: current.agentId,
          display_name: validated.name,
          description: config.description.trim(),
          agent_kind: kind,
          category_code: categoryCode,
          expert: {
            ...currentExpert,
            slug: currentSlug,
            division_code: validated.divisionCode,
          },
          enterprise_admin: config.advanced,
        };
        const currentAvatar = config.avatar.trim();
        const profile: AgentManagementProfile = {
          ...(current.managementProfile ?? {}),
          ...(currentAvatar.length > 0 ? { avatar: currentAvatar } : {}),
          categoryId: categoryCode,
          model: config.model.trim(),
          systemPrompt: config.systemPrompt,
          temperature: config.temperature,
          knowledgeBaseIds: [...config.knowledgeBaseIds],
          toolIds: [...config.toolIds],
          skillIds: [...config.skillIds],
          voiceIds: [...config.voiceIds],
          welcomeMessage: config.welcomeMessage,
          suggestedPrompts: [...validated.suggestedPrompts],
          executionRoute: kind === 'local-execution' ? 'host' : config.executionRoute,
          memoryEnabled: config.memoryEnabled,
          debugMode: config.debugMode,
          jsonMode: config.jsonMode,
        };
        if (currentAvatar.length === 0) delete profile.avatar;
        const tags = [...new Set([
          ...stringList(current.tags).filter((tag) => (
            tag !== currentDivision
            && tag !== currentCategory
            && tag !== `expert-${currentDivision}`
          )),
          ...(validated.divisionCode.length > 0 ? [validated.divisionCode] : []),
        ])];
        const body: UpdateAgentRequest = {
          displayName: validated.name,
          description: config.description.trim().length > 0 ? config.description.trim() : null,
          manifest,
          managementProfile: profile,
          tags,
          allowedRoleCodes: [...(roleCodesCommand(config.allowedRoleCodes) ?? [])],
          expectedVersion,
          requestedAt: nowIso(),
        };
        const updated = await apis.managedAgents.update(id, body);
        const memorySpaceId = apis.managedAgents.compositionSlots === undefined
          ? config.memorySpaceId.trim()
          : await syncExpertCompositionSlots(apis.managedAgents.compositionSlots, id, config);
        const record = { ...current, ...updated };
        return parseExpertEditorRecord(record, {
          memorySpaceId,
          mcpServerKeys: [...config.mcpServerKeys],
          knowledgeTopK: config.knowledgeTopK,
          knowledgeMinScore: config.knowledgeMinScore,
        });
      });
    },

    async publishExpertEditor(agentId, expectedVersion) {
      return requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const version = commandText(expectedVersion, 'expectedVersion');
        const updated = await apis.managedAgents.status.create(id, {
          targetStatus: 'active',
          expectedVersion: version,
          requestedAt: nowIso(),
        });
        const slots = await projectExpertSlotsForAgent(apis.managedAgents.compositionSlots, id);
        return parseExpertEditorRecord(updated, slots);
      });
    },

    async previewExpert(agentId, content, sessionId, signal) {
      return requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const message = requiredText(content, 'content');
        const sessions = apis.managedAgents.sessions;
        const turns = apis.managedAgents.turns;
        if (sessions === undefined || turns === undefined) {
          throw new EnterpriseAdminExpertsServiceError(
            'SERVER_FAILED',
            'The agents preview capability is unavailable.',
            new Error('Missing managed-agent sessions/turns capability'),
          );
        }
        const resolvedSessionId = sessionId ?? await (async () => {
          const idempotencyKey = crypto.randomUUID();
          const session = await sessions.create(id, {
            sessionKind: 'assistant',
            entrySurface: 'api',
            sourceModule: 'enterprise-admin',
            title: 'Expert preview',
            idempotencyKey,
            payloadHash: await sha256Text(id),
            requestedAt: nowIso(),
          }, signal ? { signal } : undefined);
          return requiredText(session.sessionId, 'sessionId');
        })();
        const idempotencyKey = crypto.randomUUID();
        const stream = await turns.stream(id, resolvedSessionId, {
          content: message,
          contentType: 'text/plain',
          turnMode: 'interactive',
          idempotencyKey,
          payloadHash: await sha256Text(message),
          requestedAt: nowIso(),
        }, { stream: false }, signal ? { signal } : undefined);
        let text = '';
        for await (const event of stream) {
          if (event.delta) text += event.delta;
          if (event.eventType === 'completion' && !text) {
            text = event.response?.data.item.items
              .filter((item) => item.kind === 'assistant_output')
              .map((item) => item.content ?? '')
              .join('') ?? '';
          }
        }
        return { sessionId: resolvedSessionId, text };
      });
    },

    async listMediaTools(signal) {
      return requestExperts(async () => {
        if (apis.managedAgents.tools === undefined) return [];
        const entries = await apis.managedAgents.tools.list(requestOptions(signal));
        return entries.map((tool) => ({
          id: tool.toolId,
          label: tool.displayName,
          ...(tool.description ? { description: tool.description } : {}),
        }));
      });
    },

    async retrieveExpertRoleVisibility(agentId) {
      return requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const current = await apis.managedAgents.retrieve(id);
        return stringList((current as { readonly allowedRoleCodes?: unknown }).allowedRoleCodes);
      });
    },

    async updateExpertRoleVisibility(agentId, allowedRoleCodes) {
      await requestExperts(async () => {
        const roles = roleCodesCommand(allowedRoleCodes) ?? [];
        await patchManagedAgent(agentId, () => ({ allowedRoleCodes: [...roles] }));
      });
    },

    async retrieveVisibilityPolicy(signal) {
      return requestExperts(async () => parseEnterpriseExpertVisibilityPolicy(
        await apis.visibilityPolicy.retrieve(signal ? { signal } : undefined),
      ));
    },

    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestExperts(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminExpertsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseEnterpriseExpertVisibilityPolicy(await apis.visibilityPolicy.retrieve());
        const body: UpdateAgentVisibilityPolicyRequest = {
          roleRestrictionEnabled,
          expectedVersion: current.version,
        };
        return parseEnterpriseExpertVisibilityPolicy(await apis.visibilityPolicy.update(body));
      });
    },

    async uploadExpertPackage(agentId, file, onProgress) {
      return requestExperts(async () => {
        if (uploadPort === undefined) {
          throw new EnterpriseAdminExpertsValidationError('The Drive upload service is not configured.');
        }
        if (!isEnterpriseExpertArchiveFile(file)) {
          throw new EnterpriseAdminExpertsValidationError('Local-execution experts only accept non-empty ZIP packages up to 512 MiB.');
        }
        const id = requiredText(agentId, 'agentId').trim();
        const current = await apis.managedAgents.retrieve(id);
        const currentManifest = isObject(current.manifest) ? current.manifest : {};
        const currentDistribution = isObject(currentManifest.distribution) ? currentManifest.distribution : {};
        const currentRuntime = isObject(currentManifest.runtime) ? currentManifest.runtime : {};
        const engine = findExpertLocalAgentEngine(textValue(currentRuntime.engine) || undefined);
        const entrypoint = textValue(currentDistribution.entrypoint) || engine.entrypoint;
        const archiveRef = textValue(currentDistribution.archiveRef) || engine.archiveRef;
        let parsed: EnterpriseExpertPackageParseResult;
        try {
          parsed = await parseEnterpriseExpertPackage(file, entrypoint);
        } catch (reason) {
          if (reason instanceof EnterpriseExpertPackageValidationError) {
            throw new EnterpriseAdminExpertsValidationError(reason.message);
          }
          throw reason;
        }
        const result = await uploadPort.uploadAttachment({
          file,
          fileName: file.name,
          contentType: 'application/zip',
          appResourceType: 'agent-package',
          appResourceId: id,
          scene: 'agent-package',
          source: 'enterprise-admin',
        }, onProgress === undefined ? undefined : {
          onProgress: (progress) => {
            const total = progress.totalBytes || file.size || 1;
            onProgress(Math.min(1, Math.max(0, progress.uploadedBytes / total)));
          },
        });
        if (!result.nodeId || !result.spaceId) {
          throw new EnterpriseAdminExpertsValidationError('The Drive upload did not return complete resource identifiers.');
        }
        return {
          kind: 'archive' as const,
          format: 'zip' as const,
          archiveRef,
          driveUri: `drive://spaces/${result.spaceId}/nodes/${result.nodeId}`,
          fileName: file.name,
          sizeBytes: String(file.size),
          checksum: await sha256(file),
          version: parsed.version,
          entrypoint: parsed.entrypoint,
          installMode: 'extract' as const,
          parsed,
        };
      });
    },

    async attachExpertPackage(agentId, localPackage) {
      await requestExperts(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const current = await apis.managedAgents.retrieve(id);
        const currentManifest = isObject(current.manifest) ? current.manifest : {};
        const currentProfile = isObject(current.managementProfile) ? current.managementProfile : {};
        const currentExpert = isObject(currentManifest.expert) ? currentManifest.expert : {};
        const existingDistribution = isObject(currentManifest.distribution) ? currentManifest.distribution : {};
        const parsed = localPackage.parsed;
        const version = (localPackage.version ?? '').trim() || parsed?.version || '1.0.0';
        if (!isValidEnterpriseExpertPackageVersion(version)) {
          throw new EnterpriseAdminExpertsValidationError(`The expert package version is not semantic: ${version}.`);
        }
        const entrypoint = (localPackage.entrypoint ?? '').trim() || textValue(existingDistribution.entrypoint);
        const archiveRef = (localPackage.archiveRef ?? '').trim() || textValue(existingDistribution.archiveRef);
        const distribution: Record<string, unknown> = {
          ...existingDistribution,
          kind: 'archive',
          format: 'zip',
          ...(archiveRef.length > 0 ? { archiveRef } : {}),
          driveUri: localPackage.driveUri,
          fileName: localPackage.fileName,
          sizeBytes: localPackage.sizeBytes,
          checksum: localPackage.checksum,
          version,
          ...(entrypoint.length > 0 ? { entrypoint } : {}),
          installMode: 'extract',
        };
        const packageMetadata = parsed === undefined
          ? undefined
          : {
              schemaVersion: parsed.format,
              version: parsed.version,
              entrypoint: parsed.entrypoint,
              instructionsFile: parsed.instructionsFile,
            };
        const baseManifest: Record<string, unknown> = {
          ...currentManifest,
          distribution,
          ...(packageMetadata === undefined ? {} : { expert_package: packageMetadata }),
        };
        if (parsed === undefined) {
          const body: UpdateAgentRequest = {
            displayName: current.displayName,
            description: current.description ?? null,
            manifest: baseManifest,
            expectedVersion: managedAgentVersion(current),
            requestedAt: nowIso(),
          };
          await apis.managedAgents.update(id, body);
          return;
        }
        const slots = await projectExpertSlotsForAgent(apis.managedAgents.compositionSlots, id);
        const currentRecord = parseExpertEditorRecord(current, slots);
        const mergedConfig = mergeEnterpriseExpertPackageIntoConfig(currentRecord.config, parsed);
        const validated = validateExpertEditorConfig(mergedConfig);
        const categoryCode = `expert-${validated.divisionCode}`;
        const currentDivisionSource = textValue(currentExpert.division_code)
          || textValue(currentProfile.categoryId)
          || textValue(currentManifest.category_code);
        const currentDivision = currentDivisionSource.length > 0 ? bareCodeOf(currentDivisionSource) : '';
        const currentCategory = textValue(currentManifest.category_code) || textValue(currentProfile.categoryId);
        const currentSlug = textValue(currentExpert.slug)
          || (current.agentId.startsWith('agent.expert.') ? current.agentId.slice('agent.expert.'.length) : current.agentId);
        const manifest: Record<string, unknown> = {
          ...baseManifest,
          agent_id: current.agentId,
          name: current.agentId,
          display_name: validated.name,
          description: mergedConfig.description.trim(),
          agent_kind: textValue(currentManifest.agent_kind) || 'local-execution',
          category_code: categoryCode,
          expert: {
            ...currentExpert,
            slug: currentSlug,
            division_code: validated.divisionCode,
          },
          enterprise_admin: mergedConfig.advanced,
        };
        const packageAvatar = mergedConfig.avatar.trim();
        const profile: AgentManagementProfile = {
          ...(current.managementProfile ?? {}),
          ...(packageAvatar.length > 0 ? { avatar: packageAvatar } : {}),
          categoryId: categoryCode,
          model: mergedConfig.model.trim(),
          systemPrompt: mergedConfig.systemPrompt,
          temperature: mergedConfig.temperature,
          knowledgeBaseIds: [...mergedConfig.knowledgeBaseIds],
          toolIds: [...mergedConfig.toolIds],
          skillIds: [...mergedConfig.skillIds],
          voiceIds: [...mergedConfig.voiceIds],
          welcomeMessage: mergedConfig.welcomeMessage,
          suggestedPrompts: [...validated.suggestedPrompts],
          executionRoute: 'host',
          memoryEnabled: mergedConfig.memoryEnabled,
          debugMode: mergedConfig.debugMode,
          jsonMode: mergedConfig.jsonMode,
        };
        if (packageAvatar.length === 0) delete profile.avatar;
        const tags = [...new Set([
          ...stringList(current.tags).filter((tag) => (
            tag !== currentDivision
            && tag !== currentCategory
            && tag !== `expert-${currentDivision}`
          )),
          ...(validated.divisionCode.length > 0 ? [validated.divisionCode] : []),
        ])];
        const body: UpdateAgentRequest = {
          displayName: validated.name,
          description: mergedConfig.description.trim().length > 0 ? mergedConfig.description.trim() : null,
          manifest,
          managementProfile: profile,
          tags,
          allowedRoleCodes: [...(roleCodesCommand(mergedConfig.allowedRoleCodes) ?? [])],
          expectedVersion: managedAgentVersion(current),
          requestedAt: nowIso(),
        };
        await apis.managedAgents.update(id, body);
        if (apis.managedAgents.compositionSlots !== undefined) {
          await syncExpertCompositionSlots(apis.managedAgents.compositionSlots, id, mergedConfig);
        }
      });
    },

    async retrieveExpertUsage(window, expertAgentIds, signal) {
      return requestExperts(async () => {
        const range = validatedUsageWindow(window);
        const expertIds = new Set(
          expertAgentIds.map((agentId) => agentId.trim()).filter((agentId) => agentId.length > 0),
        );
        if (expertIds.size === 0) {
          return { totalTurns: 0, totalSessions: 0, rows: [] };
        }
        const summary = await apis.usage.summary.retrieve(
          { from_: range.from, to: range.to, groupBy: 'application' },
          requestOptions(signal),
        );
        if (!isObject(summary)) {
          throw new EnterpriseAdminExpertsValidationError('The expert usage summary record is not an object.');
        }
        const groups = summary.groups === undefined ? [] : summary.groups;
        if (!Array.isArray(groups)) {
          throw new EnterpriseAdminExpertsValidationError('The expert usage groups are not an array.');
        }
        const rows = groups
          .map(parseUsageGroup)
          .filter((group) => expertIds.has(group.key))
          .map((group) => ({ agentId: group.key, turns: group.turns, sessions: group.sessions }));
        return {
          totalTurns: rows.reduce((sum, row) => sum + row.turns, 0),
          totalSessions: rows.reduce((sum, row) => sum + row.sessions, 0),
          rows,
        };
      });
    },

    async retrieveExpertDepartmentUsage(agentId, window, signal) {
      return requestExperts(async () => {
        const range = validatedUsageWindow(window);
        const id = commandText(agentId, 'agentId');
        const summary = await apis.usage.summary.retrieve(
          { applicationId: id, from_: range.from, to: range.to, groupBy: 'department' },
          requestOptions(signal),
        );
        if (!isObject(summary)) {
          throw new EnterpriseAdminExpertsValidationError('The expert usage summary record is not an object.');
        }
        const groups = summary.groups === undefined ? [] : summary.groups;
        if (!Array.isArray(groups)) {
          throw new EnterpriseAdminExpertsValidationError('The expert usage groups are not an array.');
        }
        return groups
          .map(parseUsageGroup)
          .map((group) => ({ departmentKey: group.key, turns: group.turns, sessions: group.sessions }));
      });
    },

    async exportExpertUsage(agentId, window) {
      return requestExperts(async () => {
        const range = validatedUsageWindow(window);
        const id = commandText(agentId, 'agentId');
        const record = await apis.usage.exports.create({
          applicationId: id,
          from: range.from,
          to: range.to,
        });
        if (!isObject(record)) {
          throw new EnterpriseAdminExpertsValidationError('The expert usage export record is not an object.');
        }
        return {
          csv: requiredFreeText(record.csv, 'csv'),
          rowCount: usageCountValue(record.rowCount, 'rowCount'),
          truncated: record.truncated === true,
        };
      });
    },
  };
}
