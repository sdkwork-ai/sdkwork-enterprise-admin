// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSOLE_TOAST_EVENT } from '@sdkwork/enterprise-admin-pc-core';
import type { AdminMembershipPlanItem } from '@sdkwork/membership-backend-sdk';
import type { OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { PromotionCampaign, PromotionOffer } from '@sdkwork/promotion-backend-sdk';
import { CommercePage } from '../src/components/CommercePage.tsx';
import type { CommercePage as CommercePageData, EnterpriseAdminCommerceService, OrderRefundRequest } from '../src/services/commerceService.ts';

let toastTitles: string[] = [];
let stopToastListener: (() => void) | undefined;

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000000001');
  toastTitles = [];
  const listener = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const detail: unknown = event.detail;
    if (typeof detail === 'object' && detail !== null && 'title' in detail && typeof detail.title === 'string') {
      toastTitles.push(detail.title);
    }
  };
  window.addEventListener(CONSOLE_TOAST_EVENT, listener);
  stopToastListener = () => { window.removeEventListener(CONSOLE_TOAST_EVENT, listener); };
});
afterEach(() => {
  cleanup();
  stopToastListener?.();
  stopToastListener = undefined;
  vi.restoreAllMocks();
});

const summary: OrderSummary = {
  orderId: 'order-1', orderSn: 'SO-1', status: 'paid', statusName: 'Paid', subject: 'Points',
  totalAmount: '1000', currencyCode: 'USD', quantity: '1', scene: 'recharge', createdAt: '2026-11-30T00:00:00Z', tags: [],
};
const detail: OrderDetail = {
  ...summary, refundStatus: 'refunded', items: [{ id: 'item-1', productName: 'Points', quantity: '1', unitPrice: '1000', totalAmount: '1000' }],
};
const event: OrderEvent = {
  id: 'event-1', eventType: 'paid', toStatus: 'paid', actorType: 'system', createdAt: '2026-11-30T00:00:00Z',
};
const refundRequest: OrderRefundRequest = {
  accountValueRequestId: 'request-1', requestNo: 'RR-1', originalOrderId: 'order-1', ownerUserId: 'user-1',
  targetAsset: 'POINT', amount: '1200', currencyCode: 'POINT', status: 'requested',
  providerReferenceId: 'provider-refund-1', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z',
};
const campaign: PromotionCampaign = {
  id: 'campaign-1', campaignNo: 'C-1', campaignCode: 'spring-2026', displayName: 'Spring',
  description: null, channelScope: 'web', audienceScope: 'all',
  startsAt: '2026-03-01T00:00:00.000Z', endsAt: null, status: 'active',
  version: '1', updatedAt: '2026-02-01T00:00:00.000Z',
};
const offer: PromotionOffer = {
  id: 'offer-1', offerNo: 'O-1', offerCode: 'SAVE10', offerType: 'coupon', audienceScope: 'all',
  combinability: 'stackable', goodsScope: 'all', displayName: 'Spring offer', description: null,
  priority: 5, startsAt: '2026-03-01T00:00:00.000Z', endsAt: null, status: 'active',
  updatedAt: '2026-02-01T00:00:00.000Z', discountType: 'FIXED', discountValue: '10',
  currencyCode: 'USD', version: '1', redemptionScope: 'GLOBAL', redemptionOrganizationIds: [],
  redemptionCityCodes: [],
};

function service(
  orderDetail: OrderDetail = detail,
  available: { readonly memberships?: boolean; readonly promotions?: boolean } = {},
): EnterpriseAdminCommerceService {
  return {
    listOrders: vi.fn(async (): Promise<CommercePageData<OrderSummary>> => ({ items: [summary], total: 1, page: 1, pageSize: 20 })),
    retrieveOrder: vi.fn(async (): Promise<OrderDetail> => orderDetail),
    listOrderEvents: vi.fn(async (): Promise<CommercePageData<OrderEvent>> => ({ items: [event], total: 1, page: 1, pageSize: 50 })),
    listOrderRefundRequests: vi.fn(async () => ({ items: [refundRequest], total: 1, page: 1, pageSize: 20 })),
    reviewOrderRefundRequest: vi.fn(async () => undefined),
    listPaymentAttempts: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    listRefunds: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    membershipsAvailable: available.memberships ?? false,
    promotionsAvailable: available.promotions ?? false,
    listTeamSubscriptions: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    listMembershipPlans: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    listPromotionCampaigns: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    createPromotionCampaign: vi.fn(async () => { throw new Error('not configured'); }),
    updatePromotionCampaign: vi.fn(async () => { throw new Error('not configured'); }),
    deletePromotionCampaign: vi.fn(async () => undefined),
    listPromotionOffers: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
  };
}

async function openRefundRequests(port: EnterpriseAdminCommerceService): Promise<void> {
  render(<CommercePage service={port} locale="en-US" />);
  await screen.findByText('SO-1');
  fireEvent.click(screen.getByRole('tab', { name: 'Refund requests' }));
  expect(await screen.findByText('RR-1')).toBeTruthy();
}

describe('CommercePage', () => {
  it('loads orders and opens detail with items and events', async () => {
    render(<CommercePage service={service()} locale="en-US" />);
    expect(await screen.findByText('SO-1')).toBeTruthy();
    const scroll = screen.getByText('SO-1').closest('.ea-table-scroll');
    expect(scroll?.parentElement?.classList.contains('ea-commerce-list')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Order detail' }));
    expect(await screen.findByRole('dialog', { name: 'Order detail' })).toBeTruthy();
    expect(await screen.findByText('Points × 1 — USD 10.00')).toBeTruthy();
    expect(await screen.findByText(/Paid · — → Paid · System/)).toBeTruthy();
  });

  it('separates completed refunds from order-side reconciliation gaps', async () => {
    const completed = render(<CommercePage service={service()} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText('Refunded')).toBeTruthy();
    expect(screen.queryByText(/does not mean the order refund succeeded/u)).toBeNull();
    completed.unmount();

    render(<CommercePage service={service({ ...detail, refundStatus: 'reconciliation_required' })} locale="zh-CN" />);
    fireEvent.click(await screen.findByRole('button', { name: '订单详情' }));
    const dialog = await screen.findByRole('dialog', { name: '订单详情' });
    expect(within(dialog).getByText('需要对账')).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toContain('此状态不能视为订单退款成功');
  });

  it('renders order detail as a modal with legacy refund states and closes on Escape', async () => {
    const legacy = { ...detail, refundStatus: 'none' } as unknown as OrderDetail;
    const port = service(legacy);
    render(<CommercePage service={port} locale="en-US" />);
    const trigger = await screen.findByRole('button', { name: 'Order detail' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Order detail' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.closest('.ea-overlay')?.parentElement).toBe(document.body);
    expect(document.querySelector('.ea-commerce-page')?.contains(dialog)).toBe(false);
    await within(dialog).findByText('Points × 1 — USD 10.00');
    const refundLabel = within(dialog).getByText('Refund status');
    expect(refundLabel.closest('div')?.textContent).toContain('No refund');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('localizes the order list and order detail modal in zh-CN', async () => {
    const created = '2026-11-30T00:00:00Z';
    const localizedSummary: OrderSummary = {
      ...summary, subject: 'membership', scene: 'membership', status: 'expired', statusName: 'Expired', createdAt: created,
    };
    const localizedDetail = {
      ...detail,
      ...localizedSummary,
      refundStatus: 'none',
      items: [{ id: 'item-1', productName: 'Points', quantity: '1', unitPrice: '1000', totalAmount: '1000' }],
    } as unknown as OrderDetail;
    const port = service(localizedDetail);
    port.listOrders = vi.fn(async () => ({ items: [localizedSummary], total: 1, page: 1, pageSize: 20 }));
    render(<CommercePage service={port} locale="zh-CN" />);
    expect(await screen.findByText(localizedSummary.orderSn)).toBeTruthy();
    expect(screen.getAllByText('会员订阅')).toHaveLength(2);
    expect(screen.getByText('已过期')).toBeTruthy();
    const expectedDate = new Date(created).toLocaleString('zh-CN');
    expect(screen.getAllByText(expectedDate).length).toBeGreaterThan(0);
    expect(screen.queryByText(created)).toBeNull();
    const statusFilter = screen.getByRole('combobox', { name: '状态' });
    expect(within(statusFilter).getByRole('option', { name: '待支付' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '订单详情' }));
    const dialog = await screen.findByRole('dialog', { name: '订单详情' });
    await within(dialog).findByText('Points × 1 — USD 10.00');
    expect(within(dialog).getByText('未退款')).toBeTruthy();
    expect(within(dialog).getByText('已过期')).toBeTruthy();
    expect(within(dialog).getByText(/已支付 · — → 已支付 · 系统/)).toBeTruthy();
    expect(within(dialog).getByText(new RegExp(expectedDate))).toBeTruthy();
  });

  it('renders loading, empty and error/retry states', async () => {
    let reject = true;
    const port = service();
    port.listOrders = vi.fn(async () => { if (reject) throw new Error('offline'); return { items: [], total: 0, page: 1, pageSize: 20 }; });
    const view = render(<CommercePage service={port} locale="en-US" />);
    expect(screen.getByRole('status').textContent).toContain('Loading');
    const alert = await screen.findByRole('alert');
    expect(alert.closest('.ea-table-state')?.parentElement?.classList.contains('ea-commerce-list')).toBe(true);
    reject = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No records')).toBeTruthy();
    view.unmount();
  });

  it('retries events independently without hiding order detail', async () => {
    let reject = true;
    const port = service();
    port.listOrderEvents = vi.fn(async () => {
      if (reject) throw new Error('offline');
      return { items: [event], total: 1, page: 1, pageSize: 20 };
    });
    render(<CommercePage service={port} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText('Points × 1 — USD 10.00')).toBeTruthy();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/Paid · — → Paid · System/)).toBeNull();
    reject = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/Paid · — → Paid · System/)).toBeTruthy();
  });

  it('paginates event history and resets to the first page when another order opens', async () => {
    const port = service();
    port.listOrderEvents = vi.fn(async (_id, query) => ({
      items: [{ ...event, id: `event-page-${query.page}`, message: `Message ${query.page}` }],
      total: 51, page: query.page, pageSize: query.pageSize,
    }));
    render(<CommercePage service={port} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText(/Message 1/)).toBeTruthy();
    const dialog = screen.getByRole('dialog', { name: 'Order detail' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Message 2/)).toBeTruthy();
    expect(port.listOrderEvents).toHaveBeenLastCalledWith('order-1', { page: 2, pageSize: 20 });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText(/Message 1/)).toBeTruthy();
    expect(port.listOrderEvents).toHaveBeenLastCalledWith('order-1', { page: 1, pageSize: 20 });
  });

  it('switches to payment and refund SDK ports without mixing records', async () => {
    const port = service();
    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Payment attempts' }));
    expect(await screen.findByText('No records')).toBeTruthy();
    expect(port.listPaymentAttempts).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Refunds' }));
    await screen.findByText('No records');
    expect(port.listRefunds).toHaveBeenCalled();
  });

  it('styles the active order tab and keeps tablist, tabpanel and keyboard navigation in sync', async () => {
    const port = service();
    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    const ordersTab = screen.getByRole('tab', { name: 'Product orders' });
    const attemptsTab = screen.getByRole('tab', { name: 'Payment attempts' });
    const refundsTab = screen.getByRole('tab', { name: 'Refunds' });
    expect(ordersTab.className).toBe('ea-tab is-active');
    expect(ordersTab.getAttribute('aria-selected')).toBe('true');
    expect(ordersTab.getAttribute('tabindex')).toBe('0');
    expect(attemptsTab.className).toBe('ea-tab');
    expect(attemptsTab.getAttribute('aria-selected')).toBe('false');
    expect(attemptsTab.getAttribute('tabindex')).toBe('-1');
    expect(ordersTab.getAttribute('aria-controls')).toBe('ea-commerce-panel');
    const panel = screen.getByRole('tabpanel');
    expect(panel.id).toBe('ea-commerce-panel');
    expect(panel.getAttribute('aria-labelledby')).toBe(ordersTab.id);
    expect(ordersTab.closest('[role="tablist"]')?.className).toContain('ea-commerce-tabs');

    fireEvent.keyDown(ordersTab.closest('[role="tablist"]') as HTMLElement, { key: 'ArrowRight' });
    expect(await screen.findByText('No records')).toBeTruthy();
    expect(attemptsTab.className).toBe('ea-tab is-active');
    expect(attemptsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(attemptsTab);
    expect(panel.getAttribute('aria-labelledby')).toBe(attemptsTab.id);

    fireEvent.click(ordersTab);
    expect(ordersTab.className).toBe('ea-tab is-active');
    expect(attemptsTab.className).toBe('ea-tab');
    expect(refundsTab.getAttribute('aria-selected')).toBe('false');
  });

  it('shows refund request asset quantities, provider references and raw unknown states without fiat formatting', async () => {
    const port = service();
    port.listOrderRefundRequests = vi.fn(async () => ({
      items: [
        refundRequest,
        { ...refundRequest, accountValueRequestId: 'request-2', requestNo: 'RR-2', status: 'future_state', amount: '9007199254740993' },
      ], total: 2, page: 1, pageSize: 20,
    }));
    await openRefundRequests(port);
    expect(screen.getByText('1200 POINT')).toBeTruthy();
    expect(screen.getByText('9007199254740993 POINT')).toBeTruthy();
    expect(screen.queryByText(/POINT 12\.00/u)).toBeNull();
    expect(screen.getAllByText('provider-refund-1')).toHaveLength(2);
    expect(screen.getByText('future_state')).toBeTruthy();
    const unknownRow = screen.getByText('RR-2').closest('tr');
    expect(unknownRow).not.toBeNull();
    expect(within(unknownRow as HTMLTableRowElement).queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(within(unknownRow as HTMLTableRowElement).getByText('Read-only in this state')).toBeTruthy();
  });

  it('approves after explicit confirmation, blocks duplicate submission and refreshes', async () => {
    const port = service();
    let resolveReview: (() => void) | undefined;
    port.reviewOrderRefundRequest = vi.fn(() => new Promise<void>((resolve) => { resolveReview = resolve; }));
    await openRefundRequests(port);
    const row = screen.getByText('RR-1').closest('tr') as HTMLTableRowElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }));
    const dialog = screen.getByRole('dialog', { name: 'Confirm refund approval' });
    expect(within(dialog).getByText('1200 POINT')).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Approve' });
    fireEvent.click(confirm);
    expect(await screen.findByRole('status')).toBeTruthy();
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(confirm);
    expect(port.reviewOrderRefundRequest).toHaveBeenCalledTimes(1);
    await act(async () => { resolveReview?.(); await Promise.resolve(); });
    await vi.waitFor(() => expect(toastTitles).toContain('The refund action was submitted and the list was refreshed.'));
    expect(port.reviewOrderRefundRequest).toHaveBeenCalledWith('request-1', 'approve', { idempotencyKey: '00000000-0000-4000-8000-000000000001' });
    expect(port.listOrderRefundRequests).toHaveBeenCalledTimes(2);
  });

  it('validates rejection evidence then rejects with a trimmed comment', async () => {
    const port = service();
    await openRefundRequests(port);
    const row = screen.getByText('RR-1').closest('tr') as HTMLTableRowElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Reject' }));
    const dialog = screen.getByRole('dialog', { name: 'Reject refund request' });
    const confirm = within(dialog).getByRole('button', { name: 'Reject' });
    fireEvent.click(confirm);
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(port.reviewOrderRefundRequest).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByPlaceholderText('Enter an auditable review comment; required for rejection'), { target: { value: '  duplicate request  ' } });
    fireEvent.click(confirm);
    await vi.waitFor(() => expect(toastTitles).toContain('The refund action was submitted and the list was refreshed.'));
    expect(port.reviewOrderRefundRequest).toHaveBeenCalledWith('request-1', 'reject', { reviewComment: 'duplicate request', idempotencyKey: '00000000-0000-4000-8000-000000000001' });
  });

  it('retries a failed provider request and reuses the idempotency key after an action error', async () => {
    const port = service();
    let attempts = 0;
    port.listOrderRefundRequests = vi.fn(async () => ({ items: [{ ...refundRequest, status: 'provider_refund_failed' }], total: 1, page: 1, pageSize: 20 }));
    port.reviewOrderRefundRequest = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('network');
    });
    await openRefundRequests(port);
    const row = screen.getByText('RR-1').closest('tr') as HTMLTableRowElement;
    expect(within(row).queryByRole('button', { name: 'Approve' })).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Retry refund' }));
    let dialog = screen.getByRole('dialog', { name: 'Confirm refund retry' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry refund' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    const retry = within(dialog).getByRole('button', { name: 'Retry refund' });
    fireEvent.click(retry);
    await vi.waitFor(() => expect(toastTitles).toContain('The refund action was submitted and the list was refreshed.'));
    expect(port.reviewOrderRefundRequest).toHaveBeenNthCalledWith(1, 'request-1', 'retry', { idempotencyKey: '00000000-0000-4000-8000-000000000001' });
    expect(port.reviewOrderRefundRequest).toHaveBeenNthCalledWith(2, 'request-1', 'retry', { idempotencyKey: '00000000-0000-4000-8000-000000000001' });
  });

  it('covers empty/error/retry and server pagination for refund requests', async () => {
    const port = service();
    let reject = true;
    port.listOrderRefundRequests = vi.fn(async (_query: { page: number }) => {
      if (reject) throw new Error('offline');
      return { items: [], total: 41, page: _query.page, pageSize: 20 };
    });
    const view = render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Refund requests' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    reject = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No records')).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeTruthy();
    expect(port.listOrderRefundRequests).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'provider_refund_failed' } });
    await screen.findByText('Page 1 of 3');
    expect(port.listOrderRefundRequests).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, status: 'provider_refund_failed' });
    view.unmount();
  });

  it('shows memberships and promotions tabs only when their services are available', async () => {
    const port = service(detail, { memberships: true, promotions: true });
    port.listTeamSubscriptions = vi.fn(async () => ({
      items: [{
        subscriptionId: 'sub-1', organizationId: 'org-1', planId: 'plan-1', planName: 'Team Pro',
        status: 'active' as const, startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z',
        seatsPurchased: '10', seatsUsed: '3', seatsAvailable: '7', seatPolicy: 'strict' as const,
        autoAssignSeat: true, ownerUserId: 'user-1', organizationBindingStatus: 'bound' as const,
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      total: 1, page: 1, pageSize: 20,
    }));
    port.listMembershipPlans = vi.fn(async () => ({
      items: [{
        id: 'plan-1', code: 'team-pro', name: 'Team Pro', rank: '1', benefits: [], qualifications: [],
        giftQuota: '0', status: 'active' as const, category: 'token' as const, audience: 'team' as const,
        description: null, packageCount: '2', billingCycles: ['month'],
      }],
      total: 1, page: 1, pageSize: 20,
    }));
    port.listPromotionCampaigns = vi.fn(async () => ({
      items: [{
        id: 'campaign-1', campaignNo: 'C-1', campaignCode: null, displayName: 'Spring',
        description: null, channelScope: 'web', audienceScope: 'all',
        startsAt: '2026-03-01T00:00:00.000Z', endsAt: null, status: 'draft' as const,
        version: '1', updatedAt: '2026-02-01T00:00:00.000Z',
      }],
      total: 1, page: 1, pageSize: 20,
    }));

    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');

    fireEvent.click(screen.getByRole('tab', { name: 'Memberships' }));
    expect(await screen.findByText('Team Pro')).toBeTruthy();
    expect(port.listMembershipPlans).not.toHaveBeenCalled();
    expect(screen.getAllByRole('table')).toHaveLength(1);

    const catalogTrigger = screen.getByRole('button', { name: 'Plan catalog' });
    catalogTrigger.focus();
    fireEvent.click(catalogTrigger);
    const catalog = await screen.findByRole('dialog', { name: 'Membership plans (team)' });
    expect(await within(catalog).findByText('team-pro')).toBeTruthy();
    expect(within(catalog).getByText('Team Pro')).toBeTruthy();
    expect(within(catalog).queryByRole('table')).toBeNull();
    expect(port.listMembershipPlans).toHaveBeenCalledWith({ page: 1, pageSize: 200 });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(catalogTrigger);

    fireEvent.click(screen.getByRole('tab', { name: 'Promotions' }));
    expect(await screen.findByText('Spring')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ New campaign' })).toBeTruthy();
    expect(port.listPromotionOffers).not.toHaveBeenCalled();
    const offerCatalogTrigger = screen.getByRole('button', { name: 'Offer catalog' });
    offerCatalogTrigger.focus();
    fireEvent.click(offerCatalogTrigger);
    const offerCatalog = await screen.findByRole('dialog', { name: 'Offer catalog' });
    expect(await within(offerCatalog).findByText('No records')).toBeTruthy();
    expect(port.listPromotionOffers).toHaveBeenCalledWith({ page: 1, pageSize: 200 });
    expect(within(offerCatalog).queryByRole('table')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(offerCatalogTrigger);
  });

  it('keeps one readable team subscription table with localized status, seat usage, and expiry', async () => {
    const port = service(detail, { memberships: true });
    port.listTeamSubscriptions = vi.fn(async () => ({
      items: [{
        subscriptionId: 'sub-1', organizationId: 'org-1', planId: 'plan-1', planName: '团队专业版',
        status: 'active' as const, startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-12-20T04:55:33.000Z',
        seatsPurchased: '10', seatsUsed: '3', seatsAvailable: '7', seatPolicy: 'strict' as const,
        autoAssignSeat: true, ownerUserId: 'user-1', organizationBindingStatus: 'bound' as const,
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      total: 1, page: 1, pageSize: 20,
    }));
    render(<CommercePage service={port} locale="zh-CN" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: '会员订阅' }));

    const table = await screen.findByRole('table', { name: '团队订阅' });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: '会员计划（团队）' })).toBeNull();
    expect(screen.getByPlaceholderText('搜索订阅 ID、组织 ID 或计划名称')).toBeTruthy();
    expect(within(table).getByText('团队专业版')).toBeTruthy();
    expect(within(table).getByText(/org-1/u)).toBeTruthy();
    expect(within(table).getByText('生效中')).toBeTruthy();
    expect(within(table).queryByText('active')).toBeNull();
    expect(within(table).getByText('3 / 10')).toBeTruthy();
    expect(within(table).getByText('可用 7')).toBeTruthy();
    expect(within(table).getByText('严格（不超额）')).toBeTruthy();
    expect(within(table).getByText('自动分配席位')).toBeTruthy();
    const expiry = table.querySelector('time');
    expect(expiry?.getAttribute('datetime')).toBe('2027-12-20T04:55:33.000Z');
    expect(expiry?.getAttribute('title')).toBe('2027-12-20T04:55:33.000Z');
    expect(expiry?.textContent).not.toContain('T04:55:33.000Z');
    const statusFilter = screen.getByRole('combobox', { name: '状态' });
    expect(within(statusFilter).getByRole('option', { name: '生效中' })).toBeTruthy();
  });

  it('loads the plan catalog on demand and recovers from loading and error states', async () => {
    const port = service(detail, { memberships: true });
    let rejectPlan: ((reason?: unknown) => void) | undefined;
    port.listMembershipPlans = vi.fn(
      () => new Promise<CommercePageData<AdminMembershipPlanItem>>((_resolve, reject) => { rejectPlan = reject; }),
    );
    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Memberships' }));
    const catalogTrigger = await screen.findByRole('button', { name: 'Plan catalog' });
    fireEvent.click(catalogTrigger);
    const catalog = await screen.findByRole('dialog', { name: 'Membership plans (team)' });
    expect(within(catalog).getByRole('status').textContent).toContain('Loading');
    await act(async () => {
      rejectPlan?.(new Error('offline'));
      await Promise.resolve();
    });
    expect(await within(catalog).findByRole('alert')).toBeTruthy();

    port.listMembershipPlans = vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 200 }));
    fireEvent.click(within(catalog).getByRole('button', { name: 'Retry' }));
    expect(await within(catalog).findByText('No records')).toBeTruthy();
    expect(port.listMembershipPlans).toHaveBeenLastCalledWith({ page: 1, pageSize: 200 });
  });

  it('keeps one localized campaign table and preserves edit, delete, and offer catalog capabilities', async () => {
    const port = service(detail, { promotions: true });
    port.listPromotionCampaigns = vi.fn(async () => ({ items: [campaign], total: 1, page: 1, pageSize: 20 }));
    port.listPromotionOffers = vi.fn(async () => ({ items: [offer], total: 1, page: 1, pageSize: 200 }));
    render(<CommercePage service={port} locale="zh-CN" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: '促销活动' }));

    const table = await screen.findByRole('table', { name: '促销活动' });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByPlaceholderText('搜索活动名称、编号或代码')).toBeTruthy();
    expect(within(table).getByText('Spring')).toBeTruthy();
    expect(within(table).getByText('C-1 · spring-2026')).toBeTruthy();
    expect(within(table).getByText('进行中')).toBeTruthy();
    expect(within(table).queryByText('active')).toBeNull();
    expect(within(table).getByRole('button', { name: '编辑活动' })).toBeTruthy();
    expect(within(table).getByRole('button', { name: '删除活动' })).toBeTruthy();
    expect(port.listPromotionOffers).not.toHaveBeenCalled();

    const catalogTrigger = screen.getByRole('button', { name: '优惠目录' });
    catalogTrigger.focus();
    fireEvent.click(catalogTrigger);
    const catalog = await screen.findByRole('dialog', { name: '优惠目录' });
    expect(await within(catalog).findByText('Spring offer')).toBeTruthy();
    expect(within(catalog).getByText('O-1 · SAVE10')).toBeTruthy();
    expect(within(catalog).getByText('FIXED 10 USD')).toBeTruthy();
    expect(within(catalog).getByText('生效中')).toBeTruthy();
    expect(within(catalog).queryByRole('table')).toBeNull();
    expect(port.listPromotionOffers).toHaveBeenCalledWith({ page: 1, pageSize: 200 });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(catalogTrigger);

    fireEvent.click(within(table).getByRole('button', { name: '编辑活动' }));
    const editDialog = await screen.findByRole('dialog', { name: '编辑活动' });
    expect(within(editDialog).getByDisplayValue('Spring')).toBeTruthy();
    expect(within(editDialog).getByRole('option', { name: '进行中' })).toBeTruthy();
    fireEvent.click(within(editDialog).getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(within(table).getByRole('button', { name: '删除活动' }));
    const confirm = await screen.findByRole('alertdialog', { name: '确定删除该促销活动？删除后不可恢复。' });
    expect(within(confirm).getByText(/Spring/u)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('loads the offer catalog on demand and recovers from loading and error states', async () => {
    const port = service(detail, { promotions: true });
    let rejectOffers: ((reason?: unknown) => void) | undefined;
    port.listPromotionOffers = vi.fn(
      () => new Promise<CommercePageData<PromotionOffer>>((_resolve, reject) => { rejectOffers = reject; }),
    );
    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Promotions' }));
    const catalogTrigger = await screen.findByRole('button', { name: 'Offer catalog' });
    fireEvent.click(catalogTrigger);
    const catalog = await screen.findByRole('dialog', { name: 'Offer catalog' });
    expect(within(catalog).getByRole('status').textContent).toContain('Loading');
    await act(async () => {
      rejectOffers?.(new Error('offline'));
      await Promise.resolve();
    });
    expect(await within(catalog).findByRole('alert')).toBeTruthy();

    port.listPromotionOffers = vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 200 }));
    fireEvent.click(within(catalog).getByRole('button', { name: 'Retry' }));
    expect(await within(catalog).findByText('No records')).toBeTruthy();
    expect(port.listPromotionOffers).toHaveBeenLastCalledWith({ page: 1, pageSize: 200 });
  });

  it('validates the campaign create dialog before dispatch', async () => {
    const port = service(detail, { promotions: true });
    render(<CommercePage service={port} locale="en-US" />);
    await screen.findByText('SO-1');
    fireEvent.click(screen.getByRole('tab', { name: 'Promotions' }));
    // campaigns (and offers) lists resolve empty in the default fake
    expect((await screen.findAllByText('No records')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '+ New campaign' }));
    fireEvent.click(screen.getByRole('button', { name: 'New campaign' }));
    expect(await screen.findByText(/Name, channel scope, audience scope/)).toBeTruthy();
    expect(port.createPromotionCampaign).not.toHaveBeenCalled();
  });
});
