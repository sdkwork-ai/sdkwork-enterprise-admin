import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminPersonalizationService,
  defaultWorkspacePreferences,
  EnterpriseAdminPersonalizationError,
  normalizeWorkspacePreferences,
  projectWorkspacePreferences,
  recordWorkspaceVisit,
  WORKSPACE_PREFERENCE_KEY,
  WORKSPACE_PREFERENCE_NAMESPACE,
} from '../src/services/enterpriseAdminPersonalizationService.ts';
import { personalizationEnUs } from '../src/i18n/en-US/enterprise/personalization/page.ts';
import { personalizationZhCn } from '../src/i18n/zh-CN/enterprise/personalization/page.ts';

function preference(overrides = {}) {
  return {
    id: 'pref-1', tenantId: 'tenant-1', userId: 'user-1',
    namespace: WORKSPACE_PREFERENCE_NAMESPACE, preferenceKey: WORKSPACE_PREFERENCE_KEY,
    preferenceValue: { preferences: defaultWorkspacePreferences }, valueType: 'object',
    createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z',
    ...overrides,
  };
}

test('reads the workspace preference from the namespace list', async () => {
  const calls = [];
  const service = createEnterpriseAdminPersonalizationService({
    async list(namespace) {
      calls.push([namespace]);
      return {
        items: [
          preference({ preferenceKey: 'menu-visibility' }),
          preference({ preferenceValue: { preferences: { favoritePages: ['roles', 'agents'], density: 'compact' } } }),
        ],
        pageInfo: {},
      };
    },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), { favoritePages: ['roles', 'agents'], recentPages: [], density: 'compact' });
  assert.deepEqual(calls, [[WORKSPACE_PREFERENCE_NAMESPACE]]);
});

test('returns defaults for a first-run account whose namespace list is empty', async () => {
  // Regression: the single-entry retrieve answered the gateway 40401
  // "user preference was not found" for accounts that have never saved a
  // preference; the namespace list answers 200 with an empty page instead.
  const service = createEnterpriseAdminPersonalizationService({
    async list() { return { items: [], pageInfo: {} }; },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), defaultWorkspacePreferences);

  const otherKeysOnly = createEnterpriseAdminPersonalizationService({
    async list() { return { items: [preference({ preferenceKey: 'menu-visibility' })], pageInfo: {} }; },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await otherKeysOnly.retrieve(), defaultWorkspacePreferences);
});

test('saves normalized preferences and rejects a response for another key', async () => {
  const calls = [];
  const service = createEnterpriseAdminPersonalizationService({
    async list() { return { items: [], pageInfo: {} }; },
    async update(namespace, key, body) {
      calls.push([namespace, key, body]);
      return preference({ preferenceValue: body.value });
    },
  });
  const result = await service.save({ favoritePages: ['roles', 'roles', 'not-a-page'], recentPages: [], density: 'compact' });
  assert.deepEqual(result.favoritePages, ['roles']);
  assert.deepEqual(calls[0], [WORKSPACE_PREFERENCE_NAMESPACE, WORKSPACE_PREFERENCE_KEY, {
    value: { preferences: result }, valueType: 'object',
  }]);

  const invalidService = createEnterpriseAdminPersonalizationService({
    async list() { return { items: [], pageInfo: {} }; },
    async update() { return preference({ preferenceKey: 'another-key' }); },
  });
  await assert.rejects(() => invalidService.save(defaultWorkspacePreferences), (error) =>
    error instanceof EnterpriseAdminPersonalizationError && error.code === 'VALIDATION');
});

test('maps SDK failures to stable typed errors', async () => {
  const failures = [
    [{ status: 403 }, 'PERMISSION'],
    [{ httpStatus: 401 }, 'PERMISSION'],
    [{ status: 409 }, 'VALIDATION'],
    [{ problem: { status: 422 } }, 'VALIDATION'],
    [{ status: 500 }, 'SERVER'],
    [new TypeError('offline'), 'NETWORK'],
    // Real cloud-gateway / generated-SDK problem shapes.
    [{ problem: { status: 404, code: 40401, detail: 'user preference was not found', operationId: 'preferences.entries.retrieve' } }, 'VALIDATION'],
    [{ name: 'NotFoundError', code: 'NOT_FOUND', httpStatus: 404, problem: { code: 40401 } }, 'VALIDATION'],
    [{ problem: { code: 40301 } }, 'PERMISSION'],
    [{ code: 40101 }, 'PERMISSION'],
    [{ statusCode: 500 }, 'SERVER'],
  ];
  for (const [failure, code] of failures) {
    const service = createEnterpriseAdminPersonalizationService({
      async list() { throw failure; },
      async update() { throw new Error('unexpected update'); },
    });
    await assert.rejects(() => service.retrieve(), (error) =>
      error instanceof EnterpriseAdminPersonalizationError && error.code === code);
  }
});

test('normalizes limits, timestamps, duplicate ids and density', () => {
  const pages = ['overview', 'accounts', 'account-visibility', 'account-egress', 'roles', 'seats', 'models', 'playbooks', 'skills', 'suites', 'experts', 'instructions', 'connectors', 'apps', 'agents', 'observability', 'client-capabilities', 'client-customization', 'client-landing', 'client-assistant'];
  const result = normalizeWorkspacePreferences({
    favoritePages: [...pages, 'roles', 'roles', null],
    recentPages: [
      { pageId: 'roles', visitedAt: 'not-a-date' },
      { pageId: 'roles', visitedAt: '2026-11-30T01:00:00Z' },
      ...pages.map((pageId, index) => ({ pageId, visitedAt: new Date(Date.UTC(2026, 10, 30, 2, index)).toISOString() })),
    ],
    density: 'unknown',
  });
  assert.equal(result.favoritePages.length, 12);
  assert.equal(result.recentPages.length, 8);
  assert.equal(result.recentPages.filter((entry) => entry.pageId === 'roles').length, 1);
  assert.equal(result.density, 'comfortable');
  assert.equal(new Date(result.recentPages[0].visitedAt).toISOString(), result.recentPages[0].visitedAt);
});

test('canonicalizes the legacy buddy-apps id in stored favorites and recent pages', () => {
  const result = normalizeWorkspacePreferences({
    favoritePages: ['buddy-apps'],
    recentPages: [{ pageId: 'buddy-apps', visitedAt: '2026-11-30T00:00:00Z' }],
    density: 'comfortable',
  });
  assert.deepEqual(result.favoritePages, ['apps']);
  assert.equal(result.recentPages[0].pageId, 'apps');
});

test('projects favorites and recent pages without granting access or deleting server preferences', () => {
  const stored = {
    favoritePages: ['roles', 'seats'], recentPages: [{ pageId: 'agents', visitedAt: '2026-11-30T00:00:00Z' }], density: 'compact',
  };
  const projected = projectWorkspacePreferences(stored, { revision: '1', permissionScopes: ['iam.roles.read'] });
  assert.deepEqual(projected.favoritePages, ['roles']);
  assert.deepEqual(projected.recentPages, []);
  assert.equal(projected.density, 'compact');
  assert.deepEqual(stored.favoritePages, ['roles', 'seats']);
  assert.deepEqual(projectWorkspacePreferences(stored, null).favoritePages, []);
  // Menu-hidden pages stay out of favorites/recents even for full-access
  // accounts; the stored preference itself is left untouched.
  const withHidden = {
    favoritePages: ['roles', 'suites'],
    recentPages: [{ pageId: 'suites', visitedAt: '2026-11-30T00:00:00Z' }, { pageId: 'roles', visitedAt: '2026-11-30T01:00:00Z' }],
    density: 'compact',
  };
  const projectedHidden = projectWorkspacePreferences(withHidden, { revision: '1', permissionScopes: ['*'] });
  assert.deepEqual(projectedHidden.favoritePages, ['roles']);
  assert.deepEqual(projectedHidden.recentPages.map((entry) => entry.pageId), ['roles']);
  assert.deepEqual(withHidden.favoritePages, ['roles', 'suites']);
});

test('records at most eight unique recent visits and skips the workspace itself', () => {
  let value = defaultWorkspacePreferences;
  for (let index = 0; index < 12; index += 1) {
    value = recordWorkspaceVisit(value, index % 2 === 0 ? 'roles' : 'agents', new Date(Date.UTC(2026, 10, 30, 0, index)).toISOString());
  }
  value = recordWorkspaceVisit(value, 'workspace', '2026-11-30T00:00:00Z');
  assert.equal(value.recentPages.length, 2);
  assert.equal(value.recentPages[0].pageId, 'agents');
});

test('keeps English and Chinese message keys and placeholders aligned', () => {
  assert.deepEqual(Object.keys(personalizationEnUs).sort(), Object.keys(personalizationZhCn).sort());
  for (const key of Object.keys(personalizationEnUs)) {
    const english = personalizationEnUs[key].match(/\{[^}]+\}/g) ?? [];
    const chinese = personalizationZhCn[key].match(/\{[^}]+\}/g) ?? [];
    assert.deepEqual(english.sort(), chinese.sort(), key);
  }
});
