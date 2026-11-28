import type { AgentsMessages } from '../../../keys/enterprise/agents.ts';
import { agentsCommonEnUs } from './common.ts';
import { agentsEditorEnUs } from './editor.ts';
import { agentsListEnUs } from './list.ts';

export const agentsEnUs: AgentsMessages = {
  ...agentsCommonEnUs,
  ...agentsListEnUs,
  ...agentsEditorEnUs,
};
