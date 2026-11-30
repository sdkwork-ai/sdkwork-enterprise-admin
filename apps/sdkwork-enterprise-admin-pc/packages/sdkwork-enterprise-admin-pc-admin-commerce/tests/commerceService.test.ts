import { describe, expect, it, vi } from 'vitest';
import type { OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
  type EnterpriseAdminCommerceApis,
} from '../src/services/commerceService.ts';

const summary: OrderSummary = {
  orderId: 'order-1', orderSn: 'SO-1', status: 'paid', statusName: 'Paid', subject: 'Points',
  totalAmount: '1000', currencyCode: 'USD', quantity: '1', scene: 'recharge', createdAt: '2026-11-30T00:00:00Z', tags: [],
};
const detail: OrderDetail = { ...summary, items: [] };
const eventPage = { items: [] as OrderEvent[], pageInfo: { mode: 'offset' as const, totalItems: '0', page: 1, pageSize: 50 } };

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
});
