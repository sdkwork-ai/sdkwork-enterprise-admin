import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import type { OrderEvent, OrderSummary } from '@sdkwork/order-backend-sdk';
import type { PaymentAttempt, Refund } from '@sdkwork/payment-backend-sdk';
import type { AdminMembershipPlanItem, AdminTeamSubscriptionItem } from '@sdkwork/membership-backend-sdk';
import type { PromotionCampaign, PromotionOffer } from '@sdkwork/promotion-backend-sdk';
import {
  commerceSeatUsage,
  promotionCampaignStatusPresentation,
  teamSubscriptionStatusPresentation,
} from '../commerceFormat.ts';
import { commerceMessages, formatCommerceText } from '../i18n.ts';
import {
  formatCommerceDateTime,
  localizeOrderActorType,
  localizeOrderEventStatus,
  localizeOrderEventType,
  localizeOrderRefundStatus,
  localizeOrderScene,
  localizeOrderStatus,
  localizeOrderSubject,
} from '../labels.ts';
import { MembershipPlanCatalogDialog } from './MembershipPlanCatalogDialog.tsx';
import { OrderDetailDialog } from './OrderDetailDialog.tsx';
import { PromotionOfferCatalogDialog } from './PromotionOfferCatalogDialog.tsx';
import {
  createEnterpriseAdminCommerceService,
  EnterpriseAdminCommerceError,
  type CommerceOrderDetail,
  type CommercePage,
  type CommerceQuery,
  type EnterpriseAdminCommerceService,
  type OrderRefundRequest,
  type OrderRefundReviewAction,
  type PromotionCampaignInput,
  type PromotionCampaignStatus,
} from '../services/commerceService.ts';

export interface CommercePageProps {
  readonly service: EnterpriseAdminCommerceService;
  readonly locale: ConsoleLocale;
}

type Tab = 'orders' | 'attempts' | 'refunds' | 'refundRequests' | 'memberships' | 'promotions';
type LoadState = { readonly status: 'loading' } | { readonly status: 'ready' } | { readonly status: 'error'; readonly reason: unknown };
const PAGE_SIZE = 20;
const CATALOG_PAGE_SIZE = 200;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const STATUSES: Readonly<Record<Tab, readonly string[]>> = {
  orders: ['pending_payment', 'paid', 'cancelled', 'closed', 'refunded'],
  attempts: ['created', 'pending', 'processing', 'succeeded', 'failed', 'canceled', 'closed'],
  refunds: ['submitted', 'processing', 'succeeded', 'failed', 'closed'],
  // Actual Order lifecycle values; unknown values remain visible in rows even
  // though the server status filter cannot enumerate a future state here.
  refundRequests: ['requested', 'account_reversal_held', 'provider_refund_processing', 'provider_refund_failed', 'refunded', 'rejected'],
  memberships: ['pending_activation', 'active', 'grace_period', 'expired', 'cancelled'],
  promotions: ['draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled', 'archived'],
};
const CAMPAIGN_STATUSES: readonly PromotionCampaignStatus[] = [
  'draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled', 'archived',
];
const REFUND_STATUS_KEYS = [
  'requested', 'account_reversal_held', 'provider_refund_processing', 'provider_refund_failed',
  'refunded', 'rejected',
] as const;
const REVIEWABLE_REQUEST_STATUSES: Readonly<Record<string, readonly OrderRefundReviewAction[]>> = {
  // service/account_value_request_execution.rs: requested starts the explicit
  // approve/reject path; rejection is allowed before money movement completes.
  requested: ['approve', 'reject'],
  // A deterministic/failed provider outcome has already released the account
  // hold. Retry creates a fresh hold; reject is permitted by the backend for
  // every non-refunded/non-paid-out request and records the audit reason.
  provider_refund_failed: ['reject', 'retry'],
  // Deliberately read-only: provider_refund_processing and
  // account_reversal_held can describe an in-flight PSP/ledger call after a
  // crash. Coupon/membership compensation failures remain in
  // provider_refund_processing and are only audit-event stages, not statuses.
  // This surface has no retrieve operation to prove completion.
};

export function CommercePage({ service, locale }: CommercePageProps) {
  const messages = commerceMessages(locale);
  const titleId = useId();
  const detailTitleId = useId();
  const [tab, setTab] = useState<Tab>('orders');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [orders, setOrders] = useState<CommercePage<OrderSummary> | null>(null);
  const [attempts, setAttempts] = useState<CommercePage<PaymentAttempt> | null>(null);
  const [refunds, setRefunds] = useState<CommercePage<Refund> | null>(null);
  const [refundRequests, setRefundRequests] = useState<CommercePage<OrderRefundRequest> | null>(null);
  const [subscriptions, setSubscriptions] = useState<CommercePage<AdminTeamSubscriptionItem> | null>(null);
  const [campaigns, setCampaigns] = useState<CommercePage<PromotionCampaign> | null>(null);
  const [plans, setPlans] = useState<CommercePage<AdminMembershipPlanItem> | null>(null);
  const [plansState, setPlansState] = useState<LoadState>({ status: 'loading' });
  const [plansOpen, setPlansOpen] = useState(false);
  const [plansRevision, setPlansRevision] = useState(0);
  const [offers, setOffers] = useState<CommercePage<PromotionOffer> | null>(null);
  const [offersState, setOffersState] = useState<LoadState>({ status: 'loading' });
  const [offersOpen, setOffersOpen] = useState(false);
  const [offersRevision, setOffersRevision] = useState(0);
  const [campaignDialog, setCampaignDialog] = useState<{ readonly campaign: PromotionCampaign | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromotionCampaign | null>(null);
  const [review, setReview] = useState<{ readonly request: OrderRefundRequest; readonly action: OrderRefundReviewAction } | null>(null);
  const [selected, setSelected] = useState<OrderSummary | null>(null);
  const [detail, setDetail] = useState<CommerceOrderDetail | null>(null);
  const [events, setEvents] = useState<CommercePage<OrderEvent> | null>(null);
  const [detailState, setDetailState] = useState<LoadState | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const [eventsState, setEventsState] = useState<LoadState | null>(null);
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsPageSize, setEventsPageSize] = useState(PAGE_SIZE);
  const [eventsRevision, setEventsRevision] = useState(0);
  const request = useRef(0);
  const detailRequest = useRef(0);
  const eventsRequest = useRef(0);
  const listLoadedKey = useRef('');
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const loadKey = `${tab}:${appliedKeyword}:${page}:${pageSize}:${status}:${revision}`;
    if (listLoadedKey.current === loadKey) {
      setState({ status: 'ready' });
      return;
    }
    const current = ++request.current;
    setState({ status: 'loading' });
    const query: CommerceQuery = {
      page, pageSize,
      // Order refund list has no q parameter; the service ignores keyword only
      // for this tab rather than sending an undeclared query key.
      ...(tab !== 'refundRequests' && appliedKeyword ? { q: appliedKeyword } : {}),
      ...(status ? { status } : {}),
    };
    const operation = tab === 'orders' ? service.listOrders(query)
      : tab === 'attempts' ? service.listPaymentAttempts(query)
        : tab === 'refunds' ? service.listRefunds(query)
          : tab === 'refundRequests' ? service.listOrderRefundRequests(query)
            : tab === 'memberships' ? service.listTeamSubscriptions(query)
              : service.listPromotionCampaigns(query);
    void operation.then((result) => {
      if (current !== request.current) return;
      if (tab === 'orders') setOrders(result as CommercePage<OrderSummary>);
      else if (tab === 'attempts') setAttempts(result as CommercePage<PaymentAttempt>);
      else if (tab === 'refunds') setRefunds(result as CommercePage<Refund>);
      else if (tab === 'refundRequests') setRefundRequests(result as CommercePage<OrderRefundRequest>);
      else if (tab === 'memberships') setSubscriptions(result as CommercePage<AdminTeamSubscriptionItem>);
      else setCampaigns(result as CommercePage<PromotionCampaign>);
      listLoadedKey.current = loadKey;
      setState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === request.current) setState({ status: 'error', reason });
    });
  }, [appliedKeyword, page, pageSize, revision, service, status, tab]);

  useEffect(() => {
    const current = ++detailRequest.current;
    setDetail(null);
    if (selected === null) { setDetailState(null); return; }
    setDetailState({ status: 'loading' });
    void service.retrieveOrder(selected.orderId).then((result) => {
      if (current === detailRequest.current) { setDetail(result); setDetailState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current === detailRequest.current) setDetailState({ status: 'error', reason });
    });
  }, [detailRevision, selected, service]);

  useEffect(() => {
    const current = ++eventsRequest.current;
    setEvents(null);
    setEventsState(null);
    if (selected === null) return;
    setEventsState({ status: 'loading' });
    void service.listOrderEvents(selected.orderId, { page: eventsPage, pageSize: eventsPageSize }).then((result) => {
      if (current === eventsRequest.current) { setEvents(result); setEventsState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current === eventsRequest.current) { setEvents(null); setEventsState({ status: 'error', reason }); }
    });
  }, [eventsPage, eventsPageSize, eventsRevision, selected, service]);

  useEffect(() => {
    if (!plansOpen) return;
    let current = true;
    setPlansState({ status: 'loading' });
    void service.listMembershipPlans({ page: 1, pageSize: CATALOG_PAGE_SIZE }).then((result) => {
      if (current) { setPlans(result); setPlansState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current) setPlansState({ status: 'error', reason });
    });
    return () => { current = false; };
  }, [plansOpen, plansRevision, service]);

  useEffect(() => {
    if (!offersOpen) return;
    let current = true;
    setOffersState({ status: 'loading' });
    void service.listPromotionOffers({ page: 1, pageSize: CATALOG_PAGE_SIZE }).then((result) => {
      if (current) { setOffers(result); setOffersState({ status: 'ready' }); }
    }).catch((reason: unknown) => {
      if (current) setOffersState({ status: 'error', reason });
    });
    return () => { current = false; };
  }, [offersOpen, offersRevision, service]);

  const changeTab = (next: Tab): void => {
    setTab(next);
    setPage(1);
    setStatus('');
    setSelected(null);
    setReview(null);
    setPlansOpen(false);
    setOffersOpen(false);
  };
  const selectOrder = (order: OrderSummary): void => {
    setSelected(order);
    setEventsPage(1);
  };
  const availableTabs: readonly Tab[] = [
    'orders', 'attempts', 'refunds', 'refundRequests',
    ...(service.membershipsAvailable ? ['memberships' as const] : []),
    ...(service.promotionsAvailable ? ['promotions' as const] : []),
  ];
  // WAI-ARIA tab strip: arrows move focus and selection together, roving tabindex.
  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = tabs.findIndex((item) => item.getAttribute('aria-selected') === 'true');
    if (current < 0 || tabs.length === 0) return;
    const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
        : event.key === 'Home' ? 0 : tabs.length - 1;
    tabs[next]?.focus();
    tabs[next]?.click();
  };
  const currentPage = tab === 'orders' ? orders
    : tab === 'attempts' ? attempts
      : tab === 'refunds' ? refunds
        : tab === 'refundRequests' ? refundRequests
          : tab === 'memberships' ? subscriptions : campaigns;
  const totalPages = Math.max(1, Math.ceil((currentPage?.total ?? 0) / (currentPage?.pageSize ?? pageSize)));
  const eventTotalPages = Math.max(1, Math.ceil((events?.total ?? 0) / (events?.pageSize ?? eventsPageSize)));
  const mainPages = [...new Set([1, page - 1, page, page + 1, totalPages])].filter((value) => value >= 1 && value <= totalPages).sort((left, right) => left - right);
  const eventPages = [...new Set([1, eventsPage - 1, eventsPage, eventsPage + 1, eventTotalPages])].filter((value) => value >= 1 && value <= eventTotalPages).sort((left, right) => left - right);
  const failure = state.status === 'error' ? state.reason : null;
  const failureCode = failure instanceof EnterpriseAdminCommerceError ? failure.code : null;
  const searchLabel = tab === 'memberships' ? messages.searchTeamSubscriptions
    : tab === 'promotions' ? messages.searchPromotions
      : messages.search;

  return (
    <div className="ea-page-stack ea-commerce-page ea-fill-page">
      <h2 id={titleId} className="ea-sr-only">{messages.title}</h2>
      <div className="ea-tabs ea-commerce-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {availableTabs.map((value) => <button key={value} id={`ea-commerce-tab-${value}`} type="button" role="tab" className={`ea-tab${tab === value ? ' is-active' : ''}`} tabIndex={tab === value ? 0 : -1} aria-selected={tab === value} aria-controls="ea-commerce-panel" onClick={() => changeTab(value)}>{messages[value]}</button>)}
      </div>
      <section id="ea-commerce-panel" className={`ea-panel ea-table-panel${tab === 'memberships' ? ' ea-commerce-memberships-panel' : tab === 'promotions' ? ' ea-commerce-promotions-panel' : ''}`} role="tabpanel" aria-labelledby={`ea-commerce-tab-${tab}`}>
        {tab === 'memberships' ? <header className="ea-commerce-section-header">
          <div>
            <h3>{messages.teamSubscriptions}</h3>
            <p>{messages.teamSubscriptionsHint}</p>
          </div>
          <button className="ea-button" type="button" aria-haspopup="dialog" onClick={() => setPlansOpen(true)}>{messages.planCatalog}</button>
        </header> : null}
        {tab === 'promotions' ? <header className="ea-commerce-section-header">
          <div>
            <h3>{messages.campaignManagement}</h3>
            <p>{messages.promotionsHint}</p>
          </div>
          <button className="ea-button" type="button" aria-haspopup="dialog" onClick={() => setOffersOpen(true)}>{messages.offerCatalog}</button>
        </header> : null}
        <div className="ea-table-toolbar">
          {tab === 'refundRequests'
            ? <span className="ea-muted">{messages.assetQuantity}</span>
            : <label className="ea-search-field"><input value={keyword} aria-label={searchLabel} placeholder={searchLabel} onChange={(event) => setKeyword(event.target.value)} /></label>}
          <label className="ea-select-field">{messages.status}<select aria-label={messages.status} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{messages.allStatuses}</option>{STATUSES[tab].map((value) => <option key={value} value={value}>{tab === 'orders' ? localizeOrderStatus(value, undefined, messages) : tab === 'memberships' ? teamSubscriptionStatusPresentation(value, messages).label : tab === 'promotions' ? promotionCampaignStatusPresentation(value, messages).label : tab === 'refundRequests' ? formatOrderRefundStatus(value, messages) : value}</option>)}</select></label>
          <span className="ea-toolbar-spacer" />
          {tab === 'promotions' ? <button className="ea-button is-primary" type="button" onClick={() => setCampaignDialog({ campaign: null })}>+ {messages.createCampaign}</button> : null}
          <span className="ea-muted">{formatCommerceText(messages.total, { total: currentPage?.total ?? 0 })}</span>
        </div>
        <div className="ea-commerce-list">
        {state.status === 'loading' ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}
        {state.status === 'error' ? <div className="ea-table-state"><div className="ea-message is-error" role="alert"><strong>{failureCode === 'VALIDATION_FAILED' ? messages.validation : failureCode === 'INVALID_RESPONSE' ? messages.invalid : messages.error}</strong><button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button></div></div> : null}
        {state.status === 'ready' && currentPage?.items.length === 0 ? <div className="ea-table-state"><strong>{messages.empty}</strong></div> : null}
        {state.status === 'ready' && currentPage !== null && currentPage.items.length > 0 ? <>
          {tab === 'orders' ? <OrderTable rows={orders?.items ?? []} messages={messages} locale={locale} onSelect={selectOrder} /> : null}
          {tab === 'attempts' ? <AttemptTable rows={attempts?.items ?? []} messages={messages} locale={locale} /> : null}
          {tab === 'refunds' ? <RefundTable rows={refunds?.items ?? []} messages={messages} locale={locale} /> : null}
          {tab === 'refundRequests' ? <OrderRefundRequestTable rows={refundRequests?.items ?? []} messages={messages} onReview={(request, action) => setReview({ request, action })} /> : null}
          {tab === 'memberships' ? <TeamSubscriptionTable rows={subscriptions?.items ?? []} messages={messages} locale={locale} /> : null}
          {tab === 'promotions' ? <CampaignTable rows={campaigns?.items ?? []} messages={messages} locale={locale} onEdit={(campaign) => setCampaignDialog({ campaign })} onDelete={setDeleteTarget} /> : null}
        </> : null}
        </div>
        <div className="ea-pagination"><span>{formatCommerceText(messages.total, { total: currentPage?.total ?? 0 })}</span><div className="ea-pagination-controls"><label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={state.status === 'loading'} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size} {messages.perPage}</option>)}</select></label><button className="ea-button" type="button" disabled={page <= 1 || state.status === 'loading'} onClick={() => setPage((value) => value - 1)}>{messages.previous}</button><div className="ea-pagination-pages">{mainPages.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (mainPages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={state.status === 'loading'} onClick={() => setPage(value)}>{value}</button></span>)}</div><span>{formatCommerceText(messages.page, { page, totalPages })}</span><button className="ea-button" type="button" disabled={page >= totalPages || state.status === 'loading'} onClick={() => setPage((value) => value + 1)}>{messages.next}</button><form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(new FormData(event.currentTarget).get('page')); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) setPage(target); event.currentTarget.reset(); }}><input name="page" aria-label={messages.jumpToPage} inputMode="numeric" disabled={state.status === 'loading'} /><button className="ea-button" type="submit" disabled={state.status === 'loading'}>{messages.goToPage}</button></form></div></div>
      </section>
      {plansOpen ? <MembershipPlanCatalogDialog
        state={plansState.status}
        plans={plans}
        locale={locale}
        messages={messages}
        onRetry={() => setPlansRevision((value) => value + 1)}
        onClose={() => setPlansOpen(false)}
      /> : null}
      {offersOpen ? <PromotionOfferCatalogDialog
        state={offersState.status}
        offers={offers}
        locale={locale}
        messages={messages}
        onRetry={() => setOffersRevision((value) => value + 1)}
        onClose={() => setOffersOpen(false)}
      /> : null}
      {selected !== null ? <OrderDetailDialog titleId={detailTitleId} title={messages.detail} orderSn={selected.orderSn} closeLabel={messages.close} onClose={() => setSelected(null)}>
        {detailState?.status === 'loading' ? <p role="status">{messages.loading}</p> : null}
        {detailState?.status === 'error' ? <div className="ea-message is-error" role="alert"><strong>{messages.error}</strong><button className="ea-button" type="button" onClick={() => setDetailRevision((value) => value + 1)}>{messages.retry}</button></div> : null}
        {detail !== null ? <>
          <dl className="ea-seat-consumption-metrics"><div><dt>{messages.amount}</dt><dd>{formatMoney(detail.totalAmount, detail.currencyCode, locale, messages.minorUnits)}</dd></div><div><dt>{messages.paid}</dt><dd>{formatMoney(detail.paidAmount, detail.currencyCode, locale, messages.minorUnits)}</dd></div><div><dt>{messages.status}</dt><dd>{localizeOrderStatus(detail.status, detail.statusName, messages)}</dd></div><div><dt>{messages.refundStatus}</dt><dd>{localizeOrderRefundStatus(detail.refundStatus, messages)}</dd></div><div><dt>{messages.outTradeNo}</dt><dd>{detail.outTradeNo ?? '—'}</dd></div><div><dt>{messages.transactionId}</dt><dd>{detail.transactionId ?? '—'}</dd></div></dl>
          {detail.refundStatus === 'reconciliation_required' ? <div className="ea-message is-warning" role="alert"><p>{messages.refundReconciliationNotice}</p></div> : null}
          <h4>{messages.items}</h4><ul>{detail.items.map((item) => <li key={item.id}>{item.productName} × {item.quantity} — {formatMoney(item.totalAmount, detail.currencyCode, locale, messages.minorUnits)}</li>)}</ul>
          <h4>{messages.events}</h4>
          {eventsState?.status === 'loading' ? <p role="status">{messages.loading}</p> : null}
          {eventsState?.status === 'error' ? <div className="ea-message is-error" role="alert"><strong>{messages.error}</strong><button className="ea-button" type="button" onClick={() => setEventsRevision((value) => value + 1)}>{messages.retry}</button></div> : null}
          {eventsState?.status === 'ready' ? events === null || events.items.length === 0 ? <p>{messages.noEvents}</p> : <ul>{events.items.map((event) => <li key={event.id}>{formatCommerceDateTime(event.createdAt, locale)} · {localizeOrderEventType(event.eventType, messages)} · {localizeOrderEventStatus(event.fromStatus, messages)} → {localizeOrderEventStatus(event.toStatus, messages)} · {localizeOrderActorType(event.actorType, messages)}{event.actorId ? ` (${event.actorId})` : ''}{event.message ? ` · ${event.message}` : ''}</li>)}</ul> : null}
          {events !== null && events.total > eventsPageSize ? <div className="ea-pagination"><span>{formatCommerceText(messages.total, { total: events.total })}</span><div className="ea-pagination-controls"><label className="ea-page-size-field"><select aria-label={messages.perPage} value={eventsPageSize} disabled={eventsState?.status === 'loading'} onChange={(event) => { setEventsPageSize(Number(event.target.value)); setEventsPage(1); }}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size} {messages.perPage}</option>)}</select></label><button className="ea-button" type="button" disabled={eventsPage <= 1 || eventsState?.status === 'loading'} onClick={() => setEventsPage((value) => value - 1)}>{messages.previous}</button><div className="ea-pagination-pages">{eventPages.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (eventPages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === eventsPage ? ' is-active' : ''}`} type="button" aria-current={value === eventsPage ? 'page' : undefined} disabled={eventsState?.status === 'loading'} onClick={() => setEventsPage(value)}>{value}</button></span>)}</div><span>{formatCommerceText(messages.page, { page: eventsPage, totalPages: eventTotalPages })}</span><button className="ea-button" type="button" disabled={eventsPage >= eventTotalPages || eventsState?.status === 'loading'} onClick={() => setEventsPage((value) => value + 1)}>{messages.next}</button><form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(new FormData(event.currentTarget).get('page')); if (Number.isSafeInteger(target) && target >= 1 && target <= eventTotalPages) setEventsPage(target); event.currentTarget.reset(); }}><input name="page" aria-label={messages.jumpToPage} inputMode="numeric" disabled={eventsState?.status === 'loading'} /><button className="ea-button" type="submit" disabled={eventsState?.status === 'loading'}>{messages.goToPage}</button></form></div></div> : null}
        </> : null}
      </OrderDetailDialog> : null}
      {review !== null ? <RefundReviewDialog
        key={`${review.request.accountValueRequestId}:${review.action}`}
        request={review.request}
        action={review.action}
        messages={messages}
        service={service}
        onClose={() => setReview(null)}
        onSuccess={() => { setReview(null); showSuccessToast(messages.reviewSuccess); refresh(); }}
      /> : null}
      {campaignDialog !== null ? <CampaignDialog
        key={campaignDialog.campaign?.id ?? 'create'}
        campaign={campaignDialog.campaign}
        messages={messages}
        service={service}
        onClose={() => setCampaignDialog(null)}
        onSuccess={(notice) => { setCampaignDialog(null); showSuccessToast(notice); refresh(); }}
      /> : null}
      {deleteTarget !== null ? <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteTarget(null); }}>
        <section className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-label={messages.confirmDeleteCampaign}>
          <p>{messages.confirmDeleteCampaign}</p>
          <p>{deleteTarget.displayName} ({deleteTarget.campaignNo})</p>
          <div className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => setDeleteTarget(null)}>{messages.close}</button>
            <button className="ea-button is-primary" type="button" onClick={() => {
              const target = deleteTarget;
              setDeleteTarget(null);
              void service.deletePromotionCampaign(target.id).then(() => {
                showSuccessToast(messages.campaignDeleted);
                refresh();
              }).catch(() => showErrorToast(messages.error));
            }}>{messages.deleteCampaign}</button>
          </div>
        </section>
      </div> : null}
    </div>
  );
}

type Messages = ReturnType<typeof commerceMessages>;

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
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-orders-table" aria-label={messages.orders}><thead><tr>{[messages.orderNo, messages.subject, messages.scene, messages.amount, messages.paid, messages.status, messages.createdAt, messages.detail].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.orderId}><td>{row.orderSn}</td><td>{localizeOrderSubject(row.subject, messages)}</td><td>{localizeOrderScene(row.scene, messages)}</td><td>{formatMoney(row.totalAmount, row.currencyCode, locale, messages.minorUnits)}</td><td>{formatMoney(row.paidAmount, row.currencyCode, locale, messages.minorUnits)}</td><td>{localizeOrderStatus(row.status, row.statusName, messages)}</td><td><time dateTime={row.createdAt}>{formatCommerceDateTime(row.createdAt, locale)}</time></td><td><button type="button" className="ea-text-button" onClick={() => onSelect(row)}>{messages.detail}</button></td></tr>)}</tbody></table></div>;
}

function AttemptTable({ rows, messages, locale }: { readonly rows: readonly PaymentAttempt[]; readonly messages: Messages; readonly locale: ConsoleLocale }) {
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-attempts-table" aria-label={messages.attempts}><thead><tr>{[messages.attemptNo, messages.paymentIntent, messages.provider, messages.providerAccount, messages.amount, messages.currency, messages.status, messages.transactionId, messages.paidAt].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? row.paymentIntentId ?? index}><td>{row.attemptNo ?? '—'}</td><td className="ea-cell-wrap">{row.paymentIntentId ?? messages.unavailableId}</td><td>{row.providerCode ?? '—'}</td><td>{row.channelId ?? '—'}</td><td>{formatMoney(row.amount, row.currencyCode, locale, messages.minorUnits)}</td><td>{row.currencyCode ?? '—'}</td><td>{row.status ?? '—'}</td><td className="ea-cell-wrap">{row.providerTransactionId ?? '—'}</td><td>{row.paidAt ?? '—'}</td></tr>)}</tbody></table></div>;
}

function RefundTable({ rows, messages, locale }: { readonly rows: readonly Refund[]; readonly messages: Messages; readonly locale: ConsoleLocale }) {
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-refunds-table" aria-label={messages.refunds}><thead><tr>{[messages.refundNo, messages.orderNo, messages.refundAmount, messages.currency, messages.status, messages.provider, messages.reason, messages.requestedBy, messages.createdAt].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td className="ea-cell-wrap">{row.refundNo}</td><td className="ea-cell-wrap">{row.orderId}</td><td>{formatMoney(row.amount, row.currencyCode, locale, messages.minorUnits)}</td><td>{row.currencyCode}</td><td>{row.status}</td><td>{row.providerCode}</td><td>{row.reasonCode ?? '—'}</td><td>{row.requestedByType}{row.requestedBy ? ` (${row.requestedBy})` : ''}</td><td>{row.createdAt}</td></tr>)}</tbody></table></div>;
}

function formatOrderRefundStatus(status: string, messages: Messages): string {
  const known = REFUND_STATUS_KEYS.find((candidate) => candidate === status);
  return known === undefined ? status : messages[`status_${known}`];
}

function OrderRefundRequestTable({ rows, messages, onReview }: {
  readonly rows: readonly OrderRefundRequest[];
  readonly messages: Messages;
  readonly onReview: (request: OrderRefundRequest, action: OrderRefundReviewAction) => void;
}) {
  const headers = [messages.requestNo, messages.originalOrderId, messages.ownerUserId, messages.targetAsset, messages.assetQuantity, messages.status, messages.providerReference, messages.createdAt, messages.actions];
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-refund-requests-table" aria-label={messages.refundRequests}>
    <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map((row) => {
      const actions = REVIEWABLE_REQUEST_STATUSES[row.status] ?? [];
      return <tr key={row.accountValueRequestId}>
        <td>{row.requestNo}</td><td>{row.originalOrderId ?? '—'}</td><td>{row.ownerUserId}</td>
        <td>{row.targetAsset}</td>
        {/* Do not pass this quantity to formatMoney: it is an account asset amount. */}
        <td>{row.amount}{row.currencyCode ? ` ${row.currencyCode}` : ''}</td>
        <td>{formatOrderRefundStatus(row.status, messages)}</td><td>{row.providerReferenceId ?? '—'}</td><td>{row.createdAt ?? '—'}</td>
        <td><div className="ea-table-actions">
          {actions.includes('approve') ? <button className="ea-text-button" type="button" onClick={() => onReview(row, 'approve')}>{messages.approve}</button> : null}
          {actions.includes('reject') ? <button className="ea-text-button" type="button" onClick={() => onReview(row, 'reject')}>{messages.reject}</button> : null}
          {actions.includes('retry') ? <button className="ea-text-button" type="button" onClick={() => onReview(row, 'retry')}>{messages.reviewRetry}</button> : null}
          {actions.length === 0 ? <span className="ea-muted" title={row.status}>{messages.noActions}</span> : null}
        </div></td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function RefundReviewDialog({ request, action, messages, service, onClose, onSuccess }: {
  readonly request: OrderRefundRequest;
  readonly action: OrderRefundReviewAction;
  readonly messages: Messages;
  readonly service: EnterpriseAdminCommerceService;
  readonly onClose: () => void;
  readonly onSuccess: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const [reasonCode, setReasonCode] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [validationFailed, setValidationFailed] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  // Stable for the lifetime of this dialog. A failed explicit retry must replay
  // the same operation identity; opening a new intent mounts a new dialog/key.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const title = action === 'approve' ? messages.reviewTitleApprove : action === 'reject' ? messages.reviewTitleReject : messages.reviewTitleRetry;
  const confirmationLabel = action === 'approve' ? messages.approve : action === 'reject' ? messages.reject : messages.reviewRetry;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (submitting.current) return;
    const normalizedReason = reasonCode.trim();
    const normalizedComment = reviewComment.trim();
    if (action === 'reject' && normalizedReason.length === 0 && normalizedComment.length === 0) {
      setValidationFailed(true);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setValidationFailed(false);
    setActionFailed(false);
    void service.reviewOrderRefundRequest(request.accountValueRequestId, action, {
      ...(normalizedReason ? { reasonCode: normalizedReason } : {}),
      ...(normalizedComment ? { reviewComment: normalizedComment } : {}),
      idempotencyKey,
    }).then(() => onSuccess()).catch((reason: unknown) => {
      submitting.current = false;
      setBusy(false);
      if (reason instanceof EnterpriseAdminCommerceError && reason.code === 'VALIDATION_FAILED') setValidationFailed(true);
      else setActionFailed(true);
    });
  };

  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="ea-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <form onSubmit={submit}>
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{messages.reviewImpact}</p>
      <dl className="ea-seat-consumption-metrics">
        <div><dt>{messages.reviewRequest}</dt><dd>{request.requestNo}</dd></div>
        <div><dt>{messages.originalOrderId}</dt><dd>{request.originalOrderId ?? '—'}</dd></div>
        <div><dt>{messages.ownerUserId}</dt><dd>{request.ownerUserId}</dd></div>
        <div><dt>{messages.assetQuantity}</dt><dd>{request.amount} {request.targetAsset}</dd></div>
      </dl>
      <label className="ea-form-field"><span>{messages.reasonCode}</span><input value={reasonCode} maxLength={64} disabled={busy} placeholder={messages.reasonCodePlaceholder} onChange={(event) => { setReasonCode(event.target.value); setValidationFailed(false); }} /></label>
      <label className="ea-form-field"><span>{messages.reviewComment}</span><textarea value={reviewComment} rows={3} maxLength={1000} disabled={busy} aria-invalid={validationFailed} placeholder={messages.reviewCommentPlaceholder} onChange={(event) => { setReviewComment(event.target.value); setValidationFailed(false); }} /></label>
      {validationFailed ? <div className="ea-message is-error" role="alert">{messages.reviewValidation}</div> : null}
      {actionFailed ? <div className="ea-message is-error" role="alert">{messages.reviewActionError}</div> : null}
      {busy ? <p role="status">{messages.reviewSubmitting}</p> : null}
      <div className="ea-drawer-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.reviewSubmitting : confirmationLabel}</button>
      </div>
      </form>
    </section>
  </div>;
}

function TeamSubscriptionTable({ rows, messages, locale }: {
  readonly rows: readonly AdminTeamSubscriptionItem[];
  readonly messages: Messages;
  readonly locale: ConsoleLocale;
}) {
  const headers = [messages.planAndOrganization, messages.status, messages.seatUsage, messages.seatPolicy, messages.expiresAt];
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-subscriptions-table" aria-label={messages.teamSubscriptions}>
    <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map((row) => {
      const status = teamSubscriptionStatusPresentation(row.status, messages);
      const seatUsage = commerceSeatUsage(row.seatsUsed, row.seatsPurchased);
      const planName = row.planName?.trim() ?? '';
      return <tr key={row.subscriptionId}>
        <td>
          <div className="ea-commerce-subscription-plan">
            <strong>{planName === '' ? row.planId : planName}</strong>
            {row.organizationBindingStatus === 'unbound'
              ? <small>{messages.unboundOrganization}</small>
              : <small title={row.organizationId}>{messages.organizationId} · <code>{row.organizationId}</code></small>}
          </div>
        </td>
        <td><span className={`ea-status-badge${status.tone === '' ? '' : ` ${status.tone}`}`}><i aria-hidden="true" />{status.label}</span></td>
        <td>
          <div className="ea-commerce-seat-usage">
            <div className="ea-commerce-seat-usage-meta">
              <strong>{row.seatsUsed} / {row.seatsPurchased}</strong>
              <small>{formatCommerceText(messages.seatsAvailableShort, { count: row.seatsAvailable })}</small>
            </div>
            {seatUsage === null ? null : <span className={`ea-commerce-seat-track${seatUsage.exceedsPurchased ? ' is-over' : ''}`} aria-hidden="true"><i style={{ width: `${seatUsage.percent}%` }} /></span>}
          </div>
        </td>
        <td>
          <div className="ea-commerce-seat-policy">
            <span>{row.seatPolicy === 'strict' ? messages.strict : messages.flexOverflow}</span>
            <small>{row.autoAssignSeat ? messages.autoAssignSeat : messages.manualAssignSeat}</small>
          </div>
        </td>
        <td><time dateTime={row.expiresAt} title={row.expiresAt}>{formatCommerceDateTime(row.expiresAt, locale)}</time></td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function CampaignTable({ rows, messages, locale, onEdit, onDelete }: {
  readonly rows: readonly PromotionCampaign[];
  readonly messages: Messages;
  readonly locale: ConsoleLocale;
  readonly onEdit: (campaign: PromotionCampaign) => void;
  readonly onDelete: (campaign: PromotionCampaign) => void;
}) {
  const headers = [messages.campaign, messages.channelScope, messages.audienceScope, messages.status, messages.startsAt, messages.updatedAt, messages.actions];
  return <div className="ea-table-scroll"><table className="ea-table ea-commerce-campaigns-table" aria-label={messages.campaigns}>
    <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map((row) => {
      const status = promotionCampaignStatusPresentation(row.status, messages);
      const reference = row.campaignCode ? `${row.campaignNo} · ${row.campaignCode}` : row.campaignNo;
      return <tr key={row.id}>
        <td>
          <div className="ea-commerce-campaign-identity">
            <strong>{row.displayName}</strong>
            <small title={reference}><code>{reference}</code></small>
          </div>
        </td>
        <td>{row.channelScope}</td>
        <td>{row.audienceScope}</td>
        <td><span className={`ea-status-badge${status.tone === '' ? '' : ` ${status.tone}`}`}><i aria-hidden="true" />{status.label}</span></td>
        <td><time dateTime={row.startsAt} title={row.startsAt}>{formatCommerceDateTime(row.startsAt, locale)}</time></td>
        <td><time dateTime={row.updatedAt} title={row.updatedAt}>{formatCommerceDateTime(row.updatedAt, locale)}</time></td>
        <td><div className="ea-table-actions">
          <button className="ea-text-button" type="button" onClick={() => onEdit(row)}>{messages.editCampaign}</button>
          <button className="ea-text-button" type="button" onClick={() => onDelete(row)}>{messages.deleteCampaign}</button>
        </div></td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function CampaignDialog({ campaign, messages, service, onClose, onSuccess }: {
  readonly campaign: PromotionCampaign | null;
  readonly messages: Messages;
  readonly service: EnterpriseAdminCommerceService;
  readonly onClose: () => void;
  readonly onSuccess: (notice: string) => void;
}) {
  const titleId = useId();
  const [displayName, setDisplayName] = useState(campaign?.displayName ?? '');
  const [channelScope, setChannelScope] = useState(campaign?.channelScope ?? '');
  const [audienceScope, setAudienceScope] = useState(campaign?.audienceScope ?? '');
  const [startsAt, setStartsAt] = useState(campaign?.startsAt ? campaign.startsAt.slice(0, 16) : '');
  const [endsAt, setEndsAt] = useState(campaign?.endsAt ? campaign.endsAt.slice(0, 16) : '');
  const [status, setStatus] = useState<PromotionCampaignStatus>(campaign?.status ?? 'draft');
  const [description, setDescription] = useState(campaign?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const startValid = startsAt !== '' && !Number.isNaN(Date.parse(startsAt));
    const endValid = endsAt === '' || (!Number.isNaN(Date.parse(endsAt)) && Date.parse(endsAt) > Date.parse(startsAt));
    if (displayName.trim() === '' || channelScope.trim() === '' || audienceScope.trim() === '' || !startValid || !endValid) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setFailed(false);
    setBusy(true);
    const input: PromotionCampaignInput = {
      displayName: displayName.trim(),
      channelScope: channelScope.trim(),
      audienceScope: audienceScope.trim(),
      startsAt: new Date(startsAt).toISOString(),
      endsAt: endsAt === '' ? null : new Date(endsAt).toISOString(),
      description: description.trim() === '' ? null : description.trim(),
      status,
      ...(campaign === null ? {} : { version: campaign.version }),
    };
    const operation = campaign === null
      ? service.createPromotionCampaign(input)
      : service.updatePromotionCampaign(campaign.id, input);
    void operation.then(() => {
      onSuccess(campaign === null ? messages.campaignCreated : messages.campaignUpdated);
    }).catch(() => {
      setBusy(false);
      setFailed(true);
    });
  };

  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="ea-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <form onSubmit={submit}>
        <h2 id={titleId}>{campaign === null ? messages.createCampaign : messages.editCampaign}</h2>
        <label className="ea-form-field"><span>{messages.displayName}</span><input value={displayName} maxLength={128} disabled={busy} onChange={(event) => { setDisplayName(event.target.value); setInvalid(false); }} /></label>
        <label className="ea-form-field"><span>{messages.channelScope}</span><input value={channelScope} maxLength={64} disabled={busy} onChange={(event) => { setChannelScope(event.target.value); setInvalid(false); }} /></label>
        <label className="ea-form-field"><span>{messages.audienceScope}</span><input value={audienceScope} maxLength={64} disabled={busy} onChange={(event) => { setAudienceScope(event.target.value); setInvalid(false); }} /></label>
        <label className="ea-form-field"><span>{messages.startsAt}</span><input type="datetime-local" value={startsAt} disabled={busy} onChange={(event) => { setStartsAt(event.target.value); setInvalid(false); }} /></label>
        <label className="ea-form-field"><span>{messages.endsAt}</span><input type="datetime-local" value={endsAt} disabled={busy} onChange={(event) => { setEndsAt(event.target.value); setInvalid(false); }} /></label>
        <label className="ea-form-field"><span>{messages.status}</span><select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value as PromotionCampaignStatus)}>{CAMPAIGN_STATUSES.map((value) => <option key={value} value={value}>{promotionCampaignStatusPresentation(value, messages).label}</option>)}</select></label>
        <label className="ea-form-field"><span>{messages.campaignDescription}</span><textarea value={description} rows={3} disabled={busy} onChange={(event) => setDescription(event.target.value)} /></label>
        {invalid ? <div className="ea-message is-error" role="alert">{messages.campaignFormInvalid}</div> : null}
        {failed ? <div className="ea-message is-error" role="alert">{messages.error}</div> : null}
        <div className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{campaign === null ? messages.createCampaign : messages.editCampaign}</button>
        </div>
      </form>
    </section>
  </div>;
}

export { createEnterpriseAdminCommerceService };
