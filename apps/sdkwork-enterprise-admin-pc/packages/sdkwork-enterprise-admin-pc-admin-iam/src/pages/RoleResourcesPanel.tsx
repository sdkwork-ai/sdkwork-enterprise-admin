import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { isPlatformStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamPermissionResource, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice } from '../i18n.ts';
import { rolesErrorMessage } from '../iamErrors.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState } from './RolePanelPrimitives.tsx';
import { formatRoleResourceName, isWildcardPermission, type RoleActionPermissions, type RolePanelError } from './roleWorkspaceModel.ts';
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
  readonly keyword: string;
  readonly catalog: IamPageResult<IamPermission>;
  readonly assignedIds: ReadonlySet<string>;
}

interface PermissionDraft {
  readonly permission: IamPermission;
  readonly selected: boolean;
}

export function RoleResourcesPanel({ role, service, locale, permissions, authorizationRevision = 0, onAuthorizationChange, onNotice, onError }: RoleResourcesPanelProps) {
  const messages = rolesMessagesFor(locale);
const standard = isPlatformStandardIamRole(role);
 const readOnly = role.organizationId === '0' || standard || role.status === 'disabled';
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [permissionKeyword, setPermissionKeyword] = useState('');
  const [debouncedPermissionKeyword, setDebouncedPermissionKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [resourcePageSize, setResourcePageSize] = useState(DEFAULT_PAGE_SIZE);
  const [permissionPageSize, setPermissionPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [resources, setResources] = useState<IamPageResult<IamPermissionResource> | null>(null);
  const [selection, setSelection] = useState<ResourceSelection>({ resource: '', page: 1 });
  const [permissionData, setPermissionData] = useState<ResourcePermissionState | null>(null);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, PermissionDraft>>(() => new Map());
  const [pendingSwitchResource, setPendingSwitchResource] = useState<string | null>(null);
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
  const resourceLoadDeferred = useRef(false);
  const observedAuthorizationRevision = useRef(authorizationRevision);
  const skipAuthorizationRefresh = useRef(false);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  const cancelSaveRef = useRef<HTMLButtonElement | null>(null);
  const cancelSwitchRef = useRef<HTMLButtonElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const draftsRef = useRef(drafts);
  const saveTitleId = useId();
  const saveDescriptionId = useId();
  const switchTitleId = useId();
  const switchDescriptionId = useId();
  const wildcardHintId = useId();
  activeRoleRef.current = role.id;
  draftsRef.current = drafts;
  const { resource: selectedResource, page: permissionPage } = selection;
  const permissionsReady = permissionData !== null
    && permissionData.roleId === role.id
    && permissionData.resource === selectedResource
    && permissionData.page === permissionPage
    && permissionData.keyword === debouncedPermissionKeyword
    && !loadingPermissions
    && !permissionsFailed;
  const catalog = permissionsReady ? permissionData.catalog : null;
  const assignedIds = permissionsReady ? permissionData.assignedIds : new Set<string>();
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
    if (savingRef.current || saving) return;
    const next = keyword.trim();
    if (next === debouncedKeyword) return;
    const timer = window.setTimeout(() => {
      if (savingRef.current) return;
      setDebouncedKeyword(next);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [debouncedKeyword, keyword, saving]);

  useEffect(() => {
    const next = permissionKeyword.trim();
    if (next === debouncedPermissionKeyword || savingRef.current) return;
    const timer = window.setTimeout(() => {
      if (savingRef.current) return;
      setDebouncedPermissionKeyword(next);
      setLoadingPermissions(true);
      setPermissionsFailed(false);
      setPermissionsError(null);
      setPermissionData(null);
      setConfirming(false);
      setSelection((current) => current.page === 1 ? current : { ...current, page: 1 });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [debouncedPermissionKeyword, permissionKeyword]);

  const loadResources = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) {
      resourceLoadDeferred.current = true;
      return false;
    }
    const current = ++resourceRequestId.current;
    setLoadingResources(true);
    setResourcesFailed(false);
    setResourcesError(null);
    try {
      const result = await service.listPermissionResources({ page, pageSize: resourcePageSize, keyword: debouncedKeyword });
      if (current !== resourceRequestId.current) return false;
      setResources(result);
      setSelection((current) => {
        const keepsCurrent = result.items.some((item) => item.resource === current.resource)
          || (draftsRef.current.size > 0 && current.resource.length > 0);
        const resource = keepsCurrent ? current.resource : result.items[0]?.resource ?? '';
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
      const queryKeyword = debouncedPermissionKeyword;
      const nextCatalog = await service.listPermissions({
        page: permissionPage,
        pageSize: permissionPageSize,
        resource: selectedResource,
        roleId: role.id,
        ...(queryKeyword.length > 0 ? { keyword: queryKeyword } : {}),
      });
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
        keyword: queryKeyword,
        catalog: nextCatalog,
        assignedIds: nextAssignedIds,
      });
      return true;
    } catch (reason: unknown) {
      if (current === permissionRequestId.current) {
        // After a save the actual grants are unknown rather than the panel
        // being broken; keep the last known rows and let the caller report
        // the refresh failure. A fresh navigation clears them instead.
        if (!afterSave) {
          setPermissionData(null);
          setPermissionsFailed(true);
          setPermissionsError(reason);
        }
      }
      return false;
    } finally {
      if (current === permissionRequestId.current) setLoadingPermissions(false);
    }
  }, [debouncedPermissionKeyword, permissionPage, permissionPageSize, role.id, selectedResource, service]);

  useEffect(() => {
    if (savingRef.current) {
      resourceLoadDeferred.current = true;
      return;
    }
    resourceLoadDeferred.current = false;
    void loadResources();
  }, [loadResources, revision]);
  useEffect(() => {
    if (saving || !resourceLoadDeferred.current) return;
    resourceLoadDeferred.current = false;
    void loadResources();
  }, [loadResources, saving]);
  useEffect(() => { void loadPermissions(); }, [loadPermissions, revision]);
  useEffect(() => {
    if (observedAuthorizationRevision.current === authorizationRevision) return;
    observedAuthorizationRevision.current = authorizationRevision;
    if (skipAuthorizationRefresh.current) {
      skipAuthorizationRefresh.current = false;
      return;
    }
    if (!savingRef.current) {
      // A grant committed elsewhere can invalidate queued drafts. The server
      // state is the authority, so refresh it and drop stale local changes.
      setDrafts(new Map());
      setPendingSwitchResource(null);
      setConfirming(false);
      void loadPermissions();
    }
  }, [authorizationRevision, loadPermissions]);

  const canSetPermission = (permission: IamPermission, targetSelected: boolean): boolean => {
    const originalSelected = permission.assigned === true;
    if (targetSelected === originalSelected) return true;
    if (targetSelected) return permissions.canGrantPermission && !isWildcardPermission(permission);
    return permissions.canRevokePermission;
  };
  const isPermissionSelected = (permission: IamPermission): boolean => drafts.get(permission.id)?.selected ?? permission.assigned === true;
  const applyResourceSelection = (resource: string): void => {
    setSelection({ resource, page: 1 });
    setPermissionKeyword('');
    setDebouncedPermissionKeyword('');
    setPermissionData(null);
    setPermissionsFailed(false);
    setConfirming(false);
    setLoadingPermissions(true);
  };
  const selectGroup = (resource: string): void => {
    if (savingRef.current || (resource === selectedResource && permissionPage === 1 && permissionKeyword.length === 0)) return;
    if (resource !== selectedResource && draftsRef.current.size > 0) {
      setPendingSwitchResource(resource);
      return;
    }
    applyResourceSelection(resource);
  };
  const confirmResourceSwitch = (): void => {
    if (pendingSwitchResource === null) return;
    const nextResource = pendingSwitchResource;
    setPendingSwitchResource(null);
    setDrafts(new Map());
    applyResourceSelection(nextResource);
  };

  const togglePermission = (permission: IamPermission): void => {
    if (!permissionsReady || savingRef.current || readOnly) return;
    setDrafts((current) => {
      const existing = current.get(permission.id);
      const originalSelected = permission.assigned === true;
      const nextSelected = !(existing?.selected ?? originalSelected);
      if (!canSetPermission(permission, nextSelected)) return current;
      const next = new Map(current);
      if (nextSelected === originalSelected) next.delete(permission.id);
      else next.set(permission.id, { permission, selected: nextSelected });
      return next;
    });
    setConfirming(false);
  };

  const catalogPermissions = catalog?.items ?? [];
  const assignedCount = catalogPermissions.filter((permission) => assignedIds.has(permission.id)).length;
  const selectedOnPageCount = catalogPermissions.filter(isPermissionSelected).length;
  const allPageSelected = catalogPermissions.length > 0 && selectedOnPageCount === catalogPermissions.length;
  const somePageSelected = selectedOnPageCount > 0 && !allPageSelected;
  const pageSelectionDisabled = readOnly || !permissionsReady || saving || refreshing || loadingPermissions
    || !catalogPermissions.some((permission) => canSetPermission(permission, !isPermissionSelected(permission)));
  const draftEntries = [...drafts.values()];
  const additions = draftEntries.filter((draft) => draft.selected && draft.permission.assigned !== true).map((draft) => draft.permission);
  const removals = draftEntries.filter((draft) => !draft.selected && draft.permission.assigned === true).map((draft) => draft.permission);
  const changeCount = additions.length + removals.length;
  const resourcePageCount = Math.max(1, Math.ceil((resources?.total ?? 0) / (resources?.pageSize ?? resourcePageSize)));
  const permissionPageCount = Math.max(1, Math.ceil((catalog?.total ?? 0) / (catalog?.pageSize ?? permissionPageSize)));
  const busy = saving || refreshing || loadingPermissions;
  const interactionDisabled = saving || refreshing;
  const hasWildcard = catalogPermissions.some(isWildcardPermission);
  const canSave = (additions.length === 0 || permissions.canGrantPermission)
    && (removals.length === 0 || permissions.canRevokePermission);

  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const togglePageSelection = (): void => {
    if (pageSelectionDisabled) return;
    const targetSelected = !allPageSelected;
    setDrafts((current) => {
      const next = new Map(current);
      for (const permission of catalogPermissions) {
        const originalSelected = permission.assigned === true;
        const existing = next.get(permission.id);
        const currentSelected = existing?.selected ?? originalSelected;
        if (currentSelected === targetSelected || !canSetPermission(permission, targetSelected)) continue;
        if (targetSelected === originalSelected) next.delete(permission.id);
        else next.set(permission.id, { permission, selected: targetSelected });
      }
      return next;
    });
    setConfirming(false);
  };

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
    setDrafts(new Map());
    setPendingSwitchResource(null);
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
    if (onAuthorizationChange !== undefined) skipAuthorizationRefresh.current = true;
    onAuthorizationChange?.();
  };

  return (
    <section className="ea-role-tab-panel ea-resources-panel" aria-label={messages.resourcesTitle} aria-busy={busy || loadingResources}>
      <p className="ea-role-panel-hint">{messages.resourcesHint}</p>
      {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
      {!standard && role.status === 'disabled' ? <div className="ea-message is-warning">{messages.disabledRolePermissionHint}</div> : null}
      <div className="ea-resource-columns">
        <section className="ea-resource-column" aria-label={messages.resourceGroupsTitle}>
          <header><h3>{messages.resourceGroupsTitle}</h3><span>{formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })}</span></header>
          <label className="ea-search-field"><input value={keyword} disabled={interactionDisabled} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchResources} aria-label={messages.searchResources} />{keyword ? <button type="button" aria-label={messages.resetFilters} disabled={interactionDisabled} onClick={() => setKeyword('')}>×</button> : null}</label>
          <div className="ea-table-scroll ea-resource-scroll">
            <table className="ea-table ea-resource-table">
              <thead><tr><th>{messages.resource}</th><th>{messages.resourceActions}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loadingResources ? <tr><td colSpan={3}><TableState title={messages.loadingResources} loading /></td></tr>
                  : resourcesFailed ? <tr><td colSpan={3}><TableState alert title={messages.resourcesLoadFailed} {...(resourcesErrorMessage !== null ? { description: resourcesErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : (resources?.items.length ?? 0) > 0 ? resources?.items.map((resource) => <tr key={resource.resource} className={selectedResource === resource.resource ? 'is-selected' : ''}><td><div className="ea-role-description ea-resource-description"><strong>{formatRoleResourceName(resource.resource)}</strong><small><code>{resource.resource}</code></small></div></td><td>{formatRoleNumber(locale, resource.permissionCount)}</td><td className="ea-action-cell"><button type="button" aria-label={formatRoleMessage(messages.configureResourceAction, { resource: resource.resource })} aria-pressed={selectedResource === resource.resource} disabled={saving || loadingResources} onClick={() => selectGroup(resource.resource)}>{messages.configure}</button></td></tr>)
                      : <tr><td colSpan={3}><TableState title={keyword ? messages.noResources : messages.noResourcesHint} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={Math.min(page, resourcePageCount)} pageSize={resourcePageSize} total={resources?.total ?? 0} totalLabel={formatRoleMessage(messages.totalResources, { count: formatRoleNumber(locale, resources?.total ?? 0) })} loading={loadingResources} interactionDisabled={interactionDisabled} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setResourcePageSize(size); setPage(1); }} compact />
        </section>

        <section className="ea-resource-column ea-resource-detail" aria-label={selectedResource || messages.resourcesTitle}>
          <header><div><h3>{selectedResource ? formatRoleResourceName(selectedResource) : messages.selectResource}</h3><p>{selectedResource ? <><code>{selectedResource}</code>{' · '}<span>{formatRoleMessage(messages.resourcePermissionCount, { assigned: formatRoleNumber(locale, assignedCount), total: formatRoleNumber(locale, catalog?.total ?? 0) })}</span></> : messages.selectResourceHint}</p></div>{permissionsReady ? <span className="ea-resource-selection-count">{formatRoleMessage(messages.selectedPermissionsCount, { count: formatRoleNumber(locale, selectedOnPageCount) })}</span> : null}</header>
          {saving || refreshing ? <div className="ea-message" role="status">{refreshing ? messages.resourceRefreshing : formatRoleMessage(messages.resourceSaving, { completed: formatRoleNumber(locale, progress.completed), total: formatRoleNumber(locale, progress.total) })}</div> : null}
          {selectedResource.length > 0 ? <label className="ea-search-field ea-resource-permission-search"><input value={permissionKeyword} disabled={interactionDisabled} onChange={(event) => setPermissionKeyword(event.target.value)} placeholder={messages.searchResourcePermissions} aria-label={messages.searchResourcePermissions} />{permissionKeyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} disabled={interactionDisabled} onClick={() => setPermissionKeyword('')}>×</button> : null}</label> : null}
          <div className="ea-table-scroll ea-resource-permission-scroll">
            {selectedResource.length === 0 ? <TableState title={messages.selectResource} description={messages.selectResourceHint} />
              : <table className="ea-table ea-resource-permission-table"><thead><tr><th className="ea-select-cell"><input ref={selectAllRef} type="checkbox" aria-label={messages.selectAllPermissions} checked={allPageSelected} disabled={pageSelectionDisabled} onChange={togglePageSelection} /></th><th>{messages.permission}</th><th>{messages.action}</th><th>{messages.status}</th></tr></thead><tbody>
                {loadingPermissions ? <tr><td colSpan={4}><TableState title={messages.loadingPermissions} loading /></td></tr>
                  : permissionsFailed ? <tr><td colSpan={4}><TableState alert title={messages.permissionsLoadFailed} {...(permissionsErrorMessage !== null ? { description: permissionsErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                    : catalogPermissions.length > 0 ? catalogPermissions.map((permission) => {
                      const granted = assignedIds.has(permission.id);
                      const wildcard = isWildcardPermission(permission);
                      const selected = isPermissionSelected(permission);
                      const pending = drafts.get(permission.id);
                      return <tr key={permission.id} className={pending !== undefined ? 'is-pending' : ''}><td className="ea-select-cell"><input type="checkbox" aria-label={`${messages.configure} ${permission.code}`} aria-describedby={wildcard && !granted ? wildcardHintId : undefined} checked={selected} disabled={readOnly || saving || refreshing || loadingPermissions || !permissionsReady || !canSetPermission(permission, !selected)} title={wildcard && !granted ? messages.wildcardDenied : undefined} onChange={() => togglePermission(permission)} /></td><td><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div></td><td>{permission.action}</td><td>{pending !== undefined ? <span className={`ea-permission-change-badge ${pending.selected ? 'is-grant' : 'is-revoke'}`}>{pending.selected ? messages.pendingGrantBadge : messages.pendingRevokeBadge}</span> : <span className={granted ? 'ea-permission-state is-granted' : 'ea-permission-state'}>{granted ? messages.granted : messages.notGranted}</span>}</td></tr>;
                    })
                      : <tr><td colSpan={4}><TableState title={debouncedPermissionKeyword.length > 0 ? messages.noMatchingPermissions : messages.noCatalog} /></td></tr>}
              </tbody></table>}
          </div>
          {hasWildcard ? <p id={wildcardHintId} className="ea-sr-only">{messages.wildcardDenied}</p> : null}
          <Pagination page={Math.min(permissionPage, permissionPageCount)} pageSize={permissionPageSize} total={catalog?.total ?? 0} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, catalog?.total ?? 0) })} loading={loadingPermissions} interactionDisabled={interactionDisabled} messages={messages} locale={locale} onPage={(nextPage) => { if (savingRef.current) return; setSelection((current) => ({ ...current, page: nextPage })); setPermissionData(null); setPermissionsFailed(false); setConfirming(false); }} onPageSize={(size) => { if (savingRef.current) return; setPermissionPageSize(size); setSelection((current) => ({ ...current, page: 1 })); setPermissionData(null); setPermissionsFailed(false); setConfirming(false); }} compact />
          <footer className="ea-resource-footer">
            <span className={changeCount > 0 ? 'ea-resource-draft-status is-dirty' : 'ea-resource-draft-status'}><i aria-hidden="true" />{changeCount > 0 ? formatRoleMessage(messages.resourcePendingChanges, { count: formatRoleNumber(locale, changeCount) }) : messages.resourceNoChanges}</span>
            <div><button className="ea-button" type="button" disabled={busy || changeCount === 0} onClick={() => { setDrafts(new Map()); setConfirming(false); }}>{messages.reset}</button><button className="ea-button is-primary" type="button" disabled={!canSave || readOnly || !permissionsReady || busy || changeCount === 0} onClick={() => setConfirming(true)}>{messages.save}</button></div>
          </footer>
        </section>
      </div>
      {confirming ? (
        <AccessibleDialog className="ea-confirm-dialog ea-resource-review-dialog" role="alertdialog" labelledBy={saveTitleId} describedBy={saveDescriptionId} busy={saving} initialFocusRef={cancelSaveRef} onClose={() => setConfirming(false)}>
          <h2 id={saveTitleId}>{messages.resourceConfirmTitle}</h2>
          <p id={saveDescriptionId}>{formatRoleResourceName(selectedResource)} <code>{selectedResource}</code> · {formatRoleMessage(messages.resourceConfirmHint, { grant: formatRoleNumber(locale, additions.length), revoke: formatRoleNumber(locale, removals.length) })}</p>
          <p>{messages.resourcesModelHint}</p>
          {additions.length > 0 ? (
            <section className="ea-resource-review-group" aria-label={messages.resourceReviewAdditions}>
              <h3>{messages.resourceReviewAdditions} <span>{formatRoleNumber(locale, additions.length)}</span></h3>
              <ul>{additions.slice(0, 6).map((permission) => <li key={permission.id}><span>{permission.name}</span><code>{permission.code}</code></li>)}</ul>
              {additions.length > 6 ? <p className="ea-resource-review-more">{formatRoleMessage(messages.resourceReviewMore, { count: formatRoleNumber(locale, additions.length - 6) })}</p> : null}
            </section>
          ) : null}
          {removals.length > 0 ? (
            <section className="ea-resource-review-group is-revoke" aria-label={messages.resourceReviewRemovals}>
              <h3>{messages.resourceReviewRemovals} <span>{formatRoleNumber(locale, removals.length)}</span></h3>
              <ul>{removals.slice(0, 6).map((permission) => <li key={permission.id}><span>{permission.name}</span><code>{permission.code}</code></li>)}</ul>
              {removals.length > 6 ? <p className="ea-resource-review-more">{formatRoleMessage(messages.resourceReviewMore, { count: formatRoleNumber(locale, removals.length - 6) })}</p> : null}
            </section>
          ) : null}
          <div className="ea-drawer-footer">
            <button ref={cancelSaveRef} className="ea-button" type="button" disabled={interactionDisabled} onClick={() => setConfirming(false)}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={interactionDisabled || !canSave} onClick={() => void save()}>{saving ? messages.saving : messages.confirmSave}</button>
          </div>
        </AccessibleDialog>
      ) : null}
      {pendingSwitchResource !== null ? (
        <AccessibleDialog role="alertdialog" labelledBy={switchTitleId} describedBy={switchDescriptionId} initialFocusRef={cancelSwitchRef} onClose={() => setPendingSwitchResource(null)}>
          <h2 id={switchTitleId}>{messages.draftSwitchTitle}</h2>
          <p id={switchDescriptionId}>{formatRoleMessage(messages.draftSwitchHint, { count: formatRoleNumber(locale, drafts.size) })}</p>
          <p>{formatRoleResourceName(selectedResource)} <code>{selectedResource}</code> → {formatRoleResourceName(pendingSwitchResource)} <code>{pendingSwitchResource}</code></p>
          <div className="ea-drawer-footer">
            <button ref={cancelSwitchRef} className="ea-button" type="button" onClick={() => setPendingSwitchResource(null)}>{messages.continueEditing}</button>
            <button className="ea-button is-danger" type="button" onClick={confirmResourceSwitch}>{messages.draftSwitchConfirm}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </section>
  );
}
