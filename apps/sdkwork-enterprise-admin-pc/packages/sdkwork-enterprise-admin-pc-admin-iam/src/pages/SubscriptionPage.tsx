import { useCallback, useEffect, useRef, useState } from 'react';
import { subscriptionMessagesFor, type IamLocale } from '../i18n.ts';
import {
  authorizationModeLabel,
  commerceErrorMessage,
  formatCommerceDate,
  formatCommerceDateTime,
  formatCommerceMessage,
  orderExpiration,
  orderStatusLabel,
  orderStatusTone,
} from '../commerceView.ts';
import type { EnterpriseAdminIamCommerceService } from '../services/enterpriseAdminIamCommerceService.ts';
import type { IamEnterpriseOrder, IamPageResult } from '../services/enterpriseAdminIamService.ts';

export interface SubscriptionPageProps {
  readonly service: EnterpriseAdminIamCommerceService;
  readonly locale: IamLocale;
}

const PAGE_SIZE = 8;
const SUMMARY_PAGE_SIZE = 8;

export function SubscriptionPage({ service, locale }: SubscriptionPageProps) {
  const messages = subscriptionMessagesFor(locale);
  const [orders, setOrders] = useState<IamPageResult<IamEnterpriseOrder> | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<unknown>(null);
  const [grants, setGrants] = useState<IamPageResult<IamEnterpriseOrder> | null>(null);
  const [grantsLoading, setGrantsLoading] = useState(true);
  const [grantsError, setGrantsError] = useState<unknown>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const ordersRequest = useRef(0);
  const grantsRequest = useRef(0);

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const request = ++ordersRequest.current;
    setOrdersLoading(true);
    setOrdersError(null);
    void service.listOrders({ page: 1, pageSize: SUMMARY_PAGE_SIZE, status: 'active' }).then((next) => {
      if (request === ordersRequest.current) setOrders(next);
    }).catch((reason: unknown) => {
      if (request === ordersRequest.current) setOrdersError(reason);
    }).finally(() => {
      if (request === ordersRequest.current) setOrdersLoading(false);
    });
  }, [revision, service]);

  useEffect(() => {
    const request = ++grantsRequest.current;
    setGrantsLoading(true);
    setGrantsError(null);
    void service.listGrants({ page, pageSize: PAGE_SIZE }).then((next) => {
      if (request !== grantsRequest.current) return;
      setGrants(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === grantsRequest.current) setGrantsError(reason);
    }).finally(() => {
      if (request === grantsRequest.current) setGrantsLoading(false);
    });
  }, [page, revision, service]);

  const currentOrders = orders?.items ?? [];
  const grantItems = grants?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((grants?.total ?? 0) / PAGE_SIZE));
  const ordersErrorText = ordersError === null ? '' : commerceErrorMessage(ordersError, messages);
  const grantsErrorText = grantsError === null ? '' : commerceErrorMessage(grantsError, messages);
  const expirations = currentOrders
    .map((order) => ({ order, expiration: orderExpiration(order.expiresAt) }))
    .filter((entry) => entry.expiration.state === 'expired' || entry.expiration.state === 'expiring');

  return (
    <div className="ea-page-stack ea-subscription-page">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.eyebrow}</p>
        <h2>{messages.title}</h2>
        <p>{messages.description}</p>
      </section>

      <div className="ea-message" role="note">{messages.readOnlyHint}</div>

      <section className="ea-panel" aria-label={messages.summaryTitle}>
        <div className="ea-panel-heading">
          <div>
            <p className="ea-eyebrow">{messages.currentOrders}</p>
            <h3>{messages.summaryTitle}</h3>
            <p>{messages.summaryHint}</p>
          </div>
          <span className="ea-panel-count">{formatCommerceMessage(messages.total, { total: orders?.total ?? 0 })}</span>
        </div>

        {expirations.length > 0 ? (
          <div className="ea-page-stack">
            {expirations.map(({ order, expiration }) => (
              <div key={order.id} className={`ea-message ${expiration.state === 'expired' ? 'is-error' : 'is-warning'}`} role="note">
                {expiration.state === 'expired'
                  ? formatCommerceMessage(messages.expiredNotice, { orderNo: order.orderNo, date: formatCommerceDate(order.expiresAt, locale) })
                  : formatCommerceMessage(messages.expiringSoon, { orderNo: order.orderNo, days: expiration.days ?? 0 })}
              </div>
            ))}
          </div>
        ) : null}

        {ordersError !== null && orders === null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.loadFailed}</strong>
            <p>{ordersErrorText}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}

        {ordersLoading && orders === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}

        {!ordersLoading && orders !== null && currentOrders.length === 0 ? (
          <div className="ea-table-state">
            <strong>{messages.noOrders}</strong>
            <p>{messages.noOrdersHint}</p>
          </div>
        ) : null}

        {currentOrders.length > 0 ? (
          <div className="ea-metric-grid ea-metric-grid-four">
            {currentOrders.map((order) => (
              <article key={order.id} className="ea-metric-card ea-subscription-card" aria-label={order.orderNo}>
                <small>{messages.orderNo}</small>
                <strong>{order.orderNo}</strong>
                <dl>
                  <div><dt>{messages.enterprise}</dt><dd>{order.enterpriseName ?? order.enterpriseTenantId}</dd></div>
                  <div><dt>{messages.authorizationMode}</dt><dd>{authorizationModeLabel(order.authorizationMode, messages)}</dd></div>
                  <div><dt>{messages.seatUsage}</dt><dd>{order.authorizationMode === 'seat' ? `${order.activeSeatCount} / ${order.seatCount ?? 0}` : '—'}</dd></div>
                  <div><dt>{messages.duration}</dt><dd>{order.durationMonths} {messages.months}</dd></div>
                  <div><dt>{messages.status}</dt><dd><span className={`ea-status-badge ${orderStatusTone(order)}`}><i />{orderStatusLabel(order, messages)}</span></dd></div>
                  <div><dt>{messages.expiresAt}</dt><dd>{formatCommerceDateTime(order.expiresAt, locale)}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <section className="ea-panel ea-table-panel" aria-label={messages.grantsTitle}>
        <div className="ea-table-toolbar">
          <div>
            <h3>{messages.grantsTitle}</h3>
            <p className="ea-muted">{messages.grantsHint}</p>
          </div>
        </div>

        {grantsError !== null && grants === null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.loadFailed}</strong>
            <p>{grantsErrorText}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}

        {grantsLoading && grants === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}

        {!grantsLoading && grants !== null && grantItems.length === 0 ? (
          <div className="ea-table-state">
            <strong>{messages.noGrants}</strong>
            <p>{messages.noGrantsHint}</p>
          </div>
        ) : null}

        {grantItems.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.grantsTitle}>
              <thead>
                <tr>
                  <th scope="col">{messages.orderNo}</th>
                  <th scope="col">{messages.enterprise}</th>
                  <th scope="col">{messages.authorizationMode}</th>
                  <th scope="col">{messages.seatUsage}</th>
                  <th scope="col">{messages.duration}</th>
                  <th scope="col">{messages.status}</th>
                  <th scope="col">{messages.expiresAt}</th>
                </tr>
              </thead>
              <tbody>
                {grantItems.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.orderNo}</strong></td>
                    <td>{order.enterpriseName ?? order.enterpriseTenantId}</td>
                    <td>{authorizationModeLabel(order.authorizationMode, messages)}</td>
                    <td>{order.authorizationMode === 'seat' ? `${order.activeSeatCount} / ${order.seatCount ?? 0}` : '—'}</td>
                    <td>{order.durationMonths} {messages.months}</td>
                    <td><span className={`ea-status-badge ${orderStatusTone(order)}`}><i />{orderStatusLabel(order, messages)}</span></td>
                    <td>{formatCommerceDateTime(order.expiresAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {grantItems.length > 0 ? (
          <div className="ea-pagination">
            <span>{formatCommerceMessage(messages.total, { total: grants?.total ?? 0 })}</span>
            <div className="ea-pagination-controls ea-order-pagination">
              <button className="ea-button" type="button" disabled={grantsLoading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
              <span>{page} / {totalPages}</span>
              <button className="ea-button" type="button" disabled={grantsLoading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>{messages.nextPage}</button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
