import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import {
  clientDownloadsZhCn,
  type ClientDownloadsMessages,
} from './i18n/zh-CN/enterprise/client-downloads/page.ts';
import { clientDownloadsEnUs } from './i18n/en-US/enterprise/client-downloads/page.ts';
import {
  applicationsZhCn,
  type ApplicationsMessages,
} from './i18n/zh-CN/enterprise/applications/page.ts';
import { applicationsEnUs } from './i18n/en-US/enterprise/applications/page.ts';

/** Surface locale accepted by the client-downloads page. */
export type ClientDownloadsLocale = ConsoleLocale;

export type { ClientDownloadsMessages } from './i18n/zh-CN/enterprise/client-downloads/page.ts';

const catalogs: Readonly<Record<ClientDownloadsLocale, ClientDownloadsMessages>> = {
  'zh-CN': clientDownloadsZhCn,
  'en-US': clientDownloadsEnUs,
};

/** Resolves the client-downloads message catalog for one surface locale. */
export function clientDownloadsMessagesFor(locale: ClientDownloadsLocale): ClientDownloadsMessages {
  return catalogs[locale];
}

/** Surface locale accepted by the published-applications page. */
export type ApplicationsLocale = ConsoleLocale;

export type { ApplicationsMessages } from './i18n/zh-CN/enterprise/applications/page.ts';

const applicationCatalogs: Readonly<Record<ApplicationsLocale, ApplicationsMessages>> = {
  'zh-CN': applicationsZhCn,
  'en-US': applicationsEnUs,
};

/** Resolves the published-applications message catalog for one surface locale. */
export function applicationsMessagesFor(locale: ApplicationsLocale): ApplicationsMessages {
  return applicationCatalogs[locale];
}
