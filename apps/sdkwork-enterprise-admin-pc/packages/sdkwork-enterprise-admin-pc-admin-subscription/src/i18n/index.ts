import { teamSubscriptionZhCn } from './zh-CN/enterprise/subscription/page.ts';
import { teamSubscriptionEnUs } from './en-US/enterprise/subscription/page.ts';
import { teamSurfaceEnUs } from './en-US/enterprise/subscription/teamSurface.ts';
import { teamSurfaceZhCn } from './zh-CN/enterprise/subscription/teamSurface.ts';
import type { TeamSubscriptionMessages } from './zh-CN/enterprise/subscription/page.ts';

export { teamSubscriptionEnUs, teamSubscriptionZhCn };
export type { TeamSubscriptionMessages };

export type TeamSubscriptionLocale = 'zh-CN' | 'en-US';

export function teamSubscriptionMessagesFor(locale: TeamSubscriptionLocale): TeamSubscriptionMessages {
  return locale === 'zh-CN' ? teamSubscriptionZhCn : teamSubscriptionEnUs;
}

/**
 * Copy for the shared membership team subscription surface. The keys are the
 * shared surface's translate keys; both locales carry the full key set.
 */
export function teamSurfaceMessagesFor(locale: TeamSubscriptionLocale): Readonly<Record<string, string>> {
  return locale === 'zh-CN' ? teamSurfaceZhCn : teamSurfaceEnUs;
}
