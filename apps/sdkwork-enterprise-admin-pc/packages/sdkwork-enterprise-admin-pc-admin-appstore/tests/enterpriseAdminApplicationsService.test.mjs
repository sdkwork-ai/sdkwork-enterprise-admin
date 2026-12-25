import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminApplicationsService,
  EnterpriseAdminApplicationsServiceError,
  EnterpriseAdminApplicationsValidationError,
  parseApplicationCategory,
  parseApplicationCollection,
  parseApplicationFeaturedSlot,
  parseApplicationMetricSnapshot,
  parseApplicationOperatorDashboard,
  parseApplicationVisibilityPolicy,
  parsePublishedApplication,
} from '../src/index.ts';
import { applicationsZhCn } from '../src/i18n/zh-CN/enterprise/applications/page.ts';
import { applicationsEnUs } from '../src/i18n/en-US/enterprise/applications/page.ts';

const pageInfo = { mode: 'cursor', pageSize: 20, totalItems: 2, hasMore: true, nextCursor: 'cursor-2' };

const applicationRecord = {
  id: 'listing-1',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  publisherId: 'publisher-1',
  listingNo: 'LST-2026-001',
  appId: 'app-1',
  appKey: 'notes-app',
  listingSlug: 'notes-app',
  listingType: 'App',
  pricingModel: 'Free',
  listingStatus: 'Active',
  storefrontVisibility: 'Featured',
  reviewStatus: 'Approved',
  primaryCategoryId: 'category-1',
  defaultLocale: 'zh-CN',
  ageRatingCode: '12+',
  contentRatingJson: {},
  officialWebsiteUrl: 'https://example.com/notes',
  supportUrl: null,
  privacyPolicyUrl: null,
  commentsThreadId: null,
  commerceProductId: null,
  currentReleaseId: 'release-1',
  featuredScore: 42,
  downloadCount: 12345,
  averageRating: '4.8',
  ratingCount: 321,
  version: 3,
  submittedAt: '2026-11-01T08:00:00Z',
  publishedAt: '2026-11-05T08:00:00Z',
  delistedAt: null,
  deletedAt: null,
  createdAt: '2026-10-28T08:00:00Z',
  updatedAt: '2026-11-20T08:00:00Z',
  platforms: ['web', 'windows'],
  accessUrl: 'https://example.com/notes/open',
  remixable: true,
  displayName: 'Notes App',
  iconMediaResourceId: 'media-icon-1',
  categories: [
    { categoryId: 'category-1', categoryCode: 'productivity', displayName: 'Productivity', isPrimary: true },
    { categoryId: 'category-2', categoryCode: 'utilities', displayName: 'Utilities', isPrimary: false },
  ],
  allowedRoleCodes: ['org_admin', 'org_auditor'],
};

const categoryRecord = {
  category: {
    id: 'category-1',
    tenantId: 'tenant-1',
    categoryCode: 'productivity',
    parentCategoryId: null,
    categoryLevel: 1,
    status: 'Active',
    sortOrder: 10,
    iconMediaResourceId: null,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-11-01T08:00:00Z',
  },
  localizations: [
    { id: 'loc-1', tenantId: 'tenant-1', categoryId: 'category-1', locale: 'zh-CN', displayName: '效率工具', description: '办公效率', createdAt: '2026-10-01T08:00:00Z', updatedAt: '2026-10-01T08:00:00Z' },
    { id: 'loc-2', tenantId: 'tenant-1', categoryId: 'category-1', locale: 'en-US', displayName: 'Productivity', description: null, createdAt: '2026-10-01T08:00:00Z', updatedAt: '2026-10-01T08:00:00Z' },
  ],
};

const collectionRecord = {
  collection: {
    id: 'collection-1',
    tenantId: 'tenant-1',
    collectionCode: 'staff-picks',
    collectionType: 'Editorial',
    status: 'Published',
    audienceScope: 'Public',
    sortOrder: 5,
    coverMediaResourceId: null,
    startsAt: null,
    endsAt: null,
    createdAt: '2026-10-02T08:00:00Z',
    updatedAt: '2026-11-02T08:00:00Z',
  },
  localizations: [
    { id: 'loc-3', tenantId: 'tenant-1', collectionId: 'collection-1', locale: 'en-US', displayName: 'Staff picks', description: null, createdAt: '2026-10-02T08:00:00Z', updatedAt: '2026-10-02T08:00:00Z' },
  ],
  items: [
    { id: 'item-1', tenantId: 'tenant-1', collectionId: 'collection-1', listingId: 'listing-1', sortOrder: 0, highlight: {}, startsAt: null, endsAt: null, createdAt: '2026-10-02T08:00:00Z' },
  ],
};

const releaseRecord = {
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

function createFakeApis() {
  const calls = [];
  const record = (name, result) => async (...args) => {
    calls.push({ name, args });
    if (result instanceof Error) throw result;
    return typeof result === 'function' ? result(...args) : result;
  };
  const apis = {
    listings: {
      list: record('listings.list', { items: [applicationRecord], pageInfo }),
      retrieve: record('listings.retrieve', { item: applicationRecord }),
      visibility: { update: record('listings.visibility.update', {}) },
      status: { update: record('listings.status.update', {}) },
      roleGrants: {
        update: record('listings.roleGrants.update', (listingId, body) => ({
          item: {
            ...applicationRecord,
            id: listingId,
            version: body.expectedVersion + 1,
            allowedRoleCodes: body.allowedRoleCodes,
          },
        })),
      },
      summary: {
        retrieve: record('listings.summary.retrieve', { total: '88', published: '31', inReview: '4', featured: '9' }),
      },
      public: {
        list: record('listings.public.list', { items: [applicationRecord], pageInfo }),
        import: record('listings.public.import', { item: applicationRecord }),
      },
    },
    catalogAdmin: {
      categories: {
        list: record('catalog.categories.list', { items: [categoryRecord], pageInfo }),
        public: {
          list: record('catalog.categories.public.list', { items: [categoryRecord], pageInfo }),
        },
      },
      collections: {
        list: record('catalog.collections.list', { items: [collectionRecord], pageInfo }),
        public: {
          list: record('catalog.collections.public.list', { items: [collectionRecord], pageInfo }),
        },
      },
      featured: {
        list: record('catalog.featured.list', {
          items: [{
            id: 'slot-1', tenantId: 'tenant-1', slotCode: 'home-hero', listingId: 'listing-1',
            status: 'Active', audienceScope: 'Public', platformScope: 'ALL', regionScope: [],
            startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T00:00:00Z',
            createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z',
          }],
          pageInfo: { mode: 'cursor', pageSize: 20, totalItems: 1, hasMore: false, nextCursor: null },
        }),
        public: {
          list: record('catalog.featured.public.list', {
            items: [{
              id: 'slot-1', tenantId: 'tenant-1', slotCode: 'home-hero', listingId: 'listing-1',
              status: 'Active', audienceScope: 'Public', platformScope: 'ALL', regionScope: [],
              startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T00:00:00Z',
              createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z',
            }],
            pageInfo: { mode: 'cursor', pageSize: 20, totalItems: 1, hasMore: false, nextCursor: null },
          }),
        },
      },
    },
    categories: {
      create: record('catalog.categories.create', {}),
      update: record('catalog.categories.update', {}),
      public: { import: record('catalog.categories.public.import', {}) },
    },
    collections: {
      create: record('collections.create', {}),
      update: record('collections.update', {}),
      items: { update: record('collections.items.update', {}) },
      public: { import: record('collections.public.import', {}) },
    },
    featured: {
      update: record('featured.update', {}),
      public: { import: record('featured.public.import', {}) },
    },
    visibilityPolicy: {
      retrieve: record('catalog.visibilityPolicy.retrieve', {
        roleRestrictionEnabled: false,
        version: '7',
        updatedAt: '',
        updatedBy: '0',
      }),
      update: record('catalog.visibilityPolicy.update', (body) => ({
        roleRestrictionEnabled: body.roleRestrictionEnabled,
        version: '8',
        updatedAt: '2026-12-14T08:00:00Z',
        updatedBy: 'admin-1',
      })),
    },
    metrics: {
      retrieve: record('metrics.retrieve', {
        items: [{
          id: 'metric-1', tenantId: 'tenant-1', listingId: 'listing-1', snapshotDate: '2026-11-20',
          impressionCount: 100, detailViewCount: 40, installCount: 12, uninstallCount: 1,
          updateCount: 3, conversionRate: '0.12', createdAt: '2026-11-21T08:00:00Z',
        }],
        pageInfo: { mode: 'cursor', pageSize: 100, totalItems: 1, hasMore: false, nextCursor: null },
      }),
    },
    operatorDashboard: {
      retrieve: record('analytics.dashboard.retrieve', {
        item: { listingCount: 88, publisherCount: 12, pendingReviewCount: 4 },
      }),
    },
    clientReleases: {
      list: record('releases.list', { items: [releaseRecord], pageInfo }),
      artifacts: { list: record('releases.artifacts.list', { items: [], pageInfo }) },
    },
    downloadGrants: { create: record('downloadGrants.create', {}) },
  };
  return { apis, calls };
}

test('parsePublishedApplication normalizes Rust variant enums and keeps the display projection', () => {
  const app = parsePublishedApplication(applicationRecord);
  assert.equal(app.id, 'listing-1');
  assert.equal(app.displayName, 'Notes App');
  assert.equal(app.listingStatus, 'active');
  assert.equal(app.storefrontVisibility, 'featured');
  assert.equal(app.reviewStatus, 'approved');
  assert.equal(app.listingType, 'app');
  assert.equal(app.pricingModel, 'free');
  assert.equal(app.downloadCount, '12345');
  assert.equal(app.version, 3);
  assert.deepEqual(app.allowedRoleCodes, ['org_admin', 'org_auditor']);
  const legacy = parsePublishedApplication({ ...applicationRecord, version: undefined, allowedRoleCodes: undefined });
  assert.equal(legacy.version, 0);
  assert.deepEqual(legacy.allowedRoleCodes, []);
  // i64 wire values stay decimal strings even past Number.MAX_SAFE_INTEGER.
  assert.equal(
    parsePublishedApplication({ ...applicationRecord, downloadCount: '9007199254740993' }).downloadCount,
    '9007199254740993',
  );
  assert.equal(app.remixable, true);
  assert.deepEqual(app.platforms, ['web', 'windows']);
  assert.equal(app.categories.length, 2);
  assert.equal(app.categories[0].isPrimary, true);
  assert.equal(app.iconMediaResourceId, 'media-icon-1');
});

test('listApplications forwards server filters and cursor unchanged', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const page = await service.listApplications({ q: 'notes', status: 'active', reviewStatus: 'approved', cursor: 'cursor-1', pageSize: 50 });
  assert.equal(page.items.length, 1);
  assert.equal(page.pageInfo.nextCursor, 'cursor-2');
  assert.deepEqual(calls[0].args[0], {
    pageSize: 50,
    q: 'notes',
    statusFilter: 'active',
    reviewStatusFilter: 'approved',
    cursor: 'cursor-1',
  });
});

test('retrieveApplicationSummary maps aggregate counts and forwards the list filters', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const controller = new AbortController();

  const summary = await service.retrieveApplicationSummary({
    q: '  notes  ',
    status: 'published',
    reviewStatus: 'inreview',
    signal: controller.signal,
  });
  assert.deepEqual(summary, { total: 88, published: 31, inReview: 4, featured: 9 });
  assert.deepEqual(calls[0].args, [
    { q: 'notes', statusFilter: 'active', reviewStatusFilter: 'in_review' },
    { signal: controller.signal },
  ]);

  await service.retrieveApplicationSummary({ status: 'all', reviewStatus: 'all', q: '   ' });
  assert.deepEqual(calls[1].args, [{}, undefined]);
});

test('retrieveApplication accepts item and single-page envelopes', async () => {
  const { apis } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const viaItem = await service.retrieveApplication('listing-1');
  assert.equal(viaItem.displayName, 'Notes App');
  apis.listings.retrieve = async () => ({ items: [applicationRecord], pageInfo });
  const viaPage = await service.retrieveApplication('listing-1');
  assert.equal(viaPage.id, 'listing-1');
});

test('visibility update sends the lowercase backend token and trimmed reason', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  await service.updateApplicationVisibility({ listingId: ' listing-1 ', visibility: 'hidden', reason: '  seasonal hide ' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'listings.visibility.update');
  assert.equal(calls[0].args[0], 'listing-1');
  assert.deepEqual(calls[0].args[1], { storefrontVisibility: 'hidden', reason: 'seasonal hide' });
  await assert.rejects(
    () => service.updateApplicationVisibility({ listingId: 'listing-1', visibility: 'bogus' }),
    EnterpriseAdminApplicationsValidationError,
  );
  assert.equal(calls.length, 1, 'an invalid visibility must not dispatch');
});

test('status update requires a reason to suspend/delist and sends an idempotency key', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  await assert.rejects(
    () => service.updateApplicationStatus({ listingId: 'listing-1', status: 'suspended' }),
    /reason is required/u,
  );
  assert.equal(calls.length, 0);
  await service.updateApplicationStatus({ listingId: 'listing-1', status: 'delisted', reasonDetail: ' policy violation ' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args[1], { listingStatus: 'delisted', reasonDetail: 'policy violation' });
  assert.equal(typeof calls[0].args[2].idempotencyKey, 'string');
  assert.ok(calls[0].args[2].idempotencyKey.length > 0);
  await service.updateApplicationStatus({ listingId: 'listing-1', status: 'active' });
  assert.deepEqual(calls[1].args[1], { listingStatus: 'active' });
});

test('role grant updates normalize codes, send the read listing version, and parse the returned listing', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const updated = await service.updateApplicationRoleGrants(
    ' listing-1 ',
    [' org_admin ', 'ORG_ADMIN', 'org_auditor'],
    3,
  );
  const call = calls.find((entry) => entry.name === 'listings.roleGrants.update');
  assert.equal(call.args[0], 'listing-1');
  assert.deepEqual(call.args[1], { allowedRoleCodes: ['org_admin', 'org_auditor'], expectedVersion: 3 });
  assert.equal(updated.version, 4);
  assert.deepEqual(updated.allowedRoleCodes, ['org_admin', 'org_auditor']);

  const cleared = await service.updateApplicationRoleGrants('listing-1', [], 4);
  assert.deepEqual(calls.at(-1).args[1], { allowedRoleCodes: [], expectedVersion: 4 });
  assert.deepEqual(cleared.allowedRoleCodes, []);
  assert.equal(cleared.version, 5);

  const before = calls.length;
  await assert.rejects(
    () => service.updateApplicationRoleGrants('listing-1', ['Bad Code'], 5),
    EnterpriseAdminApplicationsValidationError,
  );
  await assert.rejects(
    () => service.updateApplicationRoleGrants('listing-1', ['org_admin'], -1),
    EnterpriseAdminApplicationsValidationError,
  );
  await assert.rejects(
    () => service.updateApplicationRoleGrants(' ', ['org_admin'], 5),
    EnterpriseAdminApplicationsValidationError,
  );
  assert.equal(calls.length, before, 'invalid role grants must not dispatch');
});

test('visibility policy reads and writes with the string expected version', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const current = await service.getVisibilityPolicy();
  assert.deepEqual(current, {
    roleRestrictionEnabled: false,
    version: '7',
    updatedAt: '',
    updatedBy: '0',
  });
  const next = await service.updateVisibilityPolicy(true, ' 7 ');
  assert.deepEqual(next, {
    roleRestrictionEnabled: true,
    version: '8',
    updatedAt: '2026-12-14T08:00:00Z',
    updatedBy: 'admin-1',
  });
  assert.deepEqual(calls.map((call) => call.name), [
    'catalog.visibilityPolicy.retrieve',
    'catalog.visibilityPolicy.update',
  ]);
  assert.deepEqual(calls[1].args[0], { roleRestrictionEnabled: true, expectedVersion: '7' });
  assert.deepEqual(parseApplicationVisibilityPolicy({
    roleRestrictionEnabled: false, version: '1', updatedAt: '', updatedBy: '',
  }), {
    roleRestrictionEnabled: false, version: '1', updatedAt: '', updatedBy: '',
  });

  const before = calls.length;
  await assert.rejects(
    () => service.updateVisibilityPolicy(true, '  '),
    EnterpriseAdminApplicationsValidationError,
  );
  await assert.rejects(
    () => service.updateVisibilityPolicy('yes', '7'),
    EnterpriseAdminApplicationsValidationError,
  );
  assert.equal(calls.length, before, 'invalid visibility policy updates must not dispatch');
});

test('role grant and visibility policy conflicts map to the typed CONFLICT error', async () => {
  const { apis } = createFakeApis();
  apis.listings.roleGrants.update = async () => { throw { code: 'CONFLICT', httpStatus: 409 }; };
  apis.visibilityPolicy.update = async () => { throw { httpStatus: 409 }; };
  const service = createEnterpriseAdminApplicationsService(apis);
  await assert.rejects(
    () => service.updateApplicationRoleGrants('listing-1', ['org_admin'], 1),
    (error) => error instanceof EnterpriseAdminApplicationsServiceError && error.code === 'CONFLICT',
  );
  await assert.rejects(
    () => service.updateVisibilityPolicy(true, '1'),
    (error) => error instanceof EnterpriseAdminApplicationsServiceError && error.code === 'CONFLICT',
  );
});

test('category wrapper parses with localizations; create requires a display name', async () => {
  const parsed = parseApplicationCategory(categoryRecord);
  assert.equal(parsed.id, 'category-1');
  assert.equal(parsed.status, 'active');
  assert.equal(parsed.localizations.length, 2);
  assert.equal(parsed.localizations[0].displayName, '效率工具');

  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const page = await service.listCategories({ rootOnly: true, pageSize: 100 });
  assert.equal(page.items[0].categoryCode, 'productivity');
  assert.deepEqual(calls[0].args[0], { pageSize: 100, rootOnly: true });

  await assert.rejects(
    () => service.createCategory({ localizations: [{ locale: 'zh-CN', displayName: '  ' }] }),
    EnterpriseAdminApplicationsValidationError,
  );
  await service.createCategory({
    parentCategoryId: ' category-9 ',
    sortOrder: 3,
    localizations: [{ locale: 'zh-CN', displayName: ' 新分类 ', description: ' 描述 ' }],
  });
  const createCall = calls.find((call) => call.name === 'catalog.categories.create');
  assert.equal(createCall.args[0].categoryCode, undefined);
  assert.equal(createCall.args[0].parentCategoryId, 'category-9');
  assert.deepEqual(createCall.args[0].localizations, [{ locale: 'zh-CN', displayName: '新分类', description: '描述' }]);

  await service.updateCategory({ categoryId: 'category-1', status: 'inactive' });
  const updateCall = calls.find((call) => call.name === 'catalog.categories.update');
  assert.equal(updateCall.args[0], 'category-1');
  assert.deepEqual(updateCall.args[1], { status: 'inactive' });
});

test('featured slots parse and upsert validates the window before dispatch', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const slots = await service.listFeaturedSlots();
  assert.equal(slots[0].slotCode, 'home-hero');
  assert.equal(slots[0].status, 'active');
  assert.equal(parseApplicationFeaturedSlot({ slotCode: 'x', listingId: 'listing-9' }).listingId, 'listing-9');

  await assert.rejects(
    () => service.upsertFeaturedSlot({
      slotCode: 'home-hero', listingId: 'listing-1',
      startsAt: '2026-12-31T00:00:00Z', endsAt: '2026-12-01T00:00:00Z',
    }),
    EnterpriseAdminApplicationsValidationError,
  );
  assert.equal(calls.some((call) => call.name === 'featured.update'), false);
  await service.upsertFeaturedSlot({
    slotCode: 'home-hero', listingId: 'listing-1',
    startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T00:00:00Z', slotStatus: 'ACTIVE',
  });
  const call = calls.find((entry) => entry.name === 'featured.update');
  assert.equal(call.args[0], 'home-hero');
  assert.equal(call.args[1].slotStatus, 'active');
});

test('collections parse wrappers and item updates reject empty or duplicate members', async () => {
  const parsed = parseApplicationCollection(collectionRecord);
  assert.equal(parsed.id, 'collection-1');
  assert.equal(parsed.collectionType, 'editorial');
  assert.equal(parsed.status, 'published');
  assert.equal(parsed.audienceScope, 'public');
  assert.deepEqual(parsed.items, [{ listingId: 'listing-1', sortOrder: 0 }]);

  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  await assert.rejects(
    () => service.updateCollectionItems({ collectionId: 'collection-1', items: [] }),
    EnterpriseAdminApplicationsValidationError,
  );
  await assert.rejects(
    () => service.updateCollectionItems({
      collectionId: 'collection-1',
      items: [{ listingId: 'listing-1' }, { listingId: 'listing-1' }],
    }),
    /twice/u,
  );
  assert.equal(calls.some((call) => call.name === 'collections.items.update'), false);
  await service.updateCollectionItems({
    collectionId: 'collection-1',
    items: [{ listingId: 'listing-1', sortOrder: 0 }, { listingId: ' listing-2 ', sortOrder: 10 }],
  });
  const call = calls.find((entry) => entry.name === 'collections.items.update');
  assert.deepEqual(call.args[1], { items: [{ listingId: 'listing-1', sortOrder: 0 }, { listingId: 'listing-2', sortOrder: 10 }] });

  await service.createCollection({ collectionCode: 'new-picks', collectionType: 'editorial', audienceScope: 'public' });
  const createCall = calls.find((entry) => entry.name === 'collections.create');
  assert.deepEqual(createCall.args[0], { collectionCode: 'new-picks', collectionType: 'editorial', audienceScope: 'public' });
  await service.updateCollection({ collectionId: 'collection-1', collectionStatus: 'archived', sortOrder: 9 });
  const updateCall = calls.find((entry) => entry.name === 'collections.update');
  assert.deepEqual(updateCall.args[1], { collectionStatus: 'archived', sortOrder: 9 });
});

test('metrics and operator dashboard parse; inverted date ranges are rejected locally', async () => {
  const snapshot = parseApplicationMetricSnapshot({
    listingId: 'listing-1', snapshotDate: '2026-11-20', impressionCount: 100,
    detailViewCount: 40, installCount: 12, uninstallCount: 1, updateCount: 3, conversionRate: '0.12',
  });
  assert.equal(snapshot.installCount, 12);
  assert.equal(snapshot.conversionRate, '0.12');
  assert.deepEqual(
    parseApplicationOperatorDashboard({ dashboard: { listingCount: 1, publisherCount: 2, pendingReviewCount: 3 } }),
    { listingCount: 1, publisherCount: 2, pendingReviewCount: 3 },
  );

  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const metrics = await service.retrieveListingMetrics('listing-1', { dateFrom: '2026-11-01', dateTo: '2026-11-30' });
  assert.equal(metrics[0].impressionCount, 100);
  assert.deepEqual(calls[0].args[1], { dateFrom: '2026-11-01', dateTo: '2026-11-30' });
  const dashboard = await service.retrieveOperatorDashboard();
  assert.deepEqual(dashboard, { listingCount: 88, publisherCount: 12, pendingReviewCount: 4 });
  await assert.rejects(
    () => service.retrieveListingMetrics('listing-1', { dateFrom: '2026-12-01', dateTo: '2026-11-01' }),
    EnterpriseAdminApplicationsValidationError,
  );
});

test('listing releases reuse the storefront release projection with the listing filter', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);
  const page = await service.listListingReleases('listing-1', { pageSize: 50 });
  assert.equal(page.items[0].versionName, '2.4.0');
  assert.equal(page.items[0].releaseStatus, 'published');
  assert.deepEqual(calls[0].args[0], { pageSize: 50, listingId: 'listing-1' });
});

test('public-market list and import operations forward through the generated SDK and map errors', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminApplicationsService(apis);

  const apps = await service.listPublicMarketApplications({ keyword: ' notes ', cursor: 'cursor-1', pageSize: 10 });
  assert.equal(apps.items[0].displayName, 'Notes App');
  assert.deepEqual(calls[0].args[0], { pageSize: 10, q: 'notes', cursor: 'cursor-1' });
  await service.importPublicMarketApplication('listing-1');
  assert.deepEqual(calls[1].args, ['listing-1']);

  const categories = await service.listPublicMarketCategories({ keyword: ' prod ', cursor: 'cursor-2', pageSize: 10 });
  assert.equal(categories.items[0].categoryCode, 'productivity');
  assert.deepEqual(calls[2].args[0], { pageSize: 10, q: 'prod', cursor: 'cursor-2' });
  await service.importPublicMarketCategory('productivity');
  assert.deepEqual(calls[3].args, ['productivity']);

  const collections = await service.listPublicMarketCollections({ keyword: ' staff ', cursor: 'cursor-3', pageSize: 10 });
  assert.equal(collections.items[0].collectionCode, 'staff-picks');
  assert.deepEqual(calls.at(-1).args[0], { pageSize: 10, q: 'staff', cursor: 'cursor-3' });
  await service.importPublicMarketCollection('staff-picks');
  assert.deepEqual(calls.at(-1).args, ['staff-picks']);

  const slots = await service.listPublicMarketFeaturedSlots({ keyword: ' hero ', pageSize: 10 });
  assert.equal(slots.items[0].slotCode, 'home-hero');
  assert.deepEqual(calls.at(-1).args[0], { q: 'hero' });
  await service.importPublicMarketFeaturedSlot('home-hero');
  assert.deepEqual(calls.at(-1).args, ['home-hero']);

  await assert.rejects(() => service.importPublicMarketApplication('  '), EnterpriseAdminApplicationsValidationError);
  await assert.rejects(() => service.importPublicMarketCategory(''), EnterpriseAdminApplicationsValidationError);
  await assert.rejects(() => service.importPublicMarketCollection(' '), EnterpriseAdminApplicationsValidationError);
  await assert.rejects(() => service.importPublicMarketFeaturedSlot(''), EnterpriseAdminApplicationsValidationError);

  apis.listings.public.import = async () => { throw { code: 40304 }; };
  await assert.rejects(
    () => service.importPublicMarketApplication('listing-1'),
    (error) => error instanceof EnterpriseAdminApplicationsServiceError && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
  apis.categories.public.import = async () => { throw { httpStatus: 409 }; };
  await assert.rejects(
    () => service.importPublicMarketCategory('productivity'),
    (error) => error instanceof EnterpriseAdminApplicationsServiceError && error.code === 'CONFLICT',
  );
});

test('applications i18n catalogs keep identical keys and placeholders', () => {
  const zhKeys = Object.keys(applicationsZhCn).sort();
  const enKeys = Object.keys(applicationsEnUs).sort();
  assert.deepEqual(enKeys, zhKeys);
  for (const key of zhKeys) {
    const zhPlaceholders = [...String(applicationsZhCn[key]).matchAll(/\{(\w+)\}/gu)].map((match) => match[1]).sort();
    const enPlaceholders = [...String(applicationsEnUs[key]).matchAll(/\{(\w+)\}/gu)].map((match) => match[1]).sort();
    assert.deepEqual(enPlaceholders, zhPlaceholders, `placeholder drift on ${key}`);
  }
  assert.equal(applicationsZhCn.title, '应用管理');
  assert.equal(applicationsEnUs.title, 'Application management');
});
