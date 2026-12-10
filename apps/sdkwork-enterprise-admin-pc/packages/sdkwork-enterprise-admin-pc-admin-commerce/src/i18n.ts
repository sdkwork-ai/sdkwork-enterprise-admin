import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { commerceZhCn } from './i18n/zh-CN/enterprise/commerce/commerce.ts';
import { commerceEnUs } from './i18n/en-US/enterprise/commerce/commerce.ts';

export type CommerceMessages = { readonly [Key in keyof typeof commerceZhCn]: string };
const catalogs: Readonly<Record<ConsoleLocale, CommerceMessages>> = { 'zh-CN': commerceZhCn, 'en-US': commerceEnUs };

export function commerceMessages(locale: ConsoleLocale): CommerceMessages {
  return catalogs[locale];
}

export function formatCommerceText(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/gu, (match, key: string) => String(values[key] ?? match));
}
