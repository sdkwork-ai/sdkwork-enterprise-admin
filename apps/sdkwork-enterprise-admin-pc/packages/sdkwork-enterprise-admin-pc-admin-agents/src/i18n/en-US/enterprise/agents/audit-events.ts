import type { AgentsAuditMessages } from '../../../keys/enterprise/agents.ts';

export const agentsAuditEnUs: AgentsAuditMessages = {
  auditEventsSection: 'Audit events',
  auditEventsHint: 'Audit events recorded for this agent, newest first. The raw payload is shown exactly as the owning module stores it.',
  auditEventsEmpty: 'No audit events',
  auditEventsEmptyHint: 'This agent has no recorded audit events yet.',
  auditEventsLoadFailed: 'Could not load audit events',
  auditEventsLoadMore: 'Load more',
  auditEventsLoadingMore: 'Loading more',
  auditEventsEnd: 'No further audit events.',
  auditEventPayload: 'Raw payload',
};
