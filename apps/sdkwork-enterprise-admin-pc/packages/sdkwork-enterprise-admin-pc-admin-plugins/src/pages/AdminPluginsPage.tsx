import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  EnterpriseAdminPluginsServiceError,
  type EnterpriseAdminPluginsListQuery,
  type EnterpriseAdminPluginsPage,
  type EnterpriseAdminPluginsService,
  type EnterpriseFeaturedShelf,
  type EnterpriseFeaturedShelfUpsertCommand,
  type EnterprisePlugin,
  type EnterprisePluginCategory,
  type EnterprisePluginCreateCommand,
  type EnterprisePluginImplementationType,
  type EnterprisePluginLifecycleStatus,
  type EnterprisePluginUpdateCommand,
  type EnterprisePluginVisibility,
} from '../services/enterpriseAdminPluginsService.ts';
import { messagesFor, type PluginsLocale, type PluginsMessages } from '../i18n/manifest.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface AdminPluginsPageProps {
  readonly service: EnterpriseAdminPluginsService;
  readonly locale: PluginsLocale;
}

export type PluginsMessageIssue = { readonly key: keyof PluginsMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function pluginsFailure(reason: unknown, messages: PluginsMessages): string {
  if (reason instanceof EnterpriseAdminPluginsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminPluginsServiceError['code'], string>> = {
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

function issueMessage(issue: PluginsMessageIssue | null, messages: PluginsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? pluginsFailure(issue.reason, messages) : messages[issue.key];
}

export function pluginStatusLabel(status: EnterprisePluginLifecycleStatus, messages: PluginsMessages): string {
  const labels: Readonly<Record<EnterprisePluginLifecycleStatus, string>> = {
    draft: messages.statusDraft,
    active: messages.statusActive,
    disabled: messages.statusDisabled,
    archived: messages.statusArchived,
    deleted: messages.statusDeleted,
  };
  return labels[status];
}

function visibilityLabel(visibility: EnterprisePluginVisibility, messages: PluginsMessages): string {
  const labels: Readonly<Record<EnterprisePluginVisibility, string>> = {
    private: messages.visibilityPrivate,
    tenant: messages.visibilityTenant,
    organization: messages.visibilityOrganization,
    public: messages.visibilityPublic,
  };
  return labels[visibility];
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function useDialogFocus(
  open: boolean,
  onClose: () => void,
  dialogRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null>,
): void {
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
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ];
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

type PluginsNotice =
  | 'createdSuccess'
  | 'updatedSuccess'
  | 'deletedSuccess'
  | 'createdShelfSuccess'
  | 'updatedShelfSuccess'
  | 'deletedShelfSuccess'
  | 'visibilitySavedSuccess';

type PluginDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly plugin: EnterprisePlugin }
  | null;

type ShelfDialogState =
  | { readonly kind: 'manage' }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly shelf: EnterpriseFeaturedShelf }
  | { readonly kind: 'delete'; readonly shelf: EnterpriseFeaturedShelf }
  | null;

type BulkConfirmState =
  | { readonly target: 'plugins'; readonly status: 'active' | 'disabled' }
  | null;

function parseListInput(value: string): readonly string[] {
  return value.split(/[,;\n]/u).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

export function AdminPluginsPage({ service, locale }: AdminPluginsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminPluginsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PluginsMessageIssue | null>(null);
  const [notice, setNotice] = useState<PluginsNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState<readonly EnterprisePluginCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState<PluginsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [detailPlugin, setDetailPlugin] = useState<EnterprisePlugin | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterprisePlugin | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [pluginDialog, setPluginDialog] = useState<PluginDialogState>(null);
  const [shelfDialog, setShelfDialog] = useState<ShelfDialogState>(null);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [pendingBulk, setPendingBulk] = useState<BulkConfirmState>(null);
  const [bulkNotice, setBulkNotice] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<PluginsMessageIssue | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const categoriesErrorMessage = issueMessage(categoriesError, messages);
  const plugins = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );
  const categoryName = useCallback(
    (code: string | null): string => (code ? sortedCategories.find((category) => category.categoryCode === code)?.name ?? code : messages.uncategorized),
    [sortedCategories, messages.uncategorized],
  );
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
    setCategoriesError(null);
    void service.listCategories(controller.signal).then((next) => {
      if (current) setCategories(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setCategoriesError({ reason });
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
    const query: EnterpriseAdminPluginsListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(categoryCode ? { categoryCode } : {}),
    };
    void service.listPlugins(query).then((next) => {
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

  const openPluginDialog = (next: PluginDialogState): void => {
    setFormError(null);
    setPluginDialog(next);
  };

  const runFormMutation = async (
    action: () => Promise<void>,
    success: PluginsNotice,
    after?: () => void,
  ): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await action();
      setPluginDialog(null);
      setShelfDialog(null);
      setVisibilityOpen(false);
      setPendingBulk(null);
      setNotice(success);
      after?.();
      refresh();
      setCategoryRevision((value) => value + 1);
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const submitPluginForm = (values: PluginFormValues): void => {
    if (pluginDialog === null) return;
    if (pluginDialog.kind === 'create') {
      const command: EnterprisePluginCreateCommand = {
        pluginKey: values.pluginKey.trim(),
        name: values.name.trim(),
        implementationType: values.implementationType,
        visibility: values.visibility,
        featured: values.featured,
        tags: parseListInput(values.tags),
        allowedRoleCodes: parseListInput(values.allowedRoleCodes),
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
        ...(values.versionLabel.trim().length > 0 ? { versionLabel: values.versionLabel.trim() } : {}),
        ...(values.provider.trim().length > 0 ? { provider: values.provider.trim() } : {}),
        ...(values.iconUrl.trim().length > 0 ? { iconUrl: values.iconUrl.trim() } : {}),
        ...(values.featuredOrder.trim().length > 0 ? { featuredOrder: Number(values.featuredOrder.trim()) } : {}),
      };
      void runFormMutation(() => service.createPlugin(command).then(() => undefined), 'createdSuccess');
      return;
    }
    const target = pluginDialog.plugin;
    const command: EnterprisePluginUpdateCommand = {
      name: values.name.trim(),
      implementationType: values.implementationType,
      visibility: values.visibility,
      lifecycleStatus: values.lifecycleStatus,
      featured: values.featured,
      tags: parseListInput(values.tags),
      allowedRoleCodes: parseListInput(values.allowedRoleCodes),
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
      ...(values.versionLabel.trim().length > 0 ? { versionLabel: values.versionLabel.trim() } : {}),
      ...(values.provider.trim().length > 0 ? { provider: values.provider.trim() } : {}),
      ...(values.iconUrl.trim().length > 0 ? { iconUrl: values.iconUrl.trim() } : {}),
      ...(values.featuredOrder.trim().length > 0 ? { featuredOrder: Number(values.featuredOrder.trim()) } : {}),
    };
    void runFormMutation(() => service.updatePlugin(target.pluginKey, command).then(() => undefined), 'updatedSuccess');
  };

  const openShelfDialog = (next: ShelfDialogState): void => {
    setFormError(null);
    setShelfDialog(next);
  };

  const submitShelfForm = (command: EnterpriseFeaturedShelfUpsertCommand): void => {
    if (shelfDialog === null || shelfDialog.kind === 'manage' || shelfDialog.kind === 'delete') return;
    const success = shelfDialog.kind === 'create' ? 'createdShelfSuccess' : 'updatedShelfSuccess';
    void runFormMutation(
      () => service.upsertFeaturedShelf(command).then(() => undefined),
      success,
      () => setShelfDialog({ kind: 'manage' }),
    );
  };

  const runBulkConfirm = (): void => {
    if (pendingBulk === null) return;
    const target = pendingBulk;
    void runFormMutation(async () => {
      const result = await service.setPluginsStatus(target.status, categoryCode.length > 0 ? categoryCode : undefined);
      setBulkNotice(formatMessage(messages.bulkResult, {
        count: formatNumber(result.updatedCount),
        source: result.sourceStatus,
        target: result.targetStatus,
      }));
    }, 'updatedSuccess');
  };

  const runDelete = async (): Promise<void> => {
    if (pendingDelete === null || actionBusy) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await service.deletePlugin(pendingDelete.pluginKey);
      setNotice('deletedSuccess');
      setPendingDelete(null);
      refresh();
    } catch (reason) {
      setError({ reason });
      setPendingDelete(null);
    } finally {
      setActionBusy(false);
    }
  };

  const metrics = [
    { label: messages.total, value: result?.total ?? 0 },
    { label: messages.featuredOnPage, value: plugins.filter((item) => item.featured).length },
    { label: messages.statusActive, value: plugins.filter((item) => item.status === 'active').length },
    { label: messages.statusDraft, value: plugins.filter((item) => item.status === 'draft').length },
  ];
  const filtersActive = debouncedKeyword.length > 0 || categoryCode.length > 0;

  return (
    <div className="ea-page-stack">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {errorMessage ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      {noticeMessage ? (
        <div className="ea-message is-success" role="status">
          {noticeMessage}
          <button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button>
        </div>
      ) : null}
      {bulkNotice ? (
        <div className="ea-message is-success" role="status">
          {bulkNotice}
          <button className="ea-text-button" type="button" onClick={() => setBulkNotice('')}>{messages.close}</button>
        </div>
      ) : null}
      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
        {metrics.map((metric) => (
          <article className="ea-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{formatNumber(metric.value)}</strong>
            <small>{messages.currentPageHint}</small>
          </article>
        ))}
      </section>
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={messages.search}
              aria-label={messages.search}
            />
            {keyword ? (
              <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
            ) : null}
          </label>
          <label className="ea-select-field">
            <span>{messages.category}</span>
            <select
              value={categoryCode}
              onChange={(event) => {
                setCategoryCode(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{messages.allCategories}</option>
              {sortedCategories.map((category) => (
                <option key={category.id} value={category.categoryCode}>
                  {category.parentId === '0' ? category.name : `— ${category.name}`}
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={() => openShelfDialog({ kind: 'manage' })}>{messages.manageFeaturedShelves}</button>
          <button className="ea-button" type="button" onClick={() => { setFormError(null); setVisibilityOpen(true); }}>{messages.visibilityPolicy}</button>
          {categoriesErrorMessage ? (
            <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>
              {messages.retryCategories}
            </button>
          ) : null}
          <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'plugins', status: 'active' }); }}>{messages.bulkEnablePlugins}</button>
          <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'plugins', status: 'disabled' }); }}>{messages.bulkDisablePlugins}</button>
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
          <button className="ea-button is-primary" type="button" onClick={() => openPluginDialog({ kind: 'create' })}>+ {messages.createPlugin}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.name}</th>
                <th>{messages.category}</th>
                <th>{messages.status}</th>
                <th>{messages.visibility}</th>
                <th>{messages.updatedAt}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage ? (
                <tr>
                  <td colSpan={6}>
                    <TableState
                      alert
                      title={messages.loadFailed}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : plugins.length > 0 ? plugins.map((plugin) => (
                <tr key={plugin.id}>
                  <td>
                    <button className="ea-text-button" type="button" onClick={() => setDetailPlugin(plugin)}>
                      <strong>{plugin.name}</strong>
                    </button>
                    <small>{plugin.pluginKey} · {messages.version} {plugin.versionLabel}</small>
                  </td>
                  <td>{categoryName(plugin.categoryCode)}</td>
                  <td>
                    <span className={`ea-status-badge is-${plugin.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{pluginStatusLabel(plugin.status, messages)}
                    </span>
                  </td>
                  <td>{visibilityLabel(plugin.visibility, messages)}</td>
                  <td><time dateTime={plugin.updatedAt}>{formatDate(plugin.updatedAt, locale)}</time></td>
                  <td className="ea-action-cell">
                    {plugin.status === 'deleted' ? null : (
                      <>
                        <button type="button" onClick={() => setDetailPlugin(plugin)}>{messages.open}</button>
                        <button type="button" disabled={actionBusy} onClick={() => openPluginDialog({ kind: 'edit', plugin })}>{messages.edit}</button>
                        <button
                          type="button"
                          className="is-danger"
                          disabled={actionBusy}
                          onClick={() => setPendingDelete(plugin)}
                        >{messages.delete}</button>
                      </>
                    )}
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={6}>
                    <TableState
                      title={filtersActive ? messages.noResults : messages.empty}
                      {...(filtersActive ? {} : { description: messages.emptyHint })}
                      action={filtersActive ? (
                        <button
                          className="ea-button"
                          type="button"
                          onClick={() => {
                            setKeyword('');
                            setCategoryCode('');
                            setPage(1);
                          }}
                        >{messages.resetFilters}</button>
                      ) : null}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={result?.page ?? page}
          pageSize={result?.pageSize ?? pageSize}
          total={result?.total ?? 0}
          totalPages={totalPages}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
          onPageSize={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>
      {detailPlugin ? (
        <PluginDetailDrawer
          plugin={detailPlugin}
          messages={messages}
          locale={locale}
          onClose={() => setDetailPlugin(null)}
          onEdit={(plugin) => openPluginDialog({ kind: 'edit', plugin })}
        />
      ) : null}
      {pluginDialog !== null ? (
        <PluginFormDialog
          plugin={pluginDialog.kind === 'edit' ? pluginDialog.plugin : null}
          categories={sortedCategories}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPluginDialog(null); }}
          onSubmit={submitPluginForm}
        />
      ) : null}
      {shelfDialog?.kind === 'manage' ? (
        <PluginFeaturedShelvesDialog
          service={service}
          messages={messages}
          busy={formBusy}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onCreate={() => openShelfDialog({ kind: 'create' })}
          onEdit={(shelf) => openShelfDialog({ kind: 'edit', shelf })}
          onDelete={(shelf) => openShelfDialog({ kind: 'delete', shelf })}
        />
      ) : null}
      {shelfDialog?.kind === 'create' || shelfDialog?.kind === 'edit' ? (
        <PluginFeaturedShelfFormDialog
          shelf={shelfDialog.kind === 'edit' ? shelfDialog.shelf : null}
          service={service}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog({ kind: 'manage' }); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeletePluginFeaturedShelfDialog
          shelf={shelfDialog.shelf}
          busy={formBusy}
          messages={messages}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog({ kind: 'manage' }); }}
          onConfirm={() => {
            const target = shelfDialog.shelf;
            void runFormMutation(
              () => service.deleteFeaturedShelf(target.shelfCode),
              'deletedShelfSuccess',
              () => setShelfDialog({ kind: 'manage' }),
            );
          }}
        />
      ) : null}
      {visibilityOpen ? (
        <PluginVisibilityPolicyDialog
          service={service}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setVisibilityOpen(false); }}
          onSubmit={(enabled) => {
            void runFormMutation(
              () => service.updateVisibilityPolicy(enabled).then(() => undefined),
              'visibilitySavedSuccess',
            );
          }}
        />
      ) : null}
      {pendingBulk !== null ? (
        <BulkPluginConfirmDialog
          title={messages.bulkConfirmTitle}
          hint={messages.bulkConfirmPluginsHint}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          messages={messages}
          onClose={() => { if (!formBusy) setPendingBulk(null); }}
          onConfirm={runBulkConfirm}
        />
      ) : null}
      {pendingDelete ? (
        <DeletePluginDialog
          plugin={pendingDelete}
          busy={actionBusy}
          messages={messages}
          onClose={() => {
            if (!actionBusy) setPendingDelete(null);
          }}
          onConfirm={() => void runDelete()}
        />
      ) : null}
    </div>
  );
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

function Pagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly loading: boolean;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  return (
    <div className="ea-pagination">
      <span className="ea-pagination-summary">
        {formatMessage(messages.records, { total: formatNumber(total) })}
        {' · '}
        {formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}
      </span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.previousPage}
          disabled={loading || page <= 1}
          onClick={() => onPage(page - 1)}
        >‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => {
            const previous = pages[index - 1];
            return (
              <span key={value} className="ea-pagination-page-wrap">
                {previous !== undefined && value - previous > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
                <button
                  className={`ea-page-number${value === page ? ' is-active' : ''}`}
                  type="button"
                  aria-current={value === page ? 'page' : undefined}
                  disabled={loading}
                  onClick={() => onPage(value)}
                >{formatNumber(value)}</button>
              </span>
            );
          })}
        </div>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.nextPage}
          disabled={loading || page >= totalPages}
          onClick={() => onPage(page + 1)}
        >›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}

function PluginDetailDrawer({ plugin, messages, locale, onClose, onEdit }: {
  readonly plugin: EnterprisePlugin;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onClose: () => void;
  readonly onEdit: (plugin: EnterprisePlugin) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{plugin.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <dl className="ea-detail-list">
            <div><dt>{messages.pluginKey}</dt><dd>{plugin.pluginKey}</dd></div>
            <div><dt>{messages.version}</dt><dd>{plugin.versionLabel}</dd></div>
            <div><dt>{messages.summary}</dt><dd>{plugin.description || messages.notProvided}</dd></div>
            <div><dt>{messages.status}</dt><dd>{pluginStatusLabel(plugin.status, messages)}</dd></div>
            <div><dt>{messages.visibility}</dt><dd>{visibilityLabel(plugin.visibility, messages)}</dd></div>
            <div><dt>{messages.category}</dt><dd>{plugin.categoryCode ?? messages.uncategorized}</dd></div>
            <div><dt>{messages.provider}</dt><dd>{plugin.provider || messages.notProvided}</dd></div>
            <div><dt>{messages.implementationType}</dt><dd>{plugin.implementationType}</dd></div>
            <div><dt>{messages.tags}</dt><dd>{plugin.tags.length > 0 ? plugin.tags.join(', ') : messages.notProvided}</dd></div>
            <div><dt>{messages.allowedRoles}</dt><dd>{plugin.allowedRoleCodes.length > 0 ? plugin.allowedRoleCodes.join(', ') : messages.notProvided}</dd></div>
            <div><dt>{messages.usageCount}</dt><dd>{plugin.usageCount}</dd></div>
            <div><dt>{messages.createdAt}</dt><dd>{formatDate(plugin.createdAt, locale)}</dd></div>
            <div><dt>{messages.updatedAt}</dt><dd>{formatDate(plugin.updatedAt, locale)}</dd></div>
          </dl>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
          <button className="ea-button is-primary" type="button" onClick={() => onEdit(plugin)}>{messages.editPlugin}</button>
        </footer>
      </aside>
    </div>
  );
}

function DeletePluginDialog({ plugin, busy, messages, onClose, onConfirm }: {
  readonly plugin: EnterprisePlugin;
  readonly busy: boolean;
  readonly messages: PluginsMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => {
    if (!busy) onClose();
  }, dialogRef, cancelRef);
  return (
    <div
      className="ea-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="ea-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>{messages.deleteTitle}</h2>
        <p><strong>{plugin.name}</strong></p>
        <p>{formatMessage(messages.deleteHint, { name: plugin.name })}</p>
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>
            {messages.cancel}
          </button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>
            {busy ? messages.deleting : messages.delete}
          </button>
        </div>
      </section>
    </div>
  );
}

const PLUGIN_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const IMPLEMENTATION_TYPES: readonly EnterprisePluginImplementationType[] = [
  'sdkwork-native',
  'rig-rust',
  'openai-agents',
  'langchain',
  'langgraph',
  'crewai',
  'autogen',
  'semantic-kernel',
  'custom',
];

interface PluginFormValues {
  readonly pluginKey: string;
  readonly name: string;
  readonly description: string;
  readonly categoryCode: string;
  readonly versionLabel: string;
  readonly provider: string;
  readonly implementationType: EnterprisePluginImplementationType;
  readonly visibility: EnterprisePluginVisibility;
  readonly lifecycleStatus: Exclude<EnterprisePluginLifecycleStatus, 'deleted'>;
  readonly tags: string;
  readonly allowedRoleCodes: string;
  readonly featured: boolean;
  readonly featuredOrder: string;
  readonly iconUrl: string;
}

function PluginFormDialog({ plugin, categories, messages, busy, error, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin | null;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: PluginFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = plugin !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<PluginFormValues>(() => ({
    pluginKey: plugin?.pluginKey ?? '',
    name: plugin?.name ?? '',
    description: plugin?.description ?? '',
    categoryCode: plugin?.categoryCode ?? '',
    versionLabel: plugin?.versionLabel ?? '0.1.0',
    provider: plugin?.provider ?? '',
    implementationType: (IMPLEMENTATION_TYPES.includes(plugin?.implementationType as EnterprisePluginImplementationType)
      ? plugin?.implementationType as EnterprisePluginImplementationType
      : 'sdkwork-native'),
    visibility: plugin?.visibility ?? 'tenant',
    lifecycleStatus: (plugin !== null && plugin.status !== 'deleted' ? plugin.status : 'draft'),
    tags: plugin?.tags.join(', ') ?? '',
    allowedRoleCodes: plugin?.allowedRoleCodes.join(', ') ?? '',
    featured: plugin?.featured ?? false,
    featuredOrder: plugin !== null ? String(plugin.featuredOrder) : '',
    iconUrl: plugin?.iconUrl ?? '',
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<PluginFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const pluginKey = values.pluginKey.trim();
      if (pluginKey.length === 0) { setFormError(messages.requiredPluginKey); return; }
      if (!PLUGIN_KEY_PATTERN.test(pluginKey)) { setFormError(messages.invalidPluginKey); return; }
    }
    if (values.name.trim().length === 0) { setFormError(messages.requiredName); return; }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editPlugin : messages.createPlugin}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.pluginFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.pluginKey}</span>
                <input value={values.pluginKey} disabled={busy} onChange={(event) => update({ pluginKey: event.target.value })} />
                <small>{messages.pluginKeyHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.displayNameField}</span>
              <input value={values.name} disabled={busy} onChange={(event) => update({ name: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionField}</span>
              <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.category}</span>
                <select value={values.categoryCode} disabled={busy} onChange={(event) => update({ categoryCode: event.target.value })}>
                  <option value="">{messages.uncategorized}</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.categoryCode}>{category.name}</option>
                  ))}
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.versionLabel}</span>
                <input value={values.versionLabel} disabled={busy} onChange={(event) => update({ versionLabel: event.target.value })} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.implementationType}</span>
                <select value={values.implementationType} disabled={busy} onChange={(event) => update({ implementationType: event.target.value as EnterprisePluginImplementationType })}>
                  {IMPLEMENTATION_TYPES.map((entry) => (
                    <option key={entry} value={entry}>{entry}</option>
                  ))}
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.provider}</span>
                <input value={values.provider} disabled={busy} onChange={(event) => update({ provider: event.target.value })} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.visibility}</span>
                <select value={values.visibility} disabled={busy} onChange={(event) => update({ visibility: event.target.value as EnterprisePluginVisibility })}>
                  <option value="private">{messages.visibilityPrivate}</option>
                  <option value="tenant">{messages.visibilityTenant}</option>
                  <option value="organization">{messages.visibilityOrganization}</option>
                  <option value="public">{messages.visibilityPublic}</option>
                </select>
              </label>
              {editing ? (
                <label className="ea-form-field">
                  <span>{messages.status}</span>
                  <select value={values.lifecycleStatus} disabled={busy} onChange={(event) => update({ lifecycleStatus: event.target.value as PluginFormValues['lifecycleStatus'] })}>
                    <option value="draft">{messages.statusDraft}</option>
                    <option value="active">{messages.statusActive}</option>
                    <option value="disabled">{messages.statusDisabled}</option>
                    <option value="archived">{messages.statusArchived}</option>
                  </select>
                </label>
              ) : null}
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.tags}</span>
                <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.featuredOrder}</span>
                <input value={values.featuredOrder} inputMode="numeric" disabled={busy} onChange={(event) => update({ featuredOrder: event.target.value })} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={values.allowedRoleCodes} disabled={busy} onChange={(event) => update({ allowedRoleCodes: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.iconUrl}</span>
              <input value={values.iconUrl} disabled={busy} onChange={(event) => update({ iconUrl: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <input type="checkbox" checked={values.featured} disabled={busy} onChange={(event) => update({ featured: event.currentTarget.checked })} /> {messages.featuredField}
            </label>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function BulkPluginConfirmDialog({ title, hint, busy, error, messages, onClose, onConfirm }: {
  readonly title: string;
  readonly hint: string;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: PluginsMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        <p>{hint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.save}</button>
        </div>
      </section>
    </div>
  );
}

function PluginFeaturedShelvesDialog({ service, messages, busy, onClose, onCreate, onEdit, onDelete }: {
  readonly service: EnterpriseAdminPluginsService;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (shelf: EnterpriseFeaturedShelf) => void;
  readonly onDelete: (shelf: EnterpriseFeaturedShelf) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [shelves, setShelves] = useState<readonly EnterpriseFeaturedShelf[] | null>(null);
  const [loadError, setLoadError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setShelves(null);
    setLoadError(null);
    void service.listFeaturedShelves(controller.signal).then((next) => {
      if (current) setShelves(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError({ reason });
    });
    return () => { current = false; controller.abort(); };
  }, [revision, service]);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.manageFeaturedShelves}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
          <div className="ea-page-actions">
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createFeaturedShelf}</button>
          </div>
          {loadError !== null ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.loadFailed} {issueMessage(loadError, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : shelves === null ? (
            <p className="ea-panel-muted">{messages.loading}</p>
          ) : shelves.length === 0 ? (
            <p className="ea-panel-muted">{messages.emptyShelves}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table">
                <thead>
                  <tr>
                    <th>{messages.shelfTitle}</th>
                    <th>{messages.shelfCode}</th>
                    <th>{messages.shelfKind}</th>
                    <th>{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {shelves.map((shelf) => (
                    <tr key={shelf.shelfCode}>
                      <td><span className="ea-table-title">{shelf.title}</span></td>
                      <td>{shelf.shelfCode}</td>
                      <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                      <td className="ea-action-cell">
                        <button type="button" disabled={busy} onClick={() => onEdit(shelf)}>{messages.edit}</button>
                        <button type="button" className="is-danger" disabled={busy} onClick={() => onDelete(shelf)}>{messages.delete}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}

interface PluginShelfMemberFormValue {
  readonly itemKey: string;
  readonly installWithCollection: boolean;
}

function PluginFeaturedShelfFormDialog({ shelf, service, messages, busy, error, onClose, onSubmit }: {
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly service: EnterpriseAdminPluginsService;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseFeaturedShelfUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = shelf !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [shelfCode, setShelfCode] = useState(shelf?.shelfCode ?? '');
  const [kind, setKind] = useState<'item' | 'collection'>(shelf?.kind ?? 'collection');
  const [title, setTitle] = useState(shelf?.title ?? '');
  const [description, setDescription] = useState(shelf?.description ?? '');
  const [artworkUrl, setArtworkUrl] = useState(shelf?.artworkUrl ?? '');
  const [sortOrder, setSortOrder] = useState(shelf !== null ? String(shelf.sortOrder) : '');
  const [members, setMembers] = useState<readonly PluginShelfMemberFormValue[]>(
    shelf !== null && shelf.items.length > 0
      ? shelf.items.map((item) => ({ itemKey: item.itemKey, installWithCollection: item.installWithCollection }))
      : [{ itemKey: '', installWithCollection: true }],
  );
  const [options, setOptions] = useState<readonly EnterprisePlugin[] | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void (async (): Promise<void> => {
      try {
        const collected: EnterprisePlugin[] = [];
        for (let page = 1; page <= 5; page += 1) {
          const result = await service.listPlugins({ page, pageSize: 200, signal: controller.signal });
          collected.push(...result.items);
          if (collected.length >= result.total || result.items.length === 0) break;
        }
        if (current) setOptions(collected);
      } catch (reason) {
        if (current && !controller.signal.aborted) setOptionsError(pluginsFailure(reason, messages));
      }
    })();
    return () => { current = false; controller.abort(); };
  }, [messages, service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (!editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0 || members.some((member) => member.itemKey.length === 0)) { setFormError(messages.requiredShelfMember); return; }
    if (kind === 'item' && members.length !== 1) { setFormError(messages.itemShelfSingleMember); return; }
    onSubmit({
      shelfCode: code,
      kind,
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(artworkUrl.trim().length > 0 ? { artworkUrl: artworkUrl.trim() } : {}),
      ...(sortOrder.trim().length > 0 ? { sortOrder: Number(sortOrder.trim()) } : {}),
      members: members.map((member, index) => ({
        itemKey: member.itemKey,
        sortOrder: index,
        installWithCollection: member.installWithCollection,
      })),
    });
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editFeaturedShelf : messages.createFeaturedShelf}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.shelfCode}</span>
                <input value={shelfCode} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
                <small>{messages.shelfCodeHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.shelfTitle}</span>
              <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
            </label>
            <label className="ea-form-field">
              <span>{messages.shelfDescription}</span>
              <textarea value={description} rows={3} disabled={busy} onChange={(event) => setDescription(event.target.value)} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.shelfKind}</span>
                <select value={kind} disabled={busy} onChange={(event) => setKind(event.target.value as 'item' | 'collection')}>
                  <option value="collection">{messages.shelfKindCollection}</option>
                  <option value="item">{messages.shelfKindItem}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.shelfSortOrder}</span>
                <input value={sortOrder} inputMode="numeric" disabled={busy} onChange={(event) => setSortOrder(event.target.value)} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.shelfArtworkUrl}</span>
              <input value={artworkUrl} disabled={busy} onChange={(event) => setArtworkUrl(event.target.value)} />
            </label>
            <h3>{messages.shelfMembers}</h3>
            {options === null ? (
              <p className="ea-panel-muted">{optionsError.length > 0 ? optionsError : messages.shelfMembersLoading}</p>
            ) : null}
            {members.map((member, index) => (
              <div key={index}>
                <label className="ea-form-field">
                  <span>{messages.shelfMemberKey}</span>
                  <select
                    value={member.itemKey}
                    disabled={busy || options === null}
                    onChange={(event) => {
                      setFormError(null);
                      setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, itemKey: event.target.value } : entry)));
                    }}
                  >
                    <option value="">{''}</option>
                    {(options ?? []).map((entry) => (
                      <option key={entry.id} value={entry.pluginKey}>{entry.name} · {entry.pluginKey}</option>
                    ))}
                  </select>
                </label>
                <label className="ea-form-field">
                  <input
                    type="checkbox"
                    checked={member.installWithCollection}
                    disabled={busy}
                    onChange={(event) => setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, installWithCollection: event.currentTarget.checked } : entry)))}
                  /> {messages.shelfInstallWithCollection}
                </label>
                {members.length > 1 ? (
                  <button className="ea-text-button" type="button" disabled={busy} onClick={() => setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index))}>{messages.removeShelfMember}</button>
                ) : null}
              </div>
            ))}
            <button className="ea-button" type="button" disabled={busy} onClick={() => setMembers((current) => [...current, { itemKey: '', installWithCollection: true }])}>+ {messages.addShelfMember}</button>
          </div>
          <footer className="ea-drawer-footer">
            <button ref={closeRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function DeletePluginFeaturedShelfDialog({ shelf, busy, messages, error, onClose, onConfirm }: {
  readonly shelf: EnterpriseFeaturedShelf;
  readonly busy: boolean;
  readonly messages: PluginsMessages;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{messages.deleteFeaturedShelfTitle}</h2>
        <p><strong>{shelf.title}</strong> · {shelf.shelfCode}</p>
        <p>{messages.deleteFeaturedShelfHint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.delete}</button>
        </div>
      </section>
    </div>
  );
}

function PluginVisibilityPolicyDialog({ service, messages, busy, error, onClose, onSubmit }: {
  readonly service: EnterpriseAdminPluginsService;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (enabled: boolean) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.retrieveVisibilityPolicy(controller.signal).then((policy) => {
      if (current) setEnabled(policy.roleRestrictionEnabled);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError(pluginsFailure(reason, messages));
    });
    return () => { current = false; controller.abort(); };
  }, [messages, service]);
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
            {loadError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{messages.visibilityFailed} {loadError}</p></div> : null}
            {enabled === null && loadError.length === 0 ? (
              <p className="ea-panel-muted">{messages.visibilityLoading}</p>
            ) : (
              <label className="ea-form-field">
                <input type="checkbox" checked={enabled ?? false} disabled={busy} onChange={(event) => setEnabled(event.currentTarget.checked)} /> {messages.roleRestrictionEnabled}
              </label>
            )}
          </div>
          <footer className="ea-drawer-footer">
            <button ref={closeRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy || enabled === null}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
