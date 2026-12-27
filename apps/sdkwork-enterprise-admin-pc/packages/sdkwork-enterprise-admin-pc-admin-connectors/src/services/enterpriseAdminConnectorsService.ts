import { generateUniqueEntityCode } from '@sdkwork/enterprise-admin-pc-core';
import type {
  IndustryCategoryTemplateApplyResult,
  IndustryCategoryTemplateCatalog,
  IndustryDataTemplateApplyResult,
  IndustryDataTemplateCatalog,
} from '@sdkwork/enterprise-admin-pc-ui';
import type {
  CreateMcpServerCommand,
  MoveMcpServerCategoryCommand,
  PageInfo,
  SdkworkBackendClient,
  SetMcpCategoriesStatusCommand,
  SetMcpServersStatusCommand,
  UpdateMcpServerCategoryCommand,
  UpdateMcpServerCommand,
  UpdateVisibilityPolicyCommand,
  UpsertFeaturedShelfCommand,
  UpsertMcpConnectorCommand,
  UpsertMcpPromptCommand,
  UpsertMcpServerCategoryCommand,
  UpsertMcpResourceCommand,
  UpsertMcpToolCommand,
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
/** Tool/resource/prompt keys are dotted (`north.search`); each segment follows the entity-key charset. */
const CAPABILITY_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)*$/u;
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

/** Server-side filter scope for the tenant-wide MCP server summary. */
export interface ConnectorsSummaryQuery {
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

/** Counts of every MCP server matching the filters, independent of pagination. */
export interface McpServerSummary {
  readonly total: number;
  readonly active: number;
  readonly disabled: number;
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
  /** Free-form taxonomy attributes keyed by operator-defined names. */
  readonly attributes: Readonly<Record<string, string>>;
  readonly lifecycleStatus: string;
}

/** Console projection of one public-market MCP server (`servers.public.list`). */
export interface McpPublicServer extends McpServer {
  readonly sourceScope: 'tenant';
}

/** Console projection of one public-market MCP category (`categories.public.list`). */
export interface McpPublicCategory extends McpServerCategory {
  readonly sourceScope: 'tenant';
}

/** Console projection of one public-market MCP featured shelf (`featuredShelves.public.list`). */
export interface McpPublicFeaturedShelf extends McpFeaturedShelf {
  readonly sourceScope: 'tenant';
}

export interface McpPublicCategoriesQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly signal?: AbortSignal;
}

export interface McpPublicFeaturedShelvesQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly signal?: AbortSignal;
}

/** Console command for `mcpAdmin.categories.create`. */
export interface McpServerCategoryCreateCommand {
  readonly categoryCode: string;
  readonly name: string;
  readonly description?: string;
  readonly parentId?: string;
  readonly sortOrder?: number;
  readonly iconRef?: string;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly lifecycleStatus?: McpWritableLifecycleStatus;
}

/** Console command for `mcpAdmin.categories.update`. */
export interface McpServerCategoryUpdateCommand {
  readonly name?: string;
  readonly description?: string | null;
  readonly parentId?: string;
  readonly sortOrder?: number;
  readonly iconRef?: string | null;
  readonly tags?: readonly string[];
  readonly attributes?: Readonly<Record<string, string>>;
  readonly lifecycleStatus?: McpWritableLifecycleStatus;
}

/** Neighbour direction for `mcpAdmin.categories.move`. */
export type McpServerCategoryMoveDirection = 'up' | 'down';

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

/** One MCP tool row as the backend `mcpAdmin.servers.tools.list` operation returns it. */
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

/** One MCP resource row as the backend `mcpAdmin.servers.resources.list` operation returns it. */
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

/** One MCP prompt row as the backend `mcpAdmin.servers.prompts.list` operation returns it. */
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

/** Console command for `mcpAdmin.servers.tools.create`. */
export interface McpToolUpsertCommand {
  readonly connectorId: string;
  readonly toolKey: string;
  readonly name: string;
  readonly description?: string;
  readonly inputSchemaJson?: string;
  readonly outputSchemaJson?: string;
  readonly riskLevel?: string;
  readonly requiresApproval?: boolean;
  readonly enabled?: boolean;
  readonly sortWeight?: number;
}

/** Console command for `mcpAdmin.servers.resources.create`. */
export interface McpResourceUpsertCommand {
  readonly connectorId: string;
  readonly resourceKey: string;
  readonly uri: string;
  readonly name: string;
  readonly description?: string;
  readonly mimeType?: string;
  readonly enabled?: boolean;
}

/** Console command for `mcpAdmin.servers.prompts.create`. */
export interface McpPromptUpsertCommand {
  readonly connectorId: string;
  readonly promptKey: string;
  readonly name: string;
  readonly description?: string;
  readonly argumentsSchemaJson?: string;
  readonly enabled?: boolean;
}

export type McpFeaturedShelfKind = 'item' | 'collection';

/** Console projection of one member of a featured shelf. */
export interface McpFeaturedShelfMember {
  readonly itemKey: string;
  readonly sortOrder: number;
  readonly installWithCollection: boolean;
  readonly displayName: string | null;
  readonly displayDescription: string | null;
}

/** Console projection of one curated featured shelf (MCP scope). */
export interface McpFeaturedShelf {
  readonly shelfCode: string;
  readonly scope: string;
  readonly kind: McpFeaturedShelfKind;
  readonly title: string;
  readonly description: string;
  readonly artworkUrl: string | null;
  readonly sortOrder: number;
  readonly visibility: string;
  readonly allowedRoleCodes: readonly string[];
  readonly items: readonly McpFeaturedShelfMember[];
}

/** Console command for one shelf member (`FeaturedShelfMemberCommand`). */
export interface McpFeaturedShelfMemberCommand {
  readonly itemKey: string;
  readonly sortOrder?: number;
  readonly installWithCollection?: boolean;
  readonly displayName?: string;
  readonly displayDescription?: string;
}

/** Console command for `mcpAdmin.featuredShelves.update`. */
export interface McpFeaturedShelfUpsertCommand {
  /** Omit on create so the service mints a unique shelf code. */
  readonly shelfCode?: string;
  /**
   * Existing shelf code when editing; a different `shelfCode` renames the
   * shelf by writing the new code first and removing the old one.
   */
  readonly previousShelfCode?: string;
  readonly kind: McpFeaturedShelfKind;
  readonly title: string;
  readonly description?: string;
  readonly artworkUrl?: string;
  readonly sortOrder?: number;
  readonly visibility?: string;
  readonly allowedRoleCodes?: readonly string[];
  readonly members: readonly McpFeaturedShelfMemberCommand[];
}

/** Console projection of the MCP catalog visibility policy. */
export interface McpVisibilityPolicy {
  readonly roleRestrictionEnabled: boolean;
  readonly version: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** Result of a tenant-wide bulk status flip. */
export interface McpBulkSetStatusResult {
  readonly updatedCount: number;
  readonly sourceStatus: string;
  readonly targetStatus: string;
}

export interface EnterpriseAdminConnectorsService {
  listServers(query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpServer>>;
  /** Tenant-wide server counts matching the same filters as {@link listServers}. */
  retrieveServerSummary(query: ConnectorsSummaryQuery): Promise<McpServerSummary>;
  /**
   * Tenant MCP categories, fully administered on the categories tab:
   * enterprise administrators create/edit/delete/move categories, toggle a
   * single category between active/disabled, and flip every category of the
   * caller's tenant in one `setCategoriesStatus` command.
   */
  listCategories(): Promise<readonly McpServerCategory[]>;
  getCategory(categoryCode: string): Promise<McpServerCategory>;
  /** Creates one category through `mcpAdmin.categories.create`. */
  createCategory(command: McpServerCategoryCreateCommand): Promise<McpServerCategory>;
  /** Edits one category through `mcpAdmin.categories.update`. */
  updateCategory(categoryCode: string, command: McpServerCategoryUpdateCommand): Promise<McpServerCategory>;
  /** Soft-deletes one category through `mcpAdmin.categories.delete`. */
  deleteCategory(categoryCode: string): Promise<void>;
  /** Swaps one category with its previous/next sibling through `mcpAdmin.categories.move`. */
  moveCategory(categoryCode: string, direction: McpServerCategoryMoveDirection): Promise<void>;
  /** Tenant-wide flip: `active` enables every disabled category; `disabled` disables every active one. */
  setCategoriesStatus(status: 'active' | 'disabled'): Promise<McpBulkSetStatusResult>;
  /** Backend-maintained industry category template catalog for the categories tab. */
  listCategoryTemplates(signal?: AbortSignal): Promise<IndustryCategoryTemplateCatalog>;
  /** Initializes one industry category template into the resolved login scope (idempotent). */
  applyCategoryTemplate(templateCode: string, locale: string): Promise<IndustryCategoryTemplateApplyResult>;
  /** Backend-maintained industry MCP server-data template catalog for the servers tab. */
  listDataTemplates(signal?: AbortSignal): Promise<IndustryDataTemplateCatalog>;
  /** Imports one industry MCP server-data template into the resolved login scope (idempotent). */
  applyDataTemplate(templateCode: string, locale: string): Promise<IndustryDataTemplateApplyResult>;
  createServer(command: McpServerCreateCommand): Promise<McpServer>;
  updateServer(serverKey: string, command: McpServerUpdateCommand): Promise<McpServer>;
  deleteServer(serverKey: string): Promise<void>;
  listConnectors(serverId: string, query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpConnector>>;
  getConnector(serverId: string, connectorKey: string): Promise<McpConnector>;
  listTools(query: ConnectorsToolListQuery): Promise<ConnectorsPageResult<McpTool>>;
  getTool(serverId: string, toolKey: string): Promise<McpTool>;
  upsertTool(serverId: string, command: McpToolUpsertCommand): Promise<McpTool>;
  deleteTool(serverId: string, toolKey: string): Promise<void>;
  listResources(query: ConnectorsResourceListQuery): Promise<ConnectorsPageResult<McpResource>>;
  getResource(serverId: string, resourceKey: string): Promise<McpResource>;
  upsertResource(serverId: string, command: McpResourceUpsertCommand): Promise<McpResource>;
  deleteResource(serverId: string, resourceKey: string): Promise<void>;
  listPrompts(query: ConnectorsPromptListQuery): Promise<ConnectorsPageResult<McpPrompt>>;
  getPrompt(serverId: string, promptKey: string): Promise<McpPrompt>;
  upsertPrompt(serverId: string, command: McpPromptUpsertCommand): Promise<McpPrompt>;
  deletePrompt(serverId: string, promptKey: string): Promise<void>;
  upsertConnector(serverId: string, command: McpConnectorUpsertCommand): Promise<McpConnector>;
  deleteConnector(serverId: string, connectorKey: string): Promise<void>;
  listInvocations(serverId: string, query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpInvocation>>;
  /** Tenant-wide flip: `active` enables every disabled server; `disabled` disables every active one. */
  setServersStatus(status: 'active' | 'disabled', categoryCode?: string): Promise<McpBulkSetStatusResult>;
  listFeaturedShelves(): Promise<readonly McpFeaturedShelf[]>;
  upsertFeaturedShelf(command: McpFeaturedShelfUpsertCommand): Promise<McpFeaturedShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  /** Public-market MCP servers (`servers.public.list`) for the import picker. */
  listPublicMarketServers(query: ConnectorsListQuery): Promise<ConnectorsPageResult<McpPublicServer>>;
  /** Clones one public-market MCP server (with children) into the caller's organization. */
  importPublicMarketServer(serverKey: string): Promise<McpServer>;
  /** Public-market MCP categories (`categories.public.list`, active tenant-global tier). */
  listPublicMarketCategories(query: McpPublicCategoriesQuery): Promise<ConnectorsPageResult<McpPublicCategory>>;
  /** Clones one public-market MCP category (with its public ancestor chain) into the caller's organization. */
  importPublicMarketCategory(categoryCode: string): Promise<McpServerCategory>;
  /** Public-market publication source server ids owned by the current organization. */
  listPublicMarketServerPublications(): Promise<readonly string[]>;
  /** Clones one organization-owned MCP server (with children and grants) into the tenant-global public market. */
  publishPublicMarketServer(serverKey: string): Promise<void>;
  /** Removes the public-market clone published from this organization's server. */
  unpublishPublicMarketServer(serverKey: string): Promise<void>;
  /** Public-market MCP featured shelves (`featuredShelves.public.list`). */
  listPublicMarketFeaturedShelves(query: McpPublicFeaturedShelvesQuery): Promise<ConnectorsPageResult<McpPublicFeaturedShelf>>;
  /** Clones one public-market MCP featured shelf into the caller's organization. */
  importPublicMarketFeaturedShelf(shelfCode: string): Promise<McpFeaturedShelf>;
  retrieveVisibilityPolicy(): Promise<McpVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<McpVisibilityPolicy>;
}

/**
 * Structural dependency on the generated `@sdkwork/mcp-backend-sdk` mcpAdmin surface.
 * The composition root injects the real `client.mcp.mcpAdmin`; tests inject a
 * generated-SDK-compatible fake.
 */
export interface EnterpriseAdminConnectorsApis {
  readonly mcpAdmin: {
    readonly categories: Pick<
      SdkworkBackendClient['mcp']['categories'],
      'list' | 'create' | 'retrieve' | 'update' | 'delete' | 'move' | 'bulkStatus'
    > & {
      readonly public: Pick<SdkworkBackendClient['mcp']['categories']['public'], 'list' | 'import'>;
      readonly templates: Pick<SdkworkBackendClient['mcp']['categories']['templates'], 'retrieve' | 'apply'>;
    };
    readonly servers: Pick<
      SdkworkBackendClient['mcp']['servers'],
      'list' | 'create' | 'update' | 'delete' | 'bulkStatus'
    > & {
      readonly public: Pick<
        SdkworkBackendClient['mcp']['servers']['public'],
        'list' | 'import' | 'publish' | 'unpublish' | 'publications'
      >;
      readonly summary: Pick<
        SdkworkBackendClient['mcp']['servers']['summary'],
        'retrieve'
      >;
      readonly templates: Pick<
        SdkworkBackendClient['mcp']['servers']['templates'],
        'retrieve' | 'apply'
      >;
      readonly connectors: Pick<
        SdkworkBackendClient['mcp']['servers']['connectors'],
        'list' | 'create' | 'retrieve' | 'delete'
      >;
      readonly tools: Pick<
        SdkworkBackendClient['mcp']['servers']['tools'],
        'list' | 'create' | 'retrieve' | 'delete'
      >;
      readonly resources: Pick<
        SdkworkBackendClient['mcp']['servers']['resources'],
        'list' | 'create' | 'retrieve' | 'delete'
      >;
      readonly prompts: Pick<
        SdkworkBackendClient['mcp']['servers']['prompts'],
        'list' | 'create' | 'retrieve' | 'delete'
      >;
    };
    readonly invocations: Pick<
      SdkworkBackendClient['mcp']['invocations'],
      'list'
    >;
    readonly featuredShelves: Pick<
      SdkworkBackendClient['mcp']['featuredShelves'],
      'list' | 'update' | 'delete'
    > & {
      readonly public: Pick<SdkworkBackendClient['mcp']['featuredShelves']['public'], 'list' | 'import'>;
    };
    readonly visibilityPolicy: Pick<
      SdkworkBackendClient['mcp']['visibilityPolicy'],
      'retrieve' | 'update'
    >;
  };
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
  | 'ORGANIZATION_LOGIN_REQUIRED'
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
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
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
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
  ) {
    return new EnterpriseAdminConnectorsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'This MCP operation requires an organization login.', reason);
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

function optionalStringRecord(value: unknown): Readonly<Record<string, string>> {
  if (!isObject(value)) return {};
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') record[key] = entry;
  }
  return record;
}

/** Identity fields are decimal strings in the generated SDK and may arrive as JSON numbers. */
function identifierText(value: unknown, field: string): string {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  throw new EnterpriseAdminConnectorsValidationError(`MCP response is missing a valid ${field}.`);
}

function optionalIdentifierText(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  return null;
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
    id: identifierText(value.id, 'server id'),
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
    id: identifierText(value.id, 'connector id'),
    uuid: requiredText(value.uuid, 'connector uuid'),
    serverId: identifierText(value.server_id, 'server_id'),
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
    id: identifierText(value.id, 'category id'),
    uuid: requiredText(value.uuid, 'category uuid'),
    categoryCode: requiredText(value.category_code, 'category_code'),
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    parentId: optionalIdentifierText(value.parent_id),
    sortOrder: optionalInteger(value.sort_order),
    iconRef: optionalText(value.icon_ref),
    tags: optionalStringList(value.tags),
    attributes: optionalStringRecord(value.attributes),
    lifecycleStatus: requiredText(value.lifecycle_status, 'lifecycle_status'),
  };
}

export function parseMcpInvocation(value: unknown): McpInvocation {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP invocation response is not an object.');
  return {
    id: identifierText(value.id, 'invocation id'),
    uuid: requiredText(value.uuid, 'invocation uuid'),
    serverId: identifierText(value.server_id, 'server_id'),
    invocationKind: requiredText(value.invocation_kind, 'invocation_kind'),
    targetKey: requiredText(value.target_key, 'target_key'),
    requestId: optionalText(value.request_id),
    traceId: optionalText(value.trace_id),
    status: requiredText(value.status, 'status'),
    invokedAt: requiredText(value.invoked_at, 'invoked_at'),
  };
}

export function parseMcpFeaturedShelf(value: unknown): McpFeaturedShelf {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf response is not an object.');
  const kind = value.kind;
  if (kind !== 'item' && kind !== 'collection') {
    throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf kind is not supported.');
  }
  return {
    shelfCode: requiredText(value.shelfCode ?? value.shelf_code, 'shelfCode'),
    scope: requiredText(value.scope, 'scope'),
    kind,
    title: requiredText(value.title, 'title'),
    description: optionalText(value.description) ?? '',
    artworkUrl: optionalText(value.artworkUrl) ?? optionalText(value.artwork_url),
    sortOrder: optionalInteger(value.sortOrder) ?? 0,
    visibility: requiredText(value.visibility, 'visibility'),
    allowedRoleCodes: optionalStringList(value.allowedRoleCodes ?? value.allowed_role_codes),
    items: Array.isArray(value.items) ? value.items.map(parseMcpFeaturedShelfMember) : [],
  };
}

function parseMcpFeaturedShelfMember(value: unknown): McpFeaturedShelfMember {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf member response is not an object.');
  return {
    itemKey: requiredText(value.itemKey ?? value.item_key, 'itemKey'),
    sortOrder: optionalInteger(value.sortOrder) ?? 0,
    installWithCollection: typeof value.installWithCollection === 'boolean' ? value.installWithCollection : false,
    displayName: optionalText(value.displayName) ?? optionalText(value.display_name),
    displayDescription: optionalText(value.displayDescription) ?? optionalText(value.display_description),
  };
}

export function parseMcpVisibilityPolicy(value: unknown): McpVisibilityPolicy {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP visibility policy response is not an object.');
  const enabled = value.role_restriction_enabled;
  if (typeof enabled !== 'boolean') {
    throw new EnterpriseAdminConnectorsValidationError('The MCP visibility policy role restriction flag is missing.');
  }
  return {
    roleRestrictionEnabled: enabled,
    version: requiredText(value.version, 'version'),
    updatedAt: requiredText(value.updated_at, 'updated_at'),
    updatedBy: requiredText(value.updated_by, 'updated_by'),
  };
}

export function parseMcpBulkSetStatusResult(value: unknown): McpBulkSetStatusResult {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP bulk status response is not an object.');
  const updatedCount = value.updated_count;
  if (typeof updatedCount !== 'number' || !Number.isSafeInteger(updatedCount) || updatedCount < 0) {
    throw new EnterpriseAdminConnectorsValidationError('The MCP bulk status updated count is invalid.');
  }
  return {
    updatedCount,
    sourceStatus: requiredText(value.source_status, 'source_status'),
    targetStatus: requiredText(value.target_status, 'target_status'),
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

function summaryCount(value: unknown, field: string): number {
  if (typeof value !== 'string' || !/^\d+$/u.test(value)) {
    throw new EnterpriseAdminConnectorsValidationError(`The MCP server summary ${field} count is invalid.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminConnectorsValidationError(`The MCP server summary ${field} count exceeds the supported range.`);
  }
  return parsed;
}

function parseMcpServerSummary(value: unknown): McpServerSummary {
  if (!isObject(value)) throw new EnterpriseAdminConnectorsValidationError('The MCP server summary response is not an object.');
  return {
    total: summaryCount(value.total, 'total'),
    active: summaryCount(value.active, 'active'),
    disabled: summaryCount(value.disabled, 'disabled'),
  };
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

function commandAttributes(
  value: Readonly<Record<string, string>> | undefined,
): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  const normalized: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    const name = key.trim();
    if (name.length === 0 || typeof entry !== 'string') {
      throw new EnterpriseAdminConnectorsValidationError('Category attributes require a non-empty name and a text value.');
    }
    normalized[name] = entry;
  }
  return normalized;
}

function commandCategorySortOrder(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnterpriseAdminConnectorsValidationError('sort_order must be a non-negative whole number.');
  }
  return value;
}

function categoryCreateCommand(command: McpServerCategoryCreateCommand): UpsertMcpServerCategoryCommand {
  const body: UpsertMcpServerCategoryCommand = {
    category_code: requiredMatchedText(command.categoryCode, ENTITY_KEY_PATTERN, 'category_code'),
    name: requiredCommandText(command.name, 'name'),
  };
  const description = optionalCommandText(command.description);
  const parentId = optionalCommandPattern(command.parentId, INTEGER_ID_PATTERN, 'parent_id');
  const sortOrder = commandCategorySortOrder(command.sortOrder);
  const iconRef = optionalCommandText(command.iconRef);
  const tags = commandTags(command.tags);
  const attributes = commandAttributes(command.attributes);
  const lifecycleStatus = commandLifecycleStatus(command.lifecycleStatus);
  if (description !== undefined) body.description = description;
  if (parentId !== undefined) body.parent_id = parentId;
  if (sortOrder !== undefined) body.sort_order = sortOrder;
  if (iconRef !== undefined) body.icon_ref = iconRef;
  if (tags !== undefined) body.tags = [...tags];
  if (attributes !== undefined) body.attributes = attributes;
  if (lifecycleStatus !== undefined) body.lifecycle_status = lifecycleStatus;
  return body;
}

function categoryUpdateCommand(command: McpServerCategoryUpdateCommand): UpdateMcpServerCategoryCommand {
  const body: UpdateMcpServerCategoryCommand = {};
  const name = optionalCommandText(command.name);
  const parentId = optionalCommandPattern(command.parentId, INTEGER_ID_PATTERN, 'parent_id');
  const sortOrder = commandCategorySortOrder(command.sortOrder);
  const tags = commandTags(command.tags);
  const attributes = commandAttributes(command.attributes);
  const lifecycleStatus = commandLifecycleStatus(command.lifecycleStatus);
  if (name !== undefined) body.name = name;
  if (command.description !== undefined) {
    body.description = command.description === null ? null : optionalCommandText(command.description) ?? null;
  }
  if (parentId !== undefined) body.parent_id = parentId;
  if (sortOrder !== undefined) body.sort_order = sortOrder;
  if (command.iconRef !== undefined) {
    body.icon_ref = command.iconRef === null ? null : optionalCommandText(command.iconRef) ?? null;
  }
  if (tags !== undefined) body.tags = [...tags];
  if (attributes !== undefined) body.attributes = attributes;
  if (lifecycleStatus !== undefined) body.lifecycle_status = lifecycleStatus;
  if (Object.keys(body).length === 0) {
    throw new EnterpriseAdminConnectorsValidationError('No MCP category fields were provided to save.');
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

function commandSortOrder(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnterpriseAdminConnectorsValidationError('sort_order must be a non-negative integer.');
  }
  return value;
}

function toolUpsertCommand(command: McpToolUpsertCommand): UpsertMcpToolCommand {
  const body: UpsertMcpToolCommand = {
    connector_id: commandIntegerId(command.connectorId, 'connector_id'),
    tool_key: requiredMatchedText(command.toolKey, CAPABILITY_KEY_PATTERN, 'tool_key'),
    name: requiredCommandText(command.name, 'name'),
  };
  const description = optionalCommandText(command.description);
  const inputSchemaJson = commandJsonObject(command.inputSchemaJson, 'input_schema_json');
  const outputSchemaJson = commandJsonObject(command.outputSchemaJson, 'output_schema_json');
  const riskLevel = optionalCommandText(command.riskLevel);
  if (description !== undefined) body.description = description;
  if (inputSchemaJson !== undefined) body.input_schema_json = inputSchemaJson;
  if (outputSchemaJson !== undefined) body.output_schema_json = outputSchemaJson;
  if (riskLevel !== undefined) body.risk_level = riskLevel;
  if (command.requiresApproval !== undefined) body.requires_approval = command.requiresApproval;
  if (command.enabled !== undefined) body.enabled = command.enabled;
  const sortWeight = commandSortOrder(command.sortWeight);
  if (sortWeight !== undefined) body.sort_weight = sortWeight;
  return body;
}

function resourceUpsertCommand(command: McpResourceUpsertCommand): UpsertMcpResourceCommand {
  const body: UpsertMcpResourceCommand = {
    connector_id: commandIntegerId(command.connectorId, 'connector_id'),
    resource_key: requiredMatchedText(command.resourceKey, CAPABILITY_KEY_PATTERN, 'resource_key'),
    uri: requiredCommandText(command.uri, 'uri'),
    name: requiredCommandText(command.name, 'name'),
  };
  const description = optionalCommandText(command.description);
  const mimeType = optionalCommandText(command.mimeType);
  if (description !== undefined) body.description = description;
  if (mimeType !== undefined) body.mime_type = mimeType;
  if (command.enabled !== undefined) body.enabled = command.enabled;
  return body;
}

function promptUpsertCommand(command: McpPromptUpsertCommand): UpsertMcpPromptCommand {
  const body: UpsertMcpPromptCommand = {
    connector_id: commandIntegerId(command.connectorId, 'connector_id'),
    prompt_key: requiredMatchedText(command.promptKey, CAPABILITY_KEY_PATTERN, 'prompt_key'),
    name: requiredCommandText(command.name, 'name'),
  };
  const description = optionalCommandText(command.description);
  const argumentsSchemaJson = commandJsonObject(command.argumentsSchemaJson, 'arguments_schema_json');
  if (description !== undefined) body.description = description;
  if (argumentsSchemaJson !== undefined) body.arguments_schema_json = argumentsSchemaJson;
  if (command.enabled !== undefined) body.enabled = command.enabled;
  return body;
}

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

function validatedShelfCode(value: string): string {
  return requiredMatchedText(value, SHELF_CODE_PATTERN, 'shelfCode');
}

function featuredShelfUpsertCommand(command: McpFeaturedShelfUpsertCommand): UpsertFeaturedShelfCommand {
  if (command.kind !== 'item' && command.kind !== 'collection') {
    throw new EnterpriseAdminConnectorsValidationError('The featured shelf kind is not supported.');
  }
  const members = command.members.map((member) => {
    const itemKey = requiredCommandText(member.itemKey, 'itemKey');
    const displayName = optionalCommandText(member.displayName);
    const displayDescription = optionalCommandText(member.displayDescription);
    return {
      ...{ itemKey },
      ...(member.sortOrder !== undefined ? { sortOrder: member.sortOrder } : {}),
      ...(member.installWithCollection !== undefined ? { installWithCollection: member.installWithCollection } : {}),
      ...(displayName !== undefined ? { displayName } : {}),
      ...(displayDescription !== undefined ? { displayDescription } : {}),
    };
  });
  if (members.length === 0) {
    throw new EnterpriseAdminConnectorsValidationError('The featured shelf must contain at least one member.');
  }
  if (command.kind === 'item' && members.length !== 1) {
    throw new EnterpriseAdminConnectorsValidationError('An item shelf must contain exactly one member.');
  }
  const body: UpsertFeaturedShelfCommand = {
    kind: command.kind,
    title: requiredCommandText(command.title, 'title'),
    members,
  };
  const description = optionalCommandText(command.description);
  const artworkUrl = optionalCommandText(command.artworkUrl);
  const visibility = commandVisibility(command.visibility);
  const allowedRoleCodes = commandRoleCodes(command.allowedRoleCodes);
  if (description !== undefined) body.description = description;
  if (artworkUrl !== undefined) body.artworkUrl = artworkUrl;
  if (command.sortOrder !== undefined) body.sortOrder = command.sortOrder;
  if (visibility !== undefined) body.visibility = visibility;
  if (allowedRoleCodes !== undefined) body.allowedRoleCodes = [...allowedRoleCodes];
  return body;
}

export function createEnterpriseAdminConnectorsService(
  apis: EnterpriseAdminConnectorsApis,
): EnterpriseAdminConnectorsService {
  const readFeaturedShelfCodes = async (): Promise<ReadonlySet<string>> => {
    const codes = new Set<string>();
    for (let page = 1; page <= 100; page += 1) {
      const result = await apis.mcpAdmin.featuredShelves.list({ scope: 'mcp', page, pageSize: 200 });
      for (const item of result.items) codes.add(parseMcpFeaturedShelf(item).shelfCode);
      const total = Number(result.pageInfo.totalItems ?? result.items.length);
      if (!Number.isSafeInteger(total) || total < 0) {
        throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf pagination total is invalid.');
      }
      if (page >= Math.max(1, Math.ceil(total / 200))) return codes;
    }
    throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf response exceeds the supported page limit.');
  };
  return {
    async listServers(query) {
      return requestConnectors(async () => {
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.list(listParams(normalized));
        return toPageResult(page, page.pageInfo, normalized, parseMcpServer);
      });
    },
    async retrieveServerSummary(query) {
      return requestConnectors(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const categoryCode = query.categoryCode?.trim() ?? '';
        const result = await apis.mcpAdmin.servers.summary.retrieve({
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(categoryCode.length > 0 ? { categoryCode } : {}),
        }, query.signal === undefined ? undefined : { signal: query.signal });
        return parseMcpServerSummary(result);
      });
    },
    async listCategories() {
      return requestConnectors(async () => {
        const collected: McpServerCategory[] = [];
        let page = 1;
        for (;;) {
          const result = await apis.mcpAdmin.categories.list({ page, pageSize: CATEGORY_PAGE_SIZE });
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
    async getCategory(categoryCode) {
      return requestConnectors(async () => {
        const code = requiredMatchedText(categoryCode, ENTITY_KEY_PATTERN, 'category_code');
        return parseMcpServerCategory(await apis.mcpAdmin.categories.retrieve(code));
      });
    },
    async createCategory(command) {
        return requestConnectors(async () => parseMcpServerCategory(await apis.mcpAdmin.categories.create(categoryCreateCommand(command))));
    },
    async updateCategory(categoryCode, command) {
      return requestConnectors(async () => {
        const code = requiredMatchedText(categoryCode, ENTITY_KEY_PATTERN, 'category_code');
        return parseMcpServerCategory(await apis.mcpAdmin.categories.update(code, categoryUpdateCommand(command)));
      });
    },
    async deleteCategory(categoryCode) {
      await requestConnectors(async () => {
        const code = requiredMatchedText(categoryCode, ENTITY_KEY_PATTERN, 'category_code');
        await apis.mcpAdmin.categories.delete(code);
      });
    },
    async moveCategory(categoryCode, direction) {
      await requestConnectors(async () => {
        const code = requiredMatchedText(categoryCode, ENTITY_KEY_PATTERN, 'category_code');
        if (direction !== 'up' && direction !== 'down') {
          throw new EnterpriseAdminConnectorsValidationError('The category move direction is not supported.');
        }
        const body: MoveMcpServerCategoryCommand = { direction };
        await apis.mcpAdmin.categories.move(code, body);
      });
    },
    async setCategoriesStatus(status) {
      return requestConnectors(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminConnectorsValidationError('The bulk category target status is not supported.');
        }
        const body: SetMcpCategoriesStatusCommand = { lifecycle_status: status };
        return parseMcpBulkSetStatusResult(await apis.mcpAdmin.categories.bulkStatus(body));
      });
    },
    async listCategoryTemplates(signal) {
      return requestConnectors(async () => apis.mcpAdmin.categories.templates.retrieve(
        signal === undefined ? undefined : { signal },
      ));
    },
    async applyCategoryTemplate(templateCode, locale) {
      return requestConnectors(async () => {
        const code = requiredMatchedText(templateCode, ENTITY_KEY_PATTERN, 'template_code');
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminConnectorsValidationError('The category template locale is not supported.');
        }
        const result = await apis.mcpAdmin.categories.templates.apply(code, { locale });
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
      return requestConnectors(async () => apis.mcpAdmin.servers.templates.retrieve(
        signal === undefined ? undefined : { signal },
      ));
    },
    async applyDataTemplate(templateCode, locale) {
      return requestConnectors(async () => {
        const code = requiredMatchedText(templateCode, ENTITY_KEY_PATTERN, 'template_code');
        if (locale !== 'zh-CN' && locale !== 'en-US') {
          throw new EnterpriseAdminConnectorsValidationError('The data template locale is not supported.');
        }
        const result = await apis.mcpAdmin.servers.templates.apply(code, { locale });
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
    async createServer(command) {
      return requestConnectors(async () => parseMcpServer(await apis.mcpAdmin.servers.create(serverCreateCommand(command))));
    },
    async updateServer(serverKey, command) {
      return requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        return parseMcpServer(await apis.mcpAdmin.servers.update(key, serverUpdateCommand(command)));
      });
    },
    async deleteServer(serverKey) {
      await requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        await apis.mcpAdmin.servers.delete(key);
      });
    },
    async listConnectors(serverId, query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.connectors.list(id, {
          page: normalized.page,
          pageSize: normalized.pageSize,
          ...(normalized.keyword !== undefined ? { q: normalized.keyword } : {}),
        });
        return toPageResult(page, page.pageInfo, normalized, parseMcpConnector);
      });
    },
    async getConnector(serverId, connectorKey) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(connectorKey, ENTITY_KEY_PATTERN, 'connector_key');
        return parseMcpConnector(await apis.mcpAdmin.servers.connectors.retrieve(id, key));
      });
    },
    async listTools(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.tools.list(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpTool);
      });
    },
    async getTool(serverId, toolKey) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(toolKey, CAPABILITY_KEY_PATTERN, 'tool_key');
        return parseMcpTool(await apis.mcpAdmin.servers.tools.retrieve(id, key));
      });
    },
    async upsertTool(serverId, command) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        return parseMcpTool(await apis.mcpAdmin.servers.tools.create(id, toolUpsertCommand(command)));
      });
    },
    async deleteTool(serverId, toolKey) {
      await requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(toolKey, CAPABILITY_KEY_PATTERN, 'tool_key');
        await apis.mcpAdmin.servers.tools.delete(id, key);
      });
    },
    async listResources(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.resources.list(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpResource);
      });
    },
    async getResource(serverId, resourceKey) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(resourceKey, CAPABILITY_KEY_PATTERN, 'resource_key');
        return parseMcpResource(await apis.mcpAdmin.servers.resources.retrieve(id, key));
      });
    },
    async upsertResource(serverId, command) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        return parseMcpResource(await apis.mcpAdmin.servers.resources.create(id, resourceUpsertCommand(command)));
      });
    },
    async deleteResource(serverId, resourceKey) {
      await requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(resourceKey, CAPABILITY_KEY_PATTERN, 'resource_key');
        await apis.mcpAdmin.servers.resources.delete(id, key);
      });
    },
    async listPrompts(query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(query.serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.prompts.list(id, collectionParams(normalized, query.includeDisabled));
        return toPageResult(page, page.pageInfo, normalized, parseMcpPrompt);
      });
    },
    async getPrompt(serverId, promptKey) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(promptKey, CAPABILITY_KEY_PATTERN, 'prompt_key');
        return parseMcpPrompt(await apis.mcpAdmin.servers.prompts.retrieve(id, key));
      });
    },
    async upsertPrompt(serverId, command) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        return parseMcpPrompt(await apis.mcpAdmin.servers.prompts.create(id, promptUpsertCommand(command)));
      });
    },
    async deletePrompt(serverId, promptKey) {
      await requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(promptKey, CAPABILITY_KEY_PATTERN, 'prompt_key');
        await apis.mcpAdmin.servers.prompts.delete(id, key);
      });
    },
    async upsertConnector(serverId, command) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        return parseMcpConnector(await apis.mcpAdmin.servers.connectors.create(id, connectorUpsertCommand(command)));
      });
    },
    async deleteConnector(serverId, connectorKey) {
      await requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const key = requiredMatchedText(connectorKey, ENTITY_KEY_PATTERN, 'connector_key');
        await apis.mcpAdmin.servers.connectors.delete(id, key);
      });
    },
    async listInvocations(serverId, query) {
      return requestConnectors(async () => {
        const id = commandIntegerId(serverId, 'server_id');
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.invocations.list({
          page: normalized.page,
          pageSize: normalized.pageSize,
          serverId: id,
          ...(normalized.keyword !== undefined ? { q: normalized.keyword } : {}),
        });
        return toPageResult(page, page.pageInfo, normalized, parseMcpInvocation);
      });
    },
    async setServersStatus(status, categoryCode) {
      return requestConnectors(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminConnectorsValidationError('The bulk server target status is not supported.');
        }
        const body: SetMcpServersStatusCommand = { lifecycle_status: status };
        const narrowed = optionalCommandText(categoryCode);
        if (narrowed !== undefined) body.category_code = narrowed;
        return parseMcpBulkSetStatusResult(await apis.mcpAdmin.servers.bulkStatus(body));
      });
    },
    async listFeaturedShelves() {
      return requestConnectors(async () => {
        const shelves: McpFeaturedShelf[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.mcpAdmin.featuredShelves.list({ scope: 'mcp', page, pageSize: 200 });
          shelves.push(...result.items.map(parseMcpFeaturedShelf));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return shelves;
          }
        }
        throw new EnterpriseAdminConnectorsValidationError('The MCP featured shelf response exceeds the supported page limit.');
      });
    },
    async upsertFeaturedShelf(command) {
      return requestConnectors(async () => {
        const provided = command.shelfCode === undefined ? '' : validatedShelfCode(command.shelfCode);
        const previous = command.previousShelfCode === undefined ? '' : validatedShelfCode(command.previousShelfCode);
        if (provided.length > 0 && previous.length > 0 && previous !== provided) {
          const existingCodes = await readFeaturedShelfCodes();
          if (existingCodes.has(provided)) {
            throw new EnterpriseAdminConnectorsValidationError('The shelfCode already exists.');
          }
          const updated = parseMcpFeaturedShelf(
            await apis.mcpAdmin.featuredShelves.update('mcp', provided, featuredShelfUpsertCommand(command)),
          );
          await apis.mcpAdmin.featuredShelves.delete('mcp', previous);
          return updated;
        }
        const shelfCode = provided.length > 0
          ? provided
          : generateUniqueEntityCode(command.title, await readFeaturedShelfCodes(), {
              prefix: 'shelf-',
              fallback: 'shelf',
              maxBaseLength: 40,
            });
        return parseMcpFeaturedShelf(await apis.mcpAdmin.featuredShelves.update('mcp', shelfCode, featuredShelfUpsertCommand(command)));
      });
    },
    async deleteFeaturedShelf(shelfCode) {
      await requestConnectors(async () => {
        await apis.mcpAdmin.featuredShelves.delete('mcp', validatedShelfCode(shelfCode));
      });
    },
    async listPublicMarketServers(query) {
      return requestConnectors(async () => {
        const normalized = normalizeQuery(query);
        const page = await apis.mcpAdmin.servers.public.list(listParams(normalized));
        return toPageResult(page, page.pageInfo, normalized, (item) => ({
          ...parseMcpServer(item),
          sourceScope: 'tenant' as const,
        }));
      });
    },
    async importPublicMarketServer(serverKey) {
      return requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        return parseMcpServer(await apis.mcpAdmin.servers.public.import(key));
      });
    },
    async listPublicMarketCategories(query) {
      return requestConnectors(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const page = pageNumber(query.page, 1);
        const pageSize = pageSizeValue(query.pageSize, 20);
        const result = await apis.mcpAdmin.categories.public.list({
          page,
          pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
        }, query.signal === undefined ? undefined : { signal: query.signal });
        return {
          items: result.items.map((item) => ({ ...parseMcpServerCategory(item), sourceScope: 'tenant' as const })),
          total: totalItems(result.pageInfo.totalItems),
          page,
          pageSize,
        };
      });
    },
    async importPublicMarketCategory(categoryCode) {
      return requestConnectors(async () => {
        const code = requiredMatchedText(categoryCode, ENTITY_KEY_PATTERN, 'category_code');
        return parseMcpServerCategory(await apis.mcpAdmin.categories.public.import(code));
      });
    },
    async listPublicMarketServerPublications() {
      return requestConnectors(async () => {
        const collected: string[] = [];
        let page = 1;
        for (;;) {
          const result = await apis.mcpAdmin.servers.public.publications.list({ page, pageSize: 100 });
          for (const item of result.items) {
            const sourceId = isObject(item) ? item.source_id : undefined;
            if (typeof sourceId !== 'string' || !/^[0-9]+$/u.test(sourceId)) {
              throw new EnterpriseAdminConnectorsValidationError('The MCP public publication source id is invalid.');
            }
            collected.push(sourceId);
          }
          const total = totalItems(result.pageInfo.totalItems ?? result.items.length);
          if (result.items.length === 0 || page >= Math.max(1, Math.ceil(total / 100)) || page >= 100) {
            return collected;
          }
          page += 1;
        }
      });
    },
    async publishPublicMarketServer(serverKey) {
      return requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        await apis.mcpAdmin.servers.public.publish(key);
      });
    },
    async unpublishPublicMarketServer(serverKey) {
      return requestConnectors(async () => {
        const key = requiredMatchedText(serverKey, SERVER_KEY_PATTERN, 'server_key');
        await apis.mcpAdmin.servers.public.unpublish(key);
      });
    },
    async listPublicMarketFeaturedShelves(query) {
      return requestConnectors(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const page = pageNumber(query.page, 1);
        const pageSize = pageSizeValue(query.pageSize, 20);
        const result = await apis.mcpAdmin.featuredShelves.public.list({
          scope: 'mcp',
          page,
          pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
        }, query.signal === undefined ? undefined : { signal: query.signal });
        return {
          items: result.items.map((item) => ({ ...parseMcpFeaturedShelf(item), sourceScope: 'tenant' as const })),
          total: totalItems(result.pageInfo.totalItems),
          page,
          pageSize,
        };
      });
    },
    async importPublicMarketFeaturedShelf(shelfCode) {
      return requestConnectors(async () => {
        const code = validatedShelfCode(shelfCode);
        return parseMcpFeaturedShelf(await apis.mcpAdmin.featuredShelves.public.import(code));
      });
    },
    async retrieveVisibilityPolicy() {
      return requestConnectors(async () => parseMcpVisibilityPolicy(await apis.mcpAdmin.visibilityPolicy.retrieve()));
    },
    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestConnectors(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminConnectorsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseMcpVisibilityPolicy(await apis.mcpAdmin.visibilityPolicy.retrieve());
        const body: UpdateVisibilityPolicyCommand = {
          role_restriction_enabled: roleRestrictionEnabled,
          expected_version: current.version,
        };
        return parseMcpVisibilityPolicy(await apis.mcpAdmin.visibilityPolicy.update(body));
      });
    },
  };
}
