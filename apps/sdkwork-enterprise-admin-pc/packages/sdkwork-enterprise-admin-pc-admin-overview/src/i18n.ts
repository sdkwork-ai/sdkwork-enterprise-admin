import { overviewEnUs } from './i18n/en-US/enterprise/overview/page.ts';
import { overviewZhCn } from './i18n/zh-CN/enterprise/overview/page.ts';
import type { OverviewLocale, OverviewMessages } from './i18n/manifest.ts';

export type { OverviewLocale, OverviewMessages } from './i18n/manifest.ts';

/** Resolves the overview catalog for an explicit console locale; no browser language detection. */
export function overviewMessagesFor(locale: OverviewLocale): OverviewMessages {
  return locale === 'zh-CN' ? overviewZhCn : overviewEnUs;
}

/** Replaces `{name}` placeholders in a localized catalog template. */
export function formatOverviewMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}
