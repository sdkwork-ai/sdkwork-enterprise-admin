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

test('retrieves the workspace preference directly instead of scanning a page', async () => {
  const calls = [];
  const service = createEnterpriseAdminPersonalizationService({
    async retrieve(namespace, key) {
      calls.push([namespace, key]);
      return preference({ preferenceValue: { preferences: { favoritePages: ['roles', 'agents'], density: 'compact' } } });
    },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), { favoritePages: ['roles', 'agents'], recentPages: [], density: 'compact' });
  assert.deepEqual(calls, [[WORKSPACE_PREFERENCE_NAMESPACE, WORKSPACE_PREFERENCE_KEY]]);
});

test('returns defaults only when the workspace preference does not exist', async () => {
  const service = createEnterpriseAdminPersonalizationService({
    async retrieve() { throw { status: 404 }; },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), defaultWorkspacePreferences);
});

test('saves normalized preferences and rejects a response for another key', async () => {
  const calls = [];
  const service = createEnterpriseAdminPersonalizationService({
    async retrieve() { throw { status: 404 }; },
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
    async retrieve() { throw { status: 404 }; },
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
  ];
  for (const [failure, code] of failures) {
    const service = createEnterpriseAdminPersonalizationService({
      async retrieve() { throw failure; },
      async update() { throw new Error('unexpected update'); },
    });
    await assert.rejects(() => service.retrieve(), (error) =>
      error instanceof EnterpriseAdminPersonalizationError && error.code === code);
  }
});

test('normalizes limits, timestamps, duplicate ids and density', () => {
  const pages = ['overview', 'accounts', 'account-visibility', 'account-egress', 'roles', 'seats', 'models', 'playbooks', 'skills', 'suites', 'experts', 'instructions', 'connectors', 'buddy-apps', 'agents', 'observability', 'client-capabilities', 'client-customization', 'client-landing', 'client-assistant'];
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
