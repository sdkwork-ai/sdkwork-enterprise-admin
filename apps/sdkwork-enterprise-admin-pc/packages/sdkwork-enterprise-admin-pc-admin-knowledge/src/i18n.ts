import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeZhCn } from './i18n/zh-CN/enterprise/knowledge/knowledge.ts';
import { knowledgeEnUs } from './i18n/en-US/enterprise/knowledge/knowledge.ts';

export type KnowledgeMessages = { readonly [Key in keyof typeof knowledgeZhCn]: string };
const catalogs: Readonly<Record<ConsoleLocale, KnowledgeMessages>> = { 'zh-CN': knowledgeZhCn, 'en-US': knowledgeEnUs };

export function knowledgeMessages(locale: ConsoleLocale): KnowledgeMessages {
  return catalogs[locale];
}
