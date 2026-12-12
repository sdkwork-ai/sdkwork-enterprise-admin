import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import './clientDownloads.css';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import {
  clientDownloadsMessagesFor,
  type ClientDownloadsLocale,
  type ClientDownloadsMessages,
} from '../i18n.ts';
import {
  CLIENT_RELEASE_MARKET_STATUSES,
  CLIENT_RELEASE_STATUSES,
  EnterpriseAdminClientDownloadsServiceError,
  type ClientChannel,
  type ClientDownloadGrant,
  type ClientRelease,
  type ClientReleaseArtifact,
  type ClientReleaseArtifactPage,
  type ClientReleaseMarketStatus,
  type ClientReleasePage,
  type ClientReleaseRecord,
  type ClientReleaseRecordPage,
  type ClientReleaseStatus,
  type EnterpriseAdminClientDownloadsService,
} from '../services/enterpriseAdminClientDownloadsService.ts';

export interface AdminClientDownloadsPageProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
}

const RELEASE_PAGE_SIZES = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;
const CHANNEL_PAGE_SIZE = 200;
const ARTIFACT_PAGE_SIZE = 100;
type MarketStatusFilter = ClientReleaseMarketStatus | 'all';
type ReleaseStatusFilter = ClientReleaseStatus | 'all';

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

const RELEASE_STATUS_LABELS: Readonly<Record<ClientReleaseStatus, keyof ClientDownloadsMessages>> = {
  draft: 'statusDraft',
  submitted: 'statusSubmitted',
  approved: 'statusApproved',
  published: 'statusPublished',
  retired: 'statusRetired',
};

const RELEASE_STATUS_TONES: Readonly<Record<ClientReleaseStatus, string>> = {
  draft: 'is-inactive',
  submitted: 'is-pending',
  approved: 'is-active',
  published: 'is-active',
  retired: 'is-expired',
};

const ARTIFACT_STATUS_LABELS: Readonly<Record<string, keyof ClientDownloadsMessages>> = {
  pending: 'statusPending',
  verified: 'statusVerified',
  rejected: 'statusRejected',
  retired: 'statusRetired',
};

const ARTIFACT_STATUS_TONES: Readonly<Record<string, string>> = {
  pending: 'is-pending',
  verified: 'is-active',
  rejected: 'is-error',
  retired: 'is-expired',
};

function marketStatusLabel(status: ClientReleaseMarketStatus, messages: ClientDownloadsMessages): string {
  return messages[MARKET_STATUS_LABELS[status]];
}

function marketStatusTone(status: ClientReleaseMarketStatus): string {
  return MARKET_STATUS_TONES[status];
}

function releaseStatusLabel(status: ClientReleaseStatus, messages: ClientDownloadsMessages): string {
  return messages[RELEASE_STATUS_LABELS[status]];
}

function releaseStatusTone(status: ClientReleaseStatus): string {
  return RELEASE_STATUS_TONES[status];
}

function artifactStatusLabel(status: string, messages: ClientDownloadsMessages): string {
  const key = ARTIFACT_STATUS_LABELS[status];
  return key === undefined ? status : messages[key];
}

function artifactStatusTone(status: string): string {
  return ARTIFACT_STATUS_TONES[status] ?? 'is-inactive';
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

/** Formats the owning module's raw byte count without rounding it away. */
function formatFileSize(value: string, locale: ClientDownloadsLocale): string {
  if (!/^[0-9]+$/u.test(value)) return value;
  const bytes = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(bytes)) return value;
  return `${new Intl.NumberFormat(locale).format(bytes)} B`;
}

/** Only renders server-provided store links with an http(s) scheme. */
function safeStoreUrl(value: string | null): string | null {
  if (value === null) return null;
  return /^https?:\/\//iu.test(value) ? value : null;
}

interface DownloadState {
  readonly artifactId: string;
  readonly phase: 'requesting' | 'ready' | 'failed';
  readonly grant: ClientDownloadGrant | null;
  readonly error: unknown;
}

/**
 * Client releases and downloads page for the Enterprise Admin PC surface.
 *
 * Data source: the Appstore backend admin API only, through the injected
 * service — `appstore.releases.list`/`.retrieve`/`.artifacts.list` for the
 * release inventory, `appstore.marketReleases.list`/`appstore.marketChannels.list`
 * for market distribution, and `appstore.downloadGrants.create` for the
 * server-issued, short-lived download URL. The page never builds a URL,
 * checksum, or size on its own.
 */
export function AdminClientDownloadsPage({ service, locale }: AdminClientDownloadsPageProps) {
  const messages = clientDownloadsMessagesFor(locale);

  return (
    <div className="ea-page-stack ea-client-downloads-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      <div className="ea-message is-info" role="note">
        <strong>{messages.downloadNoticeTitle}</strong>
        <p>{messages.downloadNoticeBody}</p>
      </div>

      <ClientReleasesPanel service={service} locale={locale} messages={messages} />
      <MarketDistributionPanel service={service} locale={locale} messages={messages} />
    </div>
  );
}

interface PanelProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
}

function ClientReleasesPanel({ service, locale, messages }: PanelProps) {
  const [queryInput, setQueryInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReleaseStatusFilter>('all');
  const [platformInput, setPlatformInput] = useState('');
  const [listingInput, setListingInput] = useState('');
  const [channelInput, setChannelInput] = useState('');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [cursors, setCursors] = useState<readonly (string | null)[]>([null]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [result, setResult] = useState<ClientReleaseRecordPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<ClientReleaseRecord | null>(null);
  const listRequest = useRef(0);
  const baseId = useId();
  const query = useDebouncedValue(queryInput.trim());
  const platform = useDebouncedValue(platformInput.trim());
  const listingId = useDebouncedValue(listingInput.trim());
  const channelId = useDebouncedValue(channelInput.trim());
  const cursor = cursors[cursorIndex] ?? null;

  useEffect(() => {
    setCursors([null]);
    setCursorIndex(0);
  }, [channelId, listingId, pageSize, platform, query, statusFilter]);

  useEffect(() => {
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listClientReleases({
      pageSize,
      status: statusFilter,
      ...(query.length > 0 ? { q: query } : {}),
      ...(platform.length > 0 ? { platform } : {}),
      ...(listingId.length > 0 ? { listingId } : {}),
      ...(channelId.length > 0 ? { channelId } : {}),
      ...(cursor === null ? {} : { cursor }),
    }).then((next) => {
      if (request !== listRequest.current) return;
      setResult(next);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [channelId, cursor, listingId, pageSize, platform, query, revision, service, statusFilter]);

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  const resetFilters = (): void => {
    setQueryInput('');
    setStatusFilter('all');
    setPlatformInput('');
    setListingInput('');
    setChannelInput('');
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
  const hasFilters = queryInput.trim().length > 0
    || platformInput.trim().length > 0
    || listingInput.trim().length > 0
    || channelInput.trim().length > 0
    || statusFilter !== 'all';
  const loadErrorText = loadError === null ? '' : clientDownloadsErrorMessage(loadError, messages);
  const showEmptyState = !loading && loadError === null && result !== null && items.length === 0;

  return (
    <>
      <section className="ea-panel ea-table-panel" aria-label={messages.clientReleasesTitle}>
        <header className="ea-panel-heading">
          <div>
            <h3>{messages.clientReleasesTitle}</h3>
            <p className="ea-muted">{messages.clientReleasesDescription}</p>
          </div>
        </header>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={queryInput}
              placeholder={messages.clientSearchPlaceholder}
              aria-label={messages.clientSearchLabel}
              onChange={(event) => { setQueryInput(event.target.value); }}
            />
          </label>
          <label className="ea-select-field">
            {messages.clientStatusFilter}
            <select
              value={statusFilter}
              aria-label={messages.clientStatusFilter}
              onChange={(event) => { setStatusFilter(event.target.value as ReleaseStatusFilter); }}
            >
              <option value="all">{messages.allStatuses}</option>
              {CLIENT_RELEASE_STATUSES.map((status) => (
                <option key={status} value={status}>{releaseStatusLabel(status, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-search-field">
            <input
              value={platformInput}
              placeholder={messages.platformPlaceholder}
              aria-label={messages.platformFilter}
              onChange={(event) => { setPlatformInput(event.target.value); }}
            />
          </label>
          <label className="ea-search-field">
            <input
              value={listingInput}
              placeholder={messages.listingIdPlaceholder}
              aria-label={messages.listingIdFilter}
              onChange={(event) => { setListingInput(event.target.value); }}
            />
          </label>
          <label className="ea-search-field">
            <input
              value={channelInput}
              placeholder={messages.clientChannelIdPlaceholder}
              aria-label={messages.clientChannelIdFilter}
              onChange={(event) => { setChannelInput(event.target.value); }}
            />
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
                ? formatClientDownloadsMessage(messages.clientTotal, { total: result.pageInfo.totalItems })
                : formatClientDownloadsMessage(messages.clientLoadedCount, { count: items.length })}
            </span>
          ) : null}
        </div>

        {loadError !== null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.clientListLoadFailed}</strong>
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
            <strong>{hasFilters ? messages.clientListNoResults : messages.clientListEmpty}</strong>
            <p>{hasFilters ? messages.clientListNoResultsHint : messages.clientListEmptyHint}</p>
          </div>
        ) : null}

        {result !== null && items.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.clientReleasesTitle}>
              <thead>
                <tr>
                  <th scope="col">{messages.versionName}</th>
                  <th scope="col">{messages.versionCode}</th>
                  <th scope="col">{messages.releaseNo}</th>
                  <th scope="col">{messages.channel}</th>
                  <th scope="col">{messages.releaseStatus}</th>
                  <th scope="col">{messages.createdAt}</th>
                  <th scope="col">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((release) => (
                  <tr key={release.id}>
                    <td><strong>{release.versionName}</strong></td>
                    <td>{release.versionCode}</td>
                    <td>{release.releaseNo}</td>
                    <td>{release.channelId}</td>
                    <td>
                      <span className={`ea-status-badge ${releaseStatusTone(release.releaseStatus)}`}>
                        <i />
                        {releaseStatusLabel(release.releaseStatus, messages)}
                      </span>
                    </td>
                    <td>{formatDateTime(release.createdAt, locale, messages)}</td>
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
        <ReleaseDetailDrawer
          service={service}
          locale={locale}
          messages={messages}
          release={selected}
          titleId={`${baseId}-client-release-title`}
          onClose={() => { setSelected(null); }}
        />
      ) : null}
    </>
  );
}

interface ReleaseDetailDrawerProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
  readonly release: ClientReleaseRecord;
  readonly titleId: string;
  readonly onClose: () => void;
}

interface ArtifactState {
  readonly items: readonly ClientReleaseArtifact[];
  readonly pageInfo: ClientReleaseArtifactPage['pageInfo'] | null;
  readonly loading: boolean;
  readonly error: unknown;
}

function ReleaseDetailDrawer({
  service,
  locale,
  messages,
  release,
  titleId,
  onClose,
}: ReleaseDetailDrawerProps) {
  const [detail, setDetail] = useState<ClientReleaseRecord>(release);
  const [artifacts, setArtifacts] = useState<ArtifactState>({
    items: [],
    pageInfo: null,
    loading: true,
    error: null,
  });
  const [download, setDownload] = useState<DownloadState | null>(null);
  const artifactRequest = useRef(0);

  const loadArtifacts = useCallback((cursor: string | null): void => {
    const request = ++artifactRequest.current;
    setArtifacts((current) => ({ ...current, loading: true, error: null }));
    void service.listReleaseArtifacts(release.id, {
      pageSize: ARTIFACT_PAGE_SIZE,
      ...(cursor === null ? {} : { cursor }),
    }).then((page) => {
      if (request !== artifactRequest.current) return;
      setArtifacts((current) => ({
        items: cursor === null ? page.items : [...current.items, ...page.items],
        pageInfo: page.pageInfo,
        loading: false,
        error: null,
      }));
    }).catch((reason: unknown) => {
      if (request === artifactRequest.current) {
        setArtifacts((current) => ({ ...current, loading: false, error: reason }));
      }
    });
  }, [release.id, service]);

  useEffect(() => {
    let current = true;
    void service.retrieveClientRelease(release.id).then((next) => {
      if (current) setDetail(next);
    }).catch(() => {
      // The list row already carries the owned release facts; a failed detail
      // refresh keeps the row projection instead of blanking the drawer.
    });
    return () => {
      current = false;
    };
  }, [release.id, service]);

  useEffect(() => {
    loadArtifacts(null);
    return () => {
      artifactRequest.current += 1;
    };
  }, [loadArtifacts]);

  const requestDownload = (artifact: ClientReleaseArtifact): void => {
    setDownload({ artifactId: artifact.id, phase: 'requesting', grant: null, error: null });
    void service.createDownloadGrant({ artifactId: artifact.id }).then((grant) => {
      setDownload({ artifactId: artifact.id, phase: 'ready', grant, error: null });
    }).catch((error: unknown) => {
      setDownload({ artifactId: artifact.id, phase: 'failed', grant: null, error });
    });
  };

  const artifactErrorText = artifacts.error === null
    ? ''
    : clientDownloadsErrorMessage(artifacts.error, messages);
  const downloadErrorText = download?.phase === 'failed'
    ? clientDownloadsErrorMessage(download.error, messages)
    : '';
  const downloadExpiresAt = download?.grant === null || download?.grant === undefined
    ? messages.notAvailable
    : formatDateTime(download.grant.delivery.downloadUrlExpiresAt, locale, messages);

  return (
    <AccessibleDialog
      className="ea-drawer ea-client-downloads-drawer"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      busy={false}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <p className="ea-eyebrow">{messages.releaseDetailsTitle}</p>
          <h2 id={titleId}>{detail.versionName}</h2>
        </div>
        <button className="ea-text-button" type="button" onClick={onClose}>
          {messages.close}
        </button>
      </header>
      <div className="ea-drawer-body">
        <dl className="ea-detail-list">
          <div><dt>{messages.detailReleaseNo}</dt><dd>{detail.releaseNo}</dd></div>
          <div><dt>{messages.detailVersionName}</dt><dd>{detail.versionName}</dd></div>
          <div><dt>{messages.detailVersionCode}</dt><dd>{detail.versionCode}</dd></div>
          <div>
            <dt>{messages.detailReleaseStatus}</dt>
            <dd>
              <span className={`ea-status-badge ${releaseStatusTone(detail.releaseStatus)}`}>
                <i />
                {releaseStatusLabel(detail.releaseStatus, messages)}
              </span>
            </dd>
          </div>
          <div><dt>{messages.detailBuildNumber}</dt><dd>{detail.buildNumber ?? messages.notAvailable}</dd></div>
          <div><dt>{messages.detailMinimumOsVersion}</dt><dd>{detail.minimumOsVersion ?? messages.notAvailable}</dd></div>
          <div><dt>{messages.detailListingId}</dt><dd>{detail.listingId}</dd></div>
          <div><dt>{messages.detailChannelId}</dt><dd>{detail.channelId}</dd></div>
          <div><dt>{messages.detailSubmittedAt}</dt><dd>{formatDateTime(detail.submittedAt, locale, messages)}</dd></div>
          <div><dt>{messages.detailApprovedAt}</dt><dd>{formatDateTime(detail.approvedAt, locale, messages)}</dd></div>
          <div><dt>{messages.detailPublishedAt}</dt><dd>{formatDateTime(detail.publishedAt, locale, messages)}</dd></div>
          <div><dt>{messages.detailRetiredAt}</dt><dd>{formatDateTime(detail.retiredAt, locale, messages)}</dd></div>
          <div><dt>{messages.detailCreatedAt}</dt><dd>{formatDateTime(detail.createdAt, locale, messages)}</dd></div>
          <div><dt>{messages.detailUpdatedAt}</dt><dd>{formatDateTime(detail.updatedAt, locale, messages)}</dd></div>
        </dl>

        <h3>{messages.artifactsTitle}</h3>

        {artifacts.error !== null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.artifactLoadFailed}</strong>
            <p>{artifactErrorText}</p>
            <button className="ea-button" type="button" onClick={() => { loadArtifacts(null); }}>
              {messages.retry}
            </button>
          </div>
        ) : null}

        {artifacts.loading && artifacts.items.length === 0 ? (
          <div className="ea-table-state" role="status">
            <span className="ea-spinner" />
            <p>{messages.loading}</p>
          </div>
        ) : null}

        {!artifacts.loading && artifacts.error === null && artifacts.items.length === 0 ? (
          <div className="ea-message is-warning" role="note">
            <strong>{messages.artifactEmpty}</strong>
            <p>{messages.artifactEmptyHint}</p>
          </div>
        ) : null}

        {artifacts.items.length > 0 ? (
          <>
            <div className="ea-table-scroll">
              <table className="ea-table" aria-label={messages.artifactsTitle}>
                <thead>
                  <tr>
                    <th scope="col">{messages.artifactName}</th>
                    <th scope="col">{messages.artifactPlatform}</th>
                    <th scope="col">{messages.artifactArchitecture}</th>
                    <th scope="col">{messages.artifactFormat}</th>
                    <th scope="col">{messages.artifactSize}</th>
                    <th scope="col">{messages.artifactChecksum}</th>
                    <th scope="col">{messages.artifactStatus}</th>
                    <th scope="col">{messages.artifactCreatedAt}</th>
                    <th scope="col">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {artifacts.items.map((artifact) => {
                    const requesting = download?.artifactId === artifact.id && download.phase === 'requesting';
                    return (
                      <tr key={artifact.id}>
                        <td><strong>{artifact.artifactNo}</strong></td>
                        <td>{artifact.platform}</td>
                        <td>{artifact.architecture}</td>
                        <td>{artifact.packageFormat}</td>
                        <td>{formatFileSize(artifact.fileSizeBytes, locale)}</td>
                        <td className="ea-client-downloads-checksum-cell"><code>{artifact.checksumSha256}</code></td>
                        <td>
                          <span className={`ea-status-badge ${artifactStatusTone(artifact.artifactStatus)}`}>
                            <i />
                            {artifactStatusLabel(artifact.artifactStatus, messages)}
                          </span>
                        </td>
                        <td>{formatDateTime(artifact.createdAt, locale, messages)}</td>
                        <td className="ea-action-cell">
                          <button
                            className="ea-text-button"
                            type="button"
                            disabled={requesting || artifact.artifactStatus !== 'verified'}
                            onClick={() => { requestDownload(artifact); }}
                          >
                            {requesting ? messages.downloading : messages.download}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {artifacts.pageInfo !== null && artifacts.pageInfo.hasMore && artifacts.pageInfo.nextCursor !== null ? (
              <button
                className="ea-button"
                type="button"
                disabled={artifacts.loading}
                onClick={() => { loadArtifacts(artifacts.pageInfo?.nextCursor ?? null); }}
              >
                {messages.loadMoreArtifacts}
              </button>
            ) : null}
          </>
        ) : null}

        {download?.phase === 'ready' && download.grant !== null ? (
          <div className="ea-message is-success" role="status">
            <strong>{messages.downloadReady}</strong>
            <p>
              <a
                className="ea-text-button ea-client-downloads-download-url"
                href={download.grant.delivery.downloadUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {download.grant.delivery.downloadUrl}
              </a>
            </p>
            <p>{formatClientDownloadsMessage(messages.downloadExpiresAt, { expiresAt: downloadExpiresAt })}</p>
            <p><code>{download.grant.delivery.checksumSha256}</code></p>
          </div>
        ) : null}

        {download?.phase === 'failed' ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.downloadFailed}</strong>
            <p>{downloadErrorText}</p>
          </div>
        ) : null}
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>
          {messages.close}
        </button>
      </footer>
    </AccessibleDialog>
  );
}

function MarketDistributionPanel({ service, locale, messages }: PanelProps) {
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
    <>
      <section className="ea-panel ea-table-panel" aria-label={messages.marketDistributionTitle}>
        <header className="ea-panel-heading">
          <div>
            <h3>{messages.marketDistributionTitle}</h3>
            <p className="ea-muted">{messages.marketDistributionDescription}</p>
          </div>
        </header>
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
            <table className="ea-table" aria-label={messages.marketDistributionTitle}>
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
          className="ea-drawer ea-client-downloads-drawer"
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
                    <a className="ea-client-downloads-download-url ea-text-button" href={storeUrl} target="_blank" rel="noreferrer noopener">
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
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setSelected(null); }}>
              {messages.close}
            </button>
          </footer>
        </AccessibleDialog>
      ) : null}
    </>
  );
}
