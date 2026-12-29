import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ExpertsLocale, ExpertsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  EnterpriseAdminExpertsServiceError,
  type EnterpriseAdminExpertsService,
  type EnterprisePublicMarketCategory,
  type EnterpriseExpertDivisionStatus,
} from '../services/enterpriseAdminExpertsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import '../pages/experts.css';

export type ExpertsPublicMarketKind = 'expert' | 'category' | 'shelf';

export interface ExpertsPublicMarketDialogProps {
  readonly kind: ExpertsPublicMarketKind;
  readonly service: Pick<
    EnterpriseAdminExpertsService,
    | 'listPublicMarketExperts'
    | 'importPublicMarketExpert'
    | 'listPublicMarketCategories'
    | 'importPublicMarketCategory'
    | 'listPublicMarketFeaturedShelves'
    | 'importPublicMarketFeaturedShelf'
  >;
  readonly locale: ExpertsLocale;
  readonly messages: ExpertsMessages;
  readonly divisionName: (code: string) => string;
  readonly categoryStatusLabel: (status: EnterpriseExpertDivisionStatus) => string;
  readonly describeError: (reason: unknown) => string;
  readonly onClose: () => void;
  readonly onImported: (names: readonly string[]) => void;
}

const PAGE_SIZE = 10;

interface PublicRow {
  readonly key: string;
  readonly name: string;
  readonly code: string;
  readonly aux: string;
}

function localizedExpertName(
  expert: { readonly name: string; readonly nameEn: string },
  locale: ExpertsLocale,
): string {
  return locale === 'en-US' && expert.nameEn.trim().length > 0 ? expert.nameEn : expert.name;
}

/**
 * Public-market import picker for experts, expert categories and featured
 * shelves. Mirrors the skills/plugins public-market dialog: a checkbox table
 * over the verified tenant's tenant-global public tier, readable under either
 * login scope, with server-side search/paging, row-level import and batch
 * import.
 */
export function ExpertsPublicMarketDialog({
  kind,
  service,
  locale,
  messages,
  divisionName,
  categoryStatusLabel,
  describeError,
  onClose,
  onImported,
}: ExpertsPublicMarketDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<readonly PublicRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const busy = importing;
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;
  const divisionNameRef = useRef(divisionName);
  divisionNameRef.current = divisionName;
  const categoryStatusLabelRef = useRef(categoryStatusLabel);
  categoryStatusLabelRef.current = categoryStatusLabel;

  const title = kind === 'expert'
    ? messages.publicExpertTitle
    : kind === 'category'
      ? messages.publicCategoryTitle
      : messages.publicFeaturedTitle;
  const hint = kind === 'expert'
    ? messages.publicExpertHint
    : kind === 'category'
      ? messages.publicCategoryHint
      : messages.publicFeaturedHint;
  const emptyText = kind === 'expert'
    ? messages.publicExpertEmpty
    : kind === 'category'
      ? messages.publicCategoryEmpty
      : messages.publicFeaturedEmpty;
  const emptyHint = kind === 'expert'
    ? messages.publicExpertEmptyHint
    : kind === 'category'
      ? messages.publicCategoryEmptyHint
      : messages.publicFeaturedEmptyHint;
  const loadFailedText = kind === 'expert'
    ? messages.publicExpertLoadFailed
    : kind === 'category'
      ? messages.publicCategoryLoadFailed
      : messages.publicFeaturedLoadFailed;
  const conflictText = kind === 'expert'
    ? messages.publicExpertAlreadyInOrganization
    : kind === 'category'
      ? messages.publicCategoryAlreadyInOrganization
      : messages.publicFeaturedAlreadyInOrganization;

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
    const trimKeyword = appliedKeyword;
    const query = {
      page,
      pageSize: PAGE_SIZE,
      ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
      signal: controller.signal,
    };
    const load = kind === 'expert'
      ? service.listPublicMarketExperts(query).then((result) => ({
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        rows: result.items.map((expert): PublicRow => ({
          key: expert.slug,
          name: localizedExpertName(expert, locale),
          code: expert.slug,
          aux: divisionNameRef.current(expert.divisionCode),
        })),
      }))
      : kind === 'category'
        ? service.listPublicMarketCategories(query).then((result) => ({
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          rows: result.items.map((category: EnterprisePublicMarketCategory): PublicRow => ({
            key: category.categoryCode,
            name: category.name,
            code: category.categoryCode,
            aux: categoryStatusLabelRef.current(category.status),
          })),
        }))
        : service.listPublicMarketFeaturedShelves(query).then((result) => ({
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          rows: result.items.map((shelf): PublicRow => ({
            key: shelf.shelfCode,
            name: shelf.title,
            code: shelf.shelfCode,
            aux: `${shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection} · ${formatMessage(messages.collectionMemberCount, { count: shelf.items.length })}`,
          })),
        }));
    void load
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setItems(loaded.rows);
        setTotal(loaded.total);
        setPage(loaded.page);
        setPageSize(loaded.pageSize > 0 ? loaded.pageSize : PAGE_SIZE);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(describeErrorRef.current(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    kind,
    service,
    page,
    appliedKeyword,
    revision,
    locale,
    messages.shelfKindItem,
    messages.shelfKindCollection,
    messages.collectionMemberCount,
  ]);

  const rows = items ?? [];
  const pageKeys = rows.map((row) => row.key);
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((key) => selectedKeys.includes(key));
  const somePageSelected = !allPageSelected && pageKeys.some((key) => selectedKeys.includes(key));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const toggleRow = (key: string): void => {
    if (busy) return;
    setSelectedKeys((current) => current.includes(key)
      ? current.filter((entry) => entry !== key)
      : [...current, key]);
  };
  const togglePage = (): void => {
    if (busy || pageKeys.length === 0) return;
    setSelectedKeys((current) => allPageSelected
      ? current.filter((key) => !pageKeys.includes(key))
      : [...new Set([...current, ...pageKeys])]);
  };

  const importErrorMessage = (reason: unknown): string => {
    if (reason instanceof EnterpriseAdminExpertsServiceError) {
      if (reason.code === 'ORGANIZATION_LOGIN_REQUIRED') return messages.publicImportRequiresOrganization;
      if (reason.code === 'CONFLICT') return conflictText;
    }
    return describeError(reason);
  };

  const importKeys = async (sourceKeys: readonly string[]): Promise<void> => {
    if (busy || sourceKeys.length === 0) return;
    setImporting(true);
    setImportError(null);
    const importedNames: string[] = [];
    const importedKeys: string[] = [];
    try {
      for (const sourceKey of sourceKeys) {
        if (kind === 'expert') {
          const created = await service.importPublicMarketExpert(sourceKey);
          importedNames.push(localizedExpertName(created, locale));
        } else if (kind === 'category') {
          const created = await service.importPublicMarketCategory(sourceKey);
          importedNames.push(created.name);
        } else {
          const created = await service.importPublicMarketFeaturedShelf(sourceKey);
          importedNames.push(created.title);
        }
        importedKeys.push(sourceKey);
      }
      onImported(importedNames);
      onClose();
    } catch (reason) {
      if (importedNames.length > 0) {
        onImported(importedNames);
        setSelectedKeys((current) => current.filter((key) => !importedKeys.includes(key)));
        setRevision((value) => value + 1);
      }
      setImportError(importErrorMessage(reason));
    } finally {
      setImporting(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void importKeys(selectedKeys);
  };

  const columnCount = 5;

  return (
    <div
      className="ea-overlay ea-experts-public-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-modal ea-experts-public-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-experts-public-body">
            <p className="ea-muted ea-experts-public-hint">{hint}</p>
            <label className="ea-search-field ea-experts-public-search">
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
            <div className="ea-table-scroll ea-experts-public-table-scroll">
              <table className="ea-table ea-experts-public-table">
                <caption className="ea-sr-only">{title}</caption>
                <thead>
                  <tr>
                    <th className="ea-experts-public-check">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label={messages.publicMarketSelectAll}
                        checked={allPageSelected}
                        disabled={busy || loading || rows.length === 0}
                        onChange={togglePage}
                      />
                    </th>
                    <th>{kind === 'shelf' ? messages.shelfTitle : kind === 'category' ? messages.categoryCode : messages.expert}</th>
                    <th>{kind === 'shelf' ? messages.shelfKind : kind === 'category' ? messages.categoryStatus : messages.division}</th>
                    <th>{messages.publicMarketSource}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && items === null ? (
                    <tr><td colSpan={columnCount}><div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></td></tr>
                  ) : loadError !== null ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state" role="alert">
                          <strong>{loadFailedText}</strong>
                          <p>{loadError}</p>
                          <button className="ea-button" type="button" disabled={busy} onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                        </div>
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ea-table-state">
                          <strong>{appliedKeyword.length > 0 ? messages.noResults : emptyText}</strong>
                          {appliedKeyword.length === 0 ? <p>{emptyHint}</p> : null}
                        </div>
                      </td>
                    </tr>
                  ) : rows.map((row) => {
                    const checked = selectedKeys.includes(row.key);
                    return (
                      <tr
                        key={row.key}
                        className={`ea-experts-public-row${checked ? ' is-selected' : ''}`}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (target.closest('input,button,a,label') !== null) return;
                          toggleRow(row.key);
                        }}
                      >
                        <td className="ea-experts-public-check">
                          <input
                            type="checkbox"
                            aria-label={formatMessage(messages.publicMarketSelectItem, { name: row.name })}
                            checked={checked}
                            disabled={busy}
                            onChange={() => toggleRow(row.key)}
                            onClick={(event) => event.stopPropagation()}
                          />
                        </td>
                        <td>
                          <span className="ea-table-title">
                            <strong>{row.name}</strong>
                            <small title={row.code}>{row.code}</small>
                          </span>
                        </td>
                        <td>{row.aux}</td>
                        <td>
                          <span className="ea-status-badge is-active"><i />{messages.publicMarketSourceTenant}</span>
                        </td>
                        <td className="ea-action-cell">
                          <button
                            className="ea-text-button"
                            type="button"
                            disabled={busy}
                            onClick={(event) => { event.stopPropagation(); void importKeys([row.key]); }}
                          >{busy ? messages.publicMarketImporting : messages.publicMarketImport}</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-experts-public-summary" aria-live="polite">
              {formatMessage(messages.publicMarketSelectedCount, { count: selectedKeys.length })}
              {items !== null
                ? ` · ${formatMessage(messages.records, { total: formatNumber(total) })} · ${formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`
                : ''}
            </span>
            <div>
              <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={busy || loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button>
              <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={busy || loading || page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>›</button>
              <button className="ea-button is-primary" type="submit" disabled={busy || loading || selectedKeys.length === 0}>{busy ? messages.publicMarketImporting : messages.publicMarketImportSelected}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
