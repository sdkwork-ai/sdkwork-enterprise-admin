import type { AccountValueRequestResponse, SdkworkBackendClient as OrderClient, OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { SdkworkBackendClient as PaymentClient, PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';

export interface CommerceQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly status?: string;
  readonly scene?: OrderSummary['scene'];
  readonly providerCode?: string;
  readonly orderId?: string;
  readonly currencyCode?: string;
  readonly signal?: AbortSignal;
}

export interface CommercePage<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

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

export interface EnterpriseAdminCommerceApis {
  readonly orders: Pick<OrderClient['orders']['admin'], 'list' | 'retrieve'> & {
    readonly events: Pick<OrderClient['orders']['admin']['events'], 'list'>;
  };
  readonly orderRefundRequests: Pick<OrderClient['backend']['refundRequests'], 'list' | 'approve' | 'reject' | 'retry'>;
  readonly attempts: Pick<PaymentClient['payments']['attempts'], 'list'>;
  readonly refunds: Pick<PaymentClient['payments']['refunds'], 'list'>;
}

export interface EnterpriseAdminCommerceService {
  listOrders(query: CommerceQuery): Promise<CommercePage<OrderSummary>>;
  retrieveOrder(orderId: string, signal?: AbortSignal): Promise<OrderDetail>;
  listOrderEvents(orderId: string, query: CommerceQuery): Promise<CommercePage<OrderEvent>>;
  listOrderRefundRequests(query: CommerceQuery): Promise<CommercePage<OrderRefundRequest>>;
  reviewOrderRefundRequest(
    id: string,
    action: OrderRefundReviewAction,
    input: ReviewOrderRefundRequestInput,
  ): Promise<void>;
  listPaymentAttempts(query: CommerceQuery): Promise<CommercePage<PaymentAttempt>>;
  listRefunds(query: CommerceQuery): Promise<CommercePage<Refund>>;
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

function isOrderDetail(value: unknown): value is OrderDetail {
  return isOrderSummary(value) && isRecord(value) && Array.isArray(value.items) && value.items.every(isOrderItem)
    && (value.refundStatus === undefined || requiredStatus(value, 'refundStatus', ['refunding', 'refunded', 'refund_failed', 'reconciliation_required']))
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
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce page metadata is malformed');
  }
  return value;
}

function readPage<T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
  requested: { readonly page: number; readonly pageSize: number },
): CommercePage<T> {
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.pageInfo)) {
    throw new EnterpriseAdminCommerceError('INVALID_RESPONSE', 'Commerce page is malformed');
  }
  const info = value.pageInfo;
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
  for (const item of value.items) {
    if (!isItem(item)) throw invalidItem();
    items.push(item);
  }
  const total = Number(totalItems);
  return { items, total, page, pageSize };
}

function readItem<T>(value: unknown, isItem: (item: unknown) => item is T): T {
  if (!isItem(value)) throw invalidItem();
  return value;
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
  };
}
