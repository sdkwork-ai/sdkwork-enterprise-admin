import type {
  AgentRecord,
  SdkworkBackendClient,
} from '@sdkwork/agents-backend-sdk';
import { EnterpriseAdminAgentsValidationError, requestAgents } from './enterpriseAdminAgentsService.ts';
import {
  parseEnterpriseAdminSession,
  parseEnterpriseAdminSessionItem,
  type EnterpriseAdminAgentsSessionService,
  type EnterpriseAdminSessionItem,
  type EnterpriseAdminSessionStatus,
  type EnterpriseAdminSessionSummary,
} from './enterpriseAdminAgentsSessionService.ts';

const MAX_AGENT_DIRECTORY_PAGES = 50;
const AGENT_DIRECTORY_PAGE_SIZE = 100;

/** Lightweight managed-agent directory entry used to label sessions. */
export interface EnterpriseAdminSessionAgentOption {
  readonly agentId: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: AgentRecord['status'];
  readonly visibility: AgentRecord['visibility'];
}

/** Query for organization-session listing through `agents.organizationSessions.list`. */
export interface EnterpriseAdminOrganizationSessionQuery {
  readonly ownerUserId?: string;
  readonly agentId?: string;
  readonly keyword?: string;
  readonly status?: EnterpriseAdminSessionStatus;
  readonly includeArchived?: boolean;
  readonly cursor?: string;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/** One cursor page of organization sessions. */
export interface EnterpriseAdminOrganizationSessionPage {
  readonly items: readonly EnterpriseAdminSessionSummary[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

/** Cursor query for one session message page, newest items first. */
export interface EnterpriseAdminSessionMessageQuery {
  readonly cursor?: string;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/** One cursor page of ordered session items. */
export interface EnterpriseAdminSessionMessagePage {
  readonly items: readonly EnterpriseAdminSessionItem[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

/**
 * Generated Agents SDK surface consumed by the session-management service.
 * Only the generated `@sdkwork/agents-backend-sdk` operations are allowed.
 */
export interface EnterpriseAdminSessionManagementApis {
  readonly organizationSessions: Pick<
    SdkworkBackendClient['ai']['agents']['organizationSessions'],
    'list'
  >;
  readonly sessions: Pick<
    SdkworkBackendClient['ai']['agents']['sessions'],
    'retrieve'
  >;
  readonly sessionItems: Pick<SdkworkBackendClient['ai']['agents']['sessionItems'], 'list'>;
  readonly agents: Pick<SdkworkBackendClient['ai']['agents'], 'list'>;
}

/** Member-centric session management port injected into the PC page. */
export interface EnterpriseAdminSessionManagementService {
  /** Lists sessions of the verified organization, optionally for one member. */
  listOrganizationSessions(query: EnterpriseAdminOrganizationSessionQuery): Promise<EnterpriseAdminOrganizationSessionPage>;
  /** Reloads one session summary (status, title, counters). */
  retrieveSession(agentId: string, sessionId: string, signal?: AbortSignal): Promise<EnterpriseAdminSessionSummary>;
  /** Loads one ordered message page for a session (newest cursor page, chronological order). */
  listSessionMessages(agentId: string, sessionId: string, query: EnterpriseAdminSessionMessageQuery): Promise<EnterpriseAdminSessionMessagePage>;
  /** Loads the organization's agent directory for display names; never fatal to session reads. */
  listAgentDirectory(): Promise<readonly EnterpriseAdminSessionAgentOption[]>;
}

function requiredIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAgentsValidationError(`Session management request requires a valid ${field}.`);
  }
  return value.trim();
}

function signalOptions(signal: AbortSignal | undefined): { readonly signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}

function nextCursorFrom(pageInfo: { readonly nextCursor?: string | null }): string | null {
  return typeof pageInfo.nextCursor === 'string' && pageInfo.nextCursor.length > 0
    ? pageInfo.nextCursor
    : null;
}

function agentOption(record: AgentRecord): EnterpriseAdminSessionAgentOption {
  const agentId = typeof record.agentId === 'string' && record.agentId.trim().length > 0
    ? record.agentId.trim()
    : requiredIdentifier(record.agentId, 'agentId');
  const displayName = typeof record.displayName === 'string' && record.displayName.trim().length > 0
    ? record.displayName.trim()
    : typeof record.code === 'string' && record.code.trim().length > 0
      ? record.code.trim()
      : agentId;
  return {
    agentId,
    name: displayName,
    description: typeof record.description === 'string' && record.description.trim().length > 0
      ? record.description
      : null,
    status: record.status,
    visibility: record.visibility,
  };
}

/**
 * Creates the session-management read port over the generated Agents backend SDK.
 *
 * The service is a pure projection: organization scope, member authorization,
 * and tenant isolation are enforced by the owning module. It never constructs
 * HTTP requests or invents member/session data.
 *
 * @param apis Generated Agents backend SDK surfaces.
 * @returns The injected session-management read service.
 */
export function createEnterpriseAdminSessionManagementService(
  apis: EnterpriseAdminSessionManagementApis,
): EnterpriseAdminSessionManagementService {
  return {
    async listOrganizationSessions(query) {
      return requestAgents(async () => {
        const pageSize = query.pageSize;
        if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 200) {
          throw new EnterpriseAdminAgentsValidationError('Session list pageSize must be between 1 and 200.');
        }
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.organizationSessions.list({
          pageSize,
          ...(query.ownerUserId === undefined || query.ownerUserId.length === 0 ? {} : { ownerUserId: query.ownerUserId }),
          ...(query.agentId === undefined || query.agentId.length === 0 ? {} : { agentId: query.agentId }),
          ...(keyword.length === 0 ? {} : { q: keyword }),
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.includeArchived === undefined ? {} : { includeArchived: query.includeArchived }),
          ...(query.cursor === undefined || query.cursor.length === 0 ? {} : { cursor: query.cursor }),
        }, signalOptions(query.signal));
        const nextCursor = nextCursorFrom(result.pageInfo);
        return {
          items: result.items.map(parseEnterpriseAdminSession),
          nextCursor,
          hasMore: result.pageInfo.hasMore === true || nextCursor !== null,
        };
      });
    },

    async retrieveSession(agentId, sessionId, signal) {
      return requestAgents(async () => {
        const resolvedAgentId = requiredIdentifier(agentId, 'agentId');
        const resolvedSessionId = requiredIdentifier(sessionId, 'sessionId');
        const record = await apis.sessions.retrieve(
          resolvedAgentId,
          resolvedSessionId,
          signal === undefined ? undefined : { signal },
        );
        return parseEnterpriseAdminSession(record);
      });
    },

    async listSessionMessages(agentId, sessionId, query) {
      return requestAgents(async () => {
        const resolvedAgentId = requiredIdentifier(agentId, 'agentId');
        const resolvedSessionId = requiredIdentifier(sessionId, 'sessionId');
        const pageSize = query.pageSize;
        if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 200) {
          throw new EnterpriseAdminAgentsValidationError('Session message pageSize must be between 1 and 200.');
        }
        const result = await apis.sessionItems.list(
          resolvedAgentId,
          resolvedSessionId,
          {
            pageSize,
            sort: '-sequence',
            ...(query.cursor === undefined || query.cursor.length === 0 ? {} : { cursor: query.cursor }),
          },
          signalOptions(query.signal),
        );
        const nextCursor = nextCursorFrom(result.pageInfo);
        const items = result.items
          .map(parseEnterpriseAdminSessionItem)
          .sort((left, right) => left.sequence - right.sequence || left.itemId.localeCompare(right.itemId));
        return {
          items,
          nextCursor,
          hasMore: result.pageInfo.hasMore === true || nextCursor !== null,
        };
      });
    },

    async listAgentDirectory() {
      const records: AgentRecord[] = [];
      for (let page = 1; page <= MAX_AGENT_DIRECTORY_PAGES; page += 1) {
        const result = await requestAgents(() => apis.agents.list({
          page,
          pageSize: AGENT_DIRECTORY_PAGE_SIZE,
          includeDeleted: false,
        }));
        records.push(...result.items);
        const total = typeof result.pageInfo.totalItems === 'string'
          ? Number(result.pageInfo.totalItems)
          : Number(result.pageInfo.totalItems ?? records.length);
        const hasMore = result.pageInfo.hasMore === true
          || (Number.isFinite(total) && records.length < total && result.items.length > 0);
        if (!hasMore) break;
      }
      const deduped = new Map<string, EnterpriseAdminSessionAgentOption>();
      for (const record of records) {
        const option = agentOption(record);
        deduped.set(option.agentId, option);
      }
      return [...deduped.values()].sort((left, right) => left.name.localeCompare(right.name));
    },
  };
}

/** Keeps the session service type import explicit for consumers that share projections. */
export type { EnterpriseAdminAgentsSessionService };
