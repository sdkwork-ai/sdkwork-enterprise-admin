import { describe, expect, it } from 'vitest';
import { createClient } from '@sdkwork/membership-app-sdk';
import {
  createEnterpriseAdminTeamSubscriptionService,
  type EnterpriseAdminTeamSubscriptionApis,
  type EnterpriseAdminTeamSubscriptionService,
} from '../src/services/teamSubscriptionService.ts';

/**
 * Live HTTP proof for the generated membership app SDK and this package's
 * team-seat service. It only runs when a membership app router is explicitly
 * provided by the disposable PostgreSQL HTTP E2E run; the regular suite skips
 * it without touching the network.
 *
 * The Rust runner in sdkwork-membership starts the real app router on a local
 * listener and supplies these environment values. The test builds the real
 * generated client (no fake SDK, no raw fetch, no hand-built auth headers).
 */

const liveUrl = process.env.SDKWORK_MEMBERSHIP_LIVE_URL;
const describeLive = liveUrl ? describe : describe.skip;

type LiveActor = 'RESTRICTED' | 'EXPORT' | 'BASIC';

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

const forbidden = {
  httpStatus: 403,
  code: 'FORBIDDEN',
  problem: { reason: 'seat_management_forbidden' },
};

describeLive('membership app HTTP API with the generated SDK', () => {
  it('lets a department-scoped read+manage role read only in-scope seats and mutate an in-scope member', async () => {
    const service = serviceFor('RESTRICTED');
    const inScopeUser = requiredEnv('SDKWORK_MEMBERSHIP_LIVE_IN_SCOPE_USER');

    const overview = await service.getSeatOverview();
    expect(overview.organizationId).toBe('999999901');
    expect(overview.hasSubscription).toBe(true);
    expect(overview.managementScope).toBe('departments');
    expect(overview.inScopeSeatsUsed).toBe(2);
    expect(overview.organizationSeatsAvailable).toBe(2);
    expect(overview.hasOrganizationPolicy).toBe(true);
    expect(overview.canManagePolicies).toBe(false);
    expect(overview.canExport).toBe(false);

    const firstPage = await service.listSeats(1, 1);
    expect(firstPage.total).toBe(2);
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.page).toBe(1);
    expect(firstPage.pageSize).toBe(1);
    expect(['2', '4']).toContain(firstPage.items[0]?.userId);
    const secondPage = await service.listSeats(2, 1);
    expect(secondPage.total).toBe(2);
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.page).toBe(2);
    const both = [...firstPage.items, ...secondPage.items].map((item) => item.userId);
    expect([...both].sort()).toEqual(['2', '4']);

    await expect(service.getSubscription()).rejects.toMatchObject(forbidden);
    await expect(service.listSeatPolicies(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.listUnmetSeatCandidates(null, 1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: true })).rejects.toMatchObject(forbidden);
    await expect(service.reconcileSeats()).rejects.toMatchObject(forbidden);
    await expect(service.allocateSeats()).rejects.toMatchObject(forbidden);
    await expect(service.exportSeats()).rejects.toMatchObject(forbidden);

    const assigned = await service.assignSeat(inScopeUser);
    expect(assigned.userId).toBe(inScopeUser);
    const afterAssign = await service.listSeats(1, 20);
    expect(afterAssign.total).toBe(3);
    expect(afterAssign.items.some((item) => item.userId === inScopeUser)).toBe(true);

    await service.revokeSeat(inScopeUser);
    const afterRelease = await service.listSeats(1, 20);
    expect(afterRelease.total).toBe(2);
    expect(afterRelease.items.some((item) => item.userId === inScopeUser)).toBe(false);
  });

  it('lets the export-only role fetch scoped server CSV but denies overview, list and write', async () => {
    const service = serviceFor('EXPORT');

    const exported = await service.exportSeats();
    expect(exported.fileName).toBe('team-seats.csv');
    expect(exported.rowCount).toBe(2);
    expect(exported.truncated).toBe(false);
    expect(exported.csv.startsWith('姓名,部门,OneID ID,获取席位方式,分配席位名称,分配时间,当前有效来源\n')).toBe(true);
    expect(exported.csv).toContain('Member 2');
    expect(exported.csv).toContain('Member 4');
    expect(exported.csv).toContain('one-2');
    expect(exported.csv).toContain('one-4');
    expect(exported.csv).toContain('"Sales"');
    expect(exported.csv).not.toContain('Member 5');
    expect(exported.csv).not.toContain('Member 3');
    expect(exported.csv).not.toContain('Support');

    await expect(service.getSeatOverview()).rejects.toMatchObject(forbidden);
    await expect(service.listSeats(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.listSeatPolicies(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.listSeatBlacklist(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.assignSeat('7')).rejects.toMatchObject(forbidden);
    await expect(service.revokeSeat('2')).rejects.toMatchObject(forbidden);
    await expect(service.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: true })).rejects.toMatchObject(forbidden);
    await expect(service.reconcileSeats()).rejects.toMatchObject(forbidden);
  });

  it('denies every seat operation for ordinary membership read and IAM application-order permissions', async () => {
    const service = serviceFor('BASIC');

    await expect(service.getSeatOverview()).rejects.toMatchObject(forbidden);
    await expect(service.listSeats(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.getSubscription()).rejects.toMatchObject(forbidden);
    await expect(service.exportSeats()).rejects.toMatchObject(forbidden);
    await expect(service.assignSeat('7')).rejects.toMatchObject(forbidden);
    await expect(service.revokeSeat('2')).rejects.toMatchObject(forbidden);
    await expect(service.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: true })).rejects.toMatchObject(forbidden);
    await expect(service.reconcileSeats()).rejects.toMatchObject(forbidden);
    await expect(service.allocateSeats()).rejects.toMatchObject(forbidden);
    await expect(service.triggerSeatLogin('7')).rejects.toMatchObject(forbidden);
    await expect(service.listSeatPolicies(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.createSeatPolicy('dept-sales', 'login')).rejects.toMatchObject(forbidden);
    await expect(service.listUnmetSeatCandidates(null, 1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.listSeatBlacklist(1, 20)).rejects.toMatchObject(forbidden);
    await expect(service.addSeatBlacklist('7', 'denied')).rejects.toMatchObject(forbidden);
  });
});
