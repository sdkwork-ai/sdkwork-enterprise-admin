// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminClientDownloadsPage } from '../src/pages/AdminClientDownloadsPage.tsx';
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

const clientPanel = (): HTMLElement => screen.getByRole('region', { name: en.clientReleasesTitle });

async function openClientReleaseDrawer(): Promise<HTMLElement> {
  const row = await within(clientPanel()).findByText(clientRelease.versionName);
  const table = within(clientPanel()).getByRole('table', { name: en.clientReleasesTitle });
  const rowElement = row.closest('tr');
  expect(rowElement).toBeTruthy();
  fireEvent.click(within(rowElement as HTMLElement).getByRole('button', { name: en.viewDetails }));
  expect(table).toBeTruthy();
  return screen.findByRole('dialog');
}

afterEach(cleanup);

describe('AdminClientDownloadsPage', () => {
  it('renders the real client release inventory with localized labels', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease, draftClientRelease])],
    });
    renderPage(service);

    await waitFor(() => {
      expect(within(clientPanel()).getByText(clientRelease.versionName)).toBeTruthy();
    });
    expect(within(clientPanel()).getByText(draftClientRelease.releaseNo)).toBeTruthy();
    const clientTable = within(clientPanel()).getByRole('table', { name: en.clientReleasesTitle });
    expect(within(clientTable).getByText(en.statusPublished)).toBeTruthy();
    expect(within(clientTable).getByText(en.statusDraft)).toBeTruthy();
    expect(screen.getByText(en.downloadNoticeTitle)).toBeTruthy();
    expect(screen.getByText(en.title)).toBeTruthy();
  });

  it('sends the typed storefront release filters through the injected service', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
    });
    renderPage(service);

    fireEvent.change(screen.getByLabelText(en.clientSearchLabel), { target: { value: ' 2.4 ' } });
    fireEvent.change(screen.getByLabelText(en.clientStatusFilter), { target: { value: 'published' } });
    fireEvent.change(screen.getByLabelText(en.platformFilter), { target: { value: ' windows ' } });

    await waitFor(() => {
      const last = calls.clientReleaseQueries.at(-1);
      expect(last?.q).toBe('2.4');
      expect(last?.status).toBe('published');
      expect(last?.platform).toBe('windows');
    }, { timeout: 3000 });
  });

  it('opens the drawer with the release facts and the real artifact inventory', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact, pendingArtifact]),
    });
    renderPage(service);

    const dialog = await openClientReleaseDrawer();
    expect(within(dialog).getByText(clientRelease.releaseNo)).toBeTruthy();
    expect(within(dialog).getByText(clientRelease.buildNumber ?? '')).toBeTruthy();
    expect(within(dialog).getByText(en.artifactsTitle)).toBeTruthy();
    const artifactTable = within(dialog).getByRole('table', { name: en.artifactsTitle });
    expect(within(artifactTable).getByText(artifact.artifactNo)).toBeTruthy();
    expect(within(artifactTable).getByText(artifact.checksumSha256)).toBeTruthy();
    expect(within(artifactTable).getByText(pendingArtifact.checksumSha256)).toBeTruthy();
    expect(within(artifactTable).getAllByText('104,857,600 B')).toHaveLength(2);
    expect(within(artifactTable).getByText(en.statusVerified)).toBeTruthy();
    expect(within(artifactTable).getByText(en.statusPending)).toBeTruthy();

    const downloadButtons = within(dialog).getAllByRole('button', { name: en.download });
    expect(downloadButtons).toHaveLength(2);
    expect(downloadButtons[1]?.hasAttribute('disabled')).toBe(true);

    fireEvent.click(within(dialog).getAllByRole('button', { name: en.close })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('requests the server-issued download and renders only the returned URL', async () => {
    const { service, calls } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact]),
    });
    renderPage(service);

    const dialog = await openClientReleaseDrawer();
    await within(dialog).findByText(artifact.artifactNo);
    fireEvent.click(within(dialog).getByRole('button', { name: en.download }));

    await waitFor(() => expect(calls.grantCommands).toEqual([{ artifactId: 'artifact-1' }]));
    expect(await within(dialog).findByText(en.downloadReady)).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: downloadGrant.delivery.downloadUrl });
    expect(link.getAttribute('href')).toBe(downloadGrant.delivery.downloadUrl);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(within(dialog).getAllByText(downloadGrant.delivery.checksumSha256).length).toBeGreaterThanOrEqual(2);
  });

  it('surfaces a failed download grant request honestly', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([artifact]),
      grantError: new EnterpriseAdminClientDownloadsServiceError('CONFLICT', 'grant refused', undefined),
    });
    renderPage(service);

    const dialog = await openClientReleaseDrawer();
    await within(dialog).findByText(artifact.artifactNo);
    fireEvent.click(within(dialog).getByRole('button', { name: en.download }));

    expect(await within(dialog).findByText(en.downloadFailed)).toBeTruthy();
    expect(within(dialog).getByText(en.conflict)).toBeTruthy();
    expect(within(dialog).queryByRole('link')).toBeNull();
  });

  it('renders the empty artifact state instead of a fabricated download', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
      artifactsResponse: artifactPageOf([]),
    });
    renderPage(service);

    const dialog = await openClientReleaseDrawer();
    expect(await within(dialog).findByText(en.artifactEmpty)).toBeTruthy();
    expect(within(dialog).getByText(en.artifactEmptyHint)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: en.download })).toBeNull();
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

    const alert = await within(clientPanel()).findByRole('alert');
    expect(alert.textContent).toContain(en.clientListLoadFailed);
    expect(alert.textContent).toContain(en.networkFailed);

    fireEvent.click(within(alert).getByRole('button', { name: en.retry }));

    expect(await within(clientPanel()).findByText(clientRelease.versionName)).toBeTruthy();
    await waitFor(() => expect(within(clientPanel()).queryByRole('alert')).toBeNull());
  });

  it('renders the empty state when the owning module publishes no release records', async () => {
    const { service } = createFakeService({ clientReleaseResponses: [clientPageOf([])] });
    renderPage(service);

    expect(await within(clientPanel()).findByText(en.clientListEmpty)).toBeTruthy();
    expect(within(clientPanel()).getByText(en.clientListEmptyHint)).toBeTruthy();
  });

  it('follows the server cursor to the next storefront release page', async () => {
    const firstPage = clientPageOf([clientRelease], {
      totalItems: 2,
      hasMore: true,
      nextCursor: 'release-2',
    });
    const secondPage = clientPageOf([draftClientRelease], { hasMore: false, nextCursor: null });
    const { service, calls } = createFakeService({
      clientReleaseResponses: [firstPage, secondPage],
    });
    renderPage(service);

    expect(await within(clientPanel()).findByText(clientRelease.versionName)).toBeTruthy();
    const nextButton = within(clientPanel()).getByRole('button', { name: en.nextPage });
    await waitFor(() => expect(nextButton.hasAttribute('disabled')).toBe(false));
    fireEvent.click(nextButton);

    expect(await within(clientPanel()).findByText(draftClientRelease.versionName)).toBeTruthy();
    expect(calls.clientReleaseQueries.at(-1)?.cursor).toBe('release-2');
    expect(within(clientPanel()).getByRole('button', { name: en.previousPage }).hasAttribute('disabled')).toBe(false);
  });

  it('keeps the market distribution reads working and falls back to channel ids', async () => {
    const { service } = createFakeService({
      marketReleaseResponses: [pageOf([marketRelease])],
      channelError: new Error('directory unavailable'),
    });
    renderPage(service);

    const panel = await screen.findByRole('region', { name: en.marketDistributionTitle });
    expect(await within(panel).findByText(marketRelease.marketReleaseNo)).toBeTruthy();
    expect(within(panel).getByText(marketRelease.channelId)).toBeTruthy();
    expect(within(panel).getByText(en.channelDirectoryFailed)).toBeTruthy();
  });

  it('opens the market distribution drawer with the projected fields', async () => {
    const { service } = createFakeService({
      marketReleaseResponses: [pageOf([marketRelease])],
    });
    renderPage(service);

    const panel = await screen.findByRole('region', { name: en.marketDistributionTitle });
    const details = await within(panel).findAllByRole('button', { name: en.viewDetails });
    fireEvent.click(details[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(marketRelease.id)).toBeTruthy();
    expect(within(dialog).getByText('CN, US')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: marketRelease.storeUrl ?? '' })).toBeTruthy();
  });

  it('renders the zh-CN catalog copy for the zh-CN locale', async () => {
    const { service } = createFakeService({
      clientReleaseResponses: [clientPageOf([clientRelease])],
    });
    renderPage(service, 'zh-CN');

    expect(await screen.findByText(zh.title)).toBeTruthy();
    expect(screen.getByText(zh.downloadNoticeTitle)).toBeTruthy();
    const zhPanel = screen.getByRole('region', { name: zh.clientReleasesTitle });
    const zhTable = within(zhPanel).getByRole('table', { name: zh.clientReleasesTitle });
    expect(within(zhTable).getByText(zh.statusPublished)).toBeTruthy();
  });
});
