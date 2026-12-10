import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createEnterpriseAdminKnowledgeService,
  EnterpriseAdminKnowledgeServiceError,
} from '../src/services/knowledgeService.ts';
import {
  createEnterpriseAdminMemoryService,
  EnterpriseAdminMemoryServiceError,
} from '../src/services/memoryService.ts';

function cursorPage(items, nextCursor = null) {
  return { items, pageInfo: { mode: 'cursor', pageSize: 20, nextCursor, hasMore: nextCursor !== null } };
}

function createKnowledgeApis(handlers = {}) {
  const calls = [];
  const record = (name, handler, fallback) => async (...args) => {
    calls.push([name, ...args]);
    return handler !== undefined ? handler(...args) : fallback(...args);
  };
  return {
    calls,
    apis: {
      spaces: {
        list: record('spaces.list', handlers.spacesList, async () => cursorPage([
          { id: 'space-1', uuid: 'u-1', name: 'Support KB', description: 'Help articles', status: 'active', okfBundleInitialized: true },
        ])),
        members: {
          list: record('spaces.members.list', handlers.membersList, async () => cursorPage([
            { subjectType: 'user', subjectId: 'user-1', role: 'editor', inherited: false },
          ])),
        },
      },
      sources: {
        list: record('sources.list', handlers.sourcesList, async () => cursorPage([
          { id: 'source-1', spaceId: 'space-1', sourceType: 'upload', provider: null },
        ])),
      },
    },
  };
}

function createMemoryApis(handlers = {}) {
  const calls = [];
  const record = (name, handler, fallback) => async (...args) => {
    calls.push([name, ...args]);
    return handler !== undefined ? handler(...args) : fallback(...args);
  };
  const space = {
    spaceId: 'mspace-1', tenantId: '1001', ownerSubjectType: 'organization', ownerSubjectId: 'org-1',
    spaceType: 'team', displayName: 'Team memory', lifecycleStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', version: '1',
  };
  const recordItem = {
    memoryId: 'mem-1', spaceId: 'mspace-1', scope: 'organization', memoryType: 'semantic',
    subject: 'deploy', canonicalText: 'Deploy on Fridays', summaryText: 'Deploy day',
    confidence: 0.9, status: 'active', sensitivityLevel: 'internal',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', version: '1',
  };
  return {
    calls,
    apis: {
      spaces: {
        list: record('spaces.list', handlers.spacesList, async () => cursorPage([space])),
        retrieve: record('spaces.retrieve', handlers.spacesRetrieve, async () => space),
      },
      memories: {
        list: record('memories.list', handlers.memoriesList, async () => cursorPage([recordItem])),
        retrieve: record('memories.retrieve', handlers.memoriesRetrieve, async () => recordItem),
      },
    },
  };
}

test('knowledge service lists spaces, members, and sources with cursor params', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const spaces = await service.listSpaces({});
  assert.equal(spaces.items[0].name, 'Support KB');
  assert.equal(spaces.items[0].okfBundleInitialized, true);
  const members = await service.listSpaceMembers('space-1', {});
  assert.equal(members.items[0].role, 'editor');
  const sources = await service.listSources({ cursor: 'c-1' });
  assert.equal(sources.items[0].sourceType, 'upload');
  assert.deepEqual(calls.map((call) => call[0]), ['spaces.list', 'spaces.members.list', 'sources.list']);
  const sourcesParams = calls[2][1];
  assert.equal(sourcesParams.cursor, 'c-1');
  assert.equal(sourcesParams.pageSize, 20);
});

test('knowledge service maps 403 to PERMISSION_DENIED and rejects malformed records', async () => {
  const forbidden = createKnowledgeApis({
    spacesList: async () => { throw Object.assign(new Error('forbidden'), { httpStatus: 403 }); },
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(forbidden.apis).listSpaces({}),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'PERMISSION_DENIED',
  );
  const malformed = createKnowledgeApis({
    spacesList: async () => cursorPage([{ id: 'x', name: 'X', status: 'mystery', okfBundleInitialized: false }]),
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(malformed.apis).listSpaces({}),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'INVALID_RESPONSE',
  );
});

test('memory service lists spaces and records without sending tenant identity', async () => {
  const { apis, calls } = createMemoryApis();
  const service = createEnterpriseAdminMemoryService(apis);
  const spaces = await service.listSpaces({});
  assert.equal(spaces.items[0].displayName, 'Team memory');
  const memories = await service.listMemories({ spaceId: 'mspace-1', q: ' deploy ' });
  assert.equal(memories.items[0].memoryType, 'semantic');
  assert.equal(memories.items[0].canonicalText, 'Deploy on Fridays');
  const listParams = calls.find((call) => call[0] === 'memories.list')[1];
  assert.equal(listParams.spaceId, 'mspace-1');
  assert.equal(listParams.q, 'deploy');
  assert.equal('tenantId' in listParams, false);
  assert.equal('organizationId' in listParams, false);
  const detail = await service.retrieveMemory('mem-1', 'mspace-1');
  assert.equal(detail.memoryId, 'mem-1');
  const retrieveCall = calls.find((call) => call[0] === 'memories.retrieve');
  assert.deepEqual(retrieveCall.slice(1, 3), ['mem-1', { spaceId: 'mspace-1' }]);
});

test('memory service validates input before dispatch and maps errors', async () => {
  const { apis, calls } = createMemoryApis({
    spacesList: async () => { throw Object.assign(new Error('forbidden'), { httpStatus: 403 }); },
  });
  const service = createEnterpriseAdminMemoryService(apis);
  await assert.rejects(
    service.listSpaces({}),
    (reason) => reason instanceof EnterpriseAdminMemoryServiceError && reason.code === 'PERMISSION_DENIED',
  );
  await assert.rejects(
    service.listMemories({ q: 'x'.repeat(257) }),
    (reason) => reason instanceof EnterpriseAdminMemoryServiceError && reason.code === 'VALIDATION_FAILED',
  );
  assert.equal(calls.length, 1);
});
