import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createEnterpriseAdminAutomationsService,
} from '../src/services/enterpriseAdminAutomationsService.ts';
import {
  EnterpriseAdminAgentsServiceError,
  EnterpriseAdminAgentsValidationError,
} from '../src/services/enterpriseAdminAgentsService.ts';

function createTaskRecord(overrides = {}) {
  return {
    taskId: 'task-1',
    agentId: 'agent-1',
    tenantId: '1001',
    organizationId: '2001',
    ownerUserId: '3001',
    sessionId: 'session-1',
    title: 'Daily briefing',
    prompt: 'Summarize the latest news',
    scheduleKind: 'cron',
    cronExpression: '0 9 * * *',
    timezone: 'Asia/Shanghai',
    scheduledAt: null,
    startsAt: null,
    endsAt: null,
    nextFireAt: '2026-12-11T01:00:00.000Z',
    misfirePolicy: 'skip',
    overlapPolicy: 'skip',
    maxConcurrentRuns: 1,
    maxCatchUpRuns: 1,
    maxAttempts: 3,
    retryInitialDelaySeconds: 30,
    retryMaxDelaySeconds: 300,
    timeoutSeconds: 600,
    priority: 0,
    status: 'active',
    generation: '1',
    externalRef: null,
    metadataJson: '{}',
    version: '7',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
    completedAt: null,
    pausedAt: null,
    cancelledAt: null,
    ...overrides,
  };
}

function createRunRecord(overrides = {}) {
  return {
    runId: 'run-1',
    taskId: 'task-1',
    sessionId: 'session-1',
    agentId: 'agent-1',
    ownerUserId: '3001',
    triggerKind: 'scheduled',
    scheduleGeneration: '1',
    scheduledFor: '2026-12-11T01:00:00.000Z',
    retryOfRunId: null,
    priority: 0,
    status: 'failed',
    turnId: null,
    attemptCount: 3,
    maxAttempts: 3,
    availableAt: '2026-12-11T01:00:00.000Z',
    timeoutAt: null,
    failureClass: 'provider_error',
    errorCode: 'PROVIDER_UNAVAILABLE',
    version: '2',
    createdAt: '2026-12-11T01:00:00.000Z',
    updatedAt: '2026-12-11T01:05:00.000Z',
    claimedAt: null,
    startedAt: null,
    finishedAt: '2026-12-11T01:05:00.000Z',
    cancelledAt: null,
    ...overrides,
  };
}

function createPage(items, nextCursor = null) {
  return {
    items,
    pageInfo: {
      mode: 'cursor',
      pageSize: 20,
      nextCursor,
      hasMore: nextCursor !== null,
    },
  };
}

function createApis(handlers = {}) {
  const calls = [];
  const record = (name, handler, fallback) => async (...args) => {
    calls.push([name, ...args]);
    return handler !== undefined ? handler(...args) : fallback(...args);
  };
  const apis = {
    agents: {
      list: record('agents.list', handlers.agentsList, async () => ({
        items: [{ agentId: 'agent-1', name: 'Support agent' }],
        pageInfo: { mode: 'offset', page: 1, pageSize: 100, totalItems: '1', totalPages: 1 },
      })),
      sessions: {
        list: record('agents.sessions.list', handlers.sessionsList, async () => createPage([
          { sessionId: 'session-1', title: 'Support chat', status: 'active' },
        ])),
      },
    },
    tasks: {
      list: record('tasks.list', handlers.tasksList, async () => createPage([createTaskRecord()])),
      create: record('tasks.create', handlers.tasksCreate, async (_agentId, body) => createTaskRecord({ title: body.title })),
      pause: record('tasks.pause', handlers.tasksPause, async () => createTaskRecord({ status: 'paused', version: '8' })),
      resume: record('tasks.resume', handlers.tasksResume, async () => createTaskRecord({ version: '8' })),
      cancel: record('tasks.cancel', handlers.tasksCancel, async () => createTaskRecord({ status: 'cancelled', version: '8' })),
      execute: record('tasks.execute', handlers.tasksExecute, async () => createRunRecord({ runId: 'run-2', status: 'pending', triggerKind: 'manual' })),
    },
    taskRuns: {
      list: record('taskRuns.list', handlers.taskRunsList, async () => createPage([createRunRecord()])),
      retry: record('taskRuns.retry', handlers.taskRunsRetry, async () => createRunRecord({ runId: 'run-3', status: 'pending', triggerKind: 'business_retry' })),
      cancel: record('taskRuns.cancel', handlers.taskRunsCancel, async () => createRunRecord({ status: 'cancelled', version: '3' })),
    },
  };
  return { apis, calls };
}

test('lists agent and session options through the generated client', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAutomationsService(apis);
  assert.deepEqual(await service.listAgentOptions(), [{ id: 'agent-1', name: 'Support agent' }]);
  assert.deepEqual(
    await service.listSessionOptions('agent-1'),
    [{ id: 'session-1', label: 'Support chat', status: 'active' }],
  );
  assert.equal(calls[0][0], 'agents.list');
  assert.deepEqual(calls[1], ['agents.sessions.list', 'agent-1', { pageSize: 100 }, undefined]);
});

test('lists tasks with cursor pagination and projects the record', async () => {
  const { apis, calls } = createApis({
    tasksList: async () => createPage([createTaskRecord()], 'cursor-next'),
  });
  const service = createEnterpriseAdminAutomationsService(apis);
  const page = await service.listTasks('agent-1', {});
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].title, 'Daily briefing');
  assert.equal(page.items[0].scheduleKind, 'cron');
  assert.equal(page.items[0].version, '7');
  assert.equal(page.nextCursor, 'cursor-next');
  assert.equal(page.hasMore, true);
  assert.deepEqual(calls[0].slice(0, 3), ['tasks.list', 'agent-1', { pageSize: 20 }]);
});

test('creates a cron task with a trimmed command and generated request time', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAutomationsService(apis);
  const created = await service.createTask('agent-1', {
    sessionId: ' session-1 ',
    title: ' Daily briefing ',
    prompt: ' Summarize the news ',
    scheduleKind: 'cron',
    cronExpression: ' 0 9 * * * ',
    timezone: ' Asia/Shanghai ',
  });
  assert.equal(created.title, 'Daily briefing');
  const body = calls[0][2];
  assert.equal(body.sessionId, 'session-1');
  assert.equal(body.cronExpression, '0 9 * * *');
  assert.equal(body.scheduledAt, null);
  assert.equal(typeof body.requestedAt, 'string');
});

test('rejects invalid create commands before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAutomationsService(apis);
  await assert.rejects(
    service.createTask('agent-1', {
      sessionId: 'session-1', title: '', prompt: 'x', scheduleKind: 'cron', cronExpression: '0 9 * * *', timezone: 'UTC',
    }),
    EnterpriseAdminAgentsValidationError,
  );
  await assert.rejects(
    service.createTask('agent-1', {
      sessionId: 'session-1', title: 'x', prompt: 'y', scheduleKind: 'cron', cronExpression: ' ', timezone: 'UTC',
    }),
    EnterpriseAdminAgentsValidationError,
  );
  await assert.rejects(
    service.createTask('agent-1', {
      sessionId: 'session-1', title: 'x', prompt: 'y', scheduleKind: 'one_time', scheduledAt: 'not-a-date', timezone: 'UTC',
    }),
    EnterpriseAdminAgentsValidationError,
  );
  assert.equal(calls.length, 0);
});

test('pause/resume/cancel send the optimistic version and map typed errors', async () => {
  const { apis, calls } = createApis({
    tasksPause: async () => { throw Object.assign(new Error('forbidden'), { httpStatus: 403 }); },
  });
  const service = createEnterpriseAdminAutomationsService(apis);
  await assert.rejects(service.pauseTask('agent-1', 'task-1', '7'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminAgentsServiceError);
    assert.equal(reason.code, 'PERMISSION_DENIED');
    return true;
  });
  const pauseBody = calls[0][3];
  assert.equal(pauseBody.expectedVersion, '7');
  assert.equal(typeof pauseBody.requestedAt, 'string');
});

test('executes a task with the caller idempotency key and lists/retrieves runs', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminAutomationsService(apis);
  const run = await service.executeTask('agent-1', 'task-1', { idempotencyKey: 'idem-1', expectedVersion: '7' });
  assert.equal(run.runId, 'run-2');
  assert.equal(run.triggerKind, 'manual');
  assert.equal(calls[0][3].idempotencyKey, 'idem-1');

  const page = await service.listRuns('agent-1', 'task-1', {});
  assert.equal(page.items[0].status, 'failed');
  assert.equal(page.items[0].errorCode, 'PROVIDER_UNAVAILABLE');

  const retried = await service.retryRun('agent-1', 'task-1', 'run-1', 'idem-2');
  assert.equal(retried.triggerKind, 'business_retry');

  const cancelled = await service.cancelRun('agent-1', 'task-1', 'run-1');
  assert.equal(cancelled.status, 'cancelled');
});

test('rejects malformed task records instead of projecting partial data', async () => {
  const { apis } = createApis({
    tasksList: async () => createPage([createTaskRecord({ status: 'mystery' })]),
  });
  const service = createEnterpriseAdminAutomationsService(apis);
  await assert.rejects(service.listTasks('agent-1', {}), EnterpriseAdminAgentsValidationError);
});
