import type { IamEnterpriseOrder } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { seatUtilizationPercent } from '../seatAnalytics.ts';
import { formatSeatMessage } from '../seatView.ts';

interface SeatOverviewProps {
  readonly order: IamEnterpriseOrder;
  readonly activeCount: number;
  /** Assigned seats inside the caller's department scope; null for enterprise-wide scopes. */
  readonly scopedActiveCount?: number | null;
  readonly messages: SeatsMessages;
  readonly onResize: () => void;
  readonly canManage: boolean;
}

export function SeatOverview({ order, activeCount, scopedActiveCount = null, messages, onResize, canManage }: SeatOverviewProps) {
  const capacity = order.seatCount ?? 0;
  const remaining = Math.max(0, capacity - activeCount);
  const displayedUsed = scopedActiveCount ?? activeCount;
  const percent = seatUtilizationPercent(displayedUsed, capacity);
  const summary = scopedActiveCount === null
    ? formatSeatMessage(messages.overviewEnterprise, { used: activeCount, total: capacity, remaining })
    : formatSeatMessage(messages.overviewScoped, { used: scopedActiveCount, remaining });
  return (
    <section className="ea-seat-overview-card" aria-label={messages.title}>
      <div className="ea-seat-overview-heading">
        <h3>{order.seatName ?? messages.unnamedSeat}</h3>
        <button className="ea-button is-primary" type="button" disabled={!canManage} onClick={onResize}>{messages.changeCapacity}<span aria-hidden="true"> ↗</span></button>
      </div>
      <p className="ea-seat-capacity-sentence">{summary}</p>
      <div className="ea-seat-progress" role="progressbar" aria-label={messages.capacity} aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={displayedUsed}><span style={{ width: `${percent}%` }} /></div>
    </section>
  );
}
