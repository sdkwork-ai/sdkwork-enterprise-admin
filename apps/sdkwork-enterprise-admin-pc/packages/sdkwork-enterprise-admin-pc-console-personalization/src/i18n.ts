import { personalizationEnUs } from './i18n/en-US/enterprise/personalization/page.ts';
import { personalizationZhCn } from './i18n/zh-CN/enterprise/personalization/page.ts';
import type { PersonalizationLocale, PersonalizationMessages } from './i18n/manifest.ts';

export type { PersonalizationLocale, PersonalizationMessages } from './i18n/manifest.ts';

export function personalizationMessagesFor(locale: PersonalizationLocale): PersonalizationMessages {
  return locale === 'zh-CN' ? personalizationZhCn : personalizationEnUs;
}

export function formatPersonalizationMessage(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, value), template);
}
