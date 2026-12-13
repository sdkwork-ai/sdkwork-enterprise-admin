import type { IamEnterpriseSeatPolicy, IamPageResult } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatDateTime } from '../seatView.ts';
import { SeatPagination } from './SeatPagination.tsx';

export type SeatPolicyTypeFilter = 'all' | 'auto' | 'login';

interface SeatPolicyPanelProps {
  readonly result: IamPageResult<IamEnterpriseSeatPolicy> | null;
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SeatsMessages;
  readonly locale: string;
  readonly canManage: boolean;
  readonly departmentMemberCounts?: ReadonlyMap<string, number>;
  readonly addDisabled?: boolean;
  readonly keyword: string;
  readonly typeFilter: SeatPolicyTypeFilter;
  readonly selectedPolicyIds: ReadonlySet<string>;
  readonly onKeyword: (keyword: string) => void;
  readonly onTypeFilter: (filter: SeatPolicyTypeFilter) => void;
  readonly onTogglePolicy: (policy: IamEnterpriseSeatPolicy, selected: boolean) => void;
  readonly onTogglePagePolicies: (selected: boolean) => void;
  readonly onBatchDelete: () => void;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
  readonly onAdd: () => void;
  readonly onManage: (policy: IamEnterpriseSeatPolicy) => void;
  readonly onDelete: (policy: IamEnterpriseSeatPolicy) => void;
}

export function SeatPolicyPanel(props: SeatPolicyPanelProps) {
  const { result, loading, error, messages, locale, canManage, departmentMemberCounts, addDisabled = false, keyword, typeFilter, selectedPolicyIds } = props;
  const items = result?.items ?? [];
  const allSelected = items.length > 0 && items.every((policy) => selectedPolicyIds.has(policy.id));
  const columns = canManage ? 6 : 5;
  return (
    <section className="ea-seat-table-card" aria-label={messages.policiesTab}>
      <div className="ea-table-toolbar ea-seat-toolbar">
        <label className="ea-search-field"><input value={keyword} onChange={(event) => props.onKeyword(event.target.value)} placeholder={messages.policySearch} aria-label={messages.policySearch} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => props.onKeyword('')}>×</button> : null}</label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={!canManage || selectedPolicyIds.size === 0} onClick={props.onBatchDelete}>{messages.batchDeletePolicies}</button>
        <button className="ea-button is-primary" type="button" disabled={!canManage || addDisabled} onClick={props.onAdd}>{messages.addPolicy}</button>
      </div>
      <div className="ea-table-scroll"><table className="ea-table ea-seat-policy-table"><thead><tr>
        {canManage ? <th className="ea-check-cell"><input type="checkbox" aria-label={messages.selectAll} checked={allSelected} disabled={loading || items.length === 0} onChange={(event) => props.onTogglePagePolicies(event.target.checked)} /></th> : null}
        <th>{messages.policyDepartment}</th>
        <th><span className="ea-seat-method-filter"><span>{messages.policyType}</span><select aria-label={messages.policyType} value={typeFilter} onChange={(event) => props.onTypeFilter(event.target.value === 'auto' || event.target.value === 'login' ? event.target.value : 'all')}><option value="all">{messages.policyTypeAll}</option><option value="auto">{messages.policyAuto}</option><option value="login">{messages.policyLogin}</option></select></span></th>
        <th>{messages.departmentMembers}</th><th>{messages.policyAllocatedAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={columns}><div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr> : error ? <tr><td colSpan={columns}><div className="ea-table-state" role="alert"><strong>{error || messages.loadFailed}</strong><button className="ea-button" type="button" onClick={props.onRetry}>{messages.retry}</button></div></td></tr> : items.length ? items.map((policy) => <tr key={policy.id}>
          {canManage ? <td className="ea-check-cell"><input type="checkbox" aria-label={`${messages.selectAll}: ${policy.departmentName}`} checked={selectedPolicyIds.has(policy.id)} disabled={loading} onChange={(event) => props.onTogglePolicy(policy, event.target.checked)} /></td> : null}
          <td><strong>{policy.departmentName}</strong></td><td>{policy.allocationType === 'auto' ? messages.policyAuto : messages.policyLogin}</td><td>{departmentMemberCounts?.get(policy.departmentId) ?? '—'}</td><td>{formatSeatDateTime(policy.createdAt, locale)}</td><td className="ea-action-cell ea-seat-row-actions">{canManage ? <><button type="button" onClick={() => props.onManage(policy)}>{messages.manageSeats}</button><button type="button" className="is-danger" onClick={() => props.onDelete(policy)}>{messages.deletePolicy}</button></> : '—'}</td></tr>) : <tr><td colSpan={columns}><div className="ea-table-state"><strong>{messages.policyEmpty}</strong><p>{messages.policyEmptyHint}</p>{canManage ? <button className="ea-button" type="button" disabled={addDisabled} onClick={props.onAdd}>{messages.addPolicy}</button> : null}</div></td></tr>}
      </tbody></table></div>
      <SeatPagination page={result?.page ?? 1} pageSize={result?.pageSize ?? 20} total={result?.total ?? 0} loading={loading} messages={messages} onPage={props.onPage} onPageSize={props.onPageSize} />
    </section>
  );
}
