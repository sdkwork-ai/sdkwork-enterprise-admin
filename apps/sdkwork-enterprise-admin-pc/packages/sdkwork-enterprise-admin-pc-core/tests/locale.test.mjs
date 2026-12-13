import test from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
const languageChangeListeners = new Set();

function emitLanguageChange() {
  for (const listener of [...languageChangeListeners]) listener();
}

globalThis.window = {
  navigator: { language: 'zh-CN', languages: ['zh-CN'] },
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
  addEventListener: (type, listener) => {
    if (type === 'languagechange') languageChangeListeners.add(listener);
  },
  removeEventListener: (type, listener) => {
    if (type === 'languagechange') languageChangeListeners.delete(listener);
  },
};

const {
  CONSOLE_DEFAULT_LOCALE,
  detectConsoleLocale,
  getConsoleLocale,
  getConsoleLocaleResolution,
  normalizeConsoleLocale,
  resolveConsoleLocale,
  resolveInitialConsoleLocale,
  setConsoleLocale,
  subscribeConsoleLocale,
  watchConsoleLocaleEnvironment,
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

test('adaptive negotiation reports which browser or OS signal chose the locale', () => {
  // 1. The explicit device preference outranks every environment signal.
  assert.deepEqual(
    resolveConsoleLocale({ storedPreference: 'en-US', browserLanguages: ['zh-CN'] }),
    { locale: 'en-US', source: 'user-preference', signal: 'en-US' },
  );
  assert.deepEqual(
    resolveConsoleLocale({ storedPreference: ' ZH_tw ', browserLanguages: ['en-US'] }),
    { locale: 'zh-CN', source: 'user-preference', signal: 'ZH_tw' },
  );
  // 2. The browser-configured language list outranks the OS language.
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['en-GB', 'zh-CN'], systemLanguages: ['zh-CN'] }),
    { locale: 'en-US', source: 'accept-language', signal: 'en-GB' },
  );
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['zh-TW'], systemLanguages: ['en-US'] }),
    { locale: 'zh-CN', source: 'accept-language', signal: 'zh-TW' },
  );
});

test('an unsupported browser language falls back to the operating system locale', () => {
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['fr-FR', 'de-DE'], systemLanguages: ['zh-CN'] }),
    { locale: 'zh-CN', source: 'system-default', signal: 'zh-CN' },
  );
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['fr-FR'], systemLanguages: ['fr-CA', 'en-US'] }),
    { locale: 'en-US', source: 'system-default', signal: 'en-US' },
  );
  // The unsupported stored preference never wins; OS detection takes over.
  assert.deepEqual(
    resolveConsoleLocale({ storedPreference: 'fr-FR', systemLanguages: ['zh-CN'] }),
    { locale: 'zh-CN', source: 'system-default', signal: 'zh-CN' },
  );
});

test('the operating system time zone is the last regional hint before the app default', () => {
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['fr-FR'], systemLanguages: ['de-DE'], timeZone: 'Asia/Shanghai' }),
    { locale: 'zh-CN', source: 'system-default', signal: 'Asia/Shanghai' },
  );
  assert.deepEqual(
    resolveConsoleLocale({ timeZone: 'asia/hong_kong' }),
    { locale: 'zh-CN', source: 'system-default', signal: 'asia/hong_kong' },
  );
  // Unmapped zones keep the neutral application default instead of guessing.
  assert.deepEqual(
    resolveConsoleLocale({ browserLanguages: ['fr-FR'], systemLanguages: ['de-DE'], timeZone: 'Europe/Paris' }),
    { locale: 'en-US', source: 'app-default', signal: null },
  );
  assert.deepEqual(
    resolveConsoleLocale({}),
    { locale: CONSOLE_DEFAULT_LOCALE, source: 'app-default', signal: null },
  );
});

test('the active locale exposes its resolution source', () => {
  setConsoleLocale('en-US');
  assert.deepEqual(
    getConsoleLocaleResolution(),
    { locale: 'en-US', source: 'user-preference', signal: 'en-US' },
  );
});

test('a browser language change renegotiates while no choice is stored', () => {
  storage.delete('sdkwork.enterprise-admin.locale');
  window.navigator = { language: 'en-US', languages: ['en-US'] };
  const unsubscribe = watchConsoleLocaleEnvironment();
  emitLanguageChange();
  assert.equal(getConsoleLocale(), 'en-US');
  assert.equal(getConsoleLocaleResolution().source, 'accept-language');

  window.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
  emitLanguageChange();
  assert.equal(getConsoleLocale(), 'zh-CN');
  assert.equal(getConsoleLocaleResolution().source, 'accept-language');

  unsubscribe();
  assert.equal(languageChangeListeners.size, 0);
  window.navigator = { language: 'en-US', languages: ['en-US'] };
  emitLanguageChange();
  assert.equal(getConsoleLocale(), 'zh-CN');
});

test('an explicit user choice is never replaced by a later language change', () => {
  const unsubscribe = watchConsoleLocaleEnvironment();
  setConsoleLocale('zh-CN');
  window.navigator = { language: 'en-US', languages: ['en-US'] };
  emitLanguageChange();
  assert.equal(getConsoleLocale(), 'zh-CN');
  assert.equal(getConsoleLocaleResolution().source, 'user-preference');
  unsubscribe();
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
