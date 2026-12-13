import type {
  AdminAiModelCreateRequest,
  AdminAiModelUpdateRequest,
  SdkworkBackendClient,
} from '@sdkwork/models-backend-sdk';
import type { ConsoleListResult } from '@sdkwork/enterprise-admin-pc-core';

export type EnterpriseAdminModelType = 'chat' | 'image' | 'audio' | 'embedding' | 'music' | 'sound-effect' | 'video';

/**
 * Model types the catalog page exposes as modality tabs, in tab order.
 *
 * These are exactly the published read-label types: `rerank` and
 * `moderation` create types read back as `embedding` / `chat`, so they have
 * no dedicated tab. The list is pinned to the generated SDK's
 * `AiModelsListParams.modelType` union by the `satisfies` clause.
 */
export const ENTERPRISE_ADMIN_MODEL_TYPES = [
  'chat',
  'image',
  'audio',
  'video',
  'embedding',
  'music',
  'sound-effect',
] as const satisfies readonly EnterpriseAdminModelType[];

/**
 * Model types the create dialog offers.
 *
 * Pinned to the generated backend SDK's `AdminAiModelCreateRequest.type`
 * union: the `satisfies` clause fails the typecheck if the generated contract
 * stops declaring one of these values, and the service test asserts the list
 * is exactly the generated union. Legacy wire aliases (`music`, `sfx`, ...)
 * stay server-side only and are never offered here.
 */
export const ENTERPRISE_ADMIN_MODEL_CREATE_TYPES = [
  'chat',
  'image',
  'embedding',
  'audio',
  'video',
  'rerank',
  'moderation',
] as const satisfies readonly AdminAiModelCreateRequest['type'][];

export type EnterpriseAdminModelCreateType = (typeof ENTERPRISE_ADMIN_MODEL_CREATE_TYPES)[number];

export type EnterpriseAdminModelStatus = 'active' | 'inactive';

export interface EnterpriseAdminModelRegionPrice {
  readonly regionCode: string;
  readonly currency: string;
  readonly priceIn: string;
  readonly priceOut: string;
  readonly cacheReadPrice: string;
  readonly cacheWritePrice: string;
}

export interface EnterpriseAdminModel {
  readonly id: string;
  readonly vendorId: string;
  readonly vendorCode: string;
  readonly model: string;
  readonly name: string;
  readonly displayName: string;
  readonly type: EnterpriseAdminModelType;
  readonly status: EnterpriseAdminModelStatus;
  readonly contextTokens: number | null;
  readonly maxOutputTokens: number | null;
  readonly description: string;
  readonly apiFormat: string | null;
  readonly capabilityIntro: string | null;
  readonly supportsStreaming: boolean;
  readonly supportsTools: boolean;
  readonly supportsJsonSchema: boolean;
  readonly regionPrices: readonly EnterpriseAdminModelRegionPrice[];
  readonly calls: number;
}

export interface EnterpriseAdminModelVendor {
  readonly id: string;
  readonly vendorCode: string;
  readonly name: string;
  readonly status: EnterpriseAdminModelStatus;
  readonly color: string;
  readonly description: string;
  readonly supportedProtocols: readonly string[];
  readonly modelCount: number;
}

/**
 * Pagination envelope shared with the console list contract. The `items` projection is replaced by
 * typed model catalog entries; `total`, `page`, and `pageSize` keep the canonical console shape.
 */
export interface EnterpriseAdminModelsPage extends Omit<ConsoleListResult, 'items'> {
  readonly items: readonly EnterpriseAdminModel[];
}

export interface EnterpriseAdminModelsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  /** Modality (published read type) filter; omitted lists every type. */
  readonly type?: EnterpriseAdminModelType;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminModelCreateCommand {
  readonly vendorId: string;
  readonly model: string;
  readonly displayName: string;
  readonly type: EnterpriseAdminModelCreateType;
  readonly contextTokens: string;
  readonly description?: string;
}

export interface EnterpriseAdminModelUpdateCommand {
  readonly displayName?: string;
  readonly description?: string;
  readonly status?: EnterpriseAdminModelStatus;
  readonly type?: EnterpriseAdminModelCreateType;
}

export interface EnterpriseAdminModelsApis {
  readonly models: Pick<SdkworkBackendClient['ai']['models'], 'list' | 'create' | 'update' | 'delete'>;
  readonly modelVendors: Pick<SdkworkBackendClient['ai']['modelVendors'], 'list'>;
}

export interface EnterpriseAdminModelsService {
  listModels(query: EnterpriseAdminModelsListQuery): Promise<EnterpriseAdminModelsPage>;
  listVendors(signal?: AbortSignal): Promise<readonly EnterpriseAdminModelVendor[]>;
  createModel(command: EnterpriseAdminModelCreateCommand): Promise<EnterpriseAdminModel>;
  updateModel(modelId: string, command: EnterpriseAdminModelUpdateCommand): Promise<EnterpriseAdminModel>;
  deleteModel(modelId: string): Promise<void>;
}

export type EnterpriseAdminModelsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminModelsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_MODELS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminModelsValidationError';
  }
}

export class EnterpriseAdminModelsServiceError extends Error {
  readonly code: EnterpriseAdminModelsServiceErrorCode;

  constructor(code: EnterpriseAdminModelsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminModelsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toModelsServiceError(reason: unknown): EnterpriseAdminModelsValidationError | EnterpriseAdminModelsServiceError {
  if (reason instanceof EnterpriseAdminModelsValidationError || reason instanceof EnterpriseAdminModelsServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminModelsServiceError('AUTH_REQUIRED', 'The current session has no valid access token.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminModelsServiceError('PERMISSION_DENIED', 'The current account cannot manage the model catalog.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminModelsServiceError('NOT_FOUND', 'The model does not exist or was removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminModelsServiceError('VALIDATION_FAILED', 'The model catalog request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminModelsServiceError('CONFLICT', 'The model changed since it was loaded.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminModelsServiceError('NETWORK_FAILED', 'The model catalog service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminModelsServiceError('TIMEOUT', 'The model catalog service timed out.', reason);
  }
  return new EnterpriseAdminModelsServiceError('SERVER_FAILED', 'The model catalog service is temporarily unavailable.', reason);
}

async function requestModels<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toModelsServiceError(reason);
  }
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminModelsValidationError(`The model catalog response is missing the field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function textList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function optionalInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^[0-9]+$/u.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function nonNegativeInteger(value: unknown, field: string): number {
  const parsed = optionalInteger(value);
  if (parsed === null) {
    throw new EnterpriseAdminModelsValidationError(`The model catalog response has an invalid field: ${field}.`);
  }
  return parsed;
}

function modelType(value: unknown): EnterpriseAdminModelType {
  switch (value) {
    case 'Chat': return 'chat';
    case 'Image': return 'image';
    case 'Audio': return 'audio';
    case 'Embedding': return 'embedding';
    case 'Music': return 'music';
    case 'SoundEffect': return 'sound-effect';
    case 'Video': return 'video';
    default:
      throw new EnterpriseAdminModelsValidationError('The model catalog response contains an unsupported model type.');
  }
}

function modelStatus(value: unknown): EnterpriseAdminModelStatus {
  if (value === 'active' || value === 'inactive') return value;
  throw new EnterpriseAdminModelsValidationError('The model catalog response contains an unsupported model status.');
}

function parseRegionPrice(value: unknown): EnterpriseAdminModelRegionPrice {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelsValidationError('The model catalog response contains an invalid region price.');
  }
  return {
    regionCode: requiredText(value.regionCode, 'regionPrices.regionCode'),
    currency: requiredText(value.currency, 'regionPrices.currency'),
    // Amount sides are optional per meter: the backend groups billing meters
    // per region and serializes a side with no meter row (e.g. output price
    // for embedding models, cache prices without cache meters) as ''. Empty
    // amounts project as-is; only the region identity fields are required.
    priceIn: optionalText(value.priceIn),
    priceOut: optionalText(value.priceOut),
    cacheReadPrice: optionalText(value.cacheReadPrice),
    cacheWritePrice: optionalText(value.cacheWritePrice),
  };
}

function parseRegionPrices(value: unknown): readonly EnterpriseAdminModelRegionPrice[] {
  if (!Array.isArray(value)) return [];
  return value.map(parseRegionPrice);
}

export function parseEnterpriseAdminModel(value: unknown): EnterpriseAdminModel {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelsValidationError('The model catalog response has an invalid model entry.');
  }
  return {
    id: requiredText(value.id, 'id'),
    vendorId: requiredText(value.vendorId, 'vendorId'),
    vendorCode: requiredText(value.vendorCode, 'vendorCode'),
    model: requiredText(value.model, 'model'),
    name: requiredText(value.name, 'name'),
    displayName: requiredText(value.displayName, 'displayName'),
    type: modelType(value.type),
    status: modelStatus(value.status),
    contextTokens: optionalInteger(value.contextTokens),
    maxOutputTokens: optionalInteger(value.maxOutputTokens),
    description: optionalText(value.description),
    apiFormat: nullableText(value.apiFormat),
    capabilityIntro: nullableText(value.capabilityIntro),
    supportsStreaming: value.supportsStreaming === true,
    supportsTools: value.supportsTools === true,
    supportsJsonSchema: value.supportsJsonSchema === true,
    regionPrices: parseRegionPrices(value.regionPrices),
    calls: optionalInteger(value.calls) ?? 0,
  };
}

function parseVendor(value: unknown): EnterpriseAdminModelVendor {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelsValidationError('The model catalog response has an invalid vendor entry.');
  }
  return {
    id: requiredText(value.id, 'vendor.id'),
    vendorCode: requiredText(value.vendorCode, 'vendor.vendorCode'),
    name: requiredText(value.name, 'vendor.name'),
    status: modelStatus(value.status),
    color: optionalText(value.color),
    description: optionalText(value.description),
    supportedProtocols: textList(value.supportedProtocols),
    modelCount: nonNegativeInteger(value.modelCount, 'vendor.modelCount'),
  };
}

function parseVendorList(value: unknown): readonly EnterpriseAdminModelVendor[] {
  if (!isObject(value) || !Array.isArray(value.items)) {
    throw new EnterpriseAdminModelsValidationError('The model catalog vendor response is invalid.');
  }
  const vendors: EnterpriseAdminModelVendor[] = [];
  for (const entry of value.items) {
    // The published vendor contract wraps entries once; the live backend returns flat entries.
    // Accept both shapes without inventing data.
    if (isObject(entry) && Array.isArray(entry.items)) {
      for (const nested of entry.items) vendors.push(parseVendor(nested));
      continue;
    }
    vendors.push(parseVendor(entry));
  }
  return vendors;
}

interface ParsedPageInfo {
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

function parsePageInfo(value: unknown, query: EnterpriseAdminModelsListQuery): ParsedPageInfo {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelsValidationError('The model catalog response is missing pagination metadata.');
  }
  if (value.mode !== undefined && value.mode !== 'offset') {
    throw new EnterpriseAdminModelsValidationError('The model catalog response uses an unsupported pagination mode.');
  }
  const total = nonNegativeInteger(value.totalItems, 'pageInfo.totalItems');
  const page = typeof value.page === 'number' && Number.isSafeInteger(value.page) && value.page >= 1
    ? value.page
    : query.page;
  const pageSize = typeof value.pageSize === 'number' && Number.isSafeInteger(value.pageSize) && value.pageSize >= 1
    ? Math.min(200, value.pageSize)
    : query.pageSize;
  return { total, page, pageSize };
}

function requiredCommandText(value: string | undefined, field: string): string {
  if (value === undefined || value.trim().length === 0) {
    throw new EnterpriseAdminModelsValidationError(`Enter the ${field}.`);
  }
  return value.trim();
}

function positiveTokenText(value: string, field: string): string {
  const trimmed = value.trim();
  if (!/^[1-9][0-9]*$/u.test(trimmed)) {
    throw new EnterpriseAdminModelsValidationError(`Enter a positive integer for the ${field}.`);
  }
  return trimmed;
}

function createType(value: unknown): EnterpriseAdminModelCreateType {
  switch (value) {
    case 'chat': return 'chat';
    case 'image': return 'image';
    case 'audio': return 'audio';
    case 'embedding': return 'embedding';
    case 'video': return 'video';
    case 'rerank': return 'rerank';
    case 'moderation': return 'moderation';
    default:
      throw new EnterpriseAdminModelsValidationError('Choose a supported model type.');
  }
}

export function createEnterpriseAdminModelsService(apis: EnterpriseAdminModelsApis): EnterpriseAdminModelsService {
  return {
    async listModels(query) {
      return requestModels(async () => {
        const keyword = query.keyword?.trim();
        const page = await apis.models.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword && keyword.length > 0 ? { q: keyword } : {}),
          ...(query.type !== undefined ? { modelType: query.type } : {}),
        }, query.signal === undefined ? undefined : { signal: query.signal });
        if (!isObject(page) || !Array.isArray(page.items)) {
          throw new EnterpriseAdminModelsValidationError('The model catalog list response is invalid.');
        }
        const pageInfo = parsePageInfo(page.pageInfo, query);
        const items = page.items.map((entry: unknown) => parseEnterpriseAdminModel(entry));
        return {
          items,
          total: pageInfo.total,
          page: pageInfo.page,
          pageSize: pageInfo.pageSize,
        };
      });
    },

    async listVendors(signal) {
      return requestModels(async () => {
        const response: unknown = await apis.modelVendors.list(signal === undefined ? undefined : { signal });
        return parseVendorList(response);
      });
    },

    async createModel(command) {
      return requestModels(async () => {
        const vendorId = requiredCommandText(command.vendorId, 'model vendor');
        const model = requiredCommandText(command.model, 'model identifier');
        const displayName = requiredCommandText(command.displayName, 'model display name');
        const contextTokens = positiveTokenText(command.contextTokens, 'context token limit');
        const description = command.description?.trim() ?? '';
        const body: AdminAiModelCreateRequest = {
          vendorId,
          model,
          displayName,
          type: createType(command.type),
          regionPrices: [],
          contextTokens,
          ...(description.length > 0 ? { description } : {}),
        };
        return parseEnterpriseAdminModel(await apis.models.create(body));
      });
    },

    async updateModel(modelId, command) {
      return requestModels(async () => {
        const id = requiredCommandText(modelId, 'model identifier');
        const body: AdminAiModelUpdateRequest = {};
        if (command.displayName !== undefined) {
          body.displayName = requiredCommandText(command.displayName, 'model display name');
        }
        if (command.description !== undefined) {
          const description = command.description.trim();
          body.description = description.length > 0 ? description : null;
        }
        if (command.status !== undefined) {
          if (command.status !== 'active' && command.status !== 'inactive') {
            throw new EnterpriseAdminModelsValidationError('Choose a supported model status.');
          }
          body.status = command.status;
        }
        if (command.type !== undefined) {
          body.type = createType(command.type);
        }
        if (Object.keys(body).length === 0) {
          throw new EnterpriseAdminModelsValidationError('There are no model fields to save.');
        }
        return parseEnterpriseAdminModel(await apis.models.update(id, body));
      });
    },

    async deleteModel(modelId) {
      await requestModels(async () => {
        const id = requiredCommandText(modelId, 'model identifier');
        const result = await apis.models.delete(id);
        if (result.deleted !== true) {
          throw new EnterpriseAdminModelsServiceError('NOT_FOUND', 'The model was not deleted because it no longer exists.', undefined);
        }
      });
    },
  };
}
