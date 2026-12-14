import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState, toErrorMessage } from './RolePanelPrimitives.tsx';
import { CONSOLE_MENU_HIDDEN_PAGE_IDS, consoleNavigation, type ConsoleMenuVisibilityPolicy } from '@sdkwork/enterprise-admin-pc-core';
import { isWildcardPermission, roleMenuEntriesToPolicy, roleMenuPolicyToEntries, summarizeRoleMenuAccess, type RoleActionPermissions, type RoleNavigationLabels, type RolePanelError } from './roleWorkspaceModel.ts';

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

type MenuPreviewState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly codes: readonly string[] }
  | { readonly kind: 'error' };

type MenuPolicyState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly policy: ConsoleMenuVisibilityPolicy }
  | { readonly kind: 'error' };

function canonicalMenuPolicy(policy: ConsoleMenuVisibilityPolicy): string {
  const sorted = (values: Readonly<Record<string, string | undefined>> | undefined): Record<string, string> =>
    Object.fromEntries(
      Object.entries(values ?? {})
        .filter((entry): entry is [string, string] => entry[1] !== undefined)
        .sort(([a], [b]) => a.localeCompare(b)),
    );
  return JSON.stringify({
    defaultVisibility: policy.defaultVisibility,
    groups: sorted(policy.groups),
    pages: sorted(policy.pages),
  });
}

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
  const standard = isStandardIamRole(role);
  const readOnly = standard || role.status === 'disabled';
  const [assignedKeyword, setAssignedKeyword] = useState('');
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [debouncedAssigned, setDebouncedAssigned] = useState('');
  const [debouncedCatalog, setDebouncedCatalog] = useState('');
  const [assignedPage, setAssignedPage] = useState(1);
  const [catalogPage, setCatalogPage] = useState(1);
  const [assignedPageSize, setAssignedPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [catalogPageSize, setCatalogPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [menuPreview, setMenuPreview] = useState<MenuPreviewState>({ kind: 'loading' });
  const previewRequestId = useRef(0);
  const [menuPolicyState, setMenuPolicyState] = useState<MenuPolicyState>({ kind: 'loading' });
  const [menuPolicyDraft, setMenuPolicyDraft] = useState<ConsoleMenuVisibilityPolicy>({ defaultVisibility: 'locked' });
  const [savingMenuPolicy, setSavingMenuPolicy] = useState(false);
  const menuPolicyRequestId = useRef(0);
  const [assigned, setAssigned] = useState<IamPageResult<IamPermission> | null>(null);
  const [catalog, setCatalog] = useState<IamPageResult<IamPermission> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [busy, setBusy] = useState('');
  const requestId = useRef(0);
  const mutationRef = useRef(false);
  const observedAuthorizationRevision = useRef(authorizationRevision);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  const queryRef = useRef<PermissionQuery>({ assignedKeyword: '', catalogKeyword: '', assignedPage: 1, catalogPage: 1, assignedPageSize: DEFAULT_PAGE_SIZE, catalogPageSize: DEFAULT_PAGE_SIZE });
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
    const timer = window.setTimeout(() => {
      if (mutationRef.current) return;
      setDebouncedAssigned(assignedKeyword.trim());
      setAssignedPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [assignedKeyword]);
  useEffect(() => {
    if (mutationRef.current) return;
    const timer = window.setTimeout(() => {
      if (mutationRef.current) return;
      setDebouncedCatalog(catalogKeyword.trim());
      setCatalogPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [catalogKeyword]);

  const loadMenuPreview = useCallback(async (): Promise<void> => {
    // The preview is a console-shell feature: it only loads when the host
    // provides localized navigation labels to render page names with.
    if (navigationLabels === undefined) return;
    const currentRequest = ++previewRequestId.current;
    const roleId = role.id;
    setMenuPreview((current) => current.kind === 'ready' ? current : { kind: 'loading' });
    try {
      const codes: string[] = [];
      let page = 1;
      for (;;) {
        const result = await service.listRolePermissions(roleId, { page, pageSize: 100 });
        codes.push(...result.items.map((item) => item.code));
        if (result.items.length === 0 || codes.length >= result.total || page >= 50) break;
        page += 1;
      }
      if (currentRequest !== previewRequestId.current || !mountedRef.current) return;
      setMenuPreview({ kind: 'ready', codes });
    } catch {
      if (currentRequest !== previewRequestId.current || !mountedRef.current) return;
      setMenuPreview({ kind: 'error' });
    }
  }, [navigationLabels, role.id, service]);

  const loadMenuPolicy = useCallback(async (): Promise<void> => {
    if (navigationLabels === undefined) return;
    const currentRequest = ++menuPolicyRequestId.current;
    setMenuPolicyState((current) => current.kind === 'ready' ? current : { kind: 'loading' });
    try {
      const policy = roleMenuEntriesToPolicy((await service.retrieveRoleMenuPolicy(role.id)).entries);
      if (currentRequest !== menuPolicyRequestId.current || !mountedRef.current) return;
      setMenuPolicyState({ kind: 'ready', policy });
      setMenuPolicyDraft(policy);
    } catch {
      if (currentRequest !== menuPolicyRequestId.current || !mountedRef.current) return;
      setMenuPolicyState({ kind: 'error' });
    }
  }, [navigationLabels, role.id, service]);

  useEffect(() => {
    if (navigationLabels !== undefined && permissions.canReadMenuPolicy) void loadMenuPolicy();
  }, [loadMenuPolicy, navigationLabels, permissions.canReadMenuPolicy]);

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
      void loadMenuPreview();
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
  }, [loadMenuPreview, role.id, service]);

  useEffect(() => {
    if (!mutationRef.current) void load();
  }, [load, assignedPage, catalogPage, assignedPageSize, catalogPageSize, debouncedAssigned, debouncedCatalog]);
  useEffect(() => {
    if (observedAuthorizationRevision.current === authorizationRevision) return;
    observedAuthorizationRevision.current = authorizationRevision;
    if (!mutationRef.current) void load();
  }, [authorizationRevision, load]);

  const updateAssignedKeyword = (value: string): void => {
    queryRef.current = { ...queryRef.current, assignedKeyword: value.trim(), assignedPage: 1 };
    setAssignedKeyword(value);
    setAssignedPage(1);
  };
  const updateCatalogKeyword = (value: string): void => {
    queryRef.current = { ...queryRef.current, catalogKeyword: value.trim(), catalogPage: 1 };
    setCatalogKeyword(value);
    setCatalogPage(1);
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
      onAuthorizationChange?.();
    }
  };

  const savedMenuPolicy = menuPolicyState.kind === 'ready' ? menuPolicyState.policy : undefined;
  const menuSummary = menuPreview.kind === 'ready' ? summarizeRoleMenuAccess(menuPreview.codes, savedMenuPolicy) : null;
  const menuPolicyDirty = savedMenuPolicy !== undefined && canonicalMenuPolicy(menuPolicyDraft) !== canonicalMenuPolicy(savedMenuPolicy);

  const saveMenuPolicy = async (): Promise<void> => {
    if (readOnly || savingMenuPolicy || !permissions.canWriteMenuPolicy) return;
    setSavingMenuPolicy(true);
    try {
      const saved = await service.replaceRoleMenuPolicy(role.id, roleMenuPolicyToEntries(menuPolicyDraft));
      const policy = roleMenuEntriesToPolicy(saved.entries);
      setMenuPolicyState({ kind: 'ready', policy });
      setMenuPolicyDraft(policy);
      onNotice({ key: 'menuPolicySaved' });
      onAuthorizationChange?.();
    } catch (reason) {
      onError({ kind: 'service', reason, context: 'permissions' });
    } finally {
      setSavingMenuPolicy(false);
    }
  };

  return (
    <section className="ea-role-tab-panel ea-role-permissions-panel" aria-label={messages.permissionTitle}>
      {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
      {!standard && role.status === 'disabled' ? <div className="ea-message is-warning">{messages.disabledRolePermissionHint}</div> : null}
      <div className="ea-permission-columns">
        <PermissionTable title={messages.assignedPermissions} keyword={assignedKeyword} onKeyword={updateAssignedKeyword} searchLabel={messages.searchAssigned} page={assignedPage} pageSize={assignedPageSize} total={assigned?.total ?? 0} loading={loading} failed={failed} loadErrorMessage={loadErrorMessage ?? undefined} messages={messages} locale={locale} queryDisabled={mutating} onRetry={() => void load()} onPage={updateAssignedPage} onPageSize={updateAssignedPageSize} emptyTitle={messages.noPermissions} emptyHint={messages.noPermissionsHint} permissions={assigned?.items ?? []} action={(permission) => <button type="button" aria-label={formatRoleMessage(messages.revokePermissionAction, { permission: permission.code })} disabled={readOnly || mutating || !permissions.canRevokePermission} onClick={() => void mutate('revoke', permission)}>{busy === `revoke:${permission.id}` ? messages.saving : messages.revoke}</button>} />
        <PermissionTable title={messages.permissionCatalog} keyword={catalogKeyword} onKeyword={updateCatalogKeyword} searchLabel={messages.searchCatalog} page={catalogPage} pageSize={catalogPageSize} total={catalog?.total ?? 0} loading={loading} failed={failed} loadErrorMessage={loadErrorMessage ?? undefined} messages={messages} locale={locale} queryDisabled={mutating} onRetry={() => void load()} onPage={updateCatalogPage} onPageSize={updateCatalogPageSize} emptyTitle={messages.noCatalog} permissions={catalog?.items ?? []} action={(permission, wildcardHintId) => {
          const wildcard = isWildcardPermission(permission);
          return <button type="button" aria-label={formatRoleMessage(messages.grantPermissionAction, { permission: permission.code })} aria-describedby={wildcard ? wildcardHintId : undefined} disabled={readOnly || wildcard || mutating || !permissions.canGrantPermission} title={wildcard ? messages.wildcardDenied : undefined} onClick={() => void mutate('grant', permission)}>{busy === `grant:${permission.id}` ? messages.saving : messages.grant}</button>;
        }} />
      </div>
      {navigationLabels === undefined ? null : (
      <>
      <section className="ea-role-menu-preview" aria-label={messages.menuPreviewTitle}>
        <h3>{messages.menuPreviewTitle}</h3>
        <p>{messages.menuPreviewHint}</p>
        {menuPreview.kind === 'loading' ? <p role="status">{messages.menuPreviewLoading}</p>
          : menuPreview.kind === 'error' ? <p role="alert">{messages.menuPreviewFailed} <button type="button" className="ea-button" onClick={() => void loadMenuPreview()}>{messages.retry}</button></p>
            : menuSummary !== null ? (
              <>
                <p><strong>{formatRoleMessage(messages.menuPreviewSummary, { allowed: formatRoleNumber(locale, menuSummary.allowed), locked: formatRoleNumber(locale, menuSummary.locked) })}</strong></p>
                <dl className="ea-detail-list ea-role-menu-preview-groups">
                  {menuSummary.groups.map((group) => (
                    <div key={group.groupId}>
                      <dt>{navigationLabels?.groups?.[group.groupId] ?? group.groupId} ({formatRoleNumber(locale, group.allowedPageIds.length)}/{formatRoleNumber(locale, group.total)})</dt>
                      <dd>{group.allowedPageIds.map((pageId) => navigationLabels?.pages?.[pageId] ?? pageId).join(', ') || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
      </section>
      <section className="ea-role-menu-policy" aria-label={messages.menuPolicyTitle}>
        <h3>{messages.menuPolicyTitle}</h3>
        <p>{messages.menuPolicyHint}</p>
        {menuPolicyState.kind === 'loading' ? <p role="status">{messages.menuPreviewLoading}</p>
          : menuPolicyState.kind === 'error' ? <p role="alert">{messages.menuPolicyLoadFailed} <button type="button" className="ea-button" onClick={() => void loadMenuPolicy()}>{messages.retry}</button></p>
            : (
              <>
                <label>{messages.menuPolicyDefault}<select aria-label={messages.menuPolicyDefault} value={menuPolicyDraft.defaultVisibility} disabled={readOnly || savingMenuPolicy || !permissions.canWriteMenuPolicy} onChange={(event) => setMenuPolicyDraft((current) => ({ ...current, defaultVisibility: event.target.value === 'hidden' ? 'hidden' : 'locked' }))}><option value="locked">{messages.menuPolicyLocked}</option><option value="hidden">{messages.menuPolicyHidden}</option></select></label>
                <div className="ea-role-menu-policy-groups">
                  {consoleNavigation.map((group) => {
                    const groupLabel = navigationLabels.groups?.[group.id] ?? group.label;
                    const groupChoice = menuPolicyDraft.groups?.[group.id] ?? 'auto';
                    return (
                      <section key={group.id} className="ea-role-menu-policy-group" aria-label={groupLabel}>
                        <div className="ea-role-menu-policy-group-head">
                          <h4>{groupLabel}</h4>
                          <select aria-label={formatRoleMessage(messages.menuPolicyGroupVisibility, { group: groupLabel })} value={groupChoice} disabled={readOnly || savingMenuPolicy || !permissions.canWriteMenuPolicy} onChange={(event) => setMenuPolicyDraft((current) => {
                            const groups = { ...current.groups };
                            if (event.target.value === 'auto') delete groups[group.id];
                            else groups[group.id] = event.target.value === 'hidden' ? 'hidden' : 'locked';
                            return { ...current, groups };
                          })}>
                            <option value="auto">{messages.menuPolicyAuto}</option>
                            <option value="locked">{messages.menuPolicyLocked}</option>
                            <option value="hidden">{messages.menuPolicyHidden}</option>
                          </select>
                        </div>
                        <div className="ea-role-menu-policy-pages">
                          {group.children.filter((entry) => !CONSOLE_MENU_HIDDEN_PAGE_IDS.has(entry.id)).map((entry) => {
                            const pageLabel = navigationLabels.pages?.[entry.id] ?? entry.label;
                            return (
                              <div key={entry.id} className="ea-role-menu-policy-page">
                                <label>{pageLabel}<select aria-label={formatRoleMessage(messages.menuPolicyPageVisibility, { page: pageLabel })} value={menuPolicyDraft.pages?.[entry.id] ?? 'auto'} disabled={readOnly || savingMenuPolicy || !permissions.canWriteMenuPolicy} onChange={(event) => setMenuPolicyDraft((current) => {
                                  const pages = { ...current.pages };
                                  if (event.target.value === 'auto') delete pages[entry.id];
                                  else pages[entry.id] = event.target.value === 'hidden' ? 'hidden' : 'locked';
                                  return { ...current, pages };
                                })}>
                                  <option value="auto">{messages.menuPolicyAuto}</option>
                                  <option value="locked">{messages.menuPolicyLocked}</option>
                                  <option value="hidden">{messages.menuPolicyHidden}</option>
                                </select></label>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
                <button type="button" className="ea-button is-primary" disabled={readOnly || savingMenuPolicy || !menuPolicyDirty || !permissions.canWriteMenuPolicy} onClick={() => void saveMenuPolicy()}>{savingMenuPolicy ? messages.saving : messages.menuPolicySave}</button>
              </>
            )}
      </section>
      </>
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
          <thead><tr><th>{messages.permission}</th><th>{messages.resource}</th><th>{messages.action}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={4}><TableState title={messages.loadingPermissions} loading /></td></tr>
              : failed ? <tr><td colSpan={4}><TableState alert title={messages.permissionsLoadFailed} {...(loadErrorMessage !== undefined ? { description: loadErrorMessage } : {})} action={<button className="ea-button" type="button" disabled={queryDisabled} onClick={onRetry}>{messages.retry}</button>} /></td></tr>
                : permissions.length > 0 ? permissions.map((permission) => <tr key={permission.id}><td><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div></td><td>{permission.resource}</td><td>{permission.action}</td><td className="ea-action-cell">{action(permission, wildcardHintId)}</td></tr>)
                  : <tr><td colSpan={4}><TableState title={emptyTitle} {...(emptyHint !== undefined ? { description: emptyHint } : {})} /></td></tr>}
          </tbody>
        </table>
      </div>
      {hasWildcard ? <p id={wildcardHintId} className="ea-sr-only">{messages.wildcardDenied}</p> : null}
      <Pagination page={page} pageSize={pageSize} total={total} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, total) })} loading={loading} interactionDisabled={queryDisabled} messages={messages} locale={locale} onPage={onPage} onPageSize={onPageSize} compact />
    </section>
  );
}
