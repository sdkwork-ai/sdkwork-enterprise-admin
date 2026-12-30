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

// Authenticated sessions may present the current organization name as the
// document title. Owners are tracked independently so a nested authenticated
// surface and the shell never overwrite each other's cleanup on unmount.
const documentTitleOwners = new Map<symbol, string>();

function resolveConsoleDocumentTitle(): string {
  let organizationTitle: string | null = null;
  for (const title of documentTitleOwners.values()) organizationTitle = title;
  if (organizationTitle !== null) return organizationTitle;
  const locale = getConsoleLocale();
  return (locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs).documentTitle;
}

function applyConsoleDocumentTitle(): void {
  if (typeof document === 'undefined') return;
  document.title = resolveConsoleDocumentTitle();
}

/**
 * Sets the document title to the authenticated organization name while the
 * calling surface is mounted. Passing no name (or an empty name) restores the
 * localized application title.
 */
export function useConsoleDocumentTitle(title: string | null | undefined): void {
  const normalized = typeof title === 'string' && title.trim().length > 0 ? title.trim() : null;
  useEffect(() => {
    if (normalized === null) return;
    const owner = Symbol('console-document-title');
    documentTitleOwners.set(owner, normalized);
    applyConsoleDocumentTitle();
    return () => {
      documentTitleOwners.delete(owner);
      applyConsoleDocumentTitle();
    };
  }, [normalized]);
}

export function ConsoleLocaleProvider({ children }: { readonly children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeConsoleLocale, getConsoleLocale, getConsoleLocale);
  const messages = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;

  // Adaptive default: while no explicit choice is stored, a browser/OS language
  // change renegotiates the locale and re-renders the shell with the new
  // catalogs. A stored choice short-circuits the re-detection in the core.
  useEffect(() => watchConsoleLocaleEnvironment(), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    applyConsoleDocumentTitle();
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
