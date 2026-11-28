import type { IamEnterpriseOrder } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatDateTime, formatSeatMessage, orderStatusLabel } from '../seatView.ts';

interface SeatOverviewProps {
  readonly order: IamEnterpriseOrder;
  readonly activeCount: number;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly onResize: () => void;
  readonly canManage: boolean;
}

export function SeatOverview({ order, activeCount, messages, locale, onResize, canManage }: SeatOverviewProps) {
  const capacity = order.seatCount ?? 0;
  const remaining = Math.max(0, capacity - activeCount);
  const percent = capacity === 0 ? 0 : Math.min(100, Math.round(activeCount / capacity * 100));
  return (
    <section className="ea-seat-overview" aria-label={messages.title}>
      <div className="ea-seat-overview-main">
        <div className="ea-seat-overview-heading">
          <div><span>{messages.seatName}</span><h3>{order.seatName ?? messages.unnamedSeat}</h3></div>
          <button className="ea-button" type="button" disabled={!canManage} onClick={onResize}>{messages.changeCapacity}</button>
        </div>
        <div className="ea-seat-capacity-line"><strong>{activeCount}</strong><span>/ {capacity}</span><small>{messages.assigned}</small></div>
        <div className="ea-seat-progress" role="progressbar" aria-label={messages.capacity} aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={activeCount}><span style={{ width: `${percent}%` }} /></div>
        <p>{formatSeatMessage(messages.remainingSeats, { count: remaining })}</p>
      </div>
      <dl className="ea-seat-overview-facts">
        <div><dt>{messages.order}</dt><dd>{order.orderNo}</dd></div>
        <div><dt>{messages.enterprise}</dt><dd>{order.enterpriseName ?? order.enterpriseTenantId}</dd></div>
        <div><dt>{messages.status}</dt><dd>{orderStatusLabel(order, messages)}</dd></div>
        <div><dt>{messages.duration}</dt><dd>{order.durationMonths} {messages.months}</dd></div>
        <div><dt>{messages.validUntil}</dt><dd>{formatSeatDateTime(order.expiresAt, locale)}</dd></div>
      </dl>
    </section>
  );
}
