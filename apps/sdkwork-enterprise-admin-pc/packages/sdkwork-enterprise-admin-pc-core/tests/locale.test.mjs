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
  detectConsoleLocale,
  getConsoleLocale,
  normalizeConsoleLocale,
  resolveInitialConsoleLocale,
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

test('browser language detection picks the first supported entry of the preference list', () => {
  assert.equal(detectConsoleLocale(['zh-CN']), 'zh-CN');
  assert.equal(detectConsoleLocale(['zh-Hans-CN', 'en-US']), 'zh-CN');
  assert.equal(detectConsoleLocale(['fr-FR', 'zh-CN']), 'zh-CN');
  assert.equal(detectConsoleLocale(['fr-FR', 'en-GB']), 'en-US');
  assert.equal(detectConsoleLocale(['en-US', 'zh-CN']), 'en-US');
  assert.equal(detectConsoleLocale(['fr-FR', 'de-DE']), 'en-US');
  assert.equal(detectConsoleLocale([]), 'en-US');
  assert.equal(detectConsoleLocale(undefined), 'en-US');
  assert.equal(detectConsoleLocale([null, ' ZH_tw ']), 'zh-CN');
});

test('a stored user choice always wins over browser detection', () => {
  assert.equal(resolveInitialConsoleLocale('en-US', ['zh-CN']), 'en-US');
  assert.equal(resolveInitialConsoleLocale('zh-CN', ['en-US']), 'zh-CN');
  assert.equal(resolveInitialConsoleLocale('zh_HK', ['en-US']), 'zh-CN');
  // No stored choice: detect from the browser/OS list.
  assert.equal(resolveInitialConsoleLocale(null, ['fr-FR', 'zh-CN']), 'zh-CN');
  assert.equal(resolveInitialConsoleLocale(undefined, ['en-GB']), 'en-US');
  // Unrecognized stored values fall through to detection instead of forcing en-US.
  assert.equal(resolveInitialConsoleLocale('fr-FR', ['zh-CN']), 'zh-CN');
  assert.equal(resolveInitialConsoleLocale('', ['en-US']), 'en-US');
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
