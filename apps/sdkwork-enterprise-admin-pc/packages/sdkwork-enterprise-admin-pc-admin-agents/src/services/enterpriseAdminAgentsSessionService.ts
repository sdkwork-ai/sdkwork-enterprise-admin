import type {
  AgentItemDriveRefRecord,
  AgentSessionEntrySurface,
  AgentSessionItemKind,
  AgentSessionItemRecord,
  AgentSessionItemStatus,
  AgentSessionKind,
  AgentSessionRecord,
  AgentSessionStatus,
  AgentTurnMode,
  AgentTurnRecord,
  AgentTurnStatus,
  SdkworkBackendClient,
} from '@sdkwork/agents-backend-sdk';
import { EnterpriseAdminAgentsValidationError, requestAgents } from './enterpriseAdminAgentsService.ts';

/**
 * Session status reported by the owning sdkwork-agents module.
 * `idle` is a live session without an in-flight turn; `closed` and `archived` are terminal.
 */
export type EnterpriseAdminSessionStatus = AgentSessionStatus;

/** Session kind reported by the owning sdkwork-agents module. */
export type EnterpriseAdminSessionKind = AgentSessionKind;

/** Client surface that opened the session. */
export type EnterpriseAdminSessionEntrySurface = AgentSessionEntrySurface;

/** Ordered session item kind reported by the owning sdkwork-agents module. */
export type EnterpriseAdminSessionItemKind = AgentSessionItemKind;

/** Session item lifecycle status reported by the owning sdkwork-agents module. */
export type EnterpriseAdminSessionItemStatus = AgentSessionItemStatus;

/** Durable turn status reported by the owning sdkwork-agents module. */
export type EnterpriseAdminTurnStatus = AgentTurnStatus;

/** Durable turn mode reported by the owning sdkwork-agents module. */
export type EnterpriseAdminTurnMode = AgentTurnMode;

/** Session statuses accepted by the session list filter, in backend-declared order. */
export const ENTERPRISE_ADMIN_SESSION_STATUSES: readonly EnterpriseAdminSessionStatus[] = [
  'active',
  'idle',
  'closed',
  'archived',
];

/**
 * Projected conversation session returned by the owning sdkwork-agents module.
 * Only fields the generated session record actually returns are exposed; display names of the
 * owning agent or member are not part of that record and are therefore never fabricated here.
 */
export interface EnterpriseAdminSessionSummary {
  readonly sessionId: string;
  readonly agentId: string;
  /** Owning user identifier (`ownerUserId` on the SDK record); there is no display name in the record. */
  readonly ownerUserId: string | null;
  readonly title: string | null;
  readonly status: EnterpriseAdminSessionStatus;
  readonly sessionKind: EnterpriseAdminSessionKind;
  readonly entrySurface: EnterpriseAdminSessionEntrySurface;
  readonly sourceModule: string | null;
  readonly itemCount: number;
  readonly totalInputTokens: number;
  readonly totalOutputTokens: number;
  /** Session start time. The SDK session record starts when it is created, so this maps `createdAt`. */
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly lastItemAt: string | null;
  readonly closedAt: string | null;
  readonly archivedAt: string | null;
}

/** Drive reference role reported by the owning sdkwork-agents module. */
export type EnterpriseAdminSessionDriveRefRole = AgentItemDriveRefRecord['resourceRole'];

/** Drive reference lifecycle status reported by the owning sdkwork-agents module. */
export type EnterpriseAdminSessionDriveRefStatus = AgentItemDriveRefRecord['status'];

/** Projected Drive reference attached to one session item. */
export interface EnterpriseAdminSessionDriveRef {
  readonly resourceRole: EnterpriseAdminSessionDriveRefRole;
  readonly driveSpaceId: string;
  readonly driveNodeId: string;
  readonly mediaResourceId: string | null;
  readonly objectBlobId: string | null;
  readonly resourceHash: string | null;
  readonly altText: string | null;
  readonly sortOrder: number;
  readonly status: EnterpriseAdminSessionDriveRefStatus;
}

/** Projected ordered session item returned by the owning sdkwork-agents module. */
export interface EnterpriseAdminSessionItem {
  readonly itemId: string;
  readonly sessionId: string;
  readonly kind: EnterpriseAdminSessionItemKind;
  readonly status: EnterpriseAdminSessionItemStatus;
  readonly sequence: number;
  readonly content: string | null;
  readonly contentType: string | null;
  readonly modelId: string | null;
  readonly providerId: string | null;
  readonly toolName: string | null;
  readonly toolCallId: string | null;
  readonly toolArguments: Readonly<Record<string, unknown>> | null;
  readonly toolResult: Readonly<Record<string, unknown>> | null;
  readonly parentItemId: string | null;
  readonly driveRefs: readonly EnterpriseAdminSessionDriveRef[];
  readonly turnId: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly redactedAt: string | null;
}

/** Projected durable turn returned by the owning sdkwork-agents module. */
export interface EnterpriseAdminTurn {
  readonly turnId: string;
  readonly sessionId: string;
  readonly agentId: string;
  readonly ownerUserId: string | null;
  readonly turnMode: EnterpriseAdminTurnMode;
  readonly status: EnterpriseAdminTurnStatus;
  readonly modelId: string | null;
  readonly providerId: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedTokens: number;
  readonly finishReason: string | null;
  readonly errorCode: string | null;
  readonly attemptCount: number;
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
}

/**
 * One session list page.
 * `total` is the exact number of sessions matching the applied keyword/status filters.
 */
export interface EnterpriseAdminSessionPage {
  readonly items: readonly EnterpriseAdminSessionSummary[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** One session item list page, ordered by item sequence. */
export interface EnterpriseAdminSessionItemPage {
  readonly items: readonly EnterpriseAdminSessionItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** One durable turn list page, ordered by turn creation time. */
export interface EnterpriseAdminTurnPage {
  readonly items: readonly EnterpriseAdminTurn[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Session list query.
 * `agentId` is required: the owning module exposes sessions per managed agent, so an org-wide
 * session endpoint does not exist and this service never invents one.
 */
export interface EnterpriseAdminSessionListQuery {
  readonly agentId: string;
  readonly keyword?: string;
  readonly status?: EnterpriseAdminSessionStatus;
  readonly page: number;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/** Paged query for the durable turns of one session. */
export interface EnterpriseAdminTurnListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/** Paged query for the ordered items of one session. */
export interface EnterpriseAdminSessionItemListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/**
 * Generated Agents SDK surface consumed by {@link createEnterpriseAdminAgentsSessionService}.
 * The owning HTTP operations are `agents.sessions.list/retrieve`, `agents.sessionItems.list`, and
 * `agents.turns.list`; no other transport is permitted.
 */
export interface EnterpriseAdminAgentsSessionApis {
  readonly sessions: Pick<SdkworkBackendClient['ai']['agents']['sessions'], 'list' | 'retrieve'>;
  readonly sessionItems: Pick<SdkworkBackendClient['ai']['agents']['sessionItems'], 'list'>;
  readonly turns: Pick<SdkworkBackendClient['ai']['agents']['turns'], 'list'>;
}

/** Conversation log read port provided to the conversation-logs page. */
export interface EnterpriseAdminAgentsSessionService {
  /**
   * Lists sessions of one managed agent, newest first, filtered by keyword and status.
   * The generated list operation is cursor-paged, so every cursor page is read before the
   * filtered result is sliced to the requested page; `total` is exact.
   */
  listSessions(query: EnterpriseAdminSessionListQuery): Promise<EnterpriseAdminSessionPage>;
  /** Retrieves one session summary; fails when the agent or session no longer exists. */
  retrieveSession(agentId: string, sessionId: string, signal?: AbortSignal): Promise<EnterpriseAdminSessionSummary>;
  /** Lists ordered session items of one session, oldest sequence first. */
  listSessionItems(agentId: string, sessionId: string, query: EnterpriseAdminSessionItemListQuery): Promise<EnterpriseAdminSessionItemPage>;
  /** Lists durable turns of one session, oldest first. */
  listTurns(agentId: string, sessionId: string, query: EnterpriseAdminTurnListQuery): Promise<EnterpriseAdminTurnPage>;
}

const FETCH_PAGE_SIZE = 200;
const MAX_FETCH_PAGES = 100;
const MAX_PAGE_SIZE = 200;

interface CursorPageData<T> {
  readonly items: readonly T[];
  readonly pageInfo: {
    readonly nextCursor?: string | null;
  };
}

async function collectCursorPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<CursorPageData<T>>,
  limitMessage: string,
): Promise<readonly T[]> {
  const collected: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_FETCH_PAGES; page += 1) {
    const result = await fetchPage(cursor);
    collected.push(...result.items);
    const nextCursor = result.pageInfo.nextCursor;
    if (typeof nextCursor !== 'string' || nextCursor.length === 0) return collected;
    cursor = nextCursor;
  }
  throw new EnterpriseAdminAgentsValidationError(limitMessage);
}

function requiredIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAgentsValidationError(`Agent service request requires a valid ${field}.`);
  }
  return value.trim();
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAgentsValidationError(`Agent service response is missing a valid ${field}.`);
  }
  return value;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function integerValue(value: unknown, field: string): number {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim().length > 0 ? Number(value.trim()) : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new EnterpriseAdminAgentsValidationError(`Agent service response has an invalid numeric field: ${field}.`);
  }
  return parsed;
}

function pageValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new EnterpriseAdminAgentsValidationError('Agent service request requires a page number greater than zero.');
  }
  return value;
}

function pageSizeValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new EnterpriseAdminAgentsValidationError(`Agent service request requires a page size between 1 and ${MAX_PAGE_SIZE}.`);
  }
  return value;
}

function signalOptions(signal: AbortSignal | undefined): { readonly signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}

function sessionStatusValue(value: unknown): EnterpriseAdminSessionStatus {
  if (value === 'active' || value === 'idle' || value === 'closed' || value === 'archived') return value;
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported session status.');
}

function sessionKindValue(value: unknown): EnterpriseAdminSessionKind {
  if (value === 'assistant' || value === 'coding' || value === 'automation' || value === 'im_dispatch') return value;
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported session kind.');
}

function entrySurfaceValue(value: unknown): EnterpriseAdminSessionEntrySurface {
  if (value === 'pc' || value === 'h5' || value === 'flutter' || value === 'mini_program'
    || value === 'api' || value === 'im_dispatch' || value === 'automation') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported session entry surface.');
}

function sessionItemKindValue(value: unknown): EnterpriseAdminSessionItemKind {
  if (value === 'user_input' || value === 'system_instruction' || value === 'assistant_output'
    || value === 'reasoning' || value === 'tool_call' || value === 'tool_result'
    || value === 'artifact_reference' || value === 'status_notice' || value === 'error_notice') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported session item kind.');
}

function sessionItemStatusValue(value: unknown): EnterpriseAdminSessionItemStatus {
  if (value === 'pending' || value === 'completed' || value === 'failed'
    || value === 'cancelled' || value === 'redacted') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported session item status.');
}

function turnStatusValue(value: unknown): EnterpriseAdminTurnStatus {
  if (value === 'requested' || value === 'running' || value === 'completed'
    || value === 'failed' || value === 'cancelled') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported turn status.');
}

function turnModeValue(value: unknown): EnterpriseAdminTurnMode {
  if (value === 'interactive' || value === 'background' || value === 'automation'
    || value === 'resume' || value === 'retry') {
    return value;
  }
  throw new EnterpriseAdminAgentsValidationError('Agent service response has an unsupported turn mode.');
}

export function parseEnterpriseAdminSession(value: AgentSessionRecord): EnterpriseAdminSessionSummary {
  return {
    sessionId: requiredText(value.sessionId, 'sessionId'),
    agentId: requiredText(value.agentId, 'agentId'),
    ownerUserId: nullableText(value.ownerUserId),
    title: nullableText(value.title),
    status: sessionStatusValue(value.status),
    sessionKind: sessionKindValue(value.sessionKind),
    entrySurface: entrySurfaceValue(value.entrySurface),
    sourceModule: nullableText(value.sourceModule),
    itemCount: integerValue(value.itemCount, 'itemCount'),
    totalInputTokens: integerValue(value.totalInputTokens, 'totalInputTokens'),
    totalOutputTokens: integerValue(value.totalOutputTokens, 'totalOutputTokens'),
    startedAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
    lastItemAt: nullableText(value.lastItemAt),
    closedAt: nullableText(value.closedAt),
    archivedAt: nullableText(value.archivedAt),
  };
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseDriveRef(value: AgentItemDriveRefRecord): EnterpriseAdminSessionDriveRef {
  const role = value.resourceRole;
  if (role !== 'attachment' && role !== 'image' && role !== 'audio' && role !== 'generated_output' && role !== 'artifact') {
    throw new EnterpriseAdminAgentsValidationError('Agent session item has an unsupported drive reference role.');
  }
  const status = value.status;
  if (status !== 'active' && status !== 'unavailable' && status !== 'deleted') {
    throw new EnterpriseAdminAgentsValidationError('Agent session item has an unsupported drive reference status.');
  }
  return {
    resourceRole: role,
    driveSpaceId: requiredText(value.driveSpaceId, 'driveSpaceId'),
    driveNodeId: requiredText(value.driveNodeId, 'driveNodeId'),
    mediaResourceId: nullableText(value.mediaResourceId),
    objectBlobId: nullableText(value.objectBlobId),
    resourceHash: nullableText(value.resourceHash),
    altText: nullableText(value.altText),
    sortOrder: integerValue(value.sortOrder, 'sortOrder'),
    status,
  };
}

export function parseEnterpriseAdminSessionItem(value: AgentSessionItemRecord): EnterpriseAdminSessionItem {
  return {
    itemId: requiredText(value.itemId, 'itemId'),
    sessionId: requiredText(value.sessionId, 'sessionId'),
    kind: sessionItemKindValue(value.kind),
    status: sessionItemStatusValue(value.status),
    sequence: integerValue(value.sequence, 'sequence'),
    content: nullableText(value.content),
    contentType: nullableText(value.contentType),
    modelId: nullableText(value.modelId),
    providerId: nullableText(value.providerId),
    toolName: nullableText(value.toolName),
    toolCallId: nullableText(value.toolCallId),
    toolArguments: objectRecord(value.toolArguments),
    toolResult: objectRecord(value.toolResult),
    parentItemId: nullableText(value.parentItemId),
    driveRefs: (Array.isArray(value.driveRefs) ? value.driveRefs : []).map(parseDriveRef),
    turnId: nullableText(value.turnId),
    inputTokens: integerValue(value.inputTokens, 'inputTokens'),
    outputTokens: integerValue(value.outputTokens, 'outputTokens'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    completedAt: nullableText(value.completedAt),
    redactedAt: nullableText(value.redactedAt),
  };
}

export function parseEnterpriseAdminTurn(value: AgentTurnRecord): EnterpriseAdminTurn {
  return {
    turnId: requiredText(value.turnId, 'turnId'),
    sessionId: requiredText(value.sessionId, 'sessionId'),
    agentId: requiredText(value.agentId, 'agentId'),
    ownerUserId: nullableText(value.ownerUserId),
    turnMode: turnModeValue(value.turnMode),
    status: turnStatusValue(value.status),
    modelId: nullableText(value.modelId),
    providerId: nullableText(value.providerId),
    inputTokens: integerValue(value.inputTokens, 'inputTokens'),
    outputTokens: integerValue(value.outputTokens, 'outputTokens'),
    cachedTokens: integerValue(value.cachedTokens, 'cachedTokens'),
    finishReason: nullableText(value.finishReason),
    errorCode: nullableText(value.errorCode),
    attemptCount: integerValue(value.attemptCount, 'attemptCount'),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    startedAt: nullableText(value.startedAt),
    completedAt: nullableText(value.completedAt),
  };
}

function slicePage<T>(items: readonly T[], page: number, pageSize: number): { readonly items: readonly T[]; readonly total: number; readonly page: number; readonly pageSize: number } {
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize };
}

/**
 * Creates the conversation-log read port over the generated Agents backend SDK.
 *
 * The port never constructs a transport: the composition root injects the generated client surface.
 * Every SDK failure is normalized through the existing enterprise-admin agents error model, so the
 * page can branch on stable codes and render localized copy.
 *
 * @param apis Generated `agents.sessions`, `agents.sessionItems`, and `agents.turns` surfaces.
 * @returns The injected conversation-log read service.
 * @example
 * const service = createEnterpriseAdminAgentsSessionService({
 *   sessions: client.ai.agents.sessions,
 *   sessionItems: client.ai.agents.sessionItems,
 *   turns: client.ai.agents.turns,
 * });
 */
export function createEnterpriseAdminAgentsSessionService(
  apis: EnterpriseAdminAgentsSessionApis,
): EnterpriseAdminAgentsSessionService {
  return {
    async listSessions(query) {
      return requestAgents(async () => {
        const agentId = requiredIdentifier(query.agentId, 'agentId');
        const page = pageValue(query.page);
        const pageSize = pageSizeValue(query.pageSize);
        const keyword = query.keyword?.trim().toLowerCase() ?? '';
        const status = query.status === undefined ? null : sessionStatusValue(query.status);
        const records = await collectCursorPages<AgentSessionRecord>(
          (cursor) => apis.sessions.list(agentId, {
            pageSize: FETCH_PAGE_SIZE,
            ...(cursor === undefined ? {} : { cursor }),
          }, signalOptions(query.signal)),
          'Agent sessions exceed the supported loading limit for one agent.',
        );
        const unique = new Map<string, EnterpriseAdminSessionSummary>();
        for (const record of records) {
          const session = parseEnterpriseAdminSession(record);
          unique.set(session.sessionId, session);
        }
        const sessions = [...unique.values()]
          .filter((session) => status === null || session.status === status)
          .filter((session) => keyword.length === 0 || matchesKeyword(session, keyword))
          .sort((left, right) => right.startedAt.localeCompare(left.startedAt) || left.sessionId.localeCompare(right.sessionId));
        return slicePage(sessions, page, pageSize);
      });
    },

    async retrieveSession(agentId, sessionId, signal) {
      return requestAgents(async () => {
        const resolvedAgentId = requiredIdentifier(agentId, 'agentId');
        const resolvedSessionId = requiredIdentifier(sessionId, 'sessionId');
        const record = await apis.sessions.retrieve(resolvedAgentId, resolvedSessionId, signal === undefined ? undefined : { signal });
        return parseEnterpriseAdminSession(record);
      });
    },

    async listSessionItems(agentId, sessionId, query) {
      return requestAgents(async () => {
        const resolvedAgentId = requiredIdentifier(agentId, 'agentId');
        const resolvedSessionId = requiredIdentifier(sessionId, 'sessionId');
        const page = pageValue(query.page);
        const pageSize = pageSizeValue(query.pageSize);
        const records = await collectCursorPages<AgentSessionItemRecord>(
          (cursor) => apis.sessionItems.list(resolvedAgentId, resolvedSessionId, {
            pageSize: FETCH_PAGE_SIZE,
            sort: 'sequence',
            ...(cursor === undefined ? {} : { cursor }),
          }, signalOptions(query.signal)),
          'Agent session items exceed the supported loading limit for one session.',
        );
        const items = records
          .map(parseEnterpriseAdminSessionItem)
          .sort((left, right) => left.sequence - right.sequence || left.itemId.localeCompare(right.itemId));
        return slicePage(items, page, pageSize);
      });
    },

    async listTurns(agentId, sessionId, query) {
      return requestAgents(async () => {
        const resolvedAgentId = requiredIdentifier(agentId, 'agentId');
        const resolvedSessionId = requiredIdentifier(sessionId, 'sessionId');
        const page = pageValue(query.page);
        const pageSize = pageSizeValue(query.pageSize);
        const records = await collectCursorPages<AgentTurnRecord>(
          (cursor) => apis.turns.list(resolvedAgentId, resolvedSessionId, {
            pageSize: FETCH_PAGE_SIZE,
            ...(cursor === undefined ? {} : { cursor }),
          }, signalOptions(query.signal)),
          'Agent session turns exceed the supported loading limit for one session.',
        );
        const turns = records
          .map(parseEnterpriseAdminTurn)
          .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.turnId.localeCompare(right.turnId));
        return slicePage(turns, page, pageSize);
      });
    },
  };
}

function matchesKeyword(session: EnterpriseAdminSessionSummary, keyword: string): boolean {
  const candidates = [session.sessionId, session.title ?? '', session.ownerUserId ?? ''];
  return candidates.some((candidate) => candidate.toLowerCase().includes(keyword));
}
