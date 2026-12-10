// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybooksPage } from '../src/pages/PlaybooksPage.tsx';
import type {
  EnterpriseAdminAutomationsService,
  EnterpriseAutomationRun,
  EnterpriseAutomationTask,
} from '../src/services/enterpriseAdminAutomationsService.ts';

const task: EnterpriseAutomationTask = {
  taskId: 'task-1',
  agentId: 'agent-1',
  sessionId: 'session-1',
  title: 'Daily briefing',
  scheduleKind: 'cron',
  cronExpression: '0 9 * * *',
  timezone: 'Asia/Shanghai',
  scheduledAt: null,
  nextFireAt: '2026-12-11T01:00:00.000Z',
  startsAt: null,
  endsAt: null,
  status: 'active',
  version: '7',
  updatedAt: '2026-12-10T01:00:00.000Z',
};

const run: EnterpriseAutomationRun = {
  runId: 'run-1',
  taskId: 'task-1',
  status: 'failed',
  triggerKind: 'scheduled',
  scheduledFor: '2026-12-11T01:00:00.000Z',
  attemptCount: 3,
  maxAttempts: 3,
  errorCode: 'PROVIDER_UNAVAILABLE',
  failureClass: 'provider_error',
  turnId: null,
  createdAt: '2026-12-11T01:00:00.000Z',
  finishedAt: '2026-12-11T01:05:00.000Z',
};

function createService(handlers: Partial<EnterpriseAdminAutomationsService> = {}) {
  const service: EnterpriseAdminAutomationsService = {
    listAgentOptions: vi.fn(async () => [{ id: 'agent-1', name: 'Support agent' }]),
    listSessionOptions: vi.fn(async () => [{ id: 'session-1', label: 'Support chat', status: 'active' }]),
    listTasks: vi.fn(async () => ({ items: [task], nextCursor: null, hasMore: false })),
    createTask: vi.fn(async () => task),
    pauseTask: vi.fn(async (): Promise<EnterpriseAutomationTask> => ({ ...task, status: 'paused', version: '8' })),
    resumeTask: vi.fn(async (): Promise<EnterpriseAutomationTask> => task),
    cancelTask: vi.fn(async (): Promise<EnterpriseAutomationTask> => ({ ...task, status: 'cancelled', version: '8' })),
    executeTask: vi.fn(async (): Promise<EnterpriseAutomationRun> => ({ ...run, runId: 'run-2', status: 'pending', triggerKind: 'manual' })),
    listRuns: vi.fn(async () => ({ items: [run], nextCursor: null, hasMore: false })),
    retryRun: vi.fn(async (): Promise<EnterpriseAutomationRun> => ({ ...run, runId: 'run-3', status: 'pending', triggerKind: 'business_retry' })),
    cancelRun: vi.fn(async (): Promise<EnterpriseAutomationRun> => ({ ...run, status: 'cancelled' })),
    ...handlers,
  };
  return service;
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => '00000000-0000-4000-8000-000000000001' });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PlaybooksPage (automations)', () => {
  it('loads agents, sessions, and tasks for the selected agent', async () => {
    const service = createService();
    render(<PlaybooksPage locale="en-US" service={service} />);
    expect(await screen.findByText('Daily briefing')).toBeTruthy();
    expect(service.listAgentOptions).toHaveBeenCalled();
    expect(service.listSessionOptions).toHaveBeenCalledWith('agent-1', expect.anything());
    expect(screen.getByText(/0 9 \* \* \*/)).toBeTruthy();
  });

  it('renders the honest empty state when the agent has no tasks', async () => {
    const service = createService({
      listTasks: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
    });
    render(<PlaybooksPage locale="en-US" service={service} />);
    expect(await screen.findByText('No scheduled tasks yet.')).toBeTruthy();
  });

  it('shows a load failure with retry and recovers', async () => {
    const listTasks = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ items: [task], nextCursor: null, hasMore: false });
    const service = createService({ listTasks });
    render(<PlaybooksPage locale="en-US" service={service} />);
    expect(await screen.findByText('Failed to load automations. Retry.')).toBeTruthy();
    const retryButtons = screen.getAllByRole('button', { name: 'Retry' });
    const retryButton = retryButtons[retryButtons.length - 1];
    if (retryButton === undefined) throw new Error('retry button missing');
    fireEvent.click(retryButton);
    expect(await screen.findByText('Daily briefing')).toBeTruthy();
    expect(listTasks).toHaveBeenCalledTimes(2);
  });

  it('pauses an active task through the service with its version', async () => {
    const service = createService();
    render(<PlaybooksPage locale="en-US" service={service} />);
    const pause = await screen.findByRole('button', { name: 'Pause' });
    fireEvent.click(pause);
    await waitFor(() => expect(service.pauseTask).toHaveBeenCalledWith('agent-1', 'task-1', '7'));
    expect(await screen.findByText('Task paused.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeTruthy();
  });

  it('validates the create form before dispatch', async () => {
    const service = createService();
    render(<PlaybooksPage locale="en-US" service={service} />);
    await screen.findByText('Daily briefing');
    fireEvent.click(screen.getByRole('button', { name: '+ Create task' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
    expect(await screen.findByText('Title is required.')).toBeTruthy();
    expect(service.createTask).not.toHaveBeenCalled();
  });

  it('opens run history for a task', async () => {
    const service = createService();
    render(<PlaybooksPage locale="en-US" service={service} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Runs' }));
    expect(await screen.findByText('PROVIDER_UNAVAILABLE')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry run' })).toBeTruthy();
  });
});
