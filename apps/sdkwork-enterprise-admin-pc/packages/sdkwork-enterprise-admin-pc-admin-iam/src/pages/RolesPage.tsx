import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  generateRoleCode,
  IAM_ROLE_CODE_PATTERN,
  isPlatformStandardIamRole,
  isStandardIamRole,
  isSystemIamRole,
  localizedRoleName,
  type EnterpriseAdminIamService,
  type IamRole,
} from '../services/enterpriseAdminIamService.ts';
import { localizedText, rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { RoleListPanel } from './RoleListPanel.tsx';
import { RoleWorkspace, type RoleWorkspaceTab } from './RoleWorkspace.tsx';
import { DEFAULT_ROLE_WORKSPACE_TAB, resolveRoleActionPermissions, type RoleNavigationLabels, type RolePanelError } from './roleWorkspaceModel.ts';
import { formatRoleMessage, toErrorMessage } from './RolePanelPrimitives.tsx';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { RoleTemplatesDialog } from './RoleTemplatesDialog.tsx';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';

export interface RolesPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly permissionScopes: readonly string[];
  /** Localized navigation labels for the menu access preview. */
  readonly navigationLabels?: RoleNavigationLabels;
  /** Department directory for seat-administrator member scope pickers. */
  readonly organizationPort?: OrganizationPort;
  /**
   * Server-projected organization of the verified ORGANIZATION session. It
   * pins every role-binding scope to the caller's organization; absent for a
   * TENANT session, which keeps the tenant-level scope.
   */
  readonly sessionOrganizationId?: string | null;
  /** Server-projected login scope; a TENANT session browses tenant-level roles. */
  readonly sessionLoginScope?: 'TENANT' | 'ORGANIZATION';
  readonly onAuthorizationChange?: () => void;
}

export type { RoleNavigationLabels } from './roleWorkspaceModel.ts';

type DrawerState =
  | { readonly type: 'create' }
  | { readonly type: 'edit'; readonly role: IamRole }
  | { readonly type: 'details'; readonly role: IamRole }
  | null;

export function RolesPage({ service, locale, permissionScopes, navigationLabels, organizationPort, sessionOrganizationId, sessionLoginScope, onAuthorizationChange }: RolesPageProps) {
  const messages = rolesMessagesFor(locale);
  const permissions = resolveRoleActionPermissions(permissionScopes);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<IamRole | null>(null);
  const [activeTab, setActiveTab] = useState<RoleWorkspaceTab>(DEFAULT_ROLE_WORKSPACE_TAB);
  const [revision, setRevision] = useState(0);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [drawerError, setDrawerError] = useState<unknown>(null);
  const [deleteRole, setDeleteRole] = useState<IamRole | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [roleTemplatesOpen, setRoleTemplatesOpen] = useState(false);
  const deleteTitleId = useId();
  const deleteDescriptionId = useId();
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);

  const formatNotice = (next: RoleNotice): string => formatRoleMessage(
    messages[next.key],
    Object.fromEntries(Object.entries(next.values ?? {}).map(([key, value]) => [key, typeof value === 'number' ? new Intl.NumberFormat(locale).format(value) : value])),
  );
  const showNotice = (next: RoleNotice): void => {
    showSuccessToast(messages.success, formatNotice(next));
  };
  const showPanelError = (next: RolePanelError): void => {
    showErrorToast(
      messages.operationFailed,
      next.kind === 'service' ? toErrorMessage(next.reason, messages, next.context) : formatNotice(next.notice),
    );
  };
  const showError = (reason: unknown): void => {
    showPanelError({ kind: 'service', reason, context: 'role' });
  };

  // The list only ever surfaces the caller's current-organization roles, so
  // the workspace receives the page permissions unchanged; tenant-level
  // preset roles stay platform-managed in the owning backend and are not
  // browsable or writable from this page.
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
    try {
      await service.deleteRole(deleteRole.id);
      setDeleteRole(null);
      setSelectedRole((current) => current?.id === deleteRole.id ? null : current);
      setSelectedRoleId((current) => current === deleteRole.id ? null : current);
      showNotice({ key: 'deleted' });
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
      <header className="ea-roles-page-header">
        <div>
          <h2>{messages.title}</h2>
          <p>{messages.description}</p>
        </div>
      </header>
      <div className="ea-roles-layout">
        <RoleListPanel service={service} messages={messages} locale={locale} permissions={permissions} selectedRoleId={selectedRoleId} onSelectRole={selectRole} onSelectionChange={handleSelectionChange} onPermissions={openPermissions} onDetails={(role) => openDrawer({ type: 'details', role })} onEdit={(role) => openDrawer({ type: 'edit', role })} onDelete={setDeleteRole} onCreate={() => openDrawer({ type: 'create' })} onInitializeRoles={() => setRoleTemplatesOpen(true)} revision={revision} {...(sessionLoginScope !== undefined ? { loginScope: sessionLoginScope } : {})} />
        {selectedRole !== null ? <RoleWorkspace key={selectedRole.id} role={selectedRole} service={service} messages={messages} locale={locale} permissions={permissions} activeTab={activeTab} {...(organizationPort !== undefined ? { organizationPort } : {})} {...(sessionOrganizationId !== undefined ? { sessionOrganizationId } : {})} {...(sessionLoginScope !== undefined ? { sessionLoginScope } : {})} onTabChange={setActiveTab} {...(onAuthorizationChange !== undefined ? { onAuthorizationChange } : {})} {...(navigationLabels === undefined ? {} : { navigationLabels })} onNotice={showNotice} onError={showPanelError} />
          : <section className="ea-panel ea-role-members-panel" aria-label={messages.roleConfiguration}><div className="ea-table-state ea-role-list-state"><strong>{messages.noSelectedRole}</strong><p>{messages.noSelectedRoleHint}</p></div></section>}
      </div>

      {drawer?.type === 'create' || drawer?.type === 'edit' ? <RoleFormDrawer role={drawer.type === 'edit' ? drawer.role : null} service={service} messages={messages} {...(sessionLoginScope !== undefined ? { loginScope: sessionLoginScope } : {})} error={drawerError} onClose={() => setDrawer(null)} onSave={async (command) => {
        if (drawer.type === 'edit' ? !permissions.canUpdateRole : !permissions.canCreateRole) return;
        setDrawerError(null);
        try {
          if (drawer.type === 'edit') await service.updateRole(drawer.role.id, command);
          else {
            const createdRole = await service.createRole({ code: command.code ?? '', nameEn: command.nameEn ?? '', nameZh: command.nameZh ?? '' });
            setSelectedRole(createdRole);
            setSelectedRoleId(createdRole.id);
          }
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
          <p id={deleteDescriptionId}>{localizedRoleName(deleteRole, locale)} · {deleteRole.code}</p>
          <p>{messages.deleteHint}</p>
          <div className="ea-drawer-footer">
            <button ref={cancelDeleteRef} className="ea-button" type="button" disabled={deleting} onClick={() => setDeleteRole(null)}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={deleting} onClick={() => void confirmDelete()}>{deleting ? messages.deleting : messages.confirmDelete}</button>
          </div>
        </AccessibleDialog>
      ) : null}
      {roleTemplatesOpen ? (
        <RoleTemplatesDialog
          service={service}
          locale={locale}
          canApply={permissions.canCreateRole}
          onClose={() => setRoleTemplatesOpen(false)}
          onApplied={() => {
            setRevision((value) => value + 1);
            onAuthorizationChange?.();
          }}
        />
      ) : null}
    </div>
  );
}

interface RoleFormDuplicates {
  readonly code: boolean;
  readonly nameEn: boolean;
  readonly nameZh: boolean;
}

function RoleFormDrawer({ role, service, messages, loginScope, error, onClose, onSave }: {
  readonly role: IamRole | null;
  readonly service: EnterpriseAdminIamService;
  readonly messages: RolesMessages;
  readonly loginScope?: 'TENANT' | 'ORGANIZATION';
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onSave: (command: { readonly code?: string; readonly nameEn?: string; readonly nameZh?: string; readonly status?: 'active' | 'disabled' }) => Promise<void>;
}) {
  const [code, setCode] = useState(role?.code ?? '');
  const [nameEn, setNameEn] = useState(role?.labels['en-US'] ?? role?.name ?? '');
  const [nameZh, setNameZh] = useState(role?.labels['zh-CN'] ?? '');
  const [status, setStatus] = useState<'active' | 'disabled'>(role?.status === 'disabled' ? 'disabled' : 'active');
  const [validation, setValidation] = useState<'required' | 'invalidCode' | 'duplicate' | null>(null);
  const [duplicates, setDuplicates] = useState<RoleFormDuplicates>({ code: false, nameEn: false, nameZh: false });
  const [checking, setChecking] = useState<RoleFormDuplicates>({ code: false, nameEn: false, nameZh: false });
  const [checkedValues, setCheckedValues] = useState<{ readonly code: string; readonly nameEn: string; readonly nameZh: string }>({ code: '', nameEn: '', nameZh: '' });
  const [codeTouched, setCodeTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const validationId = useId();
  const codeInputId = useId();
  const nameEnInputId = useId();
  const nameZhInputId = useId();
  const nameEnHintId = useId();
  const nameZhHintId = useId();
  const codeHintId = useId();
  const codeWarningId = useId();
  const statusHintId = useId();
  const nameEnInputRef = useRef<HTMLInputElement | null>(null);
  const nameZhInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const duplicateCheckRef = useRef(0);

  // Advisory uniqueness pre-check: the backend unique constraints remain
  // the authority (its 409 covers races), but catching a typed code or
  // name that already exists in this tenant/organization scope before
  // submit keeps the operator from a failed round trip. The role list
  // search matches code/name/labels, so each field is checked by exact
  // comparison against its own candidates.
  useEffect(() => {
    const check = ++duplicateCheckRef.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        const trimmedCode = code.trim();
        const trimmedEn = nameEn.trim();
        const trimmedZh = nameZh.trim();
        const probe = async (keyword: string): Promise<readonly IamRole[]> => {
          try {
            return (await service.listRoles({ page: 1, pageSize: 20, keyword, organizationScope: loginScope === 'TENANT' ? 'system' : 'current-organization' })).items;
          } catch {
            return [];
          }
        };
        setChecking({
          code: trimmedCode.length > 0,
          nameEn: trimmedEn.length > 0,
          nameZh: trimmedZh.length > 0,
        });
        const [codeMatches, enMatches, zhMatches] = await Promise.all([
          trimmedCode.length > 0 ? probe(trimmedCode) : Promise.resolve([]),
          trimmedEn.length > 0 ? probe(trimmedEn) : Promise.resolve([]),
          trimmedZh.length > 0 ? probe(trimmedZh) : Promise.resolve([]),
        ]);
        if (check !== duplicateCheckRef.current) return;
        const notSelf = (candidate: IamRole): boolean => candidate.id !== role?.id;
        setChecking({ code: false, nameEn: false, nameZh: false });
        setCheckedValues({ code: trimmedCode, nameEn: trimmedEn, nameZh: trimmedZh });
        setDuplicates({
          code: trimmedCode.length > 0 && codeMatches.some((candidate) => notSelf(candidate) && candidate.code.toLowerCase() === trimmedCode.toLowerCase()),
          nameEn: trimmedEn.length > 0 && enMatches.some((candidate) => notSelf(candidate)
            && ((candidate.name ?? '').trim().toLowerCase() === trimmedEn.toLowerCase()
              || (candidate.labels['en-US'] ?? '').trim().toLowerCase() === trimmedEn.toLowerCase())),
          nameZh: trimmedZh.length > 0 && zhMatches.some((candidate) => notSelf(candidate)
            && (candidate.labels['zh-CN'] ?? '').trim() === trimmedZh),
        });
      })();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [code, loginScope, nameEn, nameZh, role?.id, service]);

  const generateCode = (): void => {
    setCode(generateRoleCode(nameEn));
    codeInputRef.current?.focus();
  };

  const trimmedCode = code.trim();
  const trimmedNameEn = nameEn.trim();
  const trimmedNameZh = nameZh.trim();
  const codeFormatInvalid = trimmedCode.length > 0 && !IAM_ROLE_CODE_PATTERN.test(trimmedCode);
  const codeFormatHintVisible = codeTouched && codeFormatInvalid;
  const nameEnAvailable = trimmedNameEn.length > 0 && checkedValues.nameEn === trimmedNameEn && !checking.nameEn && !duplicates.nameEn
    && trimmedNameEn !== (role?.labels['en-US'] ?? role?.name ?? '').trim();
  const nameZhAvailable = trimmedNameZh.length > 0 && checkedValues.nameZh === trimmedNameZh && !checking.nameZh && !duplicates.nameZh
    && trimmedNameZh !== (role?.labels['zh-CN'] ?? '').trim();
  const codeAvailable = trimmedCode.length > 0 && checkedValues.code === trimmedCode && !checking.code && !duplicates.code && !codeFormatInvalid
    && trimmedCode !== (role?.code ?? '').trim();
  const codeChanged = role !== null && trimmedCode.length > 0 && trimmedCode !== role.code;

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (nameEn.trim().length === 0) { setValidation('required'); nameEnInputRef.current?.focus(); return; }
    if (nameZh.trim().length === 0) { setValidation('required'); nameZhInputRef.current?.focus(); return; }
    if (code.trim().length === 0) { setValidation('required'); codeInputRef.current?.focus(); return; }
    if (!IAM_ROLE_CODE_PATTERN.test(code.trim())) { setValidation('invalidCode'); codeInputRef.current?.focus(); return; }
    if (duplicates.code || duplicates.nameEn || duplicates.nameZh) {
      setValidation('duplicate');
      if (duplicates.nameEn) nameEnInputRef.current?.focus();
      else if (duplicates.nameZh) nameZhInputRef.current?.focus();
      else codeInputRef.current?.focus();
      return;
    }
    setValidation(null);
    setBusy(true);
    try { await onSave({ code: code.trim(), nameEn: nameEn.trim(), nameZh: nameZh.trim(), ...(role !== null ? { status } : {}) }); }
    finally { setBusy(false); }
  };

  const validationText = validation === 'invalidCode' ? messages.roleCodeInvalid
    : validation === 'duplicate' ? (duplicates.nameEn ? messages.roleNameEnDuplicate : duplicates.nameZh ? messages.roleNameZhDuplicate : messages.roleCodeDuplicate)
      : messages.required;

  return (
    <AccessibleDialog className="ea-drawer" overlayClassName="ea-drawer-overlay" labelledBy={titleId} busy={busy} initialFocusRef={nameEnInputRef} onClose={onClose}>
      <header className="ea-drawer-header"><div><h2 id={titleId}>{role === null ? messages.createTitle : messages.editTitle}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button></header>
      <form className="ea-drawer-form" noValidate onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{role === null ? messages.createHint : messages.editHint}</p>
          {validation !== null || error !== null ? <div id={validationId} className="ea-message is-error" role="alert">{validation !== null ? validationText : toErrorMessage(error, messages, 'role')}</div> : null}
          <label className="ea-form-field" htmlFor={nameEnInputId}><span className="ea-form-label">{messages.roleNameEn}<em aria-hidden="true">*</em></span><input id={nameEnInputId} ref={nameEnInputRef} value={nameEn} placeholder={messages.roleNameEnPlaceholder} maxLength={128} autoComplete="off" aria-required="true" aria-invalid={(validation === 'required' && trimmedNameEn.length === 0) || duplicates.nameEn} aria-describedby={validation !== null && trimmedNameEn.length === 0 ? validationId : duplicates.nameEn || checking.nameEn || nameEnAvailable ? nameEnHintId : undefined} onChange={(event) => setNameEn(event.target.value)} />{duplicates.nameEn ? <small id={nameEnHintId} className="is-error">{messages.roleNameEnDuplicate}</small> : checking.nameEn ? <small id={nameEnHintId}>{messages.checkingUniqueness}</small> : nameEnAvailable ? <small id={nameEnHintId} className="is-success">{messages.roleNameAvailable}</small> : null}</label>
          <label className="ea-form-field" htmlFor={nameZhInputId}><span className="ea-form-label">{messages.roleNameZh}<em aria-hidden="true">*</em></span><input id={nameZhInputId} ref={nameZhInputRef} value={nameZh} placeholder={messages.roleNameZhPlaceholder} maxLength={128} autoComplete="off" aria-required="true" aria-invalid={(validation === 'required' && trimmedNameZh.length === 0) || duplicates.nameZh} aria-describedby={validation !== null && trimmedNameZh.length === 0 ? validationId : duplicates.nameZh || checking.nameZh || nameZhAvailable ? nameZhHintId : undefined} onChange={(event) => setNameZh(event.target.value)} />{duplicates.nameZh ? <small id={nameZhHintId} className="is-error">{messages.roleNameZhDuplicate}</small> : checking.nameZh ? <small id={nameZhHintId}>{messages.checkingUniqueness}</small> : nameZhAvailable ? <small id={nameZhHintId} className="is-success">{messages.roleNameAvailable}</small> : null}</label>
          <div className="ea-form-field">
            <label className="ea-form-label" htmlFor={codeInputId}>{messages.roleCode}<em aria-hidden="true">*</em></label>
            <div className="ea-role-code-row">
              <input id={codeInputId} className="ea-role-code-input" ref={codeInputRef} value={code} placeholder={messages.roleCodePlaceholder} maxLength={64} autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-required="true" aria-invalid={(validation === 'required' && trimmedCode.length === 0) || validation === 'invalidCode' || codeFormatHintVisible || duplicates.code} aria-describedby={validation !== null && (trimmedCode.length === 0 || validation === 'invalidCode') ? validationId : codeChanged ? `${codeHintId} ${codeWarningId}` : codeHintId} onChange={(event) => setCode(event.target.value.toLowerCase())} onBlur={() => setCodeTouched(true)} />
              {role === null ? <button className="ea-button ea-generate-code-button" type="button" disabled={busy} onClick={generateCode}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg>{messages.generateCode}</button> : null}
            </div>
            {duplicates.code ? <small id={codeHintId} className="is-error">{messages.roleCodeDuplicate}</small>
              : codeFormatHintVisible ? <small id={codeHintId} className="is-error">{messages.roleCodeInvalid}</small>
                : checking.code ? <small id={codeHintId}>{messages.checkingUniqueness}</small>
                  : codeAvailable ? <small id={codeHintId} className="is-success">{messages.roleCodeAvailable}</small>
                    : <small id={codeHintId}>{messages.roleCodeHint}</small>}
            {codeChanged ? <small id={codeWarningId} className="is-warning">{messages.roleCodeChangeWarning}</small> : null}
          </div>
          {role !== null ? <label className="ea-form-field"><span className="ea-form-label">{messages.status}</span><select value={status} aria-describedby={status === 'disabled' ? statusHintId : undefined} onChange={(event) => setStatus(event.target.value === 'disabled' ? 'disabled' : 'active')}><option value="active">{messages.active}</option><option value="disabled">{messages.disabled}</option></select>{status === 'disabled' ? <small id={statusHintId} className="is-warning">{messages.roleDisableHint}</small> : null}</label> : null}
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
  const system = isSystemIamRole(role);
  const platformStandard = isPlatformStandardIamRole(role);
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copyCode = async (): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(role.code);
    } catch {
      // Clipboard access can be denied outside secure contexts; the
      // copied feedback is best-effort and never blocks the drawer.
    }
    setCopied(true);
  };
  return (
    <AccessibleDialog className="ea-drawer" overlayClassName="ea-drawer-overlay" labelledBy={titleId} onClose={onClose}>
      <header className="ea-drawer-header"><div><h2 id={titleId}>{messages.detailsTitle}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button></header>
      <div className="ea-drawer-body">
        {platformStandard ? <div className="ea-message is-warning">{messages.standardHint}</div> : system ? <div className="ea-message is-warning">{messages.systemRoleHint}</div> : null}
        <dl className="ea-detail-list">
          <div><dt>{messages.roleNameEn}</dt><dd>{role.labels['en-US'] ?? role.name}</dd></div><div><dt>{messages.roleNameZh}</dt><dd>{role.labels['zh-CN'] || '—'}</dd></div><div><dt>{messages.roleCode}</dt><dd>{role.code}<button className="ea-button ea-detail-copy" type="button" aria-label={`${messages.copyCode} ${role.code}`} onClick={() => void copyCode()}>{copied ? messages.copied : messages.copyCode}</button></dd></div><div><dt>{messages.status}</dt><dd>{role.status === 'disabled' ? messages.disabled : messages.active}</dd></div><div><dt>{messages.type}</dt><dd>{standard ? messages.standard : role.roleClass || messages.custom}</dd></div><div><dt>{messages.labels}</dt><dd>{localizedText(role.labels, locale) || '—'}</dd></div><div><dt>{messages.descriptionLabel}</dt><dd>{localizedText(role.descriptions, locale) || messages.noDescription}</dd></div>
        </dl>
      </div>
      <footer className="ea-drawer-footer"><button className="ea-button" type="button" onClick={onPermissions}>{messages.permissions}</button>{!system ? <button className="ea-button is-primary" type="button" disabled={!canEdit} onClick={onEdit}>{messages.edit}</button> : null}</footer>
    </AccessibleDialog>
  );
}
