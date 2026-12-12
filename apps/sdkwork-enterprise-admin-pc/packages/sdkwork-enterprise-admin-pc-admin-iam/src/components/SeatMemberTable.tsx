import type { IamEnterpriseSeat, IamEnterpriseSeatPolicy, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { allocationMethodLabel, canBulkReleaseSeat, canReleaseSeat, formatSeatDateTime, formatSeatMessage } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

export type SeatFilter = 'all' | 'active' | 'released';

interface SeatMemberTableProps {
  readonly result: IamPageResult<IamEnterpriseSeat> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly keyword: string;
  readonly filter: SeatFilter;
  readonly selectedIds: ReadonlySet<string>;
  readonly policies: readonly IamEnterpriseSeatPolicy[];
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly canAssign: boolean;
  readonly canExport: boolean;
  readonly exporting: boolean;
  readonly canReleaseSelected: boolean;
  readonly onKeyword: (keyword: string) => void;
  readonly onFilter: (filter: SeatFilter) => void;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onSelect: (seatId: string, selected: boolean) => void;
  readonly onSelectPage: (selected: boolean) => void;
  readonly onClearSelection: () => void;
  readonly onBatchRelease: () => void;
  readonly onRelease: (seat: IamEnterpriseSeat) => void;
  readonly onBlacklist: (seat: IamEnterpriseSeat) => void;
  readonly onAssign: () => void;
  readonly onExport: () => void;
  readonly onConsumption?: (seat: IamEnterpriseSeat) => void;
}

export function SeatMemberTable(props: SeatMemberTableProps) {
  const { result, loading, error, keyword, filter, selectedIds, policies, messages, locale, canManage, canAssign, canExport, exporting, canReleaseSelected } = props;
  const items = result?.items ?? [];
  const policyNames = new Map(policies.map((policy) => [policy.id, policy.departmentName]));
  const pageSize = result?.pageSize ?? 20;
  const selectable = items.filter(canBulkReleaseSeat);
  const allSelected = selectable.length > 0 && selectable.every((seat) => selectedIds.has(seat.id));
  return (
    <section className="ea-panel ea-table-panel ea-seat-table-panel" aria-label={messages.membersTab}>
      <div className="ea-table-toolbar ea-seat-toolbar">
        <label className="ea-search-field"><input value={keyword} onChange={(event) => props.onKeyword(event.target.value)} placeholder={messages.search} aria-label={messages.search} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => props.onKeyword('')}>×</button> : null}</label>
        <label className="ea-select-field"><span className="ea-visually-hidden">{messages.status}</span><select value={filter} onChange={(event) => props.onFilter(event.target.value === 'active' || event.target.value === 'released' ? event.target.value : 'all')}><option value="all">{messages.status}</option><option value="active">{messages.active}</option><option value="released">{messages.released}</option></select></label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={!canExport || exporting} onClick={props.onExport}>{exporting ? messages.exporting : messages.export}</button>
        <button className="ea-button is-primary" type="button" disabled={!canAssign} onClick={props.onAssign}>+ {messages.assign}</button>
        <button className="ea-button" type="button" disabled={!canManage || !canReleaseSelected} onClick={props.onBatchRelease}>{messages.batchRelease}{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}</button>
      </div>
      {selectedIds.size > 0 ? <div className="ea-seat-selection" role="status">{formatSeatMessage(messages.selectedCount, { count: selectedIds.size })}<button type="button" className="ea-text-button" onClick={props.onClearSelection}>{messages.clear}</button></div> : null}
      <div className="ea-table-scroll"><table className="ea-table ea-seat-table"><thead><tr>
        {canManage ? <th className="ea-check-cell"><input type="checkbox" aria-label={messages.selectAll} checked={allSelected} disabled={loading || selectable.length === 0} onChange={(event) => props.onSelectPage(event.target.checked)} /></th> : null}
        <th>{messages.member}</th><th>{messages.department}</th><th>{messages.allocationMethod}</th><th>{messages.status}</th><th>{messages.assignedAt}</th><th className="ea-action-cell">{messages.actions}</th>
      </tr></thead><tbody>
        {loading ? <SeatStateRow columns={canManage ? 7 : 6} title={messages.loading} loading /> : error ? <SeatStateRow columns={canManage ? 7 : 6} alert title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={props.onRetry}>{messages.retry}</button>} /> : items.length > 0 ? items.map((seat) => (
          <tr key={seat.id} className={selectedIds.has(seat.id) ? 'is-selected' : undefined}>
            {canManage ? <td className="ea-check-cell"><input type="checkbox" aria-label={`${messages.selectAll}: ${seat.displayName}`} checked={selectedIds.has(seat.id)} disabled={!canBulkReleaseSeat(seat)} onChange={(event) => props.onSelect(seat.id, event.target.checked)} /></td> : null}
            <td><strong>{seat.displayName}</strong><small className="ea-seat-muted">{seat.oneIdId ?? seat.userId}</small>{seat.blacklisted ? <span className="ea-status-badge is-error">{messages.blacklisted}</span> : null}</td>
            <td>{seat.departmentName ?? messages.enterpriseWide}</td>
            <td>{allocationMethodLabel(seat, messages)}{seat.policyId ? <small className="ea-seat-muted">{policyNames.get(seat.policyId) ?? seat.departmentName ?? seat.policyId}</small> : null}</td>
            <td><span className={`ea-status-badge is-${seat.seatStatus === 'active' ? 'active' : 'inactive'}`}><i />{seat.seatStatus === 'active' ? messages.active : messages.released}</span></td>
            <td>{formatSeatDateTime(seat.assignedAt, locale)}{seat.releasedAt ? <small className="ea-seat-release-time">{formatSeatDateTime(seat.releasedAt, locale)}</small> : null}</td>
            <td className="ea-action-cell ea-seat-row-actions">{props.onConsumption === undefined ? null : <button type="button" aria-label={`${messages.consumption}: ${seat.displayName}`} onClick={() => props.onConsumption?.(seat)}>{messages.consumption}</button>}{seat.seatStatus === 'active' && canManage ? <>{canReleaseSeat(seat) ? <button type="button" className="is-danger" onClick={() => props.onRelease(seat)}>{messages.release}</button> : null}{!seat.blacklisted ? <button type="button" onClick={() => props.onBlacklist(seat)}>{messages.blacklist}</button> : null}</> : (!props.onConsumption ? '—' : null)}</td>
          </tr>
        )) : <SeatStateRow columns={canManage ? 7 : 6} title={keyword ? messages.noResults : messages.noSeats} {...(keyword ? {} : { description: messages.noSeatsHint })} action={keyword ? <button className="ea-button" type="button" onClick={() => { props.onKeyword(''); props.onFilter('all'); }}>{messages.resetFilters}</button> : <button className="ea-button" type="button" disabled={!canManage} onClick={props.onAssign}>{messages.assign}</button>} />}
      </tbody></table></div>
      <SeatPagination page={result?.page ?? 1} pageSize={pageSize} total={result?.total ?? 0} loading={loading} messages={messages} onPage={props.onPage} onPageSize={props.onPageSize} />
    </section>
  );
}

function SeatStateRow({ columns, title, description, loading = false, alert = false, action }: {
  readonly columns: number;
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: React.ReactNode;
}) {
  return <tr><td colSpan={columns}><div className="ea-table-state" role={alert ? 'alert' : undefined}>{loading ? <span className="ea-loading-dot" /> : null}<strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div></td></tr>;
}
