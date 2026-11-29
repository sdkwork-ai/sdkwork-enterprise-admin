// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminClientDownloadsPage } from '../src/pages/AdminClientDownloadsPage.tsx';
import { clientDownloadsMessagesFor } from '../src/i18n.ts';
import {
  EnterpriseAdminClientDownloadsServiceError,
  type ClientChannel,
  type ClientChannelPage,
  type ClientRelease,
  type ClientReleasePage,
  type ClientReleasePageInfo,
  type ClientReleaseQuery,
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

const publishedRelease: ClientRelease = {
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

const draftRelease: ClientRelease = {
  ...publishedRelease,
  id: 'market-release-2',
  marketReleaseNo: 'MR-2026-002',
  releaseId: 'release-2',
  marketStatus: 'draft',
  rolloutPercent: null,
  releasedAt: null,
  storeUrl: null,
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

const pageOf = (items: readonly ClientRelease[], pageInfo: Partial<ClientReleasePageInfo> = {}): ClientReleasePage => ({
  items,
  pageInfo: { ...emptyPageInfo, ...pageInfo },
});

interface FakeServiceOptions {
  readonly releaseResponses?: readonly (ClientReleasePage | Error)[];
  readonly channelResponse?: ClientChannelPage;
  readonly channelError?: unknown;
}

function createFakeService(options: FakeServiceOptions = {}): {
  readonly service: EnterpriseAdminClientDownloadsService;
  readonly releaseQueries: ClientReleaseQuery[];
} {
  const releaseQueries: ClientReleaseQuery[] = [];
  let releaseCall = 0;
  const releaseResponses = options.releaseResponses ?? [pageOf([])];
  const service: EnterpriseAdminClientDownloadsService = {
    async listReleases(query = {}) {
      releaseQueries.push(query);
      const response = releaseResponses[Math.min(releaseCall, releaseResponses.length - 1)];
      releaseCall += 1;
      if (response instanceof Error) throw response;
      return response ?? pageOf([]);
    },
    async listChannels() {
      if (options.channelError !== undefined) throw options.channelError;
      return options.channelResponse ?? channelPage;
    },
  };
  return { service, releaseQueries };
}

function renderPage(service: EnterpriseAdminClientDownloadsService, locale: 'zh-CN' | 'en-US' = 'en-US') {
  return render(<AdminClientDownloadsPage service={service} locale={locale} />);
}

afterEach(cleanup);

describe('AdminClientDownloadsPage', () => {
  it('renders the retrieved release rows with localized labels and resolved channel names', async () => {
    const { service } = createFakeService({
      releaseResponses: [pageOf([publishedRelease, draftRelease])],
    });
    renderPage(service);

    expect(await screen.findByText(publishedRelease.marketReleaseNo)).toBeTruthy();
    expect(screen.getByText(draftRelease.marketReleaseNo)).toBeTruthy();
    expect(screen.getByText(publishedRelease.releaseId)).toBeTruthy();
    expect(screen.getAllByText(channel.channelCode).length).toBeGreaterThan(0);
    const table = screen.getByRole('table', { name: en.title });
    expect(within(table).getByText(en.statusPublished)).toBeTruthy();
    expect(within(table).getByText(en.statusDraft)).toBeTruthy();
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByText(en.capabilityNoticeTitle)).toBeTruthy();
    expect(screen.getByText(en.description)).toBeTruthy();
    expect(table).toBeTruthy();
  });

  it('sends the typed server filters through the injected service', async () => {
    const { service, releaseQueries } = createFakeService({
      releaseResponses: [pageOf([publishedRelease])],
    });
    renderPage(service);

    fireEvent.change(screen.getByLabelText(en.releaseIdFilter), { target: { value: 'release-1' } });
    fireEvent.change(screen.getByLabelText(en.marketStatusFilter), { target: { value: 'published' } });

    await waitFor(() => {
      const last = releaseQueries.at(-1);
      expect(last?.releaseId).toBe('release-1');
      expect(last?.marketStatus).toBe('published');
    }, { timeout: 3000 });
  });

  it('opens the accessible detail drawer with real fields and the unavailable artifact state', async () => {
    const { service } = createFakeService({
      releaseResponses: [pageOf([publishedRelease])],
    });
    renderPage(service);

    const [details] = await screen.findAllByRole('button', { name: en.viewDetails });
    fireEvent.click(details!);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(publishedRelease.id)).toBeTruthy();
    expect(within(dialog).getByText(publishedRelease.externalReleaseId ?? '')).toBeTruthy();
    expect(within(dialog).getByText('CN, US')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: publishedRelease.storeUrl ?? '' })).toBeTruthy();
    expect(within(dialog).getByText(en.artifactsTitle)).toBeTruthy();
    expect(within(dialog).getByText(en.artifactsUnavailable)).toBeTruthy();
    expect(within(dialog).getByText(en.artifactsUnavailableHint)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /download/iu })).toBeNull();

    fireEvent.click(within(dialog).getAllByRole('button', { name: en.close })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('surfaces a typed load error with a working retry action', async () => {
    const failure = new EnterpriseAdminClientDownloadsServiceError(
      'NETWORK_FAILED',
      'The Appstore service is unreachable.',
      undefined,
    );
    const { service } = createFakeService({
      releaseResponses: [failure, pageOf([publishedRelease])],
    });
    renderPage(service);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(en.loadFailed);
    expect(alert.textContent).toContain(en.networkFailed);

    fireEvent.click(within(alert).getByRole('button', { name: en.retry }));

    expect(await screen.findByText(publishedRelease.marketReleaseNo)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('renders the empty state when the owning module publishes no release records', async () => {
    const { service } = createFakeService({ releaseResponses: [pageOf([])] });
    renderPage(service);

    expect(await screen.findByText(en.emptyList)).toBeTruthy();
    expect(screen.getByText(en.emptyListHint)).toBeTruthy();
  });

  it('follows the server cursor to the next page', async () => {
    const firstPage = pageOf([publishedRelease], {
      totalItems: 2,
      hasMore: true,
      nextCursor: 'market-release-2',
    });
    const secondPage = pageOf([draftRelease], { hasMore: false, nextCursor: null });
    const { service, releaseQueries } = createFakeService({
      releaseResponses: [firstPage, secondPage],
    });
    renderPage(service);

    expect(await screen.findByText(publishedRelease.marketReleaseNo)).toBeTruthy();
    const nextButton = screen.getByRole('button', { name: en.nextPage });
    await waitFor(() => expect(nextButton.hasAttribute('disabled')).toBe(false));
    fireEvent.click(nextButton);

    expect(await screen.findByText(draftRelease.marketReleaseNo)).toBeTruthy();
    expect(releaseQueries.at(-1)?.cursor).toBe('market-release-2');
    expect(screen.getByRole('button', { name: en.previousPage }).hasAttribute('disabled')).toBe(false);
  });

  it('falls back to raw channel ids when the channel directory read fails', async () => {
    const { service } = createFakeService({
      releaseResponses: [pageOf([publishedRelease])],
      channelError: new Error('directory unavailable'),
    });
    renderPage(service);

    expect(await screen.findByText(publishedRelease.channelId)).toBeTruthy();
    expect(screen.getByText(en.channelDirectoryFailed)).toBeTruthy();
  });

  it('renders the zh-CN catalog copy for the zh-CN locale', async () => {
    const { service } = createFakeService({
      releaseResponses: [pageOf([publishedRelease])],
    });
    renderPage(service, 'zh-CN');

    expect(await screen.findByText(zh.title)).toBeTruthy();
    expect(screen.getByText(zh.capabilityNoticeTitle)).toBeTruthy();
    expect(
      within(screen.getByRole('table', { name: zh.title })).getByText(zh.statusPublished),
    ).toBeTruthy();
  });
});
