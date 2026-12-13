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
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID,
  ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS,
  ENTERPRISE_EXPERT_LOCAL_ENGINES,
  EnterpriseAdminExpertsServiceError,
  isEnterpriseExpertArchiveFile,
  type EnterpriseAdminExpertsListQuery,
  type EnterpriseAdminExpertsPage,
  type EnterpriseAdminExpertsService,
  type EnterpriseCreatedExpert,
  type EnterpriseExpert,
  type EnterpriseExpertCoordinatorTemplateId,
  type EnterpriseExpertCreateCommand,
  type EnterpriseExpertDetail,
  type EnterpriseExpertDivision,
  type EnterpriseExpertDivisionCategory,
  type EnterpriseExpertDivisionStatus,
  type EnterpriseExpertKind,
  type EnterpriseExpertShelf,
  type EnterpriseExpertShelfUpsertCommand,
  type EnterpriseExpertDepartmentUsageRow,
  type EnterpriseExpertTeam,
  type EnterpriseExpertTeamMember,
  type EnterpriseExpertTeamMemberCommand,
  type EnterpriseExpertTeamUpsertCommand,
  type EnterpriseExpertUsageRow,
  type EnterpriseExpertUsageSummary,
  type EnterpriseExpertUsageWindow,
} from '../services/enterpriseAdminExpertsService.ts';
import { messagesFor, type ExpertsLocale, type ExpertsMessages } from '../i18n/manifest.ts';
import './experts.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

/** Operator-chosen expert slug shape, mirroring the service-side validation. */
const EXPERT_SLUG_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;
/** Documented avatar bound: png/jpg/svg up to 512KB. */
const EXPERT_AVATAR_MAX_BYTES = 512 * 1024;
const EXPERT_AVATAR_EXTENSIONS: Readonly<Record<string, boolean>> = {
  '.png': true,
  '.jpg': true,
  '.jpeg': true,
  '.svg': true,
};

export interface AdminExpertsPageProps {
  readonly service: EnterpriseAdminExpertsService;
  readonly locale: ExpertsLocale;
  /** Drive upload port for expert avatars and local packages; mirrors the Agents page port. */
  readonly uploadPort?: DriveUploadPort;
}

/** Morphology sub-tabs inside the expert list: single experts vs expert teams as wholes. */
type ExpertsTab = 'experts' | 'teams';
const EXPERTS_TABS: readonly ExpertsTab[] = ['experts', 'teams'];

/**
 * Top-level expert-management surfaces, mirroring the documented console IA:
 * client preview, the unified expert list, featured shelves, categories,
 * distribution policies, and call statistics.
 */
type ExpertsTopTab = 'preview' | 'experts' | 'featured' | 'categories' | 'policies' | 'stats';
const EXPERTS_TOP_TABS: readonly ExpertsTopTab[] = [
  'preview',
  'experts',
  'featured',
  'categories',
  'policies',
  'stats',
];

/**
 * What the detail drawer knows before the detail read answers.
 *
 * `expert` is the catalog row the drawer was opened from, when it was opened
 * from the table; a collection member may not be on the visible page, so the
 * drawer can start with only the slug and the member label the owning module
 * served, and fills every other field from the detail read.
 */
interface ExpertDetailTarget {
  readonly slug: string;
  readonly label: string;
  readonly expert: EnterpriseExpert | null;
}

export type ExpertsMessageIssue = { readonly key: keyof ExpertsMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function expertsFailure(reason: unknown, messages: ExpertsMessages): string {
  if (reason instanceof EnterpriseAdminExpertsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminExpertsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      CATALOG_UNAVAILABLE: messages.catalogUnavailable,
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

function issueMessage(issue: ExpertsMessageIssue | null, messages: ExpertsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? expertsFailure(issue.reason, messages) : messages[issue.key];
}

/** Maps the known editorial badge codes; an unknown code is shown verbatim, never invented. */
export function expertBadgeLabel(badgeCode: string, messages: ExpertsMessages): string {
  const labels: Readonly<Record<string, string>> = {
    leader: messages.badgeLeader,
    official: messages.badgeOfficial,
    enterprise: messages.badgeEnterprise,
  };
  return labels[badgeCode] ?? badgeCode;
}

/**
 * Resolves the display name of an expert's division.
 *
 * Division catalog rows carry the `expert-<code>` code while expert rows carry
 * the bare `<code>`; the fallback is the raw division code so an unmatched
 * division stays visible instead of being replaced by a guess.
 */
/** Localized display name of one division row; an empty English name falls back to the default-locale name. */
export function divisionDisplayName(division: EnterpriseExpertDivision, locale: ExpertsLocale): string {
  return locale === 'en-US' && division.nameEn.trim().length > 0 ? division.nameEn : division.name;
}

export function expertDivisionLabel(
  divisionCode: string,
  divisions: readonly EnterpriseExpertDivision[],
  messages: ExpertsMessages,
  locale: ExpertsLocale = 'zh-CN',
): string {
  const division = divisions.find((entry) => (
    entry.code === divisionCode || entry.code === `expert-${divisionCode}`
  ));
  if (division !== undefined) return divisionDisplayName(division, locale);
  return divisionCode.length > 0 ? divisionCode : messages.unknownDivision;
}

/** Localized expert display name; an empty English name falls back to the default-locale name. */
export function expertLocalizedName(
  expert: Pick<EnterpriseExpert, 'name' | 'nameEn'>,
  locale: ExpertsLocale,
): string {
  return locale === 'en-US' && expert.nameEn.trim().length > 0 ? expert.nameEn : expert.name;
}

/** Localized expert description with the same fallback rule as the display name. */
export function expertLocalizedDescription(
  expert: Pick<EnterpriseExpert, 'description' | 'descriptionEn'>,
  locale: ExpertsLocale,
): string {
  return locale === 'en-US' && expert.descriptionEn.trim().length > 0
    ? expert.descriptionEn
    : expert.description;
}

/**
 * Stable avatar hue for one expert, hashed from its slug/agent identity so
 * the same expert always renders in the same tint while different experts
 * get independent tints. The glyph itself is the expert's own served emoji;
 * no shared placeholder identity is substituted across experts.
 */
export function expertAvatarHue(seed: string): number {
  let hash = 5381;
  for (let index = 0; index < seed.length; index += 1) {
    hash = ((hash << 5) + hash + seed.charCodeAt(index)) >>> 0;
  }
  return hash % 360;
}

function expertAvatarGlyph(name: string, emoji: string): { readonly glyph: string; readonly isEmoji: boolean } {
  const served = emoji.trim();
  if (served.length > 0) return { glyph: served, isEmoji: true };
  const initial = Array.from(name.trim())[0];
  return { glyph: initial === undefined ? '?' : initial.toUpperCase(), isEmoji: false };
}

/**
 * One expert's independent avatar: the emoji the owning catalog serves for
 * that expert (verbatim, never invented), or the expert's own name initial
 * when the catalog serves no emoji. Enlarged relative to the plain table
 * text it replaces; the detail drawer renders the `large` variant.
 */
export function ExpertAvatar({ expert, large = false }: {
  readonly expert: Pick<EnterpriseExpert, 'slug' | 'agentId' | 'name' | 'emoji'>;
  readonly large?: boolean;
}) {
  const { glyph, isEmoji } = expertAvatarGlyph(expert.name, expert.emoji);
  const style = { '--ea-expert-avatar-hue': String(expertAvatarHue(`${expert.slug}:${expert.agentId}`)) } as CSSProperties;
  return (
    <span
      className={`ea-experts-avatar${large ? ' is-large' : ''}`}
      data-expert-slug={expert.slug}
      style={style}
      aria-hidden="true"
    >
      <span className={`ea-experts-avatar-glyph${isEmoji ? ' is-emoji' : ' is-initials'}`}>{glyph}</span>
    </span>
  );
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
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

export function AdminExpertsPage({ service, locale, uploadPort }: AdminExpertsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [divisionCode, setDivisionCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminExpertsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [divisions, setDivisions] = useState<readonly EnterpriseExpertDivision[]>([]);
  const [teams, setTeams] = useState<readonly EnterpriseExpertTeam[]>([]);
  const [activeTab, setActiveTab] = useState<ExpertsTab>('experts');
  const [activeTopTab, setActiveTopTab] = useState<ExpertsTopTab>('experts');
  const [createExpertOpen, setCreateExpertOpen] = useState(false);
  const [catalogError, setCatalogError] = useState<ExpertsMessageIssue | null>(null);
  const [detailTarget, setDetailTarget] = useState<ExpertDetailTarget | null>(null);
  const [teamDialog, setTeamDialog] = useState<{ readonly team: EnterpriseExpertTeam | null } | null>(null);
  const [shelfDialog, setShelfDialog] = useState<
    | { readonly kind: 'edit'; readonly shelf: EnterpriseExpertShelf }
    | { readonly kind: 'delete'; readonly shelf: EnterpriseExpertShelf }
    | null
  >(null);
  const [featuredPickerOpen, setFeaturedPickerOpen] = useState(false);
  const [featuredShelves, setFeaturedShelves] = useState<readonly EnterpriseExpertShelf[]>([]);
  const [featuredShelvesLoading, setFeaturedShelvesLoading] = useState(false);
  const [featuredShelvesError, setFeaturedShelvesError] = useState<ExpertsMessageIssue | null>(null);
  const [featuredRevision, setFeaturedRevision] = useState(0);
  const [rolesTeam, setRolesTeam] = useState<EnterpriseExpertTeam | null>(null);
  const [pendingTeamDelete, setPendingTeamDelete] = useState<EnterpriseExpertTeam | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [expertOptions, setExpertOptions] = useState<readonly EnterpriseExpert[] | null>(null);
  const [expertOptionsError, setExpertOptionsError] = useState<ExpertsMessageIssue | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const catalogErrorMessage = issueMessage(catalogError, messages);
  const experts = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const sortedDivisions = useMemo(
    () => [...divisions].sort((left, right) => left.sortOrder - right.sortOrder),
    [divisions],
  );
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const retryCatalog = useCallback((): void => setCatalogRevision((value) => value + 1), []);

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

  const handleExpertCreated = (created: EnterpriseCreatedExpert): void => {
    setCreateExpertOpen(false);
    setNotice(formatMessage(messages.createdExpertSuccess, { name: created.name }));
    // The new expert must be pickable for teams right away.
    setExpertOptions(null);
    refresh();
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
    setCatalogLoading(true);
    setCatalogError(null);
    // Divisions gate expert creation, so a teams failure must not blank
    // them (and vice versa): settle each slice independently and clear only
    // the slice that actually failed, surfacing the first failure reason.
    void Promise.allSettled([
      service.listDivisions(controller.signal),
      service.listTeams(locale, controller.signal),
    ]).then(([divisionsResult, teamsResult]) => {
      if (!current || controller.signal.aborted) return;
      if (divisionsResult.status === 'fulfilled') {
        setDivisions(divisionsResult.value);
      } else {
        setDivisions([]);
      }
      if (teamsResult.status === 'fulfilled') {
        setTeams(teamsResult.value);
      } else {
        setTeams([]);
      }
      const failed = [divisionsResult, teamsResult].find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') setCatalogError({ reason: failed.reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setCatalogLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [catalogRevision, locale, service]);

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
    const query: EnterpriseAdminExpertsListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(divisionCode ? { divisionCode } : {}),
    };
    void service.listExperts(query).then((next) => {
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
  }, [debouncedKeyword, divisionCode, page, pageSize, revision, service]);

  const topTabLabel = (tab: ExpertsTopTab): string => {
    switch (tab) {
      case 'preview': return messages.clientPreviewTab;
      case 'experts': return messages.expertListTab;
      case 'featured': return messages.featuredTab;
      case 'categories': return messages.categoriesTab;
      case 'policies': return messages.distributionPoliciesTab;
      case 'stats': return messages.usageStatsTab;
    }
  };
  const filtersActive = debouncedKeyword.length > 0 || divisionCode.length > 0;
  const openExpertDetail = (expert: EnterpriseExpert): void => {
    setDetailTarget({ slug: expert.slug, label: expert.name, expert });
  };
  const loadExpertOptions = useCallback(async (): Promise<void> => {
    if (expertOptions !== null) return;
    setExpertOptionsError(null);
    try {
      const collected: EnterpriseExpert[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const next = await service.listExperts({ page, pageSize: 200 });
        collected.push(...next.items);
        if (collected.length >= next.total || next.items.length === 0) break;
      }
      setExpertOptions(collected);
    } catch (reason) {
      setExpertOptionsError({ reason });
      setExpertOptions(null);
    }
  }, [expertOptions, service]);

  const openTeamDialog = (team: EnterpriseExpertTeam | null): void => {
    setFormError(null);
    setTeamDialog({ team });
    void loadExpertOptions();
  };

  const runTeamMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await action();
      setTeamDialog(null);
      setRolesTeam(null);
      setPendingTeamDelete(null);
      setNotice(success);
      retryCatalog();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const openShelfDialog = (next: NonNullable<typeof shelfDialog>): void => {
    setFormError(null);
    setShelfDialog(next);
    void loadExpertOptions();
  };

  const openFeaturedPicker = (): void => {
    setFormError(null);
    setFeaturedPickerOpen(true);
    void loadExpertOptions();
  };

  const reloadFeaturedShelves = useCallback((): void => setFeaturedRevision((value) => value + 1), []);

  const runShelfMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await action();
      setShelfDialog(null);
      setFeaturedPickerOpen(false);
      setNotice(success);
      reloadFeaturedShelves();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const submitShelfForm = (command: EnterpriseExpertShelfUpsertCommand): void => {
    if (shelfDialog === null || shelfDialog.kind === 'delete') return;
    void runShelfMutation(
      () => service.upsertFeaturedShelf(command).then(() => undefined),
      messages.updatedShelfSuccess,
    );
  };

  const submitFeaturedPicker = (command: EnterpriseExpertShelfUpsertCommand): void => {
    void runShelfMutation(
      () => service.upsertFeaturedShelf(command).then(() => undefined),
      messages.createdShelfSuccess,
    );
  };

  const submitTeamForm = (command: EnterpriseExpertTeamUpsertCommand): void => {
    if (teamDialog === null) return;
    if (teamDialog.team === null) {
      void runTeamMutation(() => service.createTeam(command, locale).then(() => undefined), messages.createdTeamSuccess);
      return;
    }
    const target = teamDialog.team;
    void runTeamMutation(() => service.updateTeam(target.teamId, command, locale).then(() => undefined), messages.updatedTeamSuccess);
  };

  return (
    <div className="ea-page-stack ea-experts-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {catalogErrorMessage ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.catalogFailed}</p>
          <button className="ea-text-button" type="button" onClick={retryCatalog}>{messages.retryCatalog}</button>
        </div>
      ) : null}
      {notice.length > 0 ? (
        <div className="ea-message is-success" role="status">
          {notice}
          <button className="ea-text-button" type="button" onClick={() => setNotice('')}>{messages.close}</button>
        </div>
      ) : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {EXPERTS_TOP_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-experts-toptab-${tab}`}
            className={`ea-tab${activeTopTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTopTab === tab ? 0 : -1}
            aria-selected={activeTopTab === tab}
            aria-controls={`ea-experts-toppanel-${tab}`}
            onClick={() => setActiveTopTab(tab)}
          >
            {topTabLabel(tab)}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {activeTopTab === 'experts' && activeTab === 'experts' ? (
            <button className="ea-button is-primary" type="button" onClick={() => setCreateExpertOpen(true)}>+ {messages.createExpert}</button>
          ) : activeTopTab === 'experts' ? (
            <button className="ea-button is-primary" type="button" onClick={() => openTeamDialog(null)}>+ {messages.createTeam}</button>
          ) : null}
        </div>
      </div>
      {activeTopTab === 'preview' ? (
        <section id="ea-experts-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-preview">
          <ClientPreviewPanel
            service={service}
            divisions={sortedDivisions}
            shelves={featuredShelves}
            shelvesLoading={featuredShelvesLoading}
            shelvesError={featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : ''}
            onRetryShelves={reloadFeaturedShelves}
            messages={messages}
            locale={locale}
            onOpenExpert={openExpertDetail}
          />
        </section>
      ) : null}
      {activeTopTab === 'experts' ? (
      <section id="ea-experts-toppanel-experts" role="tabpanel" aria-labelledby="ea-experts-toptab-experts">
      <div className="ea-tabs ea-experts-subtabs" role="tablist" aria-label={messages.expertListTab} onKeyDown={handleTabKeyDown}>
        {EXPERTS_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-experts-tab-${tab}`}
            className={`ea-tab${activeTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTab === tab ? 0 : -1}
            aria-selected={activeTab === tab}
            aria-controls={`ea-experts-panel-${tab}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'experts'
              ? `${messages.expertsTab} (${formatNumber(result?.total ?? 0)})`
              : `${messages.teams} (${formatNumber(teams.length)})`}
          </button>
        ))}
      </div>
      {activeTab === 'experts' ? (
      <section id="ea-experts-panel-experts" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-tab-experts">
        <p className="ea-experts-manage-intro">{messages.expertsManageIntro}</p>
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
            <span>{messages.division}</span>
            <select
              value={divisionCode}
              onChange={(event) => {
                setDivisionCode(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{messages.allDivisions}</option>
              {sortedDivisions.map((division) => (
                <option key={division.code} value={division.code}>
                  {divisionDisplayName(division, locale)} ({formatNumber(division.expertCount)})
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading || catalogLoading} onClick={refresh}>
            {messages.refresh}
          </button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-experts-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.expert}</th>
                <th>{messages.division}</th>
                <th>{messages.tags}</th>
                <th>{messages.badge}</th>
                <th>{messages.usageCount}</th>
                <th>{messages.publishedAt}</th>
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
                      description={errorMessage}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : experts.length > 0 ? experts.map((expert) => (
                <tr key={expert.slug}>
                  <td>
                    <span className="ea-experts-identity">
                      <ExpertAvatar expert={expert} />
                      <span className="ea-experts-name">
                        <button className="ea-text-button" type="button" onClick={() => openExpertDetail(expert)}>
                          <strong>{expertLocalizedName(expert, locale)}</strong>
                        </button>
                        <small>{expert.slug} · {expert.agentId}</small>
                      </span>
                    </span>
                  </td>
                  <td>{expertDivisionLabel(expert.divisionCode, divisions, messages, locale)}</td>
                  <td>{expert.tags.length > 0 ? <span className="ea-meta-cell" title={expert.tags.join(', ')}>{expert.tags.join(', ')}</span> : messages.notProvided}</td>
                  <td>
                    {expert.badgeCode === null
                      ? messages.notProvided
                      : <span className="ea-status-badge is-active"><i />{expertBadgeLabel(expert.badgeCode, messages)}</span>}
                  </td>
                  <td>{formatNumber(expert.usageCount)}</td>
                  <td>
                    {expert.publishedAt === null
                      ? messages.notProvided
                      : <time dateTime={expert.publishedAt}>{formatDate(expert.publishedAt, locale)}</time>}
                  </td>
                  <td className="ea-action-cell">
                    <button type="button" onClick={() => openExpertDetail(expert)}>{messages.open}</button>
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
                            setDivisionCode('');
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
      ) : null}
      {activeTab === 'teams' ? (
      <section id="ea-experts-panel-teams" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-tab-teams" aria-label={messages.teamsTitle}>
        <div className="ea-table-toolbar">
          <div className="ea-experts-panel-title">
            <h3>{messages.teamsTitle}</h3>
            <p>{messages.teamsManageHint}</p>
          </div>
        </div>
        {catalogLoading ? (
          <div className="ea-experts-state"><p>{messages.teamsLoading}</p></div>
        ) : catalogError !== null ? (
          <div className="ea-experts-state is-error" role="alert"><p>{messages.teamsFailed}</p></div>
        ) : teams.length === 0 ? (
          <div className="ea-experts-state"><p>{messages.teamsEmpty}</p></div>
        ) : (
          <div className="ea-table-scroll">
            <table className="ea-table ea-experts-teams-table">
              <thead>
                <tr>
                  <th>{messages.teamName}</th>
                  <th>{messages.division}</th>
                  <th>{messages.membersTitle}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.teamId}>
                    <td>
                      <span className="ea-table-title">
                        <strong>{team.name}</strong>
                        <small>{team.teamId}</small>
                      </span>
                    </td>
                    <td>{team.divisionCode !== null ? expertDivisionLabel(team.divisionCode, divisions, messages, locale) : messages.notProvided}</td>
                    <td>{formatMessage(messages.teamMembersCount, { count: formatNumber(team.members.length) })}</td>
                    <td className="ea-action-cell">
                      <div className="ea-experts-row-actions">
                        <button type="button" onClick={() => openTeamDialog(team)}>{messages.editTeam}</button>
                        <button type="button" onClick={() => { setFormError(null); setRolesTeam(team); }}>{messages.editTeamRoles}</button>
                        <button type="button" className="is-danger" onClick={() => { setFormError(null); setPendingTeamDelete(team); }}>{messages.deleteTeam}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : null}
      </section>
      ) : null}
      {activeTopTab === 'featured' ? (
        <section id="ea-experts-toppanel-featured" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-featured">
          <FeaturedExpertsPanel
            shelves={featuredShelves}
            loading={featuredShelvesLoading}
            error={featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : ''}
            messages={messages}
            onRetry={reloadFeaturedShelves}
            onAdd={openFeaturedPicker}
            onEdit={(shelf) => openShelfDialog({ kind: 'edit', shelf })}
            onDelete={(shelf) => openShelfDialog({ kind: 'delete', shelf })}
          />
        </section>
      ) : null}
      {activeTopTab === 'categories' ? (
        <section id="ea-experts-toppanel-categories" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-categories">
          <CategoriesPanel
            service={service}
            messages={messages}
            locale={locale}
            onChanged={retryCatalog}
            onViewExperts={(code) => { setDivisionCode(code); setPage(1); setActiveTopTab('experts'); }}
          />
        </section>
      ) : null}
      {activeTopTab === 'policies' ? (
        <section id="ea-experts-toppanel-policies" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-policies">
          <DistributionPoliciesPanel messages={messages} />
        </section>
      ) : null}
      {activeTopTab === 'stats' ? (
        <section id="ea-experts-toppanel-stats" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-stats">
          <UsageStatsPanel
            service={service}
            divisions={divisions}
            expertOptions={expertOptions}
            expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
            onLoadExpertOptions={loadExpertOptions}
            messages={messages}
            locale={locale}
          />
        </section>
      ) : null}
      {createExpertOpen ? (
        <CreateExpertDialog
          service={service}
          locale={locale}
          divisions={sortedDivisions}
          divisionsLoading={catalogLoading}
          divisionsLoadFailed={!catalogLoading && catalogError !== null && sortedDivisions.length === 0}
          onRetryDivisions={retryCatalog}
          messages={messages}
          {...(uploadPort === undefined ? {} : { uploadPort })}
          onClose={() => setCreateExpertOpen(false)}
          onCreated={handleExpertCreated}
        />
      ) : null}
      {detailTarget ? (
        <ExpertDetailDrawer
          target={detailTarget}
          service={service}
          divisions={divisions}
          teams={teams}
          teamsLoading={catalogLoading}
          teamsError={catalogErrorMessage !== ''}
          messages={messages}
          locale={locale}
          onClose={() => setDetailTarget(null)}
          onRetryTeams={retryCatalog}
        />
      ) : null}
      {teamDialog !== null ? (
        <ExpertTeamFormDialog
          team={teamDialog.team}
          locale={locale}
          divisions={divisions}
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setTeamDialog(null); }}
          onSubmit={submitTeamForm}
        />
      ) : null}
      {rolesTeam !== null ? (
        <ExpertTeamRolesDialog
          team={rolesTeam}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setRolesTeam(null); }}
          onSubmit={(allowedRoleCodes) => {
            const target = rolesTeam;
            void runTeamMutation(
              () => service.updateTeamRoles(target.teamId, allowedRoleCodes, locale).then(() => undefined),
              messages.updatedRolesSuccess,
            );
          }}
        />
      ) : null}
      {pendingTeamDelete !== null ? (
        <DeleteExpertTeamDialog
          team={pendingTeamDelete}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPendingTeamDelete(null); }}
          onConfirm={() => {
            const target = pendingTeamDelete;
            void runTeamMutation(() => service.deleteTeam(target.teamId), messages.deletedTeamSuccess);
          }}
        />
      ) : null}
      {featuredPickerOpen ? (
        <FeaturedExpertPickerDialog
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setFeaturedPickerOpen(false); }}
          onSubmit={submitFeaturedPicker}
        />
      ) : null}
      {shelfDialog?.kind === 'edit' ? (
        <ExpertFeaturedShelfFormDialog
          shelf={shelfDialog.shelf}
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeleteExpertShelfDialog
          shelf={shelfDialog.shelf}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onConfirm={() => {
            const target = shelfDialog.shelf;
            void runShelfMutation(() => service.deleteFeaturedShelf(target.shelfCode), messages.deletedShelfSuccess);
          }}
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
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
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

function ExpertKindIcon({ kind }: { readonly kind: EnterpriseExpertKind }) {
  return kind === 'local-execution' ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7.5 4.27 9 5.15" />
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 8V4H8" />
      <rect width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2" />
      <path d="M20 14h2" />
      <path d="M15 13v2" />
      <path d="M9 13v2" />
    </svg>
  );
}

/**
 * Shared creation flow for one tenant expert, mirroring the generic agent
 * creation flow the Agents console and the CloudRouter admin mount: basic
 * information first (avatar, name, delivery shape, division, introduction),
 * then the zip package step for local-execution experts. A conversation
 * expert finishes as soon as its record (and pending avatar) persist.
 */
function CreateExpertDialog({ service, locale, uploadPort, divisions, divisionsLoading, divisionsLoadFailed, onRetryDivisions, messages, onClose, onCreated }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly locale: ExpertsLocale;
  readonly uploadPort?: DriveUploadPort;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly divisionsLoading: boolean;
  readonly divisionsLoadFailed: boolean;
  readonly onRetryDivisions: () => void;
  readonly messages: ExpertsMessages;
  readonly onClose: () => void;
  readonly onCreated: (created: EnterpriseCreatedExpert) => void;
}) {
  const titleId = useId();
  const divisionSelectId = useId();
  const divisionHintId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const packageFileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'basics' | 'package'>('basics');
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [quickPromptsText, setQuickPromptsText] = useState('');
  const [allowedRolesText, setAllowedRolesText] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<EnterpriseExpertKind>('conversation');
  const [divisionCode, setDivisionCode] = useState('');
  const [runtimeEngine, setRuntimeEngine] = useState(ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [uploadedAvatarUri, setUploadedAvatarUri] = useState('');
  const [created, setCreated] = useState<EnterpriseCreatedExpert | null>(null);
  const [busy, setBusy] = useState<'create' | 'avatar' | 'package' | null>(null);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [packageFile, setPackageFile] = useState<File | null>(null);
  const [packageProgress, setPackageProgress] = useState<number | null>(null);
  const isLocal = kind === 'local-execution';
  const basicsReady = name.trim().length > 0
    && EXPERT_SLUG_PATTERN.test(slug.trim())
    && divisionCode.length > 0;
  // The catalog spells divisions `expert-<code>` while the create command
  // takes the bare code; dedupe on the bare value so one division never
  // renders two indistinguishable options for the same selection.
  const divisionOptions = [...new Map(divisions.map((division) => {
    const bareCode = division.code.startsWith('expert-') ? division.code.slice('expert-'.length) : division.code;
    return [bareCode, { key: division.code, value: bareCode, name: divisionDisplayName(division, locale) }] as const;
  })).values()];
  const divisionState = divisionsLoading
    ? 'loading'
    : divisionsLoadFailed
      ? 'failed'
      : divisionOptions.length === 0
        ? 'empty'
        : 'ready';

  const finish = (expert: EnterpriseCreatedExpert): void => {
    onCreated(expert);
  };
  const handleClose = (): void => {
    if (busy !== null) return;
    if (step === 'package' && created !== null) {
      finish(created);
      return;
    }
    onClose();
  };
  useDialogFocus(true, handleClose, dialogRef, nameRef);
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const selectAvatar = (file: File | undefined): void => {
    if (file === undefined) return;
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const typeAllowed = file.type === 'image/png'
      || file.type === 'image/jpeg'
      || file.type === 'image/svg+xml'
      || EXPERT_AVATAR_EXTENSIONS[extension] === true;
    if (!typeAllowed) {
      setFormError({ key: 'avatarInvalidType' });
      return;
    }
    if (file.size > EXPERT_AVATAR_MAX_BYTES) {
      setFormError({ key: 'avatarTooLarge' });
      return;
    }
    setFormError(null);
    setUploadedAvatarUri('');
    setAvatarFile(file);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const persistAvatar = async (expert: EnterpriseCreatedExpert, file: File): Promise<void> => {
    if (uploadPort === undefined) throw new Error('Avatar upload is unavailable');
    let uri = uploadedAvatarUri;
    if (uri.length === 0) {
      const uploaded = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: 'agent-avatar',
        appResourceId: expert.agentId,
        scene: 'agent-avatar',
        source: 'enterprise-admin',
      });
      if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) {
        throw new Error('Incomplete Drive upload resource');
      }
      uri = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      setUploadedAvatarUri(uri);
    }
    await service.updateExpertAvatar(expert.agentId, uri);
  };

  const submitBasics = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy !== null) return;
    let current = created;
    if (current === null) {
      if (name.trim().length === 0) {
        setFormError({ key: 'nameRequired' });
        nameRef.current?.focus();
        return;
      }
      if (slug.trim().length === 0) {
        setFormError({ key: 'slugRequired' });
        return;
      }
      if (!EXPERT_SLUG_PATTERN.test(slug.trim())) {
        setFormError({ key: 'slugInvalid' });
        return;
      }
      if (divisionCode.length === 0) {
        setFormError({ key: 'divisionRequired' });
        return;
      }
      if (avatarFile !== null && uploadPort === undefined) {
        setFormError({ key: 'avatarUnavailable' });
        return;
      }
      setBusy('create');
      setFormError(null);
      try {
        const quickPrompts = quickPromptsText
          .split('\n')
          .map((entry) => entry.trim())
          .filter((entry) => entry.length > 0);
        const allowedRoleCodes = parseListInput(allowedRolesText);
        const command: EnterpriseExpertCreateCommand = {
          name: name.trim(),
          description: description.trim(),
          kind,
          divisionCode,
          slug: slug.trim(),
          ...(quickPrompts.length > 0 ? { quickPrompts } : {}),
          ...(allowedRoleCodes.length > 0 ? { allowedRoleCodes } : {}),
          ...(isLocal ? { runtimeEngine } : {}),
        };
        current = await service.createExpert(command);
        setCreated(current);
      } catch (reason) {
        setFormError({ reason });
        setBusy(null);
        return;
      }
    }
    if (avatarFile !== null) {
      setBusy('avatar');
      try {
        await persistAvatar(current, avatarFile);
      } catch {
        setFormError({ key: 'avatarFailed' });
        setBusy(null);
        return;
      }
    }
    setBusy(null);
    if (isLocal) {
      setStep('package');
    } else {
      finish(current);
    }
  };

  const submitPackage = async (): Promise<void> => {
    if (created === null || packageFile === null || busy !== null) return;
    if (!isEnterpriseExpertArchiveFile(packageFile)) {
      setFormError({ key: 'packageInvalid' });
      return;
    }
    setBusy('package');
    setFormError(null);
    setPackageProgress(0);
    try {
      const uploaded = await service.uploadExpertPackage(created.agentId, packageFile, (ratio) => setPackageProgress(ratio));
      await service.attachExpertPackage(created.agentId, uploaded);
      finish(created);
    } catch {
      setFormError({ key: 'packageUploadFailed' });
      setBusy(null);
    }
  };

  const packageSizeLabel = packageFile === null ? '' : packageFile.size >= 1024 * 1024
    ? `${(packageFile.size / (1024 * 1024)).toFixed(1)} MiB`
    : `${Math.max(1, Math.round(packageFile.size / 1024))} KiB`;
  const errorText = issueMessage(formError, messages);

  return (
    <div className="ea-overlay ea-experts-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) handleClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog ea-experts-create-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-experts-dialog-header">
          <div>
            <h2 id={titleId}>{step === 'package' ? messages.packageTitle : messages.createExpertTitle}</h2>
            <p>{step === 'package' ? messages.packageHint : messages.createExpertHint}</p>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy !== null} onClick={handleClose}>×</button>
        </header>
        <form onSubmit={(event) => { if (step === 'basics') void submitBasics(event); else { event.preventDefault(); void submitPackage(); } }}>
          <div className="ea-experts-dialog-body">
            {errorText ? <div className="ea-message is-error" role="alert">{errorText}</div> : null}
            {step === 'basics' ? (
              <>
                <div className="ea-experts-avatar-field">
                  <button
                    className="ea-experts-avatar-button"
                    type="button"
                    aria-label={avatarFile === null ? messages.uploadAvatar : messages.replaceAvatar}
                    disabled={busy !== null || created !== null}
                    onClick={() => avatarFileRef.current?.click()}
                  >
                    {avatarPreview ? <img src={avatarPreview} alt="" /> : (
                      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect width="18" height="18" x="3" y="3" rx="2" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                      </svg>
                    )}
                  </button>
                  <span>{avatarFile === null ? messages.uploadAvatar : messages.replaceAvatar}</span>
                  {avatarName ? <small>{avatarName}</small> : null}
                  {avatarFile !== null ? (
                    <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { setAvatarPreview(''); setAvatarName(''); setAvatarFile(null); setUploadedAvatarUri(''); }}>{messages.removeAvatar}</button>
                  ) : null}
                  {uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}
                  <small>{messages.avatarFormatHint}</small>
                  <input ref={avatarFileRef} className="ea-experts-visually-hidden" type="file" accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg" tabIndex={-1} onChange={(event) => { selectAvatar(event.target.files?.[0]); event.target.value = ''; }} />
                </div>
                <label className="ea-form-field">
                  <span>{messages.slug} <em>*</em></span>
                  <input value={slug} maxLength={64} required disabled={busy !== null || created !== null} placeholder="frontend-expert" onChange={(event) => setSlug(event.target.value)} />
                  <small>{messages.slugHint}</small>
                </label>
                <label className="ea-form-field">
                  <span>{messages.expertName} <em>*</em></span>
                  <input ref={nameRef} value={name} maxLength={120} required disabled={busy !== null || created !== null} placeholder={messages.expertNamePlaceholder} onChange={(event) => setName(event.target.value)} />
                </label>
                <fieldset className="ea-experts-kind-fieldset" disabled={busy !== null || created !== null}>
                  <legend>{messages.expertKind}</legend>
                  <div className="ea-experts-kind-grid" role="group" aria-label={messages.expertKind}>
                    <button
                      className={`ea-experts-kind-card${kind === 'conversation' ? ' is-selected' : ''}`}
                      type="button"
                      data-kind="conversation"
                      aria-pressed={kind === 'conversation'}
                      disabled={busy !== null || created !== null}
                      onClick={() => setKind('conversation')}
                    >
                      <ExpertKindIcon kind="conversation" />
                      <span>
                        <strong>{messages.conversationExpert}</strong>
                        <small>{messages.conversationExpertHint}</small>
                      </span>
                    </button>
                    <button
                      className={`ea-experts-kind-card${kind === 'local-execution' ? ' is-selected' : ''}`}
                      type="button"
                      data-kind="local-execution"
                      aria-pressed={kind === 'local-execution'}
                      disabled={busy !== null || created !== null}
                      onClick={() => setKind('local-execution')}
                    >
                      <ExpertKindIcon kind="local-execution" />
                      <span>
                        <strong>{messages.localExpert}</strong>
                        <small>{messages.localExpertHint}</small>
                      </span>
                    </button>
                  </div>
                </fieldset>
                {isLocal ? (
                  <label className="ea-form-field">
                    <span>{messages.engineLabel}</span>
                    <select value={runtimeEngine} disabled={busy !== null || created !== null} onChange={(event) => setRuntimeEngine(event.target.value)}>
                      {ENTERPRISE_EXPERT_LOCAL_ENGINES.map((engine) => (
                        <option key={engine.id} value={engine.id}>{engine.label}</option>
                      ))}
                    </select>
                    <small>{messages.engineHint}</small>
                  </label>
                ) : null}
                <div className="ea-form-field">
                  <label className="ea-form-label" htmlFor={divisionSelectId}>{messages.expertDivision} <em>*</em></label>
                  <select
                    id={divisionSelectId}
                    value={divisionCode}
                    aria-describedby={divisionHintId}
                    aria-invalid={divisionState === 'failed' || divisionState === 'empty' ? true : undefined}
                    disabled={busy !== null || created !== null || divisionState !== 'ready'}
                    onChange={(event) => setDivisionCode(event.target.value)}
                  >
                    <option value="">{divisionState === 'loading' ? messages.expertDivisionLoading : messages.selectExpertDivision}</option>
                    {divisionOptions.map((division) => (
                      <option key={division.key} value={division.value}>{division.name}</option>
                    ))}
                  </select>
                  <small id={divisionHintId} className={divisionState === 'failed' ? 'ea-experts-division-error' : undefined} role={divisionState === 'failed' ? 'alert' : undefined}>
                    {divisionState === 'loading'
                      ? messages.expertDivisionLoading
                      : divisionState === 'failed'
                        ? messages.expertDivisionUnavailable
                        : divisionState === 'empty'
                          ? messages.expertDivisionEmpty
                          : messages.expertDivisionHint}
                  </small>
                  {divisionState === 'failed' ? (
                    <button className="ea-text-button ea-experts-division-retry" type="button" disabled={busy !== null} onClick={() => onRetryDivisions()}>{messages.retry}</button>
                  ) : null}
                </div>
                <label className="ea-form-field">
                  <span>{messages.descriptionLabel}</span>
                  <textarea value={description} maxLength={500} rows={3} disabled={busy !== null || created !== null} placeholder={messages.expertDescriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
                </label>
                <label className="ea-form-field">
                  <span>{messages.quickPrompts}</span>
                  <textarea value={quickPromptsText} rows={2} disabled={busy !== null || created !== null} onChange={(event) => setQuickPromptsText(event.target.value)} />
                  <small>{messages.quickPromptsHint}</small>
                </label>
                <label className="ea-form-field">
                  <span>{messages.allowedRoles}</span>
                  <input value={allowedRolesText} disabled={busy !== null || created !== null} onChange={(event) => setAllowedRolesText(event.target.value)} />
                </label>
              </>
            ) : (
              <div className="ea-experts-package-box">
                <input ref={packageFileRef} className="ea-experts-visually-hidden" type="file" accept=".zip,application/zip,application/x-zip-compressed" tabIndex={-1} aria-label={messages.packageSelectFile} onChange={(event) => { setPackageFile(event.target.files?.[0] ?? null); setPackageProgress(null); setFormError(null); event.target.value = ''; }} />
                <button className="ea-button" type="button" disabled={busy !== null} onClick={() => packageFileRef.current?.click()}>{messages.packageSelectFile}</button>
                {packageFile !== null ? <span>{packageFile.name} · {packageSizeLabel}</span> : null}
                {packageProgress !== null ? (
                  <span className="ea-experts-package-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(packageProgress * 100)}>
                    <i style={{ width: `${Math.round(packageProgress * 100)}%` }} />
                  </span>
                ) : null}
              </div>
            )}
          </div>
          <footer className="ea-drawer-footer">
            {step === 'package' ? (
              <>
                <span className="ea-experts-footer-spacer" />
                <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { if (created !== null) finish(created); }}>{messages.packageLater}</button>
                <button className="ea-button is-primary" type="submit" disabled={busy !== null || packageFile === null}>{busy === 'package' ? messages.processing : messages.packageUploadFinish}</button>
              </>
            ) : (
              <>
                <button className="ea-button" type="button" disabled={busy !== null} onClick={handleClose}>{messages.cancel}</button>
                <button className="ea-button is-primary" type="submit" disabled={busy !== null || (created === null && !basicsReady)}>
                  {busy === 'avatar' ? messages.avatarUploading : busy === 'create' ? messages.creating : created !== null ? messages.retry : messages.nextStep}
                </button>
              </>
            )}
          </footer>
        </form>
      </section>
    </div>
  );
}

/**
 * The drawer heading: the served expert name (localized) while available,
 * else the label it was opened with. The expert's emoji lives in the large
 * avatar beside the heading, never duplicated into the heading text.
 */
function expertDisplayName(expert: EnterpriseExpert | null, locale: ExpertsLocale, fallback: string): string {
  return expert === null ? fallback : expertLocalizedName(expert, locale);
}

function ExpertDetailDrawer({ target, service, divisions, teams, teamsLoading, teamsError, messages, locale, onClose, onRetryTeams }: {
  readonly target: ExpertDetailTarget;
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly teams: readonly EnterpriseExpertTeam[];
  readonly teamsLoading: boolean;
  readonly teamsError: boolean;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onClose: () => void;
  readonly onRetryTeams: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const slug = target.slug;
  const [detail, setDetail] = useState<EnterpriseExpertDetail | null>(null);
  const [detailIssue, setDetailIssue] = useState<ExpertsMessageIssue | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailRevision, setDetailRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setDetailLoading(true);
    setDetailIssue(null);
    setDetail(null);
    void service.retrieveExpert(slug, locale, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setDetail(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setDetailIssue({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setDetailLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [detailRevision, locale, service, slug]);

  const summary: EnterpriseExpert | null = detail ?? target.expert;
  const memberships = teams
    .map((team) => ({ team, member: team.members.find((member) => member.expertSlug === slug) }))
    .filter((entry): entry is { team: EnterpriseExpertTeam; member: EnterpriseExpertTeamMember } => entry.member !== undefined);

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
          <div className="ea-experts-detail-identity">
            <ExpertAvatar
              expert={summary ?? { slug: target.slug, agentId: '', name: target.label, emoji: '' }}
              large
            />
            <h2 id={titleId}>{expertDisplayName(summary, locale, target.label)}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          {summary === null ? null : (
            <dl className="ea-detail-list">
              <div><dt>{messages.descriptionLabel}</dt><dd>{expertLocalizedDescription(summary, locale) || messages.notProvided}</dd></div>
              <div><dt>{messages.division}</dt><dd>{expertDivisionLabel(summary.divisionCode, divisions, messages, locale)}</dd></div>
              <div><dt>{messages.tags}</dt><dd>{summary.tags.length > 0 ? summary.tags.join(', ') : messages.notProvided}</dd></div>
              <div>
                <dt>{messages.badge}</dt>
                <dd>{summary.badgeCode === null ? messages.notProvided : expertBadgeLabel(summary.badgeCode, messages)}</dd>
              </div>
              <div><dt>{messages.usageCount}</dt><dd>{new Intl.NumberFormat(locale).format(summary.usageCount)}</dd></div>
              <div><dt>{messages.sortOrder}</dt><dd>{new Intl.NumberFormat(locale).format(summary.sortOrder)}</dd></div>
              <div>
                <dt>{messages.publishedAt}</dt>
                <dd>
                  {summary.publishedAt === null
                    ? messages.notProvided
                    : <time dateTime={summary.publishedAt}>{formatDate(summary.publishedAt, locale)}</time>}
                </dd>
              </div>
              <div><dt>{messages.slug}</dt><dd>{summary.slug}</dd></div>
              <div><dt>{messages.agentId}</dt><dd>{summary.agentId}</dd></div>
            </dl>
          )}
          <h3>{messages.personaTitle}</h3>
          {detailIssue !== null ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.personaFailed}</strong>
              <p>{issueMessage(detailIssue, messages)}</p>
              <button
                className="ea-text-button"
                type="button"
                onClick={() => setDetailRevision((value) => value + 1)}
              >{messages.retry}</button>
            </div>
          ) : detailLoading ? (
            <p className="ea-panel-muted" role="status">{messages.personaLoading}</p>
          ) : detail === null ? (
            <p className="ea-panel-muted">{messages.personaEmpty}</p>
          ) : (
            <>
              {detail.persona.length > 0
                ? <pre className="ea-detail-note">{detail.persona}</pre>
                : <p className="ea-panel-muted">{messages.personaEmpty}</p>}
              <dl className="ea-detail-list">
                <div><dt>{messages.personaLocale}</dt><dd>{detail.personaLocale}</dd></div>
                <div>
                  <dt>{messages.personaLocales}</dt>
                  <dd>{detail.personaLocales.length > 0 ? detail.personaLocales.join(', ') : messages.notProvided}</dd>
                </div>
                <div><dt>{messages.contentSha256}</dt><dd>{detail.contentSha256}</dd></div>
              </dl>
            </>
          )}
          <h3>{messages.teamsTitle}</h3>
          {teamsLoading ? (
            <p className="ea-panel-muted">{messages.teamsLoading}</p>
          ) : teamsError ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.teamsFailed}</p>
              <button className="ea-text-button" type="button" onClick={onRetryTeams}>{messages.retry}</button>
            </div>
          ) : memberships.length === 0 ? (
            <p className="ea-panel-muted">{messages.teamsEmpty}</p>
          ) : (
            <ul className="ea-detail-list-inline">
              {memberships.map(({ team, member }) => (
                <li key={team.teamId}>
                  <strong>{team.name}</strong>
                  <small>{messages.teamDuty}: {member.duty || messages.notProvided}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </aside>
    </div>
  );
}

const TEAM_ID_PATTERN = /^team-[a-z][a-z0-9-]{0,63}$/u;
const COORDINATOR_TEMPLATES: readonly EnterpriseExpertCoordinatorTemplateId[] = [
  'general',
  'product',
  'technical',
  'content',
  'data',
  'research',
];

interface ExpertTeamFormValues {
  readonly teamId: string;
  readonly divisionCode: string;
  readonly name: string;
  readonly description: string;
  readonly goal: string;
  readonly constraints: string;
  readonly deliveryRequirements: string;
  readonly tags: string;
  readonly examples: string;
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId: EnterpriseExpertCoordinatorTemplateId;
  readonly coordinatorPrompt: string;
  readonly allowedRoleCodes: string;
  readonly members: readonly EnterpriseExpertTeamMemberCommand[];
}

function parseListInput(value: string): readonly string[] {
  return value.split(/[,;\n]/u).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

function ExpertTeamFormDialog({ team, locale, divisions, expertOptions, expertOptionsError, messages, busy, error, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam | null;
  readonly locale: ExpertsLocale;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertTeamUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = team !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<ExpertTeamFormValues>(() => ({
    teamId: team?.teamId ?? '',
    divisionCode: team?.divisionCode ?? '',
    name: team?.name ?? '',
    description: team?.description ?? '',
    goal: team?.goal ?? '',
    constraints: team?.constraints ?? '',
    deliveryRequirements: team?.deliveryRequirements ?? '',
    tags: team?.tags.join(', ') ?? '',
    examples: team?.examples.join(', ') ?? '',
    coordinatorMode: team?.coordinatorMode ?? 'template',
    coordinatorTemplateId: (COORDINATOR_TEMPLATES.includes(team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId)
      ? team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId
      : 'general'),
    coordinatorPrompt: team?.coordinatorPrompt ?? '',
    allowedRoleCodes: team?.allowedRoleCodes.join(', ') ?? '',
    members: team?.members.map((member) => ({
      expertSlug: member.expertSlug,
      duty: member.duty,
      instructions: member.instructions,
    })) ?? [{ expertSlug: '', duty: '', instructions: '' }],
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<ExpertTeamFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const updateMember = (index: number, patch: Partial<EnterpriseExpertTeamMemberCommand>): void => {
    setFormError(null);
    setValues((current) => ({
      ...current,
      members: current.members.map((member, entryIndex) => (entryIndex === index ? { ...member, ...patch } : member)),
    }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const teamId = values.teamId.trim();
      if (teamId.length === 0) { setFormError(messages.requiredTeamId); return; }
      if (!TEAM_ID_PATTERN.test(teamId)) { setFormError(messages.invalidTeamId); return; }
    }
    if (values.name.trim().length === 0) { setFormError(messages.requiredTeamName); return; }
    if (values.goal.trim().length === 0) { setFormError(messages.requiredGoal); return; }
    if (values.deliveryRequirements.trim().length === 0) { setFormError(messages.requiredDelivery); return; }
    if (values.coordinatorMode === 'custom' && values.coordinatorPrompt.trim().length === 0) { setFormError(messages.requiredCoordinatorPrompt); return; }
    if (values.members.length === 0 || values.members.some((member) => member.expertSlug.trim().length === 0)) { setFormError(messages.requiredMember); return; }
    const slugs = values.members.map((member) => member.expertSlug.trim());
    if (new Set(slugs).size !== slugs.length) { setFormError(messages.duplicateMember); return; }
    onSubmit({
      ...(editing ? {} : { teamId: values.teamId.trim() }),
      ...(values.divisionCode.length > 0 ? { divisionCode: values.divisionCode } : {}),
      name: values.name.trim(),
      description: values.description.trim(),
      goal: values.goal.trim(),
      deliveryRequirements: values.deliveryRequirements.trim(),
      tags: parseListInput(values.tags),
      examples: parseListInput(values.examples),
      coordinatorMode: values.coordinatorMode,
      ...(values.coordinatorMode === 'template'
        ? { coordinatorTemplateId: values.coordinatorTemplateId }
        : { coordinatorPrompt: values.coordinatorPrompt.trim() }),
      ...(values.constraints.trim().length > 0 ? { constraints: values.constraints.trim() } : {}),
      allowedRoleCodes: parseListInput(values.allowedRoleCodes),
      members: values.members.map((member) => ({
        expertSlug: member.expertSlug.trim(),
        duty: member.duty.trim(),
        instructions: member.instructions.trim(),
      })),
    });
  };
  const combinedError = formError ?? error;
  const templateLabel = (templateId: EnterpriseExpertCoordinatorTemplateId): string => {
    switch (templateId) {
      case 'product': return messages.templateProduct;
      case 'technical': return messages.templateTechnical;
      case 'content': return messages.templateContent;
      case 'data': return messages.templateData;
      case 'research': return messages.templateResearch;
      default: return messages.templateGeneral;
    }
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editTeam : messages.createTeam}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.teamFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.teamId}</span>
                <input value={values.teamId} disabled={busy} onChange={(event) => update({ teamId: event.target.value })} />
                <small>{messages.teamIdHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.teamName}</span>
              <input value={values.name} disabled={busy} onChange={(event) => update({ name: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionLabel}</span>
              <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.division}</span>
              <select value={values.divisionCode} disabled={busy} onChange={(event) => update({ divisionCode: event.target.value })}>
                <option value="">{messages.unknownDivision}</option>
                {divisions.map((division) => {
                  const bareCode = division.code.startsWith('expert-') ? division.code.slice('expert-'.length) : division.code;
                  return <option key={division.code} value={bareCode}>{divisionDisplayName(division, locale)}</option>;
                })}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.teamGoal}</span>
              <textarea value={values.goal} rows={2} disabled={busy} onChange={(event) => update({ goal: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.teamConstraints}</span>
              <textarea value={values.constraints} rows={2} disabled={busy} onChange={(event) => update({ constraints: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.teamDelivery}</span>
              <textarea value={values.deliveryRequirements} rows={2} disabled={busy} onChange={(event) => update({ deliveryRequirements: event.target.value })} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.tags}</span>
                <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.teamExamples}</span>
                <input value={values.examples} disabled={busy} onChange={(event) => update({ examples: event.target.value })} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.coordinatorMode}</span>
                <select value={values.coordinatorMode} disabled={busy} onChange={(event) => update({ coordinatorMode: event.target.value as 'template' | 'custom' })}>
                  <option value="template">{messages.coordinatorTemplateMode}</option>
                  <option value="custom">{messages.coordinatorCustomMode}</option>
                </select>
              </label>
              {values.coordinatorMode === 'template' ? (
                <label className="ea-form-field">
                  <span>{messages.coordinatorTemplate}</span>
                  <select value={values.coordinatorTemplateId} disabled={busy} onChange={(event) => update({ coordinatorTemplateId: event.target.value as EnterpriseExpertCoordinatorTemplateId })}>
                    {COORDINATOR_TEMPLATES.map((templateId) => (
                      <option key={templateId} value={templateId}>{templateLabel(templateId)}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {values.coordinatorMode === 'custom' ? (
              <label className="ea-form-field">
                <span>{messages.coordinatorPrompt}</span>
                <textarea value={values.coordinatorPrompt} rows={3} disabled={busy} onChange={(event) => update({ coordinatorPrompt: event.target.value })} />
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={values.allowedRoleCodes} disabled={busy} onChange={(event) => update({ allowedRoleCodes: event.target.value })} />
            </label>
            <h3>{messages.membersTitle}</h3>
            {expertOptions === null ? (
              <p className="ea-panel-muted">{expertOptionsError.length > 0 ? expertOptionsError : messages.expertOptionsLoading}</p>
            ) : null}
            {values.members.map((member, index) => (
              <div className="ea-experts-member-row" key={index}>
                <div className="ea-experts-member-grid">
                  <label className="ea-form-field">
                    <span>{messages.memberExpert}</span>
                    <select value={member.expertSlug} disabled={busy || expertOptions === null} onChange={(event) => updateMember(index, { expertSlug: event.target.value })}>
                      <option value="">{''}</option>
                      {(expertOptions ?? []).map((expert) => (
                        <option key={expert.slug} value={expert.slug}>{expertLocalizedName(expert, locale)} · {expert.slug}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ea-form-field">
                    <span>{messages.memberDuty}</span>
                    <input value={member.duty} disabled={busy} onChange={(event) => updateMember(index, { duty: event.target.value })} />
                  </label>
                </div>
                <label className="ea-form-field">
                  <span>{messages.memberInstructions}</span>
                  <textarea value={member.instructions} rows={2} disabled={busy} onChange={(event) => updateMember(index, { instructions: event.target.value })} />
                </label>
                {values.members.length > 1 ? (
                  <button className="ea-text-button ea-experts-member-remove" type="button" disabled={busy} onClick={() => update({ members: values.members.filter((_, entryIndex) => entryIndex !== index) })}>{messages.removeMember}</button>
                ) : null}
              </div>
            ))}
            <button className="ea-button" type="button" disabled={busy} onClick={() => update({ members: [...values.members, { expertSlug: '', duty: '', instructions: '' }] })}>+ {messages.addMember}</button>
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

function ExpertTeamRolesDialog({ team, messages, busy, error, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (allowedRoleCodes: readonly string[]) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [value, setValue] = useState(team.allowedRoleCodes.join(', '));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit(parseListInput(value));
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.editTeamRoles} · {team.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.rolesFormHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={value} disabled={busy} onChange={(event) => setValue(event.target.value)} />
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

function DeleteExpertTeamDialog({ team, messages, busy, error, onClose, onConfirm }: {
  readonly team: EnterpriseExpertTeam;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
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
        <h2 id={titleId}>{messages.deleteTeamTitle}</h2>
        <p><strong>{team.name}</strong> · {team.teamId}</p>
        <p>{messages.deleteTeamHint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.deleteTeam}</button>
        </div>
      </section>
    </div>
  );
}

/**
 * Client preview surface: renders the member-facing grouping from the live
 * catalog — featured shelves on top, then the selected category's experts.
 * Every name, description, and shelf shown here is served by the owning
 * Agents module; the panel is presentation only and writes nothing.
 */
function ClientPreviewPanel({ service, divisions, shelves, shelvesLoading, shelvesError, onRetryShelves, messages, locale, onOpenExpert }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly shelves: readonly EnterpriseExpertShelf[];
  readonly shelvesLoading: boolean;
  readonly shelvesError: string;
  readonly onRetryShelves: () => void;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onOpenExpert: (expert: EnterpriseExpert) => void;
}) {
  const [selectedCode, setSelectedCode] = useState('');
  const [items, setItems] = useState<readonly EnterpriseExpert[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (selectedCode.length === 0 && divisions.length > 0) {
      setSelectedCode(divisions[0]?.code ?? '');
    }
  }, [divisions, selectedCode]);

  useEffect(() => {
    if (selectedCode.length === 0) return;
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listExperts({ page: 1, pageSize: 12, divisionCode: selectedCode, signal: controller.signal }).then((next) => {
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
    <div className="ea-experts-panel-body">
      <p className="ea-experts-manage-intro">{messages.previewHint}</p>
      {shelvesLoading ? (
        <p className="ea-panel-muted" role="status">{messages.loading}</p>
      ) : shelvesError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.loadFailed} {shelvesError}</p>
          <button className="ea-text-button" type="button" onClick={onRetryShelves}>{messages.retry}</button>
        </div>
      ) : shelves.length > 0 ? (
        <>
          <h3 className="ea-experts-section-title">{messages.previewFeaturedTitle}</h3>
          <div className="ea-experts-shelf-cards">
            {shelves.map((shelf) => (
              <article className="ea-experts-shelf-card" key={shelf.shelfCode}>
                <strong>{shelf.title}</strong>
                {shelf.description.length > 0 ? <p>{shelf.description}</p> : null}
                <small>{formatMessage(messages.collectionMemberCount, { count: shelf.items.length })}</small>
              </article>
            ))}
          </div>
        </>
      ) : null}
      <div className="ea-experts-preview-chips" role="group" aria-label={messages.division}>
        {divisions.map((division) => (
          <button
            key={division.code}
            type="button"
            aria-pressed={selectedCode === division.code}
            className={`ea-experts-preview-chip${selectedCode === division.code ? ' is-active' : ''}`}
            onClick={() => setSelectedCode(division.code)}
          >
            {divisionDisplayName(division, locale)}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="ea-experts-state"><p role="status">{messages.loading}</p></div>
      ) : error !== null ? (
        <div className="ea-experts-state is-error" role="alert">
          <p>{messages.loadFailed} {issueMessage(error, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : items.length === 0 ? (
        <div className="ea-experts-state"><p>{messages.previewEmpty}</p></div>
      ) : (
        <div className="ea-experts-preview-grid">
          {items.map((expert) => (
            <article className="ea-experts-preview-card" key={expert.slug}>
              <span className="ea-experts-identity">
                <ExpertAvatar expert={expert} />
                <button className="ea-text-button" type="button" onClick={() => onOpenExpert(expert)}>
                  <strong>{expertLocalizedName(expert, locale)}</strong>
                </button>
              </span>
              <p>{expertLocalizedDescription(expert, locale) || messages.notProvided}</p>
              <small>{expert.tags.join(', ') || messages.notProvided}</small>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Featured-expert management surface: a client-effect preview of the live
 * shelves plus the shelf list. Creating a featured zone goes through the
 * bounded picker dialog; editing and deleting reuse the shelf dialogs.
 */
function FeaturedExpertsPanel({ shelves, loading, error, messages, onRetry, onAdd, onEdit, onDelete }: {
  readonly shelves: readonly EnterpriseExpertShelf[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: ExpertsMessages;
  readonly onRetry: () => void;
  readonly onAdd: () => void;
  readonly onEdit: (shelf: EnterpriseExpertShelf) => void;
  readonly onDelete: (shelf: EnterpriseExpertShelf) => void;
}) {
  return (
    <div className="ea-experts-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-experts-panel-title">
          <h3>{messages.featuredTab}</h3>
          <p>{messages.featuredHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button is-primary" type="button" onClick={onAdd}>+ {messages.addFeaturedExpert}</button>
      </div>
      {loading ? (
        <div className="ea-experts-state"><p role="status">{messages.loading}</p></div>
      ) : error.length > 0 ? (
        <div className="ea-experts-state is-error" role="alert">
          <p>{messages.loadFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : shelves.length === 0 ? (
        <div className="ea-experts-state"><p>{messages.emptyShelves}</p></div>
      ) : (
        <>
          <div className="ea-experts-shelf-cards">
            {shelves.map((shelf) => (
              <article className="ea-experts-shelf-card" key={shelf.shelfCode}>
                <strong>{shelf.title}</strong>
                {shelf.description.length > 0 ? <p>{shelf.description}</p> : null}
                <small>{formatMessage(messages.collectionMemberCount, { count: shelf.items.length })}</small>
              </article>
            ))}
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-experts-shelves-table">
              <thead>
                <tr>
                  <th>{messages.shelfTitle}</th>
                  <th>{messages.shelfKind}</th>
                  <th>{messages.shelfMembersTitle}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {shelves.map((shelf) => (
                  <tr key={shelf.shelfCode}>
                    <td><span className="ea-table-title"><strong>{shelf.title}</strong><small>{shelf.shelfCode}</small></span></td>
                    <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                    <td>{formatMessage(messages.collectionMemberCount, { count: shelf.items.length })}</td>
                    <td className="ea-action-cell">
                      <div className="ea-experts-row-actions">
                        <button type="button" onClick={() => onEdit(shelf)}>{messages.editFeaturedShelf}</button>
                        <button type="button" className="is-danger" onClick={() => onDelete(shelf)}>{messages.deleteShelf}</button>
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

/**
 * Bounded featured picker: candidates are the live catalog experts, the
 * selection is capped at the documented 20-card ceiling, and confirming
 * writes one collection shelf through `agents.featuredShelves.update`.
 */
function FeaturedExpertPickerDialog({ expertOptions, expertOptionsError, messages, locale, busy, error, onClose, onSubmit }: {
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertShelfUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [shelfCode, setShelfCode] = useState('');
  const [title, setTitle] = useState('');
  const [selectedAgentIds, setSelectedAgentIds] = useState<readonly string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const atCap = selectedAgentIds.length >= ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS;

  const toggle = (agentId: string, checked: boolean): void => {
    setFormError(null);
    setSelectedAgentIds((current) => {
      if (checked) {
        return current.includes(agentId) || current.length >= ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS
          ? current
          : [...current, agentId];
      }
      return current.filter((entry) => entry !== agentId);
    });
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
    if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (selectedAgentIds.length === 0) { setFormError(messages.requiredShelfMember); return; }
    const selected = new Set(selectedAgentIds);
    const members = (expertOptions ?? [])
      .filter((expert) => selected.has(expert.agentId))
      .map((expert, index) => ({
        itemKey: expert.agentId,
        sortOrder: index,
        installWithCollection: true,
      }));
    onSubmit({
      shelfCode: code,
      kind: 'collection',
      title: title.trim(),
      visibility: 'organization',
      members,
    });
  };

  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.featuredPickerTitle}</h2>
            <p>{formatMessage(messages.featuredSelectedCount, { count: selectedAgentIds.length })}</p>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <label className="ea-form-field">
              <span>{messages.shelfTitle}</span>
              <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
            </label>
            <label className="ea-form-field">
              <span>{messages.shelfCode}</span>
              <input value={shelfCode} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
              <small>{messages.shelfCodeHint}</small>
            </label>
            {expertOptions === null ? (
              <p className="ea-panel-muted">{expertOptionsError.length > 0 ? expertOptionsError : messages.expertOptionsLoading}</p>
            ) : expertOptions.length === 0 ? (
              <p className="ea-panel-muted">{messages.empty}</p>
            ) : (
              <div className="ea-experts-picker-list" role="group" aria-label={messages.shelfMembers}>
                {expertOptions.map((expert) => {
                  const checked = selectedAgentIds.includes(expert.agentId);
                  return (
                    <label className="ea-experts-picker-row" key={expert.agentId}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy || (!checked && atCap)}
                        onChange={(event) => toggle(expert.agentId, event.currentTarget.checked)}
                      />
                      <ExpertAvatar expert={expert} />
                      <span>
                        <strong>{expertLocalizedName(expert, locale)}</strong>
                        <small>{expert.slug}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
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

function divisionStatusLabel(status: EnterpriseExpertDivisionStatus, messages: ExpertsMessages): string {
  switch (status) {
    case 'draft': return messages.divisionStatusDraft;
    case 'active': return messages.divisionStatusActive;
    case 'disabled': return messages.divisionStatusDisabled;
    case 'archived': return messages.divisionStatusArchived;
  }
}

const DIVISION_STATUSES: readonly EnterpriseExpertDivisionStatus[] = ['draft', 'active', 'disabled', 'archived'];
const BARE_DIVISION_CODE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;

/**
 * Full division administration over the merged catalog/tenant category
 * view: search/status filtering, create/edit, per-row enable/disable,
 * sibling move, delete (platform divisions delete as a tenant-scoped
 * archived override), and jump-to-category-filtered expert list.
 */
function CategoriesPanel({ service, messages, locale, onChanged, onViewExperts }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onChanged: () => void;
  readonly onViewExperts: (code: string) => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [rows, setRows] = useState<readonly EnterpriseExpertDivisionCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialog, setDialog] = useState<{ readonly kind: 'create' } | { readonly kind: 'edit'; readonly category: EnterpriseExpertDivisionCategory } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseExpertDivisionCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [notice, setNotice] = useState('');
  const reload = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listDivisionCategories(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setRows(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [revision, service]);

  const errorText = issueMessage(error, messages);
  const runMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    setNotice('');
    try {
      await action();
      setDialog(null);
      setPendingDelete(null);
      setNotice(success);
      reload();
      onChanged();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setBusy(false);
    }
  };

  const updateFromRow = (
    row: EnterpriseExpertDivisionCategory,
    overrides: Partial<Parameters<EnterpriseAdminExpertsService['updateDivisionCategory']>[1]> = {},
  ): Parameters<EnterpriseAdminExpertsService['updateDivisionCategory']>[1] => ({
    name: row.name,
    description: row.description,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    ...(row.iconRef !== null ? { iconRef: row.iconRef } : {}),
    tags: row.tags,
    attributes: row.attributes,
    status: row.status,
    expectedVersion: row.version,
    ...overrides,
  });

  const submitForm = (values: DivisionCategoryFormValues): void => {
    if (dialog === null) return;
    const sortOrder = values.sortOrder.trim().length > 0 ? Number(values.sortOrder.trim()) : 0;
    if (dialog.kind === 'create') {
      const code = values.code.trim().replace(/^expert-/u, '');
      void runMutation(
        () => service.createDivisionCategory({ code, name: values.name.trim(), sortOrder, status: values.status }).then(() => undefined),
        messages.createdCategorySuccess,
      );
      return;
    }
    const target = dialog.category;
    void runMutation(
      () => service.updateDivisionCategory(target.code, updateFromRow(target, {
        name: values.name.trim(),
        sortOrder,
        status: values.status,
      })).then(() => undefined),
      messages.updatedCategorySuccess,
    );
  };

  const toggleStatus = (row: EnterpriseExpertDivisionCategory): void => {
    void runMutation(
      () => service.updateDivisionCategory(row.code, updateFromRow(row, {
        status: row.status === 'active' ? 'disabled' : 'active',
      })).then(() => undefined),
      messages.updatedCategorySuccess,
    );
  };

  const needle = keyword.trim().toLowerCase();
  const visible = rows.filter((row) => {
    if (statusFilter.length > 0 && row.status !== statusFilter) return false;
    if (needle.length === 0) return true;
    return [row.name, row.nameEn, row.code, row.categoryCode].join(' ').toLowerCase().includes(needle);
  });
  const displayName = (row: EnterpriseExpertDivisionCategory): string => (
    locale === 'en-US' && row.nameEn.trim().length > 0 ? row.nameEn : row.name
  );

  return (
    <div className="ea-experts-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-experts-panel-title">
          <h3>{messages.categoriesTab}</h3>
          <p>{messages.categoriesHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={() => { setFormError(null); setDialog({ kind: 'create' }); }}>+ {messages.createCategory}</button>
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
          <span>{messages.categoryStatus}</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{messages.allCategoryStatuses}</option>
            {DIVISION_STATUSES.map((status) => (
              <option key={status} value={status}>{divisionStatusLabel(status, messages)}</option>
            ))}
          </select>
        </label>
      </div>
      {notice.length > 0 ? (
        <div className="ea-message is-success" role="status">
          {notice}
          <button className="ea-text-button" type="button" onClick={() => setNotice('')}>{messages.close}</button>
        </div>
      ) : null}
      {loading ? (
        <div className="ea-experts-state"><p role="status">{messages.loading}</p></div>
      ) : error !== null ? (
        <div className="ea-experts-state is-error" role="alert">
          <p>{messages.loadFailed} {errorText}</p>
          <button className="ea-text-button" type="button" onClick={reload}>{messages.retry}</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="ea-experts-state"><p>{messages.categoriesEmpty}</p></div>
      ) : visible.length === 0 ? (
        <div className="ea-experts-state"><p>{messages.noResults}</p></div>
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table ea-experts-categories-table">
            <thead>
              <tr>
                <th>{messages.division}</th>
                <th>{messages.categoryEnglishName}</th>
                <th>{messages.categoryExperts}</th>
                <th>{messages.categorySortOrder}</th>
                <th>{messages.categoryStatus}</th>
                <th>{messages.categorySource}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const absoluteIndex = rows.findIndex((entry) => entry.code === row.code);
                return (
                  <tr key={row.code}>
                    <td>
                      <span className="ea-table-title">
                        <strong>{displayName(row)}</strong>
                        <small title={row.categoryCode}>{row.categoryCode}</small>
                      </span>
                    </td>
                    <td>{row.nameEn.trim().length > 0 ? row.nameEn : messages.notProvided}</td>
                    <td>{row.expertCount === null ? messages.notProvided : formatNumber(row.expertCount)}</td>
                    <td>{formatNumber(row.sortOrder)}</td>
                    <td><span className={`ea-status-badge is-${row.status === 'active' ? 'active' : 'inactive'}`}><i />{divisionStatusLabel(row.status, messages)}</span></td>
                    <td>{row.source === 'platform' ? messages.categorySourcePlatform : messages.categorySourceTenant}</td>
                    <td className="ea-action-cell">
                      <div className="ea-experts-row-actions">
                        <button type="button" disabled={busy} onClick={() => onViewExperts(row.code)}>{messages.viewExpertsInCategory}</button>
                        <button type="button" disabled={busy} onClick={() => { setFormError(null); setDialog({ kind: 'edit', category: row }); }}>{messages.editCategory}</button>
                        <button type="button" disabled={busy} onClick={() => toggleStatus(row)}>{row.status === 'active' ? messages.disableCategory : messages.enableCategory}</button>
                        <button
                          type="button"
                          disabled={busy || absoluteIndex <= 0}
                          onClick={() => { void runMutation(() => service.moveDivisionCategory(row.code, 'up'), messages.movedCategorySuccess); }}
                        >{messages.moveCategoryUp}</button>
                        <button
                          type="button"
                          disabled={busy || absoluteIndex < 0 || absoluteIndex >= rows.length - 1}
                          onClick={() => { void runMutation(() => service.moveDivisionCategory(row.code, 'down'), messages.movedCategorySuccess); }}
                        >{messages.moveCategoryDown}</button>
                        <button type="button" className="is-danger" disabled={busy} onClick={() => { setFormError(null); setPendingDelete(row); }}>{messages.deleteCategory}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {dialog !== null ? (
        <DivisionCategoryFormDialog
          category={dialog.kind === 'edit' ? dialog.category : null}
          busy={busy}
          error={issueMessage(formError, messages)}
          messages={messages}
          onClose={() => { if (!busy) setDialog(null); }}
          onSubmit={submitForm}
        />
      ) : null}
      {pendingDelete !== null ? (
        <DeleteDivisionCategoryDialog
          category={pendingDelete}
          busy={busy}
          error={issueMessage(formError, messages)}
          messages={messages}
          onClose={() => { if (!busy) setPendingDelete(null); }}
          onConfirm={() => { void runMutation(() => service.deleteDivisionCategory(pendingDelete.code), messages.deletedCategorySuccess); }}
        />
      ) : null}
    </div>
  );
}

interface DivisionCategoryFormValues {
  readonly code: string;
  readonly name: string;
  readonly sortOrder: string;
  readonly status: EnterpriseExpertDivisionStatus;
}

function DivisionCategoryFormDialog({ category, busy, error, messages, onClose, onSubmit }: {
  readonly category: EnterpriseExpertDivisionCategory | null;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: ExpertsMessages;
  readonly onClose: () => void;
  readonly onSubmit: (values: DivisionCategoryFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const editing = category !== null;
  const [values, setValues] = useState<DivisionCategoryFormValues>(() => ({
    code: category?.code ?? '',
    name: category?.name ?? '',
    sortOrder: String(category?.sortOrder ?? 0),
    status: category?.status ?? 'active',
  }));
  const [localError, setLocalError] = useState('');
  const update = (patch: Partial<DivisionCategoryFormValues>): void => {
    setLocalError('');
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const code = values.code.trim().replace(/^expert-/u, '');
      if (code.length === 0) { setLocalError(messages.requiredCategoryCode); return; }
      if (!BARE_DIVISION_CODE_PATTERN.test(code)) { setLocalError(messages.invalidCategoryCode); return; }
    }
    if (values.name.trim().length === 0) { setLocalError(messages.divisionRequired); return; }
    const sortOrder = values.sortOrder.trim();
    if (sortOrder.length > 0 && !/^[0-9]+$/u.test(sortOrder)) { setLocalError(messages.invalidCategorySortOrder); return; }
    onSubmit(values);
  };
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
              <label className="ea-form-field">
                <span>{messages.categoryCode}</span>
                <input value={values.code} maxLength={128} required disabled={busy} onChange={(event) => update({ code: event.target.value })} />
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.division}</span>
              <input value={values.name} maxLength={255} required disabled={busy} onChange={(event) => update({ name: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.categorySortOrder}</span>
              <input type="number" min={0} step={1} inputMode="numeric" value={values.sortOrder} disabled={busy} onChange={(event) => update({ sortOrder: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.categoryStatus}</span>
              <select value={values.status} disabled={busy} onChange={(event) => update({ status: event.target.value as EnterpriseExpertDivisionStatus })}>
                {DIVISION_STATUSES.map((status) => (
                  <option key={status} value={status}>{divisionStatusLabel(status, messages)}</option>
                ))}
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

function DeleteDivisionCategoryDialog({ category, busy, error, messages, onClose, onConfirm }: {
  readonly category: EnterpriseExpertDivisionCategory;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: ExpertsMessages;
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
        <p>{messages.deleteCategoryHint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.deleteCategory}</button>
        </div>
      </section>
    </div>
  );
}

/**
 * Honest unavailable surface for expert distribution policies: the owning
 * Agents backend publishes no allowlist/blocklist policy or permission
 * query operation, so no policy data is presented or fabricated here.
 */
function DistributionPoliciesPanel({ messages }: { readonly messages: ExpertsMessages }) {
  return (
    <div className="ea-experts-state">
      <h3>{messages.policiesUnavailableTitle}</h3>
      <p>{messages.policiesUnavailableHint}</p>
      <p>{messages.policiesAlternativeHint}</p>
    </div>
  );
}

/**
 * Expert call statistics over turn-usage records: the application-grouped
 * summary joined back to catalog experts, with a per-expert department
 * drawer and the backend's bounded audited CSV export. Summon counts are
 * not collected by the backend and are never approximated here.
 */
function UsageStatsPanel({ service, divisions, expertOptions, expertOptionsError, onLoadExpertOptions, messages, locale }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly onLoadExpertOptions: () => Promise<void>;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [days, setDays] = useState<7 | 30>(30);
  const [expertSlugFilter, setExpertSlugFilter] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('');
  const [summary, setSummary] = useState<EnterpriseExpertUsageSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [detailExpert, setDetailExpert] = useState<EnterpriseExpert | null>(null);
  const window = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [days]);

  useEffect(() => {
    void onLoadExpertOptions();
  }, [onLoadExpertOptions]);

  useEffect(() => {
    if (expertOptions === null) return;
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.retrieveExpertUsage(
      window,
      expertOptions.map((expert) => expert.agentId),
      controller.signal,
    ).then((next) => {
      if (current && !controller.signal.aborted) setSummary(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [expertOptions, service, window, revision]);

  const expertByAgentId = useMemo(
    () => new Map((expertOptions ?? []).map((expert) => [expert.agentId, expert])),
    [expertOptions],
  );
  const bareDivision = (code: string): string => (code.startsWith('expert-') ? code.slice('expert-'.length) : code);
  const rows = (summary?.rows ?? [])
    .map((row) => ({ row, expert: expertByAgentId.get(row.agentId) }))
    .filter((entry): entry is { row: EnterpriseExpertUsageRow; expert: EnterpriseExpert } => entry.expert !== undefined)
    .filter((entry) => expertSlugFilter.length === 0 || entry.expert.slug === expertSlugFilter)
    .filter((entry) => divisionFilter.length === 0 || bareDivision(entry.expert.divisionCode) === bareDivision(divisionFilter))
    .sort((left, right) => right.row.turns - left.row.turns);
  const totalTurns = rows.reduce((sum, entry) => sum + entry.row.turns, 0);
  const totalSessions = rows.reduce((sum, entry) => sum + entry.row.sessions, 0);

  return (
    <div className="ea-experts-panel-body">
      <p className="ea-experts-manage-intro">{messages.usageStatsHint}</p>
      <div className="ea-table-toolbar">
        <div className="ea-experts-window-switch" role="group" aria-label={messages.usageTurns}>
          <button type="button" aria-pressed={days === 7} className={`ea-button${days === 7 ? ' is-primary' : ''}`} onClick={() => setDays(7)}>{messages.last7Days}</button>
          <button type="button" aria-pressed={days === 30} className={`ea-button${days === 30 ? ' is-primary' : ''}`} onClick={() => setDays(30)}>{messages.last30Days}</button>
        </div>
        <label className="ea-select-field">
          <span>{messages.expert}</span>
          <select value={expertSlugFilter} onChange={(event) => setExpertSlugFilter(event.target.value)}>
            <option value="">{messages.allExpertsFilter}</option>
            {(expertOptions ?? []).map((expert) => (
              <option key={expert.slug} value={expert.slug}>{expertLocalizedName(expert, locale)}</option>
            ))}
          </select>
        </label>
        <label className="ea-select-field">
          <span>{messages.division}</span>
          <select value={divisionFilter} onChange={(event) => setDivisionFilter(event.target.value)}>
            <option value="">{messages.allDivisions}</option>
            {divisions.map((division) => (
              <option key={division.code} value={division.code}>{divisionDisplayName(division, locale)}</option>
            ))}
          </select>
        </label>
      </div>
      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.usageStatsTab}>
        <article className="ea-metric-card"><span>{messages.usageTurns}</span><strong>{formatNumber(totalTurns)}</strong></article>
        <article className="ea-metric-card"><span>{messages.usageExpertsInvolved}</span><strong>{formatNumber(rows.length)}</strong></article>
        <article className="ea-metric-card"><span>{messages.usageSessions}</span><strong>{formatNumber(totalSessions)}</strong></article>
      </section>
      {expertOptions === null && expertOptionsError.length > 0 ? (
        <div className="ea-experts-state is-error" role="alert"><p>{expertOptionsError}</p></div>
      ) : expertOptions === null || loading ? (
        <div className="ea-experts-state"><p role="status">{messages.loading}</p></div>
      ) : error !== null ? (
        <div className="ea-experts-state is-error" role="alert">
          <p>{messages.statsFailed} {issueMessage(error, messages)}</p>
          <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="ea-experts-state"><p>{messages.statsEmpty}</p></div>
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table ea-experts-usage-table">
            <thead>
              <tr>
                <th>{messages.expert}</th>
                <th>{messages.division}</th>
                <th>{messages.usageTurns}</th>
                <th>{messages.usageSessions}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ row, expert }) => (
                <tr key={expert.slug}>
                  <td>
                    <span className="ea-experts-identity">
                      <ExpertAvatar expert={expert} />
                      <span className="ea-experts-name"><strong>{expertLocalizedName(expert, locale)}</strong><small>{expert.slug}</small></span>
                    </span>
                  </td>
                  <td>{expertDivisionLabel(expert.divisionCode, divisions, messages, locale)}</td>
                  <td>{formatNumber(row.turns)}</td>
                  <td>{formatNumber(row.sessions)}</td>
                  <td className="ea-action-cell">
                    <button type="button" onClick={() => setDetailExpert(expert)}>{messages.viewUsageDetail}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detailExpert !== null ? (
        <ExpertUsageDetailDrawer
          expert={detailExpert}
          window={window}
          service={service}
          messages={messages}
          locale={locale}
          onClose={() => setDetailExpert(null)}
        />
      ) : null}
    </div>
  );
}

/** Per-expert usage drawer: department distribution plus the bounded CSV export. */
function ExpertUsageDetailDrawer({ expert, window, service, messages, locale, onClose }: {
  readonly expert: EnterpriseExpert;
  readonly window: EnterpriseExpertUsageWindow;
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const agentId = expert.agentId;
  const [rows, setRows] = useState<readonly EnterpriseExpertDepartmentUsageRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [truncated, setTruncated] = useState(false);
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    setRows(null);
    void service.retrieveExpertDepartmentUsage(agentId, window, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setRows(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, revision, service, window]);

  const exportCsv = async (): Promise<void> => {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    setTruncated(false);
    try {
      const result = await service.exportExpertUsage(agentId, window);
      const url = URL.createObjectURL(new Blob([result.csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `expert-usage-${expert.slug}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      setTruncated(result.truncated);
    } catch (reason) {
      setExportError(issueMessage({ reason }, messages));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div className="ea-experts-detail-identity">
            <ExpertAvatar expert={expert} large />
            <h2 id={titleId}>{expertLocalizedName(expert, locale)} · {messages.usageDetailTitle}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <h3>{messages.departmentDistribution}</h3>
          {loading ? (
            <p className="ea-panel-muted" role="status">{messages.loading}</p>
          ) : error !== null ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.statsFailed} {issueMessage(error, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : rows === null || rows.length === 0 ? (
            <p className="ea-panel-muted">{messages.statsEmpty}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-experts-department-table">
                <thead>
                  <tr>
                    <th>{messages.departmentDistribution}</th>
                    <th>{messages.usageTurns}</th>
                    <th>{messages.usageSessions}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.departmentKey}>
                      <td className="ea-cell-wrap">{row.departmentKey === 'unattributed' ? messages.departmentUnattributed : row.departmentKey}</td>
                      <td>{formatNumber(row.turns)}</td>
                      <td>{formatNumber(row.sessions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {exportError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{exportError}</p></div> : null}
          {truncated ? <div className="ea-message" role="status"><p>{messages.exportTruncated}</p></div> : null}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={exporting} onClick={() => { void exportCsv(); }}>{messages.exportUsageDetail}</button>
          <button className="ea-button is-primary" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </aside>
    </div>
  );
}

interface ExpertShelfMemberFormValue {
  readonly itemKey: string;
  readonly installWithCollection: boolean;
}

function ExpertFeaturedShelfFormDialog({ shelf, locale, expertOptions, expertOptionsError, messages, busy, error, onClose, onSubmit }: {
  readonly shelf: EnterpriseExpertShelf | null;
  readonly locale: ExpertsLocale;
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertShelfUpsertCommand) => void;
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
  const [visibility, setVisibility] = useState(shelf?.visibility ?? 'organization');
  const [allowedRoleCodes, setAllowedRoleCodes] = useState(shelf?.allowedRoleCodes.join(', ') ?? '');
  const [members, setMembers] = useState<readonly ExpertShelfMemberFormValue[]>(
    shelf !== null && shelf.items.length > 0
      ? shelf.items.map((item) => ({ itemKey: item.itemKey, installWithCollection: item.installWithCollection }))
      : [{ itemKey: '', installWithCollection: true }],
  );
  const [formError, setFormError] = useState<string | null>(null);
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
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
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
                <span>{messages.visibilityField}</span>
                <select value={visibility} disabled={busy} onChange={(event) => setVisibility(event.target.value)}>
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
            <h3>{messages.shelfMembersTitle}</h3>
            {expertOptions === null ? (
              <p className="ea-panel-muted">{expertOptionsError.length > 0 ? expertOptionsError : messages.expertOptionsLoading}</p>
            ) : null}
            {members.map((member, index) => (
              <div className="ea-experts-member-row" key={index}>
                <label className="ea-form-field">
                  <span>{messages.shelfMemberKey}</span>
                  <select
                    value={member.itemKey}
                    disabled={busy || expertOptions === null}
                    onChange={(event) => {
                      setFormError(null);
                      setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, itemKey: event.target.value } : entry)));
                    }}
                  >
                    <option value="">{''}</option>
                    {(expertOptions ?? []).map((expert) => (
                      <option key={expert.slug} value={expert.agentId}>{expertLocalizedName(expert, locale)} · {expert.slug}</option>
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
                  <button className="ea-text-button ea-experts-member-remove" type="button" disabled={busy} onClick={() => setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index))}>{messages.removeShelfMember}</button>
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

function DeleteExpertShelfDialog({ shelf, messages, busy, error, onClose, onConfirm }: {
  readonly shelf: EnterpriseExpertShelf;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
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
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.deleteShelf}</button>
        </div>
      </section>
    </div>
  );
}
