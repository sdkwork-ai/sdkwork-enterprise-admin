import type {
  AgentTaskRecord,
  AgentTaskRunRecord,
  CancelAgentTaskRunRequest,
  CreateAgentTaskRequest,
  SdkworkBackendClient,
} from '@sdkwork/agents-backend-sdk';
import {
  EnterpriseAdminAgentsValidationError,
  requestAgents,
} from './enterpriseAdminAgentsService.ts';

/**
 * Enterprise automation governance over the Agents backend-admin task surface
 * (`agents.tasks.*`, `agents.taskRuns.*`). This is the enterprise-console owner for
 * scheduled agent work (WorkBuddy "Automation"): tasks are agent- and session-scoped,
 * state changes carry the record optimistic version, and manual execution / run retry
 * carry caller-supplied idempotency keys. The console never supplies tenant or
 * organization identity; the server resolves scope from the verified credential
 * (tenant-identity standard).
 */

export type EnterpriseAutomationScheduleKind = 'one_time' | 'cron';
export type EnterpriseAutomationTaskStatus = 'active' | 'paused' | 'completed' | 'cancelled';
export type EnterpriseAutomationRunStatus =
  | 'pending'
  | 'claimed'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'reconciling'
  | 'dead_letter';
export type EnterpriseAutomationTriggerKind = 'scheduled' | 'manual' | 'business_retry';

export interface EnterpriseAutomationAgentOption {
  readonly id: string;
  readonly name: string;
}

export interface EnterpriseAutomationSessionOption {
  readonly id: string;
  readonly label: string;
  readonly status: string;
}

export interface EnterpriseAutomationTask {
  readonly taskId: string;
  readonly agentId: string;
  readonly sessionId: string;
  readonly title: string;
  /** Prompt body is intentionally not projected to the list surface. */
  readonly scheduleKind: EnterpriseAutomationScheduleKind;
  readonly cronExpression: string | null;
  readonly timezone: string;
  readonly scheduledAt: string | null;
  readonly nextFireAt: string | null;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly status: EnterpriseAutomationTaskStatus;
  readonly version: string;
  readonly updatedAt: string;
}

export interface EnterpriseAutomationRun {
  readonly runId: string;
  readonly taskId: string;
  readonly status: EnterpriseAutomationRunStatus;
  readonly triggerKind: EnterpriseAutomationTriggerKind;
  readonly scheduledFor: string;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly errorCode: string | null;
  readonly failureClass: string | null;
  readonly turnId: string | null;
  readonly createdAt: string;
  readonly finishedAt: string | null;
}

export interface EnterpriseAutomationTaskListQuery {
  readonly status?: EnterpriseAutomationTaskStatus;
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAutomationTaskPage {
  readonly items: readonly EnterpriseAutomationTask[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface EnterpriseAutomationRunListQuery {
  readonly status?: EnterpriseAutomationRunStatus;
  readonly cursor?: string;
  readonly pageSize?: number;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAutomationRunPage {
  readonly items: readonly EnterpriseAutomationRun[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface EnterpriseAutomationCreateCommand {
  readonly sessionId: string;
  readonly title: string;
  readonly prompt: string;
  readonly scheduleKind: EnterpriseAutomationScheduleKind;
  readonly cronExpression?: string | null;
  readonly timezone: string;
  readonly scheduledAt?: string | null;
  readonly startsAt?: string | null;
  readonly endsAt?: string | null;
}

/**
 * Generated Agents SDK surface consumed by {@link createEnterpriseAdminAutomationsService}.
 * Agent/session option reads reuse the same generated client the agents service consumes.
 */
export interface EnterpriseAdminAutomationsApis {
  readonly agents: Pick<SdkworkBackendClient['ai']['agents'], 'list'> & {
    readonly sessions: Pick<SdkworkBackendClient['ai']['agents']['sessions'], 'list'>;
  };
  readonly tasks: Pick<
    SdkworkBackendClient['ai']['agents']['tasks'],
    'list' | 'create' | 'pause' | 'resume' | 'cancel' | 'execute'
  >;
  readonly taskRuns: Pick<SdkworkBackendClient['ai']['agents']['taskRuns'], 'list' | 'retry' | 'cancel'>;
}

export interface EnterpriseAdminAutomationsService {
  listAgentOptions(signal?: AbortSignal): Promise<readonly EnterpriseAutomationAgentOption[]>;
  listSessionOptions(agentId: string, signal?: AbortSignal): Promise<readonly EnterpriseAutomationSessionOption[]>;
  listTasks(agentId: string, query: EnterpriseAutomationTaskListQuery): Promise<EnterpriseAutomationTaskPage>;
  createTask(agentId: string, command: EnterpriseAutomationCreateCommand): Promise<EnterpriseAutomationTask>;
  pauseTask(agentId: string, taskId: string, expectedVersion: string): Promise<EnterpriseAutomationTask>;
  resumeTask(agentId: string, taskId: string, expectedVersion: string): Promise<EnterpriseAutomationTask>;
  cancelTask(agentId: string, taskId: string, expectedVersion: string): Promise<EnterpriseAutomationTask>;
  executeTask(
    agentId: string,
    taskId: string,
    command: { readonly idempotencyKey: string; readonly expectedVersion?: string },
  ): Promise<EnterpriseAutomationRun>;
  listRuns(agentId: string, taskId: string, query: EnterpriseAutomationRunListQuery): Promise<EnterpriseAutomationRunPage>;
  retryRun(agentId: string, taskId: string, runId: string, idempotencyKey: string): Promise<EnterpriseAutomationRun>;
  cancelRun(agentId: string, taskId: string, runId: string): Promise<EnterpriseAutomationRun>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(field: string): EnterpriseAdminAgentsValidationError {
  return new EnterpriseAdminAgentsValidationError(`Automation response is missing a valid field: ${field}`);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw invalid(field);
  return value;
}

function requiredCommandText(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminAgentsValidationError(`Automation command requires a valid field: ${field}`);
  }
  return value.trim();
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid(field);
  return value;
}

function scheduleKindValue(value: unknown): EnterpriseAutomationScheduleKind {
  if (value === 'one_time' || value === 'cron') return value;
  throw invalid('scheduleKind');
}

function taskStatusValue(value: unknown): EnterpriseAutomationTaskStatus {
  if (value === 'active' || value === 'paused' || value === 'completed' || value === 'cancelled') return value;
  throw invalid('status');
}

function runStatusValue(value: unknown): EnterpriseAutomationRunStatus {
  if (
    value === 'pending' || value === 'claimed' || value === 'running' || value === 'succeeded'
    || value === 'failed' || value === 'cancelled' || value === 'reconciling' || value === 'dead_letter'
  ) return value;
  throw invalid('status');
}

function triggerKindValue(value: unknown): EnterpriseAutomationTriggerKind {
  if (value === 'scheduled' || value === 'manual' || value === 'business_retry') return value;
  throw invalid('triggerKind');
}

function parseTask(value: unknown): EnterpriseAutomationTask {
  if (!isRecord(value)) throw invalid('task');
  return {
    taskId: requiredText(value.taskId, 'taskId'),
    agentId: requiredText(value.agentId, 'agentId'),
    sessionId: requiredText(value.sessionId, 'sessionId'),
    title: nullableText(value.title) ?? requiredText(value.taskId, 'taskId'),
    scheduleKind: scheduleKindValue(value.scheduleKind),
    cronExpression: nullableText(value.cronExpression),
    timezone: requiredText(value.timezone, 'timezone'),
    scheduledAt: nullableText(value.scheduledAt),
    nextFireAt: nullableText(value.nextFireAt),
    startsAt: nullableText(value.startsAt),
    endsAt: nullableText(value.endsAt),
    status: taskStatusValue(value.status),
    version: requiredText(value.version, 'version'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

function parseRun(value: unknown): EnterpriseAutomationRun {
  if (!isRecord(value)) throw invalid('run');
  return {
    runId: requiredText(value.runId, 'runId'),
    taskId: requiredText(value.taskId, 'taskId'),
    status: runStatusValue(value.status),
    triggerKind: triggerKindValue(value.triggerKind),
    scheduledFor: requiredText(value.scheduledFor, 'scheduledFor'),
    attemptCount: requiredNumber(value.attemptCount, 'attemptCount'),
    maxAttempts: requiredNumber(value.maxAttempts, 'maxAttempts'),
    errorCode: nullableText(value.errorCode),
    failureClass: nullableText(value.failureClass),
    turnId: nullableText(value.turnId),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    finishedAt: nullableText(value.finishedAt),
  };
}

function parseCursorPage(value: unknown): { readonly nextCursor: string | null; readonly hasMore: boolean } {
  if (!isRecord(value) || !isRecord(value.pageInfo)) throw invalid('pageInfo');
  const nextCursor = nullableText(value.pageInfo.nextCursor);
  const hasMore = typeof value.pageInfo.hasMore === 'boolean' ? value.pageInfo.hasMore : nextCursor !== null;
  return { nextCursor, hasMore };
}

function pageSizeValue(value: number | undefined): number {
  const pageSize = value ?? 20;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new EnterpriseAdminAgentsValidationError('Automation command requires a valid field: pageSize');
  }
  return pageSize;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createEnterpriseAdminAutomationsService(
  apis: EnterpriseAdminAutomationsApis,
): EnterpriseAdminAutomationsService {
  return {
    async listAgentOptions(signal) {
      const page = await requestAgents(() => apis.agents.list(
        { page: 1, pageSize: 100 },
        signal === undefined ? undefined : { signal },
      ));
      if (!isRecord(page) || !Array.isArray(page.items)) throw invalid('items');
      return page.items.map((item) => {
        if (!isRecord(item)) throw invalid('agent');
        const id = nullableText(item.agentId) ?? requiredText(item.id, 'agentId');
        return { id, name: nullableText(item.name) ?? id };
      });
    },

    async listSessionOptions(agentId, signal) {
      const requiredAgentId = requiredCommandText(agentId, 'agentId');
      const page = await requestAgents(() => apis.agents.sessions.list(
        requiredAgentId,
        { pageSize: 100 },
        signal === undefined ? undefined : { signal },
      ));
      if (!isRecord(page) || !Array.isArray(page.items)) throw invalid('items');
      return page.items.map((item) => {
        if (!isRecord(item)) throw invalid('session');
        const id = requiredText(item.sessionId, 'sessionId');
        return {
          id,
          label: nullableText(item.title) ?? id,
          status: requiredText(item.status, 'status'),
        };
      });
    },

    async listTasks(agentId, query) {
      const requiredAgentId = requiredCommandText(agentId, 'agentId');
      const page = await requestAgents(() => apis.tasks.list(
        requiredAgentId,
        {
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
          pageSize: pageSizeValue(query.pageSize),
        },
        query.signal === undefined ? undefined : { signal: query.signal },
      ));
      if (!isRecord(page) || !Array.isArray(page.items)) throw invalid('items');
      return {
        items: page.items.map(parseTask),
        ...parseCursorPage(page),
      };
    },

    async createTask(agentId, command) {
      const requiredAgentId = requiredCommandText(agentId, 'agentId');
      const title = requiredCommandText(command.title, 'title');
      const prompt = requiredCommandText(command.prompt, 'prompt');
      const sessionId = requiredCommandText(command.sessionId, 'sessionId');
      const timezone = requiredCommandText(command.timezone, 'timezone');
      let cronExpression: string | null = null;
      let scheduledAt: string | null = null;
      if (command.scheduleKind === 'cron') {
        cronExpression = requiredCommandText(command.cronExpression ?? '', 'cronExpression');
      } else if (command.scheduleKind === 'one_time') {
        scheduledAt = requiredCommandText(command.scheduledAt ?? '', 'scheduledAt');
        if (Number.isNaN(Date.parse(scheduledAt))) {
          throw new EnterpriseAdminAgentsValidationError('Automation command requires a valid field: scheduledAt');
        }
      } else {
        throw new EnterpriseAdminAgentsValidationError('Automation command requires a valid field: scheduleKind');
      }
      const body: CreateAgentTaskRequest = {
        sessionId,
        title,
        prompt,
        scheduleKind: command.scheduleKind,
        cronExpression,
        timezone,
        scheduledAt,
        startsAt: nullableText(command.startsAt),
        endsAt: nullableText(command.endsAt),
        requestedAt: nowIso(),
      };
      const created: AgentTaskRecord = await requestAgents(() => apis.tasks.create(requiredAgentId, body));
      return parseTask(created);
    },

    async pauseTask(agentId, taskId, expectedVersion) {
      const updated: AgentTaskRecord = await requestAgents(() => apis.tasks.pause(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        { expectedVersion: requiredCommandText(expectedVersion, 'expectedVersion'), requestedAt: nowIso() },
      ));
      return parseTask(updated);
    },

    async resumeTask(agentId, taskId, expectedVersion) {
      const updated: AgentTaskRecord = await requestAgents(() => apis.tasks.resume(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        { expectedVersion: requiredCommandText(expectedVersion, 'expectedVersion'), requestedAt: nowIso() },
      ));
      return parseTask(updated);
    },

    async cancelTask(agentId, taskId, expectedVersion) {
      const updated: AgentTaskRecord = await requestAgents(() => apis.tasks.cancel(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        { expectedVersion: requiredCommandText(expectedVersion, 'expectedVersion'), requestedAt: nowIso() },
      ));
      return parseTask(updated);
    },

    async executeTask(agentId, taskId, command) {
      const run: AgentTaskRunRecord = await requestAgents(() => apis.tasks.execute(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        {
          idempotencyKey: requiredCommandText(command.idempotencyKey, 'idempotencyKey'),
          ...(command.expectedVersion === undefined ? {} : { expectedVersion: command.expectedVersion }),
          requestedAt: nowIso(),
        },
      ));
      return parseRun(run);
    },

    async listRuns(agentId, taskId, query) {
      const page = await requestAgents(() => apis.taskRuns.list(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        {
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
          pageSize: pageSizeValue(query.pageSize),
        },
        query.signal === undefined ? undefined : { signal: query.signal },
      ));
      if (!isRecord(page) || !Array.isArray(page.items)) throw invalid('items');
      return {
        items: page.items.map(parseRun),
        ...parseCursorPage(page),
      };
    },

    async retryRun(agentId, taskId, runId, idempotencyKey) {
      const run: AgentTaskRunRecord = await requestAgents(() => apis.taskRuns.retry(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        requiredCommandText(runId, 'runId'),
        { idempotencyKey: requiredCommandText(idempotencyKey, 'idempotencyKey'), requestedAt: nowIso() },
      ));
      return parseRun(run);
    },

    async cancelRun(agentId, taskId, runId) {
      const body: CancelAgentTaskRunRequest = { requestedAt: nowIso() };
      const run: AgentTaskRunRecord = await requestAgents(() => apis.taskRuns.cancel(
        requiredCommandText(agentId, 'agentId'),
        requiredCommandText(taskId, 'taskId'),
        requiredCommandText(runId, 'runId'),
        body,
      ));
      return parseRun(run);
    },
  };
}
