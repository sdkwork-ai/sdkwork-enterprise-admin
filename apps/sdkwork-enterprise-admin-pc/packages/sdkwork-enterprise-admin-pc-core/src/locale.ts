export const CONSOLE_LOCALES = ['zh-CN', 'en-US'] as const;

export type ConsoleLocale = (typeof CONSOLE_LOCALES)[number];

const CONSOLE_LOCALE_STORAGE_KEY = 'sdkwork.enterprise-admin.locale';

export function normalizeConsoleLocale(value: string | null | undefined): ConsoleLocale {
  const normalized = value?.trim().replaceAll('_', '-').toLowerCase() ?? '';
  return normalized.startsWith('zh') ? 'zh-CN' : 'en-US';
}

function tagPrefix(value: string | null | undefined): string {
  return value?.trim().replaceAll('_', '-').toLowerCase() ?? '';
}

/**
 * Picks the first supported locale from a browser/OS language preference list
 * (`navigator.languages`, falling back to the single `navigator.language`).
 * Unsupported entries are skipped, so `[fr-FR, zh-CN]` resolves to `zh-CN`
 * and `[fr-FR, en-GB]` to `en-US`; nothing supported falls back to `en-US`.
 */
export function detectConsoleLocale(
  languages: readonly (string | null | undefined)[] | null | undefined,
): ConsoleLocale {
  for (const language of languages ?? []) {
    const tag = tagPrefix(language);
    if (tag.startsWith('zh')) return 'zh-CN';
    if (tag.startsWith('en')) return 'en-US';
  }
  return 'en-US';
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
  const tag = tagPrefix(stored);
  if (tag.startsWith('zh') || tag.startsWith('en')) {
    return normalizeConsoleLocale(stored);
  }
  return detectConsoleLocale(languages);
}

function readInitialLocale(): ConsoleLocale {
  if (typeof window === 'undefined') return 'en-US';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(CONSOLE_LOCALE_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const languages = window.navigator.languages?.length
    ? window.navigator.languages
    : [window.navigator.language];
  return resolveInitialConsoleLocale(stored, languages);
}

let activeLocale = readInitialLocale();
const listeners = new Set<() => void>();

export function getConsoleLocale(): ConsoleLocale {
  return activeLocale;
}

export function subscribeConsoleLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setConsoleLocale(locale: ConsoleLocale): void {
  activeLocale = locale;
  try {
    window.localStorage.setItem(CONSOLE_LOCALE_STORAGE_KEY, locale);
  } catch {
    listeners.forEach((listener) => listener());
    return;
  }
  listeners.forEach((listener) => listener());
}
