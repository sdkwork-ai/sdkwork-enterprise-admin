import { useEffect, useRef, useState } from 'react';
import type { MembershipSeatShrinkResult } from '@sdkwork/order-app-sdk';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';
import {
  isTeamSeatPermissionError,
  readTeamSeatErrorReason,
  type EnterpriseAdminTeamSubscriptionService,
} from '../services/teamSubscriptionService.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { formatCopy, formatDate } from './TeamSubscriptionSummary.tsx';
import { createSeatRequestKey } from '../seatRequestKey.ts';

type ShrinkStage = 'form' | 'review' | 'done';

export interface SeatShrinkDialogProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: string;
  readonly subscriptionId: string;
  readonly expectedVersion: string | null;
  readonly currentSeats: number;
  readonly occupiedSeats: number;
  /** Why this shrink is unavailable; when set the form is not submittable. */
  readonly unavailableReason?: string;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}

/**
 * Irreversible paid seat shrink. The console only collects the target and
 * confirms the impact: the membership service owns the floor and receipt, the
 * order service owns the frozen refund quote and refund obligations. No amount
 * is calculated in the browser.
 */
export function SeatShrinkDialog({
  service,
  messages,
  locale,
  subscriptionId,
  expectedVersion,
  currentSeats,
  occupiedSeats,
  unavailableReason,
  onClose,
  onChanged,
}: SeatShrinkDialogProps) {
  const [stage, setStage] = useState<ShrinkStage>('form');
  const [target, setTarget] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [validation, setValidation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [versionConflict, setVersionConflict] = useState(false);
  const [conflictVersion, setConflictVersion] = useState<string | null>(null);
  const [result, setResult] = useState<MembershipSeatShrinkResult | null>(null);
  const [requestKey, setRequestKey] = useState(() => createSeatRequestKey('ea-seat-shrink'));
  const targetRef = useRef<HTMLInputElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const previousStageRef = useRef<ShrinkStage>(stage);
  const blocked = unavailableReason !== undefined || expectedVersion === null || subscriptionId.trim().length === 0;
  const awaitingFreshVersion = versionConflict && conflictVersion === expectedVersion;

  useEffect(() => {
    if (previousStageRef.current === stage) return;
    previousStageRef.current = stage;
    // The control that triggered the transition (Review / Shrink) may be gone
    // in the next view; keep keyboard focus on the dialog heading.
    headingRef.current?.focus();
  }, [stage]);

  useEffect(() => {
    if (conflictVersion !== null && expectedVersion !== conflictVersion) {
      // The parent refreshed the overview/subscription version; the old
      // conflict is resolved and the user can retry without closing the dialog.
      setConflictVersion(null);
      setVersionConflict(false);
      setError('');
    }
  }, [conflictVersion, expectedVersion]);

  const changeTarget = (value: string): void => {
    setTarget(value);
    setValidation('');
    if (result === null) setRequestKey(createSeatRequestKey('ea-seat-shrink'));
  };

  const review = (): void => {
    if (blocked) return;
    const normalized = target.trim();
    if (!/^\d+$/u.test(normalized)) {
      setValidation(messages.shrinkValidationRequired);
      return;
    }
    const value = BigInt(normalized);
    if (value < 1n) {
      setValidation(messages.shrinkValidationPositive);
      return;
    }
    if (value > BigInt(currentSeats)) {
      setValidation(formatCopy(messages.shrinkValidationExceeds, { count: currentSeats }));
      return;
    }
    if (value < BigInt(Math.max(0, Math.trunc(occupiedSeats)))) {
      setValidation(formatCopy(messages.shrinkValidationBelowOccupied, { count: occupiedSeats }));
      return;
    }
    setValidation('');
    setStage('review');
  };

  const confirm = (): void => {
    if (blocked || expectedVersion === null) return;
    if (!acknowledged) {
      setValidation(messages.shrinkValidationAck);
      return;
    }
    setValidation('');
    setError('');
    setVersionConflict(false);
    setConflictVersion(null);
    setBusy(true);
    void service.shrinkSeats({
      subscriptionId,
      expectedVersion,
      targetSeats: target.trim(),
      idempotencyKey: requestKey,
    }).then((next) => {
      setResult(next);
      setStage('done');
      onChanged();
    }).catch((reason: unknown) => {
      // Any failure may mean the server committed or the cached version is
      // stale; always re-read overview/version/seats from the owning service.
      onChanged();
      if (isTeamSeatPermissionError(reason)) {
        setError(messages.permissionDenied);
        return;
      }
      const reasonCode = readTeamSeatErrorReason(reason);
      if (reasonCode === 'team_seat_shrink_version_conflict') {
        setError(messages.shrinkVersionConflict);
        setVersionConflict(true);
        setConflictVersion(expectedVersion);
        // A version conflict is a new command against a new version; retrying
        // must not replay the old idempotency key.
        setRequestKey(createSeatRequestKey('ea-seat-shrink'));
      } else if (reasonCode === 'team_seat_shrink_below_floor') {
        setError(messages.shrinkBelowFloor);
      } else if (reasonCode === 'team_subscription_inactive') {
        setError(messages.shrinkInactive);
      } else {
        setError(reasonCode === undefined
          ? messages.shrinkFailed
          : `${messages.shrinkFailed} ${formatCopy(messages.shrinkResultErrorReason, { reason: reasonCode })}`);
      }
    }).finally(() => {
      setBusy(false);
    });
  };

  const titleId = 'ea-team-shrink-title';
  const descriptionId = 'ea-team-shrink-description';
  const busyNow = busy;
  const close = (): void => { if (!busyNow) onClose(); };

  const footer = stage === 'form' ? (
    <>
      <button className="ea-button" type="button" onClick={close}>{messages.cancel}</button>
      <button className="ea-button is-primary" type="button" disabled={blocked} onClick={review}>{messages.shrinkReview}</button>
    </>
  ) : stage === 'review' ? (
    <>
      <button className="ea-button" type="button" disabled={busy} onClick={() => { setStage('form'); setValidation('') }}>{messages.shrinkBack}</button>
      <button className="ea-button is-danger" type="button" disabled={busy || blocked || awaitingFreshVersion} onClick={confirm}>
        {busy ? messages.shrinkSubmitting : messages.shrinkConfirm}
      </button>
    </>
  ) : (
    <button className="ea-button" type="button" onClick={close}>{messages.shrinkResultDone}</button>
  );

  return (
    <AccessibleDialog
      className="ea-drawer ea-subscribe-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      describedBy={descriptionId}
      busy={busy}
      {...(stage === 'form' ? { initialFocusRef: targetRef } : {})}
      onClose={close}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId} ref={headingRef} tabIndex={-1}>
            {stage === 'done' ? messages.shrinkResultTitle : messages.shrinkTitle}
          </h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={close}>×</button>
      </header>
      <div className="ea-drawer-body ea-subscribe-body">
        <p id={descriptionId} className="ea-drawer-hint">{messages.shrinkHint}</p>

        {blocked ? (
          <div className="ea-message is-warning" role="alert">
            <strong>{unavailableReason ?? messages.shrinkVersionRequired}</strong>
          </div>
        ) : null}

        {stage === 'form' ? (
          <>
            <div className="ea-message" role="note">
              <p>{formatCopy(messages.shrinkImpactPrevious, { count: currentSeats })}</p>
              <p>{formatCopy(messages.shrinkResultOccupied, { count: occupiedSeats })}</p>
            </div>
            <label className="ea-form-field">
              <span>{messages.shrinkTargetLabel}</span>
              <input
                ref={targetRef}
                inputMode="numeric"
                value={target}
                disabled={blocked}
                placeholder={messages.shrinkTargetPlaceholder}
                onChange={(event) => { changeTarget(event.target.value) }}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); review() } }}
              />
            </label>
            {validation ? <p className="ea-form-error" role="alert">{validation}</p> : null}
          </>
        ) : null}

        {stage === 'review' ? (
          <>
            <div className="ea-message is-warning" role="note">
              <strong>{messages.shrinkImpactTitle}</strong>
              <p>{formatCopy(messages.shrinkImpactPrevious, { count: currentSeats })}</p>
              <p>{formatCopy(messages.shrinkImpactTarget, { count: target.trim() })}</p>
              <p>{formatCopy(messages.shrinkResultOccupied, { count: occupiedSeats })}</p>
              <p>{messages.shrinkImpactServerFloor}</p>
            </div>
            <div className="ea-message" role="note">
              <p>{messages.bulkIrreversible}</p>
              <p>{formatCopy(messages.shrinkResultRequestKey, { key: requestKey })}</p>
            </div>
            <label className="ea-check-field">
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={busy}
                onChange={(event) => { setAcknowledged(event.target.checked); setValidation('') }}
              />
              <span>{messages.shrinkIrreversible}</span>
            </label>
            {validation ? <p className="ea-form-error" role="alert">{validation}</p> : null}
            {error ? (
              <div className="ea-message is-error" role="alert">
                <strong>{error}</strong>
                {versionConflict ? (
                  <button className="ea-button" type="button" onClick={onChanged}>
                    {messages.refresh}
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

        {stage === 'done' && result !== null ? (
          <ShrinkResultView result={result} messages={messages} locale={locale} requestKey={requestKey} />
        ) : null}
      </div>
      <footer className="ea-drawer-footer">{footer}</footer>
    </AccessibleDialog>
  );
}

function ShrinkResultView({
  result,
  messages,
  locale,
  requestKey,
}: {
  readonly result: MembershipSeatShrinkResult;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: string;
  readonly requestKey: string;
}) {
  const quote = result.refundQuote;
  return (
    <>
      <div className="ea-message" role="status">
        <strong>{messages.shrinkResultStatus}</strong>
        <p>{shrinkStatusLabel(result.status, messages)}</p>
        <p>{formatCopy(messages.shrinkImpactPrevious, { count: result.previousSeats })}</p>
        <p>{formatCopy(messages.shrinkImpactTarget, { count: result.targetSeats })}</p>
        <p>{formatCopy(messages.shrinkResultOccupied, { count: result.occupiedSeats })}</p>
        <p>{formatCopy(messages.shrinkResultFloor, { count: result.floorSeats })}</p>
        <p>{formatCopy(messages.shrinkResultVersionAfter, { version: result.subscriptionVersionAfter })}</p>
        {result.replayed ? <p>{messages.shrinkResultReplayed}</p> : null}
        {result.noOp ? <p>{messages.shrinkResultNoReceipt}</p> : null}
      </div>

      <dl className="ea-definition-list">
        <div><dt>{messages.shrinkResultReceipt}</dt><dd>{result.membershipShrinkId ?? messages.shrinkResultNoReceipt}</dd></div>
        {result.membershipReceipt?.acceptedAt !== undefined
          ? <div><dt>{messages.shrinkResultAcceptedAt}</dt><dd>{formatDate(result.membershipReceipt.acceptedAt, locale)}</dd></div>
          : null}
      </dl>
      {result.membershipReceipt?.creditCapPostingId != null ? (
        <p className="ea-muted">{formatCopy(messages.shrinkResultCreditCap, { id: result.membershipReceipt.creditCapPostingId })}</p>
      ) : null}
      {result.membershipReceipt?.handlingRef != null ? (
        <p className="ea-muted">{formatCopy(messages.shrinkResultHandlingRef, { ref: result.membershipReceipt.handlingRef })}</p>
      ) : null}
      <p className="ea-muted">{formatCopy(messages.shrinkResultRequestKey, { key: requestKey })}</p>

      {result.membershipReceipt?.futurePeriods !== undefined && result.membershipReceipt.futurePeriods.length > 0 ? (
        <section aria-label={messages.shrinkResultFuturePeriods}>
          <h3>{formatCopy(messages.shrinkResultFuturePeriods, { count: result.membershipReceipt.futurePeriods.length })}</h3>
          <ul className="ea-team-member-list">
            {result.membershipReceipt.futurePeriods.map((period) => (
              <li key={`${period.periodId}:${period.sourceOrderId}`}>
                <span>{period.periodId}</span>
                <span>{formatCopy(messages.shrinkResultLineSourceOrder, { id: period.sourceOrderId })}</span>
                <span>{formatCopy(messages.shrinkImpactTarget, { count: period.targetSeats })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label={messages.shrinkResultRefundObligation}>
        <h3>{messages.shrinkResultRefundObligation}</h3>
        {result.refundObligationIds.length > 0 ? (
          <p>{formatCopy(messages.shrinkResultRefundObligationIds, { ids: result.refundObligationIds.join(', ') })}</p>
        ) : (
          <p>{messages.detailUnsupportedValue}</p>
        )}
        {result.refundStatus !== null ? (
          <p>{formatCopy(messages.shrinkResultRefundStatus, { status: result.refundStatus })}</p>
        ) : null}
      </section>

      <section aria-label={messages.shrinkResultRefundQuote}>
        <h3>{messages.shrinkResultRefundQuote}</h3>
        {quote === null ? (
          <p>{messages.shrinkResultQuoteUnavailable}</p>
        ) : (
          <>
            <p>{formatCopy(messages.shrinkResultQuotedRefund, { currency: quote.currencyCode, amount: quote.quotedRefundMinor })}</p>
            <p>{formatCopy(messages.shrinkResultRefundableBefore, { currency: quote.currencyCode, amount: quote.refundableBeforeMinor })}</p>
            <ul className="ea-team-member-list">
              {quote.lines.map((line, index) => (
                <li key={`${line.periodId}:${line.sourceOrderId}:${String(index)}`}>
                  <div>
                    <strong>{line.periodKind === 'current' ? messages.shrinkResultLineCurrent : messages.shrinkResultLineFuture}</strong>
                    <div className="ea-muted">
                      {formatCopy(messages.shrinkResultLinePeriod, { start: formatDate(line.periodStartsAt, locale), end: formatDate(line.periodEndsAt, locale) })}
                    </div>
                    <div className="ea-muted">
                      {formatCopy(messages.shrinkResultLineSourceOrder, { id: line.sourceOrderId })}
                    </div>
                  </div>
                  <span>{formatCopy(messages.shrinkResultQuotedRefund, { currency: line.currencyCode, amount: line.quotedRefundMinor })}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

function shrinkStatusLabel(status: MembershipSeatShrinkResult['status'], messages: TeamSubscriptionMessages): string {
  switch (status) {
    case 'no_op': return messages.shrinkStatusNoOp;
    case 'no_refund': return messages.shrinkStatusNoRefund;
    case 'refund_obligation_pending': return messages.shrinkStatusRefundPending;
    case 'refunded': return messages.shrinkStatusRefunded;
    default: return messages.shrinkStatusUnknown;
  }
}
