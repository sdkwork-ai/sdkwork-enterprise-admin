import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SkillsLocale, SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsService,
  type EnterprisePublicMarketCategoriesPage,
  type EnterprisePublicMarketCategory,
  type EnterpriseSkillCategory,
} from '../services/enterpriseAdminSkillsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import '../pages/skills.css';
import './skillPickerDialog.css';

export interface PublicCategoryMarketDialogProps {
  readonly service: Pick<
    EnterpriseAdminSkillsService,
    'listPublicMarketCategories' | 'importPublicMarketCategory'
  >;
  readonly locale: SkillsLocale;
  readonly messages: SkillsMessages;
  readonly describeError: (reason: unknown) => string;
  readonly onClose: () => void;
  readonly onImported: (created: readonly EnterpriseSkillCategory[]) => void;
}

const PAGE_SIZE = 10;

/**
 * Public-market category import picker (`skillCategories.public.list` /
 * `skillCategories.public.import`): the shared tenant-global and
 * platform-global tiers a `TENANT` login manages, readable under either login
 * scope. Rendered as a checkbox column table so several public categories can
 * be imported into the current organization at once.
 */
export function PublicCategoryMarketDialog({
  service,
  locale,
  messages,
  describeError,
  onClose,
  onImported,
}: PublicCategoryMarketDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterprisePublicMarketCategoriesPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const busy = importing;
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    service.listPublicMarketCategories({
      page,
      pageSize: PAGE_SIZE,
      ...(appliedKeyword.length > 0 ? { keyword: appliedKeyword } : {}),
      signal: controller.signal,
    })
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setResult(loaded);
        setPage(loaded.page);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(describeErrorRef.current(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [service, page, appliedKeyword, revision]);

  const items = result?.items ?? [];
  const pageIds = items.map((category) => category.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const somePageSelected = !allPageSelected && pageIds.some((id) => selectedIds.includes(id));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const totalPages = result === null ? 1 : Math.max(1, Math.ceil(result.total / result.pageSize));
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);

  const toggleCategory = (id: string): void => {
    if (busy) return;
    setSelectedIds((current) => current.includes(id)
      ? current.filter((entry) => entry !== id)
      : [...current, id]);
  };

  const togglePage = (): void => {
    if (busy || pageIds.length === 0) return;
    setSelectedIds((current) => allPageSelected
      ? current.filter((id) => !pageIds.includes(id))
      : [...new Set([...current, ...pageIds])]);
  };

  const importErrorMessage = (reason: unknown): string => {
    if (reason instanceof EnterpriseAdminSkillsServiceError) {
      if (reason.code === 'ORGANIZATION_SCOPE_REQUIRED') return messages.publicImportRequiresOrganization;
      if (reason.code === 'CONFLICT') return messages.publicCategoryAlreadyInOrganization;
    }
    return describeError(reason);
  };

  const importCategories = async (sourceIds: readonly string[]): Promise<void> => {
    if (busy || sourceIds.length === 0) return;
    setImporting(true);
    setImportError(null);
    const created: EnterpriseSkillCategory[] = [];
    const importedSourceIds: string[] = [];
    try {
      for (const sourceId of sourceIds) {
        created.push(await service.importPublicMarketCategory(sourceId));
        importedSourceIds.push(sourceId);
      }
      onImported(created);
      onClose();
    } catch (reason) {
      if (created.length > 0) {
        onImported(created);
        setSelectedIds((current) => current.filter((id) => !importedSourceIds.includes(id)));
        setRevision((value) => value + 1);
      }
      setImportError(importErrorMessage(reason));
    } finally {
      setImporting(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void importCategories(selectedIds);
  };

  const columnCount = 6;

  return (
    <div
      className="ea-overlay ea-skill-picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-modal ea-public-market-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{messages.publicCategoryTitle}</h2>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-public-market-body">
            <p className="ea-muted ea-public-market-hint">{messages.publicCategoryHint}</p>
            <label className="ea-search-field ea-public-market-search">
              <input
                value={keyword}
                disabled={busy}
                placeholder={messages.search}
                aria-label={messages.search}
                onChange={(event) => { setKeyword(event.target.value); }}
              />
              {keyword ? (
                <button
                  type="button"
                  aria-label={messages.resetFilters}
                  disabled={busy}
                  onClick={() => {
                    appliedKeywordRef.current = '';
                    setKeyword('');
                    setAppliedKeyword('');
                    setPage(1);
                  }}
                >×</button>
              ) : null}
            </label>
            {importError !== null ? <div className="ea-message is-error" role="alert"><p>{importError}</p></div> : null}
            <div className="ea-table-scroll ea-public-market-table-scroll">
              <table className="ea-table ea-public-market-table">
                <caption className="ea-sr-only">{messages.publicCategoryTitle}</caption>
                <thead>
                  <tr>
                    <th className="ea-public-market-check">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label={messages.publicMarketSelectAll}
                        checked={allPageSelected}
                        disabled={busy || loading || items.length === 0}
                        onChange={togglePage}
                      />
                    </th>
                    <th>{messages.categories}</th>
                    <th>{messages.categoryTypeLabel}</th>
                    <th>{messages.publicMarketSource}</th>
                    <th>{messages.status}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && result === null ? (
                    <tr><td colSpan={columnCount}><div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr>
                  ) : loadError !== null ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state" role="alert">
                          <strong>{messages.publicCategoryLoadFailed}</strong>
                          <p>{loadError}</p>
                          <button className="ea-button" type="button" disabled={busy} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                        </div>
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state">
                          <strong>{appliedKeyword.length > 0 ? messages.noResults : messages.publicCategoryEmpty}</strong>
                          {appliedKeyword.length === 0 ? <p>{messages.publicCategoryEmptyHint}</p> : null}
                        </div>
                      </td>
                    </tr>
                  ) : items.map((category: EnterprisePublicMarketCategory) => {
                    const checked = selectedIds.includes(category.id);
                    return (
                      <tr
                        key={category.id}
                        className={`ea-public-market-row${checked ? ' is-selected' : ''}`}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (target.closest('input,button,a,label') !== null) return;
                          toggleCategory(category.id);
                        }}
                      >
                        <td className="ea-public-market-check">
                          <input
                            type="checkbox"
                            aria-label={formatMessage(messages.publicMarketSelectSkill, { name: category.name })}
                            checked={checked}
                            disabled={busy}
                            onChange={() => toggleCategory(category.id)}
                            onClick={(event) => event.stopPropagation()}
                          />
                        </td>
                        <td>
                          <span className="ea-table-title">
                            <strong>{category.name}</strong>
                            <small title={category.code}>{category.code}</small>
                          </span>
                        </td>
                        <td>{category.categoryType === 'skills_collection' ? messages.categoryTypeCollection : messages.categoryTypeMarket}</td>
                        <td>
                          <span className="ea-status-badge is-active">
                            <i />{category.sourceScope === 'platform' ? messages.publicSkillSourcePlatform : messages.publicSkillSourceTenant}
                          </span>
                        </td>
                        <td>
                          <span className={`ea-status-badge is-${category.active ? 'active' : 'inactive'}`}>
                            <i />{category.active ? messages.statusActive : messages.statusDisabled}
                          </span>
                        </td>
                        <td className="ea-action-cell">
                          <button
                            className="ea-text-button"
                            type="button"
                            disabled={busy}
                            onClick={(event) => { event.stopPropagation(); void importCategories([category.id]); }}
                          >{busy ? messages.publicSkillImporting : messages.publicSkillImport}</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-skill-picker-summary" aria-live="polite">
              {formatMessage(messages.pickerSelectedCount, { count: selectedIds.length })}
              {result !== null
                ? ` · ${formatMessage(messages.records, { total: formatNumber(result.total) })} · ${formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`
                : ''}
            </span>
            <div>
              <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={busy || loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button>
              <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={busy || loading || page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>›</button>
              <button className="ea-button is-primary" type="submit" disabled={busy || loading || selectedIds.length === 0}>{busy ? messages.publicSkillImporting : messages.publicMarketImportSelected}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
