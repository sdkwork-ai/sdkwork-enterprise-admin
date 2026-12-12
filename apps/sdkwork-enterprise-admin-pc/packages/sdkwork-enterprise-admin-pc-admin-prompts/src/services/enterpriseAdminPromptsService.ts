import type {
  AdminPromptCreateRequest,
  AdminPromptVersionCreateRequest,
  SdkWorkPageData,
  SdkworkPromptsBackendClient,
} from '@sdkwork/prompts-backend-sdk';

type PromptsAdminNamespace = SdkworkPromptsBackendClient['promptsAdmin']['prompts']['admin'];
type PromptsDefinitionsApi = PromptsAdminNamespace['definitions'];
type PromptsVersionsApi = PromptsAdminNamespace['versions'];
type PromptsBindingsApi = PromptsAdminNamespace['bindings'];

export interface EnterpriseAdminPromptsApis {
  readonly definitions: Pick<PromptsDefinitionsApi, 'list' | 'create'>;
  readonly versions: Pick<PromptsVersionsApi, 'list' | 'create' | 'publish'>;
  readonly bindings: Pick<PromptsBindingsApi, 'list'>;
}

export interface EnterpriseAdminPromptDefinition {
  readonly id: string;
  readonly promptKey: string;
  readonly name: string;
  readonly description: string | null;
  readonly categoryId: string | null;
  readonly categoryCode: string | null;
  readonly promptType: string;
  readonly visibility: string;
  readonly status: string;
  readonly tags: readonly string[];
  readonly latestVersionId: string | null;
  readonly publishedVersionId: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface EnterpriseAdminPromptVersion {
  readonly id: string;
  readonly promptId: string;
  readonly versionNo: string;
  readonly title: string;
  readonly content: string;
  readonly lifecycleStatus: string;
  readonly reviewStatus: string;
  readonly publishedAt: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface EnterpriseAdminPromptBinding {
  readonly id: string;
  readonly promptId: string;
  readonly promptVersionId: string | null;
  readonly ownerType: string;
  readonly ownerId: string;
  readonly bindingRole: string;
  readonly priority: number;
  readonly enabled: boolean;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface EnterpriseAdminPromptListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
}

export interface EnterpriseAdminPromptPage {
  readonly items: readonly EnterpriseAdminPromptDefinition[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface EnterpriseAdminPromptCreateCommand {
  readonly name: string;
  readonly description?: string;
  readonly content: string;
  readonly category?: string;
}

export interface EnterpriseAdminPromptsService {
  listDefinitions(query: EnterpriseAdminPromptListQuery): Promise<EnterpriseAdminPromptPage>;
  createDefinition(command: EnterpriseAdminPromptCreateCommand): Promise<EnterpriseAdminPromptDefinition>;
  listVersions(definitionId: string): Promise<readonly EnterpriseAdminPromptVersion[]>;
  publishVersion(definitionId: string, versionId: string): Promise<EnterpriseAdminPromptVersion>;
  listBindings(definitionId: string): Promise<readonly EnterpriseAdminPromptBinding[]>;
}

export class EnterpriseAdminPromptsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_PROMPTS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminPromptsValidationError';
  }
}

export type EnterpriseAdminPromptsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminPromptsServiceError extends Error {
  readonly code: EnterpriseAdminPromptsServiceErrorCode;

  constructor(code: EnterpriseAdminPromptsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminPromptsServiceError';
    this.code = code;
  }
}

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toPromptsServiceError(reason: unknown): EnterpriseAdminPromptsValidationError | EnterpriseAdminPromptsServiceError {
  if (reason instanceof EnterpriseAdminPromptsValidationError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus')
    ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminPromptsServiceError('AUTH_REQUIRED', 'The session has no valid access token. Sign in again and retry.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminPromptsServiceError('PERMISSION_DENIED', 'The current account is not allowed to manage custom instructions.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminPromptsServiceError('NOT_FOUND', 'The requested prompt resource does not exist or was removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminPromptsServiceError('VALIDATION_FAILED', 'The submitted prompt data is invalid. Review the values and retry.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminPromptsServiceError('CONFLICT', 'The prompt data changed. Refresh and retry.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminPromptsServiceError('NETWORK_FAILED', 'The custom instructions service could not be reached. Check the network and retry.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminPromptsServiceError('TIMEOUT', 'The custom instructions service timed out. Retry later.', reason);
  }
  return new EnterpriseAdminPromptsServiceError('SERVER_FAILED', 'The custom instructions service is temporarily unavailable. Retry later.', reason);
}

async function requestPrompts<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toPromptsServiceError(reason);
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function scalarText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function optionalText(value: unknown): string | null {
  const parsed = scalarText(value);
  return parsed !== null && parsed.trim().length > 0 ? parsed : null;
}

function requiredText(value: unknown, field: string): string {
  const parsed = optionalText(value);
  if (parsed === null) {
    throw new EnterpriseAdminPromptsValidationError(`Prompt response is missing a valid "${field}" field.`);
  }
  return parsed;
}

function optionalBoolean(value: unknown): boolean {
  return value === true;
}

function optionalNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.floor(value);
}

function stringList(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

export function parseEnterpriseAdminPromptDefinition(value: unknown): EnterpriseAdminPromptDefinition {
  if (!isRecord(value)) throw new EnterpriseAdminPromptsValidationError('Prompt definition response is not an object.');
  return {
    id: requiredText(value.id ?? value.promptId, 'id'),
    promptKey: optionalText(value.promptKey) ?? '',
    name: requiredText(value.name, 'name'),
    description: optionalText(value.description),
    categoryId: optionalText(value.categoryId),
    categoryCode: optionalText(value.categoryCode),
    promptType: optionalText(value.promptType) ?? '',
    visibility: optionalText(value.visibility) ?? '',
    status: optionalText(value.status) ?? '',
    tags: stringList(value.tags),
    latestVersionId: optionalText(value.latestVersionId),
    publishedVersionId: optionalText(value.publishedVersionId),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
  };
}

export function parseEnterpriseAdminPromptVersion(value: unknown): EnterpriseAdminPromptVersion {
  if (!isRecord(value)) throw new EnterpriseAdminPromptsValidationError('Prompt version response is not an object.');
  return {
    id: requiredText(value.id ?? value.promptVersionId, 'id'),
    promptId: requiredText(value.promptId, 'promptId'),
    versionNo: requiredText(value.versionNo, 'versionNo'),
    title: optionalText(value.title) ?? '',
    content: optionalText(value.content) ?? '',
    lifecycleStatus: optionalText(value.lifecycleStatus) ?? '',
    reviewStatus: optionalText(value.reviewStatus) ?? '',
    publishedAt: optionalText(value.publishedAt),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
  };
}

export function parseEnterpriseAdminPromptBinding(value: unknown): EnterpriseAdminPromptBinding {
  if (!isRecord(value)) throw new EnterpriseAdminPromptsValidationError('Prompt binding response is not an object.');
  return {
    id: requiredText(value.id ?? value.bindingId, 'id'),
    promptId: requiredText(value.promptId, 'promptId'),
    promptVersionId: optionalText(value.promptVersionId),
    ownerType: requiredText(value.ownerType, 'ownerType'),
    ownerId: requiredText(value.ownerId, 'ownerId'),
    bindingRole: requiredText(value.bindingRole, 'bindingRole'),
    priority: optionalNumber(value.priority, 0),
    enabled: optionalBoolean(value.enabled),
    createdAt: optionalText(value.createdAt),
    updatedAt: optionalText(value.updatedAt),
  };
}

function normalizePage(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) return 1;
  return value;
}

function normalizePageSize(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) return DEFAULT_PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, value);
}

function totalItems(pageInfo: SdkWorkPageData['pageInfo']): number {
  const raw = pageInfo.totalItems;
  if (raw === undefined) return 0;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function toDefinitionPage(page: SdkWorkPageData, query: EnterpriseAdminPromptListQuery): EnterpriseAdminPromptPage {
  const pageInfo = page.pageInfo;
  return {
    items: page.items.map(parseEnterpriseAdminPromptDefinition),
    total: totalItems(pageInfo),
    page: pageInfo.mode === 'offset' ? normalizePage(optionalNumber(pageInfo.page, query.page)) : query.page,
    pageSize: pageInfo.mode === 'offset' ? normalizePageSize(optionalNumber(pageInfo.pageSize, query.pageSize)) : query.pageSize,
  };
}

function requiredCommandText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminPromptsValidationError(`Please complete the "${field}" field.`);
  }
  return trimmed;
}

function optionalCommandText(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new EnterpriseAdminPromptsValidationError(`The "${field}" field cannot be blank.`);
  }
  return trimmed;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function toEnterpriseAdminPromptKey(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 48);
  const suffix = fnv1a(name.trim());
  return normalized.length > 0 ? `${normalized}-${suffix}` : `prompt-${suffix}`;
}

function toCreateRequest(name: string, description: string | undefined, category: string | undefined): AdminPromptCreateRequest {
  return {
    promptKey: toEnterpriseAdminPromptKey(name),
    name,
    ...(description !== undefined ? { description } : {}),
    ...(category !== undefined ? { categoryId: category } : {}),
  };
}

function toInitialVersionRequest(name: string, content: string): AdminPromptVersionCreateRequest {
  return {
    versionNo: '1',
    title: name,
    content,
  };
}

export function createEnterpriseAdminPromptsService(apis: EnterpriseAdminPromptsApis): EnterpriseAdminPromptsService {
  return {
    async listDefinitions(query) {
      return requestPrompts(async () => {
        const page = normalizePage(query.page);
        const pageSize = normalizePageSize(query.pageSize);
        const keyword = query.keyword?.trim();
        const listParams = {
          page,
          pageSize,
          ...(keyword !== undefined && keyword.length > 0 ? { q: keyword } : {}),
        };
        const result = await apis.definitions.list(listParams);
        return toDefinitionPage(result, { page, pageSize });
      });
    },
    async createDefinition(command) {
      return requestPrompts(async () => {
        const name = requiredCommandText(command.name, 'name');
        const content = requiredCommandText(command.content, 'content');
        const description = optionalCommandText(command.description, 'description');
        const category = optionalCommandText(command.category, 'category');
        const created = parseEnterpriseAdminPromptDefinition(
          await apis.definitions.create(toCreateRequest(name, description, category)),
        );
        const version = parseEnterpriseAdminPromptVersion(
          await apis.versions.create(created.id, toInitialVersionRequest(name, content)),
        );
        return { ...created, latestVersionId: version.id };
      });
    },
    async listVersions(definitionId) {
      return requestPrompts(async () => {
        const promptId = requiredCommandText(definitionId, 'definition id');
        const result = await apis.versions.list(promptId);
        return result.items.map(parseEnterpriseAdminPromptVersion);
      });
    },
    async publishVersion(definitionId, versionId) {
      return requestPrompts(async () => {
        const promptId = requiredCommandText(definitionId, 'definition id');
        const id = requiredCommandText(versionId, 'version id');
        const published = parseEnterpriseAdminPromptVersion(await apis.versions.publish(id));
        if (published.promptId !== promptId) {
          throw new EnterpriseAdminPromptsValidationError('The published version does not belong to the selected definition.');
        }
        return published;
      });
    },
    async listBindings(definitionId) {
      return requestPrompts(async () => {
        const promptId = requiredCommandText(definitionId, 'definition id');
        const result = await apis.bindings.list(promptId);
        return result.items.map(parseEnterpriseAdminPromptBinding);
      });
    },
  };
}
