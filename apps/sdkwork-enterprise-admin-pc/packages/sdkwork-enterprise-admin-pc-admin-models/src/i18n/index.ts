import type { ModelsPageMessages } from './zh-CN/enterprise/models/page.ts';
import { modelsPageZhCn } from './zh-CN/enterprise/models/page.ts';
import { modelsPageEnUs } from './en-US/enterprise/models/page.ts';

export type ModelsLocale = 'zh-CN' | 'en-US';

const modelsPageMessages: Readonly<Record<ModelsLocale, ModelsPageMessages>> = {
  'zh-CN': modelsPageZhCn,
  'en-US': modelsPageEnUs,
};

export function modelsMessagesFor(locale: ModelsLocale): ModelsPageMessages {
  return modelsPageMessages[locale];
}

export type { ModelsPageMessages } from './zh-CN/enterprise/models/page.ts';
