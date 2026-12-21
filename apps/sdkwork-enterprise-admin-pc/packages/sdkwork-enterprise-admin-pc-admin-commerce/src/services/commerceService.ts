import type { AccountValueRequestResponse, SdkworkBackendClient as OrderClient, OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { SdkworkBackendClient as PaymentClient, PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';
import type { AdminMembershipPlanItem, AdminTeamSubscriptionItem, SdkworkBackendClient as MembershipClient } from '@sdkwork/membership-backend-sdk';
import type { PromotionCampaign, PromotionCampaignRequest, PromotionOffer, SdkworkBackendClient as PromotionClient } from '@sdkwork/promotion-backend-sdk';

export interface CommerceQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly status?: string;
  readonly scene?: OrderSummary['scene'];
  readonly providerCode?: string;
  readonly orderId?: string;
  readonly currencyCode?: string;
  readonly planId?: string;
  readonly signal?: AbortSignal;
}

export interface CommercePage<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Order detail with the order-side refund status kept as a display string.
 * Older backends persist lifecycle values such as `none`, `requested`, or
 * `provider_refund_processing` that are not in the generated SDK's narrower
 * refund-status union. The console displays unknown states as raw text.
 */
export type CommerceOrderDetail = Omit<OrderDetail, 'refundStatus'> & {
  readonly refundStatus?: string;
};

export type OrderRefundRequest = AccountValueRequestResponse & {
  readonly accountValueRequestId: string;
  readonly requestNo: string;
  readonly ownerUserId: string;
  readonly targetAsset: string;
  readonly amount: string;
  readonly status: string;
};

export type OrderRefundReviewAction = 'approve' | 'reject' | 'retry';

export interface ReviewOrderRefundRequestInput {
  readonly reasonCode?: string;
  readonly reviewComment?: string;
  readonly idempotencyKey: string;
}

export type PromotionCampaignStatus =
  | 'draft' | 'scheduled' | 'active' | 'paused' | 'ended' | 'cancelled' | 'archived';

export interface PromotionCampaignInput {
  readonly displayName: string;
  readonly channelScope: string;
  readonly audienceScope: string;
  readonly startsAt: string;
  readonly endsAt?: string | null;
  readonly description?: string | null;
  readonly campaignCode?: string | null;
  readonly status: PromotionCampaignStatus;
  readonly version?: string;
}

export interface EnterpriseAdminCommerceApis {
  readonly orders: Pick<OrderClient['orders']['admin'], 'list' | 'retrieve'> & {
    readonly events: Pick<OrderClient['orders']['admin']['events'], 'list'>;
  };
  readonly orderRefundRequests: Pick<OrderClient['backend']['refundRequests'], 'list' | 'approve' | 'reject' | 'retry'>;
  readonly attempts: Pick<PaymentClient['payments']['attempts'], 'list'>;
  readonly refunds: Pick<PaymentClient['payments']['refunds'], 'list'>;
  /**
   * Membership reads are tenant-scoped by the backend principal (team
   * subscriptions) or catalog reads narrowed to the `team` audience (plans).
   * The global plan catalog mutations are platform operations and are
   * deliberately not offered to the tenant console.
   */
  readonly memberships?: {
    readonly teamSubscriptions: Pick<MembershipClient['memberships']['teamSubscriptions'], 'list'>;
    readonly plans: Pick<MembershipClient['memberships']['plans'], 'list'>;
  };
  /** Promotion campaigns/offers are tenant-scoped by the backend principal. */
  readonly promotions?: {
    readonly campaigns: Pick<PromotionClient['promotions']['campaigns'], 'list' | 'create' | 'update' | 'delete'>;
    readonly offers: Pick<PromotionClient['promotions']['offers'], 'list'>;
  };
}

export interface EnterpriseAdminCommerceService {
  listOrders(query: CommerceQuery): Promise<CommercePage<OrderSummary>>;
  retrieveOrder(orderId: string, signal?: AbortSignal): Promise<CommerceOrderDetail>;
  listOrderEvents(orderId: string, query: CommerceQuery): Promise<CommercePage<OrderEvent>>;
  listOrderRefundRequests(query: CommerceQuery): Promise<CommercePage<OrderRefundRequest>>;
  reviewOrderRefundRequest(
    id: string,
    action: OrderRefundReviewAction,
    input: ReviewOrderRefundRequestInput,
  ): Promise<void>;
  listPaymentAttempts(query: CommerceQuery): Promise<CommercePage<PaymentAttempt>>;
  listRefunds(query: CommerceQuery): Promise<CommercePage<Refund>>;
  readonly membershipsAvailable: boolean;
  readonly promotionsAvailable: boolean;
  listTeamSubscriptions(query: CommerceQuery): Promise<CommercePage<AdminTeamSubscriptionItem>>;
  listMembershipPlans(query: CommerceQuery): Promise<CommercePage<AdminMembershipPlanItem>>;
  listPromotionCampaigns(query: CommerceQuery): Promise<CommercePage<PromotionCampaign>>;
  createPromotionCampaign(input: PromotionCampaignInput): Promise<PromotionCampaign>;
  updatePromotionCampaign(id: string, input: PromotionCampaignInput): Promise<PromotionCampaign>;
  deletePromotionCampaign(id: string): Promise<void>;
  listPromotionOffers(query: CommerceQuery): Promise<CommercePage<PromotionOffer>>;
}

export type CommerceErrorCode = 'VALIDATION_FAILED' | 'REQUEST_FAILED' | 'INVALID_RESPONSE';

export class EnterpriseAdminCommerceError extends Error {
  readonly code: CommerceErrorCode;

  constructor(code: CommerceErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'EnterpriseAdminCommerceError';
    this.code = code;
  }
}

type UnknownRecord = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Older deployed backends still serialize some int64 fields as JSON numbers,
// and the membership plan read model historically exposed `giftQuotaPoints`
// instead of the contract's `giftQuota`. Normalize a copy of every response
// before validation so legacy payloads stay usable without weakening the
// canonical SDK types or losing precision on decimal-string fields.
const INT64_FIELD_NAMES: ReadonlySet<string> = new Set([
  'amount', 'attemptNo', 'count', 'discountAmount', 'giftQuota', 'giftQuotaPoints',
  'packageCount', 'paidAmount', 'quantity', 'rank', 'seatsAvailable', 'seatsPurchased',
  'seatsUsed', 'totalAmount', 'totalItems', 'totalOrders', 'unitPrice', 'version',
]);

function normalizeWireValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeWireValue);
  if (!isRecord(value)) return value;
  const normalized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    normalized[key] = INT64_FIELD_NAMES.has(key)
      && typeof entry === 'number' && Number.isSafeInteger(entry)
      ? String(entry)
      : normalizeWireValue(entry);
  }
  if (normalized.giftQuota === undefined && normalized.giftQuotaPoints !== undefined) {
    normalized.giftQuota = normalized.giftQuotaPoints;
  }
  return normalized;
}

function filter(value: string | undefined, field: string, maxLength: number): string | undefined {
  if (value === undefined) return undefined;
  if (value.trim() !== value || value.length === 0 || value.length > maxLength || !/^[\x21-\x7E]+$/u.test(value)) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', `${field} must contain ${maxLength} or fewer visible ASCII characters`);
  }
  return value;
}

function invalidItem(): EnterpriseAdminCommerceError {
  return new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce item is malformed');
}

function optionalText(value: UnknownRecord, field: string): string | undefined {
  const text = value[field];
  if (text === undefined) return undefined;
  return typeof text === 'string' ? text : (() => { throw invalidItem(); })();
}

function requiredAmount(value: UnknownRecord, field: string): boolean {
  const text = value[field];
  return typeof text === 'string' && /^(0|[1-9]\d*)$/u.test(text)
    && text.length <= 19 && BigInt(text) <= 9223372036854775807n;
}

function requiredCurrency(value: UnknownRecord, field: string): boolean {
  return typeof value[field] === 'string' && /^[A-Z]{3}$/u.test(value[field]);
}

function requiredStatus(value: UnknownRecord, field: string, statuses: readonly string[]): boolean {
  const status = value[field];
  return typeof status === 'string' && statuses.includes(status);
}

function requiredScene(value: UnknownRecord): boolean {
  return typeof value.scene === 'string' && ['web', 'h5', 'app', 'mini_program', 'cashier', 'membership', 'recharge', 'platform', 'default'].includes(value.scene);
}

function isOrderItem(value: unknown): value is OrderDetail['items'][number] {
  return isRecord(value) && typeof value.id === 'string' && typeof value.productName === 'string'
    && requiredAmount(value, 'quantity') && requiredAmount(value, 'unitPrice') && requiredAmount(value, 'totalAmount');
}

function isOrderSummary(value: unknown): value is OrderSummary {
  return isRecord(value) && typeof value.orderId === 'string' && typeof value.orderSn === 'string'
    && typeof value.status === 'string' && typeof value.statusName === 'string' && typeof value.subject === 'string'
    && requiredAmount(value, 'totalAmount') && requiredCurrency(value, 'currencyCode') && requiredAmount(value, 'quantity') && typeof value.createdAt === 'string'
    && requiredScene(value) && Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === 'string')
    && (value.paidAmount === undefined || requiredAmount(value, 'paidAmount'))
    && (value.discountAmount === undefined || requiredAmount(value, 'discountAmount'))
    && (value.payTime === undefined || typeof value.payTime === 'string')
    && (value.expireTime === undefined || typeof value.expireTime === 'string')
    && (value.paymentMethod === undefined || typeof value.paymentMethod === 'string')
    && (value.partnerId === undefined || typeof value.partnerId === 'string')
    && (value.partnerName === undefined || typeof value.partnerName === 'string')
    && (value.partnerLevelNo === undefined || typeof value.partnerLevelNo === 'string')
    && (value.partnerStatus === undefined || typeof value.partnerStatus === 'string')
    && (value.remark === undefined || typeof value.remark === 'string');
}

function isOrderDetail(value: unknown): value is CommerceOrderDetail {
  return isOrderSummary(value) && isRecord(value) && Array.isArray(value.items) && value.items.every(isOrderItem)
    && (value.refundStatus === undefined || typeof value.refundStatus === 'string')
    && (value.outTradeNo === undefined || typeof value.outTradeNo === 'string')
    && (value.transactionId === undefined || typeof value.transactionId === 'string');
}

function isOrderEvent(value: unknown): value is OrderEvent {
  return isRecord(value) && typeof value.id === 'string' && typeof value.eventType === 'string'
    && typeof value.toStatus === 'string' && typeof value.actorType === 'string' && typeof value.createdAt === 'string'
    && (value.fromStatus === undefined || typeof value.fromStatus === 'string')
    && (value.actorId === undefined || typeof value.actorId === 'string')
    && (value.message === undefined || typeof value.message === 'string');
}

function isPaymentAttempt(value: unknown): value is PaymentAttempt {
  return isRecord(value)
    && ['id', 'paymentIntentId', 'attemptNo', 'providerCode', 'channelId', 'currencyCode', 'providerTransactionId', 'outTradeNo', 'paidAt', 'createdAt']
      .every((field) => optionalText(value, field) === value[field])
    && (value.amount === undefined || requiredAmount(value, 'amount'))
    && (value.currencyCode === undefined || requiredCurrency(value, 'currencyCode'))
    && (value.status === undefined || requiredStatus(value, 'status', ['created', 'pending', 'processing', 'succeeded', 'failed', 'canceled', 'closed']));
}

function isRefund(value: unknown): value is Refund {
  return isRecord(value) && typeof value.id === 'string' && typeof value.refundNo === 'string'
    && typeof value.orderId === 'string' && typeof value.paymentIntentId === 'string' && typeof value.paymentAttemptId === 'string'
    && requiredStatus(value, 'providerCode', ['stripe', 'alipay', 'wechat_pay', 'sandbox'])
    && requiredAmount(value, 'amount') && requiredCurrency(value, 'currencyCode')
    && requiredStatus(value, 'status', ['submitted', 'processing', 'succeeded', 'failed', 'closed'])
    && requiredStatus(value, 'requestedByType', ['buyer', 'operator', 'system'])
    && typeof value.createdAt === 'string' && typeof value.updatedAt === 'string'
    && (value.providerAccountId === undefined || typeof value.providerAccountId === 'string')
    && (value.reasonCode === undefined || requiredStatus(value, 'reasonCode', ['customer_request', 'duplicate', 'fraud', 'service_failure', 'other']))
    && (value.requestedBy === undefined || typeof value.requestedBy === 'string');
}

function isOrderRefundRequest(value: unknown): value is OrderRefundRequest {
  // `amount` is an account asset quantity (points/token units), not a money
  // minor-unit amount. Unknown lifecycle states remain displayable as raw text.
  return isRecord(value)
    && typeof value.accountValueRequestId === 'string' && value.accountValueRequestId.length > 0
    && typeof value.requestNo === 'string' && value.requestNo.length > 0
    && typeof value.ownerUserId === 'string' && value.ownerUserId.length > 0
    && typeof value.targetAsset === 'string' && value.targetAsset.length > 0
    && requiredAmount(value, 'amount')
    && typeof value.status === 'string' && value.status.length > 0
    && (value.originalOrderId === undefined || typeof value.originalOrderId === 'string')
    && (value.subject === undefined || typeof value.subject === 'string')
    && (value.currencyCode === undefined || typeof value.currencyCode === 'string')
    && (value.providerReferenceId === undefined || typeof value.providerReferenceId === 'string')
    && (value.createdAt === undefined || typeof value.createdAt === 'string')
    && (value.updatedAt === undefined || typeof value.updatedAt === 'string');
}

function pageNumber(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  // Some generated PageInfo contracts serialize page/pageSize as decimal
  // strings (promotion SDK); normalize only well-formed positive integers.
  const numeric = typeof value === 'string' && /^(0|[1-9]\d*)$/u.test(value) ? Number(value) : value;
  if (typeof numeric !== 'number' || !Number.isSafeInteger(numeric) || numeric < 1) {
    throw new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce page metadata is malformed');
  }
  return numeric;
}

function readPage<T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
  requested: { readonly page: number; readonly pageSize: number },
): CommercePage<T> {
  const normalized = normalizeWireValue(value);
  if (!isRecord(normalized) || !Array.isArray(normalized.items) || !isRecord(normalized.pageInfo)) {
    throw new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce page is malformed');
  }
  const info = normalized.pageInfo;
  const totalItems = info.totalItems;
  // The generated PageInfo marks page/pageSize optional. Offset responses may
  // legitimately omit them, so fall back to the page the caller requested and
  // only validate a value the server actually returned.
  const page = pageNumber(info.page, requested.page);
  const pageSize = pageNumber(info.pageSize, requested.pageSize);
  if (info.mode !== 'offset' || typeof totalItems !== 'string' || !/^(0|[1-9]\d*)$/u.test(totalItems)
    || BigInt(totalItems) > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce page metadata is malformed');
  }
  const items: T[] = [];
  for (const item of normalized.items) {
    if (!isItem(item)) throw invalidItem();
    items.push(item);
  }
  const total = Number(totalItems);
  return { items, total, page, pageSize };
}

function readItem<T>(value: unknown, isItem: (item: unknown) => item is T): T {
  const normalized = normalizeWireValue(value);
  if (!isItem(normalized)) throw invalidItem();
  return normalized;
}

function requestOptions(signal: AbortSignal | undefined): { signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

function optionalReviewText(value: string | undefined, field: string, maxLength: number, multiline: boolean): string | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim();
  if (normalized.length === 0) return undefined;
  const supported = multiline
    ? !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u.test(normalized)
    : /^[\x21-\x7E]+$/u.test(normalized);
  if (normalized.length > maxLength || !supported) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', `${field} must be ${maxLength} characters or fewer with supported characters`);
  }
  return normalized;
}

function isTeamSubscription(value: unknown): value is AdminTeamSubscriptionItem {
  return isRecord(value)
    && typeof value.subscriptionId === 'string' && typeof value.organizationId === 'string'
    && typeof value.planId === 'string'
    && requiredStatus(value, 'status', ['pending_activation', 'active', 'grace_period', 'expired', 'cancelled'])
    && typeof value.startsAt === 'string' && typeof value.expiresAt === 'string'
    && requiredAmount(value, 'seatsPurchased') && requiredAmount(value, 'seatsUsed') && requiredAmount(value, 'seatsAvailable')
    && requiredStatus(value, 'seatPolicy', ['strict', 'flex_overflow'])
    && typeof value.autoAssignSeat === 'boolean' && typeof value.ownerUserId === 'string'
    && (value.planName === undefined || value.planName === null || typeof value.planName === 'string');
}

function isMembershipPlan(value: unknown): value is AdminMembershipPlanItem {
  // Category/audience vocabularies are extensible by migration; require only
  // non-empty strings here and let the tenant-audience filter happen server-side.
  return isRecord(value)
    && typeof value.id === 'string' && typeof value.code === 'string' && typeof value.name === 'string'
    && typeof value.rank === 'string'
    && Array.isArray(value.benefits) && value.benefits.every((entry) => isRecord(entry))
    && Array.isArray(value.qualifications) && value.qualifications.every((entry) => isRecord(entry))
    && requiredAmount(value, 'giftQuota')
    && requiredStatus(value, 'status', ['active', 'inactive', 'disabled'])
    && typeof value.category === 'string' && value.category.length > 0
    && typeof value.audience === 'string' && value.audience.length > 0
    && requiredAmount(value, 'packageCount')
    && Array.isArray(value.billingCycles) && value.billingCycles.every((entry) => typeof entry === 'string');
}

const CAMPAIGN_STATUSES: readonly PromotionCampaignStatus[] = [
  'draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled', 'archived',
];

function isPromotionCampaign(value: unknown): value is PromotionCampaign {
  return isRecord(value)
    && typeof value.id === 'string' && typeof value.campaignNo === 'string'
    && typeof value.displayName === 'string'
    && typeof value.channelScope === 'string' && typeof value.audienceScope === 'string'
    && typeof value.startsAt === 'string'
    && requiredStatus(value, 'status', CAMPAIGN_STATUSES)
    && typeof value.version === 'string' && typeof value.updatedAt === 'string'
    && (value.campaignCode === undefined || value.campaignCode === null || typeof value.campaignCode === 'string')
    && (value.description === undefined || value.description === null || typeof value.description === 'string')
    && (value.endsAt === undefined || value.endsAt === null || typeof value.endsAt === 'string');
}

function isPromotionOffer(value: unknown): value is PromotionOffer {
  return isRecord(value)
    && typeof value.id === 'string' && typeof value.offerNo === 'string'
    && typeof value.offerType === 'string' && typeof value.displayName === 'string'
    && typeof value.audienceScope === 'string' && typeof value.combinability === 'string'
    && typeof value.goodsScope === 'string'
    && typeof value.priority === 'number' && Number.isFinite(value.priority)
    && typeof value.startsAt === 'string' && typeof value.updatedAt === 'string'
    && requiredStatus(value, 'status', ['active', 'disabled'])
    && typeof value.version === 'string';
}

function campaignBody(input: PromotionCampaignInput): PromotionCampaignRequest {
  const displayName = input.displayName.trim();
  if (displayName.length === 0 || displayName.length > 128) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'displayName is required and must be 128 characters or fewer');
  }
  const channelScope = filter(input.channelScope.trim(), 'channelScope', 64);
  const audienceScope = filter(input.audienceScope.trim(), 'audienceScope', 64);
  if (channelScope === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'channelScope is required');
  if (audienceScope === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'audienceScope is required');
  if (Number.isNaN(Date.parse(input.startsAt))) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'startsAt must be a valid date time');
  }
  if (input.endsAt !== undefined && input.endsAt !== null && Number.isNaN(Date.parse(input.endsAt))) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'endsAt must be a valid date time');
  }
  if (!CAMPAIGN_STATUSES.includes(input.status)) {
    throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported campaign status');
  }
  const description = input.description?.trim() ?? null;
  return {
    displayName,
    channelScope,
    audienceScope,
    startsAt: new Date(input.startsAt).toISOString(),
    endsAt: input.endsAt ? new Date(input.endsAt).toISOString() : null,
    description: description === '' ? null : description,
    campaignCode: input.campaignCode?.trim() ? input.campaignCode.trim() : null,
    status: input.status,
    ...(input.version === undefined ? {} : { version: input.version }),
  };
}

export function createEnterpriseAdminCommerceService(apis: EnterpriseAdminCommerceApis): EnterpriseAdminCommerceService {
  const run = async <T>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation();
    } catch (reason) {
      if (reason instanceof EnterpriseAdminCommerceError) throw reason;
      throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Commerce request failed', reason);
    }
  };
  const query = (input: CommerceQuery) => {
    if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
      throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
    }
    const q = filter(input.q, 'q', 128);
    const status = filter(input.status, 'status', 64);
    const providerCode = filter(input.providerCode, 'providerCode', 64);
    const orderId = filter(input.orderId, 'orderId', 128);
    const currencyCode = filter(input.currencyCode, 'currencyCode', 3);
    return {
      page: String(input.page), pageSize: String(input.pageSize),
      ...(q === undefined ? {} : { q }),
      ...(status === undefined ? {} : { status }),
      ...(input.scene === undefined ? {} : { scene: input.scene }),
      ...(providerCode === undefined ? {} : { providerCode }),
      ...(orderId === undefined ? {} : { orderId }),
      ...(currencyCode === undefined ? {} : { currencyCode }),
    };
  };
  const isStatus = <T extends string>(value: string, statuses: readonly T[]): value is T =>
    statuses.some((candidate) => candidate === value);
  const attemptStatuses = ['created', 'pending', 'processing', 'succeeded', 'failed', 'canceled', 'closed'] as const;
  const refundStatuses = ['submitted', 'processing', 'succeeded', 'failed', 'closed'] as const;
  const attemptQuery = (input: CommerceQuery) => {
    const { status, ...params } = query(input);
    const validatedStatus = status === undefined ? undefined
      : isStatus(status, attemptStatuses) ? status : undefined;
    if (status !== undefined && validatedStatus === undefined) {
      throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported payment attempt status');
    }
    return { ...params, page: input.page, pageSize: input.pageSize, ...(validatedStatus === undefined ? {} : { status: validatedStatus }) };
  };
  const refundQuery = (input: CommerceQuery) => {
    const { status, ...params } = query(input);
    const validatedStatus = status === undefined ? undefined
      : isStatus(status, refundStatuses) ? status : undefined;
    if (status !== undefined && validatedStatus === undefined) {
      throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported refund status');
    }
    return { ...params, page: input.page, pageSize: input.pageSize, ...(validatedStatus === undefined ? {} : { status: validatedStatus }) };
  };
  const orderRefundQuery = (input: CommerceQuery) => {
    if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
      throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
    }
    // This generated list supports only status/page/page_size. Do not send
    // order/payment search parameters that the backend does not declare.
    const status = input.status === undefined ? undefined : filter(input.status, 'status', 64);
    return { page: input.page, pageSize: input.pageSize, ...(status === undefined ? {} : { status }) };
  };
  return {
    async listOrders(input) {
      return run(async () => readPage(await apis.orders.list(query(input), requestOptions(input.signal)), isOrderSummary, input));
    },
    async retrieveOrder(orderId, signal) {
      const id = filter(orderId, 'orderId', 128);
      if (id === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'orderId is required');
      return run(async () => readItem(await apis.orders.retrieve(id, requestOptions(signal)), isOrderDetail));
    },
    async listOrderEvents(orderId, input) {
      const id = filter(orderId, 'orderId', 128);
      if (id === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'orderId is required');
      return run(async () => readPage(await apis.orders.events.list(id, query(input), requestOptions(input.signal)), isOrderEvent, input));
    },
    async listOrderRefundRequests(input) {
      return run(async () => readPage(await apis.orderRefundRequests.list(orderRefundQuery(input), requestOptions(input.signal)), isOrderRefundRequest, input));
    },
    async reviewOrderRefundRequest(id, action, input) {
      const requestId = filter(id.trim(), 'refundRequestId', 128);
      const idempotencyKey = filter(input.idempotencyKey.trim(), 'idempotencyKey', 128);
      if (requestId === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'refundRequestId is required');
      if (idempotencyKey === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'idempotencyKey is required');
      if (!['approve', 'reject', 'retry'].includes(action)) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported refund review action');
      }
      const reasonCode = optionalReviewText(input.reasonCode, 'reasonCode', 64, true);
      const reviewComment = optionalReviewText(input.reviewComment, 'reviewComment', 1000, true);
      if (action === 'reject' && reasonCode === undefined && reviewComment === undefined) {
        // The backend accepts either field, but a visible rejection reason is
        // required by this console for an auditable operator decision.
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'A rejection reason or review comment is required');
      }
      const body = {
        ...(reasonCode === undefined ? {} : { reasonCode }),
        ...(reviewComment === undefined ? {} : { reviewComment }),
      };
      await run(async () => {
        const params = { idempotencyKey };
        if (action === 'approve') await apis.orderRefundRequests.approve(requestId, params, body);
        else if (action === 'reject') await apis.orderRefundRequests.reject(requestId, params, body);
        else await apis.orderRefundRequests.retry(requestId, params, body);
      });
    },
    async listPaymentAttempts(input) {
      return run(async () => readPage(await apis.attempts.list(attemptQuery(input), requestOptions(input.signal)), isPaymentAttempt, input));
    },
    async listRefunds(input) {
      return run(async () => readPage(await apis.refunds.list(refundQuery(input), requestOptions(input.signal)), isRefund, input));
    },
    membershipsAvailable: apis.memberships !== undefined,
    promotionsAvailable: apis.promotions !== undefined,
    async listTeamSubscriptions(input) {
      const memberships = apis.memberships;
      if (memberships === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Membership service is not configured');
      }
      if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
      }
      // Tenant scope is resolved by the server from the verified credential;
      // the console deliberately never sends organizationId (tenant-identity standard).
      const q = filter(input.q, 'q', 128);
      const status = filter(input.status, 'status', 64);
      const planId = filter(input.planId, 'planId', 128);
      const validatedStatus = status === undefined ? undefined
        : isStatus(status, ['pending_activation', 'active', 'grace_period', 'expired', 'cancelled']) ? status : undefined;
      if (status !== undefined && validatedStatus === undefined) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported team subscription status');
      }
      return run(async () => readPage(await memberships.teamSubscriptions.list({
        page: input.page,
        pageSize: input.pageSize,
        ...(q === undefined ? {} : { q }),
        ...(validatedStatus === undefined ? {} : { status: validatedStatus }),
        ...(planId === undefined ? {} : { planId }),
      }, requestOptions(input.signal)), isTeamSubscription, input));
    },
    async listMembershipPlans(input) {
      const memberships = apis.memberships;
      if (memberships === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Membership service is not configured');
      }
      if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
      }
      // Only the team catalog is enterprise-console scope. Other audiences
      // (personal/angel/board) are platform catalogs and are never requested.
      const category = filter(input.q, 'category', 64);
      const status = filter(input.status, 'status', 64);
      return run(async () => readPage(await memberships.plans.list({
        page: input.page,
        pageSize: input.pageSize,
        audience: 'team',
        ...(category === undefined ? {} : { category: category as AdminMembershipPlanItem['category'] }),
        ...(status === undefined ? {} : { status }),
      }, requestOptions(input.signal)), isMembershipPlan, input));
    },
    async listPromotionCampaigns(input) {
      const promotions = apis.promotions;
      if (promotions === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Promotion service is not configured');
      }
      if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
      }
      const q = filter(input.q, 'q', 128);
      const status = filter(input.status, 'status', 64);
      const validatedStatus = status === undefined ? undefined
        : isStatus(status, CAMPAIGN_STATUSES) ? status : undefined;
      if (status !== undefined && validatedStatus === undefined) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported campaign status');
      }
      return run(async () => readPage(await promotions.campaigns.list({
        page: input.page,
        pageSize: input.pageSize,
        ...(q === undefined ? {} : { q }),
        ...(validatedStatus === undefined ? {} : { status: validatedStatus }),
      }, requestOptions(input.signal)), isPromotionCampaign, input));
    },
    async createPromotionCampaign(input) {
      const promotions = apis.promotions;
      if (promotions === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Promotion service is not configured');
      }
      const body = campaignBody(input);
      return run(async () => readItem(await promotions.campaigns.create(body), isPromotionCampaign));
    },
    async updatePromotionCampaign(id, input) {
      const promotions = apis.promotions;
      if (promotions === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Promotion service is not configured');
      }
      const campaignId = filter(id.trim(), 'campaignId', 128);
      if (campaignId === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'campaignId is required');
      const body = campaignBody(input);
      return run(async () => readItem(await promotions.campaigns.update(campaignId, body), isPromotionCampaign));
    },
    async deletePromotionCampaign(id) {
      const promotions = apis.promotions;
      if (promotions === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Promotion service is not configured');
      }
      const campaignId = filter(id.trim(), 'campaignId', 128);
      if (campaignId === undefined) throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'campaignId is required');
      await run(async () => { await promotions.campaigns.delete(campaignId); });
    },
    async listPromotionOffers(input) {
      const promotions = apis.promotions;
      if (promotions === undefined) {
        throw new EnterpriseAdminCommerceError('REQUEST_FAILED', 'Promotion service is not configured');
      }
      if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 200) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'page and pageSize must be within 1..200');
      }
      const q = filter(input.q, 'q', 128);
      const status = filter(input.status, 'status', 64);
      const validatedStatus = status === undefined ? undefined
        : isStatus(status, ['active', 'disabled']) ? status : undefined;
      if (status !== undefined && validatedStatus === undefined) {
        throw new EnterpriseAdminCommerceError('VALIDATION_FAILED', 'Unsupported offer status');
      }
      return run(async () => readPage(await promotions.offers.list({
        page: input.page,
        pageSize: input.pageSize,
        ...(q === undefined ? {} : { q }),
        ...(validatedStatus === undefined ? {} : { status: validatedStatus }),
      }, requestOptions(input.signal)), isPromotionOffer, input));
    },
  };
}
