import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import {
  getConsoleLocale,
  setConsoleLocale,
  subscribeConsoleLocale,
  watchConsoleLocaleEnvironment,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core/locale';
import { shellCommonZhCn } from '../i18n/zh-CN/enterprise/shell/common.js';
import { shellCommonEnUs } from '../i18n/en-US/enterprise/shell/common.js';

export interface ConsoleLocaleController {
  readonly locale: ConsoleLocale;
  readonly setLocale: (locale: ConsoleLocale) => void;
  readonly formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  readonly formatDate: (value: Date | string, options?: Intl.DateTimeFormatOptions) => string;
}

const ConsoleLocaleContext = createContext<ConsoleLocaleController | null>(null);

export function ConsoleLocaleProvider({ children }: { readonly children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeConsoleLocale, getConsoleLocale, getConsoleLocale);
  const messages = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;

  // Adaptive default: while no explicit choice is stored, a browser/OS language
  // change renegotiates the locale and re-renders the shell with the new
  // catalogs. A stored choice short-circuits the re-detection in the core.
  useEffect(() => watchConsoleLocaleEnvironment(), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = messages.documentTitle;
    document.querySelector('meta[name="description"]')?.setAttribute('content', messages.documentDescription);
    document.querySelector('.ea-skip-link')?.setAttribute('href', '#main-content');
    const skipLink = document.querySelector('.ea-skip-link');
    if (skipLink !== null) skipLink.textContent = messages.skipToContent;
  }, [locale, messages]);

  return (
    <ConsoleLocaleContext.Provider value={{
      locale,
      setLocale: setConsoleLocale,
      formatNumber: (value, options) => new Intl.NumberFormat(locale, options).format(value),
      formatDate: (value, options) => new Intl.DateTimeFormat(locale, options).format(value instanceof Date ? value : new Date(value)),
    }}>
      {children}
    </ConsoleLocaleContext.Provider>
  );
}

export function useConsoleLocale(): ConsoleLocaleController {
  const controller = useContext(ConsoleLocaleContext);
  if (controller === null) throw new Error('useConsoleLocale must be used within ConsoleLocaleProvider.');
  return controller;
}
