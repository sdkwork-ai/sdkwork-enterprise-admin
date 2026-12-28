import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminPluginsService,
  EnterpriseAdminPluginsServiceError,
  EnterpriseAdminPluginsValidationError,
  parseEnterprisePlugin,
  parseEnterprisePluginCategory,
} from '../src/services/enterpriseAdminPluginsService.ts';

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function createPluginRecord(overrides = {}) {
  return {
    id: 'plugin-1',
    uuid: 'uuid-plugin-1',
    organizationId: '0',
    ownerUserId: 'user-1',
    pluginKey: 'workflow-assistant',
    name: 'Workflow assistant',
    description: 'Automates workflows.',
    categoryId: '3',
    categoryCode: 'productivity',
    versionLabel: '1.0.0',
    provider: 'sdkwork',
    implementationType: 'sdkwork-native',
    visibility: 'organization',
    manifest: {},
    installStatus: 'available',
    tags: ['workflow'],
    allowedRoleCodes: ['org_admin'],
    status: 'active',
    version: '4',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    nameLocales: {},
    descriptionLocales: {},
    iconUrl: null,
    usageCount: '12',
    repositoryUrl: 'https://github.com/sdkwork/workflow-assistant',
    starsCount: '8500',
    downloadsCount: '3751218',
    featured: true,
    featuredOrder: 2,
    featuredTitleLocales: {},
    featuredDescriptionLocales: {},
    featuredImageUrl: null,
    catalogProvider: 'sdkwork',
    catalogUrl: null,
    ...overrides,
  };
}

function createCategoryRecord(overrides = {}) {
  return {
    id: '3',
    uuid: 'uuid-category-3',
    categoryCode: 'productivity',
    name: 'Productivity',
    description: 'Productivity plugins.',
    nameLocales: {},
    descriptionLocales: {},
    parentId: '0',
    sortOrder: 5,
    iconRef: null,
    tags: ['work'],
    attributes: {},
    lifecycleStatus: 'active',
    version: '2',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

function createShelfRecord(overrides = {}) {
  return {
    id: 'shelf-1',
    uuid: 'uuid-shelf-1',
    shelfCode: 'featured-main',
    scope: 'plugin',
    kind: 'collection',
    title: 'Featured main',
    description: 'Main shelf.',
    titleLocales: {},
    descriptionLocales: {},
    artworkUrl: null,
    sortOrder: 1,
    items: [{
      itemKey: 'workflow-assistant',
      sortOrder: 0,
      installWithCollection: true,
      displayName: null,
      displayDescription: null,
    }],
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createPluginsApis(handlers = {}) {
  const calls = [];
  const call = (operation, ...args) => calls.push([operation, ...args]);
  const grouped = {
    plugins: {
      async list(params, options) {
        call('pluginsAdmin.listPlugins', params, options);
        return handlers.listPlugins
          ? handlers.listPlugins(params, options)
          : createPage([createPluginRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async create(body, options) {
        call('pluginsAdmin.createPlugin', body, options);
        return handlers.createPlugin
          ? handlers.createPlugin(body, options)
          : createPluginRecord({ pluginKey: body.pluginKey, name: body.name, implementationType: body.implementationType, visibility: body.visibility ?? 'tenant', ...(body.source !== undefined ? { source: body.source } : {}) });
      },
      async update(pluginKey, body, options) {
        call('pluginsAdmin.updatePlugin', pluginKey, body, options);
        return handlers.updatePlugin
          ? handlers.updatePlugin(pluginKey, body, options)
          : createPluginRecord({ pluginKey, name: body.name ?? 'Workflow assistant' });
      },
      async delete(pluginKey, options) {
        call('pluginsAdmin.deletePlugin', pluginKey, options);
        return handlers.deletePlugin ? handlers.deletePlugin(pluginKey, options) : undefined;
      },
      async bulkStatus(body, options) {
        call('pluginsAdmin.setPluginsStatus', body, options);
        return handlers.setPluginsStatus
          ? handlers.setPluginsStatus(body, options)
          : { updated_count: 4, source_status: body.lifecycleStatus === 'active' ? 'disabled' : 'active', target_status: body.lifecycleStatus };
      },
      summary: {
        async retrieve(params, options) {
          call('pluginsAdmin.summarizePlugins', params, options);
          return handlers.summarizePlugins
            ? handlers.summarizePlugins(params, options)
            : { total: '57', active: '31', draft: '4', featured: '9' };
        },
      },
    },
    pluginCategories: {
      async list(params, options) {
        call('pluginsAdmin.listCategories', params, options);
        return handlers.listCategories
          ? handlers.listCategories(params, options)
          : createPage([createCategoryRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async create(body, options) {
        call('pluginsAdmin.createCategory', body, options);
        return handlers.createCategory
          ? handlers.createCategory(body, options)
          : createCategoryRecord({ categoryCode: body.categoryCode, name: body.name });
      },
      async update(categoryCode, body, options) {
        call('pluginsAdmin.updateCategory', categoryCode, body, options);
        return handlers.updateCategory
          ? handlers.updateCategory(categoryCode, body, options)
          : createCategoryRecord({ categoryCode, name: body.name ?? 'Productivity' });
      },
      async delete(categoryCode, options) {
        call('pluginsAdmin.deleteCategory', categoryCode, options);
        return handlers.deleteCategory ? handlers.deleteCategory(categoryCode, options) : undefined;
      },
      async moveCategory(categoryCode, body, options) {
        call('pluginsAdmin.moveCategory', categoryCode, body, options);
        return handlers.moveCategory ? handlers.moveCategory(categoryCode, body, options) : { code: 0 };
      },
      async bulkStatus(body, options) {
        call('pluginsAdmin.setCategoriesStatus', body, options);
        return handlers.setCategoriesStatus
          ? handlers.setCategoriesStatus(body, options)
          : { updated_count: 2, source_status: body.lifecycleStatus === 'active' ? 'disabled' : 'active', target_status: body.lifecycleStatus };
      },
      templates: {
        async retrieve(options) {
          call('pluginsAdmin.categoryTemplates.retrieve', options);
          return handlers.retrieveCategoryTemplates
            ? handlers.retrieveCategoryTemplates(options)
            : {
                catalogVersion: '2026.12.1',
                updatedAt: '2026-12-25T00:00:00Z',
                industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
                templates: [{
                  templateCode: 'plugins-general',
                  industryCode: 'general',
                  industryName: '通用企业',
                  industryNameEn: 'General Enterprise',
                  name: '通用企业插件分类模板',
                  nameEn: 'General Enterprise Plugin Taxonomy',
                  description: 'Plugins taxonomy.',
                  descriptionEn: 'Plugins taxonomy.',
                  version: '1.0.0',
                  sortOrder: 10,
                  quickStart: false,
                  nodeCount: 1,
                  maxDepth: 1,
                  nodes: [{ code: 'plugin-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
                }],
              };
        },
        async apply(templateCode, body, options) {
          call('pluginsAdmin.categoryTemplates.apply', templateCode, body, options);
          return handlers.applyCategoryTemplate
            ? handlers.applyCategoryTemplate(templateCode, body, options)
            : {
                templateCode,
                templateVersion: '1.0.0',
                industryCode: 'general',
                createdCount: 1,
                reusedCount: 0,
                totalCount: 1,
                items: [],
              };
        },
      },
      public: {
        async list(params, options) {
          call('pluginsAdmin.listPublicCategories', params, options);
          return handlers.listPublicCategories
            ? handlers.listPublicCategories(params, options)
            : createPage([createCategoryRecord({ categoryCode: 'public-category' })], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async import(categoryCode, options) {
          call('pluginsAdmin.importPublicCategory', categoryCode, options);
          return handlers.importPublicCategory
            ? handlers.importPublicCategory(categoryCode, options)
            : createCategoryRecord({ categoryCode, name: 'Imported category' });
        },
      },
    },
    dataTemplates: {
      async retrieve(options) {
        call('pluginsAdmin.dataTemplates.retrieve', options);
        return handlers.retrieveDataTemplates
          ? handlers.retrieveDataTemplates(options)
          : {
              catalogVersion: '2026.12.1',
              updatedAt: '2026-12-25T00:00:00Z',
              industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
              templates: [{
                templateCode: 'plugins-general',
                industryCode: 'general',
                industryName: '通用企业',
                industryNameEn: 'General Enterprise',
                name: '通用企业插件数据模板',
                nameEn: 'General Enterprise Plugin Data',
                description: 'Plugins data.',
                descriptionEn: 'Plugins data.',
                version: '1.0.0',
                sortOrder: 10,
                quickStart: false,
                requiredCategoryCodes: ['plugin-general-office'],
                itemCount: 1,
                items: [{
                  itemCode: 'plugin-general-office-starter',
                  categoryCode: 'plugin-general-office',
                  name: '办公插件',
                  nameEn: 'Office plugin',
                  description: 'Office plugin.',
                  descriptionEn: 'Office plugin.',
                  tags: [],
                  sortOrder: 10,
                }],
              }],
            };
      },
      async apply(templateCode, body, options) {
        call('pluginsAdmin.dataTemplates.apply', templateCode, body, options);
        return handlers.applyDataTemplate
          ? handlers.applyDataTemplate(templateCode, body, options)
          : {
              templateCode,
              templateVersion: '1.0.0',
              industryCode: 'general',
              createdCount: 1,
              reusedCount: 0,
              totalCount: 1,
            };
      },
    },
    featuredShelves: {
      async list(params, options) {
        call('featuredShelves.list', params, options);
        return handlers.listFeaturedShelves
          ? handlers.listFeaturedShelves(params, options)
          : { items: [createShelfRecord()], pageInfo: { page: 1, pageSize: 200, totalItems: '1' } };
      },
      async update(scope, shelfCode, body, options) {
        call('featuredShelves.upsert', scope, shelfCode, body, options);
        return handlers.upsertFeaturedShelf
          ? handlers.upsertFeaturedShelf(scope, shelfCode, body, options)
          : { item: createShelfRecord({ shelfCode, title: body.title, kind: body.kind }) };
      },
      async delete(scope, shelfCode, options) {
        call('featuredShelves.delete', scope, shelfCode, options);
        return handlers.deleteFeaturedShelf ? handlers.deleteFeaturedShelf(scope, shelfCode, options) : undefined;
      },
      public: {
        async list(params, options) {
          call('featuredShelves.listPublic', params, options);
          return handlers.listPublicFeaturedShelves
            ? handlers.listPublicFeaturedShelves(params, options)
            : { items: [createShelfRecord({ shelfCode: 'public-shelf' })], pageInfo: { page: params.page, pageSize: params.pageSize, totalItems: '1' } };
        },
        async import(shelfCode, options) {
          call('featuredShelves.importPublic', shelfCode, options);
          return handlers.importPublicFeaturedShelf
            ? handlers.importPublicFeaturedShelf(shelfCode, options)
            : { item: createShelfRecord({ shelfCode, title: 'Imported shelf' }) };
        },
      },
    },
    visibilityPolicy: {
      async retrieve(options) {
        call('pluginsAdmin.getVisibilityPolicy', options);
        return handlers.getVisibilityPolicy
          ? handlers.getVisibilityPolicy(options)
          : { roleRestrictionEnabled: false, version: '7', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' };
      },
      async update(body, options) {
        call('pluginsAdmin.updateVisibilityPolicy', body, options);
        return handlers.updateVisibilityPolicy
          ? handlers.updateVisibilityPolicy(body, options)
          : { roleRestrictionEnabled: body.roleRestrictionEnabled, version: '8', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' };
      },
    },
    marketplace: {
      public: {
        async list(params, options) {
          call('pluginsAdmin.listPublicPlugins', params, options);
          return handlers.listPublicPlugins
            ? handlers.listPublicPlugins(params, options)
            : createPage([createPluginRecord({ pluginKey: 'public-plugin' })], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async import(pluginKey, options) {
          call('pluginsAdmin.importPublicPlugin', pluginKey, options);
          return handlers.importPublicPlugin
            ? handlers.importPublicPlugin(pluginKey, options)
            : createPluginRecord({ id: 'plugin-imported', pluginKey, name: 'Imported plugin' });
        },
        async publish(pluginKey, options) {
          call('pluginsAdmin.publishPublicPlugin', pluginKey, options);
          return handlers.publishPublicPlugin
            ? handlers.publishPublicPlugin(pluginKey, options)
            : { sourceId: 'plugin-1', sourceKey: pluginKey, publicId: 'plugin-public-1' };
        },
        async unpublish(pluginKey, options) {
          call('pluginsAdmin.unpublishPublicPlugin', pluginKey, options);
          return handlers.unpublishPublicPlugin ? handlers.unpublishPublicPlugin(pluginKey, options) : undefined;
        },
        publications: {
          async list(options) {
            call('pluginsAdmin.listPublicPluginPublications', options);
            return handlers.listPublicPluginPublications
              ? handlers.listPublicPluginPublications(options)
              : {
                items: [{ sourceId: 'plugin-1', sourceKey: 'workflow-assistant', publicId: 'plugin-public-1' }],
                pageInfo: { page: 1, pageSize: 20, totalItems: '1' },
              };
          },
        },
      },
    },
  };
  const pluginsAdmin = {
    listPlugins: grouped.plugins.list,
    createPlugin: grouped.plugins.create,
    updatePlugin: grouped.plugins.update,
    deletePlugin: grouped.plugins.delete,
    summarizePlugins: grouped.plugins.summary.retrieve,
    setPluginsStatus: grouped.plugins.bulkStatus,
    listCategories: grouped.pluginCategories.list,
    createCategory: grouped.pluginCategories.create,
    updateCategory: grouped.pluginCategories.update,
    deleteCategory: grouped.pluginCategories.delete,
    moveCategory: grouped.pluginCategories.moveCategory,
    setCategoriesStatus: grouped.pluginCategories.bulkStatus,
    categoryTemplates: grouped.pluginCategories.templates,
    listPublicCategories: grouped.pluginCategories.public.list,
    importPublicCategory: grouped.pluginCategories.public.import,
    dataTemplates: grouped.dataTemplates,
    featuredShelves: {
      list: grouped.featuredShelves.list,
      upsert: grouped.featuredShelves.update,
      delete: grouped.featuredShelves.delete,
      listPublic: grouped.featuredShelves.public.list,
      importPublic: grouped.featuredShelves.public.import,
    },
    getVisibilityPolicy: grouped.visibilityPolicy.retrieve,
    updateVisibilityPolicy: grouped.visibilityPolicy.update,
    listPublicPlugins: grouped.marketplace.public.list,
    importPublicPlugin: grouped.marketplace.public.import,
    publishPublicPlugin: grouped.marketplace.public.publish,
    unpublishPublicPlugin: grouped.marketplace.public.unpublish,
    listPublicPluginPublications: grouped.marketplace.public.publications.list,
  };
  return { apis: { pluginsAdmin }, calls };
}
test('listPlugins maps keyword, category, abort signal, and server pagination', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);
  const controller = new AbortController();

  const result = await service.listPlugins({ page: 2, pageSize: 8, keyword: '  workflow  ', categoryCode: 'productivity', signal: controller.signal });

  assert.deepEqual(calls[0], [
    'pluginsAdmin.listPlugins',
    { page: 2, pageSize: 8, q: 'workflow', categoryCode: 'productivity' },
    { signal: controller.signal },
  ]);
  assert.equal(result.items[0].pluginKey, 'workflow-assistant');
  assert.equal(result.items[0].name, 'Workflow assistant');
  assert.equal(result.items[0].status, 'active');
  assert.equal(result.items[0].featured, true);
  assert.equal(result.total, 1);
});

test('public-market plugin list and import dispatch through the generated namespace', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const page = await service.listPublicMarketPlugins({ page: 1, pageSize: 10, keyword: '  workflow  ', categoryCode: 'productivity' });
  assert.deepEqual(calls[0], [
    'pluginsAdmin.listPublicPlugins',
    { page: 1, pageSize: 10, q: 'workflow', categoryCode: 'productivity' },
    undefined,
  ]);
  assert.equal(page.total, 1);
  assert.equal(page.items[0].sourceScope, 'tenant');

  const imported = await service.importPublicMarketPlugin('public-plugin');
  assert.deepEqual(calls[1], ['pluginsAdmin.importPublicPlugin', 'public-plugin', undefined]);
  assert.equal(imported.pluginKey, 'public-plugin');
  await assert.rejects(() => service.importPublicMarketPlugin('Bad Key'), EnterpriseAdminPluginsValidationError);
});

test('public-market publication dispatch, validation, and conflict/tenant error mapping', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  await service.publishPluginToPublicMarket(' workflow-assistant ');
  assert.deepEqual(calls[0], ['pluginsAdmin.publishPublicPlugin', 'workflow-assistant', undefined]);
  await service.unpublishPluginFromPublicMarket('workflow-assistant');
  assert.deepEqual(calls[1], ['pluginsAdmin.unpublishPublicPlugin', 'workflow-assistant', undefined]);

  const controller = new AbortController();
  const keys = await service.listPublishedPublicMarketPluginKeys(controller.signal);
  assert.deepEqual(keys, ['workflow-assistant']);
  assert.deepEqual(calls[2], ['pluginsAdmin.listPublicPluginPublications', { signal: controller.signal }]);

  await assert.rejects(
    () => service.publishPluginToPublicMarket('Bad Key'),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.unpublishPluginFromPublicMarket(''),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  const dispatchCount = calls.length;

  const conflictApi = createPluginsApis({
    publishPublicPlugin: async () => {
      throw Object.assign(new Error('Conflict'), { code: 'CONFLICT', httpStatus: 409 });
    },
  });
  const conflictService = createEnterpriseAdminPluginsService(conflictApi.apis);
  await assert.rejects(
    () => conflictService.publishPluginToPublicMarket('workflow-assistant'),
    (error) => error instanceof EnterpriseAdminPluginsServiceError && error.code === 'CONFLICT',
  );

  const tenantApi = createPluginsApis({
    unpublishPublicPlugin: async () => {
      throw Object.assign(new Error('Organization required'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
  });
  const tenantService = createEnterpriseAdminPluginsService(tenantApi.apis);
  await assert.rejects(
    () => tenantService.unpublishPluginFromPublicMarket('workflow-assistant'),
    (error) => error instanceof EnterpriseAdminPluginsServiceError && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );

  const malformedApi = createPluginsApis({
    listPublicPluginPublications: async () => ({ items: [{ sourceKey: 'Bad Key' }], pageInfo: {} }),
  });
  const malformedService = createEnterpriseAdminPluginsService(malformedApi.apis);
  await assert.rejects(
    () => malformedService.listPublishedPublicMarketPluginKeys(),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  assert.equal(calls.length, dispatchCount);
});

test('public-market plugin category and featured shelf import dispatch through the generated namespace', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const categories = await service.listPublicMarketCategories({ page: 1, pageSize: 10, keyword: ' productivity ' });
  assert.deepEqual(calls[0], [
    'pluginsAdmin.listPublicCategories',
    { page: 1, pageSize: 10, q: 'productivity' },
    undefined,
  ]);
  assert.equal(categories.items[0].sourceScope, 'tenant');
  const category = await service.importPublicMarketCategory('public-category');
  assert.deepEqual(calls[1], ['pluginsAdmin.importPublicCategory', 'public-category', undefined]);
  assert.equal(category.categoryCode, 'public-category');

  const shelves = await service.listPublicMarketFeaturedShelves({ page: 1, pageSize: 10, keyword: ' shelf ' });
  assert.deepEqual(calls[2], [
    'featuredShelves.listPublic',
    { scope: 'plugin', page: 1, pageSize: 10, q: 'shelf' },
    undefined,
  ]);
  assert.equal(shelves.items[0].sourceScope, 'tenant');
  const shelf = await service.importPublicMarketFeaturedShelf('public-shelf');
  assert.deepEqual(calls[3], ['featuredShelves.importPublic', 'public-shelf', undefined]);
  assert.equal(shelf.shelfCode, 'public-shelf');
});

test('retrievePluginSummary maps every aggregate count and forwards the list filters', async () => {
  const { apis, calls } = createPluginsApis({
    summarizePlugins: async () => ({ total: '57', active: '31', draft: '4', featured: '9' }),
  });
  const service = createEnterpriseAdminPluginsService(apis);
  const controller = new AbortController();

  const summary = await service.retrievePluginSummary({
    keyword: '  workflow  ',
    categoryCode: 'productivity',
    signal: controller.signal,
  });

  assert.deepEqual(summary, { total: 57, active: 31, draft: 4, featured: 9 });
  assert.deepEqual(calls[0], [
    'pluginsAdmin.summarizePlugins',
    { q: 'workflow', categoryCode: 'productivity' },
    { signal: controller.signal },
  ]);

  await service.retrievePluginSummary({ keyword: '   ' });
  assert.deepEqual(calls[1], ['pluginsAdmin.summarizePlugins', {}, undefined]);
});

test('listPlugins accepts catalog rows with an empty versionLabel instead of failing the page', async () => {
  // The dsh-market catalog seed inserts version_label = '' for registry rows
  // that publish no version (6368 of 13464 seeded entries), and the backend
  // returns that empty string verbatim. The parser must project it as an
  // empty display label, not reject the whole list as a validation error.
  const { apis } = createPluginsApis({
    listPlugins: () => createPage(
      [createPluginRecord({ versionLabel: '' }), createPluginRecord({ id: 'plugin-2', pluginKey: 'no-version-plugin', versionLabel: undefined })],
      { page: 1, pageSize: 20, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminPluginsService(apis);

  const result = await service.listPlugins({ page: 1, pageSize: 20 });

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].versionLabel, '');
  assert.equal(result.items[1].versionLabel, '');
  assert.equal(parseEnterprisePlugin(createPluginRecord({ versionLabel: '' })).versionLabel, '');
  // The preview card's registry facts come from the served record verbatim.
  const parsed = parseEnterprisePlugin(createPluginRecord());
  assert.equal(parsed.repositoryUrl, 'https://github.com/sdkwork/workflow-assistant');
  assert.equal(parsed.starsCount, '8500');
  assert.equal(parsed.downloadsCount, '3751218');
  const bare = parseEnterprisePlugin(createPluginRecord({ repositoryUrl: null, starsCount: undefined, downloadsCount: undefined }));
  assert.equal(bare.repositoryUrl, null);
  assert.equal(bare.starsCount, '0');
  assert.equal(bare.downloadsCount, '0');
});

test('createPlugin sends the command and rejects malformed keys before dispatch', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const created = await service.createPlugin({
    pluginKey: 'new-plugin',
    name: 'New plugin',
    implementationType: 'sdkwork-native',
    tags: [' alpha ', 'ALPHA'],
    allowedRoleCodes: ['org_admin'],
  });
  assert.equal(created.pluginKey, 'new-plugin');
  assert.deepEqual(calls[0][1].tags, ['alpha']);
  assert.equal(calls[0][1].implementationType, 'sdkwork-native');

  await assert.rejects(
    () => service.createPlugin({ pluginKey: 'Has Upper', name: 'Bad', implementationType: 'custom' }),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  assert.equal(calls.filter((call) => call[0] === 'pluginsAdmin.createPlugin').length, 1);
});

test('createPlugin sends an upload artifact source through the generated namespace', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);
  const checksum = 'e'.repeat(64);

  const created = await service.createPlugin({
    pluginKey: 'uploaded-plugin',
    name: 'Uploaded plugin',
    implementationType: 'custom',
    source: { kind: 'upload', storageKey: `${checksum}.zip`, checksumSha256: checksum, sizeBytes: '4096' },
  });

  assert.deepEqual(created.source, {
    kind: 'upload',
    storageKey: `${checksum}.zip`,
    checksumSha256: checksum,
    sizeBytes: '4096',
  });
  assert.deepEqual(calls[0][1].source, {
    kind: 'upload',
    storageKey: `${checksum}.zip`,
    checksumSha256: checksum,
    sizeBytes: '4096',
  });

  await assert.rejects(
    () => service.createPlugin({
      pluginKey: 'phantom-plugin',
      name: 'Phantom',
      implementationType: 'custom',
      source: { kind: 'upload', storageKey: `${'f'.repeat(64)}.zip`, checksumSha256: checksum, sizeBytes: '4096' },
    }),
    /storageKey must be the checksumSha256/,
  );
});

test('updatePlugin sends only the provided fields and rejects an empty command', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const updated = await service.updatePlugin('workflow-assistant', { name: 'Renamed', lifecycleStatus: 'disabled' });
  assert.equal(updated.name, 'Renamed');
  assert.deepEqual(calls[0], ['pluginsAdmin.updatePlugin', 'workflow-assistant', { name: 'Renamed', lifecycleStatus: 'disabled' }, undefined]);

  await assert.rejects(
    () => service.updatePlugin('workflow-assistant', {}),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.updatePlugin('workflow-assistant', { lifecycleStatus: 'deleted' }),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
});

test('deletePlugin dispatches the validated plugin key', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  await service.deletePlugin(' workflow-assistant ');
  assert.deepEqual(calls, [['pluginsAdmin.deletePlugin', 'workflow-assistant', undefined]]);
});

test('category list dispatches through pluginsAdmin and projects localized names', async () => {
  const { apis, calls } = createPluginsApis({
    listCategories: (params) => createPage(
      [createCategoryRecord({ nameLocales: { 'en-US': 'Productivity EN' }, descriptionLocales: { 'en-US': 'Productivity plugins.' } })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminPluginsService(apis);

  const categories = await service.listCategories();
  assert.equal(categories[0].categoryCode, 'productivity');
  assert.equal(categories[0].parentId, '0');
  assert.deepEqual(categories[0].nameLocales, { 'en-US': 'Productivity EN' });
  assert.deepEqual(categories[0].descriptionLocales, { 'en-US': 'Productivity plugins.' });
  assert.deepEqual(calls[0], ['pluginsAdmin.listCategories', { page: 1, pageSize: 200 }, undefined]);
});

test('category template catalog and apply dispatch through the generated templates namespace', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);
  const controller = new AbortController();

  const catalog = await service.listCategoryTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'plugins-general');
  assert.deepEqual(calls[0], ['pluginsAdmin.categoryTemplates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyCategoryTemplate('plugins-general', 'en-US');
  assert.deepEqual(applied, {
    templateCode: 'plugins-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['pluginsAdmin.categoryTemplates.apply', 'plugins-general', { locale: 'en-US' }, undefined]);

  await assert.rejects(
    () => service.applyCategoryTemplate('invalid code', 'en-US'),
    EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.applyCategoryTemplate('plugins-general', 'fr-FR'),
    EnterpriseAdminPluginsValidationError,
  );
});

test('data template catalog and apply dispatch through pluginsAdmin.dataTemplates', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);
  const controller = new AbortController();

  const catalog = await service.listDataTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'plugins-general');
  assert.equal(catalog.templates[0].requiredCategoryCodes[0], 'plugin-general-office');
  assert.deepEqual(calls[0], ['pluginsAdmin.dataTemplates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyDataTemplate('plugins-general', 'en-US');
  assert.deepEqual(applied, {
    templateCode: 'plugins-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['pluginsAdmin.dataTemplates.apply', 'plugins-general', { locale: 'en-US' }, undefined]);

  await assert.rejects(
    () => service.applyDataTemplate('invalid code', 'en-US'),
    EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.applyDataTemplate('plugins-general', 'fr-FR'),
    EnterpriseAdminPluginsValidationError,
  );
});

test('category create, update, and delete dispatch through pluginsAdmin with validation', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const created = await service.createCategory({
    categoryCode: 'automation',
    name: 'Automation',
    nameLocales: { 'en-US': 'Automation', 'zh-CN': '  ' },
    tags: [' ops ', 'OPS'],
    sortOrder: 7,
    lifecycleStatus: 'active',
  });
  assert.equal(created.categoryCode, 'automation');
  assert.deepEqual(calls[0], [
    'pluginsAdmin.createCategory',
    { categoryCode: 'automation', name: 'Automation', nameLocales: { 'en-US': 'Automation' }, sortOrder: 7, tags: ['ops'], lifecycleStatus: 'active' },
    undefined,
  ]);

  const updated = await service.updateCategory('productivity', { name: 'Renamed', parentId: '0', iconRef: '' });
  assert.equal(updated.categoryCode, 'productivity');
  assert.deepEqual(calls[1], [
    'pluginsAdmin.updateCategory',
    'productivity',
    { name: 'Renamed', parentId: '0', iconRef: null },
    undefined,
  ]);

  await service.deleteCategory('productivity');
  assert.deepEqual(calls[2], ['pluginsAdmin.deleteCategory', 'productivity', undefined]);

  await assert.rejects(
    () => service.createCategory({ categoryCode: 'Has Space', name: 'Bad' }),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.updateCategory('productivity', {}),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  await assert.rejects(
    () => service.updateCategory('productivity', { sortOrder: -1 }),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  assert.equal(calls.filter((call) => call[0] === 'pluginsAdmin.createCategory').length, 1);
  assert.equal(calls.filter((call) => call[0] === 'pluginsAdmin.updateCategory').length, 1);
});

test('category move and tenant-wide bulk flip dispatch through pluginsAdmin', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  await service.moveCategory('productivity', 'up');
  assert.deepEqual(calls[0], ['pluginsAdmin.moveCategory', 'productivity', { direction: 'up' }, undefined]);

  await assert.rejects(
    () => service.moveCategory('productivity', 'sideways'),
    (error) => error instanceof EnterpriseAdminPluginsValidationError,
  );
  assert.equal(calls.filter((call) => call[0] === 'pluginsAdmin.moveCategory').length, 1);

  const flipped = await service.setCategoriesStatus('disabled');
  assert.deepEqual(flipped, { updatedCount: 2, sourceStatus: 'active', targetStatus: 'disabled' });
  assert.deepEqual(calls[1], ['pluginsAdmin.setCategoriesStatus', { lifecycleStatus: 'disabled' }, undefined]);
});

test('parsers reject malformed records with typed validation errors', () => {
  assert.throws(() => parseEnterprisePlugin({ id: 'plugin-1' }), EnterpriseAdminPluginsValidationError);
  assert.throws(() => parseEnterprisePluginCategory({ id: '3' }), EnterpriseAdminPluginsValidationError);
  assert.throws(() => parseEnterprisePlugin(createPluginRecord({ visibility: 'everyone' })), EnterpriseAdminPluginsValidationError);
});

test('featured shelves list, upsert, and delete dispatch through the plugin scope', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const listed = await service.listFeaturedShelves();
  assert.equal(listed[0].shelfCode, 'featured-main');
  assert.equal(listed[0].items[0].itemKey, 'workflow-assistant');
  assert.deepEqual(calls[0], ['featuredShelves.list', { scope: 'plugin' }, undefined]);

  const upserted = await service.upsertFeaturedShelf({
    shelfCode: 'featured-main',
    kind: 'collection',
    title: 'Featured main v2',
    members: [{ itemKey: 'workflow-assistant', installWithCollection: true }],
  });
  assert.equal(upserted.title, 'Featured main v2');
  assert.equal(calls[1][0], 'featuredShelves.upsert');
  assert.equal(calls[1][1], 'plugin');
  assert.equal(calls[1][2], 'featured-main');
  assert.equal(calls[1][3].scope, 'plugin');
  assert.deepEqual(calls[1][3].members, [{ itemKey: 'workflow-assistant', installWithCollection: true }]);

  await service.deleteFeaturedShelf('featured-main');
  assert.deepEqual(calls[2], ['featuredShelves.delete', 'plugin', 'featured-main', undefined]);
});

test('plugin shelf edit can personalize its code and remove the old code', async () => {
  const { apis, calls } = createPluginsApis({
    listFeaturedShelves: () => ({ items: [createShelfRecord({ shelfCode: 'featured-main' })], pageInfo: { page: 1, pageSize: 200, totalItems: '1' } }),
  });
  const service = createEnterpriseAdminPluginsService(apis);

  const updated = await service.upsertFeaturedShelf({
    shelfCode: 'featured-team-picks',
    previousShelfCode: 'featured-main',
    kind: 'collection',
    title: 'Team picks',
    members: [{ itemKey: 'workflow-assistant' }],
  });

  assert.equal(updated.shelfCode, 'featured-team-picks');
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list', 'featuredShelves.upsert', 'featuredShelves.delete']);
  assert.equal(calls[1][2], 'featured-team-picks');
  assert.equal(calls[1][3].shelfCode, 'featured-team-picks');
  assert.deepEqual(calls[2], ['featuredShelves.delete', 'plugin', 'featured-main', undefined]);
});

test('plugin shelf edit refuses a personalized code already used by another shelf', async () => {
  const { apis, calls } = createPluginsApis({
    listFeaturedShelves: () => ({
      items: [
        createShelfRecord({ shelfCode: 'featured-main' }),
        createShelfRecord({ shelfCode: 'featured-team-picks' }),
      ],
      pageInfo: { page: 1, pageSize: 200, totalItems: '2' },
    }),
  });
  const service = createEnterpriseAdminPluginsService(apis);

  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      kind: 'collection',
      title: 'Team picks',
      members: [{ itemKey: 'workflow-assistant' }],
    }),
    EnterpriseAdminPluginsValidationError,
  );
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list']);
});

test('visibility policy update reads the current version before dispatch', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const result = await service.updateVisibilityPolicy(true);

  assert.deepEqual(calls.map((call) => call[0]), ['pluginsAdmin.getVisibilityPolicy', 'pluginsAdmin.updateVisibilityPolicy']);
  assert.deepEqual(calls[1][1], { roleRestrictionEnabled: true, expectedVersion: '7' });
  assert.equal(result.version, '8');
});

test('tenant-wide plugin bulk flip dispatches through pluginsAdmin', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const plugins = await service.setPluginsStatus('active');
  assert.deepEqual(plugins, { updatedCount: 4, sourceStatus: 'disabled', targetStatus: 'active' });
  assert.deepEqual(calls[0], ['pluginsAdmin.setPluginsStatus', { lifecycleStatus: 'active' }, undefined]);
});

test('an organization-bound 40304 maps to ORGANIZATION_LOGIN_REQUIRED before generic forbidden', async () => {
  const organizationRequired = Object.assign(new Error('Organization access denied'), {
    code: 'FORBIDDEN',
    httpStatus: 403,
    problem: { status: 403, code: 40304 },
  });
  const permissionDenied = Object.assign(new Error('Forbidden'), {
    code: 'FORBIDDEN',
    httpStatus: 403,
  });
  const { apis } = createPluginsApis({
    listPlugins: async () => { throw organizationRequired; },
    getVisibilityPolicy: async () => { throw permissionDenied; },
  });
  const service = createEnterpriseAdminPluginsService(apis);

  await assert.rejects(
    () => service.listPlugins({ page: 1, pageSize: 20 }),
    (error) => error instanceof EnterpriseAdminPluginsServiceError
      && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
  await assert.rejects(
    () => service.retrieveVisibilityPolicy(),
    (error) => error instanceof EnterpriseAdminPluginsServiceError
      && error.code === 'PERMISSION_DENIED',
  );
});

test('production source consumes only the generated plugins backend SDK entrypoint', () => {
  const files = readdirSync(SOURCE_ROOT, { recursive: true })
    .filter((entry) => entry.endsWith('.ts') || entry.endsWith('.tsx'))
    .map((entry) => path.join(SOURCE_ROOT, entry));
  const serviceFile = files.find((file) => file.endsWith('enterpriseAdminPluginsService.ts'));
  assert.ok(serviceFile, 'the package must ship the plugin service');
  const forbidden = [
    { pattern: /\bfetch\s*\(/u, reason: 'raw HTTP fetch' },
    { pattern: /\bXMLHttpRequest\b/u, reason: 'XMLHttpRequest' },
    { pattern: /\baxios\b/u, reason: 'axios' },
    { pattern: /\blocalStorage\b/u, reason: 'localStorage business persistence' },
    { pattern: /\bsessionStorage\b/u, reason: 'sessionStorage business persistence' },
    { pattern: /\bindexedDB\b/u, reason: 'IndexedDB business persistence' },
    { pattern: /['"]Authorization['"]/u, reason: 'manual authorization header' },
    { pattern: /\borganizationId\b/u, reason: 'client-supplied organization selector' },
    { pattern: /\btenantId\b/u, reason: 'client-supplied tenant selector' },
    { pattern: /generated\//u, reason: 'generated transport import path' },
    { pattern: /@sdkwork\/enterprise-admin-pc-shell/u, reason: 'shell package dependency' },
    { pattern: /\/src\/composition\//u, reason: 'composition root dependency' },
    { pattern: /:\s*any\b/u, reason: 'explicit any type' },
    { pattern: /\bas\s+any\b/u, reason: 'any type assertion' },
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const { pattern, reason } of forbidden) {
      assert.doesNotMatch(source, pattern, `${path.relative(SOURCE_ROOT, file)}: ${reason}`);
    }
  }
  const serviceSource = readFileSync(serviceFile, 'utf8');
  assert.match(serviceSource, /from '@sdkwork\/plugins-backend-sdk'/u);
  assert.doesNotMatch(serviceSource, /from '@sdkwork\/plugins-backend-sdk\/generated/u);
});
