import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminSkillsService,
  ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS,
  EnterpriseAdminSkillsServiceError,
  EnterpriseAdminSkillsValidationError,
} from '../src/services/enterpriseAdminSkillsService.ts';

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function createPackageRecord(overrides = {}) {
  return {
    id: 'package-1',
    uuid: 'uuid-1',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    ownerUserId: 'user-1',
    skillKey: 'skill.workflow-assistant',
    packageKey: 'workflow-assistant',
    code: 'workflow-assistant',
    displayName: 'Workflow assistant',
    summary: 'Automates recurring workflows.',
    description: 'Full description.',
    categories: ['automation'],
    tags: ['workflow', ''],
    allowedRoleCodes: ['admin'],
    status: 'active',
    visibility: 'organization',
    featured: true,
    sortWeight: 20,
    version: '7',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

function createMarketplaceSkillRecord(overrides = {}) {
  return {
    id: 'skill-1',
    uuid: 'uuid-skill-1',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    skillKey: 'skill.workflow-assistant',
    packageId: 'package-1',
    name: 'Workflow assistant',
    summary: 'Automates recurring workflows.',
    description: 'Full description.',
    marketStatus: 'published',
    visibility: 'organization',
    reviewStatus: 'approved',
    categories: ['automation'],
    enabled: true,
    featured: true,
    installCount: '1477000',
    tags: ['workflow'],
    allowedRoleCodes: [],
    version: '3',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

function createCategoryRecord(overrides = {}) {
  return {
    id: 'category-1',
    uuid: 'uuid-category-1',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    categoryType: 'skill_market',
    code: 'automation',
    name: 'Automation',
    description: null,
    parentId: null,
    sortWeight: 3,
    iconRef: null,
    tags: [],
    attributes: {},
    permissionCode: 'skills.category.automation',
    visible: true,
    status: 1,
    version: '1',
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    ...overrides,
  };
}

function createArtifactRecord(overrides = {}) {
  return {
    id: 'artifact-1',
    uuid: 'uuid-artifact-1',
    tenantId: 'tenant-1',
    packageId: 'package-1',
    versionLabel: '1.2.0',
    source: { kind: 'git', repositoryUrl: 'https://example.test/skills.git', repositoryPath: 'skills/workflow', gitRef: 'main' },
    invocationKind: 'local-workflow',
    entrypoint: 'main.js',
    inputSchema: {},
    outputSchema: {},
    configSchema: {},
    defaultConfig: {},
    securityProfileId: null,
    status: 'published',
    capabilityKeys: ['workflow.run', ''],
    publishedAt: '2026-11-15T08:00:00.000Z',
    yankedAt: null,
    createdAt: '2026-11-14T08:00:00.000Z',
    ...overrides,
  };
}

function createShelfRecord(overrides = {}) {
  return {
    id: 'shelf-1',
    uuid: 'uuid-shelf-1',
    shelfCode: 'featured-main',
    scope: 'skill',
    kind: 'collection',
    title: 'Featured main',
    description: 'Main shelf.',
    titleLocales: {},
    descriptionLocales: {},
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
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

function createCapabilityRecord(overrides = {}) {
  return {
    id: 'capability-1',
    uuid: 'uuid-capability-1',
    tenantId: 'tenant-1',
    organizationId: 'org-1',
    capabilityKey: 'search.web',
    displayName: 'Web search',
    description: 'Searches the web.',
    riskLevel: 'standard',
    status: 1,
    version: '2',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createSkillsApis(handlers = {}) {
  const calls = [];
  const record = createPackageRecord();
  const call = (operation, ...args) => calls.push([operation, ...args]);

  const apis = {
    marketplace: {
      async list(params, options) {
        call('marketplace.list', params, options);
        return handlers.listMarketplace
          ? handlers.listMarketplace(params, options)
          : createPage([createMarketplaceSkillRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      public: {
        async list(params, options) {
          call('marketplace.public.list', params, options);
          return handlers.listPublicMarketplace
            ? handlers.listPublicMarketplace(params, options)
            : createPage(
              [createMarketplaceSkillRecord({ tenantId: '1001', organizationId: '0' })],
              { page: params.page, pageSize: params.pageSize, totalItems: '1' },
            );
        },
        async import(packageId, options) {
          call('marketplace.public.import', packageId, options);
          return handlers.importPublicMarketplace
            ? handlers.importPublicMarketplace(packageId, options)
            : createPackageRecord({ id: 'package-cloned', packageKey: 'workflow-assistant' });
        },
        async publish(packageId, options) {
          call('marketplace.public.publish', packageId, options);
          return handlers.publishPublicMarketplace
            ? handlers.publishPublicMarketplace(packageId, options)
            : { sourceId: packageId, sourceKey: 'workflow-assistant', publicId: '9002' };
        },
        async unpublish(packageId, options) {
          call('marketplace.public.unpublish', packageId, options);
          return handlers.unpublishPublicMarketplace
            ? handlers.unpublishPublicMarketplace(packageId, options)
            : undefined;
        },
        publications: {
          async list(params, options) {
            call('marketplace.public.publications.list', params, options);
            return handlers.listPublicMarketPublications
              ? handlers.listPublicMarketPublications(params, options)
              : createPage(
                [{ sourceId: '9001', sourceKey: record.packageKey, publicId: '9002' }],
                { page: params.page, pageSize: params.pageSize, totalItems: '1' },
              );
          },
        },
      },
    },
    packages: {
      async list(params, options) {
        call('packages.list', params, options);
        return handlers.list
          ? handlers.list(params, options)
          : createPage([record], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async retrieve(packageId, options) {
        call('packages.retrieve', packageId, options);
        return handlers.retrieve ? handlers.retrieve(packageId, options) : record;
      },
      async create(body, options) {
        call('packages.create', body, options);
        return handlers.create ? handlers.create(body, options) : createPackageRecord({ ...record, ...body, displayName: body.displayName });
      },
      async update(packageId, body, options) {
        call('packages.update', packageId, body, options);
        return handlers.update
          ? handlers.update(packageId, body, options)
          : createPackageRecord({ ...record, ...body, version: '8' });
      },
      async delete(packageId, options) {
        call('packages.delete', packageId, options);
        return handlers.delete ? handlers.delete(packageId, options) : undefined;
      },
      summary: {
        async retrieve(params, options) {
          call('packages.summary.retrieve', params, options);
          return handlers.retrieveSummary
            ? handlers.retrieveSummary(params, options)
            : { total: '57', active: '31', disabled: '4', featured: '9' };
        },
      },
      async bulkStatus(body, options) {
        call('packages.bulkStatus', body, options);
        return handlers.setPackagesStatus
          ? handlers.setPackagesStatus(body, options)
          : { updatedCount: 3, sourceStatus: body.status === 'active' ? 'disabled' : 'active', targetStatus: body.status };
      },
      artifacts: {
        async list(packageId, params, options) {
          call('packages.artifacts.list', packageId, params, options);
          return handlers.listArtifacts
            ? handlers.listArtifacts(packageId, params, options)
            : createPage([createArtifactRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async create(packageId, body, options) {
          call('packages.artifacts.create', packageId, body, options);
          return handlers.createArtifact
            ? handlers.createArtifact(packageId, body, options)
            : createArtifactRecord({ versionLabel: body.versionLabel, invocationKind: body.invocationKind, entrypoint: body.entrypoint, capabilityKeys: body.capabilityKeys ?? [] });
        },
        async update(packageId, artifactId, body, options) {
          call('packages.artifacts.update', packageId, artifactId, body, options);
          return handlers.updateArtifact
            ? handlers.updateArtifact(packageId, artifactId, body, options)
            : createArtifactRecord({
                id: artifactId,
                versionLabel: body.versionLabel ?? '1.2.0',
                invocationKind: body.invocationKind ?? 'local-workflow',
                entrypoint: body.entrypoint ?? 'main.js',
                status: body.status ?? 'published',
                capabilityKeys: body.capabilityKeys ?? [],
              });
        },
      },
      artifactContent: {
        async retrieve(packageId, artifactId, options) {
          call('packages.artifactContent.retrieve', packageId, artifactId, options);
          return handlers.downloadArtifact
            ? handlers.downloadArtifact(packageId, artifactId, options)
            : new Blob(['zip-bytes'], { type: 'application/zip' });
        },
      },
      templates: {
        async retrieve(options) {
          call('packages.templates.retrieve', options);
          return handlers.retrieveDataTemplates
            ? handlers.retrieveDataTemplates(options)
            : {
                catalogVersion: '2026.12.1',
                updatedAt: '2026-12-25T00:00:00Z',
                industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
                templates: [{
                  templateCode: 'skills-general',
                  industryCode: 'general',
                  industryName: '通用企业',
                  industryNameEn: 'General Enterprise',
                  name: '通用企业技能数据模板',
                  nameEn: 'General Enterprise Skill Data',
                  description: 'Skills data.',
                  descriptionEn: 'Skills data.',
                  version: '1.0.0',
                  sortOrder: 10,
                  quickStart: false,
                  requiredCategoryCodes: ['skill-general-office'],
                  itemCount: 1,
                  items: [{
                    itemCode: 'skill-general-office-starter',
                    categoryCode: 'skill-general-office',
                    name: '办公助手',
                    nameEn: 'Office starter',
                    description: 'Office skill.',
                    descriptionEn: 'Office skill.',
                    tags: [],
                    sortOrder: 10,
                  }],
                }],
              };
        },
        async apply(templateCode, body, options) {
          call('packages.templates.apply', templateCode, body, options);
          return handlers.applyDataTemplate
            ? handlers.applyDataTemplate(templateCode, body, options)
            : {
                templateCode,
                templateVersion: '1.0.0',
                industryCode: 'general',
                createdCount: 2,
                reusedCount: 1,
                totalCount: 3,
              };
        },
      },
    },
    categories: {
      async list(params, options) {
        call('categories.list', params, options);
        return handlers.listCategories
          ? handlers.listCategories(params, options)
          : createPage([], { page: params.page, pageSize: params.pageSize, totalItems: '0' });
      },
      async retrieve(categoryId, options) {
        call('categories.retrieve', categoryId, options);
        return handlers.retrieveCategory ? handlers.retrieveCategory(categoryId, options) : createCategoryRecord();
      },
      async create(body, options) {
        call('categories.create', body, options);
        return handlers.createCategory ? handlers.createCategory(body, options) : createCategoryRecord({ code: body.code, name: body.name });
      },
      async update(categoryId, body, options) {
        call('categories.update', categoryId, body, options);
        return handlers.updateCategory
          ? handlers.updateCategory(categoryId, body, options)
          : createCategoryRecord({ name: body.name ?? 'Automation', version: '2' });
      },
      async delete(categoryId, options) {
        call('categories.delete', categoryId, options);
        return handlers.deleteCategory ? handlers.deleteCategory(categoryId, options) : undefined;
      },
      async move(categoryId, body, options) {
        call('categories.move', categoryId, body, options);
        return handlers.moveCategory ? handlers.moveCategory(categoryId, body, options) : { code: 0 };
      },
      async bulkStatus(body, options) {
        call('categories.bulkStatus', body, options);
        return handlers.setCategoriesStatus
          ? handlers.setCategoriesStatus(body, options)
          : { updatedCount: 2, sourceStatus: body.status === 1 ? 'disabled' : 'active', targetStatus: body.status === 1 ? 'active' : 'disabled' };
      },
      public: {
        async list(params, options) {
          call('categories.public.list', params, options);
          return handlers.listPublicCategories
            ? handlers.listPublicCategories(params, options)
            : createPage(
              [createCategoryRecord({ tenantId: '1001', organizationId: '0' })],
              { page: params.page, pageSize: params.pageSize, totalItems: '1' },
            );
        },
        async import(categoryId, options) {
          call('categories.public.import', categoryId, options);
          return handlers.importPublicCategory
            ? handlers.importPublicCategory(categoryId, options)
            : createCategoryRecord({ id: 'category-cloned', code: 'automation-cloned' });
        },
      },
      templates: {
        async retrieve(options) {
          call('categories.templates.retrieve', options);
          return handlers.retrieveCategoryTemplates
            ? handlers.retrieveCategoryTemplates(options)
            : {
                catalogVersion: '2026.12.1',
                updatedAt: '2026-12-25T00:00:00Z',
                industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
                templates: [{
                  templateCode: 'skills-general',
                  industryCode: 'general',
                  industryName: '通用企业',
                  industryNameEn: 'General Enterprise',
                  name: '通用企业技能分类模板',
                  nameEn: 'General Enterprise Skill Taxonomy',
                  description: 'Skills taxonomy.',
                  descriptionEn: 'Skills taxonomy.',
                  version: '1.0.0',
                  sortOrder: 10,
                  quickStart: false,
                  nodeCount: 2,
                  maxDepth: 1,
                  nodes: [
                    { code: 'skill-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] },
                    { code: 'skill-general-engineering', parentCode: null, name: '研发', nameEn: 'Engineering', description: null, descriptionEn: null, sortOrder: 20, iconRef: null, tags: [] },
                  ],
                }],
              };
        },
        async apply(templateCode, body, options) {
          call('categories.templates.apply', templateCode, body, options);
          return handlers.applyCategoryTemplate
            ? handlers.applyCategoryTemplate(templateCode, body, options)
            : {
                templateCode,
                templateVersion: '1.0.0',
                industryCode: 'general',
                createdCount: 2,
                reusedCount: 0,
                totalCount: 2,
                items: [],
              };
        },
      },
    },
    featuredShelves: {
      async list(params, options) {
        call('featuredShelves.list', params, options);
        return handlers.listFeaturedShelves
          ? handlers.listFeaturedShelves(params, options)
          : createPage([createShelfRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async update(scope, shelfCode, body, options) {
        call('featuredShelves.update', scope, shelfCode, body, options);
        return handlers.upsertFeaturedShelf
          ? handlers.upsertFeaturedShelf(scope, shelfCode, body, options)
          : createShelfRecord({ shelfCode, title: body.title, kind: body.kind, items: body.members.map((member) => ({ itemKey: member.itemKey, sortOrder: member.sortOrder ?? 0, installWithCollection: member.installWithCollection ?? true, displayName: null, displayDescription: null })) });
      },
      async delete(scope, shelfCode, options) {
        call('featuredShelves.delete', scope, shelfCode, options);
        return handlers.deleteFeaturedShelf ? handlers.deleteFeaturedShelf(scope, shelfCode, options) : undefined;
      },
      public: {
        async list(params, options) {
          call('featuredShelves.public.list', params, options);
          return handlers.listPublicFeaturedShelves
            ? handlers.listPublicFeaturedShelves(params, options)
            : createPage(
              [createShelfRecord({ organizationId: '0' })],
              { page: params.page, pageSize: params.pageSize, totalItems: '1' },
            );
        },
        async import(shelfCode, options) {
          call('featuredShelves.public.import', shelfCode, options);
          return handlers.importPublicFeaturedShelf
            ? handlers.importPublicFeaturedShelf(shelfCode, options)
            : createShelfRecord({ shelfCode, title: 'Imported shelf' });
        },
      },
    },
    visibilityPolicy: {
      async retrieve(options) {
        call('visibilityPolicy.retrieve', options);
        return handlers.retrieveVisibilityPolicy
          ? handlers.retrieveVisibilityPolicy(options)
          : { roleRestrictionEnabled: false, version: '5', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' };
      },
      async update(body, options) {
        call('visibilityPolicy.update', body, options);
        return handlers.updateVisibilityPolicy
          ? handlers.updateVisibilityPolicy(body, options)
          : { roleRestrictionEnabled: body.roleRestrictionEnabled, version: '6', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' };
      },
    },
    capabilities: {
      async list(params, options) {
        call('capabilities.list', params, options);
        return handlers.listCapabilities
          ? handlers.listCapabilities(params, options)
          : createPage([createCapabilityRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async retrieve(capabilityId, options) {
        call('capabilities.retrieve', capabilityId, options);
        return handlers.retrieveCapability ? handlers.retrieveCapability(capabilityId, options) : createCapabilityRecord();
      },
      async create(body, options) {
        call('capabilities.create', body, options);
        return handlers.createCapability
          ? handlers.createCapability(body, options)
          : createCapabilityRecord({ capabilityKey: body.capabilityKey, displayName: body.displayName });
      },
      async update(capabilityId, body, options) {
        call('capabilities.update', capabilityId, body, options);
        return handlers.updateCapability
          ? handlers.updateCapability(capabilityId, body, options)
          : createCapabilityRecord({ displayName: body.displayName ?? 'Web search', version: '3' });
      },
    },
  };

  return { apis, calls };
}

test('listPackages maps keyword, category, abort signal, and server pagination', async () => {
  const records = [createPackageRecord(), createPackageRecord({ id: 'package-2', code: 'report-summarizer' })];
  const { apis, calls } = createSkillsApis({
    list: async () => createPage(records, { page: 3, pageSize: 2, totalItems: '5', totalPages: 3 }),
  });
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const result = await service.listPackages({
    page: 2,
    pageSize: 2,
    keyword: '  workflow  ',
    categoryCode: 'automation',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], [
    'packages.list',
    { page: 2, pageSize: 2, q: 'workflow', categoryCode: 'automation' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result.items[0], {
    id: 'package-1',
    code: 'workflow-assistant',
    skillKey: 'skill.workflow-assistant',
    packageKey: 'workflow-assistant',
    name: 'Workflow assistant',
    summary: 'Automates recurring workflows.',
    description: 'Full description.',
    categories: ['automation'],
    tags: ['workflow'],
    allowedRoleCodes: ['admin'],
    status: 'active',
    visibility: 'organization',
    featured: true,
    sortWeight: 20,
    version: '7',
    ownerUserId: 'user-1',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  });
  assert.deepEqual(result.items.map((item) => item.id), ['package-1', 'package-2']);
  assert.equal(result.total, 5);
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 2);

  await service.listPackages({ page: 1, pageSize: 8, keyword: '   ' });
  assert.deepEqual(calls[1], ['packages.list', { page: 1, pageSize: 8 }, undefined]);
});

test('retrievePackageSummary maps every aggregate count and forwards the list filters', async () => {
  const { apis, calls } = createSkillsApis({
    retrieveSummary: async () => ({ total: '57', active: '31', disabled: '4', featured: '9' }),
  });
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const summary = await service.retrievePackageSummary({
    keyword: '  workflow  ',
    categoryCode: 'automation',
    signal: controller.signal,
  });

  assert.deepEqual(summary, { total: 57, active: 31, disabled: 4, featured: 9 });
  assert.deepEqual(calls[0], [
    'packages.summary.retrieve',
    { q: 'workflow', categoryCode: 'automation' },
    { signal: controller.signal },
  ]);

  await service.retrievePackageSummary({ keyword: '   ' });
  assert.deepEqual(calls[1], ['packages.summary.retrieve', {}, undefined]);
});

test('retrievePackageSummary rejects counts that are not safe decimal integers', async () => {
  const { apis } = createSkillsApis({
    retrieveSummary: async () => ({ total: '57', active: 'not-a-count', disabled: '4', featured: '9' }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await assert.rejects(
    () => service.retrievePackageSummary({}),
    /summary active count is invalid/u,
  );
});

test('listMarketplaceSkills maps keyword, category, abort signal, and keeps installCount a decimal string', async () => {
  const { apis, calls } = createSkillsApis({
    listMarketplace: async (params) => createPage(
      [createMarketplaceSkillRecord()],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const result = await service.listMarketplaceSkills({
    page: 1,
    pageSize: 48,
    keyword: '  workflow  ',
    categoryCode: 'automation',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], [
    'marketplace.list',
    { page: 1, pageSize: 48, q: 'workflow', categoryCode: 'automation' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result.items[0], {
    id: 'skill-1',
    skillKey: 'skill.workflow-assistant',
    packageId: 'package-1',
    name: 'Workflow assistant',
    summary: 'Automates recurring workflows.',
    description: 'Full description.',
    categories: ['automation'],
    tags: ['workflow'],
    featured: true,
    installCount: '1477000',
    version: '3',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  });
  assert.equal(typeof result.items[0].installCount, 'string');
  assert.equal(result.total, 1);

  await service.listMarketplaceSkills({ page: 1, pageSize: 48 });
  assert.deepEqual(calls[1], ['marketplace.list', { page: 1, pageSize: 48 }, undefined]);
});

test('listPublicMarketSkills maps the shared tiers and keeps scope ids as decimal strings', async () => {
  const { apis, calls } = createSkillsApis({
    listPublicMarketplace: async (params) => createPage(
      [
        createMarketplaceSkillRecord({ id: 'skill-tenant', tenantId: '1001', organizationId: '0' }),
        createMarketplaceSkillRecord({ id: 'skill-platform', tenantId: '0', organizationId: '0' }),
      ],
      { page: params.page, pageSize: params.pageSize, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const result = await service.listPublicMarketSkills({
    page: 1,
    pageSize: 10,
    keyword: '  workflow  ',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], [
    'marketplace.public.list',
    { page: 1, pageSize: 10, q: 'workflow' },
    { signal: controller.signal },
  ]);
  assert.equal(result.total, 2);
  assert.equal(result.items[0].sourceScope, 'tenant');
  assert.equal(result.items[0].tenantId, '1001');
  assert.equal(result.items[0].organizationId, '0');
  assert.equal(result.items[1].sourceScope, 'platform');
  assert.equal(result.items[1].tenantId, '0');
  assert.equal(typeof result.items[1].installCount, 'string');
});

test('listPublicMarketSkills rejects a row outside the shared tiers', async () => {
  const { apis } = createSkillsApis({
    listPublicMarketplace: async (params) => createPage(
      [createMarketplaceSkillRecord({ tenantId: '1001', organizationId: '42' })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await assert.rejects(
    () => service.listPublicMarketSkills({ page: 1, pageSize: 10 }),
    EnterpriseAdminSkillsValidationError,
  );
});

test('importPublicMarketSkill clones through marketplace.public.import and returns the organization package', async () => {
  const { apis, calls } = createSkillsApis();
  const service = createEnterpriseAdminSkillsService(apis);

  const created = await service.importPublicMarketSkill('9001');

  assert.deepEqual(calls[0], ['marketplace.public.import', '9001', undefined]);
  assert.equal(created.id, 'package-cloned');
  assert.equal(created.packageKey, 'workflow-assistant');

  await assert.rejects(
    () => service.importPublicMarketSkill('not-a-decimal-id'),
    EnterpriseAdminSkillsValidationError,
  );
});

test('importPublicMarketSkill maps a TENANT-login 40304 to ORGANIZATION_SCOPE_REQUIRED', async () => {
  const { apis } = createSkillsApis({
    importPublicMarketplace: async () => {
      throw { problem: { code: 40304 } };
    },
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await assert.rejects(
    () => service.importPublicMarketSkill('9001'),
    (reason) => reason instanceof EnterpriseAdminSkillsServiceError
      && reason.code === 'ORGANIZATION_SCOPE_REQUIRED',
  );
});

test('public-market publication dispatch, validation, and conflict/tenant error mapping', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  await service.publishSkillPackageToPublicMarket('  9001  ');
  assert.deepEqual(calls[0], ['marketplace.public.publish', '9001', undefined]);
  await service.unpublishSkillPackageFromPublicMarket('9001');
  assert.deepEqual(calls[1], ['marketplace.public.unpublish', '9001', undefined]);

  const controller = new AbortController();
  const sourceIds = await service.listPublicMarketSkillPublications(controller.signal);
  assert.deepEqual(sourceIds, ['9001']);
  assert.deepEqual(calls[2], [
    'marketplace.public.publications.list',
    { page: 1, pageSize: 200 },
    { signal: controller.signal },
  ]);

  await assert.rejects(
    () => service.publishSkillPackageToPublicMarket('not-a-decimal-id'),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.unpublishSkillPackageFromPublicMarket(''),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  const dispatchCount = calls.length;

  const conflictApi = createSkillsApis({
    publishPublicMarketplace: async () => {
      throw Object.assign(new Error('Conflict'), { code: 'CONFLICT', httpStatus: 409 });
    },
  });
  const conflictService = createEnterpriseAdminSkillsService(conflictApi.apis);
  await assert.rejects(
    () => conflictService.publishSkillPackageToPublicMarket('9001'),
    (error) => error instanceof EnterpriseAdminSkillsServiceError && error.code === 'CONFLICT',
  );

  const tenantApi = createSkillsApis({
    unpublishPublicMarketplace: async () => {
      throw Object.assign(new Error('Organization required'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
    listPublicMarketPublications: async () => {
      throw Object.assign(new Error('Organization required'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
  });
  const tenantService = createEnterpriseAdminSkillsService(tenantApi.apis);
  await assert.rejects(
    () => tenantService.unpublishSkillPackageFromPublicMarket('9001'),
    (error) => error instanceof EnterpriseAdminSkillsServiceError && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
  await assert.rejects(
    () => tenantService.listPublicMarketSkillPublications(),
    (error) => error instanceof EnterpriseAdminSkillsServiceError && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );

  const malformedApi = createSkillsApis({
    listPublicMarketPublications: async () => ({
      items: [{ sourceId: 'Not a package id', sourceKey: 'workflow-assistant', publicId: '9002' }],
      pageInfo: { totalItems: '1' },
    }),
  });
  const malformedService = createEnterpriseAdminSkillsService(malformedApi.apis);
  await assert.rejects(
    () => malformedService.listPublicMarketSkillPublications(),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  assert.equal(calls.length, dispatchCount);
});

test('listPublicMarketSkillPublications walks every server page and deduplicates source ids', async () => {
  const { apis, calls } = createSkillsApis({
    listPublicMarketPublications: async (params) => createPage(
      params.page === 1
        ? [{ sourceId: '9001', sourceKey: 'one', publicId: '9101' }]
        : [{ sourceId: '9002', sourceKey: 'two', publicId: '9102' }],
      {
        page: params.page,
        pageSize: params.pageSize,
        totalItems: params.page === 1 ? '201' : '201',
      },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const ids = await service.listPublicMarketSkillPublications();

  assert.deepEqual(ids, ['9001', '9002']);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], [
    'marketplace.public.publications.list',
    { page: 2, pageSize: 200 },
    undefined,
  ]);
});

test('listPublicMarketCategories maps the shared tiers and import clones with decimal ids', async () => {
  const { apis, calls } = createSkillsApis({
    listPublicCategories: async (params) => createPage(
      [
        createCategoryRecord({ id: 'cat-tenant', tenantId: '1001', organizationId: '0' }),
        createCategoryRecord({ id: 'cat-platform', tenantId: '0', organizationId: '0' }),
      ],
      { page: params.page, pageSize: params.pageSize, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const page = await service.listPublicMarketCategories({
    page: 1,
    pageSize: 10,
    keyword: '  automation  ',
  });
  assert.deepEqual(calls[0], [
    'categories.public.list',
    { page: 1, pageSize: 10, q: 'automation' },
    undefined,
  ]);
  assert.equal(page.total, 2);
  assert.equal(page.items[0].sourceScope, 'tenant');
  assert.equal(page.items[1].sourceScope, 'platform');

  const created = await service.importPublicMarketCategory('7001');
  assert.deepEqual(calls[1], ['categories.public.import', '7001', undefined]);
  assert.equal(created.id, 'category-cloned');
  await assert.rejects(() => service.importPublicMarketCategory('not-decimal'), EnterpriseAdminSkillsValidationError);
});

test('listPublicMarketFeaturedShelves and import clone the tenant-global shelf', async () => {
  const { apis, calls } = createSkillsApis();
  const service = createEnterpriseAdminSkillsService(apis);

  const page = await service.listPublicMarketFeaturedShelves({ page: 1, pageSize: 10, keyword: ' featured ' });
  assert.deepEqual(calls[0], [
    'featuredShelves.public.list',
    { scope: 'skill', page: 1, pageSize: 10, q: 'featured' },
    undefined,
  ]);
  assert.equal(page.items[0].sourceScope, 'tenant');
  assert.equal(page.items[0].shelfCode, 'featured-main');

  const created = await service.importPublicMarketFeaturedShelf('featured-main');
  assert.deepEqual(calls[1], ['featuredShelves.public.import', 'featured-main', undefined]);
  assert.equal(created.shelfCode, 'featured-main');
});

test('listCategories walks every server page and projects console category views', async () => {
  const firstPage = Array.from({ length: 200 }, (_, index) => createCategoryRecord({
    id: `category-${index}`,
    code: `category-${index}`,
    name: `Category ${index}`,
  }));
  const lastCategory = createCategoryRecord({
    id: 'category-200',
    code: 'category-200',
    name: 'Category 200',
    categoryType: 'skills_collection',
    parentId: 'category-0',
    sortWeight: 9,
    visible: false,
    status: 0,
  });
  const { apis, calls } = createSkillsApis({
    listCategories: async (params) => createPage(
      params.page === 1 ? firstPage : [lastCategory],
      { page: params.page, pageSize: params.pageSize, totalItems: '201' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const result = await service.listCategories(controller.signal);

  assert.equal(result.length, 201);
  assert.deepEqual(result[0], {
    id: 'category-0',
    code: 'category-0',
    name: 'Category 0',
    description: '',
    categoryType: 'skill_market',
    parentId: null,
    sortOrder: 3,
    iconRef: null,
    tags: [],
    attributes: {},
    permissionCode: 'skills.category.automation',
    visible: true,
    active: true,
    version: '1',
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
  });
  assert.deepEqual(result[200], {
    id: 'category-200',
    code: 'category-200',
    name: 'Category 200',
    description: '',
    categoryType: 'skills_collection',
    parentId: 'category-0',
    sortOrder: 9,
    iconRef: null,
    tags: [],
    attributes: {},
    permissionCode: 'skills.category.automation',
    visible: false,
    active: false,
    version: '1',
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
  });
  assert.deepEqual(calls, [
    ['categories.list', { page: 1, pageSize: 200 }, { signal: controller.signal }],
    ['categories.list', { page: 2, pageSize: 200 }, { signal: controller.signal }],
  ]);
});

test('classifies only shared capability rows as read-only catalog entries', async () => {
  const { apis } = createSkillsApis({
    listCategories: async (params) => createPage(
      [createCategoryRecord({ organizationId: '0' })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
    listCapabilities: async (params) => createPage(
      [createCapabilityRecord({ organizationId: '0' })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const categories = await service.listCategories();
  assert.equal('shared' in categories[0], false);
  const capabilities = await service.listCapabilities();
  assert.equal(capabilities[0].shared, true);

  // The same tenant-global row is owned by a TENANT login (scope 0) and
  // shared/read-only for an ORGANIZATION login (positive organization scope).
  const tenantService = createEnterpriseAdminSkillsService(apis, {
    tenantId: 'tenant-1',
    organizationId: '0',
  });
  assert.equal('shared' in (await tenantService.listCategories())[0], false);
  assert.equal((await tenantService.listCapabilities())[0].shared, false);
  const organizationService = createEnterpriseAdminSkillsService(apis, {
    tenantId: 'tenant-1',
    organizationId: 'org-1',
  });
  assert.equal('shared' in (await organizationService.listCategories())[0], false);
  assert.equal((await organizationService.listCapabilities())[0].shared, true);
});

test('listArtifacts forwards the package id and signal and projects artifact views', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const result = await service.listArtifacts('package-1', controller.signal);

  assert.deepEqual(calls[0], [
    'packages.artifacts.list',
    'package-1',
    { page: 1, pageSize: 100 },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result, [{
    id: 'artifact-1',
    versionLabel: '1.2.0',
    source: {
      kind: 'git',
      repositoryUrl: 'https://example.test/skills.git',
      repositoryPath: 'skills/workflow',
      gitRef: 'main',
    },
    invocationKind: 'local-workflow',
    entrypoint: 'main.js',
    status: 'published',
    capabilityKeys: ['workflow.run'],
    publishedAt: '2026-11-15T08:00:00.000Z',
    createdAt: '2026-11-14T08:00:00.000Z',
  }]);
});

test('listArtifacts projects every owning-contract source variant', async () => {
  const pages = [
    createArtifactRecord({ id: 'artifact-drive-directory', source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' } }),
    createArtifactRecord({ id: 'artifact-drive-file', source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/file-1', checksumSha256: 'a'.repeat(64), sizeBytes: '1048576' } }),
    createArtifactRecord({ id: 'artifact-git', source: { kind: 'git', repositoryUrl: 'https://example.test/skills.git', repositoryPath: '.', gitRef: null } }),
    createArtifactRecord({ id: 'artifact-upload', source: { kind: 'upload', storageKey: `${'b'.repeat(64)}.zip`, checksumSha256: 'b'.repeat(64), sizeBytes: '2048' } }),
  ];
  const { apis } = createSkillsApis({
    listArtifacts: (_packageId, params) => createPage(pages, { page: params.page, pageSize: params.pageSize, totalItems: '4' }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.listArtifacts('package-1');

  assert.deepEqual(result.map((artifact) => artifact.source), [
    { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
    { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/file-1', checksumSha256: 'a'.repeat(64), sizeBytes: '1048576' },
    { kind: 'git', repositoryUrl: 'https://example.test/skills.git', repositoryPath: '.' },
    { kind: 'upload', storageKey: `${'b'.repeat(64)}.zip`, checksumSha256: 'b'.repeat(64), sizeBytes: '2048' },
  ]);
});

test('updatePackageStatus reads the current version before sending the update command', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updatePackageStatus('package-1', 'disabled');

  assert.deepEqual(calls.map((call) => call[0]), ['packages.retrieve', 'packages.update']);
  assert.equal(calls[0][1], 'package-1');
  assert.deepEqual(calls[1], ['packages.update', 'package-1', { version: '7', status: 'disabled' }, undefined]);
  assert.equal(result.status, 'disabled');
  assert.equal(result.version, '8');
});

test('updatePackageStatus active publishes the newest draft artifact before enabling the package', async () => {
  const draftArtifact = createArtifactRecord({
    id: 'artifact-new',
    versionLabel: '1.0.0',
    source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/file-1', checksumSha256: 'a'.repeat(64), sizeBytes: '2048' },
    status: 'draft',
    publishedAt: null,
    capabilityKeys: ['search.web'],
  });
  const yankedArtifact = createArtifactRecord({ id: 'artifact-old', status: 'yanked' });
  const { apis, calls } = createSkillsApis({
    retrieve: () => createPackageRecord({ status: 'draft' }),
    listArtifacts: () => createPage([draftArtifact, yankedArtifact], { page: 1, pageSize: 100, totalItems: '2' }),
    updateArtifact: (_packageId, artifactId, body) => createArtifactRecord({
      ...draftArtifact,
      ...body,
      id: artifactId,
      status: body.status ?? 'published',
    }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updatePackageStatus('package-1', 'active');

  assert.deepEqual(calls.map((call) => call[0]), [
    'packages.retrieve',
    'packages.artifacts.list',
    'packages.artifacts.update',
    'packages.update',
  ]);
  const artifactUpdate = calls[2];
  assert.equal(artifactUpdate[1], 'package-1');
  assert.equal(artifactUpdate[2], 'artifact-new');
  assert.equal(artifactUpdate[3].status, 'published');
  assert.deepEqual(artifactUpdate[3].source, draftArtifact.source);
  assert.equal(artifactUpdate[3].versionLabel, '1.0.0');
  assert.deepEqual(artifactUpdate[3].capabilityKeys, ['search.web']);
  assert.deepEqual(calls[3], ['packages.update', 'package-1', { version: '7', status: 'active' }, undefined]);
  assert.equal(result.status, 'active');
});

test('updatePackageStatus active reuses an existing published artifact without an artifact update', async () => {
  const published = createArtifactRecord({ id: 'artifact-published', status: 'published' });
  const draft = createArtifactRecord({ id: 'artifact-draft', status: 'draft' });
  const { apis, calls } = createSkillsApis({
    retrieve: () => createPackageRecord({ status: 'draft' }),
    listArtifacts: () => createPage([draft, published], { page: 1, pageSize: 100, totalItems: '2' }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await service.updatePackageStatus('package-1', 'active');

  assert.deepEqual(calls.map((call) => call[0]), [
    'packages.retrieve',
    'packages.artifacts.list',
    'packages.update',
  ]);
});

test('updatePackage active publishes a draft artifact for publishing-settings activation', async () => {
  const draftArtifact = createArtifactRecord({
    id: 'artifact-draft',
    versionLabel: '1.0.0',
    source: { kind: 'git', repositoryUrl: 'https://example.test/skills.git', repositoryPath: '.', gitRef: 'main' },
    status: 'draft',
    publishedAt: null,
    capabilityKeys: [],
  });
  const { apis, calls } = createSkillsApis({
    retrieve: () => createPackageRecord({ status: 'draft' }),
    listArtifacts: () => createPage([draftArtifact], { page: 1, pageSize: 100, totalItems: '1' }),
    updateArtifact: (_packageId, artifactId, body) => createArtifactRecord({
      ...draftArtifact,
      ...body,
      id: artifactId,
      status: body.status ?? 'published',
    }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updatePackage('package-1', {
    status: 'active',
    visibility: 'public',
    featured: true,
  });

  assert.deepEqual(calls.map((call) => call[0]), [
    'packages.retrieve',
    'packages.artifacts.list',
    'packages.artifacts.update',
    'packages.update',
  ]);
  assert.equal(calls[2][3].status, 'published');
  assert.equal(calls[2][3].source.repositoryPath, '.');
  assert.deepEqual(calls[3][2], { version: '7', status: 'active', visibility: 'public', featured: true });
  assert.equal(result.status, 'active');
});

test('deletePackage sends the delete command for the exact package id', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  await service.deletePackage('  package-1  ');

  assert.deepEqual(calls, [['packages.delete', 'package-1', undefined]]);
});

test('malformed package responses fail with a typed validation error', async () => {
  const { apis } = createSkillsApis({
    list: async () => createPage([{ id: 'package-1' }], { totalItems: '1' }),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await assert.rejects(
    service.listPackages({ page: 1, pageSize: 8 }),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminSkillsValidationError);
      return true;
    },
  );
});

const serviceErrorCases = [
  {
    name: '401',
    reason: Object.assign(new Error('unauthorized'), { problem: { status: 401 } }),
    code: 'AUTH_REQUIRED',
  },
  {
    name: '403',
    reason: Object.assign(new Error('forbidden'), { httpStatus: 403 }),
    code: 'PERMISSION_DENIED',
  },
  {
    name: '40304',
    reason: Object.assign(new Error('organization scope required'), {
      httpStatus: 403,
      problem: { status: 403, code: 40304 },
    }),
    code: 'ORGANIZATION_SCOPE_REQUIRED',
  },
  {
    name: '404',
    reason: Object.assign(new Error('missing'), { code: 'NOT_FOUND' }),
    code: 'NOT_FOUND',
  },
  {
    name: '400',
    reason: Object.assign(new Error('invalid'), { code: 'VALIDATION_ERROR' }),
    code: 'VALIDATION_FAILED',
  },
  {
    name: '409',
    reason: Object.assign(new Error('conflict'), { httpStatus: 409 }),
    code: 'CONFLICT',
  },
  {
    name: 'NETWORK_ERROR',
    reason: Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }),
    code: 'NETWORK_FAILED',
  },
  {
    name: 'TIMEOUT',
    reason: Object.assign(new Error('deadline exceeded'), { code: 'TIMEOUT' }),
    code: 'TIMEOUT',
  },
  {
    name: 'unexpected',
    reason: new Error('unexpected failure'),
    code: 'SERVER_FAILED',
  },
];

for (const errorCase of serviceErrorCases) {
  test(`skill service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createSkillsApis({
      list: async () => {
        throw errorCase.reason;
      },
    });
    const service = createEnterpriseAdminSkillsService(apis);

    await assert.rejects(service.listPackages({ page: 1, pageSize: 8 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminSkillsServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.equal(reason.message.length > 0, true);
      return true;
    });
  });
}

function listSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(directory, entry.name);
    return entry.isDirectory() ? listSourceFiles(relative) : [relative];
  });
}

test('featured shelves list, upsert, and delete dispatch through the skill scope', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const listed = await service.listFeaturedShelves();
  assert.equal(listed[0].shelfCode, 'featured-main');
  assert.equal(listed[0].items[0].itemKey, 'workflow-assistant');
  assert.deepEqual(calls[0], ['featuredShelves.list', { scope: 'skill', page: 1, pageSize: 200 }, undefined]);

  const upserted = await service.upsertFeaturedShelf({
    shelfCode: 'featured-main',
    kind: 'collection',
    title: 'Featured main v2',
    members: [{ itemKey: 'workflow-assistant', installWithCollection: true }],
  });
  assert.equal(upserted.title, 'Featured main v2');
  assert.equal(calls[1][0], 'featuredShelves.update');
  assert.equal(calls[1][1], 'skill');
  assert.equal(calls[1][2], 'featured-main');
  assert.deepEqual(calls[1][3].members, [{ itemKey: 'workflow-assistant', installWithCollection: true }]);

  await service.deleteFeaturedShelf('featured-main');
  assert.deepEqual(calls[2], ['featuredShelves.delete', 'skill', 'featured-main', undefined]);

  await assert.rejects(
    () => service.upsertFeaturedShelf({ shelfCode: 'featured-main', kind: 'item', title: 'Bad', members: [] }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
});

test('skill shelf edit can personalize its code and remove the old code', async () => {
  const { apis, calls } = createSkillsApis({
    listFeaturedShelves: (params) => createPage(
      [createShelfRecord({ shelfCode: 'featured-main' })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  const updated = await service.upsertFeaturedShelf({
    shelfCode: 'featured-team-picks',
    previousShelfCode: 'featured-main',
    kind: 'collection',
    title: 'Team picks',
    members: [{ itemKey: 'workflow-assistant' }],
  });

  assert.equal(updated.shelfCode, 'featured-team-picks');
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list', 'featuredShelves.update', 'featuredShelves.delete']);
  assert.equal(calls[1][2], 'featured-team-picks');
  assert.deepEqual(calls[2], ['featuredShelves.delete', 'skill', 'featured-main', undefined]);
});

test('skill shelf edit refuses a personalized code already used by another shelf', async () => {
  const { apis, calls } = createSkillsApis({
    listFeaturedShelves: (params) => createPage(
      [
        createShelfRecord({ shelfCode: 'featured-main' }),
        createShelfRecord({ shelfCode: 'featured-team-picks' }),
      ],
      { page: params.page, pageSize: params.pageSize, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminSkillsService(apis);

  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      kind: 'collection',
      title: 'Team picks',
      members: [{ itemKey: 'workflow-assistant' }],
    }),
    EnterpriseAdminSkillsValidationError,
  );
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list']);
});

test('featured shelf upsert rejects more than the documented 20-member cap before dispatch', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  assert.equal(ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS, 20);
  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'featured-main',
      kind: 'collection',
      title: 'Too many',
      members: Array.from({ length: ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS + 1 }, (_, index) => ({ itemKey: `skill-${index}` })),
    }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  assert.deepEqual(calls, []);
});

test('visibility policy update reads the current version before dispatch', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updateVisibilityPolicy(true);

  assert.deepEqual(calls.map((call) => call[0]), ['visibilityPolicy.retrieve', 'visibilityPolicy.update']);
  assert.deepEqual(calls[1][1], { roleRestrictionEnabled: true, expectedVersion: '5' });
  assert.equal(result.version, '6');
  assert.equal(result.roleRestrictionEnabled, true);
});

test('tenant-wide package bulk flip dispatches through the generated namespaces', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const packages = await service.setPackagesStatus('active');
  assert.deepEqual(packages, { updatedCount: 3, sourceStatus: 'disabled', targetStatus: 'active' });
  assert.deepEqual(calls[0], ['packages.bulkStatus', { status: 'active' }, undefined]);
});

test('production source consumes only the generated skills SDK entrypoint without local transport', () => {
  const files = listSourceFiles(SOURCE_ROOT);
  assert.equal(files.some((file) => file.endsWith('enterpriseAdminSkillsService.ts')), true);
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
  const serviceSource = readFileSync(
    files.find((file) => file.endsWith('enterpriseAdminSkillsService.ts')),
    'utf8',
  );
  assert.match(serviceSource, /from '@sdkwork\/skills-backend-sdk'/u);
  assert.doesNotMatch(serviceSource, /from '@sdkwork\/skills-backend-sdk\/generated/u);
});

test('createPackage sends the package command with its initial artifact source', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.createPackage({
    skillKey: 'skill.new-one',
    code: 'new-one',
    displayName: 'New one',
    tags: [' alpha ', 'ALPHA', ''],
    allowedRoleCodes: ['org_admin'],
    initialArtifact: {
      versionLabel: '1.0.0',
      entrypoint: 'main.skill.md',
      invocationKind: 'local-workflow',
      capabilityKeys: ['search.web'],
      source: { kind: 'git', repositoryUrl: 'https://example.test/skills.git', repositoryPath: 'skills/new-one' },
    },
  });

  assert.equal(calls[0][0], 'packages.create');
  const body = calls[0][1];
  assert.equal(body.skillKey, 'skill.new-one');
  assert.deepEqual(body.tags, ['alpha']);
  assert.deepEqual(body.initialArtifact.source, {
    kind: 'git',
    repositoryUrl: 'https://example.test/skills.git',
    repositoryPath: 'skills/new-one',
  });
  assert.equal(result.name, 'New one');
});

test('createPackage rejects a malformed skill key and checksum before dispatch', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const base = {
    code: 'new-one',
    displayName: 'New one',
    initialArtifact: {
      versionLabel: '1.0.0',
      entrypoint: 'main.skill.md',
      invocationKind: 'local-workflow',
      source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
    },
  };
  await assert.rejects(
    () => service.createPackage({ ...base, skillKey: 'new-one' }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.createPackage({
      ...base,
      skillKey: 'skill.new-one',
      initialArtifact: {
        ...base.initialArtifact,
        source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/file-1', checksumSha256: 'not-hex' },
      },
    }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  assert.equal(calls.length, 0);
});

test('updatePackage reads the current version before sending the update command', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updatePackage('package-1', { displayName: 'Renamed', featured: true });

  assert.deepEqual(calls.map((call) => call[0]), ['packages.retrieve', 'packages.update']);
  assert.deepEqual(calls[1][2], { version: '7', displayName: 'Renamed', featured: true });
  assert.equal(result.version, '8');
});

test('category template catalog and apply dispatch through the generated templates namespace', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const catalog = await service.listCategoryTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'skills-general');
  assert.deepEqual(calls[0], ['categories.templates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyCategoryTemplate('skills-general', 'zh-CN');
  assert.deepEqual(applied, {
    templateCode: 'skills-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 2,
    reusedCount: 0,
    totalCount: 2,
  });
  assert.deepEqual(calls[1], ['categories.templates.apply', 'skills-general', { locale: 'zh-CN' }, undefined]);

  await assert.rejects(
    () => service.applyCategoryTemplate('invalid code', 'zh-CN'),
    EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.applyCategoryTemplate('skills-general', 'fr-FR'),
    EnterpriseAdminSkillsValidationError,
  );
});

test('data template catalog and apply dispatch through skillPackages.templates', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const controller = new AbortController();

  const catalog = await service.listDataTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'skills-general');
  assert.equal(catalog.templates[0].requiredCategoryCodes[0], 'skill-general-office');
  assert.deepEqual(calls[0], ['packages.templates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyDataTemplate('skills-general', 'zh-CN');
  assert.deepEqual(applied, {
    templateCode: 'skills-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 2,
    reusedCount: 1,
    totalCount: 3,
  });
  assert.deepEqual(calls[1], ['packages.templates.apply', 'skills-general', { locale: 'zh-CN' }, undefined]);

  await assert.rejects(
    () => service.applyDataTemplate('invalid code', 'zh-CN'),
    EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.applyDataTemplate('skills-general', 'fr-FR'),
    EnterpriseAdminSkillsValidationError,
  );
});

test('createArtifact maps the drive directory source and capability keys', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.createArtifact('package-1', {
    versionLabel: '1.3.0',
    entrypoint: 'main.skill.md',
    invocationKind: 'mcp-tool',
    status: 'published',
    capabilityKeys: [' search.web ', 'search.web'],
    source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
  });

  assert.equal(calls[0][0], 'packages.artifacts.create');
  assert.equal(calls[0][1], 'package-1');
  assert.deepEqual(calls[0][2].source, { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' });
  assert.deepEqual(calls[0][2].capabilityKeys, ['search.web']);
  assert.equal(result.versionLabel, '1.3.0');
});

test('updateArtifact maps the edit command and publishes the current status', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const result = await service.updateArtifact(' package-1 ', ' artifact-1 ', {
    versionLabel: '1.4.0',
    entrypoint: 'SKILL.md',
    invocationKind: 'local-workflow',
    status: 'published',
    capabilityKeys: [' search.web ', 'search.web'],
    source: {
      kind: 'drive_file',
      driveUri: 'drive://spaces/space-1/nodes/archive-1',
      checksumSha256: 'a'.repeat(64),
      sizeBytes: '4096',
    },
  });

  assert.equal(calls[0][0], 'packages.artifacts.update');
  assert.equal(calls[0][1], 'package-1');
  assert.equal(calls[0][2], 'artifact-1');
  assert.deepEqual(calls[0][3], {
    versionLabel: '1.4.0',
    entrypoint: 'SKILL.md',
    invocationKind: 'local-workflow',
    status: 'published',
    capabilityKeys: ['search.web'],
    source: {
      kind: 'drive_file',
      driveUri: 'drive://spaces/space-1/nodes/archive-1',
      checksumSha256: 'a'.repeat(64),
      sizeBytes: '4096',
    },
  });
  assert.equal(result.versionLabel, '1.4.0');
});

test('downloadArtifact fetches the uploaded ZIP archive through the generated download operation', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const archive = await service.downloadArtifact(' package-1 ', ' artifact-1 ');

  assert.equal(calls[0][0], 'packages.artifactContent.retrieve');
  assert.equal(calls[0][1], 'package-1');
  assert.equal(calls[0][2], 'artifact-1');
  assert.equal(archive.type, 'application/zip');
  assert.equal(await archive.text(), 'zip-bytes');
});

test('downloadArtifact rejects a non-archive SDK response', async () => {
  const { apis } = createSkillsApis({
    downloadArtifact: async () => 'not-a-blob',
  });
  const service = createEnterpriseAdminSkillsService(apis);
  await assert.rejects(
    () => service.downloadArtifact('package-1', 'artifact-1'),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
});

test('category create, versioned update, delete, move, and bulk status dispatch through the generated namespaces', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);
  const byName = (name) => calls.filter((call) => call[0] === name);

  const created = await service.createCategory({
    code: 'data-analysis',
    name: 'Data analysis',
    categoryType: 'skill_market',
    tags: ['data'],
    sortWeight: 5,
    attributes: { owner: ' data-team ' },
    permissionCode: 'skills.category.data',
    visible: true,
    status: 1,
  });
  assert.equal(created.code, 'data-analysis');
  assert.deepEqual(calls[0], [
    'categories.create',
    {
      code: 'data-analysis',
      name: 'Data analysis',
      categoryType: 'skill_market',
      tags: ['data'],
      sortWeight: 5,
      attributes: { owner: 'data-team' },
      permissionCode: 'skills.category.data',
      visible: true,
      status: 1,
    },
    undefined,
  ]);

  const updated = await service.updateCategory('category-1', { name: 'Automation v2', parentId: null });
  assert.equal(updated.name, 'Automation v2');
  assert.deepEqual(byName('categories.retrieve').at(-1), ['categories.retrieve', 'category-1', undefined]);
  assert.deepEqual(byName('categories.update').at(-1), [
    'categories.update',
    'category-1',
    { version: '1', name: 'Automation v2', parentId: null },
    undefined,
  ]);

  await service.deleteCategory('category-1');
  assert.deepEqual(byName('categories.delete').at(-1), ['categories.delete', 'category-1', undefined]);

  await service.moveCategory('category-1', 'up');
  assert.deepEqual(byName('categories.move').at(-1), ['categories.move', 'category-1', { direction: 'up' }, undefined]);

  const bulk = await service.setCategoriesStatus('active');
  assert.deepEqual(byName('categories.bulkStatus').at(-1), ['categories.bulkStatus', { status: 1 }, undefined]);
  assert.equal(bulk.updatedCount, 2);
  assert.equal(bulk.targetStatus, 'active');

  const dispatchCount = calls.length;
  await assert.rejects(
    () => service.createCategory({ code: 'Bad Code', name: 'Nope' }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.createCategory({ code: 'ok-code', name: 'Nope', sortWeight: -1 }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.createCategory({ code: 'ok-code', name: 'Nope', iconRef: 'https://example.test/icon.png' }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  await assert.rejects(
    () => service.updateCategory('category-1', {}),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
  // Validation failures dispatch nothing beyond the version read for update.
  assert.equal(byName('categories.create').length, 1);
  assert.equal(byName('categories.update').length, 1);
  assert.ok(calls.length > dispatchCount);
});

test('capability list, create, and versioned update project console views', async () => {
  const { apis, calls } = createSkillsApis({});
  const service = createEnterpriseAdminSkillsService(apis);

  const listed = await service.listCapabilities();
  assert.deepEqual(listed[0], {
    id: 'capability-1',
    capabilityKey: 'search.web',
    name: 'Web search',
    description: 'Searches the web.',
    riskLevel: 'standard',
    active: true,
    shared: false,
    version: '2',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  });

  await service.createCapability({ capabilityKey: 'search.web', displayName: 'Web search', riskLevel: 'sensitive' });
  assert.deepEqual(calls[1], ['capabilities.create', { capabilityKey: 'search.web', displayName: 'Web search', riskLevel: 'sensitive' }, undefined]);

  const updated = await service.updateCapability('capability-1', { riskLevel: 'privileged' });
  assert.equal(updated.version, '3');
  assert.deepEqual(calls.map((call) => call[0]), ['capabilities.list', 'capabilities.create', 'capabilities.retrieve', 'capabilities.update']);
  assert.deepEqual(calls[3][2], { version: '2', riskLevel: 'privileged' });

  await assert.rejects(
    () => service.createCapability({ capabilityKey: 'nodots', displayName: 'Bad' }),
    (error) => error instanceof EnterpriseAdminSkillsValidationError,
  );
});
