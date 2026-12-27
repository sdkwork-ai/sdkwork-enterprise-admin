import { useId, useState, type FormEvent } from 'react';
import {
  MCP_AUTH_TYPES,
  MCP_LIFECYCLE_STATUSES,
  MCP_PUBLISH_STATUSES,
  MCP_TRANSPORTS,
  type McpConnector,
} from '../services/enterpriseAdminConnectorsService.ts';
import { generateEntityCode } from '@sdkwork/enterprise-admin-pc-core';
import type { ConnectorsMessages } from '../i18n.ts';
import { formatConnectorsMessage } from '../i18n.ts';
import { authTypeLabel, lifecycleLabel, publishLabel, transportLabel } from '../connectorsView.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

export interface ConnectorFormValues {
  readonly connectorKey: string;
  readonly transport: string;
  readonly endpointUrl: string;
  readonly commandRef: string;
  readonly authType: string;
  readonly secretRef: string;
  readonly timeoutMs: string;
  readonly argsJson: string;
  readonly envSchemaJson: string;
  readonly retryPolicyJson: string;
  readonly publishStatus: string;
  readonly lifecycleStatus: string;
}

interface ConnectorFormDialogProps {
  readonly connector: McpConnector | null;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: ConnectorFormValues) => void;
}

const CONNECTOR_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const HTTP_URL_PATTERN = /^https?:\/\/\S+$/u;
const POSITIVE_INTEGER_PATTERN = /^[1-9][0-9]*$/u;

function isJsonObjectTextInvalid(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed !== 'object' || parsed === null || Array.isArray(parsed);
  } catch {
    return true;
  }
}

export function connectorFormValidationError(values: ConnectorFormValues, messages: ConnectorsMessages): string | null {
  const connectorKey = values.connectorKey.trim();
  if (connectorKey.length === 0) return messages.requiredConnectorKey;
  if (!CONNECTOR_KEY_PATTERN.test(connectorKey)) return messages.invalidConnectorKey;
  const transport = values.transport.trim();
  if (transport.length === 0) return messages.requiredTransport;
  const endpointUrl = values.endpointUrl.trim();
  const commandRef = values.commandRef.trim();
  if (transport === 'stdio') {
    if (commandRef.length === 0) return messages.requiredCommandRef;
  } else if (endpointUrl.length === 0) {
    return messages.requiredEndpointUrl;
  }
  if (endpointUrl.length > 0 && !HTTP_URL_PATTERN.test(endpointUrl)) return messages.invalidEndpointUrl;
  const timeoutMs = values.timeoutMs.trim();
  if (timeoutMs.length > 0) {
    if (!POSITIVE_INTEGER_PATTERN.test(timeoutMs) || !Number.isSafeInteger(Number(timeoutMs))) return messages.invalidTimeout;
  }
  const jsonFields: readonly { readonly value: string; readonly label: string }[] = [
    { value: values.argsJson, label: messages.argsJson },
    { value: values.envSchemaJson, label: messages.envSchemaJson },
    { value: values.retryPolicyJson, label: messages.retryPolicyJson },
  ];
  for (const field of jsonFields) {
    if (isJsonObjectTextInvalid(field.value)) {
      return formatConnectorsMessage(messages.invalidJson, { field: field.label });
    }
  }
  return null;
}

function initialValues(connector: McpConnector | null): ConnectorFormValues {
  return {
    connectorKey: connector?.connectorKey ?? '',
    transport: connector?.transport ?? 'streamable-http',
    endpointUrl: connector?.endpointUrl ?? '',
    commandRef: '',
    authType: 'none',
    secretRef: '',
    timeoutMs: '',
    argsJson: '',
    envSchemaJson: '',
    retryPolicyJson: '',
    publishStatus: connector?.publishStatus ?? 'draft',
    lifecycleStatus: connector?.lifecycleStatus ?? 'draft',
  };
}

export function ConnectorFormDialog({
  connector,
  messages,
  busy,
  error,
  onClose,
  onSubmit,
}: ConnectorFormDialogProps) {
  const titleId = useId();
  const editing = connector !== null;
  const [values, setValues] = useState<ConnectorFormValues>(() => initialValues(connector));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<ConnectorFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const nextValues = editing
      ? values
      : {
          ...values,
          connectorKey: generateEntityCode(values.endpointUrl.trim() || values.commandRef.trim() || 'connector', {
            prefix: 'connector-',
            fallback: 'connector',
            maxBaseLength: 32,
          }),
        };
    const validation = connectorFormValidationError(nextValues, messages);
    if (validation !== null) {
      setFormError(validation);
      return;
    }
    onSubmit(nextValues);
  };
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
          <h2 id={titleId}>{editing ? messages.editConnector : messages.createConnector}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.connectorFormHint}</p>
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
          {editing ? (
            <div className="ea-message is-warning" role="note">
              <p>{messages.connectorReplaceHint}</p>
              <p>{messages.connectorDefaultsHint}</p>
            </div>
          ) : null}
          <label className="ea-form-field">
            <span>{messages.transport}</span>
            <select value={values.transport} required disabled={busy} onChange={(event) => update({ transport: event.target.value })}>
              {MCP_TRANSPORTS.map((transport) => <option key={transport} value={transport}>{transportLabel(transport, messages)}</option>)}
            </select>
          </label>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.endpointUrl}</span>
              <input value={values.endpointUrl} disabled={busy} placeholder="https://" onChange={(event) => update({ endpointUrl: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.commandRef}</span>
              <input value={values.commandRef} disabled={busy} onChange={(event) => update({ commandRef: event.target.value })} />
            </label>
          </div>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.authType}</span>
              <select value={values.authType} disabled={busy} onChange={(event) => update({ authType: event.target.value })}>
                {MCP_AUTH_TYPES.map((authType) => <option key={authType} value={authType}>{authTypeLabel(authType, messages)}</option>)}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.secretRef}</span>
              <input value={values.secretRef} disabled={busy} onChange={(event) => update({ secretRef: event.target.value })} />
            </label>
          </div>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.timeoutMs}</span>
              <input inputMode="numeric" value={values.timeoutMs} disabled={busy} onChange={(event) => update({ timeoutMs: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.publishStatus}</span>
              <select value={values.publishStatus} disabled={busy} onChange={(event) => update({ publishStatus: event.target.value })}>
                {MCP_PUBLISH_STATUSES.map((status) => <option key={status} value={status}>{publishLabel(status, messages)}</option>)}
              </select>
            </label>
          </div>
          <label className="ea-form-field">
            <span>{messages.lifecycleStatus}</span>
            <select value={values.lifecycleStatus} disabled={busy} onChange={(event) => update({ lifecycleStatus: event.target.value })}>
              {MCP_LIFECYCLE_STATUSES.map((status) => <option key={status} value={status}>{lifecycleLabel(status, messages)}</option>)}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.argsJson}</span>
            <textarea rows={3} value={values.argsJson} disabled={busy} onChange={(event) => update({ argsJson: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.envSchemaJson}</span>
            <textarea rows={3} value={values.envSchemaJson} disabled={busy} onChange={(event) => update({ envSchemaJson: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.retryPolicyJson}</span>
            <textarea rows={3} value={values.retryPolicyJson} disabled={busy} onChange={(event) => update({ retryPolicyJson: event.target.value })} />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
