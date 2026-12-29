import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SkillsLocale, SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsService,
  type EnterpriseFeaturedShelf,
  type EnterprisePublicMarketFeaturedShelf,
  type EnterprisePublicMarketFeaturedShelvesPage,
} from '../services/enterpriseAdminSkillsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import '../pages/skills.css';
import './skillPickerDialog.css';

export interface PublicFeaturedShelfMarketDialogProps {
  readonly service: Pick<
    EnterpriseAdminSkillsService,
    'listPublicMarketFeaturedShelves' | 'importPublicMarketFeaturedShelf'
  >;
  readonly locale: SkillsLocale;
  readonly messages: SkillsMessages;
  readonly describeError: (reason: unknown) => string;
  readonly onClose: () => void;
  readonly onImported: (created: readonly EnterpriseFeaturedShelf[]) => void;
}

const PAGE_SIZE = 10;

/**
 * Public-market featured shelf import picker
 * (`featuredShelves.public.list` / `featuredShelves.public.import`): the
 * tenant-global shelves a `TENANT` login curates, readable under either login
 * scope. Selecting a shelf clones it (and any public member packages it needs)
 * into the caller's organization; the public original is never mutated.
 */
export function PublicFeaturedShelfMarketDialog({
  service,
  locale,
  messages,
  describeError,
  onClose,
  onImported,
}: PublicFeaturedShelfMarketDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterprisePublicMarketFeaturedShelvesPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCodes, setSelectedCodes] = useState<readonly string[]>([]);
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
    service.listPublicMarketFeaturedShelves({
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
  const pageCodes = items.map((shelf) => shelf.shelfCode);
  const allPageSelected = pageCodes.length > 0 && pageCodes.every((code) => selectedCodes.includes(code));
  const somePageSelected = !allPageSelected && pageCodes.some((code) => selectedCodes.includes(code));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const totalPages = result === null ? 1 : Math.max(1, Math.ceil(result.total / result.pageSize));
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);

  const toggleShelf = (code: string): void => {
    if (busy) return;
    setSelectedCodes((current) => current.includes(code)
      ? current.filter((entry) => entry !== code)
      : [...current, code]);
  };

  const togglePage = (): void => {
    if (busy || pageCodes.length === 0) return;
    setSelectedCodes((current) => allPageSelected
      ? current.filter((code) => !pageCodes.includes(code))
      : [...new Set([...current, ...pageCodes])]);
  };

  const importErrorMessage = (reason: unknown): string => {
    if (reason instanceof EnterpriseAdminSkillsServiceError) {
      if (reason.code === 'ORGANIZATION_SCOPE_REQUIRED') return messages.publicImportRequiresOrganization;
      if (reason.code === 'CONFLICT') return messages.publicFeaturedAlreadyInOrganization;
    }
    return describeError(reason);
  };

  const importShelves = async (sourceCodes: readonly string[]): Promise<void> => {
    if (busy || sourceCodes.length === 0) return;
    setImporting(true);
    setImportError(null);
    const created: EnterpriseFeaturedShelf[] = [];
    const importedSourceCodes: string[] = [];
    try {
      for (const sourceCode of sourceCodes) {
        created.push(await service.importPublicMarketFeaturedShelf(sourceCode));
        importedSourceCodes.push(sourceCode);
      }
      onImported(created);
      onClose();
    } catch (reason) {
      if (created.length > 0) {
        onImported(created);
        setSelectedCodes((current) => current.filter((code) => !importedSourceCodes.includes(code)));
        setRevision((value) => value + 1);
      }
      setImportError(importErrorMessage(reason));
    } finally {
      setImporting(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void importShelves(selectedCodes);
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
          <h2 id={titleId}>{messages.publicFeaturedTitle}</h2>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-public-market-body">
            <p className="ea-muted ea-public-market-hint">{messages.publicFeaturedHint}</p>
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
                <caption className="ea-sr-only">{messages.publicFeaturedTitle}</caption>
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
                    <th>{messages.shelfTitle}</th>
                    <th>{messages.shelfKind}</th>
                    <th>{messages.shelfMembers}</th>
                    <th>{messages.publicMarketSource}</th>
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
                          <strong>{messages.publicFeaturedLoadFailed}</strong>
                          <p>{loadError}</p>
                          <button className="ea-button" type="button" disabled={busy} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                        </div>
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state">
                          <strong>{appliedKeyword.length > 0 ? messages.noResults : messages.publicFeaturedEmpty}</strong>
                          {appliedKeyword.length === 0 ? <p>{messages.publicFeaturedEmptyHint}</p> : null}
                        </div>
                      </td>
                    </tr>
                  ) : items.map((shelf: EnterprisePublicMarketFeaturedShelf) => {
                    const checked = selectedCodes.includes(shelf.shelfCode);
                    return (
                      <tr
                        key={shelf.shelfCode}
                        className={`ea-public-market-row${checked ? ' is-selected' : ''}`}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (target.closest('input,button,a,label') !== null) return;
                          toggleShelf(shelf.shelfCode);
                        }}
                      >
                        <td className="ea-public-market-check">
                          <input
                            type="checkbox"
                            aria-label={formatMessage(messages.publicMarketSelectSkill, { name: shelf.title })}
                            checked={checked}
                            disabled={busy}
                            onChange={() => toggleShelf(shelf.shelfCode)}
                            onClick={(event) => event.stopPropagation()}
                          />
                        </td>
                        <td>
                          <span className="ea-table-title">
                            <strong>{shelf.title}</strong>
                            <small title={shelf.shelfCode}>{shelf.shelfCode}</small>
                          </span>
                        </td>
                        <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                        <td>{formatNumber(shelf.items.length)}</td>
                        <td>
                          <span className="ea-status-badge is-active">
                            <i />{messages.publicSkillSourceTenant}
                          </span>
                        </td>
                        <td className="ea-action-cell">
                          <button
                            className="ea-text-button"
                            type="button"
                            disabled={busy}
                            onClick={(event) => { event.stopPropagation(); void importShelves([shelf.shelfCode]); }}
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
              {formatMessage(messages.pickerSelectedCount, { count: selectedCodes.length })}
              {result !== null
                ? ` · ${formatMessage(messages.records, { total: formatNumber(result.total) })} · ${formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`
                : ''}
            </span>
            <div>
              <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={busy || loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button>
              <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={busy || loading || page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>›</button>
              <button className="ea-button is-primary" type="submit" disabled={busy || loading || selectedCodes.length === 0}>{busy ? messages.publicSkillImporting : messages.publicMarketImportSelected}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
