import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
} from '../src/services/commerceService.ts';

function page() {
  return { items: [], pageInfo: { mode: 'offset', totalItems: '0', page: 1, pageSize: 20 } };
}
const order = { orderId: 'order-1', orderSn: 'SO-1', status: 'paid', statusName: 'Paid', subject: 'Points', totalAmount: '1000', currencyCode: 'USD', quantity: '1', scene: 'recharge', createdAt: '2026-11-30T00:00:00Z', tags: [], items: [] };

function orderApis(retrieve) {
  return {
    orders: {
      list: async () => page(),
      retrieve,
      events: { list: async () => page() },
    },
    attempts: { list: async () => page() },
    refunds: { list: async () => page() },
  };
}

test('commerce accepts an offset page that omits the optional page and pageSize fields', async () => {
  const apis = orderApis(async (id) => ({ ...order, orderId: id }));
  apis.orders.list = async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '3' } });
  const service = createEnterpriseAdminCommerceService(apis);
  const result = await service.listOrders({ page: 3, pageSize: 50 });
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 50);
  assert.equal(result.total, 3);
});

test('commerce uses Order string pagination and Payment numeric pagination', async () => {
  const calls = [];
  const service = createEnterpriseAdminCommerceService({
    orders: {
      list: async (params) => { calls.push(['orders', params]); return page(); },
      retrieve: async (id) => ({ ...order, orderId: id }),
      events: { list: async (id, params) => { calls.push(['events', id, params]); return page(); } },
    },
    attempts: { list: async (params) => { calls.push(['attempts', params]); return page(); } },
    refunds: { list: async (params) => { calls.push(['refunds', params]); return page(); } },
  });
  await service.listOrders({ page: 2, pageSize: 20, q: 'SO-1' });
  await service.listOrderEvents('order-1', { page: 1, pageSize: 50 });
  await service.listPaymentAttempts({ page: 2, pageSize: 20, status: 'succeeded' });
  await service.listRefunds({ page: 2, pageSize: 20, status: 'processing' });
  assert.deepEqual(calls, [
    ['orders', { page: '2', pageSize: '20', q: 'SO-1' }],
    ['events', 'order-1', { page: '1', pageSize: '50' }],
    ['attempts', { page: 2, pageSize: 20, status: 'succeeded' }],
    ['refunds', { page: 2, pageSize: 20, status: 'processing' }],
  ]);
});

test('commerce rejects invalid filters and unsupported statuses before SDK access', async () => {
  let called = false;
  const service = createEnterpriseAdminCommerceService({
    orders: {
      list: async () => { called = true; return page(); },
      retrieve: async () => order,
      events: { list: async () => page() },
    },
    attempts: { list: async () => page() },
    refunds: { list: async () => page() },
  });
  await assert.rejects(service.listOrders({ page: 1, pageSize: 20, q: ' padded' }), (reason) => reason instanceof EnterpriseAdminCommerceError && reason.code === 'VALIDATION_FAILED');
  await assert.rejects(service.listPaymentAttempts({ page: 1, pageSize: 20, status: 'paid' }), EnterpriseAdminCommerceError);
  await assert.rejects(service.listRefunds({ page: 1, pageSize: 20, status: 'succeeded', orderId: '' }), EnterpriseAdminCommerceError);
  assert.equal(called, false);
});

test('commerce preserves valid order-side refund states and rejects unknown values', async () => {
  for (const refundStatus of ['refunding', 'refunded', 'refund_failed', 'reconciliation_required']) {
    const service = createEnterpriseAdminCommerceService(orderApis(async (id) => ({ ...order, orderId: id, refundStatus })));
    assert.equal((await service.retrieveOrder('order-1')).refundStatus, refundStatus);
  }
  const invalid = createEnterpriseAdminCommerceService(orderApis(async () => ({ ...order, refundStatus: 'succeeded' })));
  await assert.rejects(invalid.retrieveOrder('order-1'), (reason) => reason instanceof EnterpriseAdminCommerceError && reason.code === 'INVALID_RESPONSE');
});

test('commerce rejects malformed SDK metadata and maps transport errors', async () => {
  const malformed = createEnterpriseAdminCommerceService({
    orders: {
      list: async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '9007199254740992', page: 1, pageSize: 20 } }),
      retrieve: async () => order, events: { list: async () => page() },
    },
    attempts: { list: async () => page() }, refunds: { list: async () => page() },
  });
  await assert.rejects(malformed.listOrders({ page: 1, pageSize: 20 }), (reason) => reason instanceof EnterpriseAdminCommerceError && reason.code === 'INVALID_RESPONSE');
  const malformedOrder = createEnterpriseAdminCommerceService({
    orders: {
      list: async () => ({ ...page(), items: [{ ...order, totalAmount: 1.5 }] }),
      retrieve: async () => order, events: { list: async () => page() },
    },
    attempts: { list: async () => page() }, refunds: { list: async () => page() },
  });
  await assert.rejects(malformedOrder.listOrders({ page: 1, pageSize: 20 }), (reason) => reason instanceof EnterpriseAdminCommerceError && reason.code === 'INVALID_RESPONSE');
  const offline = createEnterpriseAdminCommerceService({
    orders: {
      list: async () => { throw new Error('offline'); },
      retrieve: async () => order, events: { list: async () => page() },
    },
    attempts: { list: async () => page() }, refunds: { list: async () => page() },
  });
  await assert.rejects(offline.listOrders({ page: 1, pageSize: 20 }), (reason) => reason instanceof EnterpriseAdminCommerceError && reason.code === 'REQUEST_FAILED');
});
