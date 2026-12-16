import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { oauthAccountsZhCn, type OAuthAccountsMessages } from './zh-CN/enterprise/oauth-accounts/page.ts';
import { oauthAccountsEnUs } from './en-US/enterprise/oauth-accounts/page.ts';

export type { OAuthAccountsMessages } from './zh-CN/enterprise/oauth-accounts/page.ts';

const catalogs: Readonly<Record<ConsoleLocale, OAuthAccountsMessages>> = {
  'zh-CN': oauthAccountsZhCn,
  'en-US': oauthAccountsEnUs,
};

/** Resolves the OAuth account-center message catalog for one console locale. */
export function oauthAccountsMessagesFor(locale: ConsoleLocale): OAuthAccountsMessages {
  return catalogs[locale];
}
