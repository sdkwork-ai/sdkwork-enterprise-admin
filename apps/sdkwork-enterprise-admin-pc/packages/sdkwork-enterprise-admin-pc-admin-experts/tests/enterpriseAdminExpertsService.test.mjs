import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test, { mock } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createEnterpriseAdminExpertsService,
  ENTERPRISE_EXPERT_LOCAL_ENGINES,
  EnterpriseAdminExpertsServiceError,
  EnterpriseAdminExpertsValidationError,
} from '../src/services/enterpriseAdminExpertsService.ts';

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function buildExpertZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBytes = encoder.encode(name);
    const raw = encoder.encode(content);
    const local = new Uint8Array(30 + nameBytes.length + raw.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint32(18, raw.length, true);
    localView.setUint32(22, raw.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(raw, 30 + nameBytes.length);
    localParts.push(local);
    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint32(20, raw.length, true);
    centralView.setUint32(24, raw.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, centralParts.length, true);
  eocdView.setUint16(10, centralParts.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);
  const output = new Uint8Array(offset + centralSize + eocd.length);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return new Blob([output], { type: 'application/zip' });
}

function createExpertRecord(overrides = {}) {
  return {
    slug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    name: '界面设计师',
    nameEn: 'Interface designer',
    description: '设计界面与视觉系统。',
    descriptionEn: 'Designs interfaces and visual systems.',
    emoji: '🎨',
    divisionCode: 'design',
    tags: ['界面', '视觉'],
    usageCount: 12345,
    badgeCode: 'leader',
    sortOrder: 3,
    publishedAt: '2026-11-19T16:00:00Z',
    ...overrides,
  };
}

function createDivisionRecord(overrides = {}) {
  return {
    code: 'expert-design',
    name: '设计',
    nameEn: 'Design',
    sortOrder: 10,
    expertCount: 2,
    ...overrides,
  };
}

function createDivisionCategoryRecord(overrides = {}) {
  return {
    id: '9001',
    uuid: 'uuid-category-9001',
    tenantId: '100001',
    organizationId: '200001',
    categoryCode: 'expert-design',
    name: '设计',
    description: null,
    parentId: null,
    sortOrder: 10,
    iconRef: null,
    tags: [],
    attributes: {},
    lifecycleStatus: 'active',
    version: '3',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

function createTeamRecord(overrides = {}) {
  return {
    teamId: 'team-product',
    divisionCode: 'design',
    avatarUri: 'drive://spaces/space-1/nodes/avatar-1',
    name: '产品评审团',
    description: '评审产品方案。',
    tags: ['产品'],
    goal: '给出评审结论。',
    constraints: 'Only review.',
    deliveryRequirements: '一份结论。',
    examples: ['评审这份方案。'],
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    coordinatorPrompt: '',
    allowedRoleCodes: ['org_admin'],
    locale: 'zh-CN',
    members: [
      {
        expertSlug: 'design-ui',
        expertAgentId: 'agent.expert.design-ui',
        duty: '体验',
        instructions: '检查流程。',
      },
    ],
    ...overrides,
  };
}

function createShelfRecord(overrides = {}) {
  return {
    id: 'shelf-1',
    uuid: 'uuid-shelf-1',
    shelfCode: 'collection-main',
    scope: 'expert',
    kind: 'collection',
    title: 'Featured main',
    description: 'Main shelf.',
    titleLocales: {},
    descriptionLocales: {},
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
    version: '3',
    items: [{
      itemKey: 'agent.expert.design-ui',
      sortOrder: 0,
      installWithCollection: true,
      displayName: null,
      displayDescription: null,
    }],
    ...overrides,
  };
}

function createPersonaRecord(overrides = {}) {
  return {
    expertSlug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    locale: 'zh-CN',
    persona: '# 界面设计师',
    contentSha256: 'a'.repeat(64),
    ...overrides,
  };
}

function createExpertDetailRecord(overrides = {}) {
  return {
    ...createExpertRecord(),
    persona: '# 界面设计师',
    personaLocale: 'zh-CN',
    personaLocales: ['zh-CN', 'en-US'],
    contentSha256: 'b'.repeat(64),
    ...overrides,
  };
}

function createCollectionRecord(overrides = {}) {
  return {
    collectionCode: 'market-featured',
    name: '精选专家',
    nameEn: 'Featured experts',
    description: '编辑精选的专家合集。',
    descriptionEn: 'Editorial expert picks.',
    coverKey: 'market-featured',
    sortOrder: 5,
    experts: [
      {
        expertSlug: 'design-ui',
        expertAgentId: 'agent.expert.design-ui',
        label: '界面设计师',
        labelEn: 'Interface designer',
      },
    ],
    ...overrides,
  };
}

function createPage(items, pageInfo) {
  return { items, pageInfo };
}

function createExpertsApis(handlers = {}) {
  const calls = [];
  const call = (operation, ...args) => calls.push([operation, ...args]);

  const apis = {
    experts: {
      async list(params, options) {
        call('experts.list', params, options);
        return handlers.list
          ? handlers.list(params, options)
          : createPage([createExpertRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async retrieve(slug, params, options) {
        call('experts.retrieve', slug, params, options);
        return handlers.retrieve ? handlers.retrieve(slug, params, options) : createExpertDetailRecord();
      },
      summary: {
        async retrieve(params, options) {
          call('experts.summary.retrieve', params, options);
          return handlers.retrieveSummary
            ? handlers.retrieveSummary(params, options)
            : { total: '57', featured: '9' };
        },
      },
      divisions: {
        async list(params, options) {
          call('experts.divisions.list', params, options);
          return handlers.listDivisions
            ? handlers.listDivisions(params, options)
            : createPage([createDivisionRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
      },
      public: {
        async list(params, options) {
          call('experts.public.list', params, options);
          return handlers.listPublicExperts
            ? handlers.listPublicExperts(params, options)
            : createPage([createExpertRecord({ slug: 'public-expert' })], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async import(slug, options) {
          call('experts.public.import', slug, options);
          return handlers.importPublicExpert
            ? handlers.importPublicExpert(slug, options)
            : createExpertRecord({ slug: `${slug}-org-77`, agentId: `agent.expert.${slug}-org-77` });
        },
        async publish(slug, options) {
          call('experts.public.publish', slug, options);
          return handlers.publishPublicExpert
            ? handlers.publishPublicExpert(slug, options)
            : {
              sourceSlug: slug,
              sourceAgentId: `agent.expert.${slug}`,
              publicSlug: `${slug}-public-77`,
              publicAgentId: `agent.expert.${slug}-public-77`,
            };
        },
        async unpublish(slug, options) {
          call('experts.public.unpublish', slug, options);
          return handlers.unpublishPublicExpert
            ? handlers.unpublishPublicExpert(slug, options)
            : { accepted: true };
        },
        publications: {
          async list(params, options) {
            call('experts.public.publications.list', params, options);
            return handlers.listPublicExpertPublications
              ? handlers.listPublicExpertPublications(params, options)
              : createPage([{
                sourceSlug: 'org-expert',
                sourceAgentId: 'agent.expert.org-expert',
                publicSlug: 'org-expert-public-77',
                publicAgentId: 'agent.expert.org-expert-public-77',
              }], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
          },
        },
      },
    },
    agentCategories: {
      async list(params, options) {
        call('agentCategories.list', params, options);
        return handlers.listAgentCategories
          ? handlers.listAgentCategories(params, options)
          : createPage([], { page: params.page, pageSize: params.pageSize, totalItems: '0' });
      },
      async update(categoryCode, body, options) {
        call('agentCategories.update', categoryCode, body, options);
        return handlers.upsertAgentCategory
          ? handlers.upsertAgentCategory(categoryCode, body, options)
          : createDivisionCategoryRecord({ categoryCode, name: body.name, sortOrder: body.sortOrder ?? 0, lifecycleStatus: body.status ?? 'active', version: '4' });
      },
      async delete(categoryCode, options) {
        call('agentCategories.delete', categoryCode, options);
        return handlers.deleteAgentCategory ? handlers.deleteAgentCategory(categoryCode, options) : undefined;
      },
      public: {
        async list(params, options) {
          call('agentCategories.public.list', params, options);
          return handlers.listPublicCategories
            ? handlers.listPublicCategories(params, options)
            : createPage([createDivisionCategoryRecord({ categoryCode: 'expert-public' })], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async import(categoryCode, options) {
          call('agentCategories.public.import', categoryCode, options);
          return handlers.importPublicCategory
            ? handlers.importPublicCategory(categoryCode, options)
            : createDivisionCategoryRecord({ categoryCode, name: 'Imported public category' });
        },
      },
      templates: {
        async retrieve(options) {
          call('agentCategories.templates.retrieve', options);
          return handlers.retrieveCategoryTemplates
            ? handlers.retrieveCategoryTemplates(options)
            : {
                catalogVersion: '2026.12.1',
                updatedAt: '2026-12-25T00:00:00Z',
                industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
                templates: [{
                  templateCode: 'experts-general',
                  industryCode: 'general',
                  industryName: '通用企业',
                  industryNameEn: 'General Enterprise',
                  name: '通用企业专家分类模板',
                  nameEn: 'General Enterprise Expert Taxonomy',
                  description: 'Expert taxonomy.',
                  descriptionEn: 'Expert taxonomy.',
                  version: '1.0.0',
                  sortOrder: 10,
                  quickStart: false,
                  nodeCount: 1,
                  maxDepth: 1,
                  nodes: [{ code: 'expert-general-management', parentCode: null, name: '管理', nameEn: 'Management', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
                }],
              };
        },
        async apply(templateCode, body, options) {
          call('agentCategories.templates.apply', templateCode, body, options);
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
    },
    expertDataTemplates: {
      async retrieve(options) {
        call('expertDataTemplates.retrieve', options);
        return handlers.retrieveDataTemplates
          ? handlers.retrieveDataTemplates(options)
          : {
              catalogVersion: '2026.12.1',
              updatedAt: '2026-12-25T00:00:00Z',
              industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
              templates: [{
                templateCode: 'experts-general',
                industryCode: 'general',
                industryName: '通用企业',
                industryNameEn: 'General Enterprise',
                name: '通用企业专家数据模板',
                nameEn: 'General Enterprise Expert Data',
                description: 'Experts data.',
                descriptionEn: 'Experts data.',
                version: '1.0.0',
                sortOrder: 10,
                quickStart: false,
                requiredCategoryCodes: ['expert-general-management'],
                itemCount: 1,
                items: [{
                  itemCode: 'expert-general-management-advisor',
                  categoryCode: 'expert-general-management',
                  name: '管理顾问',
                  nameEn: 'Management advisor',
                  description: 'Management advisor.',
                  descriptionEn: 'Management advisor.',
                  tags: [],
                  sortOrder: 10,
                }],
              }],
            };
      },
      async apply(templateCode, body, options) {
        call('expertDataTemplates.apply', templateCode, body, options);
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
    expertTeams: {
      async list(params, options) {
        call('expertTeams.list', params, options);
        return handlers.listTeams
          ? handlers.listTeams(params, options)
          : createPage([createTeamRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
      async create(body, params, options) {
        call('expertTeams.create', body, params, options);
        return handlers.createTeam
          ? handlers.createTeam(body, params, options)
          : createTeamRecord({ ...body, members: body.members.map((member) => ({ ...member, expertAgentId: `agent.expert.${member.expertSlug}` })) });
      },
      async retrieve(teamId, params, options) {
        call('expertTeams.retrieve', teamId, params, options);
        return handlers.retrieveTeam ? handlers.retrieveTeam(teamId, params, options) : createTeamRecord();
      },
      async update(teamId, body, params, options) {
        call('expertTeams.update', teamId, body, params, options);
        return handlers.updateTeam
          ? handlers.updateTeam(teamId, body, params, options)
          : createTeamRecord({ teamId, name: body.name, avatarUri: body.avatarUri ?? null, members: body.members.map((member) => ({ ...member, expertAgentId: `agent.expert.${member.expertSlug}` })) });
      },
      async delete(teamId, options) {
        call('expertTeams.delete', teamId, options);
        return handlers.deleteTeam ? handlers.deleteTeam(teamId, options) : undefined;
      },
    },
    expertTeamRoles: {
      async update(teamId, body, params, options) {
        call('expertTeamRoles.update', teamId, body, params, options);
        return handlers.updateTeamRoles
          ? handlers.updateTeamRoles(teamId, body, params, options)
          : createTeamRecord({ teamId, allowedRoleCodes: body.allowedRoleCodes });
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
            : createPage([createShelfRecord({ shelfCode: 'collection-public', title: 'Public shelf' })], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
        },
        async import(shelfCode, options) {
          call('featuredShelves.public.import', shelfCode, options);
          return handlers.importPublicFeaturedShelf
            ? handlers.importPublicFeaturedShelf(shelfCode, options)
            : createShelfRecord({ shelfCode, title: 'Imported public shelf' });
        },
      },
    },
    expertPersonas: {
      async list(params, options) {
        call('expertPersonas.list', params, options);
        return handlers.listPersonas
          ? handlers.listPersonas(params, options)
          : createPage([createPersonaRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
    },
    expertCollections: {
      async list(params, options) {
        call('expertCollections.list', params, options);
        return handlers.listCollections
          ? handlers.listCollections(params, options)
          : createPage([createCollectionRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' });
      },
    },
    managedAgents: {
      async create(body) {
        call('agents.create', body);
        return handlers.createAgent
          ? handlers.createAgent(body)
          : { agentId: body.agentId, code: body.code, displayName: body.displayName, description: body.description, manifest: body.manifest, managementProfile: body.managementProfile, version: '1', status: 'draft', visibility: body.visibility, tags: body.tags, allowedRoleCodes: [] };
      },
      async retrieve(agentId) {
        call('agents.retrieve', agentId);
        return handlers.retrieveAgent
          ? handlers.retrieveAgent(agentId)
          : { agentId, displayName: 'Growth expert', description: 'Grows things.', manifest: { domain: 'experts', manifest_type: 'agent', expert: { slug: 'growth-expert', division_code: 'design', emoji: '', persona_locales: [] }, category_code: 'expert-design' }, managementProfile: { categoryId: 'expert-design' }, version: '4', status: 'active', visibility: 'tenant', tags: ['expert'], allowedRoleCodes: [] };
      },
      async update(agentId, body) {
        call('agents.update', agentId, body);
        return handlers.updateAgent ? handlers.updateAgent(agentId, body) : { agentId, version: '5' };
      },
      status: {
        async create(agentId, body) {
          call('agents.status.create', agentId, body);
          return handlers.createAgentStatus
            ? handlers.createAgentStatus(agentId, body)
            : { agentId, version: '2', status: body.targetStatus };
        },
      },
      tools: {
        async list(options) {
          call('agents.tools.list', options);
          return handlers.listMediaTools
            ? handlers.listMediaTools(options)
            : [{ toolId: 'tool.web', displayName: 'Web search', description: 'Search the web' }];
        },
      },
      sessions: {
        async create(agentId, body, options) {
          call('agents.sessions.create', agentId, body, options);
          return handlers.createAgentSession
            ? handlers.createAgentSession(agentId, body, options)
            : { sessionId: 'session-1' };
        },
      },
      turns: {
        async stream(agentId, sessionId, body, params, options) {
          call('agents.turns.stream', agentId, sessionId, body, params, options);
          if (handlers.streamAgentTurn) {
            return handlers.streamAgentTurn(agentId, sessionId, body, params, options);
          }
          return (async function* streamTurn() {
            yield { eventType: 'text_delta', delta: 'Hello ' };
            yield { eventType: 'text_delta', delta: 'there' };
          })();
        },
      },
      compositionSlots: {
        async list(agentId) {
          call('agents.compositionSlots.list', agentId);
          return handlers.listCompositionSlots
            ? handlers.listCompositionSlots(agentId)
            : createPage([], { page: 1, pageSize: 50, totalItems: '0' });
        },
        async create(agentId, body) {
          call('agents.compositionSlots.create', agentId, body);
          return handlers.createCompositionSlot
            ? handlers.createCompositionSlot(agentId, body)
            : {
                slotId: body.slotId,
                agentId,
                slotKind: body.slotKind,
                targetModule: body.targetModule,
                targetRef: body.targetRef,
                priority: body.priority,
                enabled: body.enabled,
                policyJson: body.policyJson,
              };
        },
        async update(agentId, slotId, body) {
          call('agents.compositionSlots.update', agentId, slotId, body);
          return handlers.updateCompositionSlot
            ? handlers.updateCompositionSlot(agentId, slotId, body)
            : { slotId, agentId, ...body };
        },
        async delete(agentId, slotId) {
          call('agents.compositionSlots.delete', agentId, slotId);
          return handlers.deleteCompositionSlot ? handlers.deleteCompositionSlot(agentId, slotId) : undefined;
        },
      },
    },
    visibilityPolicy: {
      async retrieve(options) {
        call('visibilityPolicy.retrieve', options);
        return handlers.retrieveVisibilityPolicy
          ? handlers.retrieveVisibilityPolicy(options)
          : { roleRestrictionEnabled: false, version: '7', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' };
      },
      async update(body, options) {
        call('visibilityPolicy.update', body, options);
        return handlers.updateVisibilityPolicy
          ? handlers.updateVisibilityPolicy(body, options)
          : { roleRestrictionEnabled: body.roleRestrictionEnabled, version: '8', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' };
      },
    },
    usage: {
      summary: {
        async retrieve(params, options) {
          call('usage.summary.retrieve', params, options);
          if (handlers.usageSummary) return handlers.usageSummary(params, options);
          return {
            turnCount: '50',
            sessionCount: '9',
            inputTokens: '100',
            outputTokens: '40',
            cachedTokens: '0',
            totalTokens: '140',
            groups: [
              { key: 'agent.expert.design-ui', label: 'agent.expert.design-ui', turnCount: '42', sessionCount: '7', inputTokens: '90', outputTokens: '30', cachedTokens: '0', totalTokens: '120' },
              { key: 'agent.other-thing', label: 'agent.other-thing', turnCount: '8', sessionCount: '2', inputTokens: '10', outputTokens: '10', cachedTokens: '0', totalTokens: '20' },
            ],
          };
        },
      },
      exports: {
        async create(body, options) {
          call('usage.exports.create', body, options);
          if (handlers.usageExport) return handlers.usageExport(body, options);
          return { csv: 'turn_id,agent_id\nturn-1,agent.expert.design-ui\n', rowCount: '42', truncated: false };
        },
      },
    },
  };

  return { apis, calls };
}

test('listExperts maps keyword, division, abort signal, and server pagination', async () => {
  const records = [
    createExpertRecord(),
    createExpertRecord({
      slug: 'engineering-api',
      agentId: 'agent.expert.engineering-api',
      name: '接口工程师',
      divisionCode: 'engineering',
      tags: [],
      badgeCode: null,
      publishedAt: null,
    }),
  ];
  const { apis, calls } = createExpertsApis({
    list: async () => createPage(records, { page: 3, pageSize: 2, totalItems: '5', totalPages: 3 }),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listExperts({
    page: 2,
    pageSize: 2,
    keyword: '  design  ',
    divisionCode: 'expert-design',
    signal: controller.signal,
  });

  assert.deepEqual(calls[0], [
    'experts.list',
    { page: 2, pageSize: 2, q: 'design', division: 'expert-design' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result.items[0], {
    slug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    name: '界面设计师',
    nameEn: 'Interface designer',
    description: '设计界面与视觉系统。',
    descriptionEn: 'Designs interfaces and visual systems.',
    emoji: '🎨',
    divisionCode: 'design',
    tags: ['界面', '视觉'],
    usageCount: 12345,
    badgeCode: 'leader',
    sortOrder: 3,
    publishedAt: '2026-11-19T16:00:00Z',
  });
  assert.deepEqual(result.items[1], {
    slug: 'engineering-api',
    agentId: 'agent.expert.engineering-api',
    name: '接口工程师',
    nameEn: 'Interface designer',
    description: '设计界面与视觉系统。',
    descriptionEn: 'Designs interfaces and visual systems.',
    emoji: '🎨',
    divisionCode: 'engineering',
    tags: [],
    usageCount: 12345,
    badgeCode: null,
    sortOrder: 3,
    publishedAt: null,
  });
  assert.deepEqual(result.items.map((item) => item.slug), ['design-ui', 'engineering-api']);
  assert.equal(result.total, 5);
  assert.equal(result.page, 3);
  assert.equal(result.pageSize, 2);

  await service.listExperts({ page: 1, pageSize: 8, keyword: '   ' });
  assert.deepEqual(calls[1], ['experts.list', { page: 1, pageSize: 8 }, undefined]);
});

test('retrieveExpertSummary maps aggregate counts and forwards the expert list filters', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const summary = await service.retrieveExpertSummary({
    keyword: '  design  ',
    divisionCode: 'expert-design',
    signal: controller.signal,
  });
  assert.deepEqual(summary, { total: 57, featured: 9 });
  assert.deepEqual(calls[0], [
    'experts.summary.retrieve',
    { q: 'design', division: 'expert-design' },
    { signal: controller.signal },
  ]);

  await service.retrieveExpertSummary({ keyword: '   ', divisionCode: '   ' });
  assert.deepEqual(calls[1], ['experts.summary.retrieve', {}, undefined]);
});

test('listDivisions walks every server page and projects the console division view', async () => {
  const firstPage = Array.from({ length: 200 }, (_, index) => createDivisionRecord({
    code: `expert-division-${index}`,
    name: `Division ${index}`,
  }));
  const lastDivision = createDivisionRecord({
    code: 'expert-data',
    name: '数据',
    sortOrder: 30,
    expertCount: 9,
  });
  const { apis, calls } = createExpertsApis({
    listDivisions: async (params) => createPage(
      params.page === 1 ? firstPage : [lastDivision],
      { page: params.page, pageSize: params.pageSize, totalItems: '201' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listDivisions(controller.signal);

  assert.equal(result.length, 201);
  assert.deepEqual(result[0], {
    code: 'expert-division-0',
    name: 'Division 0',
    nameEn: 'Design',
    sortOrder: 10,
    expertCount: 2,
  });
  assert.deepEqual(result[200], {
    code: 'expert-data',
    name: '数据',
    nameEn: 'Design',
    sortOrder: 30,
    expertCount: 9,
  });
  assert.deepEqual(calls, [
    ['experts.divisions.list', { page: 1, pageSize: 200 }, { signal: controller.signal }],
    ['experts.divisions.list', { page: 2, pageSize: 200 }, { signal: controller.signal }],
  ]);
});

test('expert category template catalog and apply dispatch through agentCategories.templates', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const catalog = await service.listCategoryTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'experts-general');
  assert.deepEqual(calls[0], ['agentCategories.templates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyCategoryTemplate('experts-general', 'zh-CN');
  assert.deepEqual(applied, {
    templateCode: 'experts-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['agentCategories.templates.apply', 'experts-general', { locale: 'zh-CN' }, undefined]);

  await assert.rejects(
    () => service.applyCategoryTemplate('invalid code', 'zh-CN'),
    EnterpriseAdminExpertsValidationError,
  );
  await assert.rejects(
    () => service.applyCategoryTemplate('experts-general', 'fr-FR'),
    EnterpriseAdminExpertsValidationError,
  );
});

test('expert data template catalog and apply dispatch through expertDataTemplates', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const catalog = await service.listDataTemplates(controller.signal);
  assert.equal(catalog.catalogVersion, '2026.12.1');
  assert.equal(catalog.templates[0].templateCode, 'experts-general');
  assert.equal(catalog.templates[0].requiredCategoryCodes[0], 'expert-general-management');
  assert.deepEqual(calls[0], ['expertDataTemplates.retrieve', { signal: controller.signal }]);

  const applied = await service.applyDataTemplate('experts-general', 'zh-CN');
  assert.deepEqual(applied, {
    templateCode: 'experts-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  });
  assert.deepEqual(calls[1], ['expertDataTemplates.apply', 'experts-general', { locale: 'zh-CN' }, undefined]);

  await assert.rejects(
    () => service.applyDataTemplate('invalid code', 'zh-CN'),
    EnterpriseAdminExpertsValidationError,
  );
  await assert.rejects(
    () => service.applyDataTemplate('experts-general', 'fr-FR'),
    EnterpriseAdminExpertsValidationError,
  );
});

test('listDivisionCategories merges catalog divisions with tenant expert-* categories', async () => {
  const { apis, calls } = createExpertsApis({
    listAgentCategories: async (params) => createPage([
      createDivisionCategoryRecord({ categoryCode: 'expert-design', name: '设计（企业）', version: '7' }),
      createDivisionCategoryRecord({ id: '9002', categoryCode: 'expert-growth', name: '成长', lifecycleStatus: 'disabled', sortOrder: 20, version: '2' }),
      createDivisionCategoryRecord({ id: '9003', categoryCode: 'support-only', name: 'Support', sortOrder: 30 }),
    ], { page: params.page, pageSize: params.pageSize, totalItems: '3' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.listDivisionCategories();

  assert.equal(calls[0][0], 'experts.divisions.list');
  assert.equal(calls[1][0], 'agentCategories.list');
  assert.equal(result.length, 2);
  const design = result.find((row) => row.code === 'design');
  assert.equal(design.source, 'tenant');
  assert.equal(design.name, '设计');
  assert.equal(design.nameEn, 'Design');
  assert.equal(design.expertCount, 2);
  assert.equal(design.version, '7');
  assert.equal(design.status, 'active');
  const growth = result.find((row) => row.code === 'growth');
  assert.equal(growth.source, 'tenant');
  assert.equal(growth.status, 'disabled');
  assert.equal(growth.nameEn, '成长');
  assert.equal(growth.expertCount, null);
});

test('division create, toggle update, and deletes dispatch through agentCategories', async () => {
  const { apis, calls } = createExpertsApis({
    listAgentCategories: async (params) => createPage([createDivisionCategoryRecord()], { page: params.page, pageSize: params.pageSize, totalItems: '1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.createDivisionCategory({ code: 'growth', name: '成长', sortOrder: 20, status: 'active' });
  assert.equal(created.categoryCode, 'expert-growth');
  assert.deepEqual(calls[0].slice(0, 3), ['agentCategories.update', 'expert-growth', { name: '成长', sortOrder: 20, status: 'active' }]);

  const updated = await service.updateDivisionCategory('design', {
    name: '设计',
    sortOrder: 10,
    status: 'disabled',
    expectedVersion: '3',
  });
  assert.equal(updated.code, 'design');
  assert.deepEqual(calls[1].slice(0, 3), ['agentCategories.update', 'expert-design', { name: '设计', sortOrder: 10, status: 'disabled', expectedVersion: '3' }]);

  await service.deleteDivisionCategory('design');
  const deleteCall = calls.find((entry) => entry[0] === 'agentCategories.delete');
  assert.deepEqual(deleteCall.slice(0, 2), ['agentCategories.delete', 'expert-design']);
});

test('deleting a platform-only division writes the tenant archived override', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await service.deleteDivisionCategory('design');

  const upsert = calls.find((entry) => entry[0] === 'agentCategories.update');
  assert.deepEqual(upsert.slice(0, 3), ['agentCategories.update', 'expert-design', { name: '设计', sortOrder: 10, status: 'archived' }]);
  assert.equal(calls.some((entry) => entry[0] === 'agentCategories.delete'), false);
});

test('moving a division swaps sort orders through category upserts', async () => {
  const { apis, calls } = createExpertsApis({
    listDivisions: async (params) => createPage([
      createDivisionRecord(),
      createDivisionRecord({ code: 'expert-data', name: '数据', nameEn: 'Data', sortOrder: 30, expertCount: 4 }),
    ], { page: params.page, pageSize: params.pageSize, totalItems: '2' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await service.moveDivisionCategory('design', 'down');

  const upserts = calls.filter((entry) => entry[0] === 'agentCategories.update');
  assert.equal(upserts.length, 2);
  assert.deepEqual(upserts[0].slice(0, 3), ['agentCategories.update', 'expert-design', { name: '设计', parentId: null, sortOrder: 30, tags: [], attributes: {}, status: 'active' }]);
  assert.deepEqual(upserts[1].slice(0, 3), ['agentCategories.update', 'expert-data', { name: '数据', parentId: null, sortOrder: 10, tags: [], attributes: {}, status: 'active' }]);
});

test('listTeams forwards the locale and projects ordered members', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listTeams('en-US', controller.signal);

  assert.deepEqual(calls[0], [
    'expertTeams.list',
    { page: 1, pageSize: 200, locale: 'en-US' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result[0], {
    teamId: 'team-product',
    divisionCode: 'design',
    avatarUri: 'drive://spaces/space-1/nodes/avatar-1',
    name: '产品评审团',
    description: '评审产品方案。',
    tags: ['产品'],
    goal: '给出评审结论。',
    constraints: 'Only review.',
    deliveryRequirements: '一份结论。',
    examples: ['评审这份方案。'],
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    coordinatorPrompt: '',
    allowedRoleCodes: ['org_admin'],
    locale: 'zh-CN',
    members: [{
      expertSlug: 'design-ui',
      expertAgentId: 'agent.expert.design-ui',
      duty: '体验',
      instructions: '检查流程。',
    }],
  });
});

test('listPersonas forwards the locale and projects persona bodies', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.listPersonas('zh-CN');

  assert.deepEqual(calls[0], [
    'expertPersonas.list',
    { page: 1, pageSize: 200, locale: 'zh-CN' },
    undefined,
  ]);
  assert.deepEqual(result, [{
    expertSlug: 'design-ui',
    agentId: 'agent.expert.design-ui',
    locale: 'zh-CN',
    persona: '# 界面设计师',
    contentSha256: 'a'.repeat(64),
  }]);
});

test('retrieveExpert forwards the slug, locale, and abort signal and parses the persona', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.retrieveExpert('design-ui', 'en-US', controller.signal);

  assert.deepEqual(calls, [
    ['experts.retrieve', 'design-ui', { locale: 'en-US' }, { signal: controller.signal }],
  ]);
  assert.deepEqual(result, {
    ...createExpertRecord(),
    persona: '# 界面设计师',
    personaLocale: 'zh-CN',
    personaLocales: ['zh-CN', 'en-US'],
    contentSha256: 'b'.repeat(64),
  });

  await service.retrieveExpert('design-ui', 'zh-CN');
  assert.deepEqual(calls[1], ['experts.retrieve', 'design-ui', { locale: 'zh-CN' }, undefined]);
});

test('retrieveExpert keeps an empty persona empty instead of inventing persona text', async () => {
  const { apis } = createExpertsApis({ retrieve: async () => createExpertDetailRecord({ persona: '' }) });
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.retrieveExpert('design-ui', 'zh-CN');

  assert.equal(result.persona, '');
  assert.equal(result.contentSha256, 'b'.repeat(64));
});

test('retrieveExpert rejects a malformed persona response instead of guessing', async () => {
  const malformed = [
    createExpertDetailRecord({ personaLocale: 'fr-FR' }),
    createExpertDetailRecord({ personaLocales: ['zh-CN', 'fr-FR'] }),
    createExpertDetailRecord({ personaLocales: 'zh-CN' }),
    createExpertDetailRecord({ persona: 42 }),
    createExpertDetailRecord({ contentSha256: '   ' }),
    { slug: 'design-ui' },
  ];
  for (const record of malformed) {
    const { apis } = createExpertsApis({ retrieve: async () => record });
    const service = createEnterpriseAdminExpertsService(apis);
    await assert.rejects(
      service.retrieveExpert('design-ui', 'zh-CN'),
      (reason) => {
        assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
        return true;
      },
    );
  }
});

test('retrieveExpert rejects a blank slug and an unsupported locale before dispatch', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    service.retrieveExpert('   ', 'zh-CN'),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
  await assert.rejects(
    service.retrieveExpert('design-ui', 'fr-FR'),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
  assert.deepEqual(calls, []);
});

test('retrieveExpert maps a missing expert to NOT_FOUND and keeps the cause', async () => {
  const reason = Object.assign(new Error('missing'), { code: 'NOT_FOUND' });
  const { apis } = createExpertsApis({
    retrieve: async () => {
      throw reason;
    },
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(service.retrieveExpert('ghost-expert', 'zh-CN'), (error) => {
    assert.ok(error instanceof EnterpriseAdminExpertsServiceError);
    assert.equal(error.code, 'NOT_FOUND');
    assert.equal(error.cause, reason);
    return true;
  });
});

test('listCollections walks every server page and maps the ordered members', async () => {
  const firstPage = Array.from({ length: 200 }, (_, index) => createCollectionRecord({
    collectionCode: `collection-${index}`,
    name: `Collection ${index}`,
  }));
  const lastCollection = createCollectionRecord({
    collectionCode: 'market-data',
    name: '数据精选',
    nameEn: 'Data picks',
    description: '数据与指标专家。',
    descriptionEn: 'Data and metric experts.',
    coverKey: 'market-data',
    sortOrder: 9,
    experts: [
      {
        expertSlug: 'engineering-api',
        expertAgentId: 'agent.expert.engineering-api',
        label: '接口工程师',
        labelEn: 'API engineer',
      },
      {
        expertSlug: 'design-ui',
        expertAgentId: 'agent.expert.design-ui',
        label: '界面设计师',
        labelEn: 'Interface designer',
      },
    ],
  });
  const { apis, calls } = createExpertsApis({
    listCollections: async (params) => createPage(
      params.page === 1 ? firstPage : [lastCollection],
      { page: params.page, pageSize: params.pageSize, totalItems: '201' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const result = await service.listCollections('en-US', controller.signal);

  assert.equal(result.length, 201);
  assert.deepEqual(result[0], createCollectionRecord({ collectionCode: 'collection-0', name: 'Collection 0' }));
  assert.deepEqual(result[200], lastCollection);
  assert.deepEqual(result[200].experts.map((member) => member.expertSlug), ['engineering-api', 'design-ui']);
  assert.deepEqual(calls, [
    ['expertCollections.list', { page: 1, pageSize: 200, locale: 'en-US' }, { signal: controller.signal }],
    ['expertCollections.list', { page: 2, pageSize: 200, locale: 'en-US' }, { signal: controller.signal }],
  ]);
});

test('listCollections keeps an empty collection empty and rejects an unsupported locale', async () => {
  const { apis } = createExpertsApis({
    listCollections: async () => createPage(
      [createCollectionRecord({ experts: [] })],
      { page: 1, pageSize: 200, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.listCollections('zh-CN');

  assert.deepEqual(result[0].experts, []);
  await assert.rejects(
    service.listCollections('fr-FR'),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
});

test('malformed expert responses fail with a typed validation error', async () => {
  const { apis } = createExpertsApis({
    list: async () => createPage([{ slug: 'design-ui' }], { totalItems: '1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    service.listExperts({ page: 1, pageSize: 8 }),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
});

test('an invalid catalog pagination total fails instead of silently truncating', async () => {
  const { apis } = createExpertsApis({
    listDivisions: async () => createPage([createDivisionRecord()], { totalItems: '-1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    service.listDivisions(),
    (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsValidationError);
      return true;
    },
  );
});

test('a catalog list 404 reports the unpublished backend route instead of a missing expert', async () => {
  const reason = Object.assign(new Error('route is not registered in the gateway route manifest'), {
    code: 'NOT_FOUND',
    problem: { status: 404 },
  });
  const { apis } = createExpertsApis({
    list: async () => { throw reason; },
    listCollections: async () => { throw reason; },
  });
  const service = createEnterpriseAdminExpertsService(apis);

  for (const operation of [
    () => service.listExperts({ page: 1, pageSize: 8 }),
    () => service.listCollections('zh-CN'),
  ]) {
    await assert.rejects(operation(), (error) => {
      assert.ok(error instanceof EnterpriseAdminExpertsServiceError);
      assert.equal(error.code, 'CATALOG_UNAVAILABLE');
      assert.match(error.message, /backend route is not available in this deployment/u);
      assert.equal(error.cause, reason);
      return true;
    });
  }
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
    code: 'CATALOG_UNAVAILABLE',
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
  test(`expert service maps ${errorCase.name} to ${errorCase.code} with its cause`, async () => {
    const { apis } = createExpertsApis({
      list: async () => {
        throw errorCase.reason;
      },
    });
    const service = createEnterpriseAdminExpertsService(apis);

    await assert.rejects(service.listExperts({ page: 1, pageSize: 8 }), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminExpertsServiceError);
      assert.equal(reason.code, errorCase.code);
      assert.equal(reason.cause, errorCase.reason);
      assert.equal(reason.message.length > 0, true);
      return true;
    });
  });
}

test('createTeam sends the upsert body with the locale and projects the created team', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  const result = await service.createTeam({
    teamId: 'team-growth',
    divisionCode: 'design',
    avatarUri: 'drive://spaces/space-9/nodes/avatar-9',
    name: 'Growth team',
    description: 'Grows activation.',
    goal: 'Grow activation.',
    deliveryRequirements: 'One plan.',
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    allowedRoleCodes: ['org_admin'],
    members: [{ expertSlug: 'design-ui', duty: 'Experience', instructions: 'Check the flow.' }],
  }, 'en-US');

  assert.equal(calls[0][0], 'expertTeams.create');
  assert.equal(calls[0][1].teamId, 'team-growth');
  assert.equal(calls[0][1].divisionCode, 'design');
  assert.equal(calls[0][1].avatarUri, 'drive://spaces/space-9/nodes/avatar-9');
  assert.equal(result.avatarUri, 'drive://spaces/space-9/nodes/avatar-9');
  assert.deepEqual(calls[0][2], { locale: 'en-US' });
  assert.equal(result.teamId, 'team-growth');
  assert.deepEqual(result.members[0], {
    expertSlug: 'design-ui',
    expertAgentId: 'agent.expert.design-ui',
    duty: 'Experience',
    instructions: 'Check the flow.',
  });
});

test('createTeam rejects malformed ids, duplicate members, and missing coordinator settings before dispatch', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const base = {
    name: 'Growth team',
    description: 'Grows.',
    goal: 'Grow.',
    deliveryRequirements: 'One plan.',
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    members: [{ expertSlug: 'design-ui', duty: 'Experience', instructions: 'Check.' }],
  };
  const isValidation = (error) => error instanceof EnterpriseAdminExpertsValidationError;
  await assert.rejects(() => service.createTeam({ ...base, teamId: 'growth' }, 'en-US'), isValidation);
  await assert.rejects(
    () => service.createTeam({ ...base, teamId: 'team-growth', members: [...base.members, ...base.members] }, 'en-US'),
    isValidation,
  );
  await assert.rejects(
    () => service.createTeam({ ...base, teamId: 'team-growth', coordinatorMode: 'custom', coordinatorPrompt: '' }, 'en-US'),
    isValidation,
  );
  assert.equal(calls.length, 0);
});

test('team avatarUri is tri-state on the wire: omitted keeps, empty clears, malformed is rejected', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const base = {
    name: 'Product review team',
    description: 'Reviews product plans.',
    goal: 'Reach a verdict.',
    deliveryRequirements: 'One verdict.',
    coordinatorMode: 'template',
    coordinatorTemplateId: 'product',
    members: [{ expertSlug: 'design-ui', duty: 'Experience', instructions: 'Check the flow.' }],
  };

  // Omitted avatarUri never reaches the body, so the stored avatar survives.
  await service.updateTeam('team-product', base, 'en-US');
  assert.equal(calls[0][0], 'expertTeams.update');
  assert.equal(Object.hasOwn(calls[0][2], 'avatarUri'), false);

  // An empty avatarUri is the explicit clear and is sent verbatim.
  const cleared = await service.updateTeam('team-product', { ...base, avatarUri: '  ' }, 'en-US');
  assert.equal(calls[1][2].avatarUri, '');
  // The fake echoes the cleared value back as an empty locator, which the
  // projection normalizes to null (no avatar), never an empty image source.
  assert.equal(cleared.avatarUri, null);

  const isValidation = (error) => error instanceof EnterpriseAdminExpertsValidationError;
  await assert.rejects(
    () => service.updateTeam('team-product', { ...base, avatarUri: 'http://cdn.example.test/a.png' }, 'en-US'),
    isValidation,
  );
  await assert.rejects(
    () => service.createTeam({ ...base, teamId: 'team-growth', avatarUri: 'drive://spaces/space-1' }, 'en-US'),
    isValidation,
  );
  assert.equal(calls.length, 2);
});

test('retrieveTeam, updateTeam, deleteTeam, and updateTeamRoles dispatch through the generated namespaces', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  const retrieved = await service.retrieveTeam('team-product', 'zh-CN');
  assert.equal(retrieved.teamId, 'team-product');
  assert.deepEqual(calls[0], ['expertTeams.retrieve', 'team-product', { locale: 'zh-CN' }, undefined]);

  const updated = await service.updateTeam('team-product', {
    name: 'Product review team v2',
    description: 'Reviews product plans.',
    goal: 'Reach a verdict.',
    deliveryRequirements: 'One verdict.',
    coordinatorMode: 'custom',
    coordinatorPrompt: 'Coordinate the review.',
    members: [{ expertSlug: 'design-ui', duty: 'Experience', instructions: 'Check the flow.' }],
  }, 'en-US');
  assert.equal(updated.name, 'Product review team v2');
  assert.equal(calls[1][0], 'expertTeams.update');
  assert.equal(calls[1][1], 'team-product');
  assert.equal(calls[1][2].teamId, 'team-product');
  assert.equal(calls[1][2].coordinatorPrompt, 'Coordinate the review.');
  assert.deepEqual(calls[1][3], { locale: 'en-US' });

  const roled = await service.updateTeamRoles('team-product', ['org_admin', 'team_lead'], 'en-US');
  assert.deepEqual(roled.allowedRoleCodes, ['org_admin', 'team_lead']);
  assert.deepEqual(calls[2], ['expertTeamRoles.update', 'team-product', { allowedRoleCodes: ['org_admin', 'team_lead'] }, { locale: 'en-US' }, undefined]);

  await service.deleteTeam('team-product');
  assert.deepEqual(calls[3], ['expertTeams.delete', 'team-product', undefined]);
});

test('expert featured shelves list, upsert, and delete dispatch through the expert scope', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  const listed = await service.listFeaturedShelves();
  assert.equal(listed[0].shelfCode, 'collection-main');
  assert.equal(listed[0].items[0].itemKey, 'agent.expert.design-ui');
  assert.deepEqual(calls[0], ['featuredShelves.list', { scope: 'expert', page: 1, pageSize: 200 }, undefined]);

  const upserted = await service.upsertFeaturedShelf({
    shelfCode: 'collection-main',
    kind: 'collection',
    title: 'Featured main v2',
    members: [{ itemKey: 'agent.expert.design-ui', installWithCollection: true }],
  });
  assert.equal(upserted.title, 'Featured main v2');
  assert.equal(calls[1][0], 'featuredShelves.update');
  assert.equal(calls[1][1], 'expert');
  assert.equal(calls[1][2], 'collection-main');
  assert.equal(calls[1][3].scope, 'expert');
  assert.equal(calls[1][3].shelfCode, 'collection-main');
  assert.deepEqual(calls[1][3].members, [{ itemKey: 'agent.expert.design-ui', installWithCollection: true }]);

  await service.upsertFeaturedShelf({
    shelfCode: 'collection-single',
    kind: 'item',
    title: 'Single expert',
    members: [{ itemKey: 'agent.expert.design-ui', sortOrder: 0, installWithCollection: false }],
  });
  assert.equal(calls[2][3].kind, 'item');
  assert.equal(calls[2][3].members[0].installWithCollection, false);
  await assert.rejects(() => service.upsertFeaturedShelf({
    shelfCode: 'collection-single', kind: 'item', title: 'Invalid',
    members: [{ itemKey: 'agent.expert.design-ui' }, { itemKey: 'agent.expert.growth-coach' }],
  }), (error) => error instanceof EnterpriseAdminExpertsValidationError);
  assert.equal(calls.length, 3, 'rejected single-expert shelves must not dispatch');

  await service.deleteFeaturedShelf('collection-main');
  assert.deepEqual(calls[3], ['featuredShelves.delete', 'expert', 'collection-main', undefined]);

  await assert.rejects(
    () => service.upsertFeaturedShelf({ shelfCode: 'collection-main', kind: 'item', title: 'Bad', members: [] }),
    (error) => error instanceof EnterpriseAdminExpertsValidationError,
  );
});

test('expert shelf creation generates a unique collection- code and skips existing codes', async () => {
  const existingCodes = [
    'collection-developer-picks-0000000000004000',
    'collection-main',
  ];
  const { apis, calls } = createExpertsApis({
    listFeaturedShelves: (params) => createPage(
      existingCodes.map((shelfCode) => createShelfRecord({ shelfCode })),
      { page: params.page, pageSize: params.pageSize, totalItems: String(existingCodes.length) },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  let generated = 0;
  mock.method(globalThis.crypto, 'randomUUID', () => {
    generated += 1;
    // The first suffix collides with an existing shelf code; the retry is unique.
    return generated === 1
      ? '00000000-0000-4000-8000-000000000001'
      : '11111111-1111-4111-8111-111111111111';
  });
  try {
    const created = await service.upsertFeaturedShelf({
      kind: 'collection',
      title: 'Developer picks',
      members: [{ itemKey: 'agent.expert.design-ui' }],
    });
    assert.equal(created.shelfCode, 'collection-developer-picks-1111111111114111');
    assert.ok(!existingCodes.includes(created.shelfCode));
    assert.equal(generated, 2);
    const updateCall = calls.find(([operation]) => operation === 'featuredShelves.update');
    assert.ok(updateCall, 'creation must dispatch featuredShelves.update');
    assert.equal(updateCall[1], 'expert');
    assert.equal(updateCall[2], created.shelfCode);
    assert.equal(updateCall[3].shelfCode, created.shelfCode);
  } finally {
    mock.restoreAll();
  }
});

test('expert shelf edit can personalize its code and remove the old code', async () => {
  const { apis, calls } = createExpertsApis({
    listFeaturedShelves: (params) => createPage(
      [createShelfRecord({ shelfCode: 'collection-main' })],
      { page: params.page, pageSize: params.pageSize, totalItems: '1' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const updated = await service.upsertFeaturedShelf({
    shelfCode: 'collection-team-picks',
    previousShelfCode: 'collection-main',
    kind: 'collection',
    title: 'Team picks',
    members: [{ itemKey: 'agent.expert.design-ui' }],
  });

  assert.equal(updated.shelfCode, 'collection-team-picks');
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list', 'featuredShelves.update', 'featuredShelves.delete']);
  assert.equal(calls[1][2], 'collection-team-picks');
  assert.equal(calls[1][3].shelfCode, 'collection-team-picks');
  assert.deepEqual(calls[2], ['featuredShelves.delete', 'expert', 'collection-main', undefined]);
});

test('expert shelf edit refuses a personalized code already used by another shelf', async () => {
  const { apis, calls } = createExpertsApis({
    listFeaturedShelves: (params) => createPage(
      [
        createShelfRecord({ shelfCode: 'collection-main' }),
        createShelfRecord({ shelfCode: 'collection-team-picks' }),
      ],
      { page: params.page, pageSize: params.pageSize, totalItems: '2' },
    ),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'collection-team-picks',
      previousShelfCode: 'collection-main',
      kind: 'collection',
      title: 'Team picks',
      members: [{ itemKey: 'agent.expert.design-ui' }],
    }),
    EnterpriseAdminExpertsValidationError,
  );
  assert.deepEqual(calls.map((entry) => entry[0]), ['featuredShelves.list']);
});

test('expert shelf creation uses a letter-led fallback token for non-Latin titles', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.upsertFeaturedShelf({
    kind: 'collection',
    title: '精选专区',
    members: [{ itemKey: 'agent.expert.design-ui' }],
  });

  assert.match(created.shelfCode, /^collection-shelf-[a-z0-9]{16}$/u);
  assert.equal(calls.find(([operation]) => operation === 'featuredShelves.update')?.[2], created.shelfCode);
});

test('upsertFeaturedShelf rejects shelf codes without the collection- prefix before dispatch', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    () => service.upsertFeaturedShelf({
      shelfCode: 'featured-main',
      kind: 'collection',
      title: 'Bad',
      members: [{ itemKey: 'agent.expert.design-ui' }],
    }),
    EnterpriseAdminExpertsValidationError,
  );
  assert.equal(calls.length, 0);
});

function listSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(directory, entry.name);
    return entry.isDirectory() ? listSourceFiles(relative) : [relative];
  });
}

test('createExpert stamps the expert-catalog identity, joins the division, and activates the agent', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.createExpert({
    name: 'Growth expert',
    description: ' Grows activation. ',
    kind: 'conversation',
    divisionCode: 'expert-design',
  });

  const createCall = calls.find(([operation]) => operation === 'agents.create');
  assert.ok(createCall, 'createExpert must dispatch agents.create');
  const body = createCall[1];
  assert.match(body.agentId, /^agent\.expert\.growth-expert-[a-z0-9]{16}$/u);
  assert.equal(body.manifest.domain, 'experts');
  assert.equal(body.manifest.manifest_type, 'agent');
  assert.equal(body.manifest.schema_version, '1.0.0');
  assert.equal(body.manifest.version, '0.1.0');
  assert.deepEqual(body.manifest.required_capabilities, [{ capability_id: 'model.chat' }]);
  assert.deepEqual(body.manifest.optional_capabilities, []);
  assert.deepEqual(body.manifest.event_families, ['agent.lifecycle']);
  assert.deepEqual(body.manifest.owner, { name: 'sdkwork' });
  assert.equal(body.manifest.status, 'active');
  assert.equal(body.manifest.category_code, 'expert-design');
  assert.equal(body.manifest.expert.division_code, 'design');
  assert.match(body.manifest.expert.slug, /^growth-expert-[a-z0-9]{16}$/u);
  assert.equal(body.manifest.agent_kind, 'conversation');
  assert.equal(body.managementProfile.categoryId, 'expert-design');
  assert.equal('model' in body.managementProfile, false);
  assert.equal('systemPrompt' in body.managementProfile, false);
  assert.deepEqual(body.managementProfile.suggestedPrompts, []);
  assert.equal(created.slug, body.manifest.expert.slug);
  assert.equal(created.divisionCode, 'design');
  assert.equal(created.version, '2');

  const statusCall = calls.find(([operation]) => operation === 'agents.status.create');
  assert.ok(statusCall, 'createExpert must activate the created agent');
  assert.equal(statusCall[1], created.agentId);
  assert.equal(statusCall[2].targetStatus, 'active');
  assert.equal(statusCall[2].expectedVersion, '1');
});

test('createExpert rejects an invalid division before dispatch', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await assert.rejects(
    () => service.createExpert({ name: 'Growth expert', kind: 'conversation', divisionCode: 'Design!' }),
    EnterpriseAdminExpertsValidationError,
  );
  assert.equal(calls.some(([operation]) => operation === 'agents.create'), false);
});

test('createExpert binds the harness runtime and catalog archive for local-execution experts', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await service.createExpert({
    name: 'Local expert',
    kind: 'local-execution',
    divisionCode: 'engineering',
    runtimeEngine: 'codex',
  });

  const body = calls.find(([operation]) => operation === 'agents.create')[1];
  assert.equal(body.manifest.agent_kind, 'local-execution');
  assert.deepEqual(body.manifest.required_capabilities, []);
  assert.equal(body.manifest.runtime.engine, 'codex');
  assert.equal(body.manifest.runtime.protocol, 'harness.agent.runtime.v1');
  assert.equal(body.manifest.distribution.archiveRef, 'archive.sdkwork.codex-cli');
  assert.equal(body.managementProfile.executionRoute, 'host');
  assert.equal(body.implementationType, 'custom');
});

test('createExpert binds the DeepSeek Harness runtime and catalog archive for deepseek-harness experts', async () => {
  const engine = ENTERPRISE_EXPERT_LOCAL_ENGINES.find((candidate) => candidate.id === 'deepseek-harness');
  assert.ok(engine, 'the local engine catalog must offer DeepSeek Harness');
  assert.equal(engine.label, 'DeepSeek Harness');

  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await service.createExpert({
    name: 'DeepSeek expert',
    kind: 'local-execution',
    divisionCode: 'engineering',
    runtimeEngine: 'deepseek-harness',
  });

  const body = calls.find(([operation]) => operation === 'agents.create')[1];
  assert.equal(body.manifest.runtime.engine, 'deepseek-harness');
  assert.equal(body.manifest.runtime.implementation_kind, 'protocol-adapter');
  assert.equal(body.manifest.distribution.archiveRef, 'archive.sdkwork.deepseek-harness');
  assert.equal(body.manifest.distribution.entrypoint, 'deepseek-harness/manifest.json');
});

test('updateExpertAvatar read-modify-writes the management profile without touching governance', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  await service.updateExpertAvatar('agent.expert.growth-expert', 'drive://spaces/s/nodes/n');

  const updateCall = calls.find(([operation]) => operation === 'agents.update');
  assert.ok(updateCall, 'updateExpertAvatar must dispatch agents.update');
  const body = updateCall[2];
  assert.equal(body.managementProfile.avatar, 'drive://spaces/s/nodes/n');
  assert.equal(body.managementProfile.categoryId, 'expert-design');
  assert.equal(body.expectedVersion, '4');
  assert.equal(body.visibility, undefined);
});

test('expert role visibility reads grants and read-modify-writes replacements', async () => {
  const { apis, calls } = createExpertsApis({
    retrieveAgent: async (agentId) => ({
      agentId,
      displayName: 'Growth expert',
      description: 'Grows things.',
      manifest: { domain: 'experts' },
      managementProfile: { categoryId: 'expert-design' },
      version: '4',
      status: 'active',
      visibility: 'tenant',
      tags: ['expert'],
      allowedRoleCodes: ['org_admin'],
    }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  assert.deepEqual(await service.retrieveExpertRoleVisibility('agent.expert.growth-expert'), ['org_admin']);
  await service.updateExpertRoleVisibility('agent.expert.growth-expert', ['org_admin', 'org_auditor']);

  const updateCall = calls.find(([operation]) => operation === 'agents.update');
  assert.ok(updateCall, 'updateExpertRoleVisibility must dispatch agents.update');
  assert.deepEqual(updateCall[2].allowedRoleCodes, ['org_admin', 'org_auditor']);
  assert.equal(updateCall[2].expectedVersion, '4');
});

test('expert visibility policy reads and updates through the agents namespace', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const current = await service.retrieveVisibilityPolicy();
  assert.equal(current.roleRestrictionEnabled, false);
  const updated = await service.updateVisibilityPolicy(true);
  assert.equal(updated.roleRestrictionEnabled, true);
  assert.deepEqual(calls.map(([operation]) => operation), [
    'visibilityPolicy.retrieve',
    'visibilityPolicy.retrieve',
    'visibilityPolicy.update',
  ]);
  assert.deepEqual(calls[2][1], { roleRestrictionEnabled: true, expectedVersion: '7' });
});

test('uploadExpertPackage parses the package and attachExpertPackage persists the distribution and parsed configuration', async () => {
  const { apis, calls } = createExpertsApis({
    retrieveAgent: async (agentId) => ({
      agentId,
      displayName: 'Local expert',
      description: 'Runs locally.',
      manifest: {
        domain: 'experts',
        manifest_type: 'agent',
        agent_kind: 'local-execution',
        runtime: { family: 'harness', engine: 'openclaw', protocol: 'harness.agent.runtime.v1' },
        distribution: { kind: 'archive', format: 'zip', archiveRef: 'archive.sdkwork.openclaw', version: '1.0.0', entrypoint: 'openclaw/manifest.json', installMode: 'extract', checksum: null },
        expert: { slug: 'local-expert', division_code: 'design', emoji: '', persona_locales: [] },
        category_code: 'expert-design',
      },
      managementProfile: { categoryId: 'expert-design', systemPrompt: '', executionRoute: 'host', temperature: 0.7 },
      version: '4',
      status: 'active',
      visibility: 'tenant',
      tags: ['expert', 'design'],
      allowedRoleCodes: [],
    }),
  });
  const uploads = [];
  const service = createEnterpriseAdminExpertsService(apis, {
    async uploadAttachment(input) {
      uploads.push(input);
      return { uploadItemId: 'item-1', uploadSessionId: 'session-1', nodeId: 'node-1', spaceId: 'space-1' };
    },
  });

  const file = new File([buildExpertZip({
    'openclaw/manifest.json': JSON.stringify({
      version: '2.1.0',
      model: 'deepseek-v4',
      temperature: 0.2,
      memory: { enabled: true, spaceId: 'space-contract' },
      knowledgeBaseIds: ['kb.contract'],
      voiceIds: ['voice.pro'],
      instructionsFile: 'INSTRUCTIONS.md',
    }),
    'openclaw/INSTRUCTIONS.md': '你是本地合同审查专家。',
  })], 'expert.zip', { type: 'application/zip' });
  const uploaded = await service.uploadExpertPackage('agent.expert.local-expert', file);
  assert.equal(uploaded.driveUri, 'drive://spaces/space-1/nodes/node-1');
  assert.equal(uploaded.fileName, 'expert.zip');
  assert.equal(uploaded.version, '2.1.0');
  assert.equal(uploaded.entrypoint, 'openclaw/manifest.json');
  assert.match(uploaded.checksum, /^[a-f0-9]{64}$/u);
  assert.equal(uploaded.parsed?.attributes.systemPrompt, '你是本地合同审查专家。');
  assert.equal(uploads[0].appResourceId, 'agent.expert.local-expert');
  assert.equal(uploads[0].scene, 'agent-package');

  await service.attachExpertPackage('agent.expert.local-expert', uploaded);
  const updateCall = calls.find(([operation]) => operation === 'agents.update');
  assert.ok(updateCall, 'attachExpertPackage must dispatch agents.update');
  assert.equal(updateCall[2].manifest.distribution.driveUri, 'drive://spaces/space-1/nodes/node-1');
  assert.equal(updateCall[2].manifest.distribution.version, '2.1.0');
  assert.equal(updateCall[2].manifest.domain, 'experts');
  assert.equal(updateCall[2].manifest.agent_kind, 'local-execution');
  assert.deepEqual(updateCall[2].manifest.expert_package, {
    schemaVersion: 'sdkwork.expert-package.v1',
    version: '2.1.0',
    entrypoint: 'openclaw/manifest.json',
    instructionsFile: 'openclaw/INSTRUCTIONS.md',
  });
  assert.equal('avatar' in updateCall[2].managementProfile, false);
  assert.equal(updateCall[2].managementProfile.systemPrompt, '你是本地合同审查专家。');
  assert.equal(updateCall[2].managementProfile.model, 'deepseek-v4');
  assert.equal(updateCall[2].managementProfile.temperature, 0.2);
  assert.deepEqual(updateCall[2].managementProfile.knowledgeBaseIds, ['kb.contract']);
  assert.deepEqual(updateCall[2].managementProfile.voiceIds, ['voice.pro']);
  assert.equal(updateCall[2].managementProfile.memoryEnabled, true);
  const memorySlot = calls.find(([operation, , body]) => operation === 'agents.compositionSlots.create' && body.slotKind === 'memory');
  assert.ok(memorySlot, 'memory space parsed from the package must sync a composition slot');
  assert.equal(memorySlot[2].targetRef, 'space-contract');
  const knowledgeSlot = calls.find(([operation, , body]) => operation === 'agents.compositionSlots.create' && body.slotKind === 'knowledge');
  assert.equal(knowledgeSlot?.[2].targetRef, 'kb.contract');
});

test('uploadExpertPackage rejects a malformed ZIP before uploading to Drive', async () => {
  const { apis } = createExpertsApis();
  let uploads = 0;
  const service = createEnterpriseAdminExpertsService(apis, {
    async uploadAttachment() {
      uploads += 1;
      return { uploadItemId: 'item-1', uploadSessionId: 'session-1', nodeId: 'node-1', spaceId: 'space-1' };
    },
  });
  const file = new File(['zip-bytes'], 'expert.zip', { type: 'application/zip' });
  await assert.rejects(
    () => service.uploadExpertPackage('agent.expert.growth-expert', file),
    (error) => error instanceof EnterpriseAdminExpertsValidationError,
  );
  assert.equal(uploads, 0);
});

test('createExpert generates the slug, stamps no quick prompts, and stamps visible roles', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.createExpert({
    name: 'Growth expert',
    kind: 'conversation',
    divisionCode: 'design',
    allowedRoleCodes: ['org_admin', 'team_lead'],
  });

  const body = calls.find(([operation]) => operation === 'agents.create')[1];
  assert.match(body.agentId, /^agent\.expert\.growth-expert-[a-z0-9]{16}$/u);
  assert.match(body.manifest.expert.slug, /^growth-expert-[a-z0-9]{16}$/u);
  assert.equal(created.slug, body.manifest.expert.slug);
  assert.equal(created.agentId, body.agentId);
  assert.deepEqual(body.managementProfile.suggestedPrompts, []);
  assert.deepEqual(body.allowedRoleCodes, ['org_admin', 'team_lead']);
});

test('createExpert generates a letter-led expert slug for a non-Latin name', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.createExpert({
    name: '测试专家001',
    kind: 'conversation',
    divisionCode: 'design',
  });

  const body = calls.find(([operation]) => operation === 'agents.create')[1];
  assert.match(body.manifest.expert.slug, /^expert-[a-z0-9]{16}$/u);
  assert.equal(created.slug, body.manifest.expert.slug);
});

test('createExpert regenerates the slug and retries when the backend reports a uniqueness conflict', async () => {
  let attempts = 0;
  const { apis, calls } = createExpertsApis({
    createAgent: async (body) => {
      attempts += 1;
      if (attempts === 1) {
        throw Object.assign(new Error('agent already exists'), { httpStatus: 409 });
      }
      return { agentId: body.agentId, code: body.code, displayName: body.displayName, description: body.description, manifest: body.manifest, managementProfile: body.managementProfile, version: '1', status: 'draft', visibility: body.visibility, tags: body.tags, allowedRoleCodes: [] };
    },
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const created = await service.createExpert({
    name: 'Growth expert',
    kind: 'conversation',
    divisionCode: 'design',
  });

  const createCalls = calls.filter(([operation]) => operation === 'agents.create');
  assert.equal(createCalls.length, 2);
  const [firstSlug, secondSlug] = createCalls.map(([, body]) => body.manifest.expert.slug);
  assert.notEqual(firstSlug, secondSlug);
  assert.match(secondSlug, /^growth-expert-[a-z0-9]{16}$/u);
  assert.equal(created.slug, secondSlug);
});

test('upsertFeaturedShelf rejects more than twenty members before dispatch', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);
  const members = Array.from({ length: 21 }, (_, index) => ({ itemKey: `agent.expert.expert-${index}` }));

  await assert.rejects(
    () => service.upsertFeaturedShelf({ shelfCode: 'collection-main', kind: 'collection', title: 'Featured', members }),
    EnterpriseAdminExpertsValidationError,
  );
  assert.equal(calls.some(([operation]) => operation === 'featuredShelves.update'), false);
});

test('retrieveExpertUsage groups by application and keeps only catalog expert agents', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();
  const window = { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

  const result = await service.retrieveExpertUsage(window, ['agent.expert.design-ui'], controller.signal);

  assert.deepEqual(calls[0], [
    'usage.summary.retrieve',
    { from_: window.from, to: window.to, groupBy: 'application' },
    { signal: controller.signal },
  ]);
  assert.deepEqual(result, {
    totalTurns: 42,
    totalSessions: 7,
    rows: [{ agentId: 'agent.expert.design-ui', turns: 42, sessions: 7 }],
  });

  const empty = await service.retrieveExpertUsage(window, []);
  assert.deepEqual(empty, { totalTurns: 0, totalSessions: 0, rows: [] });
  assert.equal(calls.length, 1, 'an empty expert set must not dispatch a usage read');
});

test('retrieveExpertDepartmentUsage and exportExpertUsage dispatch through the usage namespace', async () => {
  const { apis, calls } = createExpertsApis({
    usageSummary: async () => ({
      turnCount: '42',
      sessionCount: '7',
      inputTokens: '0',
      outputTokens: '0',
      cachedTokens: '0',
      totalTokens: '0',
      groups: [
        { key: 'dept-1', label: 'dept-1', turnCount: '30', sessionCount: '5', inputTokens: '0', outputTokens: '0', cachedTokens: '0', totalTokens: '0' },
        { key: 'unattributed', label: 'unattributed', turnCount: '12', sessionCount: '2', inputTokens: '0', outputTokens: '0', cachedTokens: '0', totalTokens: '0' },
      ],
    }),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const window = { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

  const rows = await service.retrieveExpertDepartmentUsage('agent.expert.design-ui', window);
  assert.deepEqual(calls[0], [
    'usage.summary.retrieve',
    { applicationId: 'agent.expert.design-ui', from_: window.from, to: window.to, groupBy: 'department' },
    undefined,
  ]);
  assert.deepEqual(rows, [
    { departmentKey: 'dept-1', turns: 30, sessions: 5 },
    { departmentKey: 'unattributed', turns: 12, sessions: 2 },
  ]);

  const exported = await service.exportExpertUsage('agent.expert.design-ui', window);
  assert.deepEqual(calls[1], [
    'usage.exports.create',
    { applicationId: 'agent.expert.design-ui', from: window.from, to: window.to },
    undefined,
  ]);
  assert.equal(exported.rowCount, 42);
  assert.equal(exported.truncated, false);
  assert.match(exported.csv, /turn-1/u);
});

test('malformed expert usage counters fail with a typed validation error', async () => {
  const { apis } = createExpertsApis({
    usageSummary: async () => ({
      turnCount: 'x',
      sessionCount: '1',
      inputTokens: '0',
      outputTokens: '0',
      cachedTokens: '0',
      totalTokens: '0',
      groups: [{ key: 'agent.expert.design-ui', label: 'x', turnCount: 'not-a-number', sessionCount: '1', inputTokens: '0', outputTokens: '0', cachedTokens: '0', totalTokens: '0' }],
    }),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  const window = { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

  await assert.rejects(
    () => service.retrieveExpertUsage(window, ['agent.expert.design-ui']),
    EnterpriseAdminExpertsValidationError,
  );
  await assert.rejects(
    () => service.retrieveExpertUsage({ from: window.to, to: window.from }, ['agent.expert.design-ui']),
    EnterpriseAdminExpertsValidationError,
  );
});

test('public-market experts, categories, and featured shelves list and import through generated public namespaces', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);
  const controller = new AbortController();

  const experts = await service.listPublicMarketExperts({
    page: 2,
    pageSize: 10,
    keyword: '  product  ',
    signal: controller.signal,
  });
  assert.deepEqual(calls[0], [
    'experts.public.list',
    { page: 2, pageSize: 10, q: 'product' },
    { signal: controller.signal },
  ]);
  assert.equal(experts.items[0].slug, 'public-expert');
  assert.equal(experts.items[0].sourceScope, 'tenant');
  assert.equal(experts.total, 1);
  assert.equal(experts.page, 2);
  assert.equal(experts.pageSize, 10);

  const importedExpert = await service.importPublicMarketExpert(' public-expert ');
  assert.deepEqual(calls[1], ['experts.public.import', 'public-expert', undefined]);
  assert.equal(importedExpert.slug, 'public-expert-org-77');
  assert.equal(importedExpert.agentId, 'agent.expert.public-expert-org-77');

  const categories = await service.listPublicMarketCategories({ page: 1, pageSize: 10, keyword: '  expert  ' });
  assert.deepEqual(calls[2], [
    'agentCategories.public.list',
    { page: 1, pageSize: 10, q: 'expert' },
    undefined,
  ]);
  assert.equal(categories.items[0].categoryCode, 'expert-public');
  assert.equal(categories.items[0].sourceScope, 'tenant');
  assert.equal(categories.items[0].status, 'active');

  const importedCategory = await service.importPublicMarketCategory(' expert-public ');
  assert.deepEqual(calls[3], ['agentCategories.public.import', 'expert-public', undefined]);
  assert.equal(importedCategory.categoryCode, 'expert-public');
  assert.equal(importedCategory.name, 'Imported public category');

  const shelves = await service.listPublicMarketFeaturedShelves({ page: 1, pageSize: 10, keyword: ' shelf ' });
  assert.deepEqual(calls[4], [
    'featuredShelves.public.list',
    { scope: 'expert', page: 1, pageSize: 10, q: 'shelf' },
    undefined,
  ]);
  assert.equal(shelves.items[0].shelfCode, 'collection-public');
  assert.equal(shelves.items[0].sourceScope, 'tenant');

  const importedShelf = await service.importPublicMarketFeaturedShelf(' collection-public ');
  assert.deepEqual(calls[5], ['featuredShelves.public.import', 'collection-public', undefined]);
  assert.equal(importedShelf.shelfCode, 'collection-public');
  assert.equal(importedShelf.title, 'Imported public shelf');

  const publications = await service.listPublicMarketExpertPublications();
  assert.deepEqual(calls[6], [
    'experts.public.publications.list',
    { page: 1, pageSize: 200 },
    undefined,
  ]);
  assert.equal(publications[0].sourceSlug, 'org-expert');
  assert.equal(publications[0].publicSlug, 'org-expert-public-77');

  await service.publishPublicMarketExpert(' org-expert ');
  assert.deepEqual(calls[7], ['experts.public.publish', 'org-expert', undefined]);

  await service.unpublishPublicMarketExpert(' org-expert ');
  assert.deepEqual(calls[8], ['experts.public.unpublish', 'org-expert', undefined]);
});

test('public-market import validation rejects malformed identifiers before dispatch', async () => {
  const { apis, calls } = createExpertsApis({});
  const service = createEnterpriseAdminExpertsService(apis);

  for (const operation of [
    () => service.importPublicMarketExpert(''),
    () => service.importPublicMarketExpert('Bad Slug'),
    () => service.importPublicMarketCategory(''),
    () => service.importPublicMarketCategory('design'),
    () => service.importPublicMarketFeaturedShelf(''),
    () => service.importPublicMarketFeaturedShelf('Bad Shelf'),
    () => service.publishPublicMarketExpert('Bad Slug'),
    () => service.unpublishPublicMarketExpert(''),
  ]) {
    await assert.rejects(operation, EnterpriseAdminExpertsValidationError);
  }
  assert.equal(calls.length, 0);
});

test('public-market imports map duplicate conflicts and organization-login rejections', async () => {
  const conflict = createExpertsApis({
    importPublicExpert: async () => {
      throw Object.assign(new Error('already imported'), { code: 'CONFLICT', httpStatus: 409 });
    },
  });
  const conflictService = createEnterpriseAdminExpertsService(conflict.apis);
  await assert.rejects(
    () => conflictService.importPublicMarketExpert('public-expert'),
    (error) => error instanceof EnterpriseAdminExpertsServiceError && error.code === 'CONFLICT',
  );

  const organization = createExpertsApis({
    importPublicCategory: async () => {
      throw Object.assign(new Error('organization required'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
  });
  const organizationService = createEnterpriseAdminExpertsService(organization.apis);
  await assert.rejects(
    () => organizationService.importPublicMarketCategory('expert-public'),
    (error) => error instanceof EnterpriseAdminExpertsServiceError
      && error.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
});

test('retrieveExpertEditor projects the managed agent configuration and composition slots', async () => {
  const { apis, calls } = createExpertsApis({
    retrieveAgent: async (agentId) => ({
      agentId,
      displayName: 'Growth expert',
      description: 'Grows accounts.',
      manifest: {
        domain: 'experts',
        manifest_type: 'agent',
        agent_kind: 'conversation',
        category_code: 'expert-design',
        expert: { slug: 'growth-expert', division_code: 'design', emoji: '📈', persona_locales: ['zh-CN'] },
        enterprise_admin: { webSearch: true, vectorMemory: false, longTermMemory: true, showSuggestedPrompts: false, maxTokens: 8192 },
      },
      managementProfile: {
        categoryId: 'expert-design',
        avatar: 'drive://spaces/s/nodes/avatar',
        model: 'gpt-4o',
        systemPrompt: 'You are a growth expert.',
        temperature: 0.4,
        memoryEnabled: true,
        knowledgeBaseIds: ['kb.old'],
        toolIds: ['tool.old'],
        skillIds: ['skill.old'],
        voiceIds: ['voice-1'],
        welcomeMessage: 'Hello growth',
        suggestedPrompts: ['Audit my funnel'],
        debugMode: true,
        jsonMode: true,
        executionRoute: 'cloud',
      },
      version: '7',
      status: 'active',
      visibility: 'tenant',
      tags: ['expert', 'conversation', 'design'],
      allowedRoleCodes: ['org_admin'],
    }),
    listCompositionSlots: async () => createPage([
      { slotId: 'slot.agent.memory', agentId: 'agent.expert.growth', slotKind: 'memory', targetModule: 'memory', targetRef: 'space-1', enabled: true, policyJson: '{}', priority: 1 },
      { slotId: 'slot.kb.one', agentId: 'agent.expert.growth', slotKind: 'knowledge', targetModule: 'knowledgebase', targetRef: 'kb.one', enabled: true, policyJson: '{"topK":6,"minScore":0.3}', priority: 2 },
      { slotId: 'slot.mcp.one', agentId: 'agent.expert.growth', slotKind: 'mcp', targetModule: 'mcp', targetRef: 'server-1', enabled: true, policyJson: '{}', priority: 3 },
    ], { page: 1, pageSize: 50, totalItems: '3' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const editor = await service.retrieveExpertEditor('agent.expert.growth');

  assert.equal(editor.agentId, 'agent.expert.growth');
  assert.equal(editor.slug, 'growth-expert');
  assert.equal(editor.kind, 'conversation');
  assert.equal(editor.status, 'active');
  assert.equal(editor.version, '7');
  assert.equal(editor.divisionCode, 'design');
  assert.equal(editor.categoryCode, 'expert-design');
  assert.equal(editor.config.model, 'gpt-4o');
  assert.equal(editor.config.systemPrompt, 'You are a growth expert.');
  assert.equal(editor.config.temperature, 0.4);
  assert.equal(editor.config.memorySpaceId, 'space-1');
  assert.deepEqual(editor.config.knowledgeBaseIds, ['kb.old']);
  assert.equal(editor.config.knowledgeTopK, 6);
  assert.equal(editor.config.knowledgeMinScore, 0.3);
  assert.deepEqual(editor.config.mcpServerKeys, ['server-1']);
  assert.deepEqual(editor.config.toolIds, ['tool.old']);
  assert.deepEqual(editor.config.skillIds, ['skill.old']);
  assert.deepEqual(editor.config.voiceIds, ['voice-1']);
  assert.equal(editor.config.welcomeMessage, 'Hello growth');
  assert.deepEqual(editor.config.suggestedPrompts, ['Audit my funnel']);
  assert.equal(editor.config.debugMode, true);
  assert.equal(editor.config.jsonMode, true);
  assert.equal(editor.config.executionRoute, 'cloud');
  assert.deepEqual(editor.config.allowedRoleCodes, ['org_admin']);
  assert.deepEqual(editor.config.advanced, {
    webSearch: true,
    vectorMemory: false,
    longTermMemory: true,
    showSuggestedPrompts: false,
    maxTokens: 8192,
  });
  assert.ok(calls.some(([operation]) => operation === 'agents.retrieve'));
  assert.ok(calls.some(([operation]) => operation === 'agents.compositionSlots.list'));
});

test('updateExpertEditor preserves the expert identity, syncs slots, and returns the saved record', async () => {
  const { apis, calls } = createExpertsApis({
    retrieveAgent: async (agentId) => ({
      agentId,
      displayName: 'Growth expert',
      description: 'Old description',
      manifest: {
        schema_version: '1.0.0',
        manifest_type: 'agent',
        domain: 'experts',
        agent_kind: 'conversation',
        category_code: 'expert-design',
        required_capabilities: [{ capability_id: 'model.chat' }],
        expert: { slug: 'growth-expert', division_code: 'design', emoji: '📈', persona_locales: ['zh-CN'] },
        enterprise_admin: {},
      },
      managementProfile: {
        categoryId: 'expert-design',
        avatar: 'drive://spaces/s/nodes/old-avatar',
        coverImage: 'drive://spaces/s/nodes/cover',
        model: 'old-model',
        systemPrompt: 'old prompt',
        temperature: 0.7,
        suggestedPrompts: [],
      },
      version: '4',
      status: 'active',
      visibility: 'tenant',
      tags: ['expert', 'conversation', 'design'],
      allowedRoleCodes: ['org_admin'],
    }),
    updateAgent: async (agentId, body) => ({
      agentId,
      displayName: body.displayName,
      description: body.description,
      manifest: body.manifest,
      managementProfile: body.managementProfile,
      version: '5',
      status: 'active',
      visibility: 'tenant',
      tags: body.tags,
      allowedRoleCodes: body.allowedRoleCodes,
    }),
    listCompositionSlots: async () => createPage([
      { slotId: 'slot.tool.old', agentId: 'agent.expert.growth', slotKind: 'tool', targetModule: 'tools', targetRef: 'tool.old', enabled: true, policyJson: '{}', priority: 1 },
    ], { page: 1, pageSize: 50, totalItems: '1' }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const saved = await service.updateExpertEditor('agent.expert.growth', {
    expectedVersion: '4',
    config: {
      name: 'Growth expert v2',
      description: 'Updated description',
      avatar: 'drive://spaces/s/nodes/new-avatar',
      divisionCode: 'marketing',
      model: 'gpt-4.1',
      systemPrompt: 'You are an updated growth expert.',
      temperature: 0.5,
      memoryEnabled: true,
      memorySpaceId: 'space-2',
      knowledgeBaseIds: ['kb-2'],
      knowledgeTopK: 8,
      knowledgeMinScore: 0.35,
      toolIds: ['tool-2'],
      skillIds: ['skill-2'],
      mcpServerKeys: ['mcp-2'],
      voiceIds: ['voice-2'],
      welcomeMessage: 'Welcome back',
      suggestedPrompts: ['  First prompt  ', ''],
      debugMode: true,
      jsonMode: true,
      executionRoute: 'cloud',
      allowedRoleCodes: ['org_admin', 'team_lead'],
      advanced: {
        webSearch: true,
        vectorMemory: false,
        longTermMemory: true,
        showSuggestedPrompts: true,
        maxTokens: 8192,
      },
    },
  });

  const updateCall = calls.find(([operation]) => operation === 'agents.update');
  assert.ok(updateCall, 'updateExpertEditor must dispatch agents.update');
  const [id, body] = updateCall.slice(1);
  assert.equal(id, 'agent.expert.growth');
  assert.equal(body.displayName, 'Growth expert v2');
  assert.equal(body.description, 'Updated description');
  assert.equal(body.expectedVersion, '4');
  assert.equal(body.manifest.domain, 'experts');
  assert.equal(body.manifest.expert.slug, 'growth-expert');
  assert.equal(body.manifest.expert.emoji, '📈');
  assert.deepEqual(body.manifest.expert.persona_locales, ['zh-CN']);
  assert.equal(body.manifest.expert.division_code, 'marketing');
  assert.equal(body.manifest.category_code, 'expert-marketing');
  assert.deepEqual(body.manifest.required_capabilities, [{ capability_id: 'model.chat' }]);
  assert.deepEqual(body.manifest.enterprise_admin, {
    webSearch: true,
    vectorMemory: false,
    longTermMemory: true,
    showSuggestedPrompts: true,
    maxTokens: 8192,
  });
  assert.equal(body.managementProfile.model, 'gpt-4.1');
  assert.equal(body.managementProfile.systemPrompt, 'You are an updated growth expert.');
  assert.equal(body.managementProfile.temperature, 0.5);
  assert.equal(body.managementProfile.coverImage, 'drive://spaces/s/nodes/cover');
  assert.equal(body.managementProfile.categoryId, 'expert-marketing');
  assert.deepEqual(body.managementProfile.suggestedPrompts, ['First prompt']);
  assert.deepEqual(body.tags, ['expert', 'conversation', 'marketing']);
  assert.deepEqual(body.allowedRoleCodes, ['org_admin', 'team_lead']);

  const slotCreates = calls.filter(([operation]) => operation === 'agents.compositionSlots.create');
  assert.deepEqual(slotCreates.map((call) => call[2].slotKind), ['memory', 'knowledge', 'skill', 'tool', 'mcp']);
  assert.equal(slotCreates[0][2].targetRef, 'space-2');
  assert.equal(slotCreates[1][2].policyJson, '{"topK":8,"minScore":0.35}');
  assert.ok(calls.some(([operation, , slotId]) => operation === 'agents.compositionSlots.delete' && slotId === 'slot.tool.old'));

  assert.equal(saved.version, '5');
  assert.equal(saved.divisionCode, 'marketing');
  assert.equal(saved.config.name, 'Growth expert v2');
  assert.equal(saved.config.model, 'gpt-4.1');
  assert.equal(saved.config.memorySpaceId, 'space-2');
  assert.equal(saved.config.knowledgeTopK, 8);
  assert.equal(saved.config.knowledgeMinScore, 0.35);
  assert.deepEqual(saved.config.suggestedPrompts, ['First prompt']);
});

test('updateExpertEditor keeps the avatar optional and clears it omitting the managementProfile.avatar field', async () => {
  const { apis, calls } = createExpertsApis({
    retrieveAgent: async (agentId) => ({
      agentId,
      displayName: 'Growth expert',
      description: 'Grows accounts.',
      manifest: {
        domain: 'experts',
        manifest_type: 'agent',
        agent_kind: 'conversation',
        category_code: 'expert-design',
        expert: { slug: 'growth-expert', division_code: 'design', emoji: '📈', persona_locales: [] },
        enterprise_admin: {},
      },
      managementProfile: {
        categoryId: 'expert-design',
        avatar: 'drive://spaces/s/nodes/old-avatar',
        model: 'gpt-4o',
        systemPrompt: 'old prompt',
        temperature: 0.7,
      },
      version: '4',
      status: 'active',
      visibility: 'tenant',
      tags: ['expert', 'conversation', 'design'],
      allowedRoleCodes: [],
    }),
  });
  const service = createEnterpriseAdminExpertsService(apis);
  await service.updateExpertEditor('agent.expert.growth', {
    expectedVersion: '4',
    config: {
      name: 'Growth expert',
      description: 'No avatar expert',
      avatar: '   ',
      divisionCode: 'design',
      model: 'gpt-4o',
      systemPrompt: 'old prompt',
      temperature: 0.7,
      memoryEnabled: true,
      memorySpaceId: '',
      knowledgeBaseIds: [],
      knowledgeTopK: null,
      knowledgeMinScore: null,
      toolIds: [],
      skillIds: [],
      mcpServerKeys: [],
      voiceIds: [],
      welcomeMessage: '',
      suggestedPrompts: [],
      debugMode: false,
      jsonMode: false,
      executionRoute: 'in_process',
      allowedRoleCodes: [],
      advanced: {
        webSearch: false,
        vectorMemory: true,
        longTermMemory: false,
        showSuggestedPrompts: true,
        maxTokens: 4096,
      },
    },
  });
  const updateCall = calls.find(([operation]) => operation === 'agents.update');
  assert.ok(updateCall, 'updateExpertEditor must dispatch agents.update');
  assert.equal('avatar' in updateCall[2].managementProfile, false);
});

test('updateExpertEditor rejects invalid configuration before dispatching a write', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);
  const baseConfig = {
    name: 'Growth expert',
    description: '',
    avatar: '',
    divisionCode: 'design',
    model: 'gpt-4o',
    systemPrompt: '',
    temperature: 0.7,
    memoryEnabled: false,
    memorySpaceId: '',
    knowledgeBaseIds: [],
    knowledgeTopK: null,
    knowledgeMinScore: null,
    toolIds: [],
    skillIds: [],
    mcpServerKeys: [],
    voiceIds: [],
    welcomeMessage: '',
    suggestedPrompts: [],
    debugMode: false,
    jsonMode: false,
    executionRoute: 'in_process',
    allowedRoleCodes: [],
    advanced: { webSearch: false, vectorMemory: true, longTermMemory: false, showSuggestedPrompts: true, maxTokens: 4096 },
  };
  await assert.rejects(
    () => service.updateExpertEditor('agent.expert.growth', { expectedVersion: '4', config: { ...baseConfig, temperature: 3 } }),
    EnterpriseAdminExpertsValidationError,
  );
  await assert.rejects(
    () => service.updateExpertEditor('agent.expert.growth', { expectedVersion: '4', config: { ...baseConfig, knowledgeTopK: 40 } }),
    EnterpriseAdminExpertsValidationError,
  );
  assert.equal(calls.length, 0);
});

test('publishExpertEditor activates the saved agent and projects the updated record', async () => {
  const { apis, calls } = createExpertsApis({
    createAgentStatus: async (agentId, body) => ({
      agentId,
      displayName: 'Growth expert',
      description: 'Grows things.',
      manifest: {
        domain: 'experts',
        agent_kind: 'conversation',
        expert: { slug: 'growth-expert', division_code: 'design' },
        category_code: 'expert-design',
      },
      managementProfile: {
        categoryId: 'expert-design',
        model: 'gpt-4o',
        systemPrompt: 'Prompt',
      },
      version: '9',
      status: body.targetStatus,
      visibility: 'tenant',
      tags: ['expert'],
      allowedRoleCodes: [],
    }),
  });
  const service = createEnterpriseAdminExpertsService(apis);

  const published = await service.publishExpertEditor('agent.expert.growth', '8');

  const statusCall = calls.find(([operation]) => operation === 'agents.status.create');
  assert.ok(statusCall, 'publishExpertEditor must dispatch agents.status.create');
  assert.equal(statusCall[1], 'agent.expert.growth');
  assert.equal(statusCall[2].targetStatus, 'active');
  assert.equal(statusCall[2].expectedVersion, '8');
  assert.equal(published.status, 'active');
  assert.equal(published.version, '9');
  assert.equal(published.config.model, 'gpt-4o');
});

test('previewExpert creates a session once and aggregates streamed turn text', async () => {
  const { apis, calls } = createExpertsApis();
  const service = createEnterpriseAdminExpertsService(apis);

  const first = await service.previewExpert('agent.expert.growth', 'Hello expert');
  assert.deepEqual(first, { sessionId: 'session-1', text: 'Hello there' });
  let sessionCreate = calls.filter(([operation]) => operation === 'agents.sessions.create');
  assert.equal(sessionCreate.length, 1);
  assert.equal(sessionCreate[0][1], 'agent.expert.growth');
  assert.equal(sessionCreate[0][2].sessionKind, 'assistant');
  const turnCall = calls.find(([operation]) => operation === 'agents.turns.stream');
  assert.ok(turnCall);
  assert.equal(turnCall[2], 'session-1');
  assert.equal(turnCall[3].content, 'Hello expert');

  const second = await service.previewExpert('agent.expert.growth', 'Again', 'session-1');
  assert.equal(second.sessionId, 'session-1');
  sessionCreate = calls.filter(([operation]) => operation === 'agents.sessions.create');
  assert.equal(sessionCreate.length, 1);
  assert.equal(calls.filter(([operation]) => operation === 'agents.turns.stream').length, 2);
});

test('previewExpert fails closed when the deployment omits the preview capability', async () => {
  const { apis } = createExpertsApis();
  delete apis.managedAgents.sessions;
  const service = createEnterpriseAdminExpertsService(apis);
  await assert.rejects(
    () => service.previewExpert('agent.expert.growth', 'Hello'),
    (error) => error instanceof EnterpriseAdminExpertsServiceError && error.code === 'SERVER_FAILED',
  );
});

test('listMediaTools projects the media-tool directory into editor options', async () => {
  const { apis } = createExpertsApis({
    listMediaTools: async () => [
      { toolId: 'tool.web', displayName: 'Web search', description: 'Search the web' },
      { toolId: 'tool.image', displayName: 'Image', description: '' },
    ],
  });
  const service = createEnterpriseAdminExpertsService(apis);
  assert.deepEqual(await service.listMediaTools(), [
    { id: 'tool.web', label: 'Web search', description: 'Search the web' },
    { id: 'tool.image', label: 'Image' },
  ]);
});

test('production source consumes only the generated agents backend SDK entrypoint', () => {
  const files = listSourceFiles(SOURCE_ROOT);
  const serviceFile = files.find((file) => file.endsWith('enterpriseAdminExpertsService.ts'));
  assert.ok(serviceFile, 'the package must ship the expert catalog service');
  const forbidden = [
    { pattern: /\bfetch\s*\(/u, reason: 'raw HTTP fetch' },
    { pattern: /\bXMLHttpRequest\b/u, reason: 'XMLHttpRequest' },
    { pattern: /\baxios\b/u, reason: 'axios' },
    { pattern: /\blocalStorage\b/u, reason: 'localStorage business persistence' },
    { pattern: /\bsessionStorage\b/u, reason: 'sessionStorage business persistence' },
    { pattern: /\bindexedDB\b/u, reason: 'IndexedDB business persistence' },
    { pattern: /\bAuthorization\b/u, reason: 'manual authorization header' },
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
  assert.match(serviceSource, /from '@sdkwork\/agents-backend-sdk'/u);
  assert.doesNotMatch(serviceSource, /from '@sdkwork\/agents-backend-sdk\/generated/u);
  // The port is a structural Pick of the real generated backend client, so a
  // contract change in the owning module surfaces here at typecheck time.
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['experts'\]/u);
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['expertTeams'\]/u);
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['expertPersonas'\]/u);
  assert.match(serviceSource, /SdkworkBackendClient\['ai'\]\['agents'\]\['expertCollections'\]/u);
  assert.match(serviceSource, /'list' \| 'retrieve'/u);
});
