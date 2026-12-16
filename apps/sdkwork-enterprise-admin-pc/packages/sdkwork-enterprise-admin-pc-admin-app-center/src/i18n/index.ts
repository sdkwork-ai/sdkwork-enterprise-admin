import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { appCenterZhCn, type AppCenterMessages } from './zh-CN/enterprise/app-center/page.ts';
import { appCenterEnUs } from './en-US/enterprise/app-center/page.ts';

export type { AppCenterMessages } from './zh-CN/enterprise/app-center/page.ts';

const catalogs: Readonly<Record<ConsoleLocale, AppCenterMessages>> = {
  'zh-CN': appCenterZhCn,
  'en-US': appCenterEnUs,
};

/** Resolves the application-center message catalog for one console locale. */
export function appCenterMessagesFor(locale: ConsoleLocale): AppCenterMessages {
  return catalogs[locale];
}
