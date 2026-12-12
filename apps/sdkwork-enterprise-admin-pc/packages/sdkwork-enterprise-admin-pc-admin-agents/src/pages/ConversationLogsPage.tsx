import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { EnterpriseAdminAgentsServiceError } from '../services/enterpriseAdminAgentsService.ts';
import {
  ENTERPRISE_ADMIN_SESSION_STATUSES,
  type EnterpriseAdminAgentsSessionService,
  type EnterpriseAdminSessionEntrySurface,
  type EnterpriseAdminSessionItem,
  type EnterpriseAdminSessionItemKind,
  type EnterpriseAdminSessionItemPage,
  type EnterpriseAdminSessionItemStatus,
  type EnterpriseAdminSessionKind,
  type EnterpriseAdminSessionPage,
  type EnterpriseAdminSessionStatus,
  type EnterpriseAdminSessionSummary,
  type EnterpriseAdminTurn,
  type EnterpriseAdminTurnMode,
  type EnterpriseAdminTurnPage,
  type EnterpriseAdminTurnStatus,
} from '../services/enterpriseAdminAgentsSessionService.ts';
import {
  conversationLogsMessagesFor,
  type AgentsLocale,
  type ConversationLogsMessages,
} from '../i18n/manifest.ts';
import './conversationLogs.css';

/** Props of the PC conversation-logs page: the injected read service plus the resolved locale. */
export interface ConversationLogsPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsSessionService;
}

const RECORD_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const KEYWORD_DEBOUNCE_MS = 220;
const CONTENT_PREVIEW_LIMIT = 400;

type LogsMessageIssue = { readonly reason: unknown };

/**
 * PC conversation-logs page: lists agent sessions of one managed agent and shows the session
 * metadata, ordered session items, and durable turns inside a detail drawer.
 *
 * The page renders only data returned by the injected session service. Before an agent scope is
 * provided it renders an honest scope-required state instead of an empty or fabricated table.
 *
 * @param props Injected conversation-log read service and surface locale.
 * @returns The conversation-logs page.
 */
export function ConversationLogsPage({ service, locale }: ConversationLogsPageProps) {
  const messages = conversationLogsMessagesFor(locale);
  const [agentInput, setAgentInput] = useState('');
  const [agentId, setAgentId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState<EnterpriseAdminSessionStatus | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<EnterpriseAdminSessionPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<LogsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<EnterpriseAdminSessionSummary | null>(null);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, KEYWORD_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    if (agentId.length === 0) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listSessions({
      agentId,
      page,
      pageSize,
      ...(debouncedKeyword.length === 0 ? {} : { keyword: debouncedKeyword }),
      ...(status === null ? {} : { status }),
      signal: controller.signal,
    }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, debouncedKeyword, page, pageSize, revision, service, status]);

  const submitAgentScope = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const next = agentInput.trim();
    setPage(1);
    if (next === agentId) {
      setRevision((value) => value + 1);
    } else {
      setAgentId(next);
    }
  };

  const resetFilters = (): void => {
    setAgentInput('');
    setAgentId('');
    setKeyword('');
    setStatus(null);
    setPage(1);
    setResult(null);
    setError(null);
  };

  const selectStatus = (value: string): void => {
    setStatus(value === '' ? null : ENTERPRISE_ADMIN_SESSION_STATUSES.find((entry) => entry === value) ?? null);
    setPage(1);
  };

  const rows = result?.items ?? [];
  const hasAgentScope = agentId.length > 0;
  const filtered = debouncedKeyword.length > 0 || status !== null;
  const showLoading = hasAgentScope && (loading || (result === null && error === null));
  const errorMessage = error === null ? '' : failureMessage(error.reason, messages);
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));

  return (
    <div className="ea-page-stack ea-conversation-logs-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-toolbar ea-conversation-logs-toolbar">
          <form className="ea-conversation-logs-scope" onSubmit={submitAgentScope}>
            <label className="ea-search-field ea-conversation-logs-agent-field">
              <input
                value={agentInput}
                placeholder={messages.agentScopePlaceholder}
                aria-label={messages.agentScope}
                onChange={(event) => setAgentInput(event.target.value)}
              />
              {agentInput.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setAgentInput('')}>×</button> : null}
            </label>
            <button className="ea-button is-primary" type="submit">{messages.load}</button>
          </form>
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.keywordPlaceholder}
              aria-label={messages.keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
            {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
          </label>
          <label className="ea-select-field">
            <span>{messages.statusFilter}</span>
            <select aria-label={messages.statusFilter} value={status ?? ''} onChange={(event) => selectStatus(event.target.value)}>
              <option value="">{messages.allStatuses}</option>
              {ENTERPRISE_ADMIN_SESSION_STATUSES.map((entry) => <option key={entry} value={entry}>{sessionStatusLabel(entry, messages)}</option>)}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={refresh} disabled={!hasAgentScope || loading}>{messages.retry}</button>
          <button className="ea-text-button" type="button" onClick={resetFilters} disabled={!hasAgentScope && keyword.length === 0 && status === null}>{messages.resetFilters}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-conversation-logs-table" aria-label={messages.title}>
            <thead>
              <tr>
                <th>{messages.columnSession}</th>
                <th>{messages.columnAgent}</th>
                <th>{messages.columnMember}</th>
                <th>{messages.columnStatus}</th>
                <th>{messages.columnStarted}</th>
                <th>{messages.columnUpdated}</th>
                <th className="ea-action-cell">{messages.columnActions}</th>
              </tr>
            </thead>
            <tbody>
              {showLoading ? (
                <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
              ) : !hasAgentScope ? (
                <tr><td colSpan={7}><TableState title={messages.scopeRequiredTitle} description={messages.agentScopeHint} /></td></tr>
              ) : error !== null ? (
                <tr><td colSpan={7}><TableState alert title={messages.loadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
              ) : rows.length > 0 ? rows.map((session) => (
                <tr key={session.sessionId}>
                  <td>
                    <button className="ea-conversation-logs-session" type="button" onClick={() => setSelected(session)}>
                      <strong>{shortSessionId(session.sessionId)}</strong>
                      <small>{session.title ?? messages.sessionFallback}</small>
                    </button>
                  </td>
                  <td><span className="ea-conversation-logs-identifier" title={session.agentId}>{session.agentId}</span></td>
                  <td><span className="ea-conversation-logs-identifier" title={session.ownerUserId ?? messages.memberUnknown}>{session.ownerUserId ?? messages.memberUnknown}</span></td>
                  <td><span className={`ea-status-badge ${sessionStatusBadgeClass(session.status)}`}><i />{sessionStatusLabel(session.status, messages)}</span></td>
                  <td><time dateTime={session.startedAt}>{formatDate(session.startedAt, locale)}</time></td>
                  <td><time dateTime={session.updatedAt}>{formatDate(session.updatedAt, locale)}</time></td>
                  <td className="ea-action-cell"><button type="button" onClick={() => setSelected(session)}>{messages.open}</button></td>
                </tr>
              )) : (
                <tr><td colSpan={7}><TableState title={filtered ? messages.noResultsTitle : messages.emptyTitle} description={filtered ? messages.noResultsHint : messages.emptyHint} action={filtered ? <button className="ea-button" type="button" onClick={() => { setKeyword(''); setStatus(null); setPage(1); }}>{messages.resetFilters}</button> : undefined} /></td></tr>
              )}
            </tbody>
          </table>
        </div>
        <ListPagination page={result?.page ?? page} pageSize={result?.pageSize ?? pageSize} total={result?.total ?? 0} totalPages={totalPages} loading={loading} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
      </section>
      {selected === null ? null : (
        <SessionDetailDrawer service={service} locale={locale} messages={messages} session={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

function useDialogFocus(open: boolean, onClose: () => void, dialogRef: RefObject<HTMLElement | null>, initialFocusRef: RefObject<HTMLElement | null>): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    initialFocusRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialogRef.current === null) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef, initialFocusRef, open]);
}

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function formatNumber(value: number, locale: AgentsLocale): string {
  return new Intl.NumberFormat(locale).format(value);
}

function formatDate(value: string, locale: AgentsLocale): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function shortSessionId(value: string): string {
  return value.length > 12 ? `${value.slice(0, 12)}…` : value;
}

function previewContent(value: string | null): string {
  if (value === null || value.trim().length === 0) return '';
  return value.length > CONTENT_PREVIEW_LIMIT ? `${value.slice(0, CONTENT_PREVIEW_LIMIT)}…` : value;
}

function failureMessage(reason: unknown, messages: ConversationLogsMessages): string {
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

function sessionStatusLabel(status: EnterpriseAdminSessionStatus, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionStatus, string>> = {
    active: messages.statusActive,
    idle: messages.statusIdle,
    closed: messages.statusClosed,
    archived: messages.statusArchived,
  };
  return labels[status];
}

function sessionStatusBadgeClass(status: EnterpriseAdminSessionStatus): string {
  if (status === 'active') return 'is-active';
  if (status === 'idle') return 'is-pending';
  return 'is-inactive';
}

function sessionKindLabel(kind: EnterpriseAdminSessionKind, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionKind, string>> = {
    assistant: messages.kindAssistant,
    coding: messages.kindCoding,
    automation: messages.kindAutomation,
    im_dispatch: messages.kindImDispatch,
  };
  return labels[kind];
}

function entrySurfaceLabel(surface: EnterpriseAdminSessionEntrySurface, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionEntrySurface, string>> = {
    pc: messages.surfacePc,
    h5: messages.surfaceH5,
    flutter: messages.surfaceFlutter,
    mini_program: messages.surfaceMiniProgram,
    api: messages.surfaceApi,
    im_dispatch: messages.surfaceImDispatch,
    automation: messages.surfaceAutomation,
  };
  return labels[surface];
}

function sessionItemKindLabel(kind: EnterpriseAdminSessionItemKind, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionItemKind, string>> = {
    user_input: messages.itemKindUserInput,
    system_instruction: messages.itemKindSystemInstruction,
    assistant_output: messages.itemKindAssistantOutput,
    reasoning: messages.itemKindReasoning,
    tool_call: messages.itemKindToolCall,
    tool_result: messages.itemKindToolResult,
    artifact_reference: messages.itemKindArtifactReference,
    status_notice: messages.itemKindStatusNotice,
    error_notice: messages.itemKindErrorNotice,
  };
  return labels[kind];
}

function sessionItemStatusLabel(status: EnterpriseAdminSessionItemStatus, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionItemStatus, string>> = {
    pending: messages.itemStatusPending,
    completed: messages.itemStatusCompleted,
    failed: messages.itemStatusFailed,
    cancelled: messages.itemStatusCancelled,
    redacted: messages.itemStatusRedacted,
  };
  return labels[status];
}

function turnStatusLabel(status: EnterpriseAdminTurnStatus, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminTurnStatus, string>> = {
    requested: messages.turnStatusRequested,
    running: messages.turnStatusRunning,
    completed: messages.turnStatusCompleted,
    failed: messages.turnStatusFailed,
    cancelled: messages.turnStatusCancelled,
  };
  return labels[status];
}

function turnModeLabel(mode: EnterpriseAdminTurnMode, messages: ConversationLogsMessages): string {
  const labels: Readonly<Record<EnterpriseAdminTurnMode, string>> = {
    interactive: messages.turnModeInteractive,
    background: messages.turnModeBackground,
    automation: messages.turnModeAutomation,
    resume: messages.turnModeResume,
    retry: messages.turnModeRetry,
  };
  return labels[mode];
}

function TableState({ title, description, loading = false, alert = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly alert?: boolean; readonly action?: ReactNode }) {
  return <div className="ea-table-state" role={alert ? 'alert' : undefined}>{loading ? <span className="ea-spinner" /> : null}<strong>{title}</strong>{description === undefined ? null : <p>{description}</p>}{action}</div>;
}

function ListPagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly loading: boolean;
  readonly messages: ConversationLogsMessages;
  readonly locale: AgentsLocale;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  const [jump, setJump] = useState('');
  return (
    <div className="ea-pagination">
      <span>{formatMessage(messages.records, { total: formatNumber(total, locale) })}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size, locale)} {messages.perPage}</option>)}</select></label>
        <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => (
            <span key={value} className="ea-pagination-page-wrap">
              {index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
              <button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => onPage(value)}>{formatNumber(value, locale)}</button>
            </span>
          ))}
        </div>
        <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}

function RecordPagination({ page, pageSize, total, loading, messages, locale, previousLabel, nextLabel, onPage }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly loading: boolean;
  readonly messages: ConversationLogsMessages;
  readonly locale: AgentsLocale;
  readonly previousLabel: string;
  readonly nextLabel: string;
  readonly onPage: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="ea-pagination is-compact">
      <span>{formatMessage(messages.pageSummary, { page: formatNumber(page, locale), pages: formatNumber(totalPages, locale) })}</span>
      <div className="ea-pagination-controls">
        <button className="ea-button" type="button" aria-label={previousLabel} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <button className="ea-button" type="button" aria-label={nextLabel} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
      </div>
    </div>
  );
}

function SessionDetailDrawer({ service, locale, messages, session, onClose }: {
  readonly service: EnterpriseAdminAgentsSessionService;
  readonly locale: AgentsLocale;
  readonly messages: ConversationLogsMessages;
  readonly session: EnterpriseAdminSessionSummary;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const agentId = session.agentId;
  const sessionId = session.sessionId;
  useDialogFocus(true, onClose, dialogRef, closeRef);

  const [detail, setDetail] = useState<EnterpriseAdminSessionSummary>(session);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState<LogsMessageIssue | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);

  const [itemsPage, setItemsPage] = useState(1);
  const [itemsResult, setItemsResult] = useState<EnterpriseAdminSessionItemPage | null>(null);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsError, setItemsError] = useState<LogsMessageIssue | null>(null);
  const [itemsRevision, setItemsRevision] = useState(0);

  const [turnsPage, setTurnsPage] = useState(1);
  const [turnsResult, setTurnsResult] = useState<EnterpriseAdminTurnPage | null>(null);
  const [turnsLoading, setTurnsLoading] = useState(true);
  const [turnsError, setTurnsError] = useState<LogsMessageIssue | null>(null);
  const [turnsRevision, setTurnsRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setDetailLoading(true);
    setDetailError(null);
    void service.retrieveSession(agentId, sessionId, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setDetail(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setDetailError({ reason });
    }).finally(() => {
      if (current) setDetailLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, detailRevision, service, sessionId]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setItemsLoading(true);
    setItemsError(null);
    void service.listSessionItems(agentId, sessionId, { page: itemsPage, pageSize: RECORD_PAGE_SIZE, signal: controller.signal }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setItemsResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setItemsPage(lastPage);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setItemsError({ reason });
    }).finally(() => {
      if (current) setItemsLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, itemsPage, itemsRevision, service, sessionId]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setTurnsLoading(true);
    setTurnsError(null);
    void service.listTurns(agentId, sessionId, { page: turnsPage, pageSize: RECORD_PAGE_SIZE, signal: controller.signal }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setTurnsResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setTurnsPage(lastPage);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setTurnsError({ reason });
    }).finally(() => {
      if (current) setTurnsLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, service, sessionId, turnsPage, turnsRevision]);

  const metadata: readonly { readonly label: string; readonly value: string }[] = [
    { label: messages.sessionIdLabel, value: detail.sessionId },
    { label: messages.columnAgent, value: detail.agentId },
    { label: messages.ownerLabel, value: detail.ownerUserId ?? messages.memberUnknown },
    { label: messages.sessionKindLabel, value: sessionKindLabel(detail.sessionKind, messages) },
    { label: messages.entrySurfaceLabel, value: entrySurfaceLabel(detail.entrySurface, messages) },
    { label: messages.itemCountLabel, value: formatNumber(detail.itemCount, locale) },
    { label: messages.inputTokensLabel, value: formatNumber(detail.totalInputTokens, locale) },
    { label: messages.outputTokensLabel, value: formatNumber(detail.totalOutputTokens, locale) },
    { label: messages.startedLabel, value: formatDate(detail.startedAt, locale) },
    { label: messages.updatedLabel, value: formatDate(detail.updatedAt, locale) },
    ...(detail.lastItemAt === null ? [] : [{ label: messages.lastItemLabel, value: formatDate(detail.lastItemAt, locale) }]),
    ...(detail.closedAt === null ? [] : [{ label: messages.closedLabel, value: formatDate(detail.closedAt, locale) }]),
    ...(detail.archivedAt === null ? [] : [{ label: messages.archivedLabel, value: formatDate(detail.archivedAt, locale) }]),
  ];
  const items = itemsResult?.items ?? [];
  const turns = turnsResult?.items ?? [];
  const itemsErrorMessage = itemsError === null ? '' : failureMessage(itemsError.reason, messages);
  const turnsErrorMessage = turnsError === null ? '' : failureMessage(turnsError.reason, messages);

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside ref={dialogRef} className="ea-drawer ea-conversation-logs-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <p className="ea-eyebrow">{messages.eyebrow}</p>
            <h2 id={titleId}>{messages.detailTitle}</h2>
            <p>{messages.detailDescription}</p>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          {detailError !== null ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.detailFailed}</strong>
              <p>{failureMessage(detailError.reason, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setDetailRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : null}
          {detailLoading && detailError === null ? <p className="ea-conversation-logs-loading" role="status">{messages.detailLoading}</p> : null}
          <section className="ea-conversation-logs-section" aria-label={messages.metadataTitle}>
            <header><h3>{messages.metadataTitle}</h3></header>
            <div className="ea-detail-list">
              {metadata.map((entry) => <div key={entry.label}><span>{entry.label}</span><strong>{entry.value}</strong></div>)}
            </div>
          </section>
          <section className="ea-conversation-logs-section" aria-label={messages.itemsTitle}>
            <header><h3>{messages.itemsTitle}</h3><p>{messages.itemsDescription}</p></header>
            {itemsError !== null ? (
              <div className="ea-message is-error" role="alert">
                <strong>{messages.itemsFailed}</strong>
                <p>{itemsErrorMessage}</p>
                <button className="ea-text-button" type="button" onClick={() => setItemsRevision((value) => value + 1)}>{messages.retry}</button>
              </div>
            ) : itemsLoading ? <p className="ea-conversation-logs-loading" role="status">{messages.itemsLoading}</p> : items.length === 0 ? <p className="ea-conversation-logs-empty">{messages.itemsEmpty}</p> : (
              <ul className="ea-conversation-logs-records">
                {items.map((item) => <SessionItemRow key={item.itemId} item={item} locale={locale} messages={messages} />)}
              </ul>
            )}
            <RecordPagination page={itemsResult?.page ?? itemsPage} pageSize={itemsResult?.pageSize ?? RECORD_PAGE_SIZE} total={itemsResult?.total ?? 0} loading={itemsLoading} messages={messages} locale={locale} previousLabel={messages.itemsPreviousPage} nextLabel={messages.itemsNextPage} onPage={setItemsPage} />
          </section>
          <section className="ea-conversation-logs-section" aria-label={messages.turnsTitle}>
            <header><h3>{messages.turnsTitle}</h3><p>{messages.turnsDescription}</p></header>
            {turnsError !== null ? (
              <div className="ea-message is-error" role="alert">
                <strong>{messages.turnsFailed}</strong>
                <p>{turnsErrorMessage}</p>
                <button className="ea-text-button" type="button" onClick={() => setTurnsRevision((value) => value + 1)}>{messages.retry}</button>
              </div>
            ) : turnsLoading ? <p className="ea-conversation-logs-loading" role="status">{messages.turnsLoading}</p> : turns.length === 0 ? <p className="ea-conversation-logs-empty">{messages.turnsEmpty}</p> : (
              <ul className="ea-conversation-logs-records">
                {turns.map((turn) => <TurnRow key={turn.turnId} turn={turn} locale={locale} messages={messages} />)}
              </ul>
            )}
            <RecordPagination page={turnsResult?.page ?? turnsPage} pageSize={turnsResult?.pageSize ?? RECORD_PAGE_SIZE} total={turnsResult?.total ?? 0} loading={turnsLoading} messages={messages} locale={locale} previousLabel={messages.turnsPreviousPage} nextLabel={messages.turnsNextPage} onPage={setTurnsPage} />
          </section>
        </div>
      </aside>
    </div>
  );
}

function SessionItemRow({ item, locale, messages }: { readonly item: EnterpriseAdminSessionItem; readonly locale: AgentsLocale; readonly messages: ConversationLogsMessages }) {
  const content = previewContent(item.content);
  return (
    <li className="ea-conversation-logs-record">
      <header>
        <strong>{sessionItemKindLabel(item.kind, messages)}</strong>
        <span>{sessionItemStatusLabel(item.status, messages)}</span>
        <time dateTime={item.createdAt}>{formatDate(item.createdAt, locale)}</time>
      </header>
      <p className={content.length === 0 ? 'ea-conversation-logs-record-empty' : undefined}>{content.length === 0 ? messages.contentEmpty : content}</p>
      <footer>
        <span>{messages.sequenceLabel} {formatNumber(item.sequence, locale)}</span>
        <span>{formatMessage(messages.tokensLabel, { input: formatNumber(item.inputTokens, locale), output: formatNumber(item.outputTokens, locale) })}</span>
        {item.toolName === null ? null : <span>{messages.toolLabel}: {item.toolName}</span>}
        {item.modelId === null ? null : <span>{messages.modelLabel}: {item.modelId}</span>}
      </footer>
    </li>
  );
}

function TurnRow({ turn, locale, messages }: { readonly turn: EnterpriseAdminTurn; readonly locale: AgentsLocale; readonly messages: ConversationLogsMessages }) {
  return (
    <li className="ea-conversation-logs-record">
      <header>
        <strong>{turnStatusLabel(turn.status, messages)}</strong>
        <span>{turnModeLabel(turn.turnMode, messages)}</span>
        <time dateTime={turn.createdAt}>{formatDate(turn.createdAt, locale)}</time>
      </header>
      <footer>
        <span>{formatMessage(messages.tokensLabel, { input: formatNumber(turn.inputTokens, locale), output: formatNumber(turn.outputTokens, locale) })}</span>
        {turn.modelId === null ? null : <span>{messages.modelLabel}: {turn.modelId}</span>}
        <span>{messages.attemptsLabel}: {formatNumber(turn.attemptCount, locale)}</span>
        {turn.errorCode === null ? null : <span>{messages.errorCodeLabel}: {turn.errorCode}</span>}
      </footer>
    </li>
  );
}
