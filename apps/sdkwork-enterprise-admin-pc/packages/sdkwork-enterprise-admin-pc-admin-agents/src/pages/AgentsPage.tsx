import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminAgentsServiceError,
  type EnterpriseAdminAgentsService,
  type EnterpriseAdminMediaTool,
  type EnterpriseAgent,
  type EnterpriseAgentCategory,
  type EnterpriseAgentKind,
  type EnterpriseAgentListQuery,
  type EnterpriseAgentPage,
  type EnterpriseAgentStatus,
} from '../services/enterpriseAdminAgentsService.ts';
import { messagesFor, type AgentsLocale, type AgentsMessages } from '../i18n/manifest.ts';
import '../styles.css';

export { messagesFor } from '../i18n/manifest.ts';
export type { AgentsLocale } from '../i18n/manifest.ts';

export interface AgentsPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsService;
  readonly uploadPort?: DriveUploadPort;
  readonly onOpenEditor: (agentId: string) => void;
}

type ArchiveAction = 'archive' | 'restore';
type AgentsNotice = 'enabledSuccess' | 'disabledSuccess' | 'archivedSuccess' | 'restoredSuccess';
export type AgentsMessageIssue = { readonly key: keyof AgentsMessages } | { readonly reason: unknown };
export type AgentsView = 'agents' | 'mediaTools';
const AGENTS_VIEWS: readonly AgentsView[] = ['agents', 'mediaTools'];
const PAGE_SIZES = [10, 20, 50, 100] as const;

export function agentIssueMessage(issue: AgentsMessageIssue | null, messages: AgentsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? agentFailure(issue.reason, messages) : messages[issue.key];
}

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function agentFailure(reason: unknown, messages: AgentsMessages): string {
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

export function statusLabel(status: EnterpriseAgentStatus, messages: AgentsMessages): string {
  const labels: Readonly<Record<EnterpriseAgentStatus, string>> = {
    draft: messages.draft,
    active: messages.active,
    disabled: messages.disabled,
    archived: messages.archived,
    deleted: messages.deleted,
  };
  return labels[status];
}

export function kindLabel(kind: EnterpriseAgentKind, messages: AgentsMessages): string {
  return kind === 'local-execution' ? messages.localExecution : messages.conversation;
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

export function AgentsPage({ locale, service, uploadPort, onOpenEditor }: AgentsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<EnterpriseAgentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [notice, setNotice] = useState<AgentsNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState<readonly EnterpriseAgentCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<AgentsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ agent: EnterpriseAgent; action: ArchiveAction } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [view, setView] = useState<AgentsView>('agents');
  const [mediaTools, setMediaTools] = useState<readonly EnterpriseAdminMediaTool[] | null>(null);
  const [mediaToolsLoading, setMediaToolsLoading] = useState(false);
  const [mediaToolsError, setMediaToolsError] = useState<AgentsMessageIssue | null>(null);
  const [mediaToolsNotice, setMediaToolsNotice] = useState<'mediaToolsSaved' | null>(null);
  const [mediaToolDrafts, setMediaToolDrafts] = useState<Readonly<Record<string, boolean>>>({});
  const [mediaToolSaving, setMediaToolSaving] = useState<string | null>(null);
  const [mediaToolsRevision, setMediaToolsRevision] = useState(0);
  const requestRevision = useRef(0);
  const viewTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const errorMessage = agentIssueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const categoriesErrorMessage = agentIssueMessage(categoriesError, messages);
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const activeCategories = useMemo(() => categories.filter((category) => category.active).sort((a, b) => a.sortOrder - b.sortOrder), [categories]);
  const categoryName = useCallback((code: string): string => code ? activeCategories.find((category) => category.code === code)?.name ?? code : messages.uncategorized, [activeCategories, messages.uncategorized]);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setCategoriesLoading(true);
    setCategoriesError(null);
    void service.listCategories(controller.signal).then((next) => {
      if (current) setCategories(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setCategoriesError({ reason });
    }).finally(() => {
      if (current) setCategoriesLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [categoryRevision, service]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query: EnterpriseAgentListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(categoryCode ? { categoryCode } : {}),
    };
    void service.list(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
    };
  }, [categoryCode, debouncedKeyword, page, pageSize, revision, service]);

  useEffect(() => {
    if (view !== 'mediaTools') return;
    const controller = new AbortController();
    let current = true;
    setMediaToolsLoading(true);
    setMediaToolsError(null);
    setMediaToolsNotice(null);
    void service.listMediaTools(controller.signal).then((next) => {
      if (!current || controller.signal.aborted) return;
      setMediaTools(next);
      setMediaToolDrafts({});
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setMediaToolsError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setMediaToolsLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [mediaToolsRevision, service, view]);

  const runStatus = async (agent: EnterpriseAgent, status: 'active' | 'disabled'): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await service.setStatus(agent.agentId, status, agent.version);
      setNotice(status === 'active' ? 'enabledSuccess' : 'disabledSuccess');
      refresh();
    } catch (reason) {
      setError({ reason });
    } finally {
      setActionBusy(false);
    }
  };

  const runArchiveAction = async (): Promise<void> => {
    if (pendingAction === null || actionBusy) return;
    const { agent, action } = pendingAction;
    setActionBusy(true);
    setError(null);
    try {
      if (action === 'archive') await service.archive(agent.agentId, agent.version);
      else await service.restore(agent.agentId, agent.version);
      setNotice(action === 'archive' ? 'archivedSuccess' : 'restoredSuccess');
      setPendingAction(null);
      refresh();
    } catch (reason) {
      setError({ reason });
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const agents = result?.items ?? [];
  const metrics = [
    { label: messages.total, value: result?.total ?? 0, hint: messages.currentPageHint },
    { label: messages.activeOnPage, value: agents.filter((agent) => agent.status === 'active').length, hint: messages.currentPageHint },
    { label: messages.localOnPage, value: agents.filter((agent) => agent.kind === 'local-execution').length, hint: messages.currentPageHint },
    { label: messages.archivedOnPage, value: agents.filter((agent) => agent.status === 'archived').length, hint: messages.currentPageHint },
  ];
  const mediaToolRows = mediaTools ?? [];
  const mediaToolsErrorMessage = agentIssueMessage(mediaToolsError, messages);
  const mediaToolsNoticeMessage = mediaToolsNotice === null ? '' : messages[mediaToolsNotice];
  const mediaToolsLoadFailed = mediaTools === null && !mediaToolsLoading && mediaToolsError !== null;
  const mediaToolsActionError = mediaTools !== null && mediaToolsError !== null;

  const changeView = (next: AgentsView, index: number): void => {
    setView(next);
    viewTabRefs.current[index]?.focus();
  };

  const handleViewKey = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number): void => {
    const target = event.key === 'ArrowRight'
      ? (index + 1) % AGENTS_VIEWS.length
      : event.key === 'ArrowLeft'
        ? (index - 1 + AGENTS_VIEWS.length) % AGENTS_VIEWS.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? AGENTS_VIEWS.length - 1
            : null;
    if (target === null) return;
    const next = AGENTS_VIEWS[target];
    if (next === undefined) return;
    event.preventDefault();
    changeView(next, target);
  };

  const mediaToolDraft = (tool: EnterpriseAdminMediaTool): boolean => mediaToolDrafts[tool.toolId] ?? tool.enabled;
  const mediaToolChanged = (tool: EnterpriseAdminMediaTool): boolean => mediaToolDraft(tool) !== tool.enabled;

  const saveMediaTool = async (tool: EnterpriseAdminMediaTool): Promise<void> => {
    if (!mediaToolChanged(tool) || mediaToolSaving !== null) return;
    setMediaToolSaving(tool.toolId);
    setMediaToolsError(null);
    setMediaToolsNotice(null);
    try {
      const saved = await service.updateMediaTool(tool.toolId, { enabled: mediaToolDraft(tool) });
      setMediaTools((current) => current === null ? null : current.map((entry) => entry.toolId === saved.toolId ? saved : entry));
      setMediaToolDrafts((current) => Object.fromEntries(Object.entries(current).filter(([toolId]) => toolId !== saved.toolId)));
      setMediaToolsNotice('mediaToolsSaved');
    } catch (reason) {
      setMediaToolsError({ reason });
    } finally {
      setMediaToolSaving(null);
    }
  };

  return (
    <div className="ea-page-stack ea-agents-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.title}</h2><p>{messages.description}</p></div>
        <div className="ea-page-actions"><button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.create}</button></div>
      </section>
      {errorMessage ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{errorMessage}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {noticeMessage ? <div className="ea-message is-success" role="status">{noticeMessage}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.views}>
        {AGENTS_VIEWS.map((id, index) => <button ref={(node) => { viewTabRefs.current[index] = node; }} key={id} id={`ea-agents-tab-${id}`} className={`ea-tab${view === id ? ' is-active' : ''}`} type="button" role="tab" tabIndex={view === id ? 0 : -1} aria-selected={view === id} aria-controls={`ea-agents-panel-${id}`} onClick={() => changeView(id, index)} onKeyDown={(event) => handleViewKey(event, index)}>{id === 'agents' ? messages.agentsTab : messages.mediaToolsTab}</button>)}
      </div>
      <div id="ea-agents-panel-agents" className="ea-agents-view" role="tabpanel" aria-labelledby="ea-agents-tab-agents" hidden={view !== 'agents'}>
        <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
          {metrics.map((metric) => <article className="ea-metric-card" key={metric.label}><span>{metric.label}</span><strong>{formatNumber(metric.value)}</strong><small>{metric.hint}</small></article>)}
        </section>
        <section className="ea-panel ea-table-panel ea-agents-table-panel">
          <div className="ea-table-toolbar ea-agents-toolbar">
            <label className="ea-search-field"><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.search} aria-label={messages.search} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}</label>
            <label className="ea-select-field"><span>{messages.category}</span><select value={categoryCode} onChange={(event) => { setCategoryCode(event.target.value); setPage(1); }}><option value="">{messages.allCategories}</option>{activeCategories.map((category) => <option key={category.id} value={category.code}>{category.parentId === null ? category.name : `— ${category.name}`}</option>)}</select></label>
            <span className="ea-toolbar-spacer" />
            {categoriesErrorMessage ? <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>{messages.retry}</button> : null}
            <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-agents-table">
              <thead><tr><th>{messages.name}</th><th>{messages.kind}</th><th>{messages.category}</th><th>{messages.status}</th><th>{messages.updatedAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={6}><TableState title={messages.loading} loading /></td></tr> : errorMessage ? <tr><td colSpan={6}><TableState title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr> : agents.length > 0 ? agents.map((agent) => (
                  <tr key={agent.agentId}>
                    <td><button className="ea-agents-name-button" type="button" onClick={() => onOpenEditor(agent.agentId)}><strong>{agent.name}</strong><small>{agent.agentId}</small></button></td>
                    <td>{kindLabel(agent.kind, messages)}</td>
                    <td>{categoryName(agent.config.categoryCode)}</td>
                    <td><span className={`ea-status-badge is-${agent.status === 'active' ? 'active' : 'inactive'}`}><i />{statusLabel(agent.status, messages)}</span><small className="ea-agents-version">{messages.version} {agent.version}</small></td>
                    <td><time dateTime={agent.updatedAt}>{formatDate(agent.updatedAt, messages.locale)}</time></td>
                    <td className="ea-action-cell"><div className="ea-agents-row-actions">
                      <button type="button" onClick={() => onOpenEditor(agent.agentId)}>{messages.open}</button>
                      {agent.status === 'archived' ? <button type="button" disabled={actionBusy} onClick={() => setPendingAction({ agent, action: 'restore' })}>{messages.restore}</button> : agent.status !== 'deleted' ? <>
                        {agent.status === 'active' ? <button type="button" disabled={actionBusy} onClick={() => void runStatus(agent, 'disabled')}>{messages.disable}</button> : <button type="button" disabled={actionBusy} onClick={() => void runStatus(agent, 'active')}>{messages.enable}</button>}
                        <button type="button" className="is-danger" disabled={actionBusy} onClick={() => setPendingAction({ agent, action: 'archive' })}>{messages.archive}</button>
                      </> : null}
                    </div></td>
                  </tr>
                )) : <tr><td colSpan={6}><TableState title={debouncedKeyword || categoryCode ? messages.noResults : messages.empty} {...(debouncedKeyword || categoryCode ? {} : { description: messages.emptyHint })} action={<button className="ea-button" type="button" onClick={() => { setKeyword(''); setCategoryCode(''); setPage(1); }}>{messages.resetFilters}</button>} /></td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={result?.page ?? page} pageSize={result?.pageSize ?? pageSize} total={result?.total ?? 0} totalPages={totalPages} loading={loading} messages={messages} locale={locale} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
        </section>
      </div>
      <section id="ea-agents-panel-mediaTools" className="ea-panel ea-table-panel ea-agents-media-tools-panel" role="tabpanel" aria-labelledby="ea-agents-tab-mediaTools" hidden={view !== 'mediaTools'}>
        <div className="ea-table-toolbar ea-agents-toolbar">
          <div className="ea-agents-media-tools-heading"><strong>{messages.mediaToolsTitle}</strong><p>{messages.mediaToolsDescription}</p></div>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={mediaToolsLoading} onClick={() => setMediaToolsRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
        {mediaToolsNoticeMessage ? <div className="ea-message is-success" role="status">{mediaToolsNoticeMessage}<button className="ea-text-button" type="button" onClick={() => setMediaToolsNotice(null)}>{messages.close}</button></div> : null}
        {mediaToolsActionError ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{mediaToolsErrorMessage}</p><button className="ea-text-button" type="button" onClick={() => setMediaToolsError(null)}>{messages.close}</button></div> : null}
        <div className="ea-table-scroll">
          <table className="ea-table ea-agents-media-tools-table">
            <thead><tr><th>{messages.mediaToolName}</th><th>{messages.mediaToolId}</th><th>{messages.mediaToolCategory}</th><th>{messages.mediaToolEnabled}</th><th>{messages.mediaToolConfigured}</th><th>{messages.mediaToolSideEffect}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
            <tbody>
              {mediaToolsLoading && mediaTools === null
                ? <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
                : mediaToolsLoadFailed
                  ? <tr><td colSpan={7}><TableState title={messages.mediaToolsLoadFailed} description={mediaToolsErrorMessage} action={<button className="ea-button" type="button" onClick={() => setMediaToolsRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
                  : mediaToolRows.length > 0
                    ? mediaToolRows.map((tool) => (
                      <tr key={tool.toolId}>
                        <td><strong className="ea-agents-media-tool-name">{tool.displayName}</strong><small className="ea-agents-version">{tool.name}</small></td>
                        <td><code className="ea-agents-media-tool-id">{tool.toolId}</code>{tool.version === null ? null : <small className="ea-agents-version">{messages.version} {tool.version}</small>}</td>
                        <td>{tool.category}</td>
                        <td><label className="ea-agents-media-tool-toggle"><input type="checkbox" checked={mediaToolDraft(tool)} disabled={mediaToolSaving !== null} aria-label={formatMessage(messages.mediaToolEnable, { name: tool.displayName })} onChange={(event) => { const checked = event.target.checked; setMediaToolDrafts((current) => ({ ...current, [tool.toolId]: checked })); }} /><span>{mediaToolDraft(tool) ? messages.active : messages.disabled}</span></label></td>
                        <td>{tool.configured ? messages.mediaToolConfiguredYes : messages.mediaToolConfiguredNo}</td>
                        <td>{tool.sideEffectLevel ?? messages.mediaToolNotAvailable}</td>
                        <td className="ea-action-cell"><button className="ea-button" type="button" disabled={!mediaToolChanged(tool) || mediaToolSaving !== null} onClick={() => void saveMediaTool(tool)}>{mediaToolSaving === tool.toolId ? messages.mediaToolSaving : messages.mediaToolSave}</button></td>
                      </tr>
                    ))
                    : <tr><td colSpan={7}><TableState title={messages.mediaToolsEmpty} description={messages.mediaToolsEmptyHint} /></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {createOpen ? <CreateAgentDialog service={service} {...(uploadPort === undefined ? {} : { uploadPort })} categories={activeCategories} loading={categoriesLoading} error={categoriesErrorMessage} messages={messages} onClose={() => { setCreateOpen(false); refresh(); }} onCreated={(agent) => { setCreateOpen(false); onOpenEditor(agent.agentId); }} /> : null}
      {pendingAction ? <ArchiveDialog agent={pendingAction.agent} action={pendingAction.action} busy={actionBusy} messages={messages} onClose={() => { if (!actionBusy) setPendingAction(null); }} onConfirm={() => void runArchiveAction()} /> : null}
    </div>
  );
}

export function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function TableState({ title, description, loading = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly action?: React.ReactNode }) {
  return <div className="ea-table-state">{loading ? <span className="ea-loading-dot" /> : null}<strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
}

function Pagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage, onPageSize }: { readonly page: number; readonly pageSize: number; readonly total: number; readonly totalPages: number; readonly loading: boolean; readonly messages: AgentsMessages; readonly locale: AgentsLocale; readonly onPage: (page: number) => void; readonly onPageSize: (size: number) => void }) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  return <div className="ea-pagination"><span>{formatMessage(messages.records, { total: formatNumber(total) })}</span><div className="ea-pagination-controls">
    <label className="ea-page-size-field"><select value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
    <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
    <div className="ea-pagination-pages">{pages.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => onPage(value)}>{formatNumber(value)}</button></span>)}</div>
    <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
    <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
  </div></div>;
}

function CreateAgentDialog({ service, uploadPort, categories, loading, error, messages, onClose, onCreated }: { readonly service: EnterpriseAdminAgentsService; readonly uploadPort?: DriveUploadPort; readonly categories: readonly EnterpriseAgentCategory[]; readonly loading: boolean; readonly error: string; readonly messages: AgentsMessages; readonly onClose: () => void; readonly onCreated: (agent: EnterpriseAgent) => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<EnterpriseAgentKind>('conversation');
  const [parentId, setParentId] = useState('');
  const [childCode, setChildCode] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [uploadedAvatarUri, setUploadedAvatarUri] = useState('');
  const [createdAgent, setCreatedAgent] = useState<EnterpriseAgent | null>(null);
  const [busy, setBusy] = useState<'create' | 'avatar' | null>(null);
  const [formError, setFormError] = useState<AgentsMessageIssue | null>(null);
  const parents = categories.filter((category) => category.parentId === null);
  const children = categories.filter((category) => category.parentId === parentId);
  const parent = parents.find((category) => category.id === parentId);
  useDialogFocus(true, () => { if (busy === null) onClose(); }, dialogRef, nameRef);
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const selectAvatar = (file: File | undefined): void => {
    if (file === undefined) return;
    if (!file.type.startsWith('image/')) {
      setFormError({ key: 'avatarInvalid' });
      return;
    }
    setFormError(null);
    setUploadedAvatarUri('');
    setAvatarFile(file);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const persistAvatar = async (agent: EnterpriseAgent, file: File): Promise<EnterpriseAgent> => {
    if (uploadPort === undefined) throw new Error('Avatar upload is unavailable');
    let avatar = uploadedAvatarUri;
    if (avatar.length === 0) {
      const uploaded = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: 'agent-avatar',
        appResourceId: agent.agentId,
        scene: 'agent-avatar',
        source: 'enterprise-admin',
      });
      if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) throw new Error('Incomplete Drive upload resource');
      avatar = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      setUploadedAvatarUri(avatar);
    }
    return service.update(agent.agentId, {
      config: { ...agent.config, avatar },
      expectedVersion: agent.version,
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy !== null) return;
    let created = createdAgent;
    if (created === null && name.trim().length === 0) {
      setFormError({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    if (created === null && avatarFile !== null && uploadPort === undefined) {
      setFormError({ key: 'avatarUnavailable' });
      return;
    }
    setBusy(created === null ? 'create' : 'avatar');
    setFormError(null);
    try {
      if (created === null) {
        created = await service.create({
          name: name.trim(),
          description: description.trim(),
          kind,
          categoryCode: childCode || parent?.code || '',
        });
        setCreatedAgent(created);
      }
      if (avatarFile !== null) {
        setBusy('avatar');
        const saved = await persistAvatar(created, avatarFile);
        setCreatedAgent(saved);
        onCreated(saved);
      } else {
        onCreated(created);
      }
    } catch (reason) {
      setFormError(created === null ? { reason } : { key: 'avatarFailed' });
    } finally {
      setBusy(null);
    }
  };

  return <div className="ea-overlay ea-agents-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && busy === null) onClose(); }}>
    <section ref={dialogRef} className="ea-confirm-dialog ea-agents-create-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <header className="ea-agents-dialog-header"><div><h2 id={titleId}>{messages.createTitle}</h2><p>{messages.createDescription}</p></div><button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy !== null} onClick={onClose}>×</button></header>
      <form onSubmit={(event) => void submit(event)}>
        <div className="ea-agents-dialog-body">
          {formError ? <div className="ea-message is-error" role="alert">{agentIssueMessage(formError, messages)}</div> : null}
          <div className="ea-agents-avatar-field"><Avatar preview={avatarPreview} name={name} label={messages.avatar} /><div><button className="ea-button" type="button" disabled={busy !== null || uploadPort === undefined} onClick={() => fileRef.current?.click()}>{busy === 'avatar' ? messages.avatarUploading : messages.uploadAvatar}</button><input ref={fileRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { selectAvatar(event.target.files?.[0]); event.target.value = ''; }} />{avatarPreview ? <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { URL.revokeObjectURL(avatarPreview); setAvatarPreview(''); setAvatarName(''); setAvatarFile(null); setUploadedAvatarUri(''); }}>{messages.removeAvatar}</button> : null}<small>{messages.avatarCreateHint}</small>{uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}{avatarName ? <small>{avatarName}</small> : null}</div></div>
          <label className="ea-form-field"><span>{messages.name} <em>*</em></span><input ref={nameRef} value={name} maxLength={120} required disabled={createdAgent !== null} placeholder={messages.namePlaceholder} onChange={(event) => setName(event.target.value)} /></label>
          <fieldset className="ea-agents-kind-fieldset" disabled={busy !== null || createdAgent !== null}><legend>{messages.kind}</legend><div className="ea-agents-kind-grid">
            <label className={`ea-agents-kind-card${kind === 'conversation' ? ' is-selected' : ''}`}><input type="radio" name="agent-kind" value="conversation" checked={kind === 'conversation'} onChange={() => setKind('conversation')} /><strong>{messages.conversation}</strong><small>{messages.promptHint}</small></label>
            <label className={`ea-agents-kind-card${kind === 'local-execution' ? ' is-selected' : ''}`}><input type="radio" name="agent-kind" value="local-execution" checked={kind === 'local-execution'} onChange={() => setKind('local-execution')} /><strong>{messages.localExecution}</strong><small>{messages.packageHint}</small></label>
          </div></fieldset>
          <div className="ea-agents-form-grid">
            <label className="ea-form-field"><span>{messages.parentCategory}</span><select value={parentId} disabled={createdAgent !== null || loading || parents.length === 0} onChange={(event) => { setParentId(event.target.value); setChildCode(''); }}><option value="">{loading ? messages.loading : parents.length === 0 ? messages.uncategorized : messages.selectParent}</option>{parents.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="ea-form-field"><span>{messages.childCategory}</span><select value={childCode} disabled={createdAgent !== null || parentId.length === 0} onChange={(event) => setChildCode(event.target.value)}><option value="">{messages.selectChild}</option>{children.map((category) => <option key={category.id} value={category.code}>{category.name}</option>)}</select></label>
          </div>
          {categories.length === 0 && !loading && !error ? <small className="ea-agents-field-hint">{messages.noCategories}</small> : null}
          {error ? <small className="ea-agents-field-error">{error}</small> : null}
          <label className="ea-form-field"><span>{messages.agentDescription}</span><textarea value={description} maxLength={2000} rows={3} disabled={createdAgent !== null} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} /></label>
        </div>
        <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy !== null} onClick={onClose}>{messages.cancel}</button>{createdAgent !== null ? <button className="ea-button" type="button" disabled={busy !== null} onClick={() => onCreated(createdAgent)}>{messages.next}</button> : null}<button className="ea-button is-primary" type="submit" disabled={busy !== null || (createdAgent === null && name.trim().length === 0)}>{busy === 'avatar' ? messages.avatarUploading : busy === 'create' ? messages.creating : createdAgent !== null ? messages.retry : messages.next}</button></footer>
      </form>
    </section>
  </div>;
}

function ArchiveDialog({ agent, action, busy, messages, onClose, onConfirm }: { readonly agent: EnterpriseAgent; readonly action: ArchiveAction; readonly busy: boolean; readonly messages: AgentsMessages; readonly onClose: () => void; readonly onConfirm: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}><h2 id={titleId}>{action === 'archive' ? messages.archiveTitle : messages.restoreTitle}</h2><p><strong>{agent.name}</strong></p><p>{action === 'archive' ? messages.archiveHint : messages.restoreHint}</p><div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className={`ea-button${action === 'archive' ? ' is-danger' : ' is-primary'}`} type="button" disabled={busy} onClick={onConfirm}>{busy ? action === 'archive' ? messages.archiving : messages.restoring : action === 'archive' ? messages.archive : messages.restore}</button></div></section></div>;
}

function Avatar({ preview, name, label }: { readonly preview: string; readonly name: string; readonly label: string }) {
  return <div className="ea-agents-avatar" role="img" aria-label={label}>{preview ? <img src={preview} alt="" /> : <span>{name.trim().slice(0, 1).toUpperCase() || '+'}</span>}</div>;
}
