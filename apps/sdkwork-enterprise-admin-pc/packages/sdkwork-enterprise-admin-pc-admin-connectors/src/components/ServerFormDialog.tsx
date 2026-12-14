import { useId, useState, type FormEvent } from 'react';
import {
  MCP_LIFECYCLE_STATUSES,
  MCP_TRANSPORTS,
  MCP_VISIBILITIES,
  type McpServer,
  type McpServerCategory,
} from '../services/enterpriseAdminConnectorsService.ts';
import {
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type RoleOptionsPort,
  type RoleVisibilityMode,
} from '@sdkwork/enterprise-admin-pc-core';
import type { ConnectorsMessages } from '../i18n.ts';
import { lifecycleLabel, transportLabel, visibilityLabel } from '../connectorsView.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { RoleVisibilityField } from './RoleVisibilityField.tsx';

export interface ServerFormValues {
  readonly serverKey: string;
  readonly name: string;
  readonly description: string;
  readonly transport: string;
  readonly visibility: string;
  readonly categoryCode: string;
  readonly tags: string;
  readonly allowedRoleCodes: readonly string[];
  readonly roleVisibilityMode: RoleVisibilityMode;
  readonly lifecycleStatus: string;
}

interface ServerFormDialogProps {
  readonly server: McpServer | null;
  readonly categories: readonly McpServerCategory[];
  readonly categoriesError: string;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (values: ServerFormValues) => void;
}

const SERVER_KEY_PATTERN = /^mcp\.[a-z0-9_-]+(\.[a-z0-9_-]+)*$/u;

export function serverFormValidationError(values: ServerFormValues, messages: ConnectorsMessages, editing: boolean): string | null {
  if (!editing) {
    const serverKey = values.serverKey.trim();
    if (serverKey.length === 0) return messages.requiredServerKey;
    if (!SERVER_KEY_PATTERN.test(serverKey)) return messages.invalidServerKey;
  }
  if (values.name.trim().length === 0) return messages.requiredName;
  if (values.transport.trim().length === 0) return messages.requiredTransport;
  if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'SELECTION_REQUIRED') return messages.roleVisibilitySelectRequired;
  if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'TOO_MANY_CODES') return messages.validationFailed;
  return null;
}

function initialValues(server: McpServer | null): ServerFormValues {
  return {
    serverKey: server?.serverKey ?? '',
    name: server?.name ?? '',
    description: server?.description ?? '',
    transport: server?.transport ?? 'streamable-http',
    visibility: server?.visibility ?? 'organization',
    categoryCode: server?.categoryCode ?? '',
    tags: server?.tags.join(', ') ?? '',
    allowedRoleCodes: server?.allowedRoleCodes ?? [],
    roleVisibilityMode: roleVisibilityModeForCodes(server?.allowedRoleCodes),
    lifecycleStatus: server?.lifecycleStatus ?? 'draft',
  };
}

export function ServerFormDialog({
  server,
  categories,
  categoriesError,
  messages,
  busy,
  error,
  roleOptionsPort,
  onClose,
  onSubmit,
}: ServerFormDialogProps) {
  const titleId = useId();
  const errorId = useId();
  const editing = server !== null;
  const [values, setValues] = useState<ServerFormValues>(() => initialValues(server));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<ServerFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const validation = serverFormValidationError(values, messages, editing);
    if (validation !== null) {
      setFormError(validation);
      return;
    }
    onSubmit(values);
  };
  const hintId = useId();
  const combinedError = formError ?? error;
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
          <h2 id={titleId}>{editing ? messages.editServer : messages.createServer}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.serverFormHint}</p>
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert" id={errorId}><p>{combinedError}</p></div> : null}
          {!editing ? (
            <label className="ea-form-field">
              <span>{messages.serverKey}</span>
              <input value={values.serverKey} maxLength={191} required disabled={busy} onChange={(event) => update({ serverKey: event.target.value })} />
              <small>{messages.serverKeyHint}</small>
            </label>
          ) : null}
          <label className="ea-form-field">
            <span>{messages.name}</span>
            <input value={values.name} maxLength={200} required disabled={busy} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionField}</span>
            <textarea value={values.description} rows={3} maxLength={2000} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
          </label>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.transport}</span>
              <select value={values.transport} required disabled={busy} onChange={(event) => update({ transport: event.target.value })}>
                {MCP_TRANSPORTS.map((transport) => <option key={transport} value={transport}>{transportLabel(transport, messages)}</option>)}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.visibility}</span>
              <select value={values.visibility} disabled={busy} onChange={(event) => update({ visibility: event.target.value })}>
                {MCP_VISIBILITIES.map((visibility) => <option key={visibility} value={visibility}>{visibilityLabel(visibility, messages)}</option>)}
              </select>
            </label>
          </div>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.category}</span>
              <select value={values.categoryCode} disabled={busy} onChange={(event) => update({ categoryCode: event.target.value })}>
                <option value="">{messages.categoryNone}</option>
                {categories.map((category) => <option key={category.id} value={category.categoryCode}>{category.name}</option>)}
              </select>
            </label>
            {editing ? (
              <label className="ea-form-field">
                <span>{messages.lifecycleStatus}</span>
                <select value={values.lifecycleStatus} disabled={busy} onChange={(event) => update({ lifecycleStatus: event.target.value })}>
                  {MCP_LIFECYCLE_STATUSES.map((status) => <option key={status} value={status}>{lifecycleLabel(status, messages)}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {categoriesError.length > 0 ? <p className="ea-form-error" role="alert">{categoriesError}</p> : null}
          <label className="ea-form-field">
            <span>{messages.tags}</span>
            <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} aria-describedby={hintId} />
            <small id={hintId}>{messages.tagsHint}</small>
          </label>
          <RoleVisibilityField
            mode={values.roleVisibilityMode}
            codes={values.allowedRoleCodes}
            busy={busy}
            messages={messages}
            {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
            onChange={(mode, codes) => update({ roleVisibilityMode: mode, allowedRoleCodes: codes })}
          />
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
