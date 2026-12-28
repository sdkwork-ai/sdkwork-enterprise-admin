import assert from 'node:assert/strict';
import test from 'node:test';

import {
  catalogItemPickerChromeLabels,
  createCatalogItemPickerLabels,
  formatCatalogItemMessage,
} from '../src/labels/catalogItemPickerLabels.ts';

const host = {
  searchPlaceholder: 'Search items',
  loading: 'Loading items…',
  loadFailed: 'Items failed to load.',
  noCandidates: 'No items yet.',
  requiredSelection: 'Select an item.',
};

test('built-in chrome resolves zh locales to zh-CN and everything else to en-US', () => {
  assert.equal(catalogItemPickerChromeLabels('zh-CN').confirm, '确定');
  assert.equal(catalogItemPickerChromeLabels('zh').cancel, '取消');
  assert.equal(catalogItemPickerChromeLabels('en-US').confirm, 'Confirm');
  assert.equal(catalogItemPickerChromeLabels('fr-FR').confirm, 'Confirm');
});

test('createCatalogItemPickerLabels merges host copy with locale chrome and honors overrides', () => {
  const zh = createCatalogItemPickerLabels('zh-CN', host);
  assert.equal(zh.locale, 'zh-CN');
  assert.equal(zh.searchPlaceholder, 'Search items');
  assert.equal(zh.selectedCount, '已选 {count} 个');
  assert.equal(zh.noResults, '没有匹配的选项。');

  const overridden = createCatalogItemPickerLabels('en-US', host, { confirm: 'Pick' });
  assert.equal(overridden.confirm, 'Pick');
  assert.equal(overridden.cancel, 'Cancel');
});

test('formatCatalogItemMessage fills every placeholder', () => {
  assert.equal(formatCatalogItemMessage('{count} selected', { count: 2 }), '2 selected');
  assert.equal(formatCatalogItemMessage('已选 {count} 个', { count: 0 }), '已选 0 个');
});
