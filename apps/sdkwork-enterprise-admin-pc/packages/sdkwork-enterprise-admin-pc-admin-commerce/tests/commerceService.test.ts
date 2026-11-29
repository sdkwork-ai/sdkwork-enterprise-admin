import { describe, expect, it, vi } from 'vitest';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
  type EnterpriseAdminCommerceApis,
} from '../src/services/commerceService.ts';

function apis(): EnterpriseAdminCommerceApis {
  return {
    orders: {
      list: vi.fn(async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '0', page: 1, pageSize: 20 } })),
      retrieve: vi.fn(async () => ({ orderId: 'order-1', items: [] })),
      events: { list: vi.fn(async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '0', page: 1, pageSize: 50 } })) },
    },
    attempts: { list: vi.fn(async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '0', page: 1, pageSize: 20 } })) },
    refunds: { list: vi.fn(async () => ({ items: [], pageInfo: { mode: 'offset', totalItems: '0', page: 1, pageSize: 20 } })) },
  } as unknown as EnterpriseAdminCommerceApis;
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

  it('rejects malformed page metadata and maps transport failures', async () => {
    const client = apis();
    vi.mocked(client.refunds.list).mockResolvedValue({ items: [], pageInfo: { mode: 'offset', totalItems: '-1', page: 1, pageSize: 20 } });
    const service = createEnterpriseAdminCommerceService(client);
    await expect(service.listRefunds({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    vi.mocked(client.refunds.list).mockRejectedValue(new Error('network'));
    await expect(service.listRefunds({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'REQUEST_FAILED' });
  });
});
