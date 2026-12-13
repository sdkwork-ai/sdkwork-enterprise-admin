import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { IamEnterpriseOrder, IamEnterpriseSeat, IamEnterpriseSeatBlacklistEntry, IamEnterpriseSeatPolicy } from '../services/enterpriseAdminIamService.ts';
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
  const hint = seat.allocationMethod === 'department_login' ? messages.releaseLoginHint : messages.releaseHint;
  return <ConfirmDialog title={messages.releaseTitle} description={formatSeatMessage(messages.releaseDescription, { name: seat.displayName })} hint={hint} confirmLabel={busy ? messages.releasing : messages.release} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger />;
}

export function BatchReleaseDialog({ seats, messages, busy, error, onClose, onConfirm }: {
  readonly seats: readonly IamEnterpriseSeat[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const loginSeats = seats.filter((seat) => seat.allocationMethod === 'department_login');
  return (
    <ConfirmDialog title={messages.batchReleaseTitle} description={formatSeatMessage(messages.batchReleaseDescription, { count: seats.length })} confirmLabel={busy ? messages.releasing : messages.batchRelease} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger>
      <ul className="ea-seat-confirm-names">{seats.map((seat) => <li key={seat.id}>{seat.displayName}</li>)}</ul>
      <p>{messages.batchReleaseHint}</p>
      {loginSeats.length > 0 ? <>
        <p className="ea-seat-confirm-warning">{formatSeatMessage(messages.batchReleaseLoginWarning, { count: loginSeats.length })}</p>
        <p>{messages.batchReleaseLoginHint}</p>
        <ul className="ea-seat-confirm-names">{loginSeats.map((seat) => <li key={seat.id}>{seat.displayName}</li>)}</ul>
      </> : null}
    </ConfirmDialog>
  );
}

export function BatchRemoveBlacklistDialog({ entries, messages, busy, error, onClose, onConfirm }: {
  readonly entries: readonly IamEnterpriseSeatBlacklistEntry[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  return (
    <ConfirmDialog title={messages.batchRemoveBlacklistTitle} description={entries.map((entry) => entry.displayName).join('、')} hint={messages.batchRemoveBlacklistHint} confirmLabel={busy ? messages.saving : messages.batchRemoveBlacklist} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger />
  );
}

export function AssignChooserDialog({ messages, busy, onClose, onChooseMember, onChooseDepartment }: {
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onChooseMember: () => void;
  readonly onChooseDepartment: () => void;
}) {
  const titleId = useId();
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, firstRef);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{messages.assignChooseTitle}</h2>
        <div className="ea-seat-assign-choices">
          <button ref={firstRef} type="button" className="ea-seat-assign-choice" disabled={busy} onClick={onChooseMember}><strong>{messages.assignToMembers}</strong><small>{messages.assignToMembersHint}</small></button>
          <button type="button" className="ea-seat-assign-choice" disabled={busy} onClick={onChooseDepartment}><strong>{messages.assignToDepartment}</strong><small>{messages.assignToDepartmentHint}</small></button>
        </div>
        <div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button></div>
      </section>
    </div>
  );
}

export function BatchBlacklistDialog({ seats, messages, busy, error, onClose, onConfirm }: {
  readonly seats: readonly IamEnterpriseSeat[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const description = seats.map((seat) => seat.displayName).join('、');
  return <ConfirmDialog title={messages.batchBlacklistTitle} description={description} hint={messages.batchBlacklistHint} confirmLabel={busy ? messages.saving : messages.batchBlacklist} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger />;
}

export function RemoveBlacklistDialog({ displayName, autoPolicy = false, messages, busy, error, onClose, onConfirm }: {
  readonly displayName: string;
  readonly autoPolicy?: boolean;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const hint = autoPolicy ? `${messages.removeBlacklistHint} ${messages.removeBlacklistAutoHint}` : messages.removeBlacklistHint;
  return <ConfirmDialog title={messages.removeBlacklistTitle} description={displayName} hint={hint} confirmLabel={busy ? messages.saving : messages.removeBlacklist} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger={false} />;
}

export function TransferSeatDialog({ seat, memberDisplayName, messages, busy, error, onClose, onConfirm }: {
  readonly seat: IamEnterpriseSeat;
  readonly memberDisplayName: string;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  return <ConfirmDialog title={messages.transferDialogTitle} description={`${seat.displayName} → ${memberDisplayName}`} hint={messages.transferDialogHint} confirmLabel={busy ? messages.saving : messages.transferConfirm} messages={messages} busy={busy} error={error} onClose={onClose} onConfirm={onConfirm} danger={false} />;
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
  const typeLabel = policy.allocationType === 'auto' ? messages.policyAuto : messages.policyLogin;
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{messages.deletePolicyTitle}</h2><p>{formatSeatMessage(messages.deletePolicyDescription, { department: policy.departmentName, type: typeLabel })}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <DispositionFieldset messages={messages} disposition={disposition} onChange={setDisposition} firstRef={firstRef} />
        <div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-danger" type="button" disabled={busy} onClick={() => onConfirm(disposition)}>{busy ? messages.saving : messages.deletePolicy}</button></div>
      </section>
    </div>
  );
}

export function BatchDeletePolicyDialog({ policies, messages, busy, error, onClose, onConfirm }: {
  readonly policies: readonly IamEnterpriseSeatPolicy[];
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
        <h2 id={titleId}>{messages.batchDeletePoliciesTitle}</h2><p>{formatSeatMessage(messages.batchDeletePoliciesDescription, { count: policies.length })}</p>
        <ul className="ea-seat-confirm-names">{policies.map((policy) => <li key={policy.id}>{policy.departmentName}</li>)}</ul>
        <p>{messages.deletePolicyMembersConfirm}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <DispositionFieldset messages={messages} disposition={disposition} onChange={setDisposition} firstRef={firstRef} />
        <div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-danger" type="button" disabled={busy} onClick={() => onConfirm(disposition)}>{busy ? messages.saving : messages.deletePolicy}</button></div>
      </section>
    </div>
  );
}

function DispositionFieldset({ messages, disposition, onChange, firstRef }: {
  readonly messages: SeatsMessages;
  readonly disposition: 'release' | 'keep';
  readonly onChange: (disposition: 'release' | 'keep') => void;
  readonly firstRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <fieldset className="ea-seat-disposition"><legend className="ea-visually-hidden">{messages.deletePolicyHint}</legend><label><input ref={firstRef} type="radio" name="disposition" checked={disposition === 'release'} onChange={() => onChange('release')} /><span><strong>{messages.releaseMembers}</strong><small>{messages.releaseMembersHint}</small></span></label><label><input type="radio" name="disposition" checked={disposition === 'keep'} onChange={() => onChange('keep')} /><span><strong>{messages.keepMembers}</strong><small>{messages.keepMembersHint}</small></span></label></fieldset>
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
  const valid = seatName.trim().length > 0 && Number.isSafeInteger(parsedCount) && parsedCount >= Math.max(1, activeCount) && parsedCount <= 1_000_000;
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (valid) onConfirm(seatName.trim(), parsedCount);
  };
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog ea-resize-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{messages.capacityTitle}</h2><p>{messages.capacityHint}</p>
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <form onSubmit={submit}><label className="ea-form-field"><span>{messages.seatName}</span><input ref={inputRef} value={seatName} maxLength={100} onChange={(event) => setSeatName(event.target.value)} required /></label><label className="ea-form-field"><span>{messages.capacity}</span><input type="number" min={Math.max(1, activeCount)} max={1000000} step={1} value={seatCount} onChange={(event) => setSeatCount(event.target.value)} aria-describedby={`${titleId}-capacity-hint`} required /></label>{!valid ? <p id={`${titleId}-capacity-hint`} className="ea-form-error" role="alert">{parsedCount > 1_000_000 ? messages.capacityMaxValidation : formatSeatMessage(messages.capacityValidation, { assigned: activeCount })}</p> : null}<div className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || !valid}>{busy ? messages.saving : messages.save}</button></div></form>
      </section>
    </div>
  );
}

function ConfirmDialog({ title, description, hint, confirmLabel, messages, busy, error, onClose, onConfirm, danger, children }: {
  readonly title: string;
  readonly description: string;
  readonly hint?: string;
  readonly confirmLabel: string;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly danger: boolean;
  readonly children?: ReactNode;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, cancelRef);
  useEffect(() => { if (error) dialogRef.current?.focus(); }, [dialogRef, error]);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
        <h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p>{hint ? <p>{hint}</p> : null}{children}
        {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
        <div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className={`ea-button${danger ? ' is-danger' : ' is-primary'}`} type="button" disabled={busy} onClick={onConfirm}>{confirmLabel}</button></div>
      </section>
    </div>
  );
}
