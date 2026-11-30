import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import type { OrderDetail, OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';
import { commerceMessages, formatCommerceText } from '../i18n.ts';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
  type CommercePage,
  type CommerceQuery,
  type EnterpriseAdminCommerceService,
} from '../services/commerceService.ts';

export interface CommercePageProps {
  readonly service: EnterpriseAdminCommerceService;
  readonly locale: ConsoleLocale;
}

type Tab = 'orders' | 'attempts' | 'refunds';
type LoadState = { readonly status: 'loading' } | { readonly status: 'ready' } | { readonly status: 'error'; readonly reason: unknown };
const PAGE_SIZE = 20;
const EVENT_PAGE_SIZE = 50;
const STATUSES: Readonly<Record<Tab, readonly string[]>> = {
  orders: ['pending_payment', 'paid', 'cancelled', 'closed', 'refunded'],
  attempts: ['created', 'pending', 'processing', 'succeeded', 'failed', 'canceled', 'closed'],
  refunds: ['submitted', 'processing', 'succeeded', 'failed', 'closed'],
};

export function CommercePage({ service, locale }: CommercePageProps) {
  const messages = commerceMessages(locale);
  const titleId = useId();
  const [tab, setTab] = useState<Tab>('orders');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [orders, setOrders] = useState<CommercePage<OrderSummary> | null>(null);
  const [attempts, setAttempts] = useState<CommercePage<PaymentAttempt> | null>(null);
  const [refunds, setRefunds] = useState<CommercePage<Refund> | null>(null);
  const [selected, setSelected] = useState<OrderSummary | null>(null);
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [events, setEvents] = useState<CommercePage<OrderEvent> | null>(null);
  const [detailState, setDetailState] = useState<LoadState | null>(null);
  const [eventsState, setEventsState] = useState<LoadState | null>(null);
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsRevision, setEventsRevision] = useState(0);
  const request = useRef(0);
  const detailRequest = useRef(0);
  const eventsRequest = useRef(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const current = ++request.current;
    setState({ status: 'loading' });
    const query: CommerceQuery = {
      page, pageSize: PAGE_SIZE,
      ...(keyword.trim() ? { q: keyword.trim() } : {}),
      ...(status ? { status } : {}),
    };
    const operation = tab === 'orders' ? service.listOrders(query)
      : tab === 'attempts' ? service.listPaymentAttempts(query) : service.listRefunds(query);
    void operation.then((result) => {
      if (current !== request.current) return;
      if (tab === 'orders') setOrders(result as CommercePage<OrderSummary>);
      else if (tab === 'attempts') setAttempts(result as CommercePage<PaymentAttempt>);
      else setRefunds(result as CommercePage<Refund>);
      setState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === request.current) setState({ status: 'error', reason });
    });
  }, [keyword, page, revision, service, status, tab]);

  useEffect(() => {
    const current = ++detailRequest.current;
    setDetail(null);
    setEventsPage(1);
    if (selected === null) { setDetailState(null); return; }
    setDetailState({ status: 'loading' });
    void service.retrieveOrder(selected.orderId).then((result) => {
      if (current === detailRequest.current) { setDetail(result); setDetailState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current === detailRequest.current) setDetailState({ status: 'error', reason });
    });
  }, [selected, service]);

  useEffect(() => {
    const current = ++eventsRequest.current;
    setEvents(null);
    setEventsState(null);
    if (selected === null) return;
    setEventsState({ status: 'loading' });
    void service.listOrderEvents(selected.orderId, { page: eventsPage, pageSize: EVENT_PAGE_SIZE }).then((result) => {
      if (current === eventsRequest.current) { setEvents(result); setEventsState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current === eventsRequest.current) { setEvents(null); setEventsState({ status: 'error', reason }); }
    });
  }, [eventsPage, eventsRevision, selected, service]);

  const changeTab = (next: Tab): void => { setTab(next); setPage(1); setStatus(''); setSelected(null); };
  const currentPage = tab === 'orders' ? orders : tab === 'attempts' ? attempts : refunds;
  const totalPages = Math.max(1, Math.ceil((currentPage?.total ?? 0) / PAGE_SIZE));
  const eventTotalPages = Math.max(1, Math.ceil((events?.total ?? 0) / EVENT_PAGE_SIZE));
  const failure = state.status === 'error' ? state.reason : null;
  const failureCode = failure instanceof EnterpriseAdminCommerceError ? failure.code : null;

  return (
    <div className="ea-page-stack ea-commerce-page">
      <section className="ea-page-intro"><p className="ea-eyebrow">{messages.eyebrow}</p><h2 id={titleId}>{messages.title}</h2><p>{messages.description}</p></section>
      <div className="ea-tabs" role="tablist" aria-label={messages.title}>
        {(['orders', 'attempts', 'refunds'] as const).map((value) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => changeTab(value)}>{messages[value]}</button>)}
      </div>
      <section className="ea-panel ea-table-panel" aria-labelledby={titleId}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field"><input value={keyword} aria-label={messages.search} placeholder={messages.search} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} /></label>
          <label className="ea-select-field">{messages.status}<select aria-label={messages.status} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{messages.allStatuses}</option>{STATUSES[tab].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <span className="ea-toolbar-spacer" /><span className="ea-muted">{formatCommerceText(messages.total, { total: currentPage?.total ?? 0 })}</span>
        </div>
        {state.status === 'loading' ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}
        {state.status === 'error' ? <div className="ea-message is-error" role="alert"><strong>{failureCode === 'VALIDATION_FAILED' ? messages.validation : failureCode === 'INVALID_RESPONSE' ? messages.invalid : messages.error}</strong><button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button></div> : null}
        {state.status === 'ready' && currentPage?.items.length === 0 ? <div className="ea-table-state"><strong>{messages.empty}</strong></div> : null}
        {state.status === 'ready' && currentPage !== null && currentPage.items.length > 0 ? <div className="ea-table-scroll">
          {tab === 'orders' ? <OrderTable rows={orders?.items ?? []} messages={messages} locale={locale} onSelect={setSelected} /> : null}
          {tab === 'attempts' ? <AttemptTable rows={attempts?.items ?? []} messages={messages} locale={locale} /> : null}
          {tab === 'refunds' ? <RefundTable rows={refunds?.items ?? []} messages={messages} locale={locale} /> : null}
        </div> : null}
        <div className="ea-pagination"><button className="ea-button" type="button" disabled={page <= 1 || state.status === 'loading'} onClick={() => setPage((value) => value - 1)}>{messages.previous}</button><span>{formatCommerceText(messages.page, { page, totalPages })}</span><button className="ea-button" type="button" disabled={page >= totalPages || state.status === 'loading'} onClick={() => setPage((value) => value + 1)}>{messages.next}</button></div>
      </section>
      {selected !== null ? <section className="ea-panel" aria-label={messages.detail}>
        <div className="ea-seat-consumption-heading"><div><h3>{messages.detail}</h3><p>{selected.orderSn}</p></div><button className="ea-button" type="button" onClick={() => setSelected(null)}>{messages.close}</button></div>
        {detailState?.status === 'loading' ? <p role="status">{messages.loading}</p> : null}
        {detailState?.status === 'error' ? <div className="ea-message is-error" role="alert"><strong>{messages.error}</strong><button className="ea-button" type="button" onClick={() => setSelected({ ...selected })}>{messages.retry}</button></div> : null}
        {detail !== null ? <>
          <dl className="ea-seat-consumption-metrics"><div><dt>{messages.amount}</dt><dd>{formatMoney(detail.totalAmount, detail.currencyCode, locale, messages.minorUnits)}</dd></div><div><dt>{messages.paid}</dt><dd>{formatMoney(detail.paidAmount, detail.currencyCode, locale, messages.minorUnits)}</dd></div><div><dt>{messages.status}</dt><dd>{detail.statusName}</dd></div><div><dt>{messages.refundStatus}</dt><dd>{formatRefundStatus(detail.refundStatus, messages)}</dd></div><div><dt>{messages.outTradeNo}</dt><dd>{detail.outTradeNo ?? '—'}</dd></div><div><dt>{messages.transactionId}</dt><dd>{detail.transactionId ?? '—'}</dd></div></dl>
          {detail.refundStatus === 'reconciliation_required' ? <div className="ea-message is-warning" role="alert"><p>{messages.refundReconciliationNotice}</p></div> : null}
          <h4>{messages.items}</h4><ul>{detail.items.map((item) => <li key={item.id}>{item.productName} × {item.quantity} — {formatMoney(item.totalAmount, detail.currencyCode, locale, messages.minorUnits)}</li>)}</ul>
          <h4>{messages.events}</h4>
          {eventsState?.status === 'loading' ? <p role="status">{messages.loading}</p> : null}
          {eventsState?.status === 'error' ? <div className="ea-message is-error" role="alert"><strong>{messages.error}</strong><button className="ea-button" type="button" onClick={() => setEventsRevision((value) => value + 1)}>{messages.retry}</button></div> : null}
          {eventsState?.status === 'ready' ? events === null || events.items.length === 0 ? <p>{messages.noEvents}</p> : <ul>{events.items.map((event) => <li key={event.id}>{event.createdAt} · {event.eventType} · {event.fromStatus ?? '—'} → {event.toStatus} · {event.actorType}{event.actorId ? ` (${event.actorId})` : ''}{event.message ? ` · ${event.message}` : ''}</li>)}</ul> : null}
          {events !== null && events.total > EVENT_PAGE_SIZE ? <div className="ea-pagination"><button className="ea-button" type="button" disabled={eventsPage <= 1 || eventsState?.status === 'loading'} onClick={() => setEventsPage((value) => value - 1)}>{messages.previous}</button><span>{formatCommerceText(messages.page, { page: eventsPage, totalPages: eventTotalPages })}</span><button className="ea-button" type="button" disabled={eventsPage >= eventTotalPages || eventsState?.status === 'loading'} onClick={() => setEventsPage((value) => value + 1)}>{messages.next}</button></div> : null}
        </> : null}
      </section> : null}
    </div>
  );
}

type Messages = ReturnType<typeof commerceMessages>;

function formatRefundStatus(status: OrderDetail['refundStatus'], messages: Messages): string {
  return status === undefined ? '—' : messages[status];
}

function formatMoney(amount: string | undefined, currency: string | undefined, locale: ConsoleLocale, minorUnits: string): string {
  if (amount === undefined) return '—';
  if (currency === undefined) return `${amount} ${minorUnits}`;
  const localeTag = locale === 'zh-CN' ? 'zh-CN' : 'en-US';
  const parts = new Intl.NumberFormat(localeTag).formatToParts(1000.1);
  const group = parts.find((part) => part.type === 'group')?.value ?? ',';
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const exponent = ['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].includes(currency) ? 0
    : ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].includes(currency) ? 3 : 2;
  const divisor = 10n ** BigInt(exponent);
  const value = BigInt(amount);
  const whole = (value / divisor).toString().replace(/\B(?=(\d{3})+(?!\d))/gu, group);
  const fraction = exponent === 0 ? '' : decimal + (value % divisor).toString().padStart(exponent, '0');
  return `${currency} ${whole}${fraction}`;
}

function OrderTable({ rows, messages, locale, onSelect }: { readonly rows: readonly OrderSummary[]; readonly messages: Messages; readonly locale: ConsoleLocale; readonly onSelect: (row: OrderSummary) => void }) {
  return <table className="ea-table" aria-label={messages.orders}><thead><tr>{[messages.orderNo, messages.subject, messages.scene, messages.amount, messages.paid, messages.status, messages.createdAt, messages.detail].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.orderId}><td>{row.orderSn}</td><td>{row.subject}</td><td>{row.scene}</td><td>{formatMoney(row.totalAmount, row.currencyCode, locale, messages.minorUnits)}</td><td>{formatMoney(row.paidAmount, row.currencyCode, locale, messages.minorUnits)}</td><td>{row.statusName}</td><td>{row.createdAt}</td><td><button type="button" className="ea-text-button" onClick={() => onSelect(row)}>{messages.detail}</button></td></tr>)}</tbody></table>;
}

function AttemptTable({ rows, messages, locale }: { readonly rows: readonly PaymentAttempt[]; readonly messages: Messages; readonly locale: ConsoleLocale }) {
  return <table className="ea-table" aria-label={messages.attempts}><thead><tr>{[messages.attemptNo, messages.paymentIntent, messages.provider, messages.providerAccount, messages.amount, messages.currency, messages.status, messages.transactionId, messages.paidAt].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? row.paymentIntentId ?? index}><td>{row.attemptNo ?? '—'}</td><td>{row.paymentIntentId ?? messages.unavailableId}</td><td>{row.providerCode ?? '—'}</td><td>{row.channelId ?? '—'}</td><td>{formatMoney(row.amount, row.currencyCode, locale, messages.minorUnits)}</td><td>{row.currencyCode ?? '—'}</td><td>{row.status ?? '—'}</td><td>{row.providerTransactionId ?? '—'}</td><td>{row.paidAt ?? '—'}</td></tr>)}</tbody></table>;
}

function RefundTable({ rows, messages, locale }: { readonly rows: readonly Refund[]; readonly messages: Messages; readonly locale: ConsoleLocale }) {
  return <table className="ea-table" aria-label={messages.refunds}><thead><tr>{[messages.refundNo, messages.orderNo, messages.refundAmount, messages.currency, messages.status, messages.provider, messages.reason, messages.requestedBy, messages.createdAt].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.refundNo}</td><td>{row.orderId}</td><td>{formatMoney(row.amount, row.currencyCode, locale, messages.minorUnits)}</td><td>{row.currencyCode}</td><td>{row.status}</td><td>{row.providerCode}</td><td>{row.reasonCode ?? '—'}</td><td>{row.requestedByType}{row.requestedBy ? ` (${row.requestedBy})` : ''}</td><td>{row.createdAt}</td></tr>)}</tbody></table>;
}

export { createEnterpriseAdminCommerceService };
