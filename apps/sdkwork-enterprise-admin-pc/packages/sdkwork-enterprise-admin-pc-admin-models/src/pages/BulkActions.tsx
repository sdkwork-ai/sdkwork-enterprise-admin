import { useId } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';

function interpolate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

export function BulkActionBar({
  selectedCount,
  busy,
  messages,
  onEnable,
  onDisable,
  onEnableAll,
  onDisableAll,
  onDelete,
}: {
  readonly selectedCount: number;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onEnable: () => void;
  readonly onDisable: () => void;
  readonly onEnableAll?: () => void;
  readonly onDisableAll?: () => void;
  readonly onDelete?: () => void;
}) {
  const disabled = busy || selectedCount === 0;
  return (
    <div className="ea-bulk-action-bar" role="group" aria-label={messages.bulkSelectedCount.replace('{count}', String(selectedCount))}>
      <span className="ea-bulk-action-count">
        {interpolate(messages.bulkSelectedCount, { count: selectedCount })}
      </span>
      {onEnableAll === undefined ? null : (
        <button className="ea-button" type="button" disabled={busy} onClick={onEnableAll}>
          {messages.enableAll}
        </button>
      )}
      {onDisableAll === undefined ? null : (
        <button className="ea-button" type="button" disabled={busy} onClick={onDisableAll}>
          {messages.disableAll}
        </button>
      )}
      <button className="ea-button" type="button" disabled={disabled} onClick={onEnable}>
        {messages.bulkEnable}
      </button>
      <button className="ea-button" type="button" disabled={disabled} onClick={onDisable}>
        {messages.bulkDisable}
      </button>
      {onDelete === undefined ? null : (
        <button className="ea-button is-danger" type="button" disabled={disabled} onClick={onDelete}>
          {messages.bulkDelete}
        </button>
      )}
    </div>
  );
}

export function BulkDeleteConfirmDialog({
  count,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly count: number;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  return (
    <EnterpriseAdminModal
      role="alertdialog"
      labelledBy={titleId}
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <h2 id={titleId}>{messages.bulkDeleteConfirmTitle}</h2>
      </header>
      <div className="ea-drawer-body">
        <p>{interpolate(messages.bulkDeleteConfirmHint, { count })}</p>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>
          {busy ? messages.bulkProcessing : messages.bulkDelete}
        </button>
      </footer>
    </EnterpriseAdminModal>
  );
}
