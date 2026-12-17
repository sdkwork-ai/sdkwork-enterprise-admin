import assert from 'node:assert/strict';
import test from 'node:test';
import { createEnterpriseAdminTeamSubscriptionService } from '../src/services/teamSubscriptionService.ts';

function overview(overrides = {}) {
  return {
    organizationId: 'org-1',
    hasSubscription: true,
    planName: 'Team',
    status: 'active',
    seatsPurchased: 5,
    seatsUsed: 2,
    seatsAvailable: 3,
    seatPolicy: 'strict',
    autoAssignSeat: false,
    ...overrides,
  };
}

function createApis(options = {}) {
  const calls = [];
  const current = options.overview ?? overview();
  return {
    calls,
    current,
    memberships: {
      teamSubscription: {
        retrieve: async () => {
          calls.push(['retrieveSubscription']);
          return current;
        },
        bind: async () => current,
      },
      teamSeats: {
        list: async (params) => {
          calls.push(['listSeats', params]);
          return {
            items: options.seats ?? [{ userId: 'user-1', seatNo: 1, assignedAt: '2026-12-01T00:00:00Z' }],
            pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1', hasMore: false },
          };
        },
        create: async (body) => {
          calls.push(['assignSeat', body]);
          return { userId: body.userId, seatNo: 3, assignedAt: '2026-12-17T00:00:00Z' };
        },
        delete: async (userId) => {
          calls.push(['revokeSeat', userId]);
        },
        reconcile: async () => {
          calls.push(['reconcileSeats']);
          return { revokedCount: 1, seatsUsed: 1, seatsPurchased: 5 };
        },
        allocate: async () => {
          calls.push(['allocateSeats']);
          return { items: [{ userId: 'user-2', seatNo: 2, assignedAt: '2026-12-17T00:00:00Z' }] };
        },
        policy: {
          update: async (body) => {
            calls.push(['updateSeatPolicy', body]);
            return { ...current, ...body };
          },
        },
      },
      packages: {
        list: async (params) => {
          calls.push(['listPackages', params]);
          return {
            items: options.packages ?? [
              {
                id: '1002',
                packageGroupId: 'group-year',
                name: 'Team Annual',
                planId: 'team',
                planName: 'Team',
                planRank: '2',
                price: '99',
                recurrenceCycle: 'year',
                durationDays: '365',
                seatMin: '2',
                seatMax: '100',
                seatPointsAmount: '5000',
                recommended: true,
                sortWeight: '2',
              },
              {
                id: '1001',
                packageGroupId: 'group-month',
                name: 'Team Monthly',
                planId: 'team',
                planName: 'Team',
                planRank: '2',
                price: '12',
                recurrenceCycle: 'month',
                durationDays: '30',
                seatMin: '1',
                seatMax: '100',
                seatPointsAmount: '500',
                recommended: false,
                sortWeight: '1',
              },
            ],
            pageInfo: { mode: 'offset', hasMore: false },
          };
        },
      },
      packageGroups: {
        list: async (params) => {
          calls.push(['listPackageGroups', params]);
          return {
            items: options.packageGroups ?? [
              {
                id: 'group-year',
                name: '连续包年',
                description: '9.7折',
                billingCycle: 'year',
                durationDays: '365',
                packages: [
                  {
                    id: '1002',
                    packageGroupId: 'group-year',
                    name: 'Team Annual',
                    planId: 'team',
                    planName: 'Team',
                    planRank: '2',
                    price: '99',
                    recurrenceCycle: 'year',
                    durationDays: '365',
                    seatMin: '2',
                    seatMax: '100',
                    seatPointsAmount: '5000',
                    recommended: true,
                    sortWeight: '2',
                  },
                ],
              },
            ],
            pageInfo: { mode: 'offset', hasMore: false },
          };
        },
      },
    },
    checkout: {
      createCheckout: async (input) => {
        calls.push(['createCheckout', input]);
        return { status: 'pending', orderId: 'order-1', qrCode: 'weixin://pay/1', amountCny: 198, expiresAt: '2026-12-17T01:00:00Z' };
      },
      getCheckoutStatus: async (orderId) => {
        calls.push(['getCheckoutStatus', orderId]);
        return { status: 'completed', orderId };
      },
    },
  };
}

test('reads the organization subscription overview and its seats', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.getSubscription();
  assert.equal(result.seatsPurchased, 5);
  assert.equal(result.hasSubscription, true);
  const seats = await service.listSeats(1, 20);
  assert.equal(seats.total, 1);
  assert.equal(seats.items[0].userId, 'user-1');
  assert.equal(seats.page, 1);
  assert.equal(seats.pageSize, 20);
  assert.deepEqual(apis.calls[0], ['retrieveSubscription']);
  assert.deepEqual(apis.calls[1], ['listSeats', { page: 1, pageSize: 20 }]);
});

test('assigns, releases, reconciles, allocates and updates the seat policy', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const assigned = await service.assignSeat(' user-2 ');
  assert.equal(assigned.userId, 'user-2');
  await service.revokeSeat('user-2');
  const reconciled = await service.reconcileSeats();
  assert.equal(reconciled.revokedCount, 1);
  const allocated = await service.allocateSeats();
  assert.equal(allocated.length, 1);
  const updated = await service.updateSeatPolicy({ seatPolicy: 'flex_overflow', autoAssignSeat: true });
  assert.equal(updated.seatPolicy, 'flex_overflow');
  assert.deepEqual(apis.calls.map(([name]) => name), [
    'assignSeat', 'revokeSeat', 'reconcileSeats', 'allocateSeats', 'updateSeatPolicy',
  ]);
  assert.deepEqual(apis.calls[0][1], { userId: 'user-2' });
  assert.deepEqual(apis.calls[1][1], 'user-2');
  assert.deepEqual(apis.calls[4][1], { seatPolicy: 'flex_overflow', autoAssignSeat: true });
});

test('lists only active team token packages and sorts them by rank and weight', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const packages = await service.listTeamPackages();
  assert.deepEqual(packages.map((pkg) => pkg.id), ['1001', '1002']);
  assert.equal(packages[1].recommended, true);
  assert.equal(packages[1].recurrenceCycle, 'year');
  assert.deepEqual(apis.calls[0], ['listPackages', {
    audience: 'team',
    category: 'token',
    page: 1,
    pageSize: 200,
  }]);
});

test('lists the team package groups with their billing cycle and packages', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const groups = await service.listTeamPackageGroups();
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'group-year');
  assert.equal(groups[0].billingCycle, 'year');
  assert.equal(groups[0].packages[0].packageGroupId, 'group-year');
  assert.ok(apis.calls.some(([name]) => name === 'listPackageGroups'));
  const call = apis.calls.find(([name]) => name === 'listPackageGroups');
  assert.deepEqual(call[1], {
    audience: 'team',
    category: 'token',
    page: 1,
    pageSize: 200,
  });
});

test('starts a team checkout with the seat quantity and reads the payment status', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const payment = await service.startCheckout({ action: 'purchase', packageId: '1002', seats: 4 });
  assert.equal(payment.status, 'pending');
  assert.equal(payment.orderId, 'order-1');
  assert.equal(payment.qrCode, 'weixin://pay/1');
  assert.deepEqual(apis.calls[0], ['createCheckout', {
    action: 'purchase',
    packageId: 1002,
    quantity: 4,
    paymentMethod: 'WECHAT',
    paymentProduct: 'mobile_cashier_h5',
  }]);
  const done = await service.getCheckoutStatus('order-1');
  assert.equal(done.status, 'completed');
  assert.deepEqual(apis.calls[1], ['getCheckoutStatus', 'order-1']);
});

test('add_seats sends the seat delta and rejects invalid checkout input', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  await service.startCheckout({ action: 'add_seats', packageId: '1002', seats: 3 });
  assert.equal(apis.calls[0][1].action, 'add_seats');
  assert.equal(apis.calls[0][1].quantity, 3);
  await assert.rejects(() => service.startCheckout({ action: 'purchase', packageId: 'abc', seats: 1 }), /catalog package/u);
  await assert.rejects(() => service.startCheckout({ action: 'purchase', packageId: '1002', seats: 0 }), /whole number/u);
  await assert.rejects(() => service.assignSeat('  '), /member id/u);
  await assert.rejects(() => service.getCheckoutStatus(''), /order id/u);
});

test('a normal no-subscription answer keeps the empty subscription shape', async () => {
  const apis = createApis({ overview: overview({ hasSubscription: false, seatsPurchased: 0, seatsUsed: 0, seatsAvailable: 0 }) });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.getSubscription();
  assert.equal(result.hasSubscription, false);
  assert.equal(result.seatsPurchased, 0);
});
