export const CONSOLE_LOCALES = ['zh-CN', 'en-US'] as const;

export type ConsoleLocale = (typeof CONSOLE_LOCALES)[number];

const CONSOLE_LOCALE_STORAGE_KEY = 'sdkwork.enterprise-admin.locale';

export function normalizeConsoleLocale(value: string | null | undefined): ConsoleLocale {
  const normalized = value?.trim().replaceAll('_', '-').toLowerCase() ?? '';
  return normalized.startsWith('zh') ? 'zh-CN' : 'en-US';
}

function readInitialLocale(): ConsoleLocale {
  if (typeof window === 'undefined') return 'en-US';
  try {
    const stored = window.localStorage.getItem(CONSOLE_LOCALE_STORAGE_KEY);
    if (stored !== null) return normalizeConsoleLocale(stored);
  } catch {
    return normalizeConsoleLocale(window.navigator.language);
  }
  return normalizeConsoleLocale(window.navigator.language);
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
