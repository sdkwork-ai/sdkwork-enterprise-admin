export const CONSOLE_LOCALES = ['zh-CN', 'en-US'] as const;

export type ConsoleLocale = (typeof CONSOLE_LOCALES)[number];

/**
 * Application default locale. It is used only after the persisted user choice
 * and every supported browser/OS language signal has been rejected, and it is
 * the single fallback of the adaptive negotiation (`I18N_SPEC.md` section 2,
 * step 5 `defaultLocale`).
 */
export const CONSOLE_DEFAULT_LOCALE: ConsoleLocale = 'en-US';

const CONSOLE_LOCALE_STORAGE_KEY = 'sdkwork.enterprise-admin.locale';

/**
 * Why the active locale was chosen, using the `I18N_SPEC.md` section 3
 * `source` vocabulary:
 *
 * - `user-preference` — the explicit choice persisted by this device.
 * - `accept-language` — the browser language preference list
 *   (`navigator.languages`, falling back to `navigator.language`).
 * - `system-default` — the operating system locale, or its time zone used as a
 *   regional hint after every language signal was rejected.
 * - `app-default` — {@link CONSOLE_DEFAULT_LOCALE}.
 */
export type ConsoleLocaleSource =
  | 'user-preference'
  | 'accept-language'
  | 'system-default'
  | 'app-default';

export interface ConsoleLocaleResolution {
  readonly locale: ConsoleLocale;
  readonly source: ConsoleLocaleSource;
  /** Winning raw tag, kept for diagnostics only; never authorization evidence. */
  readonly signal: string | null;
}

/**
 * Browser and operating-system locale signals read from one window.
 *
 * `browserLanguages` is the browser-configured preference list,
 * `systemLanguages` is the OS-derived locale chain (legacy OS language
 * properties first, then the `Intl` resolved locale), and `timeZone` is the
 * operating system time zone, consulted last as a regional hint.
 */
export interface ConsoleLocaleEnvironment {
  readonly storedPreference?: string | null | undefined;
  readonly browserLanguages?: readonly (string | null | undefined)[] | null | undefined;
  readonly systemLanguages?: readonly (string | null | undefined)[] | null | undefined;
  readonly timeZone?: string | null | undefined;
}

/**
 * Operating-system time zones that imply a regional default. Chinese-region
 * zones map to `zh-CN` because it is the only supported Chinese locale; other
 * zones deliberately stay unmapped so they keep the application default
 * instead of guessing a language from geography.
 */
const CONSOLE_TIME_ZONE_LOCALES: Readonly<Record<string, ConsoleLocale>> = Object.freeze({
  'asia/chongqing': 'zh-CN',
  'asia/chungking': 'zh-CN',
  'asia/harbin': 'zh-CN',
  'asia/hong_kong': 'zh-CN',
  'asia/kashgar': 'zh-CN',
  'asia/macau': 'zh-CN',
  'asia/shanghai': 'zh-CN',
  'asia/taipei': 'zh-CN',
  'asia/urumqi': 'zh-CN',
  prc: 'zh-CN',
});

interface ConsoleLocaleSignal {
  readonly locale: ConsoleLocale;
  readonly signal: string;
}

function tagPrefix(value: string | null | undefined): string {
  return value?.trim().replaceAll('_', '-').toLowerCase() ?? '';
}

function matchConsoleLocale(value: string | null | undefined): ConsoleLocale | null {
  const language = tagPrefix(value).split('-')[0] ?? '';
  if (language === 'zh') return 'zh-CN';
  if (language === 'en') return 'en-US';
  return null;
}

export function normalizeConsoleLocale(value: string | null | undefined): ConsoleLocale {
  return matchConsoleLocale(value) ?? CONSOLE_DEFAULT_LOCALE;
}

function firstSupportedLanguage(
  languages: readonly (string | null | undefined)[] | null | undefined,
): ConsoleLocaleSignal | null {
  for (const language of languages ?? []) {
    const locale = matchConsoleLocale(language);
    if (locale !== null) return { locale, signal: (language ?? '').trim() };
  }
  return null;
}

function resolveTimeZoneLocale(timeZone: string | null | undefined): ConsoleLocale | null {
  // Time zone ids keep their underscores (`Asia/Hong_Kong`), so they are only
  // trimmed and case-folded — never normalized like a BCP 47 language tag.
  const normalized = timeZone?.trim().toLowerCase() ?? '';
  return normalized.length === 0 ? null : CONSOLE_TIME_ZONE_LOCALES[normalized] ?? null;
}

/**
 * Picks the first supported locale from a browser/OS language preference list
 * (`navigator.languages`, falling back to the single `navigator.language`).
 * Unsupported entries are skipped, so `[fr-FR, zh-CN]` resolves to `zh-CN`
 * and `[fr-FR, en-GB]` to `en-US`; nothing supported falls back to
 * `CONSOLE_DEFAULT_LOCALE`.
 */
export function detectConsoleLocale(
  languages: readonly (string | null | undefined)[] | null | undefined,
): ConsoleLocale {
  return firstSupportedLanguage(languages)?.locale ?? CONSOLE_DEFAULT_LOCALE;
}

/**
 * Adaptive boot-time negotiation. Precedence, highest first:
 *
 * 1. `user-preference` — an explicit choice persisted on this device always
 *    wins, including over a later operating-system language change.
 * 2. `accept-language` — the browser's configured language list.
 * 3. `system-default` — the operating-system locale chain, so a browser whose
 *    languages are unsupported still adopts the system language.
 * 4. `system-default` — the operating-system time zone as a regional hint,
 *    reached only when no language signal is supported.
 * 5. `app-default` — {@link CONSOLE_DEFAULT_LOCALE}.
 *
 * Only tags this application ships catalogs for can win; an unsupported tag
 * never forces a handler-local fallback.
 */
export function resolveConsoleLocale(
  environment: ConsoleLocaleEnvironment,
): ConsoleLocaleResolution {
  const stored = matchConsoleLocale(environment.storedPreference);
  if (stored !== null) {
    return {
      locale: stored,
      source: 'user-preference',
      signal: (environment.storedPreference ?? '').trim(),
    };
  }

  const browser = firstSupportedLanguage(environment.browserLanguages);
  if (browser !== null) {
    return { locale: browser.locale, source: 'accept-language', signal: browser.signal };
  }

  const system = firstSupportedLanguage(environment.systemLanguages);
  if (system !== null) {
    return { locale: system.locale, source: 'system-default', signal: system.signal };
  }

  const zoneLocale = resolveTimeZoneLocale(environment.timeZone);
  if (zoneLocale !== null) {
    return {
      locale: zoneLocale,
      source: 'system-default',
      signal: (environment.timeZone ?? '').trim(),
    };
  }

  return { locale: CONSOLE_DEFAULT_LOCALE, source: 'app-default', signal: null };
}

/**
 * Initial locale precedence: an explicit user choice persisted in storage
 * always wins (when it names a supported language); otherwise the browser/OS
 * language list is auto-detected. An unrecognized stored value is ignored and
 * detection takes over instead of silently forcing `en-US`.
 */
export function resolveInitialConsoleLocale(
  stored: string | null | undefined,
  languages: readonly (string | null | undefined)[] | null | undefined,
): ConsoleLocale {
  return resolveConsoleLocale({ storedPreference: stored, browserLanguages: languages }).locale;
}

function readStoredPreference(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(CONSOLE_LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readNavigatorValue(key: string): unknown {
  if (typeof window === 'undefined') return undefined;
  const navigatorValue: unknown = window.navigator;
  if (navigatorValue === null || typeof navigatorValue !== 'object') return undefined;
  try {
    return Reflect.get(navigatorValue, key);
  } catch {
    return undefined;
  }
}

function readBrowserLanguages(): readonly string[] {
  const languages: unknown = readNavigatorValue('languages');
  if (Array.isArray(languages) && languages.length > 0) {
    return languages.filter((value): value is string => typeof value === 'string');
  }
  const language: unknown = readNavigatorValue('language');
  return typeof language === 'string' ? [language] : [];
}

/**
 * OS language chain: the legacy `navigator.userLanguage` / `systemLanguage`
 * properties report the operating-system language directly on hosts that still
 * expose them, and `Intl.DateTimeFormat().resolvedOptions().locale` reports the
 * ICU default locale, which follows the OS regional settings on desktop hosts.
 */
function readSystemLanguages(): readonly string[] {
  const languages: string[] = [];
  for (const key of ['userLanguage', 'systemLanguage']) {
    const value: unknown = readNavigatorValue(key);
    if (typeof value === 'string' && value.trim().length > 0) languages.push(value);
  }
  try {
    const resolved = new Intl.DateTimeFormat().resolvedOptions().locale;
    if (typeof resolved === 'string' && resolved.trim().length > 0) languages.push(resolved);
  } catch {
    // Keep the chain usable when the runtime cannot resolve an ICU locale.
  }
  return languages;
}

function readTimeZone(): string | null {
  try {
    const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof timeZone === 'string' && timeZone.trim().length > 0 ? timeZone : null;
  } catch {
    return null;
  }
}

/** Reads every locale signal of the current window, once per decision. */
export function readConsoleLocaleEnvironment(): ConsoleLocaleEnvironment {
  if (typeof window === 'undefined') return {};
  return {
    storedPreference: readStoredPreference(),
    browserLanguages: readBrowserLanguages(),
    systemLanguages: readSystemLanguages(),
    timeZone: readTimeZone(),
  };
}

let activeResolution: ConsoleLocaleResolution = resolveConsoleLocale(readConsoleLocaleEnvironment());
const listeners = new Set<() => void>();

function notifyConsoleLocale(): void {
  listeners.forEach((listener) => listener());
}

export function getConsoleLocale(): ConsoleLocale {
  return activeResolution.locale;
}

/** Full resolution of the active locale: which signal won and why. */
export function getConsoleLocaleResolution(): ConsoleLocaleResolution {
  return activeResolution;
}

export function subscribeConsoleLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setConsoleLocale(locale: ConsoleLocale): void {
  activeResolution = { locale, source: 'user-preference', signal: locale };
  try {
    window.localStorage.setItem(CONSOLE_LOCALE_STORAGE_KEY, locale);
  } catch {
    notifyConsoleLocale();
    return;
  }
  notifyConsoleLocale();
}

/**
 * Re-runs adaptive negotiation (browser or OS language changed). An explicit
 * user choice short-circuits the re-detection, so a stored preference is never
 * silently replaced.
 */
function revalidateConsoleLocale(): void {
  const environment = readConsoleLocaleEnvironment();
  if (matchConsoleLocale(environment.storedPreference) !== null) return;
  const next = resolveConsoleLocale(environment);
  if (next.locale === activeResolution.locale && next.source === activeResolution.source) return;
  activeResolution = next;
  notifyConsoleLocale();
}

/**
 * Keeps the active locale adaptive while the user has not chosen one: when the
 * browser reports a language change, the locale is renegotiated from the new
 * browser/OS configuration and subscribers re-render with the new catalogs.
 * Returns an unsubscribe function for the owning provider effect.
 */
export function watchConsoleLocaleEnvironment(): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  window.addEventListener('languagechange', revalidateConsoleLocale);
  return () => {
    if (typeof window.removeEventListener === 'function') {
      window.removeEventListener('languagechange', revalidateConsoleLocale);
    }
  };
}
