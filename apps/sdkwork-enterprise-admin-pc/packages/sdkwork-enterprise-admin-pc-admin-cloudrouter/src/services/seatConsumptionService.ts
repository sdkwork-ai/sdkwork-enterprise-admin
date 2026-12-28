import type { SdkworkBackendClient } from '@sdkwork/cloudrouter-backend-sdk';

export interface SeatConsumptionQuery {
  /** Legacy IAM enterprise seat id. Supply seatId or membershipSeatAssignmentId. */
  readonly seatId?: string;
  /** Membership team seat-assignment id; the team-seat usage attribution key. */
  readonly membershipSeatAssignmentId?: string;
  readonly enterpriseOrderId?: string;
  readonly user?: string;
  readonly signal?: AbortSignal;
}

export interface SeatConsumptionCost {
  readonly currency: string;
  readonly amount: string;
}

export interface SeatConsumptionSummary {
  readonly seatId: string;
  readonly enterpriseOrderId?: string;
  readonly requestCount: string;
  readonly inputTokens: string;
  readonly cacheReadTokens: string;
  readonly outputTokens: string;
  readonly totalTokens: string;
  readonly points: string;
  readonly costs: readonly SeatConsumptionCost[];
  readonly firstRequestAt?: string;
  readonly lastRequestAt?: string;
  readonly resolvedSeatRequestCount: string;
  readonly unresolvedSeatRequestCount: string;
}

export interface SeatConsumptionBatchQuery {
  /** Membership team seat-assignment ids; at most 100 distinct ids per batch. */
  readonly membershipSeatAssignmentIds: readonly string[];
  readonly enterpriseOrderId?: string;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminSeatConsumptionApis {
  readonly records: Pick<SdkworkBackendClient['system']['records'], 'summary' | 'seatSummaries'>;
}

export interface EnterpriseAdminSeatConsumptionService {
  fetchSeatSummary(query: SeatConsumptionQuery): Promise<SeatConsumptionSummary>;
  fetchSeatSummaries(
    query: SeatConsumptionBatchQuery,
  ): Promise<readonly SeatConsumptionSummary[]>;
}

export type SeatConsumptionSummaryReader = Pick<
  EnterpriseAdminSeatConsumptionService,
  'fetchSeatSummary'
>;

export type SeatConsumptionErrorCode = 'VALIDATION_FAILED' | 'REQUEST_FAILED' | 'INVALID_RESPONSE';

export class EnterpriseAdminSeatConsumptionError extends Error {
  readonly code: SeatConsumptionErrorCode;

  constructor(code: SeatConsumptionErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'EnterpriseAdminSeatConsumptionError';
    this.code = code;
  }
}

type UnknownRecord = Readonly<Record<string, unknown>>;
const VISIBLE_ASCII = /^[\x21-\x7E]+$/u;
const DECIMAL = /^[0-9]+(?:\.[0-9]{1,6})?$/u;
const UINT64 = /^\d+$/u;
const MAX_ID_LENGTH = 64;
const MAX_USER_LENGTH = 128;
const MAX_BATCH_SEAT_ASSIGNMENTS = 100;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function filter(value: string | undefined, field: string, maxLength: number, required = false): string | undefined {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string' || value.trim() !== value || value.length === 0 || value.length > maxLength || !VISIBLE_ASCII.test(value)) {
    throw new EnterpriseAdminSeatConsumptionError('VALIDATION_FAILED', `${field} must contain ${maxLength} or fewer visible ASCII characters`);
  }
  return value;
}

function uint64(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UINT64.test(value) || BigInt(value) > BigInt('9223372036854775807')) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', `${field} is not a non-negative int64 string`);
  }
  return value;
}

function responseText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim() !== value || value.length === 0 || value.length > maxLength || !VISIBLE_ASCII.test(value)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', `${field} is not a valid identifier`);
  }
  return value;
}

function decimal(value: unknown, field: string): string {
  if (typeof value !== 'string' || !DECIMAL.test(value)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', `${field} is not a decimal string`);
  }
  return value;
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', `${field} is not text`);
  }
  return value;
}

export function parseSeatConsumptionSummary(value: unknown): SeatConsumptionSummary {
  if (!isRecord(value)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Seat summary is not an object');
  }
  const input = uint64(value.inputTokens, 'inputTokens');
  const cacheRead = uint64(value.cacheReadTokens, 'cacheReadTokens');
  const output = uint64(value.outputTokens, 'outputTokens');
  const total = uint64(value.totalTokens, 'totalTokens');
  if (BigInt(input) + BigInt(cacheRead) + BigInt(output) !== BigInt(total)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Token totals are inconsistent');
  }
  const requestCount = uint64(value.requestCount, 'requestCount');
  const resolved = uint64(value.resolvedSeatRequestCount, 'resolvedSeatRequestCount');
  const unresolved = uint64(value.unresolvedSeatRequestCount, 'unresolvedSeatRequestCount');
  if (BigInt(resolved) + BigInt(unresolved) !== BigInt(requestCount)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Seat attribution totals are inconsistent');
  }
  if (!Array.isArray(value.costs)) {
    throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Seat summary costs are missing');
  }
  const costs = value.costs.map((entry): SeatConsumptionCost => {
    if (!isRecord(entry)) throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Seat cost is not an object');
    const currency = optionalText(entry.currency, 'currency');
    if (currency === undefined) throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'Seat cost currency is missing');
    return { currency, amount: decimal(entry.amount, 'amount') };
  });
  const enterpriseOrderId = optionalText(value.enterpriseOrderId, 'enterpriseOrderId');
  const firstRequestAt = optionalText(value.firstRequestAt, 'firstRequestAt');
  const lastRequestAt = optionalText(value.lastRequestAt, 'lastRequestAt');
  return {
    seatId: responseText(value.seatId, 'seatId', MAX_ID_LENGTH),
    ...(enterpriseOrderId === undefined ? {} : { enterpriseOrderId }),
    requestCount,
    inputTokens: input,
    cacheReadTokens: cacheRead,
    outputTokens: output,
    totalTokens: total,
    points: decimal(value.points, 'points'),
    costs,
    ...(firstRequestAt === undefined ? {} : { firstRequestAt }),
    ...(lastRequestAt === undefined ? {} : { lastRequestAt }),
    resolvedSeatRequestCount: resolved,
    unresolvedSeatRequestCount: unresolved,
  };
}

export function createEnterpriseAdminSeatConsumptionService(
  apis: EnterpriseAdminSeatConsumptionApis,
): EnterpriseAdminSeatConsumptionService {
  return {
    async fetchSeatSummary(query) {
      const seatId = filter(query.seatId, 'seatId', MAX_ID_LENGTH);
      const membershipSeatAssignmentId = filter(query.membershipSeatAssignmentId, 'membershipSeatAssignmentId', MAX_ID_LENGTH);
      if (seatId === undefined && membershipSeatAssignmentId === undefined) {
        throw new EnterpriseAdminSeatConsumptionError('VALIDATION_FAILED', 'seatId or membershipSeatAssignmentId is required');
      }
      const enterpriseOrderId = filter(query.enterpriseOrderId, 'enterpriseOrderId', MAX_ID_LENGTH);
      const user = filter(query.user, 'user', MAX_USER_LENGTH);
      try {
        const result = await apis.records.summary.retrieve(
          {
            ...(seatId === undefined ? {} : { seatId }),
            ...(membershipSeatAssignmentId === undefined ? {} : { membershipSeatAssignmentId }),
            ...(enterpriseOrderId === undefined ? {} : { enterpriseOrderId }),
            ...(user === undefined ? {} : { user }),
          },
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        return parseSeatConsumptionSummary(result);
      } catch (reason) {
        if (reason instanceof EnterpriseAdminSeatConsumptionError) throw reason;
        throw new EnterpriseAdminSeatConsumptionError('REQUEST_FAILED', 'Seat summary request failed', reason);
      }
    },
    async fetchSeatSummaries(query) {
      if (!Array.isArray(query.membershipSeatAssignmentIds)) {
        throw new EnterpriseAdminSeatConsumptionError('VALIDATION_FAILED', 'membershipSeatAssignmentIds must be an array');
      }
      const ids: string[] = [];
      for (const raw of query.membershipSeatAssignmentIds) {
        const id = filter(raw, 'membershipSeatAssignmentIds', MAX_ID_LENGTH);
        if (id !== undefined && !ids.includes(id)) ids.push(id);
      }
      if (ids.length === 0) {
        throw new EnterpriseAdminSeatConsumptionError('VALIDATION_FAILED', 'membershipSeatAssignmentIds is required');
      }
      if (ids.length > MAX_BATCH_SEAT_ASSIGNMENTS) {
        throw new EnterpriseAdminSeatConsumptionError(
          'VALIDATION_FAILED',
          `membershipSeatAssignmentIds accepts at most ${MAX_BATCH_SEAT_ASSIGNMENTS} ids`,
        );
      }
      const enterpriseOrderId = filter(query.enterpriseOrderId, 'enterpriseOrderId', MAX_ID_LENGTH);
      try {
        const result = await apis.records.seatSummaries.list(
          {
            membershipSeatAssignmentIds: ids,
            ...(enterpriseOrderId === undefined ? {} : { enterpriseOrderId }),
          },
          query.signal === undefined ? undefined : { signal: query.signal },
        );
        if (!isRecord(result) || !Array.isArray(result.items)) {
          throw new EnterpriseAdminSeatConsumptionError(
            'INVALID_RESPONSE',
            'Seat summary batch items are missing',
          );
        }
        const requested = new Set(ids);
        const bySeat = new Map<string, SeatConsumptionSummary>();
        for (const value of result.items) {
          const summary = parseSeatConsumptionSummary(value);
          if (!requested.has(summary.seatId) || bySeat.has(summary.seatId)) {
            throw new EnterpriseAdminSeatConsumptionError(
              'INVALID_RESPONSE',
              'Seat summary batch does not match the requested seats',
            );
          }
          bySeat.set(summary.seatId, summary);
        }
        if (bySeat.size !== requested.size) {
          throw new EnterpriseAdminSeatConsumptionError(
            'INVALID_RESPONSE',
            'Seat summary batch is incomplete',
          );
        }
        const ordered: SeatConsumptionSummary[] = [];
        for (const seatId of ids) {
          const summary = bySeat.get(seatId);
          if (summary === undefined) {
            throw new EnterpriseAdminSeatConsumptionError(
              'INVALID_RESPONSE',
              'Seat summary batch is incomplete',
            );
          }
          ordered.push(summary);
        }
        return ordered;
      } catch (reason) {
        if (reason instanceof EnterpriseAdminSeatConsumptionError) throw reason;
        throw new EnterpriseAdminSeatConsumptionError('REQUEST_FAILED', 'Seat summary request failed', reason);
      }
    },
  };
}
