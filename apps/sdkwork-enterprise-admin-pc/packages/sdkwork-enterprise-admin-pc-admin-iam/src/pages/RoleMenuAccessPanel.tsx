import { useCallback, useEffect, useRef, useState } from 'react';
import { CONSOLE_MENU_HIDDEN_PAGE_IDS, consoleNavigation, type ConsoleMenuVisibilityPolicy } from '@sdkwork/enterprise-admin-pc-core';
import { isPlatformStandardIamRole, type EnterpriseAdminIamService, type IamRole } from '../services/enterpriseAdminIamService.ts';
import type { IamLocale, RoleNotice, RolesMessages } from '../i18n.ts';
import { formatRoleMessage, formatRoleNumber } from './RolePanelPrimitives.tsx';
import {
  roleMenuEntriesToPolicy,
  roleMenuPolicyToEntries,
  summarizeRoleMenuAccess,
  type RoleActionPermissions,
  type RoleNavigationLabels,
  type RolePanelError,
} from './roleWorkspaceModel.ts';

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

interface RoleMenuAccessPanelProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly messages: RolesMessages;
  readonly permissions: RoleActionPermissions;
  readonly navigationLabels: RoleNavigationLabels;
  readonly authorizationRevision?: number;
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

export function RoleMenuAccessPanel({ role, service, locale, messages, permissions, navigationLabels, authorizationRevision = 0, onAuthorizationChange, onNotice, onError }: RoleMenuAccessPanelProps) {
const standard = isPlatformStandardIamRole(role);
 const readOnly = role.organizationId === '0' || standard || role.status === 'disabled';
  const [preview, setPreview] = useState<MenuPreviewState>({ kind: 'loading' });
  const [policyState, setPolicyState] = useState<MenuPolicyState>({ kind: 'loading' });
  const [policyDraft, setPolicyDraft] = useState<ConsoleMenuVisibilityPolicy>({ defaultVisibility: 'locked' });
  const [saving, setSaving] = useState(false);
  const previewRequestId = useRef(0);
  const policyRequestId = useRef(0);
  const skipPreviewRefreshRevision = useRef(false);
  const skipPolicyRefreshRevision = useRef(false);
  const mountedRef = useRef(true);
  const activeRoleRef = useRef(role.id);
  activeRoleRef.current = role.id;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      previewRequestId.current += 1;
      policyRequestId.current += 1;
    };
  }, []);

  const loadPreview = useCallback(async (): Promise<void> => {
    const currentRequest = ++previewRequestId.current;
    setPreview((current) => current.kind === 'ready' ? current : { kind: 'loading' });
    try {
      const codes: string[] = [];
      let page = 1;
      for (;;) {
        const result = await service.listRolePermissions(role.id, { page, pageSize: 100 });
        codes.push(...result.items.map((item) => item.code));
        if (result.items.length === 0 || codes.length >= result.total || page >= 50) break;
        page += 1;
      }
      if (currentRequest !== previewRequestId.current || !mountedRef.current) return;
      setPreview({ kind: 'ready', codes });
    } catch {
      if (currentRequest !== previewRequestId.current || !mountedRef.current) return;
      setPreview({ kind: 'error' });
    }
  }, [role.id, service]);

  const loadPolicy = useCallback(async (): Promise<void> => {
    if (!permissions.canReadMenuPolicy) {
      setPolicyState({ kind: 'error' });
      return;
    }
    const currentRequest = ++policyRequestId.current;
    setPolicyState((current) => current.kind === 'ready' ? current : { kind: 'loading' });
    try {
      const policy = roleMenuEntriesToPolicy((await service.retrieveRoleMenuPolicy(role.id)).entries);
      if (currentRequest !== policyRequestId.current || !mountedRef.current) return;
      setPolicyState({ kind: 'ready', policy });
      setPolicyDraft(policy);
    } catch {
      if (currentRequest !== policyRequestId.current || !mountedRef.current) return;
      setPolicyState({ kind: 'error' });
    }
  }, [permissions.canReadMenuPolicy, role.id, service]);

  useEffect(() => {
    if (skipPreviewRefreshRevision.current) {
      skipPreviewRefreshRevision.current = false;
      return;
    }
    void loadPreview();
  }, [authorizationRevision, loadPreview]);
  useEffect(() => {
    if (skipPolicyRefreshRevision.current) {
      skipPolicyRefreshRevision.current = false;
      return;
    }
    void loadPolicy();
  }, [authorizationRevision, loadPolicy]);

  const savedPolicy = policyState.kind === 'ready' ? policyState.policy : undefined;
  const summary = preview.kind === 'ready' ? summarizeRoleMenuAccess(preview.codes, savedPolicy) : null;
  const policyDirty = savedPolicy !== undefined && canonicalMenuPolicy(policyDraft) !== canonicalMenuPolicy(savedPolicy);

  const savePolicy = async (): Promise<void> => {
    if (readOnly || saving || !permissions.canWriteMenuPolicy) return;
    const saveRoleId = role.id;
    setSaving(true);
    try {
      const saved = await service.replaceRoleMenuPolicy(role.id, roleMenuPolicyToEntries(policyDraft));
      if (!mountedRef.current || activeRoleRef.current !== saveRoleId) return;
      const policy = roleMenuEntriesToPolicy(saved.entries);
      setPolicyState({ kind: 'ready', policy });
      setPolicyDraft(policy);
      onNotice({ key: 'menuPolicySaved' });
      if (onAuthorizationChange !== undefined) {
        skipPreviewRefreshRevision.current = true;
        skipPolicyRefreshRevision.current = true;
        onAuthorizationChange();
      }
    } catch (reason) {
      if (mountedRef.current && activeRoleRef.current === saveRoleId) {
        onError({ kind: 'service', reason, context: 'permissions' });
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const summaryPercent = summary !== null && summary.total > 0 ? Math.round((summary.allowed / summary.total) * 100) : 0;

  return (
    <div className="ea-role-menu-access">
      <section className="ea-role-menu-preview" aria-label={messages.menuPreviewTitle}>
        <header className="ea-role-menu-section-head">
          <div>
            <h3>{messages.menuPreviewTitle}</h3>
          </div>
        </header>
        <p className="ea-role-menu-description">{messages.menuPreviewHint}</p>
        {preview.kind === 'loading' ? <p role="status">{messages.menuPreviewLoading}</p>
          : preview.kind === 'error' ? <p role="alert" className="ea-role-menu-error">{messages.menuPreviewFailed} <button type="button" className="ea-button" onClick={() => void loadPreview()}>{messages.retry}</button></p>
            : summary !== null ? (
              <>
                <div className="ea-role-menu-summary">
                  <p><strong>{formatRoleMessage(messages.menuPreviewSummary, { allowed: formatRoleNumber(locale, summary.allowed), locked: formatRoleNumber(locale, summary.locked) })}</strong></p>
                  <div className="ea-role-menu-progress" role="progressbar" aria-label={messages.menuPreviewTitle} aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.allowed}>
                    <span style={{ width: `${summaryPercent}%` }} />
                  </div>
                </div>
                <dl className="ea-role-menu-preview-groups">
                  {summary.groups.map((group) => (
                    <div key={group.groupId} className="ea-role-menu-preview-group">
                      <dt>
                        <span>{navigationLabels.groups?.[group.groupId] ?? group.groupId}</span>
                        {' '}
                        <small>({formatRoleNumber(locale, group.allowedPageIds.length)}/{formatRoleNumber(locale, group.total)})</small>
                      </dt>
                      <dd>{group.allowedPageIds.map((pageId) => navigationLabels.pages?.[pageId] ?? pageId).join(', ') || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
      </section>

      <section className="ea-role-menu-policy" aria-label={messages.menuPolicyTitle}>
        <header className="ea-role-menu-section-head">
          <div>
            <h3>{messages.menuPolicyTitle}</h3>
          </div>
        </header>
        <p className="ea-role-menu-description">{messages.menuPolicyHint}</p>
        {policyState.kind === 'loading' ? <p role="status">{messages.menuPreviewLoading}</p>
          : policyState.kind === 'error' ? (
            <p role="alert" className="ea-role-menu-error">
              {permissions.canReadMenuPolicy ? messages.menuPolicyLoadFailed : messages.rolePermissionDenied}
              {permissions.canReadMenuPolicy ? <button type="button" className="ea-button" onClick={() => void loadPolicy()}>{messages.retry}</button> : null}
            </p>
          ) : (
            <>
              <div className="ea-role-menu-policy-default">
                <label>
                  <span>{messages.menuPolicyDefault}</span>
                  <select aria-label={messages.menuPolicyDefault} value={policyDraft.defaultVisibility} disabled={readOnly || saving || !permissions.canWriteMenuPolicy} onChange={(event) => setPolicyDraft((current) => ({ ...current, defaultVisibility: event.target.value === 'hidden' ? 'hidden' : 'locked' }))}>
                    <option value="locked">{messages.menuPolicyLocked}</option>
                    <option value="hidden">{messages.menuPolicyHidden}</option>
                  </select>
                </label>
              </div>
              <div className="ea-role-menu-policy-groups">
                {consoleNavigation.map((group) => {
                  const groupLabel = navigationLabels.groups?.[group.id] ?? group.label;
                  const groupChoice = policyDraft.groups?.[group.id] ?? 'auto';
                  const visiblePages = group.children.filter((entry) => !CONSOLE_MENU_HIDDEN_PAGE_IDS.has(entry.id));
                  return (
                    <section key={group.id} className="ea-role-menu-policy-group" aria-label={groupLabel}>
                      <div className="ea-role-menu-policy-group-head">
                        <h4>{groupLabel}</h4>
                        <select aria-label={formatRoleMessage(messages.menuPolicyGroupVisibility, { group: groupLabel })} value={groupChoice} disabled={readOnly || saving || !permissions.canWriteMenuPolicy} onChange={(event) => setPolicyDraft((current) => {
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
                        {visiblePages.map((entry) => {
                          const pageLabel = navigationLabels.pages?.[entry.id] ?? entry.label;
                          return (
                            <div key={entry.id} className="ea-role-menu-policy-page">
                              <label>
                                <span>{pageLabel}</span>
                                <select aria-label={formatRoleMessage(messages.menuPolicyPageVisibility, { page: pageLabel })} value={policyDraft.pages?.[entry.id] ?? 'auto'} disabled={readOnly || saving || !permissions.canWriteMenuPolicy} onChange={(event) => setPolicyDraft((current) => {
                                  const pages = { ...current.pages };
                                  if (event.target.value === 'auto') delete pages[entry.id];
                                  else pages[entry.id] = event.target.value === 'hidden' ? 'hidden' : 'locked';
                                  return { ...current, pages };
                                })}>
                                  <option value="auto">{messages.menuPolicyAuto}</option>
                                  <option value="locked">{messages.menuPolicyLocked}</option>
                                  <option value="hidden">{messages.menuPolicyHidden}</option>
                                </select>
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
              <footer className="ea-role-menu-policy-footer">
                <span>{policyDirty ? messages.menuPolicyUnsaved : messages.menuPolicyNoChanges}</span>
                <button type="button" className="ea-button is-primary" disabled={readOnly || saving || !policyDirty || !permissions.canWriteMenuPolicy} onClick={() => void savePolicy()}>{saving ? messages.saving : messages.menuPolicySave}</button>
              </footer>
            </>
          )}
      </section>
    </div>
  );
}
