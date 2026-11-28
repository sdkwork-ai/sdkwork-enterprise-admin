import test from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
globalThis.window = {
  navigator: { language: 'zh-CN' },
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
};

const {
  getConsoleLocale,
  normalizeConsoleLocale,
  setConsoleLocale,
  subscribeConsoleLocale,
} = await import('../src/locale.ts');

test('locale initializes from browser language and normalizes supported locales', () => {
  assert.equal(getConsoleLocale(), 'zh-CN');
  assert.equal(normalizeConsoleLocale('zh_Hans_CN'), 'zh-CN');
  assert.equal(normalizeConsoleLocale('en_GB'), 'en-US');
  assert.equal(normalizeConsoleLocale('fr-FR'), 'en-US');
  assert.equal(normalizeConsoleLocale(null), 'en-US');
});

test('locale changes persist and notify subscribers synchronously', () => {
  let notifications = 0;
  const unsubscribe = subscribeConsoleLocale(() => { notifications += 1; });
  setConsoleLocale('en-US');
  assert.equal(getConsoleLocale(), 'en-US');
  assert.equal(storage.get('sdkwork.enterprise-admin.locale'), 'en-US');
  assert.equal(notifications, 1);
  unsubscribe();
  setConsoleLocale('zh-CN');
  assert.equal(notifications, 1);
});

test('locale still updates when storage is unavailable', () => {
  const original = window.localStorage;
  window.localStorage = { getItem: () => null, setItem: () => { throw new Error('blocked'); } };
  let notifications = 0;
  const unsubscribe = subscribeConsoleLocale(() => { notifications += 1; });
  assert.doesNotThrow(() => setConsoleLocale('en-US'));
  assert.equal(getConsoleLocale(), 'en-US');
  assert.equal(notifications, 1);
  unsubscribe();
  window.localStorage = original;
});
