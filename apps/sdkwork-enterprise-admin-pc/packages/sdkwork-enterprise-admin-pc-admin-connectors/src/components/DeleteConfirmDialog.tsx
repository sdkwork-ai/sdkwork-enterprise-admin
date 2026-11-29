import { useId, useRef, useState } from 'react';
import { formatConnectorsMessage, type ConnectorsMessages } from '../i18n.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

interface DeleteConfirmDialogProps {
  readonly title: string;
  readonly hint: string;
  readonly confirmationValue: string;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export function DeleteConfirmDialog({
  title,
  hint,
  confirmationValue,
  messages,
  busy,
  error,
  onClose,
  onConfirm,
}: DeleteConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mismatch = typed.length > 0 && typed.trim() !== confirmationValue;
  const confirmed = typed.trim() === confirmationValue && confirmationValue.length > 0;
  return (
    <AccessibleDialog
      role="alertdialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      busy={busy}
      initialFocusRef={inputRef}
      onClose={onClose}
    >
      <span className="ea-confirm-icon" aria-hidden="true">!</span>
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{hint}</p>
      {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
      <label className="ea-form-field ea-connectors-confirm-field">
        <span>{formatConnectorsMessage(messages.confirmDeleteInput, { value: confirmationValue })}</span>
        <input ref={inputRef} value={typed} disabled={busy} aria-label={messages.confirmDelete} onChange={(event) => setTyped(event.target.value)} />
      </label>
      {mismatch ? <p className="ea-form-error" role="alert">{messages.confirmationMismatch}</p> : null}
      <div className="ea-confirm-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy || !confirmed} onClick={onConfirm}>{busy ? messages.deleting : messages.confirmDelete}</button>
      </div>
    </AccessibleDialog>
  );
}
