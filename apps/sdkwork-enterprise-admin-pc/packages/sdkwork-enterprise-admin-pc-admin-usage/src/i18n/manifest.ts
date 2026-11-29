import type { UsageLocale, UsageMessages } from './keys/enterprise/usage/page.ts';
import { usageEnUs } from './en-US/enterprise/usage/page.ts';
import { usageZhCn } from './zh-CN/enterprise/usage/page.ts';

export type { UsageLocale, UsageMessages } from './keys/enterprise/usage/page.ts';

const usageMessages: Readonly<Record<UsageLocale, UsageMessages>> = {
  'zh-CN': usageZhCn,
  'en-US': usageEnUs,
};

/** Resolves the usage catalog for an explicit console locale; no browser language detection. */
export function usageMessagesFor(locale: UsageLocale): UsageMessages {
  return usageMessages[locale];
}
