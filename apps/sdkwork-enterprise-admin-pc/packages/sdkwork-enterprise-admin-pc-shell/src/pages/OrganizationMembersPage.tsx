import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  type OrganizationDepartment,
  type OrganizationDepartmentInput,
  type OrganizationListResult,
  type OrganizationMember,
  type OrganizationMemberInput,
  type OrganizationMemberStatus,
  type OrganizationPort,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { organizationMembersEnUs } from '../i18n/en-US/enterprise/organization-members/page.ts';
import { organizationMembersZhCn } from '../i18n/zh-CN/enterprise/organization-members/page.ts';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { shellCommonUiZhCn } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { consoleErrorKey } from '../services/consoleErrors.js';

type Messages = { readonly [Key in keyof typeof organizationMembersZhCn]: string };
type OrganizationNotice = { readonly key: keyof Messages; readonly values?: Readonly<Record<string, string | number>> };
type DrawerState =
  | { readonly type: 'department-create'; readonly parentId: string | null }
  | { readonly type: 'department-edit'; readonly department: OrganizationDepartment }
  | { readonly type: 'member-create'; readonly departmentId: string | null }
  | { readonly type: 'member-edit'; readonly member: OrganizationMember }
  | { readonly type: 'member-existing'; readonly department: OrganizationDepartment }
  | null;
type ConfirmState =
  | { readonly type: 'department'; readonly department: OrganizationDepartment }
  | { readonly type: 'member'; readonly member: OrganizationMember }
  | { readonly type: 'membership'; readonly member: OrganizationMember; readonly department: OrganizationDepartment }
  | null;

interface DepartmentNode {
  readonly department: OrganizationDepartment;
  readonly children: readonly DepartmentNode[];
}

export interface OrganizationMembersPageProps {
  readonly organizationPort: OrganizationPort;
}

export function getOrganizationMembersMessages(locale: string): Messages {
  return locale.toLowerCase().startsWith('zh') ? organizationMembersZhCn : organizationMembersEnUs;
}

export function OrganizationMembersPage({ organizationPort }: OrganizationMembersPageProps) {
  const { locale, formatDate, formatNumber } = useConsoleLocale();
  const messages = getOrganizationMembersMessages(locale);
  const [departments, setDepartments] = useState<readonly OrganizationDepartment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const [departmentKeyword, setDepartmentKeyword] = useState('');
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeFailed, setTreeFailed] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState<OrganizationMemberStatus | 'all'>('all');
  const [includeDescendants, setIncludeDescendants] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [result, setResult] = useState<OrganizationListResult<OrganizationMember> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<OrganizationNotice | null>(null);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [drawerError, setDrawerError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadDepartments = useCallback(async (): Promise<void> => {
    setTreeLoading(true);
    setTreeFailed(false);
    try {
      const next = await organizationPort.listDepartments();
      setDepartments(next);
      setExpandedIds((current) => current.size === 0
        ? new Set(next.map((department) => department.id))
        : new Set([...current].filter((id) => next.some((department) => department.id === id))));
      setSelectedId((current) => current !== null && next.some((department) => department.id === current)
        ? current
        : next.find((department) => department.parentId === null)?.id ?? next[0]?.id ?? null);
    } catch {
      setTreeFailed(true);
    } finally {
      setTreeLoading(false);
    }
  }, [organizationPort]);

  useEffect(() => { void loadDepartments(); }, [loadDepartments]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const selectedDepartment = departments.find((department) => department.id === selectedId) ?? null;
  const activeDepartmentId = selectedDepartment?.id ?? null;
  const departmentById = useMemo(() => new Map(departments.map((department) => [department.id, department])), [departments]);
  const tree = useMemo(() => buildDepartmentTree(departments, locale), [departments, locale]);
  const visibleTree = useMemo(() => filterDepartmentTree(tree, departmentKeyword.trim(), locale), [tree, departmentKeyword, locale]);

  const loadMembers = useCallback(async (): Promise<void> => {
    if (selectedId === null) {
      setResult({ items: [], total: 0, page: 1, pageSize: 8 });
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    setError(null);
    try {
      const next = await organizationPort.listMembers({
        departmentId: selectedId,
        includeDescendants,
        keyword: debouncedKeyword,
        status,
        page,
        pageSize,
      });
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [debouncedKeyword, includeDescendants, organizationPort, page, pageSize, selectedId, status]);

  useEffect(() => { void loadMembers(); }, [loadMembers]);

  const selectDepartment = (id: string): void => {
    setSelectedId(id);
    setPage(1);
    setIncludeDescendants(false);
  };

  const toggleExpanded = (id: string): void => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openDepartmentCreate = (parentId: string | null): void => {
    setDrawerError(null);
    setDrawer({ type: 'department-create', parentId });
  };

  const openMemberCreate = (): void => {
    if (selectedDepartment === null) return;
    setDrawerError(null);
    setDrawer({ type: 'member-create', departmentId: selectedDepartment.id });
  };

  const saveDepartment = async (input: OrganizationDepartmentInput): Promise<void> => {
    if (drawer === null || (drawer.type !== 'department-create' && drawer.type !== 'department-edit')) return;
    setSaving(true);
    setDrawerError(null);
    try {
      const saved = drawer.type === 'department-create'
        ? await organizationPort.createDepartment(input)
        : await organizationPort.updateDepartment(drawer.department.id, input);
      setDrawer(null);
      setNotice({ key: drawer.type === 'department-create' ? 'departmentCreated' : 'departmentUpdated' });
      if (drawer.type === 'department-create') setSelectedId(saved.id);
      await loadDepartments();
    } catch (reason) {
      setDrawerError(reason);
    } finally {
      setSaving(false);
    }
  };

  const saveMember = async (input: OrganizationMemberInput): Promise<void> => {
    if (drawer === null || (drawer.type !== 'member-create' && drawer.type !== 'member-edit')) return;
    setSaving(true);
    setDrawerError(null);
    try {
      await (drawer.type === 'member-create'
        ? organizationPort.createMember(input)
        : organizationPort.updateMember(drawer.member.id, input));
      setDrawer(null);
      setNotice({ key: drawer.type === 'member-create' ? 'memberCreated' : 'memberUpdated' });
      await Promise.all([loadDepartments(), loadMembers()]);
    } catch (reason) {
      setDrawerError(reason);
    } finally {
      setSaving(false);
    }
  };

  const executeConfirm = async (): Promise<void> => {
    if (confirm === null) return;
    setConfirmBusy(true);
    setError(null);
    try {
      if (confirm.type === 'department') {
        await organizationPort.removeDepartment(confirm.department.id);
        setNotice({ key: 'departmentDeleted' });
      } else if (confirm.type === 'member') {
        await organizationPort.removeMember(confirm.member.id);
        setDrawer(null);
        setNotice({ key: 'memberDeleted' });
      } else {
        await organizationPort.removeMemberFromDepartment(confirm.department.id, confirm.member.id);
        setNotice({ key: 'memberRemoved' });
      }
      setConfirm(null);
      await Promise.all([loadDepartments(), loadMembers()]);
    } catch (reason) {
      setConfirm(null);
      setError(reason);
    } finally {
      setConfirmBusy(false);
    }
  };

  const addExistingMembers = async (members: readonly OrganizationMember[]): Promise<void> => {
    if (drawer === null || drawer.type !== 'member-existing') return;
    for (const member of members) {
      await organizationPort.addMemberToDepartment(drawer.department.id, member.id);
    }
    setDrawer(null);
    setNotice({ key: 'memberAdded', values: { count: members.length } });
    await Promise.all([loadDepartments(), loadMembers()]);
  };

  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 8)));
  const selectedPath = selectedDepartment === null ? [] : getDepartmentPath(selectedDepartment.id, departmentById);
  const statusLabels: Readonly<Record<OrganizationMemberStatus, string>> = {
    active: messages.active,
    inactive: messages.inactive,
    locked: messages.locked,
  };
  const errorText = error === null ? '' : toErrorMessage(error, messages, locale);
  const drawerErrorText = drawerError === null ? '' : toErrorMessage(drawerError, messages, locale);
  const noticeText = notice === null ? '' : formatMessage(messages[notice.key], Object.fromEntries(Object.entries(notice.values ?? {}).map(([key, value]) => [key, typeof value === 'number' ? formatNumber(value) : value])));

  return (
    <div className="ea-page-stack ea-org-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <div className="ea-page-intro-meta"><p className="ea-eyebrow">{messages.eyebrow}</p><span className="ea-source-badge">{messages.preview}</span></div>
          <h2>{messages.title}</h2>
          <p>{messages.description}</p>
        </div>
        <div className="ea-page-actions">
          <button className="ea-button" type="button" onClick={() => openDepartmentCreate(null)}><PlusIcon />{messages.addRootDepartment}</button>
        </div>
      </section>

      {error !== null ? <div className="ea-message is-error" role="alert"><strong>{messages.loadMembersFailed}</strong><p>{errorText}</p></div> : null}
      {notice !== null ? <div className="ea-message is-success" role="status"><strong>{messages.confirm}</strong><p>{noticeText}</p><button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}

      <div className="ea-org-layout">
        <section className="ea-panel ea-org-tree-panel" aria-label={messages.departmentTree}>
          <header className="ea-org-panel-header">
            <div><h3>{messages.departmentTree}</h3><p>{formatMessage(messages.departmentCount, { count: formatNumber(departments.length) })}</p></div>
            <button className="ea-icon-button" type="button" aria-label={messages.addChildDepartment} title={messages.addChildDepartment} disabled={selectedDepartment === null} onClick={() => openDepartmentCreate(selectedDepartment?.id ?? null)}><PlusIcon /></button>
          </header>
          <label className="ea-search-field ea-org-tree-search">
            <SearchIcon />
            <input value={departmentKeyword} onChange={(event) => setDepartmentKeyword(event.target.value)} placeholder={messages.searchDepartment} aria-label={messages.searchDepartment} />
            {departmentKeyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setDepartmentKeyword('')}>×</button> : null}
          </label>
          <div className="ea-org-tree" role="tree" aria-label={messages.departmentTree}>
            {treeLoading ? <TreeState text={messages.loadingDepartments} loading /> : treeFailed ? <TreeState text={messages.loadDepartmentsFailed} action={<button className="ea-button" type="button" onClick={() => void loadDepartments()}>{messages.retry}</button>} /> : visibleTree.length === 0 ? <TreeState text={departmentKeyword.length > 0 ? messages.noSearchResults : messages.noDepartments} /> : renderDepartmentNodes(visibleTree, 0, {
              selectedId,
              expandedIds,
              searching: departmentKeyword.trim().length > 0,
              messages,
              formatNumber,
              onSelect: selectDepartment,
              onToggle: toggleExpanded,
              onCreateChild: (department) => openDepartmentCreate(department.id),
              onEdit: (department) => { setDrawerError(null); setDrawer({ type: 'department-edit', department }); },
              onDelete: (department) => setConfirm({ type: 'department', department }),
            })}
          </div>
          <p className="ea-org-preview-note">{messages.previewNote}</p>
        </section>

        <section className="ea-panel ea-table-panel ea-org-members-panel" aria-label={messages.title}>
          <header className="ea-org-members-header">
            <div>
              <div className="ea-org-breadcrumb">{selectedPath.map((department, index) => <span key={department.id}>{index > 0 ? <i>/</i> : null}{department.name}</span>)}</div>
              <h3>{selectedDepartment?.name ?? messages.noDepartments}</h3>
              <p>{selectedDepartment === null ? messages.noDepartmentsHint : formatMessage(messages.totalMembers, { count: formatNumber(result?.total ?? 0) })}</p>
            </div>
            <div className="ea-page-actions">
              <button className="ea-button" type="button" disabled={selectedDepartment === null} onClick={() => { if (selectedDepartment !== null) { setDrawerError(null); setDrawer({ type: 'member-existing', department: selectedDepartment }); } }}>{messages.addExistingMember}</button>
              <button className="ea-button is-primary" type="button" disabled={selectedDepartment === null} onClick={openMemberCreate}><PlusIcon />{messages.addMember}</button>
            </div>
          </header>

          <div className="ea-table-toolbar">
            <label className="ea-search-field">
              <SearchIcon />
              <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchMember} aria-label={messages.searchMember} disabled={selectedDepartment === null} />
              {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
            </label>
            <label className="ea-select-field"><span>{messages.status}</span><select value={status} onChange={(event) => { setStatus(event.target.value as OrganizationMemberStatus | 'all'); setPage(1); }}><option value="all">{messages.allStatuses}</option>{(Object.keys(statusLabels) as OrganizationMemberStatus[]).map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}</select></label>
            <label className="ea-org-include-toggle"><input type="checkbox" checked={includeDescendants} onChange={(event) => { setIncludeDescendants(event.target.checked); setPage(1); }} /><span>{messages.includeDescendants}</span></label>
            {(keyword.length > 0 || status !== 'all') ? <button className="ea-text-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setPage(1); }}>{messages.resetFilters}</button> : null}
            <span className="ea-toolbar-spacer" />
            <span className="ea-result-count">{formatMessage(messages.totalMembers, { count: formatNumber(result?.total ?? 0) })}</span>
          </div>

          <div className="ea-table-scroll">
            <table className="ea-table ea-org-member-table">
              <thead><tr><th>{messages.name}</th><th>{messages.contact}</th><th>{messages.departments}</th><th>{messages.status}</th><th>{messages.lastActive}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {selectedDepartment === null ? <tr><td colSpan={6}><TableState title={messages.noDepartments} description={messages.noDepartmentsHint} /></td></tr> : loading ? <tr><td colSpan={6}><TableState title={messages.loadingMembers} loading /></td></tr> : loadFailed ? <tr><td colSpan={6}><TableState title={messages.loadMembersFailed} action={<button className="ea-button" type="button" onClick={() => void loadMembers()}>{messages.retry}</button>} /></td></tr> : result !== null && result.items.length > 0 ? result.items.map((member) => (
                  <tr key={member.id}>
                    <td><MemberIdentity member={member} /></td>
                    <td><div className="ea-member-contact"><span>{member.email || '—'}</span><small>{member.phone || '—'}</small></div></td>
                    <td><DepartmentTags member={member} departmentById={departmentById} emptyLabel="—" /></td>
                    <td><span className={`ea-status-badge is-${member.status}`}><i />{statusLabels[member.status]}</span></td>
                    <td><span className="ea-muted">{typeof member.lastActiveAt === 'string' && member.lastActiveAt.length > 0 ? formatDate(member.lastActiveAt, { dateStyle: 'medium', timeStyle: 'short' }) : messages.notLoggedIn}</span></td>
                    <td className="ea-action-cell">
                      <button type="button" onClick={() => { setDrawerError(null); setDrawer({ type: 'member-edit', member }); }}>{messages.editMember}</button>
                      {activeDepartmentId !== null && member.departmentIds.includes(activeDepartmentId) && selectedDepartment !== null ? <button type="button" onClick={() => setConfirm({ type: 'membership', member, department: selectedDepartment })}>{messages.removeFromDepartment}</button> : null}
                    </td>
                  </tr>
                )) : <tr><td colSpan={6}><TableState title={keyword.length > 0 || status !== 'all' ? messages.noSearchResults : messages.noMembers} description={keyword.length > 0 || status !== 'all' ? messages.noSearchResultsHint : messages.noMembersHint} action={keyword.length > 0 || status !== 'all' ? <button className="ea-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setPage(1); }}>{messages.resetFilters}</button> : undefined} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination
            page={result?.page ?? page}
            pageCount={pageCount}
            total={result?.total ?? 0}
            pageSize={pageSize}
            loading={loading}
            messages={messages}
            onPageChange={setPage}
            onPageSizeChange={(value) => { setPageSize(value); setPage(1); }}
          />
        </section>
      </div>

      {drawer !== null && (drawer.type === 'department-create' || drawer.type === 'department-edit') ? (
        <DepartmentDrawer
          key={drawer.type === 'department-create' ? `create-${drawer.parentId ?? 'root'}` : drawer.department.id}
          mode={drawer}
          departments={departments}
          messages={messages}
          saving={saving}
          error={drawerErrorText}
          onClose={() => setDrawer(null)}
          onSave={(input) => void saveDepartment(input)}
        />
      ) : null}
      {drawer !== null && (drawer.type === 'member-create' || drawer.type === 'member-edit') ? (
        <MemberDrawer
          key={drawer.type === 'member-create' ? `create-${drawer.departmentId ?? 'none'}` : drawer.member.id}
          mode={drawer}
          departments={departments}
          messages={messages}
          saving={saving}
          error={drawerErrorText}
          onClose={() => setDrawer(null)}
          onSave={(input) => void saveMember(input)}
          onDelete={(member) => setConfirm({ type: 'member', member })}
        />
      ) : null}
      {drawer !== null && drawer.type === 'member-existing' ? (
        <ExistingMembersDrawer
          key={drawer.department.id}
          department={drawer.department}
          organizationPort={organizationPort}
          messages={messages}
          onClose={() => setDrawer(null)}
          onAdd={addExistingMembers}
        />
      ) : null}
      {confirm !== null ? (
        <ConfirmDialog
          title={confirm.type === 'department' ? messages.deleteDepartmentTitle : confirm.type === 'member' ? messages.deleteMemberTitle : messages.removeMemberTitle}
          description={confirm.type === 'department'
            ? formatMessage(messages.deleteDepartmentDescription, { name: confirm.department.name })
            : confirm.type === 'member'
              ? formatMessage(messages.deleteMemberDescription, { name: confirm.member.name })
              : formatMessage(messages.removeMemberDescription, { name: confirm.member.name, department: confirm.department.name })}
          confirmLabel={confirm.type === 'member'
            ? messages.deleteMember
            : confirm.type === 'membership'
              ? messages.removeFromDepartment
              : messages.delete}
          busy={confirmBusy}
          messages={messages}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void executeConfirm()}
        />
      ) : null}
    </div>
  );
}

interface RenderTreeOptions {
  readonly selectedId: string | null;
  readonly expandedIds: ReadonlySet<string>;
  readonly searching: boolean;
  readonly messages: Messages;
  readonly formatNumber: (value: number) => string;
  readonly onSelect: (id: string) => void;
  readonly onToggle: (id: string) => void;
  readonly onCreateChild: (department: OrganizationDepartment) => void;
  readonly onEdit: (department: OrganizationDepartment) => void;
  readonly onDelete: (department: OrganizationDepartment) => void;
}

function renderDepartmentNodes(nodes: readonly DepartmentNode[], depth: number, options: RenderTreeOptions): ReactNode {
  return nodes.map((node) => {
    const expanded = options.searching || options.expandedIds.has(node.department.id);
    const selected = options.selectedId === node.department.id;
    return (
      <div key={node.department.id} className="ea-org-tree-branch" role="none">
        <div className={`ea-org-tree-row${selected ? ' is-selected' : ''}`} role="treeitem" aria-selected={selected} aria-expanded={node.children.length > 0 ? expanded : undefined} style={{ paddingLeft: 8 + depth * 16 }}>
          {node.children.length > 0 ? <button className="ea-org-tree-toggle" type="button" aria-label={expanded ? options.messages.collapse : options.messages.expand} onClick={() => options.onToggle(node.department.id)}><ChevronIcon expanded={expanded} /></button> : <span className="ea-org-tree-toggle-spacer" />}
          <button className="ea-org-tree-select" type="button" onClick={() => options.onSelect(node.department.id)} aria-label={formatMessage(options.messages.treeItemLabel, { name: node.department.name, count: options.formatNumber(node.department.memberCount) })}>
            <span className="ea-org-tree-icon"><ConsoleIcon id="accounts" size={14} /></span>
            <span className="ea-org-tree-copy"><strong>{node.department.name}</strong><small>{formatMessage(options.messages.memberCount, { count: options.formatNumber(node.department.memberCount) })}</small></span>
          </button>
          <span className="ea-org-tree-actions">
            <button type="button" title={options.messages.addChildDepartment} aria-label={options.messages.addChildDepartment} onClick={() => options.onCreateChild(node.department)}><PlusIcon /></button>
            <button type="button" title={options.messages.editDepartment} aria-label={options.messages.editDepartment} onClick={() => options.onEdit(node.department)}><EditIcon /></button>
            <button type="button" title={options.messages.deleteDepartment} aria-label={options.messages.deleteDepartment} onClick={() => options.onDelete(node.department)}><TrashIcon /></button>
          </span>
        </div>
        {expanded && node.children.length > 0 ? <div role="group">{renderDepartmentNodes(node.children, depth + 1, options)}</div> : null}
      </div>
    );
  });
}

function buildDepartmentTree(departments: readonly OrganizationDepartment[], locale: string): readonly DepartmentNode[] {
  const childrenByParent = new Map<string | null, OrganizationDepartment[]>();
  for (const department of departments) {
    const siblings = childrenByParent.get(department.parentId) ?? [];
    siblings.push(department);
    childrenByParent.set(department.parentId, siblings);
  }
  for (const siblings of childrenByParent.values()) siblings.sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, locale));
  const build = (parentId: string | null): DepartmentNode[] => (childrenByParent.get(parentId) ?? []).map((department) => ({
    department,
    children: build(department.id),
  }));
  return build(null);
}

function filterDepartmentTree(nodes: readonly DepartmentNode[], keyword: string, locale: string): readonly DepartmentNode[] {
  const normalized = keyword.toLocaleLowerCase(locale);
  if (normalized.length === 0) return nodes;
  return nodes.flatMap((node) => {
    const children = filterDepartmentTree(node.children, keyword, locale);
    return node.department.name.toLocaleLowerCase(locale).includes(normalized) || children.length > 0
      ? [{ department: node.department, children }]
      : [];
  });
}

function getDepartmentPath(id: string, departmentById: ReadonlyMap<string, OrganizationDepartment>): readonly OrganizationDepartment[] {
  const path: OrganizationDepartment[] = [];
  const visited = new Set<string>();
  let current = departmentById.get(id);
  while (current !== undefined && !visited.has(current.id)) {
    path.unshift(current);
    visited.add(current.id);
    current = current.parentId === null ? undefined : departmentById.get(current.parentId);
  }
  return path;
}

function collectDepartmentIds(department: OrganizationDepartment, departments: readonly OrganizationDepartment[]): ReadonlySet<string> {
  const ids = new Set([department.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidate of departments) {
      if (candidate.parentId !== null && ids.has(candidate.parentId) && !ids.has(candidate.id)) {
        ids.add(candidate.id);
        changed = true;
      }
    }
  }
  return ids;
}

function DepartmentDrawer({ mode, departments, messages, saving, error, onClose, onSave }: {
  readonly mode: Extract<DrawerState, { readonly type: 'department-create' | 'department-edit' }>;
  readonly departments: readonly OrganizationDepartment[];
  readonly messages: Messages;
  readonly saving: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSave: (input: OrganizationDepartmentInput) => void;
}) {
  const { locale } = useConsoleLocale();
  const editing = mode.type === 'department-edit' ? mode.department : null;
  const initialParent = editing?.parentId ?? (mode.type === 'department-create' ? mode.parentId : null);
  const [name, setName] = useState(editing?.name ?? '');
  const [parentId, setParentId] = useState(initialParent);
  const [sortOrder, setSortOrder] = useState(String(editing?.sortOrder ?? 0));
  const [validationError, setValidationError] = useState<'requiredName' | 'requiredMember' | 'invalidInitialPassword' | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const blockedIds = editing === null ? new Set<string>() : collectDepartmentIds(editing, departments);
  const parentOptions = useMemo(() => flattenDepartments(buildDepartmentTree(departments, locale)), [departments, locale]);

  useDialogFocus(closeRef, onClose);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (name.trim().length === 0) {
      setValidationError('requiredName');
      return;
    }
    setValidationError(null);
    onSave({ name, parentId, sortOrder: Number(sortOrder) || 0 });
  };

  return (
    <DrawerFrame title={editing === null ? (initialParent === null ? messages.addRootDepartment : messages.addChildDepartment) : messages.editDepartment} eyebrow={messages.department} closeRef={closeRef} onClose={onClose}>
      <form className="ea-drawer-form" onSubmit={submit}>
        <div className="ea-drawer-body">
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {validationError !== null ? <div className="ea-message is-error" role="alert">{messages[validationError]}</div> : null}
          <label className="ea-form-field"><span className="ea-form-label">{messages.departmentName}<em>*</em></span><input value={name} onChange={(event) => setName(event.target.value)} placeholder={messages.departmentName} autoFocus /></label>
          <label className="ea-form-field"><span className="ea-form-label">{messages.parentDepartment}</span><select value={parentId ?? ''} onChange={(event) => setParentId(event.target.value.length > 0 ? event.target.value : null)}><option value="">{messages.noParent}</option>{parentOptions.filter((entry) => !blockedIds.has(entry.department.id)).map((entry) => <option key={entry.department.id} value={entry.department.id}>{`${'　'.repeat(entry.depth)}${entry.department.name}`}</option>)}</select></label>
          <label className="ea-form-field"><span className="ea-form-label">{messages.sortOrder}</span><input type="number" min="0" max="9999" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} /><small>{messages.sortOrderHint}</small></label>
        </div>
        <DrawerFooter messages={messages} saving={saving} onClose={onClose} submitLabel={editing === null ? messages.create : messages.save} />
      </form>
    </DrawerFrame>
  );
}

function MemberDrawer({ mode, departments, messages, saving, error, onClose, onSave, onDelete }: {
  readonly mode: Extract<DrawerState, { readonly type: 'member-create' | 'member-edit' }>;
  readonly departments: readonly OrganizationDepartment[];
  readonly messages: Messages;
  readonly saving: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSave: (input: OrganizationMemberInput) => void;
  readonly onDelete: (member: OrganizationMember) => void;
}) {
  const { locale } = useConsoleLocale();
  const editing = mode.type === 'member-edit' ? mode.member : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [username, setUsername] = useState(editing?.username ?? '');
  const [email, setEmail] = useState(editing?.email ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [initialPassword, setInitialPassword] = useState('');
  const [status, setStatus] = useState<OrganizationMemberStatus>(editing?.status ?? 'active');
  const [departmentIds, setDepartmentIds] = useState<readonly string[]>(editing?.departmentIds ?? (mode.type === 'member-create' && mode.departmentId !== null ? [mode.departmentId] : []));
  const [validationError, setValidationError] = useState<'requiredName' | 'requiredMember' | 'invalidInitialPassword' | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const departmentOptions = useMemo(() => flattenDepartments(buildDepartmentTree(departments, locale)), [departments, locale]);

  useDialogFocus(closeRef, onClose);

  const toggleDepartment = (id: string): void => {
    setDepartmentIds((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (name.trim().length === 0 || username.trim().length === 0) {
      setValidationError('requiredMember');
      return;
    }
    if (editing === null && initialPassword.length > 0 && (initialPassword.length < 8 || initialPassword.length > 64)) {
      setValidationError('invalidInitialPassword');
      return;
    }
    setValidationError(null);
    onSave({
      name,
      username,
      email,
      phone,
      status,
      departmentIds,
      ...(editing === null && initialPassword.length > 0 ? { initialPassword } : {}),
    });
  };

  return (
    <DrawerFrame title={editing === null ? messages.addMember : messages.editMember} eyebrow={messages.title} closeRef={closeRef} onClose={onClose}>
      <form className="ea-drawer-form" onSubmit={submit}>
        <div className="ea-drawer-body">
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {validationError !== null ? <div className="ea-message is-error" role="alert">{messages[validationError]}</div> : null}
          <div className="ea-form-grid">
            <label className="ea-form-field"><span className="ea-form-label">{messages.name}<em>*</em></span><input value={name} onChange={(event) => setName(event.target.value)} autoFocus /></label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.username}<em>*</em></span><input value={username} onChange={(event) => setUsername(event.target.value)} /></label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.email}</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.phone}</span><input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          </div>
          {editing === null ? <label className="ea-form-field"><span className="ea-form-label">{messages.initialPassword}</span><input type="password" value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={64} /><small>{messages.initialPasswordHint}</small></label> : null}
          <label className="ea-form-field"><span className="ea-form-label">{messages.status}</span><select value={status} onChange={(event) => setStatus(event.target.value as OrganizationMemberStatus)}><option value="active">{messages.active}</option><option value="inactive">{messages.inactive}</option><option value="locked">{messages.locked}</option></select></label>
          <fieldset className="ea-department-picker">
            <legend>{messages.departmentRelations}</legend>
            <p>{messages.departmentRelationsHint}</p>
            <div className="ea-department-picker-list">
              {departmentOptions.map((entry) => <label key={entry.department.id} style={{ paddingLeft: 10 + entry.depth * 16 }}><input type="checkbox" checked={departmentIds.includes(entry.department.id)} onChange={() => toggleDepartment(entry.department.id)} /><span>{entry.department.name}</span></label>)}
            </div>
          </fieldset>
        </div>
        <footer className="ea-drawer-footer ea-drawer-footer-split">
          {editing === null ? <span /> : <button className="ea-button is-danger" type="button" disabled={saving} onClick={() => onDelete(editing)}>{messages.deleteMember}</button>}
          <div><button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? messages.saving : messages.save}</button></div>
        </footer>
      </form>
    </DrawerFrame>
  );
}

function ExistingMembersDrawer({ department, organizationPort, messages, onClose, onAdd }: {
  readonly department: OrganizationDepartment;
  readonly organizationPort: OrganizationPort;
  readonly messages: Messages;
  readonly onClose: () => void;
  readonly onAdd: (members: readonly OrganizationMember[]) => Promise<void>;
}) {
  const { locale, formatNumber } = useConsoleLocale();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<unknown>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pageCount = Math.max(1, Math.ceil(total / 8));
  useDialogFocus(closeRef, onClose);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setFailed(false);
    try {
      const result = await organizationPort.listMembers({
        departmentId: null,
        includeDescendants: false,
        excludeDepartmentId: department.id,
        keyword,
        status: 'all',
        page,
        pageSize: 8,
      });
      setMembers(result.items);
      setTotal(result.total);
      if (result.page > Math.max(1, Math.ceil(result.total / result.pageSize))) setPage(Math.max(1, Math.ceil(result.total / result.pageSize)));
      setSelected((current) => new Set([...current].filter((id) => result.items.some((member) => member.id === id))));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [department.id, keyword, organizationPort, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  const toggle = (id: string): void => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = (): void => {
    const selectedMembers = members.filter((member) => selected.has(member.id));
    if (selectedMembers.length === 0) return;
    setAdding(true);
    setAddError(null);
    void onAdd(selectedMembers).catch((reason: unknown) => {
      setAddError(reason);
      setAdding(false);
    });
  };

  return (
    <DrawerFrame title={messages.addExistingTitle} eyebrow={department.name} closeRef={closeRef} onClose={onClose}>
      <div className="ea-drawer-body ea-existing-member-body">
        <p className="ea-existing-description">{formatMessage(messages.addExistingDescription, { department: department.name })}</p>
        {addError !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(addError, messages, locale)}</div> : null}
        <label className="ea-search-field"><SearchIcon /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder={messages.searchCandidate} aria-label={messages.searchCandidate} /></label>
        <div className="ea-existing-member-list">
          {loading ? <TableState title={messages.loadingMembers} loading /> : failed ? <TableState title={messages.loadMembersFailed} action={<button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>} /> : members.length === 0 ? <TableState title={messages.noCandidates} description={messages.noCandidatesHint} /> : members.map((member) => (
            <label key={member.id} className={`ea-existing-member-row${selected.has(member.id) ? ' is-selected' : ''}`}>
              <input type="checkbox" checked={selected.has(member.id)} onChange={() => toggle(member.id)} />
              <MemberIdentity member={member} />
              <span className="ea-muted">{member.email}</span>
            </label>
          ))}
        </div>
        <Pagination
          compact
          page={page}
          pageCount={pageCount}
          total={total}
          pageSize={8}
          loading={loading}
          messages={messages}
          onPageChange={setPage}
        />
      </div>
      <DrawerFooter messages={messages} saving={adding} onClose={onClose} onSubmit={submit} submitLabel={formatMessage(messages.selectedCount, { count: formatNumber(selected.size) })} submitDisabled={selected.size === 0} />
    </DrawerFrame>
  );
}

function DrawerFrame({ title, eyebrow, closeRef, onClose, children }: {
  readonly title: string;
  readonly eyebrow: string;
  readonly closeRef: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="ea-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header className="ea-drawer-header"><div><p className="ea-eyebrow">{eyebrow}</p><h2>{title}</h2></div><button ref={closeRef} className="ea-icon-button" type="button" aria-label={title} onClick={onClose}>×</button></header>
        {children}
      </aside>
    </div>
  );
}

function DrawerFooter({ messages, saving, onClose, onSubmit, submitLabel, submitDisabled = false }: {
  readonly messages: Messages;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onSubmit?: () => void;
  readonly submitLabel: string;
  readonly submitDisabled?: boolean;
}) {
  return (
    <footer className="ea-drawer-footer">
      <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
      <button className="ea-button is-primary" type={onSubmit === undefined ? 'submit' : 'button'} disabled={saving || submitDisabled} onClick={onSubmit}>{saving ? messages.saving : submitLabel}</button>
    </footer>
  );
}

function Pagination({ page, pageCount, total, pageSize, loading, messages, onPageChange, onPageSizeChange, compact = false }: {
  readonly page: number;
  readonly pageCount: number;
  readonly total: number;
  readonly pageSize: number;
  readonly loading: boolean;
  readonly messages: Messages;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange?: (pageSize: number) => void;
  readonly compact?: boolean;
}) {
  const jumpId = useId();
  const { formatNumber } = useConsoleLocale();
  const [jumpValue, setJumpValue] = useState(String(page));
  const pages = useMemo(() => getPaginationPages(page, pageCount), [page, pageCount]);

  useEffect(() => { setJumpValue(String(page)); }, [page]);

  const jumpToPage = (): void => {
    const target = Number(jumpValue);
    if (!Number.isFinite(target)) return;
    onPageChange(Math.min(pageCount, Math.max(1, Math.floor(target))));
  };

  return (
    <nav className={`ea-pagination${compact ? ' is-compact' : ''}`} aria-label={messages.pagination}>
      <div className="ea-pagination-summary">
        <span>{formatMessage(messages.totalMembers, { count: formatNumber(total) })}</span>
        {onPageSizeChange === undefined ? null : (
          <label className="ea-page-size-field">
            <span>{messages.pageSize}</span>
            <select value={pageSize} disabled={loading} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
              {[8, 16, 32, 64].map((value) => <option key={value} value={value}>{formatNumber(value)}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="ea-pagination-controls">
        {compact ? null : <button className="ea-button ea-page-jump-button" type="button" aria-label={messages.firstPage} title={messages.firstPage} disabled={page <= 1 || loading} onClick={() => onPageChange(1)}>«</button>}
        <button className="ea-button" type="button" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)}>{messages.previous}</button>
        {compact ? null : (
          <span className="ea-pagination-pages">
            {pages.map((entry) => entry === 'left' || entry === 'right'
              ? <span key={entry} className="ea-pagination-ellipsis">…</span>
              : <button key={entry} className={`ea-page-number${entry === page ? ' is-active' : ''}`} type="button" aria-label={formatMessage(messages.pageNumber, { page: entry })} aria-current={entry === page ? 'page' : undefined} disabled={loading} onClick={() => onPageChange(entry)}>{formatNumber(entry)}</button>)}
          </span>
        )}
        <button className="ea-button" type="button" disabled={page >= pageCount || loading} onClick={() => onPageChange(page + 1)}>{messages.next}</button>
        {compact ? null : <button className="ea-button ea-page-jump-button" type="button" aria-label={messages.lastPage} title={messages.lastPage} disabled={page >= pageCount || loading} onClick={() => onPageChange(pageCount)}>»</button>}
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); jumpToPage(); }}>
          <label htmlFor={jumpId}>{messages.jumpTo}</label>
          <input id={jumpId} type="number" inputMode="numeric" min={1} max={pageCount} value={jumpValue} disabled={loading} onChange={(event) => setJumpValue(event.target.value)} onBlur={() => { if (jumpValue.trim().length > 0) jumpToPage(); }} />
          <span>/ {formatNumber(pageCount)}</span>
          <button className="ea-button" type="submit" disabled={loading || jumpValue.trim().length === 0}>{messages.go}</button>
        </form>
      </div>
    </nav>
  );
}

function getPaginationPages(page: number, pageCount: number): readonly (number | 'left' | 'right')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages: (number | 'left' | 'right')[] = [1];
  if (page > 4) pages.push('left');
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  for (let value = start; value <= end; value += 1) pages.push(value);
  if (page < pageCount - 3) pages.push('right');
  pages.push(pageCount);
  return pages;
}

function ConfirmDialog({ title, description, confirmLabel, busy, messages, onCancel, onConfirm }: {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly busy: boolean;
  readonly messages: Messages;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(cancelRef, onCancel);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <section className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ea-org-confirm-title" aria-describedby="ea-org-confirm-description">
        <span className="ea-confirm-icon" aria-hidden="true">!</span>
        <h2 id="ea-org-confirm-title">{title}</h2>
        <p id="ea-org-confirm-description">{description}</p>
        <div className="ea-confirm-actions"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onCancel}>{messages.cancel}</button><button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : confirmLabel}</button></div>
      </section>
    </div>
  );
}

function useDialogFocus(ref: RefObject<HTMLButtonElement | null>, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    ref.current?.focus();
    const handleKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [ref]);
}

function flattenDepartments(nodes: readonly DepartmentNode[], depth = 0): readonly { readonly department: OrganizationDepartment; readonly depth: number }[] {
  return nodes.flatMap((node) => [{ department: node.department, depth }, ...flattenDepartments(node.children, depth + 1)]);
}

function MemberIdentity({ member }: { readonly member: OrganizationMember }) {
  return <span className="ea-member-identity"><span className="ea-member-avatar">{member.name.slice(-2)}</span><span><strong>{member.name}</strong><small>@{member.username}</small></span></span>;
}

function DepartmentTags({ member, departmentById, emptyLabel }: { readonly member: OrganizationMember; readonly departmentById: ReadonlyMap<string, OrganizationDepartment>; readonly emptyLabel: string }) {
  if (member.departmentIds.length === 0) return <span className="ea-muted">{emptyLabel}</span>;
  return <span className="ea-department-tags">{member.departmentIds.map((id) => <span key={id}>{departmentById.get(id)?.name ?? id}</span>)}</span>;
}

function TreeState({ text, loading = false, action }: { readonly text: string; readonly loading?: boolean; readonly action?: ReactNode }) {
  return <div className="ea-org-tree-state">{loading ? <span className="ea-spinner" /> : null}<p>{text}</p>{action}</div>;
}

function TableState({ title, description, loading = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly action?: ReactNode }) {
  return <div className="ea-table-state">{loading ? <span className="ea-spinner" /> : <span className="ea-empty-icon"><ConsoleIcon id="accounts" size={26} /></span>}<strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
}

function toErrorMessage(reason: unknown, messages: Messages, locale: ConsoleLocale): string {
  if (reason !== null && typeof reason === 'object' && 'code' in reason) {
    const code = reason.code;
    const errorMessages: Readonly<Record<string, string>> = {
      not_found: messages.notFound, invalid_name: messages.invalidName, duplicate_name: messages.duplicateName,
      duplicate_username: messages.duplicateUsername, duplicate_email: messages.duplicateEmail,
      invalid_parent: messages.invalidParent, department_has_children: messages.departmentHasChildren,
      invalid_department: messages.invalidDepartment, invalid_member: messages.invalidMember, invalid_status: messages.invalidStatus,
    };
    if (typeof code === 'string' && code in errorMessages) {
      const message = errorMessages[code];
      if (message !== undefined) return message;
    }
  }
  const commonMessages: Readonly<Record<string, string>> = locale === 'zh-CN' ? shellCommonUiZhCn : shellCommonUiEnUs;
  return commonMessages[consoleErrorKey(reason, 'operationFailed')] ?? messages.operationFailed;
}

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((result, [key, value]) => result.replaceAll(`{${key}}`, String(value)), template);
}

function SearchIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}
function PlusIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}
function ChevronIcon({ expanded }: { readonly expanded: boolean }) {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ transform: expanded ? 'rotate(90deg)' : undefined }}><path d="m9 6 6 6-6 6" /></svg>;
}
function EditIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>;
}
function TrashIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></svg>;
}
