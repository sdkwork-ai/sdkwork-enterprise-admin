import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { connectorsErrorMessage } from '../connectorsErrors.ts';
import {
  CONNECTOR_PREVIEW_CATEGORY_CODES,
  connectorStorefrontInitials,
  connectorStorefrontTone,
  formatConnectorsNumber,
  isConnectorPreviewImageIcon,
  resolveConnectorPreviewCategory,
  type ConnectorPreviewCategoryCode,
} from '../connectorsView.ts';
import { formatConnectorsMessage, type ConnectorsLocale, type ConnectorsMessages } from '../i18n.ts';
import type {
  EnterpriseAdminConnectorsService,
  McpFeaturedShelf,
  McpServer,
  McpServerCategory,
} from '../services/enterpriseAdminConnectorsService.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

/** Server page size of the pull-to-bottom paging (the member client batch). */
const PREVIEW_PAGE_SIZE = 48;
const PREVIEW_SKELETON_COUNT = 8;

type PreviewSubview = 'market' | 'installed' | 'tools';
type PreviewCategorySelection = '' | 'official' | 'recommended' | ConnectorPreviewCategoryCode;
const PREVIEW_SUBVIEWS: readonly PreviewSubview[] = ['market', 'installed', 'tools'];
const PREVIEW_RAIL_CODES: readonly PreviewCategorySelection[] = [
  '',
  'official',
  'recommended',
  ...CONNECTOR_PREVIEW_CATEGORY_CODES,
];

export interface ClientPreviewPanelProps {
  readonly service: EnterpriseAdminConnectorsService;
  readonly locale: ConnectorsLocale;
  readonly categories: readonly McpServerCategory[];
  /** Bumped by the host page after every catalog mutation so the preview re-reads. */
  readonly revision: number;
  readonly messages: ConnectorsMessages;
  readonly onOpenDetails: (server: McpServer) => void;
  readonly onConfigure: (server: McpServer) => void;
  readonly onAddConnection: () => void;
}

export function previewCategoryLabel(code: ConnectorPreviewCategoryCode, messages: ConnectorsMessages): string {
  switch (code) {
    case 'enterprise-data': return messages.previewCategoryEnterpriseData;
    case 'finance-investment': return messages.previewCategoryFinanceInvestment;
    case 'legal-compliance': return messages.previewCategoryLegalCompliance;
    case 'developer-tools': return messages.previewCategoryDeveloperTools;
    case 'office-collaboration': return messages.previewCategoryOfficeCollaboration;
    case 'research-analysis': return messages.previewCategoryResearchAnalysis;
    case 'design-creative': return messages.previewCategoryDesignCreative;
    case 'productivity': return messages.previewCategoryProductivity;
    case 'other': return messages.previewCategoryOther;
  }
}

function railLabel(code: PreviewCategorySelection, messages: ConnectorsMessages): string {
  if (code === '') return messages.previewCategoryAll;
  if (code === 'official') return messages.previewCategoryOfficial;
  if (code === 'recommended') return messages.previewCategoryRecommended;
  return previewCategoryLabel(code, messages);
}

/** The first collection shelf by presentation order feeds the Recommended section. */
function primaryFeaturedShelf(shelves: readonly McpFeaturedShelf[]): McpFeaturedShelf | null {
  return [...shelves]
    .filter((shelf) => shelf.kind === 'collection')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.shelfCode.localeCompare(b.shelfCode))[0] ?? null;
}

interface PreviewCardData {
  readonly server: McpServer;
  readonly displayName: string;
  readonly displayDescription: string;
  readonly categoryCode: ConnectorPreviewCategoryCode;
}

function matchesPreviewSearch(
  card: PreviewCardData,
  categoryName: string,
  categoryLabel: string,
  query: string,
): boolean {
  if (query.length === 0) return true;
  const { server } = card;
  return server.name.toLowerCase().includes(query)
    || card.displayName.toLowerCase().includes(query)
    || server.serverKey.toLowerCase().includes(query)
    || (server.description ?? '').toLowerCase().includes(query)
    || card.displayDescription.toLowerCase().includes(query)
    || server.tags.some((tag) => tag.toLowerCase().includes(query))
    || (server.categoryCode ?? '').toLowerCase().includes(query)
    || categoryName.toLowerCase().includes(query)
    || card.categoryCode.includes(query)
    || categoryLabel.toLowerCase().includes(query);
}

/** Official connectors are the platform-published (public) servers plus any `official` category. */
function isOfficialConnector(server: McpServer): boolean {
  return server.visibility === 'public' || server.categoryCode === 'official';
}

/** One market card icon: the served image when loadable, else the name-initial tile. */
function ConnectorPreviewIcon({ server }: { readonly server: McpServer }) {
  const [imageFailed, setImageFailed] = useState(false);
  const iconRef = server.iconRef;
  if (isConnectorPreviewImageIcon(iconRef) && !imageFailed && iconRef !== null) {
    return (
      <span className="ea-connectors-preview-icon" aria-hidden="true">
        <img src={iconRef} alt="" onError={() => setImageFailed(true)} />
      </span>
    );
  }
  return (
    <span
      className="ea-connectors-preview-icon ea-connectors-preview-tile"
      data-tone={connectorStorefrontTone(server.name)}
      aria-hidden="true"
    >
      {connectorStorefrontInitials(server.name) || '?'}
    </span>
  );
}

/**
 * One client market card, anatomically identical to the member client's
 * markets connector card: icon, name (with the local-runtime tag), two-line
 * summary, and the details / primary action pair. In this admin preview the
 * details action and the card open the admin detail drawer and the primary
 * configure action opens
 * the admin edit form; the member-side connect/authorize actions have no
 * backend-admin operation and are not faked.
 */
function ConnectorStorefrontCard({ card, messages, onOpenDetails, onConfigure }: {
  readonly card: PreviewCardData;
  readonly messages: ConnectorsMessages;
  readonly onOpenDetails: (server: McpServer) => void;
  readonly onConfigure: (server: McpServer) => void;
}) {
  const { server } = card;
  const description = card.displayDescription.trim().length > 0
    ? card.displayDescription
    : messages.previewNoDescription;
  return (
    <article
      className="ea-connectors-preview-card"
      data-connector-card={server.id}
      data-server-key={server.serverKey}
      onClick={() => onOpenDetails(server)}
    >
      <ConnectorPreviewIcon key={server.id} server={server} />
      <div className="ea-connectors-preview-content">
        <div className="ea-connectors-preview-name-row">
          <button
            className="ea-connectors-preview-name"
            type="button"
            aria-label={formatConnectorsMessage(messages.previewCardOpenLabel, { name: card.displayName })}
            onClick={(event) => {
              event.stopPropagation();
              onOpenDetails(server);
            }}
          >{card.displayName}</button>
          {server.transport === 'stdio' ? (
            <span className="ea-connectors-preview-runtime-tag" title={messages.previewLocalRuntimeTitle}>
              {messages.previewLocalRuntime}
            </span>
          ) : null}
        </div>
        <p className="ea-connectors-preview-summary">{description}</p>
      </div>
      <div className="ea-connectors-preview-actions">
        <button
          className="ea-connectors-preview-btn is-ghost"
          type="button"
          aria-label={formatConnectorsMessage(messages.previewCardDetailsLabel, { name: card.displayName })}
          onClick={(event) => {
            event.stopPropagation();
            onOpenDetails(server);
          }}
        >{messages.details}</button>
        <button
          className="ea-connectors-preview-btn"
          type="button"
          aria-label={formatConnectorsMessage(messages.previewCardConfigureLabel, { name: card.displayName })}
          onClick={(event) => {
            event.stopPropagation();
            onConfigure(server);
          }}
        >{messages.previewConfigure}</button>
      </div>
    </article>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M20.6 4.4v5.4h-5.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20.2 14.6a8.4 8.4 0 1 1-2-8.2l1.6 1.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Client-effect preview of the connectors market, aligned with the member
 * client's markets connectors page: the Market / Installed / Tools view
 * switch with the live catalog count, search, add-connection and refresh
 * actions, the category rail, the first-use banner on the unfiltered
 * market, and one flat grid for every rail selection (All shows the full
 * catalog across categories; categories live only in the rail). Cards carry
 * the local-runtime tag and the details / configure pair, and the grid
 * pages through the backend contract (pageSize 48, pull-to-bottom sentinel
 * plus a load-more button) with the taxonomy/search filters applied over
 * the accumulated pages. Installed and Tools render the
 * honest admin-scope unavailable states: client connection state and tool
 * caches are device-local and have no backend-admin operation.
 */
export function ClientPreviewPanel({ service, locale, categories, revision, messages, onOpenDetails, onConfigure, onAddConnection }: ClientPreviewPanelProps) {
  const guideTitleId = useId();
  const [subview, setSubview] = useState<PreviewSubview>('market');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PreviewCategorySelection>('');
  const [guideOpen, setGuideOpen] = useState(false);
  const [servers, setServers] = useState<readonly McpServer[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedPage, setLoadedPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown | null>(null);
  const [moreError, setMoreError] = useState<unknown | null>(null);
  const previewRootRef = useRef<HTMLDivElement | null>(null);
  const [shelves, setShelves] = useState<readonly McpFeaturedShelf[]>([]);
  const [shelvesError, setShelvesError] = useState<unknown | null>(null);
  const [loadRevision, setLoadRevision] = useState(0);

  // Live mirror for the stable paging callbacks (observer / fill effects read
  // the latest paging state without re-subscribing on every render).
  const pagingRef = useRef({ loadedPage: 0, total: 0, serversLength: 0, loading: true, loadingMore: false, moreError: null as unknown | null });
  pagingRef.current = { loadedPage, total, serversLength: servers.length, loading, loadingMore, moreError };

  /** Pull-to-bottom paging: fetch the next backend page and append it de-duplicated by id. */
  const loadNextPage = useCallback(async (force = false) => {
    const paging = pagingRef.current;
    if (paging.loading || paging.loadingMore || paging.total === 0 || paging.serversLength >= paging.total) return;
    if (paging.moreError !== null && !force) return;
    const nextPage = paging.loadedPage + 1;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await service.listServers({ page: nextPage, pageSize: PREVIEW_PAGE_SIZE });
      setTotal(next.total);
      setLoadedPage(nextPage);
      setServers((current) => {
        const seen = new Set(current.map((server) => server.id));
        const appended = next.items.filter((server) => !seen.has(server.id));
        return appended.length === 0 ? current : [...current, ...appended];
      });
    } catch (reason) {
      setMoreError(reason);
    } finally {
      setLoadingMore(false);
    }
  }, [service]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    setMoreError(null);
    void (async () => {
      const first = await service.listServers({ page: 1, pageSize: PREVIEW_PAGE_SIZE });
      if (!current) return;
      setServers(first.items);
      setTotal(first.total);
      setLoadedPage(1);
    })().catch((reason: unknown) => {
      if (current) setError(reason);
    }).finally(() => {
      if (current) setLoading(false);
    });
    void service.listFeaturedShelves().then((next) => {
      if (current) {
        setShelves(next);
        setShelvesError(null);
      }
    }).catch((reason: unknown) => {
      if (current) setShelvesError(reason);
    });
    return () => { current = false; };
  }, [loadRevision, revision, service]);

  const categoryNameByCode = useMemo(
    () => new Map(categories.map((entry) => [entry.categoryCode, entry.name] as const)),
    [categories],
  );
  const serverByKey = useMemo(
    () => new Map(servers.map((server) => [server.serverKey, server] as const)),
    [servers],
  );
  const queryLower = query.trim().toLowerCase();

  const cards = useMemo<readonly PreviewCardData[]>(() => servers.map((server) => ({
    server,
    displayName: server.name,
    displayDescription: server.description ?? '',
    categoryCode: resolveConnectorPreviewCategory(server.categoryCode, categoryNameByCode),
  })), [categoryNameByCode, servers]);

  const searchableCards = useMemo(() => cards.filter((card) => matchesPreviewSearch(
    card,
    card.server.categoryCode !== null ? categoryNameByCode.get(card.server.categoryCode) ?? '' : '',
    previewCategoryLabel(card.categoryCode, messages),
    queryLower,
  )), [cards, categoryNameByCode, messages, queryLower]);

  const featuredCards = useMemo<readonly PreviewCardData[]>(() => {
    const shelf = primaryFeaturedShelf(shelves);
    if (shelf === null) return [];
    const members = [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder);
    const resolved: PreviewCardData[] = [];
    for (const member of members) {
      const server = serverByKey.get(member.itemKey);
      if (server === undefined) continue;
      const card: PreviewCardData = {
        server,
        displayName: member.displayName !== null && member.displayName.trim().length > 0 ? member.displayName : server.name,
        displayDescription: member.displayDescription !== null && member.displayDescription.trim().length > 0
          ? member.displayDescription
          : server.description ?? '',
        categoryCode: resolveConnectorPreviewCategory(server.categoryCode, categoryNameByCode),
      };
      if (matchesPreviewSearch(
        card,
        server.categoryCode !== null ? categoryNameByCode.get(server.categoryCode) ?? '' : '',
        previewCategoryLabel(card.categoryCode, messages),
        queryLower,
      )) {
        resolved.push(card);
      }
    }
    return resolved;
  }, [categoryNameByCode, messages, queryLower, serverByKey, shelves]);

  const flatCards = useMemo<readonly PreviewCardData[]>(() => {
    if (category === 'recommended') return featuredCards;
    if (category === 'official') return searchableCards.filter((card) => isOfficialConnector(card.server));
    if (category === '') return searchableCards;
    return searchableCards.filter((card) => card.categoryCode === category);
  }, [category, featuredCards, searchableCards]);

  const filtersActive = query.trim().length > 0 || category !== '';
  const errorText = error === null ? '' : connectorsErrorMessage(error, messages);
  const shelvesErrorText = shelvesError === null ? '' : connectorsErrorMessage(shelvesError, messages);
  const moreErrorText = moreError === null ? '' : connectorsErrorMessage(moreError, messages);
  const hasMore = total > servers.length;

  // Sparse filters (a taxonomy chip or a search with few matches in the pages
  // loaded so far) keep pulling backend pages until a full batch is visible
  // or the catalog is exhausted, so the bottom never strands unseen matches.
  useEffect(() => {
    if (subview !== 'market' || loading || loadingMore || moreError !== null) return;
    if (!hasMore || flatCards.length >= PREVIEW_PAGE_SIZE) return;
    void loadNextPage(false);
  }, [flatCards.length, hasMore, loadNextPage, loading, loadingMore, moreError, subview]);

  // Pull-to-bottom: the sentinel after the grid preloads the next page.
  useEffect(() => {
    if (subview !== 'market') return;
    const rootElement = previewRootRef.current;
    if (rootElement === null || typeof IntersectionObserver === 'undefined') return;
    const sentinel = rootElement.querySelector('[data-connectors-sentinel]');
    if (sentinel === null) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadNextPage(false);
    }, { rootMargin: '480px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadNextPage, subview, servers.length, total, loadingMore, moreError]);

  const selectCategory = (next: PreviewCategorySelection): void => {
    setCategory(next);
  };

  const resetFilters = (): void => {
    setQuery('');
    setCategory('');
  };

  const handleSubviewKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = buttons.findIndex((button) => button.getAttribute('aria-selected') === 'true');
    if (current < 0) return;
    const next = event.key === 'ArrowRight' ? (current + 1) % buttons.length
      : event.key === 'ArrowLeft' ? (current - 1 + buttons.length) % buttons.length
        : event.key === 'Home' ? 0 : buttons.length - 1;
    buttons[next]?.focus();
    buttons[next]?.click();
  };

  const subviewLabel = (view: PreviewSubview): string => (
    view === 'market'
      ? messages.previewMarketTab
      : view === 'installed' ? messages.previewInstalledTab : messages.previewToolsTab
  );

  return (
    <div className="ea-connectors-preview" data-connectors-preview="" ref={previewRootRef}>
      <div className="ea-connectors-preview-toolbar">
        <div
          className="ea-connectors-preview-views"
          role="tablist"
          aria-label={messages.title}
          onKeyDown={handleSubviewKeyDown}
        >
          {PREVIEW_SUBVIEWS.map((view) => (
            <button
              key={view}
              className={`ea-connectors-preview-view${subview === view ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={subview === view}
              onClick={() => setSubview(view)}
            >
              {subviewLabel(view)}
              {view === 'market' ? (
                <span className="ea-connectors-preview-tab-count">
                  {formatConnectorsNumber(total, locale)}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <label className="ea-connectors-preview-search">
          <SearchIcon />
          <input
            value={query}
            placeholder={messages.previewSearchPlaceholder}
            aria-label={messages.previewSearchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </label>
        <button className="ea-button ea-connectors-preview-add" type="button" onClick={onAddConnection}>
          + {messages.previewAddConnection}
        </button>
        <button
          className="ea-connectors-preview-refresh"
          type="button"
          aria-label={messages.previewRefresh}
          title={messages.previewRefresh}
          disabled={loading}
          onClick={() => setLoadRevision((value) => value + 1)}
        >
          <RefreshIcon />
        </button>
      </div>

      {subview === 'installed' ? (
        <section className="ea-connectors-preview-empty-card">
          <strong>{messages.previewInstalledTitle}</strong>
          <p>{messages.previewInstalledBody}</p>
          <div className="ea-connectors-preview-empty-actions">
            <button className="ea-connectors-preview-btn is-ghost" type="button" onClick={() => setSubview('market')}>{messages.previewBackToMarket}</button>
          </div>
        </section>
      ) : null}

      {subview === 'tools' ? (
        <section className="ea-connectors-preview-empty-card">
          <strong>{messages.previewToolsTitle}</strong>
          <p>{messages.previewToolsBody}</p>
          <div className="ea-connectors-preview-empty-actions">
            <button className="ea-connectors-preview-btn is-ghost" type="button" onClick={() => setSubview('market')}>{messages.previewBackToMarket}</button>
          </div>
        </section>
      ) : null}

      {subview === 'market' ? (
        <>
          <div className="ea-connectors-preview-rail" role="group" aria-label={messages.category}>
            {PREVIEW_RAIL_CODES.map((code) => (
              <button
                key={code === '' ? 'all' : code}
                type="button"
                aria-pressed={category === code}
                className={`ea-connectors-preview-chip${category === code ? ' is-active' : ''}`}
                onClick={() => selectCategory(code)}
              >
                {railLabel(code, messages)}
              </button>
            ))}
          </div>

          {category === '' && query.trim().length === 0 && total > 0 ? (
            <aside className="ea-connectors-preview-banner" aria-label={messages.previewGuideTitle}>
              <div className="ea-connectors-preview-banner-copy">
                <strong>{messages.previewFirstUseTitle}</strong>
                {messages.previewFirstUseBody}
              </div>
              <div className="ea-connectors-preview-banner-actions">
                <button
                  className="ea-connectors-preview-btn"
                  type="button"
                  onClick={() => selectCategory('recommended')}
                >{messages.previewFirstUseRecommended}</button>
                <button
                  className="ea-connectors-preview-btn is-ghost"
                  type="button"
                  onClick={() => setGuideOpen(true)}
                >{messages.previewFirstUseGuide}</button>
              </div>
            </aside>
          ) : null}

          {shelvesErrorText.length > 0 ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.loadFailed} {shelvesErrorText}</p>
              <button className="ea-text-button" type="button" onClick={() => setLoadRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : null}

          {loading && servers.length === 0 ? (
            <div className="ea-connectors-preview-grid" role="status" aria-label={messages.loading}>
              {Array.from({ length: PREVIEW_SKELETON_COUNT }, (_, index) => (
                <div className="ea-connectors-preview-skeleton" key={index} aria-hidden="true">
                  <span className="ea-connectors-preview-skeleton-icon" />
                  <span className="ea-connectors-preview-skeleton-line" />
                  <span className="ea-connectors-preview-skeleton-line is-short" />
                </div>
              ))}
            </div>
          ) : error !== null && servers.length === 0 ? (
            <div className="ea-connectors-preview-state is-error" role="alert">
              <p>{messages.loadFailed} {errorText}</p>
              <button className="ea-text-button" type="button" onClick={() => setLoadRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : flatCards.length > 0 ? (
            <>
              <div className="ea-connectors-preview-grid" data-connectors-grid="">
                {flatCards.map((card) => (
                  <ConnectorStorefrontCard
                    key={card.server.id}
                    card={card}
                    messages={messages}
                    onOpenDetails={onOpenDetails}
                    onConfigure={onConfigure}
                  />
                ))}
              </div>
              {hasMore || moreError !== null ? (
                <>
                  <div data-connectors-sentinel="" aria-hidden="true" />
                  {moreError !== null ? (
                    <div className="ea-connectors-preview-state is-error" role="alert">
                      <p>{messages.loadFailed} {moreErrorText}</p>
                      <button className="ea-text-button" type="button" onClick={() => { void loadNextPage(true); }}>{messages.retry}</button>
                    </div>
                  ) : (
                    <div className="ea-connectors-preview-more">
                      <button className="ea-button" type="button" disabled={loadingMore} onClick={() => { void loadNextPage(false); }}>
                        {loadingMore ? messages.previewLoadingMore : messages.previewLoadMore}
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </>
          ) : hasMore && moreError === null ? (
            <>
              <div className="ea-connectors-preview-state" role="status">
                <p>{messages.loading}</p>
              </div>
              <div data-connectors-sentinel="" aria-hidden="true" />
            </>
          ) : (
            <div className="ea-connectors-preview-state">
              <p>
                {query.trim().length > 0
                  ? messages.previewEmptySearch
                  : category === 'recommended'
                    ? messages.previewEmptyFeatured
                    : total === 0 ? messages.previewEmptyCatalog : messages.previewEmptyCategory}
              </p>
              {filtersActive ? (
                <button className="ea-button" type="button" onClick={resetFilters}>{messages.previewResetFilters}</button>
              ) : null}
              {moreError !== null ? (
                <div className="ea-connectors-preview-state is-error" role="alert">
                  <p>{messages.loadFailed} {moreErrorText}</p>
                  <button className="ea-text-button" type="button" onClick={() => { void loadNextPage(true); }}>{messages.retry}</button>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {guideOpen ? (
        <AccessibleDialog
          className="ea-drawer ea-connectors-preview-guide-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy={guideTitleId}
          onClose={() => setGuideOpen(false)}
        >
          <header className="ea-drawer-header">
            <div>
              <h2 id={guideTitleId}>{messages.previewGuideTitle}</h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => setGuideOpen(false)}>×</button>
          </header>
          <div className="ea-drawer-body">
            <p className="ea-connectors-preview-guide-intro">{messages.previewGuideIntro}</p>
            <ol className="ea-connectors-preview-guide-steps">
              <li>{messages.previewGuideStep1}</li>
              <li>{messages.previewGuideStep2}</li>
              <li>{messages.previewGuideStep3}</li>
              <li>{messages.previewGuideStep4}</li>
            </ol>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button is-primary" type="button" onClick={() => setGuideOpen(false)}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
