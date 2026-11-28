import type { AgentsMessages } from '../../../keys/enterprise/agents.ts';
import { agentsCommonZhCn } from './common.ts';
import { agentsEditorZhCn } from './editor.ts';
import { agentsListZhCn } from './list.ts';

export const agentsZhCn: AgentsMessages = {
  ...agentsCommonZhCn,
  ...agentsListZhCn,
  ...agentsEditorZhCn,
};
