import type { AgentsMessages } from '../../../keys/enterprise/agents.ts';
import { agentsAuditEnUs } from './audit-events.ts';
import { agentsCommonEnUs } from './common.ts';
import { agentsEditorEnUs } from './editor.ts';
import { agentsListEnUs } from './list.ts';
import { agentsMediaToolsEnUs } from './media-tools.ts';

export const agentsEnUs: AgentsMessages = {
  ...agentsCommonEnUs,
  ...agentsListEnUs,
  ...agentsEditorEnUs,
  ...agentsMediaToolsEnUs,
  ...agentsAuditEnUs,
};
