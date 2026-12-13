import type { ConnectorsPageResult, McpConnector } from '../services/enterpriseAdminConnectorsService.ts';
import type { ConnectorsLocale, ConnectorsMessages } from '../i18n.ts';
import { lifecycleLabel, lifecycleTone, publishLabel, publishTone, transportLabel } from '../connectorsView.ts';
import { ConnectorsPagination } from './ConnectorsPagination.tsx';
import { ServerBadge } from './ServerTable.tsx';

export interface ConnectorTableProps {
  readonly result: ConnectorsPageResult<McpConnector> | null;
  readonly loading: boolean;
  readonly errorText: string;
  readonly hasFilters: boolean;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize?: (size: number) => void;
  readonly onEdit: (connector: McpConnector) => void;
  readonly onDelete: (connector: McpConnector) => void;
}

export function ConnectorTable({
  result,
  loading,
  errorText,
  hasFilters,
  locale,
  messages,
  onRetry,
  onPage,
  onPageSize,
  onEdit,
  onDelete,
}: ConnectorTableProps) {
  const rows = result?.items ?? [];
  return (
    <>
      {errorText.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <p>{errorText}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : null}
      {errorText.length === 0 && loading ? (
        <div className="ea-table-state" role="status"><strong>{messages.loading}</strong></div>
      ) : null}
      {errorText.length === 0 && !loading && rows.length === 0 ? (
        <div className="ea-table-state">
          <strong>{hasFilters ? messages.noResults : messages.emptyConnectors}</strong>
          <p>{hasFilters ? messages.noResultsHint : messages.emptyConnectorsHint}</p>
        </div>
      ) : null}
      {errorText.length === 0 && rows.length > 0 ? (
        <div className="ea-table-scroll">
          <table className="ea-table ea-connectors-catalog-table" aria-label={messages.connectorsPanelTitle}>
            <thead>
              <tr>
                <th scope="col">{messages.connectorKey}</th>
                <th scope="col">{messages.transport}</th>
                <th scope="col">{messages.publishStatus}</th>
                <th scope="col">{messages.lifecycleStatus}</th>
                <th scope="col">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((connector) => (
                <tr key={connector.id}>
                  <td>
                    <span className="ea-table-title">
                      {connector.connectorKey}
                      <small>{connector.endpointUrl ?? '—'}</small>
                    </span>
                  </td>
                  <td>{transportLabel(connector.transport, messages)}</td>
                  <td><ServerBadge tone={publishTone(connector.publishStatus)} label={publishLabel(connector.publishStatus, messages)} /></td>
                  <td><ServerBadge tone={lifecycleTone(connector.lifecycleStatus)} label={lifecycleLabel(connector.lifecycleStatus, messages)} /></td>
                  <td>
                    <div className="ea-connectors-row-actions">
                      <button className="ea-text-button" type="button" aria-label={`${messages.editConnector} ${connector.connectorKey}`} onClick={() => onEdit(connector)}>{messages.edit}</button>
                      <button className="ea-text-button" type="button" aria-label={`${messages.deleteConnectorTitle} ${connector.connectorKey}`} onClick={() => onDelete(connector)}>{messages.delete}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {result !== null && !loading && errorText.length === 0 ? (
        <ConnectorsPagination
          page={result.page}
          pageSize={result.pageSize}
          total={result.total}
          locale={locale}
          messages={messages}
          loading={loading}
          onPage={onPage}
          {...(onPageSize !== undefined ? { onPageSize } : {})}
        />
      ) : null}
    </>
  );
}
