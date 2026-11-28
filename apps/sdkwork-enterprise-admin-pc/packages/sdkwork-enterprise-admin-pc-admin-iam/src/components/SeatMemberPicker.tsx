import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { OrganizationDepartment, OrganizationMember, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import type { SeatsMessages } from '../i18n.ts';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';
import { formatSeatMessage } from '../seatView.ts';

const PAGE_SIZE = 20;

export interface SeatMemberCandidate {
  readonly userId: string;
  readonly displayName: string;
}

interface SeatMemberPickerProps {
  readonly title: string;
  readonly description: string;
  readonly messages: SeatsMessages;
  readonly organizationPort: OrganizationPort;
  readonly excludedUserIds: ReadonlySet<string>;
  readonly initialMember?: SeatMemberCandidate | null;
  readonly reasonLabel?: string;
  readonly reasonPlaceholder?: string;
  readonly remaining?: number;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (members: readonly SeatMemberCandidate[], reason: string) => void;
}

export function SeatMemberPicker({ title, description, messages, organizationPort, excludedUserIds, initialMember, reasonLabel, reasonPlaceholder, remaining, busy, error, onClose, onSubmit }: SeatMemberPickerProps) {
  const titleId = useId();
  const descriptionId = useId();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, searchRef);
  const [departments, setDepartments] = useState<readonly OrganizationDepartment[]>([]);
  const [departmentError, setDepartmentError] = useState('');
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [page, setPage] = useState(1);
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const revisionRef = useRef(0);
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<ReadonlyMap<string, SeatMemberCandidate>>(() => initialMember ? new Map([[initialMember.userId, initialMember]]) : new Map());
  const tree = useMemo(() => buildDepartmentTree(departments), [departments]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    let current = true;
    setDepartmentError('');
    void organizationPort.listDepartments().then((next) => { if (current) setDepartments(next); }).catch(() => { if (current) setDepartmentError(messages.membersLoadFailed); });
    return () => { current = false; };
  }, [messages, organizationPort]);

  useEffect(() => {
    let current = true;
    const request = ++revisionRef.current;
    setLoading(true);
    setLoadError('');
    void organizationPort.listMembers({
      departmentId, includeDescendants: true, keyword: debouncedKeyword, status: 'all', page, pageSize: PAGE_SIZE,
    }).then((next) => {
      if (!current || request !== revisionRef.current) return;
      setMembers(next.items); setTotal(next.total);
    }).catch(() => {
      if (current && request === revisionRef.current) { setMembers([]); setTotal(0); setLoadError(messages.membersLoadFailed); }
    }).finally(() => { if (current && request === revisionRef.current) setLoading(false); });
    return () => { current = false; };
  }, [debouncedKeyword, departmentId, messages, organizationPort, page, revision]);

  const selectDepartment = (departmentId: string | null): void => {
    setDepartmentId(departmentId);
    setPage(1);
  };

  const toggle = (member: OrganizationMember): void => {
    if (busy || excludedUserIds.has(member.id)) return;
    if (remaining !== undefined && !selected.has(member.id) && selected.size >= remaining) return;
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(member.id)) next.delete(member.id);
      else next.set(member.id, { userId: member.id, displayName: member.name });
      return next;
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (selected.size > 0) onSubmit([...selected.values()], reason.trim());
  };
  const eligible = members.filter((member) => !excludedUserIds.has(member.id));
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="ea-drawer ea-seat-picker" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
        <header className="ea-drawer-header"><div><h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p></div><button className="ea-icon-button" type="button" aria-label={messages.closeDialog} disabled={busy} onClick={onClose}>×</button></header>
        <form onSubmit={submit}>
          <div className="ea-drawer-body ea-seat-picker-body">
            {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
            <label className="ea-search-field ea-seat-picker-search"><input ref={searchRef} value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder={messages.searchMembers} aria-label={messages.searchMembers} /></label>
            <div className="ea-seat-picker-columns">
              <section className="ea-seat-department-tree" aria-label={messages.policyDepartment}>
                <h3>{messages.department}</h3>
                {departmentError ? <p role="alert">{departmentError}</p> : <div className="ea-seat-tree-list"><DepartmentButton department={null} label={messages.allMembers} selected={departmentId === null} onSelect={selectDepartment} />{tree.map((node) => <DepartmentNode key={node.department.id} node={node} depth={0} selectedId={departmentId} onSelect={selectDepartment} />)}</div>}
              </section>
              <section className="ea-seat-candidate-list" aria-label={messages.membersTab}>
                <div className="ea-seat-candidate-heading"><span>{formatSeatMessage(messages.total, { total })}</span>{selected.size > 0 ? <button className="ea-text-button" type="button" disabled={busy} onClick={() => setSelected(new Map())}>{messages.clear}</button> : null}</div>
                {loading ? <div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div> : loadError ? <div className="ea-table-state" role="alert"><strong>{messages.membersLoadFailed}</strong><button type="button" className="ea-button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button></div> : eligible.length === 0 ? <div className="ea-table-state"><strong>{messages.noAvailableMembers}</strong></div> : <div className="ea-seat-candidate-options">{eligible.map((member) => <label key={member.id} className={`ea-seat-candidate${selected.has(member.id) ? ' is-selected' : ''}`}><input type="checkbox" checked={selected.has(member.id)} disabled={busy || (remaining !== undefined && selected.size >= remaining && !selected.has(member.id))} onChange={() => toggle(member)} /><span><strong>{member.name}</strong><small>{member.username}{member.email ? ` · ${member.email}` : ''}</small></span></label>)}</div>}
                <div className="ea-seat-candidate-pagination"><button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button><span>{page} / {totalPages}</span><button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>›</button></div>
              </section>
            </div>
            {reasonLabel ? <label className="ea-form-field"><span>{reasonLabel}</span><textarea value={reason} maxLength={500} placeholder={reasonPlaceholder} onChange={(event) => setReason(event.target.value)} /></label> : null}
            {selected.size > 0 ? <div className="ea-seat-selected-members" aria-label={messages.selectedCount.replace('{count}', String(selected.size))}>{[...selected.values()].map((member) => <span key={member.userId}>{member.displayName}<button type="button" aria-label={`${messages.close}: ${member.displayName}`} disabled={busy} onClick={() => setSelected((current) => { const next = new Map(current); next.delete(member.userId); return next; })}>×</button></span>)}</div> : null}
          </div>
          <footer className="ea-drawer-footer"><span className="ea-toolbar-spacer" />{remaining === undefined ? null : <span>{formatSeatMessage(messages.assignCapacity, { count: remaining, selected: selected.size })}</span>}<button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || selected.size === 0 || (remaining !== undefined && selected.size > remaining)}>{busy ? messages.assignSaving : messages.assignConfirm}</button></footer>
        </form>
      </section>
    </div>
  );
}

interface DepartmentNode {
  readonly department: OrganizationDepartment;
  readonly children: readonly DepartmentNode[];
}

function buildDepartmentTree(departments: readonly OrganizationDepartment[]): readonly DepartmentNode[] {
  const byParent = new Map<string | null, OrganizationDepartment[]>();
  for (const department of departments) {
    const siblings = byParent.get(department.parentId) ?? [];
    siblings.push(department);
    byParent.set(department.parentId, siblings);
  }
  const visited = new Set<string>();
  const build = (parentId: string | null, ancestors: ReadonlySet<string>): DepartmentNode[] =>
    (byParent.get(parentId) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)).flatMap((department) => {
      if (ancestors.has(department.id) || visited.has(department.id)) return [];
      visited.add(department.id);
      return [{ department, children: build(department.id, new Set([...ancestors, department.id])) }];
    });
  const result: DepartmentNode[] = build(null, new Set());
  const ids = new Set(departments.map((department) => department.id));
  for (const department of departments) {
    if (!visited.has(department.id) && (department.parentId === null || !ids.has(department.parentId))) {
      visited.add(department.id);
      result.push({ department, children: build(department.id, new Set([department.id])) });
    }
  }
  for (const department of departments) {
    if (visited.has(department.id)) continue;
    result.push({ department, children: build(department.id, new Set([department.id])) });
  }
  return result;
}

function DepartmentNode({ node, depth, selectedId, onSelect }: {
  readonly node: DepartmentNode;
  readonly depth: number;
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
}) {
  return <div className="ea-seat-tree-node"><DepartmentButton department={node.department} selected={selectedId === node.department.id} onSelect={onSelect} depth={depth} />{node.children.map((child) => <DepartmentNode key={child.department.id} node={child} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} />)}</div>;
}

function DepartmentButton({ department, label, selected, onSelect, depth = 0 }: {
  readonly department: OrganizationDepartment | null;
  readonly label?: string;
  readonly selected: boolean;
  readonly onSelect: (id: string | null) => void;
  readonly depth?: number;
}) {
  return <button type="button" className={`ea-seat-department${selected ? ' is-selected' : ''}`} style={{ paddingInlineStart: `${12 + depth * 16}px` }} aria-pressed={selected} onClick={() => onSelect(department?.id ?? null)}><span>{department?.name ?? label}</span>{department ? <small>{department.memberCount}</small> : null}</button>;
}
