import type { IamEnterpriseOrder } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { daysUntilSeatExpiry, isSeatOrderExpired, isSeatOrderExpiringSoon, isSeatOrderFull, seatUtilizationPercent, summarizeSeatPool } from '../seatAnalytics.ts';
import { formatSeatDateTime, formatSeatMessage, orderStatusLabel } from '../seatView.ts';

interface SeatPoolPanelProps {
  readonly orders: readonly IamEnterpriseOrder[];
  /** Unfiltered collection the pool totals are computed from. */
  readonly statsOrders?: readonly IamEnterpriseOrder[];
  readonly selectedOrderId: string;
  readonly loading: boolean;
  readonly error: string;
  readonly keyword: string;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly onKeyword: (keyword: string) => void;
  readonly onSelect: (orderId: string) => void;
  readonly onRetry: () => void;
}

/**
 * Subscription-pool view: every seat-based order the enterprise holds, pooled
 * into one capacity picture. Selecting a card switches the workspace order;
 * the aggregate only ever sums orders the server returned.
 */
export function SeatPoolPanel({ orders, statsOrders, selectedOrderId, loading, error, keyword, messages, locale, onKeyword, onSelect, onRetry }: SeatPoolPanelProps) {
  const pool = summarizeSeatPool(statsOrders ?? orders);
  return (
    <section className="ea-panel ea-seat-pool-panel" aria-label={messages.poolTitle}>
      <header className="ea-seat-panel-header">
        <div><h3>{messages.poolTitle}</h3><p>{messages.poolHint}</p></div>
        <label className="ea-search-field"><input value={keyword} onChange={(event) => onKeyword(event.target.value)} placeholder={messages.searchOrders} aria-label={messages.searchOrders} /></label>
      </header>
      {error ? <div className="ea-message is-error" role="alert"><p>{error}</p><button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button></div> : null}
      {loading && orders.length === 0 ? <div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div> : null}
      {!loading && !error && orders.length === 0 ? <div className="ea-seat-empty"><h3>{messages.noOrders}</h3><p>{messages.noOrdersHint}</p></div> : null}
      {orders.length > 0 ? <>
        <dl className="ea-seat-pool-stats">
          <div><dt>{messages.poolSubscriptionsLabel}</dt><dd>{formatSeatMessage(messages.poolSubscriptions, { count: pool.orderCount })}</dd></div>
          <div><dt>{messages.poolCapacity}</dt><dd>{pool.capacity}</dd></div>
          <div><dt>{messages.assigned}</dt><dd>{pool.active}</dd></div>
          <div><dt>{messages.poolAvailable}</dt><dd>{pool.available}</dd></div>
          <div><dt>{messages.poolUtilization}</dt><dd>{pool.utilizationPercent}%</dd></div>
          <div><dt>{messages.poolExpiring}</dt><dd>{pool.expiringOrderCount}</dd></div>
          <div><dt>{messages.poolFull}</dt><dd>{pool.fullOrderCount}</dd></div>
        </dl>
        <div className="ea-seat-order-cards" role="group" aria-label={messages.order}>
          {orders.map((order) => {
            const selected = order.id === selectedOrderId;
            const capacity = order.seatCount ?? 0;
            const percent = seatUtilizationPercent(order.activeSeatCount, capacity);
            const daysLeft = daysUntilSeatExpiry(order.expiresAt);
            const tone = order.orderStatus === 'terminated' || order.orderStatus === 'cancelled' || isSeatOrderExpired(order) ? 'is-expired' : order.orderStatus !== 'active' ? 'is-pending' : isSeatOrderExpiringSoon(order) || isSeatOrderFull(order) ? 'is-pending' : 'is-active';
            return (
              <button key={order.id} type="button" className={`ea-seat-order-card${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={() => onSelect(order.id)}>
                <span className="ea-seat-order-card-head"><strong>{order.seatName ?? messages.unnamedSeat}</strong><span className={`ea-status-badge ${tone}`}><i />{orderStatusLabel(order, messages)}</span></span>
                <span className="ea-seat-order-card-no">{order.orderNo} · {order.enterpriseName ?? order.enterpriseTenantId}</span>
                <span className="ea-seat-order-card-usage"><strong>{order.activeSeatCount} / {capacity}</strong><small>{messages.assigned}</small><small>{percent}%</small></span>
                <span className="ea-seat-progress ea-seat-order-card-progress"><span style={{ width: `${percent}%` }} /></span>
                <span className="ea-seat-order-card-foot"><small>{formatSeatDateTime(order.expiresAt, locale)}</small>{daysLeft !== null && daysLeft > 0 ? <small>{formatSeatMessage(messages.daysLeft, { days: daysLeft })}</small> : null}</span>
              </button>
            );
          })}
        </div>
      </> : null}
    </section>
  );
}
