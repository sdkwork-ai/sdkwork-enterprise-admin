import type { ReactNode } from 'react';

export interface TeamSeatSummaryFact {
  readonly label: string;
  readonly value: ReactNode;
}

export interface TeamSeatSummaryProps {
  readonly ariaLabel: string;
  readonly title: string;
  readonly status: ReactNode;
  readonly capacitySentence: string;
  readonly balancesLabel: string;
  readonly balances: readonly TeamSeatSummaryFact[];
  readonly used: number;
  readonly total: number;
  readonly percent: number;
  readonly progressLabel: string;
  readonly facts: readonly TeamSeatSummaryFact[];
  readonly actions?: ReactNode;
}

/**
 * Compact seat-pool summary: plan title, explicit used/remaining seat balance
 * metrics, one capacity sentence, the usage bar and a single meta row. Replaces
 * the old wall of metric cards so the roster stays the primary content of the
 * page (WorkBuddy seat-management layout) while keeping the seat balance
 * clearly visible.
 */
export function TeamSeatSummary({
  ariaLabel,
  title,
  status,
  capacitySentence,
  balancesLabel,
  balances,
  used,
  total,
  percent,
  progressLabel,
  facts,
  actions,
}: TeamSeatSummaryProps) {
  const width = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const hasPositiveTotal = total > 0;
  const boundedUsed = Math.min(Math.max(0, used), Math.max(0, total));
  return (
    <section className="ea-seat-overview-card" aria-label={ariaLabel}>
      <div className="ea-seat-overview-heading">
        <div className="ea-seat-overview-title">
          <h3>{title}</h3>
          {status}
        </div>
        {actions === undefined ? null : <div className="ea-seat-overview-actions">{actions}</div>}
      </div>
      {balances.length > 0 ? (
        <dl className="ea-seat-balances" aria-label={balancesLabel}>
          {balances.map((balance) => (
            <div key={balance.label}>
              <dt>{balance.label}</dt>
              <dd>{balance.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className="ea-seat-capacity-sentence">{capacitySentence}</p>
      {hasPositiveTotal ? (
        <div
          className="ea-seat-progress"
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={boundedUsed}
          aria-valuetext={`${used} / ${total}`}
        >
          <span style={{ width: `${width}%` }} />
        </div>
      ) : (
        <div className="ea-seat-progress" aria-hidden="true">
          <span style={{ width: '0%' }} />
        </div>
      )}
      <dl className="ea-seat-overview-meta">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
