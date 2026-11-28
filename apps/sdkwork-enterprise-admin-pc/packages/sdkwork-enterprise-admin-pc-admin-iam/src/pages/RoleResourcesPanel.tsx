import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { isStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamPermissionResource, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice } from '../i18n.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState } from './RolePanelPrimitives.tsx';
import { isWildcardPermission, rolePermissionChanges } from './roleWorkspaceModel.ts';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';

const PAGE_SIZE = 8;
const ASSIGNED_PAGE_SIZE = 200;

interface RoleResourcesPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly onNotice: (notice: RoleNotice) => void;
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

interface ResourceSaveFailure {
  readonly completed: number;
  readonly total: number;
}

export function RoleResourcesPanel({ role, service, locale, onNotice }: RoleResourcesPanelProps) {
  const messages = rolesMessagesFor(locale);
  const standard = isStandardIamRole(role);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [resources, setResources] = useState<IamPageResult<IamPermissionResource> | null>(null);
  const [selection, setSelection] = useState<ResourceSelection>({ resource: '', page: 1 });
  const [permissionData, setPermissionData] = useState<ResourcePermissionState | null>(null);
  const [loadingResources, setLoadingResources] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [resourcesFailed, setResourcesFailed] = useState(false);
  const [permissionsFailed, setPermissionsFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<ResourceSaveFailure | null>(null);
  const [revision, setRevision] = useState(0);
  const resourceRequestId = useRef(0);
  const permissionRequestId = useRef(0);
  const cancelSaveRef = useRef<HTMLButtonElement | null>(null);
  const saveTitleId = useId();
  const saveDescriptionId = useId();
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
  const errorMessage = error === null ? null : formatRoleMessage(messages.resourcePartialFailure, { completed: formatRoleNumber(locale, error.completed), total: formatRoleNumber(locale, error.total) });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const loadResources = useCallback(async (): Promise<void> => {
    const current = ++resourceRequestId.current;
    setLoadingResources(true);
    setResourcesFailed(false);
    try {
      const result = await service.listPermissionResources({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword });
      if (current !== resourceRequestId.current) return;
      setResources(result);
      setSelection((current) => {
        const resource = result.items.some((item) => item.resource === current.resource)
          ? current.resource
          : result.items[0]?.resource ?? '';
        return resource === current.resource ? current : { resource, page: 1 };
      });
      setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil(result.total / result.pageSize))));
    } catch {
      if (current === resourceRequestId.current) setResourcesFailed(true);
    } finally {
      if (current === resourceRequestId.current) setLoadingResources(false);
    }
  }, [debouncedKeyword, page, service]);

  const loadPermissions = useCallback(async (): Promise<void> => {
    const current = ++permissionRequestId.current;
    setPermissionData(null);
    setPermissionsFailed(false);
    setConfirming(false);
    if (selectedResource.length === 0) {
      setLoadingPermissions(false);
      return;
    }
    setLoadingPermissions(true);
    try {
      const [nextCatalog, firstAssignedPage] = await Promise.all([
        service.listPermissions({ page: permissionPage, pageSize: PAGE_SIZE, resource: selectedResource }),
        service.listRolePermissions(role.id, { page: 1, pageSize: ASSIGNED_PAGE_SIZE, resource: selectedResource }),
      ]);
      if (current !== permissionRequestId.current) return;
      const nextAssignedIds = new Set(firstAssignedPage.items.map((permission) => permission.id));
      const assignedPageCount = Math.max(1, Math.ceil(firstAssignedPage.total / firstAssignedPage.pageSize));
      for (let assignedPage = 2; assignedPage <= assignedPageCount; assignedPage += 1) {
        const assigned = await service.listRolePermissions(role.id, { page: assignedPage, pageSize: ASSIGNED_PAGE_SIZE, resource: selectedResource });
        if (current !== permissionRequestId.current) return;
        for (const permission of assigned.items) nextAssignedIds.add(permission.id);
      }
      const lastPage = Math.max(1, Math.ceil(nextCatalog.total / nextCatalog.pageSize));
      if (permissionPage > lastPage) {
        setSelection((selection) => selection.resource === selectedResource && selection.page === permissionPage
          ? { ...selection, page: lastPage }
          : selection);
        return;
      }
      setPermissionData({
        roleId: role.id,
        resource: selectedResource,
        page: permissionPage,
        catalog: nextCatalog,
        assignedIds: nextAssignedIds,
        selectedIds: nextAssignedIds,
      });
    } catch {
      if (current === permissionRequestId.current) {
        setPermissionData(null);
        setPermissionsFailed(true);
      }
    } finally {
      if (current === permissionRequestId.current) setLoadingPermissions(false);
    }
  }, [permissionPage, role.id, selectedResource, service]);

  useEffect(() => { void loadResources(); }, [loadResources, revision]);
  useEffect(() => { void loadPermissions(); }, [loadPermissions, revision]);

  const selectGroup = (resource: string): void => {
    if (resource === selectedResource && permissionPage === 1) return;
    setSelection({ resource, page: 1 });
    setPermissionData(null);
    setPermissionsFailed(false);
    setError(null);
    setConfirming(false);
  };

  const togglePermission = (permission: IamPermission): void => {
    if (!permissionsReady || saving) return;
    setPermissionData((current) => {
      if (current === null) return null;
      const next = new Set(current.selectedIds);
      if (next.has(permission.id)) next.delete(permission.id);
      else if (!isWildcardPermission(permission)) next.add(permission.id);
      return { ...current, selectedIds: next };
    });
    setConfirming(false);
  };

  const permissions = catalog?.items ?? [];
  const assignedCount = permissions.filter((permission) => assignedIds.has(permission.id)).length;
  const { additions, removals } = rolePermissionChanges(permissions, assignedIds, selectedIds);
  const changeCount = additions.length + removals.length;
  const resourcePageCount = Math.max(1, Math.ceil((resources?.total ?? 0) / (resources?.pageSize ?? PAGE_SIZE)));
  const permissionPageCount = Math.max(1, Math.ceil((catalog?.total ?? 0) / (catalog?.pageSize ?? PAGE_SIZE)));
  const busy = saving || loadingPermissions;

  const save = async (): Promise<void> => {
    if (!permissionsReady || selectedResource.length === 0 || changeCount === 0) return;
    setSaving(true);
    setError(null);
    setProgress({ completed: 0, total: changeCount });
    let completed = 0;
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
      onNotice({ key: 'resourceSaved' });
    } catch {
      setError({ completed, total: changeCount });
    } finally {
      setSaving(false);
      setConfirming(false);
      setRevision((value) => value + 1);
    }
  };

  return (
    <section className="ea-role-tab-panel ea-role-resources-panel" aria-label={messages.resourcesTitle} aria-busy={busy || loadingResources}>
      <p className="ea-role-panel-hint">{messages.resourcesHint}</p>
      {errorMessage !== null ? <div className="ea-message is-error" role="alert">{errorMessage}<button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      <div className="ea-resource-columns">
        <section className="ea-resource-column" aria-label={messages.resourcesTitle}>
          <header><h3>{messages.resourcesTitle}</h3><span>{formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })}</span></header>
          <label className="ea-search-field"><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchResources} aria-label={messages.searchResources} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}</label>
          <div className="ea-table-scroll ea-resource-scroll">
            <table className="ea-table ea-resource-table">
              <thead><tr><th>{messages.resource}</th><th>{messages.resourceActions}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loadingResources ? <tr><td colSpan={3}><TableState title={messages.loadingResources} loading /></td></tr>
                  : resourcesFailed ? <tr><td colSpan={3}><TableState title={messages.resourcesLoadFailed} action={<button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : (resources?.items.length ?? 0) > 0 ? resources?.items.map((resource) => <tr key={resource.resource} className={selectedResource === resource.resource ? 'is-selected' : ''}><td><code>{resource.resource}</code></td><td>{formatRoleNumber(locale, resource.permissionCount)}</td><td className="ea-action-cell"><button type="button" aria-pressed={selectedResource === resource.resource} onClick={() => selectGroup(resource.resource)}>{messages.configure}</button></td></tr>)
                      : <tr><td colSpan={3}><TableState title={keyword ? messages.noResources : messages.noResourcesHint} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={Math.min(page, resourcePageCount)} pageSize={PAGE_SIZE} total={resources?.total ?? 0} totalLabel={formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })} loading={loadingResources} messages={messages} locale={locale} onPage={setPage} compact />
        </section>

        <section className="ea-resource-column ea-resource-detail" aria-label={selectedResource || messages.resourcesTitle}>
          <header><div><h3>{selectedResource || messages.selectResource}</h3><p>{selectedResource ? formatRoleMessage(messages.resourcePermissionCount, { assigned: formatRoleNumber(locale, assignedCount), total: formatRoleNumber(locale, catalog?.total ?? 0) }) : messages.selectResourceHint}</p></div></header>
          {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
          {saving ? <div className="ea-message" role="status">{formatRoleMessage(messages.resourceSaving, { completed: formatRoleNumber(locale, progress.completed), total: formatRoleNumber(locale, progress.total) })}</div> : null}
          <div className="ea-table-scroll ea-resource-permission-scroll">
            {selectedResource.length === 0 ? <TableState title={messages.selectResource} description={messages.selectResourceHint} />
              : <table className="ea-table ea-resource-permission-table"><thead><tr><th>{messages.select}</th><th>{messages.permission}</th><th>{messages.action}</th><th>{messages.status}</th></tr></thead><tbody>
                {loadingPermissions ? <tr><td colSpan={4}><TableState title={messages.loadingPermissions} loading /></td></tr>
                  : permissionsFailed ? <tr><td colSpan={4}><TableState title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : permissions.length > 0 ? permissions.map((permission) => {
                      const granted = assignedIds.has(permission.id);
                      const wildcard = isWildcardPermission(permission);
                      return <tr key={permission.id}><td><input type="checkbox" aria-label={`${messages.configure} ${permission.code}`} checked={selectedIds.has(permission.id)} disabled={standard || saving || (wildcard && !granted)} title={wildcard && !granted ? messages.wildcardDenied : undefined} onChange={() => togglePermission(permission)} /></td><td><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div></td><td>{permission.action}</td><td>{granted ? messages.granted : messages.notGranted}</td></tr>;
                    })
                      : <tr><td colSpan={4}><TableState title={messages.noPermissions} /></td></tr>}
              </tbody></table>}
          </div>
          <Pagination page={Math.min(permissionPage, permissionPageCount)} pageSize={PAGE_SIZE} total={catalog?.total ?? 0} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, catalog?.total ?? 0) })} loading={loadingPermissions} messages={messages} locale={locale} onPage={(nextPage) => { setSelection((current) => ({ ...current, page: nextPage })); setPermissionData(null); setPermissionsFailed(false); setConfirming(false); }} compact />
          <footer className="ea-resource-footer">
            <span>{changeCount > 0 ? formatRoleMessage(messages.resourcePendingChanges, { count: formatRoleNumber(locale, changeCount) }) : messages.resourceNoChanges}</span>
            <div><button className="ea-button" type="button" disabled={!permissionsReady || busy || changeCount === 0} onClick={() => setPermissionData((current) => current === null ? null : { ...current, selectedIds: current.assignedIds })}>{messages.reset}</button><button className="ea-button is-primary" type="button" disabled={standard || !permissionsReady || busy || changeCount === 0} onClick={() => setConfirming(true)}>{messages.save}</button></div>
          </footer>
        </section>
      </div>
      {confirming ? (
        <AccessibleDialog role="alertdialog" labelledBy={saveTitleId} describedBy={saveDescriptionId} busy={saving} initialFocusRef={cancelSaveRef} onClose={() => setConfirming(false)}>
          <h2 id={saveTitleId}>{messages.resourceConfirmTitle}</h2>
          <p id={saveDescriptionId}>{selectedResource} · {formatRoleMessage(messages.resourceConfirmHint, { grant: formatRoleNumber(locale, additions.length), revoke: formatRoleNumber(locale, removals.length) })}</p>
          <p>{messages.resourcesModelHint}</p>
          <div className="ea-drawer-footer">
            <button ref={cancelSaveRef} className="ea-button" type="button" disabled={saving} onClick={() => setConfirming(false)}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={saving} onClick={() => void save()}>{saving ? messages.saving : messages.confirmSave}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </section>
  );
}
