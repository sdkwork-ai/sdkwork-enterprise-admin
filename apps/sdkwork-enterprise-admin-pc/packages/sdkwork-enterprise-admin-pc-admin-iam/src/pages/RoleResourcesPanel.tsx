import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { isStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamPermissionResource, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice } from '../i18n.ts';
import { rolesErrorMessage } from '../iamErrors.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState } from './RolePanelPrimitives.tsx';
import { isWildcardPermission, rolePermissionChanges, type RoleActionPermissions, type RolePanelError } from './roleWorkspaceModel.ts';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';

const DEFAULT_PAGE_SIZE = 20;

interface RoleResourcesPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly permissions: RoleActionPermissions;
  readonly authorizationRevision?: number;
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

interface ResourceSelection {
  readonly resource: string;
  readonly page: number;
}

interface ResourcePermissionState extends ResourceSelection {
  readonly roleId: string;
  readonly catalog: IamPageResult<IamPermission>;
  readonly assignedIds: ReadonlySet<string>;
  readonly selectedIds: ReadonlySet<string>;
}

export function RoleResourcesPanel({ role, service, locale, permissions, authorizationRevision = 0, onAuthorizationChange, onNotice, onError }: RoleResourcesPanelProps) {
  const messages = rolesMessagesFor(locale);
  const standard = isStandardIamRole(role);
  const readOnly = standard || role.status === 'disabled';
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [resourcePageSize, setResourcePageSize] = useState(DEFAULT_PAGE_SIZE);
  const [permissionPageSize, setPermissionPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [resources, setResources] = useState<IamPageResult<IamPermissionResource> | null>(null);
  const [selection, setSelection] = useState<ResourceSelection>({ resource: '', page: 1 });
  const [permissionData, setPermissionData] = useState<ResourcePermissionState | null>(null);
  const [loadingResources, setLoadingResources] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [resourcesFailed, setResourcesFailed] = useState(false);
  const [permissionsFailed, setPermissionsFailed] = useState(false);
  const [resourcesError, setResourcesError] = useState<unknown>(null);
  const [permissionsError, setPermissionsError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [confirming, setConfirming] = useState(false);
  const [revision, setRevision] = useState(0);
  const resourceRequestId = useRef(0);
  const permissionRequestId = useRef(0);
  const savingRef = useRef(false);
  const observedAuthorizationRevision = useRef(authorizationRevision);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  const cancelSaveRef = useRef<HTMLButtonElement | null>(null);
  const saveTitleId = useId();
  const saveDescriptionId = useId();
  const wildcardHintId = useId();
  activeRoleRef.current = role.id;
  const { resource: selectedResource, page: permissionPage } = selection;
  const permissionsReady = permissionData !== null
    && permissionData.roleId === role.id
    && permissionData.resource === selectedResource
    && permissionData.page === permissionPage
    && !loadingPermissions
    && !permissionsFailed;
  const catalog = permissionsReady ? permissionData.catalog : null;
  const assignedIds = permissionsReady ? permissionData.assignedIds : new Set<string>();
  const selectedIds = permissionsReady ? permissionData.selectedIds : new Set<string>();
  const resourcesErrorMessage = resourcesError === null ? null : rolesErrorMessage(resourcesError, messages, 'permissions');
  const permissionsErrorMessage = permissionsError === null ? null : rolesErrorMessage(permissionsError, messages, 'permissions');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      resourceRequestId.current += 1;
      permissionRequestId.current += 1;
    };
  }, []);

  useEffect(() => {
    if (savingRef.current) return;
    const timer = window.setTimeout(() => {
      if (savingRef.current) return;
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword, saving]);

  const loadResources = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) return false;
    const current = ++resourceRequestId.current;
    setLoadingResources(true);
    setResourcesFailed(false);
    setResourcesError(null);
    try {
      const result = await service.listPermissionResources({ page, pageSize: resourcePageSize, keyword: debouncedKeyword });
      if (current !== resourceRequestId.current) return false;
      setResources(result);
      setSelection((current) => {
        const resource = result.items.some((item) => item.resource === current.resource)
          ? current.resource
          : result.items[0]?.resource ?? '';
        return resource === current.resource ? current : { resource, page: 1 };
      });
      setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil(result.total / result.pageSize))));
      return true;
    } catch (reason: unknown) {
      if (current === resourceRequestId.current) {
        setResourcesFailed(true);
        setResourcesError(reason);
      }
      return false;
    } finally {
      if (current === resourceRequestId.current) setLoadingResources(false);
    }
  }, [debouncedKeyword, page, resourcePageSize, service]);

  const loadPermissions = useCallback(async (afterSave = false): Promise<boolean> => {
    if (savingRef.current && !afterSave) return false;
    const current = ++permissionRequestId.current;
    // A post-save reload keeps the last known rows on screen while it runs;
    // only a fresh navigation clears them.
    if (!afterSave) setPermissionData(null);
    setPermissionsFailed(false);
    setPermissionsError(null);
    setConfirming(false);
    if (selectedResource.length === 0) {
      setLoadingPermissions(false);
      return true;
    }
    setLoadingPermissions(true);
    try {
      const nextCatalog = await service.listPermissions({ page: permissionPage, pageSize: permissionPageSize, resource: selectedResource, roleId: role.id });
      if (current !== permissionRequestId.current) return false;
      const lastPage = Math.max(1, Math.ceil(nextCatalog.total / nextCatalog.pageSize));
      if (permissionPage > lastPage) {
        setSelection((current) => current.resource === selectedResource && current.page === permissionPage
          ? { ...current, page: lastPage }
          : current);
        return true;
      }
      const nextAssignedIds = new Set(nextCatalog.items.filter((permission) => permission.assigned === true).map((permission) => permission.id));
      setPermissionData({
        roleId: role.id,
        resource: selectedResource,
        page: permissionPage,
        catalog: nextCatalog,
        assignedIds: nextAssignedIds,
        selectedIds: nextAssignedIds,
      });
      return true;
    } catch (reason: unknown) {
      if (current === permissionRequestId.current) {
        if (afterSave) {
          // The save already landed server-side, so an honest failure here is
          // "actual grants unknown", not "panel broken": keep the last known
          // rows, discard the pending selection back to the assigned set
          // (Save stays disabled with no pending changes), and let the caller
          // report the refresh failure through onError.
          setPermissionData((currentData) => currentData === null ? null : { ...currentData, selectedIds: currentData.assignedIds });
        } else {
          setPermissionData(null);
          setPermissionsFailed(true);
          setPermissionsError(reason);
        }
      }
      return false;
    } finally {
      if (current === permissionRequestId.current) setLoadingPermissions(false);
    }
  }, [permissionPage, permissionPageSize, role.id, selectedResource, service]);

  useEffect(() => { void loadResources(); }, [loadResources, revision]);
  useEffect(() => { void loadPermissions(); }, [loadPermissions, revision]);
  useEffect(() => {
    if (observedAuthorizationRevision.current === authorizationRevision) return;
    observedAuthorizationRevision.current = authorizationRevision;
    if (!savingRef.current) void loadPermissions();
  }, [authorizationRevision, loadPermissions]);

  const selectGroup = (resource: string): void => {
    if (savingRef.current || (resource === selectedResource && permissionPage === 1)) return;
    setSelection({ resource, page: 1 });
    setPermissionData(null);
    setPermissionsFailed(false);
    setConfirming(false);
  };

  const togglePermission = (permission: IamPermission): void => {
    const granted = assignedIds.has(permission.id);
    if (!permissionsReady || savingRef.current || readOnly || (granted ? !permissions.canRevokePermission : !permissions.canGrantPermission)) return;
    setPermissionData((current) => {
      if (current === null) return null;
      const next = new Set(current.selectedIds);
      if (next.has(permission.id)) next.delete(permission.id);
      else if (!isWildcardPermission(permission)) next.add(permission.id);
      return { ...current, selectedIds: next };
    });
    setConfirming(false);
  };

  const catalogPermissions = catalog?.items ?? [];
  const assignedCount = catalogPermissions.filter((permission) => assignedIds.has(permission.id)).length;
  const { additions, removals } = rolePermissionChanges(catalogPermissions, assignedIds, selectedIds);
  const changeCount = additions.length + removals.length;
  const resourcePageCount = Math.max(1, Math.ceil((resources?.total ?? 0) / (resources?.pageSize ?? resourcePageSize)));
  const permissionPageCount = Math.max(1, Math.ceil((catalog?.total ?? 0) / (catalog?.pageSize ?? permissionPageSize)));
  const busy = saving || refreshing || loadingPermissions;
  const interactionDisabled = saving || refreshing;
  const hasWildcard = catalogPermissions.some(isWildcardPermission);
  const canSave = (additions.length === 0 || permissions.canGrantPermission)
    && (removals.length === 0 || permissions.canRevokePermission);

  const save = async (): Promise<void> => {
    if (!permissionsReady || savingRef.current || refreshing || readOnly || !canSave || selectedResource.length === 0 || changeCount === 0) return;
    const saveRoleId = role.id;
    savingRef.current = true;
    resourceRequestId.current += 1;
    permissionRequestId.current += 1;
    setSaving(true);
    setProgress({ completed: 0, total: changeCount });
    let completed = 0;
    let mutationFailed = false;
    try {
      for (const permission of additions) {
        await service.grantRolePermission(role.id, permission.id);
        completed += 1;
        setProgress({ completed, total: changeCount });
      }
      for (const permission of removals) {
        await service.revokeRolePermission(role.id, permission.id);
        completed += 1;
        setProgress({ completed, total: changeCount });
      }
    } catch {
      mutationFailed = true;
    }
    if (!mountedRef.current || activeRoleRef.current !== saveRoleId) {
      onAuthorizationChange?.();
      return;
    }
    setConfirming(false);
    setRefreshing(true);
    const refreshed = await loadPermissions(true);
    if (!mountedRef.current || activeRoleRef.current !== saveRoleId) {
      onAuthorizationChange?.();
      return;
    }
    setRefreshing(false);
    savingRef.current = false;
    setSaving(false);
    if (!refreshed) {
      onError({ kind: 'message', notice: { key: 'resourceRefreshFailure', values: { completed, total: changeCount } } });
    } else if (mutationFailed) {
      onError({ kind: 'message', notice: { key: completed > 0 ? 'resourcePartialFailure' : 'resourceSaveFailure', values: { completed, total: changeCount } } });
    } else {
      onNotice({ key: 'resourceSaved' });
    }
    onAuthorizationChange?.();
  };

  return (
    <section className="ea-role-tab-panel ea-resources-panel" aria-label={messages.resourcesTitle} aria-busy={busy || loadingResources}>
      <p className="ea-role-panel-hint">{messages.resourcesHint}</p>
      {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
      {!standard && role.status === 'disabled' ? <div className="ea-message is-warning">{messages.disabledRolePermissionHint}</div> : null}
      <div className="ea-resource-columns">
        <section className="ea-resource-column" aria-label={messages.resourcesTitle}>
          <header><h3>{messages.resourcesTitle}</h3><span>{formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })}</span></header>
          <label className="ea-search-field"><input value={keyword} disabled={interactionDisabled} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchResources} aria-label={messages.searchResources} />{keyword ? <button type="button" aria-label={messages.resetFilters} disabled={interactionDisabled} onClick={() => setKeyword('')}>×</button> : null}</label>
          <div className="ea-table-scroll ea-resource-scroll">
            <table className="ea-table ea-resource-table">
              <thead><tr><th>{messages.resource}</th><th>{messages.resourceActions}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loadingResources ? <tr><td colSpan={3}><TableState title={messages.loadingResources} loading /></td></tr>
                  : resourcesFailed ? <tr><td colSpan={3}><TableState alert title={messages.resourcesLoadFailed} {...(resourcesErrorMessage !== null ? { description: resourcesErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : (resources?.items.length ?? 0) > 0 ? resources?.items.map((resource) => <tr key={resource.resource} className={selectedResource === resource.resource ? 'is-selected' : ''}><td><code>{resource.resource}</code></td><td>{formatRoleNumber(locale, resource.permissionCount)}</td><td className="ea-action-cell"><button type="button" aria-label={formatRoleMessage(messages.configureResourceAction, { resource: resource.resource })} aria-pressed={selectedResource === resource.resource} disabled={saving || loadingResources} onClick={() => selectGroup(resource.resource)}>{messages.configure}</button></td></tr>)
                      : <tr><td colSpan={3}><TableState title={keyword ? messages.noResources : messages.noResourcesHint} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={Math.min(page, resourcePageCount)} pageSize={resourcePageSize} total={resources?.total ?? 0} totalLabel={formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })} loading={loadingResources} interactionDisabled={interactionDisabled} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setResourcePageSize(size); setPage(1); }} compact />
        </section>

        <section className="ea-resource-column ea-resource-detail" aria-label={selectedResource || messages.resourcesTitle}>
          <header><div><h3>{selectedResource || messages.selectResource}</h3><p>{selectedResource ? formatRoleMessage(messages.resourcePermissionCount, { assigned: formatRoleNumber(locale, assignedCount), total: formatRoleNumber(locale, catalog?.total ?? 0) }) : messages.selectResourceHint}</p></div></header>
          {saving || refreshing ? <div className="ea-message" role="status">{refreshing ? messages.resourceRefreshing : formatRoleMessage(messages.resourceSaving, { completed: formatRoleNumber(locale, progress.completed), total: formatRoleNumber(locale, progress.total) })}</div> : null}
          <div className="ea-table-scroll ea-resource-permission-scroll">
            {selectedResource.length === 0 ? <TableState title={messages.selectResource} description={messages.selectResourceHint} />
              : <table className="ea-table ea-resource-permission-table"><thead><tr><th>{messages.select}</th><th>{messages.permission}</th><th>{messages.action}</th><th>{messages.status}</th></tr></thead><tbody>
                {loadingPermissions ? <tr><td colSpan={4}><TableState title={messages.loadingPermissions} loading /></td></tr>
                  : permissionsFailed ? <tr><td colSpan={4}><TableState alert title={messages.permissionsLoadFailed} {...(permissionsErrorMessage !== null ? { description: permissionsErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : catalogPermissions.length > 0 ? catalogPermissions.map((permission) => {
                      const granted = assignedIds.has(permission.id);
                      const wildcard = isWildcardPermission(permission);
                      return <tr key={permission.id}><td><input type="checkbox" aria-label={`${messages.configure} ${permission.code}`} aria-describedby={wildcard && !granted ? wildcardHintId : undefined} checked={selectedIds.has(permission.id)} disabled={readOnly || saving || (granted ? !permissions.canRevokePermission : wildcard || !permissions.canGrantPermission)} title={wildcard && !granted ? messages.wildcardDenied : undefined} onChange={() => togglePermission(permission)} /></td><td><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div></td><td>{permission.action}</td><td>{granted ? messages.granted : messages.notGranted}</td></tr>;
                    })
                      : <tr><td colSpan={4}><TableState title={messages.noPermissions} /></td></tr>}
              </tbody></table>}
          </div>
          {hasWildcard ? <p id={wildcardHintId} className="ea-sr-only">{messages.wildcardDenied}</p> : null}
          <Pagination page={Math.min(permissionPage, permissionPageCount)} pageSize={permissionPageSize} total={catalog?.total ?? 0} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, catalog?.total ?? 0) })} loading={loadingPermissions} interactionDisabled={interactionDisabled} messages={messages} locale={locale} onPage={(nextPage) => { if (savingRef.current) return; setSelection((current) => ({ ...current, page: nextPage })); setPermissionData(null); setPermissionsFailed(false); setConfirming(false); }} onPageSize={(size) => { if (savingRef.current) return; setPermissionPageSize(size); setSelection((current) => ({ ...current, page: 1 })); setPermissionData(null); setPermissionsFailed(false); setConfirming(false); }} compact />
          <footer className="ea-resource-footer">
            <span>{changeCount > 0 ? formatRoleMessage(messages.resourcePendingChanges, { count: formatRoleNumber(locale, changeCount) }) : messages.resourceNoChanges}</span>
            <div><button className="ea-button" type="button" disabled={!permissionsReady || busy || changeCount === 0} onClick={() => setPermissionData((current) => current === null ? null : { ...current, selectedIds: current.assignedIds })}>{messages.reset}</button><button className="ea-button is-primary" type="button" disabled={!canSave || readOnly || !permissionsReady || busy || changeCount === 0} onClick={() => setConfirming(true)}>{messages.save}</button></div>
          </footer>
        </section>
      </div>
      {confirming ? (
        <AccessibleDialog role="alertdialog" labelledBy={saveTitleId} describedBy={saveDescriptionId} busy={saving} initialFocusRef={cancelSaveRef} onClose={() => setConfirming(false)}>
          <h2 id={saveTitleId}>{messages.resourceConfirmTitle}</h2>
          <p id={saveDescriptionId}>{selectedResource} · {formatRoleMessage(messages.resourceConfirmHint, { grant: formatRoleNumber(locale, additions.length), revoke: formatRoleNumber(locale, removals.length) })}</p>
          <p>{messages.resourcesModelHint}</p>
          <div className="ea-drawer-footer">
            <button ref={cancelSaveRef} className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setConfirming(false)}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={interactionDisabled || !canSave} onClick={() => void save()}>{saving ? messages.saving : messages.confirmSave}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </section>
  );
}
