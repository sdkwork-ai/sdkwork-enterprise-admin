import type { knowledgeZhCn } from '../../../zh-CN/enterprise/knowledge/knowledge.ts';

export const knowledgeEnUs: { readonly [Key in keyof typeof knowledgeZhCn]: string } = {
  loading: 'Loading', retry: 'Retry', close: 'Close', error: 'Failed to load', invalid: 'Invalid response data', validation: 'Invalid query', empty: 'No records', loadMore: 'Load more', operationFailed: 'Operation failed.',
  authRequired: 'Your session has expired. Sign in again.', permissionDeniedKnowledge: 'You do not have knowledge governance permission.', organizationLoginRequired: 'This action requires an organization login. Sign in again and choose an organization.', permissionDeniedMemory: 'You do not have memory governance permission.', notFoundKnowledge: 'The knowledge space no longer exists.', notFoundMemory: 'The memory space or record no longer exists.', validationFailed: 'The request contained invalid values.', requestFailed: 'The request failed. Retry later.',
  kbEyebrow: 'Knowledge governance', kbTitle: 'Knowledge spaces', kbDescription: 'Enterprise knowledge spaces by scope. Create a new space under the selected scope.',
  kbScopePersonal: 'Personal knowledge bases', kbScopeTeam: 'Team knowledge bases', kbScopePublic: 'Public knowledge bases', kbScopeEnterprise: 'Enterprise knowledge bases',
  kbNew: 'New knowledge base', kbCreateSubmit: 'Create', kbCreating: 'Creating', cancel: 'Cancel', kbNamePlaceholder: 'Enter a knowledge base name', kbDescriptionPlaceholder: 'Enter a description (optional)', kbNameRequired: 'Enter a knowledge base name.',
  spaceName: 'Name', spaceStatus: 'Status', description: 'Description', okf: 'OKF bundle', okfInitialized: 'Initialized', okfNotInitialized: 'Not initialized',
  provisioning: 'Provisioning', active: 'Active', archived: 'Archived', deleted: 'Deleted',
  spaceId: 'Space ID',
  memEyebrow: 'Memory governance', memTitle: 'Memory spaces', memDescription: 'One read-only list of every memory record in the tenant, classified by owning subject and memory type; each memory belongs to exactly one space, shown as a record property. Memory content is personal data for authorized reviewers only; this page offers no edits or exports.',
  displayName: 'Display name', spaceType: 'Space type', lifecycleStatus: 'Lifecycle', owner: 'Owner', createdAt: 'Created', updatedAt: 'Updated',
  memories: 'Memory records', memoryType: 'Type', memoryStatus: 'Status', scope: 'Scope', subjectLabel: 'Subject', summary: 'Summary', canonicalText: 'Content', confidence: 'Confidence', sensitivity: 'Sensitivity',
  detail: 'Detail', memoryDetail: 'Memory detail', backToMemories: 'Back to memory list', memoryId: 'Memory ID', memorySpace: 'Memory space', noMemories: 'No memory records.', searchMemories: 'Search memory content', selectSpaceFirst: 'Select a memory space to view its records.', noSpaces: 'No memory spaces.',
  memCandidate: 'Candidate', memActive: 'Active', memInactive: 'Inactive', memSuperseded: 'Superseded', memDeleted: 'Deleted', memRejected: 'Rejected',
  category: 'Category', ownership: 'Ownership', lifecycle: 'Lifecycle',
  ownerUser: 'User memories', ownerAgent: 'Agent memories', ownerOrganization: 'Organization memories',
  retentionAll: 'All lifecycles', retentionLongterm: 'Long-term memory', retentionWorking: 'Short-term memory',
  typeAll: 'All types', statusAll: 'All statuses',
  typeWorking: 'Working memory', typeSession: 'Session memory', typeSemantic: 'Semantic memory', typeEpisodic: 'Episodic memory', typeProcedural: 'Procedural memory', typeHabit: 'Habit memory', typeRelationship: 'Relationship memory', typeDomainKnowledge: 'Domain knowledge',
};
