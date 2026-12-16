import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { isSystemIamRole, localizedRoleName, type EnterpriseAdminIamService, type IamPageResult, type IamRole, type IamRoleOrganizationScope } from '../services/enterpriseAdminIamService.ts';
import type { IamLocale, RolesMessages } from '../i18n.ts';
import type { RoleActionPermissions } from './roleWorkspaceModel.ts';
import { Pagination, RoleIdentity, TableState } from './RolePanelPrimitives.tsx';

export interface RoleListPanelProps {
  readonly service: EnterpriseAdminIamService;
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly permissions: RoleActionPermissions;
  readonly selectedRoleId: string | null;
  readonly onSelectRole: (role: IamRole) => void;
  readonly onSelectionChange: (role: IamRole | null) => void;
  readonly onPermissions: (role: IamRole) => void;
  readonly onDetails: (role: IamRole) => void;
  readonly onEdit: (role: IamRole) => void;
  readonly onDelete: (role: IamRole) => void;
  readonly onCreate?: () => void;
  readonly revision?: number;
}

export type RoleListScope = IamRoleOrganizationScope;

const ROLE_LIST_SCOPES: readonly RoleListScope[] = ['current-organization', 'system'];

export function RoleListPanel({ service, messages, locale, permissions, selectedRoleId, onSelectRole, onSelectionChange, onPermissions, onDetails, onEdit, onDelete, onCreate, revision = 0 }: RoleListPanelProps) {
  const [roleScope, setRoleScope] = useState<RoleListScope>('current-organization');
  const scopeTabsRef = useRef<HTMLDivElement | null>(null);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<IamPageResult<IamRole> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const requestId = useRef(0);
  const selectedRoleIdRef = useRef(selectedRoleId);

  useEffect(() => { selectedRoleIdRef.current = selectedRoleId; }, [selectedRoleId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedKeyword(keyword.trim()); setPage(1); }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const selectScope = (next: RoleListScope): void => {
    if (next === roleScope) return;
    setRoleScope(next);
    setPage(1);
    selectedRoleIdRef.current = null;
    onSelectionChange(null);
  };

  const handleScopeKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = ROLE_LIST_SCOPES.indexOf(roleScope);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? ROLE_LIST_SCOPES.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + ROLE_LIST_SCOPES.length) % ROLE_LIST_SCOPES.length;
    const next = ROLE_LIST_SCOPES[target] ?? roleScope;
    selectScope(next);
    scopeTabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  };

  const loadRoles = useCallback(async (): Promise<void> => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const next = await service.listRoles({ page, pageSize, keyword: debouncedKeyword, organizationScope: roleScope });
      if (currentRequest !== requestId.current) return;
      setResult(next);
      const selected = next.items.find((role) => role.id === selectedRoleIdRef.current) ?? next.items[0] ?? null;
      onSelectionChange(selected);
      if (next.items.length === 0 && page > 1) { setPage(page - 1); return; }
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    } catch {
      if (currentRequest === requestId.current) setLoadFailed(true);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [debouncedKeyword, onSelectionChange, page, pageSize, roleScope, service]);

  useEffect(() => { void loadRoles(); }, [loadRoles, revision]);

  const openPermissions = (role: IamRole): void => {
    onPermissions(role);
  };

  const scopeTabs = [
    { value: 'current-organization' as const, label: messages.currentOrganizationTab },
    { value: 'system' as const, label: messages.systemRolesTab },
  ];

  return (
    <section className="ea-panel ea-table-panel ea-role-list-panel" aria-label={messages.title}>
      <div className="ea-role-scope-tabs" role="tablist" aria-label={messages.title} ref={scopeTabsRef} onKeyDown={handleScopeKeys}>
        {scopeTabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={roleScope === tab.value} tabIndex={roleScope === tab.value ? 0 : -1} onClick={() => selectScope(tab.value)}>{tab.label}</button>)}
      </div>
      <header className="ea-role-list-header">
        <label className="ea-search-field ea-role-list-search">
          <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.search} aria-label={messages.search} />
          {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
        </label>
        {onCreate !== undefined && roleScope === 'current-organization' ? <button className="ea-button is-primary" type="button" disabled={!permissions.canCreateRole} onClick={onCreate}>+ {messages.create}</button> : null}
      </header>
      <div className="ea-role-list" aria-label={messages.title}>
        {loading ? <TableState title={messages.loading} loading />
          : loadFailed ? <TableState alert title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={() => void loadRoles()}>{messages.retry}</button>} />
            : result !== null && result.items.length > 0 ? result.items.map((role) => (
              <div className={`ea-role-list-row${selectedRoleId === role.id ? ' is-selected' : ''}`} key={role.id}>
                <button className="ea-role-list-select" type="button" aria-pressed={selectedRoleId === role.id} onClick={() => onSelectRole(role)}>
                  <RoleIdentity role={{ name: localizedRoleName(role, locale), code: role.code }} secondaryName={locale === 'zh-CN' ? role.labels['en-US'] : role.labels['zh-CN']} />
                  <span className="ea-role-list-meta"><span className={`ea-status-badge is-${role.status === 'disabled' ? 'inactive' : 'active'}`}><i />{role.status === 'disabled' ? messages.disabled : messages.active}</span>{role.organizationId !== '0' ? <span className="ea-status-badge">{messages.organizationRole}</span> : null}</span>
                </button>
                <div className="ea-role-list-actions">
                  <button type="button" aria-label={`${messages.details} ${localizedRoleName(role, locale)}`} title={messages.details} onClick={() => onDetails(role)}>ⓘ</button>
                  <button type="button" aria-label={`${messages.permissions} ${localizedRoleName(role, locale)}`} title={messages.permissions} onClick={() => openPermissions(role)}>◇</button>
                  {!isSystemIamRole(role) ? <><button type="button" aria-label={`${messages.edit} ${localizedRoleName(role, locale)}`} title={messages.edit} disabled={!permissions.canUpdateRole} onClick={() => onEdit(role)}>✎</button><button type="button" className="is-danger" aria-label={`${messages.delete} ${localizedRoleName(role, locale)}`} title={messages.delete} disabled={!permissions.canDeleteRole} onClick={() => onDelete(role)}>×</button></> : null}
                </div>
              </div>
            )) : <TableState title={debouncedKeyword.length > 0 ? messages.noResults : roleScope === 'system' ? messages.noSystemRoles : messages.noRoles} description={debouncedKeyword.length > 0 ? messages.noResultsHint : roleScope === 'system' ? messages.noSystemRolesHint : messages.noRolesHint} action={debouncedKeyword.length > 0 ? <button className="ea-button" type="button" onClick={() => setKeyword('')}>{messages.resetFilters}</button> : undefined} />}
      </div>
      <Pagination page={result?.page ?? page} pageSize={result?.pageSize ?? pageSize} total={result?.total ?? 0} loading={loading} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
    </section>
  );
}
