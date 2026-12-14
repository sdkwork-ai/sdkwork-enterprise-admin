import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { EnterpriseAdminAgentsServiceError } from '../services/enterpriseAdminAgentsService.ts';
import type {
  EnterpriseAdminAutomationsService,
  EnterpriseAutomationAgentOption,
  EnterpriseAutomationRun,
  EnterpriseAutomationScheduleKind,
  EnterpriseAutomationSessionOption,
  EnterpriseAutomationTask,
  EnterpriseAutomationTaskStatus,
} from '../services/enterpriseAdminAutomationsService.ts';
import { automationsMessagesFor, type AgentsLocale, type AutomationsMessages } from '../i18n/manifest.ts';
import '../styles.css';

export interface PlaybooksPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAutomationsService;
}

type NoticeKey =
  | 'createdSuccess' | 'pausedSuccess' | 'resumedSuccess' | 'cancelledSuccess'
  | 'executedSuccess' | 'retriedSuccess' | 'runCancelledSuccess';

function failureText(reason: unknown, messages: AutomationsMessages): string {
  if (reason instanceof EnterpriseAdminAgentsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminAgentsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function taskStatusLabel(status: EnterpriseAutomationTaskStatus, messages: AutomationsMessages): string {
  const labels: Readonly<Record<EnterpriseAutomationTaskStatus, string>> = {
    active: messages.active,
    paused: messages.paused,
    completed: messages.completed,
    cancelled: messages.cancelled,
  };
  return labels[status];
}

function runStatusLabel(run: EnterpriseAutomationRun, messages: AutomationsMessages): string {
  const labels: Readonly<Record<EnterpriseAutomationRun['status'], string>> = {
    pending: messages.runPending,
    claimed: messages.runClaimed,
    running: messages.runRunning,
    succeeded: messages.runSucceeded,
    failed: messages.runFailed,
    cancelled: messages.runCancelled,
    reconciling: messages.runReconciling,
    dead_letter: messages.runDeadLetter,
  };
  return labels[run.status];
}

function triggerLabel(run: EnterpriseAutomationRun, messages: AutomationsMessages): string {
  if (run.triggerKind === 'manual') return messages.triggerManual;
  if (run.triggerKind === 'business_retry') return messages.triggerBusinessRetry;
  return messages.triggerScheduled;
}

function formatDateTime(value: string | null, locale: string): string {
  if (value === null) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function TableState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function PlaybooksPage({ locale, service }: PlaybooksPageProps) {
  const messages = automationsMessagesFor(locale);
  const [agents, setAgents] = useState<readonly EnterpriseAutomationAgentOption[] | null>(null);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [agentId, setAgentId] = useState('');
  const [sessions, setSessions] = useState<readonly EnterpriseAutomationSessionOption[]>([]);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<readonly EnterpriseAutomationTask[] | null>(null);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<NoticeKey | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmCancelTask, setConfirmCancelTask] = useState<EnterpriseAutomationTask | null>(null);
  const [runsTask, setRunsTask] = useState<EnterpriseAutomationTask | null>(null);
  const [runs, setRuns] = useState<readonly EnterpriseAutomationRun[] | null>(null);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [runsNextCursor, setRunsNextCursor] = useState<string | null>(null);
  const [runsHasMore, setRunsHasMore] = useState(false);
  const runsRevision = useRef(0);
  const agentSelectId = useId();

  const refreshTasks = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listAgentOptions(controller.signal).then((next) => {
      if (!current) return;
      setAgents(next);
      setAgentId((previous) => previous !== '' ? previous : (next[0]?.id ?? ''));
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setAgentsError(failureText(reason, messages));
    });
    return () => { current = false; controller.abort(); };
    // agents load once per mount/locale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, locale]);

  useEffect(() => {
    if (agentId === '') { setSessions([]); setTasks(null); return; }
    const controller = new AbortController();
    let current = true;
    setSessionsError(null);
    void service.listSessionOptions(agentId, controller.signal).then((next) => {
      if (current) setSessions(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setSessionsError(failureText(reason, messages));
    });
    return () => { current = false; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, agentId, locale]);

  useEffect(() => {
    if (agentId === '') return;
    const controller = new AbortController();
    let current = true;
    setTasksLoading(true);
    setTasksError(null);
    void service.listTasks(agentId, { pageSize: 20, signal: controller.signal }).then((page) => {
      if (!current) return;
      setTasks(page.items);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setTasksError(failureText(reason, messages));
    }).finally(() => {
      if (current) setTasksLoading(false);
    });
    return () => { current = false; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, agentId, revision, locale]);

  const loadMoreTasks = async (): Promise<void> => {
    if (agentId === '' || nextCursor === null) return;
    setTasksLoading(true);
    setTasksError(null);
    try {
      const page = await service.listTasks(agentId, { cursor: nextCursor, pageSize: 20 });
      setTasks((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (reason) {
      setTasksError(failureText(reason, messages));
    } finally {
      setTasksLoading(false);
    }
  };

  const replaceTask = (updated: EnterpriseAutomationTask): void => {
    setTasks((current) => (current ?? []).map((task) => (task.taskId === updated.taskId ? updated : task)));
  };

  const runTaskAction = async (
    task: EnterpriseAutomationTask,
    action: () => Promise<EnterpriseAutomationTask>,
    noticeKey: NoticeKey,
  ): Promise<void> => {
    setBusyTaskId(task.taskId);
    setActionError(null);
    setNotice(null);
    try {
      replaceTask(await action());
      setNotice(noticeKey);
    } catch (reason) {
      setActionError(failureText(reason, messages));
    } finally {
      setBusyTaskId(null);
    }
  };

  const executeTask = async (task: EnterpriseAutomationTask): Promise<void> => {
    setBusyTaskId(task.taskId);
    setActionError(null);
    setNotice(null);
    try {
      await service.executeTask(agentId, task.taskId, {
        idempotencyKey: crypto.randomUUID(),
        expectedVersion: task.version,
      });
      setNotice('executedSuccess');
      if (runsTask?.taskId === task.taskId) runsRevision.current += 1;
    } catch (reason) {
      setActionError(failureText(reason, messages));
    } finally {
      setBusyTaskId(null);
    }
  };

  const openRuns = (task: EnterpriseAutomationTask): void => {
    setRunsTask(task);
    setRuns(null);
    setRunsError(null);
    setRunsLoading(true);
    const revisionAtOpen = ++runsRevision.current;
    void service.listRuns(agentId, task.taskId, { pageSize: 20 }).then((page) => {
      if (runsRevision.current !== revisionAtOpen) return;
      setRuns(page.items);
      setRunsNextCursor(page.nextCursor);
      setRunsHasMore(page.hasMore);
    }).catch((reason: unknown) => {
      if (runsRevision.current === revisionAtOpen) setRunsError(failureText(reason, messages));
    }).finally(() => {
      if (runsRevision.current === revisionAtOpen) setRunsLoading(false);
    });
  };

  const loadMoreRuns = async (): Promise<void> => {
    if (runsTask === null || runsNextCursor === null) return;
    const revisionAtLoad = runsRevision.current;
    const taskId = runsTask.taskId;
    setRunsLoading(true);
    setRunsError(null);
    try {
      const page = await service.listRuns(agentId, taskId, { cursor: runsNextCursor, pageSize: 20 });
      if (runsRevision.current !== revisionAtLoad) return;
      setRuns((current) => [...(current ?? []), ...page.items]);
      setRunsNextCursor(page.nextCursor);
      setRunsHasMore(page.hasMore);
    } catch (reason) {
      if (runsRevision.current === revisionAtLoad) setRunsError(failureText(reason, messages));
    } finally {
      if (runsRevision.current === revisionAtLoad) setRunsLoading(false);
    }
  };

  const runRunAction = async (
    run: EnterpriseAutomationRun,
    action: () => Promise<EnterpriseAutomationRun>,
    noticeKey: NoticeKey,
  ): Promise<void> => {
    if (runsTask === null) return;
    setBusyTaskId(run.runId);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await action();
      setRuns((current) => (current ?? []).map((entry) => (entry.runId === updated.runId ? updated : entry)));
      setNotice(noticeKey);
    } catch (reason) {
      setActionError(failureText(reason, messages));
    } finally {
      setBusyTaskId(null);
    }
  };

  const retryable = (run: EnterpriseAutomationRun): boolean =>
    run.status === 'failed' || run.status === 'dead_letter' || run.status === 'cancelled';

  const cancellableRun = (run: EnterpriseAutomationRun): boolean =>
    run.status === 'pending' || run.status === 'claimed' || run.status === 'running';

  return (
    <div className="ea-page-stack ea-automations-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {actionError ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong><p>{actionError}</p>
          <button className="ea-text-button" type="button" onClick={() => setActionError(null)}>{messages.close}</button>
        </div>
      ) : null}
      {notice ? (
        <div className="ea-message is-success" role="status">
          {messages[notice]}
          <button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button>
        </div>
      ) : null}
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-toolbar">
          <label className="ea-select-field" htmlFor={agentSelectId}>
            <span>{messages.agent}</span>
            <select
              id={agentSelectId}
              value={agentId}
              onChange={(event) => { setAgentId(event.target.value); setRunsTask(null); setRuns(null); }}
            >
              <option value="">{messages.selectAgent}</option>
              {(agents ?? []).map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
          </label>
          {agentsError ? <span role="alert">{agentsError}</span> : null}
          {agents === null && agentsError === null ? <span>{messages.loading}</span> : null}
          {agents !== null && agents.length === 0 ? <span>{messages.emptyAgents}</span> : null}
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={tasksLoading || agentId === ''} onClick={refreshTasks}>
            {messages.retry}
          </button>
          <button
            className="ea-button is-primary"
            type="button"
            disabled={agentId === ''}
            onClick={() => setCreateOpen(true)}
          >
            + {messages.createTask}
          </button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-playbooks-tasks-table">
            <thead>
              <tr>
                <th>{messages.taskTitle}</th>
                <th>{messages.scheduleKind}</th>
                <th>{messages.status}</th>
                <th>{messages.nextFire}</th>
                <th>{messages.updatedAt}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {agentId === '' ? (
                <tr><td colSpan={6}><TableState title={messages.selectAgentFirst} /></td></tr>
              ) : tasksLoading && tasks === null ? (
                <tr><td colSpan={6}><TableState title={messages.loading} loading /></td></tr>
              ) : tasksError !== null ? (
                <tr><td colSpan={6}><TableState alert title={messages.loadFailed} description={tasksError} action={<button className="ea-button" type="button" onClick={refreshTasks}>{messages.retry}</button>} /></td></tr>
              ) : (tasks ?? []).length > 0 ? (tasks ?? []).map((task) => (
                <tr key={task.taskId}>
                  <td><strong>{task.title}</strong><small>{task.taskId}</small></td>
                  <td>
                    {task.scheduleKind === 'cron' ? `${messages.cron} · ${task.cronExpression ?? ''}` : messages.oneTime}
                    <small>{task.timezone}</small>
                  </td>
                  <td>{taskStatusLabel(task.status, messages)}</td>
                  <td>{formatDateTime(task.nextFireAt ?? task.scheduledAt, locale)}</td>
                  <td><time dateTime={task.updatedAt}>{formatDateTime(task.updatedAt, locale)}</time></td>
                  <td className="ea-action-cell">
                    <div className="ea-agents-row-actions">
                      {task.status === 'active' ? (
                        <button type="button" disabled={busyTaskId !== null} onClick={() => void runTaskAction(task, () => service.pauseTask(agentId, task.taskId, task.version), 'pausedSuccess')}>
                          {messages.pause}
                        </button>
                      ) : null}
                      {task.status === 'paused' ? (
                        <button type="button" disabled={busyTaskId !== null} onClick={() => void runTaskAction(task, () => service.resumeTask(agentId, task.taskId, task.version), 'resumedSuccess')}>
                          {messages.resume}
                        </button>
                      ) : null}
                      {task.status === 'active' || task.status === 'paused' ? (
                        <>
                          <button type="button" disabled={busyTaskId !== null} onClick={() => void executeTask(task)}>{messages.executeNow}</button>
                          <button type="button" className="is-danger" disabled={busyTaskId !== null} onClick={() => setConfirmCancelTask(task)}>{messages.cancelTask}</button>
                        </>
                      ) : null}
                      <button type="button" disabled={busyTaskId !== null} onClick={() => openRuns(task)}>{messages.viewRuns}</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={6}><TableState title={messages.emptyTasks} description={messages.emptyTasksHint} /></td></tr>
              )}
            </tbody>
          </table>
        </div>
        {hasMore && nextCursor !== null ? (
          <div className="ea-pagination">
            <span />
            <button className="ea-button" type="button" disabled={tasksLoading} onClick={() => void loadMoreTasks()}>
              {messages.loadMore}
            </button>
          </div>
        ) : null}
      </section>
      {sessionsError && !createOpen ? <p role="alert">{sessionsError}</p> : null}
      {runsTask !== null ? (
        <section className="ea-panel ea-table-panel" aria-label={messages.runsTitle}>
          <div className="ea-table-toolbar">
            <strong>{messages.runsTitle}: {runsTask.title}</strong>
            <span className="ea-toolbar-spacer" />
            <button className="ea-button" type="button" onClick={() => { setRunsTask(null); setRuns(null); }}>{messages.close}</button>
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-playbooks-runs-table">
              <thead>
                <tr>
                  <th>{messages.status}</th>
                  <th>{messages.triggerScheduled}</th>
                  <th>{messages.attempts}</th>
                  <th>{messages.errorCode}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {runsLoading && runs === null ? (
                  <tr><td colSpan={5}><TableState title={messages.loading} loading /></td></tr>
                ) : runsError !== null ? (
                  <tr><td colSpan={5}><TableState alert title={messages.loadFailed} description={runsError} action={<button className="ea-button" type="button" onClick={() => openRuns(runsTask)}>{messages.retry}</button>} /></td></tr>
                ) : (runs ?? []).length > 0 ? (runs ?? []).map((run) => (
                  <tr key={run.runId}>
                    <td>{runStatusLabel(run, messages)}<small>{formatDateTime(run.scheduledFor, locale)}</small></td>
                    <td>{triggerLabel(run, messages)}</td>
                    <td>{run.attemptCount}/{run.maxAttempts}</td>
                    <td>{run.errorCode ?? (run.failureClass ?? '—')}</td>
                    <td className="ea-action-cell">
                      <div className="ea-agents-row-actions">
                        {retryable(run) ? (
                          <button type="button" disabled={busyTaskId !== null} onClick={() => void runRunAction(run, () => service.retryRun(agentId, runsTask.taskId, run.runId, crypto.randomUUID()), 'retriedSuccess')}>
                            {messages.retryRun}
                          </button>
                        ) : null}
                        {cancellableRun(run) ? (
                          <button type="button" className="is-danger" disabled={busyTaskId !== null} onClick={() => void runRunAction(run, () => service.cancelRun(agentId, runsTask.taskId, run.runId), 'runCancelledSuccess')}>
                            {messages.cancelRun}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5}><TableState title={messages.noRuns} /></td></tr>
                )}
              </tbody>
            </table>
          </div>
          {runsHasMore && runsNextCursor !== null ? (
            <div className="ea-pagination">
              <span />
              <button className="ea-button" type="button" disabled={runsLoading} onClick={() => void loadMoreRuns()}>
                {messages.loadMore}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
      {createOpen ? (
        <CreateTaskDialog
          service={service}
          agentId={agentId}
          sessions={sessions}
          sessionsError={sessionsError}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={(task) => {
            setCreateOpen(false);
            setTasks((current) => [task, ...(current ?? [])]);
            setNotice('createdSuccess');
          }}
        />
      ) : null}
      {confirmCancelTask !== null ? (
        <div className="ea-overlay" role="presentation">
          <div className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-label={messages.confirmCancelTask}>
            <p>{messages.confirmCancelTask}</p>
            <div className="ea-dialog-actions">
              <button className="ea-button" type="button" disabled={busyTaskId !== null} onClick={() => setConfirmCancelTask(null)}>{messages.close}</button>
              <button
                className="ea-button is-danger-button"
                type="button"
                disabled={busyTaskId !== null}
                onClick={() => {
                  const task = confirmCancelTask;
                  setConfirmCancelTask(null);
                  void runTaskAction(task, () => service.cancelTask(agentId, task.taskId, task.version), 'cancelledSuccess');
                }}
              >
                {messages.cancelTask}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CreateTaskDialog({ service, agentId, sessions, sessionsError, messages, onClose, onCreated }: {
  readonly service: EnterpriseAdminAutomationsService;
  readonly agentId: string;
  readonly sessions: readonly EnterpriseAutomationSessionOption[];
  readonly sessionsError: string | null;
  readonly messages: AutomationsMessages;
  readonly onClose: () => void;
  readonly onCreated: (task: EnterpriseAutomationTask) => void;
}) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [scheduleKind, setScheduleKind] = useState<EnterpriseAutomationScheduleKind>('cron');
  const [cronExpression, setCronExpression] = useState('');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [scheduledAt, setScheduledAt] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => { titleRef.current?.focus(); }, []);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSubmitError(null);
    if (title.trim() === '') { setFieldError(messages.titleRequired); return; }
    if (prompt.trim() === '') { setFieldError(messages.promptRequired); return; }
    if (sessionId === '') { setFieldError(messages.sessionRequired); return; }
    if (scheduleKind === 'cron' && cronExpression.trim() === '') { setFieldError(messages.cronRequired); return; }
    if (scheduleKind === 'one_time') {
      if (scheduledAt === '') { setFieldError(messages.scheduledAtRequired); return; }
      if (Number.isNaN(Date.parse(scheduledAt))) { setFieldError(messages.scheduledAtInvalid); return; }
    }
    setFieldError(null);
    setBusy(true);
    try {
      const task = await service.createTask(agentId, {
        sessionId,
        title: title.trim(),
        prompt: prompt.trim(),
        scheduleKind,
        cronExpression: scheduleKind === 'cron' ? cronExpression.trim() : null,
        timezone: timezone.trim() === '' ? 'UTC' : timezone.trim(),
        scheduledAt: scheduleKind === 'one_time' ? new Date(scheduledAt).toISOString() : null,
      });
      onCreated(task);
    } catch (reason) {
      setSubmitError(failureText(reason, messages));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ea-overlay" role="presentation">
      <form className="ea-confirm-dialog ea-automations-create-dialog" role="dialog" aria-modal="true" aria-label={messages.createTask} onSubmit={(event) => void submit(event)}>
        <h3>{messages.createTask}</h3>
        {submitError ? <div className="ea-message is-error" role="alert"><p>{submitError}</p></div> : null}
        {fieldError ? <div className="ea-message is-error" role="alert"><p>{fieldError}</p></div> : null}
        {sessionsError ? <div className="ea-message is-error" role="alert"><p>{sessionsError}</p></div> : null}
        <label>
          <span>{messages.taskTitle}</span>
          <input ref={titleRef} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={messages.taskTitlePlaceholder} />
        </label>
        <label>
          <span>{messages.prompt}</span>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={messages.promptPlaceholder} rows={4} />
        </label>
        <label>
          <span>{messages.session}</span>
          <select value={sessionId} onChange={(event) => setSessionId(event.target.value)}>
            <option value="">{messages.selectSession}</option>
            {sessions.map((session) => <option key={session.id} value={session.id}>{session.label}</option>)}
          </select>
        </label>
        {sessions.length === 0 && sessionsError === null ? <p>{messages.emptySessions}</p> : null}
        <label>
          <span>{messages.scheduleKind}</span>
          <select value={scheduleKind} onChange={(event) => setScheduleKind(event.target.value as EnterpriseAutomationScheduleKind)}>
            <option value="one_time">{messages.oneTime}</option>
            <option value="cron">{messages.cron}</option>
          </select>
        </label>
        {scheduleKind === 'cron' ? (
          <label>
            <span>{messages.cronExpression}</span>
            <input value={cronExpression} onChange={(event) => setCronExpression(event.target.value)} placeholder={messages.cronPlaceholder} />
          </label>
        ) : (
          <label>
            <span>{messages.scheduledAt}</span>
            <input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} />
          </label>
        )}
        <label>
          <span>{messages.timezone}</span>
          <input value={timezone} onChange={(event) => setTimezone(event.target.value)} />
        </label>
        <div className="ea-dialog-actions">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{messages.createTask}</button>
        </div>
      </form>
    </div>
  );
}
