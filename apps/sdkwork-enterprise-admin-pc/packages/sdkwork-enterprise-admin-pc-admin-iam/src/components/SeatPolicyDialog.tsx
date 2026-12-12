import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { OrganizationDepartment } from '@sdkwork/enterprise-admin-pc-core';
import type { IamEnterpriseSeatPolicy, IamSeatAllocationType } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';
import { formatSeatMessage } from '../seatView.ts';
import { validatePolicySelection } from '../seatPolicyModel.ts';

export { validatePolicySelection } from '../seatPolicyModel.ts';

interface SeatPolicyDialogProps {
  readonly policy: IamEnterpriseSeatPolicy | null;
  readonly policies: readonly IamEnterpriseSeatPolicy[];
  readonly departments: readonly OrganizationDepartment[];
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (departmentId: string, allocationType: IamSeatAllocationType) => void;
}

export function SeatPolicyDialog({ policy, policies, departments, messages, busy, error, onClose, onSubmit }: SeatPolicyDialogProps) {
  const titleId = useId();
  const firstFieldRef = useRef<HTMLSelectElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, firstFieldRef);
  const [departmentId, setDepartmentId] = useState(policy?.departmentId ?? '');
  const [allocationType, setAllocationType] = useState<IamSeatAllocationType>(policy?.allocationType ?? 'auto');
  const options = useMemo(() => flattenDepartments(departments), [departments]);
  const validation = validatePolicySelection(departmentId, allocationType, policy?.id, policies, departments, (name) => formatSeatMessage(messages.policyConflict, { department: name }));
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (departmentId.length > 0 && validation === '') onSubmit(departmentId, allocationType);
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="ea-drawer ea-policy-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="ea-drawer-header"><div><h2 id={titleId}>{policy ? messages.editPolicy : messages.addPolicy}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.closeDialog} disabled={busy} onClick={onClose}>×</button></header>
        <form onSubmit={submit}><div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.policyDescription}</p>
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <label className="ea-form-field"><span>{messages.policyDepartment}</span><select ref={firstFieldRef} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} required><option value="">{messages.chooseDepartment}</option>{options.map(({ department, depth }) => <option key={department.id} value={department.id}>{`${'　'.repeat(depth)}${department.name}`}</option>)}</select></label>
          {validation ? <p className="ea-form-error" role="alert">{validation}</p> : null}
          <fieldset className="ea-seat-policy-types"><legend>{messages.policyType}</legend><label className={allocationType === 'auto' ? 'is-selected' : undefined}><input type="radio" name="allocationType" value="auto" checked={allocationType === 'auto'} onChange={() => setAllocationType('auto')} /><span><strong>{messages.policyAuto}</strong><small>{messages.policyAutoHint}</small></span></label><label className={allocationType === 'login' ? 'is-selected' : undefined}><input type="radio" name="allocationType" value="login" checked={allocationType === 'login'} onChange={() => setAllocationType('login')} /><span><strong>{messages.policyLogin}</strong><small>{messages.policyLoginHint}</small></span></label></fieldset>
        </div><footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || departmentId.length === 0 || validation !== ''}>{busy ? messages.saving : messages.save}</button></footer></form>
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
