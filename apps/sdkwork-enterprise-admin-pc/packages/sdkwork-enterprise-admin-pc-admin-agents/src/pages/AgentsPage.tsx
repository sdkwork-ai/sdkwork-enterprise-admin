import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import {
  mergeRoleVisibilityOptions,
  normalizeRoleVisibilityCodes,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type DriveUploadPort,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  type RoleVisibilityOption,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID,
  ENTERPRISE_LOCAL_AGENT_ENGINES,
  EnterpriseAdminAgentsServiceError,
  type EnterpriseAdminAgentsService,
  type EnterpriseAdminMediaTool,
  type EnterpriseAgent,
  type EnterpriseAgentCategory,
  type EnterpriseAgentCategoryLifecycleStatus,
  type EnterpriseAgentCategoryMoveDirection,
  type EnterpriseAgentCategoryUpsertCommand,
  type EnterpriseAgentKind,
  type EnterpriseAgentListQuery,
  type EnterpriseAgentLocalPackage,
  type EnterpriseAgentPage,
  type EnterpriseAgentStatus,
} from '../services/enterpriseAdminAgentsService.ts';
import { AgentPackageUpload } from './AgentPackageUpload.tsx';
import { messagesFor, type AgentsLocale, type AgentsMessages } from '../i18n/manifest.ts';
import '../styles.css';

export { messagesFor } from '../i18n/manifest.ts';
export type { AgentsLocale } from '../i18n/manifest.ts';

export interface AgentsPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsService;
  readonly uploadPort?: DriveUploadPort;
  /** IAM role directory for the visibility pickers; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onOpenEditor: (agentId: string) => void;
}

type ArchiveAction = 'archive' | 'restore';
type AgentsNotice = 'enabledSuccess' | 'disabledSuccess' | 'archivedSuccess' | 'restoredSuccess' | 'createdDraftSuccess' | 'visibilitySavedSuccess' | 'rolesSavedSuccess' | 'categoryCreatedSuccess' | 'categoryUpdatedSuccess' | 'categoryDeletedSuccess' | 'categoryMovedSuccess';
export type AgentsMessageIssue = { readonly key: keyof AgentsMessages } | { readonly reason: unknown };
export type AgentsView = 'agents' | 'mediaTools' | 'categories';
const AGENTS_VIEWS: readonly AgentsView[] = ['agents', 'mediaTools', 'categories'];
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

export function AgentsPage({ locale, service, uploadPort, roleOptionsPort, onOpenEditor }: AgentsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<EnterpriseAgentStatus | ''>('');
  const [bulkPending, setBulkPending] = useState<'active' | 'disabled' | null>(null);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [rolesAgent, setRolesAgent] = useState<EnterpriseAgent | null>(null);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [visibilityError, setVisibilityError] = useState<AgentsMessageIssue | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<EnterpriseAgentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [operationError, setOperationError] = useState<AgentsMessageIssue | null>(null);
  const [notice, setNotice] = useState<AgentsNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState<readonly EnterpriseAgentCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<AgentsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [categoryDialog, setCategoryDialog] = useState<{ readonly kind: 'create' } | { readonly kind: 'edit'; readonly category: EnterpriseAgentCategory } | null>(null);
  const [pendingCategoryDelete, setPendingCategoryDelete] = useState<EnterpriseAgentCategory | null>(null);
  const [pendingCategoryBulk, setPendingCategoryBulk] = useState<'active' | 'disabled' | null>(null);
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryFormError, setCategoryFormError] = useState<AgentsMessageIssue | null>(null);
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
  const operationErrorMessage = agentIssueMessage(operationError, messages);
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
      ...(statusFilter ? { status: statusFilter } : {}),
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
  }, [categoryCode, debouncedKeyword, page, pageSize, revision, service, statusFilter]);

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
    setOperationError(null);
    setNotice(null);
    try {
      await service.setStatus(agent.agentId, status, agent.version);
      setNotice(status === 'active' ? 'enabledSuccess' : 'disabledSuccess');
      refresh();
    } catch (reason) {
      setOperationError({ reason });
    } finally {
      setActionBusy(false);
    }
  };

  const runArchiveAction = async (): Promise<void> => {
    if (pendingAction === null || actionBusy) return;
    const { agent, action } = pendingAction;
    setActionBusy(true);
    setOperationError(null);
    try {
      if (action === 'archive') await service.archive(agent.agentId, agent.version);
      else await service.restore(agent.agentId, agent.version);
      setNotice(action === 'archive' ? 'archivedSuccess' : 'restoredSuccess');
      setPendingAction(null);
      refresh();
    } catch (reason) {
      setOperationError({ reason });
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const runBulkStatus = async (): Promise<void> => {
    if (bulkPending === null || bulkBusy) return;
    const targetStatus = bulkPending;
    setBulkBusy(true);
    setOperationError(null);
    setNotice(null);
    setBulkNotice('');
    try {
      const outcome = await service.bulkSetStatus({
        targetStatus,
        ...(categoryCode ? { categoryCode } : {}),
      });
      setBulkNotice(formatMessage(targetStatus === 'active' ? messages.bulkDoneEnable : messages.bulkDoneDisable, {
        succeeded: formatNumber(outcome.succeeded),
        failed: formatNumber(outcome.failed),
      }));
      setBulkPending(null);
      refresh();
    } catch (reason) {
      setOperationError({ reason });
      setBulkPending(null);
    } finally {
      setBulkBusy(false);
    }
  };

  const runCategoryMutation = async (action: () => Promise<void>, success: AgentsNotice, after?: () => void): Promise<void> => {
    if (categoryBusy) return;
    setCategoryBusy(true);
    setCategoryFormError(null);
    setNotice(null);
    setBulkNotice('');
    try {
      await action();
      setCategoryDialog(null);
      setPendingCategoryDelete(null);
      setPendingCategoryBulk(null);
      setNotice(success);
      after?.();
      setCategoryRevision((value) => value + 1);
      refresh();
    } catch (reason) {
      setCategoryFormError({ reason });
    } finally {
      setCategoryBusy(false);
    }
  };

  const categoryUpsertFromRow = (category: EnterpriseAgentCategory, overrides: Partial<EnterpriseAgentCategoryUpsertCommand> = {}): EnterpriseAgentCategoryUpsertCommand => ({
    name: category.name,
    description: category.description,
    parentId: category.parentId,
    sortOrder: category.sortOrder,
    iconRef: category.iconRef,
    tags: category.tags,
    attributes: category.attributes,
    status: category.status === 'deleted' ? 'active' : category.status,
    expectedVersion: category.version,
    ...overrides,
  });

  const submitCategoryForm = (values: CategoryFormValues): void => {
    if (categoryDialog === null) return;
    const sortOrder = values.sortOrder.trim().length > 0 ? Number(values.sortOrder.trim()) : 0;
    const attributes = parseCategoryAttributes(values.attributes);
    if (categoryDialog.kind === 'create') {
      const command: EnterpriseAgentCategoryUpsertCommand = {
        name: values.name.trim(),
        description: values.description.trim(),
        parentId: values.parentId.length > 0 ? values.parentId : null,
        sortOrder,
        ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : {}),
        tags: parseCategoryTags(values.tags),
        ...(attributes !== undefined ? { attributes } : {}),
        status: values.status,
      };
      const code = values.code.trim();
      void runCategoryMutation(() => service.createCategory(code, command).then(() => undefined), 'categoryCreatedSuccess');
      return;
    }
    const target = categoryDialog.category;
    const command = categoryUpsertFromRow(target, {
      name: values.name.trim(),
      description: values.description.trim(),
      parentId: values.parentId.length > 0 ? values.parentId : null,
      sortOrder,
      iconRef: values.iconRef.trim().length > 0 ? values.iconRef.trim() : null,
      tags: parseCategoryTags(values.tags),
      ...(attributes !== undefined ? { attributes } : {}),
      status: values.status,
    });
    void runCategoryMutation(() => service.updateCategory(target.code, command).then(() => undefined), 'categoryUpdatedSuccess');
  };

  const runCategoryToggleStatus = (category: EnterpriseAgentCategory): void => {
    const command = categoryUpsertFromRow(category, {
      status: category.status === 'active' ? 'disabled' : 'active',
    });
    void runCategoryMutation(() => service.updateCategory(category.code, command).then(() => undefined), 'categoryUpdatedSuccess');
  };

  const runCategoryMove = (category: EnterpriseAgentCategory, direction: EnterpriseAgentCategoryMoveDirection): void => {
    void runCategoryMutation(() => service.moveCategory(category.code, direction), 'categoryMovedSuccess');
  };

  const runCategoryBulkConfirm = (): void => {
    if (pendingCategoryBulk === null) return;
    const targetStatus = pendingCategoryBulk;
    void runCategoryMutation(async () => {
      const outcome = await service.setCategoriesStatus(targetStatus);
      setBulkNotice(formatMessage(messages.categoryBulkResult, {
        count: formatNumber(outcome.updatedCount),
        source: outcome.sourceStatus,
        target: outcome.targetStatus,
      }));
    }, 'categoryUpdatedSuccess');
  };

  const viewAgentsInCategory = (code: string): void => {
    setCategoryCode(code);
    setPage(1);
    setView('agents');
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
    <div className="ea-page-stack ea-agents-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {operationErrorMessage ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{operationErrorMessage}</p><button className="ea-text-button" type="button" onClick={() => setOperationError(null)}>{messages.close}</button></div> : null}
      {noticeMessage ? <div className="ea-message is-success" role="status">{noticeMessage}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}
      {bulkNotice ? <div className="ea-message is-success" role="status">{bulkNotice}<button className="ea-text-button" type="button" onClick={() => setBulkNotice('')}>{messages.close}</button></div> : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.views}>
        {AGENTS_VIEWS.map((id, index) => <button ref={(node) => { viewTabRefs.current[index] = node; }} key={id} id={`ea-agents-tab-${id}`} className={`ea-tab${view === id ? ' is-active' : ''}`} type="button" role="tab" tabIndex={view === id ? 0 : -1} aria-selected={view === id} aria-controls={`ea-agents-panel-${id}`} onClick={() => changeView(id, index)} onKeyDown={(event) => handleViewKey(event, index)}>{id === 'agents' ? messages.agentsTab : id === 'mediaTools' ? messages.mediaToolsTab : messages.categoriesTab}</button>)}
        <div className="ea-tabs-actions">
          <button className="ea-button" type="button" disabled={bulkBusy} onClick={() => { setVisibilityError(null); setVisibilityOpen(true); }}>{messages.visibilityPolicy}</button>
          <button className="ea-button" type="button" disabled={bulkBusy} onClick={() => setBulkPending('active')}>{messages.bulkEnableAll}</button>
          <button className="ea-button" type="button" disabled={bulkBusy} onClick={() => setBulkPending('disabled')}>{messages.bulkDisableAll}</button>
          {view === 'categories' ? (
            <button className="ea-button is-primary" type="button" onClick={() => { setCategoryFormError(null); setCategoryDialog({ kind: 'create' }); }}>+ {messages.createCategory}</button>
          ) : (
            <button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.create}</button>
          )}
        </div>
      </div>
      <div id="ea-agents-panel-agents" className="ea-agents-view" role="tabpanel" aria-labelledby="ea-agents-tab-agents" hidden={view !== 'agents'}>
        <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
          {metrics.map((metric) => <article className="ea-metric-card" key={metric.label}><span>{metric.label}</span><strong>{formatNumber(metric.value)}</strong><small>{metric.hint}</small></article>)}
        </section>
        <section className="ea-panel ea-table-panel ea-agents-table-panel">
          <div className="ea-table-toolbar ea-agents-toolbar">
            <label className="ea-search-field"><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.search} aria-label={messages.search} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}</label>
            <label className="ea-select-field"><span>{messages.category}</span><select value={categoryCode} onChange={(event) => { setCategoryCode(event.target.value); setPage(1); }}><option value="">{messages.allCategories}</option>{activeCategories.map((category) => <option key={category.id} value={category.code}>{category.parentId === null ? category.name : `— ${category.name}`}</option>)}</select></label>
            <label className="ea-select-field"><span>{messages.status}</span><select value={statusFilter} onChange={(event) => { const value = event.target.value; setStatusFilter(value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted' ? value : ''); setPage(1); }}><option value="">{messages.allStatuses}</option>{(['draft', 'active', 'disabled', 'archived'] as const).map((status) => <option key={status} value={status}>{statusLabel(status, messages)}</option>)}</select></label>
            <span className="ea-toolbar-spacer" />
            {categoriesErrorMessage ? <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>{messages.retry}</button> : null}
            <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-agents-table">
              <thead><tr><th>{messages.name}</th><th>{messages.code}</th><th>{messages.kind}</th><th>{messages.category}</th><th>{messages.visibility}</th><th>{messages.status}</th><th>{messages.updatedAt}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={8}><TableState title={messages.loading} loading /></td></tr> : errorMessage ? <tr><td colSpan={8}><TableState alert title={messages.loadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr> : agents.length > 0 ? agents.map((agent) => (
                  <tr key={agent.agentId}>
                    <td><div className="ea-agents-name-cell"><AgentThumbnail agent={agent} {...(uploadPort === undefined ? {} : { uploadPort })} /><button className="ea-agents-name-button" type="button" onClick={() => onOpenEditor(agent.agentId)}><strong>{agent.name}</strong><small>{agent.agentId}{agent.config.screenshots.length > 0 ? ` · ${formatMessage(messages.screenshotsCount, { count: agent.config.screenshots.length })}` : ''}</small></button></div></td>
                    <td><code className="ea-agents-code">{agent.code}</code></td>
                    <td>{kindLabel(agent.kind, messages)}</td>
                    <td>{categoryName(agent.config.categoryCode)}</td>
                    <td>{messages[agent.visibility]}<br /><small>{agent.config.allowedRoleCodes.length === 0 ? messages.visibleToAllRoles : formatMessage(messages.roleVisibilityRestrictedCount, { count: agent.config.allowedRoleCodes.length })}</small></td>
                    <td><span className={`ea-status-badge is-${agent.status === 'active' ? 'active' : 'inactive'}`}><i />{statusLabel(agent.status, messages)}</span><small className="ea-agents-version">{messages.version} {agent.version}</small></td>
                    <td><time dateTime={agent.updatedAt}>{formatDate(agent.updatedAt, messages.locale)}</time></td>
                    <td className="ea-action-cell"><div className="ea-agents-row-actions">
                      <button type="button" onClick={() => onOpenEditor(agent.agentId)}>{messages.open}</button>
                      {agent.status === 'archived' ? <button type="button" disabled={actionBusy} onClick={() => setPendingAction({ agent, action: 'restore' })}>{messages.restore}</button> : agent.status !== 'deleted' ? <>
                        {agent.status === 'active' ? <button type="button" disabled={actionBusy} onClick={() => void runStatus(agent, 'disabled')}>{messages.disable}</button> : <button type="button" disabled={actionBusy} onClick={() => void runStatus(agent, 'active')}>{messages.enable}</button>}
                        <button type="button" disabled={actionBusy} onClick={() => setRolesAgent(agent)}>{messages.setVisibleRoles}</button>
                        <button type="button" className="is-danger" disabled={actionBusy} onClick={() => setPendingAction({ agent, action: 'archive' })}>{messages.archive}</button>
                      </> : null}
                    </div></td>
                  </tr>
                )) : <tr><td colSpan={8}><TableState title={debouncedKeyword || categoryCode || statusFilter ? messages.noResults : messages.empty} {...(debouncedKeyword || categoryCode || statusFilter ? {} : { description: messages.emptyHint })} action={<button className="ea-button" type="button" onClick={() => { setKeyword(''); setCategoryCode(''); setStatusFilter(''); setPage(1); }}>{messages.resetFilters}</button>} /></td></tr>}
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
                  ? <tr><td colSpan={7}><TableState alert title={messages.mediaToolsLoadFailed} description={mediaToolsErrorMessage} action={<button className="ea-button" type="button" onClick={() => setMediaToolsRevision((value) => value + 1)}>{messages.retry}</button>} /></td></tr>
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
      <section id="ea-agents-panel-categories" className="ea-panel ea-table-panel ea-agents-categories-panel" role="tabpanel" aria-labelledby="ea-agents-tab-categories" hidden={view !== 'categories'}>
        <CategoriesPanel
          categories={categories}
          loading={categoriesLoading}
          error={categoriesError}
          busy={categoryBusy}
          messages={messages}
          locale={locale}
          onRetry={() => setCategoryRevision((value) => value + 1)}
          onCreate={() => { setCategoryFormError(null); setCategoryDialog({ kind: 'create' }); }}
          onEdit={(category) => { setCategoryFormError(null); setCategoryDialog({ kind: 'edit', category }); }}
          onDelete={(category) => { setCategoryFormError(null); setPendingCategoryDelete(category); }}
          onMove={runCategoryMove}
          onToggleStatus={runCategoryToggleStatus}
          onViewAgents={viewAgentsInCategory}
          onBulkEnable={() => { setCategoryFormError(null); setPendingCategoryBulk('active'); }}
          onBulkDisable={() => { setCategoryFormError(null); setPendingCategoryBulk('disabled'); }}
        />
      </section>
      {createOpen ? <CreateAgentDialog service={service} {...(uploadPort === undefined ? {} : { uploadPort })} categories={activeCategories} loading={categoriesLoading} error={categoriesErrorMessage} messages={messages} onClose={() => { setCreateOpen(false); refresh(); }} onCreated={(agent) => { setCreateOpen(false); onOpenEditor(agent.agentId); }} onCompletedAsDraft={() => { setCreateOpen(false); setNotice('createdDraftSuccess'); refresh(); }} /> : null}
      {pendingAction ? <ArchiveDialog agent={pendingAction.agent} action={pendingAction.action} busy={actionBusy} messages={messages} onClose={() => { if (!actionBusy) setPendingAction(null); }} onConfirm={() => void runArchiveAction()} /> : null}
      {bulkPending !== null ? <BulkStatusDialog targetStatus={bulkPending} scopeLabel={categoryCode ? formatMessage(messages.bulkScopeCategory, { name: categoryName(categoryCode) }) : messages.bulkScopeAll} busy={bulkBusy} messages={messages} onClose={() => { if (!bulkBusy) setBulkPending(null); }} onConfirm={() => void runBulkStatus()} /> : null}
      {rolesAgent !== null ? <AgentRolesDialog agent={rolesAgent} service={service} messages={messages} {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })} onClose={() => setRolesAgent(null)} onSaved={() => { setRolesAgent(null); setNotice('rolesSavedSuccess'); refresh(); }} /> : null}
      {visibilityOpen ? <AgentVisibilityPolicyDialog service={service} messages={messages} busy={visibilityBusy} error={agentIssueMessage(visibilityError, messages)} onClose={() => { if (!visibilityBusy) setVisibilityOpen(false); }} onSubmit={(enabled) => {
        setVisibilityBusy(true);
        setVisibilityError(null);
        void service.updateVisibilityPolicy(enabled).then(() => {
          setVisibilityOpen(false);
          setNotice('visibilitySavedSuccess');
        }).catch((reason: unknown) => {
          setVisibilityError({ reason });
        }).finally(() => setVisibilityBusy(false));
      }} /> : null}
      {categoryDialog !== null ? <CategoryFormDialog category={categoryDialog.kind === 'edit' ? categoryDialog.category : null} categories={categories} busy={categoryBusy} error={agentIssueMessage(categoryFormError, messages)} messages={messages} onClose={() => { if (!categoryBusy) setCategoryDialog(null); }} onSubmit={submitCategoryForm} /> : null}
      {pendingCategoryDelete !== null ? <DeleteCategoryDialog category={pendingCategoryDelete} busy={categoryBusy} error={agentIssueMessage(categoryFormError, messages)} messages={messages} onClose={() => { if (!categoryBusy) setPendingCategoryDelete(null); }} onConfirm={() => void runCategoryMutation(() => service.deleteCategory(pendingCategoryDelete.code), 'categoryDeletedSuccess')} /> : null}
      {pendingCategoryBulk !== null ? <BulkCategoriesDialog targetStatus={pendingCategoryBulk} busy={categoryBusy} messages={messages} onClose={() => { if (!categoryBusy) setPendingCategoryBulk(null); }} onConfirm={runCategoryBulkConfirm} /> : null}
    </div>
  );
}

export function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function TableState({ title, description, loading = false, alert = false, action }: { readonly title: string; readonly description?: string; readonly loading?: boolean; readonly alert?: boolean; readonly action?: React.ReactNode }) {
  return <div className="ea-table-state" role={alert ? 'alert' : undefined}>{loading ? <span className="ea-loading-dot" /> : null}<strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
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

const ENGINE_DESCRIPTION_KEYS: Readonly<Record<string, keyof AgentsMessages>> = {
  openclaw: 'engineDescOpenclaw',
  workbuddy: 'engineDescWorkbuddy',
  codex: 'engineDescCodex',
  'claude-code': 'engineDescClaudeCode',
  'gemini-cli': 'engineDescGeminiCli',
  opencode: 'engineDescOpencode',
  hermes: 'engineDescHermes',
  'deepseek-harness': 'engineDescDeepseekHarness',
};

function CreateAgentDialog({ service, uploadPort, categories, loading, error, messages, onClose, onCreated, onCompletedAsDraft }: { readonly service: EnterpriseAdminAgentsService; readonly uploadPort?: DriveUploadPort; readonly categories: readonly EnterpriseAgentCategory[]; readonly loading: boolean; readonly error: string; readonly messages: AgentsMessages; readonly onClose: () => void; readonly onCreated: (agent: EnterpriseAgent) => void; readonly onCompletedAsDraft: () => void }) {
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
  const [step, setStep] = useState<'basics' | 'package'>('basics');
  const [runtimeEngine, setRuntimeEngine] = useState(ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID);
  const parents = categories.filter((category) => category.parentId === null);
  const children = categories.filter((category) => category.parentId === parentId);
  const parent = parents.find((category) => category.id === parentId);
  const isLocal = kind === 'local-execution';
  const effectiveCategoryCode = isLocal
    ? 'local-execution'
    : childCode || (parent !== undefined && children.length === 0 ? parent.code : '');
  const categoryReady = isLocal || effectiveCategoryCode.length > 0;
  const handleClose = (): void => {
    if (busy !== null) return;
    if (step === 'package') {
      onCompletedAsDraft();
      return;
    }
    onClose();
  };
  useDialogFocus(true, handleClose, dialogRef, nameRef);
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
    if (created === null && !isLocal && effectiveCategoryCode.length === 0) {
      setFormError({ key: 'categoryRequired' });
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
          categoryCode: effectiveCategoryCode,
          ...(isLocal ? { runtimeEngine } : {}),
        });
        setCreatedAgent(created);
      }
      if (avatarFile !== null) {
        setBusy('avatar');
        const saved = await persistAvatar(created, avatarFile);
        setCreatedAgent(saved);
        if (isLocal) {
          setStep('package');
        } else {
          onCreated(saved);
        }
      } else if (isLocal) {
        setStep('package');
      } else {
        onCreated(created);
      }
    } catch (reason) {
      setFormError(created === null ? { reason } : { key: 'avatarFailed' });
    } finally {
      setBusy(null);
    }
  };

  const resolveDownloadUrl = uploadPort?.resolveDownloadUrl === undefined
    ? undefined
    : (uri: string): Promise<string> => uploadPort?.resolveDownloadUrl?.(uri) ?? Promise.reject(new Error('Drive preview resolution is unavailable'));

  return <div className="ea-overlay ea-agents-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) handleClose(); }}>
    <section ref={dialogRef} className="ea-confirm-dialog ea-agents-create-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <header className="ea-agents-dialog-header"><div><h2 id={titleId}>{step === 'package' ? messages.packageStepTitle : messages.createTitle}</h2><p>{step === 'package' ? messages.packageStepHint : messages.createDescription}</p></div><button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy !== null} onClick={handleClose}>×</button></header>
      <form onSubmit={(event) => void submit(event)}>
        <div className="ea-agents-dialog-body">
          {formError ? <div className="ea-message is-error" role="alert">{agentIssueMessage(formError, messages)}</div> : null}
          <ol className="ea-agents-steps" aria-label={messages.createTitle}>
            <li className={step === 'basics' ? 'is-current' : 'is-done'} aria-current={step === 'basics' ? 'step' : undefined}><span>1</span>{messages.stepBasics}</li>
            <li className={step === 'package' ? 'is-current' : ''} aria-current={step === 'package' ? 'step' : undefined}><span>2</span>{messages.stepPackage}</li>
          </ol>
          {step === 'basics' ? <>
          <div className="ea-agents-avatar-field"><Avatar preview={avatarPreview} name={name} label={messages.avatar} /><div><button className="ea-button" type="button" disabled={busy !== null || uploadPort === undefined} onClick={() => fileRef.current?.click()}>{busy === 'avatar' ? messages.avatarUploading : messages.uploadAvatar}</button><input ref={fileRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { selectAvatar(event.target.files?.[0]); event.target.value = ''; }} />{avatarPreview ? <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { URL.revokeObjectURL(avatarPreview); setAvatarPreview(''); setAvatarName(''); setAvatarFile(null); setUploadedAvatarUri(''); }}>{messages.removeAvatar}</button> : null}<small>{messages.avatarCreateHint}</small>{uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}{avatarName ? <small>{avatarName}</small> : null}</div></div>
          <label className="ea-form-field"><span>{messages.name} <em>*</em></span><input ref={nameRef} value={name} maxLength={120} required disabled={createdAgent !== null} placeholder={messages.namePlaceholder} onChange={(event) => setName(event.target.value)} /></label>
          <fieldset className="ea-agents-kind-fieldset" disabled={busy !== null || createdAgent !== null}><legend>{messages.kind}</legend><div className="ea-agents-kind-grid">
            <label className={`ea-agents-kind-card${kind === 'conversation' ? ' is-selected' : ''}`}><input type="radio" name="agent-kind" value="conversation" checked={kind === 'conversation'} onChange={() => setKind('conversation')} /><strong>{messages.conversation}</strong><small>{messages.promptHint}</small></label>
            <label className={`ea-agents-kind-card${kind === 'local-execution' ? ' is-selected' : ''}`}><input type="radio" name="agent-kind" value="local-execution" checked={kind === 'local-execution'} onChange={() => setKind('local-execution')} /><strong>{messages.localExecution}</strong><small>{messages.packageHint}</small></label>
          </div></fieldset>
          {isLocal ? <>
            <label className="ea-form-field"><span>{messages.engineLabel}</span><select value={runtimeEngine} disabled={createdAgent !== null} onChange={(event) => setRuntimeEngine(event.target.value)}>{ENTERPRISE_LOCAL_AGENT_ENGINES.map((engine) => { const key = ENGINE_DESCRIPTION_KEYS[engine.id]; return <option key={engine.id} value={engine.id}>{engine.label}{key === undefined ? '' : ` — ${messages[key]}`}</option>; })}</select></label>
            <small className="ea-agents-field-hint">{messages.engineHint}</small>
            <small className="ea-agents-field-hint">{messages.localCategoryHint}</small>
          </> : <>
            <div className="ea-agents-form-grid">
              <label className="ea-form-field"><span>{messages.parentCategory} <em>*</em></span><select value={parentId} disabled={createdAgent !== null || loading || parents.length === 0} onChange={(event) => { setParentId(event.target.value); setChildCode(''); }}><option value="">{loading ? messages.loading : parents.length === 0 ? messages.uncategorized : messages.selectParent}</option>{parents.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label className="ea-form-field"><span>{messages.childCategory}</span><select value={childCode} disabled={createdAgent !== null || parentId.length === 0} onChange={(event) => setChildCode(event.target.value)}><option value="">{messages.selectChild}</option>{children.map((category) => <option key={category.id} value={category.code}>{category.name}</option>)}</select></label>
            </div>
            <small className="ea-agents-field-hint">{messages.categoryHint}</small>
            {categories.length === 0 && !loading && !error ? <small className="ea-agents-field-hint">{messages.noCategories}</small> : null}
            {error ? <small className="ea-agents-field-error">{error}</small> : null}
          </>}
          <label className="ea-form-field"><span>{messages.agentDescription}</span><textarea value={description} maxLength={2000} rows={3} disabled={createdAgent !== null} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} /></label>
          </> : <>
          <h3 className="ea-agents-package-title">{messages.packageStepTitle}</h3>
          <p className="ea-agents-package-intro">{messages.packageDraftHint}</p>
          <AgentPackageUpload
            messages={messages}
            currentPackage={createdAgent?.localPackage ?? null}
            {...(resolveDownloadUrl === undefined ? {} : { resolveDownloadUrl })}
            submitLabel={messages.packageUploadFinish}
            onUploadFile={async (file, onProgress) => service.uploadLocalPackage(createdAgent?.agentId ?? '', file, undefined, onProgress)}
            onRegister={async (uploaded: EnterpriseAgentLocalPackage) => {
              if (createdAgent === null) throw new Error('Created agent is required');
              await service.update(createdAgent.agentId, { config: createdAgent.config, expectedVersion: createdAgent.version, localPackage: uploaded });
            }}
            onUploaded={() => onCompletedAsDraft()}
          />
          </>}
        </div>
        {step === 'package' ? <footer className="ea-drawer-footer"><span className="ea-toolbar-spacer" /><button className="ea-button" type="button" onClick={onCompletedAsDraft}>{messages.packageLater}</button></footer> : <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy !== null} onClick={handleClose}>{messages.cancel}</button>{createdAgent !== null && !isLocal ? <button className="ea-button" type="button" disabled={busy !== null} onClick={() => onCreated(createdAgent)}>{messages.next}</button> : null}<button className="ea-button is-primary" type="submit" disabled={busy !== null || (createdAgent === null && (name.trim().length === 0 || !categoryReady))}>{busy === 'avatar' ? messages.avatarUploading : busy === 'create' ? messages.creating : createdAgent !== null ? messages.retry : messages.next}</button></footer>}
      </form>
    </section>
  </div>;
}

function BulkStatusDialog({ targetStatus, scopeLabel, busy, messages, onClose, onConfirm }: { readonly targetStatus: 'active' | 'disabled'; readonly scopeLabel: string; readonly busy: boolean; readonly messages: AgentsMessages; readonly onClose: () => void; readonly onConfirm: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}><h2 id={titleId}>{messages.bulkConfirmTitle}</h2><p><strong>{scopeLabel}</strong></p><p>{targetStatus === 'active' ? messages.bulkEnableHint : messages.bulkDisableHint}</p><div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.loading : targetStatus === 'active' ? messages.bulkEnableAll : messages.bulkDisableAll}</button></div></section></div>;
}

/**
 * Role-visibility picker shared by the row-level quick-edit dialog and the
 * agent editor: pick "all roles" or tick roles from the injected IAM
 * directory. Codes are never typed by hand; stored codes the directory no
 * longer returns stay listed (checked) so they can be removed explicitly.
 */
export function RoleVisibilityField({ mode, codes, busy, messages, roleOptionsPort, onChange }: {
  readonly mode: RoleVisibilityMode;
  readonly codes: readonly string[];
  readonly busy: boolean;
  readonly messages: AgentsMessages;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onChange: (mode: RoleVisibilityMode, codes: readonly string[]) => void;
}) {
  const radioName = useId();
  const [options, setOptions] = useState<readonly RoleVisibilityOption[] | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  useEffect(() => {
    if (roleOptionsPort === undefined || mode !== 'restricted') return;
    let current = true;
    setOptions(null);
    setOptionsFailed(false);
    void roleOptionsPort.listRoleOptions().then((next) => {
      if (current) setOptions(next);
    }).catch(() => {
      if (current) setOptionsFailed(true);
    });
    return () => { current = false; };
  }, [mode, roleOptionsPort]);
  const merged = mergeRoleVisibilityOptions(options ?? [], codes);
  const selected = new Set(normalizeRoleVisibilityCodes(codes).map((code) => code.toLowerCase()));
  const toggle = (code: string, checked: boolean): void => {
    const next = checked
      ? normalizeRoleVisibilityCodes([...codes, code])
      : codes.filter((entry) => entry.toLowerCase() !== code.toLowerCase());
    onChange('restricted', next);
  };
  return (
    <fieldset className="ea-form-field ea-role-visibility-field">
      <legend>{messages.allowedRoleCodes}</legend>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'all'} disabled={busy} onChange={() => onChange('all', [])} /> <span>{messages.roleVisibilityAll}</span>
      </label>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'restricted'} disabled={busy} onChange={() => onChange('restricted', codes)} /> <span>{messages.roleVisibilityRestricted}</span>
      </label>
      {mode === 'all' ? <small>{messages.roleVisibilityAllHint}</small> : (
        <>
          <small>{messages.roleVisibilityRestrictedHint}</small>
          {roleOptionsPort !== undefined && options === null && !optionsFailed ? <small>{messages.roleVisibilityRolesLoading}</small> : null}
          {optionsFailed ? <small>{messages.roleVisibilityRolesLoadFailed}</small> : null}
          {roleOptionsPort === undefined && merged.length === 0 ? <small>{messages.roleVisibilityRolesUnavailable}</small> : null}
          {merged.map((option) => (
            <label className="ea-form-check" key={option.code}>
              <input
                type="checkbox"
                checked={selected.has(option.code.toLowerCase())}
                disabled={busy}
                onChange={(event) => toggle(option.code, event.currentTarget.checked)}
              /> <span>{option.label === option.code ? option.code : `${option.label} (${option.code})`}</span>
            </label>
          ))}
        </>
      )}
    </fieldset>
  );
}

/**
 * Row-level quick edit for one agent's visible roles. Saving reuses the
 * editor's full-config update with only `allowedRoleCodes` changed (the
 * service re-reads the record and its version), so no other editor field
 * can drift from this narrow operation.
 */
function AgentRolesDialog({ agent, service, messages, roleOptionsPort, onClose, onSaved }: {
  readonly agent: EnterpriseAgent;
  readonly service: EnterpriseAdminAgentsService;
  readonly messages: AgentsMessages;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(agent.config.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(agent.config.allowedRoleCodes);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<AgentsMessageIssue | null>(null);
  const [busy, setBusy] = useState(false);
  const [policyEnabled, setPolicyEnabled] = useState<boolean | null>(null);
  const [policyFailed, setPolicyFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.retrieveVisibilityPolicy(controller.signal).then((policy) => {
      if (current) setPolicyEnabled(policy.roleRestrictionEnabled);
    }).catch(() => {
      if (current && !controller.signal.aborted) setPolicyFailed(true);
    });
    return () => { current = false; controller.abort(); };
  }, [service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (validateRoleVisibilitySelection(mode, codes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(mode, codes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    setBusy(true);
    setSaveError(null);
    void service.update(agent.agentId, {
      config: { ...agent.config, allowedRoleCodes: roleVisibilityCodesForMode(mode, codes) },
      expectedVersion: agent.version,
    }).then(() => {
      onSaved();
    }).catch((reason: unknown) => {
      setSaveError({ reason });
    }).finally(() => {
      setBusy(false);
    });
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.setVisibleRoles}</h2>
            <p>{agent.name}</p>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
            {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
            {policyEnabled === null && !policyFailed ? <p className="ea-drawer-hint">{messages.visibilityLoading}</p> : null}
            {policyFailed ? <p className="ea-drawer-hint">{messages.visibilityFailed}</p> : null}
            {formError !== null ? <div className="ea-message is-error" role="alert"><p>{formError}</p></div> : null}
            {saveError !== null ? <div className="ea-message is-error" role="alert"><p>{agentIssueMessage(saveError, messages)}</p></div> : null}
            <RoleVisibilityField
              mode={mode}
              codes={codes}
              busy={busy}
              messages={messages}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(nextMode, nextCodes) => { setFormError(null); setMode(nextMode); setCodes(nextCodes); }}
            />
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.loading : messages.mediaToolSave}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function AgentVisibilityPolicyDialog({ service, messages, busy, error, onClose, onSubmit }: { readonly service: EnterpriseAdminAgentsService; readonly messages: AgentsMessages; readonly busy: boolean; readonly error: string; readonly onClose: () => void; readonly onSubmit: (enabled: boolean) => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<AgentsMessageIssue | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.retrieveVisibilityPolicy(controller.signal).then((policy) => {
      if (current) setEnabled(policy.roleRestrictionEnabled);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError({ reason });
    });
    return () => { current = false; controller.abort(); };
  }, [service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (enabled !== null) onSubmit(enabled);
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.visibilityPolicyTitle}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.visibilityPolicyHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            {loadError !== null ? <div className="ea-message is-error" role="alert"><p>{messages.visibilityFailed} {agentIssueMessage(loadError, messages)}</p></div> : null}
            {enabled === null && loadError === null ? (
              <p className="ea-panel-muted">{messages.visibilityLoading}</p>
            ) : (
              <label className="ea-form-field">
                <input type="checkbox" checked={enabled ?? false} disabled={busy} onChange={(event) => setEnabled(event.currentTarget.checked)} /> {messages.roleRestrictionEnabled}
              </label>
            )}
          </div>
          <footer className="ea-drawer-footer">
            <button ref={closeRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy || enabled === null}>{busy ? messages.loading : messages.mediaToolSave}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function AgentThumbnail({ agent, uploadPort }: { readonly agent: EnterpriseAgent; readonly uploadPort?: DriveUploadPort }) {
  const uri = agent.config.coverImage || agent.config.screenshots[0] || agent.config.avatar;
  const [resolved, setResolved] = useState('');
  useEffect(() => {
    setResolved('');
    if (!uri.startsWith('drive://') || uploadPort?.resolveDownloadUrl === undefined) return;
    let cancelled = false;
    void uploadPort.resolveDownloadUrl(uri).then((url) => {
      if (!cancelled) setResolved(url);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [uploadPort, uri]);
  const src = /^https?:\/\//u.test(uri) ? uri : resolved;
  return <span className="ea-agents-thumbnail">{src ? <img src={src} alt="" /> : <span>{agent.name.trim().slice(0, 1).toUpperCase() || '?'}</span>}</span>;
}

function ArchiveDialog({ agent, action, busy, messages, onClose, onConfirm }: { readonly agent: EnterpriseAgent; readonly action: ArchiveAction; readonly busy: boolean; readonly messages: AgentsMessages; readonly onClose: () => void; readonly onConfirm: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}><h2 id={titleId}>{action === 'archive' ? messages.archiveTitle : messages.restoreTitle}</h2><p><strong>{agent.name}</strong></p><p>{action === 'archive' ? messages.archiveHint : messages.restoreHint}</p><div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className={`ea-button${action === 'archive' ? ' is-danger' : ' is-primary'}`} type="button" disabled={busy} onClick={onConfirm}>{busy ? action === 'archive' ? messages.archiving : messages.restoring : action === 'archive' ? messages.archive : messages.restore}</button></div></section></div>;
}

interface CategoryFormValues {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly parentId: string;
  readonly sortOrder: string;
  readonly iconRef: string;
  readonly tags: string;
  readonly attributes: string;
  readonly status: EnterpriseAgentCategoryLifecycleStatus;
}

const CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const CATEGORY_LIFECYCLES: readonly EnterpriseAgentCategoryLifecycleStatus[] = ['draft', 'active', 'disabled', 'archived'];

function parseCategoryTags(value: string): readonly string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value.split(/[,，\n]/u)) {
    const tag = entry.trim();
    if (tag.length === 0 || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  return tags;
}

function parseCategoryAttributes(value: string): Readonly<Record<string, string>> | undefined {
  const record: Record<string, string> = {};
  for (const line of value.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) return undefined;
    const key = trimmed.slice(0, separator).trim();
    if (key.length === 0) return undefined;
    record[key] = trimmed.slice(separator + 1).trim();
  }
  return record;
}

function formatCategoryAttributes(attributes: Readonly<Record<string, string>>): string {
  return Object.entries(attributes).map(([key, value]) => `${key}=${value}`).join('\n');
}

/** Category ids that cannot become the parent of `category`: itself and every descendant. */
function categoryDescendantIds(
  categories: readonly EnterpriseAgentCategory[],
  category: EnterpriseAgentCategory,
): ReadonlySet<string> {
  const excluded = new Set<string>([category.id]);
  let frontier = [category.id];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const entry of categories) {
      if (!excluded.has(entry.id) && entry.parentId !== null && frontier.includes(entry.parentId)) {
        excluded.add(entry.id);
        next.push(entry.id);
      }
    }
    frontier = next;
  }
  return excluded;
}

function CategoriesPanel({ categories, loading, error, busy, messages, locale, onRetry, onCreate, onEdit, onDelete, onMove, onToggleStatus, onViewAgents, onBulkEnable, onBulkDisable }: {
  readonly categories: readonly EnterpriseAgentCategory[];
  readonly loading: boolean;
  readonly error: AgentsMessageIssue | null;
  readonly busy: boolean;
  readonly messages: AgentsMessages;
  readonly locale: AgentsLocale;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (category: EnterpriseAgentCategory) => void;
  readonly onDelete: (category: EnterpriseAgentCategory) => void;
  readonly onMove: (category: EnterpriseAgentCategory, direction: EnterpriseAgentCategoryMoveDirection) => void;
  readonly onToggleStatus: (category: EnterpriseAgentCategory) => void;
  readonly onViewAgents: (code: string) => void;
  readonly onBulkEnable: () => void;
  readonly onBulkDisable: () => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const needle = keyword.trim().toLowerCase();
  const parentName = (category: EnterpriseAgentCategory): string => {
    if (category.parentId === null) return messages.categoryTopLevel;
    return categories.find((entry) => entry.id === category.parentId)?.name ?? messages.uncategorized;
  };
  const visible = categories.filter((category) => {
    if (statusFilter.length > 0 && category.status !== statusFilter) return false;
    if (needle.length === 0) return true;
    const haystack = [category.name, category.code, category.description, parentName(category), ...category.tags].join(' ').toLowerCase();
    return haystack.includes(needle);
  });
  const siblingIndex = (category: EnterpriseAgentCategory): { readonly index: number; readonly count: number } => {
    const siblings = categories.filter((entry) => entry.parentId === category.parentId);
    return { index: siblings.findIndex((entry) => entry.id === category.id), count: siblings.length };
  };
  const errorMessage = agentIssueMessage(error, messages);
  return (
    <>
      <div className="ea-table-toolbar ea-agents-toolbar">
        <div className="ea-agents-media-tools-heading"><strong>{messages.categoriesTab}</strong><p>{messages.categoriesHint}</p></div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={busy} onClick={onBulkEnable}>{messages.bulkEnableCategories}</button>
        <button className="ea-button" type="button" disabled={busy} onClick={onBulkDisable}>{messages.bulkDisableCategories}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createCategory}</button>
      </div>
      <div className="ea-table-toolbar ea-agents-toolbar">
        <label className="ea-search-field"><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.categoriesSearch} aria-label={messages.categoriesSearch} />{keyword ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}</label>
        <label className="ea-select-field"><span>{messages.status}</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">{messages.allStatuses}</option>{CATEGORY_LIFECYCLES.map((status) => <option key={status} value={status}>{statusLabel(status, messages)}</option>)}</select></label>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-agents-categories-table">
          <thead><tr><th>{messages.industry}</th><th>{messages.parentCategory}</th><th>{messages.description}</th><th>{messages.tags}</th><th>{messages.categorySortOrder}</th><th>{messages.status}</th><th className="ea-action-cell">{messages.actions}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
              : error !== null ? <tr><td colSpan={7}><TableState alert title={messages.loadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button>} /></td></tr>
              : categories.length === 0 ? <tr><td colSpan={7}><TableState title={messages.categoriesEmpty} /></td></tr>
              : visible.length === 0 ? <tr><td colSpan={7}><TableState title={messages.noResults} action={<button className="ea-button" type="button" onClick={() => { setKeyword(''); setStatusFilter(''); }}>{messages.resetFilters}</button>} /></td></tr>
              : visible.map((category) => {
                const siblings = siblingIndex(category);
                return (
                  <tr key={category.id}>
                    <td><span className="ea-table-title"><strong>{category.name}</strong><small title={category.code}>{category.code}</small></span></td>
                    <td>{parentName(category)}</td>
                    <td>{category.description.length > 0 ? category.description : messages.uncategorized}</td>
                    <td>{category.tags.length > 0 ? category.tags.join(', ') : messages.uncategorized}</td>
                    <td>{formatNumber(category.sortOrder)}</td>
                    <td><span className={`ea-status-badge is-${category.status === 'active' ? 'active' : 'inactive'}`}><i />{statusLabel(category.status, messages)}</span></td>
                    <td className="ea-action-cell"><div className="ea-agents-row-actions">
                      <button type="button" disabled={busy} onClick={() => onViewAgents(category.code)}>{messages.viewAgentsInCategory}</button>
                      <button type="button" disabled={busy} onClick={() => onEdit(category)}>{messages.edit}</button>
                      <button type="button" disabled={busy} onClick={() => onToggleStatus(category)}>{category.status === 'active' ? messages.disable : messages.enable}</button>
                      <button type="button" disabled={busy || siblings.index <= 0} onClick={() => onMove(category, 'up')}>{messages.moveCategoryUp}</button>
                      <button type="button" disabled={busy || siblings.index < 0 || siblings.index >= siblings.count - 1} onClick={() => onMove(category, 'down')}>{messages.moveCategoryDown}</button>
                      <button type="button" className="is-danger" disabled={busy} onClick={() => onDelete(category)}>{messages.delete}</button>
                    </div></td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CategoryFormDialog({ category, categories, busy, error, messages, onClose, onSubmit }: {
  readonly category: EnterpriseAgentCategory | null;
  readonly categories: readonly EnterpriseAgentCategory[];
  readonly busy: boolean;
  readonly error: string;
  readonly messages: AgentsMessages;
  readonly onClose: () => void;
  readonly onSubmit: (values: CategoryFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const editing = category !== null;
  const [values, setValues] = useState<CategoryFormValues>(() => ({
    code: category?.code ?? '',
    name: category?.name ?? '',
    description: category?.description ?? '',
    parentId: category?.parentId ?? '',
    sortOrder: String(category?.sortOrder ?? 0),
    iconRef: category?.iconRef ?? '',
    tags: category?.tags.join(', ') ?? '',
    attributes: category === null ? '' : formatCategoryAttributes(category.attributes),
    status: category !== null && CATEGORY_LIFECYCLES.includes(category.status as EnterpriseAgentCategoryLifecycleStatus)
      ? (category.status as EnterpriseAgentCategoryLifecycleStatus)
      : 'active',
  }));
  const [localError, setLocalError] = useState('');
  const update = (patch: Partial<CategoryFormValues>): void => {
    setLocalError('');
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const code = values.code.trim();
      if (code.length === 0) { setLocalError(messages.requiredCategoryCode); return; }
      if (!CATEGORY_CODE_PATTERN.test(code)) { setLocalError(messages.invalidCategoryCode); return; }
    }
    if (values.name.trim().length === 0) { setLocalError(messages.nameRequired); return; }
    const sortOrder = values.sortOrder.trim();
    if (sortOrder.length > 0 && !/^[0-9]+$/u.test(sortOrder)) { setLocalError(messages.invalidCategorySortOrder); return; }
    if (parseCategoryAttributes(values.attributes) === undefined && values.attributes.trim().length > 0) {
      setLocalError(messages.invalidCategoryAttributes);
      return;
    }
    onSubmit(values);
  };
  const excluded = editing ? categoryDescendantIds(categories, category) : new Set<string>();
  const parentOptions = categories.filter((entry) => !excluded.has(entry.id));
  const combinedError = localError.length > 0 ? localError : error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div><h2 id={titleId}>{editing ? messages.editCategory : messages.createCategory}</h2></div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.categoryFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field"><span>{messages.code}</span><input value={values.code} maxLength={128} required disabled={busy} onChange={(event) => update({ code: event.target.value })} /></label>
            ) : null}
            <label className="ea-form-field"><span>{messages.name}</span><input value={values.name} maxLength={255} required disabled={busy} onChange={(event) => update({ name: event.target.value })} /></label>
            <label className="ea-form-field"><span>{messages.description}</span><textarea value={values.description} rows={3} maxLength={2000} disabled={busy} onChange={(event) => update({ description: event.target.value })} /></label>
            <label className="ea-form-field"><span>{messages.parentCategory}</span><select value={values.parentId} disabled={busy} onChange={(event) => update({ parentId: event.target.value })}><option value="">{messages.categoryTopLevel}</option>{parentOptions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.code})</option>)}</select></label>
            <label className="ea-form-field"><span>{messages.status}</span><select value={values.status} disabled={busy} onChange={(event) => update({ status: event.target.value as EnterpriseAgentCategoryLifecycleStatus })}>{CATEGORY_LIFECYCLES.map((status) => <option key={status} value={status}>{statusLabel(status, messages)}</option>)}</select></label>
            <label className="ea-form-field"><span>{messages.categorySortOrder}</span><input type="number" min={0} step={1} inputMode="numeric" value={values.sortOrder} disabled={busy} onChange={(event) => update({ sortOrder: event.target.value })} /></label>
            <label className="ea-form-field"><span>{messages.categoryIconRef}</span><input value={values.iconRef} maxLength={512} disabled={busy} onChange={(event) => update({ iconRef: event.target.value })} /></label>
            <label className="ea-form-field"><span>{messages.tags}</span><input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} /></label>
            <label className="ea-form-field"><span>{messages.categoryAttributes}</span><textarea value={values.attributes} rows={3} disabled={busy} onChange={(event) => update({ attributes: event.target.value })} /></label>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.loading : editing ? messages.editCategory : messages.createCategory}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function DeleteCategoryDialog({ category, busy, error, messages, onClose, onConfirm }: {
  readonly category: EnterpriseAgentCategory;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: AgentsMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}><h2 id={titleId}>{messages.deleteCategoryTitle}</h2><p><strong>{category.name}</strong> <small>{category.code}</small></p><p>{messages.deleteCategoryHint}</p>{error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}<div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.loading : messages.delete}</button></div></section></div>;
}

function BulkCategoriesDialog({ targetStatus, busy, messages, onClose, onConfirm }: {
  readonly targetStatus: 'active' | 'disabled';
  readonly busy: boolean;
  readonly messages: AgentsMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}><h2 id={titleId}>{messages.bulkConfirmTitle}</h2><p>{targetStatus === 'active' ? messages.bulkEnableCategoriesHint : messages.bulkDisableCategoriesHint}</p><div className="ea-drawer-footer"><button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.loading : targetStatus === 'active' ? messages.bulkEnableCategories : messages.bulkDisableCategories}</button></div></section></div>;
}

function Avatar({ preview, name, label }: { readonly preview: string; readonly name: string; readonly label: string }) {
  return <div className="ea-agents-avatar" role="img" aria-label={label}>{preview ? <img src={preview} alt="" /> : <span>{name.trim().slice(0, 1).toUpperCase() || '+'}</span>}</div>;
}

