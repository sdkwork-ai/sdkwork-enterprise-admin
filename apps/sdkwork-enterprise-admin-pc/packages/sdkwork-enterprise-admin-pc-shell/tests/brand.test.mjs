import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_CONSOLE_BRAND, resolveConsoleBrandName } from '../src/brand.ts';

test('localized brand name is selected for the active locale', () => {
  const brand = {
    brandName: 'BirdCoder',
    brandNames: { 'en-US': 'BirdCoder', 'zh-CN': '鸟码' },
  };
  assert.equal(resolveConsoleBrandName(brand, 'en-US'), 'BirdCoder');
  assert.equal(resolveConsoleBrandName(brand, 'zh-CN'), '鸟码');
});

test('missing locale falls back to the default brand name then the platform default', () => {
  const brand = { brandName: 'Aidaxuesheng', brandNames: { 'zh-CN': '爱大学生' } };
  assert.equal(resolveConsoleBrandName(brand, 'en-US'), 'Aidaxuesheng');
  assert.equal(resolveConsoleBrandName(undefined, 'zh-CN'), DEFAULT_CONSOLE_BRAND.brandName);
  assert.equal(
    resolveConsoleBrandName({ brandName: '   ', brandNames: { 'zh-CN': '' } }, 'zh-CN'),
    DEFAULT_CONSOLE_BRAND.brandName,
  );
});
