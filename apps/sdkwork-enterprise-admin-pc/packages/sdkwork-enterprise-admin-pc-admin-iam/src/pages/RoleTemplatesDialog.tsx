import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  EnterpriseAdminIamService,
  IamRoleTemplate,
  IamRoleTemplateApplyResult,
} from '../services/enterpriseAdminIamService.ts';
import { rolesMessagesFor, type IamLocale } from '../i18n.ts';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { formatRoleMessage, toErrorMessage } from './RolePanelPrimitives.tsx';
import { showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';

interface RoleTemplatesDialogProps {
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
  readonly canApply: boolean;
  readonly onClose: () => void;
  readonly onApplied: (result: IamRoleTemplateApplyResult) => void;
}

function sanitizePatterns(patterns: readonly string[]): readonly string[] {
  return patterns.filter((pattern) => pattern.trim().length > 0);
}

/**
 * Industry role template picker.
 *
 * Mirrors the organization console's department-initialization dialog: the
 * template catalog is read live from the IAM backend (never bundled), the
 * operator previews the role/permission plan, and applying it runs
 * server-side so role creation, localized labels and permission grants stay
 * one atomic and idempotent operation.
 */
export function RoleTemplatesDialog({ service, locale, canApply, onClose, onApplied }: RoleTemplatesDialogProps) {
  const messages = rolesMessagesFor(locale);
  const zh = locale === 'zh-CN';
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [templates, setTemplates] = useState<readonly IamRoleTemplate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [industryKey, setIndustryKey] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [applying, setApplying] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<IamRoleTemplateApplyResult | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setFailed(false);
    try {
      setTemplates(await service.listRoleTemplates());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void load();
  }, [load]);

  const list = templates ?? [];
  const industries = useMemo(() => {
    const seen = new Map<string, string>();
    for (const template of list) {
      if (!seen.has(template.industryCode)) {
        seen.set(template.industryCode, (zh ? template.industryName : template.industryNameEn) || template.industryName);
      }
    }
    return [...seen.entries()].map(([code, label]) => ({ code, label }));
  }, [list, zh]);

  const query = keyword.trim().toLowerCase();
  const filtered = list.filter((template) => {
    if (industryKey !== null && template.industryCode !== industryKey) return false;
    if (query.length === 0) return true;
    return [template.name, template.nameEn, template.industryName, template.industryNameEn, template.description, template.descriptionEn]
      .some((value) => value.toLowerCase().includes(query));
  });

  useEffect(() => {
    if (filtered.length === 0) {
      if (selectedId.length > 0) setSelectedId('');
      return;
    }
    if (!filtered.some((template) => template.id === selectedId)) setSelectedId(filtered[0]!.id);
  }, [filtered, selectedId]);

  const selected = filtered.find((template) => template.id === selectedId) ?? null;
  const busy = applying || result !== null;

  const close = (): void => {
    if (applying) return;
    onClose();
  };

  const apply = async (): Promise<void> => {
    if (selected === null || applying || result !== null || !canApply) return;
    setApplying(true);
    setErrorText(null);
    try {
      const applied = await service.applyRoleTemplate(selected.id);
      setResult(applied);
      showSuccessToast(formatRoleMessage(messages.roleTemplateApplied, {
        created: number(applied.created.length),
        existing: number(applied.existing.length),
        grants: number(applied.permissionGrants),
      }));
      onApplied(applied);
    } catch (reason) {
      setErrorText(toErrorMessage(reason, messages, 'role'));
    } finally {
      setApplying(false);
    }
  };

  const number = (value: number): string => new Intl.NumberFormat(locale).format(value);

  return (
    <AccessibleDialog
      className="ea-drawer ea-role-template-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      busy={applying}
      initialFocusRef={closeRef}
      onClose={close}
    >
      <header className="ea-drawer-header">
        <div><h2 id={titleId}>{messages.roleTemplatesTitle}</h2></div>
        <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={applying} onClick={close}>×</button>
      </header>
      <div className="ea-drawer-body">
        <p className="ea-drawer-hint">{messages.roleTemplatesDescription}</p>
        {errorText !== null ? <div className="ea-message is-error" role="alert">{errorText}</div> : null}
        {loading && templates === null ? (
          <div className="ea-table-state" role="status">{messages.loadingRoleTemplates}</div>
        ) : failed && templates === null ? (
          <div className="ea-message is-error" role="alert">
            <span>{messages.loadRoleTemplatesFailed}</span>
            <button className="ea-button" type="button" onClick={() => void load()}>{messages.retry}</button>
          </div>
        ) : list.length === 0 ? (
          <div className="ea-table-state">{messages.noRoleTemplates}</div>
        ) : (
          <>
            <div className="ea-dept-template-toolbar">
              <label className="ea-search-field">
                <input
                  value={keyword}
                  disabled={busy}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder={messages.searchRoleTemplates}
                  aria-label={messages.searchRoleTemplates}
                />
                {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} disabled={busy} onClick={() => setKeyword('')}>×</button> : null}
              </label>
              <div className="ea-dept-template-filters" role="group" aria-label={messages.allIndustries}>
                <button type="button" className={`ea-dept-template-chip${industryKey === null ? ' is-active' : ''}`} aria-pressed={industryKey === null} disabled={busy} onClick={() => setIndustryKey(null)}>{messages.allIndustries}</button>
                {industries.map((industry) => (
                  <button
                    key={industry.code}
                    type="button"
                    className={`ea-dept-template-chip${industryKey === industry.code ? ' is-active' : ''}`}
                    aria-pressed={industryKey === industry.code}
                    disabled={busy}
                    onClick={() => setIndustryKey(industry.code)}
                  >
                    {industry.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="ea-dept-template-layout">
              <div className="ea-dept-template-cards">
                {filtered.map((template) => {
                  const isSelected = selected?.id === template.id;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      className={`ea-dept-template-card${isSelected ? ' is-selected' : ''}`}
                      aria-pressed={isSelected}
                      disabled={busy}
                      onClick={() => setSelectedId(template.id)}
                    >
                      <span className="ea-dept-template-card-head">
                        <strong>{zh ? template.name : template.nameEn || template.name}</strong>
                        <span className="ea-dept-template-industry">{zh ? template.industryName : template.industryNameEn || template.industryName}</span>
                      </span>
                      <span className="ea-dept-template-card-desc">{zh ? template.description : template.descriptionEn || template.description}</span>
                      <span className="ea-dept-template-card-stats">
                        {formatRoleMessage(messages.roleTemplateRoles, { count: number(template.items.length) })}
                      </span>
                    </button>
                  );
                })}
                {filtered.length === 0 ? (
                  <div className="ea-dept-template-empty">
                    <span>{messages.noRoleTemplatesFound}</span>
                    <button type="button" className="ea-text-button" disabled={busy} onClick={() => { setKeyword(''); setIndustryKey(null); }}>{messages.resetFilters}</button>
                  </div>
                ) : null}
              </div>
              <aside className="ea-dept-template-preview" aria-label={messages.roleTemplatePreview}>
                <h3>{messages.roleTemplatePreview}</h3>
                {selected === null ? (
                  <p className="ea-settings-hint">{messages.roleTemplateEmptySelection}</p>
                ) : (
                  <>
                    <p className="ea-settings-hint">{messages.roleTemplatePatternHint}</p>
                    <ul className="ea-role-template-plan">
                      {selected.items.map((item) => (
                        <li key={item.roleCode}>
                          <div>
                            <strong>{zh ? item.name : item.nameEn || item.name}</strong>
                            <code>{item.roleCode}</code>
                          </div>
                          <div className="ea-dept-template-filters">
                            {sanitizePatterns(item.permissionPatterns).slice(0, 12).map((pattern) => (
                              <span key={pattern} className="ea-dept-template-chip">{pattern}</span>
                            ))}
                            {item.permissionPatterns.length > 12 ? <span className="ea-dept-template-chip">+{number(item.permissionPatterns.length - 12)}</span> : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
      <footer className="ea-drawer-footer">
        <span role="status">
          {applying ? messages.applyingRoleTemplate : selected === null ? '' : formatRoleMessage(messages.roleTemplateRoles, { count: number(selected.items.length) })}
        </span>
        <div>
          <button className="ea-button" type="button" disabled={applying} onClick={close}>{messages.cancel}</button>
          <button
            className="ea-button is-primary"
            type="button"
            disabled={applying || !canApply || result !== null || selected === null}
            onClick={() => void apply()}
          >
            {applying ? messages.applyingRoleTemplate : messages.applyRoleTemplate}
          </button>
        </div>
      </footer>
    </AccessibleDialog>
  );
}
