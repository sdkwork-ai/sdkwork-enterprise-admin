import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import {
  clientDownloadsMessagesFor,
  type ClientDownloadsLocale,
  type ClientDownloadsMessages,
} from '../i18n.ts';
import {
  CLIENT_RELEASE_MARKET_STATUSES,
  EnterpriseAdminClientDownloadsServiceError,
  type ClientChannel,
  type ClientRelease,
  type ClientReleaseMarketStatus,
  type ClientReleasePage,
  type EnterpriseAdminClientDownloadsService,
} from '../services/enterpriseAdminClientDownloadsService.ts';

export interface AdminClientDownloadsPageProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
}

const RELEASE_PAGE_SIZES = [20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = RELEASE_PAGE_SIZES[0];
const CHANNEL_PAGE_SIZE = 200;
type MarketStatusFilter = ClientReleaseMarketStatus | 'all';

/** Replaces `{name}` placeholders in one localized template. */
export function formatClientDownloadsMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/** Maps a typed service error to localized copy for the client-downloads page. */
export function clientDownloadsErrorMessage(
  reason: unknown,
  messages: ClientDownloadsMessages,
): string {
  if (reason instanceof EnterpriseAdminClientDownloadsServiceError) {
    const values: Readonly<Record<EnterpriseAdminClientDownloadsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return values[reason.code];
  }
  return messages.operationFailed;
}

const MARKET_STATUS_LABELS: Readonly<Record<ClientReleaseMarketStatus, keyof ClientDownloadsMessages>> = {
  draft: 'statusDraft',
  submitted: 'statusSubmitted',
  in_review: 'statusInReview',
  approved: 'statusApproved',
  rejected: 'statusRejected',
  published: 'statusPublished',
  retired: 'statusRetired',
};

const MARKET_STATUS_TONES: Readonly<Record<ClientReleaseMarketStatus, string>> = {
  draft: 'is-inactive',
  submitted: 'is-pending',
  in_review: 'is-pending',
  approved: 'is-active',
  rejected: 'is-error',
  published: 'is-active',
  retired: 'is-expired',
};

function marketStatusLabel(status: ClientReleaseMarketStatus, messages: ClientDownloadsMessages): string {
  return messages[MARKET_STATUS_LABELS[status]];
}

function marketStatusTone(status: ClientReleaseMarketStatus): string {
  return MARKET_STATUS_TONES[status];
}

function formatDateTime(
  value: string | null,
  locale: ClientDownloadsLocale,
  messages: ClientDownloadsMessages,
): string {
  if (value === null) return messages.notAvailable;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
    .format(new Date(timestamp));
}

/** Only renders server-provided store links with an http(s) scheme. */
function safeStoreUrl(value: string | null): string | null {
  if (value === null) return null;
  return /^https?:\/\//iu.test(value) ? value : null;
}

/**
 * Client release distribution page for the Enterprise Admin PC surface.
 *
 * Data source: the Appstore backend admin API only (`appstore.marketReleases.list` and
 * `appstore.marketChannels.list`) through the injected service. The backend admin API
 * publishes no release artifact read and no download URL resolution, so artifact
 * inventory, checksums, and installer downloads render an explicit unavailable state
 * instead of fabricated data.
 */
export function AdminClientDownloadsPage({ service, locale }: AdminClientDownloadsPageProps) {
  const messages = clientDownloadsMessagesFor(locale);
  const [releaseIdInput, setReleaseIdInput] = useState('');
  const [channelIdInput, setChannelIdInput] = useState('');
  const [marketStatus, setMarketStatus] = useState<MarketStatusFilter>('all');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [cursors, setCursors] = useState<readonly (string | null)[]>([null]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [result, setResult] = useState<ClientReleasePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<ClientRelease | null>(null);
  const [channels, setChannels] = useState<readonly ClientChannel[]>([]);
  const [channelError, setChannelError] = useState<unknown>(null);
  const listRequest = useRef(0);
  const baseId = useId();
  const detailTitleId = `${baseId}-release-detail-title`;
  const releaseIdFilter = useDebouncedValue(releaseIdInput.trim());
  const channelIdFilter = useDebouncedValue(channelIdInput.trim());
  const cursor = cursors[cursorIndex] ?? null;

  useEffect(() => {
    setCursors([null]);
    setCursorIndex(0);
  }, [channelIdFilter, marketStatus, pageSize, releaseIdFilter]);

  useEffect(() => {
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listReleases({
      pageSize,
      marketStatus,
      ...(releaseIdFilter.length > 0 ? { releaseId: releaseIdFilter } : {}),
      ...(channelIdFilter.length > 0 ? { channelId: channelIdFilter } : {}),
      ...(cursor === null ? {} : { cursor }),
    }).then((next) => {
      if (request !== listRequest.current) return;
      setResult(next);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [channelIdFilter, cursor, marketStatus, pageSize, releaseIdFilter, revision, service]);

  useEffect(() => {
    let current = true;
    setChannelError(null);
    void service.listChannels({ pageSize: CHANNEL_PAGE_SIZE }).then((next) => {
      if (current) setChannels(next.items);
    }).catch((reason: unknown) => {
      if (current) {
        setChannels([]);
        setChannelError(reason);
      }
    });
    return () => {
      current = false;
    };
  }, [revision, service]);

  const channelDirectory = useMemo(() => {
    const entries = channels.map((channel) => [channel.id, channel] as const);
    return new Map<string, ClientChannel>(entries);
  }, [channels]);

  const channelLabel = useCallback(
    (channelId: string): string => channelDirectory.get(channelId)?.channelCode ?? channelId,
    [channelDirectory],
  );

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  const resetFilters = (): void => {
    setReleaseIdInput('');
    setChannelIdInput('');
    setMarketStatus('all');
    setPageSize(DEFAULT_PAGE_SIZE);
  };

  const goToNextPage = (): void => {
    const nextCursor = result?.pageInfo.nextCursor ?? null;
    if (nextCursor === null) return;
    setCursors((list) => [...list.slice(0, cursorIndex + 1), nextCursor]);
    setCursorIndex((index) => index + 1);
  };

  const goToPreviousPage = (): void => {
    setCursorIndex((index) => Math.max(0, index - 1));
  };

  const items = result?.items ?? [];
  const hasFilters = releaseIdInput.trim().length > 0
    || channelIdInput.trim().length > 0
    || marketStatus !== 'all';
  const loadErrorText = loadError === null ? '' : clientDownloadsErrorMessage(loadError, messages);
  const storeUrl = selected === null ? null : safeStoreUrl(selected.storeUrl);
  const showEmptyState = !loading && loadError === null && result !== null && items.length === 0;

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.eyebrow}</p>
        <h2>{messages.title}</h2>
        <p>{messages.description}</p>
      </section>

      <div className="ea-message is-warning" role="note">
        <strong>{messages.capabilityNoticeTitle}</strong>
        <p>{messages.capabilityNoticeBody}</p>
      </div>

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={releaseIdInput}
              placeholder={messages.releaseIdPlaceholder}
              aria-label={messages.releaseIdFilter}
              onChange={(event) => { setReleaseIdInput(event.target.value); }}
            />
          </label>
          <label className="ea-search-field">
            <input
              value={channelIdInput}
              placeholder={messages.channelIdPlaceholder}
              aria-label={messages.channelIdFilter}
              onChange={(event) => { setChannelIdInput(event.target.value); }}
            />
          </label>
          <label className="ea-select-field">
            {messages.marketStatusFilter}
            <select
              value={marketStatus}
              aria-label={messages.marketStatusFilter}
              onChange={(event) => { setMarketStatus(event.target.value as MarketStatusFilter); }}
            >
              <option value="all">{messages.allStatuses}</option>
              {CLIENT_RELEASE_MARKET_STATUSES.map((status) => (
                <option key={status} value={status}>{marketStatusLabel(status, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-select-field">
            {messages.pageSizeLabel}
            <select
              value={String(pageSize)}
              aria-label={messages.pageSizeLabel}
              onChange={(event) => { setPageSize(Number(event.target.value)); }}
            >
              {RELEASE_PAGE_SIZES.map((size) => (
                <option key={size} value={String(size)}>{size}</option>
              ))}
            </select>
          </label>
          <button className="ea-text-button" type="button" disabled={!hasFilters} onClick={resetFilters}>
            {messages.resetFilters}
          </button>
          <span className="ea-toolbar-spacer" />
          {result !== null ? (
            <span className="ea-muted">
              {result.pageInfo.totalItems !== null
                ? formatClientDownloadsMessage(messages.total, { total: result.pageInfo.totalItems })
                : formatClientDownloadsMessage(messages.loadedCount, { count: items.length })}
            </span>
          ) : null}
        </div>

        {channelError !== null ? (
          <div className="ea-message is-warning" role="status">{messages.channelDirectoryFailed}</div>
        ) : null}

        {loadError !== null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.loadFailed}</strong>
            <p>{loadErrorText}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}

        {loading && result === null ? (
          <div className="ea-table-state" role="status">
            <span className="ea-spinner" />
            <p>{messages.loading}</p>
          </div>
        ) : null}

        {showEmptyState ? (
          <div className="ea-table-state">
            <strong>{hasFilters ? messages.noResults : messages.emptyList}</strong>
            <p>{hasFilters ? messages.noResultsHint : messages.emptyListHint}</p>
          </div>
        ) : null}

        {result !== null && items.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.title}>
              <thead>
                <tr>
                  <th scope="col">{messages.marketReleaseNo}</th>
                  <th scope="col">{messages.releaseId}</th>
                  <th scope="col">{messages.channel}</th>
                  <th scope="col">{messages.marketStatus}</th>
                  <th scope="col">{messages.rolloutPercent}</th>
                  <th scope="col">{messages.releasedAt}</th>
                  <th scope="col">{messages.updatedAt}</th>
                  <th scope="col">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((release) => (
                  <tr key={release.id}>
                    <td><strong>{release.marketReleaseNo}</strong></td>
                    <td>{release.releaseId}</td>
                    <td>{channelLabel(release.channelId)}</td>
                    <td>
                      <span className={`ea-status-badge ${marketStatusTone(release.marketStatus)}`}>
                        <i />
                        {marketStatusLabel(release.marketStatus, messages)}
                      </span>
                    </td>
                    <td>{release.rolloutPercent === null ? messages.notAvailable : `${release.rolloutPercent}%`}</td>
                    <td>{formatDateTime(release.releasedAt, locale, messages)}</td>
                    <td>{formatDateTime(release.updatedAt, locale, messages)}</td>
                    <td className="ea-action-cell">
                      <button className="ea-text-button" type="button" onClick={() => { setSelected(release); }}>
                        {messages.viewDetails}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {result !== null && items.length > 0 ? (
          <div className="ea-pagination">
            <span>{formatClientDownloadsMessage(messages.pageLabel, { page: cursorIndex + 1 })}</span>
            <div className="ea-pagination-controls ea-order-pagination">
              <button
                className="ea-button"
                type="button"
                disabled={loading || cursorIndex === 0}
                onClick={goToPreviousPage}
              >
                {messages.previousPage}
              </button>
              <button
                className="ea-button"
                type="button"
                disabled={loading || !result.pageInfo.hasMore || result.pageInfo.nextCursor === null}
                onClick={goToNextPage}
              >
                {messages.nextPage}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {selected !== null ? (
        <AccessibleDialog
          className="ea-drawer"
          overlayClassName="ea-drawer-overlay"
          labelledBy={detailTitleId}
          busy={false}
          onClose={() => { setSelected(null); }}
        >
          <header className="ea-drawer-header">
            <div>
              <p className="ea-eyebrow">{messages.detailsTitle}</p>
              <h2 id={detailTitleId}>{selected.marketReleaseNo}</h2>
            </div>
            <button className="ea-text-button" type="button" onClick={() => { setSelected(null); }}>
              {messages.close}
            </button>
          </header>
          <div className="ea-drawer-body">
            <dl className="ea-detail-list">
              <div><dt>{messages.detailMarketReleaseId}</dt><dd>{selected.id}</dd></div>
              <div><dt>{messages.detailReleaseId}</dt><dd>{selected.releaseId}</dd></div>
              <div><dt>{messages.detailListingId}</dt><dd>{selected.listingId}</dd></div>
              <div><dt>{messages.detailAppId}</dt><dd>{selected.appId}</dd></div>
              <div><dt>{messages.detailChannelId}</dt><dd>{channelLabel(selected.channelId)}</dd></div>
              <div>
                <dt>{messages.detailMarketStatus}</dt>
                <dd>
                  <span className={`ea-status-badge ${marketStatusTone(selected.marketStatus)}`}>
                    <i />
                    {marketStatusLabel(selected.marketStatus, messages)}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{messages.detailRolloutPercent}</dt>
                <dd>{selected.rolloutPercent === null ? messages.notAvailable : `${selected.rolloutPercent}%`}</dd>
              </div>
              <div>
                <dt>{messages.detailCountries}</dt>
                <dd>
                  {selected.countries.length === 0
                    ? messages.notAvailable
                    : selected.countries.join(', ')}
                </dd>
              </div>
              <div>
                <dt>{messages.detailStoreUrl}</dt>
                <dd>
                  {storeUrl === null ? messages.notAvailable : (
                    <a className="ea-text-button" href={storeUrl} target="_blank" rel="noreferrer noopener">
                      {storeUrl}
                    </a>
                  )}
                </dd>
              </div>
              <div><dt>{messages.detailExternalReleaseId}</dt><dd>{selected.externalReleaseId ?? messages.notAvailable}</dd></div>
              <div><dt>{messages.detailSubmittedAt}</dt><dd>{formatDateTime(selected.submittedAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailApprovedAt}</dt><dd>{formatDateTime(selected.approvedAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailReleasedAt}</dt><dd>{formatDateTime(selected.releasedAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailRejectedAt}</dt><dd>{formatDateTime(selected.rejectedAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailLastSyncedAt}</dt><dd>{formatDateTime(selected.lastSyncedAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailCreatedAt}</dt><dd>{formatDateTime(selected.createdAt, locale, messages)}</dd></div>
              <div><dt>{messages.detailUpdatedAt}</dt><dd>{formatDateTime(selected.updatedAt, locale, messages)}</dd></div>
            </dl>
            <h3>{messages.artifactsTitle}</h3>
            <div className="ea-message is-warning" role="note">
              <strong>{messages.artifactsUnavailable}</strong>
              <p>{messages.artifactsUnavailableHint}</p>
            </div>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setSelected(null); }}>
              {messages.close}
            </button>
          </footer>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
