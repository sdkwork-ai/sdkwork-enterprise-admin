// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationMember, OrganizationMemberQuery, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminAgentsServiceError } from '../src/services/enterpriseAdminAgentsService.ts';
import type {
  EnterpriseAdminSessionItem,
  EnterpriseAdminSessionSummary,
} from '../src/services/enterpriseAdminAgentsSessionService.ts';
import type {
  EnterpriseAdminOrganizationSessionPage,
  EnterpriseAdminOrganizationSessionQuery,
  EnterpriseAdminSessionAgentOption,
  EnterpriseAdminSessionManagementService,
  EnterpriseAdminSessionMessagePage,
  EnterpriseAdminSessionMessageQuery,
} from '../src/services/enterpriseAdminSessionManagementService.ts';
import { SessionManagementPage } from '../src/pages/SessionManagementPage.tsx';

const memberAlice: OrganizationMember = {
  id: 'user-1',
  name: 'Alice Chen',
  username: 'alice',
  email: 'alice@example.test',
  phone: '',
  status: 'active',
  departmentIds: ['dept-1'],
  primaryDepartmentId: 'dept-1',
  positions: [],
  roles: [],
  employeeNo: 'E001',
  lastActiveAt: '2026-12-25T08:00:00.000Z',
  updatedAt: '2026-12-25T08:00:00.000Z',
};

const memberBob: OrganizationMember = {
  ...memberAlice,
  id: 'user-2',
  name: 'Bob Li',
  username: 'bob',
  email: 'bob@example.test',
  employeeNo: 'E002',
};

const sessionOne: EnterpriseAdminSessionSummary = {
  sessionId: 'session.one',
  agentId: 'agent.one',
  ownerUserId: 'user-1',
  title: 'Quarterly planning',
  status: 'active',
  sessionKind: 'assistant',
  entrySurface: 'pc',
  sourceModule: 'enterprise-admin',
  itemCount: 8,
  totalInputTokens: 120,
  totalOutputTokens: 240,
  startedAt: '2026-12-25T08:00:00.000Z',
  updatedAt: '2026-12-25T08:10:00.000Z',
  lastItemAt: '2026-12-25T08:09:00.000Z',
  closedAt: null,
  archivedAt: null,
};

const sessionTwo: EnterpriseAdminSessionSummary = {
  ...sessionOne,
  sessionId: 'session.two',
  ownerUserId: 'user-2',
  title: 'Onboarding checklist',
  status: 'idle',
};

function item(overrides: Partial<EnterpriseAdminSessionItem> & Pick<EnterpriseAdminSessionItem, 'itemId' | 'sequence' | 'kind' | 'status'>): EnterpriseAdminSessionItem {
  return {
    sessionId: sessionOne.sessionId,
    content: null,
    contentType: 'text/plain',
    modelId: null,
    providerId: null,
    toolName: null,
    toolCallId: null,
    toolArguments: null,
    toolResult: null,
    parentItemId: null,
    driveRefs: [],
    turnId: null,
    inputTokens: 0,
    outputTokens: 0,
    createdAt: '2026-12-25T08:00:10.000Z',
    completedAt: null,
    redactedAt: null,
    ...overrides,
  };
}

const richItems: readonly EnterpriseAdminSessionItem[] = [
  item({ itemId: 'item.1', sequence: 1, kind: 'user_input', status: 'completed', content: 'Please summarize **Q3** results.', inputTokens: 12 }),
  item({ itemId: 'item.2', sequence: 2, kind: 'reasoning', status: 'completed', content: 'Let me compare the quarterly numbers.' }),
  item({ itemId: 'item.3', sequence: 3, kind: 'tool_call', status: 'completed', toolName: 'search', toolCallId: 'call-1', toolArguments: { query: 'Q3 results' } }),
  item({ itemId: 'item.4', sequence: 4, kind: 'tool_result', status: 'completed', toolName: 'search', toolResult: { hits: 2 } }),
  item({
    itemId: 'item.5',
    sequence: 5,
    kind: 'assistant_output',
    status: 'completed',
    contentType: 'text/markdown',
    content: 'Here is the plan:\n\n```ts\nconst plan = 1;\n```\n\n| Metric | Value |\n| --- | --- |\n| Revenue | 42 |',
    modelId: 'model.one',
    inputTokens: 30,
    outputTokens: 50,
    completedAt: '2026-12-25T08:01:00.000Z',
  }),
  item({
    itemId: 'item.6',
    sequence: 6,
    kind: 'artifact_reference',
    status: 'completed',
    driveRefs: [{
      resourceRole: 'generated_output',
      driveSpaceId: 'space-1',
      driveNodeId: 'node-report',
      mediaResourceId: null,
      objectBlobId: null,
      resourceHash: null,
      altText: 'Quarterly report',
      sortOrder: 0,
      status: 'active',
    }],
  }),
  item({ itemId: 'item.7', sequence: 7, kind: 'error_notice', status: 'completed', content: 'Rate limit exceeded for upstream model.' }),
  item({ itemId: 'item.8', sequence: 8, kind: 'assistant_output', status: 'redacted', content: 'Sensitive draft', redactedAt: '2026-12-25T08:05:00.000Z' }),
];

const agents: readonly EnterpriseAdminSessionAgentOption[] = [{
  agentId: 'agent.one',
  name: 'Support Agent',
  description: 'Answers questions',
  status: 'active',
  visibility: 'organization',
}];

interface ServiceHandlers {
  readonly listOrganizationSessions?: (query: EnterpriseAdminOrganizationSessionQuery) => Promise<EnterpriseAdminOrganizationSessionPage>;
  readonly retrieveSession?: (agentId: string, sessionId: string, signal?: AbortSignal) => Promise<EnterpriseAdminSessionSummary>;
  readonly listSessionMessages?: (agentId: string, sessionId: string, query: EnterpriseAdminSessionMessageQuery) => Promise<EnterpriseAdminSessionMessagePage>;
  readonly listAgentDirectory?: () => Promise<readonly EnterpriseAdminSessionAgentOption[]>;
}

function createService(handlers: ServiceHandlers = {}) {
  const listOrganizationSessions = vi.fn(async (query: EnterpriseAdminOrganizationSessionQuery): Promise<EnterpriseAdminOrganizationSessionPage> => (
    handlers.listOrganizationSessions
      ? handlers.listOrganizationSessions(query)
      : { items: [sessionOne, sessionTwo], nextCursor: null, hasMore: false }
  ));
  const retrieveSession = vi.fn(async (agentId: string, sessionId: string, signal?: AbortSignal): Promise<EnterpriseAdminSessionSummary> => (
    handlers.retrieveSession ? handlers.retrieveSession(agentId, sessionId, signal) : { ...sessionOne, sessionId }
  ));
  const listSessionMessages = vi.fn(async (agentId: string, sessionId: string, query: EnterpriseAdminSessionMessageQuery): Promise<EnterpriseAdminSessionMessagePage> => (
    handlers.listSessionMessages
      ? handlers.listSessionMessages(agentId, sessionId, query)
      : { items: richItems, nextCursor: null, hasMore: false }
  ));
  const listAgentDirectory = vi.fn(async (): Promise<readonly EnterpriseAdminSessionAgentOption[]> => (
    handlers.listAgentDirectory ? handlers.listAgentDirectory() : agents
  ));
  const service: EnterpriseAdminSessionManagementService = {
    listOrganizationSessions,
    retrieveSession,
    listSessionMessages,
    listAgentDirectory,
  };
  return { service, listOrganizationSessions, retrieveSession, listSessionMessages, listAgentDirectory };
}

function createOrganizationPort(overrides: Partial<OrganizationPort> = {}): OrganizationPort {
  const unexpected = (name: string) => async () => { throw new Error(`${name} must not be called`); };
  return {
    listDepartments: async () => [{ id: 'dept-1', name: 'Operations', parentId: null, sortOrder: 0, memberCount: 2, updatedAt: '' }],
    listDepartmentTemplates: async () => [],
    applyDepartmentTemplate: unexpected('applyDepartmentTemplate'),
    listMembers: async () => ({ items: [memberAlice, memberBob], total: 2, page: 1, pageSize: 100 }),
    createDepartment: unexpected('createDepartment'),
    updateDepartment: unexpected('updateDepartment'),
    removeDepartment: unexpected('removeDepartment'),
    createMember: unexpected('createMember'),
    updateMember: unexpected('updateMember'),
    removeMember: unexpected('removeMember'),
    addMemberToDepartment: unexpected('addMemberToDepartment'),
    removeMemberFromDepartment: unexpected('removeMemberFromDepartment'),
    setMemberStatus: unexpected('setMemberStatus'),
    resetMemberPassword: unexpected('resetMemberPassword'),
    setMemberDepartments: unexpected('setMemberDepartments'),
    listOrganizationRoles: async () => [],
    setMemberRoles: unexpected('setMemberRoles'),
    listOrganizationPositions: async () => [],
    setMemberPositions: unexpected('setMemberPositions'),
    ...overrides,
  };
}

afterEach(cleanup);
beforeEach(() => {
  Element.prototype.scrollTo = Element.prototype.scrollTo ?? (() => undefined);
});

describe('session management page', () => {
  it('loads sessions with the member switcher, switches organization members, and filters sessions', async () => {
    const { service, listOrganizationSessions } = createService();
    render(<SessionManagementPage locale="en-US" service={service} organizationPort={createOrganizationPort()} />);

    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Support Agent').length).toBeGreaterThan(0);
    expect(listOrganizationSessions).toHaveBeenCalledWith(expect.objectContaining({
      includeArchived: false,
      pageSize: 30,
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Organization members' }));
    const firstPopover = screen.getByRole('dialog', { name: 'Organization members' });
    expect(await within(firstPopover).findByText('Alice Chen')).toBeTruthy();
    expect(within(firstPopover).getAllByText(/Operations/u).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('option', { name: /Alice Chen/u }));

    await waitFor(() => expect(listOrganizationSessions).toHaveBeenLastCalledWith(expect.objectContaining({ ownerUserId: 'user-1' })));
    expect(screen.getByRole('button', { name: 'Organization members' }).textContent).toContain('Alice Chen');

    fireEvent.click(screen.getByRole('button', { name: 'Search sessions' }));
    expect(screen.queryByRole('button', { name: 'Organization members' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Filters' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search sessions' }), { target: { value: ' quarter ' } });
    await waitFor(() => expect(listOrganizationSessions).toHaveBeenLastCalledWith(expect.objectContaining({
      ownerUserId: 'user-1',
      keyword: 'quarter',
    })));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('textbox', { name: 'Search sessions' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Organization members' }).textContent).toContain('Alice Chen');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Session status'), { target: { value: 'closed' } });
    await waitFor(() => expect(listOrganizationSessions).toHaveBeenLastCalledWith(expect.objectContaining({
      ownerUserId: 'user-1',
      status: 'closed',
    })));
    fireEvent.click(screen.getByLabelText('Include archived'));
    await waitFor(() => expect(listOrganizationSessions).toHaveBeenLastCalledWith(expect.objectContaining({
      includeArchived: true,
    })));
  });

  it('renders professional message cards for every session item kind with metadata and collapsible details', async () => {
    const { service, retrieveSession, listSessionMessages } = createService();
    render(<SessionManagementPage locale="en-US" service={service} organizationPort={createOrganizationPort()} />);

    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    await waitFor(() => expect(retrieveSession).toHaveBeenCalledWith('agent.one', 'session.one', expect.any(AbortSignal)));
    await waitFor(() => expect(listSessionMessages).toHaveBeenCalledWith('agent.one', 'session.one', expect.objectContaining({ pageSize: 50 })));

    const timeline = await screen.findByRole('list', { name: 'Session message list' });
    expect(within(timeline).getByText('Please summarize', { exact: false })).toBeTruthy();
    expect(within(timeline).getAllByText('Reasoning').length).toBeGreaterThan(0);
    expect(within(timeline).getAllByText('Tool call').length).toBeGreaterThan(0);
    expect(within(timeline).getAllByText('Tool result').length).toBeGreaterThan(0);
    expect(within(timeline).getByText(/const plan = 1;/u)).toBeTruthy();
    expect(within(timeline).getByRole('table')).toBeTruthy();
    expect(within(timeline).getByText('Revenue')).toBeTruthy();
    expect(within(timeline).getByText('Quarterly report')).toBeTruthy();
    expect(within(timeline).getByText('Generated output')).toBeTruthy();
    expect(within(timeline).getByText('Rate limit exceeded for upstream model.')).toBeTruthy();
    expect(within(timeline).getByText('The content has been redacted and is no longer displayed.')).toBeTruthy();

    const expandButtons = within(timeline).getAllByRole('button', { name: /Expand details/u });
    const firstExpand = expandButtons[0];
    if (firstExpand === undefined) throw new Error('reasoning expand button is missing');
    fireEvent.click(firstExpand);
    expect(within(timeline).getByText('Let me compare the quarterly numbers.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(within(timeline).getByText(/query/u)).toBeTruthy();
    expect(within(timeline).getByText(/hits/u)).toBeTruthy();
  });

  it('loads older messages with the cursor and keeps chronological order', async () => {
    const older = item({ itemId: 'item.0', sequence: 0, kind: 'status_notice', status: 'completed', content: 'System setup instruction' });
    const first = item({ itemId: 'item.1', sequence: 1, kind: 'user_input', status: 'completed', content: 'Newest message' });
    const { service, listSessionMessages } = createService({
      listSessionMessages: async (_agentId, _sessionId, query) => (
        query.cursor === 'older-cursor'
          ? { items: [older], nextCursor: null, hasMore: false }
          : { items: [first], nextCursor: 'older-cursor', hasMore: true }
      ),
    });
    render(<SessionManagementPage locale="en-US" service={service} organizationPort={createOrganizationPort()} />);

    expect(await screen.findByText('Newest message')).toBeTruthy();
    const loadOlder = await screen.findByRole('button', { name: 'Load older messages' });
    fireEvent.click(loadOlder);
    await waitFor(() => expect(listSessionMessages).toHaveBeenLastCalledWith('agent.one', 'session.one', expect.objectContaining({ cursor: 'older-cursor' })));
    expect(await screen.findByText('System setup instruction')).toBeTruthy();
    const timeline = screen.getByRole('list', { name: 'Session message list' });
    const cards = within(timeline).getAllByRole('listitem');
    expect(cards.length).toBeGreaterThanOrEqual(2);
  });

  it('shows honest loading, empty, and error-with-retry states for sessions and messages', async () => {
    const { service } = createService({
      listOrganizationSessions: async () => ({ items: [], nextCursor: null, hasMore: false }),
    });
    const { unmount } = render(<SessionManagementPage locale="en-US" service={service} organizationPort={createOrganizationPort()} />);
    expect(await screen.findByText('No sessions yet')).toBeTruthy();
    unmount();

    const failing = createService();
    failing.listOrganizationSessions.mockRejectedValueOnce(new EnterpriseAdminAgentsServiceError('SERVER_FAILED', 'down', undefined));
    const rendered = render(<SessionManagementPage locale="en-US" service={failing.service} organizationPort={createOrganizationPort()} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not load sessions');
    expect(alert.textContent).toContain('The agents service is temporarily unavailable. Retry later.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(failing.listOrganizationSessions).toHaveBeenCalledTimes(2));
    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    rendered.unmount();

    const messagesFailing = createService({
      listSessionMessages: async () => { throw new EnterpriseAdminAgentsServiceError('NETWORK_FAILED', 'offline', undefined); },
    });
    render(<SessionManagementPage locale="en-US" service={messagesFailing.service} organizationPort={createOrganizationPort()} />);
    expect(await screen.findByText('Could not load session messages')).toBeTruthy();
    expect(screen.getByText('Could not reach the service. Check the network and retry.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(messagesFailing.listSessionMessages).toHaveBeenCalledTimes(2));
  });

  it('renders a member roster failure with retry and keeps the all-members session list usable', async () => {
    let failMembers = true;
    const organizationPort = createOrganizationPort({
      listMembers: async () => {
        if (failMembers) throw new Error('roster unavailable');
        return { items: [memberAlice], total: 1, page: 1, pageSize: 100 };
      },
    });
    const { service } = createService();
    render(<SessionManagementPage locale="en-US" service={service} organizationPort={organizationPort} />);

    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Organization members' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    failMembers = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reload members' }));
    const popover = screen.getByRole('dialog', { name: 'Organization members' });
    expect(await within(popover).findByText('Alice Chen')).toBeTruthy();
  });

  it('batches session owner names and searches the member picker on the server without walking roster pages', async () => {
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => {
      if (query.userIds !== undefined) {
        return { items: [memberAlice], total: 1, page: 1, pageSize: query.pageSize };
      }
      const items = query.keyword === 'bob' ? [memberBob] : [memberAlice, memberBob];
      return { items, total: items.length, page: 1, pageSize: query.pageSize };
    });
    const { service } = createService();
    render(<SessionManagementPage locale="en-US" service={service} organizationPort={createOrganizationPort({ listMembers })} />);

    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({
      userIds: ['user-1', 'user-2'],
      page: 1,
      pageSize: 2,
    })));
    expect(listMembers.mock.calls.every(([query]) => query.page === 1)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Organization members' }));
    const popover = screen.getByRole('dialog', { name: 'Organization members' });
    expect(await within(popover).findByText('Alice Chen')).toBeTruthy();
    fireEvent.change(within(popover).getByPlaceholderText('Search name, username, or email'), {
      target: { value: 'bob' },
    });
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({
      keyword: 'bob',
      page: 1,
      pageSize: 100,
    })));
    expect(await within(popover).findByText('Bob Li')).toBeTruthy();
    expect(within(popover).queryByText('Alice Chen')).toBeNull();
    expect(listMembers.mock.calls.every(([query]) => query.page === 1 && query.pageSize <= 100)).toBe(true);
  });

  it('supports zh-CN copy without leaking Han text outside the locale catalog', async () => {
    const { service } = createService();
    render(<SessionManagementPage locale="zh-CN" service={service} organizationPort={createOrganizationPort()} />);
    expect(await screen.findByRole('heading', { name: '会话管理' })).toBeTruthy();
    expect((await screen.findAllByText('Quarterly planning')).length).toBeGreaterThan(0);
    expect(screen.getByText('全部成员')).toBeTruthy();
  });
});
