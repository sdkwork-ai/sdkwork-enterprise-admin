import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { isStandardIamRole, type EnterpriseAdminIamService, type IamPageResult, type IamPermission, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { formatRoleMessage, formatRoleNumber, Pagination, TableState, toErrorMessage } from './RolePanelPrimitives.tsx';
import { isWildcardPermission } from './roleWorkspaceModel.ts';

const PAGE_SIZE = 8;

interface RolePermissionsPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly onNotice: (notice: RoleNotice) => void;
}

export function RolePermissionsPanel({ role, service, locale, onNotice }: RolePermissionsPanelProps) {
  const messages = rolesMessagesFor(locale);
  const standard = isStandardIamRole(role);
  const [assignedKeyword, setAssignedKeyword] = useState('');
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [debouncedAssigned, setDebouncedAssigned] = useState('');
  const [debouncedCatalog, setDebouncedCatalog] = useState('');
  const [assignedPage, setAssignedPage] = useState(1);
  const [catalogPage, setCatalogPage] = useState(1);
  const [assigned, setAssigned] = useState<IamPageResult<IamPermission> | null>(null);
  const [catalog, setCatalog] = useState<IamPageResult<IamPermission> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<unknown>(null);
  const requestId = useRef(0);
  const errorMessage = error === null ? null : toErrorMessage(error, messages);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedAssigned(assignedKeyword.trim()); setAssignedPage(1); }, 220);
    return () => window.clearTimeout(timer);
  }, [assignedKeyword]);
  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedCatalog(catalogKeyword.trim()); setCatalogPage(1); }, 220);
    return () => window.clearTimeout(timer);
  }, [catalogKeyword]);

  const load = useCallback(async (): Promise<void> => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setFailed(false);
    setError(null);
    try {
      const [nextAssigned, nextCatalog] = await Promise.all([
        service.listRolePermissions(role.id, { page: assignedPage, pageSize: PAGE_SIZE, keyword: debouncedAssigned }),
        service.listPermissions({ page: catalogPage, pageSize: PAGE_SIZE, keyword: debouncedCatalog, roleId: role.id, assigned: false }),
      ]);
      if (currentRequest !== requestId.current) return;
      setAssigned(nextAssigned);
      setCatalog(nextCatalog);
      setAssignedPage((current) => Math.min(current, Math.max(1, Math.ceil(nextAssigned.total / nextAssigned.pageSize))));
      setCatalogPage((current) => Math.min(current, Math.max(1, Math.ceil(nextCatalog.total / nextCatalog.pageSize))));
    } catch {
      if (currentRequest === requestId.current) setFailed(true);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [assignedPage, catalogPage, debouncedAssigned, debouncedCatalog, role.id, service]);

  useEffect(() => { void load(); }, [load]);

  const mutate = async (action: 'grant' | 'revoke', permission: IamPermission): Promise<void> => {
    setBusy(`${action}:${permission.id}`);
    setError(null);
    try {
      if (action === 'grant') await service.grantRolePermission(role.id, permission.id);
      else await service.revokeRolePermission(role.id, permission.id);
      onNotice({ key: action === 'grant' ? 'grantedNotice' : 'revoked' });
      await load();
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="ea-role-tab-panel ea-role-permissions-panel" aria-label={messages.permissionTitle}>
      {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
      {errorMessage !== null ? <div className="ea-message is-error" role="alert">{errorMessage}</div> : null}
      <div className="ea-permission-columns">
        <PermissionTable title={messages.assignedPermissions} keyword={assignedKeyword} onKeyword={setAssignedKeyword} searchLabel={messages.searchAssigned} page={assignedPage} total={assigned?.total ?? 0} loading={loading} failed={failed} messages={messages} locale={locale} onRetry={() => void load()} onPage={setAssignedPage} emptyTitle={messages.noPermissions} emptyHint={messages.noPermissionsHint} permissions={assigned?.items ?? []} action={(permission) => <button type="button" disabled={standard || busy.length > 0} onClick={() => void mutate('revoke', permission)}>{busy === `revoke:${permission.id}` ? messages.saving : messages.revoke}</button>} />
        <PermissionTable title={messages.permissionCatalog} keyword={catalogKeyword} onKeyword={setCatalogKeyword} searchLabel={messages.searchCatalog} page={catalogPage} total={catalog?.total ?? 0} loading={loading} failed={failed} messages={messages} locale={locale} onRetry={() => void load()} onPage={setCatalogPage} emptyTitle={messages.noCatalog} permissions={catalog?.items ?? []} action={(permission) => {
          const wildcard = isWildcardPermission(permission);
          return <button type="button" disabled={standard || wildcard || busy.length > 0} title={wildcard ? messages.wildcardDenied : undefined} onClick={() => void mutate('grant', permission)}>{busy === `grant:${permission.id}` ? messages.saving : messages.grant}</button>;
        }} />
      </div>
    </section>
  );
}

function PermissionTable({ title, keyword, onKeyword, searchLabel, page, total, loading, failed, messages, locale, onRetry, onPage, emptyTitle, emptyHint, permissions, action }: {
  readonly title: string;
  readonly keyword: string;
  readonly onKeyword: (value: string) => void;
  readonly searchLabel: string;
  readonly page: number;
  readonly total: number;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly onRetry: () => void;
  readonly onPage: (page: number) => void;
  readonly emptyTitle: string;
  readonly emptyHint?: string;
  readonly permissions: readonly IamPermission[];
  readonly action: (permission: IamPermission) => ReactNode;
}) {
  return (
    <section className="ea-permission-column" aria-label={title}>
      <header><h3>{title}</h3><span>{formatRoleNumber(locale, total)}</span></header>
      <label className="ea-search-field"><input value={keyword} onChange={(event) => onKeyword(event.target.value)} placeholder={searchLabel} aria-label={searchLabel} />{keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => onKeyword('')}>×</button> : null}</label>
      <div className="ea-table-scroll ea-permission-scroll">
        <table className="ea-table ea-permission-table">
          <thead><tr><th>{messages.permission}</th><th>{messages.resource}</th><th>{messages.action}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={4}><TableState title={messages.loadingPermissions} loading /></td></tr>
              : failed ? <tr><td colSpan={4}><TableState title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button>} /></td></tr>
                : permissions.length > 0 ? permissions.map((permission) => <tr key={permission.id}><td><div className="ea-role-description"><strong>{permission.name}</strong><small>{permission.code}</small></div></td><td>{permission.resource}</td><td>{permission.action}</td><td className="ea-action-cell">{action(permission)}</td></tr>)
                  : <tr><td colSpan={4}><TableState title={emptyTitle} {...(emptyHint !== undefined ? { description: emptyHint } : {})} /></td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} totalLabel={formatRoleMessage(messages.totalPermissions, { count: formatRoleNumber(locale, total) })} loading={loading} messages={messages} locale={locale} onPage={onPage} compact />
    </section>
  );
}
