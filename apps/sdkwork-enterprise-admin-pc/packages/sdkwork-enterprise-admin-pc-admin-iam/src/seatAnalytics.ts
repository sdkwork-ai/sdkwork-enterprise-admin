import type {
  IamEnterpriseOrder,
  IamEnterpriseSeat,
  IamSeatAllocationMethod,
} from './services/enterpriseAdminIamService.ts';

/** Seats held active longer than this are surfaced as long-held for renewal review. */
export const LONG_HELD_SEAT_DAYS = 90;

/** Subscriptions expiring within this window are surfaced as expiring soon. */
export const EXPIRING_SOON_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type SeatAllocationFilter = 'all' | IamSeatAllocationMethod;

export type MemberSeatState = 'assigned' | 'blacklisted' | 'unassigned';

export interface SeatPoolSummary {
  readonly orderCount: number;
  readonly capacity: number;
  readonly active: number;
  readonly available: number;
  readonly utilizationPercent: number;
  readonly fullOrderCount: number;
  readonly expiringOrderCount: number;
  readonly expiredOrderCount: number;
}

export interface SeatDepartmentCount {
  readonly departmentId: string | null;
  readonly departmentName: string;
  readonly count: number;
}

export interface SeatAnalytics {
  readonly totalActive: number;
  readonly manual: number;
  readonly departmentAuto: number;
  readonly departmentLogin: number;
  readonly blacklistedActive: number;
  readonly longHeld: number;
  readonly byDepartment: readonly SeatDepartmentCount[];
  readonly byPolicy: ReadonlyMap<string, number>;
}

export function seatUtilizationPercent(activeCount: number, capacity: number | null): number {
  if (capacity === null || capacity <= 0) return 0;
  return Math.min(100, Math.round((activeCount / capacity) * 100));
}

export function isSeatOrderFull(order: Pick<IamEnterpriseOrder, 'seatCount' | 'activeSeatCount' | 'orderStatus'>): boolean {
  return order.orderStatus === 'active' && order.seatCount !== null && order.activeSeatCount >= order.seatCount;
}

export function isSeatOrderLive(order: Pick<IamEnterpriseOrder, 'orderStatus' | 'expiresAt'>, now: number = Date.now()): boolean {
  return order.orderStatus === 'active' && !isSeatOrderExpired(order, now);
}

/**
 * Whole days until expiry (ceiling, so the final day reads as 1), 0 or negative
 * once expired, and null when the order carries no valid expiry.
 */
export function daysUntilSeatExpiry(expiresAt: string | null, now: number = Date.now()): number | null {
  if (expiresAt === null) return null;
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return null;
  return Math.ceil((expires - now) / DAY_MS);
}

export function isSeatOrderExpired(
  order: Pick<IamEnterpriseOrder, 'expiresAt'>,
  now: number = Date.now(),
): boolean {
  const days = daysUntilSeatExpiry(order.expiresAt, now);
  return days !== null && days <= 0;
}

export function isSeatOrderExpiringSoon(
  order: Pick<IamEnterpriseOrder, 'expiresAt' | 'orderStatus'>,
  now: number = Date.now(),
): boolean {
  if (order.orderStatus !== 'active') return false;
  const days = daysUntilSeatExpiry(order.expiresAt, now);
  return days !== null && days > 0 && days <= EXPIRING_SOON_DAYS;
}

/** Aggregates every seat-based subscription into one pooled capacity view. */
export function summarizeSeatPool(
  orders: readonly IamEnterpriseOrder[],
  now: number = Date.now(),
): SeatPoolSummary {
  let capacity = 0;
  let active = 0;
  let fullOrderCount = 0;
  let expiringOrderCount = 0;
  let expiredOrderCount = 0;
  for (const order of orders) {
    // Pool capacity describes usable seats only: terminated/cancelled or
    // time-expired orders contribute no capacity (their historical
    // assignments must not inflate the assigned total).
    if (isSeatOrderLive(order, now)) {
      capacity += order.seatCount ?? 0;
      active += order.activeSeatCount;
      if (isSeatOrderFull(order)) fullOrderCount += 1;
      if (isSeatOrderExpiringSoon(order, now)) expiringOrderCount += 1;
    }
    if (isSeatOrderExpired(order, now) || order.orderStatus === 'terminated' || order.orderStatus === 'cancelled') expiredOrderCount += 1;
  }
  return {
    orderCount: orders.length,
    capacity,
    active,
    available: Math.max(0, capacity - active),
    utilizationPercent: seatUtilizationPercent(active, capacity),
    fullOrderCount,
    expiringOrderCount,
    expiredOrderCount,
  };
}

/**
 * Builds the seat-usage analytics from the complete active-seat collection.
 * Long-held is measured from the assignment timestamp only; it never claims a
 * member is idle, because last-used truth lives in the consumption summary.
 */
export function buildSeatAnalytics(
  seats: readonly IamEnterpriseSeat[],
  now: number = Date.now(),
): SeatAnalytics {
  let manual = 0;
  let departmentAuto = 0;
  let departmentLogin = 0;
  let blacklistedActive = 0;
  let longHeld = 0;
  const departments = new Map<string, SeatDepartmentCount>();
  const byPolicy = new Map<string, number>();
  for (const seat of seats) {
    if (seat.allocationMethod === 'manual') manual += 1;
    else if (seat.allocationMethod === 'department_auto') departmentAuto += 1;
    else departmentLogin += 1;
    if (seat.blacklisted) blacklistedActive += 1;
    const assignedAt = seat.assignedAt === null ? Number.NaN : Date.parse(seat.assignedAt);
    if (Number.isFinite(assignedAt) && now - assignedAt > LONG_HELD_SEAT_DAYS * DAY_MS) longHeld += 1;
    const key = seat.departmentId ?? '';
    const existing = departments.get(key);
    if (existing === undefined) {
      departments.set(key, { departmentId: seat.departmentId, departmentName: seat.departmentName ?? '', count: 1 });
    } else {
      departments.set(key, { ...existing, count: existing.count + 1 });
    }
    if (seat.policyId !== null) byPolicy.set(seat.policyId, (byPolicy.get(seat.policyId) ?? 0) + 1);
  }
  return {
    totalActive: seats.length,
    manual,
    departmentAuto,
    departmentLogin,
    blacklistedActive,
    longHeld,
    byDepartment: [...departments.values()].sort((a, b) => b.count - a.count || a.departmentName.localeCompare(b.departmentName)),
    byPolicy,
  };
}

export interface ActiveSeatFilter {
  readonly method: SeatAllocationFilter;
  readonly departmentId: string | null;
  readonly keyword: string;
}

/** Filters the complete active-seat collection by allocation method, department and keyword. */
export function filterActiveSeats(
  seats: readonly IamEnterpriseSeat[],
  filter: ActiveSeatFilter,
): readonly IamEnterpriseSeat[] {
  const keyword = filter.keyword.trim().toLowerCase();
  return seats.filter((seat) => {
    if (filter.method !== 'all' && seat.allocationMethod !== filter.method) return false;
    if (filter.departmentId !== null && seat.departmentId !== filter.departmentId) return false;
    if (keyword.length === 0) return true;
    return [seat.displayName, seat.oneIdId ?? '', seat.userId, seat.departmentName ?? '']
      .some((value) => value.toLowerCase().includes(keyword));
  });
}

/**
 * Annotates an organization member against the complete active-seat and
 * blocklist user-id sets. Blocklist wins over an (anomalous) concurrent seat.
 */
export function memberSeatState(
  userId: string,
  activeSeatUserIds: ReadonlySet<string>,
  blacklistedUserIds: ReadonlySet<string>,
): MemberSeatState {
  if (blacklistedUserIds.has(userId)) return 'blacklisted';
  if (activeSeatUserIds.has(userId)) return 'assigned';
  return 'unassigned';
}
