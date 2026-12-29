import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ConnectorsLocale, ConnectorsMessages } from '../i18n.ts';
import { formatConnectorsMessage } from '../i18n.ts';
import {
  EnterpriseAdminConnectorsServiceError,
  type EnterpriseAdminConnectorsService,
} from '../services/enterpriseAdminConnectorsService.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';
import '../pages/connectors.css';

export type McpPublicMarketKind = 'server' | 'category' | 'featured';

export interface McpPublicMarketDialogProps {
  readonly kind: McpPublicMarketKind;
  readonly service: Pick<
    EnterpriseAdminConnectorsService,
    | 'listPublicMarketServers'
    | 'importPublicMarketServer'
    | 'listPublicMarketCategories'
    | 'importPublicMarketCategory'
    | 'listPublicMarketFeaturedShelves'
    | 'importPublicMarketFeaturedShelf'
  >;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly categoryName: (categoryCode: string | null) => string;
  readonly lifecycleLabel: (status: string) => string;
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

/**
 * Public-market import picker for MCP servers, categories and featured
 * shelves: a checkbox table over the tenant-global public tier, readable under
 * either login scope, with server-side search/paging and batch import.
 */
export function McpPublicMarketDialog({
  kind,
  service,
  locale,
  messages,
  categoryName,
  lifecycleLabel,
  describeError,
  onClose,
  onImported,
}: McpPublicMarketDialogProps) {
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
  const categoryNameRef = useRef(categoryName);
  categoryNameRef.current = categoryName;
  const lifecycleLabelRef = useRef(lifecycleLabel);
  lifecycleLabelRef.current = lifecycleLabel;

  const title = kind === 'server'
    ? messages.publicServerTitle
    : kind === 'category'
      ? messages.publicCategoryTitle
      : messages.publicFeaturedTitle;
  const hint = kind === 'server'
    ? messages.publicServerHint
    : kind === 'category'
      ? messages.publicCategoryHint
      : messages.publicFeaturedHint;
  const emptyText = kind === 'server'
    ? messages.publicServerEmpty
    : kind === 'category'
      ? messages.publicCategoryEmpty
      : messages.publicFeaturedEmpty;
  const emptyHint = kind === 'server'
    ? messages.publicServerEmptyHint
    : kind === 'category'
      ? messages.publicCategoryEmptyHint
      : messages.publicFeaturedEmptyHint;
  const loadFailedText = kind === 'server'
    ? messages.publicServerLoadFailed
    : kind === 'category'
      ? messages.publicCategoryLoadFailed
      : messages.publicFeaturedLoadFailed;
  const conflictText = kind === 'server'
    ? messages.publicServerAlreadyInOrganization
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
    const load = kind === 'server'
      ? service.listPublicMarketServers({
        page,
        pageSize: PAGE_SIZE,
        ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
      }).then((result) => ({
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        rows: result.items.map((server): PublicRow => ({
          key: server.serverKey,
          name: server.name,
          code: server.serverKey,
          aux: categoryNameRef.current(server.categoryCode),
        })),
      }))
      : kind === 'category'
        ? service.listPublicMarketCategories({
          page,
          pageSize: PAGE_SIZE,
          ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
          signal: controller.signal,
        }).then((result) => ({
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          rows: result.items.map((category): PublicRow => ({
            key: category.categoryCode,
            name: category.name,
            code: category.categoryCode,
            aux: lifecycleLabelRef.current(category.lifecycleStatus),
          })),
        }))
        : service.listPublicMarketFeaturedShelves({
          page,
          pageSize: PAGE_SIZE,
          ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
          signal: controller.signal,
        }).then((result) => ({
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          rows: result.items.map((shelf): PublicRow => ({
            key: shelf.shelfCode,
            name: shelf.title,
            code: shelf.shelfCode,
            aux: `${shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection} · ${formatConnectorsMessage(messages.publicMarketShelfMembers, { count: shelf.items.length })}`,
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
    messages.shelfKindItem,
    messages.shelfKindCollection,
    messages.publicMarketShelfMembers,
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
    if (reason instanceof EnterpriseAdminConnectorsServiceError) {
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
        if (kind === 'server') {
          const created = await service.importPublicMarketServer(sourceKey);
          importedNames.push(created.name);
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
      className="ea-overlay ea-mcp-public-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-modal ea-mcp-public-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-mcp-public-body">
            <p className="ea-muted ea-mcp-public-hint">{hint}</p>
            <label className="ea-search-field ea-mcp-public-search">
              <input
                value={keyword}
                disabled={busy}
                placeholder={messages.publicMarketSearch}
                aria-label={messages.publicMarketSearch}
                onChange={(event) => { setKeyword(event.target.value); }}
              />
              {keyword ? (
                <button
                  type="button"
                  aria-label={messages.close}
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
            <div className="ea-table-scroll ea-mcp-public-table-scroll">
              <table className="ea-table ea-mcp-public-table">
                <caption className="ea-sr-only">{title}</caption>
                <thead>
                  <tr>
                    <th className="ea-mcp-public-check">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label={messages.publicMarketSelectAll}
                        checked={allPageSelected}
                        disabled={busy || loading || rows.length === 0}
                        onChange={togglePage}
                      />
                    </th>
                    <th>{kind === 'featured' ? messages.shelfTitle : messages.name}</th>
                    <th>{kind === 'category' ? messages.lifecycleStatus : kind === 'featured' ? messages.shelfKind : messages.category}</th>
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
                        className={`ea-mcp-public-row${checked ? ' is-selected' : ''}`}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (target.closest('input,button,a,label') !== null) return;
                          toggleRow(row.key);
                        }}
                      >
                        <td className="ea-mcp-public-check">
                          <input
                            type="checkbox"
                            aria-label={formatConnectorsMessage(messages.publicMarketSelectSkill, { name: row.name })}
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
            <span className="ea-mcp-public-summary" aria-live="polite">
              {formatConnectorsMessage(messages.publicMarketSelectedCount, { count: selectedKeys.length })}
              {items !== null
                ? ` · ${formatConnectorsMessage(messages.total, { total: formatNumber(total) })} · ${formatConnectorsMessage(messages.publicMarketPageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`
                : ''}
            </span>
            <div>
              <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={busy || loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button>
              <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={busy || loading || page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>›</button>
              <button className="ea-button is-primary" type="submit" disabled={busy || loading || selectedKeys.length === 0}>{busy ? messages.publicSkillImporting : messages.publicMarketImportSelected}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
