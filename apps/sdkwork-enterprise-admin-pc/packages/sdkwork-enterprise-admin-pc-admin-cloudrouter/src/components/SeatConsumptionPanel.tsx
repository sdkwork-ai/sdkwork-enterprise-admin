import { useEffect, useId, useState } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminSeatConsumptionError,
  type EnterpriseAdminSeatConsumptionService,
  type SeatConsumptionSummary,
} from '../services/seatConsumptionService.ts';
import { seatConsumptionMessages } from '../i18n.ts';

export interface SeatConsumptionTarget {
  readonly seatId?: string;
  readonly membershipSeatAssignmentId?: string;
  readonly enterpriseOrderId?: string;
  readonly userId?: string;
  readonly seatLabel?: string;
  readonly displayName: string;
}

export interface SeatConsumptionPanelProps {
  readonly service: EnterpriseAdminSeatConsumptionService;
  readonly target: SeatConsumptionTarget;
  readonly locale: ConsoleLocale;
  readonly onClose?: () => void;
}

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly summary: SeatConsumptionSummary }
  | { readonly status: 'error'; readonly reason: unknown };

export function SeatConsumptionPanel({ service, target, locale, onClose }: SeatConsumptionPanelProps) {
  const messages = seatConsumptionMessages(locale);
  const titleId = useId();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void service.fetchSeatSummary({
      ...(target.seatId === undefined ? {} : { seatId: target.seatId }),
      ...(target.membershipSeatAssignmentId === undefined ? {} : { membershipSeatAssignmentId: target.membershipSeatAssignmentId }),
      ...(target.enterpriseOrderId === undefined ? {} : { enterpriseOrderId: target.enterpriseOrderId }),
      ...(target.userId === undefined ? {} : { user: target.userId }),
    }).then((summary) => {
      if (active) setState({ status: 'ready', summary });
    }).catch((reason: unknown) => {
      if (active) setState({ status: 'error', reason });
    });
    return () => { active = false; };
  }, [attempt, service, target.enterpriseOrderId, target.membershipSeatAssignmentId, target.seatId, target.userId]);

  const retry = (): void => setAttempt((value) => value + 1);
  const failure = state.status === 'error' && state.reason instanceof EnterpriseAdminSeatConsumptionError
    ? state.reason
    : null;

  return (
    <section className="ea-panel ea-seat-consumption" aria-labelledby={titleId}>
      <div className="ea-seat-consumption-heading">
        <div><h3 id={titleId}>{messages.title}</h3><p>{[target.displayName, target.seatLabel ?? target.seatId ?? target.membershipSeatAssignmentId].filter((part): part is string => part !== undefined && part.length > 0).join(' · ')}</p><small>{messages.description}</small></div>
        {onClose === undefined ? null : <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>}
      </div>
      {state.status === 'loading' ? <p className="ea-seat-table-state" role="status"><span className="ea-loading-dot" />{messages.loading}</p> : null}
      {state.status === 'error' ? <div className="ea-seat-table-state" role="alert">
        <strong>{failure?.code === 'VALIDATION_FAILED' ? messages.validation : failure?.code === 'INVALID_RESPONSE' ? messages.invalidResponse : messages.error}</strong>
        <button className="ea-button" type="button" onClick={retry}>{messages.retry}</button>
      </div> : null}
      {state.status === 'ready' ? state.summary.requestCount === '0'
        ? <div className="ea-seat-table-state"><strong>{messages.empty}</strong><p>{messages.emptyHint}</p></div>
        : <div className="ea-seat-consumption-body">
          <dl className="ea-seat-consumption-metrics">
            <div><dt>{messages.requests}</dt><dd>{state.summary.requestCount}</dd></div>
            <div><dt>{messages.totalTokens}</dt><dd>{state.summary.totalTokens}</dd></div>
            <div><dt>{messages.inputTokens}</dt><dd>{state.summary.inputTokens}</dd></div>
            <div><dt>{messages.cacheReadTokens}</dt><dd>{state.summary.cacheReadTokens}</dd></div>
            <div><dt>{messages.outputTokens}</dt><dd>{state.summary.outputTokens}</dd></div>
            <div><dt>{messages.points}</dt><dd>{state.summary.points}</dd></div>
          </dl>
          <dl className="ea-seat-consumption-metrics">
            <div><dt>{messages.order}</dt><dd>{state.summary.enterpriseOrderId ?? target.enterpriseOrderId}</dd></div>
            <div><dt>{messages.firstRequest}</dt><dd>{state.summary.firstRequestAt ?? '—'}</dd></div>
            <div><dt>{messages.lastRequest}</dt><dd>{state.summary.lastRequestAt ?? '—'}</dd></div>
            <div><dt>{messages.resolvedRequests}</dt><dd>{state.summary.resolvedSeatRequestCount}</dd></div>
            <div><dt>{messages.unresolvedRequests}</dt><dd>{state.summary.unresolvedSeatRequestCount}</dd></div>
          </dl>
          {state.summary.unresolvedSeatRequestCount !== '0' ? <p className="ea-seat-consumption-warning" role="status">{messages.unresolvedWarning}</p> : null}
          <h4>{messages.costs}</h4>
          {state.summary.costs.length === 0 ? <p>—</p> : <ul className="ea-seat-consumption-costs">{state.summary.costs.map((cost) => <li key={cost.currency}><span>{cost.currency}</span><strong>{cost.amount}</strong></li>)}</ul>}
        </div> : null}
    </section>
  );
}
