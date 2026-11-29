import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsListQuery,
  type EnterpriseAdminSkillsPage,
  type EnterpriseAdminSkillsService,
  type EnterpriseSkillArtifact,
  type EnterpriseSkillArtifactStatus,
  type EnterpriseSkillCategory,
  type EnterpriseSkillInvocationKind,
  type EnterpriseSkillPackage,
  type EnterpriseSkillPackageStatus,
  type EnterpriseSkillPackageVisibility,
} from '../services/enterpriseAdminSkillsService.ts';
import { messagesFor, type SkillsLocale, type SkillsMessages } from '../i18n/manifest.ts';

const PAGE_SIZE = 8;

export interface AdminSkillsPageProps {
  readonly service: EnterpriseAdminSkillsService;
  readonly locale: SkillsLocale;
}

export type SkillsMessageIssue = { readonly key: keyof SkillsMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function skillsFailure(reason: unknown, messages: SkillsMessages): string {
  if (reason instanceof EnterpriseAdminSkillsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminSkillsServiceError['code'], string>> = {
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

function issueMessage(issue: SkillsMessageIssue | null, messages: SkillsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? skillsFailure(issue.reason, messages) : messages[issue.key];
}

export function packageStatusLabel(status: EnterpriseSkillPackageStatus, messages: SkillsMessages): string {
  const labels: Readonly<Record<EnterpriseSkillPackageStatus, string>> = {
    draft: messages.statusDraft,
    active: messages.statusActive,
    disabled: messages.statusDisabled,
    archived: messages.statusArchived,
    deleted: messages.statusDeleted,
  };
  return labels[status];
}

function visibilityLabel(visibility: EnterpriseSkillPackageVisibility, messages: SkillsMessages): string {
  const labels: Readonly<Record<EnterpriseSkillPackageVisibility, string>> = {
    private: messages.visibilityPrivate,
    tenant: messages.visibilityTenant,
    organization: messages.visibilityOrganization,
    public: messages.visibilityPublic,
  };
  return labels[visibility];
}

function invocationLabel(kind: EnterpriseSkillInvocationKind, messages: SkillsMessages): string {
  const labels: Readonly<Record<EnterpriseSkillInvocationKind, string>> = {
    'local-workflow': messages.invocationLocalWorkflow,
    'process-adapter': messages.invocationProcessAdapter,
    'mcp-tool': messages.invocationMcpTool,
    'kernel-provider': messages.invocationKernelProvider,
  };
  return labels[kind];
}

function artifactStatusLabel(status: EnterpriseSkillArtifactStatus, messages: SkillsMessages): string {
  const labels: Readonly<Record<EnterpriseSkillArtifactStatus, string>> = {
    draft: messages.artifactStatusDraft,
    published: messages.artifactStatusPublished,
    yanked: messages.artifactStatusYanked,
  };
  return labels[status];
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

type SkillsNotice = 'enabledSuccess' | 'disabledSuccess' | 'deletedSuccess';

export function AdminSkillsPage({ service, locale }: AdminSkillsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<EnterpriseAdminSkillsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<SkillsMessageIssue | null>(null);
  const [notice, setNotice] = useState<SkillsNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState<readonly EnterpriseSkillCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState<SkillsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [detailPackage, setDetailPackage] = useState<EnterpriseSkillPackage | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseSkillPackage | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const categoriesErrorMessage = issueMessage(categoriesError, messages);
  const packages = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? PAGE_SIZE)));
  const activeCategories = useMemo(
    () => categories.filter((category) => category.active && category.visible).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );
  const categoryName = useCallback(
    (code: string): string => (code ? activeCategories.find((category) => category.code === code)?.name ?? code : messages.uncategorized),
    [activeCategories, messages.uncategorized],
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
    const query: EnterpriseAdminSkillsListQuery = {
      page,
      pageSize: PAGE_SIZE,
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(categoryCode ? { categoryCode } : {}),
    };
    void service.listPackages(query).then((next) => {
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
  }, [categoryCode, debouncedKeyword, page, revision, service]);

  const runStatus = async (skillPackage: EnterpriseSkillPackage, status: 'active' | 'disabled'): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await service.updatePackageStatus(skillPackage.id, status);
      setNotice(status === 'active' ? 'enabledSuccess' : 'disabledSuccess');
      refresh();
    } catch (reason) {
      setError({ reason });
    } finally {
      setActionBusy(false);
    }
  };

  const runDelete = async (): Promise<void> => {
    if (pendingDelete === null || actionBusy) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await service.deletePackage(pendingDelete.id);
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
    { label: messages.activeOnPage, value: packages.filter((item) => item.status === 'active').length },
    { label: messages.disabledOnPage, value: packages.filter((item) => item.status === 'disabled').length },
    { label: messages.featuredOnPage, value: packages.filter((item) => item.featured).length },
  ];
  const filtersActive = debouncedKeyword.length > 0 || categoryCode.length > 0;

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{messages.eyebrow}</p>
          <h2>{messages.title}</h2>
          <p>{messages.description}</p>
        </div>
      </section>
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
              {activeCategories.map((category) => (
                <option key={category.id} value={category.code}>
                  {category.parentId === null ? category.name : `— ${category.name}`}
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          {categoriesErrorMessage ? (
            <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>
              {messages.retryCategories}
            </button>
          ) : null}
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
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
                      title={messages.loadFailed}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : packages.length > 0 ? packages.map((skillPackage) => (
                <tr key={skillPackage.id}>
                  <td>
                    <button className="ea-text-button" type="button" onClick={() => setDetailPackage(skillPackage)}>
                      <strong>{skillPackage.name}</strong>
                    </button>
                    <small>{skillPackage.code} · {messages.version} {skillPackage.version}</small>
                  </td>
                  <td>
                    {skillPackage.categories.length > 0
                      ? skillPackage.categories.map(categoryName).join(', ')
                      : messages.uncategorized}
                  </td>
                  <td>
                    <span className={`ea-status-badge is-${skillPackage.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{packageStatusLabel(skillPackage.status, messages)}
                    </span>
                  </td>
                  <td>{visibilityLabel(skillPackage.visibility, messages)}</td>
                  <td><time dateTime={skillPackage.updatedAt}>{formatDate(skillPackage.updatedAt, locale)}</time></td>
                  <td className="ea-action-cell">
                    {skillPackage.status === 'deleted' ? null : (
                      <>
                        <button type="button" onClick={() => setDetailPackage(skillPackage)}>{messages.open}</button>
                        {skillPackage.status === 'active' ? (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void runStatus(skillPackage, 'disabled')}
                          >{messages.disable}</button>
                        ) : (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void runStatus(skillPackage, 'active')}
                          >{messages.enable}</button>
                        )}
                        <button
                          type="button"
                          className="is-danger"
                          disabled={actionBusy}
                          onClick={() => setPendingDelete(skillPackage)}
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
          pageSize={result?.pageSize ?? PAGE_SIZE}
          total={result?.total ?? 0}
          totalPages={totalPages}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
        />
      </section>
      {detailPackage ? (
        <PackageDetailDrawer
          skillPackage={detailPackage}
          service={service}
          messages={messages}
          locale={locale}
          onClose={() => setDetailPackage(null)}
        />
      ) : null}
      {pendingDelete ? (
        <DeletePackageDialog
          skillPackage={pendingDelete}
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

function TableState({ title, description, loading = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state">
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

function Pagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly loading: boolean;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
  readonly onPage: (page: number) => void;
}) {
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
        <small>· {formatNumber(pageSize)}</small>
      </span>
      <div className="ea-pagination-controls">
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
      </div>
    </div>
  );
}

function PackageDetailDrawer({ skillPackage, service, messages, locale, onClose }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [artifacts, setArtifacts] = useState<readonly EnterpriseSkillArtifact[] | null>(null);
  const [artifactsError, setArtifactsError] = useState<SkillsMessageIssue | null>(null);
  const [artifactsRevision, setArtifactsRevision] = useState(0);
  useDialogFocus(true, onClose, dialogRef, closeRef);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setArtifacts(null);
    setArtifactsError(null);
    void service.listArtifacts(skillPackage.id, controller.signal).then((next) => {
      if (current) setArtifacts(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setArtifactsError({ reason });
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [artifactsRevision, service, skillPackage.id]);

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
            <p className="ea-eyebrow">{messages.detailTitle}</p>
            <h2 id={titleId}>{skillPackage.name}</h2>
            <p>{skillPackage.code} · {messages.version} {skillPackage.version}</p>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <dl className="ea-detail-list">
            <div><dt>{messages.summary}</dt><dd>{skillPackage.summary || messages.notProvided}</dd></div>
            <div><dt>{messages.status}</dt><dd>{packageStatusLabel(skillPackage.status, messages)}</dd></div>
            <div><dt>{messages.visibility}</dt><dd>{visibilityLabel(skillPackage.visibility, messages)}</dd></div>
            <div>
              <dt>{messages.categories}</dt>
              <dd>
                {skillPackage.categories.length > 0
                  ? skillPackage.categories.join(', ')
                  : messages.uncategorized}
              </dd>
            </div>
            <div><dt>{messages.tags}</dt><dd>{skillPackage.tags.length > 0 ? skillPackage.tags.join(', ') : messages.notProvided}</dd></div>
            <div>
              <dt>{messages.allowedRoles}</dt>
              <dd>{skillPackage.allowedRoleCodes.length > 0 ? skillPackage.allowedRoleCodes.join(', ') : messages.notProvided}</dd>
            </div>
            <div><dt>{messages.owner}</dt><dd>{skillPackage.ownerUserId || messages.notProvided}</dd></div>
            <div><dt>{messages.createdAt}</dt><dd>{formatDate(skillPackage.createdAt, locale)}</dd></div>
            <div><dt>{messages.updatedAt}</dt><dd>{formatDate(skillPackage.updatedAt, locale)}</dd></div>
          </dl>
          <h3>{messages.artifacts}</h3>
          {artifactsError !== null ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.artifactsFailed}</p>
              <button className="ea-text-button" type="button" onClick={() => setArtifactsRevision((value) => value + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : artifacts === null ? (
            <p className="ea-panel-muted">{messages.artifactsLoading}</p>
          ) : artifacts.length === 0 ? (
            <p className="ea-panel-muted">{messages.artifactsEmpty}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table">
                <thead>
                  <tr>
                    <th>{messages.artifactVersion}</th>
                    <th>{messages.artifactStatus}</th>
                    <th>{messages.artifactInvocation}</th>
                    <th>{messages.artifactEntrypoint}</th>
                    <th>{messages.artifactCapabilities}</th>
                    <th>{messages.artifactPublishedAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {artifacts.map((artifact) => (
                    <tr key={artifact.id}>
                      <td>{artifact.versionLabel}</td>
                      <td>{artifactStatusLabel(artifact.status, messages)}</td>
                      <td>{invocationLabel(artifact.invocationKind, messages)}</td>
                      <td>{artifact.entrypoint}</td>
                      <td>{artifact.capabilityKeys.length > 0 ? artifact.capabilityKeys.join(', ') : messages.notProvided}</td>
                      <td>
                        {artifact.publishedAt === null
                          ? messages.notProvided
                          : <time dateTime={artifact.publishedAt}>{formatDate(artifact.publishedAt, locale)}</time>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </aside>
    </div>
  );
}

function DeletePackageDialog({ skillPackage, busy, messages, onClose, onConfirm }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly busy: boolean;
  readonly messages: SkillsMessages;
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
        <p><strong>{skillPackage.name}</strong></p>
        <p>{formatMessage(messages.deleteHint, { name: skillPackage.name })}</p>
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
