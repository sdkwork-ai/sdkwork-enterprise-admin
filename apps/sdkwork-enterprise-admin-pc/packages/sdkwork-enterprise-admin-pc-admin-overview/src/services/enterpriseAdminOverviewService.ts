import type {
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
  | 'membership.teamSeatOverview.retrieve'
  | 'iam.enterpriseOrders.list'
  | 'ai.agents.list'
  | 'ai.agents.summary.retrieve'
  | 'iam.auditEvents.list'
  | 'ai.agents.usage.summary.retrieve'
  | 'ai.agents.usage.records.list'
  | 'log.requestLogs.statusSummary.retrieve'
  | 'skills.skillPackages.list'
  | 'skills.skillPackages.summary.retrieve'
  | 'plugins.pluginsAdmin.listPlugins'
  | 'plugins.pluginsAdmin.summarizePlugins'
  | 'mcp.servers.list'
  | 'mcp.servers.summary.retrieve'
  | 'ai.models.list'
  | 'order.orders.admin.list'
  | 'payment.payments.refunds.list'
  | 'iam.enterpriseGrants.list'
  | 'iam.publisherEnterpriseOrders.list';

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
  | 'agentsPartial'
  | 'usageUnavailable'
  | 'requestsUnavailable'
  | 'skillsUnavailable'
  | 'pluginsUnavailable'
  | 'connectorsUnavailable'
  | 'modelsUnavailable'
  | 'financeUnavailable'
  | 'financePartial'
  | 'entitlementsUnavailable'
  | 'entitlementsPartial'
  | 'publisherSalesUnavailable'
  | 'publisherSalesPartial'
  | 'modelRankingUnavailable'
  | 'modelRankingPartial'
  | 'usageTrendUnavailable'
  | 'usageTrendPartial'
  | 'ordersTrendUnavailable'
  | 'ordersTrendPartial';

export interface EnterpriseAdminOverviewLimitation {
  readonly code: EnterpriseAdminOverviewLimitationCode;
  readonly source: EnterpriseAdminOverviewSource;
}

/** Bounded list query forwarded to the optional asset and finance console-service ports. */
export interface EnterpriseAdminOverviewListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly signal?: AbortSignal;
}

/** One per-model usage total from the console usage service analytics snapshot. */
export interface EnterpriseAdminOverviewModelUsageEntry {
  readonly key: string;
  readonly label: string;
  readonly turns: number;
  readonly tokens: {
    readonly input: number;
    readonly output: number;
    readonly cached: number | null;
    readonly total: number;
  };
}

/** Shared usage summary shape projected from `agents.usage.summary.retrieve`. */
export interface EnterpriseAdminOverviewUsageSummary {
  readonly turns: number;
  readonly sessionCount: number | null;
  readonly tokens: {
    readonly input: number;
    readonly output: number;
    readonly cached: number | null;
    readonly total: number;
  };
  readonly cost: number | null;
}

/** Bounded usage-record page projected from `agents.usage.records.list`. */
export interface EnterpriseAdminOverviewUsageRecordPage {
  readonly items: readonly {
    readonly occurredAt: string;
    readonly turns: number;
    readonly tokens: {
      readonly total: number;
    };
  }[];
  readonly total: number | null;
  readonly page?: number | null;
  readonly pageSize?: number;
  readonly nextCursor?: string | null;
}

/**
 * AI usage port. The composition root passes the console usage service
 * (`@sdkwork/enterprise-admin-pc-admin-usage`), whose methods already project
 * `agents.usage.summary.retrieve` / `agents.usage.records.list` into these exact
 * fields; this package defines the shapes structurally so it does not import
 * that package.
 *
 * `buildAnalytics` is optional: when present, its `topModels` leaderboard
 * powers the homepage model ranking and its `summary` (the same summary the
 * analytics snapshot already reads) is reused for the AI usage metric so the
 * homepage does not request the summary twice. `listRecords` powers the trend
 * chart through one bounded record scan instead of one summary request per
 * bucket. Absent ports yield a limitation, never fabricated values.
 */
export interface EnterpriseAdminOverviewUsagePort {
  retrieveSummary(query: {
    readonly from?: string;
    readonly to?: string;
  }): Promise<EnterpriseAdminOverviewUsageSummary>;
  listRecords?(query: {
    readonly from?: string;
    readonly to?: string;
    readonly cursor?: string;
    readonly page?: number;
    readonly pageSize?: number;
  }): Promise<EnterpriseAdminOverviewUsageRecordPage>;
  buildAnalytics?(query: {
    readonly from?: string;
    readonly to?: string;
  }): Promise<{
    readonly summary?: EnterpriseAdminOverviewUsageSummary;
    readonly topModels: readonly EnterpriseAdminOverviewModelUsageEntry[];
    readonly truncated: boolean;
  }>;
}

/**
 * Request-log aggregate port. The composition root passes the console
 * observability service, whose `summarizeRequests` projects the server-side
 * `requestLogs.statusSummary.retrieve` aggregate.
 */
export interface EnterpriseAdminOverviewRequestsPort {
  summarizeRequests(query: { readonly signal?: AbortSignal }): Promise<{
    readonly total: number;
    readonly unclassified: number;
    readonly counts: Readonly<Record<'2xx' | '3xx' | '4xx' | '5xx', number>>;
    readonly duration: {
      readonly count: number;
      readonly avgDurationMs: number | null;
      readonly maxDurationMs: number | null;
      readonly p95DurationMs: number | null;
    } | null;
  }>;
}

/** Skill catalog port (console skills service over `skillPackages.list/summary`). */
export interface EnterpriseAdminOverviewSkillsPort {
  listPackages(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly { readonly status: string }[];
    readonly total: number;
  }>;
  retrievePackageSummary?(query: { readonly signal?: AbortSignal }): Promise<{
    readonly total: number;
    readonly active: number;
  }>;
}

/** Plugin catalog port (console plugins service over `pluginsAdmin.listPlugins/summarizePlugins`). */
export interface EnterpriseAdminOverviewPluginsPort {
  listPlugins(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly { readonly status: string }[];
    readonly total: number;
  }>;
  retrievePluginSummary?(query: { readonly signal?: AbortSignal }): Promise<{
    readonly total: number;
    readonly active: number;
  }>;
}

/** Connector (MCP server) catalog port (console connectors service over `servers.list/summary`). */
export interface EnterpriseAdminOverviewConnectorsPort {
  listServers(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly { readonly lifecycleStatus: string }[];
    readonly total: number;
  }>;
  retrieveServerSummary?(query: { readonly signal?: AbortSignal }): Promise<{
    readonly total: number;
    readonly active: number;
  }>;
}

/**
 * Model catalog port (console models service over `ai.models.list`). The
 * optional identity fields let the overview resolve usage-record model keys
 * to catalog display names for the ranking panel; the counter only needs
 * `status`, so they stay optional.
 */
export interface EnterpriseAdminOverviewModelsPort {
  listModels(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly {
      readonly status: string;
      readonly id?: string;
      readonly model?: string;
      readonly displayName?: string;
      readonly name?: string;
    }[];
    readonly total: number;
  }>;
}

/**
 * Commerce finance port (console commerce service over `orders.admin.list` and
 * `payments.refunds.list`). Amounts are integer minor-unit strings per currency,
 * exactly as the owning Order/Payment contracts publish them.
 */
export interface EnterpriseAdminOverviewCommercePort {
  listOrders(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly {
      readonly status: string;
      readonly totalAmount: string;
      readonly paidAmount?: string;
      readonly currencyCode: string;
      /** Order creation instant from `OrderSummary.createdAt`; absent rows cannot be bucketed by time. */
      readonly createdAt?: string;
    }[];
    readonly total: number;
  }>;
  listRefunds(query: EnterpriseAdminOverviewListQuery): Promise<{
    readonly items: readonly {
      readonly status: string;
      readonly amount: string;
      readonly currencyCode: string;
    }[];
    readonly total: number;
  }>;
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
  /**
   * Token Plan enterprise team seat overview (`membership.teamSeatOverview.retrieve`)
   * exposed by the console team subscription service. Preferred over the legacy IAM
   * enterprise-order seat totals: the enterprise seat feature is owned by
   * `sdkwork-membership` and is organization-scoped, so it needs no IAM enterprise
   * order id.
   */
  readonly seatOverview?: EnterpriseAdminOverviewTeamSeatPort;
  /**
   * Legacy IAM enterprise seat source; queried only when `seatOverview` is absent
   * and tenant plus enterprise order context are resolved.
   */
  readonly seats: Pick<IamBackendClient['iam']['enterpriseSeats'], 'list'>;
  /** Enterprise order source; queried only when tenant and application context are provided. */
  readonly orders?: Pick<IamBackendClient['iam']['enterpriseOrders'], 'list'>;
  /**
   * Enterprise entitlement grants for the signed-in tenant
   * (`iam.enterpriseGrants.list`); only the server-resolved tenant is sent, never a
   * client-chosen tenant. Powers the subscription/seat-entitlement panel and, via its
   * first active order, the seat totals when no explicit order context is injected.
   */
  readonly grants?: Pick<IamBackendClient['iam']['enterpriseGrants'], 'list'>;
  /**
   * Publisher enterprise orders for the signed-in tenant
   * (`iam.publisherEnterpriseOrders.list`): the income-side portfolio of orders this
   * tenant published. The contract publishes seat counts but no money amount, so the
   * overview reports order/seat counts and never invents revenue currency.
   */
  readonly publisherOrders?: Pick<IamBackendClient['iam']['publisherEnterpriseOrders'], 'list'>;
  readonly agents: Pick<AgentsBackendClient['ai']['agents'], 'list' | 'summary'>;
  readonly auditEvents: Pick<IamBackendClient['iam']['auditEvents'], 'list'>;
  /** Optional AI usage summary (console usage service); absent yields a limitation, never a zero. */
  readonly usage?: EnterpriseAdminOverviewUsagePort;
  /** Optional request-log aggregate (console observability service). */
  readonly requests?: EnterpriseAdminOverviewRequestsPort;
  /** Optional skill catalog counter (console skills service). */
  readonly skills?: EnterpriseAdminOverviewSkillsPort;
  /** Optional plugin catalog counter (console plugins service). */
  readonly plugins?: EnterpriseAdminOverviewPluginsPort;
  /** Optional connector catalog counter (console connectors service). */
  readonly connectors?: EnterpriseAdminOverviewConnectorsPort;
  /** Optional model catalog counter (console models service). */
  readonly models?: EnterpriseAdminOverviewModelsPort;
  /** Optional commerce finance aggregation (console commerce service). */
  readonly commerce?: EnterpriseAdminOverviewCommercePort;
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
  /** Seats currently occupied by members. */
  readonly used: number;
  /** Remaining unoccupied seat capacity. */
  readonly available: number;
  /** Purchased seat capacity. */
  readonly total: number;
  readonly source: EnterpriseAdminOverviewSource;
  readonly complete: boolean;
}

/** Structural slice of the membership team seat overview consumed by the overview service. */
export interface EnterpriseAdminOverviewTeamSeatPort {
  getSeatOverview(): Promise<{
    readonly seatsPurchased?: number;
    readonly seatsUsed?: number;
    readonly organizationSeatsAvailable?: number;
  }>;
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

/** Cumulative AI usage from `agents.usage.summary.retrieve` (backend default window). */
export interface EnterpriseAdminOverviewAiUsage {
  readonly turns: number;
  readonly sessionCount: number | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** `null` when the backend summary does not report cached tokens; never shown as zero. */
  readonly cachedTokens: number | null;
  readonly totalTokens: number;
  /** Backend-reported consumption cost; `null` when the summary reports none (no currency is published). */
  readonly cost: number | null;
  readonly source: EnterpriseAdminOverviewSource;
}

/** Server-side request-log aggregate from `requestLogs.statusSummary.retrieve`. */
export interface EnterpriseAdminOverviewRequestSummary {
  readonly total: number;
  readonly unclassified: number;
  readonly counts: Readonly<Record<'2xx' | '3xx' | '4xx' | '5xx', number>>;
  readonly duration: {
    readonly count: number;
    readonly avgDurationMs: number | null;
    readonly maxDurationMs: number | null;
    readonly p95DurationMs: number | null;
  } | null;
  readonly source: EnterpriseAdminOverviewSource;
}

/**
 * One catalog asset counter. `total` is the server-reported collection total;
 * `active` counts active rows inside the bounded loaded window, so `complete`
 * states whether the active count covers the whole collection.
 */
export interface EnterpriseAdminOverviewAssetSummary {
  readonly total: number;
  readonly active: number;
  readonly complete: boolean;
  readonly source: EnterpriseAdminOverviewSource;
}

/** Homepage model ranking size; mirrors the usage leaderboard bound. */
export const ENTERPRISE_ADMIN_OVERVIEW_MODEL_RANKING_LIMIT = 5;

/** One ranked model in the current organization's usage window. */
export interface EnterpriseAdminOverviewModelRankingEntry {
  readonly key: string;
  /** Catalog display name when resolved through `ai.models.list`, else the usage key. */
  readonly label: string;
  readonly turns: number;
  readonly totalTokens: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/**
 * Per-model token usage ranking for the signed-in organization, aggregated by
 * the console usage service from `agents.usage.records.list`. `truncated`
 * states whether the bounded record window covered every record; entries are
 * sorted by total tokens descending, then turns descending.
 */
export interface EnterpriseAdminOverviewModelRanking {
  readonly entries: readonly EnterpriseAdminOverviewModelRankingEntry[];
  readonly truncated: boolean;
  readonly source: EnterpriseAdminOverviewSource;
}

/** Per-currency commerce sums in integer minor units, exactly as published by Order/Payment. */
export interface EnterpriseAdminOverviewCurrencyFinance {
  readonly currency: string;
  /** Sum of `totalAmount` over loaded orders. */
  readonly orderAmountMinor: string;
  /** Sum of `paidAmount` over loaded paid/refunded orders (the tenant's expenditure side). */
  readonly paidMinor: string;
  /** Sum of succeeded refund amounts over loaded refunds. */
  readonly refundSucceededMinor: string;
  /** `paidMinor - refundSucceededMinor`; may be negative only if refunds exceed loaded payments. */
  readonly netPaidMinor: string;
  readonly paidOrderCount: number;
}

/**
 * Commerce finance aggregation over a bounded loaded window. `complete` is true
 * only when every server-reported order and refund was loaded; otherwise the sums
 * are partial and the page must say so.
 */
export interface EnterpriseAdminOverviewFinance {
  readonly ordersTotal: number;
  readonly refundsTotal: number;
  readonly loadedOrders: number;
  readonly loadedRefunds: number;
  readonly complete: boolean;
  readonly currencies: readonly EnterpriseAdminOverviewCurrencyFinance[];
  readonly source: EnterpriseAdminOverviewSource;
}

/**
 * Enterprise order portfolio (entitlement grants or publisher sales). Seat sums
 * cover loaded active orders only; `complete` states whether all rows were loaded.
 * The IAM contract publishes no money amount for these orders.
 */
export interface EnterpriseAdminOverviewOrderPortfolio {
  readonly total: number;
  readonly active: number;
  readonly seatsPurchased: number;
  readonly seatsInUse: number;
  readonly complete: boolean;
  readonly source: EnterpriseAdminOverviewSource;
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

/** Time bucket sizes the overview trend charts can aggregate by. */
export type EnterpriseAdminOverviewTrendGranularity = 'hour' | 'day' | 'month';

export const ENTERPRISE_ADMIN_OVERVIEW_TREND_GRANULARITIES: readonly EnterpriseAdminOverviewTrendGranularity[] = [
  'hour',
  'day',
  'month',
];

/** One inclusive-start/exclusive-end time bucket as ISO instants; the last bucket ends at the load instant. */
export interface EnterpriseAdminOverviewTrendBucketWindow {
  readonly start: string;
  readonly end: string;
}

/**
 * One usage bucket summed client-side from the bounded `agents.usage.records.list` window.
 * `tokens`/`calls` are `null` only when a bucket's value is unknown, so the chart renders a gap
 * instead of a fabricated zero.
 */
export interface EnterpriseAdminOverviewUsageTrendPoint {
  readonly bucketStart: string;
  readonly tokens: number | null;
  readonly calls: number | null;
}

/**
 * One order bucket summed client-side from loaded `orders.admin.list` rows.
 * `amountsMinor` keeps the exact per-currency integer minor-unit sums; currencies are
 * never added across each other.
 */
export interface EnterpriseAdminOverviewOrderTrendPoint {
  readonly bucketStart: string;
  readonly orderCount: number;
  readonly amountsMinor: Readonly<Record<string, string>>;
}

/**
 * Trend series for one granularity window. `usage` is `null` when the usage port is absent or
 * fails; `orders` is `null` when the commerce port is absent. The `complete` flags state whether
 * the bounded usage record window covered every matching record (`usage`) or the bounded order
 * scan covered the server-reported total (`orders`); incomplete windows carry an explicit
 * limitation instead of silent zeros.
 */
export interface EnterpriseAdminOverviewTrends {
  readonly granularity: EnterpriseAdminOverviewTrendGranularity;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly buckets: readonly EnterpriseAdminOverviewTrendBucketWindow[];
  readonly usage: readonly EnterpriseAdminOverviewUsageTrendPoint[] | null;
  readonly usageComplete: boolean;
  readonly orders: readonly EnterpriseAdminOverviewOrderTrendPoint[] | null;
  readonly ordersComplete: boolean;
  /** Currencies present in the window, ordered by descending window amount, then code. */
  readonly orderCurrencies: readonly string[];
  readonly limitations: readonly EnterpriseAdminOverviewLimitation[];
}

export interface EnterpriseAdminOverview {
  readonly organization: EnterpriseAdminOverviewOrganization;
  readonly members: EnterpriseAdminOverviewCountMetric | null;
  readonly seats: EnterpriseAdminOverviewSeatSummary | null;
  readonly orders: EnterpriseAdminOverviewOrderSummary | null;
  readonly agents: EnterpriseAdminOverviewAgentSummary;
  readonly auditActivity: EnterpriseAdminOverviewCountMetric;
  readonly recentAuditEvents: readonly EnterpriseAdminOverviewAuditEvent[];
  /** Cumulative AI token/turn/cost usage; `null` when the usage port is absent or fails. */
  readonly aiUsage: EnterpriseAdminOverviewAiUsage | null;
  /** Server-side request counts and latency; `null` when the requests port is absent or fails. */
  readonly requests: EnterpriseAdminOverviewRequestSummary | null;
  /** Skill package counter; `null` when unavailable. */
  readonly skills: EnterpriseAdminOverviewAssetSummary | null;
  /** Plugin counter; `null` when unavailable. */
  readonly plugins: EnterpriseAdminOverviewAssetSummary | null;
  /** Connector (MCP server) counter; `null` when unavailable. */
  readonly connectors: EnterpriseAdminOverviewAssetSummary | null;
  /** Model catalog counter; `null` when unavailable. */
  readonly models: EnterpriseAdminOverviewAssetSummary | null;
  /** Commerce order/refund finance sums per currency; `null` when unavailable. */
  readonly finance: EnterpriseAdminOverviewFinance | null;
  /** This tenant's enterprise entitlement grants; `null` when unavailable. */
  readonly entitlements: EnterpriseAdminOverviewOrderPortfolio | null;
  /** Orders this tenant published (income-side count/seats, no money amount published); `null` when unavailable. */
  readonly publisherSales: EnterpriseAdminOverviewOrderPortfolio | null;
  /** Top models by token usage in the current organization; `null` when unavailable. */
  readonly modelRanking: EnterpriseAdminOverviewModelRanking | null;
  readonly limitations: readonly EnterpriseAdminOverviewLimitation[];
}

export interface EnterpriseAdminOverviewService {
  loadOverview(signal?: AbortSignal): Promise<EnterpriseAdminOverview>;
  /**
   * Loads token-usage/call and order-count/amount trend series for one time-bucket
   * granularity (last 24 hours, last 30 days, or last 12 months, in UTC buckets).
   */
  loadTrends(
    granularity: EnterpriseAdminOverviewTrendGranularity,
    signal?: AbortSignal,
  ): Promise<EnterpriseAdminOverviewTrends>;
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
  /** Clock used to anchor trend windows; injectable so bucket boundaries are testable. */
  readonly now?: () => Date;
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
  | 'ORGANIZATION_LOGIN_REQUIRED'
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
/** Bounded order scan for trend bucketing; `ordersComplete` flags when the bound truncates the window. */
export const ENTERPRISE_ADMIN_OVERVIEW_TREND_ORDER_PAGE_SIZE = 100;
export const ENTERPRISE_ADMIN_OVERVIEW_TREND_ORDER_MAX_PAGES = 10;
/** Bounded usage-record scan for trend bucketing; `usageComplete` flags when the bound truncates. */
export const ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_PAGE_SIZE = 100;
export const ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_MAX_PAGES = 5;
const TREND_BUCKET_COUNTS: Readonly<Record<EnterpriseAdminOverviewTrendGranularity, number>> = {
  hour: 24,
  day: 30,
  month: 12,
};
const MEMBER_PAGE_SIZE = 1;
const ORDER_PAGE_SIZE = 20;
/** Bounded first window for asset, portfolio and finance aggregates; `complete` flags truncation. */
const AGGREGATE_PAGE_SIZE = 100;
/** Request status classes published by `requestLogs.statusSummary.retrieve`. */
export const ENTERPRISE_ADMIN_OVERVIEW_REQUEST_STATUS_CLASSES = ['2xx', '3xx', '4xx', '5xx'] as const;
export type EnterpriseAdminOverviewRequestStatusClass = (typeof ENTERPRISE_ADMIN_OVERVIEW_REQUEST_STATUS_CLASSES)[number];

interface OverviewAgentRows {
  readonly total: number;
  readonly countsByStatus: Record<EnterpriseAdminOverviewAgentStatus, number>;
  readonly complete: boolean;
}

type OptionalMetric<T> =
  | { readonly kind: 'absent' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ok'; readonly value: T };

interface UsageTrendLoad {
  readonly points: readonly EnterpriseAdminOverviewUsageTrendPoint[];
  readonly complete: boolean;
}

interface UsageAnalyticsSnapshot {
  readonly summary?: EnterpriseAdminOverviewUsageSummary;
  readonly topModels: readonly EnterpriseAdminOverviewModelUsageEntry[];
  readonly truncated: boolean;
}

function projectAiUsage(summary: EnterpriseAdminOverviewUsageSummary): EnterpriseAdminOverviewAiUsage {
  const { turns, tokens } = summary;
  if (!Number.isSafeInteger(turns) || turns < 0
    || !Number.isSafeInteger(tokens.input) || tokens.input < 0
    || !Number.isSafeInteger(tokens.output) || tokens.output < 0
    || !Number.isSafeInteger(tokens.total) || tokens.total < 0
    || (tokens.cached !== null && (!Number.isSafeInteger(tokens.cached) || tokens.cached < 0))
    || (summary.sessionCount !== null && (!Number.isSafeInteger(summary.sessionCount) || summary.sessionCount < 0))
    || (summary.cost !== null && (!Number.isFinite(summary.cost) || summary.cost < 0))) {
    throw new EnterpriseAdminOverviewValidationError('The AI usage summary is malformed.');
  }
  return {
    turns: summary.turns,
    sessionCount: summary.sessionCount,
    inputTokens: summary.tokens.input,
    outputTokens: summary.tokens.output,
    cachedTokens: summary.tokens.cached,
    totalTokens: summary.tokens.total,
    cost: summary.cost,
    source: 'ai.agents.usage.summary.retrieve',
  };
}

interface OrderTrendLoad {
  readonly points: readonly EnterpriseAdminOverviewOrderTrendPoint[];
  readonly complete: boolean;
  readonly currencies: readonly string[];
}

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
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminOverviewServiceError('AUTH_REQUIRED', 'The overview request has no valid access token.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
    || problemCode === 'organization_context_required'
    || problemCode === 'iam_organization_login_required'
  ) {
    return new EnterpriseAdminOverviewServiceError('ORGANIZATION_LOGIN_REQUIRED', 'The overview requires an organization login.', reason);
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

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function utcHourStart(instant: Date): Date {
  const result = new Date(instant.getTime());
  result.setUTCMinutes(0, 0, 0);
  return result;
}

function utcDayStart(instant: Date): Date {
  const result = new Date(instant.getTime());
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

function utcMonthStart(instant: Date): Date {
  const result = new Date(instant.getTime());
  result.setUTCDate(1);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

function addUtcMonths(instant: Date, months: number): Date {
  const result = new Date(instant.getTime());
  result.setUTCMonth(result.getUTCMonth() + months, 1);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

/**
 * Builds the trailing trend windows for one granularity in UTC: the last 24 hour buckets,
 * the last 30 day buckets, or the last 12 month buckets, ending at `now`. The final bucket
 * is the partial current period and ends exactly at `now`. Exported so pages and tests can
 * reason about bucket boundaries without re-deriving them.
 */
export function enterpriseAdminOverviewTrendBucketWindows(
  granularity: EnterpriseAdminOverviewTrendGranularity,
  now: Date,
): readonly EnterpriseAdminOverviewTrendBucketWindow[] {
  const count = TREND_BUCKET_COUNTS[granularity];
  const windows: EnterpriseAdminOverviewTrendBucketWindow[] = [];
  let bucketStart: Date;
  let nextStart: (start: Date) => Date;
  if (granularity === 'hour') {
    bucketStart = new Date(utcHourStart(now).getTime() - (count - 1) * HOUR_MS);
    nextStart = (start) => new Date(start.getTime() + HOUR_MS);
  } else if (granularity === 'day') {
    bucketStart = new Date(utcDayStart(now).getTime() - (count - 1) * DAY_MS);
    nextStart = (start) => new Date(start.getTime() + DAY_MS);
  } else {
    bucketStart = addUtcMonths(utcMonthStart(now), -(count - 1));
    nextStart = (start) => addUtcMonths(start, 1);
  }
  for (let index = 0; index < count; index += 1) {
    const start = bucketStart;
    const naturalEnd = nextStart(start);
    const isLast = index === count - 1;
    const end = isLast
      ? (now.getTime() > start.getTime() ? now : new Date(start.getTime() + 1))
      : naturalEnd;
    windows.push({ start: start.toISOString(), end: end.toISOString() });
    bucketStart = naturalEnd;
  }
  return windows;
}

function agentSummaryCount(value: unknown, field: string): number {
  if (typeof value !== 'string' || !/^[0-9]+$/u.test(value)) {
    throw new EnterpriseAdminOverviewValidationError(`The agent summary ${field} count is malformed.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new EnterpriseAdminOverviewValidationError(`The agent summary ${field} count exceeds the supported range.`);
  }
  return parsed;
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
  const resolveNow = (): Date => {
    const candidate = options.now?.();
    return candidate instanceof Date && Number.isFinite(candidate.getTime()) ? candidate : new Date();
  };
  const resolveTenantId = (): string | null => {
    const source = options.tenantId;
    const raw = typeof source === 'function' ? source() : source;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length === 0 || trimmed === '0' ? null : trimmed;
  };

  const loadAgents = async (signal: AbortSignal | undefined): Promise<OverviewAgentRows> => {
    const requestOptions = signal === undefined ? undefined : { signal };
    // The owning agents module publishes server-side counters for the whole
    // tenant (`agents.summary.retrieve`) plus status-filtered list totals.
    // Three fixed requests replace the previous up-to-20-page full scan.
    const [summary, draftPage, disabledPage] = await Promise.all([
      apis.agents.summary.retrieve({}, requestOptions),
      apis.agents.list({ page: 1, pageSize: 1, status: 'draft' }, requestOptions),
      apis.agents.list({ page: 1, pageSize: 1, status: 'disabled' }, requestOptions),
    ]);
    const total = agentSummaryCount(summary.total, 'total');
    const active = agentSummaryCount(summary.active, 'active');
    const archived = agentSummaryCount(summary.archived, 'archived');
    const draft = readTotalItems(draftPage.pageInfo);
    const disabled = readTotalItems(disabledPage.pageInfo);
    if (draft === null || disabled === null) {
      throw new EnterpriseAdminOverviewValidationError('The agent status count total is malformed.');
    }
    const deleted = Math.max(0, total - active - archived - draft - disabled);
    return {
      total,
      countsByStatus: { draft, active, disabled, archived, deleted },
      complete: true,
    };
  };

  const loadTeamSeats = async (
    seatOverview: EnterpriseAdminOverviewTeamSeatPort,
  ): Promise<EnterpriseAdminOverviewSeatSummary> => {
    const overview = await seatOverview.getSeatOverview();
    const used = overview.seatsUsed;
    const total = overview.seatsPurchased;
    if (typeof used !== 'number' || !Number.isSafeInteger(used) || used < 0
      || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) {
      throw new EnterpriseAdminOverviewValidationError('The enterprise team seat overview totals are malformed.');
    }
    const serverAvailable = overview.organizationSeatsAvailable;
    if (serverAvailable !== undefined
      && (typeof serverAvailable !== 'number' || !Number.isSafeInteger(serverAvailable) || serverAvailable < 0)) {
      throw new EnterpriseAdminOverviewValidationError('The enterprise team seat overview available count is malformed.');
    }
    return {
      used,
      available: serverAvailable ?? Math.max(0, total - used),
      total,
      source: 'membership.teamSeatOverview.retrieve',
      complete: true,
    };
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
      used: active,
      available: released,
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

  const listQuery = (signal: AbortSignal | undefined): EnterpriseAdminOverviewListQuery => ({
    page: 1,
    pageSize: AGGREGATE_PAGE_SIZE,
    ...(signal === undefined ? {} : { signal }),
  });

  const loadAiUsage = async (): Promise<EnterpriseAdminOverviewAiUsage> => {
    const usage = apis.usage;
    if (usage === undefined) throw new EnterpriseAdminOverviewValidationError('The AI usage port is not wired.');
    return projectAiUsage(await usage.retrieveSummary({}));
  };

  const loadRequests = async (signal: AbortSignal | undefined): Promise<EnterpriseAdminOverviewRequestSummary> => {
    const requests = apis.requests;
    if (requests === undefined) throw new EnterpriseAdminOverviewValidationError('The request-log port is not wired.');
    const summary = await requests.summarizeRequests(signal === undefined ? {} : { signal });
    return {
      total: summary.total,
      unclassified: summary.unclassified,
      counts: summary.counts,
      duration: summary.duration,
      source: 'log.requestLogs.statusSummary.retrieve',
    };
  };

  const loadAsset = async <T>(
    load: (query: EnterpriseAdminOverviewListQuery) => Promise<{ readonly items: readonly T[]; readonly total: number }>,
    isActive: (item: T) => boolean,
    source: EnterpriseAdminOverviewSource,
    signal: AbortSignal | undefined,
  ): Promise<EnterpriseAdminOverviewAssetSummary> => {
    const page = await load(listQuery(signal));
    if (!Number.isSafeInteger(page.total) || page.total < 0) {
      throw new EnterpriseAdminOverviewValidationError('The catalog page total is malformed.');
    }
    return {
      total: page.total,
      active: page.items.filter(isActive).length,
      complete: page.items.length >= page.total,
      source,
    };
  };

  const loadAssetSummary = async (
    retrieveSummary: ((query: { readonly signal?: AbortSignal }) => Promise<{
      readonly total: number;
      readonly active: number;
    }>) | undefined,
    fallback: () => Promise<EnterpriseAdminOverviewAssetSummary>,
    summarySource: EnterpriseAdminOverviewSource,
    signal: AbortSignal | undefined,
  ): Promise<EnterpriseAdminOverviewAssetSummary> => {
    if (retrieveSummary === undefined) return fallback();
    const summary = await retrieveSummary(signal === undefined ? {} : { signal });
    if (
      !Number.isSafeInteger(summary.total)
      || summary.total < 0
      || !Number.isSafeInteger(summary.active)
      || summary.active < 0
      || summary.active > summary.total
    ) {
      throw new EnterpriseAdminOverviewValidationError('The catalog summary total is malformed.');
    }
    return {
      total: summary.total,
      active: summary.active,
      complete: true,
      source: summarySource,
    };
  };

  /**
   * Projects the per-model usage ranking from the shared usage analytics
   * snapshot and resolves catalog display names best-effort through the
   * models port. A models lookup failure only falls back to usage keys; the
   * ranking itself is never fabricated.
   */
  const projectModelRanking = async (
    snapshot: UsageAnalyticsSnapshot,
    signal: AbortSignal | undefined,
  ): Promise<EnterpriseAdminOverviewModelRanking> => {
    const names = new Map<string, string>();
    const modelsPort = apis.models;
    if (modelsPort !== undefined) {
      try {
        const catalog = await modelsPort.listModels(listQuery(signal));
        for (const item of catalog.items) {
          const label = item.displayName ?? item.name ?? item.model;
          if (label === undefined || label.trim().length === 0) continue;
          if (typeof item.id === 'string' && item.id.trim().length > 0) names.set(item.id, label);
          if (typeof item.model === 'string' && item.model.trim().length > 0) names.set(item.model, label);
        }
      } catch {
        // Display-name resolution is decorative; usage keys remain the label.
      }
    }
    const entries: EnterpriseAdminOverviewModelRankingEntry[] = [];
    for (const entry of snapshot.topModels) {
      if (!Number.isSafeInteger(entry.turns) || entry.turns < 0
        || !Number.isSafeInteger(entry.tokens.total) || entry.tokens.total < 0
        || !Number.isSafeInteger(entry.tokens.input) || entry.tokens.input < 0
        || !Number.isSafeInteger(entry.tokens.output) || entry.tokens.output < 0) {
        continue;
      }
      entries.push({
        key: entry.key,
        label: names.get(entry.key) ?? (entry.label.trim().length > 0 ? entry.label : entry.key),
        turns: entry.turns,
        totalTokens: entry.tokens.total,
        inputTokens: entry.tokens.input,
        outputTokens: entry.tokens.output,
      });
    }
    entries.sort((left, right) => right.totalTokens - left.totalTokens || right.turns - left.turns);
    return {
      entries: entries.slice(0, ENTERPRISE_ADMIN_OVERVIEW_MODEL_RANKING_LIMIT),
      truncated: snapshot.truncated === true,
      source: 'ai.agents.usage.records.list',
    };
  };

  const minorAmount = (value: string | undefined): bigint => {
    if (value === undefined) return 0n;
    if (!/^[0-9]+$/u.test(value)) {
      throw new EnterpriseAdminOverviewValidationError('The commerce amount is not an integer minor-unit string.');
    }
    return BigInt(value);
  };

  const loadFinance = async (signal: AbortSignal | undefined): Promise<EnterpriseAdminOverviewFinance> => {
    const commerce = apis.commerce;
    if (commerce === undefined) throw new EnterpriseAdminOverviewValidationError('The commerce port is not wired.');
    const [ordersPage, refundsPage] = await Promise.all([
      commerce.listOrders(listQuery(signal)),
      commerce.listRefunds(listQuery(signal)),
    ]);
    const byCurrency = new Map<string, {
      orderAmount: bigint;
      paid: bigint;
      refundSucceeded: bigint;
      paidOrderCount: number;
    }>();
    const bucketFor = (currency: string) => {
      const existing = byCurrency.get(currency);
      if (existing !== undefined) return existing;
      const created = { orderAmount: 0n, paid: 0n, refundSucceeded: 0n, paidOrderCount: 0 };
      byCurrency.set(currency, created);
      return created;
    };
    for (const order of ordersPage.items) {
      const bucket = bucketFor(order.currencyCode);
      bucket.orderAmount += minorAmount(order.totalAmount);
      if (order.status === 'paid' || order.status === 'refunded') {
        bucket.paid += minorAmount(order.paidAmount);
        bucket.paidOrderCount += 1;
      }
    }
    for (const refund of refundsPage.items) {
      const bucket = bucketFor(refund.currencyCode);
      if (refund.status === 'succeeded') bucket.refundSucceeded += minorAmount(refund.amount);
    }
    const currencies = [...byCurrency.entries()]
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([currency, bucket]): EnterpriseAdminOverviewCurrencyFinance => ({
        currency,
        orderAmountMinor: bucket.orderAmount.toString(),
        paidMinor: bucket.paid.toString(),
        refundSucceededMinor: bucket.refundSucceeded.toString(),
        netPaidMinor: (bucket.paid - bucket.refundSucceeded).toString(),
        paidOrderCount: bucket.paidOrderCount,
      }));
    return {
      ordersTotal: ordersPage.total,
      refundsTotal: refundsPage.total,
      loadedOrders: ordersPage.items.length,
      loadedRefunds: refundsPage.items.length,
      complete: ordersPage.items.length >= ordersPage.total && refundsPage.items.length >= refundsPage.total,
      currencies,
      source: 'order.orders.admin.list',
    };
  };

  /**
   * Reads one bounded usage-record window covering the whole trend range and sums it into the
   * requested UTC buckets client-side. This replaces the former one-summary-per-bucket fan-out:
   * a 30-day chart issues one bounded page walk instead of 30 summary requests. Hitting the page
   * bound flips `complete` off so the page discloses the partial window; malformed rows fail the
   * section instead of fabricating zeros.
   */
  const loadUsageTrend = async (
    buckets: readonly EnterpriseAdminOverviewTrendBucketWindow[],
  ): Promise<UsageTrendLoad> => {
    const listRecords = apis.usage?.listRecords;
    if (listRecords === undefined) {
      throw new EnterpriseAdminOverviewValidationError('The AI usage records port is not wired.');
    }
    const firstBucket = buckets[0];
    const lastBucket = buckets[buckets.length - 1];
    if (firstBucket === undefined || lastBucket === undefined) {
      throw new EnterpriseAdminOverviewValidationError('The trend window is empty.');
    }
    type UsageTrendRecord = EnterpriseAdminOverviewUsageRecordPage['items'][number];
    const records: UsageTrendRecord[] = [];
    let complete = true;
    let cursor: string | undefined;
    let page = 1;
    for (let index = 0; index < ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_MAX_PAGES; index += 1) {
      const result = await listRecords({
        from: firstBucket.start,
        to: lastBucket.end,
        pageSize: ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_PAGE_SIZE,
        ...(cursor === undefined ? { page } : { cursor }),
      });
      if (result.total !== null && (!Number.isSafeInteger(result.total) || result.total < 0)) {
        throw new EnterpriseAdminOverviewValidationError('The AI usage record total is malformed.');
      }
      for (const record of result.items) {
        if (!Number.isFinite(Date.parse(record.occurredAt))
          || !Number.isSafeInteger(record.turns) || record.turns < 0
          || !Number.isSafeInteger(record.tokens.total) || record.tokens.total < 0) {
          throw new EnterpriseAdminOverviewValidationError('The AI usage records are malformed.');
        }
      }
      records.push(...result.items);
      const nextCursor = result.nextCursor === undefined || result.nextCursor === null || result.nextCursor.length === 0
        ? null
        : result.nextCursor;
      const hasMore = result.total !== null
        ? records.length < result.total
        : nextCursor !== null || result.items.length >= ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_PAGE_SIZE;
      if (!hasMore) break;
      if (index === ENTERPRISE_ADMIN_OVERVIEW_TREND_USAGE_MAX_PAGES - 1) {
        complete = false;
        break;
      }
      if (result.items.length === 0) {
        complete = false;
        break;
      }
      if (nextCursor !== null) {
        cursor = nextCursor;
      } else {
        cursor = undefined;
        page = (result.page ?? page) + 1;
      }
    }

    const ranges = buckets.map((bucket) => ({
      start: Date.parse(bucket.start),
      end: Date.parse(bucket.end),
    }));
    const states = buckets.map(() => ({ tokens: 0, calls: 0 }));
    for (const record of records) {
      const occurredMs = Date.parse(record.occurredAt);
      const bucketIndex = ranges.findIndex((range, index) => occurredMs >= range.start
        && (index === ranges.length - 1 ? occurredMs <= range.end : occurredMs < range.end));
      const state = bucketIndex < 0 ? undefined : states[bucketIndex];
      if (state === undefined) {
        complete = false;
        continue;
      }
      state.tokens += record.tokens.total;
      state.calls += record.turns;
    }
    const points = buckets.map((bucket, index): EnterpriseAdminOverviewUsageTrendPoint => {
      const state = states[index] ?? { tokens: 0, calls: 0 };
      return {
        bucketStart: bucket.start,
        tokens: state.tokens,
        calls: state.calls,
      };
    });
    return { points, complete };
  };

  /**
   * Scans a bounded window of commerce orders and buckets them client-side by `createdAt`
   * into the requested granularity. The scan stops at the server-reported total or at the
   * page bound; every truncation path flips `complete` off so the page can disclose it.
   */
  const loadOrderTrend = async (
    buckets: readonly EnterpriseAdminOverviewTrendBucketWindow[],
    signal: AbortSignal | undefined,
  ): Promise<OrderTrendLoad> => {
    const commerce = apis.commerce;
    if (commerce === undefined) throw new EnterpriseAdminOverviewValidationError('The commerce port is not wired.');
    type TrendOrder = Awaited<ReturnType<EnterpriseAdminOverviewCommercePort['listOrders']>>['items'][number];
    const items: TrendOrder[] = [];
    let total: number | null = null;
    let scanFailed = false;
    for (let page = 1; page <= ENTERPRISE_ADMIN_OVERVIEW_TREND_ORDER_MAX_PAGES; page += 1) {
      let result: Awaited<ReturnType<EnterpriseAdminOverviewCommercePort['listOrders']>>;
      try {
        result = await commerce.listOrders({
          page,
          pageSize: ENTERPRISE_ADMIN_OVERVIEW_TREND_ORDER_PAGE_SIZE,
          ...(signal === undefined ? {} : { signal }),
        });
      } catch (reason) {
        if (items.length === 0) throw reason;
        scanFailed = true;
        break;
      }
      if (!Number.isSafeInteger(result.total) || result.total < 0) {
        if (items.length === 0) {
          throw new EnterpriseAdminOverviewValidationError('The commerce order total is malformed.');
        }
        scanFailed = true;
        break;
      }
      total = result.total;
      items.push(...result.items);
      if (result.items.length === 0 || items.length >= result.total) break;
    }

    interface MutableOrderBucket {
      count: number;
      amounts: Map<string, bigint>;
    }
    const bucketStates: MutableOrderBucket[] = buckets.map(() => ({ count: 0, amounts: new Map<string, bigint>() }));
    let hasUnbucketed = false;
    for (const item of items) {
      const createdMs = item.createdAt === undefined ? Number.NaN : Date.parse(item.createdAt);
      if (!Number.isFinite(createdMs)) {
        hasUnbucketed = true;
        continue;
      }
      const index = buckets.findIndex((bucket, bucketIndex) => {
        const startMs = Date.parse(bucket.start);
        const endMs = Date.parse(bucket.end);
        return createdMs >= startMs
          && (bucketIndex === buckets.length - 1 ? createdMs <= endMs : createdMs < endMs);
      });
      const state = index < 0 ? undefined : bucketStates[index];
      if (state === undefined) continue;
      state.count += 1;
      state.amounts.set(item.currencyCode, (state.amounts.get(item.currencyCode) ?? 0n) + minorAmount(item.totalAmount));
    }

    const currencyTotals = new Map<string, bigint>();
    const points = buckets.map((bucket, index): EnterpriseAdminOverviewOrderTrendPoint => {
      const state = bucketStates[index] ?? { count: 0, amounts: new Map<string, bigint>() };
      for (const [currency, amount] of state.amounts) {
        currencyTotals.set(currency, (currencyTotals.get(currency) ?? 0n) + amount);
      }
      return {
        bucketStart: bucket.start,
        orderCount: state.count,
        amountsMinor: Object.fromEntries(
          [...state.amounts.entries()].map(([currency, amount]) => [currency, amount.toString()]),
        ),
      };
    });
    const currencies = [...currencyTotals.entries()]
      .sort(([leftCurrency, leftTotal], [rightCurrency, rightTotal]) => {
        if (leftTotal !== rightTotal) return leftTotal > rightTotal ? -1 : 1;
        return leftCurrency < rightCurrency ? -1 : leftCurrency > rightCurrency ? 1 : 0;
      })
      .map(([currency]) => currency);
    return {
      points,
      complete: !scanFailed && !hasUnbucketed && total !== null && items.length >= total,
      currencies,
    };
  };

  interface PortfolioLoad {
    readonly portfolio: EnterpriseAdminOverviewOrderPortfolio;
    readonly firstActiveOrderId: string | null;
  }

  const loadPortfolio = async (
    list: (
      tenantId: string,
      params: { readonly page: number; readonly pageSize: number },
      requestOptions?: { readonly signal?: AbortSignal },
    ) => Promise<{ readonly items: readonly IamEnterpriseOrder[]; readonly pageInfo: PageInfo }>,
    source: EnterpriseAdminOverviewSource,
    tenantId: string,
    signal: AbortSignal | undefined,
  ): Promise<PortfolioLoad> => {
    const page = await list(
      tenantId,
      { page: 1, pageSize: AGGREGATE_PAGE_SIZE },
      signal === undefined ? undefined : { signal },
    );
    const loaded = page.items;
    const total = readTotalItems(page.pageInfo) ?? loaded.length;
    const activeRows = loaded.filter((order) => order.orderStatus === 'active');
    return {
      portfolio: {
        total,
        active: activeRows.length,
        seatsPurchased: activeRows.reduce((sum, order) => sum + (order.seatCount ?? 0), 0),
        seatsInUse: activeRows.reduce((sum, order) => sum + (order.activeSeatCount ?? 0), 0),
        complete: loaded.length >= total,
        source,
      },
      firstActiveOrderId: activeRows[0]?.id ?? null,
    };
  };

  return {
    async loadOverview(signal?: AbortSignal): Promise<EnterpriseAdminOverview> {
      const tenantId = resolveTenantId();
      const limitations: EnterpriseAdminOverviewLimitation[] = [];

      const membersMetric = apis.members === undefined
        ? Promise.resolve<OptionalMetric<number | null>>({ kind: 'absent' })
        : settleOptional(() => loadMembers(signal));
      const ordersApi = apis.orders;
      const orderMetric = ordersApi === undefined || tenantId === null || applicationId === null
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewOrderSummary>>({ kind: 'absent' })
        : settleOptional(() => loadOrders(ordersApi, tenantId, applicationId, signal));
      const grantsApi = apis.grants;
      const entitlementsMetric = grantsApi === undefined || tenantId === null
        ? Promise.resolve<OptionalMetric<PortfolioLoad>>({ kind: 'absent' })
        : settleOptional(() => loadPortfolio(grantsApi.list.bind(grantsApi), 'iam.enterpriseGrants.list', tenantId, signal));
      const publisherApi = apis.publisherOrders;
      const publisherMetric = publisherApi === undefined || tenantId === null
        ? Promise.resolve<OptionalMetric<PortfolioLoad>>({ kind: 'absent' })
        : settleOptional(() => loadPortfolio(publisherApi.list.bind(publisherApi), 'iam.publisherEnterpriseOrders.list', tenantId, signal));
      const usagePort = apis.usage;
      const buildAnalytics = usagePort?.buildAnalytics?.bind(usagePort);
      // Request the analytics snapshot once and share its summary with the AI usage
      // metric; the dedicated summary operation is only a fallback when the snapshot
      // is unavailable, failed, or omitted its summary.
      const analyticsMetric: Promise<OptionalMetric<UsageAnalyticsSnapshot>> = buildAnalytics === undefined
        ? Promise.resolve({ kind: 'absent' })
        : settleOptional(() => buildAnalytics({}));
      const usageMetric: Promise<OptionalMetric<EnterpriseAdminOverviewAiUsage>> = usagePort === undefined
        ? Promise.resolve({ kind: 'absent' })
        : settleOptional(async () => {
            const analytics = await analyticsMetric;
            if (analytics.kind === 'ok' && analytics.value.summary !== undefined) {
              try {
                return projectAiUsage(analytics.value.summary);
              } catch {
                // Fall through to the dedicated summary operation for a malformed snapshot.
              }
            }
            return loadAiUsage();
          });
      const requestsMetric = apis.requests === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewRequestSummary>>({ kind: 'absent' })
        : settleOptional(() => loadRequests(signal));
      const skillsPort = apis.skills;
      const skillsSummary = skillsPort?.retrievePackageSummary;
      const skillsMetric = skillsPort === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewAssetSummary>>({ kind: 'absent' })
        : settleOptional(() => loadAssetSummary(
            skillsSummary === undefined ? undefined : (query) => skillsSummary.call(skillsPort, query),
            () => loadAsset((query) => skillsPort.listPackages(query), (item) => item.status === 'active', 'skills.skillPackages.list', signal),
            'skills.skillPackages.summary.retrieve',
            signal,
          ));
      const pluginsPort = apis.plugins;
      const pluginsSummary = pluginsPort?.retrievePluginSummary;
      const pluginsMetric = pluginsPort === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewAssetSummary>>({ kind: 'absent' })
        : settleOptional(() => loadAssetSummary(
            pluginsSummary === undefined ? undefined : (query) => pluginsSummary.call(pluginsPort, query),
            () => loadAsset((query) => pluginsPort.listPlugins(query), (item) => item.status === 'active', 'plugins.pluginsAdmin.listPlugins', signal),
            'plugins.pluginsAdmin.summarizePlugins',
            signal,
          ));
      const connectorsPort = apis.connectors;
      const connectorsSummary = connectorsPort?.retrieveServerSummary;
      const connectorsMetric = connectorsPort === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewAssetSummary>>({ kind: 'absent' })
        : settleOptional(() => loadAssetSummary(
            connectorsSummary === undefined ? undefined : (query) => connectorsSummary.call(connectorsPort, query),
            () => loadAsset((query) => connectorsPort.listServers(query), (item) => item.lifecycleStatus === 'active', 'mcp.servers.list', signal),
            'mcp.servers.summary.retrieve',
            signal,
          ));
      const modelsPort = apis.models;
      const modelsMetric = modelsPort === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewAssetSummary>>({ kind: 'absent' })
        : settleOptional(() => loadAsset((query) => modelsPort.listModels(query), (item) => item.status === 'active', 'ai.models.list', signal));
      const financeMetric = apis.commerce === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewFinance>>({ kind: 'absent' })
        : settleOptional(() => loadFinance(signal));
      const modelRankingMetric = buildAnalytics === undefined
        ? Promise.resolve<OptionalMetric<EnterpriseAdminOverviewModelRanking>>({ kind: 'absent' })
        : settleOptional(async () => {
            const analytics = await analyticsMetric;
            if (analytics.kind !== 'ok') {
              throw new EnterpriseAdminOverviewValidationError('The AI usage analytics snapshot is unavailable.');
            }
            return projectModelRanking(analytics.value, signal);
          });
      const seatOverviewPort = apis.seatOverview;
      const teamSeatsMetric: Promise<OptionalMetric<EnterpriseAdminOverviewSeatSummary>> = seatOverviewPort === undefined
        ? Promise.resolve({ kind: 'absent' })
        : settleOptional(() => loadTeamSeats(seatOverviewPort));

      const [
        organizationRaw, agentRows, auditEvents, membersResult, ordersResult,
        entitlementsResult, publisherResult, teamSeatsResult, usageResult, requestsResult,
        skillsResult, pluginsResult, connectorsResult, modelsResult, financeResult, modelRankingResult,
      ] = await Promise.all([
        requestOverview(() => apis.organization.retrieve(
          organizationId,
          signal === undefined ? undefined : { signal },
        )),
        requestOverview(() => loadAgents(signal)),
        requestOverview(() => loadAuditEvents(signal)),
        membersMetric,
        orderMetric,
        entitlementsMetric,
        publisherMetric,
        teamSeatsMetric,
        usageMetric,
        requestsMetric,
        skillsMetric,
        pluginsMetric,
        connectorsMetric,
        modelsMetric,
        financeMetric,
        modelRankingMetric,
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
      if (seatOverviewPort !== undefined) {
        // Token Plan seats are owned by sdkwork-membership and scoped to the
        // session organization; no IAM application enterprise order is needed.
        if (teamSeatsResult.kind === 'failed') {
          limitations.push({ code: 'seatsUnavailable', source: 'membership.teamSeatOverview.retrieve' });
        } else if (teamSeatsResult.kind === 'ok') {
          seats = teamSeatsResult.value;
        }
      } else {
        // Legacy IAM enterprise seats need an enterprise order. Prefer the
        // explicitly injected order; otherwise derive the first active
        // entitlement/publisher order the server just reported.
        const derivedOrderId = entitlementsResult.kind === 'ok'
          ? entitlementsResult.value.firstActiveOrderId
          : publisherResult.kind === 'ok'
            ? publisherResult.value.firstActiveOrderId
            : null;
        const resolvedOrderId = orderId ?? derivedOrderId;
        const seatsResult: OptionalMetric<EnterpriseAdminOverviewSeatSummary | null> = tenantId === null || resolvedOrderId === null
          ? { kind: 'absent' }
          : await settleOptional(() => loadSeats(tenantId, resolvedOrderId, signal));
        if (seatsResult.kind === 'absent') {
          limitations.push({
            code: tenantId === null || resolvedOrderId === null ? 'seatsContextMissing' : 'seatsUnavailable',
            source: 'iam.enterpriseSeats.list',
          });
        } else if (seatsResult.kind === 'failed') {
          limitations.push({ code: 'seatsUnavailable', source: 'iam.enterpriseSeats.list' });
        } else if (seatsResult.value === null) {
          limitations.push({ code: 'seatTotalsUnavailable', source: 'iam.enterpriseSeats.list' });
        } else {
          seats = seatsResult.value;
        }
      }

      let orders: EnterpriseAdminOverviewOrderSummary | null = null;
      if (ordersResult.kind === 'absent') {
        // The entitlement portfolio supersedes the legacy application-scoped order
        // summary when wired; only report the legacy gap when no portfolio exists.
        if (entitlementsResult.kind !== 'ok') {
          limitations.push({
            code: ordersApi === undefined ? 'ordersUnavailable' : 'ordersContextMissing',
            source: 'iam.enterpriseOrders.list',
          });
        }
      } else if (ordersResult.kind === 'failed') {
        limitations.push({ code: 'ordersUnavailable', source: 'iam.enterpriseOrders.list' });
      } else {
        orders = ordersResult.value;
        if (!orders.complete) limitations.push({ code: 'ordersPartial', source: 'iam.enterpriseOrders.list' });
      }

      if (!agentRows.complete) {
        limitations.push({ code: 'agentsPartial', source: 'ai.agents.list' });
      }
      const agents: EnterpriseAdminOverviewAgentSummary = {
        total: agentRows.total,
        countsByStatus: agentRows.countsByStatus,
        source: 'ai.agents.summary.retrieve',
        complete: agentRows.complete,
      };

      const aiUsage = usageResult.kind === 'ok' ? usageResult.value : null;
      if (aiUsage === null) limitations.push({ code: 'usageUnavailable', source: 'ai.agents.usage.summary.retrieve' });

      const requests = requestsResult.kind === 'ok' ? requestsResult.value : null;
      if (requests === null) limitations.push({ code: 'requestsUnavailable', source: 'log.requestLogs.statusSummary.retrieve' });

      const skills = skillsResult.kind === 'ok' ? skillsResult.value : null;
      if (skills === null) limitations.push({ code: 'skillsUnavailable', source: 'skills.skillPackages.list' });

      const plugins = pluginsResult.kind === 'ok' ? pluginsResult.value : null;
      if (plugins === null) limitations.push({ code: 'pluginsUnavailable', source: 'plugins.pluginsAdmin.listPlugins' });

      const connectors = connectorsResult.kind === 'ok' ? connectorsResult.value : null;
      if (connectors === null) limitations.push({ code: 'connectorsUnavailable', source: 'mcp.servers.list' });

      const models = modelsResult.kind === 'ok' ? modelsResult.value : null;
      if (models === null) limitations.push({ code: 'modelsUnavailable', source: 'ai.models.list' });

      const finance = financeResult.kind === 'ok' ? financeResult.value : null;
      if (finance === null) {
        limitations.push({ code: 'financeUnavailable', source: 'order.orders.admin.list' });
      } else if (!finance.complete) {
        limitations.push({ code: 'financePartial', source: 'order.orders.admin.list' });
      }

      const entitlements = entitlementsResult.kind === 'ok' ? entitlementsResult.value.portfolio : null;
      if (entitlements === null) {
        limitations.push({ code: 'entitlementsUnavailable', source: 'iam.enterpriseGrants.list' });
      } else if (!entitlements.complete) {
        limitations.push({ code: 'entitlementsPartial', source: 'iam.enterpriseGrants.list' });
      }

      const publisherSales = publisherResult.kind === 'ok' ? publisherResult.value.portfolio : null;
      if (publisherSales === null) {
        limitations.push({ code: 'publisherSalesUnavailable', source: 'iam.publisherEnterpriseOrders.list' });
      } else if (!publisherSales.complete) {
        limitations.push({ code: 'publisherSalesPartial', source: 'iam.publisherEnterpriseOrders.list' });
      }

      const modelRanking = modelRankingResult.kind === 'ok' ? modelRankingResult.value : null;
      if (modelRanking === null) {
        limitations.push({ code: 'modelRankingUnavailable', source: 'ai.agents.usage.records.list' });
      } else if (modelRanking.truncated) {
        limitations.push({ code: 'modelRankingPartial', source: 'ai.agents.usage.records.list' });
      }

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
        aiUsage,
        requests,
        skills,
        plugins,
        connectors,
        models,
        finance,
        entitlements,
        publisherSales,
        modelRanking,
        limitations,
      };
    },

    async loadTrends(
      granularity: EnterpriseAdminOverviewTrendGranularity,
      signal?: AbortSignal,
    ): Promise<EnterpriseAdminOverviewTrends> {
      if (!ENTERPRISE_ADMIN_OVERVIEW_TREND_GRANULARITIES.includes(granularity)) {
        throw new EnterpriseAdminOverviewValidationError(
          `Unsupported trend granularity "${String(granularity)}".`,
        );
      }
      const buckets = enterpriseAdminOverviewTrendBucketWindows(granularity, resolveNow());
      const firstBucket = buckets[0];
      const lastBucket = buckets[buckets.length - 1];
      if (firstBucket === undefined || lastBucket === undefined) {
        throw new EnterpriseAdminOverviewValidationError('The trend window is empty.');
      }
      const limitations: EnterpriseAdminOverviewLimitation[] = [];
      const [usageResult, ordersResult] = await Promise.all([
        apis.usage === undefined
          ? Promise.resolve<OptionalMetric<UsageTrendLoad>>({ kind: 'absent' })
          : settleOptional(() => loadUsageTrend(buckets)),
        apis.commerce === undefined
          ? Promise.resolve<OptionalMetric<OrderTrendLoad>>({ kind: 'absent' })
          : settleOptional(() => loadOrderTrend(buckets, signal)),
      ]);

      let usage: EnterpriseAdminOverviewTrends['usage'] = null;
      let usageComplete = false;
      if (usageResult.kind === 'ok') {
        usage = usageResult.value.points;
        usageComplete = usageResult.value.complete;
        if (!usageComplete) limitations.push({ code: 'usageTrendPartial', source: 'ai.agents.usage.records.list' });
      } else {
        limitations.push({ code: 'usageTrendUnavailable', source: 'ai.agents.usage.records.list' });
      }

      let orders: EnterpriseAdminOverviewTrends['orders'] = null;
      let ordersComplete = false;
      let orderCurrencies: readonly string[] = [];
      if (ordersResult.kind === 'ok') {
        orders = ordersResult.value.points;
        ordersComplete = ordersResult.value.complete;
        orderCurrencies = ordersResult.value.currencies;
        if (!ordersComplete) limitations.push({ code: 'ordersTrendPartial', source: 'order.orders.admin.list' });
      } else {
        limitations.push({ code: 'ordersTrendUnavailable', source: 'order.orders.admin.list' });
      }

      return {
        granularity,
        windowStart: firstBucket.start,
        windowEnd: lastBucket.end,
        buckets,
        usage,
        usageComplete,
        orders,
        ordersComplete,
        orderCurrencies,
        limitations,
      };
    },
  };
}
