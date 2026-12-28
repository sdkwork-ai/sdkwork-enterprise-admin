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

function seatOverview(overrides = {}) {
  return {
    organizationId: 'org-1',
    hasSubscription: true,
    managementScope: 'all_organization',
    inScopeSeatsUsed: 2,
    organizationSeatsAvailable: 3,
    hasOrganizationPolicy: false,
    canManagePolicies: true,
    canExport: true,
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
      teamSeatOverview: {
        retrieve: async () => {
          calls.push(['retrieveSeatOverview']);
          return options.seatOverview ?? seatOverview();
        },
      },
      teamSeatAudit: {
        list: async (params) => {
          calls.push(['listSeatAudit', params]);
          return {
            items: options.audit ?? [{
              id: 'audit-1',
              action: 'seat.assign',
              outcome: 'success',
              reason: null,
              userId: 'user-1',
              actorUserId: 'admin-1',
              actorType: 'user',
              actorRole: 'admin',
              actorScope: 'all_organization',
              batchId: null,
              detail: {},
              createdAt: '2026-12-17T00:00:00Z',
              subscriptionId: 'sub-1',
            }],
            pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1', hasMore: false },
          };
        },
      },
      teamSeatPolicies: {
        list: async (params) => {
          calls.push(['listSeatPolicies', params]);
          return {
            items: options.policies ?? [{
              policyId: 'policy-1',
              departmentId: 'dept-1',
              allocationType: 'auto',
              state: 'active',
              createdByUserId: 'user-1',
              createdAt: '2026-12-01T00:00:00Z',
              updatedAt: '2026-12-01T00:00:00Z',
              allocatedCount: 2,
              unmetCount: 1,
            }],
            pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1', hasMore: false },
          };
        },
        create: async (body) => {
          calls.push(['createSeatPolicy', body]);
          return {
            policyId: 'policy-2',
            departmentId: body.departmentId,
            allocationType: body.allocationType,
            state: 'active',
            createdByUserId: 'user-1',
            createdAt: '2026-12-17T00:00:00Z',
            updatedAt: '2026-12-17T00:00:00Z',
            allocatedCount: 0,
            unmetCount: 0,
          };
        },
        update: async (policyId, body) => {
          calls.push(['updateSeatPolicyAllocation', policyId, body]);
          return {
            policyId,
            departmentId: 'dept-1',
            allocationType: body.allocationType,
            state: 'active',
            createdByUserId: 'user-1',
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-17T00:00:00Z',
            allocatedCount: 2,
            unmetCount: 0,
          };
        },
        delete: async (policyId, params) => {
          calls.push(['deleteSeatPolicy', policyId, params]);
        },
      },
      teamSeatPolicyDisposition: {
        delete: async (policyId, params) => {
          calls.push(['deleteSeatPolicy', policyId, params]);
          return options.policyDeleteResult ?? {
            policyId,
            releasedCount: 1,
            retainedCount: 0,
            convertedToDirectCount: 0,
            seatsUsed: 2,
            seatsPurchased: 5,
          };
        },
      },
      teamSeatUnmetCandidates: {
        list: async (params) => {
          calls.push(['listUnmetSeatCandidates', params]);
          return {
            items: options.unmet ?? [{
              policyId: 'policy-1',
              departmentId: 'dept-1',
              allocationType: 'auto',
              userId: 'user-3',
              memberDepartmentId: 'dept-2',
              reason: 'capacity_exhausted',
            }],
            pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1', hasMore: false },
          };
        },
      },
      teamSeatBlacklist: {
        list: async (params) => {
          calls.push(['listSeatBlacklist', params]);
          return {
            items: options.blacklist ?? [{
              userId: 'user-4',
              reason: 'policy violation',
              state: 'active',
              addedByUserId: 'user-1',
              addedAt: '2026-12-10T00:00:00Z',
            }],
            pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1', hasMore: false },
          };
        },
        create: async (body) => {
          calls.push(['addSeatBlacklist', body]);
          return { userId: body.userId, reason: body.reason ?? null, state: 'active', addedByUserId: 'user-1', addedAt: '2026-12-17T00:00:00Z' };
        },
        delete: async (userId) => {
          calls.push(['removeSeatBlacklist', userId]);
        },
      },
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
        login: async (body) => {
          calls.push(['triggerSeatLogin', body]);
          return { userId: body.userId, seatNo: 4, assignedAt: '2026-12-17T00:00:00Z' };
        },
        export: async (body) => {
          calls.push(['exportSeats', body]);
          return { fileName: 'team-seats.csv', csv: 'name,user\nAlice,user-1\nBob,user-2\n', rowCount: 2, truncated: false };
        },
        retrieve: async (userId) => {
          calls.push(['getSeatDetail', userId]);
          return options.detail ?? {
            userId,
            firstSource: 'dept_login',
            supportingSources: ['direct', 'dept_login'],
            supportingCount: 2,
            primarySource: 'direct',
            state: 'active',
            currentAssignment: {
              userId,
              seatNo: 1,
              assignedAt: '2026-12-01T00:00:00Z',
              state: 'active',
              firstSource: 'dept_login',
              supportingSources: ['direct', 'dept_login'],
              supportingCount: 2,
              primarySource: 'direct',
              memberName: 'Alice',
              memberEmail: 'a***@example.com',
            },
            assignments: [{
              assignmentId: 'assignment-1',
              seatNo: 1,
              state: 'active',
              firstSource: 'dept_login',
              assignedAt: '2026-12-01T00:00:00Z',
              assignedByUserId: 'admin-1',
              revokedAt: null,
              revokedReason: null,
            }],
            sourceClaims: [{
              claimId: 'claim-1',
              assignmentId: 'assignment-1',
              sourceType: 'direct',
              policyId: null,
              departmentId: null,
              state: 'active',
              createdAt: '2026-12-01T00:00:00Z',
              closedAt: null,
              closeReason: null,
            }],
            changeLog: [{
              id: 'change-1',
              action: 'seat.assign',
              outcome: 'success',
              reason: null,
              userId,
              actorUserId: 'admin-1',
              actorType: 'user',
              actorRole: 'admin',
              actorScope: 'all_organization',
              batchId: null,
              detail: {},
              createdAt: '2026-12-17T00:00:00Z',
            }],
          };
        },
        bulkRelease: async (body) => {
          calls.push(['bulkReleaseSeats', body]);
          return options.bulkRelease ?? {
            batchId: 'batch-1',
            items: [
              { userId: 'user-1', status: 'success', reason: null },
              { userId: 'user-2', status: 'skipped', reason: 'seat_auto_assigned' },
              { userId: 'user-3', status: 'failed', reason: 'seat_management_forbidden' },
            ],
            successCount: 1,
            skippedCount: 1,
            failedCount: 1,
            seatsUsed: 3,
            seatsPurchased: 5,
          };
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
      seatShrink: async (input) => {
        calls.push(['seatShrink', input]);
        return options.shrinkResult ?? {
          status: 'refund_obligation_pending',
          subscriptionId: input.subscriptionId,
          previousSeats: '5',
          occupiedSeats: '2',
          floorSeats: '2',
          targetSeats: input.targetSeats,
          subscriptionVersionAfter: '8',
          membershipShrinkId: 'shrink-1',
          membershipReceipt: {
            subscriptionId: input.subscriptionId,
            previousSeats: '5',
            occupiedSeats: '2',
            floorSeats: '2',
            targetSeats: input.targetSeats,
            version: '8',
            acceptedAt: '2026-12-18T00:00:00Z',
            replayed: false,
            noOp: false,
            creditCapPostingId: null,
            shrinkId: 'shrink-1',
            handlingRef: null,
            futurePeriods: [],
          },
          refundQuote: null,
          refundObligationId: 'obligation-1',
          refundStatus: 'pending_psp',
          replayed: false,
          noOp: false,
          refundObligationIds: ['obligation-1'],
        };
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
  const updated = await service.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: true });
  assert.equal(updated.seatPolicy, 'strict');
  assert.deepEqual(apis.calls.map(([name]) => name), [
    'assignSeat', 'revokeSeat', 'reconcileSeats', 'allocateSeats', 'updateSeatPolicy',
  ]);
  assert.deepEqual(apis.calls[0][1], { userId: 'user-2' });
  assert.deepEqual(apis.calls[1][1], 'user-2');
  assert.deepEqual(apis.calls[4][1], { seatPolicy: 'strict', autoAssignSeat: true });
  await assert.rejects(
    () => service.updateSeatPolicy({ seatPolicy: 'flex_overflow', autoAssignSeat: true }),
    /strict seat policy/u,
  );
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

test('keeps only the OEM team catalog and drops WorkBuddy packages and groups', async () => {
  const oemPackage = {
    id: '611',
    packageGroupId: '601',
    name: '团队基础版 - 按月按席位',
    planId: 'plan-team-starter',
    planName: '团队基础版',
    planRank: '11',
    price: '99',
    recurrenceCycle: 'month',
    durationDays: '30',
    seatMin: '3',
    seatMax: '200',
    seatPointsAmount: '5000',
    recommended: false,
    sortWeight: '11',
  };
  const workbuddyPackage = {
    id: '911',
    packageGroupId: '901',
    name: 'WorkBuddy Enterprise Flagship - monthly',
    planId: 'plan-workbuddy-enterprise-flagship',
    planName: 'WorkBuddy Enterprise Flagship',
    planRank: '21',
    price: '198',
    recurrenceCycle: 'month',
    durationDays: '30',
    seatMin: '1',
    seatMax: '10000',
    seatPointsAmount: '0',
    recommended: false,
    sortWeight: '21',
  };
  const apis = createApis({
    packages: [oemPackage, workbuddyPackage],
    packageGroups: [
      {
        id: '601',
        name: '连续包月',
        description: '9.9折',
        billingCycle: 'month',
        durationDays: '30',
        packages: [oemPackage, workbuddyPackage],
      },
      {
        id: '901',
        name: 'WorkBuddy Enterprise monthly',
        description: 'Recurring monthly, per seat',
        billingCycle: 'month',
        durationDays: '30',
        packages: [workbuddyPackage],
      },
    ],
  });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);

  const packages = await service.listTeamPackages();
  assert.deepEqual(packages.map((pkg) => pkg.id), ['611']);

  const groups = await service.listTeamPackageGroups();
  assert.deepEqual(groups.map((group) => group.id), ['601']);
  assert.deepEqual(groups[0].packages.map((pkg) => pkg.id), ['611']);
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

test('renew and upgrade keep the current seat count and reject unsupported actions', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  await service.startCheckout({ action: 'renew', packageId: '1002', seats: 7 });
  assert.deepEqual(apis.calls[0], ['createCheckout', {
    action: 'renew',
    packageId: 1002,
    quantity: 7,
    paymentMethod: 'WECHAT',
    paymentProduct: 'mobile_cashier_h5',
  }]);
  await service.startCheckout({ action: 'upgrade', packageId: '1002', seats: 7 });
  assert.equal(apis.calls[1][1].action, 'upgrade');
  assert.equal(apis.calls[1][1].quantity, 7);
  await assert.rejects(
    () => service.startCheckout({ action: 'recharge', packageId: '1002', seats: 1 }),
    /Unsupported team subscription checkout action/u,
  );
});

test('a normal no-subscription answer keeps the empty subscription shape', async () => {
  const apis = createApis({ overview: overview({ hasSubscription: false, seatsPurchased: 0, seatsUsed: 0, seatsAvailable: 0 }) });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.getSubscription();
  assert.equal(result.hasSubscription, false);
  assert.equal(result.seatsPurchased, 0);
});

test('reads the scoped seat overview without fetching the full subscription', async () => {
  const apis = createApis({
    seatOverview: seatOverview({
      managementScope: 'departments',
      inScopeSeatsUsed: 1,
      organizationSeatsAvailable: 2,
      hasOrganizationPolicy: true,
      canManagePolicies: false,
      canExport: false,
    }),
  });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.getSeatOverview();
  assert.equal(result.managementScope, 'departments');
  assert.equal(result.inScopeSeatsUsed, 1);
  assert.equal(result.organizationSeatsAvailable, 2);
  assert.equal(result.canManagePolicies, false);
  assert.deepEqual(apis.calls, [['retrieveSeatOverview']]);
});

test('lists seats with their state and source attribution unchanged', async () => {
  const apis = createApis({
    seats: [{
      userId: 'user-1',
      seatNo: 1,
      assignedAt: '2026-12-01T00:00:00Z',
      state: 'suspended',
      supportingSources: ['direct', 'dept_login'],
      supportingCount: 2,
      primarySource: 'direct',
    }],
  });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const page = await service.listSeats(1, 20);
  assert.equal(page.items[0].state, 'suspended');
  assert.deepEqual(page.items[0].supportingSources, ['direct', 'dept_login']);
  assert.equal(page.items[0].supportingCount, 2);
  assert.equal(page.items[0].primarySource, 'direct');
});

test('creates, updates and deletes department policies with explicit delete disposition', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const created = await service.createSeatPolicy(' dept-1 ', 'login');
  assert.equal(created.allocationType, 'login');
  const updated = await service.updateSeatPolicyAllocation('policy-2', 'auto');
  assert.equal(updated.allocationType, 'auto');
  await service.deleteSeatPolicy('policy-2', 'release');
  await service.deleteSeatPolicy('policy-2', 'keep');
  assert.deepEqual(apis.calls, [
    ['createSeatPolicy', { departmentId: 'dept-1', allocationType: 'login' }],
    ['updateSeatPolicyAllocation', 'policy-2', { allocationType: 'auto' }],
    ['deleteSeatPolicy', 'policy-2', { keepAssigned: false }],
    ['deleteSeatPolicy', 'policy-2', { keepAssigned: true }],
  ]);
  await assert.rejects(() => service.createSeatPolicy('  ', 'auto'), /department/u);
  await assert.rejects(() => service.createSeatPolicy('dept-1', 'manual'), /automatic or login/u);
  await assert.rejects(() => service.deleteSeatPolicy('policy-2', 'maybe'), /release or keep/u);
});

test('pages department policies, unmet candidates and the blacklist', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const policies = await service.listSeatPolicies(2, 50);
  assert.equal(policies.total, 1);
  assert.equal(policies.items[0].policyId, 'policy-1');
  const unmet = await service.listUnmetSeatCandidates('policy-1', 1, 100);
  assert.equal(unmet.items[0].reason, 'capacity_exhausted');
  const blacklist = await service.listSeatBlacklist(1, 100);
  assert.equal(blacklist.items[0].userId, 'user-4');
  await service.listSeatBlacklist(1, 100, { userIds: [' user-4 ', 'user-4'] });
  assert.deepEqual(apis.calls, [
    ['listSeatPolicies', { page: 2, pageSize: 50 }],
    ['listUnmetSeatCandidates', { policyId: 'policy-1', page: 1, pageSize: 100 }],
    ['listSeatBlacklist', { page: 1, pageSize: 100 }],
    ['listSeatBlacklist', { page: 1, pageSize: 100, userIds: ['user-4'] }],
  ]);
});

test('adds, removes and validates blacklist entries', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const added = await service.addSeatBlacklist(' user-4 ', ' abuse ');
  assert.equal(added.userId, 'user-4');
  await service.removeSeatBlacklist('user-4');
  assert.deepEqual(apis.calls, [
    ['addSeatBlacklist', { userId: 'user-4', reason: 'abuse' }],
    ['removeSeatBlacklist', 'user-4'],
  ]);
  await assert.rejects(() => service.addSeatBlacklist('  ', ''), /member id/u);
  await assert.rejects(() => service.removeSeatBlacklist('  '), /member id/u);
});

test('exports the server CSV and validates its filter without fabricating rows', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.exportSeats({ q: ' ali ', state: 'suspended' });
  assert.equal(result.rowCount, 2);
  assert.equal(result.truncated, false);
  assert.match(result.csv, /Alice/u);
  await service.exportSeats({ q: '', state: null });
  assert.deepEqual(apis.calls, [
    ['exportSeats', { q: 'ali', state: 'suspended' }],
    ['exportSeats', {}],
  ]);
  await assert.rejects(() => service.exportSeats({ state: 'revoked' }), /state filter/u);
});

test('triggers the explicit login allocation and validates its member id', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const assignment = await service.triggerSeatLogin(' user-7 ');
  assert.equal(assignment.userId, 'user-7');
  assert.deepEqual(apis.calls, [['triggerSeatLogin', { userId: 'user-7' }]]);
  await assert.rejects(() => service.triggerSeatLogin('  '), /member id/u);
});

test('reads a 403 permission failure from the generated SDK error shape', async () => {
  const { isTeamSeatPermissionError, readTeamSeatErrorReason } = await import('../src/services/teamSubscriptionService.ts');
  const error = Object.assign(new Error('forbidden'), {
    code: 'FORBIDDEN',
    httpStatus: 403,
    problem: { status: 403, reason: 'seat_management_forbidden' },
  });
  assert.equal(isTeamSeatPermissionError(error), true);
  assert.equal(readTeamSeatErrorReason(error), 'seat_management_forbidden');
  assert.equal(isTeamSeatPermissionError(new Error('network')), false);
});

test('passes the server-side seat q/source/state/userIds filters and page through teamSeats.list', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const page = await service.listSeats({
    page: 3,
    pageSize: 50,
    q: '  ali  ',
    source: 'dept_login',
    state: 'suspended',
    userIds: [' user-1 ', 'user-1', 'user-2'],
  });
  assert.equal(page.total, 1);
  assert.equal(page.page, 3);
  assert.equal(page.hasMore, false);
  assert.deepEqual(apis.calls[0], ['listSeats', {
    page: 3,
    pageSize: 50,
    q: 'ali',
    source: 'dept_login',
    state: 'suspended',
    userIds: ['user-1', 'user-2'],
  }]);
  await service.listSeats({ page: 1, pageSize: 20, q: '', source: null, state: null, userIds: [] });
  assert.deepEqual(apis.calls[1], ['listSeats', { page: 1, pageSize: 20 }]);
  await assert.rejects(() => service.listSeats({ page: 1, source: 'api' }), /source filter/u);
  await assert.rejects(() => service.listSeats({ page: 1, state: 'revoked' }), /state filter/u);
  await assert.rejects(
    () => service.listSeats({ page: 1, userIds: Array.from({ length: 201 }, (_, index) => `user-${index}`) }),
    /at most 200/u,
  );
});

test('uses the server hasMore/total pageInfo instead of a local page cap', async () => {
  const apis = createApis();
  const original = apis.memberships.teamSeats.list;
  apis.memberships.teamSeats.list = async (params) => {
    apis.calls.push(['listSeats', params]);
    return {
      items: [{ userId: 'user-1', seatNo: 1, assignedAt: '2026-12-01T00:00:00Z' }],
      pageInfo: { mode: 'offset', page: params.page, pageSize: params.pageSize, totalItems: '1234', hasMore: true },
    };
  };
  assert.ok(original);
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const page = await service.listSeats({ page: 21, pageSize: 50 });
  assert.equal(page.total, 1234);
  assert.equal(page.page, 21);
  assert.equal(page.pageSize, 50);
  assert.equal(page.hasMore, true);
});

test('reads seat detail/history, audit pages and maps the disposition delete result', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const detail = await service.getSeatDetail(' user-1 ');
  assert.equal(detail.firstSource, 'dept_login');
  assert.equal(detail.currentAssignment.memberEmail, 'a***@example.com');
  assert.deepEqual(detail.supportingSources, ['direct', 'dept_login']);
  assert.equal(detail.assignments[0].assignedByUserId, 'admin-1');
  assert.equal(detail.sourceClaims[0].sourceType, 'direct');
  assert.equal(detail.changeLog[0].outcome, 'success');

  const audit = await service.listSeatAudit(2, 20);
  assert.equal(audit.total, 1);
  assert.equal(audit.page, 2);
  assert.equal(audit.items[0].action, 'seat.assign');
  assert.equal(audit.items[0].subscriptionId, 'sub-1');

  const deleted = await service.deleteSeatPolicy('policy-2', 'release');
  assert.deepEqual(deleted, {
    policyId: 'policy-2',
    releasedCount: 1,
    retainedCount: 0,
    convertedToDirectCount: 0,
    seatsUsed: 2,
    seatsPurchased: 5,
  });
  assert.deepEqual(apis.calls, [
    ['getSeatDetail', 'user-1'],
    ['listSeatAudit', { page: 2, pageSize: 20 }],
    ['deleteSeatPolicy', 'policy-2', { keepAssigned: false }],
  ]);
  await assert.rejects(() => service.getSeatDetail('  '), /member id/u);
});

test('bulk releases selected users with one stable idempotency key and unique user ids', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.bulkReleaseSeats({
    userIds: ['user-1', 'user-1', ' user-2 ', 'user-3'],
    idempotencyKey: ' ea-bulk-1 ',
  });
  assert.deepEqual(apis.calls[0], ['bulkReleaseSeats', {
    userIds: ['user-1', 'user-2', 'user-3'],
    idempotencyKey: 'ea-bulk-1',
  }]);
  assert.equal(result.successCount, 1);
  assert.equal(result.skippedCount, 1);
  assert.equal(result.failedCount, 1);
  assert.deepEqual(result.items.map((item) => item.status), ['success', 'skipped', 'failed']);
  assert.equal(result.items[1].reason, 'seat_auto_assigned');
  assert.equal(result.batchId, 'batch-1');
  assert.equal('requestId' in result, false);
  await assert.rejects(
    () => service.bulkReleaseSeats({ userIds: ['  '], idempotencyKey: 'req-1' }),
    /at least one seat/u,
  );
  await assert.rejects(
    () => service.bulkReleaseSeats({ userIds: ['user-1'], idempotencyKey: '   ' }),
    /idempotency key/u,
  );
});

test('rejects a bulk release above 200 items or a key above 256 characters', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  await assert.rejects(
    () => service.bulkReleaseSeats({
      userIds: Array.from({ length: 201 }, (_, index) => `user-${String(index)}`),
      idempotencyKey: 'req-1',
    }),
    /at most 200 seats/u,
  );
  await assert.rejects(
    () => service.bulkReleaseSeats({ userIds: ['user-1'], idempotencyKey: 'k'.repeat(257) }),
    /at most 256 characters/u,
  );
  assert.equal(apis.calls.length, 0);
});

test('reads the optional subscription version without inventing one', async () => {
  const withVersion = createApis({
    overview: overview({ subscriptionVersion: '7' }),
    seatOverview: seatOverview({ subscriptionVersion: '7' }),
  });
  const service = createEnterpriseAdminTeamSubscriptionService(withVersion);
  assert.equal((await service.getSubscription()).subscriptionVersion, '7');
  assert.equal((await service.getSeatOverview()).subscriptionVersion, '7');
  const withoutVersion = createEnterpriseAdminTeamSubscriptionService(createApis());
  assert.equal((await withoutVersion.getSubscription()).subscriptionVersion, undefined);
  assert.equal((await withoutVersion.getSeatOverview()).subscriptionVersion, undefined);
  const { readSubscriptionVersion } = await import('../src/services/teamSubscriptionService.ts');
  assert.equal(readSubscriptionVersion({ subscriptionVersion: '12' }), '12');
  assert.equal(readSubscriptionVersion({ subscriptionVersion: 12 }), '12');
  assert.equal(readSubscriptionVersion({ subscriptionVersion: '  ' }), undefined);
  assert.equal(readSubscriptionVersion({}), undefined);
  assert.equal(readSubscriptionVersion(null), undefined);
});

test('shrinks only through the order gateway with exact int64 strings and an idempotency key', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const result = await service.shrinkSeats({
    subscriptionId: ' sub-1 ',
    expectedVersion: '7',
    targetSeats: '3',
    idempotencyKey: ' ea-shrink-1 ',
  });
  assert.equal(result.status, 'refund_obligation_pending');
  assert.deepEqual(apis.calls, [['seatShrink', {
    subscriptionId: 'sub-1',
    expectedVersion: '7',
    targetSeats: '3',
    idempotencyKey: 'ea-shrink-1',
  }]]);
  await assert.rejects(
    () => service.shrinkSeats({ subscriptionId: 'sub-1', expectedVersion: 'v7', targetSeats: '3', idempotencyKey: 'k' }),
    /subscription version/u,
  );
  await assert.rejects(
    () => service.shrinkSeats({ subscriptionId: 'sub-1', expectedVersion: '7', targetSeats: '0', idempotencyKey: 'k' }),
    /at least 1/u,
  );
  await assert.rejects(
    () => service.shrinkSeats({ subscriptionId: 'sub-1', expectedVersion: '7', targetSeats: '3', idempotencyKey: ' ' }),
    /idempotency key/u,
  );
});

test('exports with the optional source filter and rejects an invalid source', async () => {
  const apis = createApis();
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  await service.exportSeats({ q: 'ali', source: 'dept_auto' });
  assert.deepEqual(apis.calls[0], ['exportSeats', { q: 'ali', source: 'dept_auto' }]);
  await assert.rejects(() => service.exportSeats({ source: 'api' }), /source filter/u);
});

test('passes through the overview subscription status, expiry and service availability read state', async () => {
  const gate = {
    subscriptionStatus: 'active',
    subscriptionExpiresAt: '2099-01-01T00:00:00Z',
    serviceAvailability: 'byok',
    serviceUnavailableReason: null,
  };
  const apis = createApis({
    overview: overview(gate),
    seatOverview: seatOverview(gate),
  });
  const service = createEnterpriseAdminTeamSubscriptionService(apis);
  const subscription = await service.getSubscription();
  const scopedOverview = await service.getSeatOverview();
  for (const value of [subscription, scopedOverview]) {
    assert.equal(value.subscriptionStatus, 'active');
    assert.equal(value.subscriptionExpiresAt, '2099-01-01T00:00:00Z');
    assert.equal(value.serviceAvailability, 'byok');
    assert.equal(value.serviceUnavailableReason, null);
  }
  const blockedOverview = createApis({
    seatOverview: seatOverview({
      serviceAvailability: 'unavailable',
      serviceUnavailableReason: 'no_usable_token_bank_credits',
    }),
  });
  const blocked = await createEnterpriseAdminTeamSubscriptionService(blockedOverview).getSeatOverview();
  assert.equal(blocked.serviceAvailability, 'unavailable');
  assert.equal(blocked.serviceUnavailableReason, 'no_usable_token_bank_credits');
});
