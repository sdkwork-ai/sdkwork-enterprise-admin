// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminAgentsSessionService,
  EnterpriseAdminSessionItem,
  EnterpriseAdminSessionItemListQuery,
  EnterpriseAdminSessionItemPage,
  EnterpriseAdminSessionListQuery,
  EnterpriseAdminSessionPage,
  EnterpriseAdminSessionSummary,
  EnterpriseAdminTurn,
  EnterpriseAdminTurnListQuery,
  EnterpriseAdminTurnPage,
} from '../src/services/enterpriseAdminAgentsSessionService.ts';
import { EnterpriseAdminAgentsServiceError } from '../src/services/enterpriseAdminAgentsService.ts';
import { ConversationLogsPage } from '../src/pages/ConversationLogsPage.tsx';

const session: EnterpriseAdminSessionSummary = {
  sessionId: 'sess-1',
  agentId: 'agent-1',
  ownerUserId: 'user-1',
  title: 'Support onboarding',
  status: 'active',
  sessionKind: 'assistant',
  entrySurface: 'pc',
  sourceModule: 'enterprise-admin',
  itemCount: 2,
  totalInputTokens: 120,
  totalOutputTokens: 240,
  startedAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:05:00.000Z',
  lastItemAt: '2026-11-28T10:04:00.000Z',
  closedAt: null,
  archivedAt: null,
};

const item: EnterpriseAdminSessionItem = {
  itemId: 'item-1',
  sessionId: 'sess-1',
  kind: 'user_input',
  status: 'completed',
  sequence: 1,
  content: 'How do I invite a member?',
  contentType: 'text/plain',
  modelId: null,
  providerId: null,
  toolName: null,
  toolCallId: null,
  toolArguments: null,
  toolResult: null,
  parentItemId: null,
  driveRefs: [],
  turnId: 'turn-1',
  inputTokens: 12,
  outputTokens: 0,
  createdAt: '2026-11-28T10:00:10.000Z',
  completedAt: '2026-11-28T10:00:11.000Z',
  redactedAt: null,
};

const turn: EnterpriseAdminTurn = {
  turnId: 'turn-1',
  sessionId: 'sess-1',
  agentId: 'agent-1',
  ownerUserId: 'user-1',
  turnMode: 'interactive',
  status: 'completed',
  modelId: 'enterprise-default',
  providerId: null,
  inputTokens: 12,
  outputTokens: 24,
  cachedTokens: 0,
  finishReason: 'stop',
  errorCode: null,
  attemptCount: 1,
  createdAt: '2026-11-28T10:00:10.000Z',
  startedAt: '2026-11-28T10:00:11.000Z',
  completedAt: '2026-11-28T10:00:14.000Z',
};

interface SessionServiceHandlers {
  readonly listSessions?: (query: EnterpriseAdminSessionListQuery) => Promise<EnterpriseAdminSessionPage>;
  readonly retrieveSession?: (agentId: string, sessionId: string, signal?: AbortSignal) => Promise<EnterpriseAdminSessionSummary>;
  readonly listSessionItems?: (agentId: string, sessionId: string, query: EnterpriseAdminSessionItemListQuery) => Promise<EnterpriseAdminSessionItemPage>;
  readonly listTurns?: (agentId: string, sessionId: string, query: EnterpriseAdminTurnListQuery) => Promise<EnterpriseAdminTurnPage>;
}

function createSessionService(handlers: SessionServiceHandlers = {}) {
  const listSessions = vi.fn(async (query: EnterpriseAdminSessionListQuery): Promise<EnterpriseAdminSessionPage> => handlers.listSessions
    ? handlers.listSessions(query)
    : { items: [session], total: 1, page: query.page, pageSize: query.pageSize });
  const retrieveSession = vi.fn(async (agentId: string, sessionId: string, signal?: AbortSignal): Promise<EnterpriseAdminSessionSummary> => handlers.retrieveSession
    ? handlers.retrieveSession(agentId, sessionId, signal)
    : { ...session, sessionId });
  const listSessionItems = vi.fn(async (agentId: string, sessionId: string, query: EnterpriseAdminSessionItemListQuery): Promise<EnterpriseAdminSessionItemPage> => handlers.listSessionItems
    ? handlers.listSessionItems(agentId, sessionId, query)
    : { items: [item], total: 1, page: query.page, pageSize: query.pageSize });
  const listTurns = vi.fn(async (agentId: string, sessionId: string, query: EnterpriseAdminTurnListQuery): Promise<EnterpriseAdminTurnPage> => handlers.listTurns
    ? handlers.listTurns(agentId, sessionId, query)
    : { items: [turn], total: 1, page: query.page, pageSize: query.pageSize });
  const service: EnterpriseAdminAgentsSessionService = { listSessions, retrieveSession, listSessionItems, listTurns };
  return { service, listSessions, retrieveSession, listSessionItems, listTurns };
}

async function loadAgentScope(listSessions: unknown): Promise<void> {
  fireEvent.change(screen.getByLabelText('Agent ID'), { target: { value: 'agent-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Load logs' }));
  await waitFor(() => expect(listSessions).toHaveBeenCalled());
}

afterEach(cleanup);

describe('conversation logs page', () => {
  it('renders an honest scope-required state and loads sessions only after an agent ID is provided', async () => {
    const { service, listSessions } = createSessionService();
    render(<ConversationLogsPage locale="en-US" service={service} />);

    expect(screen.getByText('Enter an agent ID')).toBeTruthy();
    expect(listSessions).not.toHaveBeenCalled();

    await loadAgentScope(listSessions);

    expect(listSessions).toHaveBeenCalledWith(expect.objectContaining({ agentId: 'agent-1', page: 1, pageSize: 20 }));
    expect(await screen.findByText('sess-1')).toBeTruthy();
    const table = screen.getByRole('table');
    expect(within(table).getByText('user-1')).toBeTruthy();
    expect(within(table).getByText('Active')).toBeTruthy();
    expect(within(table).getByText('Support onboarding')).toBeTruthy();
  });

  it('passes keyword and status filters to the service and resets to the first page', async () => {
    const { service, listSessions } = createSessionService();
    render(<ConversationLogsPage locale="en-US" service={service} />);
    await loadAgentScope(listSessions);

    fireEvent.change(screen.getByLabelText('Session status'), { target: { value: 'closed' } });
    await waitFor(() => expect(listSessions).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'closed', page: 1 })));

    fireEvent.change(screen.getByLabelText('Search sessions'), { target: { value: ' billing ' } });
    await waitFor(() => expect(listSessions).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'billing', page: 1 })));
  });

  it('opens a detail drawer with session metadata plus paged items and turns', async () => {
    const { service, listSessions, retrieveSession, listSessionItems, listTurns } = createSessionService({
      listSessionItems: async (_agentId, _sessionId, query) => ({
        items: query.page === 1 ? [item] : [],
        total: 21,
        page: query.page,
        pageSize: query.pageSize,
      }),
    });
    render(<ConversationLogsPage locale="en-US" service={service} />);
    await loadAgentScope(listSessions);

    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(retrieveSession).toHaveBeenCalledWith('agent-1', 'sess-1', expect.any(AbortSignal)));
    expect(listSessionItems).toHaveBeenCalledWith('agent-1', 'sess-1', expect.objectContaining({ page: 1, pageSize: 20 }));
    expect(listTurns).toHaveBeenCalledWith('agent-1', 'sess-1', expect.objectContaining({ page: 1, pageSize: 20 }));
    expect(within(dialog).getByText('Session metadata')).toBeTruthy();
    expect(await within(dialog).findByText('How do I invite a member?')).toBeTruthy();
    expect(within(dialog).getByText('User input')).toBeTruthy();
    expect(within(dialog).getByText('Interactive')).toBeTruthy();
    expect(within(dialog).getByText('12 in / 24 out')).toBeTruthy();
    expect(within(dialog).getByText(/enterprise-default/u)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next session items page' }));
    await waitFor(() => expect(listSessionItems).toHaveBeenLastCalledWith('agent-1', 'sess-1', expect.objectContaining({ page: 2 })));

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('surfaces a load failure and retries through the injected service', async () => {
    const { service, listSessions } = createSessionService();
    listSessions.mockRejectedValueOnce(new EnterpriseAdminAgentsServiceError('SERVER_FAILED', 'agent service unavailable', undefined));
    render(<ConversationLogsPage locale="en-US" service={service} />);
    await loadAgentScope(listSessions);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not load conversation logs');
    expect(alert.textContent).toContain('The agent service is unavailable. Retry later.');

    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(listSessions).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('sess-1')).toBeTruthy();
  });
});
