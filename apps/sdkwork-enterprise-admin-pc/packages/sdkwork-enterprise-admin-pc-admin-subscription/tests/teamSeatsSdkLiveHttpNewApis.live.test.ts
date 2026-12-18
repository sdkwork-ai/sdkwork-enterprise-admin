import { describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createClient } from '@sdkwork/membership-app-sdk';
import { createClient as createOrderClient } from '@sdkwork/order-app-sdk';
import { createEnterpriseAdminTeamCheckout } from '../src/checkout.ts';
import {
  createEnterpriseAdminTeamSubscriptionService,
  type EnterpriseAdminTeamSubscriptionApis,
  type EnterpriseAdminTeamSubscriptionService,
} from '../src/services/teamSubscriptionService.ts';

/**
 * Live HTTP proof for the newer team-seat operations through the generated
 * membership app SDK and this package's team-seat service.
 *
 * It only runs when the disposable PostgreSQL HTTP E2E runner in
 * sdkwork-membership starts the real app router on a local listener and
 * supplies the URL/tokens/policy ids. The regular suite skips without network.
 */

const liveUrl = process.env.SDKWORK_MEMBERSHIP_LIVE_URL;
const describeLive = liveUrl ? describe : describe.skip;

type LiveActor = 'RESTRICTED' | 'FULL';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required for the membership live HTTP SDK test.`);
  }
  return value;
}

function serviceFor(actor: LiveActor): EnterpriseAdminTeamSubscriptionService {
  const client = createClient({
    baseUrl: requiredEnv('SDKWORK_MEMBERSHIP_LIVE_URL'),
    authToken: requiredEnv(`SDKWORK_MEMBERSHIP_LIVE_${actor}_AUTH_TOKEN`),
    accessToken: requiredEnv(`SDKWORK_MEMBERSHIP_LIVE_${actor}_ACCESS_TOKEN`),
    timeout: 20_000,
  });
  const apis: EnterpriseAdminTeamSubscriptionApis = {
    memberships: client.memberships,
    checkout: {
      createCheckout: async () => {
        throw new Error('checkout is not part of the team-seat HTTP E2E');
      },
      getCheckoutStatus: async () => {
        throw new Error('checkout is not part of the team-seat HTTP E2E');
      },
      seatShrink: async () => {
        throw new Error('seat shrink is not part of the team-seat HTTP E2E');
      },
    },
  };
  return createEnterpriseAdminTeamSubscriptionService(apis);
}

describeLive('new team-seat HTTP APIs through the generated SDK', () => {
  it('reads filtered/scoped seats, detail/history, overview state and full-organization audit', async () => {
    const restricted = serviceFor('RESTRICTED');
    const full = serviceFor('FULL');

    const overview = await restricted.getSeatOverview();
    expect(overview.serviceAvailability).toBe('available');
    expect(overview.serviceUnavailableReason).toBeNull();
    expect(overview.subscriptionStatus).toBe('active');
    expect(overview.subscriptionExpiresAt).toContain('2099-01-01');
    expect(overview.subscriptionVersion).toMatch(/^\d+$/u);
    expect(overview.subscriptionVersion).not.toBe('0');
    expect(overview.managementScope).toBe('departments');
    expect(overview.inScopeSeatsUsed).toBe(4);
    expect(overview.seatsUsed).toBe(5);
    expect(overview.seatsPurchased).toBe(8);

    const firstActivePage = await restricted.listSeats({ page: 1, pageSize: 2, state: 'active' });
    expect(firstActivePage.total).toBe(3);
    expect(firstActivePage.items).toHaveLength(2);
    expect(firstActivePage.hasMore).toBe(true);
    const secondActivePage = await restricted.listSeats({ page: 2, pageSize: 2, state: 'active' });
    expect(secondActivePage.total).toBe(3);
    expect(secondActivePage.items).toHaveLength(1);
    expect(secondActivePage.hasMore).toBe(false);
    const activeIds = [...firstActivePage.items, ...secondActivePage.items]
      .map((item) => item.userId)
      .sort();
    expect(activeIds).toEqual(['2', '6', '7']);

    const suspended = await restricted.listSeats({ page: 1, pageSize: 20, state: 'suspended' });
    expect(suspended.total).toBe(1);
    expect(suspended.items.map((item) => item.userId)).toEqual(['4']);

    const auto = await restricted.listSeats({ page: 1, pageSize: 20, source: 'dept_auto' });
    expect(auto.total).toBe(1);
    expect(auto.items[0]).toMatchObject({
      userId: '6',
      firstSource: 'dept_auto',
      supportingSources: ['dept_auto'],
      supportingCount: 1,
      primarySource: 'dept_auto',
    });

    const login = await restricted.listSeats({ page: 1, pageSize: 20, source: 'dept_login' });
    expect(login.total).toBe(1);
    expect(login.items[0]).toMatchObject({
      userId: '7',
      firstSource: 'dept_login',
      supportingSources: ['dept_login'],
      supportingCount: 1,
      primarySource: 'dept_login',
    });

    const direct = await restricted.listSeats({ page: 1, pageSize: 20, source: 'direct' });
    expect(direct.items.map((item) => item.userId).sort()).toEqual(['2', '4']);

    const search = await restricted.listSeats({ page: 1, pageSize: 20, q: 'Member 2' });
    expect(search.total).toBe(1);
    expect(search.items[0]).toMatchObject({
      userId: '2',
      firstSource: 'direct',
      memberName: 'Member 2',
      memberUsername: 'member2',
      memberOneId: 'one-2',
      memberEmail: 'u***@example.com',
      memberPhone: '138****0002',
    });

    const hidden = await restricted.listSeats({ page: 1, pageSize: 20, q: 'Member 5' });
    expect(hidden.total).toBe(0);
    const visibleToFull = await full.listSeats({ page: 1, pageSize: 20, q: 'Member 5' });
    expect(visibleToFull.items.map((item) => item.userId)).toEqual(['5']);

    const detail = await restricted.getSeatDetail('7');
    expect(detail.userId).toBe('7');
    expect(detail.state).toBe('active');
    expect(detail.firstSource).toBe('dept_login');
    expect(detail.supportingSources).toEqual(['dept_login']);
    expect(detail.supportingCount).toBe(1);
    expect(detail.primarySource).toBe('dept_login');
    expect(detail.currentAssignment?.memberOneId).toBe('one-7');
    expect(detail.assignments.length).toBeGreaterThan(0);
    expect(detail.sourceClaims.length).toBeGreaterThan(0);
    expect(detail.changeLog.length).toBeGreaterThan(0);

    await expect(restricted.getSeatDetail('5')).rejects.toMatchObject({
      httpStatus: 404,
      code: 'NOT_FOUND',
      problem: { reason: 'seat_assignment_not_found' },
    });

    const audit = await full.listSeatAudit(1, 2);
    expect(audit.total).toBeGreaterThanOrEqual(5);
    expect(audit.items).toHaveLength(2);
    expect(audit.hasMore).toBe(true);
    expect(audit.items[0]?.subscriptionId).toBe('sub-http-e2e-flows');
    expect(audit.items[0]?.action.startsWith('seat_')).toBe(true);

    await expect(restricted.listSeatAudit(1, 2)).rejects.toMatchObject({
      httpStatus: 403,
      code: 'FORBIDDEN',
      problem: { reason: 'seat_audit_full_scope_required' },
    });
  });

  it('bulk releases with per-item outcomes and replay, then returns policy disposition counts', async () => {
    const restricted = serviceFor('RESTRICTED');
    const full = serviceFor('FULL');

    const bulkInput = { userIds: ['2', '6', '11', '5'], idempotencyKey: 'sdk-live-bulk-1' };
    const bulk = await restricted.bulkReleaseSeats(bulkInput);
    expect(bulk.batchId.length).toBeGreaterThan(0);
    expect('requestId' in bulk).toBe(false);
    expect(bulk.items).toEqual([
      { userId: '2', status: 'success', reason: null },
      { userId: '6', status: 'skipped', reason: 'auto_assigned' },
      { userId: '11', status: 'skipped', reason: 'not_assigned' },
      { userId: '5', status: 'failed', reason: 'not_in_scope' },
    ]);
    expect(bulk.successCount).toBe(1);
    expect(bulk.skippedCount).toBe(2);
    expect(bulk.failedCount).toBe(1);
    expect(bulk.seatsUsed).toBe(4);
    expect(bulk.seatsPurchased).toBe(8);

    const replay = await restricted.bulkReleaseSeats(bulkInput);
    expect(replay).toEqual(bulk);

    const afterBulk = await restricted.listSeats({ page: 1, pageSize: 20 });
    expect(afterBulk.total).toBe(3);
    expect(afterBulk.items.some((item) => item.userId === '2')).toBe(false);

    const releasedDetail = await restricted.getSeatDetail('2');
    expect(releasedDetail.firstSource).toBe('direct');
    expect(releasedDetail.state).toBeNull();
    expect(releasedDetail.assignments.some((entry) => entry.state === 'revoked')).toBe(true);

    const autoPolicyId = requiredEnv('SDKWORK_MEMBERSHIP_LIVE_AUTO_POLICY_ID');
    const loginPolicyId = requiredEnv('SDKWORK_MEMBERSHIP_LIVE_LOGIN_POLICY_ID');

    const releasedPolicy = await full.deleteSeatPolicy(autoPolicyId, 'release');
    expect(releasedPolicy).toMatchObject({
      policyId: autoPolicyId,
      releasedCount: 1,
      retainedCount: 0,
      convertedToDirectCount: 0,
      seatsUsed: 3,
      seatsPurchased: 8,
    });

    const keptPolicy = await full.deleteSeatPolicy(loginPolicyId, 'keep');
    expect(keptPolicy).toMatchObject({
      policyId: loginPolicyId,
      releasedCount: 0,
      retainedCount: 1,
      convertedToDirectCount: 1,
      seatsUsed: 3,
      seatsPurchased: 8,
    });

    const keptSeat = await restricted.getSeatDetail('7');
    expect(keptSeat.firstSource).toBe('dept_login');
    expect(keptSeat.supportingSources).toEqual(['direct']);
    expect(keptSeat.supportingCount).toBe(1);
    expect(keptSeat.primarySource).toBe('direct');

    const afterPolicies = await full.listSeatAudit(1, 100);
    expect(
      afterPolicies.items.some(
        (entry) =>
          entry.action === 'seat_bulk_release' &&
          entry.outcome === 'skipped' &&
          entry.detail.reason === 'auto_assigned' &&
          entry.batchId === bulk.batchId,
      ),
    ).toBe(true);
    expect(afterPolicies.items.some((entry) => entry.action === 'seat_policy_delete')).toBe(true);
  });

  it('sends the generated order SDK seat-shrink request shape to a live stub order server', async () => {
    type RecordedRequest = {
      method: string | undefined;
      url: string | undefined;
      headers: Record<string, string | string[] | undefined>;
      body: string;
    };
    const recorded: RecordedRequest[] = [];
    const server = createServer((request: IncomingMessage, response: ServerResponse) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        recorded.push({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
        response.statusCode = 200;
        response.setHeader('content-type', 'application/json');
        response.end(
          JSON.stringify({
            code: 0,
            traceId: 'stub-order-trace',
            data: {
              item: {
                status: 'no_refund',
                subscriptionId: 'sub-shrink-stub',
                previousSeats: '8',
                occupiedSeats: '3',
                floorSeats: '1',
                targetSeats: '5',
                subscriptionVersionAfter: '9',
                membershipShrinkId: 'shrink-stub-1',
                membershipReceipt: null,
                refundQuote: null,
                refundObligationId: null,
                refundStatus: null,
                replayed: false,
                noOp: false,
                refundObligationIds: [],
              },
            },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        throw new Error('expected a local IPv4 listener address');
      }
      const orderClient = createOrderClient({
        baseUrl: `http://127.0.0.1:${address.port}`,
        authToken: 'stub-auth-token',
        accessToken: 'stub-access-token',
        timeout: 5_000,
      });
      const checkout = createEnterpriseAdminTeamCheckout(orderClient, () => ({
        authToken: 'stub-auth-token',
        accessToken: 'stub-access-token',
      }));
      const result = await checkout.seatShrink({
        subscriptionId: 'sub-shrink-stub',
        expectedVersion: '7',
        targetSeats: '5',
        idempotencyKey: 'shrink-stub-key-1',
      });

      expect(result.subscriptionId).toBe('sub-shrink-stub');
      expect(result.status).toBe('no_refund');
      expect(recorded).toHaveLength(1);
      const request = recorded[0];
      if (request === undefined) {
        throw new Error('the stub order server did not receive a request');
      }
      expect(request.method).toBe('POST');
      expect(request.url).toBe('/app/v3/api/memberships/orders/seat_shrink');
      expect(request.headers['idempotency-key']).toBe('shrink-stub-key-1');
      expect(request.headers.authorization).toContain('stub-auth-token');
      expect(request.headers['access-token']).not.toBeUndefined();
      expect(JSON.parse(request.body)).toEqual({
        subscriptionId: 'sub-shrink-stub',
        expectedVersion: '7',
        targetSeats: '5',
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    }
  });
});
