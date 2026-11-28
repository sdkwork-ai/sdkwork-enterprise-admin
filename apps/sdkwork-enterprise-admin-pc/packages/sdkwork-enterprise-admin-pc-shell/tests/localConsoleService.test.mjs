import assert from 'node:assert/strict';
import test from 'node:test';

import { createConsoleSeedRecords, createLocalConsoleService } from '../src/services/localConsoleService.ts';

function installMemoryStorage() {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
  };
}

test('local console port filters, paginates, and persists records', async () => {
  installMemoryStorage();
  const port = createLocalConsoleService({ now: () => '2026-11-28 10:00' });
  const firstPage = await port.list({ collectionId: 'accounts', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 3 });
  assert.equal(firstPage.total, 8);
  assert.equal(firstPage.items.length, 3);

  const filtered = await port.list({ collectionId: 'accounts', keyword: '林知远', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].title, '林知远');

  const created = await port.create('accounts', { title: '测试成员', email: 'test@acme.cn', meta1: '13800000000', subtitle: '本地测试', category: '研发', owner: '成员', status: 'active' });
  assert.equal(created.title, '测试成员');
  assert.deepEqual(created.meta, ['test@acme.cn', '13800000000', '@not-signed-in']);
  const persisted = await port.list({ collectionId: 'accounts', keyword: '测试成员', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(persisted.total, 1);

  await port.update({ ...created, title: '已更新成员' });
  await port.remove('accounts', [created.id]);
  const removed = await port.list({ collectionId: 'accounts', keyword: '已更新成员', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(removed.total, 0);
});

test('local console settings merge and survive adapter recreation', async () => {
  installMemoryStorage();
  const port = createLocalConsoleService();
  await port.saveSettings({ companyName: '新的企业名称', desktopWatermark: false });
  const next = createLocalConsoleService();
  const settings = await next.readSettings();
  assert.equal(settings.values.companyName, '新的企业名称');
  assert.equal(settings.values.desktopWatermark, false);
  assert.equal(settings.values.companyDomain, 'acme.cn');
});

test('local console projects untouched seeds by locale and preserves custom records', async () => {
  installMemoryStorage();
  localStorage.setItem('sdkwork.enterprise-admin.preview.v1', JSON.stringify(createConsoleSeedRecords('zh-CN')));
  let locale = 'en-US';
  const port = createLocalConsoleService({ locale: () => locale, now: () => '2026-11-28 10:00' });
  const english = await port.list({ collectionId: 'models', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(english.items[0].subtitle, 'Balanced reasoning and speed for everyday engineering and office work');
  const searched = await port.list({ collectionId: 'models', keyword: 'Balanced reasoning', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(searched.total, 1);

  const custom = await port.create('models', { title: '自定义模型', subtitle: '保留中文', category: '自定义模型', owner: '研发团队', status: 'active' });
  locale = 'zh-CN';
  const chinese = await port.list({ collectionId: 'models', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(chinese.items.find((entry) => entry.id === 'models-1')?.subtitle, '平衡推理能力与响应速度，适用于日常研发与办公');
  const persistedCustom = chinese.items.find((entry) => entry.id === custom.id);
  assert.equal(persistedCustom?.title, '自定义模型');
  assert.equal(persistedCustom?.subtitle, '保留中文');
});

test('local console migrates mixed-language seed snapshots without translating custom edits', async () => {
  installMemoryStorage();
  const mixed = createConsoleSeedRecords('en-US');
  const chinese = createConsoleSeedRecords('zh-CN');
  mixed.models[3] = { ...chinese.models[3], status: 'active' };
  localStorage.setItem('sdkwork.enterprise-admin.preview.v1', JSON.stringify(mixed));
  const port = createLocalConsoleService({ locale: () => 'en-US' });
  const english = await port.list({ collectionId: 'models', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(english.items[3].subtitle, 'Privately deployed coding and reasoning model');
  assert.equal(english.items[3].owner, 'Enterprise Compute Platform');

  const edited = { ...english.items[0], subtitle: '用户自定义说明' };
  localStorage.setItem('sdkwork.enterprise-admin.preview.v1', JSON.stringify({ models: [edited] }));
  const preserved = await port.list({ collectionId: 'models', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 8 });
  assert.equal(preserved.items[0].subtitle, '用户自定义说明');
});
