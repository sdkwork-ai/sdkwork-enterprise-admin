import type { knowledgeZhCn } from '../../../zh-CN/enterprise/knowledge/knowledge.ts';

export const knowledgeEnUs: { readonly [Key in keyof typeof knowledgeZhCn]: string } = {
  loading: 'Loading', retry: 'Retry', close: 'Close', error: 'Failed to load', invalid: 'Invalid response data', validation: 'Invalid query', empty: 'No records', loadMore: 'Load more', operationFailed: 'Operation failed.',
  authRequired: 'Your session has expired. Sign in again.', permissionDeniedKnowledge: 'You do not have knowledge governance permission (knowledge.platform.manage).', permissionDeniedMemory: 'You do not have memory governance permission.', notFoundKnowledge: 'The knowledge space no longer exists.', notFoundMemory: 'The memory space or record no longer exists.', validationFailed: 'The request contained invalid values.', requestFailed: 'The request failed. Retry later.',
  kbEyebrow: 'Knowledge governance', kbTitle: 'Knowledge spaces', kbDescription: 'Read-only view of enterprise knowledge spaces, sources, and members. The knowledge platform owns space and source changes; this page offers no writes.',
  spaceName: 'Name', spaceStatus: 'Status', description: 'Description', okf: 'OKF bundle', okfInitialized: 'Initialized', okfNotInitialized: 'Not initialized',
  provisioning: 'Provisioning', active: 'Active', archived: 'Archived', deleted: 'Deleted',
  members: 'Members', sources: 'Sources', subject: 'Subject', subjectId: 'Subject ID', role: 'Role', inherited: 'Inherited', direct: 'Direct',
  sourceType: 'Source type', provider: 'Provider', spaceId: 'Space ID', selectSpace: 'Select a space', noMembers: 'No members.', noSources: 'No sources in the loaded page.', sourcesScopeHint: 'Global most recently loaded source page, not a complete inventory of the selected space; server-side space filtering and pagination require a knowledge-platform API extension.',
  memEyebrow: 'Memory governance', memTitle: 'Memory spaces', memDescription: 'Read-only view of enterprise memory spaces and records. Memory content is personal data for authorized reviewers only; this page offers no edits or exports.',
  displayName: 'Display name', spaceType: 'Space type', lifecycleStatus: 'Lifecycle', owner: 'Owner', createdAt: 'Created', updatedAt: 'Updated',
  memories: 'Memory records', memoryType: 'Type', memoryStatus: 'Status', scope: 'Scope', subjectLabel: 'Subject', summary: 'Summary', canonicalText: 'Content', confidence: 'Confidence', sensitivity: 'Sensitivity',
  detail: 'Detail', noMemories: 'No memory records.', searchMemories: 'Search memory content', selectSpaceFirst: 'Select a memory space to view its records.', noSpaces: 'No memory spaces.',
  memCandidate: 'Candidate', memActive: 'Active', memInactive: 'Inactive', memSuperseded: 'Superseded', memDeleted: 'Deleted', memRejected: 'Rejected',
};
