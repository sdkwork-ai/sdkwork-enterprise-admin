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

test('reads the menu-visibility preference from the namespace list and normalizes stored overrides', async () => {
  const calls = [];
  const service = createEnterpriseAdminMenuVisibilityService({
    async list(namespace) {
      calls.push([namespace]);
      return {
        items: [preference({
          preferenceValue: {
            menuVisibility: {
              defaultVisibility: 'locked',
              pages: { roles: 'hidden', bogus: 'hidden', seats: 'shown' },
              groups: { settings: 'hidden' },
            },
          },
        })],
        pageInfo: {},
      };
    },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), {
    defaultVisibility: 'locked',
    pages: { roles: 'hidden' },
    groups: { settings: 'hidden' },
  });
  assert.deepEqual(calls, [[WORKSPACE_PREFERENCE_NAMESPACE]]);
});

test('returns the locked-visible default for a first-run account whose namespace list is empty', async () => {
  const service = createEnterpriseAdminMenuVisibilityService({
    async list() { return { items: [], pageInfo: {} }; },
    async update() { throw new Error('unexpected update'); },
  });
  assert.deepEqual(await service.retrieve(), { defaultVisibility: 'locked' });
});

test('saves a normalized policy and rejects a response for another key', async () => {
  const calls = [];
  const service = createEnterpriseAdminMenuVisibilityService({
    async list() { return { items: [], pageInfo: {} }; },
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
    async list() { return { items: [], pageInfo: {} }; },
    async update() { return preference({ preferenceKey: 'another-key' }); },
  });
  await assert.rejects(
    () => invalidService.save({ defaultVisibility: 'locked' }),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'VALIDATION',
  );
});

test('maps SDK failures to stable typed errors', async () => {
  const denied = createEnterpriseAdminMenuVisibilityService({
    async list() { throw { status: 403 }; },
    async update() { throw new Error('unexpected update'); },
  });
  await assert.rejects(
    () => denied.retrieve(),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'PERMISSION',
  );
  const gatewayProblem = createEnterpriseAdminMenuVisibilityService({
    async list() {
      throw {
        name: 'NotFoundError', code: 'NOT_FOUND', httpStatus: 404,
        problem: { status: 404, code: 40401, detail: 'user preference was not found' },
      };
    },
    async update() { throw new Error('unexpected update'); },
  });
  await assert.rejects(
    () => gatewayProblem.retrieve(),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'VALIDATION',
  );
  const down = createEnterpriseAdminMenuVisibilityService({
    async list() { throw new Error('socket hang up'); },
    async update() { throw new Error('unexpected update'); },
  });
  await assert.rejects(
    () => down.retrieve(),
    (error) => error instanceof EnterpriseAdminMenuVisibilityError && error.code === 'NETWORK',
  );
});
