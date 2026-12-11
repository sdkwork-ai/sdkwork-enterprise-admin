import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminMenuVisibilityService,
  EnterpriseAdminMenuVisibilityError,
  MENU_VISIBILITY_PREFERENCE_KEY,
} from '../src/services/enterpriseAdminMenuVisibilityService.ts';
import { WORKSPACE_PREFERENCE_NAMESPACE } from '../src/services/enterpriseAdminPersonalizationService.ts';

function preference(overrides = {}) {
  return {
    id: 'pref-1', tenantId: 'tenant-1', userId: 'user-1',
    namespace: WORKSPACE_PREFERENCE_NAMESPACE, preferenceKey: MENU_VISIBILITY_PREFERENCE_KEY,
    preferenceValue: { menuVisibility: { defaultVisibility: 'locked' } }, valueType: 'object',
    createdAt: '2026-12-11T00:00:00Z', updatedAt: '2026-12-11T00:00:00Z',
    ...overrides,
  };
}

test('retrieves the menu-visibility preference and normalizes stored overrides', async () => {
  const calls = [];
  const service = createEnterpriseAdminMenuVisibilityService({
    async retrieve(namespace, key) {
      calls.push([namespace, key]);
      return preference({
        preferenceValue: {
          menuVisibility: {
            defaultVisibility: 'locked',
            pages: { roles: 'hidden', bogus: 'hidden', seats: 'shown' },
            groups: { settings: 'hidden' },
          },
        },
      });
    },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), {
    defaultVisibility: 'locked',
    pages: { roles: 'hidden' },
    groups: { settings: 'hidden' },
  });
  assert.deepEqual(calls, [[WORKSPACE_PREFERENCE_NAMESPACE, MENU_VISIBILITY_PREFERENCE_KEY]]);
});

test('returns the locked-visible default only when the preference does not exist', async () => {
  const service = createEnterpriseAdminMenuVisibilityService({
    async retrieve() { throw { status: 404 }; },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), { defaultVisibility: 'locked' });
});

test('saves a normalized policy and rejects a response for another key', async () => {
  const calls = [];
  const service = createEnterpriseAdminMenuVisibilityService({
    async retrieve() { throw { status: 404 }; },
    async update(namespace, key, body) {
      calls.push([namespace, key, body]);
      return preference({ preferenceValue: body.value });
    },
  });
  const result = await service.save({
    defaultVisibility: 'locked',
    pages: { roles: 'hidden', 'not-a-page': 'hidden' },
    groups: {},
  });
  assert.deepEqual(result, { defaultVisibility: 'locked', pages: { roles: 'hidden' }, groups: {} });
  assert.deepEqual(calls[0], [WORKSPACE_PREFERENCE_NAMESPACE, MENU_VISIBILITY_PREFERENCE_KEY, {
    value: { menuVisibility: result }, valueType: 'object',
  }]);

  const invalidService = createEnterpriseAdminMenuVisibilityService({
    async retrieve() { throw { status: 404 }; },
    async update() { return preference({ preferenceKey: 'another-key' }); },
  });
  await assert.rejects(
    () => invalidService.save({ defaultVisibility: 'locked' }),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'VALIDATION',
  );
});

test('maps SDK failures to stable typed errors', async () => {
  const denied = createEnterpriseAdminMenuVisibilityService({
    async retrieve() { throw { status: 403 }; },
    async update() { throw new Error('unexpected update'); },
  });
  await assert.rejects(
    () => denied.retrieve(),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'PERMISSION',
  );
  const down = createEnterpriseAdminMenuVisibilityService({
    async retrieve() { throw new Error('socket hang up'); },
    async update() { throw new Error('unexpected update'); },
  });
  await assert.rejects(
    () => down.retrieve(),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'NETWORK',
  );
});
