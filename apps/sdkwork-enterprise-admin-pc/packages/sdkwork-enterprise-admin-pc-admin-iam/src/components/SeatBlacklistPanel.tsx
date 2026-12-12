import type { IamEnterpriseSeatBlacklistEntry, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatDateTime } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

export function SeatBlacklistPanel({ result, loading, error, messages, locale, canManage, onRetry, onPage, onPageSize, onAdd, onRemove }: {
  readonly result: IamPageResult<IamEnterpriseSeatBlacklistEntry> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onAdd: () => void;
  readonly onRemove: (entry: IamEnterpriseSeatBlacklistEntry) => void;
}) {
  return (
    <section className="ea-panel ea-table-panel" aria-label={messages.blacklistTitle}>
      <header className="ea-seat-panel-header"><div><h3>{messages.blacklistTitle}</h3><p>{messages.blacklistHint}</p></div><button className="ea-button is-primary" type="button" disabled={!canManage} onClick={onAdd}>+ {messages.addBlacklist}</button></header>
      <div className="ea-table-scroll"><table className="ea-table"><thead><tr><th>{messages.member}</th><th>{messages.department}</th><th>{messages.blacklistReason}</th><th>{messages.createdAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={5}><div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr> : error ? <tr><td colSpan={5}><div className="ea-table-state" role="alert"><strong>{messages.loadFailed}</strong><button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button></div></td></tr> : result?.items.length ? result.items.map((entry) => <tr key={entry.id}><td><strong>{entry.displayName}</strong><small className="ea-seat-muted">{entry.oneIdId ?? entry.userId}</small></td><td>{entry.departmentName ?? messages.enterpriseWide}</td><td>{entry.reason ?? '—'}</td><td>{formatSeatDateTime(entry.createdAt, locale)}</td><td className="ea-action-cell">{canManage ? <button type="button" onClick={() => onRemove(entry)}>{messages.removeBlacklist}</button> : '—'}</td></tr>) : <tr><td colSpan={5}><div className="ea-table-state"><strong>{messages.noMembers}</strong><p>{messages.blacklistHint}</p>{canManage ? <button className="ea-button" type="button" onClick={onAdd}>{messages.addBlacklist}</button> : null}</div></td></tr>}
      </tbody></table></div>
      <SeatPagination page={result?.page ?? 1} pageSize={result?.pageSize ?? 20} total={result?.total ?? 0} loading={loading} messages={messages} onPage={onPage} onPageSize={onPageSize} />
    </section>
  );
}
