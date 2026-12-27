import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminSeatConsumptionService,
  EnterpriseAdminSeatConsumptionError,
  parseSeatConsumptionSummary,
} from '../src/services/seatConsumptionService.ts';

const summary = {
  seatId: 'seat-1',
  enterpriseOrderId: 'order-1',
  requestCount: '2',
  inputTokens: '1000',
  cacheReadTokens: '600',
  outputTokens: '28',
  totalTokens: '1628',
  points: '12.34',
  costs: [{ currency: 'USD', amount: '0.024600' }],
  firstRequestAt: '2026-11-30T01:00:00Z',
  lastRequestAt: '2026-11-30T02:00:00Z',
  resolvedSeatRequestCount: '1',
  unresolvedSeatRequestCount: '1',
};

test('seat summary calls the owning SDK with exact filters and preserves decimals', async () => {
  const calls = [];
  const service = createEnterpriseAdminSeatConsumptionService({ records: { summary: { retrieve: async (params) => {
    calls.push(params);
    return summary;
  } } } });
  assert.deepEqual(await service.fetchSeatSummary({ seatId: 'seat-1', enterpriseOrderId: 'order-1', user: 'ada@example.com' }), summary);
  assert.deepEqual(calls, [{ seatId: 'seat-1', enterpriseOrderId: 'order-1', user: 'ada@example.com' }]);
});

test('seat summary accepts the membership team seat assignment selector', async () => {
  const calls = [];
  const service = createEnterpriseAdminSeatConsumptionService({ records: { summary: { retrieve: async (params) => {
    calls.push(params);
    return { ...summary, seatId: 'assignment-9' };
  } } } });
  assert.deepEqual(await service.fetchSeatSummary({ membershipSeatAssignmentId: 'assignment-9' }), { ...summary, seatId: 'assignment-9' });
  assert.deepEqual(calls, [{ membershipSeatAssignmentId: 'assignment-9' }]);
});

test('seat summary rejects invalid identifiers before accessing the SDK', async () => {
  let called = false;
  const service = createEnterpriseAdminSeatConsumptionService({ records: { summary: { retrieve: async () => { called = true; return summary; } } } });
  await assert.rejects(service.fetchSeatSummary({ seatId: 'bad seat' }), (reason) => reason instanceof EnterpriseAdminSeatConsumptionError && reason.code === 'VALIDATION_FAILED');
  await assert.rejects(service.fetchSeatSummary({ seatId: '' }), EnterpriseAdminSeatConsumptionError);
  await assert.rejects(service.fetchSeatSummary({ membershipSeatAssignmentId: 'bad seat' }), EnterpriseAdminSeatConsumptionError);
  await assert.rejects(service.fetchSeatSummary({}), EnterpriseAdminSeatConsumptionError);
  assert.equal(called, false);
});

test('seat summary rejects inconsistent totals and malformed costs', () => {
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, totalTokens: '1' }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, resolvedSeatRequestCount: '2' }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, costs: [{ currency: 'USD', amount: 'NaN' }] }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, costs: [{ currency: 'USD', amount: '-0.01' }] }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, points: '-1' }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, points: '1.1234567' }), EnterpriseAdminSeatConsumptionError);
  assert.throws(() => parseSeatConsumptionSummary({ ...summary, requestCount: 2 }), EnterpriseAdminSeatConsumptionError);
});

test('seat summary maps SDK transport failures without exposing them as valid data', async () => {
  const service = createEnterpriseAdminSeatConsumptionService({ records: { summary: { retrieve: async () => { throw new Error('network'); } } } });
  await assert.rejects(service.fetchSeatSummary({ seatId: 'seat-1' }), (reason) => reason instanceof EnterpriseAdminSeatConsumptionError && reason.code === 'REQUEST_FAILED');
});

test('seat summary reports a malformed response identifier as invalid data, not as request validation', async () => {
  const service = createEnterpriseAdminSeatConsumptionService({ records: { summary: { retrieve: async () => ({ ...summary, seatId: 'bad seat' }) } } });
  await assert.rejects(
    service.fetchSeatSummary({ seatId: 'seat-1' }),
    (reason) => reason instanceof EnterpriseAdminSeatConsumptionError && reason.code === 'INVALID_RESPONSE',
  );
});
