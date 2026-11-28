import { useCallback, useEffect, useRef, useState } from 'react';
import { isStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamPermissionResource, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale } from '../i18n.ts';
import { formatRoleMessage, Pagination, TableState } from './RolePanelPrimitives.tsx';
import { isWildcardPermission, rolePermissionChanges } from './roleWorkspaceModel.ts';

const PAGE_SIZE = 8;

interface RoleResourcesPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly onNotice: (message: string) => void;
}

export function RoleResourcesPanel({ role, service, locale, onNotice }: RoleResourcesPanelProps) {
  const messages = rolesMessagesFor(locale);
  const standard = isStandardIamRole(role);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [resources, setResources] = useState<IamPageResult<IamPermissionResource> | null>(null);
  const [selectedResource, setSelectedResource] = useState('');
  const [permissionPage, setPermissionPage] = useState(1);
  const [catalog, setCatalog] = useState<IamPageResult<IamPermission> | null>(null);
  const [assignedIds, setAssignedIds] = useState<ReadonlySet<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [loadingResources, setLoadingResources] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [resourcesFailed, setResourcesFailed] = useState(false);
  const [permissionsFailed, setPermissionsFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const resourceRequestId = useRef(0);
  const permissionRequestId = useRef(0);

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
      setSelectedResource((resource) => result.items.some((item) => item.resource === resource) ? resource : result.items[0]?.resource ?? '');
      setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil(result.total / result.pageSize))));
    } catch {
      if (current === resourceRequestId.current) setResourcesFailed(true);
    } finally {
      if (current === resourceRequestId.current) setLoadingResources(false);
    }
  }, [debouncedKeyword, page, service]);

  const loadPermissions = useCallback(async (): Promise<void> => {
    if (selectedResource.length === 0) {
      setCatalog(null);
      setAssignedIds(new Set());
      setSelectedIds(new Set());
      setLoadingPermissions(false);
      return;
    }
    const current = ++permissionRequestId.current;
    setLoadingPermissions(true);
    setPermissionsFailed(false);
    try {
      const [nextCatalog, nextAssigned] = await Promise.all([
        service.listPermissions({ page: permissionPage, pageSize: PAGE_SIZE, resource: selectedResource }),
        service.listRolePermissions(role.id, { page: permissionPage, pageSize: PAGE_SIZE, resource: selectedResource }),
      ]);
      if (current !== permissionRequestId.current) return;
      const nextAssignedIds = new Set(nextAssigned.items.map((permission) => permission.id));
      setCatalog(nextCatalog);
      setAssignedIds(nextAssignedIds);
      setSelectedIds(nextAssignedIds);
    } catch {
      if (current === permissionRequestId.current) setPermissionsFailed(true);
    } finally {
      if (current === permissionRequestId.current) setLoadingPermissions(false);
    }
  }, [permissionPage, role.id, selectedResource, service]);

  useEffect(() => { void loadResources(); }, [loadResources, revision]);
  useEffect(() => { void loadPermissions(); }, [loadPermissions, revision]);

  const selectGroup = (resource: string): void => {
    setSelectedResource(resource);
    setPermissionPage(1);
    setSelectedIds(new Set());
    setError('');
    setConfirming(false);
  };

  const togglePermission = (permission: IamPermission): void => {
    const next = new Set(selectedIds);
    if (next.has(permission.id)) next.delete(permission.id);
    else if (!isWildcardPermission(permission)) next.add(permission.id);
    setSelectedIds(next);
    setConfirming(false);
  };

  const permissions = catalog?.items ?? [];
  const { additions, removals } = rolePermissionChanges(permissions, assignedIds, selectedIds);
  const changeCount = additions.length + removals.length;
  const resourcePageCount = Math.max(1, Math.ceil((resources?.total ?? 0) / (resources?.pageSize ?? PAGE_SIZE)));
  const permissionPageCount = Math.max(1, Math.ceil((catalog?.total ?? 0) / (catalog?.pageSize ?? PAGE_SIZE)));
  const busy = saving || loadingPermissions;

  const save = async (): Promise<void> => {
    if (selectedResource.length === 0 || changeCount === 0) return;
    setConfirming(false);
    setSaving(true);
    setError('');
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
      onNotice(messages.resourceSaved);
    } catch {
      setError(formatRoleMessage(messages.resourcePartialFailure, { completed, total: changeCount }));
    } finally {
      setSaving(false);
      setRevision((value) => value + 1);
    }
  };

  return (
    <section className="ea-role-tab-panel ea-role-resources-panel" aria-label={messages.resourcesTitle} aria-busy={busy || loadingResources}>
      <p className="ea-role-panel-hint">{messages.resourcesHint}</p>
      {error ? <div className="ea-message is-error" role="alert">{error}<button className="ea-text-button" type="button" onClick={() => setError('')}>{messages.close}</button></div> : null}
      <div className="ea-resource-columns">
        <section className="ea-resource-column" aria-label={messages.resourcesTitle}>
          <header><h3>{messages.resourcesTitle}</h3><span>{formatRoleMessage(messages.totalResources, { count: resources?.total ?? 0 })}</span></header>
          <label className="ea-search-field"><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchResources} aria-label={messages.searchResources} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}</label>
          <div className="ea-table-scroll ea-resource-scroll">
            <table className="ea-table ea-resource-table">
              <thead><tr><th>{messages.resource}</th><th>{messages.resourceActions}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loadingResources ? <tr><td colSpan={3}><TableState title={messages.loadingResources} loading /></td></tr>
                  : resourcesFailed ? <tr><td colSpan={3}><TableState title={messages.resourcesLoadFailed} action={<button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : (resources?.items.length ?? 0) > 0 ? resources?.items.map((resource) => <tr key={resource.resource} className={selectedResource === resource.resource ? 'is-selected' : ''}><td><code>{resource.resource}</code></td><td>{resource.permissionCount}</td><td className="ea-action-cell"><button type="button" aria-pressed={selectedResource === resource.resource} onClick={() => selectGroup(resource.resource)}>{messages.configure}</button></td></tr>)
                      : <tr><td colSpan={3}><TableState title={keyword ? messages.noResources : messages.noResourcesHint} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={Math.min(page, resourcePageCount)} pageSize={PAGE_SIZE} total={resources?.total ?? 0} totalLabel={formatRoleMessage(messages.totalResources, { count: resources?.total ?? 0 })} loading={loadingResources} messages={messages} onPage={setPage} compact />
        </section>

        <section className="ea-resource-column ea-resource-detail" aria-label={selectedResource || messages.resourcesTitle}>
          <header><div><h3>{selectedResource || messages.selectResource}</h3><p>{selectedResource ? formatRoleMessage(messages.resourcePermissionCount, { assigned: assignedIds.size, total: catalog?.total ?? 0 }) : messages.selectResourceHint}</p></div></header>
          {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
          {saving ? <div className="ea-message" role="status">{formatRoleMessage(messages.resourceSaving, { completed: progress.completed, total: progress.total })}</div> : null}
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
          <Pagination page={Math.min(permissionPage, permissionPageCount)} pageSize={PAGE_SIZE} total={catalog?.total ?? 0} totalLabel={formatRoleMessage(messages.totalPermissions, { count: catalog?.total ?? 0 })} loading={loadingPermissions} messages={messages} onPage={(nextPage) => { setPermissionPage(nextPage); setSelectedIds(new Set()); setConfirming(false); }} compact />
          <footer className="ea-resource-footer">
            <span>{changeCount > 0 ? formatRoleMessage(messages.resourcePendingChanges, { count: changeCount }) : messages.resourceNoChanges}</span>
            <div><button className="ea-button" type="button" disabled={busy || changeCount === 0} onClick={() => setSelectedIds(assignedIds)}>{messages.reset}</button><button className="ea-button is-primary" type="button" disabled={standard || busy || changeCount === 0} onClick={() => setConfirming(true)}>{messages.save}</button></div>
          </footer>
        </section>
      </div>
      {confirming ? <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setConfirming(false); }}><section className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ea-save-resource-title" onKeyDown={(event) => { if (event.key === 'Escape' && !saving) setConfirming(false); }}><h2 id="ea-save-resource-title">{messages.resourceConfirmTitle}</h2><p>{selectedResource}</p><p>{formatRoleMessage(messages.resourceConfirmHint, { grant: additions.length, revoke: removals.length })}</p><p>{messages.resourcesModelHint}</p><div className="ea-drawer-footer"><button className="ea-button" type="button" autoFocus disabled={saving} onClick={() => setConfirming(false)}>{messages.cancel}</button><button className="ea-button is-primary" type="button" disabled={saving} onClick={() => void save()}>{saving ? messages.saving : messages.confirmSave}</button></div></section></div> : null}
    </section>
  );
}
