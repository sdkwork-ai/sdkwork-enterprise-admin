// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import { CommercePage } from '../src/components/CommercePage.tsx';
import type { CommercePage as CommercePageData, EnterpriseAdminCommerceService } from '../src/services/commerceService.ts';

afterEach(cleanup);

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

function service(orderDetail: OrderDetail = detail): EnterpriseAdminCommerceService {
  return {
    listOrders: vi.fn(async (): Promise<CommercePageData<OrderSummary>> => ({ items: [summary], total: 1, page: 1, pageSize: 20 })),
    retrieveOrder: vi.fn(async (): Promise<OrderDetail> => orderDetail),
    listOrderEvents: vi.fn(async (): Promise<CommercePageData<OrderEvent>> => ({ items: [event], total: 1, page: 1, pageSize: 50 })),
    listPaymentAttempts: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
    listRefunds: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
  };
}

describe('CommercePage', () => {
  it('loads orders and opens detail with items and events', async () => {
    render(<CommercePage service={service()} locale="en-US" />);
    expect(await screen.findByText('SO-1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText('Points × 1 — USD 10.00')).toBeTruthy();
    expect(await screen.findByText(/paid · — → paid/)).toBeTruthy();
  });

  it('separates completed refunds from order-side reconciliation gaps', async () => {
    const completed = render(<CommercePage service={service()} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText('Refunded')).toBeTruthy();
    expect(screen.queryByText(/does not mean the order refund succeeded/u)).toBeNull();
    completed.unmount();

    render(<CommercePage service={service({ ...detail, refundStatus: 'reconciliation_required' })} locale="zh-CN" />);
    fireEvent.click(await screen.findByRole('button', { name: '订单详情' }));
    const region = await screen.findByRole('region', { name: '订单详情' });
    expect(within(region).getByText('需要对账')).toBeTruthy();
    expect(within(region).getByRole('alert').textContent).toContain('此状态不能视为订单退款成功');
  });

  it('renders loading, empty and error/retry states', async () => {
    let reject = true;
    const port = service();
    port.listOrders = vi.fn(async () => { if (reject) throw new Error('offline'); return { items: [], total: 0, page: 1, pageSize: 20 }; });
    const view = render(<CommercePage service={port} locale="en-US" />);
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(await screen.findByRole('alert')).toBeTruthy();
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
      return { items: [event], total: 1, page: 1, pageSize: 50 };
    });
    render(<CommercePage service={port} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText('Points × 1 — USD 10.00')).toBeTruthy();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/paid · — → paid/)).toBeNull();
    reject = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/paid · — → paid/)).toBeTruthy();
  });

  it('paginates event history and resets to the first page when another order opens', async () => {
    const port = service();
    port.listOrderEvents = vi.fn(async (_id, query) => ({
      items: [{ ...event, id: `event-page-${query.page}`, message: `Message ${query.page}` }],
      total: 51, page: query.page, pageSize: 50,
    }));
    render(<CommercePage service={port} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText(/Message 1/)).toBeTruthy();
    const dialog = screen.getByRole('region', { name: 'Order detail' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Message 2/)).toBeTruthy();
    expect(port.listOrderEvents).toHaveBeenLastCalledWith('order-1', { page: 2, pageSize: 50 });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Order detail' }));
    expect(await screen.findByText(/Message 1/)).toBeTruthy();
    expect(port.listOrderEvents).toHaveBeenLastCalledWith('order-1', { page: 1, pageSize: 50 });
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
});
