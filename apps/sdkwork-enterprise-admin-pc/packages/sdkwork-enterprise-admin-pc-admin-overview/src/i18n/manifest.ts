import type { OverviewLocale, OverviewMessages } from './keys/enterprise/overview/page.ts';
import { overviewEnUs } from './en-US/enterprise/overview/page.ts';
import { overviewZhCn } from './zh-CN/enterprise/overview/page.ts';

export type { OverviewLocale, OverviewMessages } from './keys/enterprise/overview/page.ts';

const overviewMessages: Readonly<Record<OverviewLocale, OverviewMessages>> = {
  'zh-CN': overviewZhCn,
  'en-US': overviewEnUs,
};

/** Resolves the overview catalog for an explicit console locale; no browser language detection. */
export function overviewMessagesFor(locale: OverviewLocale): OverviewMessages {
  return overviewMessages[locale];
}
