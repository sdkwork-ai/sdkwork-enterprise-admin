import type {
  CreatePluginCommand,
  SdkworkBackendClient,
  SetPluginsStatusCommand,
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
  /** Parent category id; `0` is the top-level sentinel. */
  readonly parentId: string;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
  readonly lifecycleStatus: EnterprisePluginLifecycleStatus;
  readonly version: string;
}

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
  readonly shelfCode: string;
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

export interface EnterpriseAdminPluginsPage {
  readonly items: readonly EnterprisePlugin[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Structural slice of the generated plugins backend client consumed by this package.
 * The composition root supplies the `SdkworkBackendClient.pluginsAdmin` surface.
 */
export interface EnterpriseAdminPluginsApis {
  readonly pluginsAdmin: Pick<
    SdkworkBackendClient['pluginsAdmin'],
    | 'listPlugins'
    | 'createPlugin'
    | 'updatePlugin'
    | 'deletePlugin'
    | 'listCategories'
    | 'setPluginsStatus'
    | 'getVisibilityPolicy'
    | 'updateVisibilityPolicy'
  >;
  readonly featuredShelves: Pick<
    SdkworkBackendClient['pluginsAdmin']['featuredShelves'],
    'list' | 'upsert' | 'delete'
  >;
}

export interface EnterpriseAdminPluginsService {
  listPlugins(query: EnterpriseAdminPluginsListQuery): Promise<EnterpriseAdminPluginsPage>;
  createPlugin(command: EnterprisePluginCreateCommand): Promise<EnterprisePlugin>;
  updatePlugin(pluginKey: string, command: EnterprisePluginUpdateCommand): Promise<EnterprisePlugin>;
  deletePlugin(pluginKey: string): Promise<void>;
  /**
   * Platform-owned plugin categories, read-only: enterprise administrators
   * select an existing category for their own plugins but never administer
   * the taxonomy itself (no create/update/delete/move/bulk surface here).
   */
  listCategories(signal?: AbortSignal): Promise<readonly EnterprisePluginCategory[]>;
  /** Tenant-wide flip: `active` enables every disabled plugin; `disabled` disables every active one. */
  setPluginsStatus(status: 'active' | 'disabled', categoryCode?: string): Promise<EnterpriseBulkSetStatusResult>;
  listFeaturedShelves(signal?: AbortSignal): Promise<readonly EnterpriseFeaturedShelf[]>;
  upsertFeaturedShelf(command: EnterpriseFeaturedShelfUpsertCommand): Promise<EnterpriseFeaturedShelf>;
  deleteFeaturedShelf(shelfCode: string): Promise<void>;
  retrieveVisibilityPolicy(signal?: AbortSignal): Promise<EnterpriseVisibilityPolicy>;
  updateVisibilityPolicy(roleRestrictionEnabled: boolean): Promise<EnterpriseVisibilityPolicy>;
}

export type EnterpriseAdminPluginsServiceErrorCode =
  | 'AUTH_REQUIRED'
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
    versionLabel: requiredText(value.versionLabel, 'versionLabel'),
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
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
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
    parentId: typeof value.parentId === 'string' && value.parentId.length > 0 ? value.parentId : '0',
    sortOrder: optionalNumber(value.sortOrder, 0),
    iconRef: nullableText(value.iconRef),
    tags: stringList(value.tags),
    lifecycleStatus: lifecycleStatusValue(value.lifecycleStatus),
    version: requiredText(value.version, 'version'),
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
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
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

const SHELF_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

function validatedShelfCode(value: string): string {
  const shelfCode = requiredCommandText(value, 'shelfCode');
  if (!SHELF_CODE_PATTERN.test(shelfCode)) {
    throw new EnterpriseAdminPluginsValidationError('The shelfCode format is invalid.');
  }
  return shelfCode;
}

function featuredShelfUpsertCommand(command: EnterpriseFeaturedShelfUpsertCommand): UpsertFeaturedShelfCommand {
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
    shelfCode: validatedShelfCode(command.shelfCode),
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

export function createEnterpriseAdminPluginsService(
  apis: EnterpriseAdminPluginsApis,
): EnterpriseAdminPluginsService {
  return {
    async listPlugins(query) {
      return requestPlugins(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.pluginsAdmin.listPlugins({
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

    async createPlugin(command) {
      return requestPlugins(async () => parseEnterprisePlugin(await apis.pluginsAdmin.createPlugin(pluginCreateCommand(command))));
    },

    async updatePlugin(pluginKey, command) {
      return requestPlugins(async () => {
        const key = validatedPluginKey(pluginKey);
        return parseEnterprisePlugin(await apis.pluginsAdmin.updatePlugin(key, pluginUpdateCommand(command)));
      });
    },

    async deletePlugin(pluginKey) {
      await requestPlugins(async () => {
        await apis.pluginsAdmin.deletePlugin(validatedPluginKey(pluginKey));
      });
    },

    async listCategories(signal) {
      return requestPlugins(async () => {
        const categories: EnterprisePluginCategory[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.pluginsAdmin.listCategories({ page, pageSize: 200 }, requestOptions(signal));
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

    async setPluginsStatus(status, categoryCode) {
      return requestPlugins(async () => {
        if (status !== 'active' && status !== 'disabled') {
          throw new EnterpriseAdminPluginsValidationError('The bulk plugin target status is not supported.');
        }
        const body: SetPluginsStatusCommand = { lifecycleStatus: status };
        const narrowed = commandText(categoryCode);
        if (narrowed !== undefined) body.categoryCode = narrowed;
        return parseEnterpriseBulkSetStatusResult(await apis.pluginsAdmin.setPluginsStatus(body));
      });
    },

    async listFeaturedShelves(signal) {
      return requestPlugins(async () => {
        // The owning list operation publishes no pagination parameters; it serves the shelf set for the scope.
        const result = await apis.featuredShelves.list({ scope: 'plugin' }, requestOptions(signal));
        return result.items.map(parseEnterpriseFeaturedShelf);
      });
    },

    async upsertFeaturedShelf(command) {
      return requestPlugins(async () => {
        const shelfCode = validatedShelfCode(command.shelfCode);
        const body = featuredShelfUpsertCommand(command);
        const result = await apis.featuredShelves.upsert('plugin', shelfCode, body);
        if (result.item !== undefined) {
          return parseEnterpriseFeaturedShelf(result.item);
        }
        return {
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
      });
    },

    async deleteFeaturedShelf(shelfCode) {
      await requestPlugins(async () => {
        await apis.featuredShelves.delete('plugin', validatedShelfCode(shelfCode));
      });
    },

    async retrieveVisibilityPolicy(signal) {
      return requestPlugins(async () => parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.getVisibilityPolicy(requestOptions(signal))));
    },

    async updateVisibilityPolicy(roleRestrictionEnabled) {
      return requestPlugins(async () => {
        if (typeof roleRestrictionEnabled !== 'boolean') {
          throw new EnterpriseAdminPluginsValidationError('The role restriction flag must be a boolean.');
        }
        const current = parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.getVisibilityPolicy());
        const body: UpdateVisibilityPolicyCommand = {
          roleRestrictionEnabled,
          expectedVersion: current.version,
        };
        return parseEnterpriseVisibilityPolicy(await apis.pluginsAdmin.updateVisibilityPolicy(body));
      });
    },
  };
}
