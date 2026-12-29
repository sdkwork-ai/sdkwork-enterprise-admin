import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { OrganizationDepartment, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  localizedRoleName,
  ORG_SEAT_ADMIN_ROLE_CODE,
  type EnterpriseAdminIamService,
  type IamPageResult,
  type IamRole,
  type IamRoleBinding,
  type IamRoleBindingCreateCommand,
  type IamRoleBindingDataScope,
  type IamRoleBindingEffect,
  type IamRoleBindingPrincipalKind,
  type IamRoleBindingScopeKind,
  type IamRolePrincipalCandidate,
} from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
import { rolesErrorMessage } from '../iamErrors.ts';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { formatRoleNumber, Pagination } from './RolePanelPrimitives.tsx';
import type { RoleActionPermissions, RolePanelError } from './roleWorkspaceModel.ts';

export interface RoleMembersPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly permissions: RoleActionPermissions;
  /** Department directory for the seat-administrator scope picker; absent keeps the raw scope identifier input. */
  readonly organizationPort?: OrganizationPort;
  /** Verified ORGANIZATION session's organization; pins bindings to it. */
  readonly sessionOrganizationId?: string | null;
  readonly sessionLoginScope?: 'TENANT' | 'ORGANIZATION';
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

export function RoleMembersPanel({ role, service, locale, permissions, organizationPort, sessionOrganizationId, sessionLoginScope, onAuthorizationChange, onNotice, onError }: RoleMembersPanelProps) {
  const seatAdminRole = role.code === ORG_SEAT_ADMIN_ROLE_CODE;
  const messages = rolesMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<IamPageResult<IamRoleBinding> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [drawer, setDrawer] = useState<IamRoleBinding | 'create' | null>(null);
  const [removing, setRemoving] = useState<IamRoleBinding | null>(null);
  const [saving, setSaving] = useState(false);
  const requestId = useRef(0);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  const cancelRemoveRef = useRef<HTMLButtonElement | null>(null);
  const removeTitleId = useId();
  const removeDescriptionId = useId();
  const disabledRoleHintId = useId();
  activeRoleRef.current = role.id;
  const loadErrorMessage = loadError === null ? null : rolesErrorMessage(loadError, messages);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestId.current += 1;
    };
  }, []);

  useEffect(() => {
    if (saving) return;
    const next = keyword.trim();
    if (next === debouncedKeyword) return;
    const timer = window.setTimeout(() => { setDebouncedKeyword(next); setPage(1); }, 220);
    return () => window.clearTimeout(timer);
  }, [debouncedKeyword, keyword, saving]);

  const load = useCallback(async (): Promise<void> => {
    const current = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const next = await service.listRoleBindings(role.id, { page, pageSize, keyword: debouncedKeyword });
      if (current !== requestId.current) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    } catch (reason: unknown) {
      if (current === requestId.current) setLoadError(reason);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [debouncedKeyword, page, pageSize, role.id, service]);

  useEffect(() => { void load(); }, [load, revision]);

  const save = async (command: IamRoleBindingCreateCommand): Promise<void> => {
    if (!permissions.canCreateBinding) return;
    const saveRoleId = role.id;
    setSaving(true);
    try {
      if (drawer === 'create') await service.createRoleBinding(role.id, command);
      else if (drawer !== null) await service.updateRoleBinding(drawer.id, command);
      if (mountedRef.current && activeRoleRef.current === saveRoleId) {
        onNotice({ key: drawer === 'create' ? 'memberAdded' : 'memberUpdated', values: { count: 1 } });
        setDrawer(null);
        setRevision((value) => value + 1);
      }
    } catch (reason: unknown) {
      if (mountedRef.current && activeRoleRef.current === saveRoleId) {
        setDrawer(null);
        onError({ kind: 'service', reason, context: 'members' });
      }
    } finally {
      if (mountedRef.current && activeRoleRef.current === saveRoleId) setSaving(false);
      onAuthorizationChange?.();
    }
  };

  const remove = async (): Promise<void> => {
    if (removing === null || !permissions.canDeleteBinding) return;
    const removeRoleId = role.id;
    setSaving(true);
    try {
      await service.deleteRoleBinding(removing.id);
      if (mountedRef.current && activeRoleRef.current === removeRoleId) {
        setRemoving(null);
        onNotice({ key: 'memberRemoved' });
        setRevision((value) => value + 1);
      }
    } catch (reason: unknown) {
      if (mountedRef.current && activeRoleRef.current === removeRoleId) {
        setRemoving(null);
        onError({ kind: 'service', reason, context: 'members' });
      }
    } finally {
      if (mountedRef.current && activeRoleRef.current === removeRoleId) setSaving(false);
      onAuthorizationChange?.();
    }
  };

  return (
    <section className="ea-panel ea-table-panel ea-org-members-panel ea-role-members-panel" aria-label={messages.membersTitle} aria-busy={loading}>
      <header className="ea-org-members-header ea-role-members-header">
        <div className="ea-role-members-heading">
          <h3>{messages.membersTitle}</h3>
          <p>{format(messages.totalMembers, { count: formatRoleNumber(locale, result?.total ?? 0) })}</p>
        </div>
        <div className="ea-page-actions">
          <button className="ea-button is-primary" type="button" disabled={saving || role.status === 'disabled' || !permissions.canCreateBinding} aria-describedby={role.status === 'disabled' ? disabledRoleHintId : undefined} onClick={() => setDrawer('create')}>+ {messages.addMember}</button>
        </div>
      </header>
      {role.status === 'disabled' ? <p id={disabledRoleHintId} className="ea-role-panel-hint">{messages.disabledRoleAssignmentHint}</p> : null}
      <div className="ea-table-toolbar">
        <label className="ea-search-field"><input value={keyword} disabled={saving} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchMembers} aria-label={messages.searchMembers} />{keyword ? <button type="button" aria-label={messages.resetFilters} disabled={saving} onClick={() => setKeyword('')}>×</button> : null}</label>
        <span className="ea-toolbar-spacer" />
        <span className="ea-result-count">{format(messages.totalMembers, { count: formatRoleNumber(locale, result?.total ?? 0) })}</span>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-role-member-table">
          <thead><tr><th>{messages.member}</th><th>{messages.principalKind}</th><th>{messages.scope}</th><th>{messages.effect}</th><th>{seatAdminRole ? messages.departmentScopeTitle : messages.dataScope}</th><th>{messages.effectiveWindow}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={7}><TableState title={messages.loadingMembers} loading /></td></tr>
              : loadErrorMessage !== null ? <tr><td colSpan={7}><TableState alert title={messages.membersLoadFailed} description={loadErrorMessage} action={<button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>} /></td></tr>
                : result !== null && result.items.length > 0 ? result.items.map((binding) => {
                  const subtitle = binding.principalUsername
                    ? `${binding.principalUsername} · ${binding.principalId}`
                    : binding.principalId;
                  return <tr key={binding.id}>
                    <td><MemberIdentity name={binding.principalDisplayName ?? binding.principalId} subtitle={subtitle} /></td>
                    <td>{principalLabel(binding.principalKind, messages)}</td>
                    <td><ScopeLabel binding={binding} messages={messages} /></td>
                    <td><span className={`ea-status-badge is-${binding.effect === 'allow' ? 'active' : 'inactive'}`}><i />{binding.effect === 'allow' ? messages.allow : messages.deny}</span></td>
                    <td>{seatAdminRole ? departmentScopeLabel(binding, messages) : dataScopeLabel(binding.dataScopeKind, messages)}</td>
                    <td><EffectiveWindow binding={binding} locale={locale} /></td>
                    <td className="ea-action-cell"><button type="button" aria-label={format(messages.editMemberAction, { member: `${binding.principalDisplayName ?? binding.principalId} (${binding.principalId})` })} disabled={saving || !permissions.canCreateBinding} onClick={() => setDrawer(binding)}>{messages.edit}</button><button type="button" className="is-danger" aria-label={format(messages.removeMemberAction, { member: `${binding.principalDisplayName ?? binding.principalId} (${binding.principalId})` })} disabled={saving || !permissions.canDeleteBinding} onClick={() => setRemoving(binding)}>{messages.removeMember}</button></td>
                  </tr>;
                }) : <tr><td colSpan={7}><TableState title={debouncedKeyword ? messages.noMemberResults : messages.noMembers} description={debouncedKeyword ? messages.noMemberResultsHint : messages.noPrincipalsHint} action={debouncedKeyword ? <button className="ea-button" type="button" onClick={() => setKeyword('')}>{messages.resetFilters}</button> : undefined} /></td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={result?.page ?? page} pageSize={result?.pageSize ?? pageSize} total={result?.total ?? 0} totalLabel={format(messages.totalMembers, { count: formatRoleNumber(locale, result?.total ?? 0) })} loading={loading} interactionDisabled={saving} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
      {drawer !== null ? <RoleBindingDrawer key={drawer === 'create' ? 'create' : drawer.id} binding={drawer === 'create' ? null : drawer} role={role} service={service} {...(organizationPort !== undefined ? { organizationPort } : {})} {...(sessionOrganizationId !== undefined ? { sessionOrganizationId } : {})} {...(sessionLoginScope !== undefined ? { sessionLoginScope } : {})} messages={messages} locale={locale} saving={saving} onClose={() => setDrawer(null)} onSave={save} /> : null}
      {removing !== null ? (
        <AccessibleDialog role="alertdialog" labelledBy={removeTitleId} describedBy={removeDescriptionId} busy={saving} initialFocusRef={cancelRemoveRef} onClose={() => setRemoving(null)}>
          <h2 id={removeTitleId}>{messages.removeMemberTitle}</h2>
          <p id={removeDescriptionId}>{removing.principalId} · {messages.removeMemberHint}</p>
          <div className="ea-drawer-footer">
            <button ref={cancelRemoveRef} className="ea-button" type="button" disabled={saving} onClick={() => setRemoving(null)}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={saving || !permissions.canDeleteBinding} onClick={() => void remove()}>{saving ? messages.removing : messages.confirmRemove}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </section>
  );
}

function RoleBindingDrawer({ binding, role, service, organizationPort, sessionOrganizationId, sessionLoginScope, messages, locale, saving, onClose, onSave }: {
  readonly binding: IamRoleBinding | null;
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly organizationPort?: OrganizationPort;
  readonly sessionOrganizationId?: string | null;
  readonly sessionLoginScope?: 'TENANT' | 'ORGANIZATION';
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onSave: (command: IamRoleBindingCreateCommand) => Promise<void>;
}) {
  const titleId = useId();
  const validationId = useId();
  const principalGroupId = useId();
  const scopeIdInputId = useId();
  const tenantScope = sessionLoginScope === 'TENANT';
  const principalKinds: readonly IamRoleBindingPrincipalKind[] = tenantScope
    ? PRINCIPAL_KINDS.filter((kind) => kind !== 'organization_membership')
    : PRINCIPAL_KINDS;
  const [principalKind, setPrincipalKind] = useState<IamRoleBindingPrincipalKind>(binding?.principalKind ?? (tenantScope ? 'user' : 'organization_membership'));
  const [memberId, setMemberId] = useState(binding?.principalId ?? '');
  const [memberKeyword, setMemberKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [memberPage, setMemberPage] = useState(1);
  const [memberResult, setMemberResult] = useState<IamPageResult<IamRolePrincipalCandidate> | null>(null);
  const [membersLoading, setMembersLoading] = useState(binding === null);
  const [membersFailed, setMembersFailed] = useState(false);
  // A verified ORGANIZATION session can only bind inside its own
  // organization, for organization-owned roles and tenant-level system roles
  // alike; a TENANT session keeps the tenant-level scope for system roles.
  const sessionOrganization = sessionOrganizationId !== undefined
    && sessionOrganizationId !== null
    && sessionOrganizationId.trim().length > 0
    && sessionOrganizationId.trim() !== '0'
    ? sessionOrganizationId.trim()
    : null;
  const pinnedOrganizationId = role.organizationId !== '0' ? role.organizationId : sessionOrganization;
  const organizationScoped = pinnedOrganizationId !== null;
  const [scopeKind, setScopeKind] = useState<IamRoleBindingScopeKind>(binding?.scopeKind ?? (organizationScoped ? 'organization' : 'tenant'));
  const [scopeId, setScopeId] = useState(binding?.scopeId ?? (pinnedOrganizationId ?? (organizationScoped ? '' : '0')));
  const [effect, setEffect] = useState<IamRoleBindingEffect>(binding?.effect ?? 'allow');
  const [dataScopeKind, setDataScopeKind] = useState<IamRoleBindingDataScope>(binding?.dataScopeKind ?? 'scope');
  const [effectiveFrom, setEffectiveFrom] = useState(toDateTimeLocal(binding?.effectiveFrom));
  const [effectiveTo, setEffectiveTo] = useState(toDateTimeLocal(binding?.effectiveTo));
  const [validation, setValidation] = useState<RoleBindingValidation | null>(null);
  // Seat-administrator bindings expose the management scope as the
  // WorkBuddy-style preset (whole enterprise / member department and descendants / specific departments) over the
  // same scopeKind/dataScopeKind fields; a binding whose stored shape is
  // not representable as a preset (self only) keeps the generic selects so
  // saving never silently widens it.
  const seatAdminRole = role.code === ORG_SEAT_ADMIN_ROLE_CODE;
  const initialDepartmentScopePreset = seatAdminRole
    ? departmentScopePresetOf(binding?.scopeKind, binding?.dataScopeKind)
    : null;
  const useDepartmentScopePresets = seatAdminRole && initialDepartmentScopePreset !== null;
  const [departmentScopePreset, setDepartmentScopePreset] = useState<SeatDepartmentScopePreset>(initialDepartmentScopePreset ?? 'all');
  const [departments, setDepartments] = useState<readonly OrganizationDepartment[]>([]);
  const requestId = useRef(0);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const validationMessage = validation === null ? null
    : validation === 'selectMember' ? messages.selectPrincipalHint
      : validation === 'requiredScope' ? messages.requiredScope
        : messages.invalidEffectiveWindow;
  const dataScopes = DATA_SCOPES_BY_SCOPE[scopeKind];

  const applyDepartmentScopePreset = (preset: SeatDepartmentScopePreset): void => {
    setDepartmentScopePreset(preset);
    setValidation(null);
    if (preset === 'all') {
      if (organizationScoped) {
        setScopeKind('organization');
        setScopeId(pinnedOrganizationId ?? '');
        setDataScopeKind('organization');
      } else {
        setScopeKind('tenant');
        setScopeId('0');
        setDataScopeKind('tenant');
      }
      return;
    }
    // A scope identifier carried over from the enterprise-wide preset is an
    // organization id, never a department id; only a department-scoped
    // binding keeps its chosen department across preset switches.
    const wasDepartmentScoped = scopeKind === 'department';
    setScopeKind('department');
    setDataScopeKind(preset === 'ownTree' ? 'department_and_children' : 'department');
    setScopeId((current) => (wasDepartmentScoped && current.trim() !== '0' ? current : ''));
  };

  useEffect(() => {
    if (organizationPort === undefined) return;
    let current = true;
    void organizationPort.listDepartments().then((next) => {
      if (current) setDepartments(next);
    }).catch(() => {
      if (current) setDepartments([]);
    });
    return () => { current = false; };
  }, [organizationPort]);

  useEffect(() => {
    const nextKeyword = memberKeyword.trim();
    if (nextKeyword === debouncedKeyword) return;
    const timer = window.setTimeout(() => { setDebouncedKeyword(nextKeyword); setMemberPage(1); }, 220);
    return () => window.clearTimeout(timer);
  }, [debouncedKeyword, memberKeyword]);

  useEffect(() => {
    if (binding !== null) return;
    setMemberId('');
    setMemberResult(null);
  }, [binding, debouncedKeyword, memberPage, principalKind]);

  const loadMembers = useCallback(async (): Promise<void> => {
    if (binding !== null) return;
    const current = ++requestId.current;
    setMembersLoading(true);
    setMembersFailed(false);
    try {
      const next = await service.listRolePrincipalCandidates(principalKind, { page: memberPage, pageSize: 20, keyword: debouncedKeyword });
      if (current === requestId.current) setMemberResult(next);
    } catch {
      if (current === requestId.current) setMembersFailed(true);
    } finally {
      if (current === requestId.current) setMembersLoading(false);
    }
  }, [binding, debouncedKeyword, memberPage, principalKind, service]);
  useEffect(() => { void loadMembers(); }, [loadMembers]);

  const selectMember = (member: IamRolePrincipalCandidate): void => {
    setMemberId(member.id);
    if (binding === null) {
      if (organizationScoped) {
        setScopeKind('organization');
        setScopeId(pinnedOrganizationId ?? '');
      } else if (member.kind === 'organization_membership' && member.organizationId !== null) {
        setScopeKind('organization');
        setScopeId(member.organizationId);
      } else {
        setScopeKind('tenant');
        setScopeId('0');
      }
      setDataScopeKind('scope');
      if (useDepartmentScopePresets) applyDepartmentScopePreset(departmentScopePreset);
    }
  };

  const changePrincipalKind = (kind: IamRoleBindingPrincipalKind): void => {
    setPrincipalKind(kind);
    setMemberId('');
    setMemberKeyword('');
    setDebouncedKeyword('');
    setMemberPage(1);
    setMemberResult(null);
    if (organizationScoped) {
      setScopeKind('organization');
        setScopeId(pinnedOrganizationId ?? '');
    } else {
      setScopeKind(kind === 'organization_membership' ? 'organization' : 'tenant');
      setScopeId(kind === 'organization_membership' ? '' : '0');
    }
    setDataScopeKind('scope');
    setValidation(null);
    if (useDepartmentScopePresets) applyDepartmentScopePreset(departmentScopePreset);
  };

  const changeScopeKind = (kind: IamRoleBindingScopeKind): void => {
    if (organizationScoped && kind === 'tenant') return;
    setScopeKind(kind);
    setScopeId(kind === 'tenant' ? '0' : scopeId.trim() === '0' ? '' : scopeId);
    if (!DATA_SCOPES_BY_SCOPE[kind].includes(dataScopeKind)) setDataScopeKind('scope');
    setValidation(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (binding === null && memberId.trim().length === 0) { setValidation('selectMember'); return Promise.resolve(); }
    if (scopeKind !== 'tenant' && (scopeId.trim().length === 0 || scopeId.trim() === '0')) { setValidation('requiredScope'); return Promise.resolve(); }
    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) { setValidation('invalidEffectiveWindow'); return Promise.resolve(); }
    setValidation(null);
    return onSave({
      principalKind,
      principalId: memberId.trim(),
      scopeKind,
      scopeId: scopeKind === 'tenant' ? '0' : scopeId.trim(),
      effect,
      dataScopeKind,
      effectiveFrom: effectiveFrom ? new Date(effectiveFrom).toISOString() : null,
      effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
    });
  };

  return (
    <AccessibleDialog className="ea-drawer" overlayClassName="ea-drawer-overlay" labelledBy={titleId} busy={saving} initialFocusRef={searchRef} onClose={onClose}>
        <header className="ea-drawer-header"><div><h2 id={titleId}>{binding === null ? messages.addMember : messages.editMember}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.close} disabled={saving} onClick={onClose}>×</button></header>
        <form className="ea-drawer-form" noValidate onSubmit={(event) => void submit(event)}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{localizedRoleName(role, locale)} · {role.code}</p>
            <p className="ea-drawer-hint">{messages.memberAssignmentHint}</p>
            {validationMessage !== null ? <div id={validationId} className="ea-message is-error" role="alert">{validationMessage}</div> : null}
            {binding === null ? <fieldset id={principalGroupId} className="ea-department-picker" aria-invalid={validation === 'selectMember'} aria-describedby={validation === 'selectMember' ? validationId : undefined}>
              <legend>{messages.principalKind}</legend>
              <p>{messages.selectPrincipalHint}</p>
              <div className="ea-role-principal-kinds">{principalKinds.map((kind) => <label key={kind}><input type="radio" name={`role-principal-${principalGroupId}`} value={kind} checked={principalKind === kind} aria-invalid={validation === 'selectMember'} aria-describedby={validation === 'selectMember' ? validationId : undefined} onChange={() => changePrincipalKind(kind)} />{principalLabel(kind, messages)}</label>)}</div>
              <label className="ea-search-field"><input ref={searchRef} value={memberKeyword} onChange={(event) => setMemberKeyword(event.target.value)} placeholder={messages.searchPrincipalPicker} aria-label={messages.searchPrincipalPicker} />{memberKeyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setMemberKeyword('')}>×</button> : null}</label>
              <div className="ea-role-member-picker">
                {membersLoading ? <TableState title={messages.loadingMembers} loading /> : membersFailed ? <TableState alert title={messages.membersLoadFailed} action={<button className="ea-button" type="button" onClick={() => void loadMembers()}>{messages.retry}</button>} /> : memberResult?.items.length ? memberResult.items.map((member) => <label className="ea-role-member-picker-row" key={member.id}><input type="radio" name={`role-member-${principalGroupId}`} value={member.id} checked={memberId === member.id} onChange={() => selectMember(member)} /><MemberIdentity name={member.displayName} subtitle={member.subtitle} />{member.organizationId !== null ? <span className="ea-muted">{member.organizationId}</span> : null}</label>) : <TableState title={messages.noMemberResults} />}
              </div>
              <MemberPagination page={memberPage} total={memberResult?.total ?? 0} loading={membersLoading} messages={messages} locale={locale} onPage={setMemberPage} />
            </fieldset> : <div className="ea-role-binding-fixed-member"><MemberIdentity name={binding.principalDisplayName ?? binding.principalId} subtitle={`${principalLabel(binding.principalKind, messages)} · ${binding.principalId}`} /><p>{messages.memberFixedHint}</p></div>}
            {useDepartmentScopePresets ? <fieldset className="ea-department-scope-presets">
              <legend>{messages.departmentScopeTitle}<em aria-hidden="true">*</em></legend>
              <div className="ea-role-principal-kinds">{([['all', messages.departmentScopeAll], ['ownTree', messages.departmentScopeOwnTree], ['specific', messages.departmentScopeSpecific]] as const).map(([preset, label]) => <label key={preset}><input type="radio" name={`seat-department-scope-${principalGroupId}`} value={preset} checked={departmentScopePreset === preset} onChange={() => applyDepartmentScopePreset(preset)} />{label}</label>)}</div>
              <p className="ea-role-binding-hint">{messages.departmentScopeHint}</p>
            </fieldset> : null}
            <div className="ea-role-binding-form">
              {!useDepartmentScopePresets ? <>
                <label className="ea-form-field"><span>{messages.scopeKind}</span><select value={scopeKind} onChange={(event) => changeScopeKind(event.target.value as IamRoleBindingScopeKind)}><option value="tenant" disabled={organizationScoped}>{messages.tenantScope}</option><option value="organization">{messages.organizationScope}</option><option value="department">{messages.departmentScope}</option></select></label>
                <label className="ea-form-field"><span>{messages.scopeId}</span><input id={scopeIdInputId} value={scopeId} disabled={scopeKind === 'tenant' || organizationScoped} aria-invalid={validation === 'requiredScope'} aria-describedby={validation === 'requiredScope' ? validationId : undefined} onChange={(event) => setScopeId(event.target.value)} /></label>
              </> : departmentScopePreset !== 'all' ? (organizationPort !== undefined && departments.length > 0
                ? <label className="ea-form-field"><span>{messages.scopeId}</span><select id={scopeIdInputId} value={scopeId} aria-label={messages.selectDepartmentScope} aria-invalid={validation === 'requiredScope'} aria-describedby={validation === 'requiredScope' ? validationId : undefined} onChange={(event) => setScopeId(event.target.value)}><option value="" disabled>{messages.selectDepartmentScope}</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
                : <label className="ea-form-field"><span>{messages.scopeId}</span><input id={scopeIdInputId} value={scopeId} aria-invalid={validation === 'requiredScope'} aria-describedby={validation === 'requiredScope' ? validationId : undefined} onChange={(event) => setScopeId(event.target.value)} /></label>) : null}
              <label className="ea-form-field"><span>{messages.effect}</span><select value={effect} onChange={(event) => setEffect(event.target.value === 'deny' ? 'deny' : 'allow')}><option value="allow">{messages.allow}</option><option value="deny">{messages.deny}</option></select></label>
              {!useDepartmentScopePresets ? <label className="ea-form-field"><span>{messages.dataScope}</span><select value={dataScopeKind} onChange={(event) => setDataScopeKind(event.target.value as IamRoleBindingDataScope)}>{dataScopes.map((value) => <option key={value} value={value}>{dataScopeLabel(value, messages)}</option>)}</select></label> : null}
              <label className="ea-form-field"><span>{messages.effectiveFrom}</span><input type="datetime-local" step={1} value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
              <label className="ea-form-field"><span>{messages.effectiveTo}</span><input type="datetime-local" step={1} value={effectiveTo} aria-invalid={validation === 'invalidEffectiveWindow'} aria-describedby={validation === 'invalidEffectiveWindow' ? validationId : undefined} onChange={(event) => setEffectiveTo(event.target.value)} /></label>
            </div>
            {!useDepartmentScopePresets ? <p className="ea-role-binding-hint">{messages.scopeConstraintHint}</p> : null}
          </div>
          <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={saving} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? messages.saving : messages.save}</button></footer>
        </form>
    </AccessibleDialog>
  );
}

type RoleBindingValidation = 'selectMember' | 'requiredScope' | 'invalidEffectiveWindow';

function MemberPagination({ page, total, loading, messages, locale, onPage }: { readonly page: number; readonly total: number; readonly loading: boolean; readonly messages: RolesMessages; readonly locale: IamLocale; readonly onPage: (page: number) => void }) {
  const pageCount = Math.max(1, Math.ceil(total / 20));
  return <div className="ea-pagination is-compact"><span>{format(messages.totalMembers, { count: formatRoleNumber(locale, total) })}</span><div className="ea-pagination-controls"><button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>{messages.previous}</button><span>{formatRoleNumber(locale, page)} / {formatRoleNumber(locale, pageCount)}</span><button className="ea-button" type="button" disabled={loading || page >= pageCount} onClick={() => onPage(page + 1)}>{messages.next}</button></div></div>;
}

function MemberIdentity({ name, subtitle }: { readonly name: string; readonly subtitle: string }) {
  return <div className="ea-member-identity"><span className="ea-member-avatar">{name.slice(0, 2).toUpperCase()}</span><span><strong>{name}</strong><small>{subtitle}</small></span></div>;
}

function ScopeLabel({ binding, messages }: { readonly binding: IamRoleBinding; readonly messages: RolesMessages }) {
  return <div className="ea-role-member-scope"><span>{scopeKindLabel(binding.scopeKind, messages)}</span><small>{binding.scopeId}</small></div>;
}

function EffectiveWindow({ binding, locale }: { readonly binding: IamRoleBinding; readonly locale: IamLocale }) {
  return <div className="ea-role-member-scope"><span>{formatEffectiveDate(binding.effectiveFrom, locale)}</span><small>{formatEffectiveDate(binding.effectiveTo, locale)}</small></div>;
}

function formatEffectiveDate(value: string | null | undefined, locale: IamLocale): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }).format(date) : '—';
}

function TableState({ title, description, loading = false, alert = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly alert?: boolean; readonly action?: ReactNode }) {
  return <div className={`ea-table-state${loading ? ' is-loading' : ''}`} role={alert ? 'alert' : 'status'}><strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
}

function format(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}


function toDateTimeLocal(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 19);
}

function principalLabel(value: IamRoleBinding['principalKind'], messages: RolesMessages): string {
  if (value === 'organization_membership') return messages.organizationMember;
  if (value === 'user') return messages.user;
  if (value === 'group') return messages.group;
  return messages.serviceAccount;
}

function scopeKindLabel(value: IamRoleBindingScopeKind, messages: RolesMessages): string {
  if (value === 'tenant') return messages.tenantScope;
  if (value === 'organization') return messages.organizationScope;
  return messages.departmentScope;
}

const PRINCIPAL_KINDS: readonly IamRoleBindingPrincipalKind[] = ['organization_membership', 'user', 'group', 'service_account'];
const DATA_SCOPES_BY_SCOPE: Readonly<Record<IamRoleBindingScopeKind, readonly IamRoleBindingDataScope[]>> = {
  tenant: ['scope', 'self', 'department', 'department_and_children', 'organization', 'tenant'],
  organization: ['scope', 'self', 'department', 'department_and_children', 'organization'],
  department: ['scope', 'self', 'department', 'department_and_children'],
};

type SeatDepartmentScopePreset = 'all' | 'ownTree' | 'specific';

/**
 * Maps a stored binding shape onto the seat-administrator management-scope
 * preset the IAM scope resolver derives from it. Returns `null` for shapes
 * no preset represents (self-only data scope) so the drawer keeps the generic
 * selects instead of silently widening the binding on save.
 */
function departmentScopePresetOf(
  scopeKind: IamRoleBindingScopeKind | undefined,
  dataScopeKind: IamRoleBindingDataScope | undefined,
): SeatDepartmentScopePreset | null {
  if (scopeKind === undefined && dataScopeKind === undefined) return 'all';
  if (dataScopeKind === 'department_and_children') return 'ownTree';
  if (dataScopeKind === 'department') return 'specific';
  if (dataScopeKind === 'tenant' || dataScopeKind === 'organization') return 'all';
  if (dataScopeKind === 'scope') return scopeKind === 'department' ? 'specific' : 'all';
  return null;
}

function departmentScopeLabel(binding: IamRoleBinding, messages: RolesMessages): string {
  const preset = departmentScopePresetOf(binding.scopeKind, binding.dataScopeKind);
  if (preset === 'ownTree') return messages.departmentScopeOwnTree;
  if (preset === 'specific') return messages.departmentScopeSpecific;
  if (preset === 'all') return messages.departmentScopeAll;
  return dataScopeLabel(binding.dataScopeKind, messages);
}

function dataScopeLabel(value: IamRoleBindingDataScope, messages: RolesMessages): string {
  if (value === 'scope') return messages.dataScopeSame;
  if (value === 'self') return messages.dataScopeSelf;
  if (value === 'department') return messages.dataScopeDepartment;
  if (value === 'department_and_children') return messages.dataScopeDepartmentTree;
  if (value === 'organization') return messages.dataScopeOrganization;
  return messages.dataScopeTenant;
}
