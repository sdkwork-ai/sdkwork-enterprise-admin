import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import {
  isStandardIamRole,
  type EnterpriseAdminIamService,
  type IamRole,
} from '../services/enterpriseAdminIamService.ts';
import { localizedText, rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { RoleListPanel } from './RoleListPanel.tsx';
import { RoleWorkspace, type RoleWorkspaceTab } from './RoleWorkspace.tsx';
import { formatRoleMessage, toErrorMessage } from './RolePanelPrimitives.tsx';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';

export interface RolesPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
}

type DrawerState =
  | { readonly type: 'create' }
  | { readonly type: 'edit'; readonly role: IamRole }
  | { readonly type: 'details'; readonly role: IamRole }
  | null;

export function RolesPage({ service, locale }: RolesPageProps) {
  const messages = rolesMessagesFor(locale);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<IamRole | null>(null);
  const [activeTab, setActiveTab] = useState<RoleWorkspaceTab>('members');
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<RoleNotice | null>(null);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [drawerError, setDrawerError] = useState<unknown>(null);
  const [deleteRole, setDeleteRole] = useState<IamRole | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteTitleId = useId();
  const deleteDescriptionId = useId();
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);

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
    if (deleteRole === null) return;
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
      setError(reason);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="ea-page-stack ea-org-page ea-roles-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.title}</h2><p>{messages.description}</p></div>
        <div className="ea-page-actions"><button className="ea-button is-primary" type="button" onClick={() => openDrawer({ type: 'create' })}>+ {messages.create}</button></div>
      </section>
      {error !== null ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{toErrorMessage(error, messages, 'role')}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {notice !== null ? <div className="ea-message is-success" role="status"><strong>{messages.success}</strong><p>{formatRoleMessage(messages[notice.key], Object.fromEntries(Object.entries(notice.values ?? {}).map(([key, value]) => [key, typeof value === 'number' ? new Intl.NumberFormat(locale).format(value) : value])))}</p><button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}

      <div className="ea-roles-layout">
        <RoleListPanel service={service} messages={messages} locale={locale} selectedRoleId={selectedRoleId} onSelectRole={selectRole} onSelectionChange={handleSelectionChange} onPermissions={openPermissions} onDetails={(role) => openDrawer({ type: 'details', role })} onEdit={(role) => openDrawer({ type: 'edit', role })} onDelete={setDeleteRole} revision={revision} />
        {selectedRole !== null ? <RoleWorkspace key={selectedRole.id} role={selectedRole} service={service} messages={messages} locale={locale} activeTab={activeTab} onTabChange={setActiveTab} onNotice={setNotice} />
          : <section className="ea-panel ea-role-members-panel" aria-label={messages.roleConfiguration}><div className="ea-table-state ea-role-list-state"><strong>{messages.noSelectedRole}</strong><p>{messages.noSelectedRoleHint}</p></div></section>}
      </div>

      {drawer?.type === 'create' || drawer?.type === 'edit' ? <RoleFormDrawer role={drawer.type === 'edit' ? drawer.role : null} messages={messages} error={drawerError} onClose={() => setDrawer(null)} onSave={async (command) => {
        setDrawerError(null);
        try {
          if (drawer.type === 'edit') await service.updateRole(drawer.role.id, command);
          else await service.createRole({ code: command.code ?? '', name: command.name ?? '' });
          const created = drawer.type === 'create';
          setDrawer(null);
          setNotice({ key: created ? 'created' : 'updated' });
          setRevision((value) => value + 1);
        } catch (reason) {
          setDrawerError(reason);
        }
      }} /> : null}

      {drawer?.type === 'details' ? <RoleDetailsDrawer role={drawer.role} locale={locale} messages={messages} onClose={() => setDrawer(null)} onEdit={() => openDrawer({ type: 'edit', role: drawer.role })} onPermissions={() => openPermissions(drawer.role)} /> : null}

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
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          {validation !== null || error !== null ? <div className="ea-message is-error" role="alert">{validation !== null ? messages.required : toErrorMessage(error, messages, 'role')}</div> : null}
          <label className="ea-form-field"><span>{messages.roleName}</span><input ref={nameInputRef} value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label className="ea-form-field"><span>{messages.roleCode}</span><input value={code} onChange={(event) => setCode(event.target.value)} required /></label>
          {role !== null ? <label className="ea-form-field"><span>{messages.status}</span><select value={status} onChange={(event) => setStatus(event.target.value === 'disabled' ? 'disabled' : 'active')}><option value="active">{messages.active}</option><option value="disabled">{messages.disabled}</option></select></label> : null}
        </div>
        <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button></footer>
      </form>
    </AccessibleDialog>
  );
}

function RoleDetailsDrawer({ role, locale, messages, onClose, onEdit, onPermissions }: {
  readonly role: IamRole;
  readonly locale: IamLocale;
  readonly messages: RolesMessages;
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
      <footer className="ea-drawer-footer"><button className="ea-button" type="button" onClick={onPermissions}>{messages.permissions}</button>{!standard ? <button className="ea-button is-primary" type="button" onClick={onEdit}>{messages.edit}</button> : null}</footer>
    </AccessibleDialog>
  );
}
