import type { SkillsLocale, SkillsMessages } from './keys/enterprise/skills.ts';
import { skillsEnUs } from './en-US/enterprise/skills/page.ts';
import { skillsZhCn } from './zh-CN/enterprise/skills/page.ts';

const skillsMessages: Readonly<Record<SkillsLocale, SkillsMessages>> = {
  'zh-CN': skillsZhCn,
  'en-US': skillsEnUs,
};

export function messagesFor(locale: SkillsLocale): SkillsMessages {
  return skillsMessages[locale];
}

export type { SkillsLocale, SkillsMessages } from './keys/enterprise/skills.ts';
