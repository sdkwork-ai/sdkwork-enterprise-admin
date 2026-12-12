import type { PluginsLocale, PluginsMessages } from './keys/enterprise/plugins.ts';
import { pluginsEnUs } from './en-US/enterprise/plugins/page.ts';
import { pluginsZhCn } from './zh-CN/enterprise/plugins/page.ts';

const pluginsMessages: Readonly<Record<PluginsLocale, PluginsMessages>> = {
  'zh-CN': pluginsZhCn,
  'en-US': pluginsEnUs,
};

export function messagesFor(locale: PluginsLocale): PluginsMessages {
  return pluginsMessages[locale];
}

export type { PluginsLocale, PluginsMessages } from './keys/enterprise/plugins.ts';
