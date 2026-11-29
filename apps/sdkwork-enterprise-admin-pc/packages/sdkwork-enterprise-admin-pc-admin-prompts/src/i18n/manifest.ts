import type { InstructionsLocale, InstructionsMessages } from './keys/enterprise/instructions/page.ts';
import { instructionsEnUs } from './en-US/enterprise/instructions/page.ts';
import { instructionsZhCn } from './zh-CN/enterprise/instructions/page.ts';

const instructionsMessages: Readonly<Record<InstructionsLocale, InstructionsMessages>> = {
  'zh-CN': instructionsZhCn,
  'en-US': instructionsEnUs,
};

export function messagesFor(locale: InstructionsLocale): InstructionsMessages {
  return instructionsMessages[locale];
}

export type { InstructionsLocale, InstructionsMessages } from './keys/enterprise/instructions/page.ts';
