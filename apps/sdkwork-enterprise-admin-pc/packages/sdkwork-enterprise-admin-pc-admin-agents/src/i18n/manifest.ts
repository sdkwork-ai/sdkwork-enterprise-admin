import type { AgentsLocale, AgentsMessages } from './keys/enterprise/agents.ts';
import { agentsEnUs } from './en-US/enterprise/agents/index.ts';
import { agentsZhCn } from './zh-CN/enterprise/agents/index.ts';

const agentsMessages: Readonly<Record<AgentsLocale, AgentsMessages>> = {
  'zh-CN': agentsZhCn,
  'en-US': agentsEnUs,
};

export function messagesFor(locale: AgentsLocale): AgentsMessages {
  return agentsMessages[locale];
}

export type { AgentsLocale, AgentsMessages } from './keys/enterprise/agents.ts';
