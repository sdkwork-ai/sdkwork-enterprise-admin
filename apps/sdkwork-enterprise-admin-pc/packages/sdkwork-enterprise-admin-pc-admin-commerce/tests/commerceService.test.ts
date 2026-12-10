import { describe, expect, it, vi } from 'vitest';
import type { OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
  type EnterpriseAdminCommerceApis,
  type OrderRefundRequest,
} from '../src/services/commerceService.ts';

const summary: OrderSummary = {
  orderId: 'order-1', orderSn: 'SO-1', status: 'paid', statusName: 'Paid', subject: 'Points',
  totalAmount: '1000', currencyCode: 'USD', quantity: '1', scene: 'recharge', createdAt: '2026-11-30T00:00:00Z', tags: [],
};
const detail: OrderDetail = { ...summary, items: [] };
const eventPage = { items: [] as OrderEvent[], pageInfo: { mode: 'offset' as const, totalItems: '0', page: 1, pageSize: 50 } };
const refundRequest: OrderRefundRequest & Record<string, unknown> = {
  accountValueRequestId: 'request-1', requestNo: 'RR-1', originalOrderId: 'order-1', ownerUserId: 'user-1',
  subject: 'refund_request', targetAsset: 'POINT', amount: '1200', currencyCode: 'POINT', status: 'requested',
  providerReferenceId: 'provider-refund-1', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
};

function page<T>(items: T[] = []) {
  return { items, pageInfo: { mode: 'offset' as const, totalItems: String(items.length), page: 1, pageSize: 20 } };
}

function apis(): EnterpriseAdminCommerceApis {
  return {
    orders: {
      list: vi.fn(async () => page([summary])),
      retrieve: vi.fn(async () => detail),
      events: { list: vi.fn(async () => eventPage) },
    },
    orderRefundRequests: {
      list: vi.fn(async () => page([refundRequest])),
      approve: vi.fn(async () => ({ accepted: true as const })),
      reject: vi.fn(async () => ({ accepted: true as const })),
      retry: vi.fn(async () => ({ accepted: true as const })),
    },
    attempts: { list: vi.fn(async () => page<PaymentAttempt>()) },
    refunds: { list: vi.fn(async () => page<Refund>()) },
  };
}

describe('commerce service', () => {
  it('uses exact server filters and preserves generated decimal strings', async () => {
    const client = apis();
    vi.mocked(client.attempts.list).mockResolvedValue({ items: [{ id: 'attempt-1', amount: '9007199254740993' }], pageInfo: { mode: 'offset', totalItems: '1', page: 2, pageSize: 20 } });
    const result = await createEnterpriseAdminCommerceService(client).listPaymentAttempts({ page: 2, pageSize: 20, q: 'order-1', status: 'succeeded', providerCode: 'stripe' });
    expect(client.attempts.list).toHaveBeenCalledWith({ page: 2, pageSize: 20, q: 'order-1', status: 'succeeded', providerCode: 'stripe' }, undefined);
    expect(result.items[0]?.amount).toBe('9007199254740993');
  });

  it('rejects invalid pagination before calling the SDK', async () => {
    const client = apis();
    await expect(createEnterpriseAdminCommerceService(client).listOrders({ page: 0, pageSize: 20 })).rejects.toBeInstanceOf(EnterpriseAdminCommerceError);
    expect(client.orders.list).not.toHaveBeenCalled();
  });

  it('preserves each valid order-side refund state and rejects unknown values', async () => {
    for (const refundStatus of ['refunding', 'refunded', 'refund_failed', 'reconciliation_required'] as const) {
      const client = apis();
      vi.mocked(client.orders.retrieve).mockResolvedValue({ ...detail, refundStatus });
      await expect(createEnterpriseAdminCommerceService(client).retrieveOrder('order-1')).resolves.toMatchObject({ refundStatus });
    }
    const client = apis();
    vi.mocked(client.orders.retrieve).mockResolvedValue({ ...detail, refundStatus: 'succeeded' } as unknown as OrderDetail);
    await expect(createEnterpriseAdminCommerceService(client).retrieveOrder('order-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('rejects malformed page metadata and maps transport failures', async () => {
    const client = apis();
    vi.mocked(client.refunds.list).mockResolvedValue({ items: [], pageInfo: { mode: 'offset', totalItems: '-1', page: 1, pageSize: 20 } });
    const service = createEnterpriseAdminCommerceService(client);
    await expect(service.listRefunds({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    vi.mocked(client.refunds.list).mockRejectedValue(new Error('network'));
    await expect(service.listRefunds({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'REQUEST_FAILED' });
  });

  it('lists order refund requests with declared filters and preserves asset quantities and unknown states', async () => {
    const client = apis();
    const unknown: OrderRefundRequest & Record<string, unknown> = { ...refundRequest, accountValueRequestId: 'request-2', status: 'future_state', amount: '9007199254740993' };
    vi.mocked(client.orderRefundRequests.list).mockResolvedValue({ items: [unknown], pageInfo: { mode: 'offset', totalItems: '1', page: 2, pageSize: 20 } });
    const result = await createEnterpriseAdminCommerceService(client).listOrderRefundRequests({ page: 2, pageSize: 20, q: 'ignored', status: 'future_state' });
    expect(client.orderRefundRequests.list).toHaveBeenCalledWith({ page: 2, pageSize: 20, status: 'future_state' }, undefined);
    expect(result.items[0]).toMatchObject({ amount: '9007199254740993', targetAsset: 'POINT', status: 'future_state' });
  });

  it('rejects malformed refund request identity but accepts omitted optional fields', async () => {
    const client = apis();
    vi.mocked(client.orderRefundRequests.list).mockResolvedValue({ items: [{ requestNo: 'RR-1', status: 'requested' }], pageInfo: { mode: 'offset', totalItems: '1', page: 1, pageSize: 20 } });
    await expect(createEnterpriseAdminCommerceService(client).listOrderRefundRequests({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    vi.mocked(client.orderRefundRequests.list).mockResolvedValue(page([{ accountValueRequestId: 'request-1', requestNo: 'RR-1', ownerUserId: 'user-1', targetAsset: 'POINT', amount: '0', status: 'requested' }]));
    await expect(createEnterpriseAdminCommerceService(client).listOrderRefundRequests({ page: 1, pageSize: 20 })).resolves.toMatchObject({ total: 1 });
  });

  it('routes approve/reject/retry with trimmed review fields and the required idempotency key', async () => {
    const client = apis();
    const service = createEnterpriseAdminCommerceService(client);
    await service.reviewOrderRefundRequest(' request-1 ', 'approve', { idempotencyKey: ' idem-1 ', reviewComment: '  checked  ' });
    expect(client.orderRefundRequests.approve).toHaveBeenCalledWith('request-1', { idempotencyKey: 'idem-1' }, { reviewComment: 'checked' });
    await service.reviewOrderRefundRequest('request-1', 'reject', { idempotencyKey: 'idem-2', reasonCode: ' customer_request ', reviewComment: '  not eligible  ' });
    expect(client.orderRefundRequests.reject).toHaveBeenCalledWith('request-1', { idempotencyKey: 'idem-2' }, { reasonCode: 'customer_request', reviewComment: 'not eligible' });
    await service.reviewOrderRefundRequest('request-1', 'retry', { idempotencyKey: 'idem-3' });
    expect(client.orderRefundRequests.retry).toHaveBeenCalledWith('request-1', { idempotencyKey: 'idem-3' }, {});
  });

  it('requires rejection evidence and validates review input before dispatch', async () => {
    const client = apis();
    const service = createEnterpriseAdminCommerceService(client);
    await expect(service.reviewOrderRefundRequest('request-1', 'reject', { idempotencyKey: 'idem-1', reviewComment: '   ' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(client.orderRefundRequests.reject).not.toHaveBeenCalled();
    await expect(service.reviewOrderRefundRequest('request-1', 'approve', { idempotencyKey: '' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(service.reviewOrderRefundRequest('request-1', 'approve', { idempotencyKey: 'idem-1', reviewComment: 'x'.repeat(1001) })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(client.orderRefundRequests.approve).not.toHaveBeenCalled();
  });

  it('maps review transport failures without swallowing them', async () => {
    const client = apis();
    vi.mocked(client.orderRefundRequests.retry).mockRejectedValue(new Error('network'));
    await expect(createEnterpriseAdminCommerceService(client).reviewOrderRefundRequest('request-1', 'retry', { idempotencyKey: 'idem-1' })).rejects.toMatchObject({ code: 'REQUEST_FAILED' });
  });
});
