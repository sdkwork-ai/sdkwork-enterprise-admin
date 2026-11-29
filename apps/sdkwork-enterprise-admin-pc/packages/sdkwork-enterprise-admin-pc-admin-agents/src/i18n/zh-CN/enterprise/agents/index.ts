import type { AgentsMessages } from '../../../keys/enterprise/agents.ts';
import { agentsAuditZhCn } from './audit-events.ts';
import { agentsCommonZhCn } from './common.ts';
import { agentsEditorZhCn } from './editor.ts';
import { agentsListZhCn } from './list.ts';
import { agentsMediaToolsZhCn } from './media-tools.ts';

export const agentsZhCn: AgentsMessages = {
  ...agentsCommonZhCn,
  ...agentsListZhCn,
  ...agentsEditorZhCn,
  ...agentsMediaToolsZhCn,
  ...agentsAuditZhCn,
};
