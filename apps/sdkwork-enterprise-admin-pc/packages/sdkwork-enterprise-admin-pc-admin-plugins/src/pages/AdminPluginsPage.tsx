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
  type EnterprisePluginSummary,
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
  type EnterpriseUploadedPluginArchive,
  type EnterpriseVisibilityPolicy,
} from '../services/enterpriseAdminPluginsService.ts';
import {
  driveUriForNode,
  generateEntityCode,
  generateUniqueEntityCode,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  sha256HexOfBytes,
  validateRoleVisibilitySelection,
  type DrivePickerPort,
  type DriveUploadPort,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  showErrorToast,
  showSuccessToast,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  BulkSelectionBar,
  CatalogItemField,
  CatalogItemPickerDialog,
  createCatalogItemPickerLabels,
  createIndustryCategoryTemplateLabels,
  createIndustryDataTemplateLabels,
  createRoleVisibilityLabels,
  createStoredZipArchive,
  DropdownMenu,
  IndustryCategoryTemplateDialog,
  IndustryDataTemplateDialog,
  listZipEntryNames,
  pickDirectoryFilesWithBrowser,
  RoleVisibilityField,
  TagsInput,
  type CatalogItemPickerItem,
  type CatalogItemPickerLabels,
  type RoleVisibilityLabels,
} from '@sdkwork/enterprise-admin-pc-ui';
import { messagesFor, type PluginsLocale, type PluginsMessages } from '../i18n/manifest.ts';
import { PluginArtifactSourceFields } from '../components/PluginArtifactSourceFields.tsx';
import {
  PluginPublicMarketDialog,
  type PluginPublicMarketKind,
} from '../components/PluginPublicMarketDialog.tsx';
import {
  findPluginManifestEntry,
  inspectPluginArchive,
  parsePluginManifest,
  pluginArtifactSourceFromValues,
  pluginArtifactSourceLabel,
  pluginArtifactValidationError,
  pluginArtifactValuesFromSource,
  uploadedPluginArchiveDraft,
  zipFileValidationError,
  type PluginArtifactFormValues,
} from '../pluginsArtifactForm.ts';
import './plugins.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface AdminPluginsPageProps {
  readonly service: EnterpriseAdminPluginsService;
  readonly locale: PluginsLocale;
  /** IAM role directory for the visibility pickers; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  /** Drive directory for the artifact source picker; absent disables picking. */
  readonly drivePickerPort?: DrivePickerPort;
  /** sdkwork-drive client uploader; the ZIP archive is uploaded directly to Drive. */
  readonly uploadPort?: DriveUploadPort;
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
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationLoginRequired,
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

function roleVisibilityBadgeLabel(codes: readonly string[], messages: PluginsMessages): string {
  return codes.length === 0
    ? messages.visibleToAllRoles
    : formatMessage(messages.roleVisibilityRestrictedCount, { count: codes.length });
}

/**
 * Maps this catalog's copy onto the shared picker's label contract. The
 * picker chrome (select/confirm/search/remove) comes from the shared pc-ui
 * catalog; only the domain copy above stays here.
 */
/**
 * Maps this catalog's copy onto the shared catalog-item picker's label
 * contract. The picker chrome (confirm/cancel/search clearing) comes
 * from the shared pc-ui catalog; only the plugin-specific copy here.
 */
function pluginShelfMemberPickerLabels(messages: PluginsMessages): CatalogItemPickerLabels {
  return createCatalogItemPickerLabels(messages.locale, {
    searchPlaceholder: messages.shelfMemberSearch,
    loading: messages.shelfMembersLoading,
    loadFailed: messages.shelfMembersLoadFailed,
    noCandidates: messages.shelfMembersNoCandidates,
    requiredSelection: messages.requiredShelfMember,
  });
}

function pluginsRoleVisibilityLabels(messages: PluginsMessages): RoleVisibilityLabels {
  return createRoleVisibilityLabels(messages.locale, {
    groupLabel: messages.allowedRoles,
    allRoles: messages.roleVisibilityAll,
    allRolesHint: messages.roleVisibilityAllHint,
    restrictedRoles: messages.roleVisibilityRestricted,
    restrictedRolesHint: messages.roleVisibilityRestrictedHint,
    rolesLoading: messages.roleVisibilityRolesLoading,
    rolesLoadFailed: messages.roleVisibilityRolesLoadFailed,
    rolesUnavailable: messages.roleVisibilityRolesUnavailable,
  });
}

export function AdminPluginsPage({ service, locale, roleOptionsPort, drivePickerPort, uploadPort }: AdminPluginsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [activeTopTab, setActiveTopTab] = useState<PluginsTopTab>('plugins');
  const [previewVisited, setPreviewVisited] = useState(false);
  const [policiesVisited, setPoliciesVisited] = useState(false);
  const [statsVisited, setStatsVisited] = useState(false);
  const selectTopTab = (tab: PluginsTopTab): void => {
    if (tab === 'preview') setPreviewVisited(true);
    if (tab === 'policies') setPoliciesVisited(true);
    if (tab === 'stats') setStatsVisited(true);
    setActiveTopTab(tab);
  };
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminPluginsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PluginsMessageIssue | null>(null);
  const [summary, setSummary] = useState<EnterprisePluginSummary | null>(null);
  const [summaryError, setSummaryError] = useState<PluginsMessageIssue | null>(null);
  const [publishedPluginKeys, setPublishedPluginKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [publicationsError, setPublicationsError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState<readonly EnterprisePluginCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<PluginsMessageIssue | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [detailPlugin, setDetailPlugin] = useState<EnterprisePlugin | null>(null);
  const [rolesTarget, setRolesTarget] = useState<EnterprisePlugin | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [publicMarketKind, setPublicMarketKind] = useState<PluginPublicMarketKind | null>(null);
  const [categoryTemplateOpen, setCategoryTemplateOpen] = useState(false);
  const [dataTemplateOpen, setDataTemplateOpen] = useState(false);
  const [importPrefill, setImportPrefill] = useState<EnterpriseUploadedPluginArchive | null>(null);
  const [publishTarget, setPublishTarget] = useState<EnterprisePlugin | null>(null);
  const [classificationTarget, setClassificationTarget] = useState<EnterprisePlugin | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterprisePlugin | null>(null);
  const [pendingCategoryDelete, setPendingCategoryDelete] = useState<EnterprisePluginCategory | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [pluginDialog, setPluginDialog] = useState<PluginDialogState>(null);
  const [shelfDialog, setShelfDialog] = useState<ShelfDialogState>(null);
  const [categoryDialog, setCategoryDialog] = useState<CategoryDialogState>(null);
  const [pendingBulk, setPendingBulk] = useState<BulkConfirmState>(null);
  const [selectedPluginIds, setSelectedPluginIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pluginBulkBusy, setPluginBulkBusy] = useState(false);
  const pluginSelectAllRef = useRef<HTMLInputElement>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [featuredShelves, setFeaturedShelves] = useState<readonly EnterpriseFeaturedShelf[]>([]);
  const [featuredShelvesLoading, setFeaturedShelvesLoading] = useState(false);
  const [featuredShelvesError, setFeaturedShelvesError] = useState<PluginsMessageIssue | null>(null);
  const [featuredRevision, setFeaturedRevision] = useState(0);
  const featuredLoadedRevision = useRef<number | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const categoriesErrorMessage = issueMessage(categoriesError, messages);
  const publicationsErrorMessage = issueMessage(publicationsError, messages);
  const plugins = result?.items ?? [];
  const selectedPlugins = plugins.filter((entry) => selectedPluginIds.has(entry.id));
  const allPluginsSelected = plugins.length > 0 && plugins.every((entry) => selectedPluginIds.has(entry.id));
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
    if (featuredLoadedRevision.current === featuredRevision) return;
    const controller = new AbortController();
    let current = true;
    setFeaturedShelvesLoading(true);
    setFeaturedShelvesError(null);
    void service.listFeaturedShelves(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) {
        setFeaturedShelves(next);
        featuredLoadedRevision.current = featuredRevision;
      }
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

  // Publication membership drives each row's publish/unpublish menu item and
  // reloads with the plugin list revision after every mutation.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setPublicationsError(null);
    void service.listPublishedPublicMarketPluginKeys(controller.signal).then((keys) => {
      if (current && !controller.signal.aborted) setPublishedPluginKeys(new Set(keys));
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) {
        setPublishedPluginKeys(new Set());
        setPublicationsError({ reason });
      }
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  useEffect(() => {
    setSelectedPluginIds(new Set());
  }, [categoryCode, debouncedKeyword, page, pageSize, revision]);

  useEffect(() => {
    if (pluginSelectAllRef.current !== null) {
      pluginSelectAllRef.current.indeterminate = selectedPlugins.length > 0 && !allPluginsSelected;
    }
  }, [allPluginsSelected, selectedPlugins.length]);

  // Header counters describe every plugin matching the current filters, not
  // just the rows on screen; the server aggregate is the single authority.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setSummary(null);
    setSummaryError(null);
    void service.retrievePluginSummary({
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(categoryCode ? { categoryCode } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setSummary(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setSummaryError({ reason });
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [categoryCode, debouncedKeyword, revision, service]);

  const openPluginDialog = (next: PluginDialogState): void => {
    setPluginDialog(next);
  };

  const runFormMutation = async (
    action: () => Promise<void>,
    success: PluginsNotice,
    after?: () => void,
  ): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    try {
      await action();
      setPluginDialog(null);
      setImportPrefill(null);
      setRolesTarget(null);
      setPublishTarget(null);
      setClassificationTarget(null);
      setShelfDialog(null);
      setCategoryDialog(null);
      setPendingCategoryDelete(null);
      setPendingBulk(null);
      showSuccessToast(messages[success]);
      after?.();
      refresh();
      setCategoryRevision((value) => value + 1);
      reloadFeaturedShelves();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setFormBusy(false);
    }
  };

  /**
   * Uploads the picked ZIP straight to sdkwork-drive through the injected
   * Drive uploader (the server creates the signed upload URLs; bytes never
   * pass through the plugins backend) and derives the descriptor the create
   * form needs from the bytes locally.
   */
  const uploadPluginArchiveFile = async (file: File): Promise<EnterpriseUploadedPluginArchive> => {
    if (uploadPort === undefined) throw new Error('Drive upload is unavailable');
    const archive = await file.arrayBuffer();
    const inspection = await inspectPluginArchive(archive);
    if (inspection.manifestFilePath === null) throw new Error('The archive contains no plugin manifest');
    const uploaded = await uploadPort.uploadAttachment({
      file,
      fileName: file.name,
      contentType: 'application/zip',
      appResourceType: 'plugin-archive',
      appResourceId: `plugin-archive:${crypto.randomUUID()}`,
      scene: 'plugin-archive',
      source: 'enterprise-admin',
    });
    if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) {
      throw new Error('Incomplete Drive upload resource');
    }
    return {
      driveUri: driveUriForNode(uploaded.spaceId, uploaded.nodeId),
      checksumSha256: sha256HexOfBytes(new Uint8Array(archive)),
      sizeBytes: String(file.size),
      fileName: file.name,
      manifestFilePath: inspection.manifestFilePath,
      name: inspection.name ?? null,
      description: inspection.description ?? null,
      version: inspection.version ?? null,
    };
  };

  const submitPluginForm = (values: PluginFormValues): void => {
    if (pluginDialog === null) return;
    const artifactSource = pluginArtifactSourceFromValues(values.artifact);
    if (pluginDialog.kind === 'create') {
      const command: EnterprisePluginCreateCommand = {
        pluginKey: values.pluginKey.trim(),
        name: values.name.trim(),
        implementationType: values.implementationType,
        visibility: values.visibility,
        featured: values.featured,
        tags: values.tags,
        allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
        ...(values.versionLabel.trim().length > 0 ? { versionLabel: values.versionLabel.trim() } : {}),
        ...(values.provider.trim().length > 0 ? { provider: values.provider.trim() } : {}),
        ...(values.iconUrl.trim().length > 0 ? { iconUrl: values.iconUrl.trim() } : {}),
        ...(values.featuredOrder.trim().length > 0 ? { featuredOrder: Number(values.featuredOrder.trim()) } : {}),
        ...(artifactSource !== null ? { source: artifactSource } : {}),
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
      tags: values.tags,
      allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
      ...(values.versionLabel.trim().length > 0 ? { versionLabel: values.versionLabel.trim() } : {}),
      ...(values.provider.trim().length > 0 ? { provider: values.provider.trim() } : {}),
      ...(values.iconUrl.trim().length > 0 ? { iconUrl: values.iconUrl.trim() } : {}),
      ...(values.featuredOrder.trim().length > 0 ? { featuredOrder: Number(values.featuredOrder.trim()) } : {}),
      ...(artifactSource !== null ? { source: artifactSource } : {}),
    };
    void runFormMutation(() => service.updatePlugin(target.pluginKey, command).then(() => undefined), 'updatedSuccess');
  };

  const openShelfDialog = (next: ShelfDialogState): void => {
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
        tags: values.tags,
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
      tags: values.tags,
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
    void runFormMutation(() => service.moveCategory(category.categoryCode, direction), 'movedCategorySuccess');
  };

  const runCategoryToggleStatus = (category: EnterprisePluginCategory): void => {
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
      showSuccessToast(formatMessage(messages.bulkResult, {
        count: formatNumber(bulkResult.updatedCount),
        source: bulkResult.sourceStatus,
        target: bulkResult.targetStatus,
      }));
    }, 'updatedSuccess');
  };

  const togglePluginSelection = (id: string, checked: boolean): void => {
    setSelectedPluginIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePluginPageSelection = (checked: boolean): void => {
    setSelectedPluginIds((current) => {
      const next = new Set(current);
      for (const entry of plugins) {
        if (checked) next.add(entry.id);
        else next.delete(entry.id);
      }
      return next;
    });
  };

  const runSelectedPluginStatus = async (status: 'active' | 'disabled'): Promise<void> => {
    if (pluginBulkBusy || selectedPlugins.length === 0) return;
    setPluginBulkBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const plugin of selectedPlugins) {
        try {
          await service.updatePlugin(plugin.pluginKey, { lifecycleStatus: status });
          success += 1;
        } catch {
          failed += 1;
        }
      }
      if (success > 0) showSuccessToast(formatMessage(messages.bulkSelectedResult, { count: success }));
      if (failed > 0) {
        showErrorToast(messages.operationFailed, formatMessage(messages.bulkPartialFailure, { success, failed }));
      }
      setSelectedPluginIds(new Set());
      refresh();
    } finally {
      setPluginBulkBusy(false);
    }
  };

  const runSelectedCategoryStatus = async (
    targets: readonly EnterprisePluginCategory[],
    status: EnterprisePluginCategoryLifecycleStatus,
  ): Promise<void> => {
    if (formBusy || targets.length === 0) return;
    setFormBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const category of targets) {
        try {
          await service.updateCategory(category.categoryCode, { lifecycleStatus: status });
          success += 1;
        } catch {
          failed += 1;
        }
      }
      if (success > 0) showSuccessToast(formatMessage(messages.bulkSelectedResult, { count: success }));
      if (failed > 0) {
        showErrorToast(messages.operationFailed, formatMessage(messages.bulkPartialFailure, { success, failed }));
      }
      setCategoryRevision((value) => value + 1);
    } finally {
      setFormBusy(false);
    }
  };

  const runDelete = async (): Promise<void> => {
    if (pendingDelete === null || actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await service.deletePlugin(pendingDelete.pluginKey);
      showSuccessToast(messages.deletedSuccess);
      setPendingDelete(null);
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
      setPendingDelete(null);
    } finally {
      setActionBusy(false);
    }
  };

/** Inline quick toggle for the common lifecycle flip; full publishing settings live in the "More actions" menu dialog. */
  const runPluginStatusToggle = async (plugin: EnterprisePlugin): Promise<void> => {
    if (actionBusy || (plugin.status !== 'active' && plugin.status !== 'disabled')) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await service.updatePlugin(plugin.pluginKey, {
        lifecycleStatus: plugin.status === 'active' ? 'disabled' : 'active',
      });
      showSuccessToast(messages.updatedSuccess);
      setDetailPlugin((current) => (current?.id === plugin.id ? updated : current));
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setActionBusy(false);
    }
  };

  const runPublicMarketPublication = async (plugin: EnterprisePlugin): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    const published = publishedPluginKeys.has(plugin.pluginKey);
    try {
      if (published) {
        await service.unpublishPluginFromPublicMarket(plugin.pluginKey);
        showSuccessToast(messages.unpublishedFromPublicMarketSuccess);
      } else {
        await service.publishPluginToPublicMarket(plugin.pluginKey);
        showSuccessToast(messages.publishedToPublicMarketSuccess);
      }
      setPublishedPluginKeys((current) => {
        const next = new Set(current);
        if (published) next.delete(plugin.pluginKey);
        else next.add(plugin.pluginKey);
        return next;
      });
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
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

  const summaryMetricHint = summaryError !== null
    ? messages.summaryFailed
    : summary === null
      ? messages.summaryLoading
      : messages.summaryHint;
  const metrics = [
    {
      label: messages.total,
      value: summary?.total ?? result?.total ?? null,
      hint: result === null ? messages.summaryLoading : messages.summaryHint,
    },
    { label: messages.featured, value: summary?.featured ?? null, hint: summaryMetricHint },
    { label: messages.statusActive, value: summary?.active ?? null, hint: summaryMetricHint },
    { label: messages.statusDraft, value: summary?.draft ?? null, hint: summaryMetricHint },
  ];
  const filtersActive = debouncedKeyword.length > 0 || categoryCode.length > 0;
  const featuredShelvesErrorMessage = featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : '';

  return (
    <div className="ea-page-stack ea-plugins-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {errorMessage ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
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
            onClick={() => selectTopTab(tab)}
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
            <>
              <button className="ea-button" type="button" onClick={() => setDataTemplateOpen(true)}>{messages.importDataTemplate}</button>
              <button className="ea-button" type="button" onClick={() => setPublicMarketKind('plugin')}>{messages.importFromPublicMarket}</button>
              <button className="ea-button is-primary" type="button" onClick={() => setImportOpen(true)}>+ {messages.createPlugin}</button>
            </>
          ) : null}
        </div>
      </div>
      {previewVisited ? (
        <section id="ea-plugins-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-preview" hidden={activeTopTab !== 'preview'}>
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
        <section id="ea-plugins-toppanel-plugins" className="ea-plugins-list-tabpanel" role="tabpanel" aria-labelledby="ea-plugins-toptab-plugins">
          <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
            {metrics.map((metric) => (
              <article className="ea-metric-card" key={metric.label}>
                <span>{metric.label}</span>
                <strong>{metric.value === null ? '—' : formatNumber(metric.value)}</strong>
                <small>{metric.hint}</small>
              </article>
            ))}
          </section>
          {summaryError !== null ? (
            <p className="ea-muted" role="status">
              {messages.summaryFailed}{' '}
              <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
            </p>
          ) : null}
          {publicationsError !== null ? (
            <p className="ea-muted" role="status">
              {messages.publicationsLoadFailed} {publicationsErrorMessage}{' '}
              <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
            </p>
          ) : null}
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
                  <button type="button" aria-label={messages.resetFilters} onClick={() => { setKeyword(''); setDebouncedKeyword(''); setPage(1); }}>×</button>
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
              <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
            </div>
            {!loading && errorMessage === '' ? (
              <BulkSelectionBar
                selectedCount={selectedPlugins.length}
                selectedLabel={formatMessage(messages.bulkSelectedCount, { count: selectedPlugins.length })}
                enableAllLabel={messages.bulkEnablePlugins}
                disableAllLabel={messages.bulkDisablePlugins}
                enableSelectedLabel={messages.bulkEnableSelected}
                disableSelectedLabel={messages.bulkDisableSelected}
                busy={pluginBulkBusy || actionBusy}
                onEnableAll={() => { setPendingBulk({ target: 'plugins', status: 'active' }); }}
                onDisableAll={() => { setPendingBulk({ target: 'plugins', status: 'disabled' }); }}
                onEnableSelected={() => void runSelectedPluginStatus('active')}
                onDisableSelected={() => void runSelectedPluginStatus('disabled')}
              />
            ) : null}
            <div className="ea-table-scroll">
              <table className="ea-table ea-plugins-table">
                <caption className="ea-sr-only">{messages.title}</caption>
                <thead>
                  <tr>
                    <th className="ea-check-cell">
                      <input
                        ref={pluginSelectAllRef}
                        type="checkbox"
                        aria-label={messages.selectAllRows}
                        checked={allPluginsSelected}
                        disabled={loading || plugins.length === 0 || pluginBulkBusy}
                        onChange={(event) => togglePluginPageSelection(event.currentTarget.checked)}
                      />
                    </th>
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
                    <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
                  ) : errorMessage ? (
                    <tr>
                      <td colSpan={7}>
                        <TableState
                          alert
                          title={messages.loadFailed}
                          action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                        />
                      </td>
                    </tr>
                  ) : plugins.length > 0 ? plugins.map((plugin) => (
                    <tr key={plugin.id}>
                      <td className="ea-check-cell">
                        <input
                          type="checkbox"
                          aria-label={formatMessage(messages.selectRow, { name: plugin.name })}
                          checked={selectedPluginIds.has(plugin.id)}
                          disabled={pluginBulkBusy}
                          onChange={(event) => togglePluginSelection(plugin.id, event.currentTarget.checked)}
                        />
                      </td>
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
                      <td>{visibilityLabel(plugin.visibility, messages)}<br /><small>{roleVisibilityBadgeLabel(plugin.allowedRoleCodes, messages)}</small></td>
                      <td><time dateTime={plugin.updatedAt}>{formatDate(plugin.updatedAt, locale)}</time></td>
                      <td className="ea-action-cell">
                        {plugin.status === 'deleted' ? null : (
                          <>
                            <button type="button" onClick={() => setDetailPlugin(plugin)}>{messages.open}</button>
                            <button type="button" disabled={actionBusy} onClick={() => openPluginDialog({ kind: 'edit', plugin })}>{messages.edit}</button>
                            <button type="button" disabled={actionBusy} onClick={() => { setRolesTarget(plugin); }}>{messages.setVisibleRoles}</button>
                            {plugin.status === 'active' || plugin.status === 'disabled' ? (
                              <button type="button" disabled={actionBusy} onClick={() => { void runPluginStatusToggle(plugin); }}>
                                {plugin.status === 'active' ? messages.disablePlugin : messages.enablePlugin}
                              </button>
                            ) : null}
                            <DropdownMenu
                              label={messages.moreActions}
                              disabled={actionBusy}
                              items={[
                                ...(plugin.status === 'active' || plugin.status === 'disabled' ? [{
                                  id: 'status',
                                  label: plugin.status === 'active' ? messages.disablePlugin : messages.enablePlugin,
                                  disabled: actionBusy,
                                  onSelect: () => { void runPluginStatusToggle(plugin); },
                                }] : []),
                                { id: 'classification', label: messages.classificationAndTags, disabled: actionBusy, onSelect: () => setClassificationTarget(plugin) },
                                { id: 'publish', label: messages.publishingSettings, disabled: actionBusy, onSelect: () => setPublishTarget(plugin) },
                                publishedPluginKeys.has(plugin.pluginKey)
                                  ? { id: 'unpublish-public-market', label: messages.unpublishFromPublicMarket, disabled: actionBusy, onSelect: () => { void runPublicMarketPublication(plugin); } }
                                  : { id: 'publish-public-market', label: messages.publishToPublicMarket, disabled: actionBusy, onSelect: () => { void runPublicMarketPublication(plugin); } },
                                { id: 'delete', label: messages.delete, danger: true, disabled: actionBusy, onSelect: () => setPendingDelete(plugin) },
                              ]}
                            />
                          </>
                        )}
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={7}>
                        <TableState
                          title={filtersActive ? messages.noResults : messages.empty}
                          {...(filtersActive ? {} : { description: messages.emptyHint })}
                          action={filtersActive ? (
                            <button
                              className="ea-button"
                              type="button"
                              onClick={() => {
                                setKeyword('');
                                setDebouncedKeyword('');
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
            locale={locale}
            categories={sortedCategories}
            pluginByKey={new Map(plugins.map((plugin) => [plugin.pluginKey, plugin]))}
            onOpenPlugin={setDetailPlugin}
            onRetry={reloadFeaturedShelves}
            onImportPublic={() => setPublicMarketKind('featured')}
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
            onImportPublic={() => setPublicMarketKind('category')}
            onOpenCategoryTemplate={() => setCategoryTemplateOpen(true)}
            onCreate={() => { setCategoryDialog({ kind: 'create' }); }}
            onEdit={(category) => { setCategoryDialog({ kind: 'edit', category }); }}
            onDelete={(category) => { setPendingCategoryDelete(category); }}
            onMove={runCategoryMove}
            onToggleStatus={runCategoryToggleStatus}
            onViewPlugins={viewPluginsInCategory}
            onBulkEnable={() => { setPendingBulk({ target: 'categories', status: 'active' }); }}
            onBulkDisable={() => { setPendingBulk({ target: 'categories', status: 'disabled' }); }}
            onSelectedStatus={runSelectedCategoryStatus}
          />
        </section>
      ) : null}
      {policiesVisited ? (
        <section id="ea-plugins-toppanel-policies" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-policies" hidden={activeTopTab !== 'policies'}>
          <DistributionPoliciesPanel
            service={service}
            messages={messages}
            locale={locale}
            onSaved={() => showSuccessToast(messages.visibilitySavedSuccess)}
          />
        </section>
      ) : null}
      {statsVisited ? (
        <section id="ea-plugins-toppanel-stats" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-plugins-toptab-stats" hidden={activeTopTab !== 'stats'}>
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
          onSetRoles={(plugin) => { setRolesTarget(plugin); }}
          onPublishSettings={(plugin) => { setPublishTarget(plugin); }}
          onClassification={(plugin) => { setClassificationTarget(plugin); }}
        />
      ) : null}
      {publishTarget !== null ? (
        <PluginPublishSettingsDialog
          plugin={publishTarget}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setPublishTarget(null); }}
          onSubmit={(command) => {
            const target = publishTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePlugin(target.pluginKey, command);
              setDetailPlugin((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {classificationTarget !== null ? (
        <PluginClassificationDialog
          plugin={classificationTarget}
          categories={sortedCategories}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setClassificationTarget(null); }}
          onSubmit={(command) => {
            const target = classificationTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePlugin(target.pluginKey, command);
              setDetailPlugin((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {rolesTarget !== null ? (
        <PluginRolesDialog
          plugin={rolesTarget}
          service={service}
          messages={messages}
          busy={formBusy}
          error=""
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => { if (!formBusy) setRolesTarget(null); }}
          onSubmit={(codes) => {
            const target = rolesTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePlugin(target.pluginKey, { allowedRoleCodes: codes });
              setDetailPlugin((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {importOpen ? (
        <PluginImportDialog
          messages={messages}
          onClose={() => setImportOpen(false)}
          onManualCreate={() => { setImportOpen(false); setImportPrefill(null); openPluginDialog({ kind: 'create' }); }}
          onUploadFile={uploadPluginArchiveFile}
          onImported={(uploaded) => {
            setImportPrefill(uploaded);
            setImportOpen(false);
            openPluginDialog({ kind: 'create' });
          }}
        />
      ) : null}
      {categoryTemplateOpen ? (
        <IndustryCategoryTemplateDialog
          labels={createIndustryCategoryTemplateLabels(locale, {
            title: messages.categoryTemplateTitle,
            subtitle: messages.categoryTemplateSubtitle,
          })}
          loadCatalog={(signal) => service.listCategoryTemplates(signal)}
          applyTemplate={(templateCode, targetLocale) => service.applyCategoryTemplate(templateCode, targetLocale)}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setCategoryTemplateOpen(false)}
          onApplied={(result) => {
            showSuccessToast(formatMessage(messages.categoryTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
            }));
            setCategoryRevision((value) => value + 1);
            refresh();
          }}
        />
      ) : null}
      {dataTemplateOpen ? (
        <IndustryDataTemplateDialog
          labels={createIndustryDataTemplateLabels(locale, {
            title: messages.dataTemplateTitle,
            subtitle: messages.dataTemplateSubtitle,
          })}
          loadCatalog={(signal) => service.listDataTemplates(signal)}
          loadConfiguredCategories={async (signal) => (await service.listCategories(signal)).map((category) => category.categoryCode)}
          applyTemplate={(templateCode, targetLocale) => service.applyDataTemplate(templateCode, targetLocale)}
          initializeCategories={(templateCode, targetLocale) => service.applyCategoryTemplate(templateCode, targetLocale)}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setDataTemplateOpen(false)}
          onCategoriesInitialized={(result) => {
            showSuccessToast(formatMessage(messages.categoryTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
            }));
            setCategoryRevision((value) => value + 1);
          }}
          onApplied={(result) => {
            showSuccessToast(formatMessage(messages.dataTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
              total: result.totalCount,
            }));
            setCategoryRevision((value) => value + 1);
            refresh();
          }}
        />
      ) : null}
      {publicMarketKind !== null ? (
        <PluginPublicMarketDialog
          kind={publicMarketKind}
          service={service}
          locale={locale}
          messages={messages}
          categoryName={categoryName}
          categoryDisplayName={(category) => pluginCategoryDisplayName(category, locale)}
          pluginStatusLabel={(status) => pluginStatusLabel(status, messages)}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setPublicMarketKind(null)}
          onImported={(names) => {
            if (names.length === 0) return;
            const first = names[0] ?? '';
            if (publicMarketKind === 'plugin') {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicPluginImported, { name: first })
                : formatMessage(messages.publicPluginImportedCount, { count: names.length }));
              refresh();
            } else if (publicMarketKind === 'category') {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicCategoryImported, { name: first })
                : formatMessage(messages.publicCategoryImportedCount, { count: names.length }));
              setCategoryRevision((value) => value + 1);
              refresh();
            } else {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicFeaturedImported, { title: first })
                : formatMessage(messages.publicFeaturedImportedCount, { count: names.length }));
              reloadFeaturedShelves();
              refresh();
            }
          }}
        />
      ) : null}
      {pluginDialog !== null ? (
        <PluginFormDialog
          plugin={pluginDialog.kind === 'edit' ? pluginDialog.plugin : null}
          messages={messages}
          busy={formBusy}
          error=""
          onUploadFile={uploadPluginArchiveFile}
          {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
          {...(importPrefill === null ? {} : { initialImport: importPrefill })}
          onClose={() => { if (!formBusy) { setPluginDialog(null); setImportPrefill(null); } }}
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
          error=""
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
          error=""
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeletePluginFeaturedShelfDialog
          shelf={shelfDialog.shelf}
          busy={formBusy}
          messages={messages}
          error=""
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
          error=""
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
          error=""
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

/** Popular-list window size of the member market catalog; the preview reads the same window. */
const PREVIEW_PAGE_SIZE = 48;
const PREVIEW_SKELETON_COUNT = 9;

/**
 * A count as the member market shows it: exact under a thousand, otherwise one
 * decimal and a magnitude. The exact value stays available through the title.
 */
export function compactMarketplaceCount(value: string): string {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 1000) return value;
  const scales: [number, string][] = [[1_000_000_000, 'B'], [1_000_000, 'M'], [1_000, 'k']];
  for (const [scale, suffix] of scales) {
    if (count >= scale) {
      const scaled = count / scale;
      return `${scaled >= 100 ? Math.round(scaled) : Number(scaled.toFixed(1))}${suffix}`;
    }
  }
  return value;
}

/** Format a served decimal count exactly; int64 wire strings never round through Number. */
function formatDecimalCount(value: string, locale: string): string {
  return /^-?\d+$/u.test(value) ? BigInt(value).toLocaleString(locale) : value;
}

/** Whether a repository URL points at GitHub, which carries its own mark. */
function isGitHubRepository(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'github.com' || host.endsWith('.github.com') || host === 'www.github.com';
  } catch {
    return false;
  }
}

/** GitHub's mark, for a repository that lives there. */
function GitHubIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

/** A generic repository mark for a host that is not GitHub. */
function RepositoryIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3v6m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 6v6m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

/** The repository link's mark: GitHub where it applies, a git branch otherwise. */
function RepoMark({ url }: { url: string }) {
  return isGitHubRepository(url) ? <GitHubIcon /> : <RepositoryIcon />;
}

/** A star, for a catalog entry's star count. */
function StarIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.8l6.5-.9L12 3Z" />
    </svg>
  );
}

/** A download arrow, for a catalog entry's download count. */
function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4v11m0 0 4.2-4.2M12 15l-4.2-4.2M4 19h16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The registry facts a repository-backed preview card carries: its link, its
 * stars and its downloads, exactly as the member market prints them.
 */
function PreviewRepositoryFacts({ plugin, messages, locale }: {
  readonly plugin: EnterprisePlugin;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
}) {
  if (plugin.repositoryUrl === null) return null;
  const stars = Number(plugin.starsCount) > 0 ? compactMarketplaceCount(plugin.starsCount) : null;
  const downloads = Number(plugin.downloadsCount) > 0 ? compactMarketplaceCount(plugin.downloadsCount) : null;
  return (
    <span className="ea-plugins-preview-repo-facts">
      <a
        className="ea-plugins-preview-repo-link"
        href={plugin.repositoryUrl}
        target="_blank"
        rel="noreferrer noopener"
        aria-label={messages.previewOpenRepository}
        title={messages.previewOpenRepository}
        onClick={(event) => { event.stopPropagation(); }}
      >
        <RepoMark url={plugin.repositoryUrl} />
      </a>
      {stars === null ? null : (
        <span className="ea-plugins-preview-repo-fact" title={formatMessage(messages.previewStars, { count: formatDecimalCount(plugin.starsCount, locale) })}>
          <StarIcon />
          {stars}
        </span>
      )}
      {downloads === null ? null : (
        <span className="ea-plugins-preview-repo-fact" title={formatMessage(messages.previewDownloads, { count: formatDecimalCount(plugin.downloadsCount, locale) })}>
          <DownloadIcon />
          {downloads}
        </span>
      )}
    </span>
  );
}

/**
 * One preview card's tile: the served icon, else the plugin name's first
 * character on a neutral wash — the member market's fallback tile.
 */
function PluginPreviewTile({ plugin }: {
  readonly plugin: Pick<EnterprisePlugin, 'name' | 'iconUrl'>;
}) {
  if (plugin.iconUrl !== null && plugin.iconUrl.length > 0) {
    return <img className="ea-plugins-preview-tile" src={plugin.iconUrl} alt="" loading="lazy" />;
  }
  const initial = Array.from(plugin.name.trim())[0] ?? '?';
  return <span className="ea-plugins-preview-tile is-fallback" aria-hidden="true">{initial}</span>;
}

/**
 * One featured shelf as the member market draws it: eyebrow (the member count
 * for a collection, the entry's category for a single item), title, two-line
 * description, the entry's install button, and the artwork tile on the right.
 * The title opens the member list; the install button opens the admin detail
 * for the entry (this preview installs nothing).
 */
function PreviewShelfCard({ shelf, pluginByKey, categories, messages, locale, onOpenShelf, onOpenPlugin }: {
  readonly shelf: EnterpriseFeaturedShelf;
  readonly pluginByKey: ReadonlyMap<string, EnterprisePlugin>;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onOpenShelf: (shelf: EnterpriseFeaturedShelf) => void;
  readonly onOpenPlugin: (plugin: EnterprisePlugin) => void;
}) {
  const collection = shelf.kind === 'collection';
  const firstMember = [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder)[0];
  const entry = !collection && firstMember !== undefined ? pluginByKey.get(firstMember.itemKey) : undefined;
  const eyebrow = collection
    ? formatMessage(messages.shelfMemberCount, { count: shelf.items.length })
    : entry !== undefined
      ? pluginCategoryLabel(categories, entry.categoryCode, messages, locale)
      : '';
  const artworkUrl = shelf.artworkUrl ?? entry?.iconUrl ?? null;
  const initial = Array.from(shelf.title.trim())[0] ?? '?';
  return (
    <article className="ea-plugins-preview-shelf-card" data-featured-shelf={shelf.shelfCode} data-featured-kind={shelf.kind}>
      <span className="ea-plugins-preview-shelf-body">
        <span className="ea-plugins-preview-shelf-eyebrow">{eyebrow}</span>
        <button
          type="button"
          className="ea-plugins-preview-shelf-title"
          aria-label={collection ? formatMessage(messages.previewOpenCollection, { title: shelf.title }) : undefined}
          onClick={() => onOpenShelf(shelf)}
        >{shelf.title}</button>
        {shelf.description.length > 0 ? <span className="ea-plugins-preview-shelf-description">{shelf.description}</span> : null}
        {!collection && entry !== undefined ? (
          <button type="button" className="ea-plugins-preview-shelf-action" onClick={() => onOpenPlugin(entry)}>{messages.previewInstall}</button>
        ) : null}
      </span>
      {artworkUrl !== null && artworkUrl.length > 0 ? (
        <img className="ea-plugins-preview-shelf-mark" src={artworkUrl} alt="" loading="lazy" />
      ) : (
        <span className="ea-plugins-preview-shelf-mark is-fallback" aria-hidden="true">{initial}</span>
      )}
    </article>
  );
}

/**
 * A shelf's member list over the preview, mirroring the member market's
 * collection dialog: one row per member with its install button, which here
 * opens the admin detail for that plugin instead of installing it.
 */
function PreviewShelfDialog({ shelf, pluginByKey, messages, onClose, onOpenPlugin }: {
  readonly shelf: EnterpriseFeaturedShelf;
  readonly pluginByKey: ReadonlyMap<string, EnterprisePlugin>;
  readonly messages: PluginsMessages;
  readonly onClose: () => void;
  readonly onOpenPlugin: (plugin: EnterprisePlugin) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const members = [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <div className="ea-plugins-preview-dialog-scrim" role="presentation" onClick={onClose}>
      <section
        ref={dialogRef}
        className="ea-plugins-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-featured-collection={shelf.shelfCode}
        onClick={(event) => { event.stopPropagation(); }}
      >
        <header className="ea-plugins-preview-dialog-header">
          <h2 id={titleId} className="ea-plugins-preview-dialog-title">{shelf.title}</h2>
          <button ref={closeRef} type="button" className="ea-plugins-preview-dialog-close" aria-label={messages.close} onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        {shelf.description.length > 0 ? <p className="ea-plugins-preview-dialog-description">{shelf.description}</p> : null}
        <ul className="ea-plugins-preview-dialog-list">
          {members.map((member) => {
            const entry = pluginByKey.get(member.itemKey);
            const title = entry?.name ?? member.displayName ?? member.itemKey;
            const description = member.displayDescription ?? entry?.description ?? '';
            const initial = Array.from(title.trim())[0] ?? '?';
            return (
              <li key={member.itemKey} className="ea-plugins-preview-dialog-row" data-featured-item={member.itemKey}>
                {entry?.iconUrl !== null && entry?.iconUrl !== undefined && entry.iconUrl.length > 0 ? (
                  <img className="ea-plugins-preview-dialog-row-mark" src={entry.iconUrl} alt="" loading="lazy" />
                ) : (
                  <span className="ea-plugins-preview-dialog-row-mark is-fallback" aria-hidden="true">{initial}</span>
                )}
                <span className="ea-plugins-preview-dialog-row-copy">
                  <span className="ea-plugins-preview-dialog-row-title">{title}</span>
                  {description.length > 0 ? <span className="ea-plugins-preview-dialog-row-description">{description}</span> : null}
                </span>
                {entry !== undefined ? (
                  <button
                    type="button"
                    className="ea-plugins-preview-dialog-row-action"
                    onClick={() => { onClose(); onOpenPlugin(entry); }}
                  >{messages.previewInstall}</button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <footer className="ea-plugins-preview-dialog-footer">
          <span className="ea-plugins-preview-dialog-count">{formatMessage(messages.shelfMemberCount, { count: members.length })}</span>
        </footer>
      </section>
    </div>
  );
}

/**
 * One popular-grid card, anatomically the member market's plugin row: tile,
 * name, one-line description, the usage/repository footer, and the trailing
 * column with the version over the install button. The name's hit area covers
 * the card; both the name and the install button open the admin detail for the
 * plugin — the preview itself installs nothing.
 */
function PreviewPluginCard({ plugin, messages, locale, onOpen }: {
  readonly plugin: EnterprisePlugin;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onOpen: (plugin: EnterprisePlugin) => void;
}) {
  const usageLabel = formatMessage(messages.previewUsageCount, { count: formatDecimalCount(plugin.usageCount, locale) });
  return (
    <article className="ea-plugins-preview-card" data-plugin-card={plugin.pluginKey}>
      <PluginPreviewTile plugin={plugin} />
      <div className="ea-plugins-preview-copy">
        <button type="button" className="ea-plugins-preview-name" onClick={() => onOpen(plugin)}>{plugin.name}</button>
        <div className="ea-plugins-preview-description" title={plugin.description}>{plugin.description}</div>
        <div className="ea-plugins-preview-footer">
          <span className="ea-plugins-preview-usage">{usageLabel}</span>
          <PreviewRepositoryFacts plugin={plugin} messages={messages} locale={locale} />
        </div>
      </div>
      <span className="ea-plugins-preview-install-column">
        {plugin.versionLabel.length > 0 ? <span className="ea-plugins-preview-version">{plugin.versionLabel}</span> : null}
        <button type="button" className="ea-plugins-preview-install-button" onClick={() => onOpen(plugin)}>{messages.previewInstall}</button>
      </span>
    </article>
  );
}

/**
 * Client preview surface: the member-facing plugin market rendered from the
 * live catalog — the one-row category strip, the featured shelves, then the
 * popular grid over a bounded `listPlugins` window ranked by the served
 * `usageCount` (the member client's `usage_count_desc` order). Every name,
 * description, and shelf shown here is served by the owning plugins module;
 * the panel is presentation only and writes nothing.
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
  const categoriesRef = useRef<HTMLElement | null>(null);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [categoriesOverflow, setCategoriesOverflow] = useState(false);
  const [selectedCode, setSelectedCode] = useState('');
  const [items, setItems] = useState<readonly EnterprisePlugin[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<PluginsMessageIssue | null>(null);
  const [moreError, setMoreError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [openShelfCode, setOpenShelfCode] = useState<string | undefined>();

  // The category strip is one row by default; a taxonomy wider than the panel
  // offers the trailing toggle that wraps every category onto further rows.
  useEffect(() => {
    if (categoriesExpanded) return undefined;
    const measure = (): void => {
      const node = categoriesRef.current;
      if (node === null) return;
      setCategoriesOverflow(node.scrollWidth > node.clientWidth + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('resize', measure); };
  }, [categoriesExpanded, categories]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    if (page <= 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);
    setMoreError(null);
    void service.listPlugins({
      page,
      pageSize: PREVIEW_PAGE_SIZE,
      signal: controller.signal,
      ...(selectedCode.length > 0 ? { categoryCode: selectedCode } : {}),
    }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setTotal(next.total);
      setItems((currentItems) => {
        if (page <= 1) return next.items;
        const seen = new Set(currentItems.map((entry) => entry.pluginKey));
        const appended = next.items.filter((entry) => !seen.has(entry.pluginKey));
        return appended.length === 0 ? currentItems : [...currentItems, ...appended];
      });
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) {
        if (page <= 1) {
          setError({ reason });
        } else {
          setMoreError({ reason });
        }
      }
    }).finally(() => {
      if (current && !controller.signal.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [page, revision, selectedCode, service]);

  const pluginByKey = useMemo(
    () => new Map(items.map((entry) => [entry.pluginKey, entry])),
    [items],
  );
  // The member market serves its popular list by descending usage; the
  // backend-admin list publishes no sort, so the loaded window ranks locally
  // by the served usageCount, exactly as the usage-statistics surface does.
  const visibleItems = useMemo(
    () => [...items].sort((a, b) => pluginUsageCount(b) - pluginUsageCount(a)),
    [items],
  );
  const openShelf = shelves.find((shelf) => shelf.shelfCode === openShelfCode);
  const hasMore = total > items.length;
  const selectCategory = (code: string): void => {
    setSelectedCode(code);
    setPage(1);
  };
  const loadMore = (): void => {
    if (loading || loadingMore || !hasMore) return;
    setPage((current) => current + 1);
  };

  return (
    <div className="ea-plugins-panel-body ea-plugins-preview-catalog">
      <p className="ea-plugins-manage-intro">{messages.previewHint}</p>
      <div className="ea-plugins-preview-scroll">
        <nav
          ref={categoriesRef}
          className={`ea-plugins-preview-categories${categoriesExpanded ? ' is-expanded' : ''}`}
          aria-label={messages.category}
        >
          <button
            type="button"
            aria-pressed={selectedCode.length === 0}
            className={`ea-plugins-preview-category${selectedCode.length === 0 ? ' is-active' : ''}`}
            onClick={() => selectCategory('')}
          >
            {messages.previewFeaturedChip}
          </button>
          {categories.map((category) => (
            <button
              key={category.categoryCode}
              type="button"
              aria-pressed={selectedCode === category.categoryCode}
              className={`ea-plugins-preview-category${selectedCode === category.categoryCode ? ' is-active' : ''}`}
              onClick={() => selectCategory(category.categoryCode)}
            >
              {pluginCategoryDisplayName(category, locale)}
            </button>
          ))}
          {categoriesOverflow || categoriesExpanded ? (
            <button
              type="button"
              className="ea-plugins-preview-category-toggle"
              data-category-toggle=""
              aria-label={categoriesExpanded ? messages.previewCollapseCategories : messages.previewExpandCategories}
              aria-expanded={categoriesExpanded}
              onClick={() => setCategoriesExpanded((value) => !value)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {categoriesExpanded
                  ? <path d="M5 12h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                  : <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />}
              </svg>
            </button>
          ) : null}
        </nav>
        <div className="ea-plugins-preview-content">
          {selectedCode.length === 0 ? (
            shelvesLoading ? (
              <div className="ea-plugins-preview-shelf-grid" role="status" aria-label={messages.loading}>
                <div className="ea-plugins-preview-skeleton" aria-hidden="true" />
                <div className="ea-plugins-preview-skeleton" aria-hidden="true" />
              </div>
            ) : shelvesError.length > 0 ? (
              <div className="ea-message is-error" role="alert">
                <p>{messages.loadFailed} {shelvesError}</p>
                <button className="ea-text-button" type="button" onClick={onRetryShelves}>{messages.retry}</button>
              </div>
            ) : shelves.length > 0 ? (
              <section className="ea-plugins-preview-shelf-grid" aria-label={messages.previewFeaturedChip}>
                {shelves.map((shelf) => (
                  <PreviewShelfCard
                    key={shelf.shelfCode}
                    shelf={shelf}
                    pluginByKey={pluginByKey}
                    categories={categories}
                    messages={messages}
                    locale={locale}
                    onOpenShelf={(next) => setOpenShelfCode(next.shelfCode)}
                    onOpenPlugin={onOpenPlugin}
                  />
                ))}
              </section>
            ) : null
          ) : null}
          <h3 className="ea-plugins-preview-heading">{messages.previewPopularTitle}</h3>
          {loading && items.length === 0 ? (
            <div className="ea-plugins-preview-popular-grid" role="status" aria-label={messages.loading}>
              {Array.from({ length: PREVIEW_SKELETON_COUNT }, (_, index) => (
                <div className="ea-plugins-preview-skeleton" key={index} aria-hidden="true" />
              ))}
            </div>
          ) : error !== null && items.length === 0 ? (
            <div className="ea-plugins-state is-error" role="alert">
              <p>{messages.loadFailed} {issueMessage(error, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : items.length === 0 ? (
            <div className="ea-plugins-state">
              <p>{messages.previewEmpty}</p>
              {selectedCode.length > 0 ? (
                <button className="ea-button" type="button" onClick={() => selectCategory('')}>{messages.resetFilters}</button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="ea-plugins-preview-popular-grid">
                {visibleItems.map((plugin) => (
                  <PreviewPluginCard
                    key={plugin.pluginKey}
                    plugin={plugin}
                    messages={messages}
                    locale={locale}
                    onOpen={onOpenPlugin}
                  />
                ))}
              </div>
              {moreError !== null ? (
                <div className="ea-plugins-state is-error" role="alert">
                  <p>{messages.loadFailed} {issueMessage(moreError, messages)}</p>
                  <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                </div>
              ) : hasMore ? (
                <div className="ea-plugins-preview-load-more">
                  <button className="ea-button" type="button" disabled={loadingMore} onClick={loadMore}>
                    {loadingMore ? messages.previewLoadingMore : messages.previewLoadMore}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      {openShelf !== undefined ? (
        <PreviewShelfDialog
          shelf={openShelf}
          pluginByKey={pluginByKey}
          messages={messages}
          onClose={() => setOpenShelfCode(undefined)}
          onOpenPlugin={onOpenPlugin}
        />
      ) : null}
    </div>
  );
}

/**
 * Featured-plugin management surface: a client-effect preview of the live
 * shelves plus the shelf list. Creating, editing, and deleting shelves
 * reuse the shelf dialogs against `pluginsAdmin.featuredShelves.*`.
 */
function FeaturedPluginsPanel({ shelves, loading, error, messages, locale, categories, pluginByKey, onOpenPlugin, onRetry, onImportPublic, onCreate, onEdit, onDelete }: {
  readonly shelves: readonly EnterpriseFeaturedShelf[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly categories: readonly EnterprisePluginCategory[];
  /** Plugins already read by the list tab, keyed by plugin key, for shelf-card resolution. */
  readonly pluginByKey: ReadonlyMap<string, EnterprisePlugin>;
  readonly onOpenPlugin: (plugin: EnterprisePlugin) => void;
  readonly onRetry: () => void;
  readonly onImportPublic: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (shelf: EnterpriseFeaturedShelf) => void;
  readonly onDelete: (shelf: EnterpriseFeaturedShelf) => void;
}) {
  const [openShelfCode, setOpenShelfCode] = useState<string | undefined>();
  const openShelf = shelves.find((shelf) => shelf.shelfCode === openShelfCode);
  return (
    <div className="ea-plugins-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-plugins-panel-title">
          <h3>{messages.featuredTab}</h3>
          <p>{messages.featuredHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" onClick={onImportPublic}>{messages.importFromPublicMarket}</button>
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
          <div className="ea-plugins-preview-shelf-grid">
            {shelves.map((shelf) => (
              <PreviewShelfCard
                key={shelf.shelfCode}
                shelf={shelf}
                pluginByKey={pluginByKey}
                categories={categories}
                messages={messages}
                locale={locale}
                onOpenShelf={(next) => setOpenShelfCode(next.shelfCode)}
                onOpenPlugin={onOpenPlugin}
              />
            ))}
          </div>
          {openShelf !== undefined ? (
            <PreviewShelfDialog
              shelf={openShelf}
              pluginByKey={pluginByKey}
              messages={messages}
              onClose={() => setOpenShelfCode(undefined)}
              onOpenPlugin={onOpenPlugin}
            />
          ) : null}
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
 * Category management surface over the login-scope taxonomy the owning plugins
 * module serves (ORGANIZATION reads its own organization categories; TENANT
 * reads tenant-global categories): search/filter the live category list,
 * create and edit categories, reorder siblings, jump to the category-filtered
 * plugin list, delete categories, and flip every category in the login scope.
 */
function CategoriesPanel({ categories, loading, error, messages, locale, busy, onRetry, onImportPublic, onOpenCategoryTemplate, onCreate, onEdit, onDelete, onMove, onToggleStatus, onViewPlugins, onBulkEnable, onBulkDisable, onSelectedStatus }: {
  readonly categories: readonly EnterprisePluginCategory[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onImportPublic: () => void;
  readonly onOpenCategoryTemplate: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (category: EnterprisePluginCategory) => void;
  readonly onDelete: (category: EnterprisePluginCategory) => void;
  readonly onMove: (category: EnterprisePluginCategory, direction: EnterprisePluginCategoryMoveDirection) => void;
  readonly onToggleStatus: (category: EnterprisePluginCategory) => void;
  readonly onViewPlugins: (categoryCode: string) => void;
  readonly onBulkEnable: () => void;
  readonly onBulkDisable: () => void;
  readonly onSelectedStatus: (
    categories: readonly EnterprisePluginCategory[],
    status: EnterprisePluginCategoryLifecycleStatus,
  ) => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);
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
  const selectedCategories = visible.filter((category) => selectedIds.has(category.id));
  const allVisibleSelected = visible.length > 0 && visible.every((category) => selectedIds.has(category.id));
  useEffect(() => {
    setSelectedIds(new Set());
  }, [keyword, statusFilter]);
  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = selectedCategories.length > 0 && !allVisibleSelected;
    }
  }, [allVisibleSelected, selectedCategories.length]);
  const toggleCategorySelection = (id: string, checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const toggleVisibleSelection = (checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const category of visible) {
        if (checked) next.add(category.id);
        else next.delete(category.id);
      }
      return next;
    });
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
        <button className="ea-button" type="button" disabled={busy} onClick={onOpenCategoryTemplate}>{messages.importCategoryTemplate}</button>
        <button className="ea-button" type="button" disabled={busy} onClick={onImportPublic}>{messages.importFromPublicMarket}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createCategory}</button>
      </div>
      {!loading && error.length === 0 ? (
        <BulkSelectionBar
          selectedCount={selectedCategories.length}
          selectedLabel={formatMessage(messages.bulkSelectedCount, { count: selectedCategories.length })}
          enableAllLabel={messages.bulkEnableCategories}
          disableAllLabel={messages.bulkDisableCategories}
          enableSelectedLabel={messages.bulkEnableSelected}
          disableSelectedLabel={messages.bulkDisableSelected}
          busy={busy}
          onEnableAll={onBulkEnable}
          onDisableAll={onBulkDisable}
          onEnableSelected={() => {
            onSelectedStatus(selectedCategories, 'active');
            setSelectedIds(new Set());
          }}
          onDisableSelected={() => {
            onSelectedStatus(selectedCategories, 'disabled');
            setSelectedIds(new Set());
          }}
        />
      ) : null}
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
                <th className="ea-check-cell">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={messages.selectAllRows}
                    checked={allVisibleSelected}
                    disabled={visible.length === 0 || busy}
                    onChange={(event) => toggleVisibleSelection(event.currentTarget.checked)}
                  />
                </th>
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
                    <td className="ea-check-cell">
                      <input
                        type="checkbox"
                        aria-label={formatMessage(messages.selectRow, { name: pluginCategoryDisplayName(category, locale) })}
                        checked={selectedIds.has(category.id)}
                        disabled={busy}
                        onChange={(event) => toggleCategorySelection(category.id, event.currentTarget.checked)}
                      />
                    </td>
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
  const [result, setResult] = useState<EnterpriseAdminPluginsPage | null>(null);
  const [summary, setSummary] = useState<EnterprisePluginSummary | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [listLoading, setListLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [listError, setListError] = useState<PluginsMessageIssue | null>(null);
  const [summaryError, setSummaryError] = useState<PluginsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('');
  const loading = listLoading || summaryLoading;
  const error = listError ?? summaryError;

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setListLoading(true);
    setListError(null);
    const category = categoryFilter.length > 0 ? { categoryCode: categoryFilter } : {};
    void service.listPlugins({ page, pageSize, ...category, signal: controller.signal }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setListError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setListLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [categoryFilter, page, pageSize, revision, service]);

  // The summary only describes the active category, not the current page;
  // paging must not re-read the same aggregate.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setSummaryLoading(true);
    setSummaryError(null);
    void service.retrievePluginSummary({
      ...(categoryFilter.length > 0 ? { categoryCode: categoryFilter } : {}),
      signal: controller.signal,
    }).then((nextSummary) => {
      if (current && !controller.signal.aborted) setSummary(nextSummary);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setSummaryError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setSummaryLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [categoryFilter, revision, service]);

  const rows = result?.items ?? [];
  const total = result?.total ?? summary?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const stats = summary === null ? [] : [
    { label: messages.statsLoadedPlugins, value: summary.total },
    { label: messages.statsActivePlugins, value: summary.active },
    { label: messages.statsFeaturedPlugins, value: summary.featured },
    { label: messages.statsDraftPlugins, value: summary.draft },
  ];

  return (
    <div className="ea-plugins-panel-body">
      <p className="ea-plugins-manage-intro">{messages.usageStatsHint}</p>
      <div className="ea-table-toolbar">
        <label className="ea-select-field">
          <span>{messages.category}</span>
          <select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}>
            <option value="">{messages.allCategories}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.categoryCode}>{pluginCategoryDisplayName(category, locale)}</option>
            ))}
          </select>
        </label>
        {result !== null ? (
          <span className="ea-panel-muted">{formatMessage(messages.statsLoadedHint, { loaded: formatNumber(rows.length), total: formatNumber(total) })}</span>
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
        <>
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
          <Pagination
            page={result?.page ?? page}
            pageSize={result?.pageSize ?? pageSize}
            total={total}
            totalPages={totalPages}
            loading={loading}
            messages={messages}
            locale={locale}
            onPage={setPage}
            onPageSize={(size) => { setPageSize(size); setPage(1); }}
          />
        </>
      )}
    </div>
  );
}

function PluginDetailDrawer({ plugin, categoryLabel, messages, locale, onClose, onEdit, onSetRoles, onPublishSettings, onClassification }: {
  readonly plugin: EnterprisePlugin;
  readonly categoryLabel: string;
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly onClose: () => void;
  readonly onEdit: (plugin: EnterprisePlugin) => void;
  readonly onSetRoles: (plugin: EnterprisePlugin) => void;
  readonly onPublishSettings: (plugin: EnterprisePlugin) => void;
  readonly onClassification: (plugin: EnterprisePlugin) => void;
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
            <div><dt>{messages.artifactSourceSection}</dt><dd>{plugin.source === null
              ? messages.sourceNone
              : plugin.source.kind === 'upload'
                ? `${pluginArtifactSourceLabel('upload', messages)} · ${plugin.source.storageKey}`
                : plugin.source.kind === 'git'
                  ? `${pluginArtifactSourceLabel('git', messages)} · ${plugin.source.repositoryUrl} (${plugin.source.repositoryPath})`
                  : `${pluginArtifactSourceLabel(plugin.source.kind, messages)} · ${plugin.source.driveUri}`}</dd></div>
            <div><dt>{messages.tags}</dt><dd>{plugin.tags.length > 0 ? plugin.tags.join(', ') : messages.notProvided}</dd></div>
            <div><dt>{messages.allowedRoles}</dt><dd>{plugin.allowedRoleCodes.length > 0 ? `${formatMessage(messages.roleVisibilityRestrictedCount, { count: plugin.allowedRoleCodes.length })} (${plugin.allowedRoleCodes.join(', ')})` : messages.visibleToAllRoles}</dd></div>
            <div><dt>{messages.usageCount}</dt><dd>{plugin.usageCount}</dd></div>
            <div><dt>{messages.createdAt}</dt><dd>{formatDate(plugin.createdAt, locale)}</dd></div>
            <div><dt>{messages.updatedAt}</dt><dd>{formatDate(plugin.updatedAt, locale)}</dd></div>
          </dl>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
          <button className="ea-button" type="button" onClick={() => onClassification(plugin)}>{messages.classificationAndTags}</button>
          <button className="ea-button" type="button" onClick={() => onSetRoles(plugin)}>{messages.setVisibleRoles}</button>
          <button className="ea-button" type="button" onClick={() => onPublishSettings(plugin)}>{messages.publishingSettings}</button>
          <button className="ea-button is-primary" type="button" onClick={() => onEdit(plugin)}>{messages.editPlugin}</button>
        </footer>
      </aside>
    </div>
  );
}

/**
 * Row-level quick edit for one plugin's visible roles: same picker as the
 * full form, plus the catalog policy state that decides whether the grants
 * actually take effect (grants are stored either way; enforcement follows
 * the tenant policy the operator controls under Distribution policies).
 */
function PluginRolesDialog({ plugin, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin;
  readonly service: EnterpriseAdminPluginsService;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (codes: readonly string[]) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(plugin.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(plugin.allowedRoleCodes);
  const [formError, setFormError] = useState<string | null>(null);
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
    onSubmit(roleVisibilityCodesForMode(mode, codes));
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.setVisibleRoles} · {plugin.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
            {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
            {policyEnabled === null && !policyFailed ? <p className="ea-drawer-hint">{messages.visibilityLoading}</p> : null}
            {policyFailed ? <p className="ea-drawer-hint">{messages.visibilityFailed}</p> : null}
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <RoleVisibilityField
              mode={mode}
              codes={codes}
              busy={busy}
              labels={pluginsRoleVisibilityLabels(messages)}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(nextMode, nextCodes) => { setFormError(null); setMode(nextMode); setCodes(nextCodes); }}
            />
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

interface DroppedEntryLike {
  readonly isFile: boolean;
  readonly isDirectory: boolean;
  readonly name: string;
  readonly fullPath: string;
  readonly file?: (success: (file: File) => void, error?: () => void) => void;
  readonly createReader?: () => {
    readonly readEntries: (success: (entries: DroppedEntryLike[]) => void, error?: () => void) => void;
  };
}

async function collectDroppedPluginFiles(dataTransfer: DataTransfer): Promise<readonly { readonly file: File; readonly path: string }[]> {
  const collect = async (entry: DroppedEntryLike, out: { file: File; path: string }[]): Promise<void> => {
    if (entry.isFile && entry.file !== undefined) {
      const file = await new Promise<File | null>((resolve) => {
        entry.file?.(resolve, () => resolve(null));
      });
      if (file !== null) out.push({ file, path: entry.fullPath.replace(/^\//u, '') });
      return;
    }
    if (!entry.isDirectory || entry.createReader === undefined) return;
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise<DroppedEntryLike[]>((resolve) => {
        reader.readEntries(resolve, () => resolve([]));
      });
      if (batch.length === 0) break;
      for (const child of batch) await collect(child, out);
    }
  };
  const out: { file: File; path: string }[] = [];
  const entries: DroppedEntryLike[] = [];
  for (const item of [...dataTransfer.items]) {
    const entry = item.webkitGetAsEntry?.() as DroppedEntryLike | null;
    if (entry !== null && entry !== undefined) entries.push(entry);
  }
  if (entries.length > 0) {
    for (const entry of entries) await collect(entry, out);
    return out;
  }
  return [...dataTransfer.files].map((file) => ({
    file,
    path: (file as File & { readonly webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

/**
 * Import-first step of plugin creation, mirroring the skills import
 * flow: a dashed dropzone for a plugin folder (compressed client-side
 * into a ZIP) or a picked `.zip`, the harness plugin manifest
 * requirements, then the create drawer with identity fields autofilled
 * from the inspected manifest. Validation runs before upload (manifest
 * presence per the plugins backend detection, manifest name for
 * folders) and again on the upload descriptor; failures surface inline
 * instead of opening the form.
 */
function PluginImportDialog({ messages, onClose, onManualCreate, onUploadFile, onImported }: {
  readonly messages: PluginsMessages;
  readonly onClose: () => void;
  readonly onManualCreate: () => void;
  readonly onUploadFile: (file: File) => Promise<EnterpriseUploadedPluginArchive>;
  readonly onImported: (uploaded: EnterpriseUploadedPluginArchive) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const zoneRef = useRef<HTMLButtonElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useDialogFocus(true, onClose, dialogRef, zoneRef);
  const busy = uploading || preparing;

  const upload = async (file: File): Promise<void> => {
    setError(null);
    setUploading(true);
    setPickedName(file.name);
    try {
      const uploaded = await onUploadFile(file);
      if (uploaded.manifestFilePath === null || uploaded.name === null) {
        setError(messages.importInvalidManifest);
        return;
      }
      onImported(uploaded);
    } catch {
      setError(messages.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  const handleFolderFiles = async (collected: readonly { readonly file: File; readonly path: string }[]): Promise<void> => {
    const normalize = (path: string): string => path.replaceAll('\\', '/').replace(/^\/+/u, '');
    const stripRoot = (path: string): string => {
      const segments = normalize(path).split('/').filter((segment) => segment.length > 0 && segment !== '.');
      return segments.length > 1 ? segments.slice(1).join('/') : segments[0] ?? '';
    };
    const entries = collected
      .map((entry) => ({ ...entry, path: stripRoot(entry.path) }))
      .filter((entry) => entry.path.length > 0 && !entry.path.endsWith('/'));
    const manifestPath = findPluginManifestEntry(entries.map((entry) => entry.path));
    if (manifestPath === null) {
      setError(messages.importMissingManifest);
      return;
    }
    const manifestEntry = entries.find((entry) => entry.path === manifestPath);
    if (manifestEntry === undefined) {
      setError(messages.importMissingManifest);
      return;
    }
    const facts = parsePluginManifest(await manifestEntry.file.text());
    if (facts.name === undefined) {
      setError(messages.importInvalidManifest);
      return;
    }
    const rootName = normalize(collected[0]?.path ?? '').split('/')[0] || 'plugin';
    const zipEntries = await Promise.all(entries.map(async (entry) => ({
      name: entry.path,
      data: await entry.file.arrayBuffer(),
      modifiedAt: entry.file.lastModified,
    })));
    const blob = createStoredZipArchive(zipEntries);
    await upload(new File([blob], `${rootName}.zip`, { type: 'application/zip' }));
  };

  const handleZipFile = async (file: File): Promise<void> => {
    const invalid = zipFileValidationError(file.name, file.size, messages);
    if (invalid !== null) {
      setError(invalid);
      return;
    }
    let names: readonly string[];
    try {
      names = listZipEntryNames(await file.arrayBuffer());
    } catch {
      setError(messages.importInvalidZip);
      return;
    }
    if (findPluginManifestEntry(names) === null) {
      setError(messages.importMissingManifest);
      return;
    }
    await upload(file);
  };

  const runFolderImport = async (collected: readonly { readonly file: File; readonly path: string }[]): Promise<void> => {
    setPreparing(true);
    try {
      await handleFolderFiles(collected);
    } catch {
      setError(messages.uploadFailed);
    } finally {
      setPreparing(false);
    }
  };

  /**
   * "Choose folder" prefers the browser directory picker (File System Access
   * API), a real directory dialog that cannot be confused with the ZIP file
   * picker. Without it (or when a cross-origin iframe rejects it) the hidden
   * `<input webkitdirectory>` input is used as before.
   */
  const chooseFolder = async (): Promise<void> => {
    if (busy) return;
    setError(null);
    let collected: readonly { readonly file: File; readonly path: string }[] | null;
    try {
      collected = await pickDirectoryFilesWithBrowser();
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      if (reason instanceof DOMException && reason.name === 'SecurityError') {
        folderInputRef.current?.click();
        return;
      }
      setError(messages.uploadFailed);
      return;
    }
    if (collected === null) {
      folderInputRef.current?.click();
      return;
    }
    if (collected.length === 0) {
      setError(messages.importMissingManifest);
      return;
    }
    await runFolderImport(collected);
  };

  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-modal ea-plugins-import-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{messages.importPluginTitle}</h2>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <div className="ea-plugins-import-body">
          <button
            ref={zoneRef}
            className={`ea-plugins-import-zone${dragActive ? ' is-drag-active' : ''}`}
            type="button"
            data-upload-drag-active={dragActive || undefined}
            disabled={busy}
            onClick={() => { void chooseFolder(); }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              if (busy) return;
              void (async () => {
                try {
                  const collected = await collectDroppedPluginFiles(event.dataTransfer);
                  const first = collected[0];
                  if (first === undefined) return;
                  if (collected.length === 1 && first.file.name.toLowerCase().endsWith('.zip') && !first.path.includes('/')) {
                    await handleZipFile(first.file);
                  } else {
                    await runFolderImport(collected);
                  }
                } catch {
                  setError(messages.uploadFailed);
                }
              })();
            }}
          >
            <span className="ea-plugins-import-icon" aria-hidden="true">⇧</span>
            <strong>{busy ? messages.uploadingArchive : messages.importDropHint}</strong>
            {pickedName !== null ? <small>{pickedName}</small> : null}
          </button>
          <input
            ref={(element) => {
              folderInputRef.current = element;
              element?.setAttribute('webkitdirectory', '');
            }}
            className="ea-plugins-visually-hidden"
            type="file"
            multiple
            aria-label={messages.importSelectFolder}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              const hasRelativePath = files.some((file) => {
                const relative = (file as File & { readonly webkitRelativePath?: string }).webkitRelativePath;
                return typeof relative === 'string' && relative.length > 0;
              });
              if (files.length > 0 && !hasRelativePath) {
                setError(messages.importFolderUnsupported);
                return;
              }
              void runFolderImport(files.map((file) => ({
                file,
                path: (file as File & { readonly webkitRelativePath?: string }).webkitRelativePath || file.name,
              })));
            }}
          />
          <input
            ref={zipInputRef}
            className="ea-plugins-visually-hidden"
            type="file"
            accept=".zip,application/zip"
            aria-label={messages.importSelectZip}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file !== undefined && file !== null) void handleZipFile(file);
            }}
          />
          {error !== null ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
          <div className="ea-plugins-import-requirements">
            <h3>{messages.importRequirementsTitle}</h3>
            <p>{messages.importRequirementManifest}</p>
            <p>{messages.importRequirementManifestName}</p>
          </div>
        </div>
        <footer className="ea-drawer-footer ea-plugins-import-footer">
          <button
            className="ea-text-button ea-plugins-import-link"
            type="button"
            disabled={busy}
            onClick={() => { void chooseFolder(); }}
          >{messages.importSelectFolder}</button>
          <button
            className="ea-text-button ea-plugins-import-link"
            type="button"
            disabled={busy}
            onClick={() => zipInputRef.current?.click()}
          >{messages.importSelectZip}</button>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={busy} onClick={onManualCreate}>{messages.importManualCreate}</button>
        </footer>
      </section>
    </div>
  );
}

/**
 * Standalone publishing-settings quick edit, launched from the row
 * operations menu (or the detail drawer): visibility, lifecycle,
 * implementation, provider, featured order/icon, and the featured flag
 * live here instead of the create/edit form, which keeps server defaults
 * on creation. Saving sends only the publishing fields.
 */
function PluginPublishSettingsDialog({ plugin, messages, busy, error, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterprisePluginUpdateCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [visibility, setVisibility] = useState<EnterprisePluginVisibility>(plugin.visibility);
  const [lifecycleStatus, setLifecycleStatus] = useState<Exclude<EnterprisePluginLifecycleStatus, 'deleted'>>(
    plugin.status === 'deleted' ? 'draft' : plugin.status,
  );
  const [implementationType, setImplementationType] = useState<EnterprisePluginImplementationType>(
    IMPLEMENTATION_TYPES.includes(plugin.implementationType as EnterprisePluginImplementationType)
      ? (plugin.implementationType as EnterprisePluginImplementationType)
      : 'sdkwork-native',
  );
  const [provider, setProvider] = useState(plugin.provider);
  const [featuredOrder, setFeaturedOrder] = useState(String(plugin.featuredOrder));
  const [iconUrl, setIconUrl] = useState(plugin.iconUrl ?? '');
  const [featured, setFeatured] = useState(plugin.featured);
  const [formError, setFormError] = useState<string | null>(null);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmedOrder = featuredOrder.trim();
    if (trimmedOrder.length > 0) {
      const parsed = Number(trimmedOrder);
      if (!Number.isSafeInteger(parsed) || parsed < -2147483648 || parsed > 2147483647) {
        setFormError(messages.invalidFeaturedOrder);
        return;
      }
    }
    onSubmit({
      visibility,
      lifecycleStatus,
      implementationType,
      featured,
      ...(provider.trim().length > 0 ? { provider: provider.trim() } : {}),
      ...(iconUrl.trim().length > 0 ? { iconUrl: iconUrl.trim() } : {}),
      ...(trimmedOrder.length > 0 ? { featuredOrder: Number(trimmedOrder) } : {}),
    });
  };
  const combinedError = formError ?? error;
  const clearError = (): void => setFormError(null);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.publishingSettings} · {plugin.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.sectionPublishingHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.visibility}</span>
                <select value={visibility} disabled={busy} onChange={(event) => { clearError(); setVisibility(event.target.value as EnterprisePluginVisibility); }}>
                  <option value="private">{messages.visibilityPrivate}</option>
                  <option value="tenant">{messages.visibilityTenant}</option>
                  <option value="organization">{messages.visibilityOrganization}</option>
                  <option value="public">{messages.visibilityPublic}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.status}</span>
                <select value={lifecycleStatus} disabled={busy} onChange={(event) => { clearError(); setLifecycleStatus(event.target.value as Exclude<EnterprisePluginLifecycleStatus, 'deleted'>); }}>
                  <option value="draft">{messages.statusDraft}</option>
                  <option value="active">{messages.statusActive}</option>
                  <option value="disabled">{messages.statusDisabled}</option>
                  <option value="archived">{messages.statusArchived}</option>
                </select>
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.implementationType}</span>
                <select value={implementationType} disabled={busy} onChange={(event) => { clearError(); setImplementationType(event.target.value as EnterprisePluginImplementationType); }}>
                  {IMPLEMENTATION_TYPES.map((entry) => (
                    <option key={entry} value={entry}>{entry}</option>
                  ))}
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.provider}</span>
                <input value={provider} disabled={busy} onChange={(event) => { clearError(); setProvider(event.target.value); }} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.featuredOrder}</span>
              <input
                value={featuredOrder}
                inputMode="numeric"
                disabled={busy}
                aria-invalid={formError !== null}
                onChange={(event) => { clearError(); setFeaturedOrder(event.target.value); }}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.iconUrl}</span>
              <input value={iconUrl} disabled={busy} onChange={(event) => { clearError(); setIconUrl(event.target.value); }} />
            </label>
            <label className="ea-form-field">
              <input type="checkbox" checked={featured} disabled={busy} onChange={(event) => { clearError(); setFeatured(event.currentTarget.checked); }} /> {messages.featuredField}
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

/**
 * Standalone classification quick edit (category + tags), launched from
 * the row operations menu or the detail drawer. Kept out of the
 * create/edit form so creation stays quick; saving sends only the
 * classification fields.
 */
function PluginClassificationDialog({ plugin, categories, messages, locale, busy, error, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin;
  readonly categories: readonly EnterprisePluginCategory[];
  readonly messages: PluginsMessages;
  readonly locale: PluginsLocale;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterprisePluginUpdateCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [categoryCode, setCategoryCode] = useState(plugin.categoryCode ?? '');
  const [tags, setTags] = useState<readonly string[]>(plugin.tags);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit({
      ...(categoryCode.length > 0 ? { categoryCode } : {}),
      tags,
    });
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.classificationAndTags} · {plugin.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.sectionClassificationHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            <label className="ea-form-field">
              <span>{messages.category}</span>
              <select value={categoryCode} disabled={busy} onChange={(event) => setCategoryCode(event.target.value)}>
                <option value="">{messages.uncategorized}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.categoryCode}>{pluginCategoryDisplayName(category, locale)}</option>
                ))}
              </select>
            </label>
            <TagsInput
              label={messages.tags}
              hint={messages.tagsHint}
              placeholder={messages.tagPlaceholder}
              removeTagLabel={messages.removeTag}
              duplicateMessage={messages.duplicateTag}
              values={tags}
              disabled={busy}
              onChange={setTags}
            />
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
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly roleVisibilityMode: RoleVisibilityMode;
  readonly featured: boolean;
  readonly featuredOrder: string;
  readonly iconUrl: string;
  readonly artifact: PluginArtifactFormValues;
}

function PluginFormDialog({ plugin, messages, busy, error, onUploadFile, drivePickerPort, initialImport, onClose, onSubmit }: {
  readonly plugin: EnterprisePlugin | null;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedPluginArchive>;
  readonly drivePickerPort?: DrivePickerPort;
  /** Verified import-first upload descriptor prefilling identity and artifact fields on create. */
  readonly initialImport?: EnterpriseUploadedPluginArchive;
  readonly onClose: () => void;
  readonly onSubmit: (values: PluginFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const featuredOrderRef = useRef<HTMLInputElement>(null);
  const editing = plugin !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<PluginFormValues>(() => ({
    pluginKey: plugin?.pluginKey ?? '',
    name: plugin?.name ?? initialImport?.name ?? '',
    description: plugin?.description ?? initialImport?.description ?? '',
    categoryCode: plugin?.categoryCode ?? '',
    versionLabel: plugin?.versionLabel ?? initialImport?.version ?? '0.1.0',
    provider: plugin?.provider ?? '',
    implementationType: (IMPLEMENTATION_TYPES.includes(plugin?.implementationType as EnterprisePluginImplementationType)
      ? plugin?.implementationType as EnterprisePluginImplementationType
      : 'sdkwork-native'),
    visibility: plugin?.visibility ?? 'tenant',
    lifecycleStatus: (plugin !== null && plugin.status !== 'deleted' ? plugin.status : 'draft'),
    tags: plugin?.tags ?? [],
    allowedRoleCodes: plugin?.allowedRoleCodes ?? [],
    roleVisibilityMode: roleVisibilityModeForCodes(plugin?.allowedRoleCodes),
    featured: plugin?.featured ?? false,
    featuredOrder: plugin !== null ? String(plugin.featuredOrder) : '',
    iconUrl: plugin?.iconUrl ?? '',
    artifact: initialImport !== undefined && plugin === null
      ? { ...pluginArtifactValuesFromSource(null), ...uploadedPluginArchiveDraft(initialImport.fileName, initialImport) }
      : pluginArtifactValuesFromSource(plugin?.source ?? null),
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'name' | 'featuredOrder' | 'artifact' | null>(null);
  const [touched, setTouched] = useState<Readonly<Record<string, boolean>>>({});
  const touch = (field: string): void => setTouched((current) => (current[field] ? current : { ...current, [field]: true }));
  const update = (patch: Partial<PluginFormValues>): void => {
    setFormError(null);
    setErrorField(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const updateArtifact = (patch: Partial<PluginArtifactFormValues>): void => {
    setFormError(null);
    setErrorField(null);
    setValues((current) => ({ ...current, artifact: { ...current.artifact, ...patch } }));
  };
  const reject = (message: string, field: 'name' | 'featuredOrder' | 'artifact'): void => {
    setFormError(message);
    setErrorField(field);
    touch(field);
    if (field === 'name') nameRef.current?.focus();
    else if (field === 'featuredOrder') featuredOrderRef.current?.focus();
    else formRef.current?.querySelector<HTMLElement>('.ea-plugins-artifact-form input:not([type="radio"]), .ea-plugins-artifact-form select')?.focus();
  };
  const handleArchiveUploaded = (uploaded: EnterpriseUploadedPluginArchive): void => {
    setValues((current) => ({
      ...current,
      name: current.name.trim().length > 0 ? current.name : (uploaded.name ?? current.name),
      description: current.description.trim().length > 0 ? current.description : (uploaded.description ?? current.description),
      versionLabel: current.versionLabel.trim() === '0.1.0' && uploaded.version ? uploaded.version : current.versionLabel,
    }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (values.name.trim().length === 0) { reject(messages.requiredName, 'name'); return; }
    if (values.featuredOrder.trim().length > 0) {
      const parsed = Number(values.featuredOrder.trim());
      if (!Number.isSafeInteger(parsed) || parsed < -2147483648 || parsed > 2147483647) {
        reject(messages.invalidFeaturedOrder, 'featuredOrder'); return;
      }
    }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    const artifactError = pluginArtifactValidationError(values.artifact, messages);
    if (artifactError !== null) { reject(artifactError, 'artifact'); return; }
    onSubmit({
      ...values,
      pluginKey: editing
        ? values.pluginKey
        : generateEntityCode(values.name, { fallback: 'plugin', maxBaseLength: 40 }),
    });
  };
  const combinedError = formError ?? error;
  const fieldErrorId = (name: string): string => `${titleId}-${name}-error`;
  const nameError = values.name.trim().length === 0 && (touched.name || errorField === 'name')
    ? messages.requiredName
    : null;
  const basicComplete = values.name.trim().length > 0;
  const artifactComplete = pluginArtifactValidationError(values.artifact, messages) === null;
  const sectionBadge = (complete: boolean): ReactNode => (complete ? (
    <span className="ea-plugins-section-complete">✓ {messages.sectionComplete}</span>
  ) : null);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-plugins-form-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header ea-plugins-form-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editPlugin : messages.createPlugin}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form ref={formRef} className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
          <div className="ea-drawer-body">
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <p className="ea-drawer-hint">{messages.pluginFormHint}</p>
            <section className="ea-form-section" aria-label={messages.basicInfo}>
              <div className="ea-plugins-form-section-head">
                <span className="ea-plugins-step-index" aria-hidden="true">1</span>
                <div>
                  <h3 className="ea-form-section-title">{messages.basicInfo}</h3>
                  <p>{messages.sectionBasicHint}</p>
                </div>
                {sectionBadge(basicComplete)}
              </div>
            <label className="ea-form-field">
              <span>{messages.displayNameField} <em aria-hidden="true">*</em></span>
              <input
                ref={nameRef}
                value={values.name}
                disabled={busy}
                aria-invalid={nameError !== null}
                aria-describedby={nameError !== null ? fieldErrorId('name') : undefined}
                onChange={(event) => update({ name: event.target.value })}
                onBlur={() => touch('name')}
              />
              {nameError !== null ? <small id={fieldErrorId('name')} className="ea-plugins-field-error">{nameError}</small> : null}
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionField}</span>
              <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.versionLabel}</span>
              <input value={values.versionLabel} disabled={busy} onChange={(event) => update({ versionLabel: event.target.value })} />
            </label>
            </section>
            <section className="ea-form-section" aria-label={messages.artifactSourceSection}>
              <div className="ea-plugins-form-section-head">
                <span className="ea-plugins-step-index" aria-hidden="true">2</span>
                <div>
                  <h3 className="ea-form-section-title">{messages.artifactSourceSection}</h3>
                  <p>{messages.sectionArtifactHint}</p>
                </div>
                {sectionBadge(artifactComplete)}
              </div>
              <PluginArtifactSourceFields
                values={values.artifact}
                update={updateArtifact}
                messages={messages}
                busy={busy}
                {...(onUploadFile === undefined ? {} : { onUploadFile })}
                {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
                onArchiveUploaded={handleArchiveUploaded}
              />
            </section>
          </div>
          <footer className="ea-drawer-footer ea-drawer-footer-split">
            <span className="ea-plugins-required-note">{messages.requiredFieldsHint}</span>
            <div>
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}


interface PluginCategoryFormValues {
  readonly categoryCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly parentId: string;
  readonly sortOrder: string;
  readonly iconRef: string;
  readonly tags: readonly string[];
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
    tags: category?.tags ?? [],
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
    if (values.name.trim().length === 0) { setFormError(messages.requiredCategoryName); return; }
    if (values.sortOrder.trim().length > 0) {
      const sortOrder = Number(values.sortOrder.trim());
      if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) { setFormError(messages.invalidSortOrder); return; }
    }
    onSubmit(editing
      ? values
      : {
          ...values,
          categoryCode: generateUniqueEntityCode(values.name, categories.map((entry) => entry.categoryCode), {
            fallback: 'category',
            maxBaseLength: 40,
          }),
        });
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
            <label className="ea-form-field">
              <span>{messages.categoryIconRef}</span>
              <input value={values.iconRef} disabled={busy} onChange={(event) => update({ iconRef: event.target.value })} />
            </label>
            <TagsInput
              label={messages.tags}
              hint={messages.tagsHint}
              placeholder={messages.tagPlaceholder}
              removeTagLabel={messages.removeTag}
              duplicateMessage={messages.duplicateTag}
              values={values.tags}
              disabled={busy}
              onChange={(tags) => update({ tags })}
            />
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
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const [pickerIndex, setPickerIndex] = useState<number | null>(null);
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
  }, [messages, optionsAttempt, service]);
  const pluginByKey = useMemo(
    () => new Map((options ?? []).map((plugin) => [plugin.pluginKey, plugin] as const)),
    [options],
  );
  const shelfMemberItem = (plugin: EnterprisePlugin): CatalogItemPickerItem => ({
    key: plugin.pluginKey,
    name: plugin.name,
    description: plugin.pluginKey,
    searchText: `${plugin.name} ${plugin.pluginKey} ${plugin.description}`,
  });
  const selectedMemberItem = (member: PluginShelfMemberFormValue): CatalogItemPickerItem | null => {
    if (member.itemKey.length === 0) return null;
    const plugin = pluginByKey.get(member.itemKey);
    // A member whose plugin left the catalogue still echoes its key so
    // the row never renders blank before the operator replaces it.
    return plugin === undefined ? { key: member.itemKey, name: member.itemKey } : shelfMemberItem(plugin);
  };
  const pickerItems = useMemo<readonly CatalogItemPickerItem[]>(() => {
    const ownKey = pickerIndex === null ? undefined : members[pickerIndex]?.itemKey;
    const taken = new Set(members.map((member) => member.itemKey).filter((key) => key.length > 0));
    return (options ?? []).map((plugin) => {
      const alreadyAdded = plugin.pluginKey !== ownKey && taken.has(plugin.pluginKey);
      return {
        ...shelfMemberItem(plugin),
        ...(alreadyAdded ? { disabled: true, disabledLabel: messages.shelfMemberAlreadySelected } : {}),
      };
    });
  }, [members, messages.shelfMemberAlreadySelected, options, pickerIndex]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0 || members.some((member) => member.itemKey.length === 0)) { setFormError(messages.requiredShelfMember); return; }
    if (kind === 'item' && members.length !== 1) { setFormError(messages.itemShelfSingleMember); return; }
    onSubmit({
      ...(editing && shelf !== null ? { shelfCode: code, previousShelfCode: shelf.shelfCode } : {}),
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
            <label className="ea-form-field">
              <span>{messages.shelfTitle}</span>
              <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
            </label>
            {editing ? (
              <label className="ea-form-field">
                <span>{messages.shelfCode}</span>
                <input value={shelfCode} maxLength={128} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
                <small>{messages.shelfCodeHint}</small>
              </label>
            ) : null}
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
                <CatalogItemField
                  label={messages.shelfMemberKey}
                  item={selectedMemberItem(member)}
                  selectLabel={messages.selectShelfMember}
                  changeLabel={messages.changeShelfMember}
                  emptyLabel={messages.shelfMemberPlaceholder}
                  disabled={busy}
                  renderLeading={(item) => {
                    const plugin = pluginByKey.get(item.key);
                    return plugin === undefined ? null : <PluginAvatar plugin={plugin} />;
                  }}
                  onOpen={() => { setFormError(null); setPickerIndex(index); }}
                />
                <label className="ea-form-field">
                  <input
                    type="checkbox"
                    checked={member.installWithCollection}
                    disabled={busy}
                    onChange={(event) => setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, installWithCollection: event.currentTarget.checked } : entry)))}
                  /> {messages.shelfInstallWithCollection}
                </label>
                {members.length > 1 ? (
                  <button className="ea-text-button ea-plugins-member-remove" type="button" disabled={busy} onClick={() => { setPickerIndex(null); setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index)); }}>{messages.removeShelfMember}</button>
                ) : null}
              </div>
            ))}
            <button
              className="ea-button"
              type="button"
              disabled={busy}
              onClick={() => {
                setFormError(null);
                setMembers((current) => [...current, { itemKey: '', installWithCollection: true }]);
                setPickerIndex(members.length);
              }}
            >
              + {messages.addShelfMember}
            </button>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
      {pickerIndex !== null && members[pickerIndex] !== undefined ? (
        <CatalogItemPickerDialog
          title={messages.selectShelfMember}
          items={options === null ? null : pickerItems}
          labels={pluginShelfMemberPickerLabels(messages)}
          loading={options === null && optionsError.length === 0}
          loadError={optionsError}
          busy={busy}
          initialSelectedKeys={members[pickerIndex]?.itemKey ? [members[pickerIndex].itemKey] : []}
          renderLeading={(item) => {
            const plugin = pluginByKey.get(item.key);
            return plugin === undefined ? null : <PluginAvatar plugin={plugin} />;
          }}
          onClose={() => setPickerIndex(null)}
          onRetry={() => { setOptions(null); setOptionsError(''); setOptionsAttempt((current) => current + 1); }}
          onConfirm={(keys) => {
            const key = keys[0];
            if (key !== undefined) {
              setFormError(null);
              setMembers((current) => current.map((entry, entryIndex) => (entryIndex === pickerIndex ? { ...entry, itemKey: key } : entry)));
            }
            setPickerIndex(null);
          }}
        />
      ) : null}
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
