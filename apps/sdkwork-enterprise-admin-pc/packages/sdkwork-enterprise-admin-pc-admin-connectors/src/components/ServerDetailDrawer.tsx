import { useEffect, useId, useState } from 'react';
import type {
  ConnectorsPageResult,
  EnterpriseAdminConnectorsService,
  McpConnector,
  McpInvocation,
  McpServer,
  McpTool,
} from '../services/enterpriseAdminConnectorsService.ts';
import type { ConnectorsLocale, ConnectorsMessages } from '../i18n.ts';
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

interface ServerDetailDrawerProps {
  readonly server: McpServer;
  readonly service: EnterpriseAdminConnectorsService;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly onClose: () => void;
  readonly onEdit: (server: McpServer) => void;
}

const DETAIL_PAGE_SIZE = 5;

export function ServerDetailDrawer({ server, service, locale, messages, onClose, onEdit }: ServerDetailDrawerProps) {
  const titleId = useId();
  const [connectors, setConnectors] = useState<ConnectorsPageResult<McpConnector> | null>(null);
  const [connectorsLoading, setConnectorsLoading] = useState(true);
  const [connectorsError, setConnectorsError] = useState('');
  const [tools, setTools] = useState<ConnectorsPageResult<McpTool> | null>(null);
  const [toolsLoading, setToolsLoading] = useState(true);
  const [toolsError, setToolsError] = useState('');
  const [toolPage, setToolPage] = useState(1);
  // Admin-only switch mapped to `mcpAdmin.listTools?include_disabled`; the app
  // surface never sends it, so the default listing stays enabled-only.
  const [includeDisabledTools, setIncludeDisabledTools] = useState(false);
  const [invocations, setInvocations] = useState<ConnectorsPageResult<McpInvocation> | null>(null);
  const [invocationsLoading, setInvocationsLoading] = useState(true);
  const [invocationsError, setInvocationsError] = useState('');
  const [revision, setRevision] = useState(0);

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
      ...(includeDisabledTools ? { includeDisabled: true } : {}),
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
  }, [includeDisabledTools, messages, revision, server.id, service, toolPage]);

  const toggleIncludeDisabledTools = (checked: boolean): void => {
    setIncludeDisabledTools(checked);
    // The filtered collection is a different result set; restart at page one so
    // an out-of-range page cannot show a false empty state.
    setToolPage(1);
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
    { label: messages.transport, content: transportLabel(server.transport, messages) },
    { label: messages.visibility, content: visibilityLabel(server.visibility, messages) },
    { label: messages.category, content: server.categoryCode ?? messages.categoryNone },
    { label: messages.dataScope, content: server.dataScope },
    { label: messages.allowedRoles, content: server.allowedRoleCodes.length > 0 ? server.allowedRoleCodes.join(', ') : messages.allowedRolesHint },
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
          <p className="ea-eyebrow">{messages.detailTitle}</p>
          <h2 id={titleId}>{server.name}</h2>
          <p>{server.description ?? server.serverKey}</p>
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
        <section className="ea-connectors-detail-section" aria-label={messages.detailToolsTitle}>
          <div className="ea-connectors-detail-heading">
            <h3>{messages.detailToolsTitle}</h3>
            <label className="ea-connectors-tool-toggle">
              <input
                type="checkbox"
                checked={includeDisabledTools}
                onChange={(event) => toggleIncludeDisabledTools(event.currentTarget.checked)}
              />
              <span>{messages.includeDisabledTools}</span>
            </label>
          </div>
          <p className="ea-connectors-muted">{messages.includeDisabledToolsHint}</p>
          {toolsError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{toolsError}</p><button className="ea-text-button" type="button" onClick={retry}>{messages.retry}</button></div>
          ) : toolsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (tools?.items.length ?? 0) === 0 ? (
            includeDisabledTools ? (
              <>
                <p className="ea-connectors-muted">{messages.emptyAllTools}</p>
                <p className="ea-connectors-muted">{messages.emptyAllToolsHint}</p>
              </>
            ) : (
              <>
                <p className="ea-connectors-muted">{messages.emptyTools}</p>
                <p className="ea-connectors-muted">{messages.emptyToolsHint}</p>
              </>
            )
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
                        <td><ServerBadge tone={tool.enabled ? 'active' : 'inactive'} label={tool.enabled ? messages.enabledYes : messages.enabledNo} /></td>
                        <td><ServerBadge tone={lifecycleTone(tool.lifecycleStatus)} label={lifecycleLabel(tool.lifecycleStatus, messages)} /></td>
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
        <section className="ea-connectors-detail-section" aria-label={messages.invocationsTitle}>
          <h3>{messages.invocationsTitle}</h3>
          {invocationsError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{invocationsError}</p><button className="ea-text-button" type="button" onClick={retry}>{messages.retry}</button></div>
          ) : invocationsLoading ? (
            <p className="ea-connectors-muted">{messages.loading}</p>
          ) : (invocations?.items.length ?? 0) === 0 ? (
            <p className="ea-connectors-muted">{messages.invocationsEmpty}</p>
          ) : (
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
                    <td>{invocation.targetKey}</td>
                    <td><ServerBadge tone={invocationTone(invocation.status)} label={invocation.status} /></td>
                    <td>{formatConnectorsDate(invocation.invokedAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        <button className="ea-button is-primary" type="button" onClick={() => onEdit(server)}>{messages.editServer}</button>
      </footer>
    </AccessibleDialog>
  );
}
