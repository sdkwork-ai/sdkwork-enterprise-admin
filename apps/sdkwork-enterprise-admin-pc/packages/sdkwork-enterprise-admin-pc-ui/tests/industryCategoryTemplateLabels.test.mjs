import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createIndustryCategoryTemplateLabels,
  formatIndustryCategoryTemplateMessage,
  industryCategoryTemplateChromeLabels,
} from '../src/labels/industryCategoryTemplateLabels.ts';

const host = {
  title: 'Category template library',
  subtitle: 'Pick an industry template.',
};

test('built-in chrome resolves zh locales to zh-CN and everything else to en-US', () => {
  assert.equal(industryCategoryTemplateChromeLabels('zh-CN').allIndustries, '全部行业');
  assert.equal(industryCategoryTemplateChromeLabels('zh').apply, '应用模板');
  assert.equal(industryCategoryTemplateChromeLabels('en-US').allIndustries, 'All industries');
  assert.equal(industryCategoryTemplateChromeLabels('fr-FR').apply, 'Apply template');
});

test('en-US and zh-CN chrome declare identical keys and placeholders', () => {
  const en = industryCategoryTemplateChromeLabels('en-US');
  const zh = industryCategoryTemplateChromeLabels('zh-CN');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/gu)].map((match) => match[1]).sort();
  for (const key of Object.keys(en)) {
    assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `placeholder mismatch for ${key}`);
  }
});

test('createIndustryCategoryTemplateLabels merges host copy with locale chrome and honors overrides', () => {
  const zh = createIndustryCategoryTemplateLabels('zh-CN', host);
  assert.equal(zh.locale, 'zh-CN');
  assert.equal(zh.title, 'Category template library');
  assert.equal(zh.subtitle, 'Pick an industry template.');
  assert.equal(zh.searchPlaceholder, '搜索模板名称或行业');
  assert.equal(zh.countsSummary, '{count} 个分类 · {depth} 层');

  const overridden = createIndustryCategoryTemplateLabels('en-US', host, { apply: 'Initialize catalog' });
  assert.equal(overridden.apply, 'Initialize catalog');
  assert.equal(overridden.cancel, 'Cancel');
});

test('formatIndustryCategoryTemplateMessage fills every placeholder', () => {
  assert.equal(
    formatIndustryCategoryTemplateMessage('{count} categories · {depth} levels', { count: 184, depth: 2 }),
    '184 categories · 2 levels',
  );
});
