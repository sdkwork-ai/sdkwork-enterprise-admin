import type { ExpertsLocale, ExpertsMessages } from './keys/enterprise/experts/page.ts';
import { expertsEnUs } from './en-US/enterprise/experts/page.ts';
import { expertsZhCn } from './zh-CN/enterprise/experts/page.ts';

const expertsMessages: Readonly<Record<ExpertsLocale, ExpertsMessages>> = {
  'zh-CN': expertsZhCn,
  'en-US': expertsEnUs,
};

export function messagesFor(locale: ExpertsLocale): ExpertsMessages {
  return expertsMessages[locale];
}

export type { ExpertsLocale, ExpertsMessages } from './keys/enterprise/experts/page.ts';
