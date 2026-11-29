import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createEnterpriseAdminSettingsConsolePort,
  createEnterpriseAdminSettingsService,
  EnterpriseAdminSettingsServiceError,
  EnterpriseAdminSettingsValidationError,
} from '../src/index.ts';

function createPreferencesApi() {
  let current = {
    id: 'current',
    values: { companyName: '初始企业', desktopWatermark: true },
    version: '3',
    updatedAt: '2026-11-28T10:00:00Z',
    proxyCredentialConfigured: false,
  };
  const updates = [];
  return {
    updates,
    get current() { return current; },
    async retrieve() { return current; },
    async update(body) {
      updates.push(body);
      current = { ...current, values: { ...current.values, ...body.values }, version: String(Number(current.version) + 1), updatedAt: '2026-11-28T10:01:00Z' };
      return current;
    },
  };
}

test('settings service retrieves preferences and uses optimistic concurrency', async () => {
  const api = createPreferencesApi();
  const service = createEnterpriseAdminSettingsService(api);
  await service.retrieve();
  const saved = await service.save({ companyName: '正式企业', visibleDepartments: ['研发', '市场'] });
  assert.equal(saved.version, '4');
  assert.deepEqual(api.updates, [{ values: { companyName: '正式企业', visibleDepartments: ['研发', '市场'] }, expectedVersion: '3' }]);
});

test('settings service retrieves the version before the first save', async () => {
  const api = createPreferencesApi();
  const service = createEnterpriseAdminSettingsService(api);
  await service.save({ companyName: '正式企业' });
  assert.equal(api.updates[0].expectedVersion, '3');
});

test('settings service rejects proxy credentials and unknown keys', async () => {
  const service = createEnterpriseAdminSettingsService(createPreferencesApi());
  await assert.rejects(service.save({ proxyPassword: 'must-not-persist' }), EnterpriseAdminSettingsValidationError);
  await assert.rejects(service.save({ tenantId: '100001' }), EnterpriseAdminSettingsValidationError);
});

test('settings service maps SDK authentication failures to typed errors with locale-neutral diagnostics', async () => {
  const api = createPreferencesApi();
  const cause = new Error('non-open-api request requires Access-Token before request dispatch');
  api.retrieve = async () => { throw cause; };
  const service = createEnterpriseAdminSettingsService(api);
  await assert.rejects(service.retrieve(), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminSettingsServiceError);
    assert.equal(reason.code, 'AUTH_REQUIRED');
    assert.equal(reason.message, 'The session has no valid access token. Sign in again and retry.');
    assert.equal(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(reason.message), false, 'diagnostics must stay locale-neutral');
    assert.equal(reason.cause, cause);
    return true;
  });
});

test('settings console port delegates records and adapts backend settings', async () => {
  const api = createPreferencesApi();
  const calls = [];
  const delegate = {
    async list(query) { calls.push(['list', query]); return { items: [], total: 0, page: query.page, pageSize: query.pageSize }; },
    async create() { throw new Error('not used'); },
    async update() { throw new Error('not used'); },
    async remove() { throw new Error('not used'); },
    async readSettings() { throw new Error('local settings must not be used'); },
    async saveSettings() { throw new Error('local settings must not be used'); },
  };
  const port = createEnterpriseAdminSettingsConsolePort(delegate, api);
  const settings = await port.readSettings();
  assert.deepEqual(settings.values, { companyName: '初始企业', desktopWatermark: true });
  await port.saveSettings({ companyName: '正式企业' });
  assert.deepEqual((await port.readSettings()).values, { companyName: '正式企业', desktopWatermark: true });
  await port.list({ collectionId: 'accounts', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 20 });
  assert.equal(calls[0][0], 'list');
});
