import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  createEnterpriseAdminConnectorsService,
  EnterpriseAdminConnectorsServiceError,
  EnterpriseAdminConnectorsValidationError,
  MCP_AUTH_TYPES,
  MCP_LIFECYCLE_STATUSES,
  MCP_PUBLISH_STATUSES,
  MCP_TRANSPORTS,
  MCP_VISIBILITIES,
  parseMcpConnector,
  parseMcpInvocation,
  parseMcpPrompt,
  parseMcpResource,
  parseMcpServer,
  parseMcpServerCategory,
  parseMcpTool,
} from '../src/services/enterpriseAdminConnectorsService.ts';
import { connectorsErrorMessage } from '../src/connectorsErrors.ts';
import { connectorsMessagesFor, formatConnectorsMessage } from '../src/i18n.ts';
import { connectorsEnUs } from '../src/i18n/en-US/enterprise/connectors/page.ts';
import { connectorsZhCn } from '../src/i18n/zh-CN/enterprise/connectors/page.ts';

const pageInfo = {
  mode: 'offset',
  page: 1,
  pageSize: 20,
  totalItems: '1',
  totalPages: 1,
  hasMore: false,
};

const serverRecord = {
  id: '11',
  uuid: 'srv-uuid-11',
  server_key: 'mcp.alpha',
  name: 'Alpha server',
  description: 'Primary MCP server',
  category_id: '3',
  category_code: 'productivity',
  transport: 'streamable-http',
  visibility: 'organization',
  data_scope: 'organization',
  health_status: 'healthy',
  lifecycle_status: 'active',
  tags: ['alpha', 'core'],
  allowed_role_codes: ['org_admin'],
};

const connectorRecord = {
  id: '21',
  uuid: 'con-uuid-21',
  server_id: '11',
  connector_key: 'north',
  transport: 'http',
  publish_status: 'published',
  lifecycle_status: 'active',
  endpoint_url: 'https://mcp.example.com/north',
};

const categoryRecord = {
  id: '3',
  uuid: 'cat-uuid-3',
  category_code: 'productivity',
  name: 'Productivity',
  description: 'Productivity servers',
  parent_id: null,
  sort_order: 1,
  icon_ref: null,
  tags: ['work'],
  lifecycle_status: 'active',
  tenant_id: '100001',
  organization_id: '42',
};

const invocationRecord = {
  id: '31',
  uuid: 'inv-uuid-31',
  server_id: '11',
  invocation_kind: 'tool',
  target_key: 'north.search',
  request_id: 'req-1',
  trace_id: 'trace-1',
  idempotency_key: null,
  status: 'succeeded',
  invoked_at: '2026-11-28T09:00:00Z',
};

const toolRecord = {
  id: '41',
  uuid: 'tool-uuid-41',
  server_id: '11',
  connector_id: '21',
  tool_key: 'north.search',
  name: 'North search',
  description: 'Searches the north index',
  enabled: true,
  lifecycle_status: 'active',
  risk_level: 'low',
  requires_approval: false,
};

const resourceRecord = {
  id: '51',
  uuid: 'res-uuid-51',
  server_id: '11',
  connector_id: '21',
  resource_key: 'north.docs',
  uri: 'drive://spaces/alpha/nodes/north-docs',
  name: 'North docs',
  enabled: true,
  lifecycle_status: 'active',
};

const shelfRecord = {
  id: '81',
  uuid: 'shelf-uuid-81',
  shelfCode: 'featured-main',
  scope: 'mcp',
  kind: 'collection',
  title: 'Featured main',
  description: 'Main shelf',
  artworkUrl: null,
  sortOrder: 1,
  visibility: 'organization',
  allowedRoleCodes: [],
  items: [{
    itemKey: 'mcp.alpha',
    sortOrder: 0,
    installWithCollection: true,
    displayName: null,
    displayDescription: null,
  }],
};

const promptRecord = {
  id: '61',
  uuid: 'prompt-uuid-61',
  server_id: '11',
  connector_id: '21',
  prompt_key: 'north.summarize',
  name: 'North summarize',
  enabled: true,
  lifecycle_status: 'active',
};

function createApis(overrides = {}) {
  const calls = [];
  const flat = {
    async listServers(params) {
      calls.push(['listServers', params]);
      return { items: [serverRecord], pageInfo };
    },
    async summarizeServers(params) {
      calls.push(['summarizeServers', params]);
      return { total: '57', active: '31', disabled: '4' };
    },
    async createServer(body) {
      calls.push(['createServer', body]);
      return { ...serverRecord, ...body, id: '13', uuid: 'srv-uuid-13' };
    },
    async updateServer(serverKey, body) {
      calls.push(['updateServer', serverKey, body]);
      return { ...serverRecord, ...body };
    },
    async deleteServer(serverKey) {
      calls.push(['deleteServer', serverKey]);
      return serverRecord;
    },
    async listConnectors(serverId, params) {
      calls.push(['listConnectors', serverId, params]);
      return { items: [connectorRecord], pageInfo };
    },
    async listTools(serverId, params) {
      calls.push(['listTools', serverId, params]);
      return { items: [toolRecord], pageInfo };
    },
    async listResources(serverId, params) {
      calls.push(['listResources', serverId, params]);
      return { items: [resourceRecord], pageInfo };
    },
    async listPrompts(serverId, params) {
      calls.push(['listPrompts', serverId, params]);
      return { items: [promptRecord], pageInfo };
    },
    async upsertConnector(serverId, body) {
      calls.push(['upsertConnector', serverId, body]);
      return { ...connectorRecord, ...body };
    },
    async deleteConnector(serverId, connectorKey) {
      calls.push(['deleteConnector', serverId, connectorKey]);
      return connectorRecord;
    },
    async listCategories(params) {
      calls.push(['listCategories', params]);
      return { items: [categoryRecord], pageInfo };
    },
    async getCategory(categoryCode) {
      calls.push(['getCategory', categoryCode]);
      return categoryRecord;
    },
    async upsertCategory(body) {
      calls.push(['upsertCategory', body]);
      return { ...categoryRecord, ...body, category_code: body.category_code };
    },
    async updateCategory(categoryCode, body) {
      calls.push(['updateCategory', categoryCode, body]);
      return { ...categoryRecord, ...body };
    },
    async deleteCategory(categoryCode) {
      calls.push(['deleteCategory', categoryCode]);
      return categoryRecord;
    },
    async getConnector(serverId, connectorKey) {
      calls.push(['getConnector', serverId, connectorKey]);
      return connectorRecord;
    },
    async getTool(serverId, toolKey) {
      calls.push(['getTool', serverId, toolKey]);
      return toolRecord;
    },
    async upsertTool(serverId, body) {
      calls.push(['upsertTool', serverId, body]);
      return { ...toolRecord, ...body };
    },
    async deleteTool(serverId, toolKey) {
      calls.push(['deleteTool', serverId, toolKey]);
      return toolRecord;
    },
    async getResource(serverId, resourceKey) {
      calls.push(['getResource', serverId, resourceKey]);
      return resourceRecord;
    },
    async upsertResource(serverId, body) {
      calls.push(['upsertResource', serverId, body]);
      return { ...resourceRecord, ...body };
    },
    async deleteResource(serverId, resourceKey) {
      calls.push(['deleteResource', serverId, resourceKey]);
      return resourceRecord;
    },
    async getPrompt(serverId, promptKey) {
      calls.push(['getPrompt', serverId, promptKey]);
      return promptRecord;
    },
    async upsertPrompt(serverId, body) {
      calls.push(['upsertPrompt', serverId, body]);
      return { ...promptRecord, ...body };
    },
    async deletePrompt(serverId, promptKey) {
      calls.push(['deletePrompt', serverId, promptKey]);
      return promptRecord;
    },
    async listInvocations(params) {
      calls.push(['listInvocations', params]);
      return { items: [invocationRecord], pageInfo };
    },
    async moveCategory(categoryCode, body) {
      calls.push(['moveCategory', categoryCode, body]);
      return { code: 0 };
    },
    async setServersStatus(body) {
      calls.push(['setServersStatus', body]);
      return { updated_count: 5, source_status: body.lifecycle_status === 'active' ? 'disabled' : 'active', target_status: body.lifecycle_status };
    },
    async setCategoriesStatus(body) {
      calls.push(['setCategoriesStatus', body]);
      return { updated_count: 2, source_status: body.lifecycle_status === 'active' ? 'disabled' : 'active', target_status: body.lifecycle_status };
    },
    async listFeaturedShelves(params) {
      calls.push(['listFeaturedShelves', params]);
      return { items: [shelfRecord], pageInfo };
    },
    async listPublicServers(params) {
      calls.push(['listPublicServers', params]);
      return { items: [{ ...serverRecord, server_key: 'mcp.public', name: 'Public server' }], pageInfo };
    },
    async importPublicServer(serverKey) {
      calls.push(['importPublicServer', serverKey]);
      return { ...serverRecord, server_key: serverKey, name: 'Imported public server' };
    },
    async publishPublicServer(serverKey) {
      calls.push(['publishPublicServer', serverKey]);
      return { source_id: serverRecord.id, source_key: serverKey, public_id: '999' };
    },
    async unpublishPublicServer(serverKey) {
      calls.push(['unpublishPublicServer', serverKey]);
      return { code: 0 };
    },
    async listPublicServerPublications(params) {
      calls.push(['listPublicServerPublications', params]);
      return { items: [{ source_id: serverRecord.id, source_key: serverRecord.server_key, public_id: '999' }], pageInfo };
    },
    async listPublicCategories(params) {
      calls.push(['listPublicCategories', params]);
      return { items: [{ ...categoryRecord, category_code: 'public-cat', name: 'Public category' }], pageInfo };
    },
    async importPublicCategory(categoryCode) {
      calls.push(['importPublicCategory', categoryCode]);
      return { ...categoryRecord, category_code: categoryCode, name: 'Imported public category' };
    },
    async retrieveCategoryTemplates(options) {
      calls.push(['retrieveCategoryTemplates', options]);
      return {
        catalogVersion: '2026.12.1',
        updatedAt: '2026-12-25T00:00:00Z',
        industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
        templates: [{
          templateCode: 'mcp-general',
          industryCode: 'general',
          industryName: '通用企业',
          industryNameEn: 'General Enterprise',
          name: '通用企业 MCP 分类模板',
          nameEn: 'General Enterprise MCP Taxonomy',
          description: 'MCP taxonomy.',
          descriptionEn: 'MCP taxonomy.',
          version: '1.0.0',
          sortOrder: 10,
          quickStart: false,
          nodeCount: 1,
          maxDepth: 1,
          nodes: [{ code: 'mcp-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
        }],
      };
    },
    async applyCategoryTemplate(templateCode, body) {
      calls.push(['applyCategoryTemplate', templateCode, body]);
      return {
        templateCode,
        templateVersion: '1.0.0',
        industryCode: 'general',
        createdCount: 1,
        reusedCount: 0,
        totalCount: 1,
        items: [],
      };
    },
    async retrieveDataTemplates(options) {
      calls.push(['retrieveDataTemplates', options]);
      return {
        catalogVersion: '2026.12.1',
        updatedAt: '2026-12-25T00:00:00Z',
        industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
        templates: [{
          templateCode: 'mcp-general',
          industryCode: 'general',
          industryName: '通用企业',
          industryNameEn: 'General Enterprise',
          name: '通用企业 MCP 数据模板',
          nameEn: 'General Enterprise MCP Data',
          description: 'MCP data.',
          descriptionEn: 'MCP data.',
          version: '1.0.0',
          sortOrder: 10,
          quickStart: false,
          requiredCategoryCodes: ['mcp-general-office'],
          itemCount: 1,
          items: [{
            itemCode: 'mcp-general-office-starter',
            categoryCode: 'mcp-general-office',
            name: '办公 MCP',
            nameEn: 'Office MCP',
            description: 'Office MCP server.',
            descriptionEn: 'Office MCP server.',
            tags: [],
            sortOrder: 10,
          }],
        }],
      };
    },
    async applyDataTemplate(templateCode, body) {
      calls.push(['applyDataTemplate', templateCode, body]);
      return {
        templateCode,
        templateVersion: '1.0.0',
        industryCode: 'general',
        createdCount: 1,
        reusedCount: 0,
        totalCount: 1,
      };
    },
    async listPublicFeaturedShelves(params) {
      calls.push(['listPublicFeaturedShelves', params]);
      return { items: [{ ...shelfRecord, shelfCode: 'public-featured', title: 'Public featured' }], pageInfo };
    },
    async importPublicFeaturedShelf(shelfCode) {
      calls.push(['importPublicFeaturedShelf', shelfCode]);
      return { ...shelfRecord, shelfCode, title: 'Imported public featured' };
    },
    async upsertFeaturedShelf(scope, shelfCode, body) {
      calls.push(['upsertFeaturedShelf', scope, shelfCode, body]);
      return { ...shelfRecord, ...body, shelfCode };
    },
    async deleteFeaturedShelf(scope, shelfCode) {
      calls.push(['deleteFeaturedShelf', scope, shelfCode]);
      return undefined;
    },
    async getVisibilityPolicy() {
      calls.push(['getVisibilityPolicy']);
      return { role_restriction_enabled: false, version: '9', updated_at: '2026-12-01T09:00:00.000Z', updated_by: 'admin-1' };
    },
    async updateVisibilityPolicy(body) {
      calls.push(['updateVisibilityPolicy', body]);
      return { role_restriction_enabled: body.role_restriction_enabled, version: '10', updated_at: '2026-12-02T09:00:00.000Z', updated_by: 'admin-1' };
    },
  };
  const mcpAdmin = {
    categories: {
      list: flat.listCategories,
      create: flat.upsertCategory,
      retrieve: flat.getCategory,
      update: flat.updateCategory,
      delete: flat.deleteCategory,
      move: flat.moveCategory,
      bulkStatus: flat.setCategoriesStatus,
      public: {
        list: flat.listPublicCategories,
        import: flat.importPublicCategory,
      },
      templates: {
        retrieve: flat.retrieveCategoryTemplates,
        apply: flat.applyCategoryTemplate,
      },
    },
    servers: {
      list: flat.listServers,
      create: flat.createServer,
      update: flat.updateServer,
      delete: flat.deleteServer,
      bulkStatus: flat.setServersStatus,
      public: {
        list: flat.listPublicServers,
        import: flat.importPublicServer,
        publish: flat.publishPublicServer,
        unpublish: flat.unpublishPublicServer,
        publications: { list: flat.listPublicServerPublications },
      },
      summary: { retrieve: flat.summarizeServers },
      templates: {
        retrieve: flat.retrieveDataTemplates,
        apply: flat.applyDataTemplate,
      },
      connectors: {
        list: flat.listConnectors,
        create: flat.upsertConnector,
        retrieve: flat.getConnector,
        delete: flat.deleteConnector,
      },
      tools: {
        list: flat.listTools,
        create: flat.upsertTool,
        retrieve: flat.getTool,
        delete: flat.deleteTool,
      },
      resources: {
        list: flat.listResources,
        create: flat.upsertResource,
        retrieve: flat.getResource,
        delete: flat.deleteResource,
      },
      prompts: {
        list: flat.listPrompts,
        create: flat.upsertPrompt,
        retrieve: flat.getPrompt,
        delete: flat.deletePrompt,
      },
    },
    invocations: { list: flat.listInvocations },
    featuredShelves: {
      list: flat.listFeaturedShelves,
      update: flat.upsertFeaturedShelf,
      delete: flat.deleteFeaturedShelf,
      public: {
        list: flat.listPublicFeaturedShelves,
        import: flat.importPublicFeaturedShelf,
      },
    },
    visibilityPolicy: {
      retrieve: flat.getVisibilityPolicy,
      update: flat.updateVisibilityPolicy,
    },
  };
  const overrideSlots = {
    listServers: [mcpAdmin.servers, 'list'],
    summarizeServers: [mcpAdmin.servers.summary, 'retrieve'],
    createServer: [mcpAdmin.servers, 'create'],
    updateServer: [mcpAdmin.servers, 'update'],
    deleteServer: [mcpAdmin.servers, 'delete'],
    setServersStatus: [mcpAdmin.servers, 'bulkStatus'],
    retrieveDataTemplates: [mcpAdmin.servers.templates, 'retrieve'],
    applyDataTemplate: [mcpAdmin.servers.templates, 'apply'],
    listConnectors: [mcpAdmin.servers.connectors, 'list'],
    upsertConnector: [mcpAdmin.servers.connectors, 'create'],
    getConnector: [mcpAdmin.servers.connectors, 'retrieve'],
    deleteConnector: [mcpAdmin.servers.connectors, 'delete'],
    listTools: [mcpAdmin.servers.tools, 'list'],
    upsertTool: [mcpAdmin.servers.tools, 'create'],
    getTool: [mcpAdmin.servers.tools, 'retrieve'],
    deleteTool: [mcpAdmin.servers.tools, 'delete'],
    listResources: [mcpAdmin.servers.resources, 'list'],
    upsertResource: [mcpAdmin.servers.resources, 'create'],
    getResource: [mcpAdmin.servers.resources, 'retrieve'],
    deleteResource: [mcpAdmin.servers.resources, 'delete'],
    listPrompts: [mcpAdmin.servers.prompts, 'list'],
    upsertPrompt: [mcpAdmin.servers.prompts, 'create'],
    getPrompt: [mcpAdmin.servers.prompts, 'retrieve'],
    deletePrompt: [mcpAdmin.servers.prompts, 'delete'],
    listCategories: [mcpAdmin.categories, 'list'],
    upsertCategory: [mcpAdmin.categories, 'create'],
    getCategory: [mcpAdmin.categories, 'retrieve'],
    updateCategory: [mcpAdmin.categories, 'update'],
    deleteCategory: [mcpAdmin.categories, 'delete'],
    moveCategory: [mcpAdmin.categories, 'move'],
    setCategoriesStatus: [mcpAdmin.categories, 'bulkStatus'],
    listInvocations: [mcpAdmin.invocations, 'list'],
    listFeaturedShelves: [mcpAdmin.featuredShelves, 'list'],
    upsertFeaturedShelf: [mcpAdmin.featuredShelves, 'update'],
    deleteFeaturedShelf: [mcpAdmin.featuredShelves, 'delete'],
    listPublicServers: [mcpAdmin.servers.public, 'list'],
    importPublicServer: [mcpAdmin.servers.public, 'import'],
    publishPublicServer: [mcpAdmin.servers.public, 'publish'],
    unpublishPublicServer: [mcpAdmin.servers.public, 'unpublish'],
    listPublicServerPublications: [mcpAdmin.servers.public.publications, 'list'],
    listPublicCategories: [mcpAdmin.categories.public, 'list'],
    importPublicCategory: [mcpAdmin.categories.public, 'import'],
    listPublicFeaturedShelves: [mcpAdmin.featuredShelves.public, 'list'],
    importPublicFeaturedShelf: [mcpAdmin.featuredShelves.public, 'import'],
    getVisibilityPolicy: [mcpAdmin.visibilityPolicy, 'retrieve'],
    updateVisibilityPolicy: [mcpAdmin.visibilityPolicy, 'update'],
  };
  for (const [key, value] of Object.entries(overrides)) {
    const slot = overrideSlots[key];
    if (!slot) throw new Error(`unknown fake MCP API override: ${key}`);
    slot[0][slot[1]] = value;
  }
  return { apis: { mcpAdmin }, calls };
}

function sdkFailure(properties) {
  const error = new Error('raw transport detail must never leak');
  for (const [key, value] of Object.entries(properties)) error[key] = value;
  return error;
}

test('server list keeps server-side pagination and passes keyword/category filters', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listServers({ page: 2, pageSize: 8, keyword: ' alpha ', categoryCode: 'productivity' });
  assert.deepEqual(calls, [['listServers', { page: 2, pageSize: 8, q: 'alpha', categoryCode: 'productivity' }]]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].serverKey, 'mcp.alpha');
  assert.equal(result.items[0].categoryCode, 'productivity');
  assert.equal(result.items[0].allowedRoleCodes[0], 'org_admin');
  assert.equal(result.total, 1);
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 20);
});

test('server list omits blank filters and defaults invalid pagination input safely', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.listServers({ page: 0, pageSize: 0, keyword: '   ' });
  assert.deepEqual(calls, [['listServers', { page: 1, pageSize: 20 }]]);
});

test('server summary maps aggregate counts and forwards normalized list filters', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);

  const summary = await service.retrieveServerSummary({ keyword: '  alpha  ', categoryCode: ' productivity ' });
  assert.deepEqual(summary, { total: 57, active: 31, disabled: 4 });
  assert.deepEqual(calls, [['summarizeServers', { q: 'alpha', categoryCode: 'productivity' }]]);

  await service.retrieveServerSummary({ keyword: '   ', categoryCode: '  ' });
  assert.deepEqual(calls[1], ['summarizeServers', {}]);
});

test('server and connector lists parse numeric ids from the backend wire shape', async () => {
  // The sdkwork-mcp OpenAPI types the server/connector identity fields as
  // integers (Rust u64), so a successful 200 response carries JSON numbers
  // even though the generated SDK types them as strings. A strict string-only
  // parse turned that success into a page-level validation failure.
  const { apis } = createApis({
    async listServers() {
      return { items: [{ ...serverRecord, id: 11, category_id: 3 }], pageInfo };
    },
    async listConnectors() {
      return { items: [{ ...connectorRecord, id: 21, server_id: 11 }], pageInfo };
    },
  });
  const service = createEnterpriseAdminConnectorsService(apis);
  const servers = await service.listServers({ page: 1, pageSize: 20 });
  assert.equal(servers.items[0].id, '11');
  assert.equal(servers.items[0].categoryId, '3');
  const connectors = await service.listConnectors('11', { page: 1, pageSize: 20 });
  assert.equal(connectors.items[0].id, '21');
  assert.equal(connectors.items[0].serverId, '11');
});

test('categories collect every server-side page', async () => {
  const { apis, calls } = createApis({
    async listCategories(params) {
      calls.push(['listCategories', params]);
      if (params.page === 1) {
        return { items: [categoryRecord], pageInfo: { ...pageInfo, totalItems: '2', totalPages: 2, hasMore: true } };
      }
      return {
        items: [{ ...categoryRecord, id: '4', uuid: 'cat-uuid-4', category_code: 'tools', name: 'Tools' }],
        pageInfo: { ...pageInfo, page: 2, totalItems: '2', totalPages: 2, hasMore: false },
      };
    },
  });
  const service = createEnterpriseAdminConnectorsService(apis);
  const categories = await service.listCategories();
  assert.equal(categories.length, 2);
  assert.equal(categories[1].categoryCode, 'tools');
  assert.deepEqual(calls.map(([name, params]) => [name, params.page]), [['listCategories', 1], ['listCategories', 2]]);
});

test('category projection stays scope-neutral and never marks served rows as shared', async () => {
  const records = [
    { ...categoryRecord, id: '31', uuid: 'cat-uuid-31', category_code: 'org-owned' },
    { ...categoryRecord, id: '32', uuid: 'cat-uuid-32', category_code: 'tenant-shared', organization_id: '0' },
    { ...categoryRecord, id: '33', uuid: 'cat-uuid-33', category_code: 'platform-shared', tenant_id: '0', organization_id: '0' },
  ];
  const { apis } = createApis({
    listCategories: async () => ({
      items: records,
      pageInfo: { ...pageInfo, totalItems: '3' },
    }),
  });
  const categories = await createEnterpriseAdminConnectorsService(apis).listCategories();
  assert.deepEqual(
    categories.map((entry) => entry.categoryCode),
    ['org-owned', 'tenant-shared', 'platform-shared'],
  );
  for (const entry of categories) {
    assert.equal('shared' in entry, false);
  }
});

test('createServer maps the console command onto the exact generated DTO', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const created = await service.createServer({
    serverKey: 'mcp.gamma',
    name: 'Gamma server',
    transport: 'streamable-http',
    visibility: 'organization',
    categoryCode: 'productivity',
    description: 'Gamma description',
    tags: ['alpha', ' beta ', 'alpha'],
    allowedRoleCodes: ['org_admin', 'org_auditor'],
  });
  assert.deepEqual(calls[0], ['createServer', {
    server_key: 'mcp.gamma',
    name: 'Gamma server',
    transport: 'streamable-http',
    visibility: 'organization',
    category_code: 'productivity',
    description: 'Gamma description',
    tags: ['alpha', 'beta'],
    allowed_role_codes: ['org_admin', 'org_auditor'],
  }]);
  assert.equal(created.name, 'Gamma server');
});

test('updateServer sends the generated update DTO and rejects an empty patch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.updateServer('mcp.alpha', {
    name: 'Alpha updated',
    transport: 'sse',
    visibility: 'public',
    categoryCode: 'tools',
    lifecycleStatus: 'disabled',
    tags: ['one'],
    allowedRoleCodes: ['auditor'],
  });
  assert.deepEqual(calls[0], ['updateServer', 'mcp.alpha', {
    name: 'Alpha updated',
    transport: 'sse',
    visibility: 'public',
    category_code: 'tools',
    lifecycle_status: 'disabled',
    tags: ['one'],
    allowed_role_codes: ['auditor'],
  }]);
  await assert.rejects(service.updateServer('mcp.alpha', {}), EnterpriseAdminConnectorsValidationError);
  // `deleted` is a read-only lifecycle state: commands must reject it
  // before dispatch (the generated DTO enum excludes it).
  await assert.rejects(
    service.updateServer('mcp.alpha', { lifecycleStatus: 'deleted' }),
    EnterpriseAdminConnectorsValidationError,
  );
  assert.equal(calls.length, 1);
});

test('server commands validate contract keys, transports, and role codes before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await assert.rejects(
    service.createServer({ serverKey: 'alpha', name: 'Alpha', transport: 'streamable-http' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.createServer({ serverKey: 'mcp.alpha', name: '   ', transport: 'streamable-http' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.createServer({ serverKey: 'mcp.alpha', name: 'Alpha', transport: 'websocket' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.createServer({ serverKey: 'mcp.alpha', name: 'Alpha', transport: 'http', allowedRoleCodes: ['Not A Role'] }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(service.deleteServer('alpha'), EnterpriseAdminConnectorsValidationError);
  assert.equal(calls.length, 0);
});

test('deleteServer dispatches with the mcp server key', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.deleteServer('mcp.alpha');
  assert.deepEqual(calls, [['deleteServer', 'mcp.alpha']]);
});

test('connector list keeps the numeric server id path and server-side search', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listConnectors('11', { page: 3, pageSize: 8, keyword: ' north ' });
  assert.deepEqual(calls, [['listConnectors', '11', { page: 3, pageSize: 8, q: 'north' }]]);
  assert.equal(result.items[0].connectorKey, 'north');
  assert.equal(result.items[0].serverId, '11');
  assert.equal(result.items[0].endpointUrl, 'https://mcp.example.com/north');
});

test('tool list keeps the server id path, pagination window, and search filter', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listTools({ serverId: '11', page: 2, pageSize: 5, keyword: ' search ' });
  assert.deepEqual(calls, [['listTools', '11', { page: 2, pageSize: 5, q: 'search' }]]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].toolKey, 'north.search');
  assert.equal(result.items[0].name, 'North search');
  assert.equal(result.items[0].serverId, '11');
  assert.equal(result.items[0].connectorId, '21');
  assert.equal(result.items[0].enabled, true);
  assert.equal(result.items[0].lifecycleStatus, 'active');
  assert.equal(result.items[0].riskLevel, 'low');
  assert.equal(result.items[0].requiresApproval, false);
  assert.equal(result.total, 1);
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 20);
});

test('tool list maps the admin includeDisabled switch and keeps the app listing enabled-only', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.listTools({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  assert.deepEqual(calls, [['listTools', '11', { page: 1, pageSize: 5, includeDisabled: true }]]);

  const explicitOff = createApis();
  await createEnterpriseAdminConnectorsService(explicitOff.apis)
    .listTools({ serverId: '11', page: 1, pageSize: 5, includeDisabled: false });
  assert.deepEqual(explicitOff.calls, [['listTools', '11', { page: 1, pageSize: 5, includeDisabled: false }]]);

  const omitted = createApis();
  await createEnterpriseAdminConnectorsService(omitted.apis)
    .listTools({ serverId: '11', page: 1, pageSize: 5 });
  assert.deepEqual(
    omitted.calls,
    [['listTools', '11', { page: 1, pageSize: 5 }]],
    'omitting the switch must leave the app-facing enabled-only query unchanged',
  );
});

test('tool list parses a disabled tool row from the admin listing', async () => {
  const { apis } = createApis({
    listTools: async () => ({
      items: [{ ...toolRecord, id: '42', uuid: 'tool-uuid-42', tool_key: 'north.legacy', enabled: false }],
      pageInfo,
    }),
  });
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listTools({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  assert.equal(result.items[0].toolKey, 'north.legacy');
  assert.equal(result.items[0].enabled, false);
});

test('tool list validates the numeric server id and normalizes SDK failures', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await assert.rejects(
    service.listTools({ serverId: 'mcp.alpha', page: 1, pageSize: 5 }),
    EnterpriseAdminConnectorsValidationError,
  );
  assert.equal(calls.length, 0);

  const { apis: failingApis } = createApis({
    listTools: async () => { throw sdkFailure({ code: 'NOT_FOUND' }); },
  });
  const failingService = createEnterpriseAdminConnectorsService(failingApis);
  await assert.rejects(failingService.listTools({ serverId: '11', page: 1, pageSize: 5 }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminConnectorsServiceError);
    assert.equal(reason.code, 'NOT_FOUND');
    return true;
  });
});

test('resource list keeps the server id path, pagination window, and search filter', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listResources({ serverId: '11', page: 2, pageSize: 5, keyword: ' doc ' });
  assert.deepEqual(calls, [['listResources', '11', { page: 2, pageSize: 5, q: 'doc' }]]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].resourceKey, 'north.docs');
  assert.equal(result.items[0].uri, 'drive://spaces/alpha/nodes/north-docs');
  assert.equal(result.items[0].name, 'North docs');
  assert.equal(result.items[0].serverId, '11');
  assert.equal(result.items[0].connectorId, '21');
  assert.equal(result.items[0].enabled, true);
  assert.equal(result.items[0].lifecycleStatus, 'active');
  assert.equal(result.total, 1);
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 20);
});

test('prompt list keeps the server id path, pagination window, and search filter', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listPrompts({ serverId: '11', page: 2, pageSize: 5, keyword: ' summarize ' });
  assert.deepEqual(calls, [['listPrompts', '11', { page: 2, pageSize: 5, q: 'summarize' }]]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].promptKey, 'north.summarize');
  assert.equal(result.items[0].name, 'North summarize');
  assert.equal(result.items[0].serverId, '11');
  assert.equal(result.items[0].connectorId, '21');
  assert.equal(result.items[0].enabled, true);
  assert.equal(result.items[0].lifecycleStatus, 'active');
});

test('resource and prompt lists map the admin includeDisabled switch and keep the default enabled-only', async () => {
  const on = createApis();
  const onService = createEnterpriseAdminConnectorsService(on.apis);
  await onService.listResources({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  await onService.listPrompts({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  assert.deepEqual(on.calls, [
    ['listResources', '11', { page: 1, pageSize: 5, includeDisabled: true }],
    ['listPrompts', '11', { page: 1, pageSize: 5, includeDisabled: true }],
  ]);

  const explicitOff = createApis();
  const explicitOffService = createEnterpriseAdminConnectorsService(explicitOff.apis);
  await explicitOffService.listResources({ serverId: '11', page: 1, pageSize: 5, includeDisabled: false });
  await explicitOffService.listPrompts({ serverId: '11', page: 1, pageSize: 5, includeDisabled: false });
  assert.deepEqual(explicitOff.calls, [
    ['listResources', '11', { page: 1, pageSize: 5, includeDisabled: false }],
    ['listPrompts', '11', { page: 1, pageSize: 5, includeDisabled: false }],
  ]);

  const omitted = createApis();
  const omittedService = createEnterpriseAdminConnectorsService(omitted.apis);
  await omittedService.listResources({ serverId: '11', page: 1, pageSize: 5 });
  await omittedService.listPrompts({ serverId: '11', page: 1, pageSize: 5 });
  assert.deepEqual(
    omitted.calls,
    [
      ['listResources', '11', { page: 1, pageSize: 5 }],
      ['listPrompts', '11', { page: 1, pageSize: 5 }],
    ],
    'omitting the switch must leave the app-facing enabled-only query unchanged',
  );
});

test('resource and prompt lists parse disabled rows from the admin listing', async () => {
  const { apis } = createApis({
    listResources: async () => ({
      items: [{ ...resourceRecord, id: '52', uuid: 'res-uuid-52', resource_key: 'north.legacy', enabled: false }],
      pageInfo,
    }),
    listPrompts: async () => ({
      items: [{ ...promptRecord, id: '62', uuid: 'prompt-uuid-62', prompt_key: 'north.legacy', enabled: false }],
      pageInfo,
    }),
  });
  const service = createEnterpriseAdminConnectorsService(apis);
  const resources = await service.listResources({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  const prompts = await service.listPrompts({ serverId: '11', page: 1, pageSize: 5, includeDisabled: true });
  assert.equal(resources.items[0].resourceKey, 'north.legacy');
  assert.equal(resources.items[0].enabled, false);
  assert.equal(prompts.items[0].promptKey, 'north.legacy');
  assert.equal(prompts.items[0].enabled, false);
});

test('resource and prompt lists validate the numeric server id and normalize SDK failures', async () => {
  const { apis } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await assert.rejects(
    service.listResources({ serverId: 'mcp.alpha', page: 1, pageSize: 5 }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.listPrompts({ serverId: 'mcp.alpha', page: 1, pageSize: 5 }),
    EnterpriseAdminConnectorsValidationError,
  );

  for (const operation of ['listResources', 'listPrompts']) {
    const { apis: failingApis } = createApis({
      [operation]: async () => { throw sdkFailure({ code: 'NOT_FOUND' }); },
    });
    const failingService = createEnterpriseAdminConnectorsService(failingApis);
    await assert.rejects(failingService[operation]({ serverId: '11', page: 1, pageSize: 5 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminConnectorsServiceError);
      assert.equal(reason.code, 'NOT_FOUND');
      return true;
    });
  }
});

test('upsertConnector maps the generated DTO and enforces transport requirements', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.upsertConnector('11', {
    connectorKey: 'north-http',
    transport: 'http',
    endpointUrl: 'https://mcp.example.com/north',
    authType: 'bearer',
    secretRef: 'secret://mcp/north',
    timeoutMs: 15000,
    argsJson: '{"a":1}',
    envSchemaJson: '{"B":"C"}',
    retryPolicyJson: '{"max":2}',
    publishStatus: 'published',
    lifecycleStatus: 'active',
  });
  assert.deepEqual(calls[0], ['upsertConnector', '11', {
    connector_key: 'north-http',
    transport: 'http',
    endpoint_url: 'https://mcp.example.com/north',
    auth_type: 'bearer',
    secret_ref: 'secret://mcp/north',
    timeout_ms: 15000,
    args_json: '{"a":1}',
    env_schema_json: '{"B":"C"}',
    retry_policy_json: '{"max":2}',
    publish_status: 'published',
    lifecycle_status: 'active',
  }]);

  await assert.rejects(
    service.upsertConnector('11', { connectorKey: 'local', transport: 'stdio' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.upsertConnector('11', { connectorKey: 'remote', transport: 'sse' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.upsertConnector('11', { connectorKey: 'bad', transport: 'http', endpointUrl: 'ftp://example.com' }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.upsertConnector('11', {
      connectorKey: 'bad-json',
      transport: 'http',
      endpointUrl: 'https://example.com/mcp',
      argsJson: '[]',
    }),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    service.upsertConnector('11', {
      connectorKey: 'bad-timeout',
      transport: 'http',
      endpointUrl: 'https://example.com/mcp',
      timeoutMs: 0,
    }),
    EnterpriseAdminConnectorsValidationError,
  );
});

test('deleteConnector dispatches the server id and connector key', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  await service.deleteConnector('11', 'north');
  assert.deepEqual(calls, [['deleteConnector', '11', 'north']]);
  await assert.rejects(service.deleteConnector('11', 'BAD KEY'), EnterpriseAdminConnectorsValidationError);
  await assert.rejects(service.deleteConnector('abc', 'north'), EnterpriseAdminConnectorsValidationError);
});

test('listInvocations filters by server id and maps the audit record', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const result = await service.listInvocations('11', { page: 1, pageSize: 5, keyword: 'tool' });
  assert.deepEqual(calls, [['listInvocations', { page: 1, pageSize: 5, serverId: '11', q: 'tool' }]]);
  assert.equal(result.items[0].invocationKind, 'tool');
  assert.equal(result.items[0].targetKey, 'north.search');
  assert.equal(result.items[0].traceId, 'trace-1');
});

test('invalid SDK record shapes fail with a typed validation error', () => {
  assert.throws(() => parseMcpServer({ ...serverRecord, server_key: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpConnector({ ...connectorRecord, connector_key: undefined }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpServerCategory({ ...categoryRecord, name: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpInvocation({ ...invocationRecord, invoked_at: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpTool({ ...toolRecord, tool_key: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpTool({ ...toolRecord, enabled: 'yes' }), EnterpriseAdminConnectorsValidationError);
  assert.equal(parseMcpServer({ ...serverRecord, id: 11 }).id, '11');
  assert.equal(parseMcpConnector({ ...connectorRecord, id: 21, server_id: 11 }).serverId, '11');
  assert.equal(parseMcpServerCategory({ ...categoryRecord, id: 3, parent_id: 0 }).id, '3');
  assert.equal(parseMcpServerCategory({ ...categoryRecord, id: 3, parent_id: 0 }).parentId, '0');
  assert.equal(parseMcpInvocation({ ...invocationRecord, id: 31, server_id: 11 }).serverId, '11');
  assert.throws(() => parseMcpServer({ ...serverRecord, id: 11.5 }), EnterpriseAdminConnectorsValidationError);
  assert.equal(parseMcpTool({ ...toolRecord, id: 41 }).id, '41');
  assert.throws(() => parseMcpResource({ ...resourceRecord, resource_key: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpResource({ ...resourceRecord, uri: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpResource({ ...resourceRecord, enabled: 'yes' }), EnterpriseAdminConnectorsValidationError);
  assert.equal(parseMcpResource({ ...resourceRecord, id: 51 }).id, '51');
  assert.throws(() => parseMcpPrompt({ ...promptRecord, prompt_key: '' }), EnterpriseAdminConnectorsValidationError);
  assert.throws(() => parseMcpPrompt({ ...promptRecord, enabled: 'yes' }), EnterpriseAdminConnectorsValidationError);
  assert.equal(parseMcpPrompt({ ...promptRecord, id: 61 }).id, '61');
});

test('SDK failures normalize to typed console error codes', async () => {
  const cases = [
    [{ code: 'FORBIDDEN' }, 'PERMISSION_DENIED'],
    [{ httpStatus: 403 }, 'PERMISSION_DENIED'],
    [{ code: 40304 }, 'ORGANIZATION_LOGIN_REQUIRED'],
    [{ code: 'organization_context_required' }, 'ORGANIZATION_LOGIN_REQUIRED'],
    [{ code: 'UNAUTHORIZED' }, 'AUTH_REQUIRED'],
    [{ httpStatus: 401 }, 'AUTH_REQUIRED'],
    [{ code: 'TOKEN_EXPIRED' }, 'AUTH_REQUIRED'],
    [{ code: 'NOT_FOUND' }, 'NOT_FOUND'],
    [{ httpStatus: 404 }, 'NOT_FOUND'],
    [{ code: 'VALIDATION_ERROR' }, 'VALIDATION_FAILED'],
    [{ httpStatus: 400 }, 'VALIDATION_FAILED'],
    [{ httpStatus: 422 }, 'VALIDATION_FAILED'],
    [{ code: 'CONFLICT' }, 'CONFLICT'],
    [{ httpStatus: 409 }, 'CONFLICT'],
    [{ code: 'NETWORK_ERROR' }, 'NETWORK_FAILED'],
    [{ code: 'TIMEOUT' }, 'TIMEOUT'],
    [{ httpStatus: 500 }, 'SERVER_FAILED'],
    [{}, 'SERVER_FAILED'],
  ];
  for (const [properties, code] of cases) {
    const failure = sdkFailure(properties);
    const { apis } = createApis({ listServers: async () => { throw failure; } });
    const service = createEnterpriseAdminConnectorsService(apis);
    await assert.rejects(service.listServers({ page: 1, pageSize: 8 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminConnectorsServiceError);
      assert.equal(reason.code, code);
      assert.equal(reason.cause, failure);
      return true;
    });
  }
});

test('SDK problem details and access-token dispatch failures map to auth/permission codes', async () => {
  const { apis: problemApis } = createApis({ listServers: async () => { throw sdkFailure({ problem: { status: 403 } }); } });
  await assert.rejects(createEnterpriseAdminConnectorsService(problemApis).listServers({ page: 1, pageSize: 8 }), (reason) => {
    assert.equal(reason.code, 'PERMISSION_DENIED');
    return true;
  });
  const { apis: organizationProblemApis } = createApis({
    listServers: async () => { throw sdkFailure({ problem: { status: 403, code: 40304 } }); },
  });
  await assert.rejects(createEnterpriseAdminConnectorsService(organizationProblemApis).listServers({ page: 1, pageSize: 8 }), (reason) => {
    assert.equal(reason.code, 'ORGANIZATION_LOGIN_REQUIRED');
    return true;
  });
  const { apis: tokenApis } = createApis({
    listServers: async () => { throw new Error('non-open-api request requires Access-Token before request dispatch'); },
  });
  await assert.rejects(createEnterpriseAdminConnectorsService(tokenApis).listServers({ page: 1, pageSize: 8 }), (reason) => {
    assert.equal(reason.code, 'AUTH_REQUIRED');
    return true;
  });
});

test('locale catalogs keep identical keys, non-empty copy, and safe formatting', () => {
  assert.deepEqual(Object.keys(connectorsEnUs).sort(), Object.keys(connectorsZhCn).sort());
  for (const [key, value] of Object.entries(connectorsZhCn)) {
    assert.ok(value.trim().length > 0, `empty zh-CN message: ${key}`);
    assert.ok(String(connectorsEnUs[key]).trim().length > 0, `empty en-US message: ${key}`);
  }
  assert.equal(connectorsMessagesFor('zh-CN'), connectorsZhCn);
  assert.equal(connectorsMessagesFor('en-US'), connectorsEnUs);
  assert.notEqual(connectorsZhCn.title, connectorsEnUs.title);
  assert.equal(formatConnectorsMessage('共 {total} 条', { total: 3 }), '共 3 条');
  assert.equal(formatConnectorsMessage('no placeholder', { total: 3 }), 'no placeholder');
});

test('typed errors map to localized copy instead of raw exception messages', () => {
  const expected = {
    AUTH_REQUIRED: 'authRequired',
    ORGANIZATION_LOGIN_REQUIRED: 'organizationLoginRequired',
    PERMISSION_DENIED: 'permissionDenied',
    NOT_FOUND: 'notFound',
    VALIDATION_FAILED: 'validationFailed',
    CONFLICT: 'conflict',
    NETWORK_FAILED: 'networkFailed',
    TIMEOUT: 'timeout',
    SERVER_FAILED: 'serverFailed',
  };
  for (const locale of ['zh-CN', 'en-US']) {
    const messages = connectorsMessagesFor(locale);
    for (const [code, key] of Object.entries(expected)) {
      const reason = new EnterpriseAdminConnectorsServiceError(code, 'raw backend detail', null);
      assert.equal(connectorsErrorMessage(reason, messages), messages[key]);
    }
    assert.equal(connectorsErrorMessage(new Error('raw backend detail'), messages), messages.operationFailed);
    assert.equal(connectorsErrorMessage(new EnterpriseAdminConnectorsValidationError('raw validation detail'), messages), messages.validationFailed);
  }
});

test('contract codes align with the sdkwork-mcp backend contract vocabulary', () => {
  assert.deepEqual([...MCP_TRANSPORTS], ['stdio', 'sse', 'http', 'streamable-http']);
  assert.deepEqual([...MCP_VISIBILITIES], ['private', 'tenant', 'organization', 'public']);
  assert.deepEqual([...MCP_LIFECYCLE_STATUSES], ['draft', 'active', 'disabled', 'archived', 'deleted']);
  assert.deepEqual([...MCP_PUBLISH_STATUSES], ['draft', 'published', 'deprecated']);
  assert.deepEqual([...MCP_AUTH_TYPES], ['none', 'bearer', 'api-key', 'oauth']);
});

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const url = new URL(entry.name, directory);
    if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, directory));
    return /\.tsx?$/u.test(entry.name) ? [url] : [];
  }));
  return nested.flat();
}

test('production source has no raw transport, manual credentials, generated imports, or untranslated Han copy', async () => {
  const sourceRoot = new URL('../src/', import.meta.url);
  const files = await sourceFiles(sourceRoot);
  assert.ok(files.length >= 10, 'expected authored source files to scan');
  for (const file of files) {
    const relative = fileURLToPath(file).replaceAll('\\', '/');
    const source = await readFile(file, 'utf8');
    const isZhCatalog = relative.includes('/src/i18n/zh-CN/');
    assert.doesNotMatch(source, /\bfetch\s*\(/u, `${relative}: raw fetch is forbidden`);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, `${relative}: raw HTTP client is forbidden`);
    assert.doesNotMatch(source, /\bAuthorization\b/u, `${relative}: manual authorization headers are forbidden`);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, `${relative}: local business persistence is forbidden`);
    assert.doesNotMatch(source, /@sdkwork\/mcp-backend-sdk\/(?:generated|src)|generated\/server-openapi/u, `${relative}: generated transport imports are forbidden`);
    assert.doesNotMatch(source, /\/backend\/v3\/api/u, `${relative}: backend URL construction is forbidden`);
    if (!isZhCatalog) {
      assert.doesNotMatch(source, /[\p{Script=Han}]/u, `${relative}: Han copy must live only in the zh-CN catalog`);
    }
  }
});

test('category template catalog and apply dispatch through mcpAdmin categories.templates', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const controller = new AbortController();

  const catalog = await service.listCategoryTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'mcp-general');
  assert.deepEqual(calls[0], ['retrieveCategoryTemplates', { signal: controller.signal }]);

  const applied = await service.applyCategoryTemplate('mcp-general', 'en-US');
  assert.deepEqual(applied, {
    templateCode: 'mcp-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['applyCategoryTemplate', 'mcp-general', { locale: 'en-US' }]);

  await assert.rejects(
    () => service.applyCategoryTemplate('invalid code', 'en-US'),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    () => service.applyCategoryTemplate('mcp-general', 'fr-FR'),
    EnterpriseAdminConnectorsValidationError,
  );
});

test('data template catalog and apply dispatch through mcpAdmin servers.templates', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const controller = new AbortController();

  const catalog = await service.listDataTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'mcp-general');
  assert.equal(catalog.templates[0].requiredCategoryCodes[0], 'mcp-general-office');
  assert.deepEqual(calls[0], ['retrieveDataTemplates', { signal: controller.signal }]);

  const applied = await service.applyDataTemplate('mcp-general', 'en-US');
  assert.deepEqual(applied, {
    templateCode: 'mcp-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['applyDataTemplate', 'mcp-general', { locale: 'en-US' }]);

  await assert.rejects(
    () => service.applyDataTemplate('invalid code', 'en-US'),
    EnterpriseAdminConnectorsValidationError,
  );
  await assert.rejects(
    () => service.applyDataTemplate('mcp-general', 'fr-FR'),
    EnterpriseAdminConnectorsValidationError,
  );
});

test('category CRUD, move, and bulk flips dispatch through mcpAdmin', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);

  const fetched = await service.getCategory('productivity');
  assert.equal(fetched.categoryCode, 'productivity');
  assert.deepEqual(calls[0], ['getCategory', 'productivity']);

  const created = await service.createCategory({
    categoryCode: 'automation',
    name: 'Automation',
    description: 'Automated workflows',
    parentId: '3',
    sortOrder: 5,
    iconRef: 'drive://spaces/alpha/nodes/icon',
    tags: ['flows', 'bots'],
    attributes: { team: 'ops' },
    lifecycleStatus: 'active',
  });
  assert.equal(created.categoryCode, 'automation');
  assert.deepEqual(calls[1], ['upsertCategory', {
    category_code: 'automation',
    name: 'Automation',
    description: 'Automated workflows',
    parent_id: '3',
    sort_order: 5,
    icon_ref: 'drive://spaces/alpha/nodes/icon',
    tags: ['flows', 'bots'],
    attributes: { team: 'ops' },
    lifecycle_status: 'active',
  }]);

  const updated = await service.updateCategory('productivity', { lifecycleStatus: 'disabled' });
  assert.equal(updated.categoryCode, 'productivity');
  assert.deepEqual(calls[2], ['updateCategory', 'productivity', { lifecycle_status: 'disabled' }]);

  await service.moveCategory('productivity', 'down');
  assert.deepEqual(calls[3], ['moveCategory', 'productivity', { direction: 'down' }]);

  const flipped = await service.setCategoriesStatus('disabled');
  assert.deepEqual(flipped, { updatedCount: 2, sourceStatus: 'active', targetStatus: 'disabled' });
  assert.deepEqual(calls[4], ['setCategoriesStatus', { lifecycle_status: 'disabled' }]);

  await service.deleteCategory('productivity');
  assert.deepEqual(calls[5], ['deleteCategory', 'productivity']);

  await assert.rejects(
    () => service.createCategory({ categoryCode: 'Bad Code', name: 'Bad' }),
    /category_code/,
  );
  await assert.rejects(
    () => service.moveCategory('productivity', 'sideways'),
    /direction/,
  );
});

test('tool, resource, and prompt get/upsert/delete dispatch with dotted capability keys', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);

  const tool = await service.upsertTool('11', {
    connectorId: '21',
    toolKey: 'north.lookup',
    name: 'North lookup',
    inputSchemaJson: '{"type":"object"}',
    requiresApproval: true,
    enabled: true,
  });
  assert.equal(tool.toolKey, 'north.lookup');
  assert.deepEqual(calls[0], ['upsertTool', '11', {
    connector_id: '21',
    tool_key: 'north.lookup',
    name: 'North lookup',
    input_schema_json: '{"type":"object"}',
    requires_approval: true,
    enabled: true,
  }]);

  const fetchedTool = await service.getTool('11', 'north.search');
  assert.equal(fetchedTool.toolKey, 'north.search');
  assert.deepEqual(calls[1], ['getTool', '11', 'north.search']);

  await service.deleteTool('11', 'north.search');
  assert.deepEqual(calls[2], ['deleteTool', '11', 'north.search']);

  const resource = await service.upsertResource('11', {
    connectorId: '21',
    resourceKey: 'north.docs',
    uri: 'drive://spaces/alpha/nodes/docs',
    name: 'North docs',
  });
  assert.equal(resource.resourceKey, 'north.docs');
  assert.deepEqual(calls[3], ['upsertResource', '11', {
    connector_id: '21',
    resource_key: 'north.docs',
    uri: 'drive://spaces/alpha/nodes/docs',
    name: 'North docs',
  }]);

  const fetchedResource = await service.getResource('11', 'north.docs');
  assert.equal(fetchedResource.uri, 'drive://spaces/alpha/nodes/north-docs');
  assert.deepEqual(calls[4], ['getResource', '11', 'north.docs']);

  await service.deleteResource('11', 'north.docs');
  assert.deepEqual(calls[5], ['deleteResource', '11', 'north.docs']);

  const prompt = await service.upsertPrompt('11', {
    connectorId: '21',
    promptKey: 'north.summarize',
    name: 'North summarize',
    enabled: false,
  });
  assert.equal(prompt.promptKey, 'north.summarize');
  assert.deepEqual(calls[6], ['upsertPrompt', '11', {
    connector_id: '21',
    prompt_key: 'north.summarize',
    name: 'North summarize',
    enabled: false,
  }]);

  const fetchedPrompt = await service.getPrompt('11', 'north.summarize');
  assert.equal(fetchedPrompt.promptKey, 'north.summarize');
  assert.deepEqual(calls[7], ['getPrompt', '11', 'north.summarize']);

  await service.deletePrompt('11', 'north.summarize');
  assert.deepEqual(calls[8], ['deletePrompt', '11', 'north.summarize']);

  const fetchedConnector = await service.getConnector('11', 'north');
  assert.equal(fetchedConnector.connectorKey, 'north');
  assert.deepEqual(calls[9], ['getConnector', '11', 'north']);
});

test('capability commands reject malformed keys, ids, and JSON before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);
  const isValidation = (error) => error instanceof EnterpriseAdminConnectorsValidationError;

  await assert.rejects(
    () => service.upsertTool('11', { connectorId: '21', toolKey: 'Has Upper', name: 'Bad' }),
    isValidation,
  );
  await assert.rejects(
    () => service.upsertTool('not-an-id', { connectorId: '21', toolKey: 'north.lookup', name: 'Bad' }),
    isValidation,
  );
  await assert.rejects(
    () => service.upsertPrompt('11', { connectorId: '21', promptKey: 'north.summarize', name: 'Bad', argumentsSchemaJson: '[1,2]' }),
    isValidation,
  );
  assert.equal(calls.length, 0);
});

test('server bulk flips, shelves, and visibility policy dispatch through mcpAdmin', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);

  const servers = await service.setServersStatus('active');
  assert.deepEqual(servers, { updatedCount: 5, sourceStatus: 'disabled', targetStatus: 'active' });
  assert.deepEqual(calls[0], ['setServersStatus', { lifecycle_status: 'active' }]);

  const shelves = await service.listFeaturedShelves();
  assert.equal(shelves[0].shelfCode, 'featured-main');
  assert.equal(shelves[0].items[0].itemKey, 'mcp.alpha');
  assert.deepEqual(calls[1], ['listFeaturedShelves', { scope: 'mcp', page: 1, pageSize: 200 }]);

  const upserted = await service.upsertFeaturedShelf({
    shelfCode: 'featured-main',
    kind: 'collection',
    title: 'Featured main v2',
    members: [{ itemKey: 'mcp.alpha', installWithCollection: true }],
  });
  assert.equal(upserted.title, 'Featured main v2');
  assert.equal(calls[2][0], 'upsertFeaturedShelf');
  assert.equal(calls[2][1], 'mcp');
  assert.equal(calls[2][2], 'featured-main');
  assert.deepEqual(calls[2][3].members, [{ itemKey: 'mcp.alpha', installWithCollection: true }]);

  await service.deleteFeaturedShelf('featured-main');
  assert.deepEqual(calls[3], ['deleteFeaturedShelf', 'mcp', 'featured-main']);

  const policy = await service.updateVisibilityPolicy(true);
  assert.equal(policy.version, '10');
  assert.equal(policy.roleRestrictionEnabled, true);
  assert.deepEqual(calls.map((call) => call[0]).slice(4), ['getVisibilityPolicy', 'updateVisibilityPolicy']);
  assert.deepEqual(calls[5][1], { role_restriction_enabled: true, expected_version: '9' });
});

test('MCP shelf edit can personalize its code and remove the old code', async () => {
  const { apis, calls } = createApis({
    listFeaturedShelves: async () => ({ items: [{ ...shelfRecord, shelfCode: 'featured-main' }], pageInfo }),
  });
  const service = createEnterpriseAdminConnectorsService(apis);

  const updated = await service.upsertFeaturedShelf({
    shelfCode: 'featured-team-picks',
    previousShelfCode: 'featured-main',
    kind: 'collection',
    title: 'Team picks',
    members: [{ itemKey: 'mcp.alpha' }],
  });

  assert.equal(updated.shelfCode, 'featured-team-picks');
  assert.deepEqual(calls.map((entry) => entry[0]), ['upsertFeaturedShelf', 'deleteFeaturedShelf']);
  assert.equal(calls[0][2], 'featured-team-picks');
  assert.deepEqual(calls[1], ['deleteFeaturedShelf', 'mcp', 'featured-main']);
});

test('MCP shelf edit refuses a personalized code already used by another shelf', async () => {
  const { apis, calls } = createApis({
    listFeaturedShelves: async () => ({
      items: [
        { ...shelfRecord, shelfCode: 'featured-main' },
        { ...shelfRecord, shelfCode: 'featured-team-picks' },
      ],
      pageInfo,
    }),
  });
  const service = createEnterpriseAdminConnectorsService(apis);

  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      kind: 'collection',
      title: 'Team picks',
      members: [{ itemKey: 'mcp.alpha' }],
    }),
    EnterpriseAdminConnectorsValidationError,
  );
  assert.deepEqual(calls, []);
});

test('public market list and import operations dispatch through generated nested APIs', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminConnectorsService(apis);

  const servers = await service.listPublicMarketServers({ page: 2, pageSize: 8, keyword: ' public ', categoryCode: 'productivity' });
  assert.equal(servers.items[0].serverKey, 'mcp.public');
  assert.equal(servers.items[0].sourceScope, 'tenant');
  assert.deepEqual(calls[0], ['listPublicServers', { page: 2, pageSize: 8, q: 'public', categoryCode: 'productivity' }]);

  const importedServer = await service.importPublicMarketServer('mcp.public');
  assert.equal(importedServer.name, 'Imported public server');
  assert.deepEqual(calls[1], ['importPublicServer', 'mcp.public']);

  const categories = await service.listPublicMarketCategories({ page: 1, pageSize: 10, keyword: ' public ' });
  assert.equal(categories.items[0].categoryCode, 'public-cat');
  assert.equal(categories.items[0].sourceScope, 'tenant');
  assert.deepEqual(calls[2], ['listPublicCategories', { page: 1, pageSize: 10, q: 'public' }]);

  const importedCategory = await service.importPublicMarketCategory('public-cat');
  assert.equal(importedCategory.name, 'Imported public category');
  assert.deepEqual(calls[3], ['importPublicCategory', 'public-cat']);

  const shelves = await service.listPublicMarketFeaturedShelves({ page: 1, pageSize: 10, keyword: ' featured ' });
  assert.equal(shelves.items[0].shelfCode, 'public-featured');
  assert.equal(shelves.items[0].sourceScope, 'tenant');
  assert.deepEqual(calls[4], ['listPublicFeaturedShelves', { scope: 'mcp', page: 1, pageSize: 10, q: 'featured' }]);

  const importedShelf = await service.importPublicMarketFeaturedShelf('public-featured');
  assert.equal(importedShelf.title, 'Imported public featured');
  assert.deepEqual(calls[5], ['importPublicFeaturedShelf', 'public-featured']);

  const publications = await service.listPublicMarketServerPublications();
  assert.deepEqual(publications, ['11']);
  assert.deepEqual(calls[6], ['listPublicServerPublications', { page: 1, pageSize: 100 }]);

  await service.publishPublicMarketServer('mcp.alpha');
  assert.deepEqual(calls[7], ['publishPublicServer', 'mcp.alpha']);

  await service.unpublishPublicMarketServer('mcp.alpha');
  assert.deepEqual(calls[8], ['unpublishPublicServer', 'mcp.alpha']);
});

test('public market imports map conflicts and tenant logins to typed errors', async () => {
  const conflict = sdkFailure({ code: 'CONFLICT' });
  const { apis: conflictApis } = createApis({
    importPublicServer: async () => { throw conflict; },
  });
  await assert.rejects(createEnterpriseAdminConnectorsService(conflictApis).importPublicMarketServer('mcp.public'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminConnectorsServiceError);
    assert.equal(reason.code, 'CONFLICT');
    return true;
  });

  const tenant = sdkFailure({ code: 40304 });
  const { apis: tenantApis } = createApis({
    importPublicCategory: async () => { throw tenant; },
  });
  await assert.rejects(createEnterpriseAdminConnectorsService(tenantApis).importPublicMarketCategory('public-cat'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminConnectorsServiceError);
    assert.equal(reason.code, 'ORGANIZATION_LOGIN_REQUIRED');
    return true;
  });

  const { apis: validationApis } = createApis();
  await assert.rejects(createEnterpriseAdminConnectorsService(validationApis).importPublicMarketServer('Bad Key'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminConnectorsValidationError);
    return true;
  });
});

test('package manifest declares the generated MCP SDK consumer contract', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.name, '@sdkwork/enterprise-admin-pc-admin-connectors');
  assert.equal(manifest.dependencies['@sdkwork/mcp-backend-sdk'], 'workspace:*');
  assert.equal(manifest.dependencies['@sdkwork/enterprise-admin-pc-core'], 'workspace:*');
  assert.equal(manifest.sdkwork.capability, 'admin-connectors');
  assert.equal(manifest.sdkwork.surface, 'backend-admin');
  assert.equal(manifest.exports['.'].import, './src/index.ts');
  assert.equal(manifest.exports['./page'].import, './src/pages/AdminConnectorsPage.tsx');
});
