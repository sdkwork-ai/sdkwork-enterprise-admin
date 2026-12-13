import type { IamEnterpriseSeatBlacklistEntry, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatDateTime } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

interface SeatBlacklistPanelProps {
  readonly result: IamPageResult<IamEnterpriseSeatBlacklistEntry> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly canExport: boolean;
  readonly exporting: boolean;
  readonly keyword: string;
  readonly selectedEntryIds: ReadonlySet<string>;
  readonly onKeyword: (keyword: string) => void;
  readonly onToggleEntry: (entry: IamEnterpriseSeatBlacklistEntry, selected: boolean) => void;
  readonly onTogglePageEntries: (selected: boolean) => void;
  readonly onBatchRemove: () => void;
  readonly onExport: () => void;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onAdd: () => void;
  readonly onRemove: (entry: IamEnterpriseSeatBlacklistEntry) => void;
}

export function SeatBlacklistPanel(props: SeatBlacklistPanelProps) {
  const { result, loading, error, messages, locale, canManage, canExport, exporting, keyword, selectedEntryIds } = props;
  const items = result?.items ?? [];
  const allSelected = items.length > 0 && items.every((entry) => selectedEntryIds.has(entry.id));
  const columns = canManage ? 5 : 4;
  return (
    <section className="ea-seat-table-card" aria-label={messages.blacklistTitle}>
      <div className="ea-table-toolbar ea-seat-toolbar">
        <label className="ea-search-field"><input value={keyword} onChange={(event) => props.onKeyword(event.target.value)} placeholder={messages.blacklistSearch} aria-label={messages.blacklistSearch} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => props.onKeyword('')}>×</button> : null}</label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={!canManage || selectedEntryIds.size === 0} onClick={props.onBatchRemove}>{messages.batchRemoveBlacklist}</button>
        <button className="ea-button" type="button" disabled={!canExport || exporting} onClick={props.onExport}>{exporting ? messages.exporting : messages.export}</button>
        <button className="ea-button is-primary" type="button" disabled={!canManage} onClick={props.onAdd}>{messages.addBlacklist}</button>
      </div>
      <div className="ea-table-scroll"><table className="ea-table ea-seat-blacklist-table"><thead><tr>
        {canManage ? <th className="ea-check-cell"><input type="checkbox" aria-label={messages.selectAll} checked={allSelected} disabled={loading || items.length === 0} onChange={(event) => props.onTogglePageEntries(event.target.checked)} /></th> : null}
        <th>{messages.member}</th><th>{messages.oneId}</th><th>{messages.joinedAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={columns}><div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr> : error ? <tr><td colSpan={columns}><div className="ea-table-state" role="alert"><strong>{messages.loadFailed}</strong><button className="ea-button" type="button" onClick={props.onRetry}>{messages.retry}</button></div></td></tr> : items.length ? items.map((entry) => <tr key={entry.id}>
          {canManage ? <td className="ea-check-cell"><input type="checkbox" aria-label={`${messages.selectAll}: ${entry.displayName}`} checked={selectedEntryIds.has(entry.id)} disabled={loading} onChange={(event) => props.onToggleEntry(entry, event.target.checked)} /></td> : null}
          <td><span className="ea-seat-avatar" aria-hidden="true">{entry.displayName.trim().charAt(0) || '?'}</span><strong className="ea-seat-name">{entry.displayName}</strong></td><td>{entry.oneIdId ?? entry.userId}</td><td>{formatSeatDateTime(entry.createdAt, locale)}</td><td className="ea-action-cell">{canManage ? <button type="button" className="is-danger" onClick={() => props.onRemove(entry)}>{messages.removeBlacklist}</button> : '—'}</td></tr>) : <tr><td colSpan={columns}><div className="ea-table-state"><strong>{messages.noMembers}</strong><p>{messages.blacklistHint}</p>{canManage ? <button className="ea-button" type="button" onClick={props.onAdd}>{messages.addBlacklist}</button> : null}</div></td></tr>}
      </tbody></table></div>
      <SeatPagination page={result?.page ?? 1} pageSize={result?.pageSize ?? 20} total={result?.total ?? 0} loading={loading} messages={messages} onPage={props.onPage} onPageSize={props.onPageSize} />
    </section>
  );
}
