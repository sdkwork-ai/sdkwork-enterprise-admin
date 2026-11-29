import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { ordersMessagesFor, type IamLocale } from '../i18n.ts';
import {
  actorKindLabel,
  authorizationModeLabel,
  canCancelOrder,
  canResizeOrder,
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

export interface OrdersPageProps {
  readonly service: EnterpriseAdminIamCommerceService;
  readonly locale: IamLocale;
}

type OrderStatusFilter = IamEnterpriseOrderStatus | 'all';
type NoticeKey = 'cancelSuccess' | 'terminateSuccess' | 'updateSuccess';
type DialogState =
  | { readonly kind: 'cancel'; readonly order: IamEnterpriseOrder }
  | { readonly kind: 'terminate'; readonly order: IamEnterpriseOrder }
  | { readonly kind: 'resize'; readonly order: IamEnterpriseOrder }
  | null;

const ORDER_PAGE_SIZE = 8;
const EVENT_PAGE_SIZE = 50;
const STATUS_FILTERS: readonly IamEnterpriseOrderStatus[] = [
  'pending_authorization', 'active', 'pending_termination', 'terminated', 'cancelled',
];

export function OrdersPage({ service, locale }: OrdersPageProps) {
  const messages = ordersMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [status, setStatus] = useState<OrderStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<IamPageResult<IamEnterpriseOrder> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<IamEnterpriseOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [events, setEvents] = useState<readonly IamEnterpriseOrderEvent[] | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [noticeKey, setNoticeKey] = useState<NoticeKey | null>(null);
  const [terminateReason, setTerminateReason] = useState('');
  const [seatNameDraft, setSeatNameDraft] = useState('');
  const [seatCountDraft, setSeatCountDraft] = useState('');
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const baseId = useId();
  const detailTitleId = `${baseId}-detail-title`;
  const cancelTitleId = `${baseId}-cancel-title`;
  const terminateTitleId = `${baseId}-terminate-title`;
  const resizeTitleId = `${baseId}-resize-title`;

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listOrders({
      page,
      pageSize: ORDER_PAGE_SIZE,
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
  }, [debouncedKeyword, page, revision, service, status]);

  useEffect(() => {
    const request = ++detailRequest.current;
    setDetailError(null);
    setEventsError(null);
    setEvents(null);
    setDetail(null);
    if (selectedId === null) {
      setDetailLoading(false);
      setEventsLoading(false);
      return;
    }
    setDetailLoading(true);
    setEventsLoading(true);
    void service.retrieveOrder(selectedId).then((next) => {
      if (request === detailRequest.current) setDetail(next);
    }).catch((reason: unknown) => {
      if (request === detailRequest.current) setDetailError(reason);
    }).finally(() => {
      if (request === detailRequest.current) setDetailLoading(false);
    });
    void service.listOrderEvents(selectedId, { page: 1, pageSize: EVENT_PAGE_SIZE }).then((next) => {
      if (request === detailRequest.current) setEvents(next.items);
    }).catch((reason: unknown) => {
      if (request === detailRequest.current) setEventsError(reason);
    }).finally(() => {
      if (request === detailRequest.current) setEventsLoading(false);
    });
  }, [revision, selectedId, service]);

  useEffect(() => {
    if (noticeKey === null) return;
    const timer = window.setTimeout(() => setNoticeKey(null), 6000);
    return () => window.clearTimeout(timer);
  }, [noticeKey]);

  const openDialog = (next: Exclude<DialogState, null>): void => {
    setActionError(null);
    if (next.kind === 'terminate') setTerminateReason('');
    if (next.kind === 'resize') {
      setSeatNameDraft(next.order.seatName ?? '');
      setSeatCountDraft(String(next.order.seatCount ?? next.order.activeSeatCount));
    }
    setDialog(next);
  };

  const closeDialog = (): void => {
    if (!busy) setDialog(null);
  };

  const closeDetail = (): void => {
    if (!busy) setSelectedId(null);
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

  const selectOrder = (orderId: string): void => {
    setSelectedId(orderId);
    setDetail(null);
    setEvents(null);
  };

  const submitTerminate = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const order = dialog?.kind === 'terminate' ? dialog.order : null;
    if (order === null || terminateReason.trim().length === 0) return;
    const reason = terminateReason.trim();
    void runAction(async () => {
      await service.terminateOrder(order.id, reason);
    }, 'terminateSuccess');
  };

  const submitResize = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const order = dialog?.kind === 'resize' ? dialog.order : null;
    if (order === null) return;
    const seatCount = Number(seatCountDraft);
    if (!Number.isSafeInteger(seatCount) || seatCount < Math.max(1, order.activeSeatCount)) return;
    const seatName = seatNameDraft.trim();
    void runAction(async () => {
      await service.updateOrder(order.id, {
        ...(seatName.length > 0 ? { seatName } : {}),
        seatCount,
      });
    }, 'updateSuccess');
  };

  const items = orders?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((orders?.total ?? 0) / ORDER_PAGE_SIZE));
  const hasFilters = debouncedKeyword.length > 0 || status !== 'all';
  const loadErrorText = loadError === null ? '' : commerceErrorMessage(loadError, messages);
  const detailErrorText = detailError === null ? '' : commerceErrorMessage(detailError, messages);
  const eventsErrorText = eventsError === null ? '' : commerceErrorMessage(eventsError, messages);
  const actionErrorText = actionError === null ? '' : commerceErrorMessage(actionError, messages);

  return (
    <div className="ea-page-stack ea-orders-page">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.eyebrow}</p>
        <h2>{messages.title}</h2>
        <p>{messages.description}</p>
      </section>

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
                      <button className="ea-text-button" type="button" onClick={() => selectOrder(order.id)}>{messages.viewDetails}</button>
                      {canCancelOrder(order) ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'cancel', order })}>{messages.cancelOrder}</button> : null}
                      {canTerminateOrder(order) ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'terminate', order })}>{messages.terminateOrder}</button> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {orders !== null && items.length > 0 ? (
          <div className="ea-pagination">
            <span>{formatCommerceMessage(messages.total, { total: orders.total })}</span>
            <div className="ea-pagination-controls ea-order-pagination">
              <button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
              <span>{page} / {totalPages}</span>
              <button className="ea-button" type="button" disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>{messages.nextPage}</button>
            </div>
          </div>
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
              <p className="ea-eyebrow">{messages.detailsTitle}</p>
              <h2 id={detailTitleId}>{detail?.orderNo ?? messages.detailsTitle}</h2>
            </div>
            <button className="ea-text-button" type="button" disabled={busy} onClick={closeDetail}>{messages.close}</button>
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
                  <div><dt>{messages.managementScope}</dt><dd>{detail.managementScope}</dd></div>
                  <div><dt>{messages.seatName}</dt><dd>{detail.seatName ?? '—'}</dd></div>
                  <div><dt>{messages.seatUsage}</dt><dd>{detail.authorizationMode === 'seat' ? `${detail.activeSeatCount} / ${detail.seatCount ?? 0}` : '—'}</dd></div>
                  <div><dt>{messages.duration}</dt><dd>{detail.durationMonths} {messages.months}</dd></div>
                  <div><dt>{messages.status}</dt><dd><span className={`ea-status-badge ${orderStatusTone(detail)}`}><i />{orderStatusLabel(detail, messages)}</span></dd></div>
                  <div><dt>{messages.expiresAt}</dt><dd>{formatCommerceDateTime(detail.expiresAt, locale)}</dd></div>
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
                {events !== null && events.length === 0 ? <div className="ea-message">{messages.eventsEmpty}</div> : null}
                {events !== null && events.length > 0 ? (
                  <div className="ea-page-stack" aria-label={messages.eventsTitle}>
                    {events.map((event) => (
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
              </>
            ) : null}
          </div>
          <footer className="ea-drawer-footer">
            {detail !== null && canResizeOrder(detail) ? <button className="ea-button" type="button" disabled={busy} onClick={() => openDialog({ kind: 'resize', order: detail })}>{messages.editOrder}</button> : null}
            {detail !== null && canCancelOrder(detail) ? <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => openDialog({ kind: 'cancel', order: detail })}>{messages.cancelOrder}</button> : null}
            {detail !== null && canTerminateOrder(detail) ? <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => openDialog({ kind: 'terminate', order: detail })}>{messages.terminateOrder}</button> : null}
            <button className="ea-button" type="button" disabled={busy} onClick={closeDetail}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'cancel' ? (
        <AccessibleDialog role="alertdialog" labelledBy={cancelTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={cancelTitleId}>{messages.cancelTitle}</h2>
          <p>{messages.cancelHint}</p>
          <p><strong>{dialog.order.orderNo}</strong></p>
          {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
          <div className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => void runAction(async () => { await service.cancelOrder(dialog.order.id); }, 'cancelSuccess')}>{busy ? messages.saving : messages.confirmCancel}</button>
          </div>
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

      {dialog?.kind === 'resize' ? (
        <AccessibleDialog labelledBy={resizeTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={resizeTitleId}>{messages.editTitle}</h2>
          <p>{messages.editHint}</p>
          <form onSubmit={submitResize}>
            <label className="ea-form-field">
              <span>{messages.seatName}</span>
              <input value={seatNameDraft} maxLength={100} onChange={(event) => setSeatNameDraft(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.seatCapacity}</span>
              <input type="number" min={Math.max(1, dialog.order.activeSeatCount)} max={1_000_000} step={1} value={seatCountDraft} onChange={(event) => setSeatCountDraft(event.target.value)} required />
            </label>
            {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
            <div className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
            </div>
          </form>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
