import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { IamEnterpriseOrder, IamEnterpriseSeat, IamEnterpriseSeatPolicy } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';
import { formatSeatMessage } from '../seatView.ts';

export function ReleaseSeatDialog({ seat, messages, busy, error, onClose, onConfirm }: {
  readonly seat: IamEnterpriseSeat;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  return <ConfirmDialog title={messages.releaseTitle} description={`${seat.displayName} · ${seat.oneIdId ?? seat.userId}`} hint={messages.releaseHint} confirmLabel={busy ? messages.releasing : messages.release} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger />;
}

export function BatchReleaseDialog({ seats, messages, busy, error, onClose, onConfirm }: {
  readonly seats: readonly IamEnterpriseSeat[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const description = seats.map((seat) => seat.displayName).join('、');
  return <ConfirmDialog title={messages.batchReleaseTitle} description={description} hint={messages.batchReleaseHint} confirmLabel={busy ? messages.releasing : messages.batchRelease} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger />;
}

export function DeletePolicyDialog({ policy, messages, busy, error, onClose, onConfirm }: {
  readonly policy: IamEnterpriseSeatPolicy;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: (disposition: 'release' | 'keep') => void;
}) {
  const titleId = useId();
  const firstRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, firstRef);
  const [disposition, setDisposition] = useState<'release' | 'keep'>('release');
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{messages.deletePolicyTitle}</h2><p><strong>{policy.departmentName}</strong></p><p>{messages.deletePolicyHint}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <fieldset className="ea-seat-disposition"><legend className="ea-visually-hidden">{messages.deletePolicyHint}</legend><label><input ref={firstRef} type="radio" name="disposition" checked={disposition === 'release'} onChange={() => setDisposition('release')} /><span><strong>{messages.releaseMembers}</strong><small>{messages.releaseMembersHint}</small></span></label><label><input type="radio" name="disposition" checked={disposition === 'keep'} onChange={() => setDisposition('keep')} /><span><strong>{messages.keepMembers}</strong><small>{messages.keepMembersHint}</small></span></label></fieldset>
        <div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-danger" type="button" disabled={busy} onClick={() => onConfirm(disposition)}>{busy ? messages.saving : messages.deletePolicy}</button></div>
      </section>
    </div>
  );
}

export function ResizeOrderDialog({ order, activeCount, messages, busy, error, onClose, onConfirm }: {
  readonly order: IamEnterpriseOrder;
  readonly activeCount: number;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: (seatName: string, seatCount: number) => void;
}) {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, inputRef);
  const [seatName, setSeatName] = useState(order.seatName ?? '');
  const [seatCount, setSeatCount] = useState(String(order.seatCount ?? activeCount));
  const parsedCount = Number(seatCount);
  const valid = seatName.trim().length > 0 && Number.isSafeInteger(parsedCount) && parsedCount >= Math.max(1, activeCount);
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (valid) onConfirm(seatName.trim(), parsedCount);
  };
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog ea-resize-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{messages.capacityTitle}</h2><p>{messages.capacityHint}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <form onSubmit={submit}><label className="ea-form-field"><span>{messages.seatName}</span><input ref={inputRef} value={seatName} maxLength={100} onChange={(event) => setSeatName(event.target.value)} required /></label><label className="ea-form-field"><span>{messages.capacity}</span><input type="number" min={Math.max(1, activeCount)} max={1000000} step={1} value={seatCount} onChange={(event) => setSeatCount(event.target.value)} aria-describedby={`${titleId}-capacity-hint`} required /></label>{!valid ? <p id={`${titleId}-capacity-hint`} className="ea-form-error" role="alert">{formatSeatMessage(messages.capacityValidation, { assigned: activeCount })}</p> : null}<div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || !valid}>{busy ? messages.saving : messages.save}</button></div></form>
      </section>
    </div>
  );
}

function ConfirmDialog({ title, description, hint, confirmLabel, messages, busy, error, onClose, onConfirm, danger }: {
  readonly title: string;
  readonly description: string;
  readonly hint: string;
  readonly confirmLabel: string;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly danger: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, cancelRef);
  useEffect(() => { if (error) dialogRef.current?.focus(); }, [dialogRef, error]);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
        <h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p><p>{hint}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className={`ea-button${danger ? ' is-danger' : ' is-primary'}`} type="button" disabled={busy} onClick={onConfirm}>{confirmLabel}</button></div>
      </section>
    </div>
  );
}
