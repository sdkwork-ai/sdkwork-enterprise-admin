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
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsListQuery,
  type EnterpriseAdminSkillsPage,
  type EnterpriseAdminSkillsService,
  type EnterpriseSkillArtifact,
  type EnterpriseSkillArtifactCreateCommand,
  type EnterpriseSkillArtifactStatus,
  type EnterpriseSkillArtifactSourceInput,
  type EnterpriseFeaturedShelf,
  type EnterpriseFeaturedShelfUpsertCommand,
  type EnterpriseSkillCapability,
  type EnterpriseSkillCapabilityCreateCommand,
  type EnterpriseSkillCapabilityRiskLevel,
  type EnterpriseSkillCapabilityUpdateCommand,
  type EnterpriseSkillCategory,
  type EnterpriseSkillInvocationKind,
  type EnterpriseSkillPackage,
  type EnterpriseSkillPackageCreateCommand,
  type EnterpriseSkillPackageStatus,
  type EnterpriseSkillPackageUpdateCommand,
  type EnterpriseSkillPackageVisibility,
} from '../services/enterpriseAdminSkillsService.ts';
import { messagesFor, type SkillsLocale, type SkillsMessages } from '../i18n/manifest.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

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

type SkillsNotice =
  | 'enabledSuccess'
  | 'disabledSuccess'
  | 'deletedSuccess'
  | 'createdSuccess'
  | 'updatedSuccess'
  | 'createArtifactSuccess'
  | 'createdCapabilitySuccess'
  | 'updatedCapabilitySuccess'
  | 'createdShelfSuccess'
  | 'updatedShelfSuccess'
  | 'deletedShelfSuccess'
  | 'visibilitySavedSuccess';

type PackageDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly skillPackage: EnterpriseSkillPackage }
  | null;

type CapabilityDialogState =
  | { readonly kind: 'manage' }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly capability: EnterpriseSkillCapability }
  | null;

type ShelfDialogState =
  | { readonly kind: 'manage' }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly shelf: EnterpriseFeaturedShelf }
  | { readonly kind: 'delete'; readonly shelf: EnterpriseFeaturedShelf }
  | null;

type BulkConfirmState =
  | { readonly target: 'packages'; readonly status: 'active' | 'disabled' }
  | null;

function parseListInput(value: string): readonly string[] {
  return value.split(/[,;\n]/u).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}



export function AdminSkillsPage({ service, locale }: AdminSkillsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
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
  const [packageDialog, setPackageDialog] = useState<PackageDialogState>(null);
  const [capabilityDialog, setCapabilityDialog] = useState<CapabilityDialogState>(null);
  const [shelfDialog, setShelfDialog] = useState<ShelfDialogState>(null);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [pendingBulk, setPendingBulk] = useState<BulkConfirmState>(null);
  const [bulkNotice, setBulkNotice] = useState('');
  const [artifactFor, setArtifactFor] = useState<EnterpriseSkillPackage | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<SkillsMessageIssue | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const categoriesErrorMessage = issueMessage(categoriesError, messages);
  const packages = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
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
      pageSize,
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
  }, [categoryCode, debouncedKeyword, page, pageSize, revision, service]);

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

  const openPackageDialog = (next: PackageDialogState): void => {
    setFormError(null);
    setPackageDialog(next);
  };

  const openCapabilityDialog = (next: CapabilityDialogState): void => {
    setFormError(null);
    setCapabilityDialog(next);
  };

  const runFormMutation = async (
    action: () => Promise<void>,
    success: SkillsNotice,
    after?: () => void,
  ): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await action();
      setPackageDialog(null);
      setCapabilityDialog(null);
      setShelfDialog(null);
      setVisibilityOpen(false);
      setPendingBulk(null);
      setArtifactFor(null);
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

  const submitPackageForm = (values: PackageFormValues): void => {
    if (packageDialog === null) return;
    if (packageDialog.kind === 'create') {
      const command: EnterpriseSkillPackageCreateCommand = {
        skillKey: values.skillKey.trim(),
        code: values.code.trim(),
        displayName: values.displayName.trim(),
        status: values.status,
        visibility: values.visibility,
        featured: values.featured,
        tags: parseListInput(values.tags),
        allowedRoleCodes: parseListInput(values.allowedRoleCodes),
        ...(values.categories.length > 0 ? { categories: values.categories } : {}),
        ...(values.summary.trim().length > 0 ? { summary: values.summary.trim() } : {}),
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(values.sortWeight.trim().length > 0 ? { sortWeight: Number(values.sortWeight.trim()) } : {}),
        initialArtifact: artifactCommandFromValues(values.artifact),
      };
      void runFormMutation(() => service.createPackage(command).then(() => undefined), 'createdSuccess');
      return;
    }
    const command: EnterpriseSkillPackageUpdateCommand = {
      displayName: values.displayName.trim(),
      status: values.status,
      visibility: values.visibility,
      featured: values.featured,
      tags: parseListInput(values.tags),
      allowedRoleCodes: parseListInput(values.allowedRoleCodes),
      categories: values.categories,
      ...(values.summary.trim().length > 0 ? { summary: values.summary.trim() } : {}),
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(values.sortWeight.trim().length > 0 ? { sortWeight: Number(values.sortWeight.trim()) } : {}),
    };
    const target = packageDialog.skillPackage;
    void runFormMutation(() => service.updatePackage(target.id, command).then(() => undefined), 'updatedSuccess');
  };

  const submitArtifactForm = (values: ArtifactFormValues): void => {
    if (artifactFor === null) return;
    const target = artifactFor;
    void runFormMutation(
      () => service.createArtifact(target.id, artifactCommandFromValues(values)).then(() => undefined),
      'createArtifactSuccess',
      () => setDetailRevision((value) => value + 1),
    );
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
      const result = await service.setPackagesStatus(target.status);
      setBulkNotice(formatMessage(messages.bulkResult, {
        count: formatNumber(result.updatedCount),
        source: result.sourceStatus,
        target: result.targetStatus,
      }));
    }, 'updatedSuccess');
  };

  const submitCapabilityForm = (values: CapabilityFormValues): void => {
    if (capabilityDialog === null || capabilityDialog.kind === 'manage') return;
    if (capabilityDialog.kind === 'create') {
      const command: EnterpriseSkillCapabilityCreateCommand = {
        capabilityKey: values.capabilityKey.trim(),
        displayName: values.name.trim(),
        riskLevel: values.riskLevel,
        status: values.active ? 1 : 0,
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      };
      void runFormMutation(
        () => service.createCapability(command).then(() => undefined),
        'createdCapabilitySuccess',
        () => setCapabilityDialog({ kind: 'manage' }),
      );
      return;
    }
    const target = capabilityDialog.capability;
    const command: EnterpriseSkillCapabilityUpdateCommand = {
      displayName: values.name.trim(),
      riskLevel: values.riskLevel,
      status: values.active ? 1 : 0,
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    };
    void runFormMutation(
      () => service.updateCapability(target.id, command).then(() => undefined),
      'updatedCapabilitySuccess',
      () => setCapabilityDialog({ kind: 'manage' }),
    );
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
              {activeCategories.map((category) => (
                <option key={category.id} value={category.code}>
                  {category.parentId === null ? category.name : `— ${category.name}`}
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={() => openCapabilityDialog({ kind: 'manage' })}>{messages.manageCapabilities}</button>
          <button className="ea-button" type="button" onClick={() => openShelfDialog({ kind: 'manage' })}>{messages.manageFeaturedShelves}</button>
          <button className="ea-button" type="button" onClick={() => { setFormError(null); setVisibilityOpen(true); }}>{messages.visibilityPolicy}</button>
          {categoriesErrorMessage ? (
            <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>
              {messages.retryCategories}
            </button>
          ) : null}
          <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'packages', status: 'active' }); }}>{messages.bulkEnablePackages}</button>
          <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'packages', status: 'disabled' }); }}>{messages.bulkDisablePackages}</button>
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
          <button className="ea-button is-primary" type="button" onClick={() => openPackageDialog({ kind: 'create' })}>+ {messages.createPackage}</button>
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
              ) : packages.length > 0 ? packages.map((skillPackage) => (
                <tr key={skillPackage.id}>
                  <td>
                    <span className="ea-table-title">
                      <button className="ea-text-button" type="button" onClick={() => setDetailPackage(skillPackage)}>
                        <strong>{skillPackage.name}</strong>
                      </button>
                      <small title={skillPackage.code}>{messages.code} {skillPackage.code}</small>
                    </span>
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
                        <button type="button" disabled={actionBusy} onClick={() => openPackageDialog({ kind: 'edit', skillPackage })}>{messages.edit}</button>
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
      {detailPackage ? (
        <PackageDetailDrawer
          key={`${detailPackage.id}-${detailRevision}`}
          skillPackage={detailPackage}
          service={service}
          messages={messages}
          locale={locale}
          onClose={() => setDetailPackage(null)}
          onEdit={(skillPackage) => openPackageDialog({ kind: 'edit', skillPackage })}
          onAddArtifact={(skillPackage) => { setFormError(null); setArtifactFor(skillPackage); }}
        />
      ) : null}
      {packageDialog !== null ? (
        <SkillPackageFormDialog
          skillPackage={packageDialog.kind === 'edit' ? packageDialog.skillPackage : null}
          categories={categories}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPackageDialog(null); }}
          onSubmit={submitPackageForm}
        />
      ) : null}
      {artifactFor !== null ? (
        <SkillArtifactFormDialog
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setArtifactFor(null); }}
          onSubmit={submitArtifactForm}
        />
      ) : null}
      {capabilityDialog?.kind === 'manage' ? (
        <SkillCapabilitiesDialog
          service={service}
          messages={messages}
          busy={formBusy}
          onClose={() => { if (!formBusy) setCapabilityDialog(null); }}
          onCreate={() => openCapabilityDialog({ kind: 'create' })}
          onEdit={(capability) => openCapabilityDialog({ kind: 'edit', capability })}
        />
      ) : null}
      {capabilityDialog?.kind === 'create' || capabilityDialog?.kind === 'edit' ? (
        <SkillCapabilityFormDialog
          capability={capabilityDialog.kind === 'edit' ? capabilityDialog.capability : null}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setCapabilityDialog({ kind: 'manage' }); }}
          onSubmit={submitCapabilityForm}
        />
      ) : null}
      {shelfDialog?.kind === 'manage' ? (
        <SkillFeaturedShelvesDialog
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
        <SkillFeaturedShelfFormDialog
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
        <DeleteFeaturedShelfDialog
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
        <SkillVisibilityPolicyDialog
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
        <BulkStatusConfirmDialog
          title={messages.bulkConfirmTitle}
          hint={messages.bulkConfirmPackagesHint}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          messages={messages}
          onClose={() => { if (!formBusy) setPendingBulk(null); }}
          onConfirm={runBulkConfirm}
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
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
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

function PackageDetailDrawer({ skillPackage, service, messages, locale, onClose, onEdit, onAddArtifact }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
  readonly onClose: () => void;
  readonly onEdit: (skillPackage: EnterpriseSkillPackage) => void;
  readonly onAddArtifact: (skillPackage: EnterpriseSkillPackage) => void;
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
            <h2 id={titleId}>{skillPackage.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <dl className="ea-detail-list">
            <div><dt>{messages.code}</dt><dd>{skillPackage.code}</dd></div>
            <div><dt>{messages.skillKey}</dt><dd>{skillPackage.skillKey}</dd></div>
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
          <div className="ea-page-actions">
            <h3>{messages.artifacts}</h3>
            <button className="ea-button" type="button" onClick={() => onAddArtifact(skillPackage)}>+ {messages.addArtifact}</button>
          </div>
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
          <button className="ea-button is-primary" type="button" onClick={() => onEdit(skillPackage)}>{messages.editPackage}</button>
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

type ArtifactSourceKind = 'drive_directory' | 'drive_file' | 'git' | 'upload';

interface ArtifactFormValues {
  readonly versionLabel: string;
  readonly entrypoint: string;
  readonly invocationKind: EnterpriseSkillInvocationKind;
  readonly status: EnterpriseSkillArtifactStatus;
  readonly capabilityKeys: string;
  readonly sourceKind: ArtifactSourceKind;
  readonly driveUri: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly repositoryUrl: string;
  readonly repositoryPath: string;
  readonly gitRef: string;
  readonly storageKey: string;
}

const EMPTY_ARTIFACT_VALUES: ArtifactFormValues = {
  versionLabel: '',
  entrypoint: '',
  invocationKind: 'local-workflow',
  status: 'draft',
  capabilityKeys: '',
  sourceKind: 'drive_directory',
  driveUri: '',
  checksumSha256: '',
  sizeBytes: '',
  repositoryUrl: '',
  repositoryPath: '.',
  gitRef: '',
  storageKey: '',
};

const SKILL_KEY_PATTERN = /^skill\.[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/u;
const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;

function artifactValidationError(values: ArtifactFormValues, messages: SkillsMessages): string | null {
  if (values.versionLabel.trim().length === 0) return messages.requiredVersionLabel;
  if (values.entrypoint.trim().length === 0) return messages.requiredEntrypoint;
  if (values.sourceKind === 'drive_directory' || values.sourceKind === 'drive_file') {
    const driveUri = values.driveUri.trim();
    if (driveUri.length === 0) return messages.invalidDriveUri;
    if (!DRIVE_URI_PATTERN.test(driveUri)) return messages.invalidDriveUri;
  }
  if (values.sourceKind === 'drive_file' && !SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
  if (values.sourceKind === 'git') {
    const url = values.repositoryUrl.trim();
    if (url.length === 0 || !/^https:\/\/\S+$/u.test(url)) return messages.invalidRepositoryUrl;
    if (values.repositoryPath.trim().length === 0) return messages.requiredEntrypoint;
  }
  if (values.sourceKind === 'upload') {
    if (!/^[0-9a-f]{64}\.zip$/u.test(values.storageKey.trim())) return messages.invalidStorageKey;
    if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
    if (values.sizeBytes.trim().length === 0) return messages.requiredEntrypoint;
  }
  return null;
}

function artifactSourceFromValues(values: ArtifactFormValues): EnterpriseSkillArtifactSourceInput {
  switch (values.sourceKind) {
    case 'drive_file':
      return {
        kind: 'drive_file',
        driveUri: values.driveUri.trim(),
        checksumSha256: values.checksumSha256.trim(),
        ...(values.sizeBytes.trim().length > 0 ? { sizeBytes: values.sizeBytes.trim() } : {}),
      };
    case 'git':
      return {
        kind: 'git',
        repositoryUrl: values.repositoryUrl.trim(),
        repositoryPath: values.repositoryPath.trim(),
        ...(values.gitRef.trim().length > 0 ? { gitRef: values.gitRef.trim() } : {}),
      };
    case 'upload':
      return {
        kind: 'upload',
        storageKey: values.storageKey.trim(),
        checksumSha256: values.checksumSha256.trim(),
        sizeBytes: values.sizeBytes.trim(),
      };
    case 'drive_directory':
      return { kind: 'drive_directory', driveUri: values.driveUri.trim() };
  }
}

function artifactCommandFromValues(values: ArtifactFormValues): EnterpriseSkillArtifactCreateCommand {
  return {
    versionLabel: values.versionLabel.trim(),
    entrypoint: values.entrypoint.trim(),
    invocationKind: values.invocationKind,
    status: values.status,
    capabilityKeys: parseListInput(values.capabilityKeys),
    source: artifactSourceFromValues(values),
  };
}

interface PackageFormValues {
  readonly skillKey: string;
  readonly code: string;
  readonly displayName: string;
  readonly summary: string;
  readonly description: string;
  readonly categories: readonly string[];
  readonly tags: string;
  readonly allowedRoleCodes: string;
  readonly status: EnterpriseSkillPackageStatus;
  readonly visibility: EnterpriseSkillPackageVisibility;
  readonly featured: boolean;
  readonly sortWeight: string;
  readonly artifact: ArtifactFormValues;
}

interface CapabilityFormValues {
  readonly capabilityKey: string;
  readonly name: string;
  readonly description: string;
  readonly riskLevel: EnterpriseSkillCapabilityRiskLevel;
  readonly active: boolean;
}

function ArtifactFields({ values, update, messages, busy }: {
  readonly values: ArtifactFormValues;
  readonly update: (patch: Partial<ArtifactFormValues>) => void;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
}) {
  return (
    <>
      <div className="ea-form-grid">
        <label className="ea-form-field">
          <span>{messages.artifactVersion}</span>
          <input value={values.versionLabel} disabled={busy} onChange={(event) => update({ versionLabel: event.target.value })} />
        </label>
        <label className="ea-form-field">
          <span>{messages.artifactEntrypoint}</span>
          <input value={values.entrypoint} disabled={busy} onChange={(event) => update({ entrypoint: event.target.value })} />
        </label>
      </div>
      <div className="ea-form-grid">
        <label className="ea-form-field">
          <span>{messages.artifactInvocation}</span>
          <select value={values.invocationKind} disabled={busy} onChange={(event) => update({ invocationKind: event.target.value as EnterpriseSkillInvocationKind })}>
            <option value="local-workflow">{invocationLabel('local-workflow', messages)}</option>
            <option value="process-adapter">{invocationLabel('process-adapter', messages)}</option>
            <option value="mcp-tool">{invocationLabel('mcp-tool', messages)}</option>
            <option value="kernel-provider">{invocationLabel('kernel-provider', messages)}</option>
          </select>
        </label>
        <label className="ea-form-field">
          <span>{messages.artifactStatus}</span>
          <select value={values.status} disabled={busy} onChange={(event) => update({ status: event.target.value as EnterpriseSkillArtifactStatus })}>
            <option value="draft">{artifactStatusLabel('draft', messages)}</option>
            <option value="published">{artifactStatusLabel('published', messages)}</option>
            <option value="yanked">{artifactStatusLabel('yanked', messages)}</option>
          </select>
        </label>
      </div>
      <label className="ea-form-field">
        <span>{messages.capabilityKeysField}</span>
        <input value={values.capabilityKeys} disabled={busy} onChange={(event) => update({ capabilityKeys: event.target.value })} />
      </label>
      <label className="ea-form-field">
        <span>{messages.sourceKind}</span>
        <select value={values.sourceKind} disabled={busy} onChange={(event) => update({ sourceKind: event.target.value as ArtifactSourceKind })}>
          <option value="drive_directory">{messages.sourceDriveDirectory}</option>
          <option value="drive_file">{messages.sourceDriveFile}</option>
          <option value="git">{messages.sourceGit}</option>
          <option value="upload">{messages.sourceUpload}</option>
        </select>
      </label>
      {values.sourceKind === 'drive_directory' || values.sourceKind === 'drive_file' ? (
        <label className="ea-form-field">
          <span>{messages.driveUri}</span>
          <input value={values.driveUri} disabled={busy} onChange={(event) => update({ driveUri: event.target.value })} />
        </label>
      ) : null}
      {values.sourceKind === 'drive_file' || values.sourceKind === 'upload' ? (
        <label className="ea-form-field">
          <span>{messages.checksumSha256}</span>
          <input value={values.checksumSha256} disabled={busy} onChange={(event) => update({ checksumSha256: event.target.value })} />
        </label>
      ) : null}
      {values.sourceKind === 'drive_file' || values.sourceKind === 'upload' ? (
        <label className="ea-form-field">
          <span>{messages.sizeBytes}</span>
          <input value={values.sizeBytes} inputMode="numeric" disabled={busy} onChange={(event) => update({ sizeBytes: event.target.value })} />
        </label>
      ) : null}
      {values.sourceKind === 'git' ? (
        <>
          <label className="ea-form-field">
            <span>{messages.repositoryUrl}</span>
            <input value={values.repositoryUrl} disabled={busy} onChange={(event) => update({ repositoryUrl: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.repositoryPath}</span>
            <input value={values.repositoryPath} disabled={busy} onChange={(event) => update({ repositoryPath: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.gitRef}</span>
            <input value={values.gitRef} disabled={busy} onChange={(event) => update({ gitRef: event.target.value })} />
          </label>
        </>
      ) : null}
      {values.sourceKind === 'upload' ? (
        <label className="ea-form-field">
          <span>{messages.storageKey}</span>
          <input value={values.storageKey} disabled={busy} onChange={(event) => update({ storageKey: event.target.value })} />
        </label>
      ) : null}
    </>
  );
}

function SkillCategorySelect({ categories, selected, busy, messages, onChange }: {
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly selected: readonly string[];
  readonly busy: boolean;
  readonly messages: SkillsMessages;
  readonly onChange: (next: readonly string[]) => void;
}) {
  const labelId = useId();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const options = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );
  const nameByCode = useMemo(
    () => new Map(options.map((category) => [category.code, category.name])),
    [options],
  );
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current !== null && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);
  const toggle = (code: string, checked: boolean): void => {
    onChange(checked ? [...selected, code] : selected.filter((entry) => entry !== code));
  };
  const remove = (code: string): void => {
    onChange(selected.filter((entry) => entry !== code));
  };
  const selectedNames = selected.map((code) => nameByCode.get(code) ?? code);
  return (
    <div className="ea-form-field">
      <span id={labelId}>{messages.categories}</span>
      <div
        className="ea-multi-select"
        ref={rootRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selected.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={busy}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="ea-multi-select-trigger-text">{selected.length > 0 ? selectedNames.join(', ') : messages.categoryPlaceholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
        {open ? (
          <div id={panelId} className="ea-multi-select-panel" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length > 0 ? options.map((category) => (
              <label key={category.id} className="ea-multi-select-option" role="option" aria-selected={selected.includes(category.code)}>
                <input type="checkbox" checked={selected.includes(category.code)} disabled={busy} onChange={(event) => toggle(category.code, event.currentTarget.checked)} />
                <span>{category.name}</span>
              </label>
            )) : <p className="ea-multi-select-empty">{messages.noCategoriesAvailable}</p>}
          </div>
        ) : null}
      </div>
      {selected.length > 0 ? (
        <div className="ea-multi-select-tags">
          {selected.map((code) => (
            <span key={code} className="ea-multi-select-tag">
              <span>{nameByCode.get(code) ?? code}</span>
              <button type="button" aria-label={formatMessage(messages.removeCategory, { name: nameByCode.get(code) ?? code })} disabled={busy} onClick={() => remove(code)}>×</button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SkillPackageFormDialog({ skillPackage, categories, messages, busy, error, onClose, onSubmit }: {
  readonly skillPackage: EnterpriseSkillPackage | null;
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: PackageFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = skillPackage !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<PackageFormValues>(() => ({
    skillKey: skillPackage?.skillKey ?? '',
    code: skillPackage?.code ?? '',
    displayName: skillPackage?.name ?? '',
    summary: skillPackage?.summary ?? '',
    description: skillPackage?.description ?? '',
    categories: skillPackage?.categories ?? [],
    tags: skillPackage?.tags.join(', ') ?? '',
    allowedRoleCodes: skillPackage?.allowedRoleCodes.join(', ') ?? '',
    status: skillPackage?.status ?? 'draft',
    visibility: skillPackage?.visibility ?? 'organization',
    featured: skillPackage?.featured ?? false,
    sortWeight: skillPackage !== null ? String(skillPackage.sortWeight) : '',
    artifact: EMPTY_ARTIFACT_VALUES,
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<PackageFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const updateArtifact = (patch: Partial<ArtifactFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, artifact: { ...current.artifact, ...patch } }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const skillKey = values.skillKey.trim();
      if (skillKey.length === 0) { setFormError(messages.requiredSkillKey); return; }
      if (!SKILL_KEY_PATTERN.test(skillKey)) { setFormError(messages.invalidSkillKey); return; }
      if (values.code.trim().length === 0) { setFormError(messages.requiredCode); return; }
      const artifactError = artifactValidationError(values.artifact, messages);
      if (artifactError !== null) { setFormError(artifactError); return; }
    }
    if (values.displayName.trim().length === 0) { setFormError(messages.requiredDisplayName); return; }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editPackage : messages.createPackage}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.packageFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <section className="ea-form-section" aria-label={messages.basicInfo}>
              <h3 className="ea-form-section-title">{messages.basicInfo}</h3>
              {!editing ? (
                <div className="ea-form-grid">
                  <label className="ea-form-field">
                    <span>{messages.skillKey}</span>
                    <input value={values.skillKey} disabled={busy} onChange={(event) => update({ skillKey: event.target.value })} />
                    <small>{messages.skillKeyHint}</small>
                  </label>
                  <label className="ea-form-field">
                    <span>{messages.code}</span>
                    <input value={values.code} disabled={busy} onChange={(event) => update({ code: event.target.value })} />
                  </label>
                </div>
              ) : null}
              <label className="ea-form-field">
                <span>{messages.displayNameField}</span>
                <input value={values.displayName} disabled={busy} onChange={(event) => update({ displayName: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.summary}</span>
                <input value={values.summary} disabled={busy} onChange={(event) => update({ summary: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.descriptionField}</span>
                <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
              </label>
            </section>
            <section className="ea-form-section" aria-label={messages.classificationAndTags}>
              <h3 className="ea-form-section-title">{messages.classificationAndTags}</h3>
              <SkillCategorySelect categories={categories} selected={values.categories} busy={busy} messages={messages} onChange={(next) => update({ categories: next })} />
              <label className="ea-form-field">
                <span>{messages.tags}</span>
                <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.allowedRoles}</span>
                <input value={values.allowedRoleCodes} disabled={busy} onChange={(event) => update({ allowedRoleCodes: event.target.value })} />
              </label>
              <label className="ea-form-check">
                <input type="checkbox" checked={values.featured} disabled={busy} onChange={(event) => update({ featured: event.currentTarget.checked })} /> <span>{messages.featuredField}</span>
              </label>
            </section>
            <section className="ea-form-section" aria-label={messages.publishingSettings}>
              <h3 className="ea-form-section-title">{messages.publishingSettings}</h3>
              <div className="ea-form-grid">
                <label className="ea-form-field">
                  <span>{messages.status}</span>
                  <select value={values.status} disabled={busy} onChange={(event) => update({ status: event.target.value as EnterpriseSkillPackageStatus })}>
                    <option value="draft">{messages.statusDraft}</option>
                    <option value="active">{messages.statusActive}</option>
                    <option value="disabled">{messages.statusDisabled}</option>
                    <option value="archived">{messages.statusArchived}</option>
                    <option value="deleted">{messages.statusDeleted}</option>
                  </select>
                </label>
                <label className="ea-form-field">
                  <span>{messages.visibility}</span>
                  <select value={values.visibility} disabled={busy} onChange={(event) => update({ visibility: event.target.value as EnterpriseSkillPackageVisibility })}>
                    <option value="private">{messages.visibilityPrivate}</option>
                    <option value="tenant">{messages.visibilityTenant}</option>
                    <option value="organization">{messages.visibilityOrganization}</option>
                    <option value="public">{messages.visibilityPublic}</option>
                  </select>
                </label>
              </div>
              <label className="ea-form-field">
                <span>{messages.sortWeightField}</span>
                <input value={values.sortWeight} inputMode="numeric" disabled={busy} onChange={(event) => update({ sortWeight: event.target.value })} />
              </label>
            </section>
            {!editing ? (
              <section className="ea-form-section" aria-label={messages.initialArtifactTitle}>
                <h3 className="ea-form-section-title">{messages.initialArtifactTitle}</h3>
                <ArtifactFields values={values.artifact} update={updateArtifact} messages={messages} busy={busy} />
              </section>
            ) : null}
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

function SkillArtifactFormDialog({ messages, busy, error, onClose, onSubmit }: {
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: ArtifactFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<ArtifactFormValues>(EMPTY_ARTIFACT_VALUES);
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<ArtifactFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const validation = artifactValidationError(values, messages);
    if (validation !== null) { setFormError(validation); return; }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.addArtifact}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.artifactFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <ArtifactFields values={values} update={update} messages={messages} busy={busy} />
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

function SkillCapabilitiesDialog({ service, messages, busy, onClose, onCreate, onEdit }: {
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (capability: EnterpriseSkillCapability) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [capabilities, setCapabilities] = useState<readonly EnterpriseSkillCapability[] | null>(null);
  const [loadError, setLoadError] = useState<SkillsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setCapabilities(null);
    setLoadError(null);
    void service.listCapabilities(controller.signal).then((next) => {
      if (current) setCapabilities(next);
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
            <h2 id={titleId}>{messages.manageCapabilities}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.capabilityFormHint}</p>
          <div className="ea-page-actions">
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createCapability}</button>
          </div>
          {loadError !== null ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.capabilitiesFailed} {issueMessage(loadError, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : capabilities === null ? (
            <p className="ea-panel-muted">{messages.capabilitiesLoading}</p>
          ) : capabilities.length === 0 ? (
            <p className="ea-panel-muted">{messages.capabilitiesEmpty}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table">
                <thead>
                  <tr>
                    <th>{messages.displayNameField}</th>
                    <th>{messages.capabilityKey}</th>
                    <th>{messages.riskLevel}</th>
                    <th>{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {capabilities.map((capability) => (
                    <tr key={capability.id}>
                      <td><span className="ea-table-title">{capability.name}{capability.active ? null : <small>{messages.statusDisabled}</small>}</span></td>
                      <td>{capability.capabilityKey}</td>
                      <td>{capability.riskLevel === 'privileged' ? messages.riskPrivileged : capability.riskLevel === 'sensitive' ? messages.riskSensitive : messages.riskStandard}</td>
                      <td className="ea-action-cell">
                        <button type="button" disabled={busy} onClick={() => onEdit(capability)}>{messages.edit}</button>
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

function SkillCapabilityFormDialog({ capability, messages, busy, error, onClose, onSubmit }: {
  readonly capability: EnterpriseSkillCapability | null;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: CapabilityFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = capability !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<CapabilityFormValues>(() => ({
    capabilityKey: capability?.capabilityKey ?? '',
    name: capability?.name ?? '',
    description: capability?.description ?? '',
    riskLevel: capability?.riskLevel ?? 'standard',
    active: capability?.active ?? true,
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<CapabilityFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const key = values.capabilityKey.trim();
      if (key.length === 0) { setFormError(messages.requiredCode); return; }
      if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/u.test(key)) { setFormError(messages.capabilityKeyHint); return; }
    }
    if (values.name.trim().length === 0) { setFormError(messages.requiredDisplayName); return; }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editCapability : messages.createCapability}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.capabilityFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.capabilityKey}</span>
                <input value={values.capabilityKey} disabled={busy} onChange={(event) => update({ capabilityKey: event.target.value })} />
                <small>{messages.capabilityKeyHint}</small>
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
            <label className="ea-form-field">
              <span>{messages.riskLevel}</span>
              <select value={values.riskLevel} disabled={busy} onChange={(event) => update({ riskLevel: event.target.value as EnterpriseSkillCapabilityRiskLevel })}>
                <option value="standard">{messages.riskStandard}</option>
                <option value="sensitive">{messages.riskSensitive}</option>
                <option value="privileged">{messages.riskPrivileged}</option>
              </select>
            </label>
            <label className="ea-form-check">
              <input type="checkbox" checked={values.active} disabled={busy} onChange={(event) => update({ active: event.currentTarget.checked })} /> <span>{messages.activeField}</span>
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

function BulkStatusConfirmDialog({ title, hint, busy, error, messages, onClose, onConfirm }: {
  readonly title: string;
  readonly hint: string;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: SkillsMessages;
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

function SkillFeaturedShelvesDialog({ service, messages, busy, onClose, onCreate, onEdit, onDelete }: {
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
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
  const [loadError, setLoadError] = useState<SkillsMessageIssue | null>(null);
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

interface ShelfMemberFormValue {
  readonly itemKey: string;
  readonly installWithCollection: boolean;
}

function SkillFeaturedShelfFormDialog({ shelf, service, messages, busy, error, onClose, onSubmit }: {
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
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
  const [visibility, setVisibility] = useState<EnterpriseSkillPackageVisibility>(shelf?.visibility ?? 'organization');
  const [allowedRoleCodes, setAllowedRoleCodes] = useState(shelf?.allowedRoleCodes.join(', ') ?? '');
  const [members, setMembers] = useState<readonly ShelfMemberFormValue[]>(
    shelf !== null && shelf.items.length > 0
      ? shelf.items.map((item) => ({ itemKey: item.itemKey, installWithCollection: item.installWithCollection }))
      : [{ itemKey: '', installWithCollection: true }],
  );
  const [options, setOptions] = useState<readonly EnterpriseSkillPackage[] | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void (async (): Promise<void> => {
      try {
        const collected: EnterpriseSkillPackage[] = [];
        for (let page = 1; page <= 5; page += 1) {
          const result = await service.listPackages({ page, pageSize: 200, signal: controller.signal });
          collected.push(...result.items.filter((entry) => entry.packageKey.length > 0));
          if (collected.length >= result.total || result.items.length === 0) break;
        }
        if (current) setOptions(collected);
      } catch (reason) {
        if (current && !controller.signal.aborted) setOptionsError(skillsFailure(reason, messages));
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
      visibility,
      allowedRoleCodes: parseListInput(allowedRoleCodes),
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
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.visibility}</span>
                <select value={visibility} disabled={busy} onChange={(event) => setVisibility(event.target.value as EnterpriseSkillPackageVisibility)}>
                  <option value="private">{messages.visibilityPrivate}</option>
                  <option value="tenant">{messages.visibilityTenant}</option>
                  <option value="organization">{messages.visibilityOrganization}</option>
                  <option value="public">{messages.visibilityPublic}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.shelfArtworkUrl}</span>
                <input value={artworkUrl} disabled={busy} onChange={(event) => setArtworkUrl(event.target.value)} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={allowedRoleCodes} disabled={busy} onChange={(event) => setAllowedRoleCodes(event.target.value)} />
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
                      <option key={entry.id} value={entry.packageKey}>{entry.name} · {entry.packageKey}</option>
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

function DeleteFeaturedShelfDialog({ shelf, busy, messages, error, onClose, onConfirm }: {
  readonly shelf: EnterpriseFeaturedShelf;
  readonly busy: boolean;
  readonly messages: SkillsMessages;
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

function SkillVisibilityPolicyDialog({ service, messages, busy, error, onClose, onSubmit }: {
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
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
      if (current && !controller.signal.aborted) setLoadError(skillsFailure(reason, messages));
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
              <label className="ea-form-check">
                <input type="checkbox" checked={enabled ?? false} disabled={busy} onChange={(event) => setEnabled(event.currentTarget.checked)} /> <span>{messages.roleRestrictionEnabled}</span>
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
