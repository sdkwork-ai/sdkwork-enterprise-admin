import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { OrganizationDepartment } from '@sdkwork/enterprise-admin-pc-core';
import type { IamEnterpriseSeatPolicy, IamSeatAllocationType } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';
import { formatSeatMessage } from '../seatView.ts';
import { isAncestorDepartment, validatePolicySelection } from '../seatPolicyModel.ts';

export { validatePolicySelection } from '../seatPolicyModel.ts';

interface SeatPolicyDialogProps {
  readonly policy: IamEnterpriseSeatPolicy | null;
  readonly policies: readonly IamEnterpriseSeatPolicy[];
  readonly departments: readonly OrganizationDepartment[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly seatName?: string | null | undefined;
  readonly remaining?: number | undefined;
  readonly onClose: () => void;
  readonly onSubmit: (departmentIds: readonly string[], allocationType: IamSeatAllocationType) => void;
}

export function SeatPolicyDialog({ policy, policies, departments, messages, busy, error, seatName, remaining, onClose, onSubmit }: SeatPolicyDialogProps) {
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, searchRef);
  const creating = policy === null;
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set(policy ? [policy.departmentId] : []));
  const [allocationType, setAllocationType] = useState<IamSeatAllocationType>(policy?.allocationType ?? 'auto');
  const [keyword, setKeyword] = useState('');
  const options = useMemo(() => flattenDepartments(departments), [departments]);
  const visibleOptions = useMemo(() => {
    const term = keyword.trim().toLowerCase();
    return term.length === 0 ? options : options.filter(({ department }) => department.name.toLowerCase().includes(term));
  }, [keyword, options]);
  const validation = useMemo(() => {
    const format = (name: string): string => formatSeatMessage(messages.policyConflict, { department: name });
    for (const departmentId of selectedIds) {
      const conflict = validatePolicySelection(departmentId, allocationType, policy?.id, policies, departments, format);
      if (conflict !== '') return conflict;
    }
    if (creating) {
      const nameById = new Map(departments.map((department) => [department.id, department.name]));
      for (const descendantId of selectedIds) {
        for (const ancestorId of selectedIds) {
          if (ancestorId !== descendantId && isAncestorDepartment(ancestorId, descendantId, departments)) {
            return format(nameById.get(ancestorId) ?? ancestorId);
          }
        }
      }
    }
    return '';
  }, [allocationType, creating, departments, messages.policyConflict, policy?.id, policies, selectedIds]);
  const toggle = (departmentId: string, checked: boolean): void => {
    if (busy) return;
    setSelectedIds((current) => {
      if (!creating) return checked ? new Set([departmentId]) : new Set<string>();
      const next = new Set(current);
      if (checked) next.add(departmentId); else next.delete(departmentId);
      return next;
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (selectedIds.size > 0 && validation === '') onSubmit([...selectedIds], allocationType);
  };
  const selectedDepartments = options.filter(({ department }) => selectedIds.has(department.id)).map(({ department }) => department);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="ea-drawer ea-policy-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="ea-drawer-header"><div><h2 id={titleId}>{creating ? messages.assignDepartmentTitle : messages.editPolicy}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.closeDialog} disabled={busy} onClick={onClose}>×</button></header>
        <form onSubmit={submit}><div className="ea-drawer-body ea-policy-dialog-body">
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {seatName ? <div className="ea-seat-bar"><strong>{seatName}</strong>{remaining !== undefined ? <span>{formatSeatMessage(messages.remainingSeats, { count: remaining })}</span> : null}</div> : null}
          <fieldset className="ea-seat-policy-types"><legend>{messages.policyType}</legend><label className={allocationType === 'auto' ? 'is-selected' : undefined}><input type="radio" name="allocationType" value="auto" checked={allocationType === 'auto'} onChange={() => setAllocationType('auto')} /><span><strong>{messages.policyAuto}</strong><small>{messages.policyAutoHint}</small></span></label><label className={allocationType === 'login' ? 'is-selected' : undefined}><input type="radio" name="allocationType" value="login" checked={allocationType === 'login'} onChange={() => setAllocationType('login')} /><span><strong>{messages.policyLogin}</strong><small>{messages.policyLoginHint}</small></span></label></fieldset>
          <p className="ea-seat-picker-prompt">{messages.selectDepartment}：</p>
          <label className="ea-search-field"><input ref={searchRef} value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchDepartments} aria-label={messages.searchDepartments} /></label>
          <div className="ea-policy-picker-columns">
            <section className="ea-seat-candidate-list" aria-label={messages.policyDepartment}>
              <div className="ea-seat-candidate-options">{visibleOptions.map(({ department, depth }) => <label key={department.id} className={`ea-seat-candidate${selectedIds.has(department.id) ? ' is-selected' : ''}`} style={{ paddingInlineStart: `${8 + depth * 16}px` }}><input type="checkbox" checked={selectedIds.has(department.id)} disabled={busy} onChange={(event) => toggle(department.id, event.target.checked)} /><span><strong>{department.name}</strong><small>{department.memberCount} {messages.departmentMembers}</small></span></label>)}</div>
            </section>
            <section className="ea-seat-selected-panel" aria-label={formatSeatMessage(messages.selectedDepartmentsLabel, { count: selectedIds.size })}>
              <div className="ea-seat-candidate-heading"><span>{formatSeatMessage(messages.selectedDepartmentsLabel, { count: selectedIds.size })}</span>{creating && selectedIds.size > 0 ? <button className="ea-text-button" type="button" disabled={busy} onClick={() => setSelectedIds(new Set())}>{messages.clear}</button> : null}</div>
              {selectedDepartments.length > 0 ? <ul className="ea-seat-selected-list">{selectedDepartments.map((department) => <li key={department.id}><span>{department.name}</span>{creating ? <button type="button" aria-label={`${messages.close}: ${department.name}`} disabled={busy} onClick={() => toggle(department.id, false)}>×</button> : null}</li>)}</ul> : <div className="ea-seat-selected-empty"><strong>{messages.selectDepartmentsFirst}</strong></div>}
            </section>
          </div>
          {validation ? <p className="ea-form-error" role="alert">{validation}</p> : null}
          {creating ? <div className="ea-seat-policy-notes"><h3>{messages.policyAssignNotesTitle}</h3><ul><li>{messages.policyAssignNote1}</li><li>{messages.policyAssignNote2}</li><li>{messages.policyAssignNote3}</li><li>{messages.policyAssignNote4}</li></ul></div> : null}
        </div><footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || selectedIds.size === 0 || validation !== ''}>{busy ? messages.saving : creating ? messages.confirm : messages.save}</button></footer></form>
      </section>
    </div>
  );
}

function flattenDepartments(departments: readonly OrganizationDepartment[]): readonly { readonly department: OrganizationDepartment; readonly depth: number }[] {
  const byParent = new Map<string | null, OrganizationDepartment[]>();
  for (const department of departments) {
    const siblings = byParent.get(department.parentId) ?? [];
    siblings.push(department);
    byParent.set(department.parentId, siblings);
  }
  const result: { department: OrganizationDepartment; depth: number }[] = [];
  const visited = new Set<string>();
  const visit = (parentId: string | null, depth: number): void => {
    for (const department of (byParent.get(parentId) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))) {
      if (visited.has(department.id)) continue;
      visited.add(department.id);
      result.push({ department, depth });
      visit(department.id, depth + 1);
    }
  };
  const ids = new Set(departments.map((department) => department.id));
  visit(null, 0);
  for (const department of departments) {
    if (!visited.has(department.id) && (department.parentId === null || !ids.has(department.parentId))) {
      visited.add(department.id);
      result.push({ department, depth: 0 });
      visit(department.id, 1);
    }
  }
  for (const department of departments) {
    if (visited.has(department.id)) continue;
    visited.add(department.id);
    result.push({ department, depth: 0 });
    visit(department.id, 1);
  }
  return result;
}
