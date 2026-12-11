import assert from 'node:assert/strict';
import test from 'node:test';
import {
  H5_DEFAULT_BRAND_NAME,
  readH5RuntimeConfig,
  resolveH5BrandName,
  resolveH5BrandNameForLanguages,
} from '../src/config.ts';

const baseEnvironment = {
  VITE_SDKWORK_API_BASE_URL: 'https://api.birdcoder.com',
  VITE_SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
  VITE_SDKWORK_ENVIRONMENT: 'production',
  VITE_SDKWORK_PROFILE_ID: 'cloud.production',
  VITE_SDKWORK_RUNTIME_TARGET: 'browser',
};

test('resolveH5BrandName prefers an exact locale match', () => {
  const brand = { brandName: 'BirdCoder', brandNames: { 'zh-CN': '鸟码', 'en-US': 'BirdCoder' } };
  assert.equal(resolveH5BrandName(brand, 'zh-CN'), '鸟码');
  assert.equal(resolveH5BrandName(brand, 'en-US'), 'BirdCoder');
});

test('resolveH5BrandName falls back to the language match then the base name', () => {
  const brand = { brandName: 'BirdCoder', brandNames: { 'en-US': 'BirdCoder EN', 'zh-CN': '鸟码' } };
  assert.equal(resolveH5BrandName(brand, 'zh-TW'), '鸟码');
  assert.equal(resolveH5BrandName(brand, 'fr-FR'), 'BirdCoder');
});

test('resolveH5BrandNameForLanguages picks the first localized match in the preference list', () => {
  const brand = { brandName: 'BirdCoder', brandNames: { 'zh-CN': '鸟码', 'en-US': 'BirdCoder' } };
  assert.equal(resolveH5BrandNameForLanguages(brand, ['fr-FR', 'zh-TW']), '鸟码');
  assert.equal(resolveH5BrandNameForLanguages(brand, ['fr-FR', 'en-GB']), 'BirdCoder');
  assert.equal(resolveH5BrandNameForLanguages(brand, ['fr-FR', 'de-DE']), 'BirdCoder');
  assert.equal(resolveH5BrandNameForLanguages(brand, []), 'BirdCoder');
  assert.equal(resolveH5BrandNameForLanguages(undefined, ['zh-CN']), H5_DEFAULT_BRAND_NAME);
});

test('resolveH5BrandName uses the default brand when no identity is provided', () => {
  assert.equal(resolveH5BrandName(undefined, 'en-US'), H5_DEFAULT_BRAND_NAME);
  assert.equal(resolveH5BrandName({}, 'en-US'), H5_DEFAULT_BRAND_NAME);
  assert.equal(resolveH5BrandName({ brandName: '   ' }, 'en-US'), H5_DEFAULT_BRAND_NAME);
});

test('readH5RuntimeConfig reads the base and localized brand names from the environment', () => {
  const config = readH5RuntimeConfig({
    ...baseEnvironment,
    VITE_SDKWORK_OEM: 'birdcoder',
    VITE_SDKWORK_BRAND_NAME: 'BirdCoder',
    VITE_SDKWORK_OEM_LOCALES: 'en-US; zh-CN',
    VITE_SDKWORK_BRAND_NAME_EN_US: 'BirdCoder',
    VITE_SDKWORK_BRAND_NAME_ZH_CN: '鸟码',
  });

  assert.equal(config.brandName, 'BirdCoder');
  assert.deepEqual(config.brandNames, { 'en-US': 'BirdCoder', 'zh-CN': '鸟码' });
});

test('readH5RuntimeConfig omits brand fields when the environment declares none', () => {
  const config = readH5RuntimeConfig(baseEnvironment);
  assert.equal(config.brandName, undefined);
  assert.equal(config.brandNames, undefined);
});
