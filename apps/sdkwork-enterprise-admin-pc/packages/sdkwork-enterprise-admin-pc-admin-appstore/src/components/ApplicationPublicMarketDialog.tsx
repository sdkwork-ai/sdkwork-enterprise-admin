import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ApplicationsLocale, ApplicationsMessages } from '../i18n.ts';
import {
  EnterpriseAdminApplicationsServiceError,
  type ApplicationCategory,
  type ApplicationCollection,
  type ApplicationFeaturedSlot,
  type EnterpriseAdminApplicationsService,
  type PublishedApplication,
} from '../services/enterpriseAdminApplicationsService.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { useCursorPaging } from '../hooks/useCursorPaging.ts';

export type ApplicationPublicMarketKind = 'listing' | 'category' | 'featuredSlot' | 'collection';

export interface ApplicationPublicMarketDialogProps {
  readonly kind: ApplicationPublicMarketKind;
  readonly service: Pick<
    EnterpriseAdminApplicationsService,
    | 'listPublicMarketApplications'
    | 'importPublicMarketApplication'
    | 'listPublicMarketCategories'
    | 'importPublicMarketCategory'
    | 'listPublicMarketFeaturedSlots'
    | 'importPublicMarketFeaturedSlot'
    | 'listPublicMarketCollections'
    | 'importPublicMarketCollection'
  >;
  readonly locale: ApplicationsLocale;
  readonly messages: ApplicationsMessages;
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

function formatText(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function categoryLabel(category: ApplicationCategory, locale: ApplicationsLocale): string {
  const preferred = category.localizations.find((entry) => entry.locale === locale)
    ?? category.localizations.find((entry) => entry.locale === 'en-US')
    ?? category.localizations[0];
  return preferred?.displayName ?? category.categoryCode;
}

function collectionLabel(collection: ApplicationCollection, locale: ApplicationsLocale): string {
  const preferred = collection.localizations.find((entry) => entry.locale === locale)
    ?? collection.localizations.find((entry) => entry.locale === 'en-US')
    ?? collection.localizations[0];
  return preferred?.displayName ?? collection.collectionCode;
}

function listingRow(app: PublishedApplication): PublicRow {
  return {
    key: app.id,
    name: app.displayName,
    code: app.listingSlug,
    aux: `${app.appKey} · ${app.listingNo}`,
  };
}

function categoryRow(category: ApplicationCategory, locale: ApplicationsLocale, messages: ApplicationsMessages): PublicRow {
  const statusLabel = category.status === 'active'
    ? messages.categoryStatusActive
    : category.status === 'inactive'
      ? messages.categoryStatusInactive
      : messages.categoryStatusDeleted;
  return {
    key: category.categoryCode,
    name: categoryLabel(category, locale),
    code: category.categoryCode,
    aux: statusLabel,
  };
}

function featuredSlotRow(slot: ApplicationFeaturedSlot, messages: ApplicationsMessages): PublicRow {
  return {
    key: slot.slotCode,
    name: slot.listingId || slot.slotCode,
    code: slot.slotCode,
    aux: slot.status || messages.notProvided,
  };
}

function collectionRow(collection: ApplicationCollection, locale: ApplicationsLocale, messages: ApplicationsMessages): PublicRow {
  return {
    key: collection.collectionCode,
    name: collectionLabel(collection, locale),
    code: collection.collectionCode,
    aux: formatText(messages.publicMarketItemCount, { count: collection.items.length }),
  };
}

/**
 * Public-market import picker for Applications, categories, featured slots and
 * editorial collections. Lists only the tenant-global public tier through the
 * injected generated-SDK service; imports clone selected rows into the caller's
 * resolved organization, with server-side search/paging and honest conflict /
 * organization-login-required messaging.
 */
export function ApplicationPublicMarketDialog({
  kind,
  service,
  locale,
  messages,
  describeError,
  onClose,
  onImported,
}: ApplicationPublicMarketDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<readonly PublicRow[] | null>(null);
  const [pageInfo, setPageInfo] = useState<{
    readonly totalItems: number | null;
    readonly nextCursor: string | null;
    readonly hasMore: boolean;
  }>({ totalItems: null, nextCursor: null, hasMore: false });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const busy = importing;
  const paging = useCursorPaging(`${kind}\u0000${appliedKeyword}`);
  const cursor = paging.cursor;
  const page = paging.page;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    const trimKeyword = appliedKeyword;
    const load = kind === 'listing'
      ? service.listPublicMarketApplications({
        pageSize: PAGE_SIZE,
        cursor,
        ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
        signal: controller.signal,
      }).then((result) => ({
        rows: result.items.map((item) => listingRow(item)),
        pageInfo: {
          totalItems: result.pageInfo.totalItems,
          nextCursor: result.pageInfo.nextCursor,
          hasMore: result.pageInfo.hasMore,
        },
      }))
      : kind === 'category'
        ? service.listPublicMarketCategories({
          pageSize: PAGE_SIZE,
          cursor,
          ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
          signal: controller.signal,
        }).then((result) => ({
          rows: result.items.map((item) => categoryRow(item, locale, messages)),
          pageInfo: {
            totalItems: result.pageInfo.totalItems,
            nextCursor: result.pageInfo.nextCursor,
            hasMore: result.pageInfo.hasMore,
          },
        }))
        : kind === 'featuredSlot'
          ? service.listPublicMarketFeaturedSlots({
            pageSize: PAGE_SIZE,
            ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
            signal: controller.signal,
          }).then((result) => ({
            rows: result.items.map((item) => featuredSlotRow(item, messages)),
            pageInfo: {
              totalItems: result.pageInfo.totalItems,
              nextCursor: result.pageInfo.nextCursor,
              hasMore: result.pageInfo.hasMore,
            },
          }))
          : service.listPublicMarketCollections({
            pageSize: PAGE_SIZE,
            cursor,
            ...(trimKeyword.length > 0 ? { keyword: trimKeyword } : {}),
            signal: controller.signal,
          }).then((result) => ({
            rows: result.items.map((item) => collectionRow(item, locale, messages)),
            pageInfo: {
              totalItems: result.pageInfo.totalItems,
              nextCursor: result.pageInfo.nextCursor,
              hasMore: result.pageInfo.hasMore,
            },
          }));
    void load
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setRows(loaded.rows);
        setPageInfo(loaded.pageInfo);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(describeErrorRef.current(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [appliedKeyword, cursor, kind, locale, messages, revision, service]);

  // Every public-market list endpoint applies the keyword server-side over the
  // tenant-global public tier; the returned page is rendered as-is.
  const visibleRows = rows ?? [];
  const pageKeys = visibleRows.map((row) => row.key);
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((key) => selectedKeys.includes(key));
  const somePageSelected = !allPageSelected && pageKeys.some((key) => selectedKeys.includes(key));
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const title = kind === 'listing'
    ? messages.publicListingTitle
    : kind === 'category'
      ? messages.publicCategoryTitle
      : kind === 'featuredSlot'
        ? messages.publicFeaturedTitle
        : messages.publicCollectionTitle;
  const hint = kind === 'listing'
    ? messages.publicListingHint
    : kind === 'category'
      ? messages.publicCategoryHint
      : kind === 'featuredSlot'
        ? messages.publicFeaturedHint
        : messages.publicCollectionHint;
  const emptyText = kind === 'listing'
    ? messages.publicListingEmpty
    : kind === 'category'
      ? messages.publicCategoryEmpty
      : kind === 'featuredSlot'
        ? messages.publicFeaturedEmpty
        : messages.publicCollectionEmpty;
  const emptyHint = kind === 'listing'
    ? messages.publicListingEmptyHint
    : kind === 'category'
      ? messages.publicCategoryEmptyHint
      : kind === 'featuredSlot'
        ? messages.publicFeaturedEmptyHint
        : messages.publicCollectionEmptyHint;
  const loadFailedText = kind === 'listing'
    ? messages.publicListingLoadFailed
    : kind === 'category'
      ? messages.publicCategoryLoadFailed
      : kind === 'featuredSlot'
        ? messages.publicFeaturedLoadFailed
        : messages.publicCollectionLoadFailed;
  const conflictText = kind === 'listing'
    ? messages.publicListingAlreadyInOrganization
    : kind === 'category'
      ? messages.publicCategoryAlreadyInOrganization
      : kind === 'featuredSlot'
        ? messages.publicFeaturedAlreadyInOrganization
        : messages.publicCollectionAlreadyInOrganization;

  const totalPages = pageInfo.totalItems !== null
    ? Math.max(1, Math.ceil(pageInfo.totalItems / PAGE_SIZE))
    : Math.max(1, pageInfo.hasMore ? page + 1 : page);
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
    if (reason instanceof EnterpriseAdminApplicationsServiceError) {
      if (reason.code === 'ORGANIZATION_LOGIN_REQUIRED') return messages.publicImportRequiresOrganization;
      if (reason.code === 'CONFLICT') return conflictText;
    }
    return describeError(reason);
  };

  const importRowName = (key: string): string => rows?.find((row) => row.key === key)?.name ?? key;

  const importKeys = async (sourceKeys: readonly string[]): Promise<void> => {
    if (busy || sourceKeys.length === 0) return;
    setImporting(true);
    setImportError(null);
    const importedNames: string[] = [];
    const importedKeys: string[] = [];
    try {
      for (const sourceKey of sourceKeys) {
        if (kind === 'listing') {
          await service.importPublicMarketApplication(sourceKey);
        } else if (kind === 'category') {
          await service.importPublicMarketCategory(sourceKey);
        } else if (kind === 'featuredSlot') {
          await service.importPublicMarketFeaturedSlot(sourceKey);
        } else {
          await service.importPublicMarketCollection(sourceKey);
        }
        importedNames.push(importRowName(sourceKey));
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

  const goNext = (): void => {
    if (busy || loading || !pageInfo.hasMore || pageInfo.nextCursor === null) return;
    paging.goNext(pageInfo.nextCursor);
  };

  const clearSearch = (): void => {
    appliedKeywordRef.current = '';
    setKeyword('');
    setAppliedKeyword('');
  };

  const columnCount = 6;

  return (
    <AccessibleDialog labelledBy={titleId} className="ea-applications-dialog ea-applications-public-dialog" busy={busy} onClose={onClose} initialFocusRef={closeRef}>
      <form className="ea-applications-public-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-applications-dialog-head">
          <div>
            <h3 id={titleId}>{title}</h3>
            <p>{hint}</p>
          </div>
          <button ref={closeRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
        </div>
        <label className="ea-search-field ea-applications-public-search">
          <input
            value={keyword}
            disabled={busy}
            placeholder={messages.search}
            aria-label={messages.search}
            onChange={(event) => { setKeyword(event.target.value); }}
          />
          {keyword ? (
            <button type="button" aria-label={messages.resetFilters} disabled={busy} onClick={clearSearch}>×</button>
          ) : null}
        </label>
        {importError !== null ? <div className="ea-message is-error" role="alert"><p>{importError}</p></div> : null}
        <div className="ea-table-scroll ea-applications-public-table-scroll">
          <table className="ea-table ea-applications-public-table">
            <caption className="ea-sr-only">{title}</caption>
            <thead>
              <tr>
                <th className="ea-applications-public-check">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={messages.publicMarketSelectAll}
                    checked={allPageSelected}
                    disabled={busy || loading || visibleRows.length === 0}
                    onChange={togglePage}
                  />
                </th>
                <th>{messages.publicMarketName}</th>
                <th>{messages.publicMarketCode}</th>
                <th>{messages.publicMarketInfo}</th>
                <th>{messages.publicMarketSource}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows === null ? (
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
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={columnCount}>
                    <div className="ea-table-state">
                      <strong>{appliedKeyword.length > 0 ? messages.noResults : emptyText}</strong>
                      {appliedKeyword.length === 0 ? <p>{emptyHint}</p> : null}
                    </div>
                  </td>
                </tr>
              ) : visibleRows.map((row) => {
                const checked = selectedKeys.includes(row.key);
                return (
                  <tr
                    key={row.key}
                    className={`ea-applications-public-row${checked ? ' is-selected' : ''}`}
                    onClick={(event) => {
                      const target = event.target as HTMLElement;
                      if (target.closest('input,button,a,label') !== null) return;
                      toggleRow(row.key);
                    }}
                  >
                    <td className="ea-applications-public-check">
                      <input
                        type="checkbox"
                        aria-label={formatText(messages.publicMarketSelectRow, { name: row.name })}
                        checked={checked}
                        disabled={busy}
                        onChange={() => toggleRow(row.key)}
                        onClick={(event) => event.stopPropagation()}
                      />
                    </td>
                    <td>
                      <span className="ea-table-title">
                        <strong>{row.name}</strong>
                      </span>
                    </td>
                    <td><span className="ea-applications-mono">{row.code}</span></td>
                    <td>{row.aux}</td>
                    <td><span className="ea-status-badge is-active"><i />{messages.publicMarketSourceTenant}</span></td>
                    <td className="ea-action-cell">
                      <button
                        className="ea-button"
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
        <div className="ea-applications-public-footer">
          <span aria-live="polite">
            {formatText(messages.publicMarketSelectedCount, { count: selectedKeys.length })}
            {pageInfo.totalItems !== null
              ? ` · ${formatText(messages.publicMarketTotal, { total: formatNumber(pageInfo.totalItems) })}`
              : ''}
            {` · ${formatText(messages.publicMarketPageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`}
          </span>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={busy || loading || page <= 1} onClick={() => paging.goPrevious()}>{messages.previousPage}</button>
          <button className="ea-button" type="button" disabled={busy || loading || !pageInfo.hasMore || pageInfo.nextCursor === null} onClick={goNext}>{messages.nextPage}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || loading || selectedKeys.length === 0}>
            {busy ? messages.publicMarketImporting : messages.publicMarketImportSelected}
          </button>
        </div>
      </form>
    </AccessibleDialog>
  );
}
