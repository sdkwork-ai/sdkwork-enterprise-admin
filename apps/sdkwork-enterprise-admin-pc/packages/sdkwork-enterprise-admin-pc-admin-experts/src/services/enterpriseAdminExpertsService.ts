import type {
  CreateAgentRequest,
  ExpertTeamUpsertRequest,
  SdkworkBackendClient,
  UpdateAgentRequest,
  UpsertFeaturedShelfCommand,
} from '@sdkwork/agents-backend-sdk';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';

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
  readonly description: string;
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
  readonly sortOrder: number;
  readonly expertCount: number;
}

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
  readonly shelfCode: string;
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

export interface EnterpriseAdminExpertsPage {
  readonly items: readonly EnterpriseExpert[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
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
  };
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
  >;
  /**
   * Managed-agent create/update/status surface behind the shared creation
   * flow. One tenant expert is one managed agent; creation binds the same
   * generated namespace the Agents page uses, never a second transport.
   */
  readonly managedAgents: Pick<SdkworkBackendClient['ai']['agents'], 'create' | 'retrieve' | 'update'> & {
    readonly status: Pick<SdkworkBackendClient['ai']['agents']['status'], 'create'>;
  };
}

/**
 * Expert catalog service.
 *
 * The catalog itself (divisions, experts, personas, collections) is seeded
 * product data owned by `sdkwork-specs` and stays read-only here. Tenant-owned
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
  retrieveExpert(
    slug: string,
    locale: EnterpriseAdminExpertsLocale,
    signal?: AbortSignal,
  ): Promise<EnterpriseExpertDetail>;
  listDivisions(signal?: AbortSignal): Promise<readonly EnterpriseExpertDivision[]>;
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
  upsertFeaturedShelf(command: EnterpriseExpertShelfUpsertCommand): Promise<EnterpriseExpertShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  /**
   * Creates one tenant expert through the managed-agent create operation,
   * stamps the expert-catalog identity and division on its manifest, and
   * activates it so it joins the expert list under that division.
   */
  createExpert(command: EnterpriseExpertCreateCommand): Promise<EnterpriseCreatedExpert>;
  /** Persists a Drive avatar locator on the created expert (read-modify-write). */
  updateExpertAvatar(agentId: string, avatarUri: string): Promise<void>;
  /** Uploads the zip archive of a local-execution expert to Drive. */
  uploadExpertPackage(
    agentId: string,
    file: File,
    onProgress?: (ratio: number) => void,
  ): Promise<EnterpriseExpertLocalPackage>;
  /** Registers an uploaded archive on the expert's manifest distribution. */
  attachExpertPackage(agentId: string, localPackage: EnterpriseExpertLocalPackage): Promise<void>;
}

export type EnterpriseAdminExpertsServiceErrorCode =
  | 'AUTH_REQUIRED'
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
    description: textValue(value.description),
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
    sortOrder: optionalNumber(value.sortOrder, 0),
    expertCount: optionalNumber(value.expertCount, 0),
  };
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

const TEAM_ID_PATTERN = /^team-[a-z][a-z0-9-]{0,63}$/u;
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

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;
const SHELF_VISIBILITIES = ['private', 'organization', 'tenant', 'public'] as const;

function validatedShelfCode(value: string): string {
  const shelfCode = commandText(value, 'shelfCode');
  if (!SHELF_CODE_PATTERN.test(shelfCode)) {
    throw new EnterpriseAdminExpertsValidationError('The shelfCode format is invalid.');
  }
  return shelfCode;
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
 * Derives the stable catalog slug of a created expert from its name.
 *
 * A random suffix keeps two same-named experts (or a non-Latin name that
 * slugifies to nothing) from colliding on the slug the catalog reads join on.
 */
function expertSlugFromName(name: string): string {
  const token = name.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 40);
  const suffix = crypto.randomUUID().replace(/-/gu, '').slice(0, 8);
  return `${token.length > 0 ? token : 'expert'}-${suffix}`;
}

type ManagedAgentRecord = Awaited<ReturnType<SdkworkBackendClient['ai']['agents']['retrieve']>>;

function managedAgentVersion(record: ManagedAgentRecord): string {
  const version: unknown = record.version;
  if (typeof version === 'string' && version.trim().length > 0) return version.trim();
  if (typeof version === 'number' && Number.isFinite(version)) return String(version);
  throw new EnterpriseAdminExpertsValidationError('The managed agent response is missing its version.');
}

export function createEnterpriseAdminExpertsService(
  apis: EnterpriseAdminExpertsApis,
  uploadPort?: DriveUploadPort,
): EnterpriseAdminExpertsService {
  /**
   * Read-modify-write one managed agent record: narrow patches (avatar,
   * archive distribution) ride on the record the backend returns, so the
   * expert identity and division stamped at creation survive the update.
   * Governance fields are never rewritten here.
   */
  const patchManagedAgent = async (
    agentId: string,
    patch: (current: ManagedAgentRecord) => Pick<UpdateAgentRequest, 'manifest' | 'managementProfile'>,
  ): Promise<void> => {
    const id = requiredText(agentId, 'agentId').trim();
    const current = await apis.managedAgents.retrieve(id);
    const changes = patch(current);
    const body: UpdateAgentRequest = {
      displayName: current.displayName,
      description: current.description ?? null,
      ...(changes.manifest !== undefined ? { manifest: changes.manifest } : {}),
      ...(changes.managementProfile !== undefined ? { managementProfile: changes.managementProfile } : {}),
      expectedVersion: managedAgentVersion(current),
      requestedAt: nowIso(),
    };
    await apis.managedAgents.update(id, body);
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
      return requestCatalog(async () => {
        const divisions = await readCatalogPages('expert division', (page, pageSize) => (
          apis.experts.divisions.list({ page, pageSize }, requestOptions(signal))
        ));
        return divisions.map(parseEnterpriseExpertDivision);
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
        const shelfCode = validatedShelfCode(command.shelfCode);
        const record = await apis.featuredShelves.update('expert', shelfCode, expertShelfUpsertCommand(command, shelfCode));
        return parseEnterpriseExpertShelf(record);
      });
    },

    async deleteFeaturedShelf(shelfCode) {
      await requestExperts(async () => {
        await apis.featuredShelves.delete('expert', validatedShelfCode(shelfCode));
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
        const slug = expertSlugFromName(name);
        const agentId = `agent.expert.${slug}`;
        const engine = kind === 'local-execution' ? findExpertLocalAgentEngine(command.runtimeEngine) : null;
        const description = command.description?.trim() ?? '';
        const body: CreateAgentRequest = {
          agentId,
          code: `expert-${slug}`,
          displayName: name,
          description: description.length > 0 ? description : null,
          manifest: {
            agent_id: agentId,
            name: agentId,
            display_name: name,
            description,
            agent_kind: kind,
            runtime: engine === null ? expertConversationRuntime() : expertLocalRuntime(engine.id),
            ...(engine === null ? {} : { distribution: expertLocalArchiveDistribution(engine.id) }),
            category_code: categoryCode,
            domain: 'experts',
            manifest_type: 'agent',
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
            model: '',
            systemPrompt: '',
            suggestedPrompts: [],
            ...(kind === 'local-execution' ? { executionRoute: 'host' as const } : {}),
          },
          implementationType: kind === 'local-execution' ? 'custom' : 'rig-rust',
          implementationKind: engine === null ? 'typed-local-provider' : engine.implementationKind,
          implementationProviderId: kind === 'local-execution' ? 'provider.harness.local' : 'provider.rig.rust',
          visibility: 'tenant',
          tags: ['expert', kind === 'conversation' ? 'conversation' : 'local-execution', division],
          allowedRoleCodes: [],
          requestedAt: nowIso(),
        };
        const created = await apis.managedAgents.create(body);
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

    async uploadExpertPackage(agentId, file, onProgress) {
      return requestExperts(async () => {
        if (uploadPort === undefined) {
          throw new EnterpriseAdminExpertsValidationError('The Drive upload service is not configured.');
        }
        if (!isEnterpriseExpertArchiveFile(file)) {
          throw new EnterpriseAdminExpertsValidationError('Local-execution experts only accept non-empty ZIP packages up to 512 MiB.');
        }
        const id = requiredText(agentId, 'agentId').trim();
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
          driveUri: `drive://spaces/${result.spaceId}/nodes/${result.nodeId}`,
          fileName: file.name,
          sizeBytes: String(file.size),
          checksum: await sha256(file),
          version: '1.0.0',
          installMode: 'extract' as const,
        };
      });
    },

    async attachExpertPackage(agentId, localPackage) {
      await requestExperts(async () => {
        await patchManagedAgent(agentId, (current) => {
          const existing = isObject(current.manifest?.distribution) ? current.manifest.distribution : {};
          return {
            manifest: {
              ...current.manifest,
              distribution: { ...existing, ...localPackage },
            },
          };
        });
      });
    },
  };
}
