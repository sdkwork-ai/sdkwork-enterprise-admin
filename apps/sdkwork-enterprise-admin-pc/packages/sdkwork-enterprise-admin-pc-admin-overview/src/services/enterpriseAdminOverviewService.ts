import type {
  AgentRecord,
  AgentStatus,
  SdkworkBackendClient as AgentsBackendClient,
} from '@sdkwork/agents-backend-sdk';
import type {
  IamEnterpriseOrder,
  PageInfo,
  SdkworkBackendClient as IamBackendClient,
} from '@sdkwork/iam-backend-sdk';

/**
 * Stable identifiers of the generated SDK operations behind each overview metric. The page
 * localizes these into visible source badges; no metric is ever produced by an operation that is
 * absent from this union.
 */
export type EnterpriseAdminOverviewSource =
  | 'iam.organizations.retrieve'
  | 'iam.organizationMemberships.roster.list'
  | 'iam.enterpriseSeats.list'
  | 'iam.enterpriseOrders.list'
  | 'ai.agents.list'
  | 'iam.auditEvents.list';

/** Why a metric is absent or incomplete; the page renders localized copy for each code. */
export type EnterpriseAdminOverviewLimitationCode =
  | 'membersUnavailable'
  | 'membersTotalUnavailable'
  | 'seatsContextMissing'
  | 'seatsUnavailable'
  | 'seatTotalsUnavailable'
  | 'ordersContextMissing'
  | 'ordersUnavailable'
  | 'ordersPartial'
  | 'agentsPartial';

export interface EnterpriseAdminOverviewLimitation {
  readonly code: EnterpriseAdminOverviewLimitationCode;
  readonly source: EnterpriseAdminOverviewSource;
}

/** Structural slices of the generated IAM and Agents backend clients wired by the composition root. */
export interface EnterpriseAdminOverviewApis {
  readonly organization: Pick<IamBackendClient['iam']['organizations'], 'retrieve'>;
  /**
   * Organization member source. Pass the roster projection (`iam.organizationMemberships.roster`)
   * or a `{ list }` slice of `iam.organizationMemberships`; both are queried with roster-compatible
   * page parameters and only the server-reported total is used.
   */
  readonly members?:
    | Pick<IamBackendClient['iam']['organizationMemberships']['roster'], 'list'>
    | Pick<IamBackendClient['iam']['organizationMemberships'], 'list'>;
  /** Enterprise seat source; queried only when tenant and enterprise order context are provided. */
  readonly seats: Pick<IamBackendClient['iam']['enterpriseSeats'], 'list'>;
  /** Enterprise order source; queried only when tenant and application context are provided. */
  readonly orders?: Pick<IamBackendClient['iam']['enterpriseOrders'], 'list'>;
  readonly agents: Pick<AgentsBackendClient['ai']['agents'], 'list'>;
  readonly auditEvents: Pick<IamBackendClient['iam']['auditEvents'], 'list'>;
}

export type EnterpriseAdminOverviewAgentStatus = AgentStatus;

export interface EnterpriseAdminOverviewOrganization {
  readonly id: string;
  readonly name: string | null;
  readonly status: string | null;
  readonly source: EnterpriseAdminOverviewSource;
}

export interface EnterpriseAdminOverviewCountMetric {
  readonly value: number;
  readonly source: EnterpriseAdminOverviewSource;
  readonly complete: boolean;
}

export interface EnterpriseAdminOverviewSeatSummary {
  readonly active: number;
  readonly released: number;
  readonly total: number;
  readonly source: EnterpriseAdminOverviewSource;
  readonly complete: boolean;
}

export interface EnterpriseAdminOverviewOrderSummary {
  readonly total: number;
  readonly active: number;
  readonly source: EnterpriseAdminOverviewSource;
  readonly complete: boolean;
}

export interface EnterpriseAdminOverviewAgentSummary {
  readonly total: number;
  readonly countsByStatus: Readonly<Record<EnterpriseAdminOverviewAgentStatus, number>>;
  readonly source: EnterpriseAdminOverviewSource;
  readonly complete: boolean;
}

/** One administrator audit row using only fields the IAM audit list actually returns. */
export interface EnterpriseAdminOverviewAuditEvent {
  readonly id: string | null;
  readonly action: string;
  readonly resourceType: string | null;
  readonly resourceId: string | null;
  readonly actorUserId: string | null;
  readonly createdAt: string | null;
  readonly source: EnterpriseAdminOverviewSource;
}

export interface EnterpriseAdminOverview {
  readonly organization: EnterpriseAdminOverviewOrganization;
  readonly members: EnterpriseAdminOverviewCountMetric | null;
  readonly seats: EnterpriseAdminOverviewSeatSummary | null;
  readonly orders: EnterpriseAdminOverviewOrderSummary | null;
  readonly agents: EnterpriseAdminOverviewAgentSummary;
  readonly auditActivity: EnterpriseAdminOverviewCountMetric;
  readonly recentAuditEvents: readonly EnterpriseAdminOverviewAuditEvent[];
  readonly limitations: readonly EnterpriseAdminOverviewLimitation[];
}

export interface EnterpriseAdminOverviewService {
  loadOverview(signal?: AbortSignal): Promise<EnterpriseAdminOverview>;
}

/**
 * Tenant identifier resolved from the signed-in IAM session. A function is read lazily so a
 * re-login inside the same composition is honored on the next load.
 */
export type EnterpriseAdminOverviewTenantId = string | null | (() => string | null);

export interface CreateEnterpriseAdminOverviewOptions {
  readonly organizationId: string;
  readonly tenantId?: EnterpriseAdminOverviewTenantId;
  readonly applicationId?: string;
  readonly orderId?: string;
  readonly auditEventLimit?: number;
}

export class EnterpriseAdminOverviewValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_OVERVIEW_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminOverviewValidationError';
  }
}

export type EnterpriseAdminOverviewServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminOverviewServiceError extends Error {
  readonly code: EnterpriseAdminOverviewServiceErrorCode;

  constructor(code: EnterpriseAdminOverviewServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminOverviewServiceError';
    this.code = code;
  }
}

/** Canonical agent lifecycle order rendered by the status breakdown. */
export const ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES: readonly EnterpriseAdminOverviewAgentStatus[] = [
  'draft',
  'active',
  'disabled',
  'archived',
  'deleted',
];

export const ENTERPRISE_ADMIN_OVERVIEW_DEFAULT_AUDIT_LIMIT = 8;
const MAX_AUDIT_LIMIT = 50;
const MEMBER_PAGE_SIZE = 1;
const AGENT_PAGE_SIZE = 100;
const MAX_AGENT_PAGES = 20;
const ORDER_PAGE_SIZE = 20;

interface OverviewAgentRows {
  readonly rows: readonly AgentRecord[];
  readonly totalHint: number | null;
  readonly complete: boolean;
}

type OptionalMetric<T> =
  | { readonly kind: 'absent' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ok'; readonly value: T };

function normalizeOptionalId(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 || trimmed === '0' ? null : trimmed;
}

function normalizeAuditLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return ENTERPRISE_ADMIN_OVERVIEW_DEFAULT_AUDIT_LIMIT;
  const floored = Math.floor(value);
  if (floored < 1) return ENTERPRISE_ADMIN_OVERVIEW_DEFAULT_AUDIT_LIMIT;
  return Math.min(floored, MAX_AUDIT_LIMIT);
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toOverviewServiceError(reason: unknown): EnterpriseAdminOverviewValidationError | EnterpriseAdminOverviewServiceError {
  if (reason instanceof EnterpriseAdminOverviewValidationError) return reason;
  if (reason instanceof EnterpriseAdminOverviewServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminOverviewServiceError('AUTH_REQUIRED', 'The overview request has no valid access token.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminOverviewServiceError('PERMISSION_DENIED', 'The current account cannot read this overview operation.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminOverviewServiceError('NOT_FOUND', 'A requested overview resource does not exist.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminOverviewServiceError('VALIDATION_FAILED', 'The overview request parameters are invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminOverviewServiceError('CONFLICT', 'The overview data changed while it was loading.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminOverviewServiceError('NETWORK_FAILED', 'The overview backend service is unreachable.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminOverviewServiceError('TIMEOUT', 'The overview backend service timed out.', reason);
  }
  return new EnterpriseAdminOverviewServiceError('SERVER_FAILED', 'The overview backend service is unavailable.', reason);
}

async function requestOverview<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toOverviewServiceError(reason);
  }
}

async function settleOptional<T>(operation: () => Promise<T>): Promise<OptionalMetric<T>> {
  try {
    return { kind: 'ok', value: await operation() };
  } catch {
    return { kind: 'failed' };
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function fieldText(value: Readonly<Record<string, unknown>>, key: string): string | null {
  return optionalText(value[key]);
}

function readTotalItems(pageInfo: PageInfo): number | null {
  if (pageInfo.totalItems === undefined) return null;
  const parsed = Number(pageInfo.totalItems);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseOrganization(value: unknown, requestedOrganizationId: string): EnterpriseAdminOverviewOrganization {
  if (!isRecord(value)) {
    throw new EnterpriseAdminOverviewValidationError('The IAM organization response is not an object.');
  }
  return {
    id: fieldText(value, 'organizationId') ?? fieldText(value, 'id') ?? requestedOrganizationId,
    name: fieldText(value, 'name') ?? fieldText(value, 'displayName') ?? fieldText(value, 'organizationName'),
    status: fieldText(value, 'status'),
    source: 'iam.organizations.retrieve',
  };
}

function parseAuditEvent(value: unknown): EnterpriseAdminOverviewAuditEvent | null {
  if (!isRecord(value)) return null;
  const action = fieldText(value, 'action');
  if (action === null) return null;
  return {
    id: fieldText(value, 'id') ?? fieldText(value, 'auditEventId'),
    action,
    resourceType: fieldText(value, 'resourceType'),
    resourceId: fieldText(value, 'resourceId'),
    actorUserId: fieldText(value, 'actorUserId'),
    createdAt: fieldText(value, 'createdAt'),
    source: 'iam.auditEvents.list',
  };
}

function emptyAgentStatusCounts(): Record<EnterpriseAdminOverviewAgentStatus, number> {
  const counts: Record<EnterpriseAdminOverviewAgentStatus, number> = {
    draft: 0,
    active: 0,
    disabled: 0,
    archived: 0,
    deleted: 0,
  };
  return counts;
}

export function createEnterpriseAdminOverviewService(
  apis: EnterpriseAdminOverviewApis,
  options: CreateEnterpriseAdminOverviewOptions,
): EnterpriseAdminOverviewService {
  const organizationId = options.organizationId.trim();
  if (organizationId.length === 0 || organizationId === '0') {
    throw new EnterpriseAdminOverviewValidationError(
      'The overview requires the organization selected by the IAM login session.',
    );
  }
  const applicationId = normalizeOptionalId(options.applicationId);
  const orderId = normalizeOptionalId(options.orderId);
  const auditEventLimit = normalizeAuditLimit(options.auditEventLimit);
  const resolveTenantId = (): string | null => {
    const source = options.tenantId;
    const raw = typeof source === 'function' ? source() : source;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length === 0 || trimmed === '0' ? null : trimmed;
  };

  const loadAgents = async (signal: AbortSignal | undefined): Promise<OverviewAgentRows> => {
    const rows: AgentRecord[] = [];
    let totalHint: number | null = null;
    let complete = false;
    for (let page = 1; page <= MAX_AGENT_PAGES; page += 1) {
      const result = await apis.agents.list(
        { page, pageSize: AGENT_PAGE_SIZE },
        signal === undefined ? undefined : { signal },
      );
      rows.push(...result.items);
      if (totalHint === null) totalHint = readTotalItems(result.pageInfo);
      const totalPages = result.pageInfo.totalPages;
      if (totalPages !== undefined) {
        if (page >= totalPages) {
          complete = true;
          break;
        }
        continue;
      }
      if (result.pageInfo.hasMore === false) {
        complete = true;
        break;
      }
      if (result.pageInfo.hasMore !== true && result.items.length < AGENT_PAGE_SIZE) {
        complete = true;
        break;
      }
      if (result.items.length === 0) break;
    }
    return { rows, totalHint, complete };
  };

  const loadSeats = async (
    tenantId: string,
    selectedOrderId: string,
    signal: AbortSignal | undefined,
  ): Promise<EnterpriseAdminOverviewSeatSummary | null> => {
    const requestOptions = signal === undefined ? undefined : { signal };
    const [activePage, releasedPage] = await Promise.all([
      apis.seats.list(tenantId, selectedOrderId, { page: 1, pageSize: 1, status: 'active' }, requestOptions),
      apis.seats.list(tenantId, selectedOrderId, { page: 1, pageSize: 1, status: 'released' }, requestOptions),
    ]);
    const active = readTotalItems(activePage.pageInfo);
    const released = readTotalItems(releasedPage.pageInfo);
    if (active === null || released === null) return null;
    return {
      active,
      released,
      total: active + released,
      source: 'iam.enterpriseSeats.list',
      complete: true,
    };
  };

  const loadOrders = async (
    ordersApi: NonNullable<EnterpriseAdminOverviewApis['orders']>,
    tenantId: string,
    selectedApplicationId: string,
    signal: AbortSignal | undefined,
  ): Promise<EnterpriseAdminOverviewOrderSummary> => {
    const page = await ordersApi.list(
      tenantId,
      selectedApplicationId,
      { page: 1, pageSize: ORDER_PAGE_SIZE },
      signal === undefined ? undefined : { signal },
    );
    const loaded = page.items;
    const totalFromPage = readTotalItems(page.pageInfo);
    const total = totalFromPage ?? loaded.length;
    return {
      total,
      active: loaded.filter((order: IamEnterpriseOrder) => order.orderStatus === 'active').length,
      source: 'iam.enterpriseOrders.list',
      complete: totalFromPage !== null ? loaded.length >= totalFromPage : page.pageInfo.hasMore !== true,
    };
  };

  const loadMembers = async (
    signal: AbortSignal | undefined,
  ): Promise<number | null> => {
    const members = apis.members;
    if (members === undefined) return null;
    const page = await members.list(
      { organizationId, page: 1, pageSize: MEMBER_PAGE_SIZE },
      signal === undefined ? undefined : { signal },
    );
    return readTotalItems(page.pageInfo);
  };

  const loadAuditEvents = async (signal: AbortSignal | undefined): Promise<readonly EnterpriseAdminOverviewAuditEvent[]> => {
    const page = await apis.auditEvents.list(
      { page: 1, pageSize: auditEventLimit },
      signal === undefined ? undefined : { signal },
    );
    const events: EnterpriseAdminOverviewAuditEvent[] = [];
    for (const raw of page.items) {
      if (events.length >= auditEventLimit) break;
      const parsed = parseAuditEvent(raw);
      if (parsed !== null) events.push(parsed);
    }
    return events;
  };

  return {
    async loadOverview(signal?: AbortSignal): Promise<EnterpriseAdminOverview> {
      const tenantId = resolveTenantId();
      const limitations: EnterpriseAdminOverviewLimitation[] = [];

      const membersMetric = apis.members === undefined
        ? Promise.resolve<OptionalMetric<number | null>>({ kind: 'absent' })
        : settleOptional(() => loadMembers(signal));
      const seatMetric = tenantId === null || orderId === null
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewSeatSummary | null>>({ kind: 'absent' })
        : settleOptional(() => loadSeats(tenantId, orderId, signal));
      const ordersApi = apis.orders;
      const orderMetric = ordersApi === undefined || tenantId === null || applicationId === null
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewOrderSummary>>({ kind: 'absent' })
        : settleOptional(() => loadOrders(ordersApi, tenantId, applicationId, signal));

      const [organizationRaw, agentRows, auditEvents, membersResult, seatsResult, ordersResult] = await Promise.all([
        requestOverview(() => apis.organization.retrieve(
          organizationId,
          signal === undefined ? undefined : { signal },
        )),
        requestOverview(() => loadAgents(signal)),
        requestOverview(() => loadAuditEvents(signal)),
        membersMetric,
        seatMetric,
        orderMetric,
      ]);

      const organization = parseOrganization(organizationRaw, organizationId);

      let members: EnterpriseAdminOverviewCountMetric | null = null;
      if (membersResult.kind === 'absent' || membersResult.kind === 'failed') {
        limitations.push({ code: 'membersUnavailable', source: 'iam.organizationMemberships.roster.list' });
      } else if (membersResult.value === null) {
        limitations.push({ code: 'membersTotalUnavailable', source: 'iam.organizationMemberships.roster.list' });
      } else {
        members = {
          value: membersResult.value,
          source: 'iam.organizationMemberships.roster.list',
          complete: true,
        };
      }

      let seats: EnterpriseAdminOverviewSeatSummary | null = null;
      if (seatsResult.kind === 'absent') {
        limitations.push({
          code: tenantId === null || orderId === null ? 'seatsContextMissing' : 'seatsUnavailable',
          source: 'iam.enterpriseSeats.list',
        });
      } else if (seatsResult.kind === 'failed') {
        limitations.push({ code: 'seatsUnavailable', source: 'iam.enterpriseSeats.list' });
      } else if (seatsResult.value === null) {
        limitations.push({ code: 'seatTotalsUnavailable', source: 'iam.enterpriseSeats.list' });
      } else {
        seats = seatsResult.value;
      }

      let orders: EnterpriseAdminOverviewOrderSummary | null = null;
      if (ordersResult.kind === 'absent') {
        limitations.push({
          code: ordersApi === undefined ? 'ordersUnavailable' : 'ordersContextMissing',
          source: 'iam.enterpriseOrders.list',
        });
      } else if (ordersResult.kind === 'failed') {
        limitations.push({ code: 'ordersUnavailable', source: 'iam.enterpriseOrders.list' });
      } else {
        orders = ordersResult.value;
        if (!orders.complete) limitations.push({ code: 'ordersPartial', source: 'iam.enterpriseOrders.list' });
      }

      if (!agentRows.complete) {
        limitations.push({ code: 'agentsPartial', source: 'ai.agents.list' });
      }
      const countsByStatus = emptyAgentStatusCounts();
      for (const agent of agentRows.rows) {
        countsByStatus[agent.status] += 1;
      }
      const agents: EnterpriseAdminOverviewAgentSummary = {
        total: agentRows.totalHint ?? agentRows.rows.length,
        countsByStatus,
        source: 'ai.agents.list',
        complete: agentRows.complete,
      };

      return {
        organization,
        members,
        seats,
        orders,
        agents,
        auditActivity: {
          value: auditEvents.length,
          source: 'iam.auditEvents.list',
          complete: true,
        },
        recentAuditEvents: auditEvents,
        limitations,
      };
    },
  };
}
