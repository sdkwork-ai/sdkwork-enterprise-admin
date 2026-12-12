import type { IamEnterpriseSeatPolicy, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatDateTime } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

export function SeatPolicyPanel({ result, loading, error, messages, locale, canManage, addDisabled = false, onRetry, onPage, onPageSize, onAdd, onEdit, onDelete }: {
  readonly result: IamPageResult<IamEnterpriseSeatPolicy> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly addDisabled?: boolean;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onAdd: () => void;
  readonly onEdit: (policy: IamEnterpriseSeatPolicy) => void;
  readonly onDelete: (policy: IamEnterpriseSeatPolicy) => void;
}) {
  return (
    <section className="ea-panel ea-table-panel" aria-label={messages.policiesTab}>
      <header className="ea-seat-panel-header"><div><h3>{messages.policyTitle}</h3><p>{messages.policyDescription}</p></div><button className="ea-button is-primary" type="button" disabled={!canManage || addDisabled} onClick={onAdd}>+ {messages.addPolicy}</button></header>
      <div className="ea-table-scroll"><table className="ea-table"><thead><tr><th>{messages.policyDepartment}</th><th>{messages.policyType}</th><th>{messages.createdBy}</th><th>{messages.createdAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={5}><div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr> : error ? <tr><td colSpan={5}><div className="ea-table-state" role="alert"><strong>{error || messages.loadFailed}</strong><button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button></div></td></tr> : result?.items.length ? result.items.map((policy) => <tr key={policy.id}><td><strong>{policy.departmentName}</strong><small className="ea-seat-muted">{policy.departmentId}</small></td><td>{policy.allocationType === 'auto' ? messages.policyAuto : messages.policyLogin}<small className="ea-seat-muted">{policy.allocationType === 'auto' ? messages.policyAutoHint : messages.policyLoginHint}</small></td><td>{policy.createdBy ?? '—'}</td><td>{formatSeatDateTime(policy.createdAt, locale)}</td><td className="ea-action-cell ea-seat-row-actions">{canManage ? <><button type="button" onClick={() => onEdit(policy)}>{messages.editPolicy}</button><button type="button" className="is-danger" onClick={() => onDelete(policy)}>{messages.deletePolicy}</button></> : '—'}</td></tr>) : <tr><td colSpan={5}><div className="ea-table-state"><strong>{messages.policyEmpty}</strong><p>{messages.policyEmptyHint}</p>{canManage ? <button className="ea-button" type="button" disabled={addDisabled} onClick={onAdd}>{messages.addPolicy}</button> : null}</div></td></tr>}
      </tbody></table></div>
      <SeatPagination page={result?.page ?? 1} pageSize={result?.pageSize ?? 20} total={result?.total ?? 0} loading={loading} messages={messages} onPage={onPage} onPageSize={onPageSize} />
    </section>
  );
}
