import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SkillsLocale, SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsService,
  type EnterprisePublicMarketSkill,
  type EnterprisePublicMarketSkillsPage,
  type EnterpriseSkillPackage,
} from '../services/enterpriseAdminSkillsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import '../pages/skills.css';
import './skillPickerDialog.css';

export interface PublicSkillMarketDialogProps {
  readonly service: Pick<
    EnterpriseAdminSkillsService,
    'listPublicMarketSkills' | 'importPublicMarketSkill'
  >;
  readonly locale: SkillsLocale;
  readonly messages: SkillsMessages;
  /** Resolves one served category code to the caller's localized name. */
  readonly categoryName: (categoryCode: string) => string;
  /** Maps a service failure to the page's localized copy. */
  readonly describeError: (reason: unknown) => string;
  readonly onClose: () => void;
  /** Called with the created organization packages once each import commits. */
  readonly onImported: (created: readonly EnterpriseSkillPackage[]) => void;
}

const PUBLIC_MARKET_PAGE_SIZE = 10;

/** Two-character tile glyph, mirroring the member client's storefront card. */
function tileInitials(name: string): string {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
}

/** Stable tile tone (one of six theme washes) hashed from the skill name. */
function tileTone(name: string): number {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}

function formatDate(value: string, locale: string): string {
  if (value.trim().length === 0) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/**
 * Public-market import picker (`marketplace.public.list` /
 * `marketplace.public.import`): the shared tenant-global and platform-global
 * tiers a `TENANT` login manages, readable under either login scope. Rendered
 * as the same data table as the skill list (checkbox column + per-row import)
 * so operators can tick several public skills and import them at once; each
 * selected skill is cloned into the caller's organization while the public
 * original is never mutated. A `TENANT` login can browse but the import is
 * rejected server-side with the organization-scope message.
 */
export function PublicSkillMarketDialog({
  service,
  locale,
  messages,
  categoryName,
  describeError,
  onClose,
  onImported,
}: PublicSkillMarketDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterprisePublicMarketSkillsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const busy = importing;
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  // The parent passes fresh closures per render; the load effect reads them
  // through refs so a parent rerender never restarts the fetch.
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
    service.listPublicMarketSkills({
      page,
      pageSize: PUBLIC_MARKET_PAGE_SIZE,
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
  const pageIds = items.map((skill) => skill.packageId);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const somePageSelected = !allPageSelected && pageIds.some((id) => selectedIds.includes(id));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const totalPages = result === null
    ? 1
    : Math.max(1, Math.ceil(result.total / result.pageSize));

  const toggleSkill = (packageId: string): void => {
    if (busy) return;
    setSelectedIds((current) => current.includes(packageId)
      ? current.filter((id) => id !== packageId)
      : [...current, packageId]);
  };

  const togglePage = (): void => {
    if (busy || pageIds.length === 0) return;
    setSelectedIds((current) => allPageSelected
      ? current.filter((id) => !pageIds.includes(id))
      : [...new Set([...current, ...pageIds])]);
  };

  const importErrorMessage = (reason: unknown): string => {
    if (reason instanceof EnterpriseAdminSkillsServiceError) {
      if (reason.code === 'ORGANIZATION_SCOPE_REQUIRED') {
        return messages.publicImportRequiresOrganization;
      }
      if (reason.code === 'CONFLICT') {
        return messages.publicSkillAlreadyInOrganization;
      }
    }
    return describeError(reason);
  };

  const importSkills = async (sourceIds: readonly string[]): Promise<void> => {
    if (busy || sourceIds.length === 0) return;
    setImporting(true);
    setImportError(null);
    const created: EnterpriseSkillPackage[] = [];
    const importedSourceIds: string[] = [];
    try {
      for (const sourceId of sourceIds) {
        const packageRecord = await service.importPublicMarketSkill(sourceId);
        created.push(packageRecord);
        importedSourceIds.push(sourceId);
      }
      onImported(created);
      onClose();
    } catch (reason) {
      // A partially completed batch is still reported so the page refreshes
      // its inventory; the failing remainder stays visible with the error.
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
    void importSkills(selectedIds);
  };

  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const columnCount = 6;

  return (
    <div
      className="ea-overlay ea-skill-picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section
        ref={dialogRef}
        className="ea-modal ea-public-market-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="ea-modal-header">
          <h2 id={titleId}>{messages.publicMarketTitle}</h2>
          <button
            ref={closeRef}
            className="ea-icon-button"
            type="button"
            aria-label={messages.close}
            disabled={busy}
            onClick={onClose}
          >×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-public-market-body">
            <p className="ea-muted ea-public-market-hint">{messages.publicMarketHint}</p>
            <label className="ea-search-field ea-public-market-search">
              <input
                value={keyword}
                disabled={busy}
                placeholder={messages.search}
                aria-label={messages.search}
                onChange={(event) => {
                  setKeyword(event.target.value);
                }}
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
            {importError !== null ? (
              <div className="ea-message is-error" role="alert"><p>{importError}</p></div>
            ) : null}
            <div className="ea-table-scroll ea-public-market-table-scroll">
              <table className="ea-table ea-public-market-table">
                <caption className="ea-sr-only">{messages.publicMarketTitle}</caption>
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
                    <th>{messages.name}</th>
                    <th>{messages.category}</th>
                    <th>{messages.publicMarketSource}</th>
                    <th>{messages.updatedAt}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && result === null ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state" role="status">
                          <span className="ea-loading-dot" />
                          <strong>{messages.loading}</strong>
                        </div>
                      </td>
                    </tr>
                  ) : loadError !== null ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state" role="alert">
                          <strong>{messages.publicMarketLoadFailed}</strong>
                          <p>{loadError}</p>
                          <button
                            className="ea-button"
                            type="button"
                            disabled={busy}
                            onClick={() => setRevision((value) => value + 1)}
                          >{messages.retry}</button>
                        </div>
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state">
                          <strong>{appliedKeyword.length > 0 ? messages.noResults : messages.publicMarketEmpty}</strong>
                          {appliedKeyword.length === 0 ? <p>{messages.publicMarketEmptyHint}</p> : null}
                        </div>
                      </td>
                    </tr>
                  ) : items.map((skill: EnterprisePublicMarketSkill) => {
                    const checked = selectedIds.includes(skill.packageId);
                    return (
                      <tr
                        key={skill.packageId}
                        className={`ea-public-market-row${checked ? ' is-selected' : ''}`}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (target.closest('input,button,a,label') !== null) return;
                          toggleSkill(skill.packageId);
                        }}
                      >
                        <td className="ea-public-market-check">
                          <input
                            type="checkbox"
                            aria-label={formatMessage(messages.publicMarketSelectSkill, { name: skill.name })}
                            checked={checked}
                            disabled={busy}
                            onChange={() => toggleSkill(skill.packageId)}
                            onClick={(event) => event.stopPropagation()}
                          />
                        </td>
                        <td>
                          <span className="ea-skills-identity">
                            <span
                              className="ea-skills-storefront-tile"
                              data-tone={tileTone(skill.name)}
                              aria-hidden="true"
                            >{tileInitials(skill.name)}</span>
                            <span className="ea-skills-name">
                              <strong>{skill.name}</strong>
                              <small title={skill.skillKey}>{messages.code} {skill.skillKey || skill.id}</small>
                            </span>
                          </span>
                        </td>
                        <td>
                          <span className="ea-cell-truncate" title={skill.categories.map(categoryName).join(', ')}>
                            {skill.categories.length > 0
                              ? skill.categories.map(categoryName).join(', ')
                              : messages.uncategorized}
                          </span>
                        </td>
                        <td>
                          <span className="ea-status-badge is-active">
                            <i />{skill.sourceScope === 'platform'
                              ? messages.publicSkillSourcePlatform
                              : messages.publicSkillSourceTenant}
                          </span>
                        </td>
                        <td>
                          <time dateTime={skill.updatedAt}>{formatDate(skill.updatedAt, locale)}</time>
                        </td>
                        <td className="ea-action-cell">
                          <button
                            className="ea-text-button"
                            type="button"
                            disabled={busy}
                            onClick={(event) => {
                              event.stopPropagation();
                              void importSkills([skill.packageId]);
                            }}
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
              <button
                className="ea-button"
                type="button"
                aria-label={messages.previousPage}
                disabled={busy || loading || page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >‹</button>
              <button
                className="ea-button"
                type="button"
                aria-label={messages.nextPage}
                disabled={busy || loading || page >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              >›</button>
              <button
                className="ea-button is-primary"
                type="submit"
                disabled={busy || loading || selectedIds.length === 0}
              >{busy ? messages.publicSkillImporting : messages.publicMarketImportSelected}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
