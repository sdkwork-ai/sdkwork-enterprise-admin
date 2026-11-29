import type { Int64String, PageInfo } from '@sdkwork/agents-backend-sdk';

/**
 * Structural contract for the sdkwork-agents usage operations.
 *
 * The owning module `sdkwork-agents` is the only backend authority for AI usage facts. This
 * console package never owns those facts: it projects whatever the backend reports and renders an
 * honest empty state when the backend reports nothing.
 *
 * The interface below is deliberately structural so the composition root can pass either the
 * extended generated backend client namespace (`client.ai.agents.usage`) directly, once
 * `agents.usage.summary.retrieve` / `agents.usage.records.list` expose the member, department, and
 * application dimensions, or a thin adapter with the same shape. Parameter names follow the
 * generated backend SDK convention (camelCase TypeScript parameters over the snake_case wire
 * query).
 */

export type UsageDimension = 'user' | 'department' | 'application';

export interface UsageQuery {
  readonly from?: string;
  readonly to?: string;
  readonly agentId?: string;
  readonly modelId?: string;
  readonly userId?: string;
  readonly departmentId?: string;
  readonly applicationId?: string;
  readonly groupBy?: UsageDimension;
  readonly cursor?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export type UsageRecordQuery = UsageQuery;

/**
 * One grouped total reported by the backend usage summary when `groupBy` is honoured. This is the
 * canonical shape the approved sdkwork-agents extension should return; an adapter may map a
 * different wire shape onto it.
 */
export interface AgentUsageSummaryGroup {
  readonly key: string;
  readonly label: string;
  readonly turnCount: Int64String;
  readonly inputTokens: Int64String;
  readonly outputTokens: Int64String;
  readonly totalTokens?: Int64String;
  readonly cost?: string;
}

/** Raw usage summary as returned by `agents.usage.summary.retrieve`. */
export interface AgentUsageSummary {
  readonly turnCount: Int64String;
  readonly sessionCount?: Int64String;
  readonly inputTokens: Int64String;
  readonly outputTokens: Int64String;
  readonly cachedTokens?: Int64String;
  readonly totalTokens?: Int64String;
  readonly cost?: string;
  readonly groups?: readonly AgentUsageSummaryGroup[];
}

/**
 * Raw turn-level usage record as returned by `agents.usage.records.list`. The baseline operation
 * reports turn, session, agent, owner user, model, and token facts; the approved extension adds the
 * member, department, and application identity fields read below.
 */
export interface AgentUsageRecord {
  readonly turnId?: string;
  readonly id?: string;
  readonly sessionId?: string;
  readonly agentId?: string;
  readonly agentName?: string;
  readonly modelId?: string;
  readonly providerId?: string;
  readonly ownerUserId?: string;
  readonly userId?: string;
  readonly userDisplayName?: string;
  readonly departmentId?: string;
  readonly departmentName?: string;
  readonly applicationId?: string;
  readonly applicationName?: string;
  readonly status?: string;
  readonly inputTokens?: Int64String;
  readonly outputTokens?: Int64String;
  readonly cachedTokens?: Int64String;
  readonly turns?: Int64String;
  readonly createdAt?: string;
  readonly occurredAt?: string;
  readonly completedAt?: string;
}

/**
 * Raw record page. `pageInfo` mirrors the generated `SdkWorkPageData` envelope and supports both
 * cursor and offset pagination; `nextCursor` / `total` are tolerated at the page root so a thin
 * adapter can forward either convention.
 */
export interface AgentUsageRecordPage {
  readonly items: readonly AgentUsageRecord[];
  readonly pageInfo?: PageInfo;
  readonly nextCursor?: string | null;
  readonly total?: Int64String | number;
}

/** Injected usage API port; the generated `client.ai.agents.usage` namespace satisfies this shape. */
export interface EnterpriseAdminUsageApis {
  readonly usage: {
    readonly summary: (params: UsageQuery) => Promise<AgentUsageSummary>;
    readonly records: (params: UsageRecordQuery) => Promise<AgentUsageRecordPage>;
  };
}

export interface UsageTokenCounts {
  readonly input: number;
  readonly output: number;
  readonly cached: number | null;
  readonly total: number;
}

export interface UsageSummary {
  readonly turns: number;
  readonly sessionCount: number | null;
  readonly tokens: UsageTokenCounts;
  readonly cost: number | null;
}

export interface UsageRecord {
  readonly id: string;
  readonly occurredAt: string;
  readonly status: string | null;
  readonly turns: number;
  readonly tokens: UsageTokenCounts;
  readonly userId: string | null;
  readonly userDisplayName: string | null;
  readonly departmentId: string | null;
  readonly departmentName: string | null;
  readonly agentId: string | null;
  readonly agentName: string | null;
  readonly applicationId: string | null;
  readonly applicationName: string | null;
  readonly modelId: string | null;
}

export interface UsageRecordResult {
  readonly items: readonly UsageRecord[];
  readonly total: number | null;
  readonly page: number | null;
  readonly pageSize: number;
  readonly nextCursor: string | null;
}

export interface UsageGroupedRow {
  readonly dimension: UsageDimension;
  readonly key: string;
  readonly label: string | null;
  readonly turns: number;
  readonly tokens: UsageTokenCounts;
  /** Share of the aggregated token total for the fetched window, in the inclusive range 0..1. */
  readonly share: number;
}

export interface UsageDimensionResult {
  readonly dimension: UsageDimension;
  readonly items: readonly UsageGroupedRow[];
  readonly totalTurns: number;
  readonly totalTokens: number;
  /**
   * `server` when the backend summary returned grouped totals; `client` when the response carried
   * no grouped totals and this package aggregated a bounded record window itself.
   */
  readonly aggregation: 'server' | 'client';
  /** True when the bounded client aggregation stopped before the record window was exhausted. */
  readonly truncated: boolean;
}

export interface UsageDailyPoint {
  readonly date: string;
  readonly turns: number;
  readonly tokens: UsageTokenCounts;
}

export interface UsageLeaderboardEntry {
  readonly key: string;
  readonly label: string;
  readonly turns: number;
  readonly tokens: UsageTokenCounts;
}

export interface UsageAnalyticsSnapshot {
  readonly summary: UsageSummary;
  readonly daily: readonly UsageDailyPoint[];
  readonly topAgents: readonly UsageLeaderboardEntry[];
  readonly topModels: readonly UsageLeaderboardEntry[];
  readonly recordCount: number;
  readonly truncated: boolean;
}

export interface EnterpriseAdminUsageService {
  retrieveSummary(query: UsageQuery): Promise<UsageSummary>;
  listRecords(query: UsageRecordQuery): Promise<UsageRecordResult>;
  listUsageByDimension(dimension: UsageDimension, query: UsageQuery): Promise<UsageDimensionResult>;
  buildAnalytics(query: UsageQuery): Promise<UsageAnalyticsSnapshot>;
}

export const USAGE_RECORD_PAGE_SIZE = 20;
/**
 * Bound for the client-side aggregation fallback: at most 5 pages of 100 records are fetched, so a
 * dimension page never performs an unbounded scan. When the bound is hit, the result is flagged
 * `truncated` and the UI states that the aggregation is partial.
 */
export const USAGE_AGGREGATION_PAGE_SIZE = 100;
export const USAGE_AGGREGATION_MAX_PAGES = 5;
export const USAGE_LEADERBOARD_LIMIT = 5;

const MAX_PAGE_SIZE = 200;

export type EnterpriseAdminUsageServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminUsageValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_USAGE_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminUsageValidationError';
  }
}

export class EnterpriseAdminUsageServiceError extends Error {
  readonly code: EnterpriseAdminUsageServiceErrorCode;

  constructor(code: EnterpriseAdminUsageServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminUsageServiceError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toUsageServiceError(reason: unknown): EnterpriseAdminUsageValidationError | EnterpriseAdminUsageServiceError {
  if (reason instanceof EnterpriseAdminUsageValidationError || reason instanceof EnterpriseAdminUsageServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminUsageServiceError(
      'AUTH_REQUIRED',
      'The console session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminUsageServiceError(
      'PERMISSION_DENIED',
      'The current account is not allowed to read AI usage data.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminUsageServiceError('NOT_FOUND', 'The requested usage data was not found.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminUsageServiceError('VALIDATION_FAILED', 'The usage query was rejected as invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminUsageServiceError('CONFLICT', 'Usage data changed while it was read. Retry the request.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminUsageServiceError(
      'NETWORK_FAILED',
      'The usage service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminUsageServiceError('TIMEOUT', 'The usage service timed out. Retry later.', reason);
  }
  return new EnterpriseAdminUsageServiceError(
    'SERVER_FAILED',
    'The usage service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestUsage<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toUsageServiceError(reason);
  }
}

function trimmed(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const result = value.trim();
  return result.length > 0 ? result : undefined;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminUsageValidationError(`The usage response is missing a valid "${field}" field.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const result = value.trim();
  return result.length > 0 ? result : null;
}

function parseCount(value: unknown, field: string): number {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new EnterpriseAdminUsageValidationError(`The usage response has an invalid "${field}" count.`);
    }
    return value;
  }
  if (typeof value === 'string' && /^[0-9]+$/u.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  throw new EnterpriseAdminUsageValidationError(`The usage response has an invalid "${field}" count.`);
}

function optionalCount(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  return parseCount(value, field);
}

function optionalCost(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new EnterpriseAdminUsageValidationError('The usage response has an invalid "cost" value.');
  }
  return parsed;
}

function parseTimestamp(value: unknown, field: string): string {
  const text = requiredText(value, field);
  if (!Number.isFinite(Date.parse(text))) {
    throw new EnterpriseAdminUsageValidationError(`The usage response has an invalid "${field}" timestamp.`);
  }
  return text;
}

function queryDate(value: string | undefined, field: string): string | undefined {
  const text = trimmed(value);
  if (text === undefined) return undefined;
  if (!Number.isFinite(Date.parse(text))) {
    throw new EnterpriseAdminUsageValidationError(`The usage query has an invalid "${field}" timestamp.`);
  }
  return text;
}

function normalizePageSize(value: number | undefined): number {
  if (value === undefined) return USAGE_RECORD_PAGE_SIZE;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new EnterpriseAdminUsageValidationError('The usage query page size must be a positive integer.');
  }
  return Math.min(MAX_PAGE_SIZE, value);
}

function normalizePage(value: number | undefined): number {
  if (value === undefined) return 1;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new EnterpriseAdminUsageValidationError('The usage query page must be a positive integer.');
  }
  return value;
}

function usageDimensionValue(value: UsageDimension | undefined): UsageDimension | undefined {
  if (value === undefined) return undefined;
  if (value === 'user' || value === 'department' || value === 'application') return value;
  throw new EnterpriseAdminUsageValidationError('The usage query groupBy dimension is not supported.');
}

function toSummaryParams(query: UsageQuery): UsageQuery {
  const from = queryDate(query.from, 'from');
  const to = queryDate(query.to, 'to');
  if (from !== undefined && to !== undefined && Date.parse(from) >= Date.parse(to)) {
    throw new EnterpriseAdminUsageValidationError(
      'The usage query window is empty: "from" must be earlier than "to".',
    );
  }
  const agentId = trimmed(query.agentId);
  const modelId = trimmed(query.modelId);
  const userId = trimmed(query.userId);
  const departmentId = trimmed(query.departmentId);
  const applicationId = trimmed(query.applicationId);
  const groupBy = usageDimensionValue(query.groupBy);
  return {
    ...(from !== undefined ? { from } : {}),
    ...(to !== undefined ? { to } : {}),
    ...(agentId !== undefined ? { agentId } : {}),
    ...(modelId !== undefined ? { modelId } : {}),
    ...(userId !== undefined ? { userId } : {}),
    ...(departmentId !== undefined ? { departmentId } : {}),
    ...(applicationId !== undefined ? { applicationId } : {}),
    ...(groupBy !== undefined ? { groupBy } : {}),
  };
}

function toRecordsParams(query: UsageRecordQuery): UsageRecordQuery {
  const base = toSummaryParams(query);
  const pageSize = normalizePageSize(query.pageSize);
  const page = normalizePage(query.page);
  const cursor = trimmed(query.cursor);
  return {
    ...base,
    pageSize,
    ...(cursor !== undefined ? { cursor } : { page }),
  };
}

function tokensOf(input: number, output: number, cached: number | null, total: number): UsageTokenCounts {
  return { input, output, cached, total };
}

function parseUsageSummary(value: unknown): UsageSummary {
  if (!isRecord(value)) {
    throw new EnterpriseAdminUsageValidationError('The usage summary response is not an object.');
  }
  const input = parseCount(value.inputTokens, 'inputTokens');
  const output = parseCount(value.outputTokens, 'outputTokens');
  const cached = optionalCount(value.cachedTokens, 'cachedTokens');
  const total = optionalCount(value.totalTokens, 'totalTokens') ?? input + output;
  return {
    turns: parseCount(value.turnCount, 'turnCount'),
    sessionCount: optionalCount(value.sessionCount, 'sessionCount'),
    tokens: tokensOf(input, output, cached, total),
    cost: optionalCost(value.cost),
  };
}

function compareGroupedRows(left: UsageGroupedRow, right: UsageGroupedRow): number {
  const byTokens = right.tokens.total - left.tokens.total;
  if (byTokens !== 0) return byTokens;
  const byTurns = right.turns - left.turns;
  if (byTurns !== 0) return byTurns;
  const leftLabel = left.label ?? left.key;
  const rightLabel = right.label ?? right.key;
  return leftLabel < rightLabel ? -1 : leftLabel > rightLabel ? 1 : 0;
}

type DimensionRow = Omit<UsageGroupedRow, 'share' | 'dimension'>;

function withShares(dimension: UsageDimension, rows: readonly DimensionRow[]): readonly UsageGroupedRow[] {
  const totalTokens = rows.reduce((sum, row) => sum + row.tokens.total, 0);
  return rows
    .map((row) => ({
      ...row,
      dimension,
      share: totalTokens > 0 ? row.tokens.total / totalTokens : 0,
    }))
    .sort(compareGroupedRows);
}

interface GroupBucket {
  readonly key: string;
  readonly label: string | null;
  turns: number;
  input: number;
  output: number;
  total: number;
  cached: number | null;
  cachedKnown: number;
  cachedPartial: boolean;
}

function createBucket(key: string, label: string | null): GroupBucket {
  return { key, label, turns: 0, input: 0, output: 0, total: 0, cached: null, cachedKnown: 0, cachedPartial: false };
}

function addToBucket(bucket: GroupBucket, record: UsageRecord): void {
  bucket.turns += record.turns;
  bucket.input += record.tokens.input;
  bucket.output += record.tokens.output;
  bucket.total += record.tokens.total;
  if (record.tokens.cached === null) {
    bucket.cachedPartial = true;
  } else {
    bucket.cachedKnown += record.tokens.cached;
    bucket.cached = bucket.cachedKnown;
  }
}

function bucketRows(buckets: ReadonlyMap<string, GroupBucket>): readonly DimensionRow[] {
  return [...buckets.values()].map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    turns: bucket.turns,
    tokens: tokensOf(bucket.input, bucket.output, bucket.cachedPartial ? null : bucket.cached, bucket.total),
  }));
}

function dimensionKey(record: UsageRecord, dimension: UsageDimension): { readonly key: string; readonly label: string | null } {
  if (dimension === 'user') {
    const key = record.userId ?? record.userDisplayName;
    return key === null ? { key: 'unattributed', label: null } : { key, label: record.userDisplayName ?? record.userId };
  }
  if (dimension === 'department') {
    const key = record.departmentId ?? record.departmentName;
    return key === null ? { key: 'unattributed', label: null } : { key, label: record.departmentName ?? record.departmentId };
  }
  const key = record.applicationId ?? record.applicationName;
  return key === null ? { key: 'unattributed', label: null } : { key, label: record.applicationName ?? record.applicationId };
}

function aggregateRecords(
  dimension: UsageDimension,
  records: readonly UsageRecord[],
  truncated: boolean,
): UsageDimensionResult {
  const buckets = new Map<string, GroupBucket>();
  for (const record of records) {
    const identity = dimensionKey(record, dimension);
    const bucket = buckets.get(identity.key) ?? createBucket(identity.key, identity.label);
    addToBucket(bucket, record);
    buckets.set(bucket.key, bucket);
  }
  const rows = withShares(dimension, bucketRows(buckets));
  return {
    dimension,
    items: rows,
    totalTurns: rows.reduce((sum, row) => sum + row.turns, 0),
    totalTokens: rows.reduce((sum, row) => sum + row.tokens.total, 0),
    aggregation: 'client',
    truncated,
  };
}

function dimensionRowsFromGroups(groups: readonly AgentUsageSummaryGroup[]): readonly DimensionRow[] {
  return groups.map((group) => {
    const input = parseCount(group.inputTokens, 'inputTokens');
    const output = parseCount(group.outputTokens, 'outputTokens');
    const total = optionalCount(group.totalTokens, 'totalTokens') ?? input + output;
    return {
      key: requiredText(group.key, 'key'),
      label: requiredText(group.label, 'label'),
      turns: parseCount(group.turnCount, 'turnCount'),
      tokens: tokensOf(input, output, null, total),
    };
  });
}

function parseUsageRecord(value: unknown): UsageRecord {
  if (!isRecord(value)) {
    throw new EnterpriseAdminUsageValidationError('The usage record response is not an object.');
  }
  const input = parseCount(value.inputTokens, 'inputTokens');
  const output = parseCount(value.outputTokens, 'outputTokens');
  const cached = optionalCount(value.cachedTokens, 'cachedTokens');
  const turns = value.turns === undefined ? 1 : parseCount(value.turns, 'turns');
  return {
    id: requiredText(value.turnId ?? value.id, 'turnId'),
    occurredAt: parseTimestamp(value.occurredAt ?? value.createdAt, 'occurredAt'),
    status: optionalText(value.status),
    turns,
    tokens: tokensOf(input, output, cached, input + output),
    userId: optionalText(value.userId) ?? optionalText(value.ownerUserId),
    userDisplayName: optionalText(value.userDisplayName),
    departmentId: optionalText(value.departmentId),
    departmentName: optionalText(value.departmentName),
    agentId: optionalText(value.agentId),
    agentName: optionalText(value.agentName),
    applicationId: optionalText(value.applicationId),
    applicationName: optionalText(value.applicationName),
    modelId: optionalText(value.modelId),
  };
}

function toRecordResult(raw: unknown, query: UsageRecordQuery): UsageRecordResult {
  if (!isRecord(raw) || !Array.isArray(raw.items)) {
    throw new EnterpriseAdminUsageValidationError('The usage record page response is not valid.');
  }
  const items = raw.items.map(parseUsageRecord);
  const pageInfo = isRecord(raw.pageInfo) ? raw.pageInfo : undefined;
  const pageInfoTotal = pageInfo?.totalItems;
  const rawTotal = raw.total;
  const total = pageInfoTotal !== undefined
    ? parseCount(pageInfoTotal, 'totalItems')
    : rawTotal !== undefined && rawTotal !== null ? parseCount(rawTotal, 'total') : null;
  const pageCursor = pageInfo?.nextCursor;
  const rawCursor = raw.nextCursor;
  const nextCursorValue = pageCursor !== undefined ? pageCursor : rawCursor;
  const nextCursor = nextCursorValue === undefined || nextCursorValue === null
    ? null
    : requiredText(nextCursorValue, 'nextCursor');
  const mode = pageInfo?.mode;
  const pageInfoPage = pageInfo?.page;
  const page = typeof pageInfoPage === 'number' && Number.isSafeInteger(pageInfoPage) && pageInfoPage >= 1
    ? pageInfoPage
    : query.page ?? (mode === 'offset' ? 1 : null);
  const pageInfoPageSize = pageInfo?.pageSize;
  const pageSize = typeof pageInfoPageSize === 'number' && Number.isSafeInteger(pageInfoPageSize) && pageInfoPageSize >= 1
    ? Math.min(MAX_PAGE_SIZE, pageInfoPageSize)
    : query.pageSize ?? USAGE_RECORD_PAGE_SIZE;
  return { items, total, page, pageSize, nextCursor };
}

interface RecordWindow {
  readonly items: readonly UsageRecord[];
  readonly truncated: boolean;
}

/**
 * Fetches a bounded record window for client-side aggregation: at most
 * `USAGE_AGGREGATION_MAX_PAGES` pages of `USAGE_AGGREGATION_PAGE_SIZE` records. The bound is
 * reported through `truncated` so pages can state that the aggregation is partial instead of
 * presenting a partial total as complete.
 */
async function fetchRecordWindow(
  apis: EnterpriseAdminUsageApis,
  filters: UsageQuery,
): Promise<RecordWindow> {
  const items: UsageRecord[] = [];
  let cursor: string | undefined;
  let page = 1;
  let truncated = false;
  for (let index = 0; index < USAGE_AGGREGATION_MAX_PAGES; index += 1) {
    const params: UsageRecordQuery = {
      ...filters,
      pageSize: USAGE_AGGREGATION_PAGE_SIZE,
      ...(cursor !== undefined ? { cursor } : { page }),
    };
    const mapped = toRecordResult(await apis.usage.records(params), {
      ...filters,
      pageSize: USAGE_AGGREGATION_PAGE_SIZE,
      page,
    });
    items.push(...mapped.items);
    const hasMore = mapped.total !== null
      ? items.length < mapped.total
      : mapped.nextCursor !== null || mapped.items.length >= USAGE_AGGREGATION_PAGE_SIZE;
    if (!hasMore) break;
    if (index === USAGE_AGGREGATION_MAX_PAGES - 1) {
      truncated = true;
      break;
    }
    if (mapped.nextCursor !== null) cursor = mapped.nextCursor;
    else page = (mapped.page ?? page) + 1;
  }
  return { items, truncated };
}

function dayKey(record: UsageRecord): string {
  const parsed = new Date(record.occurredAt);
  return Number.isNaN(parsed.getTime())
    ? record.occurredAt.slice(0, 10)
    : parsed.toISOString().slice(0, 10);
}

interface DailyBucket {
  date: string;
  turns: number;
  input: number;
  output: number;
  total: number;
  cached: number | null;
}

function buildDaily(records: readonly UsageRecord[]): readonly UsageDailyPoint[] {
  const buckets = new Map<string, DailyBucket>();
  for (const record of records) {
    const date = dayKey(record);
    const bucket = buckets.get(date) ?? { date, turns: 0, input: 0, output: 0, total: 0, cached: 0 };
    bucket.turns += record.turns;
    bucket.input += record.tokens.input;
    bucket.output += record.tokens.output;
    bucket.total += record.tokens.total;
    if (record.tokens.cached === null) bucket.cached = null;
    else if (bucket.cached !== null) bucket.cached += record.tokens.cached;
    buckets.set(date, bucket);
  }
  return [...buckets.values()]
    .sort((left, right) => (left.date < right.date ? -1 : left.date > right.date ? 1 : 0))
    .map((bucket) => ({
      date: bucket.date,
      turns: bucket.turns,
      tokens: tokensOf(bucket.input, bucket.output, bucket.cached, bucket.total),
    }));
}

type LeaderboardField = 'agent' | 'model';

function leaderboardKey(record: UsageRecord, field: LeaderboardField): { readonly key: string; readonly label: string } | null {
  if (field === 'agent') {
    const key = record.agentId;
    return key === null ? null : { key, label: record.agentName ?? key };
  }
  const key = record.modelId;
  return key === null ? null : { key, label: key };
}

function buildLeaderboard(
  records: readonly UsageRecord[],
  field: LeaderboardField,
): readonly UsageLeaderboardEntry[] {
  const buckets = new Map<string, GroupBucket>();
  for (const record of records) {
    const identity = leaderboardKey(record, field);
    if (identity === null) continue;
    const bucket = buckets.get(identity.key) ?? createBucket(identity.key, identity.label);
    addToBucket(bucket, record);
    buckets.set(bucket.key, bucket);
  }
  return [...buckets.values()]
    .map((bucket) => ({
      key: bucket.key,
      label: bucket.label ?? bucket.key,
      turns: bucket.turns,
      tokens: tokensOf(bucket.input, bucket.output, bucket.cachedPartial ? null : bucket.cached, bucket.total),
    }))
    .sort((left, right) => right.tokens.total - left.tokens.total || right.turns - left.turns)
    .slice(0, USAGE_LEADERBOARD_LIMIT);
}

export function createEnterpriseAdminUsageService(apis: EnterpriseAdminUsageApis): EnterpriseAdminUsageService {
  return {
    async retrieveSummary(query) {
      return requestUsage(async () => {
        const params = toSummaryParams(query);
        return parseUsageSummary(await apis.usage.summary(params));
      });
    },

    async listRecords(query) {
      return requestUsage(async () => {
        const params = toRecordsParams(query);
        return toRecordResult(await apis.usage.records(params), query);
      });
    },

    async listUsageByDimension(dimension, query) {
      return requestUsage(async () => {
        const filters = toSummaryParams(query);
        const raw = await apis.usage.summary({ ...filters, groupBy: dimension });
        const summary = parseUsageSummary(raw);
        const groups = raw.groups;
        if (Array.isArray(groups)) {
          if (groups.length === 0 && summary.turns === 0) {
            return {
              dimension,
              items: [],
              totalTurns: 0,
              totalTokens: 0,
              aggregation: 'server' as const,
              truncated: false,
            };
          }
          if (groups.length > 0) {
            const rows = withShares(dimension, dimensionRowsFromGroups(groups));
            return {
              dimension,
              items: rows,
              totalTurns: rows.reduce((sum, row) => sum + row.turns, 0),
              totalTokens: rows.reduce((sum, row) => sum + row.tokens.total, 0),
              aggregation: 'server' as const,
              truncated: false,
            };
          }
        }
        const window = await fetchRecordWindow(apis, filters);
        return aggregateRecords(dimension, window.items, window.truncated);
      });
    },

    async buildAnalytics(query) {
      return requestUsage(async () => {
        const filters = toSummaryParams(query);
        const [rawSummary, window] = await Promise.all([
          apis.usage.summary(filters),
          fetchRecordWindow(apis, filters),
        ]);
        const summary = parseUsageSummary(rawSummary);
        return {
          summary,
          daily: buildDaily(window.items),
          topAgents: buildLeaderboard(window.items, 'agent'),
          topModels: buildLeaderboard(window.items, 'model'),
          recordCount: window.items.length,
          truncated: window.truncated,
        };
      });
    },
  };
}
