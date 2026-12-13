import type { IamEnterpriseSeat, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import type { SeatAllocationFilter } from '../seatAnalytics.ts';
import { allocationMethodLabel, canBulkReleaseSeat, canReleaseSeat, formatSeatDateTime } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

interface SeatMemberTableProps {
  readonly result: IamPageResult<IamEnterpriseSeat> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly keyword: string;
  readonly methodFilter: SeatAllocationFilter;
  readonly selectedIds: ReadonlySet<string>;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly canAssign: boolean;
  readonly canExport: boolean;
  readonly exporting: boolean;
  readonly canReleaseSelected: boolean;
  readonly onKeyword: (keyword: string) => void;
  readonly onMethodFilter: (method: SeatAllocationFilter) => void;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onSelect: (seatId: string, selected: boolean) => void;
  readonly onSelectPage: (selected: boolean) => void;
  readonly onBatchRelease: () => void;
  readonly onRelease: (seat: IamEnterpriseSeat) => void;
  readonly onBlacklistTab: () => void;
  readonly onAssign: () => void;
  readonly onExport: () => void;
}

export function SeatMemberTable(props: SeatMemberTableProps) {
  const { result, loading, error, keyword, methodFilter, selectedIds, messages, locale, canManage, canAssign, canExport, exporting, canReleaseSelected } = props;
  const items = result?.items ?? [];
  const pageSize = result?.pageSize ?? 20;
  const selectable = items.filter(canBulkReleaseSeat);
  const allSelected = selectable.length > 0 && selectable.every((seat) => selectedIds.has(seat.id));
  const columns = canManage ? 6 : 5;
  const filtered = keyword.length > 0 || methodFilter !== 'all';
  return (
    <section className="ea-seat-table-card" aria-label={messages.membersTab}>
      <div className="ea-table-toolbar ea-seat-toolbar">
        <label className="ea-search-field"><input value={keyword} onChange={(event) => props.onKeyword(event.target.value)} placeholder={messages.search} aria-label={messages.search} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => props.onKeyword('')}>×</button> : null}</label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" onClick={props.onBlacklistTab}>{messages.blacklist}</button>
        <button className="ea-button" type="button" disabled={!canManage || !canReleaseSelected} onClick={props.onBatchRelease}>{messages.batchRelease}{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}</button>
        <button className="ea-button" type="button" disabled={!canExport || exporting} onClick={props.onExport}>{exporting ? messages.exporting : messages.export}</button>
        <button className="ea-button is-primary" type="button" disabled={!canAssign} onClick={props.onAssign}>{messages.assign}</button>
      </div>
      <div className="ea-table-scroll"><table className="ea-table ea-seat-table"><thead><tr>
        {canManage ? <th className="ea-check-cell"><input type="checkbox" aria-label={messages.selectAll} checked={allSelected} disabled={loading || selectable.length === 0} onChange={(event) => props.onSelectPage(event.target.checked)} /></th> : null}
        <th>{messages.member}</th><th>{messages.oneId}</th>
        <th><span className="ea-seat-method-filter"><span>{messages.allocationMethod}</span><select aria-label={messages.allocationMethod} value={methodFilter} onChange={(event) => props.onMethodFilter(event.target.value === 'manual' || event.target.value === 'department_auto' || event.target.value === 'department_login' ? event.target.value : 'all')}><option value="all">{messages.methodAll}</option><option value="manual">{messages.manualAllocation}</option><option value="department_auto">{messages.autoAllocation}</option><option value="department_login">{messages.loginAllocation}</option></select></span></th>
        <th>{messages.assignedAt}</th><th className="ea-action-cell">{messages.actions}</th>
      </tr></thead><tbody>
        {loading ? <SeatStateRow columns={columns} title={messages.loading} loading /> : error ? <SeatStateRow columns={columns} alert title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={props.onRetry}>{messages.retry}</button>} /> : items.length > 0 ? items.map((seat) => (
          <tr key={seat.id} className={selectedIds.has(seat.id) ? 'is-selected' : undefined}>
            {canManage ? <td className="ea-check-cell"><input type="checkbox" aria-label={`${messages.selectAll}: ${seat.displayName}`} checked={selectedIds.has(seat.id)} disabled={!canBulkReleaseSeat(seat)} onChange={(event) => props.onSelect(seat.id, event.target.checked)} /></td> : null}
            <td><span className="ea-seat-avatar" aria-hidden="true">{seat.displayName.trim().charAt(0) || '?'}</span><strong className="ea-seat-name">{seat.displayName}</strong></td>
            <td>{seat.oneIdId ?? seat.userId}</td>
            <td>{allocationMethodLabel(seat, messages)}</td>
            <td>{formatSeatDateTime(seat.assignedAt, locale)}</td>
            <td className="ea-action-cell ea-seat-row-actions">
              {seat.seatStatus === 'active' && canManage ? (
                canReleaseSeat(seat)
                  ? <button type="button" onClick={() => props.onRelease(seat)}>{messages.release}</button>
                  : <button type="button" className="is-disabled" disabled title={messages.batchReleasePolicyHint}>{messages.release}</button>
              ) : null}
            </td>
          </tr>
        )) : <SeatStateRow columns={columns} title={filtered ? messages.noResults : messages.noSeats} {...(filtered ? {} : { description: messages.noSeatsHint })} action={filtered ? <button className="ea-button" type="button" onClick={() => { props.onKeyword(''); props.onMethodFilter('all'); }}>{messages.resetFilters}</button> : <button className="ea-button" type="button" disabled={!canAssign} onClick={props.onAssign}>{messages.assign}</button>} />}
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
