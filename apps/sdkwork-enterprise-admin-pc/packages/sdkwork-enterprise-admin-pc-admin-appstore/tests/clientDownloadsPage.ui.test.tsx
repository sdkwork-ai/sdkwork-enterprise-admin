// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminClientDownloadsPage, detectClientPlatform } from '../src/pages/AdminClientDownloadsPage.tsx';
import { clientDownloadsMessagesFor } from '../src/i18n.ts';
import {
  EnterpriseAdminClientDownloadsServiceError,
  type ClientChannel,
  type ClientChannelPage,
  type ClientDownloadGrant,
  type ClientRelease,
  type ClientReleaseArtifact,
  type ClientReleaseArtifactPage,
  type ClientReleasePage,
  type ClientReleasePageInfo,
  type ClientReleaseQuery,
  type ClientReleaseRecord,
  type ClientReleaseRecordPage,
  type ClientReleaseRecordQuery,
  type EnterpriseAdminClientDownloadsService,
} from '../src/services/enterpriseAdminClientDownloadsService.ts';

const en = clientDownloadsMessagesFor('en-US');
const zh = clientDownloadsMessagesFor('zh-CN');

const emptyPageInfo: ClientReleasePageInfo = {
  mode: 'cursor',
  pageSize: 20,
  totalItems: null,
  hasMore: false,
  nextCursor: null,
};

const marketRelease: ClientRelease = {
  id: 'market-release-1',
  appId: 'app-1',
  listingId: 'listing-1',
  releaseId: 'release-1',
  channelId: 'channel-1',
  marketReleaseNo: 'MR-2026-001',
  marketStatus: 'published',
  rolloutPercent: 40,
  countries: ['CN', 'US'],
  storeUrl: 'https://store.example.com/apps/app-1',
  externalReleaseId: 'ext-release-1',
  submittedAt: '2026-11-20T08:00:00Z',
  approvedAt: '2026-11-21T08:00:00Z',
  releasedAt: '2026-11-22T08:00:00Z',
  rejectedAt: null,
  lastSyncedAt: '2026-11-23T08:00:00Z',
  createdAt: '2026-11-19T08:00:00Z',
  updatedAt: '2026-11-24T08:00:00Z',
};

const clientRelease: ClientReleaseRecord = {
  id: 'release-1',
  releaseNo: 'REL-2026-001',
  listingId: 'listing-1',
  channelId: 'channel-stable',
  versionName: '2.4.0',
  versionCode: '240',
  buildNumber: '2401',
  releaseStatus: 'published',
  minimumOsVersion: '10.0',
  submittedAt: '2026-11-18T08:00:00Z',
  approvedAt: '2026-11-19T08:00:00Z',
  publishedAt: '2026-11-20T08:00:00Z',
  retiredAt: null,
  createdAt: '2026-11-17T08:00:00Z',
  updatedAt: '2026-11-20T08:00:00Z',
};

const olderRelease: ClientReleaseRecord = {
  ...clientRelease,
  id: 'release-old',
  releaseNo: 'REL-2026-000',
  versionName: '2.3.0',
  versionCode: '230',
  publishedAt: '2026-10-01T08:00:00Z',
  createdAt: '2026-09-28T08:00:00Z',
  updatedAt: '2026-10-01T08:00:00Z',
};

const draftClientRelease: ClientReleaseRecord = {
  ...clientRelease,
  id: 'release-2',
  releaseNo: 'REL-2026-002',
  versionName: '2.5.0',
  versionCode: '250',
  releaseStatus: 'draft',
  publishedAt: null,
};

const artifact: ClientReleaseArtifact = {
  id: 'artifact-1',
  artifactNo: 'ART-0001',
  releaseId: 'release-1',
  platform: 'windows',
  architecture: 'x86_64',
  packageFormat: 'msi',
  artifactStatus: 'verified',
  fileSizeBytes: '104857600',
  contentType: 'application/octet-stream',
  checksumSha256: 'abc123',
  minOsVersion: '10.0',
  createdAt: '2026-11-17T09:00:00Z',
  updatedAt: '2026-11-17T09:00:00Z',
};

const macArtifact: ClientReleaseArtifact = {
  ...artifact,
  id: 'artifact-mac',
  artifactNo: 'ART-0003',
  platform: 'macos',
  architecture: 'arm64',
  packageFormat: 'dmg',
  fileSizeBytes: '52428800',
  checksumSha256: 'mac123',
};

const pendingArtifact: ClientReleaseArtifact = {
  ...artifact,
  id: 'artifact-2',
  artifactNo: 'ART-0002',
  platform: 'macos',
  artifactStatus: 'pending',
  checksumSha256: 'def456',
};

const downloadGrant: ClientDownloadGrant = {
  id: 'grant-1',
  grantNo: 'DLG-0001',
  listingId: 'listing-1',
  releaseId: 'release-1',
  artifactId: 'artifact-1',
  grantStatus: 'consumed',
  grantReason: 'admin',
  expiresAt: '2026-11-29T08:05:00Z',
  consumedAt: '2026-11-29T08:00:01Z',
  downloadCount: 1,
  maxDownloadCount: 1,
  delivery: {
    downloadUrl: 'https://downloads.example.com/signed/artifact-1',
    downloadUrlExpiresAt: '2026-11-29T08:05:00Z',
    platform: 'windows',
    architecture: 'x86_64',
    packageFormat: 'msi',
    fileSizeBytes: '104857600',
    checksumSha256: 'abc123',
  },
};

const channel: ClientChannel = {
  id: 'channel-1',
  channelCode: 'enterprise-direct',
  provider: 'sdkwork',
};

const channelPage: ClientChannelPage = {
  items: [channel],
  pageInfo: { ...emptyPageInfo, pageSize: 200 },
};

const pageOf = (
  items: readonly ClientRelease[],
  pageInfo: Partial<ClientReleasePageInfo> = {},
): ClientReleasePage => ({ items, pageInfo: { ...emptyPageInfo, ...pageInfo } });

const clientPageOf = (
  items: readonly ClientReleaseRecord[],
  pageInfo: Partial<ClientReleasePageInfo> = {},
): ClientReleaseRecordPage => ({ items, pageInfo: { ...emptyPageInfo, ...pageInfo } });

const artifactPageOf = (
  items: readonly ClientReleaseArtifact[],
  pageInfo: Partial<ClientReleasePageInfo> = {},
): ClientReleaseArtifactPage => ({ items, pageInfo: { ...emptyPageInfo, pageSize: 100, ...pageInfo } });

interface FakeServiceOptions {
  readonly marketReleaseResponses?: readonly (ClientReleasePage | Error)[];
  readonly channelResponse?: ClientChannelPage;
  readonly channelError?: unknown;
  readonly clientReleaseResponses?: readonly (ClientReleaseRecordPage | Error)[];
  readonly artifactsResponse?: ClientReleaseArtifactPage | Error;
  readonly retrieveResponse?: ClientReleaseRecord | Error;
  readonly grantResponse?: ClientDownloadGrant;
  readonly grantError?: unknown;
}

interface FakeServiceCalls {
  readonly marketReleaseQueries: ClientReleaseQuery[];
  readonly clientReleaseQueries: ClientReleaseRecordQuery[];
  readonly artifactQueries: { releaseId: string; cursor?: string | null }[];
  readonly grantCommands: { artifactId: string }[];
  readonly retrievals: string[];
}

function createFakeService(options: FakeServiceOptions = {}): {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly calls: FakeServiceCalls;
} {
  const calls: FakeServiceCalls = {
    marketReleaseQueries: [],
    clientReleaseQueries: [],
    artifactQueries: [],
    grantCommands: [],
    retrievals: [],
  };
  let marketCall = 0;
  let clientCall = 0;
  const marketReleaseResponses = options.marketReleaseResponses ?? [pageOf([])];
  const clientReleaseResponses = options.clientReleaseResponses ?? [clientPageOf([])];
  const service: EnterpriseAdminClientDownloadsService = {
    async listReleases(query = {}) {
      calls.marketReleaseQueries.push(query);
      const response = marketReleaseResponses[Math.min(marketCall, marketReleaseResponses.length - 1)];
      marketCall += 1;
      if (response instanceof Error) throw response;
      return response ?? pageOf([]);
    },
    async listChannels() {
      if (options.channelError !== undefined) throw options.channelError;
      return options.channelResponse ?? channelPage;
    },
    async listClientReleases(query = {}) {
      calls.clientReleaseQueries.push(query);
      const response = clientReleaseResponses[Math.min(clientCall, clientReleaseResponses.length - 1)];
      clientCall += 1;
      if (response instanceof Error) throw response;
      return response ?? clientPageOf([]);
    },
    async retrieveClientRelease(releaseId) {
      calls.retrievals.push(releaseId);
      const response = options.retrieveResponse ?? clientRelease;
      if (response instanceof Error) throw response;
      return response;
    },
    async listReleaseArtifacts(releaseId, query = {}) {
      calls.artifactQueries.push({ releaseId, cursor: query.cursor ?? null });
      const response = options.artifactsResponse ?? artifactPageOf([]);
      if (response instanceof Error) throw response;
      return response;
    },
    async createDownloadGrant(command) {
      calls.grantCommands.push({ artifactId: command.artifactId });
      if (options.grantError !== undefined) throw options.grantError;
      return options.grantResponse ?? downloadGrant;
    },
  };
  return { service, calls };
}

function renderPage(service: EnterpriseAdminClientDownloadsService, locale: 'zh-CN' | 'en-US' = 'en-US') {
  return render(<AdminClientDownloadsPage service={service} locale={locale} />);
}

async function latestPanel(): Promise<HTMLElement> {
  return screen.findByRole('region', { name: en.latestTitle });
}

afterEach(cleanup);

describe('AdminClientDownloadsPage', () => {
  it('opens with a plain-language download view and the latest installers', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease, olderRelease])],
      artifactsResponse: artifactPageOf([artifact, pendingArtifact, macArtifact]),
    });
    renderPage(service);

    expect(await screen.findByRole('heading', { level: 2, name: en.title })).toBeTruthy();
    expect(screen.getByText(en.description)).toBeTruthy();
    expect(screen.getByText(en.heroPointPublished)).toBeTruthy();

    const panel = await latestPanel();
    expect(within(panel).getByText(/Version 2\.4\.0/u)).toBeTruthy();
    const windowsCard = await within(panel).findByRole('article', { name: 'Windows x64' });
    expect(within(windowsCard).getByText('x64 · MSI · 100 MB')).toBeTruthy();
    const armMacCard = await within(panel).findByRole('article', { name: 'macOS ARM64' });
    expect(within(armMacCard).getByText('ARM64 · DMG · 50 MB')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Download for Windows' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Download for macOS' })).toBeTruthy();

    const pendingCard = await within(panel).findByRole('article', { name: 'macOS x64' });
    expect(within(pendingCard).getByRole('button', { name: en.notAvailableForDownload }).hasAttribute('disabled')).toBe(true);
    expect(within(pendingCard).getByText(en.artifactUnavailableHint)).toBeTruthy();
    expect(within(pendingCard).getByText(en.statusPending)).toBeTruthy();

    expect(calls.clientReleaseQueries[0]).toEqual({ status: 'published', pageSize: 20 });
    expect(screen.queryByRole('region', { name: en.clientReleasesTitle })).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/appstore\.|downloadGrants/u);

    const versions = screen.getByRole('region', { name: en.otherVersionsTitle });
    expect(within(versions).getByText(olderRelease.versionName)).toBeTruthy();
  });

  it('shows a loading state while published versions are fetched', async () => {
    const base = createFakeService();
    let settle: (value: ClientReleaseRecordPage) => void = () => undefined;
    const pending = new Promise<ClientReleaseRecordPage>((resolve) => {
      settle = resolve;
    });
    const service: EnterpriseAdminClientDownloadsService = {
      ...base.service,
      listClientReleases: () => pending,
    };
    renderPage(service);

    const loading = await screen.findByRole('status');
    expect(loading.textContent).toContain(en.publishedLoading);
    settle(clientPageOf([clientRelease]));
    expect(await screen.findByRole('region', { name: en.latestTitle })).toBeTruthy();
  });

  it('renders the empty state when the owning module publishes no version', async () => {
    const { service, calls } = createFakeService({ clientReleaseResponses: [clientPageOf([])] });
    renderPage(service);

    expect(await screen.findByText(en.publishedEmpty)).toBeTruthy();
    expect(screen.getByText(en.publishedEmptyHint)).toBeTruthy();
    expect(calls.clientReleaseQueries[0]).toEqual({ status: 'published', pageSize: 20 });
    expect(screen.queryByRole('region', { name: en.latestTitle })).toBeNull();
  });

  it('surfaces a typed load error with a working retry action', async () => {
    const failure = new EnterpriseAdminClientDownloadsServiceError(
      'NETWORK_FAILED',
      'The Appstore service is unreachable.',
      undefined,
    );
    const { service } = createFakeService({
      clientReleaseResponses: [failure, clientPageOf([clientRelease])],
    });
    renderPage(service);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(en.publishedLoadFailed);
    expect(alert.textContent).toContain(en.networkFailed);

    fireEvent.click(within(alert).getByRole('button', { name: en.retry }));

    expect(await screen.findByRole('region', { name: en.latestTitle })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(en.publishedLoadFailed)).toBeNull());
  });

  it('keeps unverified installers visible but not downloadable', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact, pendingArtifact]),
    });
    renderPage(service);

    const panel = await latestPanel();
    const pendingCard = await within(panel).findByRole('article', { name: 'macOS x64' });
    expect(within(pendingCard).getByRole('button', { name: en.notAvailableForDownload }).hasAttribute('disabled')).toBe(true);
    expect(within(pendingCard).getByText(en.artifactUnavailableHint)).toBeTruthy();
    expect(within(panel).getByRole('article', { name: 'Windows x64' })).toBeTruthy();
  });

  it('renders the empty installer state instead of a fabricated download', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([]),
    });
    renderPage(service);

    const panel = await latestPanel();
    expect(await within(panel).findByText(en.artifactEmpty)).toBeTruthy();
    expect(within(panel).getByText(en.artifactEmptyHint)).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: /Download for/u })).toBeNull();
  });

  it('surfaces an installer load error with a working retry action', async () => {
    const base = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
    });
    let artifactCalls = 0;
    const service: EnterpriseAdminClientDownloadsService = {
      ...base.service,
      async listReleaseArtifacts() {
        artifactCalls += 1;
        if (artifactCalls === 1) {
          throw new EnterpriseAdminClientDownloadsServiceError('SERVER_FAILED', 'installer read failed', undefined);
        }
        return artifactPageOf([artifact]);
      },
    };
    renderPage(service);

    const panel = await latestPanel();
    const alert = await within(panel).findByRole('alert');
    expect(alert.textContent).toContain(en.artifactLoadFailed);
    expect(alert.textContent).toContain(en.serverFailed);

    fireEvent.click(within(alert).getByRole('button', { name: en.retry }));
    expect(await within(panel).findByRole('article', { name: 'Windows x64' })).toBeTruthy();
  });

  it('requests a server-issued download and shows a prominent link with expiry and file details', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact]),
    });
    renderPage(service);

    const panel = await latestPanel();
    const card = await within(panel).findByRole('article', { name: 'Windows x64' });
    fireEvent.click(within(card).getByRole('button', { name: 'Download for Windows' }));

    await waitFor(() => expect(calls.grantCommands).toEqual([{ artifactId: 'artifact-1' }]));
    expect(await within(card).findByText(en.downloadReady)).toBeTruthy();
    const link = within(card).getByRole('link', { name: en.startDownload });
    expect(link.getAttribute('href')).toBe(downloadGrant.delivery.downloadUrl);
    expect(link.getAttribute('target')).toBe('_blank');
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(within(card).getByText(/This link is valid until/u)).toBeTruthy();
    expect(within(card).getByText(en.fileDetailsTitle)).toBeTruthy();
    expect(within(card).getByText('Exact size: 104,857,600 bytes')).toBeTruthy();
    expect(within(card).getByText(downloadGrant.delivery.checksumSha256)).toBeTruthy();
    expect(within(card).getByRole('button', { name: en.getNewLink })).toBeTruthy();
    expect(within(card).queryByText('104,857,600 B')).toBeNull();

    fireEvent.click(within(card).getByRole('button', { name: en.getNewLink }));
    await waitFor(() => expect(calls.grantCommands).toHaveLength(2));
    expect(await within(card).findByRole('link', { name: en.startDownload })).toBeTruthy();
  });

  it('surfaces a failed download grant honestly', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact]),
      grantError: new EnterpriseAdminClientDownloadsServiceError('CONFLICT', 'grant refused', undefined),
    });
    renderPage(service);

    const panel = await latestPanel();
    const card = await within(panel).findByRole('article', { name: 'Windows x64' });
    fireEvent.click(within(card).getByRole('button', { name: 'Download for Windows' }));

    expect(await within(card).findByText(en.downloadFailed)).toBeTruthy();
    expect(within(card).getByText(en.conflict)).toBeTruthy();
    expect(within(card).queryByRole('link')).toBeNull();
    expect(within(card).getByRole('button', { name: en.retry })).toBeTruthy();
  });

  it('loads more published versions from the server cursor', async () => {
    const thirdRelease: ClientReleaseRecord = {
      ...olderRelease,
      id: 'release-older',
      releaseNo: 'REL-2025-099',
      versionName: '2.2.0',
      publishedAt: '2026-09-01T08:00:00Z',
    };
    const { service, calls } = createFakeService({
      clientReleaseResponses: [
        clientPageOf([clientRelease, olderRelease], { totalItems: 3, hasMore: true, nextCursor: 'cursor-2' }),
        clientPageOf([thirdRelease], { hasMore: false, nextCursor: null }),
      ],
      artifactsResponse: artifactPageOf([artifact]),
    });
    renderPage(service);

    const versions = await screen.findByRole('region', { name: en.otherVersionsTitle });
    expect(within(versions).getByText(olderRelease.versionName)).toBeTruthy();
    expect(within(versions).queryByText(thirdRelease.versionName)).toBeNull();

    fireEvent.click(within(versions).getByRole('button', { name: en.loadMoreVersions }));

    expect(await within(versions).findByText(thirdRelease.versionName)).toBeTruthy();
    expect(calls.clientReleaseQueries.at(-1)).toEqual({
      status: 'published',
      pageSize: 20,
      cursor: 'cursor-2',
    });
    await waitFor(() => expect(within(versions).queryByRole('button', { name: en.loadMoreVersions })).toBeNull());
  });

  it('opens another published version with friendly facts, installers and collapsed technical details', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease, olderRelease])],
      artifactsResponse: artifactPageOf([artifact]),
      retrieveResponse: olderRelease,
    });
    renderPage(service);

    const versions = await screen.findByRole('region', { name: en.otherVersionsTitle });
    const row = within(versions).getByText(olderRelease.versionName).closest('li');
    expect(row).toBeTruthy();
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: en.viewInstallers }));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(calls.retrievals).toContain(olderRelease.id));
    expect(within(dialog).getByRole('heading', { level: 2, name: olderRelease.versionName })).toBeTruthy();
    const releaseFacts = within(dialog).getByText(en.detailMinimumOsVersion).closest('dl');
    expect(releaseFacts).toBeTruthy();
    expect(within(releaseFacts as HTMLElement).getByText(en.detailPublishedAt)).toBeTruthy();
    expect(await within(dialog).findByRole('article', { name: 'Windows x64' })).toBeTruthy();
    expect(within(dialog).getByText(en.technicalDetailsTitle)).toBeTruthy();

    const technical = within(dialog).getByText(en.technicalDetailsTitle).closest('details');
    expect(technical).toBeTruthy();
    expect((technical as HTMLDetailsElement).open).toBe(false);
    expect(within(technical as HTMLElement).getByText(olderRelease.releaseNo)).toBeTruthy();
    expect(within(technical as HTMLElement).getByText(olderRelease.listingId)).toBeTruthy();

    fireEvent.click(within(dialog).getAllByRole('button', { name: en.close })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the administrator inventory and store distribution behind a collapsed management view', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [
        clientPageOf([clientRelease]),
        clientPageOf([clientRelease, draftClientRelease]),
      ],
      marketReleaseResponses: [pageOf([marketRelease])],
      channelError: new Error('directory unavailable'),
    });
    renderPage(service);
    await latestPanel();

    const toggle = screen.getByRole('button', { name: en.showAdminTools });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: en.clientReleasesTitle })).toBeNull();
    expect(screen.queryByRole('region', { name: en.marketDistributionTitle })).toBeNull();
    expect(calls.clientReleaseQueries).toHaveLength(1);
    expect(calls.marketReleaseQueries).toHaveLength(0);

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: en.hideAdminTools }).getAttribute('aria-expanded')).toBe('true');

    const inventory = await screen.findByRole('region', { name: en.clientReleasesTitle });
    const draftRow = (await within(inventory).findByText(draftClientRelease.releaseNo)).closest('tr');
    expect(draftRow).toBeTruthy();
    expect(within(draftRow as HTMLElement).getByText(en.statusDraft)).toBeTruthy();
    expect(calls.clientReleaseQueries.at(-1)).toEqual({ pageSize: 20, status: 'all' });

    const distribution = await screen.findByRole('region', { name: en.marketDistributionTitle });
    expect(await within(distribution).findByText(marketRelease.marketReleaseNo)).toBeTruthy();
    expect(within(distribution).getByText(marketRelease.channelId)).toBeTruthy();
    expect(within(distribution).getByText(en.channelDirectoryFailed)).toBeTruthy();

    const details = await within(distribution).findAllByRole('button', { name: en.viewDetails });
    fireEvent.click(details[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(marketRelease.id)).toBeTruthy();
    expect(within(dialog).getByText('CN, US')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: marketRelease.storeUrl ?? '' })).toBeTruthy();
  });

  it('passes administrator filters through the injected service', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [
        clientPageOf([clientRelease]),
        clientPageOf([clientRelease]),
      ],
    });
    renderPage(service);
    await latestPanel();
    fireEvent.click(screen.getByRole('button', { name: en.showAdminTools }));
    const inventory = await screen.findByRole('region', { name: en.clientReleasesTitle });
    await within(inventory).findByText(clientRelease.versionName);

    fireEvent.change(within(inventory).getByLabelText(en.clientSearchLabel), { target: { value: ' 2.4 ' } });
    fireEvent.change(within(inventory).getByLabelText(en.clientStatusFilter), { target: { value: 'published' } });
    fireEvent.change(within(inventory).getByLabelText(en.platformFilter), { target: { value: ' windows ' } });

    await waitFor(() => {
      const last = calls.clientReleaseQueries.at(-1);
      expect(last?.q).toBe('2.4');
      expect(last?.status).toBe('published');
      expect(last?.platform).toBe('windows');
    }, { timeout: 3000 });
  });

  it('follows the server cursor for administrator inventory pages', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [
        clientPageOf([clientRelease]),
        clientPageOf([clientRelease], { totalItems: 2, hasMore: true, nextCursor: 'release-2' }),
        clientPageOf([draftClientRelease], { hasMore: false, nextCursor: null }),
      ],
    });
    renderPage(service);
    await latestPanel();
    fireEvent.click(screen.getByRole('button', { name: en.showAdminTools }));
    const inventory = await screen.findByRole('region', { name: en.clientReleasesTitle });
    expect(await within(inventory).findByText(clientRelease.versionName)).toBeTruthy();

    const nextButton = within(inventory).getByRole('button', { name: en.nextPage });
    await waitFor(() => expect(nextButton.hasAttribute('disabled')).toBe(false));
    fireEvent.click(nextButton);

    expect(await within(inventory).findByText(draftClientRelease.versionName)).toBeTruthy();
    expect(calls.clientReleaseQueries.at(-1)?.cursor).toBe('release-2');
    expect(within(inventory).getByRole('button', { name: en.previousPage }).hasAttribute('disabled')).toBe(false);
  });

  it('recommends the installer matching the visitor device without hiding other platforms', async () => {
    const originalUserAgent = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36',
      configurable: true,
    });
    try {
      const { service } = createFakeService({
        clientReleaseResponses: [clientPageOf([clientRelease])],
        artifactsResponse: artifactPageOf([artifact, macArtifact]),
      });
      renderPage(service);

      const panel = await latestPanel();
      const mac = await within(panel).findByRole('article', { name: 'macOS ARM64' });
      expect(within(mac).getByText(en.recommendedForDevice)).toBeTruthy();
      expect(mac.className).toContain('is-recommended');
      const windows = within(panel).getByRole('article', { name: 'Windows x64' });
      expect(within(windows).queryByText(en.recommendedForDevice)).toBeNull();
      expect(within(windows).getByRole('button', { name: 'Download for Windows' })).toBeTruthy();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        value: originalUserAgent,
        configurable: true,
      });
    }
  });

  it('maps browser user agents to a platform hint', () => {
    expect(detectClientPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectClientPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('macos');
    expect(detectClientPlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
    expect(detectClientPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('android');
    expect(detectClientPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
    expect(detectClientPlatform('Mozilla/5.0')).toBeNull();
  });

  it('renders the zh-CN catalog copy for the zh-CN locale', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact]),
    });
    renderPage(service, 'zh-CN');

    expect(await screen.findByRole('heading', { level: 2, name: zh.title })).toBeTruthy();
    expect(screen.getByText(zh.description)).toBeTruthy();
    const panel = await screen.findByRole('region', { name: zh.latestTitle });
    expect(await within(panel).findByRole('button', { name: '下载 Windows 版' })).toBeTruthy();
    expect(within(panel).getByText(zh.statusVerified)).toBeTruthy();
    expect(screen.getByText(zh.downloadNoticeTitle)).toBeTruthy();
  });
});
