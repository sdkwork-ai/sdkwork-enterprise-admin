import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import './applications.css';
import {
  generateEntityCode,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  showSuccessToast,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  createRoleVisibilityLabels,
  RoleVisibilityField,
  type RoleVisibilityLabels,
} from '@sdkwork/enterprise-admin-pc-ui';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import {
  ApplicationPublicMarketDialog,
  type ApplicationPublicMarketKind,
} from '../components/ApplicationPublicMarketDialog.tsx';
import { useCursorPaging } from '../hooks/useCursorPaging.ts';
import {
  applicationsMessagesFor,
  type ApplicationsLocale,
  type ApplicationsMessages,
} from '../i18n.ts';
import {
  APPLICATION_LIFECYCLE_STATUSES,
  APPLICATION_REVIEW_STATUSES,
  APPLICATION_STATUSES,
  APPLICATION_VISIBILITIES,
  EnterpriseAdminApplicationsServiceError,
  EnterpriseAdminApplicationsValidationError,
  type ApplicationListingSummary,
  type ApplicationCategory,
  type ApplicationCollection,
  type ApplicationFeaturedSlot,
  type ApplicationLifecycleStatus,
  type ApplicationMetricSnapshot,
  type ApplicationOperatorDashboard,
  type ApplicationPage,
  type ApplicationReviewStatus,
  type ApplicationStatus,
  type ApplicationVisibility,
  type ApplicationVisibilityPolicy,
  type EnterpriseAdminApplicationsService,
  type PublishedApplication,
} from '../services/enterpriseAdminApplicationsService.ts';
import type {
  ClientDownloadGrant,
  ClientReleaseArtifact,
  ClientReleaseArtifactPage,
  ClientReleaseRecord,
} from '../services/enterpriseAdminClientDownloadsService.ts';

export interface AdminApplicationsPageProps {
  readonly service: EnterpriseAdminApplicationsService;
  readonly locale: ApplicationsLocale;
  /** IAM role directory injected by the composition root; visibility grants are picked, never typed. */
  readonly roleOptionsPort?: RoleOptionsPort;
}

type ApplicationsTab = 'preview' | 'list' | 'featured' | 'categories' | 'policies' | 'stats';
const APPLICATIONS_TABS: readonly ApplicationsTab[] = ['preview', 'list', 'featured', 'categories', 'policies', 'stats'];
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const OPTIONS_PAGE_SIZE = 200;
const OPTIONS_MAX_PAGES = 10;

export function formatApplicationsMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function roleVisibilityBadgeLabel(codes: readonly string[], messages: ApplicationsMessages): string {
  return codes.length === 0
    ? messages.visibleToAllRoles
    : formatApplicationsMessage(messages.roleVisibilityRestrictedCount, { count: codes.length });
}

/** Maps a typed service/validation failure to localized copy for this page. */
export function applicationsErrorMessage(reason: unknown, messages: ApplicationsMessages): string {
  if (reason instanceof EnterpriseAdminApplicationsValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminApplicationsServiceError) {
    const values: Readonly<Record<EnterpriseAdminApplicationsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.publicImportRequiresOrganization,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return values[reason.code];
  }
  return messages.operationFailed;
}

const LISTING_STATUS_LABELS: Readonly<Record<ApplicationStatus, keyof ApplicationsMessages>> = {
  draft: 'statusDraft',
  active: 'statusActive',
  suspended: 'statusSuspended',
  delisted: 'statusDelisted',
  deleted: 'statusDeleted',
};
const LISTING_STATUS_TONES: Readonly<Record<ApplicationStatus, string>> = {
  draft: 'is-inactive',
  active: 'is-active',
  suspended: 'is-pending',
  delisted: 'is-expired',
  deleted: 'is-expired',
};
const REVIEW_STATUS_LABELS: Readonly<Record<ApplicationReviewStatus, keyof ApplicationsMessages>> = {
  not_submitted: 'reviewNotSubmitted',
  pending: 'reviewPending',
  in_review: 'reviewInReview',
  approved: 'reviewApproved',
  rejected: 'reviewRejected',
};
const REVIEW_STATUS_TONES: Readonly<Record<ApplicationReviewStatus, string>> = {
  not_submitted: 'is-inactive',
  pending: 'is-pending',
  in_review: 'is-pending',
  approved: 'is-active',
  rejected: 'is-error',
};
const VISIBILITY_LABELS: Readonly<Record<ApplicationVisibility, keyof ApplicationsMessages>> = {
  visible: 'visibilityVisible',
  hidden: 'visibilityHidden',
  featured: 'visibilityFeatured',
};
const VISIBILITY_TONES: Readonly<Record<ApplicationVisibility, string>> = {
  visible: 'is-active',
  hidden: 'is-inactive',
  featured: 'is-active',
};
const TYPE_LABELS: Readonly<Record<PublishedApplication['listingType'], keyof ApplicationsMessages>> = {
  app: 'typeApp',
  game: 'typeGame',
  plugin: 'typePlugin',
  extension: 'typeExtension',
};
const PRICING_LABELS: Readonly<Record<PublishedApplication['pricingModel'], keyof ApplicationsMessages>> = {
  free: 'pricingFree',
  paid: 'pricingPaid',
  freemium: 'pricingFreemium',
  subscription: 'pricingSubscription',
};
const LIFECYCLE_LABELS: Readonly<Record<ApplicationLifecycleStatus, keyof ApplicationsMessages>> = {
  active: 'lifecycleActive',
  suspended: 'lifecycleSuspended',
  delisted: 'lifecycleDelisted',
};

function formatDate(value: string | null, locale: ApplicationsLocale): string {
  if (value === null) return '';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(timestamp));
}

function formatDateTime(value: string | null, locale: ApplicationsLocale): string {
  if (value === null) return '';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
}

function formatNumber(value: number, locale: ApplicationsLocale): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** Groups an i64 decimal string without converting it through Number (API_SPEC §13.6). */
function formatInt64(value: string, locale: ApplicationsLocale): string {
  if (!/^[+-]?\d+$/u.test(value)) return value;
  try {
    return new Intl.NumberFormat(locale).format(BigInt(value));
  } catch {
    return value;
  }
}

function formatFileSize(value: string, locale: ApplicationsLocale): string {
  if (!/^[0-9]+$/u.test(value)) return value;
  const bytes = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(bytes)) return value;
  return `${new Intl.NumberFormat(locale).format(bytes)} B`;
}

/** Only renders operator-provided links with an http(s) scheme. */
function safeHttpUrl(value: string | null): string | null {
  if (value === null) return null;
  return /^https?:\/\//iu.test(value) ? value : null;
}

function primaryCategoryOf(app: PublishedApplication): PublishedApplication['categories'][number] | undefined {
  return app.categories.find((binding) => binding.isPrimary) ?? app.categories[0];
}

function categoryDisplayName(category: ApplicationCategory, locale: ApplicationsLocale): string {
  const preferred = category.localizations.find((entry) => entry.locale === locale)
    ?? category.localizations.find((entry) => entry.locale.startsWith(locale.split('-')[0] ?? locale))
    ?? category.localizations[0];
  return preferred?.displayName ?? category.categoryCode;
}

function localizationOf(category: ApplicationCategory | null, locale: string): ApplicationCategory['localizations'][number] | undefined {
  return category?.localizations.find((entry) => entry.locale === locale);
}

/**
 * Stable tile hue for one application, hashed from its app key so repeated
 * renders keep one identity. The icon media reference is an opaque resource
 * id, not a URL, so the tile renders the display-name initial instead of
 * fabricating an icon URL.
 */
function ApplicationAvatar({ app, large = false }: { readonly app: PublishedApplication; readonly large?: boolean }) {
  const seed = app.appKey || app.id;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  const hue = hash % 360;
  const initial = [...app.displayName.trim()][0] ?? '?';
  return (
    <span
      className={`ea-applications-avatar${large ? ' is-large' : ''}`}
      aria-hidden="true"
      style={{ backgroundColor: `hsl(${hue} 55% 88%)`, color: `hsl(${hue} 45% 32%)` }}
    >
      {initial.toUpperCase()}
    </span>
  );
}

function TableState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: React.ReactNode;
}) {
  return (
    <div className={`ea-applications-state${alert ? ' is-error' : ''}`}>
      <p role={loading ? 'status' : undefined}>{title}</p>
      {description ? <small>{description}</small> : null}
      {action}
    </div>
  );
}

interface IssueState { readonly reason: unknown }

/**
 * Published applications page for the Enterprise Admin PC surface.
 *
 * Data source: the Appstore backend-admin API only, through the injected
 * service — `appstore.listings.admin.*` for the published inventory and its
 * visibility/lifecycle transitions, `appstore.catalog.admin.*` plus the
 * category/collection/featured writes for storefront curation,
 * `appstore.metrics.listings.retrieve` and
 * `appstore.analytics.operator.dashboard.retrieve` for statistics, and the
 * release inventory + download grants for the detail drawer. The page never
 * builds a URL, size, checksum, or tenant scope itself.
 */
export function AdminApplicationsPage({ service, locale, roleOptionsPort }: AdminApplicationsPageProps) {
  const messages = applicationsMessagesFor(locale);
  const [activeTab, setActiveTab] = useState<ApplicationsTab>('list');
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<ApplicationsTab>>(() => new Set(['list']));
  const selectTab = (tab: ApplicationsTab): void => {
    setActiveTab(tab);
    setVisitedTabs((current) => current.has(tab) ? current : new Set([...current, tab]));
  };
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'all'>('all');
  const [reviewFilter, setReviewFilter] = useState<ApplicationReviewStatus | 'all'>('all');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<ApplicationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<IssueState | null>(null);
  const [applicationSummary, setApplicationSummary] = useState<ApplicationListingSummary | null>(null);
  const [summaryError, setSummaryError] = useState<unknown | null>(null);
  const [revision, setRevision] = useState(0);
  const [featuredSlots, setFeaturedSlots] = useState<readonly ApplicationFeaturedSlot[]>([]);
  const [collections, setCollections] = useState<readonly ApplicationCollection[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredError, setFeaturedError] = useState<string>('');
  const [featuredRevision, setFeaturedRevision] = useState(0);
  const featuredLoadedRevision = useRef<number | null>(null);
  const [listingOptions, setListingOptions] = useState<readonly PublishedApplication[] | null>(null);
  const [listingOptionsError, setListingOptionsError] = useState<string>('');
  const listingOptionsRequest = useRef<Promise<void> | null>(null);
  const listingOptionsLoadedRef = useRef(false);
  const [detailTarget, setDetailTarget] = useState<PublishedApplication | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const [visibilityTarget, setVisibilityTarget] = useState<PublishedApplication | null>(null);
  const [rolesTarget, setRolesTarget] = useState<PublishedApplication | null>(null);
  const [statusTarget, setStatusTarget] = useState<PublishedApplication | null>(null);
  const [slotDialog, setSlotDialog] = useState<{ readonly slot: ApplicationFeaturedSlot | null } | null>(null);
  const [collectionDialog, setCollectionDialog] = useState<
    | { readonly kind: 'create' }
    | { readonly kind: 'edit'; readonly collection: ApplicationCollection }
    | { readonly kind: 'items'; readonly collection: ApplicationCollection }
    | null
  >(null);
  const [categoryDialog, setCategoryDialog] = useState<{ readonly category: ApplicationCategory | null } | null>(null);
  const [categoryDeleteTarget, setCategoryDeleteTarget] = useState<ApplicationCategory | null>(null);
  const [categoriesRevision, setCategoriesRevision] = useState(0);
  const [publicMarketDialog, setPublicMarketDialog] = useState<ApplicationPublicMarketKind | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const requestRevision = useRef(0);

  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const reloadFeatured = useCallback((): void => setFeaturedRevision((value) => value + 1), []);
  const reloadCategories = useCallback((): void => setCategoriesRevision((value) => value + 1), []);
  const publicImported = useCallback((kind: ApplicationPublicMarketKind, names: readonly string[]): void => {
    if (names.length === 0) return;
    const single = kind === 'listing'
      ? messages.publicListingImported
      : kind === 'category'
        ? messages.publicCategoryImported
        : kind === 'featuredSlot'
          ? messages.publicFeaturedImported
          : messages.publicCollectionImported;
    const multiple = kind === 'listing'
      ? messages.publicListingImportedCount
      : kind === 'category'
        ? messages.publicCategoryImportedCount
        : kind === 'featuredSlot'
          ? messages.publicFeaturedImportedCount
          : messages.publicCollectionImportedCount;
    showSuccessToast(names.length === 1
      ? formatApplicationsMessage(single, { name: names[0] ?? '' })
      : formatApplicationsMessage(multiple, { count: names.length }));
    refresh();
    reloadFeatured();
    reloadCategories();
  }, [messages, refresh, reloadCategories, reloadFeatured]);
  const errorText = error === null ? '' : applicationsErrorMessage(error.reason, messages);
  const filtersActive = appliedKeyword.length > 0 || statusFilter !== 'all' || reviewFilter !== 'all';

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

  const tabLabel = (tab: ApplicationsTab): string => {
    switch (tab) {
      case 'preview': return messages.previewTab;
      case 'list': return messages.listTab;
      case 'featured': return messages.featuredTab;
      case 'categories': return messages.categoriesTab;
      case 'policies': return messages.policiesTab;
      case 'stats': return messages.statsTab;
    }
  };

  const listFilterKey = `${appliedKeyword}\u0000${statusFilter}\u0000${reviewFilter}\u0000${pageSize}`;
  const paging = useCursorPaging(listFilterKey);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    void service.listApplications({
      pageSize,
      cursor: paging.cursor,
      signal: controller.signal,
      ...(appliedKeyword ? { q: appliedKeyword } : {}),
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(reviewFilter !== 'all' ? { reviewStatus: reviewFilter } : {}),
    }).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => { controller.abort(); };
  }, [appliedKeyword, pageSize, paging.cursor, reviewFilter, revision, service, statusFilter]);

  // Header counters describe every listing matching the current filters, not
  // just the cursor page on screen; the server aggregate is the authority.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setApplicationSummary(null);
    setSummaryError(null);
    void service.retrieveApplicationSummary({
      signal: controller.signal,
      ...(appliedKeyword ? { q: appliedKeyword } : {}),
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(reviewFilter !== 'all' ? { reviewStatus: reviewFilter } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setApplicationSummary(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setSummaryError(reason);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [appliedKeyword, reviewFilter, revision, service, statusFilter]);

  // Featured slots and collections feed both the client preview and the
  // featured tab, so they load lazily the first time either surface shows.
  useEffect(() => {
    if (activeTab !== 'preview' && activeTab !== 'featured') return;
    if (featuredLoadedRevision.current === featuredRevision) return;
    const controller = new AbortController();
    let current = true;
    setFeaturedLoading(true);
    setFeaturedError('');
    void (async () => {
      const slotsPromise = service.listFeaturedSlots(controller.signal);
      const collectionsCollected: ApplicationCollection[] = [];
      let cursor: string | null = null;
      for (let index = 0; index < OPTIONS_MAX_PAGES; index += 1) {
        const page = await service.listCollections({ pageSize: OPTIONS_PAGE_SIZE, cursor, signal: controller.signal });
        collectionsCollected.push(...page.items);
        if (!page.pageInfo.hasMore || page.pageInfo.nextCursor === null) break;
        cursor = page.pageInfo.nextCursor;
      }
      const slots = await slotsPromise;
      return { slots, collections: collectionsCollected };
    })().then((next) => {
      if (current && !controller.signal.aborted) {
        setFeaturedSlots(next.slots);
        setCollections(next.collections);
        featuredLoadedRevision.current = featuredRevision;
      }
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setFeaturedError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (current && !controller.signal.aborted) setFeaturedLoading(false);
    });
    return () => { current = false; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, featuredRevision, service]);

  const loadListingOptions = useCallback(async (): Promise<void> => {
    if (listingOptionsLoadedRef.current) return;
    if (listingOptionsRequest.current !== null) return listingOptionsRequest.current;
    setListingOptionsError('');
    const request = (async (): Promise<void> => {
      try {
        const collected: PublishedApplication[] = [];
        let cursor: string | null = null;
        for (let index = 0; index < OPTIONS_MAX_PAGES; index += 1) {
          const page = await service.listApplications({ pageSize: OPTIONS_PAGE_SIZE, cursor });
          collected.push(...page.items);
          if (!page.pageInfo.hasMore || page.pageInfo.nextCursor === null) break;
          cursor = page.pageInfo.nextCursor;
        }
        listingOptionsLoadedRef.current = true;
        setListingOptions(collected);
      } catch (reason) {
        listingOptionsLoadedRef.current = false;
        setListingOptionsError(applicationsErrorMessage(reason, messages));
        setListingOptions(null);
      }
    })();
    listingOptionsRequest.current = request;
    const clear = (): void => {
      if (listingOptionsRequest.current === request) listingOptionsRequest.current = null;
    };
    void request.then(clear, clear);
    return request;
  }, [messages, service]);

  const ensureListingOptions = useCallback((): void => { void loadListingOptions(); }, [loadListingOptions]);

  // The client preview resolves featured slots and collection members by id;
  // the bounded options walk (not the 50-row preview window) is their source,
  // so a featured application outside that window still renders its name,
  // avatar, and detail action instead of a raw listing id.
  useEffect(() => {
    if (activeTab === 'preview' || activeTab === 'featured') void loadListingOptions();
  }, [activeTab, loadListingOptions]);

  const listingById = useMemo(() => {
    const map = new Map<string, PublishedApplication>();
    for (const app of listingOptions ?? []) map.set(app.id, app);
    for (const app of result?.items ?? []) map.set(app.id, app);
    return map;
  }, [listingOptions, result]);

  const listingNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const app of listingOptions ?? []) map.set(app.id, app.displayName);
    for (const app of result?.items ?? []) map.set(app.id, app.displayName);
    return map;
  }, [listingOptions, result]);

  const runMutation = async (action: () => Promise<void>, success: string, after?: () => void): Promise<boolean> => {
    if (formBusy) return false;
    setFormBusy(true);
    setFormError('');
    try {
      await action();
      showSuccessToast(success);
      after?.();
      return true;
    } catch (reason) {
      setFormError(applicationsErrorMessage(reason, messages));
      return false;
    } finally {
      setFormBusy(false);
    }
  };

  const afterAppMutation = (appId: string): void => {
    setVisibilityTarget(null);
    setStatusTarget(null);
    setRolesTarget(null);
    refresh();
    if (detailTarget?.id === appId) setDetailRevision((value) => value + 1);
  };

  const openFeaturedDialog = (slot: ApplicationFeaturedSlot | null): void => {
    setFormError('');
    setSlotDialog({ slot });
    void loadListingOptions();
  };

  const openCollectionDialog = (dialog: NonNullable<typeof collectionDialog>): void => {
    setFormError('');
    setCollectionDialog(dialog);
    if (dialog.kind === 'items') void loadListingOptions();
  };

  const openCategoryDialog = (category: ApplicationCategory | null): void => {
    setFormError('');
    setCategoryDialog({ category });
  };

  const toggleCategoryStatus = (category: ApplicationCategory): void => {
    void runMutation(
      () => service.updateCategory({ categoryId: category.id, status: category.status === 'active' ? 'inactive' : 'active' }),
      messages.updatedCategorySuccess,
      reloadCategories,
    );
  };

  const canGoPrevious = paging.canGoPrevious && !loading;
  const canGoNext = (result?.pageInfo.hasMore ?? false) && result?.pageInfo.nextCursor != null && !loading;
  // The admin list is cursor-paged; the summary endpoint is the aggregate
  // authority for all cards and also supplies a true total when pageInfo omits it.
  const totalApplications = result?.pageInfo.totalItems ?? null;
  const summaryMetricHint = summaryError !== null
    ? messages.summaryFailed
    : applicationSummary === null
      ? messages.summaryLoading
      : messages.summaryHint;
  const applicationMetrics = [
    {
      label: messages.metricTotalApplications,
      value: applicationSummary?.total ?? totalApplications,
      hint: totalApplications === null && applicationSummary === null ? summaryMetricHint : messages.summaryHint,
    },
    {
      label: messages.metricPublished,
      value: applicationSummary?.published ?? null,
      hint: summaryMetricHint,
    },
    {
      label: messages.metricInReview,
      value: applicationSummary?.inReview ?? null,
      hint: summaryMetricHint,
    },
    {
      label: messages.metricFeatured,
      value: applicationSummary?.featured ?? null,
      hint: summaryMetricHint,
    },
  ];

  return (
    <div className="ea-page-stack ea-applications-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {errorText ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorText}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {APPLICATIONS_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-applications-toptab-${tab}`}
            className={`ea-tab${activeTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTab === tab ? 0 : -1}
            aria-selected={activeTab === tab}
            aria-controls={`ea-applications-toppanel-${tab}`}
            onClick={() => selectTab(tab)}
          >
            {tabLabel(tab)}
          </button>
        ))}
      </div>

      {visitedTabs.has('preview') ? (
        <section id="ea-applications-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-preview" hidden={activeTab !== 'preview'}>
          <PreviewPanel
            service={service}
            messages={messages}
            locale={locale}
            slots={featuredSlots}
            collections={collections}
            featuredLoading={featuredLoading}
            featuredError={featuredError}
            appById={listingById}
            listingNameById={listingNameById}
            onRetryFeatured={reloadFeatured}
            onOpenApplication={setDetailTarget}
          />
        </section>
      ) : null}

      {visitedTabs.has('list') ? (
        <>
        <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title} hidden={activeTab !== 'list'}>
          {applicationMetrics.map((metric) => (
            <article className="ea-metric-card" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value === null ? '—' : formatNumber(metric.value, locale)}</strong>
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
        <section id="ea-applications-toppanel-list" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-list" hidden={activeTab !== 'list'}>
          <p className="ea-applications-manage-intro">{messages.manageIntro}</p>
          <div className="ea-table-toolbar">
            <label className="ea-search-field">
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={messages.searchPlaceholder}
                aria-label={messages.search}
              />
              {keyword ? (
                <button
                  type="button"
                  aria-label={messages.resetFilters}
                  onClick={() => {
                    appliedKeywordRef.current = '';
                    setKeyword('');
                    setAppliedKeyword('');
                  }}
                >×</button>
              ) : null}
            </label>
            <label className="ea-select-field">
              <span>{messages.statusFilter}</span>
              <select
                value={statusFilter}
                onChange={(event) => { setStatusFilter(event.target.value as ApplicationStatus | 'all'); }}
              >
                <option value="all">{messages.allStatuses}</option>
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>{messages[LISTING_STATUS_LABELS[status]]}</option>
                ))}
              </select>
            </label>
            <label className="ea-select-field">
              <span>{messages.reviewStatusFilter}</span>
              <select
                value={reviewFilter}
                onChange={(event) => { setReviewFilter(event.target.value as ApplicationReviewStatus | 'all'); }}
              >
                <option value="all">{messages.allReviewStatuses}</option>
                {APPLICATION_REVIEW_STATUSES.map((status) => (
                  <option key={status} value={status}>{messages[REVIEW_STATUS_LABELS[status]]}</option>
                ))}
              </select>
            </label>
            <span className="ea-toolbar-spacer" />
            <button className="ea-button" type="button" onClick={() => setPublicMarketDialog('listing')}>{messages.publicMarketImportButton}</button>
            <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-applications-table">
              <caption className="ea-sr-only">{messages.title}</caption>
              <thead>
                <tr>
                  <th>{messages.application}</th>
                  <th>{messages.category}</th>
                  <th>{messages.typePricing}</th>
                  <th>{messages.listingStatus}</th>
                  <th>{messages.reviewStatus}</th>
                  <th>{messages.visibility}</th>
                  <th>{messages.downloads}</th>
                  <th>{messages.updatedAt}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9}><TableState title={messages.loading} loading /></td></tr>
                ) : errorText ? (
                  <tr>
                    <td colSpan={9}>
                      <TableState alert title={messages.loadFailed} description={errorText} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} />
                    </td>
                  </tr>
                ) : (result?.items.length ?? 0) > 0 ? (result?.items ?? []).map((app) => {
                  const primary = primaryCategoryOf(app);
                  return (
                    <tr key={app.id}>
                      <td>
                        <span className="ea-applications-identity">
                          <ApplicationAvatar app={app} />
                          <span className="ea-applications-name">
                            <button className="ea-text-button" type="button" onClick={() => setDetailTarget(app)}>
                              <strong>{app.displayName}</strong>
                            </button>
                            <small>{app.listingSlug} · {app.appKey}</small>
                          </span>
                        </span>
                      </td>
                      <td>
                        {primary ? (
                          <span className="ea-applications-name">
                            <strong>{primary.displayName}</strong>
                            <small>{app.categories.map((binding) => binding.categoryCode).join(', ')}</small>
                          </span>
                        ) : messages.unknownCategory}
                      </td>
                      <td>{messages[TYPE_LABELS[app.listingType]]} · {messages[PRICING_LABELS[app.pricingModel]]}</td>
                      <td><span className={`ea-status-badge ${LISTING_STATUS_TONES[app.listingStatus]}`}><i />{messages[LISTING_STATUS_LABELS[app.listingStatus]]}</span></td>
                      <td><span className={`ea-status-badge ${REVIEW_STATUS_TONES[app.reviewStatus]}`}><i />{messages[REVIEW_STATUS_LABELS[app.reviewStatus]]}</span></td>
                      <td>
                        <span className={`ea-status-badge ${VISIBILITY_TONES[app.storefrontVisibility]}`}><i />{messages[VISIBILITY_LABELS[app.storefrontVisibility]]}</span>
                        <br />
                        <small>{roleVisibilityBadgeLabel(app.allowedRoleCodes, messages)}</small>
                      </td>
                      <td>{formatInt64(app.downloadCount, locale)}</td>
                      <td>{formatDate(app.updatedAt, locale)}</td>
                      <td className="ea-action-cell">
                        <button type="button" onClick={() => setDetailTarget(app)}>{messages.open}</button>
                        <button type="button" onClick={() => { setFormError(''); setVisibilityTarget(app); }}>{messages.visibilityAction}</button>
                        <button type="button" onClick={() => { setFormError(''); setRolesTarget(app); }}>{messages.setVisibleRoles}</button>
                        <button type="button" onClick={() => { setFormError(''); setStatusTarget(app); }}>{messages.statusAction}</button>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={9}>
                      <TableState
                        title={filtersActive ? messages.noResults : messages.empty}
                        {...(filtersActive ? {} : { description: messages.emptyHint })}
                        action={filtersActive ? (
                          <button
                            className="ea-button"
                            type="button"
                            onClick={() => {
                              appliedKeywordRef.current = '';
                              setKeyword('');
                              setAppliedKeyword('');
                              setStatusFilter('all');
                              setReviewFilter('all');
                            }}
                          >
                            {messages.resetFilters}
                          </button>
                        ) : null}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="ea-pagination">
            <span>
              {result?.pageInfo.totalItems != null
                ? formatApplicationsMessage(messages.totalCount, { count: formatNumber(result.pageInfo.totalItems, locale) })
                : formatApplicationsMessage(messages.loadedCount, { count: formatNumber(result?.items.length ?? 0, locale) })}
            </span>
            <span className="ea-toolbar-spacer" />
            <label className="ea-select-field">
              <span>{messages.pageSizeLabel}</span>
              <select
                value={pageSize}
                onChange={(event) => { setPageSize(Number(event.target.value)); }}
              >
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <button
              className="ea-button"
              type="button"
              disabled={!canGoPrevious}
              onClick={() => paging.goPrevious()}
            >
              {messages.previousPage}
            </button>
            <button
              className="ea-button"
              type="button"
              disabled={!canGoNext}
              onClick={() => {
                paging.goNext(result?.pageInfo.nextCursor ?? null);
              }}
            >
              {messages.nextPage}
            </button>
          </div>
        </section>
        </>
      ) : null}

      {visitedTabs.has('featured') ? (
        <section id="ea-applications-toppanel-featured" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-featured" hidden={activeTab !== 'featured'}>
          <FeaturedPanel
            messages={messages}
            locale={locale}
            slots={featuredSlots}
            collections={collections}
            loading={featuredLoading}
            error={featuredError}
            listingNameById={listingNameById}
            onRetry={reloadFeatured}
            onAddSlot={() => openFeaturedDialog(null)}
            onImportSlots={() => setPublicMarketDialog('featuredSlot')}
            onEditSlot={openFeaturedDialog}
            onAddCollection={() => openCollectionDialog({ kind: 'create' })}
            onImportCollections={() => setPublicMarketDialog('collection')}
            onEditCollection={(collection) => openCollectionDialog({ kind: 'edit', collection })}
            onEditCollectionItems={(collection) => openCollectionDialog({ kind: 'items', collection })}
          />
        </section>
      ) : null}

      {visitedTabs.has('categories') ? (
        <section id="ea-applications-toppanel-categories" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-categories" hidden={activeTab !== 'categories'}>
          <CategoriesPanel
            service={service}
            messages={messages}
            locale={locale}
            revision={categoriesRevision}
            busy={formBusy}
            onAdd={() => openCategoryDialog(null)}
            onImportPublic={() => setPublicMarketDialog('category')}
            onEdit={openCategoryDialog}
            onToggleStatus={toggleCategoryStatus}
            onDelete={(category) => { setFormError(''); setCategoryDeleteTarget(category); }}
          />
        </section>
      ) : null}

      {visitedTabs.has('policies') ? (
        <section id="ea-applications-toppanel-policies" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-policies" hidden={activeTab !== 'policies'}>
          <PoliciesPanel
            service={service}
            messages={messages}
            locale={locale}
            onSaved={() => showSuccessToast(messages.visibilitySavedSuccess)}
          />
        </section>
      ) : null}

      {visitedTabs.has('stats') ? (
        <section id="ea-applications-toppanel-stats" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-applications-toptab-stats" hidden={activeTab !== 'stats'}>
          <StatsPanel
            service={service}
            messages={messages}
            locale={locale}
            listingOptions={listingOptions}
            listingOptionsError={listingOptionsError}
            onEnsureOptions={ensureListingOptions}
          />
        </section>
      ) : null}

      {detailTarget !== null ? (
        <ApplicationDetailDialog
          service={service}
          messages={messages}
          locale={locale}
          application={detailTarget}
          revision={detailRevision}
          onClose={() => setDetailTarget(null)}
          onEditVisibility={(app) => { setFormError(''); setVisibilityTarget(app); }}
          onEditStatus={(app) => { setFormError(''); setStatusTarget(app); }}
          onSetRoles={(app) => { setFormError(''); setRolesTarget(app); }}
        />
      ) : null}

      {rolesTarget !== null ? (
        <ApplicationVisibleRolesDialog
          service={service}
          messages={messages}
          application={rolesTarget}
          busy={formBusy}
          error={formError}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => { if (!formBusy) setRolesTarget(null); }}
          onSubmit={(codes) => void runMutation(
            async () => {
              const updated = await service.updateApplicationRoleGrants(rolesTarget.id, codes, rolesTarget.version);
              if (listingOptionsLoadedRef.current) {
                setListingOptions((current) => current === null
                  ? null
                  : current.map((item) => item.id === updated.id ? updated : item));
              }
              if (detailTarget?.id === updated.id) setDetailTarget(updated);
            },
            messages.updatedRolesSuccess,
            () => afterAppMutation(rolesTarget.id),
          )}
        />
      ) : null}

      {visibilityTarget !== null ? (
        <VisibilityDialog
          messages={messages}
          application={visibilityTarget}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setVisibilityTarget(null); }}
          onSubmit={(visibility, reason) => void runMutation(
            () => service.updateApplicationVisibility({
              listingId: visibilityTarget.id,
              visibility,
              ...(reason ? { reason } : {}),
            }),
            messages.updatedVisibilitySuccess,
            () => afterAppMutation(visibilityTarget.id),
          )}
        />
      ) : null}

      {statusTarget !== null ? (
        <StatusDialog
          messages={messages}
          application={statusTarget}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setStatusTarget(null); }}
          onSubmit={(status, reasonDetail) => void runMutation(
            () => service.updateApplicationStatus({
              listingId: statusTarget.id,
              status,
              ...(reasonDetail ? { reasonDetail } : {}),
            }),
            messages.updatedStatusSuccess,
            () => afterAppMutation(statusTarget.id),
          )}
        />
      ) : null}

      {slotDialog !== null ? (
        <FeaturedSlotDialog
          messages={messages}
          slot={slotDialog.slot}
          options={listingOptions}
          optionsError={listingOptionsError}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setSlotDialog(null); }}
          onSubmit={(command) => void runMutation(
            () => service.upsertFeaturedSlot(command),
            slotDialog.slot === null ? messages.createdFeaturedSuccess : messages.updatedFeaturedSuccess,
            () => { setSlotDialog(null); reloadFeatured(); },
          )}
        />
      ) : null}

      {collectionDialog !== null && collectionDialog.kind === 'create' ? (
        <CollectionFormDialog
          messages={messages}
          collection={null}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setCollectionDialog(null); }}
          onSubmitCreate={(command) => void runMutation(
            () => service.createCollection(command),
            messages.createdCollectionSuccess,
            () => { setCollectionDialog(null); reloadFeatured(); },
          )}
          onSubmitUpdate={() => undefined}
        />
      ) : null}

      {collectionDialog !== null && collectionDialog.kind === 'edit' ? (
        <CollectionFormDialog
          messages={messages}
          collection={collectionDialog.collection}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setCollectionDialog(null); }}
          onSubmitCreate={() => undefined}
          onSubmitUpdate={(command) => void runMutation(
            () => service.updateCollection({ collectionId: collectionDialog.collection.id, ...command }),
            messages.updatedCollectionSuccess,
            () => { setCollectionDialog(null); reloadFeatured(); },
          )}
        />
      ) : null}

      {collectionDialog !== null && collectionDialog.kind === 'items' ? (
        <CollectionItemsDialog
          messages={messages}
          locale={locale}
          collection={collectionDialog.collection}
          options={listingOptions}
          optionsError={listingOptionsError}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setCollectionDialog(null); }}
          onSubmit={(items) => void runMutation(
            () => service.updateCollectionItems({ collectionId: collectionDialog.collection.id, items }),
            messages.updatedItemsSuccess,
            () => { setCollectionDialog(null); reloadFeatured(); },
          )}
        />
      ) : null}

      {categoryDialog !== null ? (
        <CategoryDialog
          service={service}
          messages={messages}
          locale={locale}
          category={categoryDialog.category}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setCategoryDialog(null); }}
          onSubmitCreate={(command) => void runMutation(
            () => service.createCategory(command),
            messages.createdCategorySuccess,
            () => { setCategoryDialog(null); reloadCategories(); },
          )}
          onSubmitUpdate={(command) => void runMutation(
            () => service.updateCategory(command),
            messages.updatedCategorySuccess,
            () => { setCategoryDialog(null); reloadCategories(); },
          )}
        />
      ) : null}

      {categoryDeleteTarget !== null ? (
        <DeleteCategoryDialog
          category={categoryDeleteTarget}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error={formError}
          onClose={() => { if (!formBusy) setCategoryDeleteTarget(null); }}
          onConfirm={() => void runMutation(
            () => service.updateCategory({ categoryId: categoryDeleteTarget.id, status: 'deleted' }),
            messages.deletedCategorySuccess,
            () => { setCategoryDeleteTarget(null); reloadCategories(); },
          )}
        />
      ) : null}

      {publicMarketDialog !== null ? (
        <ApplicationPublicMarketDialog
          kind={publicMarketDialog}
          service={service}
          locale={locale}
          messages={messages}
          describeError={(reason) => applicationsErrorMessage(reason, messages)}
          onClose={() => setPublicMarketDialog(null)}
          onImported={(names) => publicImported(publicMarketDialog, names)}
        />
      ) : null}
    </div>
  );
}

function DeleteCategoryDialog({ category, messages, locale, busy, error, onClose, onConfirm }: {
  readonly category: ApplicationCategory;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  return (
    <DialogFormShell
      titleId={titleId}
      title={messages.deleteCategoryTitle}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); onConfirm(); }}
    >
      <p className="ea-applications-manage-intro">{messages.deleteCategoryHint}</p>
      <p><strong>{categoryDisplayName(category, locale)}</strong> <small>{category.categoryCode}</small></p>
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.deleteCategory}</button>
      </div>
    </DialogFormShell>
  );
}

function collectionTypeLabel(value: string, messages: ApplicationsMessages): string {
  switch (value) {
    case 'editorial': return messages.typeEditorial;
    case 'algorithmic': return messages.typeAlgorithmic;
    case 'thematic': return messages.typeThematic;
    default: return value;
  }
}

/**
 * Whether a featured slot belongs in the member-client preview: an `active`
 * slot (when the backend stamps a status) inside its campaign window. The
 * operator list returns every slot regardless of window; the preview mirrors
 * what a member would actually see.
 */
function isClientVisibleSlot(slot: ApplicationFeaturedSlot, now: number): boolean {
  if (slot.status.length > 0 && slot.status !== 'active') return false;
  const startsAt = Date.parse(slot.startsAt);
  if (Number.isFinite(startsAt) && now < startsAt) return false;
  const endsAt = Date.parse(slot.endsAt);
  if (Number.isFinite(endsAt) && now > endsAt) return false;
  return true;
}

/** Stable cover tone for one collection card; the gradient is presentation only. */
function collectionCoverTone(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return hash % 6;
}

function PreviewPanel({ service, messages, locale, slots, collections, featuredLoading, featuredError, appById, listingNameById, onRetryFeatured, onOpenApplication }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly slots: readonly ApplicationFeaturedSlot[];
  readonly collections: readonly ApplicationCollection[];
  readonly featuredLoading: boolean;
  readonly featuredError: string;
  readonly appById: ReadonlyMap<string, PublishedApplication>;
  readonly listingNameById: ReadonlyMap<string, string>;
  readonly onRetryFeatured: () => void;
  readonly onOpenApplication: (app: PublishedApplication) => void;
}) {
  const [selectedCode, setSelectedCode] = useState('');
  const [items, setItems] = useState<readonly PublishedApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<IssueState | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listApplications({ status: 'active', pageSize: 50, signal: controller.signal }).then((next) => {
      if (current && !controller.signal.aborted) setItems(next.items);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [revision, service]);

  const chips = useMemo(() => {
    const byCode = new Map<string, string>();
    for (const app of items) {
      const primary = primaryCategoryOf(app);
      if (primary) byCode.set(primary.categoryCode, primary.displayName);
    }
    return [...byCode.entries()].map(([code, name]) => ({ code, name }));
  }, [items]);

  // Featured slots and collection members resolve against the full loaded
  // inventory (the parent's bounded options walk), with the fresh preview
  // window winning on conflict — never against the 50-row window alone.
  const resolvedById = useMemo(() => {
    const map = new Map(appById);
    for (const app of items) map.set(app.id, app);
    return map;
  }, [appById, items]);
  const visibleItems = selectedCode.length === 0
    ? items
    : items.filter((app) => app.categories.some((binding) => binding.categoryCode === selectedCode));
  // The curated storefront is tenant-global, but this operator preview belongs
  // to the current organization: a slot or collection member that resolves to
  // no listing in the organization's own application inventory is not shown
  // (nor is its raw listing id printed as a fallback).
  const visibleSlots = slots.filter(
    (slot) => isClientVisibleSlot(slot, Date.now()) && resolvedById.has(slot.listingId),
  );
  const publishedCollections = useMemo(() => collections
    .filter((collection) => collection.status === 'published' || collection.status.length === 0)
    .map((collection) => ({
      ...collection,
      items: collection.items.filter((item) => resolvedById.has(item.listingId)),
    }))
    .filter((collection) => collection.items.length > 0), [collections, resolvedById]);

  return (
    <div className="ea-applications-panel-body ea-applications-preview">
      <p className="ea-applications-manage-intro">{messages.previewHint}</p>
      {featuredLoading ? (
        <p className="ea-applications-muted" role="status">{messages.loading}</p>
      ) : featuredError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.loadFailed} {featuredError}</p>
          <button className="ea-text-button" type="button" onClick={onRetryFeatured}>{messages.retry}</button>
        </div>
      ) : visibleSlots.length > 0 ? (
        <section className="ea-applications-preview-section" aria-label={messages.previewFeaturedTitle}>
          <h3 className="ea-applications-section-title">{messages.previewFeaturedTitle}</h3>
          <div className="ea-applications-featured-row">
            {visibleSlots.map((slot) => {
              const resolved = resolvedById.get(slot.listingId);
              const name = resolved?.displayName ?? listingNameById.get(slot.listingId) ?? slot.listingId;
              const primary = resolved ? primaryCategoryOf(resolved) : undefined;
              const windowText = [formatDate(slot.startsAt, locale), formatDate(slot.endsAt, locale)]
                .filter((part) => part.length > 0)
                .join(' – ');
              return (
                <article className="ea-applications-featured-card" key={`${slot.slotCode}:${slot.listingId}`}>
                  <span className="ea-applications-featured-art" aria-hidden="true">
                    {resolved ? (
                      <ApplicationAvatar app={resolved} large />
                    ) : (
                      <span className="ea-applications-avatar is-large">?</span>
                    )}
                  </span>
                  <span className="ea-applications-featured-body">
                    <span className="ea-applications-featured-eyebrow">{slot.slotCode}</span>
                    <strong className="ea-applications-featured-name">{name}</strong>
                    {resolved ? (
                      <small className="ea-applications-featured-meta">
                        {[primary?.displayName, messages[TYPE_LABELS[resolved.listingType]], messages[PRICING_LABELS[resolved.pricingModel]]].filter(Boolean).join(' · ')}
                      </small>
                    ) : null}
                    {windowText.length > 0 ? (
                      <small className="ea-applications-featured-window">{windowText}</small>
                    ) : null}
                    {resolved ? (
                      <span className="ea-applications-featured-footer">
                        <span className="ea-applications-preview-metric">
                          <span aria-hidden="true">↓</span> {formatInt64(resolved.downloadCount, locale)} {messages.downloads}
                        </span>
                        <button className="ea-applications-card-action" type="button" onClick={() => onOpenApplication(resolved)}>
                          {messages.open}
                        </button>
                      </span>
                    ) : null}
                  </span>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      {!featuredLoading && featuredError.length === 0 && publishedCollections.length > 0 ? (
        <section className="ea-applications-preview-section" aria-label={messages.previewCollectionsTitle}>
          <h3 className="ea-applications-section-title">{messages.previewCollectionsTitle}</h3>
          <div className="ea-applications-collection-grid">
            {publishedCollections.map((collection) => {
              const collectionName = collectionDisplayName(collection, locale);
              const initial = [...collectionName.trim()][0] ?? '?';
              return (
                <article className="ea-applications-collection-card" data-cover={collectionCoverTone(collection.id)} key={collection.id}>
                  <span className="ea-applications-collection-cover" aria-hidden="true">
                    <span className="ea-applications-collection-glyph">{initial.toUpperCase()}</span>
                    <span className="ea-applications-collection-cover-meta">
                      {collectionTypeLabel(collection.collectionType, messages)}
                    </span>
                  </span>
                  <div className="ea-applications-collection-body">
                    <strong className="ea-applications-collection-name">{collectionName}</strong>
                    <small className="ea-applications-collection-meta">
                      {formatApplicationsMessage(messages.itemCount, { count: formatNumber(collection.items.length, locale) })}
                    </small>
                    {collection.items.length > 0 ? (
                      <ul className="ea-applications-collection-links">
                        {collection.items.slice(0, 4).map((item) => {
                          const member = resolvedById.get(item.listingId);
                          const memberName = member?.displayName ?? listingNameById.get(item.listingId) ?? item.listingId;
                          return (
                            <li key={item.listingId}>
                              {member ? (
                                <button className="ea-applications-collection-link" type="button" onClick={() => onOpenApplication(member)}>
                                  <span>{memberName}</span>
                                  <span aria-hidden="true">↗</span>
                                </button>
                              ) : (
                                <span className="ea-applications-collection-link is-static">{memberName}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      <div className="ea-applications-preview-chips" role="group" aria-label={messages.category}>
        <button
          type="button"
          aria-pressed={selectedCode.length === 0}
          className={`ea-applications-preview-chip${selectedCode.length === 0 ? ' is-active' : ''}`}
          onClick={() => setSelectedCode('')}
        >
          {messages.allCategories}
        </button>
        {chips.map((chip) => (
          <button
            key={chip.code}
            type="button"
            aria-pressed={selectedCode === chip.code}
            className={`ea-applications-preview-chip${selectedCode === chip.code ? ' is-active' : ''}`}
            onClick={() => setSelectedCode(chip.code)}
          >
            {chip.name}
          </button>
        ))}
      </div>
      <div className="ea-applications-preview-count-row">
        <p className="ea-applications-muted">{formatApplicationsMessage(messages.previewLoadedCount, { count: formatNumber(visibleItems.length, locale) })}</p>
      </div>
      {loading ? (
        <TableState title={messages.loading} loading />
      ) : error !== null ? (
        <TableState alert title={messages.loadFailed} description={applicationsErrorMessage(error.reason, messages)} action={<button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>} />
      ) : visibleItems.length === 0 ? (
        <TableState title={messages.previewEmpty} />
      ) : (
        <div className="ea-applications-preview-grid">
          {visibleItems.map((app) => {
            const primary = primaryCategoryOf(app);
            return (
              <article className="ea-applications-preview-card" key={app.id}>
                <div className="ea-applications-preview-card-head">
                  <ApplicationAvatar app={app} large />
                  <div className="ea-applications-preview-card-title">
                    <button className="ea-applications-preview-card-name" type="button" onClick={() => onOpenApplication(app)}>
                      {app.displayName}
                    </button>
                    <span className="ea-applications-preview-card-slug">{app.listingSlug}</span>
                  </div>
                  <button className="ea-applications-card-action" type="button" onClick={() => onOpenApplication(app)}>
                    {messages.open}
                  </button>
                </div>
                <div className="ea-applications-preview-card-tags">
                  <span>{primary?.displayName ?? messages.unknownCategory}</span>
                  <span>{messages[TYPE_LABELS[app.listingType]]}</span>
                  <span>{messages[PRICING_LABELS[app.pricingModel]]}</span>
                </div>
                <div className="ea-applications-preview-card-footer">
                  <span className="ea-applications-preview-rating">
                    {app.averageRating !== null ? (
                      <>
                        <span aria-hidden="true">★</span> {app.averageRating}
                        <span className="ea-applications-preview-rating-count">
                          {formatApplicationsMessage(messages.ratingCountValue, { count: formatNumber(app.ratingCount, locale) })}
                        </span>
                      </>
                    ) : (
                      <span className="ea-applications-muted">{messages.notProvided}</span>
                    )}
                  </span>
                  <span className="ea-applications-preview-metric">
                    <span aria-hidden="true">↓</span> {formatInt64(app.downloadCount, locale)} {messages.downloads}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function collectionDisplayName(collection: ApplicationCollection, locale: ApplicationsLocale): string {
  const preferred = collection.localizations.find((entry) => entry.locale === locale) ?? collection.localizations[0];
  return preferred?.displayName ?? collection.collectionCode;
}

function FeaturedPanel({ messages, locale, slots, collections, loading, error, listingNameById, onRetry, onAddSlot, onImportSlots, onEditSlot, onAddCollection, onImportCollections, onEditCollection, onEditCollectionItems }: {
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly slots: readonly ApplicationFeaturedSlot[];
  readonly collections: readonly ApplicationCollection[];
  readonly loading: boolean;
  readonly error: string;
  readonly listingNameById: ReadonlyMap<string, string>;
  readonly onRetry: () => void;
  readonly onAddSlot: () => void;
  readonly onImportSlots: () => void;
  readonly onEditSlot: (slot: ApplicationFeaturedSlot) => void;
  readonly onAddCollection: () => void;
  readonly onImportCollections: () => void;
  readonly onEditCollection: (collection: ApplicationCollection) => void;
  readonly onEditCollectionItems: (collection: ApplicationCollection) => void;
}) {
  return (
    <div className="ea-applications-panel-body">
      <p className="ea-applications-manage-intro">{messages.featuredHint}</p>
      {loading ? (
        <p className="ea-applications-muted" role="status">{messages.loading}</p>
      ) : error.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.loadFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : (
        <>
          <div className="ea-applications-panel-title-row">
            <h3 className="ea-applications-section-title">{messages.previewFeaturedTitle}</h3>
            <button className="ea-button" type="button" onClick={onImportSlots}>{messages.publicMarketImportButton}</button>
            <button className="ea-button is-primary" type="button" onClick={onAddSlot}>+ {messages.addFeaturedSlot}</button>
          </div>
          {slots.length === 0 ? (
            <TableState title={messages.featuredEmpty} />
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-applications-featured-table">
                <thead>
                  <tr>
                    <th>{messages.featuredSlotTitle}</th>
                    <th>{messages.slotListing}</th>
                    <th>{messages.featuredWindow}</th>
                    <th>{messages.slotStatus}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((slot) => (
                    <tr key={`${slot.slotCode}:${slot.listingId}`}>
                      <td><span className="ea-applications-name"><strong>{slot.slotCode}</strong><small>{slot.id ?? slot.listingId}</small></span></td>
                      <td>{listingNameById.get(slot.listingId) ?? slot.listingId}</td>
                      <td>{formatDateTime(slot.startsAt || null, locale)} – {formatDateTime(slot.endsAt || null, locale)}</td>
                      <td>{slot.status || messages.notProvided}</td>
                      <td className="ea-action-cell">
                        <button type="button" onClick={() => onEditSlot(slot)}>{messages.editFeaturedSlot}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="ea-applications-panel-title-row">
            <h3 className="ea-applications-section-title">{messages.collectionsTitle}</h3>
            <button className="ea-button" type="button" onClick={onImportCollections}>{messages.publicMarketImportButton}</button>
            <button className="ea-button is-primary" type="button" onClick={onAddCollection}>+ {messages.addCollection}</button>
          </div>
          {collections.length === 0 ? (
            <TableState title={messages.collectionEmpty} />
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-applications-collections-table">
                <thead>
                  <tr>
                    <th>{messages.collectionsTitle}</th>
                    <th>{messages.collectionType}</th>
                    <th>{messages.collectionStatus}</th>
                    <th>{messages.collectionItemsTitle}</th>
                    <th>{messages.sortOrder}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {collections.map((collection) => (
                    <tr key={collection.id}>
                      <td><span className="ea-applications-name"><strong>{collectionDisplayName(collection, locale)}</strong><small>{collection.collectionCode}</small></span></td>
                      <td>{collection.collectionType}</td>
                      <td>{collection.status || messages.notProvided}</td>
                      <td>{formatApplicationsMessage(messages.itemCount, { count: formatNumber(collection.items.length, locale) })}</td>
                      <td>{formatNumber(collection.sortOrder, locale)}</td>
                      <td className="ea-action-cell">
                        <button type="button" onClick={() => onEditCollection(collection)}>{messages.editCollection}</button>
                        <button type="button" onClick={() => onEditCollectionItems(collection)}>{messages.collectionItemsAction}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CategoriesPanel({ service, messages, locale, revision, busy, onAdd, onImportPublic, onEdit, onToggleStatus, onDelete }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly revision: number;
  readonly busy: boolean;
  readonly onAdd: () => void;
  readonly onImportPublic: () => void;
  readonly onEdit: (category: ApplicationCategory) => void;
  readonly onToggleStatus: (category: ApplicationCategory) => void;
  readonly onDelete: (category: ApplicationCategory) => void;
}) {
  const [items, setItems] = useState<readonly ApplicationCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<IssueState | null>(null);
  const [localRevision, setLocalRevision] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void (async () => {
      const collected: ApplicationCategory[] = [];
      let cursor: string | null = null;
      for (let index = 0; index < OPTIONS_MAX_PAGES; index += 1) {
        const page = await service.listCategories({ pageSize: OPTIONS_PAGE_SIZE, cursor, signal: controller.signal });
        collected.push(...page.items);
        if (!page.pageInfo.hasMore || page.pageInfo.nextCursor === null) break;
        cursor = page.pageInfo.nextCursor;
      }
      return collected;
    })().then((next) => {
      if (current && !controller.signal.aborted) setItems(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [localRevision, revision, service]);

  const byId = useMemo(() => new Map(items.map((category) => [category.id, category])), [items]);
  const categoryStatusKeys: Readonly<Record<ApplicationCategory['status'], keyof ApplicationsMessages>> = {
    active: 'categoryStatusActive',
    inactive: 'categoryStatusInactive',
    deleted: 'categoryStatusDeleted',
  };
  const statusLabel = (status: ApplicationCategory['status']): string => messages[categoryStatusKeys[status]];
  const needle = keyword.trim().toLowerCase();
  const visible = items.filter((category) => {
    if (statusFilter.length > 0 && category.status !== statusFilter) return false;
    if (needle.length === 0) return true;
    return [categoryDisplayName(category, locale), category.categoryCode]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  return (
    <>
      <div className="ea-table-toolbar">
        <div className="ea-applications-panel-title">
          <h3>{messages.categoriesTab}</h3>
          <p>{messages.categoriesHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={busy} onClick={onImportPublic}>{messages.publicMarketImportButton}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={onAdd}>+ {messages.addCategory}</button>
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
          <span>{messages.categoryStatusField}</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{messages.allCategories}</option>
            {(['active', 'inactive', 'deleted'] as const).map((status) => (
              <option key={status} value={status}>{statusLabel(status)}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-applications-categories-table">
          <thead>
            <tr>
              <th>{messages.category}</th>
              <th>{messages.parentCategory}</th>
              <th>{messages.categoryLevel}</th>
              <th>{messages.categoryStatusField}</th>
              <th>{messages.sortOrder}</th>
              <th>{messages.updatedAt}</th>
              <th className="ea-action-cell">{messages.actions}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
            ) : error !== null ? (
              <tr>
                <td colSpan={7}>
                  <TableState alert title={messages.categoriesLoadFailed} description={applicationsErrorMessage(error.reason, messages)} action={<button className="ea-button" type="button" onClick={() => setLocalRevision((value) => value + 1)}>{messages.retry}</button>} />
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={7}><TableState title={messages.categoryEmpty} /></td></tr>
            ) : visible.length === 0 ? (
              <tr><td colSpan={7}><TableState title={messages.categoriesNoResults} /></td></tr>
            ) : visible.map((category) => (
              <tr key={category.id}>
                <td>
                  <span className="ea-applications-name">
                    <strong>{categoryDisplayName(category, locale)}</strong>
                    <small>{category.categoryCode}</small>
                  </span>
                </td>
                <td>{category.parentCategoryId === null ? messages.rootCategory : (byId.get(category.parentCategoryId) ? categoryDisplayName(byId.get(category.parentCategoryId) as ApplicationCategory, locale) : category.parentCategoryId)}</td>
                <td>{formatNumber(category.categoryLevel, locale)}</td>
                <td><span className={`ea-status-badge ${category.status === 'active' ? 'is-active' : category.status === 'deleted' ? 'is-expired' : 'is-inactive'}`}><i />{statusLabel(category.status)}</span></td>
                <td>{formatNumber(category.sortOrder, locale)}</td>
                <td>{formatDate(category.updatedAt, locale)}</td>
                <td className="ea-action-cell">
                  <button type="button" disabled={busy} onClick={() => onEdit(category)}>{messages.editCategory}</button>
                  <button type="button" disabled={busy} onClick={() => onToggleStatus(category)}>{category.status === 'active' ? messages.disableCategory : messages.enableCategory}</button>
                  {category.status !== 'deleted' ? (
                    <button type="button" disabled={busy} onClick={() => onDelete(category)}>{messages.deleteCategory}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Live distribution-policy surface: the Appstore catalog role-visibility
 * policy (`appstore.catalog.visibilityPolicy.retrieve/update`) that gates the
 * per-application role grants. The version is sent back with every update so
 * a concurrent change surfaces as a typed conflict instead of overwriting it.
 */
function PoliciesPanel({ service, messages, locale, onSaved }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly onSaved: () => void;
}) {
  const [policy, setPolicy] = useState<ApplicationVisibilityPolicy | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setLoadError('');
    void service.getVisibilityPolicy(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) {
        setPolicy(next);
        setEnabled(next.roleRestrictionEnabled);
      }
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [messages, revision, service]);
  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || policy === null) return;
    setBusy(true);
    setSaveError('');
    try {
      const next = await service.updateVisibilityPolicy(enabled, policy.version);
      setPolicy(next);
      setEnabled(next.roleRestrictionEnabled);
      onSaved();
    } catch (reason) {
      setSaveError(applicationsErrorMessage(reason, messages));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ea-applications-panel-body">
      <h3 className="ea-applications-section-title">{messages.visibilityPolicyTitle}</h3>
      <p className="ea-applications-manage-intro">{messages.visibilityPolicyHint}</p>
      {loading ? (
        <p className="ea-applications-muted" role="status">{messages.visibilityLoading}</p>
      ) : loadError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.visibilityFailed} {loadError}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : policy === null ? (
        <p className="ea-applications-muted">{messages.notProvided}</p>
      ) : (
        <form onSubmit={(event) => { void save(event); }} aria-busy={busy}>
          {saveError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{saveError}</p></div>
          ) : null}
          <label className="ea-form-check">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(event) => setEnabled(event.currentTarget.checked)}
            /> <span>{messages.roleRestrictionEnabled}</span>
          </label>
          <dl className="ea-detail-list">
            <div><dt>{messages.policyVersion}</dt><dd>{policy.version}</dd></div>
            <div><dt>{messages.updatedAt}</dt><dd>{policy.updatedAt.length > 0 ? formatDateTime(policy.updatedAt, locale) : messages.notProvided}</dd></div>
            <div><dt>{messages.policyUpdatedBy}</dt><dd>{policy.updatedBy.length > 0 ? policy.updatedBy : messages.notProvided}</dd></div>
          </dl>
          <div className="ea-applications-dialog-actions">
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function StatsPanel({ service, messages, locale, listingOptions, listingOptionsError, onEnsureOptions }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly listingOptions: readonly PublishedApplication[] | null;
  readonly listingOptionsError: string;
  readonly onEnsureOptions: () => void;
}) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [revision, setRevision] = useState(0);
  const [dashboard, setDashboard] = useState<ApplicationOperatorDashboard | null>(null);
  const [dashboardError, setDashboardError] = useState<string>('');
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [selectedListingId, setSelectedListingId] = useState('');
  const [metrics, setMetrics] = useState<readonly ApplicationMetricSnapshot[]>([]);
  const [metricsError, setMetricsError] = useState<string>('');
  const [metricsLoading, setMetricsLoading] = useState(false);

  useEffect(() => { onEnsureOptions(); }, [onEnsureOptions]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setDashboardLoading(true);
    setDashboardError('');
    void service.retrieveOperatorDashboard({
      signal: controller.signal,
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setDashboard(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setDashboardError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (current && !controller.signal.aborted) setDashboardLoading(false);
    });
    return () => { current = false; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, service]);

  useEffect(() => {
    if (selectedListingId.length === 0) {
      setMetrics([]);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setMetricsLoading(true);
    setMetricsError('');
    void service.retrieveListingMetrics(selectedListingId, {
      signal: controller.signal,
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setMetrics(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setMetricsError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (current && !controller.signal.aborted) setMetricsLoading(false);
    });
    return () => { current = false; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, selectedListingId, service]);

  const totals = useMemo(() => metrics.reduce(
    (sum, row) => ({
      impressions: sum.impressions + row.impressionCount,
      detailViews: sum.detailViews + row.detailViewCount,
      installs: sum.installs + row.installCount,
      uninstalls: sum.uninstalls + row.uninstallCount,
      updates: sum.updates + row.updateCount,
    }),
    { impressions: 0, detailViews: 0, installs: 0, uninstalls: 0, updates: 0 },
  ), [metrics]);

  return (
    <div className="ea-applications-panel-body">
      <p className="ea-applications-manage-intro">{messages.statsHint}</p>
      <div className="ea-table-toolbar ea-applications-stats-toolbar">
        <label className="ea-select-field">
          <span>{messages.dateFrom}</span>
          <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </label>
        <label className="ea-select-field">
          <span>{messages.dateTo}</span>
          <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </label>
        <button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.refresh}</button>
      </div>

      <h3 className="ea-applications-section-title">{messages.dashboardTitle}</h3>
      {dashboardLoading ? (
        <p className="ea-applications-muted" role="status">{messages.loading}</p>
      ) : dashboardError.length > 0 ? (
        <div className="ea-message is-error" role="alert"><p>{messages.metricsLoadFailed} {dashboardError}</p></div>
      ) : dashboard === null ? (
        <TableState title={messages.statsEmpty} />
      ) : (
        <div className="ea-applications-stat-grid">
          <div className="ea-applications-stat-card"><strong>{formatNumber(dashboard.listingCount, locale)}</strong><span>{messages.listingCount}</span></div>
          <div className="ea-applications-stat-card"><strong>{formatNumber(dashboard.publisherCount, locale)}</strong><span>{messages.publisherCount}</span></div>
          <div className="ea-applications-stat-card"><strong>{formatNumber(dashboard.pendingReviewCount, locale)}</strong><span>{messages.pendingReviewCount}</span></div>
        </div>
      )}

      <h3 className="ea-applications-section-title">{messages.metricsTitle}</h3>
      {listingOptionsError.length > 0 ? (
        <div className="ea-message is-error" role="alert"><p>{messages.listingOptionsFailed} {listingOptionsError}</p></div>
      ) : (
        <label className="ea-select-field">
          <span>{messages.metricsSelectApplication}</span>
          <select value={selectedListingId} onChange={(event) => setSelectedListingId(event.target.value)}>
            <option value="">{messages.metricsSelectApplication}</option>
            {(listingOptions ?? []).map((app) => (
              <option key={app.id} value={app.id}>{app.displayName} ({app.appKey})</option>
            ))}
          </select>
        </label>
      )}
      {selectedListingId.length > 0 ? (
        metricsLoading ? (
          <p className="ea-applications-muted" role="status">{messages.loading}</p>
        ) : metricsError.length > 0 ? (
          <div className="ea-message is-error" role="alert">
            <p>{messages.metricsLoadFailed} {metricsError}</p>
            <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
          </div>
        ) : metrics.length === 0 ? (
          <TableState title={messages.metricsEmpty} />
        ) : (
          <div className="ea-table-scroll">
            <table className="ea-table ea-applications-metrics-table">
              <thead>
                <tr>
                  <th>{messages.snapshotDate}</th>
                  <th>{messages.impressions}</th>
                  <th>{messages.detailViews}</th>
                  <th>{messages.installs}</th>
                  <th>{messages.uninstalls}</th>
                  <th>{messages.updates}</th>
                  <th>{messages.conversionRate}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>{messages.metricsTotals}</strong></td>
                  <td>{formatNumber(totals.impressions, locale)}</td>
                  <td>{formatNumber(totals.detailViews, locale)}</td>
                  <td>{formatNumber(totals.installs, locale)}</td>
                  <td>{formatNumber(totals.uninstalls, locale)}</td>
                  <td>{formatNumber(totals.updates, locale)}</td>
                  <td>{messages.notProvided}</td>
                </tr>
                {metrics.map((row, index) => (
                  <tr key={`${row.snapshotDate}:${index}`}>
                    <td>{row.snapshotDate}</td>
                    <td>{formatNumber(row.impressionCount, locale)}</td>
                    <td>{formatNumber(row.detailViewCount, locale)}</td>
                    <td>{formatNumber(row.installCount, locale)}</td>
                    <td>{formatNumber(row.uninstallCount, locale)}</td>
                    <td>{formatNumber(row.updateCount, locale)}</td>
                    <td>{row.conversionRate ?? messages.notProvided}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}

function DetailField({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="ea-applications-detail-field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * Maps this catalog's copy onto the shared picker's label contract. The
 * picker chrome (select/confirm/search/remove) comes from the shared pc-ui
 * catalog; only the domain copy above stays here.
 */
function applicationsRoleVisibilityLabels(messages: ApplicationsMessages): RoleVisibilityLabels {
  return createRoleVisibilityLabels(messages.locale, {
    groupLabel: messages.visibleRoles,
    allRoles: messages.roleVisibilityAll,
    allRolesHint: messages.roleVisibilityAllHint,
    restrictedRoles: messages.roleVisibilityRestricted,
    restrictedRolesHint: messages.roleVisibilityRestrictedHint,
    rolesLoading: messages.roleVisibilityRolesLoading,
    rolesLoadFailed: messages.roleVisibilityRolesLoadFailed,
    rolesUnavailable: messages.roleVisibilityRolesUnavailable,
  });
}


/**
 * Row-level visible-roles quick edit: the shared IAM picker plus the catalog
 * policy state that decides whether the saved grants actually take effect
 * (grants are stored either way; enforcement follows the tenant policy the
 * operator controls under Distribution policies).
 */
function ApplicationVisibleRolesDialog({ service, messages, application, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly application: PublishedApplication;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (codes: readonly string[]) => void;
}) {
  const titleId = useId();
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(application.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(application.allowedRoleCodes);
  const [localError, setLocalError] = useState('');
  const [policyEnabled, setPolicyEnabled] = useState<boolean | null>(null);
  const [policyFailed, setPolicyFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.getVisibilityPolicy(controller.signal).then((policy) => {
      if (current) setPolicyEnabled(policy.roleRestrictionEnabled);
    }).catch(() => {
      if (current && !controller.signal.aborted) setPolicyFailed(true);
    });
    return () => { current = false; controller.abort(); };
  }, [service]);
  return (
    <DialogFormShell
      titleId={titleId}
      title={`${messages.setVisibleRoles} — ${application.displayName}`}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        const validation = validateRoleVisibilitySelection(mode, codes);
        if (validation === 'SELECTION_REQUIRED') { setLocalError(messages.roleVisibilitySelectRequired); return; }
        if (validation === 'TOO_MANY_CODES') { setLocalError(messages.validationFailed); return; }
        setLocalError('');
        onSubmit(roleVisibilityCodesForMode(mode, codes));
      }}
    >
      {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
      {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
      {policyEnabled === null && !policyFailed ? <p className="ea-drawer-hint">{messages.visibilityLoading}</p> : null}
      {policyFailed ? <p className="ea-drawer-hint">{messages.visibilityFailed}</p> : null}
      <RoleVisibilityField
        mode={mode}
        codes={codes}
        busy={busy}
        labels={applicationsRoleVisibilityLabels(messages)}
        {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
        onChange={(nextMode, nextCodes) => { setLocalError(''); setMode(nextMode); setCodes(nextCodes); }}
      />
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function ApplicationDetailDialog({ service, messages, locale, application, revision, onClose, onEditVisibility, onEditStatus, onSetRoles }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly application: PublishedApplication;
  readonly revision: number;
  readonly onClose: () => void;
  readonly onEditVisibility: (app: PublishedApplication) => void;
  readonly onEditStatus: (app: PublishedApplication) => void;
  readonly onSetRoles: (app: PublishedApplication) => void;
}) {
  const titleId = useId();
  const [current, setCurrent] = useState(application);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState('');
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [releases, setReleases] = useState<readonly ClientReleaseRecord[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(true);
  const [releasesError, setReleasesError] = useState('');
  const [selectedReleaseId, setSelectedReleaseId] = useState('');
  const [artifacts, setArtifacts] = useState<ClientReleaseArtifactPage | null>(null);
  const [artifactsLoading, setArtifactsLoading] = useState(false);
  const [artifactsError, setArtifactsError] = useState('');
  const [downloadState, setDownloadState] = useState<{
    readonly artifactId: string;
    readonly phase: 'requesting' | 'ready' | 'failed';
    readonly grant: ClientDownloadGrant | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    void service.retrieveApplication(application.id, controller.signal).then((next) => {
      if (active && !controller.signal.aborted) setCurrent(next);
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) {
        setCurrent(application);
        setDetailError(applicationsErrorMessage(reason, messages));
      }
    }).finally(() => {
      if (active && !controller.signal.aborted) setDetailLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [application, detailAttempt, messages, revision, service]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setReleasesLoading(true);
    setReleasesError('');
    void service.listListingReleases(current.id, { pageSize: 50, signal: controller.signal }).then((next) => {
      if (active && !controller.signal.aborted) {
        setReleases(next.items);
        const preferred = current.currentReleaseId !== null && next.items.some((release) => release.id === current.currentReleaseId)
          ? current.currentReleaseId
          : (next.items.find((release) => release.releaseStatus === 'published')?.id ?? next.items[0]?.id ?? '');
        setSelectedReleaseId(preferred);
      }
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setReleasesError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (active && !controller.signal.aborted) setReleasesLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [current.currentReleaseId, current.id, messages, service]);

  useEffect(() => {
    if (selectedReleaseId.length === 0) {
      setArtifacts(null);
      return;
    }
    const controller = new AbortController();
    let active = true;
    setArtifactsLoading(true);
    setArtifactsError('');
    void service.listReleaseArtifacts(selectedReleaseId, { pageSize: 100, signal: controller.signal }).then((next) => {
      if (active && !controller.signal.aborted) setArtifacts(next);
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setArtifactsError(applicationsErrorMessage(reason, messages));
    }).finally(() => {
      if (active && !controller.signal.aborted) setArtifactsLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [messages, selectedReleaseId, service]);

  const requestDownload = (artifact: ClientReleaseArtifact): void => {
    setDownloadState({ artifactId: artifact.id, phase: 'requesting', grant: null });
    void service.createDownloadGrant({ artifactId: artifact.id }).then((grant) => {
      setDownloadState({ artifactId: artifact.id, phase: 'ready', grant });
    }).catch(() => {
      setDownloadState({ artifactId: artifact.id, phase: 'failed', grant: null });
    });
  };

  const website = safeHttpUrl(current.officialWebsiteUrl);
  const support = safeHttpUrl(current.supportUrl);
  const privacy = safeHttpUrl(current.privacyPolicyUrl);
  const access = safeHttpUrl(current.accessUrl);
  const releaseStatusKeys: Readonly<Record<ClientReleaseRecord['releaseStatus'], keyof ApplicationsMessages>> = {
    draft: 'statusDraft',
    submitted: 'reviewInReview',
    approved: 'reviewApproved',
    published: 'statusActive',
    retired: 'statusDelisted',
  };
  const releaseStatusLabel = (status: ClientReleaseRecord['releaseStatus']): string => messages[releaseStatusKeys[status]];

  return (
    <AccessibleDialog labelledBy={titleId} className="ea-applications-dialog is-drawer" onClose={onClose}>
      <div className="ea-applications-dialog-head">
        <ApplicationAvatar app={current} large />
        <div>
          <h3 id={titleId}>{current.displayName}</h3>
          <p>{current.listingSlug} · {current.appKey}</p>
          <p className="ea-applications-badge-row">
            <span className={`ea-status-badge ${LISTING_STATUS_TONES[current.listingStatus]}`}><i />{messages[LISTING_STATUS_LABELS[current.listingStatus]]}</span>
            <span className={`ea-status-badge ${VISIBILITY_TONES[current.storefrontVisibility]}`}><i />{messages[VISIBILITY_LABELS[current.storefrontVisibility]]}</span>
            <span className={`ea-status-badge ${REVIEW_STATUS_TONES[current.reviewStatus]}`}><i />{messages[REVIEW_STATUS_LABELS[current.reviewStatus]]}</span>
          </p>
        </div>
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
      </div>
      {detailLoading ? (
        <p role="status">{messages.detailLoading}</p>
      ) : detailError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.detailFailed} {detailError}</p>
          <button className="ea-text-button" type="button" onClick={() => setDetailAttempt((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : null}

      <div className="ea-applications-detail-actions">
        <button className="ea-button" type="button" onClick={() => onEditVisibility(current)}>{messages.visibilityAction}</button>
        <button className="ea-button" type="button" onClick={() => onEditStatus(current)}>{messages.statusAction}</button>
        <button className="ea-button" type="button" onClick={() => onSetRoles(current)}>{messages.setVisibleRoles}</button>
      </div>

      <dl className="ea-applications-detail-grid">
        <DetailField label={messages.slugLabel}>{current.listingSlug}</DetailField>
        <DetailField label={messages.appKey}>{current.appKey}</DetailField>
        <DetailField label={messages.listingNo}>{current.listingNo}</DetailField>
        <DetailField label={messages.listingId}>{current.id}</DetailField>
        <DetailField label={messages.appId}>{current.appId}</DetailField>
        <DetailField label={messages.publisherId}>{current.publisherId}</DetailField>
        <DetailField label={messages.typePricing}>{messages[TYPE_LABELS[current.listingType]]} · {messages[PRICING_LABELS[current.pricingModel]]}</DetailField>
        <DetailField label={messages.visibleRoles}>
          {current.allowedRoleCodes.length > 0
            ? `${formatApplicationsMessage(messages.roleVisibilityRestrictedCount, { count: current.allowedRoleCodes.length })} (${current.allowedRoleCodes.join(', ')})`
            : messages.visibleToAllRoles}
        </DetailField>
        <DetailField label={messages.defaultLocale}>{current.defaultLocale}</DetailField>
        <DetailField label={messages.ageRating}>{current.ageRatingCode ?? messages.notProvided}</DetailField>
        <DetailField label={messages.currentRelease}>{current.currentReleaseId ?? messages.notProvided}</DetailField>
        <DetailField label={messages.platforms}>{current.platforms.length > 0 ? current.platforms.join(', ') : messages.notProvided}</DetailField>
        <DetailField label={messages.remixable}>{current.remixable ? messages.remixableYes : messages.remixableNo}</DetailField>
        <DetailField label={messages.downloads}>{formatInt64(current.downloadCount, locale)}</DetailField>
        <DetailField label={messages.rating}>{current.averageRating ?? messages.notProvided} ({formatApplicationsMessage(messages.ratingCountValue, { count: formatNumber(current.ratingCount, locale) })})</DetailField>
        <DetailField label={messages.featuredScore}>{formatNumber(current.featuredScore, locale)}</DetailField>
        <DetailField label={messages.iconMedia}>{current.iconMediaResourceId ?? messages.notProvided}</DetailField>
        <DetailField label={messages.submittedAt}>{formatDateTime(current.submittedAt, locale) || messages.notProvided}</DetailField>
        <DetailField label={messages.publishedAt}>{formatDateTime(current.publishedAt, locale) || messages.notProvided}</DetailField>
        <DetailField label={messages.delistedAt}>{formatDateTime(current.delistedAt, locale) || messages.notProvided}</DetailField>
        <DetailField label={messages.createdAt}>{formatDateTime(current.createdAt, locale)}</DetailField>
        <DetailField label={messages.updatedAt}>{formatDateTime(current.updatedAt, locale)}</DetailField>
        {website ? <DetailField label={messages.officialWebsite}><a href={website} target="_blank" rel="noreferrer">{website}</a></DetailField> : null}
        {support ? <DetailField label={messages.supportUrl}><a href={support} target="_blank" rel="noreferrer">{support}</a></DetailField> : null}
        {privacy ? <DetailField label={messages.privacyPolicyUrl}><a href={privacy} target="_blank" rel="noreferrer">{privacy}</a></DetailField> : null}
        {access ? <DetailField label={messages.accessUrl}><a href={access} target="_blank" rel="noreferrer">{access}</a></DetailField> : null}
      </dl>

      <h4 className="ea-applications-section-title">{messages.categoriesTitle}</h4>
      <p className="ea-applications-badge-row">
        {current.categories.length > 0 ? current.categories.map((binding) => (
          <span className="ea-status-badge" key={binding.categoryId}>
            {binding.displayName}{binding.isPrimary ? ' · ★' : ''}
          </span>
        )) : messages.unknownCategory}
      </p>

      <h4 className="ea-applications-section-title">{messages.releasesTitle}</h4>
      <p className="ea-applications-manage-intro">{messages.releasesHint}</p>
      {releasesLoading ? (
        <p role="status">{messages.releasesLoading}</p>
      ) : releasesError.length > 0 ? (
        <div className="ea-message is-error" role="alert"><p>{messages.loadFailed} {releasesError}</p></div>
      ) : releases.length === 0 ? (
        <p>{messages.releasesEmpty}</p>
      ) : (
        <>
          <label className="ea-select-field">
            <span>{messages.versionName}</span>
            <select value={selectedReleaseId} onChange={(event) => setSelectedReleaseId(event.target.value)}>
              {releases.map((release) => (
                <option key={release.id} value={release.id}>
                  {release.versionName} ({release.versionCode}) — {releaseStatusLabel(release.releaseStatus)}
                </option>
              ))}
            </select>
          </label>
          <h5 className="ea-applications-section-title">{messages.artifactsTitle}</h5>
          {artifactsLoading ? (
            <p role="status">{messages.loading}</p>
          ) : artifactsError.length > 0 ? (
            <div className="ea-message is-error" role="alert"><p>{messages.loadFailed} {artifactsError}</p></div>
          ) : artifacts === null || artifacts.items.length === 0 ? (
            <p>{messages.artifactsEmpty}</p>
          ) : (
          <div className="ea-table-scroll">
            <table className="ea-table ea-applications-artifacts-table">
              <thead>
                <tr>
                  <th>{messages.artifactPlatform}</th>
                    <th>{messages.artifactFormat}</th>
                    <th>{messages.artifactSize}</th>
                    <th>{messages.artifactChecksum}</th>
                    <th>{messages.artifactStatus}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {artifacts.items.map((artifact) => (
                    <tr key={artifact.id}>
                      <td>{artifact.platform} / {artifact.architecture}</td>
                      <td>{artifact.packageFormat}</td>
                      <td>{formatFileSize(artifact.fileSizeBytes, locale)}</td>
                      <td><span className="ea-applications-mono" title={artifact.checksumSha256}>{artifact.checksumSha256.slice(0, 12)}…</span></td>
                      <td>{artifact.artifactStatus}</td>
                      <td className="ea-action-cell">
                        <button
                          type="button"
                          disabled={downloadState?.artifactId === artifact.id && downloadState.phase === 'requesting'}
                          onClick={() => requestDownload(artifact)}
                        >
                          {downloadState?.artifactId === artifact.id && downloadState.phase === 'requesting' ? messages.downloading : messages.download}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {downloadState?.phase === 'failed' ? (
            <div className="ea-message is-error" role="alert"><p>{messages.downloadFailed}</p></div>
          ) : null}
          {downloadState?.phase === 'ready' && downloadState.grant !== null ? (
            <div className="ea-message is-success" role="status">
              <strong>{messages.downloadReady}</strong>
              <p>
                <a href={downloadState.grant.delivery.downloadUrl} target="_blank" rel="noreferrer">{downloadState.grant.delivery.downloadUrl}</a>
              </p>
              <p>{formatApplicationsMessage(messages.downloadExpiresAt, { expiresAt: formatDateTime(downloadState.grant.delivery.downloadUrlExpiresAt, locale) })}</p>
            </div>
          ) : null}
        </>
      )}
    </AccessibleDialog>
  );
}

function DialogFormShell({ titleId, title, busy, error, onClose, children, onSubmit }: {
  readonly titleId: string;
  readonly title: string;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
  readonly onSubmit: (event: FormEvent) => void;
}) {
  return (
    <AccessibleDialog labelledBy={titleId} className="ea-applications-dialog" busy={busy} onClose={onClose}>
      <form noValidate onSubmit={onSubmit}>
        <h3 id={titleId}>{title}</h3>
        {error.length > 0 ? (
          <div className="ea-message is-error" role="alert"><p>{error}</p></div>
        ) : null}
        {children}
      </form>
    </AccessibleDialog>
  );
}

function VisibilityDialog({ messages, application, busy, error, onClose, onSubmit }: {
  readonly messages: ApplicationsMessages;
  readonly application: PublishedApplication;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (visibility: ApplicationVisibility, reason: string) => void;
}) {
  const titleId = useId();
  const [visibility, setVisibility] = useState<ApplicationVisibility>(application.storefrontVisibility);
  const [reason, setReason] = useState('');
  return (
    <DialogFormShell
      titleId={titleId}
      title={`${messages.visibilityTitle} — ${application.displayName}`}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); onSubmit(visibility, reason.trim()); }}
    >
      <p className="ea-applications-manage-intro">{messages.visibilityHint}</p>
      <label className="ea-applications-field">
        <span>{messages.visibilityField}</span>
        <select value={visibility} onChange={(event) => setVisibility(event.target.value as ApplicationVisibility)} disabled={busy}>
          {APPLICATION_VISIBILITIES.map((value) => (
            <option key={value} value={value}>{messages[VISIBILITY_LABELS[value]]}</option>
          ))}
        </select>
      </label>
      <label className="ea-applications-field">
        <span>{messages.reasonLabel}</span>
        <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={messages.reasonPlaceholder} disabled={busy} />
      </label>
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function StatusDialog({ messages, application, busy, error, onClose, onSubmit }: {
  readonly messages: ApplicationsMessages;
  readonly application: PublishedApplication;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (status: ApplicationLifecycleStatus, reasonDetail: string) => void;
}) {
  const titleId = useId();
  const [status, setStatus] = useState<ApplicationLifecycleStatus>(
    application.listingStatus === 'suspended' || application.listingStatus === 'delisted' ? 'active' : 'suspended',
  );
  const [reasonDetail, setReasonDetail] = useState('');
  const [localError, setLocalError] = useState('');
  const needsReason = status !== 'active';
  return (
    <DialogFormShell
      titleId={titleId}
      title={`${messages.statusTitle} — ${application.displayName}`}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (needsReason && reasonDetail.trim().length === 0) {
          setLocalError(messages.reasonRequired);
          return;
        }
        setLocalError('');
        onSubmit(status, reasonDetail.trim());
      }}
    >
      <p className="ea-applications-manage-intro">{messages.statusHint}</p>
      <label className="ea-applications-field">
        <span>{messages.statusField}</span>
        <select value={status} onChange={(event) => setStatus(event.target.value as ApplicationLifecycleStatus)} disabled={busy}>
          {APPLICATION_LIFECYCLE_STATUSES.map((value) => (
            <option key={value} value={value}>{messages[LIFECYCLE_LABELS[value]]}</option>
          ))}
        </select>
      </label>
      <label className="ea-applications-field">
        <span>{messages.reasonDetailLabel}{needsReason ? ' *' : ''}</span>
        <input
          value={reasonDetail}
          onChange={(event) => setReasonDetail(event.target.value)}
          placeholder={messages.reasonDetailPlaceholder}
          disabled={busy}
          required={needsReason}
        />
      </label>
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function toDateTimeLocalValue(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const date = new Date(timestamp);
  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function FeaturedSlotDialog({ messages, slot, options, optionsError, busy, error, onClose, onSubmit }: {
  readonly messages: ApplicationsMessages;
  readonly slot: ApplicationFeaturedSlot | null;
  readonly options: readonly PublishedApplication[] | null;
  readonly optionsError: string;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: {
    readonly slotCode: string;
    readonly listingId: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly slotStatus?: string;
  }) => void;
}) {
  const titleId = useId();
  const [listingId, setListingId] = useState(slot?.listingId ?? '');
  const [slotStatus, setSlotStatus] = useState(slot?.status || 'active');
  const [startsAt, setStartsAt] = useState(slot ? toDateTimeLocalValue(slot.startsAt) : '');
  const [endsAt, setEndsAt] = useState(slot ? toDateTimeLocalValue(slot.endsAt) : '');
  const [localError, setLocalError] = useState('');
  const editing = slot !== null;
  return (
    <DialogFormShell
      titleId={titleId}
      title={editing ? messages.editFeaturedSlot : messages.addFeaturedSlot}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (listingId.length === 0) { setLocalError(messages.requiredListing); return; }
        const startDate = new Date(startsAt);
        const endDate = new Date(endsAt);
        if (startsAt.length === 0 || endsAt.length === 0 || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate >= endDate) {
          setLocalError(messages.invalidWindow);
          return;
        }
        setLocalError('');
        const listing = options?.find((app) => app.id === listingId);
        const slotCode = editing && slot !== null
          ? slot.slotCode
          : generateEntityCode(listing?.displayName ?? listing?.appKey ?? listingId, {
              prefix: 'slot-',
              fallback: 'slot',
              maxBaseLength: 32,
            });
        onSubmit({
          slotCode,
          listingId,
          startsAt: startDate.toISOString(),
          endsAt: endDate.toISOString(),
          slotStatus,
        });
      }}
    >
      <label className="ea-applications-field">
        <span>{messages.slotListing} *</span>
        {optionsError.length > 0 ? (
          <span role="alert">{messages.listingOptionsFailed}</span>
        ) : options === null ? (
          <span role="status">{messages.listingOptionsLoading}</span>
        ) : options.length === 0 ? (
          <span>{messages.listingOptionsEmpty}</span>
        ) : (
          <select value={listingId} onChange={(event) => setListingId(event.target.value)} disabled={busy} required>
            <option value="">{messages.slotListing}</option>
            {options.map((app) => (
              <option key={app.id} value={app.id}>{app.displayName} ({app.appKey})</option>
            ))}
          </select>
        )}
      </label>
      <label className="ea-applications-field">
        <span>{messages.slotStatus}</span>
        <select value={slotStatus} onChange={(event) => setSlotStatus(event.target.value)} disabled={busy}>
          <option value="active">{messages.statusActiveShort}</option>
          <option value="paused">{messages.statusPaused}</option>
          <option value="expired">{messages.statusExpired}</option>
        </select>
      </label>
      <label className="ea-applications-field">
        <span>{messages.slotStartsAt} *</span>
        <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} disabled={busy} required />
      </label>
      <label className="ea-applications-field">
        <span>{messages.slotEndsAt} *</span>
        <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} disabled={busy} required />
      </label>
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function CollectionFormDialog({ messages, collection, busy, error, onClose, onSubmitCreate, onSubmitUpdate }: {
  readonly messages: ApplicationsMessages;
  readonly collection: ApplicationCollection | null;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmitCreate: (command: Parameters<EnterpriseAdminApplicationsService['createCollection']>[0]) => void;
  readonly onSubmitUpdate: (command: Omit<Parameters<EnterpriseAdminApplicationsService['updateCollection']>[0], 'collectionId'>) => void;
}) {
  const titleId = useId();
  const creating = collection === null;
  const [type, setType] = useState(collection?.collectionType || 'editorial');
  const [audience, setAudience] = useState(collection?.audienceScope || 'public');
  const [status, setStatus] = useState(collection?.status || 'draft');
  const [sortOrder, setSortOrder] = useState(collection?.sortOrder ?? 0);
  const [localError, setLocalError] = useState('');
  const typeLabel = (value: string): string => {
    const keys: Readonly<Record<string, keyof ApplicationsMessages>> = {
      editorial: 'typeEditorial',
      algorithmic: 'typeAlgorithmic',
      thematic: 'typeThematic',
    };
    const key = keys[value];
    return key === undefined ? value : messages[key];
  };
  const audienceLabel = (value: string): string => {
    const keys: Readonly<Record<string, keyof ApplicationsMessages>> = {
      public: 'audiencePublic',
      internal: 'audienceInternal',
      beta: 'audienceBeta',
    };
    const key = keys[value];
    return key === undefined ? value : messages[key];
  };
  const statusLabel = (value: string): string => {
    const keys: Readonly<Record<string, keyof ApplicationsMessages>> = {
      draft: 'collectionDraft',
      published: 'collectionPublished',
      archived: 'collectionArchived',
    };
    const key = keys[value];
    return key === undefined ? value : messages[key];
  };
  return (
    <DialogFormShell
      titleId={titleId}
      title={creating ? messages.addCollection : messages.editCollection}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (creating) {
          if (type.length === 0) { setLocalError(messages.requiredCollectionType); return; }
          onSubmitCreate({
            collectionCode: generateEntityCode(type, { prefix: 'collection-', fallback: 'collection', maxBaseLength: 32 }),
            collectionType: type,
            audienceScope: audience,
          });
          return;
        }
        onSubmitUpdate({ collectionStatus: status, sortOrder: Number.isSafeInteger(sortOrder) ? sortOrder : 0 });
      }}
    >
      {creating ? (
        <>
          <label className="ea-applications-field">
            <span>{messages.collectionType} *</span>
            <select value={type} onChange={(event) => setType(event.target.value)} disabled={busy}>
              {['editorial', 'algorithmic', 'thematic'].map((value) => (
                <option key={value} value={value}>{typeLabel(value)}</option>
              ))}
            </select>
          </label>
          <label className="ea-applications-field">
            <span>{messages.audienceScope}</span>
            <select value={audience} onChange={(event) => setAudience(event.target.value)} disabled={busy}>
              {['public', 'internal', 'beta'].map((value) => (
                <option key={value} value={value}>{audienceLabel(value)}</option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <label className="ea-applications-field">
            <span>{messages.collectionCode}</span>
            <input value={collection.collectionCode} disabled />
          </label>
          <label className="ea-applications-field">
            <span>{messages.collectionStatus}</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={busy}>
              {['draft', 'published', 'archived'].map((value) => (
                <option key={value} value={value}>{statusLabel(value)}</option>
              ))}
            </select>
          </label>
          <label className="ea-applications-field">
            <span>{messages.sortOrder}</span>
            <input type="number" value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value))} disabled={busy} />
          </label>
        </>
      )}
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function CollectionItemsDialog({ messages, locale, collection, options, optionsError, busy, error, onClose, onSubmit }: {
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly collection: ApplicationCollection;
  readonly options: readonly PublishedApplication[] | null;
  readonly optionsError: string;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (items: readonly { readonly listingId: string; readonly sortOrder: number }[]) => void;
}) {
  const titleId = useId();
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(() => {
    const sorted = [...collection.items].sort((a, b) => a.sortOrder - b.sortOrder);
    return sorted.map((item) => item.listingId);
  });
  const [localError, setLocalError] = useState('');
  const toggle = (listingId: string, checked: boolean): void => {
    setSelectedIds((current) => checked
      ? (current.includes(listingId) ? current : [...current, listingId])
      : current.filter((id) => id !== listingId));
  };
  return (
    <DialogFormShell
      titleId={titleId}
      title={`${messages.collectionItemsTitle} — ${collectionDisplayName(collection, locale)}`}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (selectedIds.length === 0) { setLocalError(messages.noListingSelected); return; }
        onSubmit(selectedIds.map((listingId, index) => ({ listingId, sortOrder: index * 10 })));
      }}
    >
      <p className="ea-applications-manage-intro">{messages.collectionItemsHint}</p>
      <p role="status">{formatApplicationsMessage(messages.collectionItemSelectedCount, { count: formatNumber(selectedIds.length, locale) })}</p>
      {optionsError.length > 0 ? (
        <div className="ea-message is-error" role="alert"><p>{messages.listingOptionsFailed} {optionsError}</p></div>
      ) : options === null ? (
        <p role="status">{messages.listingOptionsLoading}</p>
      ) : options.length === 0 ? (
        <p>{messages.listingOptionsEmpty}</p>
      ) : (
        <div className="ea-applications-picker-list">
          {options.map((app) => (
            <label className="ea-applications-picker-item" key={app.id}>
              <input
                type="checkbox"
                checked={selectedIds.includes(app.id)}
                onChange={(event) => toggle(app.id, event.target.checked)}
                disabled={busy}
              />
              <ApplicationAvatar app={app} />
              <span className="ea-applications-name">
                <strong>{app.displayName}</strong>
                <small>{app.appKey} · {messages[LISTING_STATUS_LABELS[app.listingStatus]]}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}

function CategoryDialog({ service, messages, locale, category, busy, error, onClose, onSubmitCreate, onSubmitUpdate }: {
  readonly service: EnterpriseAdminApplicationsService;
  readonly messages: ApplicationsMessages;
  readonly locale: ApplicationsLocale;
  readonly category: ApplicationCategory | null;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmitCreate: (command: Parameters<EnterpriseAdminApplicationsService['createCategory']>[0]) => void;
  readonly onSubmitUpdate: (command: Parameters<EnterpriseAdminApplicationsService['updateCategory']>[0]) => void;
}) {
  const titleId = useId();
  const creating = category === null;
  const [parentCategoryId, setParentCategoryId] = useState(category?.parentCategoryId ?? '');
  const [sortOrder, setSortOrder] = useState(category?.sortOrder ?? 0);
  const [status, setStatus] = useState<ApplicationCategory['status']>(category?.status ?? 'active');
  const [nameZh, setNameZh] = useState(() => localizationOf(category, 'zh-CN')?.displayName ?? '');
  const [descZh, setDescZh] = useState(() => localizationOf(category, 'zh-CN')?.description ?? '');
  const [nameEn, setNameEn] = useState(() => localizationOf(category, 'en-US')?.displayName ?? '');
  const [descEn, setDescEn] = useState(() => localizationOf(category, 'en-US')?.description ?? '');
  const [iconMediaResourceId, setIconMediaResourceId] = useState(category?.iconMediaResourceId ?? '');
  const [options, setOptions] = useState<readonly ApplicationCategory[]>([]);
  const [optionsError, setOptionsError] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void (async () => {
      const collected: ApplicationCategory[] = [];
      let cursor: string | null = null;
      for (let index = 0; index < OPTIONS_MAX_PAGES; index += 1) {
        const page = await service.listCategories({ pageSize: OPTIONS_PAGE_SIZE, cursor, signal: controller.signal });
        collected.push(...page.items);
        if (!page.pageInfo.hasMore || page.pageInfo.nextCursor === null) break;
        cursor = page.pageInfo.nextCursor;
      }
      return collected;
    })().then((next) => {
      if (active && !controller.signal.aborted) setOptions(next);
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setOptionsError(applicationsErrorMessage(reason, messages));
    });
    return () => { active = false; controller.abort(); };
  }, [messages, service]);

  const parentOptions = options.filter((option) => option.id !== category?.id);
  const currentLocaleNameHint = locale === 'zh-CN' ? messages.categoryNameZh : messages.categoryNameEn;

  return (
    <DialogFormShell
      titleId={titleId}
      title={creating ? messages.addCategory : messages.editCategory}
      busy={busy}
      error={localError.length > 0 ? localError : error}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        const localizations = [
          ...(nameZh.trim() ? [{ locale: 'zh-CN', displayName: nameZh.trim(), ...(descZh.trim() ? { description: descZh.trim() } : {}) }] : []),
          ...(nameEn.trim() ? [{ locale: 'en-US', displayName: nameEn.trim(), ...(descEn.trim() ? { description: descEn.trim() } : {}) }] : []),
        ];
        if (localizations.length === 0) { setLocalError(messages.requiredCategoryName); return; }
        setLocalError('');
        if (creating) {
          onSubmitCreate({
            ...(parentCategoryId ? { parentCategoryId } : {}),
            sortOrder: Number.isSafeInteger(sortOrder) ? sortOrder : 0,
            ...(iconMediaResourceId.trim() ? { iconMediaResourceId: iconMediaResourceId.trim() } : {}),
            localizations,
          });
          return;
        }
        onSubmitUpdate({
          categoryId: category.id,
          ...(parentCategoryId && parentCategoryId !== category.parentCategoryId ? { parentCategoryId } : {}),
          sortOrder: Number.isSafeInteger(sortOrder) ? sortOrder : 0,
          ...(iconMediaResourceId.trim() ? { iconMediaResourceId: iconMediaResourceId.trim() } : {}),
          status,
          localizations,
        });
      }}
    >
      <label className="ea-applications-field">
        <span>{messages.categoryNameZh} *</span>
        <input value={nameZh} onChange={(event) => setNameZh(event.target.value)} disabled={busy} aria-label={`${messages.categoryNameZh}（${currentLocaleNameHint}）`} />
      </label>
      <label className="ea-applications-field">
        <span>{messages.categoryDescZh}</span>
        <input value={descZh} onChange={(event) => setDescZh(event.target.value)} disabled={busy} />
      </label>
      <label className="ea-applications-field">
        <span>{messages.categoryNameEn} *</span>
        <input value={nameEn} onChange={(event) => setNameEn(event.target.value)} disabled={busy} />
      </label>
      <label className="ea-applications-field">
        <span>{messages.categoryDescEn}</span>
        <input value={descEn} onChange={(event) => setDescEn(event.target.value)} disabled={busy} />
      </label>
      <label className="ea-applications-field">
        <span>{messages.parentCategory}</span>
        {optionsError.length > 0 ? (
          <span role="alert">{messages.categoriesLoadFailed}</span>
        ) : (
          <select value={parentCategoryId} onChange={(event) => setParentCategoryId(event.target.value)} disabled={busy}>
            <option value="" disabled={!creating && category.parentCategoryId !== null}>{messages.rootCategory}</option>
            {parentOptions.map((option) => (
              <option key={option.id} value={option.id}>{categoryDisplayName(option, locale)} ({option.categoryCode})</option>
            ))}
          </select>
        )}
      </label>
      <label className="ea-applications-field">
        <span>{messages.sortOrder}</span>
        <input type="number" value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value))} disabled={busy} />
      </label>
      <label className="ea-applications-field">
        <span>{messages.iconMedia}</span>
        <input value={iconMediaResourceId} onChange={(event) => setIconMediaResourceId(event.target.value)} disabled={busy} />
      </label>
      {!creating ? (
        <label className="ea-applications-field">
          <span>{messages.categoryStatusField}</span>
          <select value={status} onChange={(event) => setStatus(event.target.value as ApplicationCategory['status'])} disabled={busy}>
            <option value="active">{messages.categoryStatusActive}</option>
            <option value="inactive">{messages.categoryStatusInactive}</option>
            <option value="deleted">{messages.categoryStatusDeleted}</option>
          </select>
        </label>
      ) : null}
      <div className="ea-applications-dialog-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
      </div>
    </DialogFormShell>
  );
}
