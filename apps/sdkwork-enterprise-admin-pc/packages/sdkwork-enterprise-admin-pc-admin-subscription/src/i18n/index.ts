import { teamSubscriptionZhCn } from './zh-CN/enterprise/subscription/page.ts';
import { teamSubscriptionEnUs } from './en-US/enterprise/subscription/page.ts';
import type { TeamSubscriptionMessages } from './zh-CN/enterprise/subscription/page.ts';

export { teamSubscriptionEnUs, teamSubscriptionZhCn };
export type { TeamSubscriptionMessages };

export type TeamSubscriptionLocale = 'zh-CN' | 'en-US';

export function teamSubscriptionMessagesFor(locale: TeamSubscriptionLocale): TeamSubscriptionMessages {
  return locale === 'zh-CN' ? teamSubscriptionZhCn : teamSubscriptionEnUs;
}
