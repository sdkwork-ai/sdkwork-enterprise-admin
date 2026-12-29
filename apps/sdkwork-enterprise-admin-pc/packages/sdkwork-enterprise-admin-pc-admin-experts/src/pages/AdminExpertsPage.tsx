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
} from 'react';
import {
  generateEntityCode,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type DriveUploadPort,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  showErrorToast,
  showSuccessToast,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  createIndustryCategoryTemplateLabels,
  createIndustryDataTemplateLabels,
  createRoleVisibilityLabels,
  DropdownMenu,
  IndustryCategoryTemplateDialog,
  IndustryDataTemplateDialog,
  RoleVisibilityField,
  TagsInput,
  type RoleVisibilityLabels,
} from '@sdkwork/enterprise-admin-pc-ui';
import { SEEDED_EXPERT_DIVISION_LABELS } from '../labels/seededDivisionLabels.ts';
import {
  ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID,
  ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS,
  ENTERPRISE_EXPERT_LOCAL_ENGINES,
  EnterpriseAdminExpertsServiceError,
  EnterpriseAdminExpertsValidationError,
  isEnterpriseExpertArchiveFile,
  type EnterpriseAdminExpertsListQuery,
  type EnterpriseAdminExpertsPage,
  type EnterpriseAdminExpertsService,
  type EnterpriseCreatedExpert,
  type EnterpriseExpert,
  type EnterpriseExpertCollection,
  type EnterpriseExpertCoordinatorTemplateId,
  type EnterpriseExpertCreateCommand,
  type EnterpriseExpertDetail,
  type EnterpriseExpertDivision,
  type EnterpriseExpertDivisionCategory,
  type EnterpriseExpertDivisionStatus,
  type EnterpriseExpertKind,
  type EnterpriseExpertShelf,
  type EnterpriseExpertShelfMemberCommand,
  type EnterpriseExpertShelfUpsertCommand,
  type EnterpriseExpertSummary,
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
import { formatMessage } from '../formatMessage.ts';
import { useDialogFocus } from '../components/useDialogFocus.ts';
import {
  ExpertsPublicMarketDialog,
  type ExpertsPublicMarketKind,
} from '../components/ExpertsPublicMarketDialog.tsx';
import {
  AgentSelectionDialog,
  type AgentSelectionDialogLabels,
  type AgentSelectionItem,
} from '@sdkwork/agents-pc-agent-selector';
import './experts.css';

export { formatMessage } from '../formatMessage.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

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
  /** IAM role directory for the visibility pickers; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  /**
   * Opens the dedicated expert settings page. Creation of a conversation
   * expert enters that page after the basic record persists; a host without
   * the route may omit it and keeps the inline completion feedback.
   */
  readonly onOpenExpertEditor?: (agentId: string) => void;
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

export function expertsFailure(reason: unknown, messages: ExpertsMessages): string {
  if (reason instanceof EnterpriseAdminExpertsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminExpertsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.publicImportRequiresOrganization,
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
function hasHanText(value: string): boolean {
  return /[\u3400-\u9FFF]/u.test(value);
}

/**
 * Localized display name of one division row; an empty English name falls
 * back to the default-locale name.
 *
 * Repair fallback for stale catalog seeds: a deployment seeded before the
 * per-locale translation rows existed carries the English label in the
 * default-locale `name` field as well, so a zh-CN console would render the
 * English taxonomy. When (and only when) the served default-locale name is
 * exactly the seeded English label of that division, the seeded zh-CN label
 * is shown instead. A served name with Han text, a tenant-renamed division,
 * and every tenant-custom division keep rendering the served value, so the
 * fallback yields automatically once the backend serves localized names.
 */
export function divisionDisplayName(
  division: Pick<EnterpriseExpertDivision, 'code' | 'name' | 'nameEn'>,
  locale: ExpertsLocale,
): string {
  if (locale === 'en-US') {
    return division.nameEn.trim().length > 0 ? division.nameEn : division.name;
  }
  if (hasHanText(division.name)) return division.name;
  const seeded = SEEDED_EXPERT_DIVISION_LABELS[bareExpertDivisionCode(division.code)];
  return seeded !== undefined && division.name.trim() === seeded.en ? seeded.zh : division.name;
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
 * Formats one usage statistic in the client market's own unit, mirroring
 * the birdcoder2 markets catalog formatter: a ten-thousand unit word in
 * Chinese and `28.02M`/`3.5K` in English. The count itself is the served
 * `usageCount`, never derived locally.
 */
export function formatExpertUsage(value: number, locale: ExpertsLocale, messages: ExpertsMessages): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (locale === 'en-US') {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}${messages.previewUnitMillion}`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}${messages.previewUnitThousand}`;
    return String(Math.round(value));
  }
  if (value >= 10_000) {
    const tenThousand = (value / 10_000).toFixed(2);
    return messages.previewUnitTenThousand === ''
      ? tenThousand
      : `${tenThousand} ${messages.previewUnitTenThousand}`;
  }
  return String(Math.round(value));
}

/** Normalizes one division code to the bare catalog vocabulary (`design`). */
function bareExpertDivisionCode(code: string): string {
  return code.startsWith('expert-') ? code.slice('expert-'.length) : code;
}

/**
 * Catalog tags that name what a record is rather than what it covers. The
 * Agents catalog seeds every expert with kind tags (`expert`, `conversation`,
 * its division code) stored untranslated; rendered verbatim they would put
 * the catalog's English vocabulary on a Chinese card. Mirrors the markets
 * catalog chip rule.
 */
const EXPERT_PREVIEW_KIND_TAGS: ReadonlySet<string> = new Set(['expert', 'conversation', 'agent', 'official', 'commercial']);
const EXPERT_PREVIEW_MAX_TAG_CHIPS = 3;

/**
 * Visible tag chips of one preview card, mirroring the markets catalog: kind
 * tags and the row's own division code drop out, a tag naming another
 * division resolves to that division's localized name, and when nothing
 * survives the card shows its own division label instead of an empty rail.
 */
export function expertPreviewChips(
  tags: readonly string[],
  divisionCode: string,
  divisionName: (code: string) => string,
  divisionLabel: string,
): readonly string[] {
  const own = bareExpertDivisionCode(divisionCode);
  const chips: string[] = [];
  for (const tag of tags) {
    const text = tag.trim();
    if (text.length === 0) continue;
    const code = bareExpertDivisionCode(text.toLowerCase());
    if (EXPERT_PREVIEW_KIND_TAGS.has(code) || code === own) continue;
    const label = divisionName(code) || text;
    if (chips.includes(label)) continue;
    chips.push(label);
    if (chips.length === EXPERT_PREVIEW_MAX_TAG_CHIPS) break;
  }
  return chips.length === 0 && divisionLabel.length > 0 ? [divisionLabel] : chips;
}

/**
 * A stable decorative tone (`0`-`5`) for one division on a preview card,
 * hashed from the bare division code so every expert of a division shares
 * one tint while divisions stay distinct, without storing colours in the
 * catalog. Mirrors the markets catalog avatar tone.
 */
export function expertDivisionTone(divisionCode: string): number {
  let hash = 0;
  for (const char of bareExpertDivisionCode(divisionCode)) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 6;
  }
  return hash;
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
 * text it replaces; the detail drawer renders the `large` variant and the
 * client preview renders the market `card` variant (36px, tinted by the
 * expert's division tone).
 */
export function ExpertAvatar({ expert, large = false, card = false }: {
  readonly expert: Pick<EnterpriseExpert, 'slug' | 'agentId' | 'name' | 'emoji' | 'divisionCode'>;
  readonly large?: boolean;
  readonly card?: boolean;
}) {
  const { glyph, isEmoji } = expertAvatarGlyph(expert.name, expert.emoji);
  const style = { '--ea-expert-avatar-hue': String(expertAvatarHue(`${expert.slug}:${expert.agentId}`)) } as CSSProperties;
  return (
    <span
      className={`ea-experts-avatar${large ? ' is-large' : ''}${card ? ' is-card' : ''}`}
      data-expert-slug={expert.slug}
      {...(card ? { 'data-tone': String(expertDivisionTone(expert.divisionCode)) } : {})}
      style={style}
      aria-hidden="true"
    >
      <span className={`ea-experts-avatar-glyph${isEmoji ? ' is-emoji' : ' is-initials'}`}>{glyph}</span>
    </span>
  );
}

/**
 * Resolves one team avatar locator to a renderable image source: an
 * `https://` locator renders directly, a Drive reference resolves through
 * the injected upload port (the same resolution the Agents page applies to
 * agent thumbnails), and no locator renders nothing. Resolution failure
 * keeps the fallback instead of a broken image.
 */
function useTeamAvatarSrc(
  team: Pick<EnterpriseExpertTeam, 'avatarUri'>,
  uploadPort?: DriveUploadPort,
): string {
  const uri = team.avatarUri ?? '';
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
  return /^https?:\/\//u.test(uri) ? uri : resolved;
}

/**
 * One expert team's avatar: the image the owning module serves for the team
 * when one was uploaded, otherwise the deterministic fallback — the teams
 * glyph on a preview card (the markets look), the team name initial in a
 * stable team-id tint in the management table. No placeholder image is
 * ever invented for a team that carries no avatar.
 */
export function ExpertTeamAvatar({ team, uploadPort, variant = 'table' }: {
  readonly team: Pick<EnterpriseExpertTeam, 'teamId' | 'name' | 'avatarUri'>;
  readonly uploadPort?: DriveUploadPort;
  readonly variant?: 'table' | 'card';
}) {
  const src = useTeamAvatarSrc(team, uploadPort);
  const style = { '--ea-expert-avatar-hue': String(expertAvatarHue(team.teamId)) } as CSSProperties;
  return (
    <span
      className={`ea-experts-team-avatar is-${variant}`}
      data-team-avatar={team.teamId}
      style={style}
      aria-hidden="true"
    >
      {src.length > 0 ? (
        <img src={src} alt="" />
      ) : variant === 'card' ? (
        <PreviewTeamsIcon size={20} />
      ) : (
        <span className="ea-experts-avatar-glyph is-initials">
          {Array.from(team.name.trim())[0]?.toUpperCase() ?? '?'}
        </span>
      )}
    </span>
  );
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

export function AdminExpertsPage({ service, locale, uploadPort, roleOptionsPort, onOpenExpertEditor }: AdminExpertsPageProps) {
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
  const [summary, setSummary] = useState<EnterpriseExpertSummary | null>(null);
  const [summaryError, setSummaryError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [divisions, setDivisions] = useState<readonly EnterpriseExpertDivision[]>([]);
  const [teams, setTeams] = useState<readonly EnterpriseExpertTeam[]>([]);
  const [activeTab, setActiveTab] = useState<ExpertsTab>('experts');
  const [activeTopTab, setActiveTopTab] = useState<ExpertsTopTab>('experts');
  const [previewVisited, setPreviewVisited] = useState(false);
  const [categoriesVisited, setCategoriesVisited] = useState(false);
  const [statsVisited, setStatsVisited] = useState(false);
  const selectTopTab = (tab: ExpertsTopTab): void => {
    if (tab === 'preview') setPreviewVisited(true);
    if (tab === 'categories') setCategoriesVisited(true);
    if (tab === 'stats') setStatsVisited(true);
    setActiveTopTab(tab);
  };
  const [createExpertOpen, setCreateExpertOpen] = useState(false);
  const [publicMarketKind, setPublicMarketKind] = useState<ExpertsPublicMarketKind | null>(null);
  const [categoryTemplateOpen, setCategoryTemplateOpen] = useState(false);
  const [dataTemplateOpen, setDataTemplateOpen] = useState(false);
  const [publishedExpertSlugs, setPublishedExpertSlugs] = useState<ReadonlySet<string>>(new Set());
  const [publicationBusy, setPublicationBusy] = useState(false);
  const [divisionRefresh, setDivisionRefresh] = useState(0);
  const [catalogError, setCatalogError] = useState<ExpertsMessageIssue | null>(null);
  const [detailTarget, setDetailTarget] = useState<ExpertDetailTarget | null>(null);
  const [teamDialog, setTeamDialog] = useState<{ readonly team: EnterpriseExpertTeam | null } | null>(null);
  const [shelfDialog, setShelfDialog] = useState<
    | { readonly kind: 'create' }
    | { readonly kind: 'edit'; readonly shelf: EnterpriseExpertShelf }
    | { readonly kind: 'delete'; readonly shelf: EnterpriseExpertShelf }
    | null
  >(null);
  const [featuredShelves, setFeaturedShelves] = useState<readonly EnterpriseExpertShelf[]>([]);
  const [featuredShelvesLoading, setFeaturedShelvesLoading] = useState(false);
  const [featuredShelvesError, setFeaturedShelvesError] = useState<ExpertsMessageIssue | null>(null);
  const [featuredRevision, setFeaturedRevision] = useState(0);
  const featuredLoadedRevision = useRef<number | null>(null);
  const [rolesTeam, setRolesTeam] = useState<EnterpriseExpertTeam | null>(null);
  const [rolesExpert, setRolesExpert] = useState<EnterpriseExpert | null>(null);
  const [pendingTeamDelete, setPendingTeamDelete] = useState<EnterpriseExpertTeam | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [expertOptions, setExpertOptions] = useState<readonly EnterpriseExpert[] | null>(null);
  const expertOptionsRef = useRef<readonly EnterpriseExpert[] | null>(null);
  const [expertOptionsLoading, setExpertOptionsLoading] = useState(true);
  const [expertOptionsError, setExpertOptionsError] = useState<ExpertsMessageIssue | null>(null);
  const expertOptionsRequest = useRef(0);
  const expertOptionsInFlight = useRef<Promise<void> | null>(null);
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
  /** Drops the pickable-expert catalogue and cancels any read already in flight. */
  const invalidateExpertOptions = useCallback((): void => {
    expertOptionsRequest.current += 1;
    expertOptionsInFlight.current = null;
    expertOptionsRef.current = null;
    setExpertOptions(null);
    setExpertOptionsLoading(true);
  }, []);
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
    showSuccessToast(formatMessage(messages.createdExpertSuccess, { name: created.name }));
    // The new expert must be pickable for teams right away.
    invalidateExpertOptions();
    refresh();
    // Both delivery shapes continue to the dedicated settings page. A
    // local-execution expert enters it after the uploaded package attributes
    // are parsed and persisted (or directly when the package step is skipped,
    // so the operator can upload or configure the package there).
    onOpenExpertEditor?.(created.agentId);
  };

  const runPublicMarketPublication = (expert: EnterpriseExpert): void => {
    if (publicationBusy) return;
    const published = publishedExpertSlugs.has(expert.slug);
    setPublicationBusy(true);
    void (async () => {
      try {
        if (published) {
          await service.unpublishPublicMarketExpert(expert.slug);
          showSuccessToast(messages.unpublishedFromPublicMarketSuccess);
        } else {
          await service.publishPublicMarketExpert(expert.slug);
          showSuccessToast(messages.publishedToPublicMarketSuccess);
        }
        setPublishedExpertSlugs((current) => {
          const next = new Set(current);
          if (published) next.delete(expert.slug);
          else next.add(expert.slug);
          return next;
        });
        refresh();
      } catch (reason) {
        showErrorToast(messages.operationFailed, expertsFailure(reason, messages));
      } finally {
        setPublicationBusy(false);
      }
    })();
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

  // Featured shelves feed the featured tab, so they load lazily the first
  // time that surface is shown (and reload after every shelf mutation
  // through featuredRevision). The client preview renders the platform
  // curated collections instead, mirroring the member client's market.
  useEffect(() => {
    if (activeTopTab !== 'featured') return;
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

  // Header counters describe every expert matching the current filters, not
  // just the rows on screen; the server aggregate is the single authority.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listPublicMarketExpertPublications(controller.signal).then((publications) => {
      if (current && !controller.signal.aborted) {
        setPublishedExpertSlugs(new Set(publications.map((publication) => publication.sourceSlug)));
      }
    }).catch(() => {
      if (current && !controller.signal.aborted) setPublishedExpertSlugs(new Set());
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setSummary(null);
    setSummaryError(null);
    void service.retrieveExpertSummary({
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(divisionCode ? { divisionCode } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setSummary(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setSummaryError({ reason });
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [debouncedKeyword, divisionCode, revision, service]);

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
  /**
   * Loads the whole pickable-expert catalogue once per picker activation.
   * `force` re-reads the server when the featured picker opens so experts
   * created since the last read are reflected.
   */
  const loadExpertOptions = useCallback(async (force = false): Promise<void> => {
    if (!force && expertOptionsRef.current !== null) return;
    if (!force && expertOptionsInFlight.current !== null) return expertOptionsInFlight.current;
    const request = ++expertOptionsRequest.current;
    setExpertOptionsLoading(true);
    setExpertOptionsError(null);
    const load = (async (): Promise<void> => {
      try {
        const collected: EnterpriseExpert[] = [];
        for (let page = 1; page <= 10; page += 1) {
          const next = await service.listExperts({ page, pageSize: 200 });
          collected.push(...next.items);
          if (collected.length >= next.total || next.items.length === 0) break;
        }
        if (request === expertOptionsRequest.current) {
          expertOptionsRef.current = collected;
          setExpertOptions(collected);
        }
      } catch (reason) {
        if (request === expertOptionsRequest.current) {
          expertOptionsRef.current = null;
          setExpertOptionsError({ reason });
          setExpertOptions(null);
        }
      } finally {
        if (request === expertOptionsRequest.current) setExpertOptionsLoading(false);
      }
    })();
    expertOptionsInFlight.current = load;
    const clear = (): void => {
      if (expertOptionsInFlight.current === load) expertOptionsInFlight.current = null;
    };
    void load.then(clear, clear);
    return load;
  }, [service]);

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
      showSuccessToast(success);
      retryCatalog();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const openShelfDialog = (next: NonNullable<typeof shelfDialog>): void => {
    setFormError(null);
    expertOptionsRef.current = null;
    setExpertOptions(null);
    setExpertOptionsError(null);
    setShelfDialog(next);
    void loadExpertOptions(true);
  };
  const openExpertOptions = useCallback((): void => { void loadExpertOptions(true); }, [loadExpertOptions]);

  const reloadFeaturedShelves = useCallback((): void => setFeaturedRevision((value) => value + 1), []);

  const runShelfMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await action();
      setShelfDialog(null);
      showSuccessToast(success);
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
      shelfDialog.kind === 'create' ? messages.createdShelfSuccess : messages.updatedShelfSuccess,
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

  // Expert totals come from the server aggregate across all pages; division
  // and team counts come from the fully loaded catalog reads.
  const summaryMetricHint = summaryError !== null
    ? messages.summaryFailed
    : summary === null
      ? messages.summaryLoading
      : messages.summaryHint;
  const metrics = [
    {
      label: messages.totalExperts,
      value: summary?.total ?? result?.total ?? null,
      hint: result === null ? messages.summaryLoading : messages.summaryHint,
    },
    { label: messages.divisions, value: divisions.length, hint: messages.catalogHint },
    { label: messages.teams, value: teams.length, hint: messages.catalogHint },
    {
      label: messages.featured,
      value: summary?.featured ?? null,
      hint: summaryMetricHint,
    },
  ];

  return (
    <div className="ea-page-stack ea-experts-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {catalogErrorMessage ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.catalogFailed}</p>
          <button className="ea-text-button" type="button" onClick={retryCatalog}>{messages.retryCatalog}</button>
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
            onClick={() => selectTopTab(tab)}
          >
            {topTabLabel(tab)}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {activeTopTab === 'experts' && activeTab === 'experts' ? (
            <>
              <button className="ea-button" type="button" onClick={() => setDataTemplateOpen(true)}>{messages.importDataTemplate}</button>
              <button className="ea-button" type="button" onClick={() => setPublicMarketKind('expert')}>{messages.importFromPublicMarket}</button>
              <button className="ea-button is-primary" type="button" onClick={() => setCreateExpertOpen(true)}>+ {messages.createExpert}</button>
            </>
          ) : activeTopTab === 'experts' ? (
            <button className="ea-button is-primary" type="button" onClick={() => openTeamDialog(null)}>+ {messages.createTeam}</button>
          ) : null}
        </div>
      </div>
      {previewVisited ? (
        <section id="ea-experts-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-preview" hidden={activeTopTab !== 'preview'}>
          <ClientPreviewPanel
            service={service}
            divisions={sortedDivisions}
            teams={teams}
            messages={messages}
            locale={locale}
            {...(uploadPort === undefined ? {} : { uploadPort })}
            onOpenExpert={openExpertDetail}
            onOpenTeam={(team) => openTeamDialog(team)}
          />
        </section>
      ) : null}
      {activeTopTab === 'experts' ? (
      <section id="ea-experts-toppanel-experts" className="ea-experts-list-tabpanel" role="tabpanel" aria-labelledby="ea-experts-toptab-experts">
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
        <>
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
        </>
      ) : null}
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
              <button type="button" aria-label={messages.resetFilters} onClick={() => { setKeyword(''); setDebouncedKeyword(''); setPage(1); }}>×</button>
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
                    {expert.badgeCode === null || expert.badgeCode.trim().length === 0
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
                    <div className="ea-experts-row-actions">
                      <button type="button" onClick={() => openExpertDetail(expert)}>{messages.open}</button>
                      <button type="button" disabled={onOpenExpertEditor === undefined} onClick={() => onOpenExpertEditor?.(expert.agentId)}>{messages.editExpert}</button>
                      <button type="button" onClick={() => setRolesExpert(expert)}>{messages.setVisibleRoles}</button>
                      <DropdownMenu
                        label={messages.moreActions}
                        disabled={publicationBusy}
                        items={[{
                          id: 'public-market',
                          label: publishedExpertSlugs.has(expert.slug)
                            ? messages.unpublishFromPublicMarket
                            : messages.publishToPublicMarket,
                          disabled: publicationBusy,
                          onSelect: () => runPublicMarketPublication(expert),
                        }]}
                      />
                    </div>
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
                      <span className="ea-experts-team-cell">
                        <ExpertTeamAvatar team={team} {...(uploadPort === undefined ? {} : { uploadPort })} />
                        <span className="ea-table-title">
                          <strong>{team.name}</strong>
                          <small>{team.teamId}</small>
                          <small>{team.allowedRoleCodes.length === 0 ? messages.visibleToAllRoles : formatMessage(messages.roleVisibilityRestrictedCount, { count: team.allowedRoleCodes.length })}</small>
                        </span>
                      </span>
                    </td>
                    <td>{team.divisionCode !== null ? expertDivisionLabel(team.divisionCode, divisions, messages, locale) : messages.notProvided}</td>
                    <td>{formatMessage(messages.teamMembersCount, { count: formatNumber(team.members.length) })}</td>
                    <td className="ea-action-cell">
                      <div className="ea-experts-row-actions">
                        <button type="button" onClick={() => openTeamDialog(team)}>{messages.editTeam}</button>
                        <button type="button" onClick={() => { setFormError(null); setRolesTeam(team); }}>{messages.editTeamRoles}</button>
                        <DropdownMenu
                          label={messages.moreActions}
                          items={[
                            { id: 'delete-team', label: messages.deleteTeam, danger: true, onSelect: () => { setFormError(null); setPendingTeamDelete(team); } },
                          ]}
                        />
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
            onImportPublic={() => setPublicMarketKind('shelf')}
            onAdd={() => openShelfDialog({ kind: 'create' })}
            onEdit={(shelf) => openShelfDialog({ kind: 'edit', shelf })}
            onDelete={(shelf) => openShelfDialog({ kind: 'delete', shelf })}
          />
        </section>
      ) : null}
      {categoriesVisited ? (
        <section id="ea-experts-toppanel-categories" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-categories" hidden={activeTopTab !== 'categories'}>
          <CategoriesPanel
            service={service}
            messages={messages}
            locale={locale}
            refreshKey={divisionRefresh}
            onImportedPublic={() => setPublicMarketKind('category')}
            onOpenCategoryTemplate={() => setCategoryTemplateOpen(true)}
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
      {statsVisited ? (
        <section id="ea-experts-toppanel-stats" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-toptab-stats" hidden={activeTopTab !== 'stats'}>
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
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          {...(onOpenExpertEditor === undefined ? {} : { onOpenExpertEditor })}
          onClose={() => setDetailTarget(null)}
          onRetryTeams={retryCatalog}
          onRolesSaved={() => showSuccessToast(messages.updatedExpertRolesSuccess)}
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
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          {...(uploadPort === undefined ? {} : { uploadPort })}
          onClose={() => { if (!formBusy) setTeamDialog(null); }}
          onSubmit={submitTeamForm}
        />
      ) : null}
      {rolesTeam !== null ? (
        <ExpertTeamRolesDialog
          team={rolesTeam}
          service={service}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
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
      {rolesExpert !== null ? (
        <ExpertRolesDialog
          expert={rolesExpert}
          service={service}
          messages={messages}
          locale={locale}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => setRolesExpert(null)}
          onSaved={() => { setRolesExpert(null); showSuccessToast(messages.updatedExpertRolesSuccess); }}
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
      {shelfDialog !== null && shelfDialog.kind !== 'delete' ? (
        <ExpertFeaturedShelfFormDialog
          shelf={shelfDialog.kind === 'edit' ? shelfDialog.shelf : null}
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          expertOptionsLoading={expertOptionsLoading}
          messages={messages}
          locale={locale}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onRetryExpertOptions={openExpertOptions}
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
            setDivisionRefresh((value) => value + 1);
            retryCatalog();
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
          loadConfiguredCategories={async (signal) => (await service.listDivisionCategories(signal)).map((row) => row.categoryCode)}
          applyTemplate={(templateCode, targetLocale) => service.applyDataTemplate(templateCode, targetLocale)}
          initializeCategories={(templateCode, targetLocale) => service.applyCategoryTemplate(templateCode, targetLocale)}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setDataTemplateOpen(false)}
          onCategoriesInitialized={(result) => {
            showSuccessToast(formatMessage(messages.categoryTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
            }));
            setDivisionRefresh((value) => value + 1);
            retryCatalog();
          }}
          onApplied={(result) => {
            showSuccessToast(formatMessage(messages.dataTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
              total: result.totalCount,
            }));
            invalidateExpertOptions();
            setDivisionRefresh((value) => value + 1);
            retryCatalog();
            refresh();
          }}
        />
      ) : null}
      {publicMarketKind !== null ? (
        <ExpertsPublicMarketDialog
          kind={publicMarketKind}
          service={service}
          locale={locale}
          messages={messages}
          divisionName={(code) => expertDivisionLabel(code, divisions, messages, locale)}
          categoryStatusLabel={(status) => divisionStatusLabel(status, messages)}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setPublicMarketKind(null)}
          onImported={(names) => {
            if (names.length === 0) return;
            const first = names[0] ?? '';
            if (publicMarketKind === 'expert') {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicExpertImported, { name: first })
                : formatMessage(messages.publicExpertImportedCount, { count: names.length }));
              invalidateExpertOptions();
              setDivisionRefresh((value) => value + 1);
              retryCatalog();
              refresh();
            } else if (publicMarketKind === 'category') {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicCategoryImported, { name: first })
                : formatMessage(messages.publicCategoryImportedCount, { count: names.length }));
              setDivisionRefresh((value) => value + 1);
              retryCatalog();
              refresh();
            } else {
              showSuccessToast(names.length === 1
                ? formatMessage(messages.publicFeaturedImported, { title: first })
                : formatMessage(messages.publicFeaturedImportedCount, { count: names.length }));
              invalidateExpertOptions();
              setDivisionRefresh((value) => value + 1);
              retryCatalog();
              refresh();
              reloadFeaturedShelves();
            }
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
  const [name, setName] = useState('');
  const [allowedRoleCodes] = useState<readonly string[]>([]);
  const [roleVisibilityMode] = useState<RoleVisibilityMode>('all');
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
  const [packageDragActive, setPackageDragActive] = useState(false);
  const isLocal = kind === 'local-execution';
  // The expert slug is generated by the service at creation time, so the
  // operator only supplies the name and division here.
  const basicsReady = name.trim().length > 0 && divisionCode.length > 0;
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
      if (divisionCode.length === 0) {
        setFormError({ key: 'divisionRequired' });
        return;
      }
      if (avatarFile !== null && uploadPort === undefined) {
        setFormError({ key: 'avatarUnavailable' });
        return;
      }
      if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'SELECTION_REQUIRED') {
        setFormError({ key: 'roleVisibilitySelectRequired' });
        return;
      }
      if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'TOO_MANY_CODES') {
        setFormError({ key: 'validationFailed' });
        return;
      }
      setBusy('create');
      setFormError(null);
      try {
        const visibleRoleCodes = roleVisibilityCodesForMode(roleVisibilityMode, allowedRoleCodes);
        const command: EnterpriseExpertCreateCommand = {
          name: name.trim(),
          description: description.trim(),
          kind,
          divisionCode,
          ...(visibleRoleCodes.length > 0 ? { allowedRoleCodes: visibleRoleCodes } : {}),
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
    } catch (reason) {
      setFormError({ key: reason instanceof EnterpriseAdminExpertsValidationError ? 'packageInvalid' : 'packageUploadFailed' });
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
              </>
            ) : (
              <>
                <p className="ea-drawer-hint">{messages.packageHint}</p>
                <div
                  className={`ea-experts-package-box${packageDragActive ? ' is-drag-active' : ''}`}
                  data-upload-drag-active={packageDragActive || undefined}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setPackageDragActive(true);
                  }}
                  onDragLeave={() => setPackageDragActive(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setPackageDragActive(false);
                    if (busy === null) {
                      setPackageFile(event.dataTransfer.files?.[0] ?? null);
                      setPackageProgress(null);
                      setFormError(null);
                    }
                  }}
                >
                <input ref={packageFileRef} className="ea-experts-visually-hidden" type="file" accept=".zip,application/zip,application/x-zip-compressed" tabIndex={-1} aria-label={messages.packageSelectFile} onChange={(event) => { setPackageFile(event.target.files?.[0] ?? null); setPackageProgress(null); setFormError(null); event.target.value = ''; }} />
                <button className="ea-button" type="button" disabled={busy !== null} onClick={() => packageFileRef.current?.click()}>{messages.packageSelectFile}</button>
                {packageFile !== null ? <span>{packageFile.name} · {packageSizeLabel}</span> : null}
                {packageProgress !== null ? (
                  <span className="ea-experts-package-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(packageProgress * 100)}>
                    <i style={{ width: `${Math.round(packageProgress * 100)}%` }} />
                  </span>
                ) : null}
                </div>
              </>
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

function ExpertDetailDrawer({ target, service, divisions, teams, teamsLoading, teamsError, messages, locale, roleOptionsPort, onOpenExpertEditor, onClose, onRetryTeams, onRolesSaved }: {
  readonly target: ExpertDetailTarget;
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly teams: readonly EnterpriseExpertTeam[];
  readonly teamsLoading: boolean;
  readonly teamsError: boolean;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onOpenExpertEditor?: (agentId: string) => void;
  readonly onClose: () => void;
  readonly onRetryTeams: () => void;
  readonly onRolesSaved: () => void;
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
  const [rolesOpen, setRolesOpen] = useState(false);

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
              expert={summary ?? { slug: target.slug, agentId: '', name: target.label, emoji: '', divisionCode: '' }}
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
                <dd>{summary.badgeCode === null || summary.badgeCode.trim().length === 0 ? messages.notProvided : expertBadgeLabel(summary.badgeCode, messages)}</dd>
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
          {onOpenExpertEditor === undefined ? null : (
            <button
              className="ea-button"
              type="button"
              disabled={summary === null || summary.agentId.length === 0}
              onClick={() => {
                if (summary !== null && summary.agentId.length > 0) onOpenExpertEditor(summary.agentId);
              }}
            >{messages.editExpert}</button>
          )}
          <button className="ea-button" type="button" disabled={summary === null || summary.agentId.length === 0} onClick={() => setRolesOpen(true)}>{messages.setVisibleRoles}</button>
        </footer>
      </aside>
      {rolesOpen && summary !== null && summary.agentId.length > 0 ? (
        <ExpertRolesDialog
          expert={summary}
          service={service}
          messages={messages}
          locale={locale}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => setRolesOpen(false)}
          onSaved={() => { setRolesOpen(false); onRolesSaved(); }}
        />
      ) : null}
    </div>
  );
}

/**
 * Quick edit for one tenant-created expert's visible roles, opened from the
 * expert detail drawer. The current grants are read from the managed-agent
 * record first; seeded catalog experts have no managed record, so the dialog
 * renders the honest read-only-catalog state instead of inventing grants.
 */
function ExpertRolesDialog({ expert, service, messages, locale, roleOptionsPort, onClose, onSaved }: {
  readonly expert: EnterpriseExpert;
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [mode, setMode] = useState<RoleVisibilityMode>('all');
  const [codes, setCodes] = useState<readonly string[]>([]);
  const [policyEnabled, setPolicyEnabled] = useState<boolean | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ExpertsMessageIssue | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void service.retrieveExpertRoleVisibility(expert.agentId).then((currentCodes) => {
      if (!current) return;
      setCodes(currentCodes);
      setMode(roleVisibilityModeForCodes(currentCodes));
      setLoadState('ready');
    }).catch(() => {
      if (current) setLoadState('unavailable');
    });
    void service.retrieveVisibilityPolicy().then((policy) => {
      if (current) setPolicyEnabled(policy.roleRestrictionEnabled);
    }).catch(() => {
      if (current) setPolicyEnabled(null);
    });
    return () => { current = false; };
  }, [expert.agentId, service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (validateRoleVisibilitySelection(mode, codes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(mode, codes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    setBusy(true);
    setSaveError(null);
    void service.updateExpertRoleVisibility(expert.agentId, roleVisibilityCodesForMode(mode, codes)).then(() => {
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
            <h2 id={titleId}>{messages.setVisibleRoles} · {expertDisplayName(expert, locale, expert.name)}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            {loadState === 'loading' ? <p className="ea-panel-muted" role="status">{messages.expertRoleVisibilityLoading}</p> : null}
            {loadState === 'unavailable' ? <p className="ea-drawer-hint">{messages.expertRoleVisibilityUnavailable}</p> : null}
            {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
            {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
            {formError !== null ? <div className="ea-message is-error" role="alert"><p>{formError}</p></div> : null}
            {saveError !== null ? <div className="ea-message is-error" role="alert"><p>{issueMessage(saveError, messages)}</p></div> : null}
            {loadState === 'ready' ? (
              <RoleVisibilityField
                mode={mode}
                codes={codes}
                busy={busy}
                labels={expertsRoleVisibilityLabels(messages)}
                {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
                onChange={(nextMode, nextCodes) => { setFormError(null); setMode(nextMode); setCodes(nextCodes); }}
              />
            ) : null}
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy || loadState !== 'ready'}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

const COORDINATOR_TEMPLATES: readonly EnterpriseExpertCoordinatorTemplateId[] = [
  'general',
  'product',
  'technical',
  'content',
  'data',
  'research',
];

interface ExpertTeamFormValues {
  readonly divisionCode: string;
  readonly name: string;
  readonly description: string;
  readonly goal: string;
  readonly constraints: string;
  readonly deliveryRequirements: string;
  readonly tags: readonly string[];
  readonly examples: readonly string[];
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId: EnterpriseExpertCoordinatorTemplateId;
  readonly coordinatorPrompt: string;
  readonly allowedRoleCodes: readonly string[];
  readonly roleVisibilityMode: RoleVisibilityMode;
  readonly members: readonly EnterpriseExpertTeamMemberCommand[];
}

/** Keeps the picker's copy in the host locale without importing a UI dependency into sdkwork-agents. */
function expertSelectionLabels(messages: ExpertsMessages): AgentSelectionDialogLabels {
  return {
    search: messages.featuredSearch,
    clearSearch: messages.pickerClearSearch,
    loading: messages.pickerLoading,
    loadFailed: messages.pickerLoadFailed,
    empty: messages.pickerEmpty,
    noResults: messages.pickerNoResults,
    retry: messages.retry,
    required: messages.pickerRequiredExpert,
    selectedCount: messages.pickerSelectedCount,
    removeSelected: messages.pickerRemoveExpert,
    cancel: messages.cancel,
    confirm: messages.save,
    busy: messages.saving,
    close: messages.close,
  };
}

function expertsRoleVisibilityLabels(messages: ExpertsMessages): RoleVisibilityLabels {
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


function ExpertTeamFormDialog({ team, locale, divisions, expertOptions, expertOptionsError, messages, busy: pageBusy, error, roleOptionsPort, uploadPort, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam | null;
  readonly locale: ExpertsLocale;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly uploadPort?: DriveUploadPort;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertTeamUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = team !== null;
  const [values, setValues] = useState<ExpertTeamFormValues>(() => ({
    divisionCode: team?.divisionCode ?? '',
    name: team?.name ?? '',
    description: team?.description ?? '',
    goal: team?.goal ?? '',
    constraints: team?.constraints ?? '',
    deliveryRequirements: team?.deliveryRequirements ?? '',
    tags: team?.tags ?? [],
    examples: team?.examples ?? [],
    coordinatorMode: team?.coordinatorMode ?? 'template',
    coordinatorTemplateId: (COORDINATOR_TEMPLATES.includes(team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId)
      ? team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId
      : 'general'),
    coordinatorPrompt: team?.coordinatorPrompt ?? '',
    allowedRoleCodes: team?.allowedRoleCodes ?? [],
    roleVisibilityMode: roleVisibilityModeForCodes(team?.allowedRoleCodes),
    members: team?.members.map((member) => ({
      expertSlug: member.expertSlug,
      duty: member.duty,
      instructions: member.instructions,
    })) ?? [{ expertSlug: '', duty: '', instructions: '' }],
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [uploadedAvatarUri, setUploadedAvatarUri] = useState('');
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const busy = pageBusy || uploadingAvatar;
  // Escape closes through the same guard as the backdrop and footer: an
  // avatar upload or a page mutation in flight keeps the dialog (and its
  // retry state) alive instead of unmounting mid-submit.
  const existingAvatarSrc = useTeamAvatarSrc(
    { avatarUri: avatarRemoved ? null : (team?.avatarUri ?? null) },
    uploadPort,
  );
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);
  const selectAvatar = (file: File | undefined): void => {
    if (file === undefined) return;
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const typeAllowed = file.type === 'image/png'
      || file.type === 'image/jpeg'
      || file.type === 'image/svg+xml'
      || EXPERT_AVATAR_EXTENSIONS[extension] === true;
    if (!typeAllowed) {
      setFormError(messages.avatarInvalidType);
      return;
    }
    if (file.size > EXPERT_AVATAR_MAX_BYTES) {
      setFormError(messages.avatarTooLarge);
      return;
    }
    setFormError(null);
    setUploadedAvatarUri('');
    setAvatarRemoved(false);
    setAvatarFile(file);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
  };
  const removeAvatar = (): void => {
    setFormError(null);
    if (avatarFile !== null) {
      setAvatarFile(null);
      setAvatarPreview('');
      setAvatarName('');
      setUploadedAvatarUri('');
      return;
    }
    setAvatarRemoved(true);
  };
  const persistAvatar = async (resourceId: string): Promise<string> => {
    if (uploadPort === undefined || avatarFile === null) throw new Error('Avatar upload is unavailable');
    if (uploadedAvatarUri.length > 0) return uploadedAvatarUri;
    const uploaded = await uploadPort.uploadAttachment({
      file: avatarFile,
      fileName: avatarFile.name,
      contentType: avatarFile.type,
      appResourceType: 'expert-team-avatar',
      appResourceId: resourceId,
      scene: 'expert-team-avatar',
      source: 'enterprise-admin',
    });
    if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) {
      throw new Error('Incomplete Drive upload resource');
    }
    const uri = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
    setUploadedAvatarUri(uri);
    return uri;
  };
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
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (values.name.trim().length === 0) { setFormError(messages.requiredTeamName); return; }
    if (values.goal.trim().length === 0) { setFormError(messages.requiredGoal); return; }
    if (values.deliveryRequirements.trim().length === 0) { setFormError(messages.requiredDelivery); return; }
    if (values.coordinatorMode === 'custom' && values.coordinatorPrompt.trim().length === 0) { setFormError(messages.requiredCoordinatorPrompt); return; }
    if (values.members.length === 0 || values.members.some((member) => member.expertSlug.trim().length === 0)) { setFormError(messages.requiredMember); return; }
    const slugs = values.members.map((member) => member.expertSlug.trim());
    if (new Set(slugs).size !== slugs.length) { setFormError(messages.duplicateMember); return; }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    // The avatar uploads against the team id (known before the first save:
    // generated for a new team, stored on edit), so the upsert below still
    // carries it in the same command and a failed upload saves nothing. A
    // retried submit reuses the cached Drive locator instead of uploading
    // twice.
    const teamId = editing && team !== null
      ? team.teamId
      : generateEntityCode(values.name, { prefix: 'team-', fallback: 'team', maxBaseLength: 40 });
    let avatarUri: string | undefined;
    if (avatarFile !== null) {
      if (uploadPort === undefined) { setFormError(messages.avatarUnavailable); return; }
      setUploadingAvatar(true);
      try {
        avatarUri = await persistAvatar(teamId);
      } catch {
        setFormError(messages.teamAvatarFailed);
        setUploadingAvatar(false);
        return;
      }
      setUploadingAvatar(false);
    } else if (avatarRemoved) {
      avatarUri = '';
    }
    onSubmit({
      ...(editing ? {} : { teamId }),
      ...(values.divisionCode.length > 0 ? { divisionCode: values.divisionCode } : {}),
      ...(avatarUri !== undefined ? { avatarUri } : {}),
      name: values.name.trim(),
      description: values.description.trim(),
      goal: values.goal.trim(),
      deliveryRequirements: values.deliveryRequirements.trim(),
      tags: values.tags,
      examples: values.examples,
      coordinatorMode: values.coordinatorMode,
      ...(values.coordinatorMode === 'template'
        ? { coordinatorTemplateId: values.coordinatorTemplateId }
        : { coordinatorPrompt: values.coordinatorPrompt.trim() }),
      ...(values.constraints.trim().length > 0 ? { constraints: values.constraints.trim() } : {}),
      allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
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
        <form className="ea-drawer-form" onSubmit={(event) => { void submit(event); }} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.teamFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <div className="ea-experts-avatar-field">
              <button
                className="ea-experts-avatar-button"
                type="button"
                aria-label={avatarFile === null && existingAvatarSrc.length === 0 && !avatarRemoved ? messages.uploadAvatar : messages.replaceAvatar}
                disabled={busy}
                onClick={() => avatarFileRef.current?.click()}
              >
                {avatarPreview || existingAvatarSrc ? <img src={avatarPreview || existingAvatarSrc} alt="" /> : (
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="18" height="18" x="3" y="3" rx="2" />
                    <circle cx="9" cy="9" r="2" />
                    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                  </svg>
                )}
              </button>
              <span>{messages.teamAvatar}</span>
              <span>{avatarFile === null && existingAvatarSrc.length === 0 && !avatarRemoved ? messages.uploadAvatar : messages.replaceAvatar}</span>
              {avatarName ? <small>{avatarName}</small> : null}
              {avatarFile !== null || (team !== null && team.avatarUri !== null && !avatarRemoved) ? (
                <button className="ea-text-button" type="button" disabled={busy} onClick={removeAvatar}>{messages.removeAvatar}</button>
              ) : null}
              {avatarFile !== null && uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}
              <small>{messages.avatarFormatHint}</small>
              <input ref={avatarFileRef} className="ea-experts-visually-hidden" type="file" accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg" tabIndex={-1} onChange={(event) => { selectAvatar(event.target.files?.[0]); event.target.value = ''; }} />
            </div>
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
            <TagsInput
              label={messages.tags}
              placeholder={messages.tagPlaceholder}
              removeTagLabel={messages.removeTag}
              duplicateMessage={messages.duplicateTag}
              values={values.tags}
              disabled={busy}
              onChange={(tags) => update({ tags })}
            />
            <TagsInput
              label={messages.teamExamples}
              placeholder={messages.tagPlaceholder}
              removeTagLabel={messages.removeTag}
              duplicateMessage={messages.duplicateTag}
              values={values.examples}
              disabled={busy}
              onChange={(examples) => update({ examples })}
            />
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
            <RoleVisibilityField
              mode={values.roleVisibilityMode}
              codes={values.allowedRoleCodes}
              busy={busy}
              labels={expertsRoleVisibilityLabels(messages)}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(mode, codes) => update({ roleVisibilityMode: mode, allowedRoleCodes: codes })}
            />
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
            <button className="ea-button is-primary" type="submit" disabled={busy}>{uploadingAvatar ? messages.avatarUploading : busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ExpertTeamRolesDialog({ team, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam;
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (allowedRoleCodes: readonly string[]) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(team.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(team.allowedRoleCodes);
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
            {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
            {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
            {policyEnabled === null && !policyFailed ? <p className="ea-drawer-hint">{messages.expertRoleVisibilityLoading}</p> : null}
            {policyFailed ? <p className="ea-drawer-hint">{messages.validationFailed}</p> : null}
            {formError !== null ? <div className="ea-message is-error" role="alert"><p>{formError}</p></div> : null}
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            <RoleVisibilityField
              mode={mode}
              codes={codes}
              busy={busy}
              labels={expertsRoleVisibilityLabels(messages)}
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

/** Morphology switch of the client preview, mirroring the markets catalog. */
type ExpertsPreviewView = 'experts' | 'teams';
const EXPERTS_PREVIEW_VIEWS: readonly ExpertsPreviewView[] = ['experts', 'teams'];

/** Catalog order, all-time popularity, or newest first. */
type ExpertsPreviewSort = 'comprehensive' | 'popular' | 'latest';
const EXPERTS_PREVIEW_SORTS: readonly ExpertsPreviewSort[] = ['comprehensive', 'popular', 'latest'];

/** Bounded catalog walk for the preview, mirroring the markets catalog loader. */
const EXPERTS_PREVIEW_PAGE_SIZE = 200;
const EXPERTS_PREVIEW_MAX_PAGES = 10;
/** Curated experts listed under one collection card. */
const EXPERTS_PREVIEW_FEATURED_EXPERTS = 3;
/** Approximate pixels per wheel step for `deltaMode` LINE deltas. */
const EXPERTS_PREVIEW_WHEEL_LINE_PX = 16;

/** Case-insensitive substring match over a row's user-facing text. */
function expertsPreviewMatchesQuery(query: string, ...fields: readonly (string | undefined)[]): boolean {
  if (query === '') return true;
  return fields.some((field) => (field ?? '').toLowerCase().includes(query));
}

/** The catalog order: the catalog's own sort, then the name. */
function compareExpertCatalog(
  left: Pick<EnterpriseExpert, 'sortOrder' | 'name'>,
  right: Pick<EnterpriseExpert, 'sortOrder' | 'name'>,
): number {
  const delta = left.sortOrder - right.sortOrder;
  return delta === 0 ? left.name.localeCompare(right.name) : delta;
}

/** Newest first; rows without a publish timestamp sort last. */
function compareExpertLatest(
  left: Pick<EnterpriseExpert, 'publishedAt'>,
  right: Pick<EnterpriseExpert, 'publishedAt'>,
): number {
  const leftTime = left.publishedAt === null ? 0 : Date.parse(left.publishedAt);
  const rightTime = right.publishedAt === null ? 0 : Date.parse(right.publishedAt);
  return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
}

/** Smooth scrolling unless the user asked for reduced motion. */
function expertsPreviewScrollBehavior(): ScrollBehavior {
  const matchMedia = (window as unknown as { readonly matchMedia?: Window['matchMedia'] }).matchMedia;
  return matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/**
 * Why a wheel event must pan the collection shelf: its dominant axis is
 * horizontal, as a trackpad two-finger swipe reports.
 */
function expertsPreviewPansHorizontally(event: WheelEvent): boolean {
  if (event.deltaX === 0) return false;
  if (event.deltaY === 0) return true;
  return Math.abs(event.deltaX) > Math.abs(event.deltaY);
}

function PreviewExpertsIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function PreviewTeamsIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function PreviewSearchIcon({ size = 28 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function PreviewArrowLeftIcon({ size = 16, flipped = false }: { readonly size?: number; readonly flipped?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flipped ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </svg>
  );
}

/**
 * One expert preview card, mirroring the markets catalog card: the whole
 * body opens the expert and the footer keeps the served usage figure beside
 * the summon affordance. The admin preview owns no conversation transport,
 * so both affordances open the same admin detail drawer instead of
 * inventing a summon action.
 */
function PreviewExpertCard({ expert, divisionName, divisionLabel, messages, locale, onOpen }: {
  readonly expert: EnterpriseExpert;
  readonly divisionName: (code: string) => string;
  readonly divisionLabel: string;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onOpen: () => void;
}) {
  const name = expertLocalizedName(expert, locale);
  const description = expertLocalizedDescription(expert, locale);
  const chips = expertPreviewChips(expert.tags, expert.divisionCode, divisionName, divisionLabel);
  const badge = expert.badgeCode !== null && ['leader', 'official', 'enterprise'].includes(expert.badgeCode)
    ? expertBadgeLabel(expert.badgeCode, messages)
    : null;
  const usage = expert.usageCount > 0
    ? formatMessage(messages.previewUsage, { count: formatExpertUsage(expert.usageCount, locale, messages) })
    : messages.previewUsageUnknown;
  return (
    <article className="ea-experts-preview-card" data-expert-card={expert.slug}>
      <button
        type="button"
        className="ea-experts-preview-card-open"
        aria-label={formatMessage(messages.previewOpenExpert, { name })}
        onClick={onOpen}
      >
        <span className="ea-experts-preview-card-header">
          <ExpertAvatar expert={expert} card />
          <span className="ea-experts-preview-card-title">
            <span className="ea-experts-preview-card-name">{name}</span>
            {badge !== null ? <span className="ea-experts-preview-card-badge">{badge}</span> : null}
          </span>
        </span>
        <span className="ea-experts-preview-card-description">{description}</span>
        {chips.length === 0 ? null : (
          <span className="ea-experts-preview-tags">
            {chips.map((chip) => <span key={chip} className="ea-experts-preview-tag">{chip}</span>)}
          </span>
        )}
      </button>
      <span className="ea-experts-preview-card-footer">
        <span className="ea-experts-preview-usage">{usage}</span>
        <button
          type="button"
          className="ea-experts-preview-summon"
          aria-label={formatMessage(messages.previewSummonExpert, { name })}
          onClick={onOpen}
        >
          {messages.previewSummon}
        </button>
      </span>
    </article>
  );
}

/**
 * One expert-team preview card: the team, its member count and its tagged
 * scope. Opening the card or its summon-team affordance opens the same
 * admin team dialog the teams tab edits through.
 */
function PreviewTeamCard({ team, categoryLabel, messages, uploadPort, onOpen }: {
  readonly team: EnterpriseExpertTeam;
  readonly categoryLabel: string;
  readonly messages: ExpertsMessages;
  readonly uploadPort?: DriveUploadPort;
  readonly onOpen: () => void;
}) {
  const tags = team.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0).slice(0, EXPERT_PREVIEW_MAX_TAG_CHIPS);
  return (
    <article className="ea-experts-preview-card" data-team-card={team.teamId}>
      <button
        type="button"
        className="ea-experts-preview-card-open"
        aria-label={formatMessage(messages.previewOpenTeam, { name: team.name })}
        onClick={onOpen}
      >
        <span className="ea-experts-preview-card-header">
          <ExpertTeamAvatar team={team} variant="card" {...(uploadPort === undefined ? {} : { uploadPort })} />
          <span className="ea-experts-preview-card-title">
            <span className="ea-experts-preview-card-name">{team.name}</span>
          </span>
        </span>
        <span className="ea-experts-preview-card-description">{team.description}</span>
        <span className="ea-experts-preview-tags">
          <span className="ea-experts-preview-tag">{categoryLabel}</span>
          {tags.map((tag) => <span key={tag} className="ea-experts-preview-tag">{tag}</span>)}
        </span>
      </button>
      <span className="ea-experts-preview-card-footer">
        <span className="ea-experts-preview-usage">
          {formatMessage(messages.previewMemberCount, { count: team.members.length })}
        </span>
        <button type="button" className="ea-experts-preview-use-team" onClick={onOpen}>
          {messages.previewUseTeam}
        </button>
      </span>
    </article>
  );
}

/**
 * The curated collection shelf: a single row of collection cards, six wide
 * at the first screen and swiped for the rest. A mouse wheel, a trackpad
 * two-finger swipe and a touch drag all move the row horizontally; an end
 * that still holds cards shows a soft edge band whose arrow pages one
 * screen of cards per click. Mirrors the markets catalog shelf.
 */
function PreviewCollectionShelf({ collections, locale, messages, expertBySlug, onOpenExpertBySlug }: {
  readonly collections: readonly EnterpriseExpertCollection[];
  readonly locale: ExpertsLocale;
  readonly messages: ExpertsMessages;
  readonly expertBySlug: ReadonlyMap<string, EnterpriseExpert>;
  readonly onOpenExpertBySlug: (slug: string) => void;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const updateEdges = useCallback((): void => {
    const element = railRef.current;
    if (element === null) return;
    // 1px slack: engines report fractional scroll positions at the edges.
    const left = element.scrollLeft > 1;
    const reach = element.scrollWidth - element.clientWidth
      - (parseFloat(getComputedStyle(element).columnGap) || 0);
    const right = element.scrollLeft < reach - 1;
    setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
  }, []);
  useEffect(() => { updateEdges(); }, [updateEdges, collections.length]);
  useEffect(() => {
    const element = railRef.current;
    if (element === null) return;
    // jsdom (the unit lane) implements no ResizeObserver; every browser gets
    // the subscription, which is what catches a card width crossing at a
    // container query breakpoint.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    return () => { observer.disconnect(); };
  }, [updateEdges]);
  useEffect(() => {
    const element = railRef.current;
    if (element === null) return;
    const onWheel = (event: globalThis.WheelEvent): void => {
      if (!expertsPreviewPansHorizontally(event)) return;
      const scale = event.deltaMode === globalThis.WheelEvent.DOM_DELTA_LINE
        ? EXPERTS_PREVIEW_WHEEL_LINE_PX
        : event.deltaMode === globalThis.WheelEvent.DOM_DELTA_PAGE ? element.clientWidth : 1;
      const delta = event.deltaX !== 0 ? event.deltaX : event.deltaY;
      const card = element.firstElementChild;
      const step = card === null ? 0 : card.getBoundingClientRect().width;
      event.preventDefault();
      element.scrollBy({
        left: Math.sign(delta) * Math.min(Math.abs(delta) * scale, step > 0 ? step : Infinity),
        behavior: 'auto',
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => { element.removeEventListener('wheel', onWheel); };
  }, [updateEdges]);
  const page = (direction: -1 | 1): void => {
    const element = railRef.current;
    if (element === null) return;
    const card = element.firstElementChild;
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    const step = card === null ? element.clientWidth : Math.max(card.getBoundingClientRect().width + gap, 1);
    const count = Math.max(Math.floor((element.clientWidth + gap) / step), 1);
    element.scrollBy({ left: direction * count * step, behavior: expertsPreviewScrollBehavior() });
    updateEdges();
  };
  return (
    <section
      className="ea-experts-preview-collection-section"
      aria-label={messages.previewCollectionsTitle}
      data-experts-collections=""
    >
      <div className="ea-experts-preview-collection-shelf" data-scrolling={edges.left || edges.right ? '' : undefined}>
        <div
          ref={railRef}
          className="ea-experts-preview-collection-row"
          role="group"
          aria-label={messages.previewCollectionsLabel}
          onScroll={updateEdges}
        >
          {collections.map((collection) => {
            const collectionName = expertLocalizedName(collection, locale);
            return (
              <article
                key={collection.collectionCode}
                className="ea-experts-preview-collection-card"
                data-cover={collection.coverKey.length > 0 ? collection.coverKey : undefined}
              >
                <span className="ea-experts-preview-collection-cover" aria-hidden="true">
                  <span className="ea-experts-preview-collection-cover-mark">{collectionName}</span>
                </span>
                <h3 className="ea-experts-preview-collection-title">{collectionName}</h3>
                <ul className="ea-experts-preview-collection-list">
                  {collection.experts.slice(0, EXPERTS_PREVIEW_FEATURED_EXPERTS).map((item) => {
                    const expert = expertBySlug.get(item.expertSlug);
                    // A collection member's served label defaults to its agent
                    // id when the shelf was saved without a display name; the
                    // catalog expert row is the name authority whenever it is
                    // loaded, with the served label as fallback.
                    const servedLabel = expertLocalizedName({ name: item.label, nameEn: item.labelEn }, locale);
                    const name = expert !== undefined
                      ? expertLocalizedName(expert, locale)
                      : servedLabel.trim().length > 0 ? servedLabel : item.expertSlug;
                    return (
                      <li key={item.expertAgentId}>
                        <button
                          type="button"
                          className="ea-experts-preview-collection-link"
                          disabled={expert === undefined}
                          onClick={() => { onOpenExpertBySlug(item.expertSlug); }}
                        >
                          <span>{name}</span>
                          <span className="ea-experts-preview-collection-arrow" aria-hidden="true">↗</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
          <span className="ea-experts-preview-collection-rail-end" aria-hidden="true" />
        </div>
        <div className="ea-experts-preview-collection-edge" data-edge="left" aria-hidden={edges.left ? undefined : true}>
          {edges.left ? (
            <button
              type="button"
              className="ea-experts-preview-collection-edge-button"
              tabIndex={-1}
              aria-label={messages.previewCollectionsScrollLeft}
              data-collection-scroll="left"
              onClick={() => { page(-1); }}
            >
              <PreviewArrowLeftIcon size={16} />
            </button>
          ) : null}
        </div>
        <div className="ea-experts-preview-collection-edge" data-edge="right" aria-hidden={edges.right ? undefined : true}>
          {edges.right ? (
            <button
              type="button"
              className="ea-experts-preview-collection-edge-button"
              tabIndex={-1}
              aria-label={messages.previewCollectionsScrollRight}
              data-collection-scroll="right"
              onClick={() => { page(1); }}
            >
              <PreviewArrowLeftIcon size={16} flipped />
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const EXPERTS_PREVIEW_SKELETON_IDS: readonly string[] = [
  'ea-experts-preview-skeleton-0',
  'ea-experts-preview-skeleton-1',
  'ea-experts-preview-skeleton-2',
  'ea-experts-preview-skeleton-3',
  'ea-experts-preview-skeleton-4',
  'ea-experts-preview-skeleton-5',
  'ea-experts-preview-skeleton-6',
  'ea-experts-preview-skeleton-7',
  'ea-experts-preview-skeleton-8',
  'ea-experts-preview-skeleton-9',
];

/** Loading placeholders shaped like the preview card grid. */
function PreviewCatalogSkeleton({ label }: { readonly label: string }) {
  return (
    <div className="ea-experts-preview-grid" role="status" aria-label={label}>
      {EXPERTS_PREVIEW_SKELETON_IDS.map((id) => (
        <div key={id} className="ea-experts-preview-skeleton-card" aria-hidden="true">
          <span className="ea-experts-preview-skeleton-avatar" />
          <span className="ea-experts-preview-skeleton-line" />
          <span className="ea-experts-preview-skeleton-line is-short" />
        </div>
      ))}
    </div>
  );
}

/** One centered preview state (error, empty catalog, empty filter result). */
function PreviewStatePanel({ icon, title, description, action, alert = false }: {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
  readonly alert?: boolean;
}) {
  return (
    <div className="ea-experts-preview-state" role={alert ? 'alert' : undefined}>
      {icon !== undefined ? <span className="ea-experts-preview-state-icon" aria-hidden="true">{icon}</span> : null}
      <h3 className="ea-experts-preview-state-title">{title}</h3>
      <p className="ea-experts-preview-state-description">{description}</p>
      {action}
    </div>
  );
}

/**
 * Client preview surface, aligned section by section with the member
 * client's markets expert catalog: the curated collection shelf on top,
 * the experts/teams switch with the comprehensive/popular/latest sort labels, the
 * division chips, and the five-column card grid with served usage figures.
 * Every name, description, collection, and count shown here is served by
 * the owning Agents module through the injected service; the panel is
 * presentation only and writes nothing.
 */
function ClientPreviewPanel({ service, divisions, teams, messages, locale, uploadPort, onOpenExpert, onOpenTeam }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly teams: readonly EnterpriseExpertTeam[];
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly uploadPort?: DriveUploadPort;
  readonly onOpenExpert: (expert: EnterpriseExpert) => void;
  readonly onOpenTeam: (team: EnterpriseExpertTeam) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [view, setView] = useState<ExpertsPreviewView>('experts');
  // No explicit sort configuration: show the newest experts first.
  const [sort, setSort] = useState<ExpertsPreviewSort>('latest');
  const [division, setDivision] = useState('');
  const [experts, setExperts] = useState<readonly EnterpriseExpert[] | null>(null);
  const [collections, setCollections] = useState<readonly EnterpriseExpertCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedQuery(searchQuery.trim()); }, 220);
    return () => { window.clearTimeout(timer); };
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void (async (): Promise<readonly EnterpriseExpert[]> => {
      const collected: EnterpriseExpert[] = [];
      for (let page = 1; page <= EXPERTS_PREVIEW_MAX_PAGES; page += 1) {
        const next = await service.listExperts({ page, pageSize: EXPERTS_PREVIEW_PAGE_SIZE, signal: controller.signal });
        collected.push(...next.items);
        if (next.items.length < EXPERTS_PREVIEW_PAGE_SIZE || collected.length >= next.total) break;
      }
      return collected;
    })().then((next) => {
      if (current && !controller.signal.aborted) {
        setExperts(next);
        setLoading(false);
      }
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) {
        setError({ reason });
        setLoading(false);
      }
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [reloadNonce, service]);

  // The curated shelf is an optional surface of the catalog: a deployment
  // whose Agents build predates the collections read answers with an error,
  // and that must cost only the shelf, never the roster.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listCollections(locale, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setCollections(next);
    }).catch(() => {
      if (current && !controller.signal.aborted) setCollections([]);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [locale, reloadNonce, service]);

  const query = debouncedQuery.toLowerCase();
  const divisionOrder = useMemo(() => {
    const order = new Map<string, number>();
    for (const row of divisions) order.set(bareExpertDivisionCode(row.code), row.sortOrder);
    return order;
  }, [divisions]);
  const divisionName = useCallback((code: string): string => {
    const bare = bareExpertDivisionCode(code);
    const row = divisions.find((entry) => bareExpertDivisionCode(entry.code) === bare);
    return row === undefined ? '' : divisionDisplayName(row, locale);
  }, [divisions, locale]);
  const expertBySlug = useMemo(() => {
    const index = new Map<string, EnterpriseExpert>();
    for (const expert of experts ?? []) index.set(expert.slug, expert);
    return index;
  }, [experts]);

  const visibleExperts = useMemo(() => {
    const rows = (experts ?? []).filter((expert) => (
      (division === '' || bareExpertDivisionCode(expert.divisionCode) === division)
      && expertsPreviewMatchesQuery(
        query,
        expert.name,
        expert.nameEn,
        expert.description,
        expert.descriptionEn,
        expert.slug,
        ...expert.tags,
      )
    ));
    const sorted = [...rows];
    if (sort === 'popular') {
      sorted.sort((left, right) => right.usageCount - left.usageCount || compareExpertCatalog(left, right));
    } else if (sort === 'latest') {
      sorted.sort((left, right) => compareExpertLatest(left, right) || compareExpertCatalog(left, right));
    } else {
      sorted.sort((left, right) => (
        (divisionOrder.get(bareExpertDivisionCode(left.divisionCode)) ?? Number.MAX_SAFE_INTEGER)
        - (divisionOrder.get(bareExpertDivisionCode(right.divisionCode)) ?? Number.MAX_SAFE_INTEGER)
        || compareExpertCatalog(left, right)
      ));
    }
    return sorted;
  }, [division, divisionOrder, experts, query, sort]);

  // A team carries no division of its own; the chip narrows a team to the
  // teams that actually staff someone from that division.
  const visibleTeams = useMemo(() => {
    const rows = teams.filter((team) => {
      const inDivision = division === ''
        || (team.divisionCode !== null && team.divisionCode !== ''
          ? bareExpertDivisionCode(team.divisionCode) === division
          : team.members.some(
            (member) => bareExpertDivisionCode(expertBySlug.get(member.expertSlug)?.divisionCode ?? '') === division,
          ));
      return inDivision && expertsPreviewMatchesQuery(query, team.name, team.description, team.teamId, ...team.tags);
    });
    const sorted = [...rows];
    sorted.sort((left, right) => (
      sort === 'latest' ? left.teamId.localeCompare(right.teamId) : left.name.localeCompare(right.name)
    ));
    return sorted;
  }, [division, expertBySlug, query, sort, teams]);

  const hasFilter = division !== '' || debouncedQuery !== '';
  // An empty catalog (no divisions and no experts) is an initialization
  // state, not a failed query.
  const catalogEmpty = divisions.length === 0 && (experts?.length ?? 0) === 0;
  const clearFilters = useCallback((): void => {
    setDivision('');
    setSearchQuery('');
  }, []);
  const retryReload = useCallback((): void => {
    setReloadNonce((nonce) => nonce + 1);
  }, []);
  const openCollectionExpert = useCallback((slug: string): void => {
    const expert = expertBySlug.get(slug);
    if (expert !== undefined) onOpenExpert(expert);
  }, [expertBySlug, onOpenExpert]);
  const sortLabel = (value: ExpertsPreviewSort): string => (
    value === 'popular'
      ? messages.previewSortPopular
      : value === 'latest' ? messages.previewSortLatest : messages.previewSortComprehensive
  );

  return (
    <div className="ea-experts-panel-body ea-experts-preview-catalog">
      <div className="ea-experts-preview-tools">
        <label className="ea-search-field ea-experts-preview-search">
          <input
            type="search"
            value={searchQuery}
            placeholder={messages.previewSearchPlaceholder}
            aria-label={messages.previewSearchPlaceholder}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery ? (
            <button type="button" aria-label={messages.previewSearchClear} onClick={() => setSearchQuery('')}>×</button>
          ) : null}
        </label>
      </div>
      {collections.length === 0 ? null : (
        <PreviewCollectionShelf
          collections={collections}
          locale={locale}
          messages={messages}
          expertBySlug={expertBySlug}
          onOpenExpertBySlug={openCollectionExpert}
        />
      )}
      <section className="ea-experts-preview-section" aria-label={messages.previewSectionLabel}>
        <div className="ea-experts-preview-view-row">
          <div className="ea-experts-preview-view-tabs" role="tablist" aria-label={messages.previewViewLabel}>
            {EXPERTS_PREVIEW_VIEWS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={view === tab}
                className={`ea-experts-preview-view-tab${view === tab ? ' is-active' : ''}`}
                data-view={tab}
                onClick={() => { setView(tab); }}
              >
                {tab === 'experts' ? <PreviewExpertsIcon size={16} /> : <PreviewTeamsIcon size={16} />}
                {tab === 'experts' ? messages.expertsTab : messages.teams}
              </button>
            ))}
          </div>
          <div className="ea-experts-preview-sort" role="tablist" aria-label={messages.previewSortLabel}>
            {EXPERTS_PREVIEW_SORTS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={sort === tab}
                className="ea-experts-preview-sort-tab"
                data-sort={tab}
                onClick={() => { setSort(tab); }}
              >
                {sortLabel(tab)}
              </button>
            ))}
          </div>
        </div>
        <div className="ea-experts-preview-categories" role="group" aria-label={messages.previewCategoriesLabel}>
          <button
            type="button"
            aria-pressed={division === ''}
            className={`ea-experts-preview-category${division === '' ? ' is-active' : ''}`}
            onClick={() => { setDivision(''); }}
          >
            {messages.previewCategoryAll}
          </button>
          {divisions.map((row) => {
            const code = bareExpertDivisionCode(row.code);
            return (
              <button
                key={row.code}
                type="button"
                aria-pressed={division === code}
                className={`ea-experts-preview-category${division === code ? ' is-active' : ''}`}
                data-division-filter={code}
                onClick={() => { setDivision(division === code ? '' : code); }}
              >
                {divisionDisplayName(row, locale)}
              </button>
            );
          })}
        </div>
        {error !== null ? (
          <PreviewStatePanel
            alert
            title={messages.loadFailed}
            description={issueMessage(error, messages)}
            action={<button className="ea-button" type="button" onClick={retryReload}>{messages.retry}</button>}
          />
        ) : loading && experts === null ? (
          <PreviewCatalogSkeleton label={messages.loading} />
        ) : view === 'experts' ? (
          visibleExperts.length === 0 ? (
            <PreviewStatePanel
              icon={<PreviewSearchIcon size={28} />}
              title={catalogEmpty && !hasFilter ? messages.previewEmptyCatalogTitle : messages.previewEmptyTitle}
              description={catalogEmpty && !hasFilter ? messages.previewEmptyCatalogDetail : messages.previewEmptyDetail}
              action={hasFilter ? (
                <button className="ea-button" type="button" onClick={clearFilters}>{messages.resetFilters}</button>
              ) : (
                <button className="ea-button" type="button" onClick={retryReload}>{messages.retry}</button>
              )}
            />
          ) : (
            <div className="ea-experts-preview-grid" data-experts-grid="">
              {visibleExperts.map((expert) => (
                <PreviewExpertCard
                  key={expert.slug}
                  expert={expert}
                  divisionName={divisionName}
                  divisionLabel={expertDivisionLabel(expert.divisionCode, divisions, messages, locale)}
                  messages={messages}
                  locale={locale}
                  onOpen={() => { onOpenExpert(expert); }}
                />
              ))}
            </div>
          )
        ) : visibleTeams.length === 0 ? (
          <PreviewStatePanel
            icon={<PreviewTeamsIcon size={28} />}
            title={messages.previewEmptyTeamsTitle}
            description={messages.previewEmptyTeamsDetail}
            {...(hasFilter ? {
              action: <button className="ea-button" type="button" onClick={clearFilters}>{messages.resetFilters}</button>,
            } : {})}
          />
        ) : (
          <div className="ea-experts-preview-grid" data-teams-grid="">
            {visibleTeams.map((team) => (
              <PreviewTeamCard
                key={team.teamId}
                team={team}
                categoryLabel={team.divisionCode === null || team.divisionCode === ''
                  ? messages.previewCrossDivision
                  : (divisionName(team.divisionCode) || messages.unknownDivision)}
                messages={messages}
                {...(uploadPort === undefined ? {} : { uploadPort })}
                onOpen={() => { onOpenTeam(team); }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Featured shelves are managed in one table; creation and editing share a drawer. */
function FeaturedExpertsPanel({ shelves, loading, error, messages, onRetry, onImportPublic, onAdd, onEdit, onDelete }: {
  readonly shelves: readonly EnterpriseExpertShelf[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: ExpertsMessages;
  readonly onRetry: () => void;
  readonly onImportPublic: () => void;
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
        <button className="ea-button" type="button" onClick={onImportPublic}>{messages.importFromPublicMarket}</button>
        <button className="ea-button is-primary" type="button" aria-label={messages.addFeaturedExpert} onClick={onAdd}>+ {messages.addFeaturedExpert}</button>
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
      )}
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

/**
 * Full division administration over the merged catalog/tenant category
 * view: search/status filtering, create/edit, per-row enable/disable,
 * sibling move, delete (platform divisions delete as a tenant-scoped
 * archived override), and jump-to-category-filtered expert list.
 */
function CategoriesPanel({ service, messages, locale, refreshKey, onImportedPublic, onOpenCategoryTemplate, onChanged, onViewExperts }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly refreshKey: number;
  readonly onImportedPublic: () => void;
  readonly onOpenCategoryTemplate: () => void;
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
  }, [refreshKey, revision, service]);

  const errorText = issueMessage(error, messages);
  const runMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      await action();
      setDialog(null);
      setPendingDelete(null);
      showSuccessToast(success);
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
  const displayName = (row: EnterpriseExpertDivisionCategory): string => divisionDisplayName(row, locale);

  return (
    <div className="ea-experts-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-experts-panel-title">
          <h3>{messages.categoriesTab}</h3>
          <p>{messages.categoriesHint}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={busy} onClick={onOpenCategoryTemplate}>{messages.importCategoryTemplate}</button>
        <button className="ea-button" type="button" disabled={busy} onClick={onImportedPublic}>{messages.importFromPublicMarket}</button>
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
                        <DropdownMenu
                          label={messages.moreActions}
                          disabled={busy}
                          items={[
                            {
                              id: 'status',
                              label: row.status === 'active' ? messages.disableCategory : messages.enableCategory,
                              disabled: busy,
                              onSelect: () => toggleStatus(row),
                            },
                            { id: 'delete-category', label: messages.deleteCategory, danger: true, disabled: busy, onSelect: () => { setFormError(null); setPendingDelete(row); } },
                          ]}
                        />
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
    if (values.name.trim().length === 0) { setLocalError(messages.divisionRequired); return; }
    const sortOrder = values.sortOrder.trim();
    if (sortOrder.length > 0 && !/^[0-9]+$/u.test(sortOrder)) { setLocalError(messages.invalidCategorySortOrder); return; }
    onSubmit({
      ...values,
      code: editing ? values.code : generateEntityCode(values.name, { fallback: 'division', maxBaseLength: 40 }),
    });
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
      showErrorToast(issueMessage({ reason }, messages));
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

function ExpertFeaturedShelfFormDialog({ shelf, locale, expertOptions, expertOptionsError, expertOptionsLoading, messages, busy, error, roleOptionsPort, onRetryExpertOptions, onClose, onSubmit }: {
  readonly shelf: EnterpriseExpertShelf | null;
  readonly locale: ExpertsLocale;
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly expertOptionsLoading: boolean;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onRetryExpertOptions?: () => void;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertShelfUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = shelf !== null;
  const [pickerOpen, setPickerOpen] = useState(false);
  useDialogFocus(!pickerOpen, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const [shelfCode, setShelfCode] = useState(shelf?.shelfCode ?? '');
  const [kind, setKind] = useState<'item' | 'collection'>(shelf?.kind ?? 'collection');
  const [title, setTitle] = useState(shelf?.title ?? '');
  const [description, setDescription] = useState(shelf?.description ?? '');
  const [artworkUrl, setArtworkUrl] = useState(shelf?.artworkUrl ?? '');
  const [sortOrder, setSortOrder] = useState(shelf !== null ? String(shelf.sortOrder) : '');
  const [visibility, setVisibility] = useState(shelf?.visibility ?? 'organization');
  const [allowedRoleCodes, setAllowedRoleCodes] = useState<readonly string[]>(shelf?.allowedRoleCodes ?? []);
  const [roleVisibilityMode, setRoleVisibilityMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(shelf?.allowedRoleCodes));
  const [members, setMembers] = useState<readonly EnterpriseExpertShelfMemberCommand[]>(() =>
    shelf !== null ? [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder).map((item, sortOrder) => ({
      itemKey: item.itemKey,
      sortOrder,
      installWithCollection: item.installWithCollection,
    })) : []);
  const [formError, setFormError] = useState<string | null>(null);
  const expertByAgentId = useMemo(
    () => new Map((expertOptions ?? []).map((expert) => [expert.agentId, expert] as const)),
    [expertOptions],
  );
  const pickerItems = useMemo<readonly AgentSelectionItem[]>(() => (expertOptions ?? []).map((expert) => ({
    key: expert.agentId,
    name: expertLocalizedName(expert, locale),
    description: `${expert.slug} · ${expert.agentId}`,
    searchText: [expert.name, expert.nameEn, expert.description, expert.descriptionEn, expert.slug].filter(Boolean).join(' '),
  })), [expertOptions, locale]);
  const pickerLabels = expertSelectionLabels(messages);
  const singleMemberShelf = kind === 'item';
  useEffect(() => {
    setMembers((current) => current.slice(0, singleMemberShelf ? 1 : ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS));
  }, [singleMemberShelf]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^collection-[a-z][a-z0-9-]{0,63}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0) { setFormError(messages.requiredShelfMember); return; }
    if (singleMemberShelf && (members.length !== 1 || members[0]?.itemKey.length === 0)) { setFormError(messages.itemShelfSingleMember); return; }
    if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    onSubmit({
      ...(editing && shelf !== null ? { shelfCode: code, previousShelfCode: shelf.shelfCode } : {}),
      kind,
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(artworkUrl.trim().length > 0 ? { artworkUrl: artworkUrl.trim() } : {}),
      ...(sortOrder.trim().length > 0 ? { sortOrder: Number(sortOrder.trim()) } : {}),
      visibility,
      allowedRoleCodes: roleVisibilityCodesForMode(roleVisibilityMode, allowedRoleCodes),
      members: members.map((member, index) => ({ ...member, sortOrder: index })),
    });
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy && !pickerOpen) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-hidden={pickerOpen || undefined} inert={pickerOpen}>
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
              <details className="ea-drawer-advanced">
                <summary>{messages.shelfAdvancedSettings}</summary>
                <p className="ea-drawer-hint">{messages.shelfCodeAutoHint}</p>
              </details>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.shelfTitle}</span>
              <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
            </label>
            {editing ? (
              <label className="ea-form-field">
                <span>{messages.shelfCode}</span>
                <input value={shelfCode} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
                <small>{messages.shelfCodeEditHint}</small>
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
            <RoleVisibilityField
              mode={roleVisibilityMode}
              codes={allowedRoleCodes}
              busy={busy}
              labels={expertsRoleVisibilityLabels(messages)}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(mode, codes) => { setFormError(null); setRoleVisibilityMode(mode); setAllowedRoleCodes(codes); }}
            />
            <h3 id={`${titleId}-members`}>{messages.shelfMembersTitle}</h3>
            <div className="ea-experts-member-picker-row">
              <button className="ea-button" type="button" aria-label={messages.featuredSelectExperts} aria-describedby={`${titleId}-members`} disabled={busy || (members.length >= ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS && !singleMemberShelf)} onClick={() => { setFormError(null); setPickerOpen(true); void onRetryExpertOptions?.(); }}>
                {members.length > 0 && !singleMemberShelf ? `${messages.featuredSelectExperts}（${members.length}/${ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS}）` : messages.featuredSelectExperts}
              </button>
              {members.length > 0 ? <button className="ea-text-button" type="button" disabled={busy} onClick={() => { setFormError(null); setMembers([]); }}>{formatMessage(messages.clearSelectedExperts, { count: members.length })}</button> : null}
            </div>
            {members.map((member) => {
              const expert = expertByAgentId.get(member.itemKey);
              const name = expert === undefined ? member.itemKey : expertLocalizedName(expert, locale);
              const unavailable = expertOptions === null && expertOptionsError.length > 0;
              return (
                <div className="ea-experts-member-row ea-experts-selected-member" key={member.itemKey}>
                  <div className="ea-experts-selected-member-identity">
                    {expert !== undefined ? <ExpertAvatar expert={expert} /> : null}
                    <span>
                      <strong>{expert !== undefined ? name : unavailable ? expertOptionsError : expertOptionsLoading && (editing || pickerOpen) ? messages.expertOptionsLoading : name}</strong>
                      {expert !== undefined ? <small>{member.itemKey}</small> : null}
                    </span>
                  </div>
                  <button className="ea-text-button" type="button" disabled={busy} aria-label={formatMessage(messages.removeSelectedExpert, { name })} onClick={() => { setFormError(null); setMembers((current) => current.filter((entry) => entry.itemKey !== member.itemKey)); }}>{messages.deleteCategory}</button>
                  <label className="ea-form-field">
                    <input
                      type="checkbox"
                      checked={member.installWithCollection}
                      disabled={busy}
                      onChange={(event) => { const checked = event.currentTarget.checked; setFormError(null); setMembers((current) => current.map((entry) => (entry.itemKey === member.itemKey ? { ...entry, installWithCollection: checked } : entry))); }}
                    /> {messages.shelfInstallWithCollection}
                  </label>
                </div>
              );
            })}
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : editing ? messages.saveFeaturedShelf : messages.createFeaturedShelf}</button>
          </footer>
        </form>
      </section>
      {pickerOpen ? (
        <div className="ea-experts-picker-layer">
        <AgentSelectionDialog
          key="featured-expert-picker"
          title={editing ? messages.featuredPickerTitle : messages.selectFeaturedExpertsTitle}
          items={pickerItems}
          selectedKeys={members.map((member) => member.itemKey)}
          labels={pickerLabels}
          multiple={!singleMemberShelf}
          maxSelected={singleMemberShelf ? 1 : ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS}
          loading={expertOptions === null && expertOptionsError.length === 0}
          loadError={expertOptionsError}
          error={combinedError}
          busy={busy}
          summary={(count) => formatMessage(messages.featuredSelectedCount, { count })}
          renderLeading={(item) => {
            const expert = expertByAgentId.get(item.key);
            return expert === undefined ? null : <ExpertAvatar expert={expert} />;
          }}
          {...(onRetryExpertOptions !== undefined ? { onRetry: onRetryExpertOptions } : {})}
          onClose={() => { if (!busy) setPickerOpen(false); }}
          onConfirm={(selectedIds) => {
            setFormError(null);
            setMembers(selectedIds.filter((itemKey) => expertByAgentId.has(itemKey)).flatMap((itemKey) => {
              const existing = members.find((member) => member.itemKey === itemKey);
              return [existing ?? { itemKey, sortOrder: members.length, installWithCollection: true }];
            }));
            setPickerOpen(false);
          }}
        />
        </div>
      ) : null}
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
