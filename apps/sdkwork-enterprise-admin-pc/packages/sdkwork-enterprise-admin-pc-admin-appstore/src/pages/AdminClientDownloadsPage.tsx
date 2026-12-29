import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import './clientDownloads.css';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { useCursorPaging } from '../hooks/useCursorPaging.ts';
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
const PUBLISHED_RELEASE_PAGE_SIZE = 20;
const CHANNEL_PAGE_SIZE = 200;
const ARTIFACT_PAGE_SIZE = 100;
type MarketStatusFilter = ClientReleaseMarketStatus | 'all';
type ReleaseStatusFilter = ClientReleaseStatus | 'all';

/** Device families used to recommend a matching installer to this visitor. */
export type ClientPlatformHint = 'windows' | 'macos' | 'linux' | 'android' | 'ios';
type PlatformFamily = ClientPlatformHint | 'other';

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

function formatDate(
  value: string | null,
  locale: ClientDownloadsLocale,
  messages: ClientDownloadsMessages,
): string {
  if (value === null) return messages.notAvailable;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(timestamp));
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

function localeDecimalSeparator(locale: ClientDownloadsLocale): string {
  const decimal = new Intl.NumberFormat(locale)
    .formatToParts(1.1)
    .find((part) => part.type === 'decimal');
  return decimal?.value ?? '.';
}

/**
 * Formats the owning module's raw byte count for people.
 *
 * The count stays a decimal string (it crosses the wire as an i64); BigInt
 * arithmetic and Intl grouping keep every digit intact. Sizes above one
 * kilobyte are rounded to one decimal for the card; the exact byte count is
 * shown in the file details disclosure.
 */
function formatFileSize(
  value: string,
  locale: ClientDownloadsLocale,
  messages: ClientDownloadsMessages,
): string {
  if (!/^[0-9]+$/u.test(value)) return value;
  const bytes = BigInt(value);
  const kibibyte = 1024n;
  let divisor = 1n;
  let template = messages.sizeBytes;
  if (bytes >= kibibyte ** 4n) {
    divisor = kibibyte ** 4n;
    template = messages.sizeTerabytes;
  } else if (bytes >= kibibyte ** 3n) {
    divisor = kibibyte ** 3n;
    template = messages.sizeGigabytes;
  } else if (bytes >= kibibyte ** 2n) {
    divisor = kibibyte ** 2n;
    template = messages.sizeMegabytes;
  } else if (bytes >= kibibyte) {
    divisor = kibibyte;
    template = messages.sizeKilobytes;
  }
  const formatter = new Intl.NumberFormat(locale);
  if (divisor === 1n) {
    return formatClientDownloadsMessage(template, { value: formatter.format(bytes) });
  }
  const tenths = (bytes * 10n + divisor / 2n) / divisor;
  const wholeText = formatter.format(tenths / 10n);
  const fraction = tenths % 10n;
  const valueText = fraction === 0n
    ? wholeText
    : `${wholeText}${localeDecimalSeparator(locale)}${fraction.toString()}`;
  return formatClientDownloadsMessage(template, { value: valueText });
}

/** Formats the exact byte count without rounding, for the file details disclosure. */
function formatExactFileSize(
  value: string,
  locale: ClientDownloadsLocale,
  messages: ClientDownloadsMessages,
): string {
  if (!/^[0-9]+$/u.test(value)) return value;
  return formatClientDownloadsMessage(messages.exactSize, {
    bytes: new Intl.NumberFormat(locale).format(BigInt(value)),
  });
}

const PLATFORM_FAMILIES: Readonly<Record<string, PlatformFamily>> = {
  windows: 'windows',
  win: 'windows',
  win32: 'windows',
  win64: 'windows',
  macos: 'macos',
  mac: 'macos',
  macosx: 'macos',
  darwin: 'macos',
  osx: 'macos',
  linux: 'linux',
  android: 'android',
  ios: 'ios',
  ipados: 'ios',
};

function platformFamily(platform: string): PlatformFamily {
  return PLATFORM_FAMILIES[platform.trim().toLowerCase()] ?? 'other';
}

function platformLabel(platform: string, messages: ClientDownloadsMessages): string {
  switch (platformFamily(platform)) {
    case 'windows': return messages.platformWindows;
    case 'macos': return messages.platformMacos;
    case 'linux': return messages.platformLinux;
    case 'android': return messages.platformAndroid;
    case 'ios': return messages.platformIos;
    default: return platform;
  }
}

function architectureLabel(architecture: string, messages: ClientDownloadsMessages): string {
  const normalized = architecture.trim().toLowerCase();
  if (['x86_64', 'x64', 'amd64', 'x86-64'].includes(normalized)) return messages.archX64;
  if (['arm64', 'aarch64', 'arm64-v8a'].includes(normalized)) return messages.archArm64;
  if (['x86', 'i386', 'i686', 'ia32', 'x86_32'].includes(normalized)) return messages.archX86;
  if (['universal', 'universal2', 'all'].includes(normalized)) return messages.archUniversal;
  return architecture;
}

function packageFormatLabel(packageFormat: string): string {
  return packageFormat.trim().toUpperCase() || packageFormat;
}

/**
 * Recommends a matching installer from the browser user agent.
 *
 * This is presentation only: it never gates an artifact, and the artifact
 * list still shows every platform the release publishes.
 */
export function detectClientPlatform(userAgent: string): ClientPlatformHint | null {
  const value = userAgent.toLowerCase();
  if (value.includes('windows')) return 'windows';
  if (value.includes('android')) return 'android';
  if (value.includes('iphone') || value.includes('ipad') || value.includes('ipod')) return 'ios';
  if (value.includes('macintosh') || value.includes('mac os') || value.includes('macos')) return 'macos';
  if (value.includes('linux') || value.includes('x11')) return 'linux';
  return null;
}

/** Only renders server-provided store links with an http(s) scheme. */
function safeStoreUrl(value: string | null): string | null {
  if (value === null) return null;
  return /^https?:\/\//iu.test(value) ? value : null;
}

/**
 * Picks the freshest published release in the list the owning module returned.
 * The backend lists releases newest-created first; taking the newest
 * publication timestamp also stays correct when pages are reordered.
 */
export function selectLatestPublishedRelease(
  items: readonly ClientReleaseRecord[],
): ClientReleaseRecord | null {
  if (items.length === 0) return null;
  const [first, ...rest] = items;
  if (first === undefined) return null;
  return rest.reduce((latest, candidate) => {
    const latestTime = Date.parse(latest.publishedAt ?? latest.createdAt);
    const candidateTime = Date.parse(candidate.publishedAt ?? candidate.createdAt);
    if (!Number.isFinite(candidateTime)) return latest;
    if (!Number.isFinite(latestTime) || candidateTime > latestTime) return candidate;
    return latest;
  }, first);
}

function PlatformGlyph({ family }: { readonly family: PlatformFamily }) {
  if (family === 'windows') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3 5.4 10.6 4.3v7.2H3zM11.7 4.2 21 3v8.5h-9.3zM3 12.6h7.6v7.1L3 18.6zM11.7 12.6H21V21l-9.3-1.3z" />
      </svg>
    );
  }
  if (family === 'macos') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="4" width="16" height="11" rx="2" />
        <path d="M2 19h20M9 19l.8-2h4.4l.8 2" />
      </svg>
    );
  }
  if (family === 'android' || family === 'ios') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
        <path d="M10.5 5.5h3M11 18.5h2" />
      </svg>
    );
  }
  if (family === 'linux') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="4" width="19" height="14" rx="2" />
        <path d="m6.5 9 3 2.5-3 2.5M12 14h4M8 21h8" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 4 7v10l8 4 8-4V7z" />
      <path d="m4 7 8 4 8-4M12 11v10" />
    </svg>
  );
}

interface PanelProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
}

function ClientDownloadsHero({ messages }: { readonly messages: ClientDownloadsMessages }) {
  const headingId = useId();
  return (
    <section className="ea-client-downloads-hero" aria-labelledby={headingId}>
      <div className="ea-client-downloads-hero-copy">
        <p className="ea-client-downloads-eyebrow">{messages.eyebrow}</p>
        <h2 id={headingId}>{messages.title}</h2>
        <p>{messages.description}</p>
      </div>
      <ul className="ea-client-downloads-hero-points">
        <li>{messages.heroPointPublished}</li>
        <li>{messages.heroPointVerified}</li>
        <li>{messages.heroPointShortLived}</li>
      </ul>
    </section>
  );
}

/**
 * Client downloads page for the Enterprise Admin PC surface.
 *
 * The primary flow is a visitor's: see the latest published client, pick the
 * installer for their device, and download it. Every installer and link still
 * comes from the owning Appstore service through the injected port —
 * `appstore.releases.list` / `.retrieve` / `.artifacts.list` for published
 * releases, `appstore.downloadGrants.create` for the server-issued short-lived
 * download URL. Drafts, review states, internal ids, and store distribution
 * records stay available to administrators behind the management view.
 */
export function AdminClientDownloadsPage({ service, locale }: AdminClientDownloadsPageProps) {
  const messages = clientDownloadsMessagesFor(locale);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminVisited, setAdminVisited] = useState(false);
  const baseId = useId();
  const adminTitleId = `${baseId}-admin-title`;
  const adminBodyId = `${baseId}-admin-body`;

  return (
    <div className="ea-page-stack ea-client-downloads-page ea-fill-page">
      <ClientDownloadsHero messages={messages} />

      <DownloadCatalog service={service} locale={locale} messages={messages} />

      <section className="ea-panel ea-client-downloads-admin" aria-labelledby={adminTitleId}>
        <div className="ea-client-downloads-admin-head">
          <div>
            <h3 id={adminTitleId}>{messages.adminToolsTitle}</h3>
            <p className="ea-muted">{messages.adminToolsDescription}</p>
          </div>
          <button
            className="ea-button"
            type="button"
            aria-expanded={showAdmin}
            aria-controls={adminBodyId}
            onClick={() => {
              setShowAdmin((value) => {
                if (!value) setAdminVisited(true);
                return !value;
              });
            }}
          >
            {showAdmin ? messages.hideAdminTools : messages.showAdminTools}
          </button>
        </div>
        <div id={adminBodyId} hidden={!showAdmin} className="ea-client-downloads-admin-body">
          {adminVisited ? (
            <>
              <ClientReleasesPanel service={service} locale={locale} messages={messages} />
              <MarketDistributionPanel service={service} locale={locale} messages={messages} />
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}

/**
 * Public download flow: latest published release with platform cards, then the
 * other published versions in the same cursor-paged list.
 */
function DownloadCatalog({ service, locale, messages }: PanelProps) {
  const [releases, setReleases] = useState<readonly ClientReleaseRecord[]>([]);
  const [pageInfo, setPageInfo] = useState<ClientReleaseRecordPage['pageInfo'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<unknown>(null);
  const [selected, setSelected] = useState<ClientReleaseRecord | null>(null);
  const listRequest = useRef(0);
  const loadMoreLock = useRef(false);
  const baseId = useId();
  const platformHint = useMemo(
    () => detectClientPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent),
    [],
  );

  useEffect(() => {
    const request = ++listRequest.current;
    loadMoreLock.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setLoadMoreError(null);
    void service.listClientReleases({
      status: 'published',
      pageSize: PUBLISHED_RELEASE_PAGE_SIZE,
    }).then((page) => {
      if (request !== listRequest.current) return;
      setReleases(page.items);
      setPageInfo(page.pageInfo);
    }).catch((reason: unknown) => {
      if (request !== listRequest.current) return;
      setReleases([]);
      setPageInfo(null);
      setError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [revision, service]);

  const loadMore = useCallback((): void => {
    const cursor = pageInfo?.nextCursor ?? null;
    if (cursor === null || loadMoreLock.current) return;
    loadMoreLock.current = true;
    const request = listRequest.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    void service.listClientReleases({
      status: 'published',
      pageSize: PUBLISHED_RELEASE_PAGE_SIZE,
      cursor,
    }).then((page) => {
      if (request !== listRequest.current) return;
      setReleases((current) => {
        const known = new Set(current.map((release) => release.id));
        return [...current, ...page.items.filter((release) => !known.has(release.id))];
      });
      setPageInfo(page.pageInfo);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadMoreError(reason);
    }).finally(() => {
      loadMoreLock.current = false;
      if (request === listRequest.current) setLoadingMore(false);
    });
  }, [pageInfo, service]);

  const latestRelease = useMemo(() => selectLatestPublishedRelease(releases), [releases]);
  const otherReleases = useMemo(
    () => releases.filter((release) => release.id !== latestRelease?.id),
    [latestRelease, releases],
  );

  if (loading && releases.length === 0 && error === null) {
    return (
      <section className="ea-panel ea-client-downloads-catalog-state">
        <div className="ea-table-state" role="status">
          <span className="ea-spinner" />
          <p>{messages.publishedLoading}</p>
        </div>
      </section>
    );
  }

  if (error !== null) {
    return (
      <section className="ea-panel ea-client-downloads-catalog-state">
        <div className="ea-table-state" role="alert">
          <strong>{messages.publishedLoadFailed}</strong>
          <p>{clientDownloadsErrorMessage(error, messages)}</p>
          <button
            className="ea-button"
            type="button"
            onClick={() => { setRevision((value) => value + 1); }}
          >
            {messages.retry}
          </button>
        </div>
      </section>
    );
  }

  if (latestRelease === null) {
    return (
      <section className="ea-panel ea-client-downloads-catalog-state">
        <div className="ea-table-state">
          <strong>{messages.publishedEmpty}</strong>
          <p>{messages.publishedEmptyHint}</p>
        </div>
      </section>
    );
  }

  const otherVersionsHeadingId = `${baseId}-other-versions-title`;

  return (
    <>
      <LatestDownloadsPanel
        service={service}
        locale={locale}
        messages={messages}
        release={latestRelease}
        platformHint={platformHint}
      />

      <section className="ea-panel ea-client-downloads-versions" aria-labelledby={otherVersionsHeadingId}>
        <header className="ea-panel-heading">
          <div>
            <h3 id={otherVersionsHeadingId}>{messages.otherVersionsTitle}</h3>
            <p className="ea-muted">{messages.otherVersionsDescription}</p>
          </div>
        </header>
        {otherReleases.length === 0 ? (
          <p className="ea-client-downloads-no-other">{messages.noOtherVersions}</p>
        ) : (
          <ul className="ea-client-downloads-version-list" aria-labelledby={otherVersionsHeadingId}>
            {otherReleases.map((release) => (
              <li key={release.id}>
                <div>
                  <strong>{release.versionName}</strong>
                  <span>
                    {formatClientDownloadsMessage(messages.versionPublishedOn, {
                      date: formatDate(release.publishedAt ?? release.createdAt, locale, messages),
                    })}
                  </span>
                </div>
                <button
                  className="ea-button"
                  type="button"
                  onClick={() => { setSelected(release); }}
                >
                  {messages.viewInstallers}
                </button>
              </li>
            ))}
          </ul>
        )}
        {loadMoreError !== null ? (
          <div className="ea-message is-error ea-client-downloads-load-more-error" role="alert">
            <strong>{messages.clientListLoadFailed}</strong>
            <p>{clientDownloadsErrorMessage(loadMoreError, messages)}</p>
            <button className="ea-button" type="button" onClick={loadMore}>{messages.retry}</button>
          </div>
        ) : null}
        {pageInfo !== null && pageInfo.hasMore && pageInfo.nextCursor !== null ? (
          <button
            className="ea-button ea-client-downloads-load-more"
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
          >
            {messages.loadMoreVersions}
          </button>
        ) : null}
      </section>

      {selected !== null ? (
        <ReleaseDetailDrawer
          service={service}
          locale={locale}
          messages={messages}
          release={selected}
          titleId={`${baseId}-other-release-title`}
          platformHint={platformHint}
          onClose={() => { setSelected(null); }}
        />
      ) : null}
    </>
  );
}

interface LatestDownloadsPanelProps extends PanelProps {
  readonly release: ClientReleaseRecord;
  readonly platformHint: ClientPlatformHint | null;
}

function LatestDownloadsPanel({
  service,
  locale,
  messages,
  release,
  platformHint,
}: LatestDownloadsPanelProps) {
  const headingId = useId();
  const publishedDate = formatDate(release.publishedAt ?? release.createdAt, locale, messages);

  return (
    <section className="ea-panel ea-client-downloads-latest" aria-labelledby={headingId}>
      <header className="ea-panel-heading ea-client-downloads-latest-head">
        <div>
          <h3 id={headingId}>{messages.latestTitle}</h3>
          <p className="ea-muted">{messages.latestDescription}</p>
        </div>
        <span className="ea-client-downloads-latest-meta">
          {formatClientDownloadsMessage(messages.latestVersionMeta, {
            version: release.versionName,
            date: publishedDate,
          })}
        </span>
      </header>
      <ReleaseArtifacts
        service={service}
        locale={locale}
        messages={messages}
        releaseId={release.id}
        platformHint={platformHint}
      />
      <div className="ea-client-downloads-note">
        <strong>{messages.downloadNoticeTitle}</strong>
        <p>{messages.downloadNoticeBody}</p>
      </div>
    </section>
  );
}

interface ReleaseArtifactsProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
  readonly releaseId: string;
  readonly platformHint?: ClientPlatformHint | null;
}

interface ArtifactsState {
  readonly items: readonly ClientReleaseArtifact[];
  readonly pageInfo: ClientReleaseArtifactPage['pageInfo'] | null;
  readonly loading: boolean;
  readonly error: unknown;
}

function ReleaseArtifacts({
  service,
  locale,
  messages,
  releaseId,
  platformHint = null,
}: ReleaseArtifactsProps) {
  const [artifacts, setArtifacts] = useState<ArtifactsState>({
    items: [],
    pageInfo: null,
    loading: true,
    error: null,
  });
  const artifactRequest = useRef(0);

  const loadArtifacts = useCallback((cursor: string | null): void => {
    const request = ++artifactRequest.current;
    setArtifacts((current) => ({ ...current, loading: true, error: null }));
    void service.listReleaseArtifacts(releaseId, {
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
  }, [releaseId, service]);

  useEffect(() => {
    setArtifacts({ items: [], pageInfo: null, loading: true, error: null });
    loadArtifacts(null);
    return () => {
      artifactRequest.current += 1;
    };
  }, [loadArtifacts]);

  const errorText = artifacts.error === null
    ? ''
    : clientDownloadsErrorMessage(artifacts.error, messages);

  if (artifacts.loading && artifacts.items.length === 0) {
    return (
      <div className="ea-table-state ea-client-downloads-artifacts-state" role="status">
        <span className="ea-spinner" />
        <p>{messages.artifactsLoading}</p>
      </div>
    );
  }

  if (artifacts.error !== null && artifacts.items.length === 0) {
    return (
      <div className="ea-message is-error" role="alert">
        <strong>{messages.artifactLoadFailed}</strong>
        <p>{errorText}</p>
        <button className="ea-button" type="button" onClick={() => { loadArtifacts(null); }}>
          {messages.retry}
        </button>
      </div>
    );
  }

  if (!artifacts.loading && artifacts.error === null && artifacts.items.length === 0) {
    return (
      <div className="ea-message is-warning" role="note">
        <strong>{messages.artifactEmpty}</strong>
        <p>{messages.artifactEmptyHint}</p>
      </div>
    );
  }

  return (
    <>
      <div className="ea-client-downloads-artifact-grid">
        {artifacts.items.map((artifact) => (
          <ArtifactDownloadCard
            key={artifact.id}
            service={service}
            locale={locale}
            messages={messages}
            artifact={artifact}
            platformHint={platformHint}
          />
        ))}
      </div>
      {artifacts.error !== null ? (
        <div className="ea-message is-error ea-client-downloads-artifacts-more-error" role="alert">
          <strong>{messages.artifactLoadFailed}</strong>
          <p>{errorText}</p>
          <button className="ea-button" type="button" onClick={() => { loadArtifacts(null); }}>
            {messages.retry}
          </button>
        </div>
      ) : null}
      {artifacts.pageInfo !== null && artifacts.pageInfo.hasMore && artifacts.pageInfo.nextCursor !== null ? (
        <button
          className="ea-button ea-client-downloads-load-more"
          type="button"
          disabled={artifacts.loading}
          onClick={() => { loadArtifacts(artifacts.pageInfo?.nextCursor ?? null); }}
        >
          {messages.loadMoreArtifacts}
        </button>
      ) : null}
    </>
  );
}

interface ArtifactDownloadCardProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
  readonly artifact: ClientReleaseArtifact;
  readonly platformHint: ClientPlatformHint | null;
}

function ArtifactDownloadCard({
  service,
  locale,
  messages,
  artifact,
  platformHint,
}: ArtifactDownloadCardProps) {
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'ready' | 'failed'>('idle');
  const [grant, setGrant] = useState<ClientDownloadGrant | null>(null);
  const [error, setError] = useState<unknown>(null);
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  const platform = platformLabel(artifact.platform, messages);
  const architecture = architectureLabel(artifact.architecture, messages);
  const available = artifact.artifactStatus === 'verified';
  const recommended = platformHint !== null
    && platformFamily(artifact.platform) === platformHint;

  useEffect(() => {
    if (phase === 'ready') linkRef.current?.focus();
  }, [phase]);

  const requestDownload = (): void => {
    setPhase('requesting');
    setError(null);
    setGrant(null);
    void service.createDownloadGrant({ artifactId: artifact.id }).then((next) => {
      setGrant(next);
      setPhase('ready');
    }).catch((reason: unknown) => {
      setError(reason);
      setPhase('failed');
    });
  };

  return (
    <article
      className={`ea-client-downloads-artifact${recommended ? ' is-recommended' : ''}`}
      aria-label={`${platform} ${architecture}`}
    >
      <div className="ea-client-downloads-artifact-top">
        <span className="ea-client-downloads-platform-icon" aria-hidden="true">
          <PlatformGlyph family={platformFamily(artifact.platform)} />
        </span>
        <div className="ea-client-downloads-artifact-title">
          <h4>{platform}</h4>
          <p>
            {`${architecture} · ${packageFormatLabel(artifact.packageFormat)} · ${formatFileSize(artifact.fileSizeBytes, locale, messages)}`}
          </p>
        </div>
        {recommended ? (
          <span className="ea-client-downloads-recommended">{messages.recommendedForDevice}</span>
        ) : null}
      </div>

      <div className="ea-client-downloads-artifact-status">
        <span className={`ea-status-badge ${artifactStatusTone(artifact.artifactStatus)}`}>
          <i />
          {artifactStatusLabel(artifact.artifactStatus, messages)}
        </span>
        {available ? null : (
          <span className="ea-client-downloads-unavailable-hint">
            {messages.artifactUnavailableHint}
          </span>
        )}
      </div>

      {phase === 'ready' && grant !== null ? (
        <div className="ea-client-downloads-grant" role="status">
          <p className="ea-client-downloads-grant-title">{messages.downloadReady}</p>
          <div className="ea-client-downloads-grant-actions">
            <a
              ref={linkRef}
              className="ea-button is-primary ea-client-downloads-start"
              href={grant.delivery.downloadUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              {messages.startDownload}
            </a>
            <button className="ea-text-button" type="button" onClick={requestDownload}>
              {messages.getNewLink}
            </button>
          </div>
          <p className="ea-client-downloads-grant-meta">
            {formatClientDownloadsMessage(messages.downloadExpiresAt, {
              expiresAt: formatDateTime(grant.delivery.downloadUrlExpiresAt, locale, messages),
            })}
          </p>
          <details className="ea-client-downloads-file-details">
            <summary>{messages.fileDetailsTitle}</summary>
            <dl>
              <div>
                <dt>{messages.artifactSize}</dt>
                <dd>{formatExactFileSize(grant.delivery.fileSizeBytes, locale, messages)}</dd>
              </div>
              <div>
                <dt>{messages.artifactChecksum}</dt>
                <dd><code>{grant.delivery.checksumSha256}</code></dd>
              </div>
            </dl>
          </details>
        </div>
      ) : available ? (
        <button
          className="ea-button is-primary ea-client-downloads-download-button"
          type="button"
          disabled={phase === 'requesting'}
          onClick={requestDownload}
        >
          {phase === 'requesting'
            ? messages.downloading
            : formatClientDownloadsMessage(messages.downloadForPlatform, { platform })}
        </button>
      ) : (
        <button className="ea-button ea-client-downloads-download-button" type="button" disabled>
          {messages.notAvailableForDownload}
        </button>
      )}

      {phase === 'failed' ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.downloadFailed}</strong>
          <p>{clientDownloadsErrorMessage(error, messages)}</p>
          <button className="ea-button" type="button" onClick={requestDownload}>
            {messages.retry}
          </button>
        </div>
      ) : null}
    </article>
  );
}

interface ReleaseDetailDrawerProps {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly locale: ClientDownloadsLocale;
  readonly messages: ClientDownloadsMessages;
  readonly release: ClientReleaseRecord;
  readonly titleId: string;
  readonly platformHint?: ClientPlatformHint | null;
  readonly onClose: () => void;
}

function ReleaseDetailDrawer({
  service,
  locale,
  messages,
  release,
  titleId,
  platformHint = null,
  onClose,
}: ReleaseDetailDrawerProps) {
  const [detail, setDetail] = useState<ClientReleaseRecord>(release);

  useEffect(() => {
    let current = true;
    void service.retrieveClientRelease(release.id).then((next) => {
      if (current) setDetail(next);
    }).catch(() => {
      // The list row already carries the facts the drawer needs; a failed
      // detail refresh keeps that projection instead of blanking the drawer.
    });
    return () => {
      current = false;
    };
  }, [release.id, service]);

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
          <h2 id={titleId}>{detail.versionName}</h2>
          <p className="ea-client-downloads-drawer-subtitle">
            <span className={`ea-status-badge ${releaseStatusTone(detail.releaseStatus)}`}>
              <i />
              {releaseStatusLabel(detail.releaseStatus, messages)}
            </span>
            <span>
              {formatClientDownloadsMessage(messages.versionPublishedOn, {
                date: formatDate(detail.publishedAt ?? detail.createdAt, locale, messages),
              })}
            </span>
          </p>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <dl className="ea-detail-list ea-client-downloads-release-facts">
          <div>
            <dt>{messages.detailPublishedAt}</dt>
            <dd>{formatDateTime(detail.publishedAt, locale, messages)}</dd>
          </div>
          <div>
            <dt>{messages.detailMinimumOsVersion}</dt>
            <dd>{detail.minimumOsVersion ?? messages.notAvailable}</dd>
          </div>
        </dl>

        <h3 className="ea-client-downloads-release-section-title">{messages.artifactsTitle}</h3>
        <ReleaseArtifacts
          service={service}
          locale={locale}
          messages={messages}
          releaseId={release.id}
          platformHint={platformHint}
        />

        <details className="ea-client-downloads-tech-details">
          <summary>{messages.technicalDetailsTitle}</summary>
          <dl className="ea-detail-list">
            <div><dt>{messages.detailReleaseNo}</dt><dd>{detail.releaseNo}</dd></div>
            <div><dt>{messages.detailVersionName}</dt><dd>{detail.versionName}</dd></div>
            <div><dt>{messages.detailVersionCode}</dt><dd>{detail.versionCode}</dd></div>
            <div><dt>{messages.detailReleaseStatus}</dt><dd>{releaseStatusLabel(detail.releaseStatus, messages)}</dd></div>
            <div><dt>{messages.detailBuildNumber}</dt><dd>{detail.buildNumber ?? messages.notAvailable}</dd></div>
            <div><dt>{messages.detailListingId}</dt><dd>{detail.listingId}</dd></div>
            <div><dt>{messages.detailChannelId}</dt><dd>{detail.channelId}</dd></div>
            <div><dt>{messages.detailSubmittedAt}</dt><dd>{formatDateTime(detail.submittedAt, locale, messages)}</dd></div>
            <div><dt>{messages.detailApprovedAt}</dt><dd>{formatDateTime(detail.approvedAt, locale, messages)}</dd></div>
            <div><dt>{messages.detailRetiredAt}</dt><dd>{formatDateTime(detail.retiredAt, locale, messages)}</dd></div>
            <div><dt>{messages.detailCreatedAt}</dt><dd>{formatDateTime(detail.createdAt, locale, messages)}</dd></div>
            <div><dt>{messages.detailUpdatedAt}</dt><dd>{formatDateTime(detail.updatedAt, locale, messages)}</dd></div>
          </dl>
        </details>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>
          {messages.close}
        </button>
      </footer>
    </AccessibleDialog>
  );
}

/** Administrator inventory of every release state, with filters and cursor paging. */
function ClientReleasesPanel({ service, locale, messages }: PanelProps) {
  const [queryInput, setQueryInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReleaseStatusFilter>('all');
  const [platformInput, setPlatformInput] = useState('');
  const [listingInput, setListingInput] = useState('');
  const [channelInput, setChannelInput] = useState('');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [listingId, setListingId] = useState('');
  const [channelId, setChannelId] = useState('');
  const appliedFiltersRef = useRef({ query: '', platform: '', listingId: '', channelId: '' });
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<ClientReleaseRecordPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<ClientReleaseRecord | null>(null);
  const listRequest = useRef(0);
  const baseId = useId();
  const paging = useCursorPaging(`${channelId}\u0000${listingId}\u0000${pageSize}\u0000${platform}\u0000${query}\u0000${statusFilter}`);
  const cursor = paging.cursor;
  const cursorIndex = paging.index;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = {
        query: queryInput.trim(),
        platform: platformInput.trim(),
        listingId: listingInput.trim(),
        channelId: channelInput.trim(),
      };
      const previous = appliedFiltersRef.current;
      if (
        next.query === previous.query
        && next.platform === previous.platform
        && next.listingId === previous.listingId
        && next.channelId === previous.channelId
      ) return;
      appliedFiltersRef.current = next;
      setQuery(next.query);
      setPlatform(next.platform);
      setListingId(next.listingId);
      setChannelId(next.channelId);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [channelInput, listingInput, platformInput, queryInput]);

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
    appliedFiltersRef.current = { query: '', platform: '', listingId: '', channelId: '' };
    setQueryInput('');
    setStatusFilter('all');
    setPlatformInput('');
    setListingInput('');
    setChannelInput('');
    setQuery('');
    setPlatform('');
    setListingId('');
    setChannelId('');
    setPageSize(DEFAULT_PAGE_SIZE);
  };

  const goToNextPage = (): void => {
    paging.goNext(result?.pageInfo.nextCursor ?? null);
  };

  const goToPreviousPage = (): void => {
    paging.goPrevious();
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
            <table className="ea-table ea-client-downloads-releases-table" aria-label={messages.clientReleasesTitle}>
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
          platformHint={null}
          onClose={() => { setSelected(null); }}
        />
      ) : null}
    </>
  );
}

/** Administrator view of store channel distribution records. */
function MarketDistributionPanel({ service, locale, messages }: PanelProps) {
  const [releaseIdInput, setReleaseIdInput] = useState('');
  const [channelIdInput, setChannelIdInput] = useState('');
  const [marketStatus, setMarketStatus] = useState<MarketStatusFilter>('all');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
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
  const [releaseIdFilter, setReleaseIdFilter] = useState('');
  const [channelIdFilter, setChannelIdFilter] = useState('');
  const appliedFiltersRef = useRef({ releaseId: '', channelId: '' });
  const paging = useCursorPaging(`${channelIdFilter}\u0000${marketStatus}\u0000${pageSize}\u0000${releaseIdFilter}`);
  const cursor = paging.cursor;
  const cursorIndex = paging.index;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = {
        releaseId: releaseIdInput.trim(),
        channelId: channelIdInput.trim(),
      };
      const previous = appliedFiltersRef.current;
      if (next.releaseId === previous.releaseId && next.channelId === previous.channelId) return;
      appliedFiltersRef.current = next;
      setReleaseIdFilter(next.releaseId);
      setChannelIdFilter(next.channelId);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [channelIdInput, releaseIdInput]);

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
    appliedFiltersRef.current = { releaseId: '', channelId: '' };
    setReleaseIdInput('');
    setChannelIdInput('');
    setReleaseIdFilter('');
    setChannelIdFilter('');
    setMarketStatus('all');
    setPageSize(DEFAULT_PAGE_SIZE);
  };

  const goToNextPage = (): void => {
    paging.goNext(result?.pageInfo.nextCursor ?? null);
  };

  const goToPreviousPage = (): void => {
    paging.goPrevious();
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
            <table className="ea-table ea-client-downloads-market-table" aria-label={messages.marketDistributionTitle}>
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
              <h2 id={detailTitleId}>{selected.marketReleaseNo}</h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => { setSelected(null); }}>×</button>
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
