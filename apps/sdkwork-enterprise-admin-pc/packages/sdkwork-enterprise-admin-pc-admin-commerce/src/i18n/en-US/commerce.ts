import type { commerceZhCn } from '../zh-CN/commerce.ts';

export const commerceEnUs: { readonly [Key in keyof typeof commerceZhCn]: string } = {
  eyebrow: 'Commerce', title: 'Orders and payments', description: 'Read-only review of product orders, payment attempts and refunds. Enterprise authorization orders remain under Order management.',
  orders: 'Product orders', attempts: 'Payment attempts', refunds: 'Refunds', search: 'Search order or transaction', allStatuses: 'All statuses', previous: 'Previous', next: 'Next', retry: 'Retry', loading: 'Loading', empty: 'No records', error: 'Failed to load', invalid: 'Invalid response data', validation: 'Invalid query', total: '{total} records', page: 'Page {page} of {totalPages}',
  orderNo: 'Order number', subject: 'Product', scene: 'Scene', amount: 'Amount', paid: 'Paid', status: 'Status', createdAt: 'Created', paymentMethod: 'Payment method', detail: 'Order detail', items: 'Items', transaction: 'Payment transaction', outTradeNo: 'Merchant transaction', transactionId: 'Provider transaction', close: 'Close', events: 'Order events', noEvents: 'No order events', event: 'Event', actor: 'Actor', message: 'Message',
  attemptNo: 'Attempt', provider: 'Provider', providerAccount: 'Provider account', paymentIntent: 'Payment intent', paidAt: 'Paid at', refundNo: 'Refund number', refundAmount: 'Refund amount', currency: 'Currency', reason: 'Reason', requestedBy: 'Requested by', updatedAt: 'Updated', unavailableId: 'Identifier unavailable', minorUnits: 'minor units',
  refundStatus: 'Refund status', refunding: 'Refunding', refunded: 'Refunded', refund_failed: 'Refund failed', reconciliation_required: 'Reconciliation required',
  refundReconciliationNotice: 'The payment provider refund succeeded, but order entitlement reversal or settlement is incomplete. This does not mean the order refund succeeded; review the discrepancy before further action.',
};
