import { useId, useState, type FormEvent } from 'react';
import type {
  McpConnector,
  McpPrompt,
  McpPromptUpsertCommand,
  McpResource,
  McpResourceUpsertCommand,
  McpTool,
  McpToolUpsertCommand,
} from '../services/enterpriseAdminConnectorsService.ts';
import type { ConnectorsMessages } from '../i18n.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

export type CapabilityKind = 'tool' | 'resource' | 'prompt';
export type CapabilityItem = McpTool | McpResource | McpPrompt;

export interface CapabilityFormValues {
  readonly connectorId: string;
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly uri: string;
  readonly mimeType: string;
  readonly riskLevel: string;
  readonly requiresApproval: boolean;
  readonly enabled: boolean;
  readonly sortWeight: string;
  readonly inputSchemaJson: string;
  readonly outputSchemaJson: string;
  readonly argumentsSchemaJson: string;
}

interface CapabilityFormDialogProps {
  readonly kind: CapabilityKind;
  readonly item: CapabilityItem | null;
  readonly connectors: readonly McpConnector[];
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: CapabilityFormValues) => void;
}

const CAPABILITY_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)*$/u;

function itemKey(kind: CapabilityKind, item: CapabilityItem): string {
  if (kind === 'tool') return (item as McpTool).toolKey;
  if (kind === 'resource') return (item as McpResource).resourceKey;
  return (item as McpPrompt).promptKey;
}

function initialValues(kind: CapabilityKind, item: CapabilityItem | null, connectors: readonly McpConnector[]): CapabilityFormValues {
  const base: CapabilityFormValues = {
    connectorId: item?.connectorId ?? connectors[0]?.id ?? '',
    key: item !== null ? itemKey(kind, item) : '',
    name: item?.name ?? '',
    description: '',
    uri: '',
    mimeType: '',
    riskLevel: '',
    requiresApproval: false,
    enabled: item?.enabled ?? true,
    sortWeight: '',
    inputSchemaJson: '',
    outputSchemaJson: '',
    argumentsSchemaJson: '',
  };
  if (item === null) return base;
  if (kind === 'tool') {
    const tool = item as McpTool;
    return { ...base, description: tool.description ?? '', riskLevel: tool.riskLevel ?? '', requiresApproval: tool.requiresApproval };
  }
  if (kind === 'resource') {
    const resource = item as McpResource;
    return { ...base, uri: resource.uri };
  }
  return base;
}

export function capabilityFormValidationError(
  values: CapabilityFormValues,
  kind: CapabilityKind,
  messages: ConnectorsMessages,
): string | null {
  if (values.connectorId.trim().length === 0) return messages.requiredConnectorSelect;
  const key = values.key.trim();
  if (key.length === 0) return messages.requiredCapabilityKey;
  if (!CAPABILITY_KEY_PATTERN.test(key)) return messages.invalidCapabilityKey;
  if (values.name.trim().length === 0) return messages.requiredName;
  if (kind === 'resource' && values.uri.trim().length === 0) return messages.requiredUri;
  const sortWeight = values.sortWeight.trim();
  if (sortWeight.length > 0 && !/^[0-9]+$/u.test(sortWeight)) return messages.invalidSortOrder;
  return null;
}

export function toolCommandFromValues(values: CapabilityFormValues): McpToolUpsertCommand {
  const sortWeight = values.sortWeight.trim();
  return {
    connectorId: values.connectorId,
    toolKey: values.key.trim(),
    name: values.name.trim(),
    enabled: values.enabled,
    requiresApproval: values.requiresApproval,
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.riskLevel.trim().length > 0 ? { riskLevel: values.riskLevel.trim() } : {}),
    ...(values.inputSchemaJson.trim().length > 0 ? { inputSchemaJson: values.inputSchemaJson } : {}),
    ...(values.outputSchemaJson.trim().length > 0 ? { outputSchemaJson: values.outputSchemaJson } : {}),
    ...(sortWeight.length > 0 ? { sortWeight: Number(sortWeight) } : {}),
  };
}

export function resourceCommandFromValues(values: CapabilityFormValues): McpResourceUpsertCommand {
  return {
    connectorId: values.connectorId,
    resourceKey: values.key.trim(),
    uri: values.uri.trim(),
    name: values.name.trim(),
    enabled: values.enabled,
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.mimeType.trim().length > 0 ? { mimeType: values.mimeType.trim() } : {}),
  };
}

export function promptCommandFromValues(values: CapabilityFormValues): McpPromptUpsertCommand {
  return {
    connectorId: values.connectorId,
    promptKey: values.key.trim(),
    name: values.name.trim(),
    enabled: values.enabled,
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.argumentsSchemaJson.trim().length > 0 ? { argumentsSchemaJson: values.argumentsSchemaJson } : {}),
  };
}

export function CapabilityFormDialog({
  kind,
  item,
  connectors,
  messages,
  busy,
  error,
  onClose,
  onSubmit,
}: CapabilityFormDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const editing = item !== null;
  const [values, setValues] = useState<CapabilityFormValues>(() => initialValues(kind, item, connectors));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<CapabilityFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const validation = capabilityFormValidationError(values, kind, messages);
    if (validation !== null) {
      setFormError(validation);
      return;
    }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  const title = kind === 'tool'
    ? (editing ? messages.editTool : messages.createTool)
    : kind === 'resource'
      ? (editing ? messages.editResource : messages.createResource)
      : (editing ? messages.editPrompt : messages.createPrompt);
  const keyLabel = kind === 'tool' ? messages.toolKey : kind === 'resource' ? messages.resourceKey : messages.promptKey;
  return (
    <AccessibleDialog
      className="ea-drawer ea-connectors-form-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      describedBy={descriptionId}
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          <p id={descriptionId}>{messages.capabilityFormHint}</p>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
          <label className="ea-form-field">
            <span>{messages.connectorSelect}</span>
            <select value={values.connectorId} required disabled={busy} onChange={(event) => update({ connectorId: event.target.value })}>
              {connectors.map((connector) => (
                <option key={connector.id} value={connector.id}>{connector.connectorKey}</option>
              ))}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{keyLabel}</span>
            <input value={values.key} maxLength={256} required disabled={busy} onChange={(event) => update({ key: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.name}</span>
            <input value={values.name} maxLength={200} required disabled={busy} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionField}</span>
            <textarea value={values.description} rows={3} maxLength={2000} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
          </label>
          {kind === 'resource' ? (
            <>
              <label className="ea-form-field">
                <span>{messages.resourceUri}</span>
                <input value={values.uri} required disabled={busy} onChange={(event) => update({ uri: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.mimeTypeField}</span>
                <input value={values.mimeType} disabled={busy} onChange={(event) => update({ mimeType: event.target.value })} />
              </label>
            </>
          ) : null}
          {kind === 'tool' ? (
            <>
              <div className="ea-form-grid">
                <label className="ea-form-field">
                  <span>{messages.riskLevel}</span>
                  <input value={values.riskLevel} disabled={busy} onChange={(event) => update({ riskLevel: event.target.value })} />
                </label>
                <label className="ea-form-field">
                  <span>{messages.sortWeightField}</span>
                  <input value={values.sortWeight} inputMode="numeric" disabled={busy} onChange={(event) => update({ sortWeight: event.target.value })} />
                </label>
              </div>
              <label className="ea-form-field">
                <span>{messages.inputSchemaJson}</span>
                <textarea value={values.inputSchemaJson} rows={4} disabled={busy} onChange={(event) => update({ inputSchemaJson: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.outputSchemaJson}</span>
                <textarea value={values.outputSchemaJson} rows={4} disabled={busy} onChange={(event) => update({ outputSchemaJson: event.target.value })} />
              </label>
            </>
          ) : null}
          {kind === 'prompt' ? (
            <label className="ea-form-field">
              <span>{messages.argumentsSchemaJson}</span>
              <textarea value={values.argumentsSchemaJson} rows={4} disabled={busy} onChange={(event) => update({ argumentsSchemaJson: event.target.value })} />
            </label>
          ) : null}
          <label className="ea-connectors-tool-toggle">
            <input type="checkbox" checked={values.enabled} disabled={busy} onChange={(event) => update({ enabled: event.currentTarget.checked })} />
            <span>{messages.enabledStatus}</span>
          </label>
          {kind === 'tool' ? (
            <label className="ea-connectors-tool-toggle">
              <input type="checkbox" checked={values.requiresApproval} disabled={busy} onChange={(event) => update({ requiresApproval: event.currentTarget.checked })} />
              <span>{messages.requiresApproval}</span>
            </label>
          ) : null}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || connectors.length === 0}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
