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
          { id: 'space-1', uuid: 'u-1', name: 'Support KB', description: 'Help articles', icon: '📘', createdBy: '42', status: 'active', okfBundleInitialized: true, scope: 'team' },
        ])),
        create: record('spaces.create', handlers.spacesCreate, async (body) => ({
          id: 'space-new', uuid: 'u-new', name: body.name, description: body.description ?? null,
          icon: body.icon ?? null, createdBy: '42',
          status: 'active', okfBundleInitialized: false, scope: body.scope ?? 'personal',
        })),
        retrieve: record('spaces.retrieve', handlers.spacesRetrieve, async (spaceId) => ({
          id: spaceId, uuid: 'u-1', name: 'Support KB', description: 'Help articles',
          icon: '📘', createdBy: '42', status: 'active', okfBundleInitialized: true, scope: 'team',
        })),
      },
      spaceBrowser: {
        list: record('spaceBrowser.list', handlers.spaceBrowserList, async (spaceId, params) => ({
          spaceId,
          driveSpaceId: 'drive-1',
          parentId: params?.parentId ?? 'root-1',
          view: params?.view ?? 'files',
          pageSize: params?.pageSize ?? 20,
          items: [
            {
              id: 'node-1', nodeType: 'document', name: 'Spec', path: '/Spec.md',
              driveNodeId: 'drive-node-1', documentId: 'doc-1', mimeType: 'text/markdown',
              sizeBytes: '2048', updatedAt: '2026-12-29T00:00:00.000Z',
              permissions: { canRead: true, canUpload: false, canRename: false, canMove: false, canDelete: false, canReview: false, canPublish: false },
            },
          ],
          pageInfo: { mode: 'cursor', pageSize: params?.pageSize ?? 20, nextCursor: null, hasMore: false },
        })),
      },
      spaceMembers: {
        list: record('spaceMembers.list', handlers.spaceMembersList, async () => cursorPage([
          { subjectType: 'user', subjectId: '42', role: 'owner', inherited: false },
        ])),
      },
      spaceProviderBindings: {
        list: record('spaceProviderBindings.list', handlers.spaceProviderBindingsList, async () => cursorPage([
          {
            id: 'binding-1', implementationId: 'engine.knowledge.external.ragflow',
            remoteResourceType: 'dataset', remoteResourceId: 'dataset-1', lifecycleState: 'active',
            lastTestedAt: '2026-12-29T00:00:00.000Z', activatedAt: '2026-12-29T00:00:00.000Z',
            lastErrorCategory: null,
          },
        ])),
      },
      documentContent: {
        list: record('documentContent.list', handlers.documentContentList, async (documentId) => ({
          documentId,
          contentMarkdown: '# Spec\n\nDocument preview.',
          contentSource: 'drive_object',
          contentVersion: 'v1',
        })),
      },
      providerCatalog: {
        retrieve: record('providerCatalog.retrieve', handlers.providerCatalogRetrieve, async () => ({
          providers: [
            {
              implementationId: 'engine.knowledge.external.ragflow',
              knowledgeMode: 'external',
              displayName: 'RAGFlow (external adapter)',
              agentProviderId: 'provider.knowledge.external.ragflow',
              native: false,
              capabilities: ['health', 'search', 'read_document'],
            },
          ],
        })),
      },
      providerDefault: {
        retrieve: record('providerDefault.retrieve', handlers.providerDefaultRetrieve, async () => ({
          implementationId: 'engine.knowledge.okf.native',
          knowledgeMode: 'okf_bundle',
          credentialReferenceId: null,
          configured: false,
          updatedBy: null,
          updatedAt: null,
          version: '0',
        })),
        update: record('providerDefault.update', handlers.providerDefaultUpdate, async (body) => ({
          implementationId: body.implementationId,
          knowledgeMode: 'external',
          credentialReferenceId: body.clearCredentialReference ? null : body.credentialReferenceId,
          configured: true,
          updatedBy: 'operator',
          updatedAt: '2026-12-28T00:00:00.000Z',
          version: '1',
        })),
      },
      providerCredentialReferences: {
        list: record('providerCredentialReferences.list', handlers.providerCredentialsList, async (params) => cursorPage([
          {
            id: 'cred-1',
            uuid: 'uuid-1',
            tenantId: '1',
            organizationId: '1',
            implementationId: params?.implementationId ?? 'engine.knowledge.external.ragflow',
            displayName: 'Production RAGFlow',
            rotationState: 'current',
            lastRotatedAt: null,
            createdBy: 'operator',
            updatedBy: 'operator',
            createdAt: '2026-12-28T00:00:00.000Z',
            updatedAt: '2026-12-28T00:00:00.000Z',
            version: '2',
          },
        ])),
        create: record('providerCredentialReferences.create', handlers.providerCredentialsCreate, async (body) => ({
          id: 'cred-new',
          uuid: 'uuid-new',
          tenantId: '1',
          organizationId: '1',
          implementationId: body.implementationId,
          displayName: body.displayName,
          rotationState: 'current',
          lastRotatedAt: null,
          createdBy: 'operator',
          updatedBy: 'operator',
          createdAt: '2026-12-28T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
          version: '1',
        })),
        rotate: record('providerCredentialReferences.rotate', handlers.providerCredentialsRotate, async () => ({
          operationId: 'op-1',
        })),
        revoke: record('providerCredentialReferences.revoke', handlers.providerCredentialsRevoke, async () => ({
          operationId: 'op-2',
        })),
      },
      providerHealth: {
        list: record('providerHealth.list', handlers.providerHealthList, async () => ({
          status: 'ok',
          providerId: 'engine.knowledge.okf.native,engine.knowledge.rag.native',
          checkedAt: '2026-12-28T00:00:00.000Z',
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
  assert.equal(spaces.items[0].icon, '📘');
  assert.equal(spaces.items[0].createdBy, '42');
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
  const created = await service.createSpace({ name: '  New Team KB  ', description: '  Team handbook draft  ', icon: '  🚀  ', scope: 'team' });
  assert.equal(created.id, 'space-new');
  assert.equal(created.name, 'New Team KB');
  assert.equal(created.description, 'Team handbook draft');
  assert.equal(created.icon, '🚀');
  assert.equal(created.createdBy, '42');
  assert.equal(created.scope, 'team');
  assert.deepEqual(calls.map((call) => call[0]), ['spaces.create']);
  const createBody = calls[0][1];
  assert.deepEqual(createBody, { name: 'New Team KB', description: 'Team handbook draft', icon: '🚀', scope: 'team' });
  assert.equal('tenantId' in createBody, false);
  assert.equal('organizationId' in createBody, false);

  const bare = await service.createSpace({ name: 'Bare KB', description: '   ', icon: '   ', scope: 'enterprise' });
  assert.equal(bare.description, null);
  assert.equal(bare.icon, null);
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

test('knowledge service loads space detail, browser pages, document content, members and bindings', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);

  const space = await service.retrieveSpace(' space-1 ');
  assert.equal(space.id, 'space-1');
  assert.equal(space.icon, '📘');
  assert.equal(space.createdBy, '42');

  const browser = await service.listSpaceBrowser('space-1', {
    view: 'okf_bundle',
    parentId: ' folder-1 ',
    pageSize: 50,
  });
  assert.equal(browser.view, 'okf_bundle');
  assert.equal(browser.items[0].name, 'Spec');
  assert.equal(browser.items[0].documentId, 'doc-1');
  assert.equal(browser.hasMore, false);
  assert.deepEqual(calls[1][1], 'space-1');
  assert.deepEqual(calls[1][2], { view: 'okf_bundle', parentId: 'folder-1', pageSize: 50 });

  const content = await service.retrieveDocumentContent('doc-1');
  assert.equal(content.contentMarkdown, '# Spec\n\nDocument preview.');
  assert.equal(content.contentSource, 'drive_object');

  const members = await service.listSpaceMembers('space-1', { pageSize: 50 });
  assert.equal(members.items[0].subjectId, '42');
  assert.equal(members.items[0].role, 'owner');

  const bindings = await service.listSpaceProviderBindings('space-1', { pageSize: 50 });
  assert.equal(bindings.items[0].implementationId, 'engine.knowledge.external.ragflow');
  assert.equal(bindings.items[0].lifecycleState, 'active');
  assert.deepEqual(calls.map((call) => call[0]), [
    'spaces.retrieve',
    'spaceBrowser.list',
    'documentContent.list',
    'spaceMembers.list',
    'spaceProviderBindings.list',
  ]);
  await assert.rejects(
    service.retrieveSpace('   '),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.listSpaceBrowser('space-1', { view: 'unknown' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
});

test('knowledge service projects provider catalog and default provider over the generated SDK', async () => {
  const { apis, calls } = createKnowledgeApis({
    providerDefaultRetrieve: async () => ({
      implementationId: 'engine.knowledge.external.ragflow',
      knowledgeMode: 'external',
      credentialReferenceId: '42',
      configured: true,
      updatedBy: 'operator',
      updatedAt: '2026-12-28T00:00:00.000Z',
      version: '7',
    }),
  });
  const service = createEnterpriseAdminKnowledgeService(apis);
  const providers = await service.listProviderCatalog();
  assert.equal(providers.length, 1);
  assert.equal(providers[0].implementationId, 'engine.knowledge.external.ragflow');
  assert.equal(providers[0].displayName, 'RAGFlow (external adapter)');
  assert.deepEqual(providers[0].capabilities, ['health', 'search', 'read_document']);
  const providerDefault = await service.getProviderDefault();
  assert.equal(providerDefault.implementationId, 'engine.knowledge.external.ragflow');
  assert.equal(providerDefault.credentialReferenceId, '42');
  assert.equal(providerDefault.version, '7');
  assert.equal(providerDefault.configured, true);
  assert.deepEqual(calls.map((call) => call[0]), ['providerCatalog.retrieve', 'providerDefault.retrieve']);
});

test('knowledge service updates the default provider with the version fence and no tenant identity', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const updated = await service.updateProviderDefault({
    implementationId: '  engine.knowledge.external.ragflow  ',
    expectedVersion: ' 0 ',
    clearCredentialReference: true,
  });
  assert.equal(updated.implementationId, 'engine.knowledge.external.ragflow');
  assert.equal(updated.version, '1');
  assert.deepEqual(calls.map((call) => call[0]), ['providerDefault.update']);
  const body = calls[0][1];
  assert.deepEqual(body, {
    implementationId: 'engine.knowledge.external.ragflow',
    expectedVersion: '0',
    clearCredentialReference: true,
  });
  assert.equal('tenantId' in body, false);
  assert.equal('organizationId' in body, false);
});

test('knowledge service rejects invalid provider default updates before dispatch and rejects malformed responses', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  await assert.rejects(
    service.updateProviderDefault({ implementationId: '   ', expectedVersion: '0' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.updateProviderDefault({ implementationId: 'engine.knowledge.external.ragflow', expectedVersion: '' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.updateProviderDefault({
      implementationId: 'engine.knowledge.external.ragflow',
      expectedVersion: '0',
      clearCredentialReference: false,
    }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  assert.equal(calls.length, 0);

  const malformed = createKnowledgeApis({
    providerDefaultRetrieve: async () => ({
      implementationId: 'engine.knowledge.external.ragflow',
      knowledgeMode: 'external',
      configured: true,
      version: 0,
    }),
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(malformed.apis).getProviderDefault(),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'INVALID_RESPONSE',
  );
});

test('knowledge service lists and creates provider credential references without tenant identity', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const page = await service.listProviderCredentials({
    implementationId: ' engine.knowledge.external.ragflow ',
    rotationState: 'current',
    cursor: 'c-1',
    pageSize: 50,
  });
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].id, 'cred-1');
  assert.equal(page.items[0].displayName, 'Production RAGFlow');
  assert.equal(page.items[0].rotationState, 'current');
  assert.equal(page.items[0].version, '2');
  const listParams = calls[0][1];
  assert.equal(listParams.implementationId, 'engine.knowledge.external.ragflow');
  assert.equal(listParams.rotationState, 'current');
  assert.equal(listParams.cursor, 'c-1');
  assert.equal(listParams.pageSize, 50);
  assert.equal('tenantId' in listParams, false);
  assert.equal('organizationId' in listParams, false);

  const created = await service.createProviderCredential({
    implementationId: ' engine.knowledge.external.ragflow ',
    displayName: ' Staging RAGFlow ',
    referenceLocator: ' env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY ',
  });
  assert.equal(created.id, 'cred-new');
  assert.equal(created.displayName, 'Staging RAGFlow');
  assert.deepEqual(calls[1][1], {
    implementationId: 'engine.knowledge.external.ragflow',
    displayName: 'Staging RAGFlow',
    referenceLocator: 'env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY',
  });
  assert.equal('tenantId' in calls[1][1], false);
  assert.equal('organizationId' in calls[1][1], false);
});

test('knowledge service rotates and revokes provider credentials with version fences', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  await service.rotateProviderCredential({
    credentialReferenceId: ' 7 ',
    referenceLocator: ' env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY ',
    expectedVersion: ' 2 ',
  });
  assert.deepEqual(calls[0].slice(0, 3), [
    'providerCredentialReferences.rotate',
    '7',
    { referenceLocator: 'env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY', expectedVersion: '2' },
  ]);
  await service.revokeProviderCredential({ credentialReferenceId: '7', expectedVersion: '3' });
  assert.deepEqual(calls[1].slice(0, 3), [
    'providerCredentialReferences.revoke',
    '7',
    { expectedVersion: '3' },
  ]);
});

test('knowledge service validates credential commands before dispatch and maps errors', async () => {
  const { apis, calls } = createKnowledgeApis({
    providerCredentialsCreate: async () => { throw Object.assign(new Error('bad request'), { httpStatus: 400 }); },
  });
  const service = createEnterpriseAdminKnowledgeService(apis);
  await assert.rejects(
    service.createProviderCredential({ implementationId: 'engine.knowledge.external.ragflow', displayName: '   ', referenceLocator: 'env://X' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.createProviderCredential({ implementationId: 'engine.knowledge.external.ragflow', displayName: 'X', referenceLocator: '   ' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.rotateProviderCredential({ credentialReferenceId: '', referenceLocator: 'env://X', expectedVersion: '1' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  await assert.rejects(
    service.revokeProviderCredential({ credentialReferenceId: '7', expectedVersion: '' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );
  assert.equal(calls.length, 0);
  await assert.rejects(
    service.createProviderCredential({ implementationId: 'engine.knowledge.external.ragflow', displayName: 'X', referenceLocator: 'env://X' }),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'VALIDATION_FAILED',
  );

  const malformed = createKnowledgeApis({
    providerCredentialsList: async () => cursorPage([
      {
        id: 'cred-bad', implementationId: 'engine.knowledge.external.ragflow', displayName: 'Bad',
        rotationState: 'unknown', version: '1',
      },
    ]),
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(malformed.apis).listProviderCredentials({}),
    (reason) => reason instanceof EnterpriseAdminKnowledgeServiceError && reason.code === 'INVALID_RESPONSE',
  );
});

test('knowledge service retrieves provider health and rejects malformed health payloads', async () => {
  const { apis, calls } = createKnowledgeApis();
  const service = createEnterpriseAdminKnowledgeService(apis);
  const health = await service.retrieveProviderHealth();
  assert.equal(health.status, 'ok');
  assert.equal(health.providerId, 'engine.knowledge.okf.native,engine.knowledge.rag.native');
  assert.equal(health.checkedAt, '2026-12-28T00:00:00.000Z');
  assert.deepEqual(calls.map((call) => call[0]), ['providerHealth.list']);

  const malformed = createKnowledgeApis({
    providerHealthList: async () => ({ status: '', providerId: 'x' }),
  });
  await assert.rejects(
    createEnterpriseAdminKnowledgeService(malformed.apis).retrieveProviderHealth(),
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
