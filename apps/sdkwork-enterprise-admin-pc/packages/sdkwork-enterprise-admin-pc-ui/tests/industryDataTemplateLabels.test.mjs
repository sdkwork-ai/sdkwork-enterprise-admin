import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createIndustryDataTemplateLabels,
  formatIndustryDataTemplateMessage,
  industryDataTemplateChromeLabels,
} from '../src/labels/industryDataTemplateLabels.ts';

const host = {
  title: 'Data template library',
  subtitle: 'Pick an industry data template.',
};

test('built-in chrome resolves zh locales to zh-CN and everything else to en-US', () => {
  assert.equal(industryDataTemplateChromeLabels('zh-CN').allIndustries, '全部行业');
  assert.equal(industryDataTemplateChromeLabels('zh').apply, '导入数据模板');
  assert.equal(industryDataTemplateChromeLabels('en-US').allIndustries, 'All industries');
  assert.equal(industryDataTemplateChromeLabels('fr-FR').apply, 'Import data template');
});

test('en-US and zh-CN chrome declare identical keys and placeholders', () => {
  const en = industryDataTemplateChromeLabels('en-US');
  const zh = industryDataTemplateChromeLabels('zh-CN');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/gu)].map((match) => match[1]).sort();
  for (const key of Object.keys(en)) {
    assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `placeholder mismatch for ${key}`);
  }
});

test('createIndustryDataTemplateLabels merges host copy with locale chrome and honors overrides', () => {
  const zh = createIndustryDataTemplateLabels('zh-CN', host);
  assert.equal(zh.locale, 'zh-CN');
  assert.equal(zh.title, 'Data template library');
  assert.equal(zh.subtitle, 'Pick an industry data template.');
  assert.equal(zh.searchPlaceholder, '搜索数据模板、条目或行业');
  assert.equal(zh.countsSummary, '{count} 条数据 · {categories} 个分类');

  const overridden = createIndustryDataTemplateLabels('en-US', host, { apply: 'Seed data' });
  assert.equal(overridden.apply, 'Seed data');
  assert.equal(overridden.cancel, 'Cancel');
});

test('formatIndustryDataTemplateMessage fills every placeholder', () => {
  assert.equal(
    formatIndustryDataTemplateMessage('{count} items · {categories} categories', { count: 15, categories: 15 }),
    '15 items · 15 categories',
  );
});
