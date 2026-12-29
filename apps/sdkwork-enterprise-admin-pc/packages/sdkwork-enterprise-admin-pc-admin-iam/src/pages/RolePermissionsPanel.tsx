import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isPlatformStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState, toErrorMessage } from './RolePanelPrimitives.tsx';
import { isWildcardPermission, type RoleActionPermissions, type RoleNavigationLabels, type RolePanelError } from './roleWorkspaceModel.ts';
import { RoleMenuAccessPanel } from './RoleMenuAccessPanel.tsx';

const DEFAULT_PAGE_SIZE = 20;

interface RolePermissionsPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly permissions: RoleActionPermissions;
  readonly authorizationRevision?: number;
  readonly navigationLabels?: RoleNavigationLabels;
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

const PERMISSION_VIEWS = ['grants', 'menu'] as const;
type PermissionView = typeof PERMISSION_VIEWS[number];

interface PermissionQuery {
  readonly assignedKeyword: string;
  readonly catalogKeyword: string;
  readonly assignedPage: number;
  readonly catalogPage: number;
  readonly assignedPageSize: number;
  readonly catalogPageSize: number;
}

export function RolePermissionsPanel({ role, service, locale, permissions, authorizationRevision = 0, navigationLabels, onAuthorizationChange, onNotice, onError }: RolePermissionsPanelProps) {
  const messages = rolesMessagesFor(locale);
  const standard = isPlatformStandardIamRole(role);
  // Every tenant-level ('0') role is a system role and read-only for this
  // organization-facing console; only the role's own organization can edit it.
  const readOnly = role.organizationId === '0' || standard || role.status === 'disabled';
  const [assignedKeyword, setAssignedKeyword] = useState('');
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [debouncedAssigned, setDebouncedAssigned] = useState('');
  const [debouncedCatalog, setDebouncedCatalog] = useState('');
  const [assignedPage, setAssignedPage] = useState(1);
  const [catalogPage, setCatalogPage] = useState(1);
  const [assignedPageSize, setAssignedPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [catalogPageSize, setCatalogPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [view, setView] = useState<PermissionView>('grants');
  const [assigned, setAssigned] = useState<IamPageResult<IamPermission> | null>(null);
  const [catalog, setCatalog] = useState<IamPageResult<IamPermission> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [busy, setBusy] = useState('');
  const requestId = useRef(0);
  const mutationRef = useRef(false);
  const observedAuthorizationRevision = useRef(authorizationRevision);
  const skipAuthorizationRefresh = useRef(false);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  const queryRef = useRef<PermissionQuery>({ assignedKeyword: '', catalogKeyword: '', assignedPage: 1, catalogPage: 1, assignedPageSize: DEFAULT_PAGE_SIZE, catalogPageSize: DEFAULT_PAGE_SIZE });
  const viewTabsRef = useRef<HTMLDivElement | null>(null);
  const viewId = useId();
  activeRoleRef.current = role.id;
  const mutating = busy.length > 0;
  const loadErrorMessage = loadError === null ? null : toErrorMessage(loadError, messages, 'permissions');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestId.current += 1;
    };
  }, []);

  useEffect(() => {
    if (mutationRef.current) return;
    const next = assignedKeyword.trim();
    if (next === debouncedAssigned) return;
    const timer = window.setTimeout(() => {
      if (mutationRef.current) return;
      setDebouncedAssigned(next);
      setAssignedPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [assignedKeyword, debouncedAssigned]);
  useEffect(() => {
    if (mutationRef.current) return;
    const next = catalogKeyword.trim();
    if (next === debouncedCatalog) return;
    const timer = window.setTimeout(() => {
      if (mutationRef.current) return;
      setDebouncedCatalog(next);
      setCatalogPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [catalogKeyword, debouncedCatalog]);

  const load = useCallback(async (): Promise<boolean> => {
    const query = queryRef.current;
    const currentRequest = ++requestId.current;
    setLoading(true);
    setFailed(false);
    setLoadError(null);
    try {
      const [nextAssigned, nextCatalog] = await Promise.all([
        service.listRolePermissions(role.id, { page: query.assignedPage, pageSize: query.assignedPageSize, keyword: query.assignedKeyword }),
        service.listPermissions({ page: query.catalogPage, pageSize: query.catalogPageSize, keyword: query.catalogKeyword, roleId: role.id, assigned: false }),
      ]);
      if (currentRequest !== requestId.current) return false;
      setAssigned(nextAssigned);
      setCatalog(nextCatalog);
      const nextAssignedPage = Math.min(query.assignedPage, Math.max(1, Math.ceil(nextAssigned.total / nextAssigned.pageSize)));
      const nextCatalogPage = Math.min(query.catalogPage, Math.max(1, Math.ceil(nextCatalog.total / nextCatalog.pageSize)));
      queryRef.current = { ...queryRef.current, assignedPage: nextAssignedPage, catalogPage: nextCatalogPage };
      setAssignedPage(nextAssignedPage);
      setCatalogPage(nextCatalogPage);
      return true;
    } catch (reason: unknown) {
      if (currentRequest === requestId.current) {
        setFailed(true);
        setLoadError(reason);
      }
      return false;
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [role.id, service]);

  useEffect(() => {
    if (!mutationRef.current) void load();
  }, [load, assignedPage, catalogPage, assignedPageSize, catalogPageSize, debouncedAssigned, debouncedCatalog]);
  useEffect(() => {
    if (observedAuthorizationRevision.current === authorizationRevision) return;
    observedAuthorizationRevision.current = authorizationRevision;
    if (skipAuthorizationRefresh.current) {
      skipAuthorizationRefresh.current = false;
      return;
    }
    if (!mutationRef.current) void load();
  }, [authorizationRevision, load]);

  const updateAssignedKeyword = (value: string): void => {
    const next = value.trim();
    if (next !== queryRef.current.assignedKeyword) {
      queryRef.current = { ...queryRef.current, assignedKeyword: next, assignedPage: 1 };
    }
    setAssignedKeyword(value);
  };
  const updateCatalogKeyword = (value: string): void => {
    const next = value.trim();
    if (next !== queryRef.current.catalogKeyword) {
      queryRef.current = { ...queryRef.current, catalogKeyword: next, catalogPage: 1 };
    }
    setCatalogKeyword(value);
  };
  const updateAssignedPage = (page: number): void => {
    queryRef.current = { ...queryRef.current, assignedPage: page };
    setAssignedPage(page);
  };
  const updateCatalogPage = (page: number): void => {
    queryRef.current = { ...queryRef.current, catalogPage: page };
    setCatalogPage(page);
  };
  const updateAssignedPageSize = (size: number): void => {
    queryRef.current = { ...queryRef.current, assignedPageSize: size, assignedPage: 1 };
    setAssignedPageSize(size);
    setAssignedPage(1);
  };
  const updateCatalogPageSize = (size: number): void => {
    queryRef.current = { ...queryRef.current, catalogPageSize: size, catalogPage: 1 };
    setCatalogPageSize(size);
    setCatalogPage(1);
  };

  const mutate = async (action: 'grant' | 'revoke', permission: IamPermission): Promise<void> => {
    if (readOnly || mutationRef.current || (action === 'grant' ? !permissions.canGrantPermission : !permissions.canRevokePermission)) return;
    const mutationRoleId = role.id;
    mutationRef.current = true;
    requestId.current += 1;
    setLoading(false);
    setBusy(`${action}:${permission.id}`);
    try {
      if (action === 'grant') await service.grantRolePermission(role.id, permission.id);
      else await service.revokeRolePermission(role.id, permission.id);
      if (mountedRef.current && activeRoleRef.current === mutationRoleId) {
        onNotice({ key: action === 'grant' ? 'grantedNotice' : 'revoked' });
        mutationRef.current = false;
        await load();
      }
    } catch (reason) {
      if (mountedRef.current && activeRoleRef.current === mutationRoleId) {
        onError({ kind: 'service', reason, context: 'permissions' });
        mutationRef.current = false;
        await load();
      }
    } finally {
      if (mountedRef.current && activeRoleRef.current === mutationRoleId) {
        mutationRef.current = false;
        setBusy('');
      }
      if (onAuthorizationChange !== undefined) skipAuthorizationRefresh.current = true;
      onAuthorizationChange?.();
    }
  };

  const showMenuView = navigationLabels !== undefined;
  const availableViews: readonly PermissionView[] = showMenuView ? PERMISSION_VIEWS : ['grants'];
  const viewLabels: Readonly<Record<PermissionView, string>> = {
    grants: messages.permissionViewGrants,
    menu: messages.permissionViewMenu,
  };
  const selectView = (next: PermissionView): void => {
    if (!availableViews.includes(next)) return;
    setView(next);
  };
  const handleViewKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = availableViews.indexOf(view);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? availableViews.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + availableViews.length) % availableViews.length;
    const next = availableViews[target] ?? 'grants';
    selectView(next);
    viewTabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  };

  return (
    <section className="ea-role-tab-panel ea-role-permissions-panel" aria-label={messages.permissionTitle}>
      {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
      {!standard && role.status === 'disabled' ? <div className="ea-message is-warning">{messages.disabledRolePermissionHint}</div> : null}
      {showMenuView ? (
        <div className="ea-role-permission-viewbar">
          <div className="ea-role-permission-view-tabs" role="tablist" aria-label={messages.permissionViewLabel} ref={viewTabsRef} onKeyDown={handleViewKeys}>
            {availableViews.map((entry) => (
              <button
                key={entry}
                id={`${viewId}-${entry}-tab`}
                type="button"
                role="tab"
                aria-selected={(view === entry) || (!showMenuView && entry === 'grants')}
                aria-controls={`${viewId}-${entry}-panel`}
                tabIndex={view === entry ? 0 : -1}
                onClick={() => selectView(entry)}
              >
                {viewLabels[entry]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {showMenuView && view === 'menu' && navigationLabels !== undefined ? (
        <div id={`${viewId}-menu-panel`} role="tabpanel" aria-labelledby={`${viewId}-menu-tab`} className="ea-role-permission-view">
          <RoleMenuAccessPanel role={role} service={service} locale={locale} messages={messages} permissions={permissions} navigationLabels={navigationLabels} authorizationRevision={authorizationRevision} {...(onAuthorizationChange === undefined ? {} : { onAuthorizationChange: () => { skipAuthorizationRefresh.current = true; onAuthorizationChange(); } })} onNotice={onNotice} onError={onError} />
        </div>
      ) : (
        <div id={`${viewId}-grants-panel`} className="ea-role-permission-view" {...(showMenuView ? { role: 'tabpanel', 'aria-labelledby': `${viewId}-grants-tab` } : {})}>
          <div className="ea-permission-columns">
            <PermissionTable title={messages.assignedPermissions} keyword={assignedKeyword} onKeyword={updateAssignedKeyword} searchLabel={messages.searchAssigned} page={assignedPage} pageSize={assignedPageSize} total={assigned?.total ?? 0} loading={loading} failed={failed} loadErrorMessage={loadErrorMessage ?? undefined} messages={messages} locale={locale} queryDisabled={mutating} onRetry={() => void load()} onPage={updateAssignedPage} onPageSize={updateAssignedPageSize} emptyTitle={messages.noPermissions} emptyHint={messages.noPermissionsHint} permissions={assigned?.items ?? []} action={(permission) => <button type="button" aria-label={formatRoleMessage(messages.revokePermissionAction, { permission: permission.code })} disabled={readOnly || mutating || !permissions.canRevokePermission} onClick={() => void mutate('revoke', permission)}>{busy === `revoke:${permission.id}` ? messages.saving : messages.revoke}</button>} />
            <PermissionTable title={messages.permissionCatalog} keyword={catalogKeyword} onKeyword={updateCatalogKeyword} searchLabel={messages.searchCatalog} page={catalogPage} pageSize={catalogPageSize} total={catalog?.total ?? 0} loading={loading} failed={failed} loadErrorMessage={loadErrorMessage ?? undefined} messages={messages} locale={locale} queryDisabled={mutating} onRetry={() => void load()} onPage={updateCatalogPage} onPageSize={updateCatalogPageSize} emptyTitle={messages.noCatalog} permissions={catalog?.items ?? []} action={(permission, wildcardHintId) => {
              const wildcard = isWildcardPermission(permission);
              return <button type="button" aria-label={formatRoleMessage(messages.grantPermissionAction, { permission: permission.code })} aria-describedby={wildcard ? wildcardHintId : undefined} disabled={readOnly || wildcard || mutating || !permissions.canGrantPermission} title={wildcard ? messages.wildcardDenied : undefined} onClick={() => void mutate('grant', permission)}>{busy === `grant:${permission.id}` ? messages.saving : messages.grant}</button>;
            }} />
          </div>
        </div>
      )}
    </section>
  );
}

function PermissionTable({ title, keyword, onKeyword, searchLabel, page, pageSize, total, loading, failed, loadErrorMessage, messages, locale, queryDisabled, onRetry, onPage, onPageSize, emptyTitle, emptyHint, permissions, action }: {
  readonly title: string;
  readonly keyword: string;
  readonly onKeyword: (value: string) => void;
  readonly searchLabel: string;
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly loadErrorMessage?: string | undefined;
  readonly queryDisabled: boolean;
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (pageSize: number) => void;
  readonly emptyTitle: string;
  readonly emptyHint?: string;
  readonly permissions: readonly IamPermission[];
  readonly action: (permission: IamPermission, wildcardHintId: string) => ReactNode;
}) {
  const wildcardHintId = useId();
  const hasWildcard = permissions.some(isWildcardPermission);
  return (
    <section className="ea-permission-column" aria-label={title}>
      <header><h3>{title}</h3><span>{formatRoleNumber(locale, total)}</span></header>
      <label className="ea-search-field"><input value={keyword} disabled={queryDisabled} onChange={(event) => onKeyword(event.target.value)} placeholder={searchLabel} aria-label={searchLabel} />{keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} disabled={queryDisabled} onClick={() => onKeyword('')}>×</button> : null}</label>
      <div className="ea-table-scroll ea-permission-scroll">
        <table className="ea-table ea-permission-table">
          <thead><tr><th>{messages.permission}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={2}><TableState title={messages.loadingPermissions} loading /></td></tr>
              : failed ? <tr><td colSpan={2}><TableState alert title={messages.permissionsLoadFailed} {...(loadErrorMessage !== undefined ? { description: loadErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={queryDisabled} onClick={onRetry}>{messages.retry}</button>} /></td></tr>
                : permissions.length > 0 ? permissions.map((permission) => <tr key={permission.id}><td><div className="ea-permission-row"><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div><div className="ea-permission-row-meta"><span className="ea-permission-chip">{permission.resource}</span><span className="ea-permission-chip">{permission.action}</span></div></div></td><td className="ea-action-cell">{action(permission, wildcardHintId)}</td></tr>)
                  : <tr><td colSpan={2}><TableState title={emptyTitle} {...(emptyHint !== undefined ? { description: emptyHint } : {})} /></td></tr>}
          </tbody>
        </table>
      </div>
      {hasWildcard ? <p id={wildcardHintId} className="ea-sr-only">{messages.wildcardDenied}</p> : null}
      <Pagination page={page} pageSize={pageSize} total={total} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, total) })} loading={loading} interactionDisabled={queryDisabled} messages={messages} locale={locale} onPage={onPage} onPageSize={onPageSize} compact />
    </section>
  );
}
