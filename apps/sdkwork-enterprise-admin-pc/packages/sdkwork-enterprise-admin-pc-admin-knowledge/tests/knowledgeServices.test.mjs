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
          { id: 'space-1', uuid: 'u-1', name: 'Support KB', description: 'Help articles', status: 'active', okfBundleInitialized: true, scope: 'team' },
        ])),
        create: record('spaces.create', handlers.spacesCreate, async (body) => ({
          id: 'space-new', uuid: 'u-new', name: body.name, description: body.description ?? null,
          status: 'active', okfBundleInitialized: false, scope: body.scope ?? 'personal',
        })),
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

test('knowledge service lists spaces with the server-side scope filter and parses scope', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const spaces = await service.listSpaces({ scope: 'public', cursor: 'c-1' });
  assert.equal(spaces.items[0].name, 'Support KB');
  assert.equal(spaces.items[0].okfBundleInitialized, true);
  assert.equal(spaces.items[0].scope, 'team');
  assert.deepEqual(calls.map((call) => call[0]), ['spaces.list']);
  const listParams = calls[0][1];
  assert.equal(listParams.cursor, 'c-1');
  assert.equal(listParams.pageSize, 20);
  assert.equal(listParams.scope, 'public');
  assert.equal('tenantId' in listParams, false);
  assert.equal('organizationId' in listParams, false);
});

test('knowledge service defaults a missing scope to personal and rejects an unknown scope', async () => {
  const legacy = createKnowledgeApis({
    spacesList: async () => cursorPage([
      { id: 'space-legacy', name: 'Legacy KB', status: 'active', okfBundleInitialized: false },
    ]),
  });
  const legacySpaces = await createEnterpriseAdminKnowledgeService(legacy.apis).listSpaces({});
  assert.equal(legacySpaces.items[0].scope, 'personal');

  const malformed = createKnowledgeApis({
    spacesList: async () => cursorPage([
      { id: 'space-bad', name: 'Bad KB', status: 'active', okfBundleInitialized: false, scope: 'galactic' },
    ]),
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(malformed.apis).listSpaces({}),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'INVALID_RESPONSE',
  );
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

test('knowledge service distinguishes an organization-login-required 40304 from a permission denial', async () => {
  const organizationRequired = createKnowledgeApis({
    spacesList: async () => {
      throw Object.assign(new Error('forbidden'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(organizationRequired.apis).listSpaces({ scope: 'team' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError
      && reason.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );
});

test('knowledge service creates a space with the trimmed name, declared scope, and no tenant identity', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const created = await service.createSpace({ name: '  New Team KB  ', description: '  Team handbook draft  ', scope: 'team' });
  assert.equal(created.id, 'space-new');
  assert.equal(created.name, 'New Team KB');
  assert.equal(created.description, 'Team handbook draft');
  assert.equal(created.scope, 'team');
  assert.deepEqual(calls.map((call) => call[0]), ['spaces.create']);
  const createBody = calls[0][1];
  assert.deepEqual(createBody, { name: 'New Team KB', description: 'Team handbook draft', scope: 'team' });
  assert.equal('tenantId' in createBody, false);
  assert.equal('organizationId' in createBody, false);

  const bare = await service.createSpace({ name: 'Bare KB', description: '   ', scope: 'enterprise' });
  assert.equal(bare.description, null);
  assert.deepEqual(calls[1][1], { name: 'Bare KB', scope: 'enterprise' });
});

test('knowledge service rejects a blank space name before dispatch and maps 403 on create', async () => {
  const blank = createKnowledgeApis();
  const blankService = createEnterpriseAdminKnowledgeService(blank.apis);
  await assert.rejects(
    blankService.createSpace({ name: '   ', scope: 'team' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  assert.equal(blank.calls.length, 0);

  const forbidden = createKnowledgeApis({
    spacesCreate: async () => { throw Object.assign(new Error('forbidden'), { httpStatus: 403 }); },
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(forbidden.apis).createSpace({ name: 'Team KB', scope: 'team' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'PERMISSION_DENIED',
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

test('memory service distinguishes an organization-login-required 40304 from a permission denial', async () => {
  const organizationRequired = createMemoryApis({
    spacesList: async () => {
      throw Object.assign(new Error('forbidden'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40304 },
      });
    },
  });
  await assert.rejects(
    createEnterpriseAdminMemoryService(organizationRequired.apis).listSpaces({}),
    (reason) => reason instanceof EnterpriseAdminMemoryServiceError
      && reason.code === 'ORGANIZATION_LOGIN_REQUIRED',
  );

  const permissionDenied = createMemoryApis({
    memoriesList: async () => {
      throw Object.assign(new Error('forbidden'), {
        code: 'FORBIDDEN',
        httpStatus: 403,
        problem: { status: 403, code: 40301 },
      });
    },
  });
  await assert.rejects(
    createEnterpriseAdminMemoryService(permissionDenied.apis).listMemories({}),
    (reason) => reason instanceof EnterpriseAdminMemoryServiceError
      && reason.code === 'PERMISSION_DENIED',
  );
});
