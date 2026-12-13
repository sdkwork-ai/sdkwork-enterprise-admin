import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSeatAnalytics,
  daysUntilSeatExpiry,
  filterActiveSeats,
  memberSeatState,
  seatUtilizationPercent,
  summarizeSeatPool,
} from '../src/seatAnalytics.ts';

const now = Date.parse('2026-12-13T00:00:00Z');
const order = (overrides = {}) => ({
  id: 'o1', orderNo: 'EO-1', applicationId: 'app', enterpriseTenantId: 't', enterpriseOrganizationId: 'org',
  enterpriseName: 'Example', authorizationMode: 'seat', seatName: 'Pro', managementScope: 'tenant',
  seatCount: 10, activeSeatCount: 4, durationMonths: 12, orderStatus: 'active',
  expiresAt: '2027-12-13T00:00:00Z', cancellationReason: null, ...overrides,
});
const seat = (overrides = {}) => ({
  id: 's1', orderId: 'o1', applicationId: 'app', userId: 'u1', displayName: 'Alice', oneIdId: 'alice@x.io',
  organizationId: 'org', departmentId: 'dept-1', departmentName: 'Product', allocationMethod: 'manual',
  policyId: null, blacklisted: false, seatStatus: 'active', assignedBy: 'admin',
  assignedAt: '2026-12-01T00:00:00Z', releasedBy: null, releasedAt: null, ...overrides,
});

test('pool summary aggregates capacity, utilization, full and expiring orders', () => {
  const summary = summarizeSeatPool([
    order(),
    order({ id: 'o2', seatCount: 5, activeSeatCount: 5 }),
    order({ id: 'o3', seatCount: 20, activeSeatCount: 1, expiresAt: '2026-12-20T00:00:00Z' }),
    order({ id: 'o4', seatCount: 3, activeSeatCount: 0, orderStatus: 'terminated', expiresAt: '2026-12-01T00:00:00Z' }),
  ], now);
  // Pool capacity counts live (active, unexpired) orders only: the
  // terminated order's 3 seats and its historical assignments stay out.
  assert.deepEqual(summary, {
    orderCount: 4, capacity: 35, active: 10, available: 25, utilizationPercent: 29,
    fullOrderCount: 1, expiringOrderCount: 1, expiredOrderCount: 1,
  });
  assert.equal(seatUtilizationPercent(0, 0), 0);
  assert.equal(seatUtilizationPercent(50, 10), 100);
});

test('expiry days use ceiling semantics and reject invalid dates', () => {
  assert.equal(daysUntilSeatExpiry('2026-12-20T12:00:00Z', now), 8);
  assert.equal(daysUntilSeatExpiry('2026-12-13T00:00:00Z', now), 0);
  assert.equal(daysUntilSeatExpiry('2026-12-01T00:00:00Z', now), -12);
  assert.equal(daysUntilSeatExpiry(null, now), null);
  assert.equal(daysUntilSeatExpiry('not-a-date', now), null);
});

test('analytics count allocation methods, departments, policies and long-held seats', () => {
  const analytics = buildSeatAnalytics([
    seat(),
    seat({ id: 's2', userId: 'u2', allocationMethod: 'department_auto', policyId: 'p1', assignedAt: '2026-01-01T00:00:00Z' }),
    seat({ id: 's3', userId: 'u3', allocationMethod: 'department_login', policyId: 'p1', blacklisted: true, departmentId: 'dept-2', departmentName: 'Finance' }),
    seat({ id: 's4', userId: 'u4', assignedAt: null }),
  ], now);
  assert.equal(analytics.totalActive, 4);
  assert.equal(analytics.manual, 2);
  assert.equal(analytics.departmentAuto, 1);
  assert.equal(analytics.departmentLogin, 1);
  assert.equal(analytics.blacklistedActive, 1);
  assert.equal(analytics.longHeld, 1);
  assert.deepEqual(analytics.byDepartment, [
    { departmentId: 'dept-1', departmentName: 'Product', count: 3 },
    { departmentId: 'dept-2', departmentName: 'Finance', count: 1 },
  ]);
  assert.equal(analytics.byPolicy.get('p1'), 2);
});

test('active-seat filter combines method, department and keyword over the complete collection', () => {
  const seats = [
    seat(),
    seat({ id: 's2', userId: 'u2', displayName: 'Bob', allocationMethod: 'department_auto', departmentId: 'dept-2', departmentName: 'Finance' }),
  ];
  assert.equal(filterActiveSeats(seats, { method: 'manual', departmentId: null, keyword: '' }).length, 1);
  assert.equal(filterActiveSeats(seats, { method: 'all', departmentId: 'dept-2', keyword: '' })[0].userId, 'u2');
  assert.equal(filterActiveSeats(seats, { method: 'all', departmentId: null, keyword: 'bob' }).length, 1);
  assert.equal(filterActiveSeats(seats, { method: 'all', departmentId: null, keyword: '  ' }).length, 2);
});

test('member seat state prefers blocklist over an anomalous concurrent seat', () => {
  const seated = new Set(['u1']);
  const blocked = new Set(['u2']);
  assert.equal(memberSeatState('u1', seated, blocked), 'assigned');
  assert.equal(memberSeatState('u2', seated, blocked), 'blacklisted');
  assert.equal(memberSeatState('u2', new Set(['u2']), blocked), 'blacklisted');
  assert.equal(memberSeatState('u3', seated, blocked), 'unassigned');
});
