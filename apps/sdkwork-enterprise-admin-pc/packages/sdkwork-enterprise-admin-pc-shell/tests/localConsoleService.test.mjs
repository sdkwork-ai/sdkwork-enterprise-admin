import assert from 'node:assert/strict';
import test from 'node:test';

import { createLocalConsoleService } from '../src/services/localConsoleService.ts';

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

  const created = await port.create('accounts', { title: '测试成员', email: 'test@acme.cn', subtitle: '本地测试', category: '研发', owner: '成员', status: 'active' });
  assert.equal(created.title, '测试成员');
  assert.deepEqual(created.meta, ['test@acme.cn', '尚未登录']);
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
