// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminApplicationsPage } from '../src/pages/AdminApplicationsPage.tsx';
import { applicationsMessagesFor } from '../src/i18n.ts';
import type {
  ApplicationListQuery,
  ApplicationPage,
  EnterpriseAdminApplicationsService,
  PublishedApplication,
} from '../src/services/enterpriseAdminApplicationsService.ts';
import {
  EnterpriseAdminApplicationsServiceError,
} from '../src/services/enterpriseAdminApplicationsService.ts';

const en = applicationsMessagesFor('en-US');
const zh = applicationsMessagesFor('zh-CN');

const pageInfo = { mode: 'cursor' as const, pageSize: 20, totalItems: 1, hasMore: false, nextCursor: null };

const application: PublishedApplication = {
  id: 'listing-1',
  appId: 'app-1',
  appKey: 'notes-app',
  listingNo: 'LST-2026-001',
  listingSlug: 'notes-app',
  displayName: 'Notes App',
  iconMediaResourceId: 'media-icon-1',
  listingType: 'app',
  pricingModel: 'free',
  listingStatus: 'active',
  storefrontVisibility: 'visible',
  reviewStatus: 'approved',
  version: 3,
  allowedRoleCodes: ['org_admin'],
  publisherId: 'publisher-1',
  primaryCategoryId: 'category-1',
  categories: [{ categoryId: 'category-1', categoryCode: 'productivity', displayName: 'Productivity', isPrimary: true }],
  defaultLocale: 'en-US',
  ageRatingCode: '12+',
  officialWebsiteUrl: 'https://example.com/notes',
  supportUrl: null,
  privacyPolicyUrl: null,
  currentReleaseId: 'release-1',
  platforms: ['web'],
  accessUrl: null,
  remixable: false,
  featuredScore: 42,
  downloadCount: '123',
  averageRating: '4.8',
  ratingCount: 31,
  submittedAt: '2026-11-01T08:00:00Z',
  publishedAt: '2026-11-05T08:00:00Z',
  delistedAt: null,
  createdAt: '2026-10-28T08:00:00Z',
  updatedAt: '2026-11-20T08:00:00Z',
};

const pageOf = (items: readonly PublishedApplication[]): ApplicationPage => ({ items, pageInfo });

function createService(overrides: Partial<EnterpriseAdminApplicationsService> = {}): EnterpriseAdminApplicationsService {
  return {
    listApplications: vi.fn(async () => pageOf([application])),
    retrieveApplicationSummary: vi.fn(async () => ({
      total: 88,
      published: 31,
      inReview: 4,
      featured: 9,
    })),
    retrieveApplication: vi.fn(async () => application),
    updateApplicationVisibility: vi.fn(async () => undefined),
    updateApplicationStatus: vi.fn(async () => undefined),
    updateApplicationRoleGrants: vi.fn(async (_listingId: string, allowedRoleCodes: readonly string[], expectedVersion: number) => ({
      ...application,
      allowedRoleCodes: [...allowedRoleCodes],
      version: expectedVersion + 1,
    })),
    getVisibilityPolicy: vi.fn(async () => ({
      roleRestrictionEnabled: false,
      version: '7',
      updatedAt: '',
      updatedBy: '0',
    })),
    updateVisibilityPolicy: vi.fn(async (roleRestrictionEnabled: boolean, expectedVersion: string) => ({
      roleRestrictionEnabled,
      version: String(Number(expectedVersion) + 1),
      updatedAt: '2026-12-14T08:00:00Z',
      updatedBy: 'admin-1',
    })),
    listCategories: vi.fn(async () => ({
      items: [{
        id: 'category-1',
        categoryCode: 'productivity',
        parentCategoryId: null,
        categoryLevel: 1,
        status: 'active' as const,
        sortOrder: 10,
        iconMediaResourceId: null,
        localizations: [
          { locale: 'zh-CN', displayName: '效率工具', description: null },
          { locale: 'en-US', displayName: 'Productivity', description: null },
        ],
        createdAt: '2026-10-01T08:00:00Z',
        updatedAt: '2026-11-01T08:00:00Z',
      }],
      pageInfo,
    })),
    createCategory: vi.fn(async () => undefined),
    updateCategory: vi.fn(async () => undefined),
    listFeaturedSlots: vi.fn(async () => []),
    upsertFeaturedSlot: vi.fn(async () => undefined),
    listCollections: vi.fn(async () => ({ items: [], pageInfo })),
    createCollection: vi.fn(async () => undefined),
    updateCollection: vi.fn(async () => undefined),
    updateCollectionItems: vi.fn(async () => undefined),
    listPublicMarketApplications: vi.fn(async () => pageOf([application])),
    importPublicMarketApplication: vi.fn(async () => undefined),
    listPublicMarketCategories: vi.fn(async () => ({
      items: [{
        id: 'public-category-1',
        categoryCode: 'public-productivity',
        parentCategoryId: null,
        categoryLevel: 1,
        status: 'active' as const,
        sortOrder: 10,
        iconMediaResourceId: null,
        localizations: [{ locale: 'en-US', displayName: 'Public Productivity', description: null }],
        createdAt: '2026-10-01T08:00:00Z',
        updatedAt: '2026-11-01T08:00:00Z',
      }],
      pageInfo,
    })),
    importPublicMarketCategory: vi.fn(async () => undefined),
    listPublicMarketFeaturedSlots: vi.fn(async () => ({
      items: [{
        id: 'public-slot-1',
        slotCode: 'public-home-hero',
        listingId: 'listing-1',
        status: 'active',
        audienceScope: 'public',
        platformScope: 'all',
        startsAt: '2026-01-01T08:00:00Z',
        endsAt: '2027-12-01T08:00:00Z',
      }],
      pageInfo,
    })),
    importPublicMarketFeaturedSlot: vi.fn(async () => undefined),
    listPublicMarketCollections: vi.fn(async () => ({
      items: [{
        id: 'public-collection-1',
        collectionCode: 'public-editors-picks',
        collectionType: 'editorial',
        status: 'published',
        audienceScope: 'public',
        sortOrder: 10,
        localizations: [{ locale: 'en-US', displayName: 'Public Editors picks', description: null }],
        items: [{ listingId: 'listing-1', sortOrder: 0 }],
        createdAt: '2026-11-01T08:00:00Z',
        updatedAt: '2026-11-02T08:00:00Z',
      }],
      pageInfo,
    })),
    importPublicMarketCollection: vi.fn(async () => undefined),
    listListingReleases: vi.fn(async () => ({
      items: [{
        id: 'release-1',
        releaseNo: 'REL-2026-001',
        listingId: 'listing-1',
        channelId: 'channel-stable',
        versionName: '2.4.0',
        versionCode: '240',
        buildNumber: '2401',
        releaseStatus: 'published' as const,
        minimumOsVersion: '10.0',
        submittedAt: null,
        approvedAt: null,
        publishedAt: '2026-11-20T08:00:00Z',
        retiredAt: null,
        createdAt: '2026-11-17T08:00:00Z',
        updatedAt: '2026-11-20T08:00:00Z',
      }],
      pageInfo,
    })),
    listReleaseArtifacts: vi.fn(async () => ({
      items: [{
        id: 'artifact-1',
        artifactNo: 'ART-0001',
        releaseId: 'release-1',
        platform: 'windows',
        architecture: 'x86_64',
        packageFormat: 'msi',
        artifactStatus: 'verified',
        fileSizeBytes: '1048576',
        contentType: 'application/octet-stream',
        checksumSha256: 'abc123',
        minOsVersion: null,
        createdAt: '2026-11-17T08:00:00Z',
        updatedAt: '2026-11-17T08:00:00Z',
      }],
      pageInfo,
    })),
    createDownloadGrant: vi.fn(async () => ({
      id: 'grant-1',
      grantNo: 'DLG-0001',
      listingId: 'listing-1',
      releaseId: 'release-1',
      artifactId: 'artifact-1',
      grantStatus: 'active',
      grantReason: 'admin',
      expiresAt: '2026-11-29T08:05:00Z',
      consumedAt: null,
      downloadCount: 0,
      maxDownloadCount: 1,
      delivery: {
        downloadUrl: 'https://downloads.example.com/signed/artifact-1',
        downloadUrlExpiresAt: '2026-11-29T08:05:00Z',
        platform: 'windows',
        architecture: 'x86_64',
        packageFormat: 'msi',
        fileSizeBytes: '1048576',
        checksumSha256: 'abc123',
      },
    })),
    retrieveListingMetrics: vi.fn(async () => [{
      listingId: 'listing-1',
      snapshotDate: '2026-11-20',
      impressionCount: 100,
      detailViewCount: 40,
      installCount: 12,
      uninstallCount: 1,
      updateCount: 3,
      conversionRate: '0.12',
    }]),
    retrieveOperatorDashboard: vi.fn(async () => ({ listingCount: 88, publisherCount: 12, pendingReviewCount: 4 })),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminApplicationsPage', () => {
  it('renders the published inventory from the injected service', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Notes App')).toBeTruthy();
    expect(screen.getByText(en.manageIntro)).toBeTruthy();
    expect(screen.getByRole('button', { name: en.open })).toBeTruthy();
    expect(service.listApplications).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));
  });

  it('renders application metrics from the server summary, including when pageInfo omits a total', async () => {
    const reviewed: PublishedApplication = {
      ...application,
      id: 'listing-2',
      displayName: 'Reviewed App',
      listingStatus: 'suspended',
      reviewStatus: 'in_review',
      storefrontVisibility: 'featured',
    };
    const draft: PublishedApplication = {
      ...application,
      id: 'listing-3',
      displayName: 'Draft App',
      listingStatus: 'draft',
      reviewStatus: 'in_review',
      storefrontVisibility: 'hidden',
    };
    const rows = [application, reviewed, draft];
    const service = createService({
      listApplications: vi.fn(async () => ({
        items: rows,
        pageInfo: { ...pageInfo, totalItems: 42 },
      })),
      retrieveApplicationSummary: vi.fn(async () => ({
        total: 88,
        published: 31,
        inReview: 4,
        featured: 9,
      })),
    });
    const first = render(<AdminApplicationsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Notes App')).toBeTruthy();
    const metrics = screen.getByRole('region', { name: en.title });
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    // Three rows render on this page, but every card shows the server aggregate.
    expect(cardText(en.metricTotalApplications)).toContain('88');
    expect(cardText(en.metricPublished)).toContain('31');
    expect(cardText(en.metricInReview)).toContain('4');
    expect(cardText(en.metricFeatured)).toContain('9');
    expect(within(metrics).getAllByText(en.summaryHint)).toHaveLength(4);
    first.unmount();

    const unknownTotal = createService({
      listApplications: vi.fn(async () => ({
        items: rows,
        pageInfo: { ...pageInfo, totalItems: null },
      })),
      retrieveApplicationSummary: vi.fn(async () => ({
        total: 88,
        published: 31,
        inReview: 4,
        featured: 9,
      })),
    });
    render(<AdminApplicationsPage service={unknownTotal} locale="en-US" />);
    expect(await screen.findByText('Notes App')).toBeTruthy();
    const fallbackMetrics = screen.getByRole('region', { name: en.title });
    const totalCard = within(fallbackMetrics).getByText(en.metricTotalApplications).closest('article')?.textContent ?? '';
    await waitFor(() => expect(totalCard).toContain('88'));
    expect(unknownTotal.retrieveApplicationSummary).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('shows an honest unavailable summary instead of page-derived counts', async () => {
    const service = createService({
      retrieveApplicationSummary: vi.fn(async () => {
        throw new Error('summary unavailable');
      }),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Notes App')).toBeTruthy();

    const metrics = screen.getByRole('region', { name: en.title });
    await waitFor(() => expect(within(metrics).getAllByText(en.summaryFailed).length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText(en.metricPublished)).toContain('—');
    expect(cardText(en.metricInReview)).toContain('—');
    expect(cardText(en.metricFeatured)).toContain('—');
  });

  it('renders the honest empty state when no applications are published', async () => {
    const service = createService({ listApplications: vi.fn(async () => pageOf([])) });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    expect(await screen.findByText(en.empty)).toBeTruthy();
    expect(screen.getByText(en.emptyHint)).toBeTruthy();
  });

  it('renders a typed load failure with retry instead of fabricated rows', async () => {
    const failure = new EnterpriseAdminApplicationsServiceError('NETWORK_FAILED', 'unreachable', new Error('down'));
    const service = createService({ listApplications: vi.fn(async () => { throw failure; }) });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    expect(await screen.findByText(en.loadFailed)).toBeTruthy();
    expect(screen.getAllByText(en.networkFailed).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: en.retry })).toBeTruthy();
    expect(screen.queryByText('Notes App')).toBeNull();
  });

  it('forwards the listing-status filter to the service', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');
    const select = screen.getByLabelText(en.statusFilter);
    fireEvent.change(select, { target: { value: 'suspended' } });
    await waitFor(() => {
      expect(service.listApplications).toHaveBeenCalledWith(expect.objectContaining({ status: 'suspended' }));
    });
  });

  it('debounces search input and returns to the first cursor page in one list read', async () => {
    const listApplications = vi.fn(async (query: ApplicationListQuery): Promise<ApplicationPage> => {
      const onFirstPage = query.cursor === null;
      return {
        items: [application],
        pageInfo: {
          ...pageInfo,
          hasMore: onFirstPage,
          nextCursor: onFirstPage ? 'cursor-2' : null,
        },
      };
    });
    const service = createService({ listApplications });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');
    expect(listApplications).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: en.nextPage }));
    await waitFor(() => expect(listApplications).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'cursor-2' })));
    expect(listApplications).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByRole('textbox', { name: en.search }), { target: { value: 'n' } });
    fireEvent.change(screen.getByRole('textbox', { name: en.search }), { target: { value: 'no' } });
    fireEvent.change(screen.getByRole('textbox', { name: en.search }), { target: { value: 'notes' } });
    await waitFor(() => expect(listApplications).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: null, q: 'notes' })));
    expect(listApplications).toHaveBeenCalledTimes(3);
  });

  it('opens the detail drawer with releases, artifacts, and a server-issued download grant', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: en.open }));
    expect(await screen.findByText('media-icon-1')).toBeTruthy();
    expect(await screen.findByText(/2\.4\.0/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: en.download }));
    const link = await screen.findByRole('link', { name: 'https://downloads.example.com/signed/artifact-1' });
    expect(link.getAttribute('href')).toBe('https://downloads.example.com/signed/artifact-1');
    expect(service.createDownloadGrant).toHaveBeenCalledWith({ artifactId: 'artifact-1' });
  });

  it('blocks a suspend without a reason and submits with one', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: en.statusAction }));
    const dialog = await screen.findByRole('dialog');
    const statusSelect = within(dialog).getByLabelText(/target status/iu);
    fireEvent.change(statusSelect, { target: { value: 'suspended' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));
    expect(await within(dialog).findByText(en.reasonRequired)).toBeTruthy();
    expect(service.updateApplicationStatus).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByPlaceholderText(en.reasonDetailPlaceholder), { target: { value: 'Policy review' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));
    await waitFor(() => {
      expect(service.updateApplicationStatus).toHaveBeenCalledWith({
        listingId: 'listing-1',
        status: 'suspended',
        reasonDetail: 'Policy review',
      });
    });
  });

  it('applies a visibility change through the service', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('button', { name: en.visibilityAction }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(new RegExp(en.visibilityField, 'iu')), { target: { value: 'hidden' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));
    await waitFor(() => {
      expect(service.updateApplicationVisibility).toHaveBeenCalledWith({
        listingId: 'listing-1',
        visibility: 'hidden',
      });
    });
  });

  it('picks IAM roles, switches from all roles to specific roles, and saves grants with the listing version', async () => {
    const allRoles = { ...application, allowedRoleCodes: [], version: 12 };
    const updateApplicationRoleGrants = vi.fn(
      async (_listingId: string, allowedRoleCodes: readonly string[], expectedVersion: number) => ({
        ...allRoles,
        allowedRoleCodes: [...allowedRoleCodes],
        version: expectedVersion + 1,
      }),
    );
    const listApplications = vi.fn(async () => pageOf([allRoles]));
    const service = createService({ listApplications, updateApplicationRoleGrants });
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
      ]),
    };
    render(<AdminApplicationsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Notes App');
    expect(screen.getByText(en.visibleToAllRoles)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: en.setVisibleRoles }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText(/Catalog role restriction is not enabled yet/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText(new RegExp(en.roleVisibilityRestricted, 'u')));
    expect(roleOptionsPort.listRoleOptions).toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    expect(await within(picker).findByLabelText(/Organization auditor \(org_auditor\)/u)).toBeTruthy();
    fireEvent.click(within(picker).getByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    expect(within(dialog).getByText(/Organization auditor \(org_auditor\)/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));

    await waitFor(() => expect(updateApplicationRoleGrants).toHaveBeenCalledWith('listing-1', ['org_auditor'], 12));
    expect(await screen.findByText(en.updatedRolesSuccess)).toBeTruthy();
    await waitFor(() => expect(listApplications.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('blocks saving restricted mode with no role selected', async () => {
    const service = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
      ]),
    };
    render(<AdminApplicationsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('button', { name: en.setVisibleRoles }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText(/Organization admin \(org_admin\)/u)).toBeTruthy();
    // Removing the only tag leaves restricted mode with no selection.
    fireEvent.click(within(dialog).getByRole('button', { name: /Remove Organization admin \(org_admin\)/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));

    expect(await within(dialog).findByText(en.roleVisibilitySelectRequired)).toBeTruthy();
    expect(service.updateApplicationRoleGrants).not.toHaveBeenCalled();
  });

  it('clears grants when switching a restricted application back to all roles', async () => {
    const service = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
      ]),
    };
    render(<AdminApplicationsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('button', { name: en.setVisibleRoles }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    await within(dialog).findByText(/Organization admin \(org_admin\)/u);
    fireEvent.click(within(dialog).getByLabelText(new RegExp(`^${en.roleVisibilityAll}$`, 'u')));
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));

    await waitFor(() => expect(service.updateApplicationRoleGrants).toHaveBeenCalledWith('listing-1', [], 3));
  });

  it('surfaces a role-grant conflict inside the visible-roles dialog', async () => {
    const failure = new EnterpriseAdminApplicationsServiceError('CONFLICT', 'listing changed', new Error('conflict'));
    const service = createService({
      updateApplicationRoleGrants: vi.fn(async () => { throw failure; }),
    });
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
      ]),
    };
    render(<AdminApplicationsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('button', { name: en.setVisibleRoles }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    await within(dialog).findByText(/Organization admin \(org_admin\)/u);
    fireEvent.click(within(dialog).getByRole('button', { name: en.save }));

    expect(await within(dialog).findByText(en.conflict)).toBeTruthy();
    expect(screen.queryByText(en.updatedRolesSuccess)).toBeNull();
  });

  it('renders the role visibility badge and the detail role codes', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');
    expect(screen.getByText('Specific roles · 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: en.open }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Specific roles · 1 (org_admin)')).toBeTruthy();
  });

  it('renders the client preview as app-store shelves and catalogue cards', async () => {
    const service = createService({
      listFeaturedSlots: vi.fn(async () => [{
        id: 'slot-1',
        slotCode: 'home-hero',
        listingId: 'listing-1',
        status: 'active',
        audienceScope: 'public',
        platformScope: 'all',
        startsAt: '2026-01-01T08:00:00Z',
        endsAt: '2027-12-01T08:00:00Z',
      }]),
      listCollections: vi.fn(async () => ({
        items: [{
          id: 'collection-1',
          collectionCode: 'editors-picks',
          collectionType: 'editorial',
          status: 'published',
          audienceScope: 'public',
          sortOrder: 10,
          localizations: [{ locale: 'en-US', displayName: 'Editors picks', description: null }],
          items: [{ listingId: 'listing-1', sortOrder: 0 }],
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-02T08:00:00Z',
        }],
        pageInfo,
      })),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: en.previewTab }));

    const featured = await screen.findByRole('region', { name: en.previewFeaturedTitle });
    expect(within(featured).getByText('Notes App')).toBeTruthy();
    expect(within(featured).getByText('home-hero')).toBeTruthy();
    expect(within(featured).getByText(new RegExp(en.downloads, 'u'))).toBeTruthy();

    const collections = await screen.findByRole('region', { name: en.previewCollectionsTitle });
    expect(within(collections).getByText('Editors picks')).toBeTruthy();
    expect(within(collections).getByRole('button', { name: 'Notes App' })).toBeTruthy();

    fireEvent.click(within(featured).getByRole('button', { name: en.open }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(service.retrieveApplication).toHaveBeenCalledWith('listing-1', expect.any(AbortSignal));
  });

  it('resolves featured members outside the preview window and hides non-client slots', async () => {
    const inWindow = { startsAt: '2026-01-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' };
    const service = createService({
      // Only the bounded options walk (pageSize 200) carries the featured
      // application; the list page and the 50-row preview window are empty.
      listApplications: vi.fn(async (query: ApplicationListQuery) =>
        pageOf(query.pageSize === 200 ? [application] : [])),
      listFeaturedSlots: vi.fn(async () => [
        {
          id: 'slot-1',
          slotCode: 'home-hero',
          listingId: 'listing-1',
          status: 'active',
          audienceScope: 'public',
          platformScope: 'all',
          ...inWindow,
        },
        {
          id: 'slot-2',
          slotCode: 'paused-slot',
          listingId: 'listing-1',
          status: 'paused',
          audienceScope: 'public',
          platformScope: 'all',
          ...inWindow,
        },
      ]),
      listCollections: vi.fn(async () => ({
        items: [{
          id: 'collection-1',
          collectionCode: 'editors-picks',
          collectionType: 'editorial',
          status: 'published',
          audienceScope: 'public',
          sortOrder: 10,
          localizations: [{ locale: 'en-US', displayName: 'Editors picks', description: null }],
          items: [{ listingId: 'listing-1', sortOrder: 0 }],
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-02T08:00:00Z',
        }],
        pageInfo,
      })),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: en.previewTab }));

    const featured = await screen.findByRole('region', { name: en.previewFeaturedTitle });
    expect(await within(featured).findByText('Notes App')).toBeTruthy();
    expect(within(featured).queryByText('paused-slot')).toBeNull();
    expect(within(featured).queryByText('listing-1')).toBeNull();
    expect(service.listApplications).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 200 }));

    const collections = await screen.findByRole('region', { name: en.previewCollectionsTitle });
    expect(within(collections).getByRole('button', { name: 'Notes App' })).toBeTruthy();

    fireEvent.click(within(featured).getByRole('button', { name: en.open }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(service.retrieveApplication).toHaveBeenCalledWith('listing-1', expect.any(AbortSignal));
  });

  it('hides curated slots and collection members outside the current organization inventory', async () => {
    const window = { startsAt: '2026-01-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' };
    const service = createService({
      listFeaturedSlots: vi.fn(async () => [
        {
          id: 'slot-own',
          slotCode: 'own-slot',
          listingId: 'listing-1',
          status: 'active',
          audienceScope: 'public',
          platformScope: 'all',
          ...window,
        },
        {
          id: 'slot-foreign',
          slotCode: 'foreign-slot',
          listingId: 'listing-foreign',
          status: 'active',
          audienceScope: 'public',
          platformScope: 'all',
          ...window,
        },
      ]),
      listCollections: vi.fn(async () => ({
        items: [
          {
            id: 'collection-1',
            collectionCode: 'editors-picks',
            collectionType: 'editorial',
            status: 'published',
            audienceScope: 'public',
            sortOrder: 10,
            localizations: [{ locale: 'en-US', displayName: 'Editors picks', description: null }],
            items: [
              { listingId: 'listing-foreign', sortOrder: 0 },
              { listingId: 'listing-1', sortOrder: 1 },
            ],
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-02T08:00:00Z',
          },
          {
            id: 'collection-foreign',
            collectionCode: 'foreign-picks',
            collectionType: 'editorial',
            status: 'published',
            audienceScope: 'public',
            sortOrder: 20,
            localizations: [{ locale: 'en-US', displayName: 'Foreign picks', description: null }],
            items: [{ listingId: 'listing-foreign', sortOrder: 0 }],
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-02T08:00:00Z',
          },
        ],
        pageInfo,
      })),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: en.previewTab }));

    const featured = await screen.findByRole('region', { name: en.previewFeaturedTitle });
    expect(await within(featured).findByText('Notes App')).toBeTruthy();
    expect(within(featured).queryByText('foreign-slot')).toBeNull();
    expect(within(featured).queryByText('listing-foreign')).toBeNull();

    const collections = await screen.findByRole('region', { name: en.previewCollectionsTitle });
    expect(within(collections).getByText('Editors picks')).toBeTruthy();
    expect(within(collections).getByRole('button', { name: 'Notes App' })).toBeTruthy();
    expect(within(collections).queryByText('listing-foreign')).toBeNull();
    expect(within(collections).queryByText('Foreign picks')).toBeNull();
  });

  it('reads and saves the visibility policy with its string version and reflects each toggle immediately', async () => {
    const getVisibilityPolicy = vi.fn(async () => ({
      roleRestrictionEnabled: false,
      version: '3',
      updatedAt: '',
      updatedBy: '0',
    }));
    const updateVisibilityPolicy = vi.fn(async (roleRestrictionEnabled: boolean, expectedVersion: string) => ({
      roleRestrictionEnabled,
      version: String(Number(expectedVersion) + 1),
      updatedAt: '2026-12-14T08:00:00Z',
      updatedBy: 'admin-1',
    }));
    const service = createService({ getVisibilityPolicy, updateVisibilityPolicy });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('tab', { name: en.policiesTab }));
    const panel = await screen.findByRole('tabpanel', { name: en.policiesTab });
    expect(within(panel).getByText(en.visibilityPolicyHint)).toBeTruthy();
    const checkbox = await within(panel).findByLabelText(new RegExp(en.roleRestrictionEnabled, 'u')) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    fireEvent.click(within(panel).getByRole('button', { name: en.save }));
    await waitFor(() => expect(updateVisibilityPolicy).toHaveBeenCalledWith(true, '3'));
    await waitFor(() => expect(checkbox.checked).toBe(true));
    expect(await screen.findByText(en.visibilitySavedSuccess)).toBeTruthy();
    expect(within(panel).getByText('4')).toBeTruthy();
    expect(within(panel).getByText('admin-1')).toBeTruthy();

    // Turning it off again must use the version returned by the previous update.
    fireEvent.click(checkbox);
    fireEvent.click(within(panel).getByRole('button', { name: en.save }));
    await waitFor(() => expect(updateVisibilityPolicy).toHaveBeenLastCalledWith(false, '4'));
    await waitFor(() => expect(checkbox.checked).toBe(false));
    expect(within(panel).getByText('5')).toBeTruthy();
  });

  it('shows a visibility policy conflict inside the policies panel', async () => {
    const failure = new EnterpriseAdminApplicationsServiceError('CONFLICT', 'policy changed', new Error('conflict'));
    const service = createService({
      updateVisibilityPolicy: vi.fn(async () => { throw failure; }),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('tab', { name: en.policiesTab }));
    const panel = await screen.findByRole('tabpanel', { name: en.policiesTab });
    const checkbox = await within(panel).findByLabelText(new RegExp(en.roleRestrictionEnabled, 'u')) as HTMLInputElement;
    fireEvent.click(checkbox);
    fireEvent.click(within(panel).getByRole('button', { name: en.save }));
    expect(await within(panel).findByText(en.conflict)).toBeTruthy();
    expect(screen.queryByText(en.visibilitySavedSuccess)).toBeNull();
  });

  it('shows a visibility policy load failure and retries', async () => {
    const failure = new EnterpriseAdminApplicationsServiceError('NETWORK_FAILED', 'unreachable', new Error('down'));
    const getVisibilityPolicy = vi.fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({
        roleRestrictionEnabled: true,
        version: '2',
        updatedAt: '2026-12-14T08:00:00Z',
        updatedBy: 'admin-1',
      });
    const service = createService({ getVisibilityPolicy });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('tab', { name: en.policiesTab }));
    const panel = await screen.findByRole('tabpanel', { name: en.policiesTab });
    expect(await within(panel).findByText(new RegExp(en.visibilityFailed, 'u'))).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: en.retry }));
    const checkbox = await within(panel).findByLabelText(new RegExp(en.roleRestrictionEnabled, 'u')) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });

  it('renders the zh-CN title and live distribution policy surface', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="zh-CN" />);
    expect(await screen.findByText('Notes App')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: zh.previewTab }));
    expect(await screen.findByText(zh.previewHint)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: zh.policiesTab }));
    expect(await screen.findByText(zh.visibilityPolicyTitle)).toBeTruthy();
    expect(screen.getByText(zh.visibilityPolicyHint)).toBeTruthy();
    expect(await screen.findByLabelText(new RegExp(zh.roleRestrictionEnabled, 'u'))).toBeTruthy();
  });

  it('renders operator categories and toggles/deletes them from the categories tab', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');
    fireEvent.click(screen.getByRole('tab', { name: en.categoriesTab }));
    expect(await screen.findByText('Productivity', { selector: 'strong' })).toBeTruthy();
    expect(service.listCategories).toHaveBeenCalled();

    // Per-row disable flips this category through the update status field.
    fireEvent.click(screen.getByRole('button', { name: en.disableCategory }));
    await waitFor(() => expect(service.updateCategory).toHaveBeenCalledWith({ categoryId: 'category-1', status: 'inactive' }));
    expect(await screen.findByText(en.updatedCategorySuccess)).toBeTruthy();

    // Delete asks for confirmation, then soft-deletes through the same field.
    await waitFor(() => expect((screen.getByRole('button', { name: en.deleteCategory }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: en.deleteCategory }));
    const dialog = await screen.findByRole('dialog', { name: new RegExp(en.deleteCategoryTitle, 'u') });
    fireEvent.click(within(dialog).getByRole('button', { name: en.deleteCategory }));
    await waitFor(() => expect(service.updateCategory).toHaveBeenCalledWith({ categoryId: 'category-1', status: 'deleted' }));
    expect(await screen.findByText(en.deletedCategorySuccess)).toBeTruthy();
  });

  it('opens the public-market application dialog from the list tab and imports a row', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('button', { name: en.publicMarketImportButton }));
    const dialog = await screen.findByRole('dialog', { name: en.publicListingTitle });
    expect(service.listPublicMarketApplications).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 10 }));
    expect(await within(dialog).findByText('Notes App')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: en.publicMarketImport }));
    await waitFor(() => expect(service.importPublicMarketApplication).toHaveBeenCalledWith('listing-1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('renders honest public-market conflict and organization-login-required errors', async () => {
    const conflict = new EnterpriseAdminApplicationsServiceError('CONFLICT', 'exists', new Error('conflict'));
    const service = createService({
      importPublicMarketApplication: vi.fn(async () => { throw conflict; }),
    });
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');
    fireEvent.click(screen.getByRole('button', { name: en.publicMarketImportButton }));
    const dialog = await screen.findByRole('dialog', { name: en.publicListingTitle });
    await within(dialog).findByText('Notes App');
    fireEvent.click(within(dialog).getByRole('button', { name: en.publicMarketImport }));
    expect(await within(dialog).findByText(en.publicListingAlreadyInOrganization)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: en.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    cleanup();
    const requiresOrg = createService({
      importPublicMarketApplication: vi.fn(async () => {
        throw new EnterpriseAdminApplicationsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'org required', new Error('40304'));
      }),
    });
    render(<AdminApplicationsPage service={requiresOrg} locale="en-US" />);
    await screen.findByText('Notes App');
    fireEvent.click(screen.getByRole('button', { name: en.publicMarketImportButton }));
    const secondDialog = await screen.findByRole('dialog', { name: en.publicListingTitle });
    await within(secondDialog).findByText('Notes App');
    fireEvent.click(within(secondDialog).getByRole('button', { name: en.publicMarketImport }));
    expect(await within(secondDialog).findByText(en.publicImportRequiresOrganization)).toBeTruthy();
  });

  it('offers public-market import entries on featured and categories tabs', async () => {
    const service = createService();
    render(<AdminApplicationsPage service={service} locale="en-US" />);
    await screen.findByText('Notes App');

    fireEvent.click(screen.getByRole('tab', { name: en.featuredTab }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: en.featuredTab });
    const featuredButtons = await within(featuredPanel).findAllByRole('button', { name: en.publicMarketImportButton });
    expect(featuredButtons.length).toBe(2);
    const [importSlotButton, importCollectionButton] = featuredButtons;
    if (importSlotButton === undefined || importCollectionButton === undefined) throw new Error('missing public-market import buttons');
    fireEvent.click(importSlotButton);
    const slotDialog = await screen.findByRole('dialog', { name: en.publicFeaturedTitle });
    expect(await within(slotDialog).findByText('public-home-hero')).toBeTruthy();
    fireEvent.click(within(slotDialog).getByRole('button', { name: en.publicMarketImport }));
    await waitFor(() => expect(service.importPublicMarketFeaturedSlot).toHaveBeenCalledWith('public-home-hero'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(importCollectionButton);
    const collectionDialog = await screen.findByRole('dialog', { name: en.publicCollectionTitle });
    expect(await within(collectionDialog).findByText('Public Editors picks')).toBeTruthy();
    fireEvent.click(within(collectionDialog).getByRole('button', { name: en.publicMarketImport }));
    await waitFor(() => expect(service.importPublicMarketCollection).toHaveBeenCalledWith('public-editors-picks'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('tab', { name: en.categoriesTab }));
    const categoriesPanel = await screen.findByRole('tabpanel', { name: en.categoriesTab });
    await within(categoriesPanel).findByText('Productivity');
    fireEvent.click(within(categoriesPanel).getByRole('button', { name: en.publicMarketImportButton }));
    const categoryDialog = await screen.findByRole('dialog', { name: en.publicCategoryTitle });
    expect(await within(categoryDialog).findByText('Public Productivity')).toBeTruthy();
    fireEvent.click(within(categoryDialog).getByRole('button', { name: en.publicMarketImport }));
    await waitFor(() => expect(service.importPublicMarketCategory).toHaveBeenCalledWith('public-productivity'));
  });
});
