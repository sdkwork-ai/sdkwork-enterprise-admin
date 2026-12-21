import { useEffect, useId, useState } from 'react';
import type {
  ConnectorsPageResult,
  EnterpriseAdminConnectorsService,
  McpConnector,
  McpInvocation,
  McpPrompt,
  McpResource,
  McpServer,
  McpTool,
} from '../services/enterpriseAdminConnectorsService.ts';
import { formatConnectorsMessage, type ConnectorsLocale, type ConnectorsMessages } from '../i18n.ts';
import { connectorsErrorMessage } from '../connectorsErrors.ts';
import {
  formatConnectorsDate,
  healthLabel,
  healthTone,
  invocationTone,
  lifecycleLabel,
  lifecycleTone,
  publishLabel,
  publishTone,
  transportLabel,
  visibilityLabel,
} from '../connectorsView.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { ConnectorsPagination } from './ConnectorsPagination.tsx';
import { ServerBadge } from './ServerTable.tsx';
import {
  CapabilityFormDialog,
  promptCommandFromValues,
  resourceCommandFromValues,
  toolCommandFromValues,
  type CapabilityFormValues,
  type CapabilityItem,
  type CapabilityKind,
} from './CapabilityFormDialog.tsx';
import { DeleteConfirmDialog } from './DeleteConfirmDialog.tsx';

interface ServerDetailDrawerProps {
  readonly server: McpServer;
  readonly service: EnterpriseAdminConnectorsService;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly onClose: () => void;
  readonly onEdit: (server: McpServer) => void;
  readonly onSetRoles: (server: McpServer) => void;
  readonly onPublishSettings: (server: McpServer) => void;
}

const DETAIL_PAGE_SIZE = 5;

export function ServerDetailDrawer({ server, service, locale, messages, onClose, onEdit, onSetRoles, onPublishSettings }: ServerDetailDrawerProps) {
  const titleId = useId();
  const [connectors, setConnectors] = useState<ConnectorsPageResult<McpConnector> | null>(null);
  const [connectorsLoading, setConnectorsLoading] = useState(true);
  const [connectorsError, setConnectorsError] = useState('');
  const [tools, setTools] = useState<ConnectorsPageResult<McpTool> | null>(null);
  const [toolsLoading, setToolsLoading] = useState(true);
  const [toolsError, setToolsError] = useState('');
  const [toolPage, setToolPage] = useState(1);
  const [resources, setResources] = useState<ConnectorsPageResult<McpResource> | null>(null);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [resourcesError, setResourcesError] = useState('');
  const [resourcePage, setResourcePage] = useState(1);
  const [prompts, setPrompts] = useState<ConnectorsPageResult<McpPrompt> | null>(null);
  const [promptsLoading, setPromptsLoading] = useState(true);
  const [promptsError, setPromptsError] = useState('');
  const [promptPage, setPromptPage] = useState(1);
  // Admin-only switch mapped to `mcpAdmin.servers.{tools,resources,prompts}.list?include_disabled`;
  // the app surface never sends it, so the default listing stays enabled-only.
  const [includeDisabled, setIncludeDisabled] = useState(false);
  const [invocations, setInvocations] = useState<ConnectorsPageResult<McpInvocation> | null>(null);
  const [invocationsLoading, setInvocationsLoading] = useState(true);
  const [invocationsError, setInvocationsError] = useState('');
  const [revision, setRevision] = useState(0);
  const [capabilityDialog, setCapabilityDialog] = useState<{ readonly kind: CapabilityKind; readonly item: CapabilityItem | null } | null>(null);
  const [pendingCapabilityDelete, setPendingCapabilityDelete] = useState<{ readonly kind: CapabilityKind; readonly item: CapabilityItem } | null>(null);
  const [capabilityBusy, setCapabilityBusy] = useState(false);
  const [capabilityError, setCapabilityError] = useState('');
  const [connectorOptions, setConnectorOptions] = useState<readonly McpConnector[]>([]);

  const openCapabilityDialog = (kind: CapabilityKind, item: CapabilityItem | null): void => {
    setCapabilityError('');
    setCapabilityDialog({ kind, item });
    void service.listConnectors(server.id, { page: 1, pageSize: 200 }).then((next) => {
      setConnectorOptions(next.items);
    }).catch(() => {
      setConnectorOptions(connectors?.items ?? []);
    });
  };

  const runCapabilityMutation = async (action: () => Promise<unknown>): Promise<void> => {
    setCapabilityBusy(true);
    setCapabilityError('');
    try {
      await action();
      setCapabilityDialog(null);
      setPendingCapabilityDelete(null);
      setRevision((value) => value + 1);
    } catch (reason) {
      setCapabilityError(connectorsErrorMessage(reason, messages));
    } finally {
      setCapabilityBusy(false);
    }
  };

  const submitCapability = (values: CapabilityFormValues): void => {
    if (capabilityDialog === null) return;
    const { kind } = capabilityDialog;
    void runCapabilityMutation(async () => {
      if (kind === 'tool') return service.upsertTool(server.id, toolCommandFromValues(values));
      if (kind === 'resource') return service.upsertResource(server.id, resourceCommandFromValues(values));
      return service.upsertPrompt(server.id, promptCommandFromValues(values));
    });
  };

  const confirmCapabilityDelete = (): void => {
    if (pendingCapabilityDelete === null) return;
    const { kind, item } = pendingCapabilityDelete;
    void runCapabilityMutation(async () => {
      if (kind === 'tool') return service.deleteTool(server.id, (item as McpTool).toolKey);
      if (kind === 'resource') return service.deleteResource(server.id, (item as McpResource).resourceKey);
      return service.deletePrompt(server.id, (item as McpPrompt).promptKey);
    });
  };

  const capabilityDeleteCopy = pendingCapabilityDelete === null ? null : {
    title: pendingCapabilityDelete.kind === 'tool'
      ? messages.deleteToolTitle
      : pendingCapabilityDelete.kind === 'resource'
        ? messages.deleteResourceTitle
        : messages.deletePromptTitle,
    hint: pendingCapabilityDelete.kind === 'tool'
      ? messages.deleteToolHint
      : pendingCapabilityDelete.kind === 'resource'
        ? messages.deleteResourceHint
        : messages.deletePromptHint,
    value: pendingCapabilityDelete.kind === 'tool'
      ? (pendingCapabilityDelete.item as McpTool).toolKey
      : pendingCapabilityDelete.kind === 'resource'
        ? (pendingCapabilityDelete.item as McpResource).resourceKey
        : (pendingCapabilityDelete.item as McpPrompt).promptKey,
  };

  useEffect(() => {
    let current = true;
    setConnectorsLoading(true);
    setConnectorsError('');
    void service.listConnectors(server.id, { page: 1, pageSize: DETAIL_PAGE_SIZE }).then((next) => {
      if (current) setConnectors(next);
    }).catch((reason: unknown) => {
      if (current) setConnectorsError(connectorsErrorMessage(reason, messages));
    }).finally(() => {
      if (current) setConnectorsLoading(false);
    });
    return () => { current = false; };
  }, [messages, revision, server.id, service]);

  useEffect(() => {
    let current = true;
    setToolsLoading(true);
    setToolsError('');
    void service.listTools({
      serverId: server.id,
      page: toolPage,
      pageSize: DETAIL_PAGE_SIZE,
      ...(includeDisabled ? { includeDisabled: true } : {}),
    }).then((next) => {
      if (!current) return;
      setTools(next);
      const lastPage = Math.max(1, Math.ceil(next.total / Math.max(1, next.pageSize)));
      if (next.page > lastPage) setToolPage(lastPage);
    }).catch((reason: unknown) => {
      if (current) setToolsError(connectorsErrorMessage(reason, messages));
    }).finally(() => {
      if (current) setToolsLoading(false);
    });
    return () => { current = false; };
  }, [includeDisabled, messages, revision, server.id, service, toolPage]);

  useEffect(() => {
    let current = true;
    setResourcesLoading(true);
    setResourcesError('');
    void service.listResources({
      serverId: server.id,
      page: resourcePage,
      pageSize: DETAIL_PAGE_SIZE,
      ...(includeDisabled ? { includeDisabled: true } : {}),
    }).then((next) => {
      if (!current) return;
      setResources(next);
      const lastPage = Math.max(1, Math.ceil(next.total / Math.max(1, next.pageSize)));
      if (next.page > lastPage) setResourcePage(lastPage);
    }).catch((reason: unknown) => {
      if (current) setResourcesError(connectorsErrorMessage(reason, messages));
    }).finally(() => {
      if (current) setResourcesLoading(false);
    });
    return () => { current = false; };
  }, [includeDisabled, messages, resourcePage, revision, server.id, service]);

  useEffect(() => {
    let current = true;
    setPromptsLoading(true);
    setPromptsError('');
    void service.listPrompts({
      serverId: server.id,
      page: promptPage,
      pageSize: DETAIL_PAGE_SIZE,
      ...(includeDisabled ? { includeDisabled: true } : {}),
    }).then((next) => {
      if (!current) return;
      setPrompts(next);
      const lastPage = Math.max(1, Math.ceil(next.total / Math.max(1, next.pageSize)));
      if (next.page > lastPage) setPromptPage(lastPage);
    }).catch((reason: unknown) => {
      if (current) setPromptsError(connectorsErrorMessage(reason, messages));
    }).finally(() => {
      if (current) setPromptsLoading(false);
    });
    return () => { current = false; };
  }, [includeDisabled, messages, promptPage, revision, server.id, service]);

  const toggleIncludeDisabled = (checked: boolean): void => {
    setIncludeDisabled(checked);
    // Each filtered collection is a different result set; restart every list at
    // page one so an out-of-range page cannot show a false empty state.
    setToolPage(1);
    setResourcePage(1);
    setPromptPage(1);
  };

  useEffect(() => {
    let current = true;
    setInvocationsLoading(true);
    setInvocationsError('');
    void service.listInvocations(server.id, { page: 1, pageSize: DETAIL_PAGE_SIZE }).then((next) => {
      if (current) setInvocations(next);
    }).catch((reason: unknown) => {
      if (current) setInvocationsError(connectorsErrorMessage(reason, messages));
    }).finally(() => {
      if (current) setInvocationsLoading(false);
    });
    return () => { current = false; };
  }, [messages, revision, server.id, service]);

  const retry = (): void => setRevision((value) => value + 1);
  const detailRows: readonly { readonly label: string; readonly content: string }[] = [
    { label: messages.serverKey, content: server.serverKey },
    { label: messages.descriptionField, content: server.description ?? '—' },
    { label: messages.transport, content: transportLabel(server.transport, messages) },
    { label: messages.visibility, content: visibilityLabel(server.visibility, messages) },
    { label: messages.category, content: server.categoryCode ?? messages.categoryNone },
    { label: messages.dataScope, content: server.dataScope },
    { label: messages.allowedRoles, content: server.allowedRoleCodes.length > 0 ? `${formatConnectorsMessage(messages.roleVisibilityRestrictedCount, { count: server.allowedRoleCodes.length })} (${server.allowedRoleCodes.join(', ')})` : messages.visibleToAllRoles },
    { label: messages.tags, content: server.tags.length > 0 ? server.tags.join(', ') : '—' },
    { label: messages.uuid, content: server.uuid },
  ];
  return (
    <AccessibleDialog
      className="ea-drawer ea-connectors-detail-drawer"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{server.name}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <div className="ea-connectors-detail-status">
          <ServerBadge tone={healthTone(server.healthStatus)} label={healthLabel(server.healthStatus, messages)} />
          <ServerBadge tone={lifecycleTone(server.lifecycleStatus)} label={lifecycleLabel(server.lifecycleStatus, messages)} />
        </div>
        <dl className="ea-detail-list ea-connectors-detail-list">
          {detailRows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.content}</dd>
            </div>
          ))}
        </dl>
        <section className="ea-connectors-detail-section" aria-label={messages.detailConnectorsTitle}>
          <h3>{messages.detailConnectorsTitle}</h3>
          {connectorsError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{connectorsError}</p><button className="ea-text-button" type="button" onClick={retry}>{messages.retry}</button></div>
          ) : connectorsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (connectors?.items.length ?? 0) === 0 ? (
            <p className="ea-connectors-muted">{messages.emptyConnectors}</p>
          ) : (
            <ul className="ea-connectors-detail-connectors">
              {(connectors?.items ?? []).map((connector) => <li key={connector.id}>
                <span className="ea-table-title">{connector.connectorKey}<small>{connector.endpointUrl ?? '—'}</small></span>
                <ServerBadge tone={publishTone(connector.publishStatus)} label={publishLabel(connector.publishStatus, messages)} />
              </li>)}
            </ul>
          )}
        </section>
        <div className="ea-connectors-detail-heading">
          <h3>{messages.detailCollectionsTitle}</h3>
          <label className="ea-connectors-tool-toggle">
            <input
              type="checkbox"
              checked={includeDisabled}
              onChange={(event) => toggleIncludeDisabled(event.currentTarget.checked)}
            />
            <span>{messages.includeDisabled}</span>
          </label>
        </div>
        <p className="ea-connectors-muted">{messages.includeDisabledHint}</p>
        <section className="ea-connectors-detail-section" aria-label={messages.detailToolsTitle}>
          <div className="ea-connectors-detail-heading">
            <h3>{messages.detailToolsTitle}</h3>
            <button className="ea-button" type="button" disabled={connectorOptions.length === 0 && (connectors?.items.length ?? 0) === 0} onClick={() => openCapabilityDialog('tool', null)}>+ {messages.createTool}</button>
          </div>
          {toolsError.length > 0 ? (
            <CollectionError error={toolsError} messages={messages} onRetry={retry} />
          ) : toolsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (tools?.items.length ?? 0) === 0 ? (
            <CollectionEmpty
              title={includeDisabled ? messages.emptyAllTools : messages.emptyTools}
              hint={includeDisabled ? messages.emptyAllToolsHint : messages.emptyToolsHint}
            />
          ) : (
            <>
              <div className="ea-table-scroll">
                <table className="ea-table ea-connectors-tool-table" aria-label={messages.detailToolsTitle}>
                  <thead>
                    <tr>
                      <th scope="col">{messages.name}</th>
                      <th scope="col">{messages.toolKey}</th>
                      <th scope="col">{messages.descriptionField}</th>
                      <th scope="col">{messages.riskLevel}</th>
                      <th scope="col">{messages.enabledStatus}</th>
                      <th scope="col">{messages.lifecycleStatus}</th>
                      <th scope="col">{messages.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tools?.items ?? []).map((tool) => (
                      <tr key={tool.id}>
                        <td>
                          <span className="ea-table-title">
                            {tool.name}
                            {tool.requiresApproval ? <small>{messages.requiresApproval}</small> : null}
                          </span>
                        </td>
                        <td>{tool.toolKey}</td>
                        <td>{tool.description ?? '—'}</td>
                        <td>{tool.riskLevel ?? '—'}</td>
                        <td><EnabledBadge enabled={tool.enabled} messages={messages} /></td>
                        <td><ServerBadge tone={lifecycleTone(tool.lifecycleStatus)} label={lifecycleLabel(tool.lifecycleStatus, messages)} /></td>
                        <td className="ea-action-cell">
                          <button type="button" onClick={() => openCapabilityDialog('tool', tool)}>{messages.edit}</button>
                          <button type="button" className="is-danger" onClick={() => { setCapabilityError(''); setPendingCapabilityDelete({ kind: 'tool', item: tool }); }}>{messages.delete}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ConnectorsPagination
                page={tools?.page ?? toolPage}
                pageSize={tools?.pageSize ?? DETAIL_PAGE_SIZE}
                total={tools?.total ?? 0}
                locale={locale}
                messages={messages}
                loading={toolsLoading}
                onPage={setToolPage}
              />
            </>
          )}
        </section>
        <section className="ea-connectors-detail-section" aria-label={messages.detailResourcesTitle}>
          <div className="ea-connectors-detail-heading">
            <h3>{messages.detailResourcesTitle}</h3>
            <button className="ea-button" type="button" disabled={connectorOptions.length === 0 && (connectors?.items.length ?? 0) === 0} onClick={() => openCapabilityDialog('resource', null)}>+ {messages.createResource}</button>
          </div>
          {resourcesError.length > 0 ? (
            <CollectionError error={resourcesError} messages={messages} onRetry={retry} />
          ) : resourcesLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (resources?.items.length ?? 0) === 0 ? (
            <CollectionEmpty
              title={includeDisabled ? messages.emptyAllResources : messages.emptyResources}
              hint={includeDisabled ? messages.emptyAllResourcesHint : messages.emptyResourcesHint}
            />
          ) : (
            <>
              <div className="ea-table-scroll">
                <table className="ea-table ea-connectors-resource-table" aria-label={messages.detailResourcesTitle}>
                  <thead>
                    <tr>
                      <th scope="col">{messages.name}</th>
                      <th scope="col">{messages.resourceKey}</th>
                      <th scope="col">{messages.resourceUri}</th>
                      <th scope="col">{messages.enabledStatus}</th>
                      <th scope="col">{messages.lifecycleStatus}</th>
                      <th scope="col">{messages.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(resources?.items ?? []).map((resource) => (
                      <tr key={resource.id}>
                        <td><span className="ea-table-title">{resource.name}</span></td>
                        <td>{resource.resourceKey}</td>
                        <td>{resource.uri}</td>
                        <td><EnabledBadge enabled={resource.enabled} messages={messages} /></td>
                        <td><ServerBadge tone={lifecycleTone(resource.lifecycleStatus)} label={lifecycleLabel(resource.lifecycleStatus, messages)} /></td>
                        <td className="ea-action-cell">
                          <button type="button" onClick={() => openCapabilityDialog('resource', resource)}>{messages.edit}</button>
                          <button type="button" className="is-danger" onClick={() => { setCapabilityError(''); setPendingCapabilityDelete({ kind: 'resource', item: resource }); }}>{messages.delete}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ConnectorsPagination
                page={resources?.page ?? resourcePage}
                pageSize={resources?.pageSize ?? DETAIL_PAGE_SIZE}
                total={resources?.total ?? 0}
                locale={locale}
                messages={messages}
                loading={resourcesLoading}
                onPage={setResourcePage}
              />
            </>
          )}
        </section>
        <section className="ea-connectors-detail-section" aria-label={messages.detailPromptsTitle}>
          <div className="ea-connectors-detail-heading">
            <h3>{messages.detailPromptsTitle}</h3>
            <button className="ea-button" type="button" disabled={connectorOptions.length === 0 && (connectors?.items.length ?? 0) === 0} onClick={() => openCapabilityDialog('prompt', null)}>+ {messages.createPrompt}</button>
          </div>
          {promptsError.length > 0 ? (
            <CollectionError error={promptsError} messages={messages} onRetry={retry} />
          ) : promptsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (prompts?.items.length ?? 0) === 0 ? (
            <CollectionEmpty
              title={includeDisabled ? messages.emptyAllPrompts : messages.emptyPrompts}
              hint={includeDisabled ? messages.emptyAllPromptsHint : messages.emptyPromptsHint}
            />
          ) : (
            <>
              <div className="ea-table-scroll">
                <table className="ea-table ea-connectors-prompt-table" aria-label={messages.detailPromptsTitle}>
                  <thead>
                    <tr>
                      <th scope="col">{messages.name}</th>
                      <th scope="col">{messages.promptKey}</th>
                      <th scope="col">{messages.enabledStatus}</th>
                      <th scope="col">{messages.lifecycleStatus}</th>
                      <th scope="col">{messages.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(prompts?.items ?? []).map((prompt) => (
                      <tr key={prompt.id}>
                        <td><span className="ea-table-title">{prompt.name}</span></td>
                        <td>{prompt.promptKey}</td>
                        <td><EnabledBadge enabled={prompt.enabled} messages={messages} /></td>
                        <td><ServerBadge tone={lifecycleTone(prompt.lifecycleStatus)} label={lifecycleLabel(prompt.lifecycleStatus, messages)} /></td>
                        <td className="ea-action-cell">
                          <button type="button" onClick={() => openCapabilityDialog('prompt', prompt)}>{messages.edit}</button>
                          <button type="button" className="is-danger" onClick={() => { setCapabilityError(''); setPendingCapabilityDelete({ kind: 'prompt', item: prompt }); }}>{messages.delete}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ConnectorsPagination
                page={prompts?.page ?? promptPage}
                pageSize={prompts?.pageSize ?? DETAIL_PAGE_SIZE}
                total={prompts?.total ?? 0}
                locale={locale}
                messages={messages}
                loading={promptsLoading}
                onPage={setPromptPage}
              />
            </>
          )}
        </section>
        <section className="ea-connectors-detail-section" aria-label={messages.invocationsTitle}>
          <h3>{messages.invocationsTitle}</h3>
          {invocationsError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{invocationsError}</p><button className="ea-text-button" type="button" onClick={retry}>{messages.retry}</button></div>
          ) : invocationsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (invocations?.items.length ?? 0) === 0 ? (
            <p className="ea-connectors-muted">{messages.invocationsEmpty}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-connectors-invocation-table" aria-label={messages.invocationsTitle}>
                <thead>
                  <tr>
                    <th scope="col">{messages.invocationKind}</th>
                    <th scope="col">{messages.invocationTarget}</th>
                    <th scope="col">{messages.invocationStatus}</th>
                    <th scope="col">{messages.invocationAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {(invocations?.items ?? []).map((invocation) => (
                    <tr key={invocation.id}>
                      <td>{invocation.invocationKind}</td>
                      <td className="ea-cell-wrap">{invocation.targetKey}</td>
                      <td><ServerBadge tone={invocationTone(invocation.status)} label={invocation.status} /></td>
                      <td>{formatConnectorsDate(invocation.invokedAt, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        <button className="ea-button" type="button" onClick={() => onSetRoles(server)}>{messages.setVisibleRoles}</button>
        <button className="ea-button" type="button" onClick={() => onPublishSettings(server)}>{messages.publishingSettings}</button>
        <button className="ea-button is-primary" type="button" onClick={() => onEdit(server)}>{messages.editServer}</button>
      </footer>
      {capabilityDialog !== null ? (
        <CapabilityFormDialog
          kind={capabilityDialog.kind}
          item={capabilityDialog.item}
          connectors={connectorOptions.length > 0 ? connectorOptions : (connectors?.items ?? [])}
          messages={messages}
          busy={capabilityBusy}
          error={capabilityError}
          onClose={() => { if (!capabilityBusy) setCapabilityDialog(null); }}
          onSubmit={submitCapability}
        />
      ) : null}
      {pendingCapabilityDelete !== null && capabilityDeleteCopy !== null ? (
        <DeleteConfirmDialog
          title={capabilityDeleteCopy.title}
          hint={capabilityDeleteCopy.hint}
          confirmationValue={capabilityDeleteCopy.value}
          messages={messages}
          busy={capabilityBusy}
          error={capabilityError}
          onClose={() => { if (!capabilityBusy) setPendingCapabilityDelete(null); }}
          onConfirm={confirmCapabilityDelete}
        />
      ) : null}
    </AccessibleDialog>
  );
}

/** Typed error + retry state shared by the tool, resource, and prompt lists. */
function CollectionError({ error, messages, onRetry }: {
  readonly error: string;
  readonly messages: ConnectorsMessages;
  readonly onRetry: () => void;
}) {
  return (
    <div className="ea-message is-error" role="alert">
      <p>{error}</p>
      <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
    </div>
  );
}

/** The two-part honest empty copy of one capability collection. */
function CollectionEmpty({ title, hint }: { readonly title: string; readonly hint: string }) {
  return (
    <>
      <p className="ea-connectors-muted">{title}</p>
      <p className="ea-connectors-muted">{hint}</p>
    </>
  );
}

/** Enabled/disabled badge of one capability row. */
function EnabledBadge({ enabled, messages }: { readonly enabled: boolean; readonly messages: ConnectorsMessages }) {
  return <ServerBadge tone={enabled ? 'active' : 'inactive'} label={enabled ? messages.enabledYes : messages.enabledNo} />;
}
