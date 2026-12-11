import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import {
  isStandardIamRole,
  type EnterpriseAdminIamService,
  type IamRole,
} from '../services/enterpriseAdminIamService.ts';
import { localizedText, rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { RoleListPanel } from './RoleListPanel.tsx';
import { RoleWorkspace, type RoleWorkspaceTab } from './RoleWorkspace.tsx';
import { resolveRoleActionPermissions, type RoleNavigationLabels, type RolePanelError } from './roleWorkspaceModel.ts';
import { formatRoleMessage, toErrorMessage } from './RolePanelPrimitives.tsx';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';

export interface RolesPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly permissionScopes: readonly string[];
  /** Localized navigation labels for the menu access preview. */
  readonly navigationLabels?: RoleNavigationLabels;
  readonly onAuthorizationChange?: () => void;
}

export type { RoleNavigationLabels } from './roleWorkspaceModel.ts';

type DrawerState =
  | { readonly type: 'create' }
  | { readonly type: 'edit'; readonly role: IamRole }
  | { readonly type: 'details'; readonly role: IamRole }
  | null;

export function RolesPage({ service, locale, permissionScopes, navigationLabels, onAuthorizationChange }: RolesPageProps) {
  const messages = rolesMessagesFor(locale);
  const permissions = resolveRoleActionPermissions(permissionScopes);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<IamRole | null>(null);
  const [activeTab, setActiveTab] = useState<RoleWorkspaceTab>('members');
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<RolePanelError | null>(null);
  const [notice, setNotice] = useState<RoleNotice | null>(null);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [drawerError, setDrawerError] = useState<unknown>(null);
  const [deleteRole, setDeleteRole] = useState<IamRole | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteTitleId = useId();
  const deleteDescriptionId = useId();
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);

  const showNotice = useCallback((next: RoleNotice): void => {
    setError(null);
    setNotice(next);
  }, []);
  const showPanelError = useCallback((next: RolePanelError): void => {
    setNotice(null);
    setError(next);
  }, []);
  const showError = useCallback((reason: unknown): void => {
    showPanelError({ kind: 'service', reason, context: 'role' });
  }, [showPanelError]);
  const formatNotice = (next: RoleNotice): string => formatRoleMessage(
    messages[next.key],
    Object.fromEntries(Object.entries(next.values ?? {}).map(([key, value]) => [key, typeof value === 'number' ? new Intl.NumberFormat(locale).format(value) : value])),
  );
  const noticeMessage = notice === null ? null : formatNotice(notice);

  const selectRole = useCallback((role: IamRole): void => {
    setSelectedRoleId(role.id);
    setSelectedRole(role);
  }, []);
  const handleSelectionChange = useCallback((role: IamRole | null): void => {
    setSelectedRole(role);
    setSelectedRoleId(role?.id ?? null);
  }, []);

  const openDrawer = (next: DrawerState): void => {
    setDrawerError(null);
    setDrawer(next);
  };
  const openPermissions = useCallback((role: IamRole): void => {
    selectRole(role);
    setDrawer(null);
    setActiveTab('permissions');
  }, [selectRole]);

  const confirmDelete = async (): Promise<void> => {
    if (deleteRole === null || !permissions.canDeleteRole) return;
    setDeleting(true);
    setError(null);
    try {
      await service.deleteRole(deleteRole.id);
      setDeleteRole(null);
      setSelectedRole((current) => current?.id === deleteRole.id ? null : current);
      setSelectedRoleId((current) => current === deleteRole.id ? null : current);
      setNotice({ key: 'deleted' });
      setRevision((value) => value + 1);
    } catch (reason) {
      setDeleteRole(null);
      showError(reason);
    } finally {
      setDeleting(false);
      onAuthorizationChange?.();
    }
  };

  return (
    <div className="ea-page-stack ea-org-page ea-roles-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.title}</h2><p>{messages.description}</p></div>
        <div className="ea-page-actions"><button className="ea-button is-primary" type="button" disabled={!permissions.canCreateRole} onClick={() => openDrawer({ type: 'create' })}>+ {messages.create}</button></div>
      </section>
      {error !== null ? <RoleFeedbackDialog kind="error" title={messages.operationFailed} description={error.kind === 'service' ? toErrorMessage(error.reason, messages, error.context) : formatNotice(error.notice)} messages={messages} onClose={() => setError(null)} />
        : notice !== null && noticeMessage !== null ? <RoleFeedbackDialog kind="success" title={messages.success} description={noticeMessage} messages={messages} onClose={() => setNotice(null)} /> : null}

      <div className="ea-roles-layout">
        <RoleListPanel service={service} messages={messages} locale={locale} permissions={permissions} selectedRoleId={selectedRoleId} onSelectRole={selectRole} onSelectionChange={handleSelectionChange} onPermissions={openPermissions} onDetails={(role) => openDrawer({ type: 'details', role })} onEdit={(role) => openDrawer({ type: 'edit', role })} onDelete={setDeleteRole} revision={revision} />
        {selectedRole !== null ? <RoleWorkspace key={selectedRole.id} role={selectedRole} service={service} messages={messages} locale={locale} permissions={permissions} activeTab={activeTab} onTabChange={setActiveTab} {...(onAuthorizationChange !== undefined ? { onAuthorizationChange } : {})} {...(navigationLabels === undefined ? {} : { navigationLabels })} onNotice={showNotice} onError={showPanelError} />
          : <section className="ea-panel ea-role-members-panel" aria-label={messages.roleConfiguration}><div className="ea-table-state ea-role-list-state"><strong>{messages.noSelectedRole}</strong><p>{messages.noSelectedRoleHint}</p></div></section>}
      </div>

      {drawer?.type === 'create' || drawer?.type === 'edit' ? <RoleFormDrawer role={drawer.type === 'edit' ? drawer.role : null} messages={messages} error={drawerError} onClose={() => setDrawer(null)} onSave={async (command) => {
        if (drawer.type === 'edit' ? !permissions.canUpdateRole : !permissions.canCreateRole) return;
        setDrawerError(null);
        try {
          if (drawer.type === 'edit') await service.updateRole(drawer.role.id, command);
          else await service.createRole({ code: command.code ?? '', name: command.name ?? '' });
          const created = drawer.type === 'create';
          setDrawer(null);
          showNotice({ key: created ? 'created' : 'updated' });
          setRevision((value) => value + 1);
        } catch (reason) {
          setDrawerError(reason);
        } finally {
          onAuthorizationChange?.();
        }
      }} /> : null}

      {drawer?.type === 'details' ? <RoleDetailsDrawer role={drawer.role} locale={locale} messages={messages} canEdit={permissions.canUpdateRole} onClose={() => setDrawer(null)} onEdit={() => openDrawer({ type: 'edit', role: drawer.role })} onPermissions={() => openPermissions(drawer.role)} /> : null}

      {deleteRole !== null ? (
        <AccessibleDialog role="alertdialog" labelledBy={deleteTitleId} describedBy={deleteDescriptionId} busy={deleting} initialFocusRef={cancelDeleteRef} onClose={() => setDeleteRole(null)}>
          <h2 id={deleteTitleId}>{messages.deleteTitle}</h2>
          <p id={deleteDescriptionId}>{deleteRole.name} · {deleteRole.code}</p>
          <p>{messages.deleteHint}</p>
          <div className="ea-drawer-footer">
            <button ref={cancelDeleteRef} className="ea-button" type="button" disabled={deleting} onClick={() => setDeleteRole(null)}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={deleting} onClick={() => void confirmDelete()}>{deleting ? messages.deleting : messages.confirmDelete}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}

function RoleFeedbackDialog({ kind, title, description, messages, onClose }: {
  readonly kind: 'success' | 'error';
  readonly title: string;
  readonly description: string;
  readonly messages: RolesMessages;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);
  return (
    <AccessibleDialog role={kind === 'error' ? 'alertdialog' : 'dialog'} className={`ea-confirm-dialog ea-notice-dialog is-${kind}`} labelledBy={titleId} describedBy={descriptionId} initialFocusRef={closeRef} onClose={onClose}>
      <header className="ea-notice-dialog-header"><span className="ea-notice-mark" aria-hidden="true">{kind === 'success' ? '✓' : '!'}</span><h2 id={titleId}>{title}</h2></header>
      <p id={descriptionId}>{description}</p>
      <div className="ea-drawer-footer"><button ref={closeRef} className={`ea-button${kind === 'success' ? ' is-primary' : ''}`} type="button" onClick={onClose}>{messages.close}</button></div>
    </AccessibleDialog>
  );
}

function RoleFormDrawer({ role, messages, error, onClose, onSave }: {
  readonly role: IamRole | null;
  readonly messages: RolesMessages;
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onSave: (command: { readonly code?: string; readonly name?: string; readonly status?: 'active' | 'disabled' }) => Promise<void>;
}) {
  const [code, setCode] = useState(role?.code ?? '');
  const [name, setName] = useState(role?.name ?? '');
  const [status, setStatus] = useState<'active' | 'disabled'>(role?.status === 'disabled' ? 'disabled' : 'active');
  const [validation, setValidation] = useState<'required' | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const validationId = useId();
  const codeInputId = useId();
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (code.trim().length === 0 || name.trim().length === 0) { setValidation('required'); return; }
    setValidation(null);
    setBusy(true);
    try { await onSave({ code: code.trim(), name: name.trim(), ...(role !== null ? { status } : {}) }); }
    finally { setBusy(false); }
  };
  return (
    <AccessibleDialog className="ea-drawer" overlayClassName="ea-drawer-overlay" labelledBy={titleId} busy={busy} initialFocusRef={nameInputRef} onClose={onClose}>
      <header className="ea-drawer-header"><div><h2 id={titleId}>{role === null ? messages.createTitle : messages.editTitle}</h2><p>{role === null ? messages.createHint : messages.editHint}</p></div><button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button></header>
      <form className="ea-drawer-form" noValidate onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          {validation !== null || error !== null ? <div id={validationId} className="ea-message is-error" role="alert">{validation !== null ? messages.required : toErrorMessage(error, messages, 'role')}</div> : null}
          <label className="ea-form-field"><span>{messages.roleName}</span><input ref={nameInputRef} value={name} aria-invalid={validation !== null && name.trim().length === 0} aria-describedby={validation !== null && name.trim().length === 0 ? validationId : undefined} onChange={(event) => setName(event.target.value)} /></label>
          <label className="ea-form-field"><span>{messages.roleCode}</span><input id={codeInputId} value={code} aria-invalid={validation !== null && code.trim().length === 0} aria-describedby={validation !== null && code.trim().length === 0 ? validationId : undefined} onChange={(event) => setCode(event.target.value)} /></label>
          {role !== null ? <label className="ea-form-field"><span>{messages.status}</span><select value={status} onChange={(event) => setStatus(event.target.value === 'disabled' ? 'disabled' : 'active')}><option value="active">{messages.active}</option><option value="disabled">{messages.disabled}</option></select></label> : null}
        </div>
        <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button></footer>
      </form>
    </AccessibleDialog>
  );
}

function RoleDetailsDrawer({ role, locale, messages, canEdit, onClose, onEdit, onPermissions }: {
  readonly role: IamRole;
  readonly locale: IamLocale;
  readonly messages: RolesMessages;
  readonly canEdit: boolean;
  readonly onClose: () => void;
  readonly onEdit: () => void;
  readonly onPermissions: () => void;
}) {
  const standard = isStandardIamRole(role);
  const titleId = useId();
  return (
    <AccessibleDialog className="ea-drawer" overlayClassName="ea-drawer-overlay" labelledBy={titleId} onClose={onClose}>
      <header className="ea-drawer-header"><div><h2 id={titleId}>{messages.detailsTitle}</h2><p>{role.name}</p></div><button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button></header>
      <div className="ea-drawer-body">
        {standard ? <div className="ea-message is-warning">{messages.standardHint}</div> : null}
        <dl className="ea-detail-list">
          <div><dt>{messages.roleName}</dt><dd>{role.name}</dd></div><div><dt>{messages.roleCode}</dt><dd>{role.code}</dd></div><div><dt>{messages.status}</dt><dd>{role.status === 'disabled' ? messages.disabled : messages.active}</dd></div><div><dt>{messages.type}</dt><dd>{standard ? messages.standard : role.roleClass || messages.custom}</dd></div><div><dt>{messages.labels}</dt><dd>{localizedText(role.labels, locale) || '—'}</dd></div><div><dt>{messages.descriptionLabel}</dt><dd>{localizedText(role.descriptions, locale) || messages.noDescription}</dd></div>
        </dl>
      </div>
      <footer className="ea-drawer-footer"><button className="ea-button" type="button" onClick={onPermissions}>{messages.permissions}</button>{!standard ? <button className="ea-button is-primary" type="button" disabled={!canEdit} onClick={onEdit}>{messages.edit}</button> : null}</footer>
    </AccessibleDialog>
  );
}
