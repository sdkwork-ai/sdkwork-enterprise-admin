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
  type OrganizationPositionOption,
  type OrganizationRoleOption,
  type ConsoleLocale,
  showErrorToast,
  showSuccessToast,
} from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { organizationMembersEnUs } from '../i18n/en-US/enterprise/organization-members/page.ts';
import { organizationMembersZhCn } from '../i18n/zh-CN/enterprise/organization-members/page.ts';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { shellCommonUiZhCn } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { consoleErrorKey } from '../services/consoleErrors.js';
import {
  countTemplateDepartments,
  flattenDepartmentTemplate,
  templateMaxDepth,
  type DepartmentTemplate,
} from '../data/departmentTemplates.js';

type Messages = { readonly [Key in keyof typeof organizationMembersZhCn]: string };
type ModalState =
  | { readonly type: 'department-templates' }
  | { readonly type: 'department-create'; readonly parentId: string | null }
  | { readonly type: 'department-edit'; readonly department: OrganizationDepartment }
  | { readonly type: 'member-create'; readonly departmentId: string | null }
  | { readonly type: 'member-edit'; readonly member: OrganizationMember }
  | { readonly type: 'member-existing'; readonly department: OrganizationDepartment }
  | { readonly type: 'member-departments'; readonly member: OrganizationMember }
  | { readonly type: 'member-roles'; readonly member: OrganizationMember }
  | { readonly type: 'member-positions'; readonly member: OrganizationMember }
  | { readonly type: 'member-password'; readonly member: OrganizationMember }
  | null;
type ConfirmState =
  | { readonly type: 'department'; readonly department: OrganizationDepartment }
  | { readonly type: 'member'; readonly member: OrganizationMember }
  | { readonly type: 'membership'; readonly member: OrganizationMember; readonly department: OrganizationDepartment }
  | { readonly type: 'member-status'; readonly member: OrganizationMember; readonly nextStatus: OrganizationMemberStatus }
  | null;

interface DepartmentNode {
  readonly department: OrganizationDepartment;
  readonly children: readonly DepartmentNode[];
}

class TemplateCreationError extends Error {
  readonly createdCount: number;
  readonly failedName: string;

  constructor(createdCount: number, failedName: string, cause: unknown) {
    super('Department template creation failed.', { cause });
    this.name = 'TemplateCreationError';
    this.createdCount = createdCount;
    this.failedName = failedName;
  }
}

class TemplateRootExistsError extends Error {
  readonly rootName: string;

  constructor(rootName: string) {
    super('A root department with this name already exists.');
    this.name = 'TemplateRootExistsError';
    this.rootName = rootName;
  }
}

class TemplateMountConflictError extends Error {
  readonly conflictName: string;

  constructor(conflictName: string) {
    super('A department with this name already exists under the target department.');
    this.name = 'TemplateMountConflictError';
    this.conflictName = conflictName;
  }
}

function templateNodeName(node: { readonly nameZh: string; readonly nameEn: string }, locale: string): string {
  return locale.toLowerCase().startsWith('zh') ? node.nameZh : node.nameEn;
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
  const [departmentTemplates, setDepartmentTemplates] = useState<readonly DepartmentTemplate[] | null>(null);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesFailed, setTemplatesFailed] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState<OrganizationMemberStatus | 'all'>('all');
  const [includeDescendants, setIncludeDescendants] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<OrganizationListResult<OrganizationMember> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [modalError, setModalError] = useState<unknown>(null);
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

  const loadDepartmentTemplates = useCallback(async (): Promise<void> => {
    setTemplatesLoading(true);
    setTemplatesFailed(false);
    try {
      setDepartmentTemplates(await organizationPort.listDepartmentTemplates());
    } catch {
      setTemplatesFailed(true);
    } finally {
      setTemplatesLoading(false);
    }
  }, [organizationPort]);

  const openDepartmentTemplates = useCallback((): void => {
    setModal({ type: 'department-templates' });
    if (departmentTemplates === null) void loadDepartmentTemplates();
  }, [departmentTemplates, loadDepartmentTemplates]);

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
      setResult({ items: [], total: 0, page: 1, pageSize });
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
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
    setModalError(null);
    setModal({ type: 'department-create', parentId });
  };

  const openMemberCreateFor = (departmentId: string): void => {
    setSelectedId(departmentId);
    setPage(1);
    setModalError(null);
    setModal({ type: 'member-create', departmentId });
  };

  const openMemberCreate = (): void => {
    if (selectedDepartment === null) return;
    openMemberCreateFor(selectedDepartment.id);
  };

  const openExistingMembersFor = (department: OrganizationDepartment): void => {
    setSelectedId(department.id);
    setPage(1);
    setModalError(null);
    setModal({ type: 'member-existing', department });
  };

  const showNoticeToast = (key: keyof Messages, values?: Readonly<Record<string, string>>): void => {
    showSuccessToast(formatMessage(messages[key], values ?? {}));
  };

  const saveDepartment = async (input: OrganizationDepartmentInput): Promise<void> => {
    if (modal === null || (modal.type !== 'department-create' && modal.type !== 'department-edit')) return;
    setSaving(true);
    setModalError(null);
    try {
      const saved = modal.type === 'department-create'
        ? await organizationPort.createDepartment(input)
        : await organizationPort.updateDepartment(modal.department.id, input);
      setModal(null);
      showNoticeToast(modal.type === 'department-create' ? 'departmentCreated' : 'departmentUpdated');
      if (modal.type === 'department-create') setSelectedId(saved.id);
      await loadDepartments();
    } catch (reason) {
      setModalError(reason);
    } finally {
      setSaving(false);
    }
  };

  const createDepartmentsFromTemplate = async (
    template: DepartmentTemplate,
    rootName: string,
    onProgress: (created: number, total: number) => void,
    options: { readonly mountParentId: string | null; readonly excludedTopLevelIndexes: readonly number[] },
  ): Promise<string> => {
    // The backend enforces unique department codes (the service mints a UUID
    // per department) but not unique names, so re-running a template would
    // silently duplicate the whole tree. Guard the root name — or, when
    // mounting under an existing department, its direct child names — up front.
    const existingDepartments = await organizationPort.listDepartments();
    const excluded = new Set(options.excludedTopLevelIndexes);
    const includedChildren = (template.root.children ?? []).filter((_, index) => !excluded.has(index));
    const subtreeCount = (node: DepartmentTemplate['root']): number => flattenDepartmentTemplate(node).length;
    const isMounting = options.mountParentId !== null;
    if (isMounting) {
      const target = existingDepartments.find((department) => department.id === options.mountParentId);
      if (target === undefined) throw new Error('The selected parent department no longer exists.');
      const siblingNames = new Set(existingDepartments.filter((department) => department.parentId === target.id).map((department) => department.name.trim()));
      for (const child of includedChildren) {
        const childName = templateNodeName(child, locale);
        if (siblingNames.has(childName)) throw new TemplateMountConflictError(childName);
      }
    } else if (existingDepartments.some((department) => department.parentId === null && department.name.trim() === rootName)) {
      throw new TemplateRootExistsError(rootName);
    }
    const total = (isMounting ? 0 : 1) + includedChildren.reduce((sum, child) => sum + subtreeCount(child), 0);
    let created = 0;
    let currentName = rootName;
    const createNode = async (node: DepartmentTemplate['root'], parentId: string | null, sortOrder: number, nameOverride?: string): Promise<string> => {
      const name = nameOverride ?? templateNodeName(node, locale);
      currentName = name;
      const createdDepartment = await organizationPort.createDepartment({ name, parentId, sortOrder });
      created += 1;
      onProgress(created, total);
      const children = node === template.root ? includedChildren : (node.children ?? []);
      for (const [index, child] of children.entries()) {
        await createNode(child, createdDepartment.id, index);
      }
      return createdDepartment.id;
    };
    try {
      let resultId: string;
      if (isMounting) {
        resultId = options.mountParentId as string;
        for (const [index, child] of includedChildren.entries()) {
          await createNode(child, resultId, index);
        }
      } else {
        resultId = await createNode(template.root, null, 0, rootName);
      }
      setModal(null);
      showNoticeToast('templateCreated', { count: formatNumber(created) });
      await loadDepartments();
      setSelectedId(resultId);
      return resultId;
    } catch (reason) {
      await loadDepartments();
      throw new TemplateCreationError(created, currentName, reason);
    }
  };

  const saveMember = async (input: OrganizationMemberInput): Promise<void> => {
    if (modal === null || (modal.type !== 'member-create' && modal.type !== 'member-edit')) return;
    setSaving(true);
    setModalError(null);
    try {
      await (modal.type === 'member-create'
        ? organizationPort.createMember(input)
        : organizationPort.updateMember(modal.member.id, input));
      setModal(null);
      showNoticeToast(modal.type === 'member-create' ? 'memberCreated' : 'memberUpdated');
      await Promise.all([loadDepartments(), loadMembers()]);
    } catch (reason) {
      setModalError(reason);
    } finally {
      setSaving(false);
    }
  };

  const saveMemberDepartments = async (member: OrganizationMember, departmentIds: readonly string[], primaryDepartmentId: string | null): Promise<void> => {
    await organizationPort.setMemberDepartments(member.id, departmentIds, primaryDepartmentId);
    setModal(null);
    showNoticeToast('departmentsSettingsSaved');
    await Promise.all([loadDepartments(), loadMembers()]);
  };

  const saveMemberRoles = async (member: OrganizationMember, roleIds: readonly string[]): Promise<void> => {
    await organizationPort.setMemberRoles(member.id, roleIds);
    setModal(null);
    showNoticeToast('rolesSettingsSaved');
    await loadMembers();
  };

  const saveMemberPositions = async (member: OrganizationMember, departmentId: string, positionIds: readonly string[]): Promise<void> => {
    await organizationPort.setMemberPositions(member.id, departmentId, positionIds);
    setModal(null);
    showNoticeToast('positionsSettingsSaved');
    await loadMembers();
  };

  const saveMemberPassword = async (member: OrganizationMember, password: string): Promise<void> => {
    await organizationPort.resetMemberPassword(member.id, password);
    setModal(null);
    showNoticeToast('passwordReset');
  };

  const copyMemberContact = async (value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      showNoticeToast('copied');
    } catch (reason) {
      showErrorToast(toErrorMessage(reason, messages, locale));
    }
  };

  const executeConfirm = async (): Promise<void> => {
    if (confirm === null) return;
    setConfirmBusy(true);
    try {
      if (confirm.type === 'department') {
        await organizationPort.removeDepartment(confirm.department.id);
        showNoticeToast('departmentDeleted');
      } else if (confirm.type === 'member') {
        await organizationPort.removeMember(confirm.member.id);
        setModal(null);
        showNoticeToast('memberDeleted');
      } else if (confirm.type === 'member-status') {
        await organizationPort.setMemberStatus(confirm.member.id, confirm.nextStatus);
        showNoticeToast(confirm.nextStatus === 'inactive'
          ? 'memberDisabled'
          : confirm.nextStatus === 'locked'
            ? 'memberLocked'
            : confirm.member.status === 'locked'
              ? 'memberUnlocked'
              : 'memberEnabled');
      } else {
        await organizationPort.removeMemberFromDepartment(confirm.department.id, confirm.member.id);
        showNoticeToast('memberRemoved');
      }
      setConfirm(null);
      await Promise.all([loadDepartments(), loadMembers()]);
    } catch (reason) {
      setConfirm(null);
      showErrorToast(toErrorMessage(reason, messages, locale));
    } finally {
      setConfirmBusy(false);
    }
  };

  const addExistingMembers = async (members: readonly OrganizationMember[]): Promise<void> => {
    if (modal === null || modal.type !== 'member-existing') return;
    for (const member of members) {
      await organizationPort.addMemberToDepartment(modal.department.id, member.id);
    }
    setModal(null);
    showNoticeToast('memberAdded', { count: formatNumber(members.length) });
    await Promise.all([loadDepartments(), loadMembers()]);
  };

  const associateExistingMember = async (member: OrganizationMember, departmentIds: readonly string[]): Promise<void> => {
    if (departmentIds.length === 0) return;
    setSaving(true);
    setModalError(null);
    try {
      for (const departmentId of departmentIds) {
        await organizationPort.addMemberToDepartment(departmentId, member.id);
      }
      setModal(null);
      showNoticeToast('memberAdded', { count: formatNumber(1) });
      await Promise.all([loadDepartments(), loadMembers()]);
    } catch (reason) {
      setModalError(reason);
    } finally {
      setSaving(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 20)));
  const selectedPath = selectedDepartment === null ? [] : getDepartmentPath(selectedDepartment.id, departmentById);
  const statusLabels: Readonly<Record<OrganizationMemberStatus, string>> = {
    active: messages.active,
    inactive: messages.inactive,
    locked: messages.locked,
  };
  const modalErrorText = modalError === null ? '' : toErrorMessage(modalError, messages, locale);

  return (
    <div className="ea-page-stack ea-org-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      <div className="ea-org-layout">
        <section className="ea-panel ea-org-tree-panel" aria-label={messages.departmentTree}>
          <header className="ea-org-panel-header">
            <div className="ea-org-tree-header-actions">
              <button className="ea-button" type="button" onClick={openDepartmentTemplates}><TemplatesIcon />{messages.initializeDepartments}</button>
              <button className="ea-button" type="button" onClick={() => openDepartmentCreate(null)}><PlusIcon />{messages.addRootDepartment}</button>
            </div>
          </header>
          <label className="ea-search-field ea-org-tree-search">
            <SearchIcon />
            <input value={departmentKeyword} onChange={(event) => setDepartmentKeyword(event.target.value)} placeholder={messages.searchDepartment} aria-label={messages.searchDepartment} />
            {departmentKeyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setDepartmentKeyword('')}>×</button> : null}
          </label>
          <div className="ea-org-tree" role="tree" aria-label={messages.departmentTree}>
            {treeLoading ? <TreeState text={messages.loadingDepartments} loading /> : treeFailed ? <TreeState alert text={messages.loadDepartmentsFailed} action={<button className="ea-button" type="button" onClick={() => void loadDepartments()}>{messages.retry}</button>} /> : visibleTree.length === 0 ? <TreeState text={departmentKeyword.length > 0 ? messages.noSearchResults : messages.noDepartments} action={departmentKeyword.length > 0 ? undefined : <button className="ea-button" type="button" onClick={openDepartmentTemplates}><TemplatesIcon />{messages.initializeDepartments}</button>} /> : renderDepartmentNodes(visibleTree, 0, {
              selectedId,
              expandedIds,
              searching: departmentKeyword.trim().length > 0,
              messages,
              formatNumber,
              onSelect: selectDepartment,
              onToggle: toggleExpanded,
              onCreateChild: (department) => openDepartmentCreate(department.id),
              onAddMember: (department) => openMemberCreateFor(department.id),
              onAddExistingMember: (department) => openExistingMembersFor(department),
              onEdit: (department) => { setModalError(null); setModal({ type: 'department-edit', department }); },
              onDelete: (department) => setConfirm({ type: 'department', department }),
            })}
          </div>
        </section>

        <section className="ea-panel ea-table-panel ea-org-members-panel" aria-label={messages.title}>
          <header className="ea-org-members-header">
            {selectedDepartment !== null ? (
              <div className="ea-org-breadcrumb-row">
                <span className="ea-org-breadcrumb" aria-label={messages.departmentTree}>
                  {selectedPath.map((department, index) => index < selectedPath.length - 1
                    ? <span key={department.id}>{index > 0 ? <i>/</i> : null}<button type="button" onClick={() => selectDepartment(department.id)}>{department.name}</button></span>
                    : <span key={department.id} className="ea-org-breadcrumb-current" aria-current="page">{index > 0 ? <i>/</i> : null}{department.name}</span>)}
                </span>
                <span className="ea-result-count">{formatMessage(messages.totalMembers, { count: formatNumber(result?.total ?? 0) })}</span>
              </div>
            ) : null}
            <div className="ea-org-members-controls">
              <label className="ea-search-field">
                <SearchIcon />
                <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchMember} aria-label={messages.searchMember} disabled={selectedDepartment === null} />
                {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
              </label>
              <label className="ea-select-field"><span>{messages.status}</span><select value={status} onChange={(event) => { setStatus(event.target.value as OrganizationMemberStatus | 'all'); setPage(1); }}><option value="all">{messages.allStatuses}</option>{(Object.keys(statusLabels) as OrganizationMemberStatus[]).map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}</select></label>
              <label className="ea-org-include-toggle"><input type="checkbox" checked={includeDescendants} onChange={(event) => { setIncludeDescendants(event.target.checked); setPage(1); }} /><span>{messages.includeDescendants}</span></label>
              {(keyword.length > 0 || status !== 'all') ? <button className="ea-text-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setPage(1); }}>{messages.resetFilters}</button> : null}
            </div>
            <div className="ea-page-actions">
              <button className="ea-button" type="button" disabled={selectedDepartment === null} onClick={() => { if (selectedDepartment !== null) openExistingMembersFor(selectedDepartment); }}>{messages.addExistingMember}</button>
              <button className="ea-button is-primary" type="button" disabled={selectedDepartment === null} onClick={openMemberCreate}><PlusIcon />{messages.addMember}</button>
            </div>
          </header>

          <div className="ea-table-scroll">
            <table className="ea-table ea-org-member-table">
              <thead><tr><th>{messages.name}</th><th>{messages.contact}</th><th>{messages.departments}</th><th>{messages.position}</th><th>{messages.orgRoles}</th><th>{messages.status}</th><th>{messages.lastActive}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {selectedDepartment === null ? <tr><td colSpan={8}><TableState title={messages.noDepartments} description={messages.noDepartmentsHint} /></td></tr> : loading ? <tr><td colSpan={8}><TableState title={messages.loadingMembers} loading /></td></tr> : loadFailed ? <tr><td colSpan={8}><TableState alert title={messages.loadMembersFailed} action={<button className="ea-button" type="button" onClick={() => void loadMembers()}>{messages.retry}</button>} /></td></tr> : result !== null && result.items.length > 0 ? result.items.map((member) => (
                  <tr key={member.id}>
                    <td><MemberIdentity member={member} /></td>
                    <td><div className="ea-member-contact"><span>{member.email || '—'}</span><small>{member.phone || '—'}</small></div></td>
                    <td><DepartmentTags member={member} departmentById={departmentById} emptyLabel="—" /></td>
                    <td><PositionTags member={member} /></td>
                    <td><RoleTags member={member} /></td>
                    <td><span className={`ea-status-badge is-${member.status}`}><i />{statusLabels[member.status]}</span></td>
                    <td><span className="ea-muted">{typeof member.lastActiveAt === 'string' && member.lastActiveAt.length > 0 ? formatDate(member.lastActiveAt, { dateStyle: 'medium', timeStyle: 'short' }) : messages.notLoggedIn}</span></td>
                    <td className="ea-action-cell">
                      <MemberRowActions
                        member={member}
                        messages={messages}
                        inCurrentDepartment={activeDepartmentId !== null && member.departmentIds.includes(activeDepartmentId)}
                        onEdit={() => { setModalError(null); setModal({ type: 'member-edit', member }); }}
                        onDepartments={() => setModal({ type: 'member-departments', member })}
                        onPositions={() => setModal({ type: 'member-positions', member })}
                        onRoles={() => setModal({ type: 'member-roles', member })}
                        onStatus={(nextStatus) => setConfirm({ type: 'member-status', member, nextStatus })}
                        onPassword={() => setModal({ type: 'member-password', member })}
                        onCopy={(value) => void copyMemberContact(value)}
                        onRemoveFromDepartment={() => { if (selectedDepartment !== null) setConfirm({ type: 'membership', member, department: selectedDepartment }); }}
                        onRemoveFromOrganization={() => setConfirm({ type: 'member', member })}
                      />
                    </td>
                  </tr>
                )) : <tr><td colSpan={8}><TableState title={keyword.length > 0 || status !== 'all' ? messages.noSearchResults : messages.noMembers} description={keyword.length > 0 || status !== 'all' ? messages.noSearchResultsHint : messages.noMembersHint} action={keyword.length > 0 || status !== 'all' ? <button className="ea-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setPage(1); }}>{messages.resetFilters}</button> : undefined} /></td></tr>}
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

      {modal !== null && modal.type === 'department-templates' ? (
        <DepartmentTemplatesDialog
          messages={messages}
          departments={departments}
          templates={departmentTemplates ?? []}
          loading={templatesLoading}
          failed={templatesFailed}
          onRetry={() => void loadDepartmentTemplates()}
          onClose={() => setModal(null)}
          onCreate={(template, rootName, onProgress, options) => createDepartmentsFromTemplate(template, rootName, onProgress, options)}
        />
      ) : null}
      {modal !== null && (modal.type === 'department-create' || modal.type === 'department-edit') ? (
        <DepartmentModal
          key={modal.type === 'department-create' ? `create-${modal.parentId ?? 'root'}` : modal.department.id}
          mode={modal}
          departments={departments}
          messages={messages}
          saving={saving}
          error={modalErrorText}
          onClose={() => setModal(null)}
          onSave={(input) => void saveDepartment(input)}
        />
      ) : null}
      {modal !== null && (modal.type === 'member-create' || modal.type === 'member-edit') ? (
        <MemberModal
          key={modal.type === 'member-create' ? `create-${modal.departmentId ?? 'none'}` : modal.member.id}
          mode={modal}
          departments={departments}
          messages={messages}
          saving={saving}
          error={modalErrorText}
          organizationPort={organizationPort}
          onClose={() => setModal(null)}
          onSave={(input) => void saveMember(input)}
          onAssociateExisting={(member, departmentIds) => void associateExistingMember(member, departmentIds)}
          onDelete={(member) => setConfirm({ type: 'member', member })}
        />
      ) : null}
      {modal !== null && modal.type === 'member-existing' ? (
        <ExistingMembersModal
          key={modal.department.id}
          department={modal.department}
          organizationPort={organizationPort}
          messages={messages}
          onClose={() => setModal(null)}
          onAdd={addExistingMembers}
        />
      ) : null}
      {modal !== null && modal.type === 'member-departments' ? (
        <DepartmentSettingsDialog
          key={modal.member.id}
          member={modal.member}
          departments={departments}
          statusLabel={statusLabels[modal.member.status]}
          messages={messages}
          onClose={() => setModal(null)}
          onSave={(departmentIds, primaryDepartmentId) => saveMemberDepartments(modal.member, departmentIds, primaryDepartmentId)}
        />
      ) : null}
      {modal !== null && modal.type === 'member-roles' ? (
        <RoleSettingsDialog
          key={modal.member.id}
          member={modal.member}
          statusLabel={statusLabels[modal.member.status]}
          organizationPort={organizationPort}
          messages={messages}
          onClose={() => setModal(null)}
          onSave={(roleIds) => saveMemberRoles(modal.member, roleIds)}
        />
      ) : null}
      {modal !== null && modal.type === 'member-positions' ? (
        <PositionSettingsDialog
          key={modal.member.id}
          member={modal.member}
          departments={departments}
          statusLabel={statusLabels[modal.member.status]}
          organizationPort={organizationPort}
          messages={messages}
          onClose={() => setModal(null)}
          onSave={(departmentId, positionIds) => saveMemberPositions(modal.member, departmentId, positionIds)}
        />
      ) : null}
      {modal !== null && modal.type === 'member-password' ? (
        <ResetPasswordDialog
          key={modal.member.id}
          member={modal.member}
          statusLabel={statusLabels[modal.member.status]}
          messages={messages}
          onClose={() => setModal(null)}
          onSave={(password) => saveMemberPassword(modal.member, password)}
        />
      ) : null}
      {confirm !== null ? (
        <ConfirmDialog
          title={confirm.type === 'department' ? messages.deleteDepartmentTitle : confirm.type === 'member' ? messages.deleteMemberTitle : confirm.type === 'member-status' ? (confirm.nextStatus === 'inactive' ? messages.disableMemberTitle : confirm.nextStatus === 'locked' ? messages.lockMemberTitle : confirm.member.status === 'locked' ? messages.unlockMemberTitle : messages.enableMemberTitle) : messages.removeMemberTitle}
          description={confirm.type === 'department'
            ? formatMessage(messages.deleteDepartmentDescription, { name: confirm.department.name })
            : confirm.type === 'member'
              ? formatMessage(messages.deleteMemberDescription, { name: confirm.member.name })
              : confirm.type === 'member-status'
                ? formatMessage(confirm.nextStatus === 'inactive' ? messages.disableMemberDescription : confirm.nextStatus === 'locked' ? messages.lockMemberDescription : confirm.member.status === 'locked' ? messages.unlockMemberDescription : messages.enableMemberDescription, { name: confirm.member.name })
                : formatMessage(messages.removeMemberDescription, { name: confirm.member.name, department: confirm.department.name })}
          confirmLabel={confirm.type === 'member'
            ? messages.deleteMember
            : confirm.type === 'member-status'
              ? (confirm.nextStatus === 'inactive' ? messages.disableMember : confirm.nextStatus === 'locked' ? messages.lockMember : confirm.member.status === 'locked' ? messages.unlockMember : messages.enableMember)
              : confirm.type === 'membership'
                ? messages.removeFromDepartment
                : messages.delete}
          danger={confirm.type !== 'member-status' || confirm.nextStatus !== 'active'}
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
  readonly onAddMember: (department: OrganizationDepartment) => void;
  readonly onAddExistingMember: (department: OrganizationDepartment) => void;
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
          <DepartmentActionsMenu
            department={node.department}
            messages={options.messages}
            onAddMember={options.onAddMember}
            onAddExistingMember={options.onAddExistingMember}
            onCreateChild={options.onCreateChild}
            onEdit={options.onEdit}
            onDelete={options.onDelete}
          />
        </div>
        {expanded && node.children.length > 0 ? <div role="group">{renderDepartmentNodes(node.children, depth + 1, options)}</div> : null}
      </div>
    );
  });
}

function DepartmentActionsMenu({ department, messages, onAddMember, onAddExistingMember, onCreateChild, onEdit, onDelete }: {
  readonly department: OrganizationDepartment;
  readonly messages: Messages;
  readonly onAddMember: (department: OrganizationDepartment) => void;
  readonly onAddExistingMember: (department: OrganizationDepartment) => void;
  readonly onCreateChild: (department: OrganizationDepartment) => void;
  readonly onEdit: (department: OrganizationDepartment) => void;
  readonly onDelete: (department: OrganizationDepartment) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ readonly top: number; readonly left: number }>({ top: 0, left: 0 });

  const close = useCallback((refocus: boolean): void => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const toggle = (): void => {
    if (open) {
      close(false);
      return;
    }
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 220;
    const left = Math.min(Math.max(8, rect.right - menuWidth), Math.max(8, window.innerWidth - menuWidth - 8));
    const below = rect.bottom + 6;
    const top = below + 212 > window.innerHeight ? Math.max(8, rect.top - 218) : below;
    setAnchor({ top, left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target) === false && triggerRef.current?.contains(target) === false) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    const handleViewportChange = (): void => setOpen(false);
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [close, open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = 0;
    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    if (event.key === 'ArrowUp') nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    if (event.key === 'End') nextIndex = items.length - 1;
    items[nextIndex]?.focus();
  };

  const run = (action: () => void): void => {
    setOpen(false);
    action();
  };

  const menuItem = (label: string, icon: ReactNode, action: () => void, danger = false): ReactNode => (
    <button key={label} type="button" role="menuitem" className={`ea-org-tree-menu-item${danger ? ' is-danger' : ''}`} onClick={() => run(action)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <span className={`ea-org-tree-actions${open ? ' is-open' : ''}`}>
      <button ref={triggerRef} type="button" className="ea-org-tree-menu-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={`${messages.moreActions}: ${department.name}`} title={messages.moreActions} onClick={toggle}>
        <MoreIcon />
      </button>
      {open ? (
        <div ref={menuRef} className="ea-org-tree-menu" role="menu" aria-label={`${messages.moreActions}: ${department.name}`} style={{ top: anchor.top, left: anchor.left }} onKeyDown={handleMenuKeyDown}>
          {menuItem(messages.addMember, <UserPlusIcon />, () => onAddMember(department))}
          {menuItem(messages.addExistingMember, <UserCheckIcon />, () => onAddExistingMember(department))}
          {menuItem(messages.addChildDepartment, <PlusIcon />, () => onCreateChild(department))}
          {menuItem(messages.editDepartment, <EditIcon />, () => onEdit(department))}
          <div className="ea-org-tree-menu-separator" role="separator" />
          {menuItem(messages.deleteDepartment, <TrashIcon />, () => onDelete(department), true)}
        </div>
      ) : null}
    </span>
  );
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

function DepartmentTemplatesDialog({ messages, departments, templates, loading, failed, onRetry, onClose, onCreate }: {
  readonly messages: Messages;
  readonly departments: readonly OrganizationDepartment[];
  readonly templates: readonly DepartmentTemplate[];
  readonly loading: boolean;
  readonly failed: boolean;
  readonly onRetry: () => void;
  readonly onClose: () => void;
  readonly onCreate: (template: DepartmentTemplate, rootName: string, onProgress: (created: number, total: number) => void, options: { readonly mountParentId: string | null; readonly excludedTopLevelIndexes: readonly number[] }) => Promise<string>;
}) {
  const { locale, formatNumber } = useConsoleLocale();
  const industries = useMemo(() => {
    const seen = new Map<string, { readonly key: string; readonly label: string }>();
    for (const template of templates) {
      const key = `${template.industryZh}|${template.industryEn}`;
      if (!seen.has(key)) seen.set(key, { key, label: locale.toLowerCase().startsWith('zh') ? template.industryZh : template.industryEn });
    }
    return [...seen.values()];
  }, [locale, templates]);
  const [industryKey, setIndustryKey] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const filtered = templates
    .filter((template) => industryKey === null || `${template.industryZh}|${template.industryEn}` === industryKey)
    .filter((template) => {
      const query = keyword.trim().toLowerCase();
      return query.length === 0 || [template.nameZh, template.nameEn, template.industryZh, template.industryEn, template.descriptionZh, template.descriptionEn]
        .some((value) => value.toLowerCase().includes(query));
    });
  const [selectedId, setSelectedId] = useState<string>('');
  const selected = filtered.find((template) => template.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    if (selectedId.length > 0 && !filtered.some((template) => template.id === selectedId)) {
      setSelectedId(filtered[0]?.id ?? '');
    }
  }, [filtered, selectedId]);

  const [rootName, setRootName] = useState('');
  useEffect(() => {
    if (selected !== null) setRootName(templateNodeName(selected.root, locale));
  }, [selected, locale]);

  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState<{ readonly created: number; readonly total: number } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [partialFailure, setPartialFailure] = useState(false);
  const [mountMode, setMountMode] = useState<'root' | 'existing'>('root');
  const [mountTargetId, setMountTargetId] = useState<string | null>(null);
  const [excludedIndexes, setExcludedIndexes] = useState<readonly number[]>([]);

  useEffect(() => { setExcludedIndexes([]); }, [selectedId]);

  const departmentOptions = useMemo(() => flattenDepartments(buildDepartmentTree(departments, locale)), [departments, locale]);
  const mountTarget = mountTargetId === null ? null : departments.find((department) => department.id === mountTargetId) ?? null;
  const includedChildren = selected === null ? [] : (selected.root.children ?? []).filter((_, index) => !excludedIndexes.includes(index));
  const effectiveCount = selected === null ? 0 : (mountMode === 'existing' ? 0 : 1) + includedChildren.reduce((sum, child) => sum + flattenDepartmentTemplate(child).length, 0);

  const toggleExcluded = (topIndex: number): void => {
    setExcludedIndexes((current) => current.includes(topIndex) ? current.filter((index) => index !== topIndex) : [...current, topIndex]);
  };

  const switchToExistingMount = (): void => {
    setMountMode('existing');
    if (mountTargetId === null) {
      setMountTargetId(departments.find((department) => department.parentId === null)?.id ?? departments[0]?.id ?? null);
    }
  };

  const selectTemplate = (id: string): void => {
    setSelectedId(id);
    setPartialFailure(false);
  };
  const closeRef = useRef<HTMLButtonElement>(null);
  const handleClose = useCallback((): void => { if (!creating) onClose(); }, [creating, onClose]);
  useDialogFocus(closeRef, handleClose);

  const preview = selected === null ? [] : flattenDepartmentTemplate(selected.root);
  const rootDisplayName = mountMode === 'existing'
    ? mountTarget?.name ?? ''
    : rootName.trim().length > 0 ? rootName.trim() : selected === null ? '' : templateNodeName(selected.root, locale);
  const previewRows = (() => {
    let topIndex = -1;
    let inExcludedSubtree = false;
    return preview.map((entry) => {
      if (entry.depth === 1) {
        topIndex += 1;
        inExcludedSubtree = excludedIndexes.includes(topIndex);
      }
      return { entry, topIndex: entry.depth === 1 ? topIndex : null, excluded: inExcludedSubtree };
    });
  })();

  const create = async (): Promise<void> => {
    if (selected === null || creating || (mountMode === 'root' && rootName.trim().length === 0) || (mountMode === 'existing' && mountTargetId === null)) return;
    setCreating(true);
    setErrorText(null);
    setProgress({ created: 0, total: effectiveCount });
    try {
      await onCreate(selected, rootName.trim(), (created, total) => setProgress({ created, total }), {
        mountParentId: mountMode === 'existing' ? mountTargetId : null,
        excludedTopLevelIndexes: excludedIndexes,
      });
    } catch (reason) {
      if (reason instanceof TemplateRootExistsError) {
        setErrorText(formatMessage(messages.templateRootExists, { name: reason.rootName }));
      } else if (reason instanceof TemplateMountConflictError) {
        setErrorText(formatMessage(messages.templateMountConflict, { name: reason.conflictName }));
      } else if (reason instanceof TemplateCreationError) {
        setErrorText(formatMessage(messages.templateCreatePartialFailed, { count: formatNumber(reason.createdCount), name: reason.failedName }));
        // Already-created departments stay in the tree; retrying the same
        // template would duplicate them, so creation stays disabled until
        // the operator picks another template.
        if (reason.createdCount > 0) setPartialFailure(true);
      } else {
        setErrorText(toErrorMessage(reason, messages, locale));
      }
      setCreating(false);
    }
  };

  return (
    <ModalFrame title={messages.departmentTemplatesTitle} closeRef={closeRef} onClose={handleClose} className="ea-dept-template-modal">
      <div className="ea-modal-body ea-dept-template-body">
        {errorText !== null ? <div className="ea-message is-error" role="alert">{errorText}</div> : null}
        <p className="ea-settings-hint">{messages.departmentTemplatesDescription}</p>
        {loading && templates.length === 0 ? (
          <div className="ea-dept-template-empty" role="status">{messages.loadingTemplates}</div>
        ) : failed && templates.length === 0 ? (
          <div className="ea-dept-template-empty" role="alert">
            <span>{messages.loadTemplatesFailed}</span>
            <button type="button" className="ea-button" onClick={onRetry}>{messages.retry}</button>
          </div>
        ) : templates.length === 0 ? (
          <div className="ea-dept-template-empty">{messages.noDepartmentTemplates}</div>
        ) : (
        <>
        <div className="ea-dept-template-toolbar">
          <label className="ea-search-field">
            <SearchIcon />
            <input value={keyword} disabled={creating} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchTemplates} aria-label={messages.searchTemplates} />
            {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
          </label>
          <div className="ea-dept-template-filters" role="group" aria-label={messages.allIndustries}>
            <button type="button" className={`ea-dept-template-chip${industryKey === null ? ' is-active' : ''}`} aria-pressed={industryKey === null} disabled={creating} onClick={() => { setIndustryKey(null); setPartialFailure(false); }}>{messages.allIndustries}</button>
            {industries.map((industry) => (
              <button key={industry.key} type="button" className={`ea-dept-template-chip${industryKey === industry.key ? ' is-active' : ''}`} aria-pressed={industryKey === industry.key} disabled={creating} onClick={() => { setIndustryKey(industry.key); setPartialFailure(false); }}>{industry.label}</button>
            ))}
          </div>
        </div>
        <div className="ea-dept-template-layout">
          <div className="ea-dept-template-cards">
            {filtered.map((template) => {
              const isSelected = selected?.id === template.id;
              return (
                <button
                  key={template.id}
                  type="button"
                  className={`ea-dept-template-card${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  disabled={creating}
                  onClick={() => selectTemplate(template.id)}
                >
                  <span className="ea-dept-template-card-head">
                    <strong>{templateNodeName(template, locale)}</strong>
                    <span className="ea-dept-template-industry">{locale.toLowerCase().startsWith('zh') ? template.industryZh : template.industryEn}</span>
                  </span>
                  <span className="ea-dept-template-card-desc">{locale.toLowerCase().startsWith('zh') ? template.descriptionZh : template.descriptionEn}</span>
                  <span className="ea-dept-template-card-stats">
                    {formatMessage(messages.departmentCount, { count: formatNumber(countTemplateDepartments(template)) })}
                    <i>·</i>
                    {formatMessage(messages.templateLevels, { count: formatNumber(templateMaxDepth(template)) })}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <div className="ea-dept-template-empty">
                <span>{messages.noTemplatesFound}</span>
                <button type="button" className="ea-text-button" onClick={() => { setKeyword(''); setIndustryKey(null); }}>{messages.resetFilters}</button>
              </div>
            ) : null}
          </div>
          {selected !== null ? (
            <aside className="ea-dept-template-preview" aria-label={messages.templatePreview}>
              <h3>{messages.templatePreview}</h3>
              <div className="ea-dept-template-mount-options">
                <label className="ea-dept-template-mount-option">
                  <input type="radio" name="ea-template-mount-mode" checked={mountMode === 'root'} disabled={creating} onChange={() => setMountMode('root')} />
                  <span>{messages.mountModeNewRoot}</span>
                </label>
                <label className="ea-dept-template-mount-option">
                  <input type="radio" name="ea-template-mount-mode" checked={mountMode === 'existing'} disabled={creating || departments.length === 0} onChange={switchToExistingMount} />
                  <span>{messages.mountModeExisting}</span>
                </label>
              </div>
              {mountMode === 'root' ? (
                <label className="ea-form-field">
                  <span className="ea-form-label">{messages.rootDepartmentName}<em>*</em></span>
                  <input value={rootName} disabled={creating} onChange={(event) => setRootName(event.target.value)} />
                </label>
              ) : (
                <label className="ea-form-field">
                  <span className="ea-form-label">{messages.mountTarget}<em>*</em></span>
                  <select value={mountTargetId ?? ''} disabled={creating} onChange={(event) => setMountTargetId(event.target.value.length > 0 ? event.target.value : null)}>
                    <option value="">{messages.mountTarget}</option>
                    {departmentOptions.map((entry) => <option key={entry.department.id} value={entry.department.id}>{`${'　'.repeat(entry.depth)}${entry.department.name}`}</option>)}
                  </select>
                </label>
              )}
              <div className="ea-dept-template-preview-tree">
                {previewRows.map(({ entry, topIndex, excluded }, index) => (
                  <div key={`${entry.depth}-${index}`} className={`ea-dept-template-preview-row${entry.depth === 0 ? ' is-root' : ''}${excluded ? ' is-excluded' : ''}`} style={{ paddingLeft: 6 + entry.depth * 16 }}>
                    <span className="ea-dept-template-preview-dot" aria-hidden="true" />
                    {topIndex !== null ? (
                      <input
                        type="checkbox"
                        checked={!excluded}
                        aria-label={`${messages.excludeFromTemplate}: ${templateNodeName(entry.node, locale)}`}
                        title={messages.excludeFromTemplate}
                        disabled={creating}
                        onChange={() => toggleExcluded(topIndex)}
                      />
                    ) : null}
                    <span>{entry.depth === 0 ? rootDisplayName : templateNodeName(entry.node, locale)}</span>
                  </div>
                ))}
              </div>
              <p className="ea-dept-template-preview-stats">
                {formatMessage(messages.departmentCount, { count: formatNumber(effectiveCount) })}
                <i>·</i>
                {formatMessage(messages.templateLevels, { count: formatNumber(templateMaxDepth(selected)) })}
              </p>
            </aside>
          ) : null}
        </div>
        </>
        )}
      </div>
      <footer className="ea-modal-footer ea-modal-footer-split">
        <span className="ea-dept-template-footer-status" role="status">
          {creating && progress !== null
            ? formatMessage(messages.creatingDepartments, { current: formatNumber(progress.created), total: formatNumber(progress.total) })
            : selected === null ? '' : formatMessage(messages.departmentCount, { count: formatNumber(effectiveCount) })}
        </span>
        <div>
          <button className="ea-button" type="button" disabled={creating} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={creating || partialFailure || selected === null || (mountMode === 'root' ? rootName.trim().length === 0 : mountTargetId === null)} onClick={() => void create()}>
            {creating && progress !== null
              ? formatMessage(messages.creatingDepartments, { current: formatNumber(progress.created), total: formatNumber(progress.total) })
              : messages.createFromTemplate}
          </button>
        </div>
      </footer>
    </ModalFrame>
  );
}

function DepartmentModal({ mode, departments, messages, saving, error, onClose, onSave }: {
  readonly mode: Extract<ModalState, { readonly type: 'department-create' | 'department-edit' }>;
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
    <ModalFrame title={editing === null ? (initialParent === null ? messages.addRootDepartmentTitle : messages.addChildDepartment) : messages.editDepartment} closeRef={closeRef} onClose={onClose}>
      <form className="ea-modal-form" onSubmit={submit}>
        <div className="ea-modal-body">
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {validationError !== null ? <div className="ea-message is-error" role="alert">{messages[validationError]}</div> : null}
          <label className="ea-form-field"><span className="ea-form-label">{messages.departmentName}<em>*</em></span><input value={name} onChange={(event) => setName(event.target.value)} placeholder={messages.departmentName} autoFocus /></label>
          <label className="ea-form-field"><span className="ea-form-label">{messages.parentDepartment}</span><select value={parentId ?? ''} onChange={(event) => setParentId(event.target.value.length > 0 ? event.target.value : null)}><option value="">{messages.noParent}</option>{parentOptions.filter((entry) => !blockedIds.has(entry.department.id)).map((entry) => <option key={entry.department.id} value={entry.department.id}>{`${'　'.repeat(entry.depth)}${entry.department.name}`}</option>)}</select></label>
          <label className="ea-form-field"><span className="ea-form-label">{messages.sortOrder}</span><input type="number" min="0" max="9999" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} /><small>{messages.sortOrderHint}</small></label>
        </div>
        <ModalFooter messages={messages} saving={saving} onClose={onClose} submitLabel={editing === null ? messages.create : messages.save} />
      </form>
    </ModalFrame>
  );
}

function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isValidPhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\+?[0-9\s\-()]+$/.test(trimmed)) return false;
  const digits = phoneDigits(trimmed);
  return digits.length >= 7 && digits.length <= 15;
}

function MemberModal({ mode, departments, messages, saving, error, organizationPort, onClose, onSave, onAssociateExisting, onDelete }: {
  readonly mode: Extract<ModalState, { readonly type: 'member-create' | 'member-edit' }>;
  readonly departments: readonly OrganizationDepartment[];
  readonly messages: Messages;
  readonly saving: boolean;
  readonly error: string;
  readonly organizationPort: OrganizationPort;
  readonly onClose: () => void;
  readonly onSave: (input: OrganizationMemberInput) => void;
  readonly onAssociateExisting: (member: OrganizationMember, departmentIds: readonly string[]) => void;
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
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const [deptKeyword, setDeptKeyword] = useState('');
  const deptDropdownRef = useRef<HTMLDivElement | null>(null);
  const deptLabelId = useId();
  const [validationError, setValidationError] = useState<'requiredName' | 'requiredMember' | 'invalidInitialPassword' | null>(null);
  const [emailError, setEmailError] = useState<'requiredEmail' | 'invalidEmail' | null>(null);
  const [phoneError, setPhoneError] = useState<'requiredPhone' | 'invalidPhone' | null>(null);
  const [emailConflict, setEmailConflict] = useState<OrganizationMember | null>(null);
  const [phoneConflict, setPhoneConflict] = useState<OrganizationMember | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [checkingPhone, setCheckingPhone] = useState(false);
  const emailCheckSeq = useRef(0);
  const phoneCheckSeq = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const departmentOptions = useMemo(() => flattenDepartments(buildDepartmentTree(departments, locale)), [departments, locale]);

  useDialogFocus(closeRef, onClose);

  const toggleDepartment = (id: string): void => {
    setDepartmentIds((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };

  const selectedDepartments = departmentOptions.filter((entry) => departmentIds.includes(entry.department.id));
  const filteredDepartmentOptions = deptKeyword.trim().length === 0
    ? departmentOptions
    : departmentOptions.filter((entry) => entry.department.name.toLowerCase().includes(deptKeyword.trim().toLowerCase()));
  const deptSummary = selectedDepartments.length === 0
    ? messages.selectDepartments
    : selectedDepartments.map((entry) => entry.department.name).join(locale.toLowerCase().startsWith('zh') ? '、' : ', ');

  useEffect(() => {
    if (!deptDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent): void => {
      if (deptDropdownRef.current !== null && event.target instanceof Node && !deptDropdownRef.current.contains(event.target)) {
        setDeptDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        setDeptDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [deptDropdownOpen]);

  const findContactConflict = useCallback(async (field: 'email' | 'phone', rawValue: string): Promise<OrganizationMember | null> => {
    const value = rawValue.trim();
    if (value.length === 0) return null;
    if (field === 'email') {
      if (!isValidEmailAddress(value)) return null;
      if (editing !== null && value.toLowerCase() === editing.email.trim().toLowerCase()) return null;
    } else {
      if (!isValidPhoneNumber(value)) return null;
      if (editing !== null && phoneDigits(value).length > 0 && phoneDigits(value) === phoneDigits(editing.phone)) return null;
    }
    try {
      const result = await organizationPort.listMembers({
        departmentId: null,
        includeDescendants: false,
        keyword: value,
        status: 'all',
        page: 1,
        pageSize: 20,
      });
      return result.items.find((member) => member.id !== editing?.id && (field === 'email'
        ? member.email.trim().toLowerCase() === value.toLowerCase()
        : phoneDigits(member.phone).length > 0 && phoneDigits(member.phone) === phoneDigits(value))) ?? null;
    } catch {
      return null;
    }
  }, [editing, organizationPort]);

  useEffect(() => {
    const value = email.trim();
    if (value.length === 0 || !isValidEmailAddress(value) || (editing !== null && value.toLowerCase() === editing.email.trim().toLowerCase())) {
      setEmailConflict(null);
      setCheckingEmail(false);
      return;
    }
    const seq = ++emailCheckSeq.current;
    setCheckingEmail(true);
    const timer = window.setTimeout(() => {
      void findContactConflict('email', email).then((conflict) => {
        if (emailCheckSeq.current !== seq) return;
        setEmailConflict(conflict);
        setCheckingEmail(false);
      });
    }, 500);
    return () => {
      window.clearTimeout(timer);
      if (emailCheckSeq.current === seq) setCheckingEmail(false);
    };
  }, [email, editing, findContactConflict]);

  useEffect(() => {
    const value = phone.trim();
    if (value.length === 0 || !isValidPhoneNumber(value) || (editing !== null && phoneDigits(value).length > 0 && phoneDigits(value) === phoneDigits(editing.phone))) {
      setPhoneConflict(null);
      setCheckingPhone(false);
      return;
    }
    const seq = ++phoneCheckSeq.current;
    setCheckingPhone(true);
    const timer = window.setTimeout(() => {
      void findContactConflict('phone', phone).then((conflict) => {
        if (phoneCheckSeq.current !== seq) return;
        setPhoneConflict(conflict);
        setCheckingPhone(false);
      });
    }, 500);
    return () => {
      window.clearTimeout(timer);
      if (phoneCheckSeq.current === seq) setCheckingPhone(false);
    };
  }, [phone, editing, findContactConflict]);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (name.trim().length === 0 || username.trim().length === 0) {
      setValidationError('requiredMember');
      return;
    }
    const emailValue = email.trim();
    const phoneValue = phone.trim();
    const nextEmailError = emailValue.length === 0 ? 'requiredEmail' : !isValidEmailAddress(emailValue) ? 'invalidEmail' : null;
    const nextPhoneError = phoneValue.length === 0 ? 'requiredPhone' : !isValidPhoneNumber(phoneValue) ? 'invalidPhone' : null;
    setEmailError(nextEmailError);
    setPhoneError(nextPhoneError);
    if (nextEmailError !== null || nextPhoneError !== null) return;
    if (editing === null && initialPassword.length > 0 && (initialPassword.length < 8 || initialPassword.length > 64)) {
      setValidationError('invalidInitialPassword');
      return;
    }
    setValidationError(null);
    const [nextEmailConflict, nextPhoneConflict] = await Promise.all([
      findContactConflict('email', emailValue),
      findContactConflict('phone', phoneValue),
    ]);
    setEmailConflict(nextEmailConflict);
    setPhoneConflict(nextPhoneConflict);
    if (nextEmailConflict !== null || nextPhoneConflict !== null) return;
    onSave({
      name,
      username,
      email: emailValue,
      phone: phoneValue,
      status,
      departmentIds,
      ...(editing === null && initialPassword.length > 0 ? { initialPassword } : {}),
    });
  };

  const renderContactConflict = (conflict: OrganizationMember, messageKey: 'duplicateEmailConflict' | 'duplicatePhoneConflict'): ReactNode => (
    <>
      <span className="ea-form-error" role="alert">{formatMessage(messages[messageKey], { name: conflict.name, username: conflict.username })}</span>
      <button type="button" className="ea-text-button" disabled={saving || departmentIds.length === 0} onClick={() => onAssociateExisting(conflict, departmentIds)}>{messages.associateExistingMember}</button>
      {departmentIds.length === 0 ? <small>{messages.associateSelectDepartmentFirst}</small> : null}
    </>
  );

  return (
    <ModalFrame title={editing === null ? messages.addMember : messages.editMember} closeRef={closeRef} onClose={onClose} wide>
      <form className="ea-modal-form" onSubmit={(event) => { void submit(event); }}>
        <div className="ea-modal-body">
          {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {validationError !== null ? <div className="ea-message is-error" role="alert">{messages[validationError]}</div> : null}
          <div className="ea-form-grid">
            <label className="ea-form-field"><span className="ea-form-label">{messages.name}<em>*</em></span><input value={name} onChange={(event) => setName(event.target.value)} autoFocus /></label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.username}<em>*</em></span><input value={username} onChange={(event) => setUsername(event.target.value)} /></label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.email}<em>*</em></span><input type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setEmailError(null); setEmailConflict(null); }} />{emailError !== null ? <small className="ea-form-error" role="alert">{messages[emailError]}</small> : null}{checkingEmail ? <small>{messages.checkingContact}</small> : null}{emailConflict !== null ? renderContactConflict(emailConflict, 'duplicateEmailConflict') : null}</label>
            <label className="ea-form-field"><span className="ea-form-label">{messages.phone}<em>*</em></span><input autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setPhoneError(null); setPhoneConflict(null); }} />{phoneError !== null ? <small className="ea-form-error" role="alert">{messages[phoneError]}</small> : null}{checkingPhone ? <small>{messages.checkingContact}</small> : null}{phoneConflict !== null ? renderContactConflict(phoneConflict, 'duplicatePhoneConflict') : null}</label>
          </div>
          {editing === null ? <label className="ea-form-field"><span className="ea-form-label">{messages.initialPassword}</span><input type="password" value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={64} /><small>{messages.initialPasswordHint}</small></label> : null}
          <label className="ea-form-field"><span className="ea-form-label">{messages.status}</span><select value={status} onChange={(event) => setStatus(event.target.value as OrganizationMemberStatus)}><option value="active">{messages.active}</option><option value="inactive">{messages.inactive}</option><option value="locked">{messages.locked}</option></select></label>
          <div className="ea-department-dropdown">
            <span className="ea-form-label" id={deptLabelId}>{messages.departmentRelations}</span>
            <p className="ea-department-dropdown-hint">{messages.departmentRelationsHint}</p>
            <div className="ea-department-dropdown-control" ref={deptDropdownRef}>
              <button type="button" className={`ea-department-dropdown-button${selectedDepartments.length === 0 ? ' is-placeholder' : ''}`} aria-haspopup="true" aria-expanded={deptDropdownOpen} aria-label={`${messages.departmentRelations}: ${deptSummary}`} onClick={() => setDeptDropdownOpen((open) => !open)}>
                <span>{deptSummary}</span>
                <ChevronIcon expanded={deptDropdownOpen} />
              </button>
              {deptDropdownOpen ? (
                <div className="ea-department-dropdown-panel">
                  <label className="ea-search-field ea-department-dropdown-search"><SearchIcon /><input value={deptKeyword} onChange={(event) => setDeptKeyword(event.target.value)} placeholder={messages.searchDepartment} aria-label={messages.searchDepartment} /></label>
                  <div className="ea-department-dropdown-list">
                    {filteredDepartmentOptions.map((entry) => <label key={entry.department.id} style={{ paddingLeft: 10 + entry.depth * 16 }}><input type="checkbox" checked={departmentIds.includes(entry.department.id)} onChange={() => toggleDepartment(entry.department.id)} /><span>{entry.department.name}</span></label>)}
                    {filteredDepartmentOptions.length === 0 ? <p className="ea-department-dropdown-empty">{messages.noDepartmentsFound}</p> : null}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <footer className="ea-modal-footer ea-modal-footer-split">
          {editing === null ? <span /> : <button className="ea-button is-danger" type="button" disabled={saving} onClick={() => onDelete(editing)}>{messages.deleteMember}</button>}
          <div><button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? messages.saving : messages.save}</button></div>
        </footer>
      </form>
    </ModalFrame>
  );
}

function ExistingMembersModal({ department, organizationPort, messages, onClose, onAdd }: {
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
  const pageCount = Math.max(1, Math.ceil(total / 20));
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
        pageSize: 20,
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
    <ModalFrame title={messages.addExistingTitle} closeRef={closeRef} onClose={onClose}>
      <div className="ea-modal-body ea-existing-member-body">
        <p className="ea-existing-description">{formatMessage(messages.addExistingDescription, { department: department.name })}</p>
        {addError !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(addError, messages, locale)}</div> : null}
        <label className="ea-search-field ea-existing-search"><SearchIcon /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder={messages.searchCandidate} aria-label={messages.searchCandidate} /></label>
        <div className="ea-existing-member-list">
          {loading ? <TableState title={messages.loadingMembers} loading /> : failed ? <TableState alert title={messages.loadMembersFailed} action={<button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>} /> : members.length === 0 ? <TableState title={messages.noCandidates} description={messages.noCandidatesHint} /> : members.map((member) => (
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
          pageSize={20}
          loading={loading}
          messages={messages}
          onPageChange={setPage}
        />
      </div>
      <footer className="ea-modal-footer ea-modal-footer-split">
        <span className={`ea-existing-selected-count${selected.size > 0 ? ' is-active' : ''}`} role="status">{formatMessage(messages.selectedCount, { count: formatNumber(selected.size) })}</span>
        <div>
          <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={adding || selected.size === 0} onClick={submit}>{adding ? messages.saving : messages.addExistingMember}</button>
        </div>
      </footer>
    </ModalFrame>
  );
}

function MemberRowActions({ member, messages, inCurrentDepartment, onEdit, onDepartments, onPositions, onRoles, onStatus, onPassword, onCopy, onRemoveFromDepartment, onRemoveFromOrganization }: {
  readonly member: OrganizationMember;
  readonly messages: Messages;
  readonly inCurrentDepartment: boolean;
  readonly onEdit: () => void;
  readonly onDepartments: () => void;
  readonly onPositions: () => void;
  readonly onRoles: () => void;
  readonly onStatus: (nextStatus: OrganizationMemberStatus) => void;
  readonly onPassword: () => void;
  readonly onCopy: (value: string) => void;
  readonly onRemoveFromDepartment: () => void;
  readonly onRemoveFromOrganization: () => void;
}) {
  const { locale } = useConsoleLocale();
  const separator = locale.toLowerCase().startsWith('zh') ? '、' : ', ';
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ readonly top: number; readonly left: number }>({ top: 0, left: 0 });

  const close = useCallback((refocus: boolean): void => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const toggle = (): void => {
    if (open) {
      close(false);
      return;
    }
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 236;
    const left = Math.min(Math.max(8, rect.right - menuWidth), Math.max(8, window.innerWidth - menuWidth - 8));
    const below = rect.bottom + 6;
    const top = below + 360 > window.innerHeight ? Math.max(8, rect.top - 366) : below;
    setAnchor({ top, left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target) === false && triggerRef.current?.contains(target) === false) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    const handleViewportChange = (): void => setOpen(false);
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [close, open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = 0;
    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    if (event.key === 'ArrowUp') nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    if (event.key === 'End') nextIndex = items.length - 1;
    items[nextIndex]?.focus();
  };

  const run = (action: () => void): void => {
    setOpen(false);
    action();
  };

  const positionHint = member.positions.map((position) => position.name).join(separator);
  const roleHint = [...new Set(member.roles.map((role) => role.roleCode).filter((code) => code.length > 0))].join(separator);

  const menuItem = (label: string, action: () => void, hint?: string, danger = false, disabled = false): ReactNode => (
    <button key={label} type="button" role="menuitem" className={`ea-member-menu-item${danger ? ' is-danger' : ''}`} disabled={disabled} onClick={() => run(action)}>
      <span className="ea-member-menu-item-label">{label}</span>
      {hint !== undefined && hint.length > 0 ? <small>{hint}</small> : null}
    </button>
  );

  // Edit and the status toggle are the common row operations, so they stay
  // visible inline; locking and the remaining settings live in the overflow
  // menu. The toggle still routes through the caller's confirmation step.
  const statusToggle = member.status === 'active'
    ? { label: messages.disableMember, nextStatus: 'inactive' as const }
    : member.status === 'inactive'
      ? { label: messages.enableMember, nextStatus: 'active' as const }
      : { label: messages.unlockMember, nextStatus: 'active' as const };

  return (
    <>
      <span className="ea-member-row-actions">
        <button type="button" className="ea-member-row-action" aria-label={`${messages.editMember}: ${member.name}`} onClick={onEdit}>{messages.editMember}</button>
        <button type="button" className="ea-member-row-action" aria-label={`${statusToggle.label}: ${member.name}`} onClick={() => onStatus(statusToggle.nextStatus)}>{statusToggle.label}</button>
        <button ref={triggerRef} type="button" className="ea-member-actions-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={`${messages.moreActions}: ${member.name}`} title={messages.moreActions} onClick={toggle}>
          <span aria-hidden="true">···</span>
        </button>
      </span>
      {open ? (
        <div ref={menuRef} className="ea-member-menu" role="menu" aria-label={`${messages.moreActions}: ${member.name}`} style={{ top: anchor.top, left: anchor.left }} onKeyDown={handleMenuKeyDown}>
          {menuItem(messages.setDepartments, onDepartments)}
          {menuItem(messages.setPositions, onPositions, positionHint.length > 0 ? positionHint : undefined)}
          {menuItem(messages.setRoles, onRoles, roleHint.length > 0 ? roleHint : undefined)}
          <div className="ea-member-menu-separator" role="separator" />
          {member.status !== 'locked' ? menuItem(messages.lockMember, () => onStatus('locked')) : null}
          {menuItem(messages.resetPassword, onPassword)}
          <div className="ea-member-menu-separator" role="separator" />
          {menuItem(messages.copyEmail, () => onCopy(member.email), undefined, false, member.email.length === 0)}
          {menuItem(messages.copyPhone, () => onCopy(member.phone), member.phone.length > 0 ? member.phone : undefined, false, member.phone.length === 0)}
          <div className="ea-member-menu-separator" role="separator" />
          {inCurrentDepartment ? menuItem(messages.removeFromDepartment, onRemoveFromDepartment) : null}
          {menuItem(messages.deleteMember, onRemoveFromOrganization, undefined, true)}
        </div>
      ) : null}
    </>
  );
}

function MemberSettingsStrip({ member, statusLabel }: { readonly member: OrganizationMember; readonly statusLabel: string }) {
  return (
    <div className="ea-member-settings-strip">
      <MemberIdentity member={member} />
      <span className={`ea-status-badge is-${member.status}`}><i />{statusLabel}</span>
      {member.employeeNo.length > 0 ? <span className="ea-muted ea-member-settings-employee">{member.employeeNo}</span> : null}
    </div>
  );
}

function DepartmentSettingsDialog({ member, departments, statusLabel, messages, onClose, onSave }: {
  readonly member: OrganizationMember;
  readonly departments: readonly OrganizationDepartment[];
  readonly statusLabel: string;
  readonly messages: Messages;
  readonly onClose: () => void;
  readonly onSave: (departmentIds: readonly string[], primaryDepartmentId: string | null) => Promise<void>;
}) {
  const { locale } = useConsoleLocale();
  const [selected, setSelected] = useState<readonly string[]>(member.departmentIds);
  const [primaryId, setPrimaryId] = useState<string | null>(member.primaryDepartmentId ?? member.departmentIds[0] ?? null);
  const [keyword, setKeyword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(closeRef, onClose);
  const options = useMemo(() => flattenDepartments(buildDepartmentTree(departments, locale)), [departments, locale]);
  const filtered = keyword.trim().length === 0
    ? options
    : options.filter((entry) => entry.department.name.toLowerCase().includes(keyword.trim().toLowerCase()));
  const toggle = (id: string): void => {
    setSelected((current) => {
      const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
      if (!next.includes(id) && primaryId === id) setPrimaryId(next[0] ?? null);
      if (next.includes(id) && primaryId === null) setPrimaryId(id);
      return next;
    });
  };
  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await onSave(selected, primaryId !== null && selected.includes(primaryId) ? primaryId : null);
    } catch (reason) {
      setError(reason);
      setSaving(false);
    }
  };
  return (
    <ModalFrame title={messages.setDepartments} closeRef={closeRef} onClose={onClose} wide>
      <div className="ea-modal-body">
        {error !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(error, messages, locale)}</div> : null}
        <MemberSettingsStrip member={member} statusLabel={statusLabel} />
        <p className="ea-settings-hint">{messages.departmentsSettingsHint}</p>
        <label className="ea-search-field"><SearchIcon /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchDepartment} aria-label={messages.searchDepartment} /></label>
        <div className="ea-settings-option-list">
          {filtered.map((entry) => (
            <div key={entry.department.id} className="ea-settings-option-row" style={{ paddingLeft: 10 + entry.depth * 16 }}>
              <label className="ea-settings-option-check">
                <input type="checkbox" checked={selected.includes(entry.department.id)} onChange={() => toggle(entry.department.id)} />
                <span>{entry.department.name}</span>
              </label>
              <label className="ea-settings-primary-pick">
                <input type="radio" name={`primary-department-${member.id}`} checked={primaryId === entry.department.id && selected.includes(entry.department.id)} disabled={!selected.includes(entry.department.id)} onChange={() => setPrimaryId(entry.department.id)} />
                <span>{messages.primaryDepartment}</span>
              </label>
            </div>
          ))}
          {filtered.length === 0 ? <p className="ea-settings-empty">{messages.noDepartmentsFound}</p> : null}
        </div>
      </div>
      <ModalFooter messages={messages} saving={saving} onClose={onClose} onSubmit={() => void save()} submitLabel={messages.save} />
    </ModalFrame>
  );
}

function RoleSettingsDialog({ member, statusLabel, organizationPort, messages, onClose, onSave }: {
  readonly member: OrganizationMember;
  readonly statusLabel: string;
  readonly organizationPort: OrganizationPort;
  readonly messages: Messages;
  readonly onClose: () => void;
  readonly onSave: (roleIds: readonly string[]) => Promise<void>;
}) {
  const { locale, formatNumber } = useConsoleLocale();
  const [options, setOptions] = useState<readonly OrganizationRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<readonly string[]>([...new Set(member.roles.map((role) => role.roleId))]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(closeRef, onClose);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setFailed(false);
    try {
      setOptions(await organizationPort.listOrganizationRoles());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [organizationPort]);

  useEffect(() => { void load(); }, [load]);

  const filtered = keyword.trim().length === 0
    ? options
    : options.filter((option) => option.name.toLowerCase().includes(keyword.trim().toLowerCase()) || option.code.toLowerCase().includes(keyword.trim().toLowerCase()));
  const toggle = (id: string): void => {
    setSelected((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };
  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await onSave(selected);
    } catch (reason) {
      setError(reason);
      setSaving(false);
    }
  };

  return (
    <ModalFrame title={messages.setRoles} closeRef={closeRef} onClose={onClose}>
      <div className="ea-modal-body">
        {error !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(error, messages, locale)}</div> : null}
        <MemberSettingsStrip member={member} statusLabel={statusLabel} />
        <p className="ea-settings-hint">{messages.rolesSettingsHint}</p>
        <div className="ea-role-settings-toolbar">
          <label className="ea-search-field">
            <SearchIcon />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchRoles} aria-label={messages.searchRoles} />
            {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
          </label>
          {selected.length > 0 ? <button type="button" className="ea-text-button" onClick={() => setSelected([])}>{messages.clearSelection}</button> : null}
        </div>
        {loading ? (
          <div className="ea-role-settings-state" role="status"><span className="ea-spinner" /><span>{messages.loadingOptions}</span></div>
        ) : failed ? (
          <div className="ea-role-settings-state" role="alert">
            <span>{messages.loadOptionsFailed}</span>
            <button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>
          </div>
        ) : (
          <div className="ea-role-settings-list">
            {filtered.map((option) => {
              const isSelected = selected.includes(option.id);
              return (
                <label key={option.id} className={`ea-role-option${isSelected ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={isSelected} onChange={() => toggle(option.id)} />
                  <span className="ea-role-option-avatar" aria-hidden="true">{option.name.trim().charAt(0)}</span>
                  <span className="ea-role-option-copy"><strong>{option.name}</strong><small>{option.code}</small></span>
                  <span className="ea-role-option-checkmark" aria-hidden="true">✓</span>
                </label>
              );
            })}
            {filtered.length === 0 ? (
              <div className="ea-role-settings-state ea-role-settings-state-compact">
                <span>{messages.noRoles}</span>
                {keyword.length > 0 ? <button type="button" className="ea-text-button" onClick={() => setKeyword('')}>{messages.resetFilters}</button> : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
      <footer className="ea-modal-footer ea-modal-footer-split">
        <span className="ea-role-settings-footer-count" aria-live="polite">{formatMessage(messages.selectedRolesCount, { count: formatNumber(selected.length) })}</span>
        <div>
          <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={saving || loading || failed} onClick={() => void save()}>{saving ? messages.saving : messages.save}</button>
        </div>
      </footer>
    </ModalFrame>
  );
}

function PositionSettingsDialog({ member, departments, statusLabel, organizationPort, messages, onClose, onSave }: {
  readonly member: OrganizationMember;
  readonly departments: readonly OrganizationDepartment[];
  readonly statusLabel: string;
  readonly organizationPort: OrganizationPort;
  readonly messages: Messages;
  readonly onClose: () => void;
  readonly onSave: (departmentId: string, positionIds: readonly string[]) => Promise<void>;
}) {
  const { locale } = useConsoleLocale();
  const departmentById = useMemo(() => new Map(departments.map((department) => [department.id, department])), [departments]);
  const memberDepartments = member.departmentIds.map((id) => ({ id, name: departmentById.get(id)?.name ?? id }));
  const [departmentId, setDepartmentId] = useState<string | null>(
    member.primaryDepartmentId !== null && member.departmentIds.includes(member.primaryDepartmentId)
      ? member.primaryDepartmentId
      : member.departmentIds[0] ?? null,
  );
  const [options, setOptions] = useState<readonly OrganizationPositionOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(closeRef, onClose);

  useEffect(() => {
    setSelected(departmentId === null ? [] : member.positions.filter((position) => position.departmentId === departmentId).map((position) => position.id));
  }, [departmentId, member.positions]);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setFailed(false);
    try {
      setOptions(await organizationPort.listOrganizationPositions());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [organizationPort]);

  useEffect(() => { void load(); }, [load]);

  const filtered = keyword.trim().length === 0
    ? options
    : options.filter((option) => option.name.toLowerCase().includes(keyword.trim().toLowerCase()) || option.code.toLowerCase().includes(keyword.trim().toLowerCase()));
  const toggle = (id: string): void => {
    setSelected((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };
  const save = async (): Promise<void> => {
    if (departmentId === null) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(departmentId, selected);
    } catch (reason) {
      setError(reason);
      setSaving(false);
    }
  };

  return (
    <ModalFrame title={messages.setPositions} closeRef={closeRef} onClose={onClose} wide>
      <div className="ea-modal-body">
        {error !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(error, messages, locale)}</div> : null}
        <MemberSettingsStrip member={member} statusLabel={statusLabel} />
        <p className="ea-settings-hint">{messages.positionsSettingsHint}</p>
        {memberDepartments.length === 0 ? <p className="ea-settings-empty">{messages.noDepartments}</p> : (
          <>
            <label className="ea-form-field">
              <span className="ea-form-label">{messages.positionDepartment}</span>
              <select value={departmentId ?? ''} onChange={(event) => setDepartmentId(event.target.value.length > 0 ? event.target.value : null)}>
                {memberDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </label>
            <label className="ea-search-field"><SearchIcon /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchPositions} aria-label={messages.searchPositions} /></label>
            {loading ? <TableState title={messages.loadingOptions} loading /> : failed ? <TableState alert title={messages.loadOptionsFailed} action={<button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>} /> : (
              <div className="ea-settings-option-list">
                {filtered.map((option) => (
                  <label key={option.id} className="ea-settings-option-check ea-settings-option-check-block">
                    <input type="checkbox" checked={selected.includes(option.id)} onChange={() => toggle(option.id)} />
                    <span className="ea-settings-option-copy"><strong>{option.name}</strong><small>{option.code}</small></span>
                  </label>
                ))}
                {filtered.length === 0 ? <p className="ea-settings-empty">{messages.noPositions}</p> : null}
              </div>
            )}
          </>
        )}
      </div>
      <ModalFooter messages={messages} saving={saving} onClose={onClose} onSubmit={() => void save()} submitLabel={messages.save} submitDisabled={memberDepartments.length === 0 || loading || failed} />
    </ModalFrame>
  );
}

function ResetPasswordDialog({ member, statusLabel, messages, onClose, onSave }: {
  readonly member: OrganizationMember;
  readonly statusLabel: string;
  readonly messages: Messages;
  readonly onClose: () => void;
  readonly onSave: (password: string) => Promise<void>;
}) {
  const { locale } = useConsoleLocale();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [validationError, setValidationError] = useState<'invalidInitialPassword' | 'passwordMismatch' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(closeRef, onClose);

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (password.length < 8 || password.length > 64) {
      setValidationError('invalidInitialPassword');
      return;
    }
    if (password !== confirmation) {
      setValidationError('passwordMismatch');
      return;
    }
    setValidationError(null);
    setSaving(true);
    setError(null);
    try {
      await onSave(password);
    } catch (reason) {
      setError(reason);
      setSaving(false);
    }
  };

  return (
    <ModalFrame title={messages.resetPassword} closeRef={closeRef} onClose={onClose}>
      <form className="ea-modal-form" onSubmit={(event) => { void save(event); }}>
        <div className="ea-modal-body">
          {error !== null ? <div className="ea-message is-error" role="alert">{toErrorMessage(error, messages, locale)}</div> : null}
          {validationError !== null ? <div className="ea-message is-error" role="alert">{messages[validationError]}</div> : null}
          <MemberSettingsStrip member={member} statusLabel={statusLabel} />
          <p className="ea-settings-hint">{formatMessage(messages.resetPasswordDescription, { name: member.name })}</p>
          <label className="ea-form-field"><span className="ea-form-label">{messages.newPassword}<em>*</em></span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" autoFocus /><small>{messages.initialPasswordHint}</small></label>
          <label className="ea-form-field"><span className="ea-form-label">{messages.confirmPassword}<em>*</em></span><input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" /></label>
        </div>
        <footer className="ea-modal-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </ModalFrame>
  );
}

function ModalFrame({ title, closeRef, onClose, wide = false, className, children }: {
  readonly title: string;
  readonly closeRef: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
  readonly wide?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`ea-modal${wide ? ' is-wide' : ''}${className === undefined ? '' : ` ${className}`}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="ea-modal-header"><div><h2>{title}</h2></div><button ref={closeRef} className="ea-icon-button" type="button" aria-label={title} onClick={onClose}>×</button></header>
        {children}
      </section>
    </div>
  );
}

function ModalFooter({ messages, saving, onClose, onSubmit, submitLabel, submitDisabled = false }: {
  readonly messages: Messages;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onSubmit?: () => void;
  readonly submitLabel: string;
  readonly submitDisabled?: boolean;
}) {
  return (
    <footer className="ea-modal-footer">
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
              {[10, 20, 50, 100].map((value) => <option key={value} value={value}>{formatNumber(value)}</option>)}
            </select>
          </label>
        )}
      </div>
      {(compact && pageCount <= 1) ? null : (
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
      </div>)}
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

function ConfirmDialog({ title, description, confirmLabel, busy, danger = true, messages, onCancel, onConfirm }: {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly busy: boolean;
  readonly danger?: boolean;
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
        <div className="ea-confirm-actions"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onCancel}>{messages.cancel}</button><button className={`ea-button ${danger ? 'is-danger' : 'is-primary'}`} type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : confirmLabel}</button></div>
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

function getMemberAvatarLabel(name: string): string {
  const trimmed = name.trim().replace(/\s+/gu, ' ');
  if (trimmed.length === 0) return '—';
  const words = trimmed.split(' ');
  if (words.length >= 2) {
    const firstWord = words[0] ?? '';
    const lastWord = words[words.length - 1] ?? '';
    return `${[...firstWord][0] ?? ''}${[...lastWord][0] ?? ''}`.toUpperCase();
  }
  // Single-token names keep the last two characters for Han names (for
  // example a three-character name shows its given-name characters); Latin
  // single names use their first letter instead of the misleading tail.
  return /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(trimmed) ? trimmed.slice(-2) : ([...trimmed][0] ?? '').toUpperCase();
}

function MemberIdentity({ member }: { readonly member: OrganizationMember }) {
  return <span className="ea-member-identity"><span className="ea-member-avatar">{getMemberAvatarLabel(member.name)}</span><span><strong>{member.name}</strong><small>@{member.username}</small></span></span>;
}

function DepartmentTags({ member, departmentById, emptyLabel }: { readonly member: OrganizationMember; readonly departmentById: ReadonlyMap<string, OrganizationDepartment>; readonly emptyLabel: string }) {
  if (member.departmentIds.length === 0) return <span className="ea-muted">{emptyLabel}</span>;
  return <span className="ea-department-tags">{member.departmentIds.map((id) => <span key={id}>{departmentById.get(id)?.name ?? id}</span>)}</span>;
}

function PositionTags({ member }: { readonly member: OrganizationMember }) {
  if (member.positions.length === 0) return <span className="ea-muted">—</span>;
  const visible = member.positions.slice(0, 2);
  return (
    <span className="ea-department-tags">
      {visible.map((position) => <span key={`${position.departmentId}-${position.id}`}>{position.name}</span>)}
      {member.positions.length > visible.length ? <span>+{member.positions.length - visible.length}</span> : null}
    </span>
  );
}

function RoleTags({ member }: { readonly member: OrganizationMember }) {
  const codes = [...new Set(member.roles.map((role) => role.roleCode).filter((code) => code.length > 0))];
  if (codes.length === 0) return <span className="ea-muted">—</span>;
  const visible = codes.slice(0, 2);
  return (
    <span className="ea-department-tags">
      {visible.map((code) => <span key={code}>{code}</span>)}
      {codes.length > visible.length ? <span>+{codes.length - visible.length}</span> : null}
    </span>
  );
}

function TreeState({ text, loading = false, alert = false, action }: { readonly text: string; readonly loading?: boolean; readonly alert?: boolean; readonly action?: ReactNode }) {
  return <div className="ea-org-tree-state" role={alert ? 'alert' : undefined}>{loading ? <span className="ea-spinner" /> : null}<p>{text}</p>{action}</div>;
}

function TableState({ title, description, loading = false, alert = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly alert?: boolean; readonly action?: ReactNode }) {
  return <div className="ea-table-state" role={alert ? 'alert' : undefined}>{loading ? <span className="ea-spinner" /> : <span className="ea-empty-icon"><ConsoleIcon id="accounts" size={26} /></span>}<strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
}

function toErrorMessage(reason: unknown, messages: Messages, locale: ConsoleLocale): string {
  if (reason !== null && typeof reason === 'object' && 'code' in reason) {
    const code = reason.code;
    const errorMessages: Readonly<Record<string, string>> = {
      not_found: messages.notFound, invalid_name: messages.invalidName, duplicate_name: messages.duplicateName,
      duplicate_username: messages.duplicateUsername, duplicate_email: messages.duplicateEmail, duplicate_phone: messages.duplicatePhone,
      invalid_parent: messages.invalidParent, department_has_children: messages.departmentHasChildren, department_has_members: messages.departmentHasMembers,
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

function TemplatesIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></svg>;
}
function SearchIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}
function MoreIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>;
}
function UserPlusIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="3.5" /><path d="M4 20c.7-3.2 3-5 6-5 2.2 0 4 .9 5.2 2.6" /><path d="M18 14v6M15 17h6" /></svg>;
}
function UserCheckIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="3.5" /><path d="M4 20c.7-3.2 3-5 6-5 1.9 0 3.5.7 4.7 2" /><path d="m14.8 16.8 2 2 4-4.2" /></svg>;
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
