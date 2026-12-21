import type {
  MemoryRecord,
  MemorySpace,
  SdkworkBackendClient as SdkworkMemoryBackendClient,
} from '@sdkwork/memory-backend-sdk';

/**
 * Read-only enterprise memory governance over the Memory backend-admin surface
 * (`memory.spaces.*`, `memory.memories` list/retrieve on the root Memory API).
 * Tenant and organization scope are resolved by the owning server from the
 * verified credential: a TENANT login reads the tenant-global
 * `organization_id=0` lane and an ORGANIZATION login reads only its own
 * positive organization lane. The console never supplies tenant or
 * organization identity. An organization-bound `40304` response maps to
 * `ORGANIZATION_LOGIN_REQUIRED` so the pages render an honest unavailable
 * state instead of an empty success. Memory content is personal data: this
 * slice is strictly read-only, renders record text as escaped text only, and
 * exposes no mutation, export, or candidate-review operation to tenant
 * administrators.
 */

export type MemoryServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'REQUEST_FAILED'
  | 'INVALID_RESPONSE';

export class EnterpriseAdminMemoryServiceError extends Error {
  readonly code: MemoryServiceErrorCode;

  constructor(code: MemoryServiceErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'EnterpriseAdminMemoryServiceError';
    this.code = code;
  }
}

export interface MemorySpaceSummary {
  readonly spaceId: string;
  readonly displayName: string;
  readonly spaceType: string;
  readonly lifecycleStatus: string;
  readonly ownerSubjectType: string;
  readonly ownerSubjectId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MemoryRecordSummary {
  readonly memoryId: string;
  readonly spaceId: string;
  readonly memoryType: MemoryRecord['memoryType'];
  readonly status: MemoryRecord['status'];
  readonly scope: string;
  readonly subject: string | null;
  readonly canonicalText: string;
  readonly summaryText: string | null;
  readonly confidence: number;
  readonly sensitivityLevel: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MemoryListQuery {
  readonly spaceId?: string;
  readonly q?: string;
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface MemoryCursorQuery {
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface MemoryCursorPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface EnterpriseAdminMemoryApis {
  readonly spaces: Pick<SdkworkMemoryBackendClient['memory']['spaces'], 'list' | 'retrieve'>;
  readonly memories: Pick<SdkworkMemoryBackendClient['memory'], 'list' | 'retrieve'>;
}

export interface EnterpriseAdminMemoryService {
  listSpaces(query: MemoryCursorQuery): Promise<MemoryCursorPage<MemorySpaceSummary>>;
  retrieveSpace(spaceId: string, signal?: AbortSignal): Promise<MemorySpaceSummary>;
  listMemories(query: MemoryListQuery): Promise<MemoryCursorPage<MemoryRecordSummary>>;
  retrieveMemory(memoryId: string, spaceId: string, signal?: AbortSignal): Promise<MemoryRecordSummary>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidResponse(field: string): EnterpriseAdminMemoryServiceError {
  return new EnterpriseAdminMemoryServiceError('INVALID_RESPONSE', `Memory response is missing a valid field: ${field}`);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw invalidResponse(field);
  return value;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function commandText(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminMemoryServiceError('VALIDATION_FAILED', `${field} is required`);
  }
  return value.trim();
}

function pageSizeValue(value: number | undefined): number {
  const pageSize = value ?? 20;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new EnterpriseAdminMemoryServiceError('VALIDATION_FAILED', 'pageSize must be within 1..100');
  }
  return pageSize;
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason ? Reflect.get(reason, key) : undefined;
}

function toMemoryError(reason: unknown): EnterpriseAdminMemoryServiceError {
  if (reason instanceof EnterpriseAdminMemoryServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  if (sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminMemoryServiceError('AUTH_REQUIRED', 'The session has no valid access token.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
  ) {
    return new EnterpriseAdminMemoryServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'This operation requires an organization login.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminMemoryServiceError('PERMISSION_DENIED', 'The current account lacks memory governance permission.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminMemoryServiceError('NOT_FOUND', 'The memory space or record no longer exists.', reason);
  }
  return new EnterpriseAdminMemoryServiceError('REQUEST_FAILED', 'Memory request failed.', reason);
}

async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toMemoryError(reason);
  }
}

function parseCursorPage(value: unknown): { readonly nextCursor: string | null; readonly hasMore: boolean } {
  if (!isRecord(value) || !isRecord(value.pageInfo)) throw invalidResponse('pageInfo');
  const nextCursor = nullableText(value.pageInfo.nextCursor);
  const hasMore = typeof value.pageInfo.hasMore === 'boolean' ? value.pageInfo.hasMore : nextCursor !== null;
  return { nextCursor, hasMore };
}

function requireItems(value: unknown): readonly unknown[] {
  if (!isRecord(value) || !Array.isArray(value.items)) throw invalidResponse('items');
  return value.items;
}

function parseSpace(value: unknown): MemorySpaceSummary {
  if (!isRecord(value)) throw invalidResponse('space');
  return {
    spaceId: requiredText(value.spaceId, 'spaceId'),
    displayName: requiredText(value.displayName, 'displayName'),
    spaceType: requiredText(value.spaceType, 'spaceType'),
    lifecycleStatus: requiredText(value.lifecycleStatus, 'lifecycleStatus'),
    ownerSubjectType: requiredText(value.ownerSubjectType, 'ownerSubjectType'),
    ownerSubjectId: requiredText(value.ownerSubjectId, 'ownerSubjectId'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

const MEMORY_TYPES: readonly MemoryRecord['memoryType'][] = [
  'working', 'session', 'semantic', 'episodic', 'procedural', 'habit', 'relationship', 'domain_knowledge',
];
const MEMORY_STATUSES: readonly MemoryRecord['status'][] = [
  'candidate', 'active', 'inactive', 'superseded', 'deleted', 'rejected',
];

function parseRecord(value: unknown): MemoryRecordSummary {
  if (!isRecord(value)) throw invalidResponse('memory');
  const memoryType = value.memoryType;
  if (!MEMORY_TYPES.includes(memoryType as MemoryRecord['memoryType'])) throw invalidResponse('memoryType');
  const status = value.status;
  if (!MEMORY_STATUSES.includes(status as MemoryRecord['status'])) throw invalidResponse('status');
  if (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence)) throw invalidResponse('confidence');
  return {
    memoryId: requiredText(value.memoryId, 'memoryId'),
    spaceId: requiredText(value.spaceId, 'spaceId'),
    memoryType: memoryType as MemoryRecord['memoryType'],
    status: status as MemoryRecord['status'],
    scope: requiredText(value.scope, 'scope'),
    subject: nullableText(value.subject),
    canonicalText: requiredText(value.canonicalText, 'canonicalText'),
    summaryText: nullableText(value.summaryText),
    confidence: value.confidence,
    sensitivityLevel: nullableText(value.sensitivityLevel),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

function requestOptions(signal: AbortSignal | undefined): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

export function createEnterpriseAdminMemoryService(
  apis: EnterpriseAdminMemoryApis,
): EnterpriseAdminMemoryService {
  return {
    async listSpaces(query) {
      const page = await run(() => apis.spaces.list({
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        pageSize: pageSizeValue(query.pageSize),
      }, requestOptions(query.signal)));
      return { items: requireItems(page).map(parseSpace), ...parseCursorPage(page) };
    },
    async retrieveSpace(spaceId, signal) {
      const space: MemorySpace = await run(() => apis.spaces.retrieve(commandText(spaceId, 'spaceId'), requestOptions(signal)));
      return parseSpace(space);
    },
    async listMemories(query) {
      const q = query.q?.trim() ?? '';
      if (q.length > 256) {
        throw new EnterpriseAdminMemoryServiceError('VALIDATION_FAILED', 'q must be 256 characters or fewer');
      }
      const page = await run(() => apis.memories.list({
        ...(q === '' ? {} : { q }),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        pageSize: pageSizeValue(query.pageSize),
        ...(query.spaceId === undefined ? {} : { spaceId: commandText(query.spaceId, 'spaceId') }),
      }, requestOptions(query.signal)));
      return { items: requireItems(page).map(parseRecord), ...parseCursorPage(page) };
    },
    async retrieveMemory(memoryId, spaceId, signal) {
      const record: MemoryRecord = await run(() => apis.memories.retrieve(
        commandText(memoryId, 'memoryId'),
        { spaceId: commandText(spaceId, 'spaceId') },
        requestOptions(signal),
      ));
      return parseRecord(record);
    },
  };
}
