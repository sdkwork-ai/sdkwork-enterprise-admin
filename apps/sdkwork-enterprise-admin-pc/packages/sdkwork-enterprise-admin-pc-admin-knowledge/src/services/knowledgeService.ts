import type {
  KnowledgeSpace,
  KnowledgeSpaceScope,
  SdkworkKnowledgebaseBackendClient,
} from '@sdkwork/knowledgebase-backend-sdk';

export type { KnowledgeSpaceScope };

/**
 * Enterprise knowledge-space governance over the Knowledgebase
 * backend-admin surface (`knowledge.spaces.list`, `knowledge.spaces.create`).
 * Spaces are classified by the owning server's `scope`
 * (personal/team/public/enterprise) and the list filter is applied
 * server-side; tenant and organization scope are resolved by the owning
 * server from the verified credential, and the returned rows are scoped to
 * the caller's resolved login lane: a TENANT login reads the tenant-global
 * `organization_id=0` lane, while an ORGANIZATION login reads only its own
 * positive organization (an enterprise administrator only ever sees spaces
 * created by members of their enterprise). The console never supplies tenant
 * or organization identity. An organization-bound `40304` response maps to
 * `ORGANIZATION_LOGIN_REQUIRED` so the page can render an honest unavailable
 * state rather than an empty success. Listing runs on the
 * read tier (`knowledge.spaces.read` for enterprise administrators, or
 * `knowledge.platform.manage` for platform operators); creation runs on
 * the write tier (`knowledge.spaces.write` or
 * `knowledge.platform.manage`) and stamps the new space into the caller's
 * organization lane with the authenticated operator as its creator.
 */

export type KnowledgeServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'REQUEST_FAILED'
  | 'INVALID_RESPONSE';

export class EnterpriseAdminKnowledgeServiceError extends Error {
  readonly code: KnowledgeServiceErrorCode;

  constructor(code: KnowledgeServiceErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'EnterpriseAdminKnowledgeServiceError';
    this.code = code;
  }
}

export interface KnowledgeSpaceSummary {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: KnowledgeSpace['status'];
  readonly okfBundleInitialized: boolean;
  readonly scope: KnowledgeSpaceScope;
}

export interface KnowledgeCursorQuery {
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface KnowledgeSpaceListQuery extends KnowledgeCursorQuery {
  readonly scope?: KnowledgeSpaceScope;
}

export interface KnowledgeSpaceCreateInput {
  readonly name: string;
  readonly description?: string | null;
  readonly scope?: KnowledgeSpaceScope;
  readonly signal?: AbortSignal;
}

export interface KnowledgeCursorPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface EnterpriseAdminKnowledgeApis {
  readonly spaces: Pick<SdkworkKnowledgebaseBackendClient['knowledge']['spaces'], 'list' | 'create'>;
}

export interface EnterpriseAdminKnowledgeService {
  listSpaces(query: KnowledgeSpaceListQuery): Promise<KnowledgeCursorPage<KnowledgeSpaceSummary>>;
  createSpace(input: KnowledgeSpaceCreateInput): Promise<KnowledgeSpaceSummary>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidResponse(field: string): EnterpriseAdminKnowledgeServiceError {
  return new EnterpriseAdminKnowledgeServiceError('INVALID_RESPONSE', `Knowledge response is missing a valid field: ${field}`);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw invalidResponse(field);
  return value;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function pageSizeValue(value: number | undefined): number {
  const pageSize = value ?? 20;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new EnterpriseAdminKnowledgeServiceError('VALIDATION_FAILED', 'pageSize must be within 1..100');
  }
  return pageSize;
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason ? Reflect.get(reason, key) : undefined;
}

function toKnowledgeError(reason: unknown): EnterpriseAdminKnowledgeServiceError {
  if (reason instanceof EnterpriseAdminKnowledgeServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  if (sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminKnowledgeServiceError('AUTH_REQUIRED', 'The session has no valid access token.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
  ) {
    return new EnterpriseAdminKnowledgeServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'This operation requires an organization login.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminKnowledgeServiceError('PERMISSION_DENIED', 'The current account lacks knowledge governance permission.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminKnowledgeServiceError('NOT_FOUND', 'The knowledge space no longer exists.', reason);
  }
  return new EnterpriseAdminKnowledgeServiceError('REQUEST_FAILED', 'Knowledge request failed.', reason);
}

async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toKnowledgeError(reason);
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

function parseSpace(value: unknown): KnowledgeSpaceSummary {
  if (!isRecord(value)) throw invalidResponse('space');
  const status = value.status;
  if (status !== 'provisioning' && status !== 'active' && status !== 'archived' && status !== 'deleted') {
    throw invalidResponse('status');
  }
  if (typeof value.okfBundleInitialized !== 'boolean') throw invalidResponse('okfBundleInitialized');
  return {
    id: requiredText(value.id, 'id'),
    name: requiredText(value.name, 'name'),
    description: nullableText(value.description),
    status,
    okfBundleInitialized: value.okfBundleInitialized,
    scope: parseScope(value.scope),
  };
}

function parseScope(value: unknown): KnowledgeSpaceScope {
  // Payloads from a pre-scope server carry no scope; those spaces predate
  // classification and are personal by the server's own backfill rule.
  if (value === undefined) return 'personal';
  if (value === 'personal' || value === 'team' || value === 'public' || value === 'enterprise') return value;
  throw invalidResponse('scope');
}

function cursorParams(query: KnowledgeSpaceListQuery): { readonly cursor?: string; readonly pageSize: number; readonly scope?: KnowledgeSpaceScope } {
  return {
    ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
    pageSize: pageSizeValue(query.pageSize),
    ...(query.scope === undefined ? {} : { scope: query.scope }),
  };
}

function requestOptions(signal: AbortSignal | undefined): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

export function createEnterpriseAdminKnowledgeService(
  apis: EnterpriseAdminKnowledgeApis,
): EnterpriseAdminKnowledgeService {
  return {
    async listSpaces(query) {
      const page = await run(() => apis.spaces.list(cursorParams(query), requestOptions(query.signal)));
      return { items: requireItems(page).map(parseSpace), ...parseCursorPage(page) };
    },
    async createSpace(input) {
      const name = input.name.trim();
      if (name.length === 0) {
        throw new EnterpriseAdminKnowledgeServiceError('VALIDATION_FAILED', 'name is required');
      }
      const description = input.description?.trim() ?? '';
      const created = await run(() => apis.spaces.create({
        name,
        ...(description.length > 0 ? { description } : {}),
        ...(input.scope === undefined ? {} : { scope: input.scope }),
      }, requestOptions(input.signal)));
      return parseSpace(created);
    },
  };
}
