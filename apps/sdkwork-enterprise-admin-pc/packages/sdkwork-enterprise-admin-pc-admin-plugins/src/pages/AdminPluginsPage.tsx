import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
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
  type EnterprisePluginCategoryCreateCommand,
  type EnterprisePluginCategoryLifecycleStatus,
  type EnterprisePluginCategoryMoveDirection,
  type EnterprisePluginCategoryUpdateCommand,
  type EnterprisePluginCreateCommand,
  type EnterprisePluginImplementationType,
  type EnterprisePluginLifecycleStatus,
  type EnterprisePluginUpdateCommand,
  type EnterprisePluginVisibility,
  type EnterpriseVisibilityPolicy,
} from '../services/enterpriseAdminPluginsService.ts';
import { messagesFor, type PluginsLocale, type PluginsMessages } from '../i18n/manifest.ts';
import './plugins.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface AdminPluginsPageProps {
  readonly service: EnterpriseAdminPluginsService;
  readonly locale: PluginsLocale;
}

/**
 * Top-level plugin-management surfaces, mirroring the experts page IA:
 * client preview, the plugin list, featured shelves, category management,
 * distribution (visibility) policies, and usage statistics.
 */
type PluginsTopTab = 'preview' | 'plugins' | 'featured' | 'categories' | 'policies' | 'stats';
const PLUGINS_TOP_TABS: readonly PluginsTopTab[] = [
  'preview',
  'plugins',
  'featured',
  'categories',
  'policies',
  'stats',
];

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

/** Localized category display name; an empty English name falls back to the default-locale name. */
export function pluginCategoryDisplayName(category: EnterprisePluginCategory, locale: PluginsLocale): string {
  const english = category.nameLocales['en-US']?.trim() ?? '';
  return locale === 'en-US' && english.length > 0 ? english : category.name;
}

export function pluginCategoryLabel(
  categories: readonly EnterprisePluginCategory[],
  code: string | null,
  messages: PluginsMessages,
  locale: PluginsLocale,
): string {
  if (code === null || code.length === 0) return messages.uncategorized;
  const category = categories.find((entry) => entry.categoryCode === code);
  return category === undefined ? code : pluginCategoryDisplayName(category, locale);
}

/**
 * Stable avatar hue for one plugin, hashed from its plugin key so the same
 * plugin always renders in the same tint while different plugins get
 * independent tints. The image itself is the plugin's own served icon when
 * the catalog publishes one; no shared placeholder identity is substituted.
 */
export function pluginAvatarHue(seed: string): number {
  let hash = 5381;
  for (let index = 0; index < seed.length; index += 1) {
    hash = ((hash << 5) + hash + seed.charCodeAt(index)) >>> 0;
  }
  return hash % 360;
}

/**
 * One plugin's independent avatar: the served `iconUrl` verbatim when the
 * owning catalog publishes one, otherwise the plugin's own name initial.
 * Enlarged relative to the plain table text it replaces; the detail drawer
 * renders the `large` variant.
 */
export function PluginAvatar({ plugin, large = false }: {
  readonly plugin: Pick<EnterprisePlugin, 'pluginKey' | 'name' | 'iconUrl'>;
  readonly large?: boolean;
}) {
  const style = { '--ea-plugin-avatar-hue': String(pluginAvatarHue(plugin.pluginKey)) } as CSSProperties;
  const initial = Array.from(plugin.name.trim())[0];
  return (
    <span
      className={`ea-plugins-avatar${large ? ' is-large' : ''}`}
      data-plugin-key={plugin.pluginKey}
      style={style}
      aria-hidden="true"
    >
      {plugin.iconUrl !== null && plugin.iconUrl.length > 0 ? (
        <img src={plugin.iconUrl} alt="" />
      ) : (
        <span className="ea-plugins-avatar-glyph is-initials">{initial === undefined ? '?' : initial.toUpperCase()}</span>
      )}
    </span>
  );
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
  | 'visibilitySavedSuccess'
  | 'createdCategorySuccess'
  | 'updatedCategorySuccess'
  | 'deletedCategorySuccess'
  | 'movedCategorySuccess';

type PluginDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly plugin: EnterprisePlugin }
  | null;

type ShelfDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly shelf: EnterpriseFeaturedShelf }
  | { readonly kind: 'delete'; readonly shelf: EnterpriseFeaturedShelf }
  | null;

type CategoryDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly category: EnterprisePluginCategory }
  | null;

type BulkConfirmState =
  | { readonly target: 'plugins'; readonly status: 'active' | 'disabled' }
  | { readonly target: 'categories'; readonly status: 'active' | 'disabled' }
  | null;

function parseListInput(value: string): readonly string[] {
  return value.split(/[,;\n]/u).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

export function AdminPluginsPage({ service, locale }: AdminPluginsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [activeTopTab, setActiveTopTab] = useState<PluginsTopTab>('plugins');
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
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<PluginsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [detailPlugin, setDetailPlugin] = useState<EnterprisePlugin | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterprisePlugin | null>(null);
  const [pendingCategoryDelete, setPendingCategoryDelete] = useState<EnterprisePluginCategory | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [pluginDialog, setPluginDialog] = useState<PluginDialogState>(null);
  const [shelfDialog, setShelfDialog] = useState<ShelfDialogState>(null);
  const [categoryDialog, setCategoryDialog] = useState<CategoryDialogState>(null);
  const [pendingBulk, setPendingBulk] = useState<BulkConfirmState>(null);
  const [bulkNotice, setBulkNotice] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<PluginsMessageIssue | null>(null);
  const [featuredShelves, setFeaturedShelves] = useState<readonly EnterpriseFeaturedShelf[]>([]);
  const [featuredShelvesLoading, setFeaturedShelvesLoading] = useState(false);
  const [featuredShelvesError, setFeaturedShelvesError] = useState<PluginsMessageIssue | null>(null);
  const [featuredRevision, setFeaturedRevision] = useState(0);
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
    (code: string | null): string => pluginCategoryLabel(sortedCategories, code, messages, locale),
    [sortedCategories, messages, locale],
  );
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const reloadFeaturedShelves = useCallback((): void => setFeaturedRevision((value) => value + 1), []);

  /** WAI-ARIA tab strip: arrows move focus and selection together, roving tabindex. */
  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    if (current < 0) return;
    const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
        : event.key === 'Home' ? 0 : tabs.length - 1;
    tabs[next]?.focus();
    tabs[next]?.click();
  };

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
      if (current && !controller.signal.aborted) setCategoriesLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [categoryRevision, service]);

  // Featured shelves feed both the client preview and the featured tab, so
  // they load lazily the first time either surface is shown (and reload
  // after every shelf mutation through featuredRevision).
  useEffect(() => {
    if (activeTopTab !== 'preview' && activeTopTab !== 'featured') return;
    const controller = new AbortController();
    let current = true;
    setFeaturedShelvesLoading(true);
    setFeaturedShelvesError(null);
    void service.listFeaturedShelves(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setFeaturedShelves(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setFeaturedShelvesError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setFeaturedShelvesLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [activeTopTab, featuredRevision, service]);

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
      setCategoryDialog(null);
      setPendingCategoryDelete(null);
      setPendingBulk(null);
      setNotice(success);
      after?.();
      refresh();
      setCategoryRevision((value) => value + 1);
      reloadFeaturedShelves();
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
    if (shelfDialog === null || shelfDialog.kind === 'delete') return;
    const success = shelfDialog.kind === 'create' ? 'createdShelfSuccess' : 'updatedShelfSuccess';
    void runFormMutation(() => service.upsertFeaturedShelf(command).then(() => undefined), success);
  };

  const submitCategoryForm = (values: PluginCategoryFormValues): void => {
    if (categoryDialog === null) return;
    const nameLocales = values.nameEn.trim().length > 0 ? { 'en-US': values.nameEn.trim() } : undefined;
    const sortOrder = values.sortOrder.trim().length > 0 ? Number(values.sortOrder.trim()) : undefined;
    if (categoryDialog.kind === 'create') {
      const command: EnterprisePluginCategoryCreateCommand = {
        categoryCode: values.categoryCode.trim(),
        name: values.name.trim(),
        tags: parseListInput(values.tags),
        lifecycleStatus: values.lifecycleStatus,
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(nameLocales !== undefined ? { nameLocales } : {}),
        ...(values.parentId.length > 0 && values.parentId !== '0' ? { parentId: values.parentId } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
        ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : {}),
      };
      void runFormMutation(() => service.createCategory(command).then(() => undefined), 'createdCategorySuccess');
      return;
    }
    const target = categoryDialog.category;
    const command: EnterprisePluginCategoryUpdateCommand = {
      name: values.name.trim(),
      tags: parseListInput(values.tags),
      lifecycleStatus: values.lifecycleStatus,
      parentId: values.parentId.length > 0 ? values.parentId : '0',
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(nameLocales !== undefined ? { nameLocales } : {}),
      ...(sortOrder !== undefined ? { sortOrder } : {}),
      ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : {}),
    };
    void runFormMutation(() => service.updateCategory(target.categoryCode, command).then(() => undefined), 'updatedCategorySuccess');
  };

  const runCategoryMove = (category: EnterprisePluginCategory, direction: EnterprisePluginCategoryMoveDirection): void => {
    setFormError(null);
    void runFormMutation(() => service.moveCategory(category.categoryCode, direction), 'movedCategorySuccess');
  };

  const runCategoryToggleStatus = (category: EnterprisePluginCategory): void => {
    setFormError(null);
    const targetStatus = category.lifecycleStatus === 'active' ? 'disabled' : 'active';
    void runFormMutation(
      () => service.updateCategory(category.categoryCode, { lifecycleStatus: targetStatus }).then(() => undefined),
      'updatedCategorySuccess',
    );
  };

  const runBulkConfirm = (): void => {
    if (pendingBulk === null) return;
    const target = pendingBulk;
    void runFormMutation(async () => {
      const bulkResult = target.target === 'plugins'
        ? await service.setPluginsStatus(target.status, categoryCode.length > 0 ? categoryCode : undefined)
        : await service.setCategoriesStatus(target.status);
      setBulkNotice(formatMessage(messages.bulkResult, {
        count: formatNumber(bulkResult.updatedCount),
        source: bulkResult.sourceStatus,
        target: bulkResult.targetStatus,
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

  const topTabLabel = (tab: PluginsTopTab): string => {
    switch (tab) {
      case 'preview': return messages.clientPreviewTab;
      case 'plugins': return messages.pluginListTab;
      case 'featured': return messages.featuredTab;
      case 'categories': return messages.categoriesTab;
      case 'policies': return messages.distributionPoliciesTab;
      case 'stats': return messages.usageStatsTab;
    }
  };

  const viewPluginsInCategory = (code: string): void => {
    setCategoryCode(code);
    setPage(1);
    setActiveTopTab('plugins');
  };

  const metrics = [
    { label: messages.total, value: result?.total ?? 0 },
    { label: messages.featuredOnPage, value: plugins.filter((item) => item.featured).length },
    { label: messages.statusActive, value: plugins.filter((item) => item.status === 'active').length },
    { label: messages.statusDraft, value: plugins.filter((item) => item.status === 'draft').length },
  ];
  const filtersActive = debouncedKeyword.length > 0 || categoryCode.length > 0;
  const featuredShelvesErrorMessage = featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : '';

  return (
    <div className="ea-page-stack ea-plugins-page">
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
      {formError !== null && pluginDialog === null && shelfDialog === null && categoryDialog === null && pendingCategoryDelete === null && pendingBulk === null ? (
        <div className="ea-message is-error" role="alert">
          <p>{issueMessage(formError, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setFormError(null)}>{messages.close}</button>
        </div>
      ) : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {PLUGINS_TOP_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-plugins-toptab-${tab}`}
            className={`ea-tab${activeTopTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTopTab === tab ? 0 : -1}
            aria-selected={activeTopTab === tab}
            aria-controls={`ea-plugins-toppanel-${tab}`}
            onClick={() => setActiveTopTab(tab)}
          >
            {tab === 'plugins'
              ? `${messages.pluginListTab} (${formatNumber(result?.total ?? 0)})`
              : tab === 'categories'
                ? `${messages.categoriesTab} (${formatNumber(sortedCategories.length)})`
                : topTabLabel(tab)}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {activeTopTab === 'plugins' ? (
            <button className="ea-button is-primary" type="button" onClick={() => openPluginDialog({ kind: 'create' })}>+ {messages.createPlugin}</button>
          ) : null}
        </div>
      </div>
      {activeTopTab === 'preview' ? (
        <section id="ea-plugins-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-preview">
          <PluginsPreviewPanel
            service={service}
            categories={sortedCategories}
            shelves={featuredShelves}
            shelvesLoading={featuredShelvesLoading}
            shelvesError={featuredShelvesErrorMessage}
            onRetryShelves={reloadFeaturedShelves}
            messages={messages}
            locale={locale}
            onOpenPlugin={setDetailPlugin}
          />
        </section>
      ) : null}
      {activeTopTab === 'plugins' ? (
        <section id="ea-plugins-toppanel-plugins" role="tabpanel" aria-labelledby="ea-plugins-toptab-plugins">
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
            <p className="ea-plugins-manage-intro">{messages.pluginsManageIntro}</p>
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
                      {category.parentId === '0' ? pluginCategoryDisplayName(category, locale) : `— ${pluginCategoryDisplayName(category, locale)}`}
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
              <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'plugins', status: 'active' }); }}>{messages.bulkEnablePlugins}</button>
              <button className="ea-button" type="button" disabled={loading} onClick={() => { setFormError(null); setPendingBulk({ target: 'plugins', status: 'disabled' }); }}>{messages.bulkDisablePlugins}</button>
              <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
            </div>
            <div className="ea-table-scroll">
              <table className="ea-table ea-plugins-table">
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
                        <span className="ea-plugins-identity">
                          <PluginAvatar plugin={plugin} />
                          <span className="ea-plugins-name">
                            <button className="ea-text-button" type="button" onClick={() => setDetailPlugin(plugin)}>
                              <strong>{plugin.name}</strong>
                            </button>
                            <small title={plugin.pluginKey}>{plugin.pluginKey} · {plugin.versionLabel.length > 0 ? `${messages.version} ${plugin.versionLabel}` : messages.notProvided}</small>
                          </span>
                        </span>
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
        </section>
      ) : null}
      {activeTopTab === 'featured' ? (
        <section id="ea-plugins-toppanel-featured" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-featured">
          <FeaturedPluginsPanel
            shelves={featuredShelves}
            loading={featuredShelvesLoading}
            error={featuredShelvesErrorMessage}
            messages={messages}
            onRetry={reloadFeaturedShelves}
            onCreate={() => openShelfDialog({ kind: 'create' })}
            onEdit={(shelf) => openShelfDialog({ kind: 'edit', shelf })}
            onDelete={(shelf) => openShelfDialog({ kind: 'delete', shelf })}
          />
        </section>
      ) : null}
      {activeTopTab === 'categories' ? (
        <section id="ea-plugins-toppanel-categories" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-categories">
          <CategoriesPanel
            categories={sortedCategories}
            loading={categoriesLoading}
            error={categoriesErrorMessage}
            messages={messages}
            locale={locale}
            busy={formBusy}
            onRetry={() => setCategoryRevision((value) => value + 1)}
            onCreate={() => { setFormError(null); setCategoryDialog({ kind: 'create' }); }}
            onEdit={(category) => { setFormError(null); setCategoryDialog({ kind: 'edit', category }); }}
            onDelete={(category) => { setFormError(null); setPendingCategoryDelete(category); }}
            onMove={runCategoryMove}
            onToggleStatus={runCategoryToggleStatus}
            onViewPlugins={viewPluginsInCategory}
            onBulkEnable={() => { setFormError(null); setPendingBulk({ target: 'categories', status: 'active' }); }}
            onBulkDisable={() => { setFormError(null); setPendingBulk({ target: 'categories', status: 'disabled' }); }}
          />
        </section>
      ) : null}
      {activeTopTab === 'policies' ? (
        <section id="ea-plugins-toppanel-policies" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-policies">
          <DistributionPoliciesPanel
            service={service}
            messages={messages}
            locale={locale}
            onSaved={() => setNotice('visibilitySavedSuccess')}
          />
        </section>
      ) : null}
      {activeTopTab === 'stats' ? (
        <section id="ea-plugins-toppanel-stats" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-stats">
          <UsageStatsPanel
            service={service}
            categories={sortedCategories}
            messages={messages}
            locale={locale}
            onOpenPlugin={setDetailPlugin}
          />
        </section>
      ) : null}
      {detailPlugin ? (
        <PluginDetailDrawer
          plugin={detailPlugin}
          categoryLabel={categoryName(detailPlugin.categoryCode)}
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
          locale={locale}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPluginDialog(null); }}
          onSubmit={submitPluginForm}
        />
      ) : null}
      {categoryDialog !== null ? (
        <PluginCategoryFormDialog
          category={categoryDialog.kind === 'edit' ? categoryDialog.category : null}
          categories={sortedCategories}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setCategoryDialog(null); }}
          onSubmit={submitCategoryForm}
        />
      ) : null}
      {shelfDialog?.kind === 'create' || shelfDialog?.kind === 'edit' ? (
        <PluginFeaturedShelfFormDialog
          shelf={shelfDialog.kind === 'edit' ? shelfDialog.shelf : null}
          service={service}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeletePluginFeaturedShelfDialog
          shelf={shelfDialog.shelf}
          busy={formBusy}
          messages={messages}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onConfirm={() => {
            const target = shelfDialog.shelf;
            void runFormMutation(() => service.deleteFeaturedShelf(target.shelfCode), 'deletedShelfSuccess');
          }}
        />
      ) : null}
      {pendingCategoryDelete ? (
        <DeletePluginCategoryDialog
          category={pendingCategoryDelete}
          busy={formBusy}
          messages={messages}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPendingCategoryDelete(null); }}
          onConfirm={() => {
            const target = pendingCategoryDelete;
            void runFormMutation(() => service.deleteCategory(target.categoryCode), 'deletedCategorySuccess');
          }}
        />
      ) : null}
      {pendingBulk !== null ? (
        <BulkPluginConfirmDialog
          title={messages.bulkConfirmTitle}
          hint={pendingBulk.target === 'plugins' ? messages.bulkConfirmPluginsHint : messages.bulkConfirmCategoriesHint}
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

/**
 * Client preview surface: renders the member-facing grouping from the live
 * catalog — featured shelves on top, then the selected category's plugins.
 * Every name, description, and shelf shown here is served by the owning
 * plugins module; the panel is presentation only and writes nothing.
 */
function PluginsPreviewPanel({ service, categories, shelves, shelvesLoading, shelvesError, onRetryShelves, messages, locale, onOpenPlugin }: {
  readonly service: EnterpriseAdminPluginsService;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly shelves: readonly EnterpriseFeaturedShelf[];
  readonly shelvesLoading: boolean;
  readonly shelvesError: string;
  readonly onRetryShelves: () => void;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onOpenPlugin: (plugin: EnterprisePlugin) => void;
}) {
  const [selectedCode, setSelectedCode] = useState('');
  const [items, setItems] = useState<readonly EnterprisePlugin[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listPlugins({
      page: 1,
      pageSize: 12,
      signal: controller.signal,
      ...(selectedCode.length > 0 ? { categoryCode: selectedCode } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setItems(next.items);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, selectedCode, service]);

  return (
    <div className="ea-plugins-panel-body">
      <p className="ea-plugins-manage-intro">{messages.previewHint}</p>
      {shelvesLoading ? (
        <p className="ea-panel-muted" role="status">{messages.loading}</p>
      ) : shelvesError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.loadFailed} {shelvesError}</p>
          <button className="ea-text-button" type="button" onClick={onRetryShelves}>{messages.retry}</button>
        </div>
      ) : shelves.length > 0 ? (
        <>
          <h3 className="ea-plugins-section-title">{messages.previewFeaturedTitle}</h3>
          <div className="ea-plugins-shelf-cards">
            {shelves.map((shelf) => (
              <article className="ea-plugins-shelf-card" key={shelf.shelfCode}>
                <strong>{shelf.title}</strong>
                {shelf.description.length > 0 ? <p>{shelf.description}</p> : null}
                <small>{formatMessage(messages.shelfMemberCount, { count: shelf.items.length })}</small>
              </article>
            ))}
          </div>
        </>
      ) : null}
      <div className="ea-plugins-preview-chips" role="group" aria-label={messages.category}>
        <button
          type="button"
          aria-pressed={selectedCode.length === 0}
          className={`ea-plugins-preview-chip${selectedCode.length === 0 ? ' is-active' : ''}`}
          onClick={() => setSelectedCode('')}
        >
          {messages.allCategories}
        </button>
        {categories.map((category) => (
          <button
            key={category.categoryCode}
            type="button"
            aria-pressed={selectedCode === category.categoryCode}
            className={`ea-plugins-preview-chip${selectedCode === category.categoryCode ? ' is-active' : ''}`}
            onClick={() => setSelectedCode(category.categoryCode)}
          >
            {pluginCategoryDisplayName(category, locale)}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="ea-plugins-state"><p role="status">{messages.loading}</p></div>
      ) : error !== null ? (
        <div className="ea-plugins-state is-error" role="alert">
          <p>{messages.loadFailed} {issueMessage(error, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : items.length === 0 ? (
        <div className="ea-plugins-state"><p>{messages.previewEmpty}</p></div>
      ) : (
        <div className="ea-plugins-preview-grid">
          {items.map((plugin) => (
            <article className="ea-plugins-preview-card" key={plugin.id}>
              <span className="ea-plugins-identity">
                <PluginAvatar plugin={plugin} />
                <button className="ea-text-button" type="button" onClick={() => onOpenPlugin(plugin)}>
                  <strong>{plugin.name}</strong>
                </button>
              </span>
              <p>{plugin.description || messages.notProvided}</p>
              <small>{pluginCategoryLabel(categories, plugin.categoryCode, messages, locale)} · {plugin.versionLabel.length > 0 ? `${messages.version} ${plugin.versionLabel}` : messages.notProvided}</small>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Featured-plugin management surface: a client-effect preview of the live
 * shelves plus the shelf list. Creating, editing, and deleting shelves
 * reuse the shelf dialogs against `pluginsAdmin.featuredShelves.*`.
 */
function FeaturedPluginsPanel({ shelves, loading, error, messages, onRetry, onCreate, onEdit, onDelete }: {
  readonly shelves: readonly EnterpriseFeaturedShelf[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: PluginsMessages;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (shelf: EnterpriseFeaturedShelf) => void;
  readonly onDelete: (shelf: EnterpriseFeaturedShelf) => void;
}) {
  return (
    <div className="ea-plugins-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-plugins-panel-title">
          <h3>{messages.featuredTab}</h3>
          <p>{messages.featuredHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button is-primary" type="button" onClick={onCreate}>+ {messages.createFeaturedShelf}</button>
      </div>
      {loading ? (
        <div className="ea-plugins-state"><p role="status">{messages.loading}</p></div>
      ) : error.length > 0 ? (
        <div className="ea-plugins-state is-error" role="alert">
          <p>{messages.loadFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : shelves.length === 0 ? (
        <div className="ea-plugins-state"><p>{messages.emptyShelves}</p></div>
      ) : (
        <>
          <div className="ea-plugins-shelf-cards">
            {shelves.map((shelf) => (
              <article className="ea-plugins-shelf-card" key={shelf.shelfCode}>
                <strong>{shelf.title}</strong>
                {shelf.description.length > 0 ? <p>{shelf.description}</p> : null}
                <small>{formatMessage(messages.shelfMemberCount, { count: shelf.items.length })}</small>
              </article>
            ))}
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-plugins-shelves-table">
              <thead>
                <tr>
                  <th>{messages.shelfTitle}</th>
                  <th>{messages.shelfKind}</th>
                  <th>{messages.shelfMembers}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {shelves.map((shelf) => (
                  <tr key={shelf.shelfCode}>
                    <td><span className="ea-table-title"><strong>{shelf.title}</strong><small>{shelf.shelfCode}</small></span></td>
                    <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                    <td>{formatMessage(messages.shelfMemberCount, { count: shelf.items.length })}</td>
                    <td className="ea-action-cell">
                      <div className="ea-plugins-row-actions">
                        <button type="button" onClick={() => onEdit(shelf)}>{messages.editFeaturedShelf}</button>
                        <button type="button" className="is-danger" onClick={() => onDelete(shelf)}>{messages.delete}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

const CATEGORY_LIFECYCLE_STATUSES: readonly EnterprisePluginLifecycleStatus[] = [
  'draft',
  'active',
  'disabled',
  'archived',
  'deleted',
];

/**
 * Category management surface over the tenant taxonomy the owning plugins
 * module serves: search/filter the live category list, create and edit
 * categories, reorder siblings, jump to the category-filtered plugin list,
 * delete categories, and flip every category tenant-wide.
 */
function CategoriesPanel({ categories, loading, error, messages, locale, busy, onRetry, onCreate, onEdit, onDelete, onMove, onToggleStatus, onViewPlugins, onBulkEnable, onBulkDisable }: {
  readonly categories: readonly EnterprisePluginCategory[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (category: EnterprisePluginCategory) => void;
  readonly onDelete: (category: EnterprisePluginCategory) => void;
  readonly onMove: (category: EnterprisePluginCategory, direction: EnterprisePluginCategoryMoveDirection) => void;
  readonly onToggleStatus: (category: EnterprisePluginCategory) => void;
  readonly onViewPlugins: (categoryCode: string) => void;
  readonly onBulkEnable: () => void;
  readonly onBulkDisable: () => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const needle = keyword.trim().toLowerCase();
  const visible = categories.filter((category) => {
    if (statusFilter.length > 0 && category.lifecycleStatus !== statusFilter) return false;
    if (needle.length === 0) return true;
    const haystack = [
      category.name,
      pluginCategoryDisplayName(category, locale),
      category.categoryCode,
      category.description,
      ...category.tags,
    ].join(' ').toLowerCase();
    return haystack.includes(needle);
  });
  const siblingIndex = (category: EnterprisePluginCategory): { readonly index: number; readonly count: number } => {
    const siblings = categories.filter((entry) => entry.parentId === category.parentId);
    return { index: siblings.findIndex((entry) => entry.id === category.id), count: siblings.length };
  };
  const parentName = (category: EnterprisePluginCategory): string => {
    if (category.parentId === '0') return messages.categoryTopLevel;
    const parent = categories.find((entry) => entry.id === category.parentId);
    return parent === undefined ? messages.notProvided : pluginCategoryDisplayName(parent, locale);
  };

  return (
    <div className="ea-plugins-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-plugins-panel-title">
          <h3>{messages.categoriesTab}</h3>
          <p>{messages.categoriesHint}</p>
        </div>
      </div>
      <div className="ea-table-toolbar">
        <label className="ea-search-field">
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={messages.categoriesSearch}
            aria-label={messages.categoriesSearch}
          />
          {keyword ? (
            <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
          ) : null}
        </label>
        <label className="ea-select-field">
          <span>{messages.status}</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{messages.allStatuses}</option>
            {CATEGORY_LIFECYCLE_STATUSES.map((status) => (
              <option key={status} value={status}>{pluginStatusLabel(status, messages)}</option>
            ))}
          </select>
        </label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={busy} onClick={onBulkEnable}>{messages.bulkEnableCategories}</button>
        <button className="ea-button" type="button" disabled={busy} onClick={onBulkDisable}>{messages.bulkDisableCategories}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createCategory}</button>
      </div>
      {loading ? (
        <div className="ea-plugins-state"><p role="status">{messages.loading}</p></div>
      ) : error.length > 0 ? (
        <div className="ea-plugins-state is-error" role="alert">
          <p>{messages.loadFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : categories.length === 0 ? (
        <div className="ea-plugins-state"><p>{messages.categoriesEmpty}</p></div>
      ) : visible.length === 0 ? (
        <div className="ea-plugins-state"><p>{messages.noResults}</p></div>
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table ea-plugins-categories-table">
            <thead>
              <tr>
                <th>{messages.category}</th>
                <th>{messages.categoryParent}</th>
                <th>{messages.descriptionField}</th>
                <th>{messages.tags}</th>
                <th>{messages.categorySortOrder}</th>
                <th>{messages.status}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((category) => {
                const siblings = siblingIndex(category);
                return (
                  <tr key={category.id}>
                    <td>
                      <span className="ea-table-title">
                        <strong>{pluginCategoryDisplayName(category, locale)}</strong>
                        <small title={category.categoryCode}>{category.categoryCode}</small>
                      </span>
                    </td>
                    <td>{parentName(category)}</td>
                    <td>{category.description.length > 0 ? category.description : messages.notProvided}</td>
                    <td>{category.tags.length > 0 ? category.tags.join(', ') : messages.notProvided}</td>
                    <td>{formatNumber(category.sortOrder)}</td>
                    <td>
                      <span className={`ea-status-badge is-${category.lifecycleStatus === 'active' ? 'active' : 'inactive'}`}>
                        <i />{pluginStatusLabel(category.lifecycleStatus, messages)}
                      </span>
                    </td>
                    <td className="ea-action-cell">
                      <div className="ea-plugins-row-actions">
                        <button type="button" disabled={busy} onClick={() => onViewPlugins(category.categoryCode)}>{messages.viewPluginsInCategory}</button>
                        <button type="button" disabled={busy} onClick={() => onEdit(category)}>{messages.edit}</button>
                        <button type="button" disabled={busy} onClick={() => onToggleStatus(category)}>{category.lifecycleStatus === 'active' ? messages.disableCategory : messages.enableCategory}</button>
                        <button
                          type="button"
                          disabled={busy || siblings.index <= 0}
                          onClick={() => onMove(category, 'up')}
                        >{messages.moveCategoryUp}</button>
                        <button
                          type="button"
                          disabled={busy || siblings.index < 0 || siblings.index >= siblings.count - 1}
                          onClick={() => onMove(category, 'down')}
                        >{messages.moveCategoryDown}</button>
                        <button type="button" className="is-danger" disabled={busy} onClick={() => onDelete(category)}>{messages.delete}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Live distribution-policy surface: the plugins visibility policy
 * (`pluginsAdmin.getVisibilityPolicy` / `updateVisibilityPolicy`) that
 * gates plugin visibility by role. Unlike the experts equivalent, the
 * owning module publishes the policy operation, so the panel reads and
 * writes the real policy instead of an unavailable state.
 */
function DistributionPoliciesPanel({ service, messages, locale, onSaved }: {
  readonly service: EnterpriseAdminPluginsService;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onSaved: () => void;
}) {
  const [policy, setPolicy] = useState<EnterpriseVisibilityPolicy | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<PluginsMessageIssue | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setLoadError(null);
    void service.retrieveVisibilityPolicy(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) {
        setPolicy(next);
        setEnabled(next.roleRestrictionEnabled);
      }
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || policy === null) return;
    setBusy(true);
    setSaveError(null);
    try {
      const next = await service.updateVisibilityPolicy(enabled);
      setPolicy(next);
      setEnabled(next.roleRestrictionEnabled);
      onSaved();
    } catch (reason) {
      setSaveError({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ea-plugins-panel-body">
      <p className="ea-plugins-manage-intro">{messages.policiesHint}</p>
      {loading ? (
        <div className="ea-plugins-state"><p role="status">{messages.visibilityLoading}</p></div>
      ) : loadError !== null ? (
        <div className="ea-plugins-state is-error" role="alert">
          <p>{messages.visibilityFailed} {issueMessage(loadError, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : policy === null ? (
        <div className="ea-plugins-state"><p>{messages.notProvided}</p></div>
      ) : (
        <form onSubmit={(event) => { void save(event); }} aria-busy={busy}>
          {saveError !== null ? (
            <div className="ea-message is-error" role="alert"><p>{issueMessage(saveError, messages)}</p></div>
          ) : null}
          <label className="ea-form-field">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(event) => setEnabled(event.currentTarget.checked)}
            /> {messages.roleRestrictionEnabled}
          </label>
          <dl className="ea-detail-list">
            <div><dt>{messages.policyVersion}</dt><dd>{policy.version}</dd></div>
            <div><dt>{messages.updatedAt}</dt><dd>{policy.updatedAt.length > 0 ? formatDate(policy.updatedAt, locale) : messages.notProvided}</dd></div>
            <div><dt>{messages.policyUpdatedBy}</dt><dd>{policy.updatedBy}</dd></div>
          </dl>
          <div className="ea-drawer-footer">
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function pluginUsageCount(plugin: EnterprisePlugin): number {
  const value = Number(plugin.usageCount);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Plugin usage statistics over the catalog's served `usageCount`: a
 * bounded window of `listPlugins` pages ranked by usage, with per-category
 * filtering. Totals always disclose the loaded window against the
 * server-reported catalog total; nothing is estimated locally.
 */
function UsageStatsPanel({ service, categories, messages, locale, onOpenPlugin }: {
  readonly service: EnterpriseAdminPluginsService;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onOpenPlugin: (plugin: EnterprisePlugin) => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [loaded, setLoaded] = useState<readonly EnterprisePlugin[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void (async (): Promise<void> => {
      const collected: EnterprisePlugin[] = [];
      let reportedTotal = 0;
      for (let page = 1; page <= 5; page += 1) {
        const next = await service.listPlugins({ page, pageSize: 200, signal: controller.signal });
        reportedTotal = next.total;
        collected.push(...next.items);
        if (collected.length >= next.total || next.items.length === 0) break;
      }
      if (current && !controller.signal.aborted) {
        setLoaded(collected);
        setTotal(reportedTotal);
      }
    })().catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  const rows = [...(loaded ?? [])]
    .filter((plugin) => categoryFilter.length === 0 || plugin.categoryCode === categoryFilter)
    .sort((a, b) => pluginUsageCount(b) - pluginUsageCount(a));
  const allLoaded = loaded ?? [];
  const stats = [
    { label: messages.statsLoadedPlugins, value: allLoaded.length },
    { label: messages.statsActivePlugins, value: allLoaded.filter((plugin) => plugin.status === 'active').length },
    { label: messages.statsFeaturedPlugins, value: allLoaded.filter((plugin) => plugin.featured).length },
    { label: messages.statsTotalUsage, value: allLoaded.reduce((sum, plugin) => sum + pluginUsageCount(plugin), 0) },
  ];

  return (
    <div className="ea-plugins-panel-body">
      <p className="ea-plugins-manage-intro">{messages.usageStatsHint}</p>
      <div className="ea-table-toolbar">
        <label className="ea-select-field">
          <span>{messages.category}</span>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">{messages.allCategories}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.categoryCode}>{pluginCategoryDisplayName(category, locale)}</option>
            ))}
          </select>
        </label>
        {loaded !== null ? (
          <span className="ea-panel-muted">{formatMessage(messages.statsLoadedHint, { loaded: formatNumber(loaded.length), total: formatNumber(total) })}</span>
        ) : null}
      </div>
      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.usageStatsTab}>
        {stats.map((stat) => (
          <article className="ea-metric-card" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{formatNumber(stat.value)}</strong>
          </article>
        ))}
      </section>
      {loading ? (
        <div className="ea-plugins-state"><p role="status">{messages.loading}</p></div>
      ) : error !== null ? (
        <div className="ea-plugins-state is-error" role="alert">
          <p>{messages.statsFailed} {issueMessage(error, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="ea-plugins-state"><p>{messages.statsEmpty}</p></div>
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table ea-plugins-usage-table">
            <thead>
              <tr>
                <th>{messages.name}</th>
                <th>{messages.category}</th>
                <th>{messages.status}</th>
                <th>{messages.usageCount}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((plugin) => (
                <tr key={plugin.id}>
                  <td>
                    <span className="ea-plugins-identity">
                      <PluginAvatar plugin={plugin} />
                      <span className="ea-plugins-name">
                        <strong>{plugin.name}</strong>
                        <small title={plugin.pluginKey}>{plugin.pluginKey}</small>
                      </span>
                    </span>
                  </td>
                  <td>{pluginCategoryLabel(categories, plugin.categoryCode, messages, locale)}</td>
                  <td>
                    <span className={`ea-status-badge is-${plugin.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{pluginStatusLabel(plugin.status, messages)}
                    </span>
                  </td>
                  <td>{formatNumber(pluginUsageCount(plugin))}</td>
                  <td className="ea-action-cell">
                    <button type="button" onClick={() => onOpenPlugin(plugin)}>{messages.open}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PluginDetailDrawer({ plugin, categoryLabel, messages, locale, onClose, onEdit }: {
  readonly plugin: EnterprisePlugin;
  readonly categoryLabel: string;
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
          <div className="ea-plugins-detail-identity">
            <PluginAvatar plugin={plugin} large />
            <h2 id={titleId}>{plugin.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <dl className="ea-detail-list">
            <div><dt>{messages.pluginKey}</dt><dd>{plugin.pluginKey}</dd></div>
            <div><dt>{messages.version}</dt><dd>{plugin.versionLabel.length > 0 ? plugin.versionLabel : messages.notProvided}</dd></div>
            <div><dt>{messages.summary}</dt><dd>{plugin.description || messages.notProvided}</dd></div>
            <div><dt>{messages.status}</dt><dd>{pluginStatusLabel(plugin.status, messages)}</dd></div>
            <div><dt>{messages.visibility}</dt><dd>{visibilityLabel(plugin.visibility, messages)}</dd></div>
            <div><dt>{messages.category}</dt><dd>{categoryLabel}</dd></div>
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

function PluginFormDialog({ plugin, categories, messages, locale, busy, error, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin | null;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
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
                    <option key={category.id} value={category.categoryCode}>{pluginCategoryDisplayName(category, locale)}</option>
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

const CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/u;

interface PluginCategoryFormValues {
  readonly categoryCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly parentId: string;
  readonly sortOrder: string;
  readonly iconRef: string;
  readonly tags: string;
  readonly lifecycleStatus: EnterprisePluginCategoryLifecycleStatus;
}

/** Category ids that cannot become the parent of `category`: itself and every descendant. */
function categoryDescendantIds(
  categories: readonly EnterprisePluginCategory[],
  category: EnterprisePluginCategory,
): ReadonlySet<string> {
  const excluded = new Set<string>([category.id]);
  let frontier = [category.id];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const entry of categories) {
      if (!excluded.has(entry.id) && frontier.includes(entry.parentId)) {
        excluded.add(entry.id);
        next.push(entry.id);
      }
    }
    frontier = next;
  }
  return excluded;
}

function PluginCategoryFormDialog({ category, categories, messages, locale, busy, error, onClose, onSubmit }: {
  readonly category: EnterprisePluginCategory | null;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: PluginCategoryFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = category !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<PluginCategoryFormValues>(() => ({
    categoryCode: category?.categoryCode ?? '',
    name: category?.name ?? '',
    nameEn: category?.nameLocales['en-US'] ?? '',
    description: category?.description ?? '',
    parentId: category?.parentId ?? '0',
    sortOrder: category !== null ? String(category.sortOrder) : '',
    iconRef: category?.iconRef ?? '',
    tags: category?.tags.join(', ') ?? '',
    lifecycleStatus: (category !== null && category.lifecycleStatus !== 'deleted' ? category.lifecycleStatus : 'active'),
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<PluginCategoryFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const excludedIds = category === null ? new Set<string>() : categoryDescendantIds(categories, category);
  const parentOptions = categories.filter((entry) => !excludedIds.has(entry.id));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const code = values.categoryCode.trim();
      if (code.length === 0) { setFormError(messages.requiredCategoryCode); return; }
      if (!CATEGORY_CODE_PATTERN.test(code)) { setFormError(messages.invalidCategoryCode); return; }
    }
    if (values.name.trim().length === 0) { setFormError(messages.requiredCategoryName); return; }
    if (values.sortOrder.trim().length > 0) {
      const sortOrder = Number(values.sortOrder.trim());
      if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) { setFormError(messages.invalidSortOrder); return; }
    }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editCategory : messages.createCategory}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.categoryFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.categoryCodeField}</span>
                <input value={values.categoryCode} disabled={busy} onChange={(event) => update({ categoryCode: event.target.value })} />
                <small>{messages.shelfCodeHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.displayNameField}</span>
              <input value={values.name} disabled={busy} onChange={(event) => update({ name: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.categoryEnglishName}</span>
              <input value={values.nameEn} disabled={busy} onChange={(event) => update({ nameEn: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionField}</span>
              <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.categoryParent}</span>
                <select value={values.parentId} disabled={busy} onChange={(event) => update({ parentId: event.target.value })}>
                  <option value="0">{messages.categoryTopLevel}</option>
                  {parentOptions.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.parentId === '0' ? pluginCategoryDisplayName(entry, locale) : `— ${pluginCategoryDisplayName(entry, locale)}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.categorySortOrder}</span>
                <input value={values.sortOrder} inputMode="numeric" disabled={busy} onChange={(event) => update({ sortOrder: event.target.value })} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.tags}</span>
                <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.categoryIconRef}</span>
                <input value={values.iconRef} disabled={busy} onChange={(event) => update({ iconRef: event.target.value })} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.status}</span>
              <select value={values.lifecycleStatus} disabled={busy} onChange={(event) => update({ lifecycleStatus: event.target.value as PluginCategoryFormValues['lifecycleStatus'] })}>
                <option value="draft">{messages.statusDraft}</option>
                <option value="active">{messages.statusActive}</option>
                <option value="disabled">{messages.statusDisabled}</option>
                <option value="archived">{messages.statusArchived}</option>
              </select>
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

function DeletePluginCategoryDialog({ category, busy, messages, error, onClose, onConfirm }: {
  readonly category: EnterprisePluginCategory;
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
        <h2 id={titleId}>{messages.deleteCategoryTitle}</h2>
        <p><strong>{category.name}</strong> · {category.categoryCode}</p>
        <p>{formatMessage(messages.deleteCategoryHint, { name: category.name })}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.delete}</button>
        </div>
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
      <section ref={dialogRef} className="ea-drawer ea-plugins-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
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
              <div className="ea-plugins-member-row" key={index}>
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
                  <button className="ea-text-button ea-plugins-member-remove" type="button" disabled={busy} onClick={() => setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index))}>{messages.removeShelfMember}</button>
                ) : null}
              </div>
            ))}
            <button className="ea-button" type="button" disabled={busy} onClick={() => setMembers((current) => [...current, { itemKey: '', installWithCollection: true }])}>+ {messages.addShelfMember}</button>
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
