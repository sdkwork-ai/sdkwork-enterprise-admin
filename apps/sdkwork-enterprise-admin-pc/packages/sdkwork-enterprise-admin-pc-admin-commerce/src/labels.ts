import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import type { CommerceMessages } from './i18n.ts';

const ORDER_STATUS_KEYS: Readonly<Record<string, keyof CommerceMessages>> = {
  draft: 'orderStatus_draft',
  pending: 'orderStatus_pending',
  pending_payment: 'orderStatus_pending_payment',
  unpaid: 'orderStatus_unpaid',
  wait_pay: 'orderStatus_wait_pay',
  pending_inventory: 'orderStatus_pending_inventory',
  inventory_reserved: 'orderStatus_inventory_reserved',
  inventory_failed: 'orderStatus_inventory_failed',
  paid: 'orderStatus_paid',
  fulfilled: 'orderStatus_fulfilled',
  completed: 'orderStatus_completed',
  finished: 'orderStatus_finished',
  shipped: 'orderStatus_shipped',
  cancelled: 'orderStatus_cancelled',
  canceled: 'orderStatus_canceled',
  closed: 'orderStatus_closed',
  expired: 'orderStatus_expired',
  refunding: 'orderStatus_refunding',
  refunded: 'orderStatus_refunded',
};

const ORDER_SCENE_KEYS: Readonly<Record<string, keyof CommerceMessages>> = {
  web: 'orderScene_web',
  h5: 'orderScene_h5',
  app: 'orderScene_app',
  mini_program: 'orderScene_mini_program',
  cashier: 'orderScene_cashier',
  membership: 'orderScene_membership',
  recharge: 'orderScene_recharge',
  platform: 'orderScene_platform',
  default: 'orderScene_default',
};

const ORDER_SUBJECT_KEYS: Readonly<Record<string, keyof CommerceMessages>> = {
  product: 'orderSubject_product',
  virtual_goods: 'orderSubject_virtualGoods',
  membership: 'orderSubject_membership',
  membership_subscription: 'orderSubject_membership',
  subscription: 'orderSubject_membership',
  vip: 'orderSubject_membership',
  vip_membership: 'orderSubject_membership',
  points_recharge: 'orderSubject_pointsRecharge',
  token_bank_recharge: 'orderSubject_tokenBankRecharge',
  token_bank_plan_purchase: 'orderSubject_tokenBankPlanPurchase',
  token_bank_plan_renewal: 'orderSubject_tokenBankPlanRenewal',
  account_recharge_package: 'orderSubject_accountRechargePackage',
  coupon_recharge: 'orderSubject_couponRecharge',
  refund_request: 'orderSubject_refundRequest',
  cash_withdrawal: 'orderSubject_cashWithdrawal',
};

const ORDER_REFUND_STATUS_KEYS: Readonly<Record<string, keyof CommerceMessages>> = {
  none: 'orderRefundStatus_none',
  requested: 'orderRefundStatus_requested',
  processing: 'orderRefundStatus_processing',
  provider_refund_processing: 'orderRefundStatus_providerRefundProcessing',
  failed: 'orderRefundStatus_failed',
  rejected: 'orderRefundStatus_rejected',
  refunding: 'refunding',
  refunded: 'refunded',
  refund_failed: 'refund_failed',
  reconciliation_required: 'reconciliation_required',
};

const ORDER_EVENT_TYPE_KEYS: Readonly<Record<string, keyof CommerceMessages>> = {
  created: 'orderEvent_created',
  paid: 'orderEvent_paid',
  payment_succeeded: 'orderEvent_paymentSucceeded',
  payment_succeeded_after_terminal: 'orderEvent_paymentSucceededAfterTerminal',
  refund_succeeded: 'orderEvent_refundSucceeded',
  refund_reconciliation_required: 'orderEvent_refundReconciliationRequired',
  duplicate_payment_success: 'orderEvent_duplicatePaymentSuccess',
  entitlement_refund_succeeded: 'orderEvent_entitlementRefundSucceeded',
  entitlement_refund_progress: 'orderEvent_entitlementRefundProgress',
  fulfilled: 'orderEvent_fulfilled',
  coupon_settled: 'orderEvent_couponSettled',
  expired: 'orderEvent_expired',
  cancelled: 'orderEvent_cancelled',
  closed: 'orderEvent_closed',
  completed: 'orderEvent_completed',
  shipped: 'orderEvent_shipped',
};

/** Renders a backend order lifecycle status through the active locale. */
export function localizeOrderStatus(
  status: string | undefined,
  statusName: string | undefined,
  messages: CommerceMessages,
): string {
  const raw = status?.trim() ?? '';
  if (raw === '') return '—';
  const key = ORDER_STATUS_KEYS[raw.toLowerCase()];
  if (key !== undefined) return messages[key];
  const fallback = statusName?.trim() ?? '';
  return fallback !== '' ? fallback : raw;
}

/** Renders an event endpoint status, keeping a dash for absent transitions. */
export function localizeOrderEventStatus(status: string | undefined, messages: CommerceMessages): string {
  return status === undefined || status.trim() === '' ? '—' : localizeOrderStatus(status, undefined, messages);
}

/** Renders an order scene code; unknown future scenes stay visible verbatim. */
export function localizeOrderScene(scene: string, messages: CommerceMessages): string {
  const raw = scene.trim();
  if (raw === '') return '—';
  const key = ORDER_SCENE_KEYS[raw.toLowerCase()];
  return key === undefined ? raw : messages[key];
}

function normalizeSubjectCode(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/gu, '_');
}

/** Renders a known order subject code; free-form product titles stay verbatim. */
export function localizeOrderSubject(subject: string, messages: CommerceMessages): string {
  const raw = subject.trim();
  if (raw === '') return '—';
  const key = ORDER_SUBJECT_KEYS[normalizeSubjectCode(raw)];
  return key === undefined ? raw : messages[key];
}

/** Renders the order-side refund status, including legacy backend lifecycle values. */
export function localizeOrderRefundStatus(status: string | undefined, messages: CommerceMessages): string {
  const raw = status?.trim() ?? '';
  if (raw === '') return '—';
  const key = ORDER_REFUND_STATUS_KEYS[raw.toLowerCase()];
  return key === undefined ? raw : messages[key];
}

/** Renders a known order audit event type, with status/refund-code fallback. */
export function localizeOrderEventType(eventType: string, messages: CommerceMessages): string {
  const raw = eventType.trim();
  if (raw === '') return '—';
  const normalized = raw.toLowerCase();
  const eventKey = ORDER_EVENT_TYPE_KEYS[normalized];
  if (eventKey !== undefined) return messages[eventKey];
  const statusKey = ORDER_STATUS_KEYS[normalized];
  if (statusKey !== undefined) return messages[statusKey];
  const refundKey = ORDER_REFUND_STATUS_KEYS[normalized];
  if (refundKey !== undefined) return messages[refundKey];
  return raw;
}

/** Renders the order event actor, mapping backend actor aliases to the shared labels. */
export function localizeOrderActorType(actorType: string, messages: CommerceMessages): string {
  const raw = actorType.trim();
  if (raw === '') return messages.orderActor_unknown;
  const normalized = raw.toLowerCase();
  if (normalized === 'system' || normalized === 'platform') return messages.orderActor_system;
  if (normalized === 'payment') return messages.orderActor_payment;
  if (normalized === 'user' || normalized === 'buyer' || normalized === 'customer') return messages.orderActor_user;
  if (normalized === 'admin' || normalized === 'operator' || normalized === 'manager') return messages.orderActor_operator;
  if (normalized === 'partner' || normalized === 'merchant') return messages.orderActor_partner;
  return raw;
}

/** Formats an API timestamp in the console locale; invalid input stays visible verbatim. */
export function formatCommerceDateTime(value: string | undefined, locale: ConsoleLocale): string {
  if (value === undefined || value.trim() === '') return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US');
}
