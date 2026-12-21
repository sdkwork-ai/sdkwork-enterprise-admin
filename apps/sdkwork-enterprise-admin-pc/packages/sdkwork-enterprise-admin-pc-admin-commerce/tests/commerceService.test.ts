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

function fullPage<T>(items: T[] = []) {
  return {
    items,
    pageInfo: {
      mode: 'offset' as const, totalItems: String(items.length), totalPages: 1,
      hasMore: false, page: 1, pageSize: 20,
    },
  };
}

// Legacy deployments serialized int64 fields as JSON numbers instead of the
// generated contract's decimal strings.
function legacyPage<T>(items: T[] = []) {
  return { items, pageInfo: { mode: 'offset' as const, totalItems: items.length, page: 1, pageSize: 20 } };
}

// The promotion generated PageInfo serializes page metadata as decimal strings.
function promoPage<T>(items: T[] = []) {
  return {
    items,
    pageInfo: {
      mode: 'offset' as const, totalItems: String(items.length), totalPages: '1',
      hasMore: false, page: '1', pageSize: '20',
    },
  };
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

  it('reports memberships/promotions unavailable when their ports are not composed', async () => {
    const service = createEnterpriseAdminCommerceService(apis());
    expect(service.membershipsAvailable).toBe(false);
    expect(service.promotionsAvailable).toBe(false);
    await expect(service.listTeamSubscriptions({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'REQUEST_FAILED' });
    await expect(service.listPromotionCampaigns({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: 'REQUEST_FAILED' });
  });

  it('lists tenant-scoped team subscriptions without sending organization identity', async () => {
    const subscription = {
      subscriptionId: 'sub-1', organizationId: 'org-1', planId: 'plan-1', planName: 'Team',
      status: 'active' as const, startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z',
      seatsPurchased: '10', seatsUsed: '3', seatsAvailable: '7', seatPolicy: 'strict' as const,
      autoAssignSeat: true, ownerUserId: 'user-1', organizationBindingStatus: 'bound' as const, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const teamSubscriptionsList = vi.fn(async () => fullPage([subscription]));
    const client: EnterpriseAdminCommerceApis = {
      ...apis(),
      memberships: {
        teamSubscriptions: { list: teamSubscriptionsList },
        plans: { list: vi.fn(async () => fullPage([])) },
      },
    };
    const result = await createEnterpriseAdminCommerceService(client).listTeamSubscriptions({ page: 1, pageSize: 20, status: 'active' });
    expect(teamSubscriptionsList).toHaveBeenCalledWith({ page: 1, pageSize: 20, status: 'active' }, undefined);
    expect(result.items[0]?.seatsAvailable).toBe('7');
  });

  it('always narrows membership plan reads to the team audience', async () => {
    const plan = {
      id: 'plan-1', code: 'team-pro', name: 'Team Pro', rank: '1', benefits: [], qualifications: [],
      giftQuota: '0', status: 'active' as const, category: 'token' as const, audience: 'team' as const,
      description: null, packageCount: '2', billingCycles: ['month'],
    };
    const plansList = vi.fn(async () => fullPage([plan]));
    const client: EnterpriseAdminCommerceApis = {
      ...apis(),
      memberships: {
        teamSubscriptions: { list: vi.fn(async () => fullPage([])) },
        plans: { list: plansList },
      },
    };
    const result = await createEnterpriseAdminCommerceService(client).listMembershipPlans({ page: 1, pageSize: 20 });
    expect(plansList).toHaveBeenCalledWith({ page: 1, pageSize: 20, audience: 'team' }, undefined);
    expect(result.items[0]?.code).toBe('team-pro');
  });

  it('normalizes legacy numeric int64 order fields before validation', async () => {
    const client = apis();
    const legacySummary = {
      ...summary, quantity: 3, totalAmount: 1000, paidAmount: 900, discountAmount: 100,
    };
    vi.mocked(client.orders.list).mockResolvedValue(
      legacyPage([legacySummary]) as unknown as Awaited<ReturnType<typeof client.orders.list>>,
    );
    const service = createEnterpriseAdminCommerceService(client);
    const result = await service.listOrders({ page: 1, pageSize: 20 });
    expect(result).toMatchObject({ total: 1 });
    expect(result.items[0]).toMatchObject({
      quantity: '3', totalAmount: '1000', paidAmount: '900', discountAmount: '100',
    });

    const legacyItem = {
      id: 'item-1', productName: 'Points', quantity: 2, unitPrice: 1000, totalAmount: 2000,
    };
    vi.mocked(client.orders.retrieve).mockResolvedValue({
      ...legacySummary, items: [legacyItem],
    } as unknown as OrderDetail);
    const retrieved = await service.retrieveOrder('order-1');
    expect(retrieved.quantity).toBe('3');
    expect(retrieved.items[0]).toMatchObject({ quantity: '2', unitPrice: '1000', totalAmount: '2000' });
  });

  it('normalizes legacy membership plan aliases and numeric seat/plan counters', async () => {
    const legacySubscription = {
      subscriptionId: 'sub-1', organizationId: 'org-1', planId: 'plan-1', planName: 'Team',
      status: 'active', startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z',
      seatsPurchased: 3, seatsUsed: 0, seatsAvailable: 3, seatPolicy: 'strict',
      autoAssignSeat: true, ownerUserId: 'user-1', organizationBindingStatus: 'bound',
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const legacyPlan = {
      id: 'plan-1', code: 'team-pro', name: 'Team Pro', rank: 1, benefits: [], qualifications: [],
      giftQuotaPoints: 0, status: 'active', category: 'token', audience: 'team', description: null,
      packageCount: 2, billingCycles: ['month'],
    };
    const client = {
      ...apis(),
      memberships: {
        teamSubscriptions: { list: vi.fn(async () => legacyPage([legacySubscription])) },
        plans: { list: vi.fn(async () => legacyPage([legacyPlan])) },
      },
    } as unknown as EnterpriseAdminCommerceApis;
    const service = createEnterpriseAdminCommerceService(client);
    const subscriptions = await service.listTeamSubscriptions({ page: 1, pageSize: 20 });
    expect(subscriptions.items[0]).toMatchObject({ seatsPurchased: '3', seatsUsed: '0', seatsAvailable: '3' });
    const plans = await service.listMembershipPlans({ page: 1, pageSize: 20 });
    expect(plans.items[0]).toMatchObject({ rank: '1', giftQuota: '0', giftQuotaPoints: '0', packageCount: '2' });
  });

  it('normalizes legacy numeric promotion versions', async () => {
    const legacyCampaign = {
      id: 'campaign-1', campaignNo: 'C-1', campaignCode: null, displayName: 'Spring', description: null,
      channelScope: 'web', audienceScope: 'all', startsAt: '2026-03-01T00:00:00.000Z', endsAt: null,
      status: 'draft', version: 1, updatedAt: '2026-02-01T00:00:00.000Z',
    };
    const client = {
      ...apis(),
      promotions: {
        campaigns: {
          list: vi.fn(async () => legacyPage([legacyCampaign])),
          create: vi.fn(), update: vi.fn(), delete: vi.fn(),
        },
        offers: { list: vi.fn(async () => fullPage([])) },
      },
    } as unknown as EnterpriseAdminCommerceApis;
    const result = await createEnterpriseAdminCommerceService(client).listPromotionCampaigns({ page: 1, pageSize: 20 });
    expect(result.items[0]?.version).toBe('1');
  });

  it('creates, updates, and deletes tenant-scoped promotion campaigns with validation', async () => {
    const campaign = {
      id: 'campaign-1', campaignNo: 'C-1', campaignCode: null, displayName: 'Spring',
      description: null, channelScope: 'web', audienceScope: 'all',
      startsAt: '2026-03-01T00:00:00.000Z', endsAt: null, status: 'draft' as const,
      version: '1', updatedAt: '2026-02-01T00:00:00.000Z',
    };
    const campaignsCreate = vi.fn(async () => campaign);
    const campaignsUpdate = vi.fn(async () => ({ ...campaign, version: '2' }));
    const campaignsDelete = vi.fn(async () => undefined);
    const client: EnterpriseAdminCommerceApis = {
      ...apis(),
      promotions: {
        campaigns: {
          list: vi.fn(async () => promoPage([campaign])),
          create: campaignsCreate,
          update: campaignsUpdate,
          delete: campaignsDelete,
        },
        offers: { list: vi.fn(async () => promoPage([])) },
      },
    };
    const service = createEnterpriseAdminCommerceService(client);
    expect(service.promotionsAvailable).toBe(true);
    const created = await service.createPromotionCampaign({
      displayName: ' Spring ', channelScope: 'web', audienceScope: 'all',
      startsAt: '2026-03-01T00:00:00+08:00', status: 'draft',
    });
    expect(created.campaignNo).toBe('C-1');
    expect(campaignsCreate).toHaveBeenCalledWith(expect.objectContaining({
      displayName: 'Spring', channelScope: 'web', audienceScope: 'all', endsAt: null, status: 'draft',
    }));
    await expect(service.createPromotionCampaign({
      displayName: ' ', channelScope: 'web', audienceScope: 'all', startsAt: '2026-03-01T00:00:00Z', status: 'draft',
    })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(campaignsCreate).toHaveBeenCalledTimes(1);
    await service.updatePromotionCampaign('campaign-1', {
      displayName: 'Spring Sale', channelScope: 'web', audienceScope: 'all',
      startsAt: '2026-03-01T00:00:00Z', status: 'scheduled', version: '1',
    });
    expect(campaignsUpdate).toHaveBeenCalledWith('campaign-1', expect.objectContaining({ version: '1', status: 'scheduled' }));
    await service.deletePromotionCampaign('campaign-1');
    expect(campaignsDelete).toHaveBeenCalledWith('campaign-1');
    await expect(service.listPromotionCampaigns({ page: 1, pageSize: 20, status: 'paused' })).resolves.toMatchObject({ total: 1 });
  });
});
