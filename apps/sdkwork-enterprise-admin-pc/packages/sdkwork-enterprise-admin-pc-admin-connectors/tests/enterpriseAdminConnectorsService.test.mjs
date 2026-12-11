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
  const mcpAdmin = {
    async listServers(params) {
      calls.push(['listServers', params]);
      return { items: [serverRecord], pageInfo };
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
    async listInvocations(params) {
      calls.push(['listInvocations', params]);
      return { items: [invocationRecord], pageInfo };
    },
    ...overrides,
  };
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
