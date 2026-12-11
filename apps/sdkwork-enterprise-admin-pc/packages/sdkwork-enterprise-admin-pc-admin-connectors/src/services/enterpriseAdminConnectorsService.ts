import type {
  CreateMcpServerCommand,
  PageInfo,
  SdkworkBackendClient,
  UpdateMcpServerCommand,
  UpsertMcpConnectorCommand,
} from '@sdkwork/mcp-backend-sdk';

/** MCP transport codes owned by the sdkwork-mcp contract. */
export const MCP_TRANSPORTS = ['stdio', 'sse', 'http', 'streamable-http'] as const;
export type McpTransport = (typeof MCP_TRANSPORTS)[number];

/** MCP visibility codes owned by the sdkwork-mcp contract. */
export const MCP_VISIBILITIES = ['private', 'tenant', 'organization', 'public'] as const;
export type McpVisibility = (typeof MCP_VISIBILITIES)[number];

/** MCP lifecycle status codes owned by the sdkwork-mcp contract. */
export const MCP_LIFECYCLE_STATUSES = ['draft', 'active', 'disabled', 'archived', 'deleted'] as const;
export type McpLifecycleStatus = (typeof MCP_LIFECYCLE_STATUSES)[number];

/** MCP connector publish status codes owned by the sdkwork-mcp contract. */
export const MCP_PUBLISH_STATUSES = ['draft', 'published', 'deprecated'] as const;
export type McpPublishStatus = (typeof MCP_PUBLISH_STATUSES)[number];

/** MCP connector auth type codes owned by the sdkwork-mcp contract. */
export const MCP_AUTH_TYPES = ['none', 'bearer', 'api-key', 'oauth'] as const;
export type McpAuthType = (typeof MCP_AUTH_TYPES)[number];

const SERVER_KEY_PATTERN = /^mcp\.[a-z0-9_-]+(\.[a-z0-9_-]+)*$/u;
const ENTITY_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{0,127}$/u;
const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
const INTEGER_ID_PATTERN = /^-?[0-9]+$/u;
const HTTP_URL_PATTERN = /^https?:\/\/\S+$/u;
const MAX_ALLOWED_ROLE_CODES = 64;
const CATEGORY_PAGE_SIZE = 100;
const MAX_CATEGORY_PAGES = 20;

export interface ConnectorsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
}

/**
 * Page query of one server's admin-scope capability collection (tools,
 * resources, prompts); `serverId` is the numeric record id.
 */
export interface ConnectorsCollectionListQuery {
  readonly serverId: string;
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  /**
   * Admin-only switch mapped to the generated SDK `includeDisabled` parameter:
   * `true` also returns the disabled rows of the server. Omitted keeps the
   * enabled-only listing the app surface serves.
   */
  readonly includeDisabled?: boolean;
}

/** Paged tool collection of one server. */
export type ConnectorsToolListQuery = ConnectorsCollectionListQuery;

/** Paged resource collection of one server. */
export type ConnectorsResourceListQuery = ConnectorsCollectionListQuery;

/** Paged prompt collection of one server. */
export type ConnectorsPromptListQuery = ConnectorsCollectionListQuery;

export interface ConnectorsPageResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface McpServer {
  readonly id: string;
  readonly uuid: string;
  readonly serverKey: string;
  readonly name: string;
  readonly description: string | null;
  readonly categoryId: string | null;
  readonly categoryCode: string | null;
  readonly transport: string;
  readonly visibility: string;
  readonly dataScope: string;
  readonly healthStatus: string;
  readonly lifecycleStatus: string;
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly iconRef: string | null;
}

export interface McpConnector {
  readonly id: string;
  readonly uuid: string;
  readonly serverId: string;
  readonly connectorKey: string;
  readonly transport: string;
  readonly publishStatus: string;
  readonly lifecycleStatus: string;
  readonly endpointUrl: string | null;
}

export interface McpServerCategory {
  readonly id: string;
  readonly uuid: string;
  readonly categoryCode: string;
  readonly name: string;
  readonly description: string | null;
  readonly parentId: string | null;
  readonly sortOrder: number | null;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  readonly lifecycleStatus: string;
}

export interface McpInvocation {
  readonly id: string;
  readonly uuid: string;
  readonly serverId: string;
  readonly invocationKind: string;
  readonly targetKey: string;
  readonly requestId: string | null;
  readonly traceId: string | null;
  readonly status: string;
  readonly invokedAt: string;
}

/** One MCP tool row as the backend `mcpAdmin.listTools` operation returns it. */
export interface McpTool {
  readonly id: string;
  readonly uuid: string;
  readonly serverId: string;
  readonly connectorId: string;
  readonly toolKey: string;
  readonly name: string;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly lifecycleStatus: string;
  readonly riskLevel: string | null;
  readonly requiresApproval: boolean;
}

/** One MCP resource row as the backend `mcpAdmin.listResources` operation returns it. */
export interface McpResource {
  readonly id: string;
  readonly uuid: string;
  readonly serverId: string;
  readonly connectorId: string;
  readonly resourceKey: string;
  readonly uri: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly lifecycleStatus: string;
}

/** One MCP prompt row as the backend `mcpAdmin.listPrompts` operation returns it. */
export interface McpPrompt {
  readonly id: string;
  readonly uuid: string;
  readonly serverId: string;
  readonly connectorId: string;
  readonly promptKey: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly lifecycleStatus: string;
}

export interface McpServerCreateCommand {
  readonly serverKey: string;
  readonly name: string;
  readonly transport: string;
  readonly description?: string;
  readonly visibility?: string;
  readonly categoryCode?: string;
  readonly tags?: readonly string[];
  readonly allowedRoleCodes?: readonly string[];
  readonly iconRef?: string;
}

export type McpServerUpdateCommand = Readonly<{
  name?: string;
  transport?: string;
  description?: string;
  visibility?: string;
  categoryCode?: string;
  lifecycleStatus?: string;
  tags?: readonly string[];
  allowedRoleCodes?: readonly string[];
  iconRef?: string;
}>;

export interface McpConnectorUpsertCommand {
  readonly connectorKey: string;
  readonly transport: string;
  readonly endpointUrl?: string;
  readonly commandRef?: string;
  readonly argsJson?: string;
  readonly envSchemaJson?: string;
  readonly authType?: string;
  readonly secretRef?: string;
  readonly timeoutMs?: number;
  readonly retryPolicyJson?: string;
  readonly publishStatus?: string;
  readonly lifecycleStatus?: string;
}

export interface EnterpriseAdminConnectorsService {
  listServers(query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpServer>>;
  listCategories(): Promise<readonly McpServerCategory[]>;
  createServer(command: McpServerCreateCommand): Promise<McpServer>;
  updateServer(serverKey: string, command: McpServerUpdateCommand): Promise<McpServer>;
  deleteServer(serverKey: string): Promise<void>;
  listConnectors(serverId: string, query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpConnector>>;
  listTools(query: ConnectorsToolListQuery): Promise<ConnectorsPageResult<McpTool>>;
  listResources(query: ConnectorsResourceListQuery): Promise<ConnectorsPageResult<McpResource>>;
  listPrompts(query: ConnectorsPromptListQuery): Promise<ConnectorsPageResult<McpPrompt>>;
  upsertConnector(serverId: string, command: McpConnectorUpsertCommand): Promise<McpConnector>;
  deleteConnector(serverId: string, connectorKey: string): Promise<void>;
  listInvocations(serverId: string, query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpInvocation>>;
}

/**
 * Structural dependency on the generated `@sdkwork/mcp-backend-sdk` mcpAdmin surface.
 * The composition root injects the real `client.mcp.mcpAdmin`; tests inject a
 * generated-SDK-compatible fake.
 */
export interface EnterpriseAdminConnectorsApis {
  readonly mcpAdmin: Pick<
    SdkworkBackendClient['mcp']['mcpAdmin'],
    | 'listServers'
    | 'createServer'
    | 'updateServer'
    | 'deleteServer'
    | 'listConnectors'
    | 'listTools'
    | 'listResources'
    | 'listPrompts'
    | 'upsertConnector'
    | 'deleteConnector'
    | 'listCategories'
    | 'listInvocations'
  >;
}

export class EnterpriseAdminConnectorsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_CONNECTORS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminConnectorsValidationError';
  }
}

export type EnterpriseAdminConnectorsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminConnectorsServiceError extends Error {
  readonly code: EnterpriseAdminConnectorsServiceErrorCode;

  constructor(code: EnterpriseAdminConnectorsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminConnectorsServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toConnectorsServiceError(reason: unknown): EnterpriseAdminConnectorsValidationError | EnterpriseAdminConnectorsServiceError {
  if (reason instanceof EnterpriseAdminConnectorsValidationError) return reason;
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
    return new EnterpriseAdminConnectorsServiceError('AUTH_REQUIRED', 'The session requires a valid access token before an MCP request is dispatched.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminConnectorsServiceError('PERMISSION_DENIED', 'The current account is not permitted to perform this MCP operation.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminConnectorsServiceError('NOT_FOUND', 'The requested MCP record was not found.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || sdkCode === 'VALIDATION_FAILED' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminConnectorsServiceError('VALIDATION_FAILED', 'The MCP request parameters are invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminConnectorsServiceError('CONFLICT', 'The MCP record state changed since it was loaded.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminConnectorsServiceError('NETWORK_FAILED', 'The MCP service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminConnectorsServiceError('TIMEOUT', 'The MCP service timed out.', reason);
  }
  return new EnterpriseAdminConnectorsServiceError('SERVER_FAILED', 'The MCP service could not complete the request.', reason);
}

async function requestConnectors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toConnectorsServiceError(reason);
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminConnectorsValidationError(`MCP response is missing a valid ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function optionalInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^-?[0-9]+$/u.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function optionalStringList(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

/** Identity fields are decimal strings in the generated SDK and may arrive as JSON numbers. */
function identifierText(value: unknown, field: string): string {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  throw new EnterpriseAdminConnectorsValidationError(`MCP response is missing a valid ${field}.`);
}

function requiredBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new EnterpriseAdminConnectorsValidationError(`MCP response is missing a valid ${field}.`);
  }
  return value;
}

export function parseMcpServer(value: unknown): McpServer {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP server response is not an object.');
  return {
    id: requiredText(value.id, 'server id'),
    uuid: requiredText(value.uuid, 'server uuid'),
    serverKey: requiredText(value.server_key, 'server_key'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    categoryId: optionalText(value.category_id) ?? (typeof value.category_id === 'number' ? String(value.category_id) : null),
    categoryCode: optionalText(value.category_code),
    transport: requiredText(value.transport, 'transport'),
    visibility: requiredText(value.visibility, 'visibility'),
    dataScope: requiredText(value.data_scope, 'data_scope'),
    healthStatus: requiredText(value.health_status, 'health_status'),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
    tags: optionalStringList(value.tags),
    allowedRoleCodes: optionalStringList(value.allowed_role_codes),
    iconRef: optionalText(value.icon_ref),
  };
}

export function parseMcpConnector(value: unknown): McpConnector {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP connector response is not an object.');
  return {
    id: requiredText(value.id, 'connector id'),
    uuid: requiredText(value.uuid, 'connector uuid'),
    serverId: requiredText(value.server_id, 'server_id'),
    connectorKey: requiredText(value.connector_key, 'connector_key'),
    transport: requiredText(value.transport, 'transport'),
    publishStatus: requiredText(value.publish_status, 'publish_status'),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
    endpointUrl: optionalText(value.endpoint_url),
  };
}

export function parseMcpTool(value: unknown): McpTool {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP tool response is not an object.');
  const requiresApproval = value.requires_approval;
  return {
    id: identifierText(value.id, 'tool id'),
    uuid: requiredText(value.uuid, 'tool uuid'),
    serverId: identifierText(value.server_id, 'server_id'),
    connectorId: identifierText(value.connector_id, 'connector_id'),
    toolKey: requiredText(value.tool_key, 'tool_key'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    enabled: requiredBoolean(value.enabled, 'enabled'),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
    riskLevel: optionalText(value.risk_level),
    requiresApproval: typeof requiresApproval === 'boolean' ? requiresApproval : false,
  };
}

export function parseMcpResource(value: unknown): McpResource {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP resource response is not an object.');
  return {
    id: identifierText(value.id, 'resource id'),
    uuid: requiredText(value.uuid, 'resource uuid'),
    serverId: identifierText(value.server_id, 'server_id'),
    connectorId: identifierText(value.connector_id, 'connector_id'),
    resourceKey: requiredText(value.resource_key, 'resource_key'),
    uri: requiredText(value.uri, 'uri'),
    name: requiredText(value.name, 'name'),
    enabled: requiredBoolean(value.enabled, 'enabled'),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
  };
}

export function parseMcpPrompt(value: unknown): McpPrompt {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP prompt response is not an object.');
  return {
    id: identifierText(value.id, 'prompt id'),
    uuid: requiredText(value.uuid, 'prompt uuid'),
    serverId: identifierText(value.server_id, 'server_id'),
    connectorId: identifierText(value.connector_id, 'connector_id'),
    promptKey: requiredText(value.prompt_key, 'prompt_key'),
    name: requiredText(value.name, 'name'),
    enabled: requiredBoolean(value.enabled, 'enabled'),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
  };
}

export function parseMcpServerCategory(value: unknown): McpServerCategory {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP category response is not an object.');
  return {
    id: requiredText(value.id, 'category id'),
    uuid: requiredText(value.uuid, 'category uuid'),
    categoryCode: requiredText(value.category_code, 'category_code'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    parentId: optionalText(value.parent_id),
    sortOrder: optionalInteger(value.sort_order),
    iconRef: optionalText(value.icon_ref),
    tags: optionalStringList(value.tags),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
  };
}

export function parseMcpInvocation(value: unknown): McpInvocation {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP invocation response is not an object.');
  return {
    id: requiredText(value.id, 'invocation id'),
    uuid: requiredText(value.uuid, 'invocation uuid'),
    serverId: requiredText(value.server_id, 'server_id'),
    invocationKind: requiredText(value.invocation_kind, 'invocation_kind'),
    targetKey: requiredText(value.target_key, 'target_key'),
    requestId: optionalText(value.request_id),
    traceId: optionalText(value.trace_id),
    status: requiredText(value.status, 'status'),
    invokedAt: requiredText(value.invoked_at, 'invoked_at'),
  };
}

function pageNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.floor(value);
}

function pageSizeValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(200, Math.floor(value));
}

function totalItems(value: unknown): number {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  if (typeof value !== 'string') return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function toPageResult<T>(
  page: { readonly items: readonly unknown[] },
  pageInfo: PageInfo,
  query: ConnectorsListQuery,
  parse: (value: unknown) => T,
): ConnectorsPageResult<T> {
  return {
    items: page.items.map(parse),
    total: totalItems(pageInfo.totalItems),
    page: pageInfo.mode === 'offset' ? pageNumber(pageInfo.page, query.page) : query.page,
    pageSize: pageSizeValue(pageInfo.pageSize, query.pageSize),
  };
}

function normalizeQuery(query: ConnectorsListQuery): { readonly page: number; readonly pageSize: number; readonly keyword?: string; readonly categoryCode?: string } {
  const keyword = query.keyword?.trim();
  const categoryCode = query.categoryCode?.trim();
  return {
    page: pageNumber(query.page, 1),
    pageSize: pageSizeValue(query.pageSize, 20),
    ...(keyword !== undefined && keyword.length > 0 ? { keyword } : {}),
    ...(categoryCode !== undefined && categoryCode.length > 0 ? { categoryCode } : {}),
  };
}

function listParams(query: { readonly page: number; readonly pageSize: number; readonly keyword?: string; readonly categoryCode?: string }): { readonly page: number; readonly pageSize: number; readonly q?: string; readonly categoryCode?: string } {
  return {
    page: query.page,
    pageSize: query.pageSize,
    ...(query.keyword !== undefined ? { q: query.keyword } : {}),
    ...(query.categoryCode !== undefined ? { categoryCode: query.categoryCode } : {}),
  };
}

/**
 * Generated SDK params of one server's admin-scope capability collection.
 * `includeDisabled` is forwarded only when the caller supplied it, so an
 * omitted switch keeps the app-facing enabled-only query byte-for-byte.
 */
function collectionParams(
  normalized: { readonly page: number; readonly pageSize: number; readonly keyword?: string },
  includeDisabled: boolean | undefined,
): { readonly page: number; readonly pageSize: number; readonly q?: string; readonly includeDisabled?: boolean } {
  return {
    page: normalized.page,
    pageSize: normalized.pageSize,
    ...(normalized.keyword !== undefined ? { q: normalized.keyword } : {}),
    ...(includeDisabled !== undefined ? { includeDisabled } : {}),
  };
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new EnterpriseAdminConnectorsValidationError(`${field} is required.`);
  return trimmed;
}

function requiredMatchedText(value: string, pattern: RegExp, field: string): string {
  const trimmed = requiredCommandText(value, field);
  if (!pattern.test(trimmed)) throw new EnterpriseAdminConnectorsValidationError(`${field} has an invalid format.`);
  return trimmed;
}

function optionalCommandText(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalCommandPattern(value: string | undefined, pattern: RegExp, field: string): string | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  if (!pattern.test(trimmed)) throw new EnterpriseAdminConnectorsValidationError(`${field} has an invalid format.`);
  return trimmed;
}

function commandTransport(value: string): McpTransport {
  const trimmed = requiredCommandText(value, 'transport');
  const match = MCP_TRANSPORTS.find((candidate) => candidate === trimmed);
  if (match === undefined) throw new EnterpriseAdminConnectorsValidationError('transport has an unsupported value.');
  return match;
}

function commandVisibility(value: string | undefined): McpVisibility | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  const match = MCP_VISIBILITIES.find((candidate) => candidate === trimmed);
  if (match === undefined) throw new EnterpriseAdminConnectorsValidationError('visibility has an unsupported value.');
  return match;
}

/** Lifecycle values a command may write; `deleted` is read-only state. */
export type McpWritableLifecycleStatus = Exclude<McpLifecycleStatus, 'deleted'>;

function commandLifecycleStatus(value: string | undefined): McpWritableLifecycleStatus | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  if (trimmed === 'deleted') {
    throw new EnterpriseAdminConnectorsValidationError('lifecycle_status "deleted" is a read-only state and cannot be written by a command.');
  }
  const match = MCP_LIFECYCLE_STATUSES.find(
    (candidate): candidate is McpWritableLifecycleStatus => candidate === trimmed && candidate !== 'deleted',
  );
  if (match === undefined) throw new EnterpriseAdminConnectorsValidationError('lifecycle_status has an unsupported value.');
  return match;
}

function commandPublishStatus(value: string | undefined): McpPublishStatus | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  const match = MCP_PUBLISH_STATUSES.find((candidate) => candidate === trimmed);
  if (match === undefined) throw new EnterpriseAdminConnectorsValidationError('publish_status has an unsupported value.');
  return match;
}

function commandAuthType(value: string | undefined): McpAuthType | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  const match = MCP_AUTH_TYPES.find((candidate) => candidate === trimmed);
  if (match === undefined) throw new EnterpriseAdminConnectorsValidationError('auth_type has an unsupported value.');
  return match;
}

function commandTags(value: readonly string[] | undefined): readonly string[] | undefined {
  if (value === undefined) return undefined;
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of value) {
    const trimmed = tag.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(trimmed);
  }
  return normalized;
}

function commandRoleCodes(value: readonly string[] | undefined): readonly string[] | undefined {
  if (value === undefined) return undefined;
  const normalized = commandTags(value) ?? [];
  if (normalized.length > MAX_ALLOWED_ROLE_CODES) {
    throw new EnterpriseAdminConnectorsValidationError(`allowed_role_codes cannot contain more than ${MAX_ALLOWED_ROLE_CODES} entries.`);
  }
  for (const code of normalized) {
    if (!ROLE_CODE_PATTERN.test(code)) {
      throw new EnterpriseAdminConnectorsValidationError(`Invalid allowed role code: ${code}.`);
    }
  }
  return normalized;
}

function commandJsonObject(value: string | undefined, field: string): string | undefined {
  const trimmed = optionalCommandText(value);
  if (trimmed === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new EnterpriseAdminConnectorsValidationError(`${field} must be a valid JSON object.`);
  }
  if (!isObject(parsed)) throw new EnterpriseAdminConnectorsValidationError(`${field} must be a valid JSON object.`);
  return trimmed;
}

function commandIntegerId(value: string, field: string): string {
  return requiredMatchedText(value, INTEGER_ID_PATTERN, field);
}

function serverCreateCommand(command: McpServerCreateCommand): CreateMcpServerCommand {
  const body: CreateMcpServerCommand = {
    server_key: requiredMatchedText(command.serverKey, SERVER_KEY_PATTERN, 'server_key'),
    name: requiredCommandText(command.name, 'name'),
    transport: commandTransport(command.transport),
  };
  const description = optionalCommandText(command.description);
  const visibility = commandVisibility(command.visibility);
  const categoryCode = optionalCommandPattern(command.categoryCode, ENTITY_KEY_PATTERN, 'category_code');
  const tags = commandTags(command.tags);
  const allowedRoleCodes = commandRoleCodes(command.allowedRoleCodes);
  const iconRef = optionalCommandPattern(command.iconRef, DRIVE_URI_PATTERN, 'icon_ref');
  if (description !== undefined) body.description = description;
  if (visibility !== undefined) body.visibility = visibility;
  if (categoryCode !== undefined) body.category_code = categoryCode;
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowed_role_codes = [...allowedRoleCodes];
  if (iconRef !== undefined) body.icon_ref = iconRef;
  return body;
}

function serverUpdateCommand(command: McpServerUpdateCommand): UpdateMcpServerCommand {
  const body: UpdateMcpServerCommand = {};
  const name = optionalCommandText(command.name);
  const description = optionalCommandText(command.description);
  const transport = command.transport === undefined ? undefined : commandTransport(command.transport);
  const visibility = commandVisibility(command.visibility);
  const categoryCode = optionalCommandPattern(command.categoryCode, ENTITY_KEY_PATTERN, 'category_code');
  const lifecycleStatus = commandLifecycleStatus(command.lifecycleStatus);
  const tags = commandTags(command.tags);
  const allowedRoleCodes = commandRoleCodes(command.allowedRoleCodes);
  const iconRef = optionalCommandPattern(command.iconRef, DRIVE_URI_PATTERN, 'icon_ref');
  if (name !== undefined) body.name = name;
  if (description !== undefined) body.description = description;
  if (transport !== undefined) body.transport = transport;
  if (visibility !== undefined) body.visibility = visibility;
  if (categoryCode !== undefined) body.category_code = categoryCode;
  if (lifecycleStatus !== undefined) body.lifecycle_status = lifecycleStatus;
  if (tags !== undefined) body.tags = [...tags];
  if (allowedRoleCodes !== undefined) body.allowed_role_codes = [...allowedRoleCodes];
  if (iconRef !== undefined) body.icon_ref = iconRef;
  if (Object.keys(body).length === 0) {
    throw new EnterpriseAdminConnectorsValidationError('No MCP server fields were provided to save.');
  }
  return body;
}

function connectorUpsertCommand(command: McpConnectorUpsertCommand): UpsertMcpConnectorCommand {
  const connectorKey = requiredMatchedText(command.connectorKey, ENTITY_KEY_PATTERN, 'connector_key');
  const transport = commandTransport(command.transport);
  const body: UpsertMcpConnectorCommand = { connector_key: connectorKey, transport };
  const endpointUrl = optionalCommandText(command.endpointUrl);
  const commandRef = optionalCommandText(command.commandRef);
  const authType = commandAuthType(command.authType);
  const secretRef = optionalCommandText(command.secretRef);
  const argsJson = commandJsonObject(command.argsJson, 'args_json');
  const envSchemaJson = commandJsonObject(command.envSchemaJson, 'env_schema_json');
  const retryPolicyJson = commandJsonObject(command.retryPolicyJson, 'retry_policy_json');
  const publishStatus = commandPublishStatus(command.publishStatus);
  const lifecycleStatus = commandLifecycleStatus(command.lifecycleStatus);
  if (endpointUrl !== undefined) {
    if (!HTTP_URL_PATTERN.test(endpointUrl)) {
      throw new EnterpriseAdminConnectorsValidationError('endpoint_url must start with http:// or https://.');
    }
    body.endpoint_url = endpointUrl;
  }
  if (commandRef !== undefined) body.command_ref = commandRef;
  if (authType !== undefined) body.auth_type = authType;
  if (secretRef !== undefined) body.secret_ref = secretRef;
  if (argsJson !== undefined) body.args_json = argsJson;
  if (envSchemaJson !== undefined) body.env_schema_json = envSchemaJson;
  if (retryPolicyJson !== undefined) body.retry_policy_json = retryPolicyJson;
  if (publishStatus !== undefined) body.publish_status = publishStatus;
  if (lifecycleStatus !== undefined) body.lifecycle_status = lifecycleStatus;
  if (command.timeoutMs !== undefined) {
    if (!Number.isSafeInteger(command.timeoutMs) || command.timeoutMs <= 0) {
      throw new EnterpriseAdminConnectorsValidationError('timeout_ms must be a positive integer.');
    }
    body.timeout_ms = command.timeoutMs;
  }
  if (transport === 'stdio') {
    if (commandRef === undefined) {
      throw new EnterpriseAdminConnectorsValidationError('command_ref is required for the stdio transport.');
    }
  } else if (body.endpoint_url === undefined) {
    throw new EnterpriseAdminConnectorsValidationError('endpoint_url is required for remote transports.');
  }
  return body;
}

export function createEnterpriseAdminConnectorsService(apis: EnterpriseAdminConnectorsApis): EnterpriseAdminConnectorsService {
  return {
    async listServers(query) {
      return requestConnectors(async () => {
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listServers(listParams(normalized));
        return toPageResult(page, page.pageInfo, normalized, parseMcpServer);
      });
    },
    async listCategories() {
      return requestConnectors(async () => {
        const collected: McpServerCategory[] = [];
        let page = 1;
        for (;;) {
          const result = await apis.mcpAdmin.listCategories({ page, pageSize: CATEGORY_PAGE_SIZE });
          for (const item of result.items) collected.push(parseMcpServerCategory(item));
          const totalPages = typeof result.pageInfo.totalPages === 'number' && result.pageInfo.totalPages > 0
            ? result.pageInfo.totalPages
            : result.pageInfo.hasMore === true
              ? page + 1
              : page;
          if (result.items.length === 0 || page >= totalPages || page >= MAX_CATEGORY_PAGES) break;
          page += 1;
        }
        return collected;
      });
    },
    async createServer(command) {
      return requestConnectors(async () => parseMcpServer(await apis.mcpAdmin.createServer(serverCreateCommand(command))));
    },
    async updateServer(serverKey, command) {
      return requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        return parseMcpServer(await apis.mcpAdmin.updateServer(key, serverUpdateCommand(command)));
      });
    },
    async deleteServer(serverKey) {
      await requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        await apis.mcpAdmin.deleteServer(key);
      });
    },
    async listConnectors(serverId, query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listConnectors(id, {
          page: normalized.page,
          pageSize: normalized.pageSize,
          ...(normalized.keyword !== undefined ? { q: normalized.keyword } : {}),
        });
        return toPageResult(page, page.pageInfo, normalized, parseMcpConnector);
      });
    },
    async listTools(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listTools(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpTool);
      });
    },
    async listResources(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listResources(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpResource);
      });
    },
    async listPrompts(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listPrompts(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpPrompt);
      });
    },
    async upsertConnector(serverId, command) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        return parseMcpConnector(await apis.mcpAdmin.upsertConnector(id, connectorUpsertCommand(command)));
      });
    },
    async deleteConnector(serverId, connectorKey) {
      await requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(connectorKey, ENTITY_KEY_PATTERN, 'connector_key');
        await apis.mcpAdmin.deleteConnector(id, key);
      });
    },
    async listInvocations(serverId, query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.listInvocations({
          page: normalized.page,
          pageSize: normalized.pageSize,
          serverId: id,
          ...(normalized.keyword !== undefined ? { q: normalized.keyword } : {}),
        });
        return toPageResult(page, page.pageInfo, normalized, parseMcpInvocation);
      });
    },
  };
}
