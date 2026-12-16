import { useId, useState, type FormEvent } from 'react';
import {
  MCP_LIFECYCLE_STATUSES,
  MCP_VISIBILITIES,
  type McpLifecycleStatus,
  type McpServer,
  type McpVisibility,
} from '../services/enterpriseAdminConnectorsService.ts';
import type { ConnectorsMessages } from '../i18n.ts';
import { lifecycleLabel, visibilityLabel } from '../connectorsView.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

export interface ServerPublishSettingsValues {
  readonly visibility: McpVisibility;
  readonly lifecycleStatus: McpLifecycleStatus;
}

/**
 * Standalone publishing-settings quick edit, launched from the row
 * more-actions menu (or the detail drawer): visibility and lifecycle
 * live here instead of the create/edit form, which keeps server
 * defaults on creation. Saving sends only the publishing fields.
 */
export function ServerPublishSettingsDialog({ server, messages, busy, error, onClose, onSubmit }: {
  readonly server: McpServer;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: ServerPublishSettingsValues) => void;
}) {
  const titleId = useId();
  const [visibility, setVisibility] = useState<McpVisibility>(server.visibility as McpVisibility);
  const [lifecycleStatus, setLifecycleStatus] = useState<McpLifecycleStatus>(server.lifecycleStatus as McpLifecycleStatus);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit({ visibility, lifecycleStatus });
  };
  return (
    <AccessibleDialog
      className="ea-drawer ea-connectors-form-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.publishingSettings} · {server.name}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.publishingHint}</p>
          {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.visibility}</span>
              <select value={visibility} disabled={busy} onChange={(event) => setVisibility(event.target.value as McpVisibility)}>
                {MCP_VISIBILITIES.map((entry) => <option key={entry} value={entry}>{visibilityLabel(entry, messages)}</option>)}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.lifecycleStatus}</span>
              <select value={lifecycleStatus} disabled={busy} onChange={(event) => setLifecycleStatus(event.target.value as McpLifecycleStatus)}>
                {MCP_LIFECYCLE_STATUSES.map((status) => <option key={status} value={status}>{lifecycleLabel(status, messages)}</option>)}
              </select>
            </label>
          </div>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
