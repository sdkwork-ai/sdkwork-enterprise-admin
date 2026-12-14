import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { ListPagination } from '../components/ListPagination.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { ordersMessagesFor, type IamLocale } from '../i18n.ts';
import {
  actorKindLabel,
  authorizationModeLabel,
  canCancelOrder,
  canTerminateOrder,
  commerceErrorMessage,
  formatCommerceDateTime,
  formatCommerceMessage,
  orderEventLabel,
  orderStatusLabel,
  orderStatusTone,
} from '../commerceView.ts';
import type {
  EnterpriseAdminIamCommerceService,
  IamEnterpriseOrderEvent,
  IamEnterpriseOrderStatus,
} from '../services/enterpriseAdminIamCommerceService.ts';
import type { IamEnterpriseOrder, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import { permissionMatches } from '@sdkwork/enterprise-admin-pc-core';
import { resolveIamBackendOperationPermission } from '@sdkwork/iam-contracts';

export interface OrdersPageProps {
  readonly service: EnterpriseAdminIamCommerceService;
  readonly locale: IamLocale;
  readonly permissionScopes?: readonly string[];
}

type OrderStatusFilter = IamEnterpriseOrderStatus | 'all';
type NoticeKey = 'cancelSuccess' | 'terminateSuccess';
type DialogState =
  | { readonly kind: 'cancel'; readonly order: IamEnterpriseOrder }
  | { readonly kind: 'terminate'; readonly order: IamEnterpriseOrder }
  | null;

const DEFAULT_PAGE_SIZE = 20;
const STATUS_FILTERS: readonly IamEnterpriseOrderStatus[] = [
  'pending_authorization', 'active', 'pending_termination', 'terminated', 'cancelled',
];

export function OrdersPage({ service, locale, permissionScopes = [] }: OrdersPageProps) {
  const canManageOrders = permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseOrders.cancel') ?? 'iam.enterprise_orders.manage'));
  const messages = ordersMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [status, setStatus] = useState<OrderStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [orders, setOrders] = useState<IamPageResult<IamEnterpriseOrder> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(null);
  const [detail, setDetail] = useState<IamEnterpriseOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [events, setEvents] = useState<IamPageResult<IamEnterpriseOrderEvent> | null>(null);
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsPageSize, setEventsPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [noticeKey, setNoticeKey] = useState<NoticeKey | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [terminateReason, setTerminateReason] = useState('');
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const eventsRequest = useRef(0);
  const baseId = useId();
  const detailTitleId = `${baseId}-detail-title`;
  const cancelTitleId = `${baseId}-cancel-title`;
  const terminateTitleId = `${baseId}-terminate-title`;

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listEnterpriseOrders({
      page,
      pageSize,
      status,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
    }).then((next) => {
      if (request !== listRequest.current) return;
      setOrders(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [debouncedKeyword, page, pageSize, revision, service, status]);

  useEffect(() => {
    const request = ++detailRequest.current;
    setDetailError(null);
    setEventsError(null);
    setEvents(null);
    setEventsPage(1);
    setDetail(null);
    const applicationId = selectedApplicationId;
    if (selectedId === null || applicationId === null) {
      setDetailLoading(false);
      setEventsLoading(false);
      return;
    }
    setDetailLoading(true);
    void service.retrieveOrder(selectedId, applicationId).then((next) => {
      if (request === detailRequest.current) setDetail(next);
    }).catch((reason: unknown) => {
      if (request === detailRequest.current) setDetailError(reason);
    }).finally(() => {
      if (request === detailRequest.current) setDetailLoading(false);
    });
  }, [revision, selectedApplicationId, selectedId, service]);

  useEffect(() => {
    const request = ++eventsRequest.current;
    setEventsError(null);
    if (selectedId === null || selectedApplicationId === null) {
      setEvents(null);
      setEventsLoading(false);
      return;
    }
    setEventsLoading(true);
    void service.listOrderEvents(selectedId, selectedApplicationId, { page: eventsPage, pageSize: eventsPageSize }).then((next) => {
      if (request !== eventsRequest.current) return;
      setEvents(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (eventsPage > lastPage) setEventsPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === eventsRequest.current) setEventsError(reason);
    }).finally(() => {
      if (request === eventsRequest.current) setEventsLoading(false);
    });
  }, [eventsPage, eventsPageSize, revision, selectedApplicationId, selectedId, service]);

  useEffect(() => {
    if (noticeKey === null) return;
    const timer = window.setTimeout(() => setNoticeKey(null), 6000);
    return () => window.clearTimeout(timer);
  }, [noticeKey]);

  const openDialog = (next: Exclude<DialogState, null>): void => {
    setActionError(null);
    if (next.kind === 'cancel') setCancelReason('');
    if (next.kind === 'terminate') setTerminateReason('');
    setDialog(next);
  };

  const closeDialog = (): void => {
    if (!busy) setDialog(null);
  };

  const closeDetail = (): void => {
    if (!busy) {
      setSelectedId(null);
      setSelectedApplicationId(null);
    }
  };

  const runAction = async (action: () => Promise<void>, success: NoticeKey): Promise<void> => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      setDialog(null);
      setNoticeKey(success);
      refresh();
    } catch (reason) {
      setActionError(reason);
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const selectOrder = (order: IamEnterpriseOrder): void => {
    setSelectedId(order.id);
    setSelectedApplicationId(order.applicationId);
    setDetail(null);
    setEvents(null);
  };

  const submitCancel = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const order = dialog?.kind === 'cancel' ? dialog.order : null;
    if (order === null) return;
    const reason = cancelReason.trim();
    void runAction(async () => {
      await service.cancelOrder(order.id, order.applicationId, reason.length > 0 ? { reason } : {});
    }, 'cancelSuccess');
  };

  const submitTerminate = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const order = dialog?.kind === 'terminate' ? dialog.order : null;
    if (order === null || terminateReason.trim().length === 0) return;
    const reason = terminateReason.trim();
    void runAction(async () => {
      await service.terminateOrder(order.id, order.applicationId, reason);
    }, 'terminateSuccess');
  };

  const items = orders?.items ?? [];
  const hasFilters = debouncedKeyword.length > 0 || status !== 'all';
  const loadErrorText = loadError === null ? '' : commerceErrorMessage(loadError, messages);
  const detailErrorText = detailError === null ? '' : commerceErrorMessage(detailError, messages);
  const eventsErrorText = eventsError === null ? '' : commerceErrorMessage(eventsError, messages);
  const actionErrorText = actionError === null ? '' : commerceErrorMessage(actionError, messages);

  return (
    <div className="ea-page-stack ea-orders-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      {noticeKey !== null ? <div className="ea-message is-success" role="status">{messages[noticeKey]}<button className="ea-text-button" type="button" onClick={() => setNoticeKey(null)}>{messages.close}</button></div> : null}

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.searchPlaceholder}
              onChange={(event) => { setKeyword(event.target.value); setPage(1); }}
            />
          </label>
          <label className="ea-select-field">
            {messages.statusFilter}
            <select
              value={status}
              aria-label={messages.statusFilter}
              onChange={(event) => { setStatus(event.target.value as OrderStatusFilter); setPage(1); }}
            >
              <option value="all">{messages.allStatuses}</option>
              {STATUS_FILTERS.map((value) => <option key={value} value={value}>{orderStatusLabel({ orderStatus: value, expiresAt: null }, messages)}</option>)}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <span className="ea-muted">{formatCommerceMessage(messages.total, { total: orders?.total ?? 0 })}</span>
        </div>

        {loadError !== null && orders === null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.loadFailed}</strong>
            <p>{loadErrorText}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}

        {loading && orders === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}

        {!loading && orders !== null && items.length === 0 ? (
          <div className="ea-table-state">
            <strong>{hasFilters ? messages.noResults : messages.noOrders}</strong>
            <p>{hasFilters ? messages.noResults : messages.noOrdersHint}</p>
          </div>
        ) : null}

        {orders !== null && items.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table ea-orders-table" aria-label={messages.title}>
              <thead>
                <tr>
                  <th scope="col">{messages.orderNo}</th>
                  <th scope="col">{messages.enterprise}</th>
                  <th scope="col">{messages.authorizationMode}</th>
                  <th scope="col">{messages.seatUsage}</th>
                  <th scope="col">{messages.status}</th>
                  <th scope="col">{messages.expiresAt}</th>
                  <th scope="col">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.orderNo}</strong></td>
                    <td>{order.enterpriseName ?? order.enterpriseTenantId}</td>
                    <td>{authorizationModeLabel(order.authorizationMode, messages)}</td>
                    <td>{order.authorizationMode === 'seat' ? `${order.activeSeatCount} / ${order.seatCount ?? 0}` : '—'}</td>
                    <td><span className={`ea-status-badge ${orderStatusTone(order)}`}><i />{orderStatusLabel(order, messages)}</span></td>
                    <td>{formatCommerceDateTime(order.expiresAt, locale)}</td>
                    <td className="ea-action-cell">
                      <button className="ea-text-button" type="button" onClick={() => selectOrder(order)}>{messages.viewDetails}</button>
                      {canManageOrders && canCancelOrder(order) ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'cancel', order })}>{messages.cancelOrder}</button> : null}
                      {canManageOrders && canTerminateOrder(order) ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'terminate', order })}>{messages.terminateOrder}</button> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {orders !== null && items.length > 0 ? (
          <ListPagination page={page} pageSize={orders.pageSize} total={orders.total} totalLabel={formatCommerceMessage(messages.total, { total: orders.total })} loading={loading} messages={messages} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
        ) : null}
      </section>

      {selectedId !== null ? (
        <AccessibleDialog
          className="ea-drawer"
          overlayClassName="ea-drawer-overlay"
          labelledBy={detailTitleId}
          busy={busy}
          onClose={closeDetail}
        >
          <header className="ea-drawer-header">
            <div>
              <h2 id={detailTitleId}>{detail?.orderNo ?? messages.detailsTitle}</h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={closeDetail}>×</button>
          </header>
          <div className="ea-drawer-body">
            {detailLoading && detail === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.detailLoading}</p></div> : null}
            {detailError !== null && detail === null ? (
              <div className="ea-message is-error" role="alert">
                <strong>{messages.detailLoadFailed}</strong>
                <p>{detailErrorText}</p>
                <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
              </div>
            ) : null}
            {detail !== null ? (
              <>
                <dl className="ea-detail-list">
                  <div><dt>{messages.orderId}</dt><dd>{detail.id}</dd></div>
                  <div><dt>{messages.orderNo}</dt><dd>{detail.orderNo}</dd></div>
                  <div><dt>{messages.applicationId}</dt><dd>{detail.applicationId}</dd></div>
                  <div><dt>{messages.enterprise}</dt><dd>{detail.enterpriseName ?? detail.enterpriseTenantId}</dd></div>
                  <div><dt>{messages.enterpriseTenant}</dt><dd>{detail.enterpriseTenantId}</dd></div>
                  <div><dt>{messages.authorizationMode}</dt><dd>{authorizationModeLabel(detail.authorizationMode, messages)}</dd></div>
                  <div><dt>{messages.managementScope}</dt><dd>{detail.managementScope ?? '—'}</dd></div>
                  <div><dt>{messages.seatName}</dt><dd>{detail.seatName ?? '—'}</dd></div>
                  <div><dt>{messages.seatUsage}</dt><dd>{detail.authorizationMode === 'seat' ? `${detail.activeSeatCount} / ${detail.seatCount ?? 0}` : '—'}</dd></div>
                  <div><dt>{messages.duration}</dt><dd>{detail.durationMonths} {messages.months}</dd></div>
                  <div><dt>{messages.status}</dt><dd><span className={`ea-status-badge ${orderStatusTone(detail)}`}><i />{orderStatusLabel(detail, messages)}</span></dd></div>
                  <div><dt>{messages.expiresAt}</dt><dd>{formatCommerceDateTime(detail.expiresAt, locale)}</dd></div>
                  {detail.cancellationReason !== null ? <div><dt>{messages.cancellationReason}</dt><dd>{detail.cancellationReason}</dd></div> : null}
                </dl>
                <h3>{messages.eventsTitle}</h3>
                {eventsLoading && events === null ? <div className="ea-message" role="status">{messages.eventsLoading}</div> : null}
                {eventsError !== null && events === null ? (
                  <div className="ea-message is-error" role="alert">
                    <strong>{messages.eventsLoadFailed}</strong>
                    <p>{eventsErrorText}</p>
                    <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
                  </div>
                ) : null}
                {events !== null && events.items.length === 0 ? <div className="ea-message">{messages.eventsEmpty}</div> : null}
                {events !== null && events.items.length > 0 ? (
                  <div className="ea-page-stack" aria-label={messages.eventsTitle}>
                    {events.items.map((event) => (
                      <article key={event.id} className="ea-message">
                        <strong>{orderEventLabel(event.eventType, messages)}</strong>
                        <p>
                          {formatCommerceDateTime(event.createdAt, locale)}
                          {' · '}
                          {messages.eventActor}: {actorKindLabel(event.actorKind, messages)}
                          {event.actorId === null ? '' : ` (${event.actorId})`}
                        </p>
                      </article>
                    ))}
                  </div>
                ) : null}
                {events !== null && events.total > 0 ? (
                  <ListPagination page={eventsPage} pageSize={events.pageSize} total={events.total} totalLabel={formatCommerceMessage(messages.total, { total: events.total })} loading={eventsLoading} messages={messages} onPage={setEventsPage} onPageSize={(size) => { setEventsPageSize(size); setEventsPage(1); }} />
                ) : null}
              </>
            ) : null}
          </div>
          <footer className="ea-drawer-footer">
            {detail !== null && canManageOrders && canCancelOrder(detail) ? <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => openDialog({ kind: 'cancel', order: detail })}>{messages.cancelOrder}</button> : null}
            {detail !== null && canManageOrders && canTerminateOrder(detail) ? <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => openDialog({ kind: 'terminate', order: detail })}>{messages.terminateOrder}</button> : null}
            <button className="ea-button" type="button" disabled={busy} onClick={closeDetail}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'cancel' ? (
        <AccessibleDialog role="alertdialog" labelledBy={cancelTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={cancelTitleId}>{messages.cancelTitle}</h2>
          <p>{messages.cancelHint}</p>
          <p><strong>{dialog.order.orderNo}</strong></p>
          <form onSubmit={submitCancel}>
            <label className="ea-form-field">
              <span>{messages.cancelReason}</span>
              <textarea
                value={cancelReason}
                placeholder={messages.cancelReasonPlaceholder}
                aria-label={messages.cancelReason}
                rows={3}
                maxLength={200}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
            {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
            <div className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
              <button className="ea-button is-danger" type="submit" disabled={busy}>{busy ? messages.saving : messages.confirmCancel}</button>
            </div>
          </form>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'terminate' ? (
        <AccessibleDialog role="alertdialog" labelledBy={terminateTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={terminateTitleId}>{messages.terminateTitle}</h2>
          <p>{messages.terminateHint}</p>
          <p><strong>{dialog.order.orderNo}</strong></p>
          <form onSubmit={submitTerminate}>
            <label className="ea-form-field">
              <span>{messages.terminateReason}</span>
              <textarea value={terminateReason} placeholder={messages.terminateReasonPlaceholder} rows={3} onChange={(event) => setTerminateReason(event.target.value)} required />
            </label>
            {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
            <div className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
              <button className="ea-button is-danger" type="submit" disabled={busy || terminateReason.trim().length === 0}>{busy ? messages.saving : messages.confirmTerminate}</button>
            </div>
          </form>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
