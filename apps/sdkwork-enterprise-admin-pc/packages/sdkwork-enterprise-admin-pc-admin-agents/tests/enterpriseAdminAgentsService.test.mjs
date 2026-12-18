import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import {
  createEnterpriseAdminAgentsService,
  ENTERPRISE_LOCAL_AGENT_ENGINES,
  EnterpriseAdminAgentsServiceError,
  EnterpriseAdminAgentsValidationError,
} from '../src/services/enterpriseAdminAgentsService.ts';

function createAgentRecord(overrides = {}) {
  return {
    id: 'agent-1',
    agentId: 'agent.pc.customer-support.123456789abc',
    code: 'customer-support',
    displayName: '客服助手',
    description: '回答客户问题',
    status: 'active',
    visibility: 'organization',
    version: '3',
    tags: ['support', 'verified'],
    implementationType: 'rig-rust',
    implementationKind: 'typed-local-provider',
    implementationProviderId: 'provider.rig.rust',
    manifest: {
      agent_kind: 'conversation',
      category_code: 'customer-service',
      runtime: {
        family: 'rig',
        engine: 'rig',
      },
      enterprise_admin: {
        webSearch: true,
        vectorMemory: false,
        longTermMemory: true,
        showSuggestedPrompts: false,
        maxTokens: 8192,
      },
      distribution: {
        kind: 'archive',
        format: 'zip',
        driveUri: 'drive://spaces/space-1/nodes/node-1',
        fileName: 'customer-support.zip',
        sizeBytes: '22',
        checksum: 'a'.repeat(64),
        version: '1.2.3',
        entrypoint: 'main.py',
        installMode: 'extract',
      },
      custom_manifest: {
        retained: true,
      },
    },
    managementProfile: {
      name: 'profile-name-is-not-authoritative',
      description: 'profile-description-is-not-authoritative',
      categoryId: 'customer-service',
      avatar: '/avatars/support.png',
      model: 'gpt-4.1',
      systemPrompt: '始终使用中文回答。',
      temperature: 0.4,
      knowledgeBaseIds: ['kb-1'],
      toolIds: ['tool-1', ''],
      skillIds: ['skill-1'],
      welcomeMessage: '请问有什么可以帮您？',
      suggestedPrompts: ['查询订单', ''],
      executionRoute: 'cloud',
      memoryEnabled: false,
      custom_profile: {
        retained: true,
      },
      debugMode: true,
      jsonMode: false,
    },
    updatedAt: '2026-11-28T10:00:00.000Z',
    createdAt: '2026-11-01T09:00:00.000Z',
    ...overrides,
  };
}

function createAgentConfig(overrides = {}) {
  return {
    name: '更新后的助手',
    description: '更新后的说明',
    categoryCode: 'operations',
    avatar: '/avatars/updated.png',
    coverImage: 'drive://spaces/space-2/nodes/cover-1',
    screenshots: ['drive://spaces/space-2/nodes/shot-1'],
    model: 'gpt-5',
    systemPrompt: '先检索知识库再回答。',
    temperature: 0.2,
    knowledgeBaseIds: ['kb-2'],
    knowledgeTopK: 8,
    knowledgeMinScore: 0.4,
    toolIds: ['tool-2'],
    skillIds: ['skill-2'],
    mcpServerKeys: [],
    voiceIds: [],
    memorySpaceId: '',
    welcomeMessage: '欢迎咨询。',
    suggestedPrompts: ['创建工单', '查询状态'],
    tags: ['support', 'verified'],
    allowedRoleCodes: ['ops-role'],
    visibility: 'tenant',
    executionRoute: 'host',
    memoryEnabled: true,
    runtimeEngine: 'openclaw',
    debugMode: true,
    jsonMode: true,
    advanced: {
      webSearch: false,
      vectorMemory: true,
      longTermMemory: false,
      showSuggestedPrompts: true,
      maxTokens: 16384,
    },
    ...overrides,
  };
}

function createCategory(index, overrides = {}) {
  return {
    id: `category-${index}`,
    categoryCode: `category-code-${index}`,
    name: `分类 ${index}`,
    description: '',
    parentId: null,
    sortOrder: index,
    tags: [],
    lifecycleStatus: 'active',
    visible: true,
    iconRef: null,
    attributes: {},
    version: '1',
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createMediaToolEntry(overrides = {}) {
  return {
    toolId: 'media.image.generate',
    category: 'image',
    name: 'image.generate',
    displayName: 'Image generation',
    version: '1.4.0',
    description: 'Generate an image from a text prompt.',
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    sideEffectLevel: 'read-write',
    policyCategories: ['media'],
    timeoutMs: '45000',
    availability: 'available',
    enabled: true,
    saveToDriveDefault: true,
    configured: true,
    ...overrides,
  };
}

function createAuditEvent(overrides = {}) {
  return {
    eventId: 'evt-1',
    eventType: 'agent.updated',
    severity: 'info',
    payload: '{"changed":["displayName"]}',
    occurredAt: '2026-11-28T10:00:00.000Z',
    ...overrides,
  };
}

function createEventStream(events) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function assertIsoTimestamp(value) {
  assert.equal(typeof value, 'string');
  assert.equal(Number.isNaN(Date.parse(value)), false);
}

function createAgentsApis(handlers = {}) {
  const calls = [];
  const record = createAgentRecord();
  const call = (operation, ...args) => calls.push([operation, ...args]);

  const apis = {
    agents: {
      async list(params, options) {
        call('agents.list', params, options);
        return handlers.list
          ? handlers.list(params, options)
          : createPage([record], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      summary: {
        async retrieve(params, options) {
          call('agents.summary.retrieve', params, options);
          return handlers.retrieveSummary
            ? handlers.retrieveSummary(params, options)
            : { total: '57', active: '31', localExecution: '4', archived: '9' };
        },
      },
      async create(body) {
        call('agents.create', body);
        return handlers.create
          ? handlers.create(body)
          : createAgentRecord({
            id: 'agent-created',
            agentId: body.agentId,
            code: body.code,
            displayName: body.displayName,
            description: body.description ?? '',
            visibility: body.visibility,
            tags: body.tags,
            implementationType: body.implementationType,
            implementationKind: body.implementationKind,
            implementationProviderId: body.implementationProviderId,
            manifest: body.manifest,
            managementProfile: body.managementProfile,
            version: '1',
          });
      },
      async retrieve(agentId, options) {
        call('agents.retrieve', agentId, options);
        return handlers.retrieve ? handlers.retrieve(agentId, options) : record;
      },
      async update(agentId, body) {
        call('agents.update', agentId, body);
        return handlers.update
          ? handlers.update(agentId, body)
          : createAgentRecord({
            ...record,
            ...body,
            id: record.id,
            agentId: record.agentId,
            code: record.code,
            version: '4',
            updatedAt: '2026-11-28T10:01:00.000Z',
          });
      },
      async restore(agentId, body) {
        call('agents.restore', agentId, body);
        return handlers.restore
          ? handlers.restore(agentId, body)
          : createAgentRecord({ ...record, status: 'active', version: '5' });
      },
      status: {
        async create(agentId, body) {
          call('agents.status.create', agentId, body);
          return handlers.setStatus
            ? handlers.setStatus(agentId, body)
            : createAgentRecord({ ...record, status: body.targetStatus, version: '4' });
        },
      },
      async bulkStatus(body) {
        call('agents.bulkStatus', body);
        return handlers.bulkStatus
          ? handlers.bulkStatus(body)
          : { items: [], total: 3, succeeded: 2, failed: 1 };
      },
      visibilityPolicy: {
        async retrieve(options) {
          call('agents.visibilityPolicy.retrieve', options);
          return handlers.retrieveVisibilityPolicy
            ? handlers.retrieveVisibilityPolicy(options)
            : { roleRestrictionEnabled: false, version: '4', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' };
        },
        async update(body, options) {
          call('agents.visibilityPolicy.update', body, options);
          return handlers.updateVisibilityPolicy
            ? handlers.updateVisibilityPolicy(body, options)
            : { roleRestrictionEnabled: body.roleRestrictionEnabled, version: '5', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' };
        },
      },
      sessions: {
        async create(agentId, body, options) {
          call('agents.sessions.create', agentId, body, options);
          return handlers.createSession
            ? handlers.createSession(agentId, body, options)
            : { sessionId: 'session-created' };
        },
      },
      turns: {
        async stream(agentId, sessionId, body, streamOptions, options) {
          call('agents.turns.stream', agentId, sessionId, body, streamOptions, options);
          return handlers.stream
            ? handlers.stream(agentId, sessionId, body, streamOptions, options)
            : createEventStream([
              { eventType: 'delta', delta: '你好' },
              { eventType: 'delta', delta: '，有什么可以帮您？' },
            ]);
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
      async update(categoryCode, body, options) {
        call('categories.update', categoryCode, body, options);
        return handlers.upsertCategory
          ? handlers.upsertCategory(categoryCode, body, options)
          : createCategory(0, { categoryCode, name: body.name, lifecycleStatus: body.status ?? 'active', version: '2' });
      },
      async delete(categoryCode, options) {
        call('categories.delete', categoryCode, options);
        return handlers.deleteCategory ? handlers.deleteCategory(categoryCode, options) : undefined;
      },
      async move(categoryCode, body, options) {
        call('categories.move', categoryCode, body, options);
        return handlers.moveCategory ? handlers.moveCategory(categoryCode, body, options) : { accepted: true };
      },
      async bulkStatus(body, options) {
        call('categories.bulkStatus', body, options);
        return handlers.setCategoriesStatus
          ? handlers.setCategoriesStatus(body, options)
          : { updatedCount: 2, sourceStatus: body.targetStatus === 'active' ? 'disabled' : 'active', targetStatus: body.targetStatus };
      },
    },
    tools: {
      async list(options) {
        call('tools.list', options);
        return handlers.listMediaTools ? handlers.listMediaTools(options) : [createMediaToolEntry()];
      },
      async update(toolId, body, options) {
        call('tools.update', toolId, body, options);
        return handlers.updateMediaTool
          ? handlers.updateMediaTool(toolId, body, options)
          : createMediaToolEntry({
            toolId,
            enabled: body.enabled,
            ...(body.saveToDriveDefault === undefined ? {} : { saveToDriveDefault: body.saveToDriveDefault }),
          });
      },
    },
    auditEvents: {
      async list(agentId, params, options) {
        call('auditEvents.list', agentId, params, options);
        return handlers.listAuditEvents
          ? handlers.listAuditEvents(agentId, params, options)
          : {
            items: [createAuditEvent()],
            pageInfo: { mode: 'cursor', pageSize: params?.pageSize, nextCursor: null, totalItems: '1' },
          };
      },
    },
  };

  if (handlers.withSlots) {
    apis.compositionSlots = {
      async list(agentId) {
        call('compositionSlots.list', agentId);
        return handlers.listSlots
          ? handlers.listSlots(agentId)
          : createPage([], { page: 1, pageSize: 20, totalItems: '0' });
      },
      async create(agentId, body) {
        call('compositionSlots.create', agentId, body);
        return { ...body, version: '1' };
      },
      async update(agentId, slotId, body) {
        call('compositionSlots.update', agentId, slotId, body);
        return { slotId, ...body, version: '2' };
      },
      async delete(agentId, slotId) {
        call('compositionSlots.delete', agentId, slotId);
      },
    };
  }

  return { apis, calls };
}

test('agents list maps filters and abort signal while preserving server pagination', async () => {
  const records = [createAgentRecord(), createAgentRecord({ id: 'agent-2', agentId: 'agent-2', code: 'agent-2' })];
  const { apis, calls } = createAgentsApis({
    list: async () => createPage(records, { page: 3, pageSize: 2, totalItems: '5', totalPages: 3 }),
  });
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.list({
    page: 2,
    pageSize: 2,
    keyword: '  客服  ',
    categoryCode: 'customer-service',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], ['agents.list', {
    page: 2,
    pageSize: 2,
    includeDeleted: false,
    q: '客服',
    categoryCode: 'customer-service',
  }, { signal: controller.signal }]);
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 2);
  assert.equal(result.total, 5);
  assert.deepEqual(result.items.map((item) => item.id), ['agent-1', 'agent-2']);

  await service.list({ page: 1, pageSize: 20, keyword: '   ' });
  assert.deepEqual(calls[1], ['agents.list', {
    page: 1,
    pageSize: 20,
    includeDeleted: false,
  }, {}]);
});

test('retrieveAgentSummary maps aggregate counts and forwards the agent list filters', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const summary = await service.retrieveAgentSummary({
    keyword: '  客服  ',
    categoryCode: 'customer-service',
    status: 'active',
    signal: controller.signal,
  });
  assert.deepEqual(summary, { total: 57, active: 31, localExecution: 4, archived: 9 });
  assert.deepEqual(calls[0], [
    'agents.summary.retrieve',
    { q: '客服', categoryCode: 'customer-service', status: 'active' },
    { signal: controller.signal },
  ]);

  await service.retrieveAgentSummary({ keyword: '   ' });
  assert.deepEqual(calls[1], ['agents.summary.retrieve', {}, {}]);
});

test('agents create sends managed identity, category metadata, and conversation defaults', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.create({
    name: '  客服助手  ',
    description: '  回答客户问题  ',
    categoryCode: '  customer-service  ',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'agents.create');
  const body = calls[0][1];
  assert.match(body.agentId, /^agent\.pc\.[a-z0-9-]+\.[a-f0-9]{12}$/u);
  assert.equal(body.code, body.agentId);
  assert.equal(body.displayName, '客服助手');
  assert.equal(body.description, '回答客户问题');
  assert.deepEqual(body.manifest, {
    schema_version: '1.0.0',
    manifest_type: 'agent',
    agent_id: body.agentId,
    name: body.agentId,
    display_name: '客服助手',
    description: '回答客户问题',
    version: '0.1.0',
    domain: 'intelligence',
    required_capabilities: [{ capability_id: 'model.chat' }],
    optional_capabilities: [],
    event_families: ['agent.lifecycle'],
    owner: { name: 'sdkwork' },
    status: 'active',
    agent_kind: 'conversation',
    runtime: {
      family: 'rig',
      engine: 'rig',
      implementation_kind: 'typed-local-provider',
      implementation_type: 'rig-rust',
      provider_id: 'provider.rig.rust',
      capabilities: ['model.chat', 'tool.invoke', 'knowledge.retrieve', 'memory.retrieve', 'session.resume'],
    },
    category_code: 'customer-service',
    enterprise_admin: {},
  });
  assert.deepEqual(body.managementProfile, {
    categoryId: 'customer-service',
    model: '',
    systemPrompt: '',
    suggestedPrompts: [],
  });
  assert.equal(body.implementationType, 'rig-rust');
  assert.equal(body.implementationKind, 'typed-local-provider');
  assert.equal(body.implementationProviderId, 'provider.rig.rust');
  assert.equal(body.visibility, 'private');
  assert.deepEqual(body.tags, ['customer-service']);
  assert.deepEqual(body.allowedRoleCodes, []);
  assertIsoTimestamp(body.requestedAt);
  assert.equal(result.agentId, body.agentId);
  assert.equal(result.name, '客服助手');
  assert.equal(result.kind, 'conversation');
  assert.equal(result.visibility, 'private');
  assert.equal(result.config.categoryCode, 'customer-service');
});

test('local execution creation carries the default archive distribution', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await service.create({ name: '本地执行助手', kind: 'local-execution' });

  const body = calls[0][1];
  assert.equal(body.manifest.agent_kind, 'local-execution');
  assert.deepEqual(body.manifest.required_capabilities, []);
  assert.equal(body.implementationType, 'custom');
  assert.equal(body.implementationKind, 'process-adapter');
  assert.equal(body.implementationProviderId, 'provider.harness.local');
  assert.equal(body.managementProfile.executionRoute, 'host');
  assert.deepEqual(body.manifest.distribution, {
    kind: 'archive',
    format: 'zip',
    archiveRef: 'archive.sdkwork.openclaw',
    version: '1.0.0',
    entrypoint: 'openclaw/manifest.json',
    installMode: 'extract',
    checksum: null,
  });
});

test('agents create omits empty category metadata and normalizes an absent description', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await service.create({ name: ' Minimal Agent ', categoryCode: '   ' });

  const body = calls[0][1];
  assert.equal(body.description, null);
  assert.equal(body.visibility, 'private');
  assert.deepEqual(body.tags, []);
  assert.equal('category_code' in body.manifest, false);
  assert.deepEqual(body.managementProfile, { model: '', systemPrompt: '', suggestedPrompts: [] });
});

test('agents retrieve projects the SDK DTO and forwards the abort signal', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.retrieve('agent-1', controller.signal);

  assert.deepEqual(calls[0], ['agents.retrieve', 'agent-1', { signal: controller.signal }]);
  assert.deepEqual(result, {
    id: 'agent-1',
    agentId: 'agent.pc.customer-support.123456789abc',
    code: 'customer-support',
    name: '客服助手',
    description: '回答客户问题',
    kind: 'conversation',
    implementationType: 'rig-rust',
    implementationKind: 'typed-local-provider',
    implementationProviderId: 'provider.rig.rust',
    status: 'active',
    visibility: 'organization',
    version: '3',
    tags: ['support', 'verified'],
    manifest: createAgentRecord().manifest,
    managementProfile: createAgentRecord().managementProfile,
    config: {
      name: '客服助手',
      description: '回答客户问题',
      categoryCode: 'customer-service',
      avatar: '/avatars/support.png',
      coverImage: '',
      screenshots: [],
      model: 'gpt-4.1',
      systemPrompt: '始终使用中文回答。',
      temperature: 0.4,
      knowledgeBaseIds: ['kb-1'],
      knowledgeTopK: null,
      knowledgeMinScore: null,
      toolIds: ['tool-1'],
      skillIds: ['skill-1'],
      mcpServerKeys: [],
      voiceIds: [],
      memorySpaceId: '',
      welcomeMessage: '请问有什么可以帮您？',
      suggestedPrompts: ['查询订单'],
      tags: ['support', 'verified'],
      allowedRoleCodes: [],
      visibility: 'organization',
      executionRoute: 'cloud',
      memoryEnabled: false,
      runtimeEngine: 'rig',
      debugMode: true,
      jsonMode: false,
      advanced: {
        webSearch: true,
        vectorMemory: false,
        longTermMemory: true,
        showSuggestedPrompts: false,
        maxTokens: 8192,
      },
    },
    updatedAt: '2026-11-28T10:00:00.000Z',
    createdAt: '2026-11-01T09:00:00.000Z',
    localPackage: {
      kind: 'archive',
      format: 'zip',
      driveUri: 'drive://spaces/space-1/nodes/node-1',
      fileName: 'customer-support.zip',
      sizeBytes: '22',
      checksum: 'a'.repeat(64),
      version: '1.2.3',
      entrypoint: 'main.py',
      installMode: 'extract',
    },
  });
});

test('agents update retrieves first and preserves extra fields while applying explicit distribution', async () => {
  const base = createAgentRecord();
  const current = createAgentRecord({
    ...base,
    implementationType: 'custom',
    implementationKind: 'process-adapter',
    implementationProviderId: 'provider.harness.local',
    manifest: {
      ...base.manifest,
      agent_kind: 'local-execution',
      runtime: { family: 'harness', engine: 'openclaw' },
    },
  });
  const { apis, calls } = createAgentsApis({ retrieve: async () => current });
  const service = createEnterpriseAdminAgentsService(apis);
  const localPackage = {
    kind: 'archive',
    format: 'zip',
    driveUri: 'drive://spaces/space-9/nodes/node-9',
    fileName: 'updated-agent.zip',
    sizeBytes: '2048',
    checksum: 'b'.repeat(64),
    version: '2.0.0',
    entrypoint: 'agent.py',
    installMode: 'extract',
  };
  const config = createAgentConfig();

  const result = await service.update('agent-1', { config, expectedVersion: '3', localPackage });

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.retrieve', 'agents.update']);
  assert.deepEqual(calls[0], ['agents.retrieve', 'agent-1', undefined]);
  assert.equal(calls[1][1], 'agent-1');
  const body = calls[1][2];
  assert.equal(body.displayName, config.name);
  assert.equal(body.description, config.description);
  assert.equal(body.expectedVersion, '3');
  assert.equal(body.visibility, 'tenant');
  assert.deepEqual(body.tags, ['support', 'verified', 'operations']);
  assert.deepEqual(body.manifest.custom_manifest, { retained: true });
  assert.equal(body.manifest.agent_id, current.agentId);
  assert.equal(body.manifest.name, current.agentId);
  assert.equal(body.manifest.display_name, config.name);
  assert.equal(body.manifest.description, config.description);
  assert.equal(body.manifest.agent_kind, 'local-execution');
  assert.equal(body.manifest.category_code, 'operations');
  assert.deepEqual(body.manifest.runtime, {
    family: 'harness',
    engine: 'openclaw',
    protocol: 'harness.agent.runtime.v1',
    implementation_kind: 'process-adapter',
    implementation_type: 'custom',
    provider_id: 'provider.harness.local',
    capabilities: ['tool.invoke', 'shell.exec', 'file.read', 'file.write', 'process.manage', 'session.resume'],
  });
  assert.deepEqual(body.manifest.distribution, localPackage);
  assert.deepEqual(body.manifest.enterprise_admin, config.advanced);
  assert.deepEqual(body.managementProfile.custom_profile, { retained: true });
  assert.equal(body.managementProfile.categoryId, 'operations');
  assert.equal(body.managementProfile.avatar, config.avatar);
  assert.equal(body.managementProfile.model, config.model);
  assert.equal(body.managementProfile.systemPrompt, config.systemPrompt);
  assert.equal(body.managementProfile.temperature, config.temperature);
  assert.deepEqual(body.managementProfile.knowledgeBaseIds, ['kb-2']);
  assert.deepEqual(body.managementProfile.toolIds, ['tool-2']);
  assert.deepEqual(body.managementProfile.skillIds, ['skill-2']);
  assert.equal(body.managementProfile.welcomeMessage, config.welcomeMessage);
  assert.deepEqual(body.managementProfile.suggestedPrompts, ['创建工单', '查询状态']);
  assert.equal(body.managementProfile.executionRoute, 'host');
  assert.equal(body.managementProfile.memoryEnabled, true);
  assert.equal(body.managementProfile.debugMode, true);
  assert.equal(body.managementProfile.jsonMode, true);
  assert.equal(body.managementProfile.coverImage, config.coverImage);
  assert.deepEqual(body.managementProfile.screenshots, config.screenshots);
  assert.deepEqual(body.allowedRoleCodes, ['ops-role']);
  assertIsoTimestamp(body.requestedAt);
  assert.deepEqual(result.localPackage, localPackage);

  await service.update('agent-1', { config, expectedVersion: '3' });
  assert.deepEqual(calls[3][2].manifest.distribution, current.manifest.distribution);
});

test('agents archive uses the status command rather than a delete operation', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.archive('agent-1', '3');

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.status.create']);
  assert.equal(calls[0][1], 'agent-1');
  assert.equal(calls[0][2].targetStatus, 'archived');
  assert.equal(calls[0][2].expectedVersion, '3');
  assertIsoTimestamp(calls[0][2].requestedAt);
  assert.equal(result.status, 'archived');
  assert.equal(result.version, '4');
});

test('agents restore sends the expected version to the restore operation', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.restore('agent-1', '4');

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.restore']);
  assert.equal(calls[0][1], 'agent-1');
  assert.equal(calls[0][2].expectedVersion, '4');
  assertIsoTimestamp(calls[0][2].requestedAt);
  assert.equal(result.status, 'active');
});

test('agents setStatus sends active and disabled through the status command', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const active = await service.setStatus('agent-1', 'active', '4');
  const disabled = await service.setStatus('agent-1', 'disabled', '5');

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.status.create', 'agents.status.create']);
  assert.deepEqual(calls.map((call) => [call[1], call[2].targetStatus, call[2].expectedVersion]), [
    ['agent-1', 'active', '4'],
    ['agent-1', 'disabled', '5'],
  ]);
  assertIsoTimestamp(calls[0][2].requestedAt);
  assertIsoTimestamp(calls[1][2].requestedAt);
  assert.equal(active.status, 'active');
  assert.equal(disabled.status, 'disabled');
});

test('agents listCategories loads every page and projects category DTOs', async () => {
  const firstPage = Array.from({ length: 200 }, (_, index) => createCategory(index));
  const lastCategory = createCategory(200, {
    parentId: 'category-0',
    sortOrder: 999,
    lifecycleStatus: 'disabled',
  });
  const { apis, calls } = createAgentsApis({
    listCategories: async (params) => createPage(
      params.page === 1 ? firstPage : [lastCategory],
      { page: params.page, pageSize: params.pageSize, totalItems: '201' },
    ),
  });
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.listCategories(controller.signal);

  assert.equal(result.length, 201);
  assert.deepEqual(result[0], {
    id: 'category-0',
    code: 'category-code-0',
    name: '分类 0',
    description: '',
    parentId: null,
    sortOrder: 0,
    iconRef: null,
    tags: [],
    attributes: {},
    status: 'active',
    active: true,
    version: '1',
  });
  assert.deepEqual(result[200], {
    id: 'category-200',
    code: 'category-code-200',
    name: '分类 200',
    description: '',
    parentId: 'category-0',
    sortOrder: 999,
    iconRef: null,
    tags: [],
    attributes: {},
    status: 'disabled',
    active: false,
    version: '1',
  });
  assert.deepEqual(calls, [
    ['categories.list', { page: 1, pageSize: 200 }, { signal: controller.signal }],
    ['categories.list', { page: 2, pageSize: 200 }, { signal: controller.signal }],
  ]);
});

test('agents category CRUD, move, and bulk flips dispatch through agentCategories', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const created = await service.createCategory('education-k12', {
    name: 'K12 education',
    description: 'Compulsory education agents',
    parentId: null,
    sortOrder: 10,
    tags: ['school'],
    attributes: { level: 'basic' },
    status: 'active',
  });
  assert.equal(created.code, 'education-k12');
  assert.deepEqual(calls[0].slice(0, 3), ['categories.update', 'education-k12', {
    name: 'K12 education',
    description: 'Compulsory education agents',
    parentId: null,
    sortOrder: 10,
    tags: ['school'],
    attributes: { level: 'basic' },
    status: 'active',
  }]);

  const updated = await service.updateCategory('education-k12', {
    name: 'K12 education',
    sortOrder: 20,
    status: 'disabled',
    expectedVersion: '2',
  });
  assert.equal(updated.code, 'education-k12');
  assert.deepEqual(calls[1].slice(0, 3), ['categories.update', 'education-k12', {
    name: 'K12 education',
    sortOrder: 20,
    status: 'disabled',
    expectedVersion: '2',
  }]);

  await service.moveCategory('education-k12', 'down');
  assert.deepEqual(calls[2].slice(0, 3), ['categories.move', 'education-k12', { direction: 'down' }]);

  const flipped = await service.setCategoriesStatus('disabled');
  assert.deepEqual(flipped, { updatedCount: 2, sourceStatus: 'active', targetStatus: 'disabled' });
  assert.deepEqual(calls[3].slice(0, 2), ['categories.bulkStatus', { targetStatus: 'disabled' }]);

  await service.deleteCategory('education-k12');
  assert.deepEqual(calls[4].slice(0, 2), ['categories.delete', 'education-k12']);

  await assert.rejects(
    () => service.createCategory('Bad Code', { name: 'Bad' }),
    /category code/,
  );
  await assert.rejects(
    () => service.moveCategory('education-k12', 'sideways'),
    /direction/,
  );
});

test('agents uploadLocalPackage returns canonical Drive identity, SHA256, and ZIP metadata', async () => {
  const uploadCalls = [];
  const uploadPort = {
    async uploadAttachment(input, options) {
      uploadCalls.push([input, options]);
      return {
        uploadItemId: 'upload-1',
        uploadSessionId: 'upload-session-1',
        nodeId: 'node-9',
        spaceId: 'space-4',
      };
    },
  };
  const bytes = Uint8Array.from([0x50, 0x4b, 0x05, 0x06, ...Array(18).fill(0)]);
  const file = new File([bytes], 'agent.ZIP', { type: 'application/zip' });
  const { apis } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis, uploadPort);
  const controller = new AbortController();

  const result = await service.uploadLocalPackage('agent-1', file, controller.signal);

  assert.equal(uploadCalls.length, 1);
  assert.deepEqual(uploadCalls[0][0], {
    file,
    fileName: 'agent.ZIP',
    contentType: 'application/zip',
    appResourceType: 'agent-package',
    appResourceId: 'agent-1',
    scene: 'agent-package',
    source: 'enterprise-admin',
  });
  assert.deepEqual(uploadCalls[0][1], { signal: controller.signal });
  assert.deepEqual(result, {
    kind: 'archive',
    format: 'zip',
    driveUri: 'drive://spaces/space-4/nodes/node-9',
    fileName: 'agent.ZIP',
    sizeBytes: '22',
    checksum: sha256(bytes),
    version: '1.0.0',
    installMode: 'extract',
  });
  assert.match(result.checksum, /^[a-f0-9]{64}$/u);
});

test('agents uploadLocalPackage rejects non-ZIP files before Drive dispatch', async () => {
  const uploadCalls = [];
  const uploadPort = {
    async uploadAttachment(input) {
      uploadCalls.push(input);
      return { uploadItemId: 'unused', uploadSessionId: 'unused', nodeId: 'unused', spaceId: 'unused' };
    },
  };
  const { apis } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis, uploadPort);
  const file = new File(['not a zip archive'], 'agent.tar.gz', { type: 'application/gzip' });

  await assert.rejects(service.uploadLocalPackage('agent-1', file), EnterpriseAdminAgentsValidationError);
  assert.equal(uploadCalls.length, 0);
});

test('agents preview creates a session, disables streaming, and returns delta text', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.preview('agent-1', '  查询订单  ', undefined, controller.signal);

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.sessions.create', 'agents.turns.stream']);
  assert.equal(calls[0][1], 'agent-1');
  const sessionBody = calls[0][2];
  assert.equal(sessionBody.sessionKind, 'assistant');
  assert.equal(sessionBody.entrySurface, 'api');
  assert.equal(sessionBody.sourceModule, 'enterprise-admin');
  assert.equal(sessionBody.title, 'Agent preview');
  assert.match(sessionBody.idempotencyKey, /^[a-f0-9-]{36}$/u);
  assert.equal(sessionBody.payloadHash, sha256('agent-1'));
  assertIsoTimestamp(sessionBody.requestedAt);
  assert.deepEqual(calls[0][3], { signal: controller.signal });
  assert.equal(calls[1][1], 'agent-1');
  assert.equal(calls[1][2], 'session-created');
  assert.equal(calls[1][3].content, '  查询订单  ');
  assert.equal(calls[1][3].contentType, 'text/plain');
  assert.equal(calls[1][3].turnMode, 'interactive');
  assert.match(calls[1][3].idempotencyKey, /^[a-f0-9-]{36}$/u);
  assert.notEqual(calls[1][3].idempotencyKey, sessionBody.idempotencyKey);
  assert.equal(calls[1][3].payloadHash, sha256('  查询订单  '));
  assertIsoTimestamp(calls[1][3].requestedAt);
  assert.deepEqual(calls[1][4], { stream: false });
  assert.deepEqual(calls[1][5], { signal: controller.signal });
  assert.deepEqual(result, { sessionId: 'session-created', text: '你好，有什么可以帮您？' });
});

test('agents preview reuses an existing session and reads completion output', async () => {
  const { apis, calls } = createAgentsApis({
    stream: async () => createEventStream([{
      eventType: 'completion',
      response: {
        data: {
          item: {
            items: [
              { kind: 'user_input', content: '忽略用户输入' },
              { kind: 'assistant_output', content: '第一段' },
              { kind: 'assistant_output' },
              { kind: 'assistant_output', content: '第二段' },
            ],
          },
        },
      },
    }]),
  });
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.preview('agent-1', '继续', 'session-existing');

  assert.deepEqual(calls.map(([operation]) => operation), ['agents.turns.stream']);
  assert.equal(calls[0][2], 'session-existing');
  assert.deepEqual(calls[0][4], { stream: false });
  assert.deepEqual(calls[0][5], undefined);
  assert.deepEqual(result, { sessionId: 'session-existing', text: '第一段第二段' });
});

test('media tools list projects the directory and forwards the abort signal', async () => {
  const { apis, calls } = createAgentsApis({
    listMediaTools: async () => [
      createMediaToolEntry(),
      createMediaToolEntry({
        toolId: 'media.video.generate',
        category: 'video',
        name: 'video.generate',
        displayName: 'Video generation',
        version: undefined,
        description: undefined,
        sideEffectLevel: undefined,
        timeoutMs: undefined,
        saveToDriveDefault: undefined,
        configured: undefined,
      }),
    ],
  });
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.listMediaTools(controller.signal);

  assert.deepEqual(calls[0], ['tools.list', { signal: controller.signal }]);
  assert.deepEqual(result[0], {
    toolId: 'media.image.generate',
    category: 'image',
    name: 'image.generate',
    displayName: 'Image generation',
    version: '1.4.0',
    description: 'Generate an image from a text prompt.',
    enabled: true,
    saveToDriveDefault: true,
    configured: true,
    sideEffectLevel: 'read-write',
    timeoutMs: 45000,
  });
  assert.deepEqual(result[1], {
    toolId: 'media.video.generate',
    category: 'video',
    name: 'video.generate',
    displayName: 'Video generation',
    version: null,
    description: '',
    enabled: true,
    saveToDriveDefault: false,
    configured: false,
    sideEffectLevel: null,
    timeoutMs: null,
  });

  await service.listMediaTools();
  assert.deepEqual(calls[1], ['tools.list', undefined]);
});

test('media tools list rejects malformed directory entries instead of fabricating them', async () => {
  const { apis } = createAgentsApis({
    listMediaTools: async () => [
      createMediaToolEntry(),
      createMediaToolEntry({ displayName: '' }),
    ],
  });
  const service = createEnterpriseAdminAgentsService(apis);

  await assert.rejects(service.listMediaTools(), EnterpriseAdminAgentsValidationError);

  const { apis: notBooleanApis } = createAgentsApis({ listMediaTools: async () => [createMediaToolEntry({ enabled: 'true' })] });
  await assert.rejects(createEnterpriseAdminAgentsService(notBooleanApis).listMediaTools(), EnterpriseAdminAgentsValidationError);

  const { apis: notListApis } = createAgentsApis({ listMediaTools: async () => ({ items: [] }) });
  await assert.rejects(createEnterpriseAdminAgentsService(notListApis).listMediaTools(), EnterpriseAdminAgentsValidationError);
});

test('media tool update sends only provided configuration fields and maps the response', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const disabled = await service.updateMediaTool('  media.image.generate  ', { enabled: false });

  assert.deepEqual(calls[0], ['tools.update', 'media.image.generate', { enabled: false }, undefined]);
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.saveToDriveDefault, true);

  await service.updateMediaTool('media.image.generate', { enabled: true, saveToDriveDefault: false });
  assert.deepEqual(calls[1][2], { enabled: true, saveToDriveDefault: false });
  assert.equal(calls[1][3], undefined);
});

test('media tool update rejects a blank tool id and a non-boolean enabled flag before dispatch', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await assert.rejects(service.updateMediaTool('   ', { enabled: true }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.updateMediaTool('media.image.generate', { enabled: 'false' }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.updateMediaTool('media.image.generate', { enabled: true, saveToDriveDefault: 'no' }), EnterpriseAdminAgentsValidationError);
  assert.equal(calls.length, 0);
});

test('audit events map a cursor page with total and forward trimmed filters', async () => {
  const { apis, calls } = createAgentsApis({
    listAuditEvents: async () => ({
      items: [
        createAuditEvent(),
        createAuditEvent({ eventId: 'evt-2', eventType: 'agent.status_changed', severity: 'warning' }),
      ],
      pageInfo: { mode: 'cursor', pageSize: 20, nextCursor: 'cursor-2', totalItems: '42' },
    }),
  });
  const service = createEnterpriseAdminAgentsService(apis);
  const controller = new AbortController();

  const result = await service.listAuditEvents('  agent-1  ', {
    cursor: '  cursor-1  ',
    pageSize: 20,
    action: '  updated  ',
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-29T23:59:59.000Z',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], ['auditEvents.list', 'agent-1', {
    cursor: 'cursor-1',
    pageSize: 20,
    action: 'updated',
    from_: '2026-11-01T00:00:00.000Z',
    to: '2026-11-29T23:59:59.000Z',
  }, { signal: controller.signal }]);
  assert.deepEqual(result, {
    items: [
      { eventId: 'evt-1', eventType: 'agent.updated', severity: 'info', payload: '{"changed":["displayName"]}', occurredAt: '2026-11-28T10:00:00.000Z' },
      { eventId: 'evt-2', eventType: 'agent.status_changed', severity: 'warning', payload: '{"changed":["displayName"]}', occurredAt: '2026-11-28T10:00:00.000Z' },
    ],
    nextCursor: 'cursor-2',
    total: 42,
  });
});

test('audit events omit absent filters, default the total to null, and accept a root cursor', async () => {
  const { apis, calls } = createAgentsApis({
    listAuditEvents: async () => ({ items: [], pageInfo: { mode: 'cursor' }, nextCursor: 'root-cursor' }),
  });
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.listAuditEvents('agent-1', { action: '   ' });

  assert.deepEqual(calls[0], ['auditEvents.list', 'agent-1', {}, undefined]);
  assert.deepEqual(result, { items: [], nextCursor: 'root-cursor', total: null });
});

test('audit events reject an invalid scope, page size, action, or timestamp before dispatch', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await assert.rejects(service.listAuditEvents('   ', { pageSize: 20 }), EnterpriseAdminAgentsValidationError);
  for (const pageSize of [0, 201, 1.5]) {
    await assert.rejects(service.listAuditEvents('agent-1', { pageSize }), EnterpriseAdminAgentsValidationError);
  }
  await assert.rejects(service.listAuditEvents('agent-1', { action: 'unknown_action' }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listAuditEvents('agent-1', { from: '2026-11-01' }), EnterpriseAdminAgentsValidationError);
  await assert.rejects(service.listAuditEvents('agent-1', { to: 'not-a-timestamp' }), EnterpriseAdminAgentsValidationError);
  assert.equal(calls.length, 0);
});

test('audit events reject malformed rows and pagination metadata', async () => {
  const serviceFor = (page) => createEnterpriseAdminAgentsService(createAgentsApis({ listAuditEvents: async () => page }).apis);

  await assert.rejects(serviceFor({ items: [{ ...createAuditEvent(), eventId: '' }], pageInfo: { mode: 'cursor' } }).listAuditEvents('agent-1', {}), EnterpriseAdminAgentsValidationError);
  await assert.rejects(serviceFor({ items: [{ ...createAuditEvent(), occurredAt: '' }], pageInfo: { mode: 'cursor' } }).listAuditEvents('agent-1', {}), EnterpriseAdminAgentsValidationError);
  await assert.rejects(serviceFor({ items: 'not-a-list', pageInfo: { mode: 'cursor' } }).listAuditEvents('agent-1', {}), EnterpriseAdminAgentsValidationError);
  await assert.rejects(serviceFor({ items: [], pageInfo: { mode: 'cursor', totalItems: 'many' } }).listAuditEvents('agent-1', {}), EnterpriseAdminAgentsValidationError);
  await assert.rejects(serviceFor({ items: [], pageInfo: { mode: 'cursor', nextCursor: 42 } }).listAuditEvents('agent-1', {}), EnterpriseAdminAgentsValidationError);
});

test('media tool and audit event operations map 403 and 404 through the typed service error', async () => {
  const forbidden = Object.assign(new Error('forbidden'), { httpStatus: 403 });
  const missing = Object.assign(new Error('missing'), { code: 'NOT_FOUND' });

  const permissionService = createEnterpriseAdminAgentsService(createAgentsApis({
    listMediaTools: async () => { throw forbidden; },
    listAuditEvents: async () => { throw forbidden; },
  }).apis);
  await assert.rejects(permissionService.listMediaTools(), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
    assert.equal(reason.code, 'PERMISSION_DENIED');
    assert.equal(reason.cause, forbidden);
    return true;
  });
  await assert.rejects(permissionService.listAuditEvents('agent-1', {}), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
    assert.equal(reason.code, 'PERMISSION_DENIED');
    assert.equal(reason.cause, forbidden);
    return true;
  });

  const missingService = createEnterpriseAdminAgentsService(createAgentsApis({
    updateMediaTool: async () => { throw missing; },
  }).apis);
  await assert.rejects(missingService.updateMediaTool('media.image.generate', { enabled: true }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
    assert.equal(reason.code, 'NOT_FOUND');
    assert.equal(reason.cause, missing);
    return true;
  });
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
    name: '404',
    reason: Object.assign(new Error('missing'), { code: 'NOT_FOUND' }),
    code: 'NOT_FOUND',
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
];

for (const errorCase of serviceErrorCases) {
  test(`agents service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createAgentsApis({
      list: async () => { throw errorCase.reason; },
    });
    const service = createEnterpriseAdminAgentsService(apis);

    await assert.rejects(service.list({ page: 1, pageSize: 20 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.equal(reason.message.length > 0, true);
      return true;
    });
  });
}

test('agents bulkSetStatus scopes by category and parses outcome counts', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.bulkSetStatus({ targetStatus: 'disabled', categoryCode: 'customer-service' });

  assert.deepEqual(result, { total: 3, succeeded: 2, failed: 1 });
  assert.equal(calls[0][0], 'agents.bulkStatus');
  assert.equal(calls[0][1].targetStatus, 'disabled');
  assert.equal(calls[0][1].categoryCode, 'customer-service');
  assertIsoTimestamp(calls[0][1].requestedAt);
});

test('agents visibility policy update reads the current version before dispatch', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  const current = await service.retrieveVisibilityPolicy();
  assert.equal(current.roleRestrictionEnabled, false);
  assert.equal(current.version, '4');

  const updated = await service.updateVisibilityPolicy(true);
  assert.equal(updated.roleRestrictionEnabled, true);
  assert.equal(updated.version, '5');
  assert.deepEqual(calls.map((call) => call[0]), [
    'agents.visibilityPolicy.retrieve',
    'agents.visibilityPolicy.retrieve',
    'agents.visibilityPolicy.update',
  ]);
  assert.deepEqual(calls[2][1], { roleRestrictionEnabled: true, expectedVersion: '4' });
});

test('agents bulkSetStatus rejects malformed outcome counts', async () => {
  const { apis } = createAgentsApis({
    bulkStatus: async () => ({ items: [], total: 'x', succeeded: 1, failed: 0 }),
  });
  const service = createEnterpriseAdminAgentsService(apis);

  await assert.rejects(
    service.bulkSetStatus({ targetStatus: 'active' }),
    (reason) => reason instanceof EnterpriseAdminAgentsValidationError,
  );
});

test('agent categories expose the full enterprise administration surface', async () => {
  const { apis } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  assert.equal(typeof service.listCategories, 'function');
  assert.equal(typeof service.createCategory, 'function');
  assert.equal(typeof service.updateCategory, 'function');
  assert.equal(typeof service.deleteCategory, 'function');
  assert.equal(typeof service.moveCategory, 'function');
  assert.equal(typeof service.setCategoriesStatus, 'function');
});

test('agents create uses the chosen local engine runtime and archive descriptor', async () => {
  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await service.create({ name: '代码助手', kind: 'local-execution', categoryCode: 'local-execution', runtimeEngine: 'codex' });

  const body = calls[0][1];
  assert.equal(body.manifest.runtime.engine, 'codex');
  assert.equal(body.manifest.runtime.implementation_kind, 'protocol-adapter');
  assert.equal(body.manifest.distribution.archiveRef, 'archive.sdkwork.codex-cli');
  assert.equal(body.manifest.distribution.entrypoint, 'codex/manifest.json');
  assert.equal(body.implementationKind, 'protocol-adapter');
});

test('agents create uses the DeepSeek Harness engine runtime and archive descriptor', async () => {
  const engine = ENTERPRISE_LOCAL_AGENT_ENGINES.find((candidate) => candidate.id === 'deepseek-harness');
  assert.ok(engine, 'the local engine catalog must offer DeepSeek Harness');
  assert.equal(engine.label, 'DeepSeek Harness');

  const { apis, calls } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis);

  await service.create({ name: 'DeepSeek 助手', kind: 'local-execution', categoryCode: 'local-execution', runtimeEngine: 'deepseek-harness' });

  const body = calls[0][1];
  assert.equal(body.manifest.runtime.engine, 'deepseek-harness');
  assert.equal(body.manifest.runtime.implementation_kind, 'protocol-adapter');
  assert.equal(body.manifest.distribution.archiveRef, 'archive.sdkwork.deepseek-harness');
  assert.equal(body.manifest.distribution.entrypoint, 'deepseek-harness/manifest.json');
  assert.equal(body.implementationKind, 'protocol-adapter');
});

test('agents update syncs memory, knowledge policy, and MCP composition slots', async () => {
  const { apis, calls } = createAgentsApis({ withSlots: true });
  const service = createEnterpriseAdminAgentsService(apis);
  const config = createAgentConfig({
    memorySpaceId: 'space-9',
    mcpServerKeys: ['mcp.search'],
    knowledgeTopK: 4,
    knowledgeMinScore: 0.25,
  });

  const result = await service.update('agent-1', { config, expectedVersion: '3' });

  const slotCreates = calls.filter(([operation]) => operation === 'compositionSlots.create');
  const byKind = new Map(slotCreates.map(([, , body]) => [body.slotKind, body]));
  assert.equal(byKind.get('memory').slotId, 'slot.agent.memory');
  assert.equal(byKind.get('memory').targetRef, 'space-9');
  assert.equal(byKind.get('mcp').targetRef, 'mcp.search');
  assert.deepEqual(JSON.parse(byKind.get('knowledge').policyJson), { topK: 4, minScore: 0.25 });
  assert.equal(result.config.memorySpaceId, 'space-9');
  assert.deepEqual(result.config.mcpServerKeys, ['mcp.search']);
  assert.equal(result.config.knowledgeTopK, 4);
});

test('agents retrieve projects memory, MCP, and retrieval settings from slots', async () => {
  const { apis } = createAgentsApis({
    withSlots: true,
    listSlots: async () => createPage([
      { slotId: 'slot.agent.memory', slotKind: 'memory', targetModule: 'memory', targetRef: 'space-7', enabled: true, policyJson: '{}' },
      { slotId: 'slot.mcp.mcp.search', slotKind: 'mcp', targetModule: 'mcp', targetRef: 'mcp.search', enabled: true, policyJson: '{}' },
      { slotId: 'slot.kb.space.kb-1', slotKind: 'knowledge', targetModule: 'knowledgebase', targetRef: 'kb.space.kb-1', enabled: true, policyJson: '{"topK":3,"minScore":0.5}' },
    ], { page: 1, pageSize: 20, totalItems: '3' }),
  });
  const service = createEnterpriseAdminAgentsService(apis);

  const result = await service.retrieve('agent-1');

  assert.equal(result.config.memorySpaceId, 'space-7');
  assert.deepEqual(result.config.mcpServerKeys, ['mcp.search']);
  assert.equal(result.config.knowledgeTopK, 3);
  assert.equal(result.config.knowledgeMinScore, 0.5);
});

test('agents uploadLocalPackage validates the shared archive rule and reports progress', async () => {
  const progressRatios = [];
  const uploadPort = {
    async uploadAttachment(input, options) {
      options.onProgress({ uploadedBytes: 512, totalBytes: 1024, uploadedPartsCount: 1, totalParts: 2, status: 'uploading' });
      return { uploadItemId: 'up-1', uploadSessionId: 'us-1', nodeId: 'node-1', spaceId: 'space-1' };
    },
  };
  const { apis } = createAgentsApis();
  const service = createEnterpriseAdminAgentsService(apis, uploadPort);

  const packaged = await service.uploadLocalPackage('agent-1', new File(['x'], 'agent.zip', { type: 'application/zip' }), undefined, (ratio) => progressRatios.push(ratio));
  assert.equal(packaged.driveUri, 'drive://spaces/space-1/nodes/node-1');
  assert.deepEqual(progressRatios, [0.5]);

  await assert.rejects(
    service.uploadLocalPackage('agent-1', new File([], 'empty.zip')),
    (reason) => reason instanceof EnterpriseAdminAgentsValidationError,
  );
  await assert.rejects(
    service.uploadLocalPackage('agent-1', new File(['x'], 'agent.tar')),
    (reason) => reason instanceof EnterpriseAdminAgentsValidationError,
  );
});
