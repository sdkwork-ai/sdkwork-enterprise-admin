import { useEffect, useRef } from 'react';
import { DropdownMenu } from '@sdkwork/enterprise-admin-pc-ui';
import type { ConnectorsPageResult, McpServer } from '../services/enterpriseAdminConnectorsService.ts';
import { formatConnectorsMessage, type ConnectorsLocale, type ConnectorsMessages } from '../i18n.ts';
import { healthLabel, healthTone, lifecycleLabel, lifecycleTone, transportLabel, visibilityLabel } from '../connectorsView.ts';
import { ConnectorsPagination } from './ConnectorsPagination.tsx';

export interface ServerTableProps {
  readonly result: ConnectorsPageResult<McpServer> | null;
  readonly loading: boolean;
  readonly errorText: string;
  readonly hasFilters: boolean;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize?: (size: number) => void;
  readonly onDetails: (server: McpServer) => void;
  readonly onConnectors: (server: McpServer) => void;
  readonly onEdit: (server: McpServer) => void;
  readonly onSetRoles: (server: McpServer) => void;
  readonly onToggleStatus: (server: McpServer) => void;
  readonly onPublishSettings: (server: McpServer) => void;
  readonly onDelete: (server: McpServer) => void;
  readonly publishedServerIds: readonly string[];
  readonly publicationBusy: boolean;
  readonly onTogglePublicMarket: (server: McpServer) => void;
  readonly selectedIds: ReadonlySet<string>;
  readonly selectionBusy: boolean;
  readonly onToggleSelection: (id: string, checked: boolean) => void;
  readonly onTogglePageSelection: (checked: boolean) => void;
}

export function ServerTable({
  result,
  loading,
  errorText,
  hasFilters,
  locale,
  messages,
  onRetry,
  onPage,
  onPageSize,
  onDetails,
  onConnectors,
  onEdit,
  onSetRoles,
  onToggleStatus,
  onPublishSettings,
  onDelete,
  publishedServerIds,
  publicationBusy,
  onTogglePublicMarket,
  selectedIds,
  selectionBusy,
  onToggleSelection,
  onTogglePageSelection,
}: ServerTableProps) {
  const rows = result?.items ?? [];
  const allSelected = rows.length > 0 && rows.every((server) => selectedIds.has(server.id));
  const someSelected = rows.some((server) => selectedIds.has(server.id));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [allSelected, someSelected]);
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
          <strong>{hasFilters ? messages.noResults : messages.emptyServers}</strong>
          <p>{hasFilters ? messages.noResultsHint : messages.emptyServersHint}</p>
        </div>
      ) : null}
      {errorText.length === 0 && rows.length > 0 ? (
        <div className="ea-table-scroll">
          <table className="ea-table ea-connectors-servers-table" aria-label={messages.serversPanelTitle}>
            <thead>
              <tr>
                <th className="ea-check-cell">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={messages.selectAllRows}
                    checked={allSelected}
                    disabled={rows.length === 0 || selectionBusy}
                    onChange={(event) => onTogglePageSelection(event.currentTarget.checked)}
                  />
                </th>
                <th scope="col">{messages.name}</th>
                <th scope="col">{messages.transport}</th>
                <th scope="col">{messages.visibility}</th>
                <th scope="col">{messages.healthStatus}</th>
                <th scope="col">{messages.lifecycleStatus}</th>
                <th scope="col">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((server) => (
                <tr key={server.id}>
                  <td className="ea-check-cell">
                    <input
                      type="checkbox"
                      aria-label={formatConnectorsMessage(messages.selectRow, { name: server.name })}
                      checked={selectedIds.has(server.id)}
                      disabled={selectionBusy}
                      onChange={(event) => onToggleSelection(server.id, event.currentTarget.checked)}
                    />
                  </td>
                  <td>
                    <span className="ea-table-title" title={server.description ?? server.name}>
                      {server.name}
                      <small>{server.serverKey}</small>
                    </span>
                  </td>
                  <td>{transportLabel(server.transport, messages)}</td>
                  <td>{visibilityLabel(server.visibility, messages)}<br /><small>{server.allowedRoleCodes.length === 0 ? messages.visibleToAllRoles : formatConnectorsMessage(messages.roleVisibilityRestrictedCount, { count: server.allowedRoleCodes.length })}</small></td>
                  <td><ServerBadge tone={healthTone(server.healthStatus)} label={healthLabel(server.healthStatus, messages)} /></td>
                  <td><ServerBadge tone={lifecycleTone(server.lifecycleStatus)} label={lifecycleLabel(server.lifecycleStatus, messages)} /></td>
                  <td>
                    <div className="ea-connectors-row-actions">
                      <button className="ea-text-button" type="button" aria-label={`${messages.details} ${server.name}`} onClick={() => onDetails(server)}>{messages.details}</button>
                      <button className="ea-text-button" type="button" aria-label={`${messages.connectorsTab} ${server.name}`} onClick={() => onConnectors(server)}>{messages.connectorsTab}</button>
                      <button className="ea-text-button" type="button" aria-label={`${messages.editServer} ${server.name}`} onClick={() => onEdit(server)}>{messages.edit}</button>
                      <button className="ea-text-button" type="button" aria-label={`${messages.setVisibleRoles} ${server.name}`} onClick={() => onSetRoles(server)}>{messages.setVisibleRoles}</button>
                      {server.lifecycleStatus === 'active' ? (
                        <button className="ea-text-button" type="button" aria-label={`${messages.disableServer} ${server.name}`} onClick={() => onToggleStatus(server)}>{messages.disableServer}</button>
                      ) : server.lifecycleStatus === 'disabled' ? (
                        <button className="ea-text-button" type="button" aria-label={`${messages.enableServer} ${server.name}`} onClick={() => onToggleStatus(server)}>{messages.enableServer}</button>
                      ) : null}
                      <DropdownMenu
                        label={messages.moreActions}
                        items={[
                          ...(server.lifecycleStatus === 'active' || server.lifecycleStatus === 'disabled' ? [{
                            id: 'status',
                            label: server.lifecycleStatus === 'active' ? messages.disableServer : messages.enableServer,
                            onSelect: () => onToggleStatus(server),
                          }] : []),
                          { id: 'publish', label: messages.publishingSettings, onSelect: () => onPublishSettings(server) },
                          ...(publishedServerIds.includes(server.id) || server.lifecycleStatus === 'active' ? [{
                            id: 'public-market',
                            label: publishedServerIds.includes(server.id)
                              ? messages.unpublishFromPublicMarket
                              : messages.publishToPublicMarket,
                            disabled: publicationBusy,
                            onSelect: () => onTogglePublicMarket(server),
                          }] : []),
                          { id: 'delete', label: messages.delete, danger: true, onSelect: () => onDelete(server) },
                        ]}
                      />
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

export function ServerBadge({ tone, label }: { readonly tone: string; readonly label: string }) {
  return <span className={`ea-status-badge is-${tone}`}><i aria-hidden="true" />{label}</span>;
}
