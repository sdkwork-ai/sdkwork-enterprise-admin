import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminPluginsService,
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
  const pluginsAdmin = {
    async listPlugins(params, options) {
      call('pluginsAdmin.listPlugins', params, options);
      return handlers.listPlugins
        ? handlers.listPlugins(params, options)
        : createPage([createPluginRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
    },
    async createPlugin(body, options) {
      call('pluginsAdmin.createPlugin', body, options);
      return handlers.createPlugin
        ? handlers.createPlugin(body, options)
        : createPluginRecord({ pluginKey: body.pluginKey, name: body.name, implementationType: body.implementationType, visibility: body.visibility ?? 'tenant' });
    },
    async updatePlugin(pluginKey, body, options) {
      call('pluginsAdmin.updatePlugin', pluginKey, body, options);
      return handlers.updatePlugin
        ? handlers.updatePlugin(pluginKey, body, options)
        : createPluginRecord({ pluginKey, name: body.name ?? 'Workflow assistant' });
    },
    async deletePlugin(pluginKey, options) {
      call('pluginsAdmin.deletePlugin', pluginKey, options);
      return handlers.deletePlugin ? handlers.deletePlugin(pluginKey, options) : undefined;
    },
    async listCategories(params, options) {
      call('pluginsAdmin.listCategories', params, options);
      return handlers.listCategories
        ? handlers.listCategories(params, options)
        : createPage([createCategoryRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
    },
    async createCategory(body, options) {
      call('pluginsAdmin.createCategory', body, options);
      return handlers.createCategory
        ? handlers.createCategory(body, options)
        : createCategoryRecord({ categoryCode: body.categoryCode, name: body.name });
    },
    async updateCategory(categoryCode, body, options) {
      call('pluginsAdmin.updateCategory', categoryCode, body, options);
      return handlers.updateCategory
        ? handlers.updateCategory(categoryCode, body, options)
        : createCategoryRecord({ categoryCode, name: body.name ?? 'Productivity' });
    },
    async deleteCategory(categoryCode, options) {
      call('pluginsAdmin.deleteCategory', categoryCode, options);
      return handlers.deleteCategory ? handlers.deleteCategory(categoryCode, options) : undefined;
    },
    async moveCategory(categoryCode, body, options) {
      call('pluginsAdmin.moveCategory', categoryCode, body, options);
      return handlers.moveCategory ? handlers.moveCategory(categoryCode, body, options) : { code: 0 };
    },
    async setPluginsStatus(body, options) {
      call('pluginsAdmin.setPluginsStatus', body, options);
      return handlers.setPluginsStatus
        ? handlers.setPluginsStatus(body, options)
        : { updated_count: 4, source_status: body.lifecycleStatus === 'active' ? 'disabled' : 'active', target_status: body.lifecycleStatus };
    },
    async setCategoriesStatus(body, options) {
      call('pluginsAdmin.setCategoriesStatus', body, options);
      return handlers.setCategoriesStatus
        ? handlers.setCategoriesStatus(body, options)
        : { updated_count: 2, source_status: body.lifecycleStatus === 'active' ? 'disabled' : 'active', target_status: body.lifecycleStatus };
    },
    async getVisibilityPolicy(options) {
      call('pluginsAdmin.getVisibilityPolicy', options);
      return handlers.getVisibilityPolicy
        ? handlers.getVisibilityPolicy(options)
        : { roleRestrictionEnabled: false, version: '7', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' };
    },
    async updateVisibilityPolicy(body, options) {
      call('pluginsAdmin.updateVisibilityPolicy', body, options);
      return handlers.updateVisibilityPolicy
        ? handlers.updateVisibilityPolicy(body, options)
        : { roleRestrictionEnabled: body.roleRestrictionEnabled, version: '8', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' };
    },
  };
  const featuredShelves = {
    async list(params, options) {
      call('featuredShelves.list', params, options);
      return handlers.listFeaturedShelves
        ? handlers.listFeaturedShelves(params, options)
        : { items: [createShelfRecord()], pageInfo: { page: 1, pageSize: 200, totalItems: '1' } };
    },
    async upsert(scope, shelfCode, body, options) {
      call('featuredShelves.upsert', scope, shelfCode, body, options);
      return handlers.upsertFeaturedShelf
        ? handlers.upsertFeaturedShelf(scope, shelfCode, body, options)
        : { item: createShelfRecord({ shelfCode, title: body.title, kind: body.kind }) };
    },
    async delete(scope, shelfCode, options) {
      call('featuredShelves.delete', scope, shelfCode, options);
      return handlers.deleteFeaturedShelf ? handlers.deleteFeaturedShelf(scope, shelfCode, options) : undefined;
    },
  };
  return { apis: { pluginsAdmin, featuredShelves }, calls };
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

test('category list dispatches through pluginsAdmin read-only (no enterprise category administration)', async () => {
  const { apis, calls } = createPluginsApis({});
  const service = createEnterpriseAdminPluginsService(apis);

  const categories = await service.listCategories();
  assert.equal(categories[0].categoryCode, 'productivity');
  assert.equal(categories[0].parentId, '0');
  assert.deepEqual(calls[0], ['pluginsAdmin.listCategories', { page: 1, pageSize: 200 }, undefined]);
  assert.equal(typeof service.createCategory, 'undefined');
  assert.equal(typeof service.updateCategory, 'undefined');
  assert.equal(typeof service.deleteCategory, 'undefined');
  assert.equal(typeof service.moveCategory, 'undefined');
  assert.equal(typeof service.setCategoriesStatus, 'undefined');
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
