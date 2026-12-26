import type {
  AgentAuditEvent,
  AgentCategoryBulkStatusRequest,
  AgentCategoryMoveRequest,
  AgentCategoryUpsertRequest,
  AgentCompositionSlotKind,
  AgentCompositionSlotRecord,
  AgentCompositionTargetModule,
  AgentImplementationKind,
  AgentImplementationType,
  AgentStatus,
  AgentVisibility,
  AuditAction,
  BulkAgentStatusRequest,
  CreateAgentCompositionSlotRequest,
  CreateAgentRequest,
  MediaToolConfigurationBody,
  MediaToolDirectoryEntry,
  SdkWorkPageData,
  SdkworkBackendClient,
  UpdateAgentCompositionSlotRequest,
  UpdateAgentRequest,
  UpdateAgentVisibilityPolicyRequest,
} from '@sdkwork/agents-backend-sdk';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';

export type EnterpriseAgentKind = 'conversation' | 'local-execution';
export type EnterpriseAgentStatus = AgentStatus;
export type EnterpriseAgentVisibility = AgentVisibility;

export interface EnterpriseAgentCategory {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  /** Free-form taxonomy attributes keyed by operator-defined names. */
  readonly attributes: Readonly<Record<string, string>>;
  readonly status: EnterpriseAgentStatus;
  readonly active: boolean;
  /** Optimistic-concurrency version the owning module requires on upsert. */
  readonly version: string;
}

/** Lifecycle values a category command may write; `deleted` is server-owned. */
export type EnterpriseAgentCategoryLifecycleStatus = Exclude<EnterpriseAgentStatus, 'deleted'>;

/**
 * Console command for `agentCategories.update` (the owning module's PUT
 * upsert): the same operation creates a new category and replaces an
 * existing one, so `name` is always required and omitted collection fields
 * clear the stored value. Callers round-trip the current row for toggles.
 */
export interface EnterpriseAgentCategoryUpsertCommand {
  readonly name: string;
  readonly description?: string;
  readonly parentId?: string | null;
  readonly sortOrder?: number;
  readonly iconRef?: string | null;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly status?: EnterpriseAgentCategoryLifecycleStatus;
  readonly expectedVersion?: string | null;
}

/** Neighbour direction for `agentCategories.move`. */
export type EnterpriseAgentCategoryMoveDirection = 'up' | 'down';

/** Outcome of `agentCategories.bulkStatus`. */
export interface EnterpriseAgentCategoryBulkStatusResult {
  readonly updatedCount: number;
  readonly sourceStatus: EnterpriseAgentStatus;
  readonly targetStatus: EnterpriseAgentStatus;
}

export interface EnterpriseAgentAdvancedConfig {
  readonly webSearch: boolean;
  readonly vectorMemory: boolean;
  readonly longTermMemory: boolean;
  readonly showSuggestedPrompts: boolean;
  readonly maxTokens: number;
}

export interface EnterpriseAgentConfig {
  readonly name: string;
  readonly description: string;
  readonly categoryCode: string;
  readonly avatar: string;
  /** Catalog cover image reference (`drive://…` or an external URL); empty when unset. */
  readonly coverImage: string;
  /** Ordered catalog screenshots (at most 8), each a Drive locator or external URL. */
  readonly screenshots: readonly string[];
  readonly model: string;
  readonly systemPrompt: string;
  readonly temperature: number;
  readonly knowledgeBaseIds: readonly string[];
  /** Knowledge retrieval depth projected from the knowledge composition slot policy. */
  readonly knowledgeTopK: number | null;
  /** Minimum retrieval score projected from the knowledge composition slot policy. */
  readonly knowledgeMinScore: number | null;
  readonly toolIds: readonly string[];
  readonly skillIds: readonly string[];
  /** MCP server keys attached through `mcp` composition slots. */
  readonly mcpServerKeys: readonly string[];
  /** Voice ids preserved verbatim; no voice catalog is served on this surface. */
  readonly voiceIds: readonly string[];
  /** Memory space attached through the fixed memory composition slot; empty when none. */
  readonly memorySpaceId: string;
  readonly welcomeMessage: string;
  readonly suggestedPrompts: readonly string[];
  /** User tags excluding the managed category tag, which is derived from `categoryCode`. */
  readonly tags: readonly string[];
  /** Role codes restricting reachability; governance edits ride the update payload. */
  readonly allowedRoleCodes: readonly string[];
  readonly visibility: EnterpriseAgentVisibility;
  readonly executionRoute: 'in_process' | 'cloud' | 'host';
  readonly memoryEnabled: boolean;
  readonly runtimeEngine: string;
  readonly debugMode: boolean;
  readonly jsonMode: boolean;
  readonly advanced: EnterpriseAgentAdvancedConfig;
}

export interface EnterpriseAgent {
  readonly id: string;
  readonly agentId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly kind: EnterpriseAgentKind;
  readonly implementationType: AgentImplementationType;
  readonly implementationKind: AgentImplementationKind;
  readonly implementationProviderId: string | null;
  readonly status: EnterpriseAgentStatus;
  readonly visibility: EnterpriseAgentVisibility;
  readonly version: string;
  readonly tags: readonly string[];
  readonly manifest: Readonly<Record<string, unknown>>;
  readonly managementProfile: Readonly<Record<string, unknown>>;
  readonly config: EnterpriseAgentConfig;
  readonly updatedAt: string;
  readonly createdAt: string;
  readonly localPackage: EnterpriseAgentLocalPackage | null;
}

export interface EnterpriseAgentLocalPackage {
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

export interface EnterpriseAgentListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly status?: EnterpriseAgentStatus;
  readonly signal?: AbortSignal;
}

/** Server-side filter scope for the tenant-wide agent summary. */
export interface EnterpriseAgentSummaryQuery {
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly status?: EnterpriseAgentStatus;
  readonly signal?: AbortSignal;
}

/** Counts of every agent matching the filters, independent of pagination. */
export interface EnterpriseAgentSummary {
  readonly total: number;
  readonly active: number;
  readonly localExecution: number;
  readonly archived: number;
}

export interface EnterpriseAgentPage {
  readonly items: readonly EnterpriseAgent[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface EnterpriseAgentCreateCommand {
  readonly name: string;
  readonly description?: string;
  readonly categoryCode?: string;
  readonly kind?: EnterpriseAgentKind;
  /** Harness engine for local-execution agents; ignored for conversation agents. */
  readonly runtimeEngine?: string;
  readonly visibility?: EnterpriseAgentVisibility;
}

/** Tenant-wide (optionally category-scoped) status flip over `agents.bulkStatus`. */
export interface EnterpriseAgentBulkStatusCommand {
  readonly targetStatus: EnterpriseAgentStatus;
  readonly categoryCode?: string;
}

/** Outcome counts of one bulk status command; per-agent failures stay server-side. */
export interface EnterpriseAgentBulkStatusResult {
  readonly total: number;
  readonly succeeded: number;
  readonly failed: number;
}

/** Console projection of the agent catalog role-visibility policy (`agents.visibilityPolicy`). */
export interface EnterpriseAgentVisibilityPolicy {
  readonly roleRestrictionEnabled: boolean;
  readonly version: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

export interface EnterpriseAgentUpdateCommand {
  readonly config: EnterpriseAgentConfig;
  readonly expectedVersion: string;
  readonly localPackage?: EnterpriseAgentLocalPackage;
}

export interface EnterpriseAgentPreviewResult {
  readonly sessionId: string;
  readonly text: string;
}

/**
 * One row of the global admin media-tool directory with the tenant configuration applied.
 * Optional directory fields are projected honestly: an absent value maps to `null` (or `false`
 * for the configuration flags) instead of being guessed.
 */
export interface EnterpriseAdminMediaTool {
  readonly toolId: string;
  readonly category: string;
  readonly name: string;
  readonly displayName: string;
  readonly version: string | null;
  readonly description: string;
  readonly enabled: boolean;
  readonly saveToDriveDefault: boolean;
  readonly configured: boolean;
  readonly sideEffectLevel: string | null;
  readonly timeoutMs: number | null;
}

/** Tenant configuration command accepted by {@link EnterpriseAdminAgentsService.updateMediaTool}. */
export interface EnterpriseAdminMediaToolUpdateCommand {
  readonly enabled: boolean;
  readonly saveToDriveDefault?: boolean;
}

/** One audit event recorded by the owning sdkwork-agents module for one managed agent. */
export interface EnterpriseAdminAgentAuditEvent {
  readonly eventId: string;
  readonly eventType: string;
  readonly severity: string;
  readonly payload: string;
  readonly occurredAt: string;
}

/** One cursor page of agent audit events; `total` is only present when the backend reports it. */
export interface EnterpriseAdminAgentAuditPage {
  readonly items: readonly EnterpriseAdminAgentAuditEvent[];
  readonly nextCursor: string | null;
  readonly total: number | null;
}

/** Cursor query accepted by {@link EnterpriseAdminAgentsService.listAuditEvents}. */
export interface EnterpriseAdminAgentAuditQuery {
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly action?: string;
  readonly from?: string;
  readonly to?: string;
  readonly signal?: AbortSignal;
}

/**
 * Generated Agents SDK surface consumed by {@link createEnterpriseAdminAgentsService}.
 * In addition to managed agents and categories this covers the global admin media-tool directory
 * (`tools.list`/`tools.update`) and per-agent audit events (`auditEvents.list`); no other transport
 * is permitted.
 */
export interface EnterpriseAdminAgentsApis {
  readonly agents: Pick<SdkworkBackendClient['ai']['agents'], 'list' | 'create' | 'retrieve' | 'update' | 'restore'> & {
    readonly summary: Pick<SdkworkBackendClient['ai']['agents']['summary'], 'retrieve'>;
    readonly status: Pick<SdkworkBackendClient['ai']['agents']['status'], 'create'>;
    readonly bulkStatus: SdkworkBackendClient['ai']['agents']['bulkStatus'];
    readonly visibilityPolicy: Pick<SdkworkBackendClient['ai']['agents']['visibilityPolicy'], 'retrieve' | 'update'>;
    readonly sessions: Pick<SdkworkBackendClient['ai']['agents']['sessions'], 'create'>;
    readonly turns: Pick<SdkworkBackendClient['ai']['agents']['turns'], 'stream'>;
  };
  readonly categories: Pick<SdkworkBackendClient['ai']['agentCategories'], 'list' | 'update' | 'delete' | 'move'> & {
    readonly bulkStatus: SdkworkBackendClient['ai']['agentCategories']['bulkStatus'];
  };
  readonly tools: Pick<SdkworkBackendClient['ai']['agents']['tools'], 'list' | 'update'>;
  readonly auditEvents: Pick<SdkworkBackendClient['ai']['agents']['auditEvents'], 'list'>;
  /**
   * Composition slots carrying memory attachment, MCP servers, and the knowledge
   * retrieval policy. Optional so older compositions keep working: without it
   * those projections stay empty and no slot sync runs on save.
   */
  readonly compositionSlots?: Pick<SdkworkBackendClient['ai']['agents']['compositionSlots'], 'list' | 'create' | 'update' | 'delete'>;
}

export interface EnterpriseAdminAgentsService {
  list(query: EnterpriseAgentListQuery): Promise<EnterpriseAgentPage>;
  /** Tenant-wide agent counts matching the same filters as {@link list}. */
  retrieveAgentSummary(query: EnterpriseAgentSummaryQuery): Promise<EnterpriseAgentSummary>;
  retrieve(agentId: string, signal?: AbortSignal): Promise<EnterpriseAgent>;
  create(command: EnterpriseAgentCreateCommand): Promise<EnterpriseAgent>;
  update(agentId: string, command: EnterpriseAgentUpdateCommand): Promise<EnterpriseAgent>;
  archive(agentId: string, expectedVersion: string): Promise<EnterpriseAgent>;
  restore(agentId: string, expectedVersion: string): Promise<EnterpriseAgent>;
  setStatus(agentId: string, status: 'active' | 'disabled', expectedVersion: string): Promise<EnterpriseAgent>;
  /** Flips every agent in scope (all tenant agents, or one category) in one backend command. */
  bulkSetStatus(command: EnterpriseAgentBulkStatusCommand): Promise<EnterpriseAgentBulkStatusResult>;
  retrieveVisibilityPolicy(signal?: AbortSignal): Promise<EnterpriseAgentVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<EnterpriseAgentVisibilityPolicy>;
  /**
   * Tenant agent categories, fully administered on the categories tab:
   * create/edit through the owning module's upsert, soft-delete, sibling
   * move, per-row enable/disable (upsert round-trip), and tenant-wide bulk
   * flips through `agentCategories.bulkStatus`.
   */
  listCategories(signal?: AbortSignal): Promise<readonly EnterpriseAgentCategory[]>;
  /** Creates one category through the `agentCategories.update` upsert. */
  createCategory(categoryCode: string, command: EnterpriseAgentCategoryUpsertCommand): Promise<EnterpriseAgentCategory>;
  /** Replaces one category through the `agentCategories.update` upsert. */
  updateCategory(categoryCode: string, command: EnterpriseAgentCategoryUpsertCommand): Promise<EnterpriseAgentCategory>;
  /** Soft-deletes one category through `agentCategories.delete`. */
  deleteCategory(categoryCode: string): Promise<void>;
  /** Swaps one category with its previous/next sibling through `agentCategories.move`. */
  moveCategory(categoryCode: string, direction: EnterpriseAgentCategoryMoveDirection): Promise<void>;
  /** Tenant-wide flip: `active` enables every disabled category; `disabled` disables every active one. */
  setCategoriesStatus(status: 'active' | 'disabled'): Promise<EnterpriseAgentCategoryBulkStatusResult>;
  /** Lists the global admin media-tool directory with the current tenant configuration applied. */
  listMediaTools(signal?: AbortSignal): Promise<readonly EnterpriseAdminMediaTool[]>;
  /** Updates one media tool tenant configuration and returns the replaced directory entry. */
  updateMediaTool(toolId: string, command: EnterpriseAdminMediaToolUpdateCommand): Promise<EnterpriseAdminMediaTool>;
  /** Lists one cursor page of audit events recorded for one managed agent, newest first. */
  listAuditEvents(agentId: string, query: EnterpriseAdminAgentAuditQuery): Promise<EnterpriseAdminAgentAuditPage>;
  uploadLocalPackage(agentId: string, file: File, signal?: AbortSignal, onProgress?: (ratio: number) => void): Promise<EnterpriseAgentLocalPackage>;
  preview(agentId: string, content: string, sessionId?: string, signal?: AbortSignal): Promise<EnterpriseAgentPreviewResult>;
}

export type EnterpriseAdminAgentsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

/**
 * Typed Agents backend-admin failures.
 *
 * User-facing copy is resolved from the stable typed `code` by the console error
 * mapping (`consoleErrors.ts` in the shell); the `message` payload is an English
 * developer diagnostic and MUST NOT be rendered to users. Keeping these
 * diagnostics locale-neutral is required by `I18N_SPEC.md` §1/§8 and the shell
 * `i18nParity` gate.
 */
export class EnterpriseAdminAgentsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_AGENTS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminAgentsValidationError';
  }
}

export class EnterpriseAdminAgentsServiceError extends Error {
  readonly code: EnterpriseAdminAgentsServiceErrorCode;

  constructor(code: EnterpriseAdminAgentsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminAgentsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAgentsValidationError(`Agents response is missing a valid field: ${field}`);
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

function requiredBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new EnterpriseAdminAgentsValidationError(`Agents response is missing a valid field: ${field}`);
  }
  return value;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function optionalNumberOrNull(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim().length > 0 ? Number(value.trim()) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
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
    if (typeof entry === 'string') record[key] = entry;
  }
  return record;
}

const AGENT_CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const AGENT_CATEGORY_LIFECYCLES: readonly EnterpriseAgentCategoryLifecycleStatus[] = ['draft', 'active', 'disabled', 'archived'];

function validatedCategoryCode(value: string): string {
  const code = typeof value === 'string' ? value.trim() : '';
  if (!AGENT_CATEGORY_CODE_PATTERN.test(code)) {
    throw new EnterpriseAdminAgentsValidationError('The agent category code has an invalid format.');
  }
  return code;
}

function categoryUpsertCommand(command: EnterpriseAgentCategoryUpsertCommand): AgentCategoryUpsertRequest {
  const name = typeof command.name === 'string' ? command.name.trim() : '';
  if (name.length === 0) {
    throw new EnterpriseAdminAgentsValidationError('The agent category name is required.');
  }
  const body: AgentCategoryUpsertRequest = { name };
  if (command.description !== undefined) body.description = command.description;
  if (command.parentId !== undefined) {
    body.parentId = command.parentId === null ? null : requiredText(command.parentId, 'parentId').trim();
  }
  // The owning HTTP contract requires sortOrder on every upsert.
  const sortOrder = command.sortOrder ?? 0;
  if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) {
    throw new EnterpriseAdminAgentsValidationError('The agent category sort order must be a non-negative whole number.');
  }
  body.sortOrder = sortOrder;
  if (command.iconRef !== undefined && command.iconRef !== null) body.iconRef = command.iconRef;
  if (command.tags !== undefined) body.tags = [...command.tags];
  if (command.attributes !== undefined) {
    const attributes: Record<string, string> = {};
    for (const [key, entry] of Object.entries(command.attributes)) {
      const attributeName = key.trim();
      if (attributeName.length === 0 || typeof entry !== 'string') {
        throw new EnterpriseAdminAgentsValidationError('Agent category attributes require a non-empty name and a text value.');
      }
      attributes[attributeName] = entry;
    }
    body.attributes = attributes;
  }
  if (command.status !== undefined) {
    if (!AGENT_CATEGORY_LIFECYCLES.includes(command.status)) {
      throw new EnterpriseAdminAgentsValidationError('The agent category status is not supported.');
    }
    body.status = command.status;
  }
  if (command.expectedVersion !== undefined) body.expectedVersion = command.expectedVersion;
  return body;
}

export function parseAgentCategoryBulkStatusResult(value: unknown): EnterpriseAgentCategoryBulkStatusResult {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent category bulk status response is not a valid object.');
  const updatedCount = value.updatedCount;
  if (typeof updatedCount !== 'number' || !Number.isSafeInteger(updatedCount) || updatedCount < 0) {
    throw new EnterpriseAdminAgentsValidationError('The agent category bulk status count is invalid.');
  }
  return {
    updatedCount,
    sourceStatus: categoryStatusValue(value.sourceStatus),
    targetStatus: categoryStatusValue(value.targetStatus),
  };
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

/**
 * Normalizes one generated Agents SDK failure into the typed enterprise-admin error model.
 * Unknown failures become a typed `SERVER_FAILED` error so callers never receive raw SDK exceptions.
 * Shared with the conversation-logs session service so both services map failures identically.
 */
export function toServiceError(reason: unknown): EnterpriseAdminAgentsValidationError | EnterpriseAdminAgentsServiceError {
  if (reason instanceof EnterpriseAdminAgentsValidationError || reason instanceof EnterpriseAdminAgentsServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch') || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminAgentsServiceError('AUTH_REQUIRED', 'The session has no valid access token. Sign in again and retry.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminAgentsServiceError('PERMISSION_DENIED', 'The current account is not allowed to manage agents.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminAgentsServiceError('NOT_FOUND', 'The agent does not exist or has been removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminAgentsServiceError('VALIDATION_FAILED', 'The agent configuration is invalid. Check the input and retry.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminAgentsServiceError('CONFLICT', 'The agent was updated by another operation. Refresh and retry.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminAgentsServiceError('NETWORK_FAILED', 'Could not reach the agents service. Check the network and retry.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminAgentsServiceError('TIMEOUT', 'The agents service timed out. Retry later.', reason);
  }
  return new EnterpriseAdminAgentsServiceError('SERVER_FAILED', 'The agents service is temporarily unavailable. Retry later.', reason);
}

/** Executes one generated Agents SDK operation and normalizes its failure through {@link toServiceError}. */
export async function requestAgents<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

function statusValue(value: unknown): EnterpriseAgentStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') return value;
  throw new EnterpriseAdminAgentsValidationError('The agent status is not supported.');
}

function visibilityValue(value: unknown): EnterpriseAgentVisibility {
  if (value === 'private' || value === 'organization' || value === 'tenant' || value === 'public') return value;
  throw new EnterpriseAdminAgentsValidationError('The agent visibility is not supported.');
}

function implementationTypeValue(value: unknown, fallback: AgentImplementationType): AgentImplementationType {
  return value === 'sdkwork-native' || value === 'rig-rust' || value === 'openai-agents' || value === 'langchain' || value === 'langgraph' || value === 'crewai' || value === 'autogen' || value === 'semantic-kernel' || value === 'custom'
    ? value
    : fallback;
}

function implementationKindValue(value: unknown, fallback: AgentImplementationKind): AgentImplementationKind {
  return value === 'manifest-only' || value === 'typed-local-provider' || value === 'process-adapter' || value === 'protocol-adapter'
    ? value
    : fallback;
}

function configFromRecord(value: unknown, manifest: Readonly<Record<string, unknown>>): EnterpriseAgentConfig {
  const profile = isObject(value) ? value : {};
  const advanced = isObject(manifest.enterprise_admin) ? manifest.enterprise_admin : {};
  const runtime = isObject(manifest.runtime) ? manifest.runtime : {};
  const executionRoute = profile.executionRoute;
  return {
    name: optionalText(profile.name),
    description: optionalText(profile.description),
    categoryCode: optionalText(profile.categoryId),
    avatar: optionalText(profile.avatar),
    coverImage: optionalText(profile.coverImage),
    screenshots: stringList(profile.screenshots).slice(0, 8),
    model: optionalText(profile.model),
    systemPrompt: optionalText(profile.systemPrompt),
    temperature: optionalNumber(profile.temperature, 0.7),
    knowledgeBaseIds: stringList(profile.knowledgeBaseIds),
    knowledgeTopK: null,
    knowledgeMinScore: null,
    toolIds: stringList(profile.toolIds),
    skillIds: stringList(profile.skillIds),
    mcpServerKeys: [],
    voiceIds: stringList(profile.voiceIds),
    memorySpaceId: '',
    welcomeMessage: optionalText(profile.welcomeMessage),
    suggestedPrompts: stringList(profile.suggestedPrompts),
    tags: [],
    allowedRoleCodes: [],
    visibility: 'private',
    executionRoute: executionRoute === 'cloud' || executionRoute === 'host' ? executionRoute : 'in_process',
    memoryEnabled: optionalBoolean(profile.memoryEnabled, true),
    runtimeEngine: optionalText(runtime.engine) || 'openclaw',
    debugMode: optionalBoolean(profile.debugMode),
    jsonMode: optionalBoolean(profile.jsonMode),
    advanced: {
      webSearch: optionalBoolean(advanced.webSearch),
      vectorMemory: optionalBoolean(advanced.vectorMemory, true),
      longTermMemory: optionalBoolean(advanced.longTermMemory),
      showSuggestedPrompts: optionalBoolean(advanced.showSuggestedPrompts, true),
      maxTokens: Math.max(256, Math.min(32768, optionalNumber(advanced.maxTokens, 4096))),
    },
  };
}

function localPackageFromManifest(manifest: Readonly<Record<string, unknown>>): EnterpriseAgentLocalPackage | null {
  const distribution = manifest.distribution;
  if (!isObject(distribution) || distribution.kind !== 'archive' || typeof distribution.driveUri !== 'string') return null;
  return {
    kind: 'archive',
    format: 'zip',
    ...(typeof distribution.archiveRef === 'string' ? { archiveRef: distribution.archiveRef } : {}),
    driveUri: distribution.driveUri,
    fileName: optionalText(distribution.fileName),
    sizeBytes: optionalText(distribution.sizeBytes),
    checksum: typeof distribution.checksum === 'string' ? distribution.checksum : null,
    ...(typeof distribution.version === 'string' ? { version: distribution.version } : {}),
    ...(typeof distribution.entrypoint === 'string' ? { entrypoint: distribution.entrypoint } : {}),
    ...(distribution.installMode === 'extract' ? { installMode: distribution.installMode } : {}),
  };
}

export function parseEnterpriseAgent(value: unknown): EnterpriseAgent {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent response is not a valid object.');
  const manifest = isObject(value.manifest) ? value.manifest : {};
  const profileValue = value.managementProfile;
  const profile = isObject(profileValue) ? profileValue : {};
  const config = configFromRecord({
    ...profile,
    name: value.displayName,
    description: value.description,
  }, manifest);
  const kind = manifest.agent_kind === 'local-execution' ? 'local-execution' : 'conversation';
  const local = kind === 'local-execution';
  return {
    id: requiredText(value.id, 'id'),
    agentId: requiredText(value.agentId, 'agentId'),
    code: requiredText(value.code, 'code'),
    name: requiredText(value.displayName, 'displayName'),
    description: optionalText(value.description),
    kind,
    implementationType: implementationTypeValue(value.implementationType, local ? 'custom' : 'rig-rust'),
    implementationKind: implementationKindValue(value.implementationKind, local ? 'process-adapter' : 'typed-local-provider'),
    implementationProviderId: typeof value.implementationProviderId === 'string'
      ? value.implementationProviderId
      : null,
    status: statusValue(value.status),
    visibility: visibilityValue(value.visibility),
    version: requiredText(value.version, 'version'),
    tags: stringList(value.tags),
    manifest,
    managementProfile: profile,
    config: {
      ...config,
      visibility: visibilityValue(value.visibility),
      tags: stringList(value.tags).filter((tag) => tag !== config.categoryCode),
      allowedRoleCodes: stringList(value.allowedRoleCodes),
    },
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    localPackage: localPackageFromManifest(manifest),
  };
}

export function parseAgentVisibilityPolicy(value: unknown): EnterpriseAgentVisibilityPolicy {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent visibility policy response is not a valid object.');
  if (typeof value.roleRestrictionEnabled !== 'boolean') {
    throw new EnterpriseAdminAgentsValidationError('The agent visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: value.roleRestrictionEnabled,
    version: requiredText(value.version, 'version'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    updatedBy: requiredText(value.updatedBy, 'updatedBy'),
  };
}

function categoryStatusValue(value: unknown): EnterpriseAgentStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('The agent category lifecycle status is not supported.');
}

export function parseAgentCategory(value: unknown): EnterpriseAgentCategory {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent category response is not a valid object.');
  const status = categoryStatusValue(value.lifecycleStatus);
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.categoryCode, 'categoryCode'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    parentId: typeof value.parentId === 'string' ? value.parentId : null,
    sortOrder: optionalNumber(value.sortOrder, 0),
    iconRef: nullableText(value.iconRef),
    tags: stringList(value.tags),
    attributes: stringRecord(value.attributes),
    status,
    active: status === 'active',
    version: requiredText(value.version, 'version'),
  };
}

function parseCategory(value: unknown): EnterpriseAgentCategory {
  return parseAgentCategory(value);
}

function parseMediaTool(value: unknown): EnterpriseAdminMediaTool {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The media tool directory entry is not a valid object.');
  return {
    toolId: requiredText(value.toolId, 'toolId'),
    category: requiredText(value.category, 'category'),
    name: requiredText(value.name, 'name'),
    displayName: requiredText(value.displayName, 'displayName'),
    version: nullableText(value.version),
    description: optionalText(value.description),
    enabled: requiredBoolean(value.enabled, 'enabled'),
    saveToDriveDefault: optionalBoolean(value.saveToDriveDefault),
    configured: optionalBoolean(value.configured),
    sideEffectLevel: nullableText(value.sideEffectLevel),
    timeoutMs: optionalNumberOrNull(value.timeoutMs),
  };
}

function parseMediaToolDirectory(value: unknown): readonly EnterpriseAdminMediaTool[] {
  if (!Array.isArray(value)) throw new EnterpriseAdminAgentsValidationError('The media tool directory response is not a valid list.');
  return value.map(parseMediaTool);
}

const AUDIT_MAX_PAGE_SIZE = 200;
const AUDIT_ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/u;

function auditActionValue(value: unknown): AuditAction | null {
  return value === 'created' || value === 'updated' || value === 'deleted' || value === 'restored'
    || value === 'started' || value === 'completed' || value === 'failed' || value === 'cancelled'
    || value === 'status_changed' || value === 'provider_binding_changed'
    ? value
    : null;
}

function isoTimestampValue(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new EnterpriseAdminAgentsValidationError(`The agent audit event query requires an ISO timestamp for ${field}.`);
  }
  const timestamp = value.trim();
  if (!AUDIT_ISO_TIMESTAMP.test(timestamp) || Number.isNaN(Date.parse(timestamp))) {
    throw new EnterpriseAdminAgentsValidationError(`The agent audit event query requires an ISO timestamp for ${field}.`);
  }
  return timestamp;
}

function auditPageSizeValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > AUDIT_MAX_PAGE_SIZE) {
    throw new EnterpriseAdminAgentsValidationError(`The agent audit event query requires a page size between 1 and ${AUDIT_MAX_PAGE_SIZE}.`);
  }
  return value;
}

function pageCursor(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new EnterpriseAdminAgentsValidationError('The agent audit event pagination cursor is invalid.');
  const cursor = value.trim();
  return cursor.length > 0 ? cursor : null;
}

function pageTotal(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const total = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim().length > 0 ? Number(value.trim()) : Number.NaN;
  if (!Number.isSafeInteger(total) || total < 0) throw new EnterpriseAdminAgentsValidationError('The agent audit event pagination total is invalid.');
  return total;
}

function parseAgentAuditEvent(value: unknown): EnterpriseAdminAgentAuditEvent {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent audit event row is not a valid object.');
  return {
    eventId: requiredText(value.eventId, 'eventId'),
    eventType: requiredText(value.eventType, 'eventType'),
    severity: requiredText(value.severity, 'severity'),
    payload: requiredText(value.payload, 'payload'),
    occurredAt: requiredText(value.occurredAt, 'occurredAt'),
  };
}

function parseAgentAuditPage(value: unknown): EnterpriseAdminAgentAuditPage {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent audit event response is not a valid object.');
  const items = value.items;
  if (!Array.isArray(items)) throw new EnterpriseAdminAgentsValidationError('The agent audit event response is missing its items.');
  const pageInfo = isObject(value.pageInfo) ? value.pageInfo : {};
  return {
    items: items.map(parseAgentAuditEvent),
    nextCursor: pageCursor(pageInfo.nextCursor) ?? pageCursor(value.nextCursor),
    total: pageTotal(pageInfo.totalItems),
  };
}

function toPage<T, R>(value: SdkWorkPageData & { items: T[] }, parse: (entry: T) => R, query: EnterpriseAgentListQuery): { items: readonly R[]; total: number; page: number; pageSize: number } {
  const page = value.pageInfo.page ?? query.page;
  const pageSize = value.pageInfo.pageSize ?? query.pageSize;
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) throw new EnterpriseAdminAgentsValidationError('The agent pagination metadata is invalid.');
  return { items: value.items.map(parse), total, page, pageSize };
}

/** Parses one int64-string aggregate counter while keeping it a safe JS integer. */
function summaryCount(value: string, field: string): number {
  if (!/^\d+$/u.test(value)) {
    throw new EnterpriseAdminAgentsValidationError(`The agent summary ${field} count is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminAgentsValidationError(`The agent summary ${field} count exceeds the supported range.`);
  }
  return parsed;
}

function parseEnterpriseAgentSummary(value: {
  readonly total: string;
  readonly active: string;
  readonly localExecution: string;
  readonly archived: string;
}): EnterpriseAgentSummary {
  return {
    total: summaryCount(value.total, 'total'),
    active: summaryCount(value.active, 'active'),
    localExecution: summaryCount(value.localExecution, 'localExecution'),
    archived: summaryCount(value.archived, 'archived'),
  };
}

function conversationRuntime(): Readonly<Record<string, unknown>> {
  return {
    family: 'rig',
    engine: 'rig',
    implementation_kind: 'typed-local-provider',
    implementation_type: 'rig-rust',
    provider_id: 'provider.rig.rust',
    capabilities: ['model.chat', 'tool.invoke', 'knowledge.retrieve', 'memory.retrieve', 'session.resume'],
  };
}

/** One local Harness engine a local-execution agent archive can install under. */
export interface EnterpriseLocalAgentEngine {
  readonly id: string;
  /** Product label; rendered as-is in every locale. */
  readonly label: string;
  readonly implementationKind: 'process-adapter' | 'protocol-adapter';
  readonly archiveRef: string;
  readonly entrypoint: string;
}

/**
 * Local harness engines, mirroring the owning sdkwork-agents runtime catalog.
 * The manifest runtime and archive descriptor are derived from the chosen
 * engine, so the catalog lives beside the service that writes them.
 */
export const ENTERPRISE_LOCAL_AGENT_ENGINES: readonly EnterpriseLocalAgentEngine[] = [
  { id: 'openclaw', label: 'OpenClaw', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.openclaw', entrypoint: 'openclaw/manifest.json' },
  { id: 'workbuddy', label: 'WorkBuddy', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.workbuddy', entrypoint: 'workbuddy/manifest.json' },
  { id: 'codex', label: 'Codex CLI', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.codex-cli', entrypoint: 'codex/manifest.json' },
  { id: 'claude-code', label: 'Claude Code', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.claude-code', entrypoint: 'claude-code/manifest.json' },
  { id: 'gemini-cli', label: 'Gemini CLI', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.gemini-cli', entrypoint: 'gemini-cli/manifest.json' },
  { id: 'opencode', label: 'OpenCode', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.opencode', entrypoint: 'opencode/manifest.json' },
  { id: 'hermes', label: 'Hermes', implementationKind: 'process-adapter', archiveRef: 'archive.sdkwork.hermes-agent', entrypoint: 'hermes-agent/manifest.json' },
  { id: 'deepseek-harness', label: 'DeepSeek Harness', implementationKind: 'protocol-adapter', archiveRef: 'archive.sdkwork.deepseek-harness', entrypoint: 'deepseek-harness/manifest.json' },
];

export const ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID = 'openclaw';

export function findEnterpriseLocalAgentEngine(engineId: string | undefined): EnterpriseLocalAgentEngine {
  return ENTERPRISE_LOCAL_AGENT_ENGINES.find((engine) => engine.id === engineId)
    ?? ENTERPRISE_LOCAL_AGENT_ENGINES[0] as EnterpriseLocalAgentEngine;
}

function localRuntime(engineId: string): Readonly<Record<string, unknown>> {
  const engine = findEnterpriseLocalAgentEngine(engineId);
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

function localArchiveDistribution(engineId: string): Readonly<Record<string, unknown>> {
  const engine = findEnterpriseLocalAgentEngine(engineId);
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

/** Largest local-execution archive the platform accepts (512 MiB). */
export const ENTERPRISE_AGENT_ARCHIVE_MAX_BYTES = 512 * 1024 * 1024;

/** `accept` attribute for the archive file input. */
export const ENTERPRISE_AGENT_ARCHIVE_ACCEPT = '.zip,application/zip,application/x-zip-compressed';

/** True when the file is a non-empty zip within the size limit. */
export function isEnterpriseAgentArchiveFile(file: Pick<File, 'name' | 'size'>): boolean {
  return /\.zip$/iu.test(file.name) && file.size > 0 && file.size <= ENTERPRISE_AGENT_ARCHIVE_MAX_BYTES;
}

/** Human-readable archive size, or `null` when no size is recorded. */
export function formatEnterpriseAgentArchiveSize(sizeBytes: string | number | undefined): string | null {
  if (sizeBytes === undefined || sizeBytes === '') return null;
  const bytes = typeof sizeBytes === 'number' ? sizeBytes : Number(sizeBytes);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  const mebibyte = 1024 * 1024;
  return bytes >= mebibyte
    ? `${(bytes / mebibyte).toFixed(1)} MiB`
    : `${Math.max(1, Math.round(bytes / 1024))} KiB`;
}

/**
 * Fixed slot id of the one memory attachment an agent may carry. A per-space id
 * would let two attachments coexist; the owning console declares the same id.
 */
export const ENTERPRISE_AGENT_MEMORY_SLOT_ID = 'slot.agent.memory';

function businessId(name: string): string {
  const token = name.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 48) || 'managed';
  return `agent.pc.${token}.${crypto.randomUUID().replace(/-/gu, '').slice(0, 12)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function sha256(value: string | Blob): Promise<string> {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(await value.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((entry) => entry.toString(16).padStart(2, '0')).join('');
}

type SlotMemoryDirective =
  | { readonly kind: 'clear' }
  | { readonly kind: 'set'; readonly spaceId: string }
  | { readonly kind: 'preserve' };

interface DesiredCompositionSlot {
  readonly slotId: string;
  readonly slotKind: AgentCompositionSlotKind;
  readonly targetModule: AgentCompositionTargetModule;
  readonly targetRef: string;
  readonly policyJson: string;
}

const SLOT_MANAGED_KINDS: readonly AgentCompositionSlotKind[] = ['memory', 'knowledge', 'skill', 'tool', 'mcp'];

function slotIdForRef(targetRef: string): string {
  const normalized = targetRef.replace(/[^a-zA-Z0-9._-]+/gu, '-').replace(/^-+|-+$/gu, '');
  return `slot.${normalized || 'resource'}`;
}

function slotMemoryDirective(config: EnterpriseAgentConfig): SlotMemoryDirective {
  if (!config.memoryEnabled) return { kind: 'clear' };
  const spaceId = config.memorySpaceId.trim();
  return spaceId.length > 0 ? { kind: 'set', spaceId } : { kind: 'preserve' };
}

/**
 * The knowledge slot policy the turn runtime reads: `topK` (1–32) and
 * `minScore` (0–1), clamped so stale form state cannot produce a policy the
 * backend rejects. Absent values mean the platform defaults apply.
 */
function knowledgePolicyJson(config: EnterpriseAgentConfig): string {
  const policy: Record<string, number> = {};
  if (config.knowledgeTopK !== null && Number.isFinite(config.knowledgeTopK)) {
    policy.topK = Math.min(32, Math.max(1, Math.round(config.knowledgeTopK)));
  }
  if (config.knowledgeMinScore !== null && Number.isFinite(config.knowledgeMinScore)) {
    policy.minScore = Math.min(1, Math.max(0, config.knowledgeMinScore));
  }
  return Object.keys(policy).length > 0 ? JSON.stringify(policy) : '{}';
}

function buildDesiredCompositionSlots(config: EnterpriseAgentConfig, memory: SlotMemoryDirective): DesiredCompositionSlot[] {
  const slots: DesiredCompositionSlot[] = [];
  if (memory.kind === 'set') {
    slots.push({
      slotId: ENTERPRISE_AGENT_MEMORY_SLOT_ID,
      slotKind: 'memory',
      targetModule: 'memory',
      targetRef: memory.spaceId,
      policyJson: '{}',
    });
  }
  const knowledgePolicy = knowledgePolicyJson(config);
  for (const knowledgeId of config.knowledgeBaseIds) {
    const targetRef = knowledgeId.startsWith('kb.') ? knowledgeId : `kb.space.${knowledgeId}`;
    slots.push({
      slotId: slotIdForRef(targetRef),
      slotKind: 'knowledge',
      targetModule: 'knowledgebase',
      targetRef,
      policyJson: knowledgePolicy,
    });
  }
  for (const skillId of config.skillIds) {
    const targetRef = skillId.startsWith('skill.') ? skillId : `skill.${skillId}`;
    slots.push({
      slotId: slotIdForRef(targetRef),
      slotKind: 'skill',
      targetModule: 'skills',
      targetRef,
      policyJson: '{}',
    });
  }
  for (const toolId of config.toolIds) {
    const targetRef = toolId.includes('.') ? toolId : `tool.${toolId}`;
    slots.push({
      slotId: slotIdForRef(targetRef),
      slotKind: 'tool',
      targetModule: 'tools',
      targetRef,
      policyJson: '{}',
    });
  }
  for (const serverKey of config.mcpServerKeys) {
    slots.push({
      slotId: slotIdForRef(`mcp.${serverKey}`),
      slotKind: 'mcp',
      targetModule: 'mcp',
      targetRef: serverKey,
      policyJson: '{}',
    });
  }
  return slots;
}

/** Reads the retrieval settings back out of one knowledge slot policy document. */
function parseKnowledgeSlotPolicy(policyJson: string): { readonly topK: number | null; readonly minScore: number | null } {
  try {
    const parsed: unknown = JSON.parse(policyJson);
    if (!isObject(parsed)) return { topK: null, minScore: null };
    const topK = optionalNumber(parsed.topK, Number.NaN);
    const minScore = optionalNumber(parsed.minScore, Number.NaN);
    return {
      topK: Number.isFinite(topK) ? Math.min(32, Math.max(1, Math.round(topK))) : null,
      minScore: Number.isFinite(minScore) ? Math.min(1, Math.max(0, minScore)) : null,
    };
  } catch {
    return { topK: null, minScore: null };
  }
}

interface CompositionSlotProjection {
  readonly memorySpaceId: string;
  readonly mcpServerKeys: readonly string[];
  readonly knowledgeTopK: number | null;
  readonly knowledgeMinScore: number | null;
}

function projectCompositionSlots(slots: readonly AgentCompositionSlotRecord[]): CompositionSlotProjection {
  const memory = slots.find((slot) => slot.enabled && slot.slotId === ENTERPRISE_AGENT_MEMORY_SLOT_ID)
    ?? slots.find((slot) => slot.enabled && slot.slotKind === 'memory');
  const knowledge = slots.find((slot) => slot.enabled && slot.slotKind === 'knowledge');
  const policy = knowledge === undefined
    ? { topK: null, minScore: null }
    : parseKnowledgeSlotPolicy(knowledge.policyJson);
  return {
    memorySpaceId: memory?.targetRef ?? '',
    mcpServerKeys: slots.filter((slot) => slot.enabled && slot.slotKind === 'mcp').map((slot) => slot.targetRef),
    knowledgeTopK: policy.topK,
    knowledgeMinScore: policy.minScore,
  };
}

type CompositionSlotApis = NonNullable<EnterpriseAdminAgentsApis['compositionSlots']>;

/**
 * Batch-diff sync of the slots this console manages (memory, knowledge, skill,
 * tool, mcp) after an agent update — the same reconciliation the owning
 * console runs on save. Prompt/drive/document slots are never touched, and a
 * truncated slot listing suppresses deletions so an unseen page cannot be
 * wiped by a partial view. A listing failure only fails the save when the
 * operator actually requested attachments, so agents without any keep saving
 * on deployments whose composition route is unavailable.
 */
async function syncCompositionSlots(
  apis: CompositionSlotApis,
  agentId: string,
  config: EnterpriseAgentConfig,
): Promise<string> {
  const memory = slotMemoryDirective(config);
  const desired = buildDesiredCompositionSlots(config, memory);
  let existing: readonly AgentCompositionSlotRecord[];
  let truncated = false;
  try {
    const page = await apis.list(agentId);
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
      if (desiredIds.has(item.slotId) || !SLOT_MANAGED_KINDS.includes(item.slotKind)) continue;
      // A caller that did not edit the memory must not silently detach one.
      if (item.slotId === ENTERPRISE_AGENT_MEMORY_SLOT_ID && memory.kind === 'preserve') continue;
      await apis.delete(agentId, item.slotId);
    }
  }
  const existingById = new Map(existing.map((item) => [item.slotId, item]));
  for (const [index, slot] of desired.entries()) {
    const current = existingById.get(slot.slotId);
    if (current !== undefined) {
      const knowledgePolicyChanged = slot.slotKind === 'knowledge' && current.policyJson !== slot.policyJson;
      if (current.targetRef !== slot.targetRef || !current.enabled || knowledgePolicyChanged) {
        const body: UpdateAgentCompositionSlotRequest = {
          slotKind: slot.slotKind,
          targetModule: slot.targetModule,
          targetRef: slot.targetRef,
          priority: index + 1,
          enabled: true,
          ...(slot.slotKind === 'knowledge' ? { policyJson: slot.policyJson } : {}),
          requestedAt: nowIso(),
        };
        await apis.update(agentId, slot.slotId, body);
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
    await apis.create(agentId, body);
  }
  if (memory.kind === 'set') return memory.spaceId;
  if (memory.kind === 'clear') return '';
  return existing.find((slot) => slot.enabled && slot.slotId === ENTERPRISE_AGENT_MEMORY_SLOT_ID)?.targetRef ?? '';
}

/** Best-effort slot projection for reads: a slot failure never hides the agent. */
async function projectSlotsForAgent(
  apis: CompositionSlotApis | undefined,
  agentId: string,
): Promise<CompositionSlotProjection> {
  const empty: CompositionSlotProjection = { memorySpaceId: '', mcpServerKeys: [], knowledgeTopK: null, knowledgeMinScore: null };
  if (apis === undefined) return empty;
  try {
    const page = await apis.list(agentId);
    return projectCompositionSlots(page.items);
  } catch {
    return empty;
  }
}

export function createEnterpriseAdminAgentsService(
  apis: EnterpriseAdminAgentsApis,
  uploadPort?: DriveUploadPort,
): EnterpriseAdminAgentsService {
  return {
    async list(query) {
      return requestAgents(async () => {
        const result = await apis.agents.list({
          page: query.page,
          pageSize: query.pageSize,
          includeDeleted: false,
          ...(query.keyword?.trim() ? { q: query.keyword.trim() } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
          ...(query.status ? { status: query.status } : {}),
        }, { ...(query.signal ? { signal: query.signal } : {}) });
        const page = toPage(result, parseEnterpriseAgent, query);
        return { items: page.items, total: page.total, page: page.page, pageSize: page.pageSize };
      });
    },

    async retrieveAgentSummary(query) {
      return requestAgents(async () => {
        const result = await apis.agents.summary.retrieve({
          ...(query.keyword?.trim() ? { q: query.keyword.trim() } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
          ...(query.status ? { status: query.status } : {}),
        }, { ...(query.signal ? { signal: query.signal } : {}) });
        return parseEnterpriseAgentSummary(result);
      });
    },

    async retrieve(agentId, signal) {
      return requestAgents(async () => {
        const id = requiredText(agentId, 'agentId');
        const agent = parseEnterpriseAgent(await apis.agents.retrieve(id, signal ? { signal } : undefined));
        const projection = await projectSlotsForAgent(apis.compositionSlots, id);
        return { ...agent, config: { ...agent.config, ...projection } };
      });
    },

    async create(command) {
      return requestAgents(async () => {
        const name = requiredText(command.name, 'displayName').trim();
        const agentId = businessId(name);
        const kind = command.kind ?? 'conversation';
        const categoryCode = command.categoryCode?.trim() ?? '';
        const engine = findEnterpriseLocalAgentEngine(command.runtimeEngine);
        const body: CreateAgentRequest = {
          agentId,
          code: agentId,
          displayName: name,
          description: command.description?.trim() || null,
          // Kernel manifest fields first, in canonical order: the owning
          // backend parses the manifest with first-match key extraction, so
          // nested extension keys (distribution.version) must not shadow them.
          manifest: {
            schema_version: '1.0.0',
            manifest_type: 'agent',
            agent_id: agentId,
            name: agentId,
            display_name: name,
            description: command.description?.trim() ?? '',
            version: '0.1.0',
            domain: 'intelligence',
            required_capabilities: kind === 'local-execution' ? [] : [{ capability_id: 'model.chat' }],
            optional_capabilities: [],
            event_families: ['agent.lifecycle'],
            owner: { name: 'sdkwork' },
            status: 'active',
            agent_kind: kind,
            runtime: kind === 'local-execution' ? localRuntime(engine.id) : conversationRuntime(),
            ...(kind === 'local-execution' ? { distribution: localArchiveDistribution(engine.id) } : {}),
            ...(categoryCode ? { category_code: categoryCode } : {}),
            enterprise_admin: {},
          },
          managementProfile: {
            ...(categoryCode ? { categoryId: categoryCode } : {}),
            suggestedPrompts: [],
            ...(kind === 'local-execution' ? { executionRoute: 'host' } : {}),
          },
          implementationType: kind === 'local-execution' ? 'custom' : 'rig-rust',
          implementationKind: kind === 'local-execution' ? engine.implementationKind : 'typed-local-provider',
          implementationProviderId: kind === 'local-execution' ? 'provider.harness.local' : 'provider.rig.rust',
          visibility: command.visibility ?? 'private',
          tags: categoryCode ? [categoryCode] : [],
          allowedRoleCodes: [],
          requestedAt: nowIso(),
        };
        return parseEnterpriseAgent(await apis.agents.create(body));
      });
    },

    async update(agentId, command) {
      return requestAgents(async () => {
        const id = requiredText(agentId, 'agentId');
        const current = parseEnterpriseAgent(await apis.agents.retrieve(id));
        const config = command.config;
        const categoryCode = config.categoryCode.trim();
        const model = config.model.trim();
        const systemPrompt = config.systemPrompt;
        const welcomeMessage = config.welcomeMessage;
        const manifest = Object.fromEntries(Object.entries(current.manifest).filter(([key]) => key !== 'category_code'));
        const managementProfile = Object.fromEntries(Object.entries(current.managementProfile).filter(
          ([key]) => key !== 'categoryId'
            && key !== 'avatar'
            && key !== 'coverImage'
            && key !== 'screenshots'
            && key !== 'voiceIds'
            && key !== 'model'
            && key !== 'systemPrompt'
            && key !== 'welcomeMessage',
        ));
        const runtimeEngine = config.runtimeEngine.trim() || 'openclaw';
        const runtime = current.kind === 'local-execution' ? localRuntime(runtimeEngine) : conversationRuntime();
        const runtimeChanged = current.kind === 'local-execution' && runtimeEngine !== current.config.runtimeEngine;
        const distribution = command.localPackage === undefined
          ? runtimeChanged ? localArchiveDistribution(runtimeEngine) : current.manifest.distribution
          : {
              ...(runtimeChanged
                ? localArchiveDistribution(runtimeEngine)
                : isObject(current.manifest.distribution) ? current.manifest.distribution : {}),
              ...command.localPackage,
            };
        const body: UpdateAgentRequest = {
          displayName: requiredText(config.name, 'displayName').trim(),
          description: config.description.trim() || null,
          manifest: {
            ...manifest,
            agent_id: current.agentId,
            name: current.agentId,
            display_name: config.name.trim(),
            description: config.description.trim(),
            agent_kind: current.kind,
            runtime,
            ...(categoryCode ? { category_code: categoryCode } : {}),
            ...(current.kind === 'local-execution'
              ? { distribution: distribution ?? localArchiveDistribution(config.runtimeEngine) }
              : {}),
            enterprise_admin: config.advanced,
          },
          managementProfile: {
            ...managementProfile,
            ...(config.avatar ? { avatar: config.avatar } : {}),
            ...(config.coverImage.trim() ? { coverImage: config.coverImage.trim() } : {}),
            ...(config.screenshots.length > 0 ? { screenshots: [...config.screenshots] } : {}),
            ...(config.voiceIds.length > 0 ? { voiceIds: [...config.voiceIds] } : {}),
            ...(categoryCode ? { categoryId: categoryCode } : {}),
            ...(model ? { model } : {}),
            ...(systemPrompt.length > 0 ? { systemPrompt } : {}),
            temperature: config.temperature,
            knowledgeBaseIds: [...config.knowledgeBaseIds],
            toolIds: [...config.toolIds],
            skillIds: [...config.skillIds],
            ...(welcomeMessage.length > 0 ? { welcomeMessage } : {}),
            suggestedPrompts: [...config.suggestedPrompts],
            executionRoute: config.executionRoute,
            memoryEnabled: config.memoryEnabled,
            debugMode: config.debugMode,
            jsonMode: config.jsonMode,
          },
          visibility: config.visibility,
          allowedRoleCodes: [...config.allowedRoleCodes],
          ...(runtimeChanged ? {
            implementationType: 'custom',
            implementationKind: findEnterpriseLocalAgentEngine(runtimeEngine).implementationKind,
            implementationProviderId: 'provider.harness.local',
          } : {}),
          tags: [...new Set([
            ...config.tags.filter((tag) => tag !== categoryCode),
            ...(categoryCode ? [categoryCode] : []),
          ])],
          expectedVersion: requiredText(command.expectedVersion, 'expectedVersion'),
          requestedAt: nowIso(),
        };
        const updated = parseEnterpriseAgent(await apis.agents.update(id, body));
        const slotMemorySpaceId = apis.compositionSlots === undefined
          ? config.memorySpaceId
          : await syncCompositionSlots(apis.compositionSlots, id, config);
        return {
          ...updated,
          config: {
            ...updated.config,
            mcpServerKeys: [...config.mcpServerKeys],
            knowledgeTopK: config.knowledgeTopK,
            knowledgeMinScore: config.knowledgeMinScore,
            memorySpaceId: slotMemorySpaceId,
            tags: [...config.tags],
            allowedRoleCodes: [...config.allowedRoleCodes],
          },
        };
      });
    },

    async archive(agentId, expectedVersion) {
      return requestAgents(async () => parseEnterpriseAgent(await apis.agents.status.create(requiredText(agentId, 'agentId'), {
        targetStatus: 'archived', expectedVersion: requiredText(expectedVersion, 'expectedVersion'), requestedAt: nowIso(),
      })));
    },

    async restore(agentId, expectedVersion) {
      return requestAgents(async () => parseEnterpriseAgent(await apis.agents.restore(requiredText(agentId, 'agentId'), {
        expectedVersion: requiredText(expectedVersion, 'expectedVersion'), requestedAt: nowIso(),
      })));
    },

    async setStatus(agentId, status, expectedVersion) {
      return requestAgents(async () => parseEnterpriseAgent(await apis.agents.status.create(requiredText(agentId, 'agentId'), {
        targetStatus: status, expectedVersion: requiredText(expectedVersion, 'expectedVersion'), requestedAt: nowIso(),
      })));
    },

    async bulkSetStatus(command) {
      return requestAgents(async () => {
        const body: BulkAgentStatusRequest = {
          targetStatus: command.targetStatus,
          ...(command.categoryCode?.trim() ? { categoryCode: command.categoryCode.trim() } : {}),
          requestedAt: nowIso(),
        };
        const result = await apis.agents.bulkStatus(body);
        const total = Number(result.total);
        const succeeded = Number(result.succeeded);
        const failed = Number(result.failed);
        if (!Number.isSafeInteger(total) || !Number.isSafeInteger(succeeded) || !Number.isSafeInteger(failed)
          || total < 0 || succeeded < 0 || failed < 0) {
          throw new EnterpriseAdminAgentsValidationError('The bulk agent status response is invalid.');
        }
        return { total, succeeded, failed };
      });
    },

    async retrieveVisibilityPolicy(signal) {
      return requestAgents(async () => parseAgentVisibilityPolicy(await apis.agents.visibilityPolicy.retrieve(signal ? { signal } : undefined)));
    },

    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestAgents(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminAgentsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseAgentVisibilityPolicy(await apis.agents.visibilityPolicy.retrieve());
        const body: UpdateAgentVisibilityPolicyRequest = {
          roleRestrictionEnabled,
          expectedVersion: current.version,
        };
        return parseAgentVisibilityPolicy(await apis.agents.visibilityPolicy.update(body));
      });
    },

    async listCategories(signal) {
      return requestAgents(async () => {
        const categories: EnterpriseAgentCategory[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.categories.list({ page, pageSize: 200 }, signal ? { signal } : undefined);
          categories.push(...result.items.map(parseCategory));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (page >= Math.max(1, Math.ceil(total / 200))) return categories;
        }
        throw new EnterpriseAdminAgentsValidationError('Agent categories exceed the supported page limit.');
      });
    },

    async createCategory(categoryCode, command) {
      return requestAgents(async () => parseCategory(await apis.categories.update(validatedCategoryCode(categoryCode), categoryUpsertCommand(command))));
    },

    async updateCategory(categoryCode, command) {
      return requestAgents(async () => parseCategory(await apis.categories.update(validatedCategoryCode(categoryCode), categoryUpsertCommand(command))));
    },

    async deleteCategory(categoryCode) {
      await requestAgents(async () => {
        await apis.categories.delete(validatedCategoryCode(categoryCode));
      });
    },

    async moveCategory(categoryCode, direction) {
      await requestAgents(async () => {
        const code = validatedCategoryCode(categoryCode);
        if (direction !== 'up' && direction !== 'down') {
          throw new EnterpriseAdminAgentsValidationError('The agent category move direction is not supported.');
        }
        const body: AgentCategoryMoveRequest = { direction };
        await apis.categories.move(code, body);
      });
    },

    async setCategoriesStatus(status) {
      return requestAgents(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminAgentsValidationError('The agent category bulk target status is not supported.');
        }
        const body: AgentCategoryBulkStatusRequest = { targetStatus: status };
        return parseAgentCategoryBulkStatusResult(await apis.categories.bulkStatus(body));
      });
    },

    async listMediaTools(signal) {
      return requestAgents(async () => {
        const entries: readonly MediaToolDirectoryEntry[] = await apis.tools.list(signal === undefined ? undefined : { signal });
        return parseMediaToolDirectory(entries);
      });
    },

    async updateMediaTool(toolId, command) {
      return requestAgents(async () => {
        const id = requiredText(toolId, 'toolId').trim();
        if (typeof command.enabled !== 'boolean') {
          throw new EnterpriseAdminAgentsValidationError('The media tool configuration requires a boolean enabled flag.');
        }
        if (command.saveToDriveDefault !== undefined && typeof command.saveToDriveDefault !== 'boolean') {
          throw new EnterpriseAdminAgentsValidationError('The media tool configuration requires a boolean saveToDriveDefault flag.');
        }
        const body: MediaToolConfigurationBody = {
          enabled: command.enabled,
          ...(command.saveToDriveDefault === undefined ? {} : { saveToDriveDefault: command.saveToDriveDefault }),
        };
        return parseMediaTool(await apis.tools.update(id, body));
      });
    },

    async listAuditEvents(agentId, query) {
      return requestAgents(async () => {
        const id = requiredText(agentId, 'agentId').trim();
        const cursor = pageCursor(query.cursor);
        const pageSize = query.pageSize === undefined ? null : auditPageSizeValue(query.pageSize);
        const from = query.from === undefined ? null : isoTimestampValue(query.from, 'from');
        const to = query.to === undefined ? null : isoTimestampValue(query.to, 'to');
        let action: AuditAction | null = null;
        if (query.action !== undefined) {
          const candidate = query.action.trim();
          if (candidate.length > 0) {
            const resolved = auditActionValue(candidate);
            if (resolved === null) throw new EnterpriseAdminAgentsValidationError('The agent audit event query action is not supported.');
            action = resolved;
          }
        }
        const page: SdkWorkPageData & { items: AgentAuditEvent[] } = await apis.auditEvents.list(id, {
          ...(cursor === null ? {} : { cursor }),
          ...(pageSize === null ? {} : { pageSize }),
          ...(action === null ? {} : { action }),
          ...(from === null ? {} : { from_: from }),
          ...(to === null ? {} : { to }),
        }, query.signal === undefined ? undefined : { signal: query.signal });
        return parseAgentAuditPage(page);
      });
    },

    async uploadLocalPackage(agentId, file, signal, onProgress) {
      if (!uploadPort) throw new EnterpriseAdminAgentsValidationError('The Drive upload service is not configured.');
      if (!isEnterpriseAgentArchiveFile(file)) throw new EnterpriseAdminAgentsValidationError('Local-execution agents only accept non-empty ZIP packages up to 512 MiB.');
      const id = requiredText(agentId, 'agentId');
      const result = await requestAgents(() => uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: 'application/zip',
        appResourceType: 'agent-package',
        appResourceId: id,
        scene: 'agent-package',
        source: 'enterprise-admin',
      }, {
        ...(signal ? { signal } : {}),
        ...(onProgress === undefined ? {} : {
          onProgress: (progress) => {
            const total = progress.totalBytes || file.size || 1;
            onProgress(Math.min(1, Math.max(0, progress.uploadedBytes / total)));
          },
        }),
      }));
      if (!result.nodeId || !result.spaceId) throw new EnterpriseAdminAgentsValidationError('The Drive upload did not return complete resource identifiers.');
      return {
        kind: 'archive',
        format: 'zip',
        driveUri: `drive://spaces/${result.spaceId}/nodes/${result.nodeId}`,
        fileName: file.name,
        sizeBytes: String(file.size),
        checksum: await sha256(file),
        version: '1.0.0',
        installMode: 'extract',
      };
    },

    async preview(agentId, content, sessionId, signal) {
      return requestAgents(async () => {
        const id = requiredText(agentId, 'agentId');
        const message = requiredText(content, 'content');
        const resolvedSessionId = sessionId ?? await (async () => {
          const idempotencyKey = crypto.randomUUID();
          const session = await apis.agents.sessions.create(id, {
            sessionKind: 'assistant',
            entrySurface: 'api',
            sourceModule: 'enterprise-admin',
            title: 'Agent preview',
            idempotencyKey,
            payloadHash: await sha256(id),
            requestedAt: nowIso(),
          }, signal ? { signal } : undefined);
          return requiredText(session.sessionId, 'sessionId');
        })();
        const idempotencyKey = crypto.randomUUID();
        const stream = await apis.agents.turns.stream(id, resolvedSessionId, {
          content: message,
          contentType: 'text/plain',
          turnMode: 'interactive',
          idempotencyKey,
          payloadHash: await sha256(message),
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
  };
}
