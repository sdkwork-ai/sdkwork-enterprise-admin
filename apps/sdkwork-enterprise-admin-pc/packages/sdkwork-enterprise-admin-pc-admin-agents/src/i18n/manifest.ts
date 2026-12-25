import type { AgentsLocale, AgentsMessages } from './keys/enterprise/agents.ts';
import type { AutomationsMessages } from './keys/enterprise/automations.ts';
import type { ConversationLogsMessages } from './keys/enterprise/conversation-logs.ts';
import type { SessionManagementMessages } from './keys/enterprise/session-management.ts';
import { agentsEnUs } from './en-US/enterprise/agents/index.ts';
import { agentsZhCn } from './zh-CN/enterprise/agents/index.ts';
import { automationsEnUs } from './en-US/enterprise/automations/page.ts';
import { automationsZhCn } from './zh-CN/enterprise/automations/page.ts';
import { conversationLogsEnUs } from './en-US/enterprise/agents/conversation-logs/page.ts';
import { conversationLogsZhCn } from './zh-CN/enterprise/agents/conversation-logs/page.ts';
import { sessionManagementEnUs } from './en-US/enterprise/agents/session-management/page.ts';
import { sessionManagementZhCn } from './zh-CN/enterprise/agents/session-management/page.ts';

const agentsMessages: Readonly<Record<AgentsLocale, AgentsMessages>> = {
  'zh-CN': agentsZhCn,
  'en-US': agentsEnUs,
};

const conversationLogsMessages: Readonly<Record<AgentsLocale, ConversationLogsMessages>> = {
  'zh-CN': conversationLogsZhCn,
  'en-US': conversationLogsEnUs,
};

const sessionManagementMessages: Readonly<Record<AgentsLocale, SessionManagementMessages>> = {
  'zh-CN': sessionManagementZhCn,
  'en-US': sessionManagementEnUs,
};

/** Resolves the session-management message catalog for one surface locale. */
export function sessionManagementMessagesFor(locale: AgentsLocale): SessionManagementMessages {
  return sessionManagementMessages[locale];
}

/** Resolves the agent-management message catalog for one surface locale. */
export function messagesFor(locale: AgentsLocale): AgentsMessages {
  return agentsMessages[locale];
}

/** Resolves the conversation-logs message catalog for one surface locale. */
export function conversationLogsMessagesFor(locale: AgentsLocale): ConversationLogsMessages {
  return conversationLogsMessages[locale];
}

const automationsMessages: Readonly<Record<AgentsLocale, AutomationsMessages>> = {
  'zh-CN': automationsZhCn,
  'en-US': automationsEnUs,
};

/** Resolves the automations message catalog for one surface locale. */
export function automationsMessagesFor(locale: AgentsLocale): AutomationsMessages {
  return automationsMessages[locale];
}

export type { AgentsLocale, AgentsMessages } from './keys/enterprise/agents.ts';
export type { AutomationsMessages } from './keys/enterprise/automations.ts';
export type { ConversationLogsMessages } from './keys/enterprise/conversation-logs.ts';
export type { SessionManagementMessages } from './keys/enterprise/session-management.ts';
