import {
  consoleNavigation,
  type ConsoleLocale,
  type ConsoleModule,
  type ConsoleNavigationGroup,
  type ResolvedConsoleNavigation,
  resolveConsoleModule,
  resolveConsoleNavigation,
} from '@sdkwork/enterprise-admin-pc-core';
import { shellNavigationZhCn } from './i18n/zh-CN/enterprise/shell/navigation.js';
import { shellNavigationEnUs } from './i18n/en-US/enterprise/shell/navigation.js';

type NavigationMessages = {
  readonly groups: Readonly<Record<string, {
    readonly label: string;
    readonly items: Readonly<Record<string, readonly [string, string, string]>>;
  }>>;
};

export function localizeConsoleNavigation(locale: ConsoleLocale): readonly ConsoleNavigationGroup[] {
  const messages: NavigationMessages = locale === 'zh-CN' ? shellNavigationZhCn : shellNavigationEnUs;
  return consoleNavigation.map((group) => {
    const translated = messages.groups[group.id];
    if (translated === undefined) throw new Error(`Missing navigation messages for ${group.id}.`);
    return {
      ...group,
      label: translated.label,
      children: group.children.map((entry) => {
        const value = translated.items[entry.id];
        if (value === undefined) throw new Error(`Missing navigation messages for ${entry.id}.`);
        return { ...entry, label: value[0], description: value[1], keywords: value[2].split(' ') };
      }),
    };
  });
}

export function localizeResolvedConsoleNavigation(pageId: Parameters<typeof resolveConsoleNavigation>[0], locale: ConsoleLocale): ResolvedConsoleNavigation {
  const resolved = resolveConsoleNavigation(pageId);
  const groups = localizeConsoleNavigation(locale);
  const group = groups.find((entry) => entry.id === resolved.group.id) ?? groups[0];
  const item = group?.children.find((entry) => entry.id === resolved.item.id) ?? group?.children[0] ?? resolved.item;
  if (group === undefined) return resolved;
  return { group, item };
}

export function localizeConsoleModule(pageId: Parameters<typeof resolveConsoleModule>[0], locale: ConsoleLocale): ConsoleModule {
  const module = resolveConsoleModule(pageId);
  const messages = locale === 'zh-CN' ? shellNavigationZhCn : shellNavigationEnUs;
  return { ...module, label: messages.home.label, description: messages.home.description };
}
