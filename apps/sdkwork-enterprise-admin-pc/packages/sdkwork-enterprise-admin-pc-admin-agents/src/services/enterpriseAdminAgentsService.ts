import type {
  AgentAuditEvent,
  AgentImplementationKind,
  AgentImplementationType,
  AgentStatus,
  AgentVisibility,
  AuditAction,
  CreateAgentRequest,
  MediaToolConfigurationBody,
  MediaToolDirectoryEntry,
  SdkWorkPageData,
  SdkworkBackendClient,
  UpdateAgentRequest,
} from '@sdkwork/agents-backend-sdk';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';

export type EnterpriseAgentKind = 'conversation' | 'local-execution';
export type EnterpriseAgentStatus = AgentStatus;
export type EnterpriseAgentVisibility = AgentVisibility;

export interface EnterpriseAgentCategory {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly active: boolean;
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
  readonly model: string;
  readonly systemPrompt: string;
  readonly temperature: number;
  readonly knowledgeBaseIds: readonly string[];
  readonly toolIds: readonly string[];
  readonly skillIds: readonly string[];
  readonly welcomeMessage: string;
  readonly suggestedPrompts: readonly string[];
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
  readonly signal?: AbortSignal;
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
  readonly visibility?: EnterpriseAgentVisibility;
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
    readonly status: Pick<SdkworkBackendClient['ai']['agents']['status'], 'create'>;
    readonly sessions: Pick<SdkworkBackendClient['ai']['agents']['sessions'], 'create'>;
    readonly turns: Pick<SdkworkBackendClient['ai']['agents']['turns'], 'stream'>;
  };
  readonly categories: Pick<SdkworkBackendClient['ai']['agentCategories'], 'list'>;
  readonly tools: Pick<SdkworkBackendClient['ai']['agents']['tools'], 'list' | 'update'>;
  readonly auditEvents: Pick<SdkworkBackendClient['ai']['agents']['auditEvents'], 'list'>;
}

export interface EnterpriseAdminAgentsService {
  list(query: EnterpriseAgentListQuery): Promise<EnterpriseAgentPage>;
  retrieve(agentId: string, signal?: AbortSignal): Promise<EnterpriseAgent>;
  create(command: EnterpriseAgentCreateCommand): Promise<EnterpriseAgent>;
  update(agentId: string, command: EnterpriseAgentUpdateCommand): Promise<EnterpriseAgent>;
  archive(agentId: string, expectedVersion: string): Promise<EnterpriseAgent>;
  restore(agentId: string, expectedVersion: string): Promise<EnterpriseAgent>;
  setStatus(agentId: string, status: 'active' | 'disabled', expectedVersion: string): Promise<EnterpriseAgent>;
  listCategories(signal?: AbortSignal): Promise<readonly EnterpriseAgentCategory[]>;
  /** Lists the global admin media-tool directory with the current tenant configuration applied. */
  listMediaTools(signal?: AbortSignal): Promise<readonly EnterpriseAdminMediaTool[]>;
  /** Updates one media tool tenant configuration and returns the replaced directory entry. */
  updateMediaTool(toolId: string, command: EnterpriseAdminMediaToolUpdateCommand): Promise<EnterpriseAdminMediaTool>;
  /** Lists one cursor page of audit events recorded for one managed agent, newest first. */
  listAuditEvents(agentId: string, query: EnterpriseAdminAgentAuditQuery): Promise<EnterpriseAdminAgentAuditPage>;
  uploadLocalPackage(agentId: string, file: File, signal?: AbortSignal): Promise<EnterpriseAgentLocalPackage>;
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
    model: optionalText(profile.model),
    systemPrompt: optionalText(profile.systemPrompt),
    temperature: optionalNumber(profile.temperature, 0.7),
    knowledgeBaseIds: stringList(profile.knowledgeBaseIds),
    toolIds: stringList(profile.toolIds),
    skillIds: stringList(profile.skillIds),
    welcomeMessage: optionalText(profile.welcomeMessage),
    suggestedPrompts: stringList(profile.suggestedPrompts),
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
    config: { ...config, visibility: visibilityValue(value.visibility) },
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    localPackage: localPackageFromManifest(manifest),
  };
}

function parseCategory(value: unknown): EnterpriseAgentCategory {
  if (!isObject(value)) throw new EnterpriseAdminAgentsValidationError('The agent category response is not a valid object.');
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.categoryCode, 'categoryCode'),
    name: requiredText(value.name, 'name'),
    parentId: typeof value.parentId === 'string' ? value.parentId : null,
    sortOrder: optionalNumber(value.sortOrder, 0),
    active: value.lifecycleStatus === 'active',
  };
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

function localRuntime(engine: string): Readonly<Record<string, unknown>> {
  return {
    family: 'harness',
    engine,
    protocol: 'harness.agent.runtime.v1',
    implementation_kind: 'process-adapter',
    implementation_type: 'custom',
    provider_id: 'provider.harness.local',
    capabilities: ['tool.invoke', 'shell.exec', 'file.read', 'file.write', 'process.manage', 'session.resume'],
  };
}

function localArchiveDistribution(engine: string): Readonly<Record<string, unknown>> {
  const entrypoints: Readonly<Record<string, string>> = {
    openclaw: 'openclaw/manifest.json',
    workbuddy: 'workbuddy/manifest.json',
    codex: 'codex/manifest.json',
    'claude-code': 'claude-code/manifest.json',
    'gemini-cli': 'gemini-cli/manifest.json',
    opencode: 'opencode/manifest.json',
    hermes: 'hermes-agent/manifest.json',
  };
  const archiveRefs: Readonly<Record<string, string>> = {
    openclaw: 'archive.sdkwork.openclaw',
    workbuddy: 'archive.sdkwork.workbuddy',
    codex: 'archive.sdkwork.codex-cli',
    'claude-code': 'archive.sdkwork.claude-code',
    'gemini-cli': 'archive.sdkwork.gemini-cli',
    opencode: 'archive.sdkwork.opencode',
    hermes: 'archive.sdkwork.hermes-agent',
  };
  return {
    kind: 'archive',
    format: 'zip',
    ...(archiveRefs[engine] ? { archiveRef: archiveRefs[engine] } : {}),
    version: '1.0.0',
    ...(entrypoints[engine] ? { entrypoint: entrypoints[engine] } : {}),
    installMode: 'extract',
    checksum: null,
  };
}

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
        }, { ...(query.signal ? { signal: query.signal } : {}) });
        const page = toPage(result, parseEnterpriseAgent, query);
        return { items: page.items, total: page.total, page: page.page, pageSize: page.pageSize };
      });
    },

    async retrieve(agentId, signal) {
      return requestAgents(async () => parseEnterpriseAgent(await apis.agents.retrieve(requiredText(agentId, 'agentId'), signal ? { signal } : undefined)));
    },

    async create(command) {
      return requestAgents(async () => {
        const name = requiredText(command.name, 'displayName').trim();
        const agentId = businessId(name);
        const kind = command.kind ?? 'conversation';
        const categoryCode = command.categoryCode?.trim() ?? '';
        const body: CreateAgentRequest = {
          agentId,
          code: agentId,
          displayName: name,
          description: command.description?.trim() || null,
          manifest: {
            agent_id: agentId,
            name: agentId,
            display_name: name,
            description: command.description?.trim() ?? '',
            agent_kind: kind,
            runtime: kind === 'local-execution' ? localRuntime('openclaw') : conversationRuntime(),
            ...(kind === 'local-execution' ? { distribution: localArchiveDistribution('openclaw') } : {}),
            ...(categoryCode ? { category_code: categoryCode } : {}),
            enterprise_admin: {},
          },
          managementProfile: {
            ...(categoryCode ? { categoryId: categoryCode } : {}),
            model: '',
            systemPrompt: '',
            suggestedPrompts: [],
            ...(kind === 'local-execution' ? { executionRoute: 'host' } : {}),
          },
          implementationType: kind === 'local-execution' ? 'custom' : 'rig-rust',
          implementationKind: kind === 'local-execution' ? 'process-adapter' : 'typed-local-provider',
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
        const manifest = Object.fromEntries(Object.entries(current.manifest).filter(([key]) => key !== 'category_code'));
        const managementProfile = Object.fromEntries(Object.entries(current.managementProfile).filter(([key]) => key !== 'categoryId' && key !== 'avatar'));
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
            ...(categoryCode ? { categoryId: categoryCode } : {}),
            model: config.model.trim(),
            systemPrompt: config.systemPrompt,
            temperature: config.temperature,
            knowledgeBaseIds: [...config.knowledgeBaseIds],
            toolIds: [...config.toolIds],
            skillIds: [...config.skillIds],
            welcomeMessage: config.welcomeMessage,
            suggestedPrompts: [...config.suggestedPrompts],
            executionRoute: config.executionRoute,
            memoryEnabled: config.memoryEnabled,
            debugMode: config.debugMode,
            jsonMode: config.jsonMode,
          },
          visibility: config.visibility,
          ...(runtimeChanged ? {
            implementationType: 'custom',
            implementationKind: 'process-adapter',
            implementationProviderId: 'provider.harness.local',
          } : {}),
          tags: [...new Set([
            ...current.tags.filter((tag) => tag !== current.config.categoryCode),
            ...(categoryCode ? [categoryCode] : []),
          ])],
          expectedVersion: requiredText(command.expectedVersion, 'expectedVersion'),
          requestedAt: nowIso(),
        };
        return parseEnterpriseAgent(await apis.agents.update(id, body));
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

    async uploadLocalPackage(agentId, file, signal) {
      if (!uploadPort) throw new EnterpriseAdminAgentsValidationError('The Drive upload service is not configured.');
      if (!file.name.toLowerCase().endsWith('.zip')) throw new EnterpriseAdminAgentsValidationError('Local-execution agents only accept ZIP packages.');
      const id = requiredText(agentId, 'agentId');
      const result = await requestAgents(() => uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: 'application/zip',
        appResourceType: 'agent-package',
        appResourceId: id,
        scene: 'agent-package',
        source: 'enterprise-admin',
      }, signal ? { signal } : undefined));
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
