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
  ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS,
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsListQuery,
  type EnterpriseAdminSkillsPage,
  type EnterpriseAdminSkillsService,
  type EnterpriseSkillArtifact,
  type EnterpriseSkillArtifactSourceInput,
  type EnterpriseSkillArtifactStatus,
  type EnterpriseFeaturedShelf,
  type EnterpriseFeaturedShelfMember,
  type EnterpriseFeaturedShelfMemberCommand,
  type EnterpriseFeaturedShelfUpsertCommand,
  type EnterpriseMarketplaceSkill,
  type EnterpriseSkillCapability,
  type EnterpriseSkillCapabilityCreateCommand,
  type EnterpriseSkillCapabilityRiskLevel,
  type EnterpriseSkillCapabilityUpdateCommand,
  type EnterpriseSkillCategory,
  type EnterpriseSkillCategoryCreateCommand,
  type EnterpriseSkillCategoryMoveDirection,
  type EnterpriseSkillCategoryType,
  type EnterpriseSkillCategoryUpdateCommand,
  type EnterpriseSkillInvocationKind,
  type EnterpriseSkillPackage,
  type EnterpriseSkillPackageSummary,
  type EnterpriseSkillPackageCreateCommand,
  type EnterpriseSkillPackageStatus,
  type EnterpriseSkillPackageUpdateCommand,
  type EnterpriseSkillPackageVisibility,
  type EnterpriseUploadedSkillArchive,
} from '../services/enterpriseAdminSkillsService.ts';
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
import { messagesFor, type SkillsLocale, type SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import { SkillPickerDialog, type SkillPickerItem } from '../components/SkillPickerDialog.tsx';
import { SkillArtifactFields } from '../components/SkillArtifactFields.tsx';
import { SkillImportDialog } from '../components/SkillImportDialog.tsx';
import { PublicSkillMarketDialog } from '../components/PublicSkillMarketDialog.tsx';
import { PublicCategoryMarketDialog } from '../components/PublicCategoryMarketDialog.tsx';
import { PublicFeaturedShelfMarketDialog } from '../components/PublicFeaturedShelfMarketDialog.tsx';
import { SkillArtifactSourceTabs } from '../components/SkillArtifactSourceTabs.tsx';
import { useDialogFocus } from '../components/useDialogFocus.ts';
import { inspectSkillArchive } from '../skillZipArchive.ts';
import {
  EMPTY_ARTIFACT_SOURCE_DRAFTS,
  EMPTY_ARTIFACT_VALUES,
  DRIVE_URI_PATTERN,
  artifactFormValuesFromArtifact,
  artifactSourcesFromDrafts,
  artifactCommandFromValues,
  artifactSourceKindLabel,
  artifactValidationError,
  formatByteSize,
  type ArtifactFormValues,
  type ArtifactSourceDrafts,
} from '../skillsArtifactForm.ts';
import './skills.css';

export { formatMessage } from '../formatMessage.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface AdminSkillsPageProps {
  readonly service: EnterpriseAdminSkillsService;
  readonly locale: SkillsLocale;
  /** IAM role directory for the visibility pickers; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  /** Drive directory for the artifact source pickers; absent disables picking. */
  readonly drivePickerPort?: DrivePickerPort;
  /** sdkwork-drive client uploader; the ZIP archive is uploaded directly to Drive. */
  readonly uploadPort?: DriveUploadPort;
}

export type SkillsMessageIssue = { readonly key: keyof SkillsMessages } | { readonly reason: unknown };

export function skillsFailure(reason: unknown, messages: SkillsMessages): string {
  if (reason instanceof EnterpriseAdminSkillsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminSkillsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_SCOPE_REQUIRED: messages.organizationScopeRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationScopeRequired,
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

function roleVisibilityBadgeLabel(codes: readonly string[], messages: SkillsMessages): string {
  return codes.length === 0
    ? messages.visibleToAllRoles
    : formatMessage(messages.roleVisibilityRestrictedCount, { count: codes.length });
}

/**
 * Maps this catalog's copy onto the shared picker's label contract. The
 * picker chrome (select/confirm/search/remove) comes from the shared pc-ui
 * catalog; only the domain copy above stays here.
 */
function skillsRoleVisibilityLabels(messages: SkillsMessages): RoleVisibilityLabels {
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

/** ZIP archives are downloadable whether stored by the upload API or uploaded to Drive. */
function artifactDownloadMode(
  source: EnterpriseSkillArtifactSourceInput,
  uploadPort?: DriveUploadPort,
): 'blob' | 'drive' | null {
  if (source.kind === 'upload') return 'blob';
  if (source.kind === 'drive_file' && uploadPort?.resolveDownloadUrl !== undefined) return 'drive';
  return null;
}

function artifactDownloadFileName(skillPackage: EnterpriseSkillPackage, artifact: EnterpriseSkillArtifact): string {
  const stem = `${skillPackage.code || skillPackage.name || 'skill'}-${artifact.versionLabel}`
    .replace(/[^A-Za-z0-9._-]+/gu, '-')
    .replace(/^-+|-+$/gu, '');
  return `${stem.length > 0 ? stem : `artifact-${artifact.id}`}.zip`;
}

function triggerArchiveBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Stable avatar hue for one skill, hashed from its package key so the same
 * skill always renders in the same tint while different skills get
 * independent tints; the glyph is the skill's own name initial.
 */
export function skillAvatarHue(seed: string): number {
  let hash = 5381;
  for (let index = 0; index < seed.length; index += 1) {
    hash = ((hash << 5) + hash + seed.charCodeAt(index)) >>> 0;
  }
  return hash % 360;
}

/**
 * The client storefront tile glyph: the first two characters of the skill
 * name (mirrors the member client's `skillInitials`), so a preview card reads
 * exactly like the card members see.
 */
export function skillStorefrontInitials(name: string): string {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
}

/**
 * Stable storefront tile tone for a skill name: a pure hash of the name onto
 * one of six theme washes (mirrors the member client's `iconTone`), so the
 * same skill keeps its color across reloads and pages.
 */
export function skillStorefrontTone(name: string): number {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}

const DECIMAL_DIGITS_PATTERN = /^\d+$/u;

function decimalCount(value: string): bigint {
  return DECIMAL_DIGITS_PATTERN.test(value) ? BigInt(value) : 0n;
}

/**
 * Compact display of a served install count (an int64 decimal string):
 * formatted from the exact `bigint` value, never round-tripped through
 * `Number`, so large counts keep every digit the server sent.
 */
export function formatStorefrontCount(value: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(decimalCount(value));
  } catch {
    return value;
  }
}

/** Descending comparison of two decimal-string counters without `Number` rounding. */
function compareDecimalStringDesc(left: string, right: string): number {
  const a = decimalCount(left);
  const b = decimalCount(right);
  return a === b ? 0 : a > b ? -1 : 1;
}

/** One skill's independent identity tile beside its name. */
export function SkillAvatar({ skillPackage }: {
  readonly skillPackage: Pick<EnterpriseSkillPackage, 'packageKey' | 'code' | 'name'>;
}) {
  const style = { '--ea-skill-avatar-hue': String(skillAvatarHue(`${skillPackage.packageKey}:${skillPackage.code}`)) } as CSSProperties;
  const initial = Array.from(skillPackage.name.trim())[0];
  return (
    <span className="ea-skills-avatar" data-skill-package-key={skillPackage.packageKey} style={style} aria-hidden="true">
      <span className="ea-skills-avatar-glyph">{initial === undefined ? '?' : initial.toUpperCase()}</span>
    </span>
  );
}

/**
 * Top-level skill-management surfaces, mirroring the documented console IA:
 * client preview, the skill list, featured skills, categories,
 * distribution policies, and member custom skills.
 */
type SkillsTopTab = 'preview' | 'list' | 'featured' | 'categories' | 'policies' | 'memberCustom';
const SKILLS_TOP_TABS: readonly SkillsTopTab[] = [
  'preview',
  'list',
  'featured',
  'categories',
  'policies',
  'memberCustom',
];

type SkillsNotice =
  | 'enabledSuccess'
  | 'disabledSuccess'
  | 'deletedSuccess'
  | 'createdSuccess'
  | 'updatedSuccess'
  | 'createArtifactSuccess'
  | 'editArtifactSuccess'
  | 'createdCapabilitySuccess'
  | 'updatedCapabilitySuccess'
  | 'createdShelfSuccess'
  | 'updatedShelfSuccess'
  | 'deletedShelfSuccess'
  | 'visibilitySavedSuccess'
  | 'removedFeaturedSuccess'
  | 'addedFeaturedSuccess'
  | 'reorderedFeaturedSuccess'
  | 'createdCategorySuccess'
  | 'updatedCategorySuccess'
  | 'deletedCategorySuccess'
  | 'movedCategorySuccess';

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
  | { readonly target: 'categories'; readonly status: 'active' | 'disabled' }
  | null;

type CategoryDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly category: EnterpriseSkillCategory }
  | null;

/** Parses the `key=value; key=value` attributes field; malformed segments are dropped. */
function parseCategoryAttributes(value: string): Record<string, string> | undefined {
  const attributes: Record<string, string> = {};
  for (const segment of value.split(';')) {
    const trimmed = segment.trim();
    if (trimmed.length === 0) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const entry = trimmed.slice(separator + 1).trim();
    if (key.length > 0 && entry.length > 0) attributes[key] = entry;
  }
  return Object.keys(attributes).length > 0 ? attributes : undefined;
}

interface CategoryFormValues {
  readonly code: string;
  readonly name: string;
  readonly categoryType: EnterpriseSkillCategoryType;
  readonly description: string;
  readonly parentId: string;
  readonly sortWeight: string;
  readonly iconRef: string;
  readonly tags: readonly string[];
  readonly permissionCode: string;
  readonly attributes: string;
  readonly visible: boolean;
  readonly active: boolean;
}



export function AdminSkillsPage({ service, locale, roleOptionsPort, drivePickerPort, uploadPort }: AdminSkillsPageProps) {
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
  const [summary, setSummary] = useState<EnterpriseSkillPackageSummary | null>(null);
  const [summaryError, setSummaryError] = useState<SkillsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [publishedPackageIds, setPublishedPackageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [publicationsError, setPublicationsError] = useState<SkillsMessageIssue | null>(null);
  const [categories, setCategories] = useState<readonly EnterpriseSkillCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<SkillsMessageIssue | null>(null);
  const [categoryDialog, setCategoryDialog] = useState<CategoryDialogState>(null);
  const [pendingCategoryDelete, setPendingCategoryDelete] = useState<EnterpriseSkillCategory | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [detailPackage, setDetailPackage] = useState<EnterpriseSkillPackage | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseSkillPackage | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [packageDialog, setPackageDialog] = useState<PackageDialogState>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [publicImportOpen, setPublicImportOpen] = useState(false);
  const [publicCategoryOpen, setPublicCategoryOpen] = useState(false);
  const [categoryTemplateOpen, setCategoryTemplateOpen] = useState(false);
  const [dataTemplateOpen, setDataTemplateOpen] = useState(false);
  const [publicFeaturedOpen, setPublicFeaturedOpen] = useState(false);
  const [importPrefill, setImportPrefill] = useState<EnterpriseUploadedSkillArchive | null>(null);
  const [rolesTarget, setRolesTarget] = useState<EnterpriseSkillPackage | null>(null);
  const [publishTarget, setPublishTarget] = useState<EnterpriseSkillPackage | null>(null);
  const [classificationTarget, setClassificationTarget] = useState<EnterpriseSkillPackage | null>(null);
  const [capabilityDialog, setCapabilityDialog] = useState<CapabilityDialogState>(null);
  const [shelfDialog, setShelfDialog] = useState<ShelfDialogState>(null);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [pendingBulk, setPendingBulk] = useState<BulkConfirmState>(null);
  const [selectedPackageIds, setSelectedPackageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [packageBulkBusy, setPackageBulkBusy] = useState(false);
  const packageSelectAllRef = useRef<HTMLInputElement>(null);
  const [artifactFor, setArtifactFor] = useState<EnterpriseSkillPackage | null>(null);
  const [artifactEditTarget, setArtifactEditTarget] = useState<{
    readonly skillPackage: EnterpriseSkillPackage;
    readonly artifactId?: string;
  } | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [artifactDownloadBusy, setArtifactDownloadBusy] = useState<string | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const [activeTopTab, setActiveTopTab] = useState<SkillsTopTab>('list');
  const [previewVisited, setPreviewVisited] = useState(false);
  const selectTopTab = (tab: SkillsTopTab): void => {
    if (tab === 'preview') setPreviewVisited(true);
    setActiveTopTab(tab);
  };
  const [featuredShelves, setFeaturedShelves] = useState<readonly EnterpriseFeaturedShelf[]>([]);
  const [featuredShelvesLoading, setFeaturedShelvesLoading] = useState(false);
  const [featuredShelvesError, setFeaturedShelvesError] = useState<SkillsMessageIssue | null>(null);
  const [featuredRevision, setFeaturedRevision] = useState(0);
  const featuredLoadedRevision = useRef<number | null>(null);
  const [featuredPickerOpen, setFeaturedPickerOpen] = useState(false);
  const [pendingFeaturedRemove, setPendingFeaturedRemove] = useState<{
    readonly shelf: EnterpriseFeaturedShelf;
    readonly member: EnterpriseFeaturedShelfMember;
    readonly label: string;
  } | null>(null);
  const [skillOptions, setSkillOptions] = useState<readonly EnterpriseSkillPackage[] | null>(null);
  const skillOptionsRef = useRef<readonly EnterpriseSkillPackage[] | null>(null);
  const skillOptionsInFlight = useRef<Promise<void> | null>(null);
  const [skillOptionsLoading, setSkillOptionsLoading] = useState(false);
  const [skillOptionsError, setSkillOptionsError] = useState<SkillsMessageIssue | null>(null);
  const skillOptionsRequest = useRef(0);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const categoriesErrorMessage = issueMessage(categoriesError, messages);
  const publicationsErrorMessage = issueMessage(publicationsError, messages);
  const packages = result?.items ?? [];
  const selectedPackages = packages.filter((entry) => selectedPackageIds.has(entry.id));
  const allPackagesSelected = packages.length > 0 && packages.every((entry) => selectedPackageIds.has(entry.id));
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const activeCategories = useMemo(
    () => categories.filter((category) => category.active && category.visible).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );
  const categoryName = useCallback(
    (code: string): string => (code ? categories.find((category) => category.code === code)?.name ?? code : messages.uncategorized),
    [categories, messages.uncategorized],
  );
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const reloadFeaturedShelves = useCallback((): void => setFeaturedRevision((value) => value + 1), []);
  /** Drops the pickable-package catalogue and cancels any read already in flight. */
  const invalidateSkillOptions = useCallback((): void => {
    skillOptionsRequest.current += 1;
    skillOptionsInFlight.current = null;
    skillOptionsRef.current = null;
    setSkillOptions(null);
  }, []);
  // The featured strip is the first collection shelf by presentation order;
  // item shelves and later collections stay managed through the shelf manager.
  const primaryFeaturedShelf = useMemo(
    () => [...featuredShelves]
      .filter((shelf) => shelf.kind === 'collection')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.shelfCode.localeCompare(b.shelfCode))[0] ?? null,
    [featuredShelves],
  );
  const skillByPackageKey = useMemo(
    () => new Map((skillOptions ?? []).map((entry) => [entry.packageKey, entry] as const)),
    [skillOptions],
  );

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

  /**
   * Loads the whole pickable-package catalogue once per featured/preview
   * activation. `force` re-reads the server when the picker opens so skills
   * created, renamed, enabled, or deleted since the last read are reflected.
   */
  const loadSkillOptions = useCallback(async (force = false): Promise<void> => {
    if (!force && skillOptionsRef.current !== null) return;
    if (!force && skillOptionsInFlight.current !== null) return skillOptionsInFlight.current;
    const request = ++skillOptionsRequest.current;
    setSkillOptionsLoading(true);
    setSkillOptionsError(null);
    const load = (async (): Promise<void> => {
      try {
        const collected: EnterpriseSkillPackage[] = [];
        for (let page = 1; page <= 10; page += 1) {
          const next = await service.listPackages({ page, pageSize: 200 });
          collected.push(...next.items);
          if (collected.length >= next.total || next.items.length === 0) break;
        }
        if (request === skillOptionsRequest.current) {
          skillOptionsRef.current = collected;
          setSkillOptions(collected);
        }
      } catch (reason) {
        if (request === skillOptionsRequest.current) {
          setSkillOptionsError({ reason });
          skillOptionsRef.current = null;
          setSkillOptions(null);
        }
      } finally {
        if (request === skillOptionsRequest.current) setSkillOptionsLoading(false);
      }
    })();
    skillOptionsInFlight.current = load;
    const clear = (): void => {
      if (skillOptionsInFlight.current === load) skillOptionsInFlight.current = null;
    };
    void load.then(clear, clear);
    return load;
  }, [service]);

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
    void loadSkillOptions();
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
  }, [activeTopTab, featuredRevision, loadSkillOptions, service]);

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

  useEffect(() => {
    setSelectedPackageIds(new Set());
  }, [categoryCode, debouncedKeyword, page, pageSize, revision]);

  useEffect(() => {
    if (packageSelectAllRef.current !== null) {
      packageSelectAllRef.current.indeterminate = selectedPackages.length > 0 && !allPackagesSelected;
    }
  }, [allPackagesSelected, selectedPackages.length]);

  // Publication membership drives each row's publish/unpublish menu item and
  // reloads with the package list revision after every mutation.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setPublicationsError(null);
    void service.listPublicMarketSkillPublications(controller.signal).then((ids) => {
      if (current && !controller.signal.aborted) {
        setPublishedPackageIds((existing) => (
          existing.size === 0 && ids.length === 0 ? existing : new Set(ids)
        ));
      }
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) {
        setPublishedPackageIds((existing) => (existing.size === 0 ? existing : new Set()));
        setPublicationsError({ reason });
      }
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  // Header counters describe every package matching the current filters, not
  // just the rows on screen; the server aggregate is the single authority.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setSummary(null);
    setSummaryError(null);
    void service.retrievePackageSummary({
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

  const runStatus = async (skillPackage: EnterpriseSkillPackage, status: 'active' | 'disabled'): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await service.updatePackageStatus(skillPackage.id, status);
      showSuccessToast(messages[status === 'active' ? 'enabledSuccess' : 'disabledSuccess']);
      // The featured picker and member table resolve served packages from this
      // catalogue, so a status flip must not leave a stale projection behind.
      invalidateSkillOptions();
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setActionBusy(false);
    }
  };

  const togglePackageSelection = (id: string, checked: boolean): void => {
    setSelectedPackageIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePackagePageSelection = (checked: boolean): void => {
    setSelectedPackageIds((current) => {
      const next = new Set(current);
      for (const entry of packages) {
        if (checked) next.add(entry.id);
        else next.delete(entry.id);
      }
      return next;
    });
  };

  const runSelectedPackageStatus = async (status: 'active' | 'disabled'): Promise<void> => {
    if (packageBulkBusy || selectedPackages.length === 0) return;
    setPackageBulkBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const target of selectedPackages) {
        try {
          await service.updatePackageStatus(target.id, status);
          success += 1;
        } catch {
          failed += 1;
        }
      }
      if (success > 0) showSuccessToast(formatMessage(messages.bulkSelectedResult, { count: success }));
      if (failed > 0) {
        showErrorToast(messages.operationFailed, formatMessage(messages.bulkPartialFailure, { success, failed }));
      }
      setSelectedPackageIds(new Set());
      invalidateSkillOptions();
      refresh();
    } finally {
      setPackageBulkBusy(false);
    }
  };

  const runPublicMarketPublication = async (skillPackage: EnterpriseSkillPackage): Promise<void> => {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    const published = publishedPackageIds.has(skillPackage.id);
    try {
      if (published) {
        await service.unpublishSkillPackageFromPublicMarket(skillPackage.id);
        showSuccessToast(messages.unpublishedFromPublicMarketSuccess);
      } else {
        await service.publishSkillPackageToPublicMarket(skillPackage.id);
        showSuccessToast(messages.publishedToPublicMarketSuccess);
      }
      setPublishedPackageIds((current) => {
        const next = new Set(current);
        if (published) next.delete(skillPackage.id);
        else next.add(skillPackage.id);
        return next;
      });
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setActionBusy(false);
    }
  };

  const openPackageDialog = (next: PackageDialogState): void => {
    setPackageDialog(next);
  };

  const openCapabilityDialog = (next: CapabilityDialogState): void => {
    setCapabilityDialog(next);
  };

  const runFormMutation = async (
    action: () => Promise<void>,
    success: SkillsNotice,
    after?: () => void,
  ): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    try {
      await action();
      setPackageDialog(null);
      setImportPrefill(null);
      setRolesTarget(null);
      setPublishTarget(null);
      setClassificationTarget(null);
      setCapabilityDialog(null);
      setShelfDialog(null);
      setCategoryDialog(null);
      setPendingCategoryDelete(null);
      setVisibilityOpen(false);
      setPendingBulk(null);
      setArtifactFor(null);
      setArtifactEditTarget(null);
      showSuccessToast(messages[success]);
      after?.();
      // A created/renamed skill must be pickable (and resolvable) right away.
      invalidateSkillOptions();
      refresh();
      setCategoryRevision((value) => value + 1);
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setFormBusy(false);
    }
  };

  const submitPackageForm = (values: PackageFormValues, artifactUpdates: readonly PackageArtifactUpdate[] = []): void => {
    if (packageDialog === null) return;
    if (packageDialog.kind === 'create') {
      const baseArtifact = artifactCommandFromValues(values.artifact);
      const sourceCommands = values.sources.map((source) => ({
        ...baseArtifact,
        source,
      }));
      const command: EnterpriseSkillPackageCreateCommand = {
        skillKey: values.skillKey.trim(),
        code: values.code.trim(),
        displayName: values.displayName.trim(),
        status: values.status,
        visibility: values.visibility,
        featured: values.featured,
        tags: values.tags,
        allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
        ...(values.categories.length > 0 ? { categories: values.categories } : {}),
        ...(values.summary.trim().length > 0 ? { summary: values.summary.trim() } : {}),
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(values.sortWeight.trim().length > 0 ? { sortWeight: Number(values.sortWeight.trim()) } : {}),
        initialArtifact: sourceCommands[0] ?? baseArtifact,
      };
      void runFormMutation(async () => {
        const created = await service.createPackage(command);
        for (const extra of sourceCommands.slice(1)) {
          await service.createArtifact(created.id, extra);
        }
      }, 'createdSuccess');
      return;
    }
    const command: EnterpriseSkillPackageUpdateCommand = {
      displayName: values.displayName.trim(),
      status: values.status,
      visibility: values.visibility,
      featured: values.featured,
      tags: values.tags,
      allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
      categories: values.categories,
      ...(values.summary.trim().length > 0 ? { summary: values.summary.trim() } : {}),
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(values.sortWeight.trim().length > 0 ? { sortWeight: Number(values.sortWeight.trim()) } : {}),
    };
    const target = packageDialog.skillPackage;
    void runFormMutation(async () => {
      // Refresh artifact versions first so an active package can observe a
      // newly published artifact before the package update is validated.
      for (const update of artifactUpdates) {
        await service.updateArtifact(target.id, update.artifactId, update.command);
      }
      const updated = await service.updatePackage(target.id, command);
      // Activating a package may auto-publish a draft artifact, so the open
      // detail drawer must reload its artifact tab projection as well.
      if (artifactUpdates.length > 0 || (command.status === 'active' && target.status !== 'active')) {
        setDetailRevision((value) => value + 1);
      }
      setDetailPackage((current) => (current?.id === target.id ? updated : current));
    }, 'updatedSuccess');
  };

  /**
   * Uploads the picked ZIP straight to sdkwork-drive through the injected
   * Drive uploader (the server creates the signed upload URLs; bytes never
   * pass through the skills backend) and derives the descriptor the create
   * form needs from the bytes locally.
   */
  const uploadSkillArchiveFile = async (file: File): Promise<EnterpriseUploadedSkillArchive> => {
    if (uploadPort === undefined) throw new Error('Drive upload is unavailable');
    const archive = await file.arrayBuffer();
    const inspection = await inspectSkillArchive(archive);
    if (inspection === null) throw new Error('The archive contains no SKILL.md');
    const uploaded = await uploadPort.uploadAttachment({
      file,
      fileName: file.name,
      contentType: 'application/zip',
      appResourceType: 'skill-archive',
      appResourceId: `skill-archive:${crypto.randomUUID()}`,
      scene: 'skill-archive',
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
      skillFilePath: inspection.skillFilePath,
      name: inspection.name ?? null,
      description: inspection.description ?? null,
    };
  };

  const performArtifactDownload = async (
    skillPackage: EnterpriseSkillPackage,
    artifact: EnterpriseSkillArtifact,
  ): Promise<boolean> => {
    const source = artifact.source;
    if (source.kind === 'drive_file') {
      const resolveDownloadUrl = uploadPort?.resolveDownloadUrl;
      if (resolveDownloadUrl === undefined) return false;
      const url = await resolveDownloadUrl(source.driveUri);
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    if (source.kind === 'upload') {
      const archive = await service.downloadArtifact(skillPackage.id, artifact.id);
      triggerArchiveBlobDownload(archive, artifactDownloadFileName(skillPackage, artifact));
      return true;
    }
    return false;
  };

  const downloadSkillArtifact = async (
    skillPackage: EnterpriseSkillPackage,
    artifact: EnterpriseSkillArtifact,
  ): Promise<void> => {
    if (artifactDownloadBusy !== null) return;
    setArtifactDownloadBusy(`${skillPackage.id}:${artifact.id}`);
    try {
      const started = await performArtifactDownload(skillPackage, artifact);
      if (started) showSuccessToast(messages.artifactDownloadStarted);
      else showErrorToast(messages.artifactDownloadFailed, messages.artifactNotDownloadable);
    } catch (reason) {
      showErrorToast(messages.artifactDownloadFailed, issueMessage({ reason }, messages));
    } finally {
      setArtifactDownloadBusy(null);
    }
  };

  /** Row-level quick download: picks the newest uploaded (ZIP-backed) artifact version. */
  const downloadPackageArtifact = async (skillPackage: EnterpriseSkillPackage): Promise<void> => {
    if (artifactDownloadBusy !== null) return;
    setArtifactDownloadBusy(`${skillPackage.id}:list`);
    try {
      const artifacts = await service.listArtifacts(skillPackage.id);
      const candidate = artifacts.find((artifact) => artifactDownloadMode(artifact.source, uploadPort) !== null);
      if (candidate === undefined) {
        showErrorToast(messages.artifactDownloadFailed, messages.artifactNotDownloadable);
        return;
      }
      const started = await performArtifactDownload(skillPackage, candidate);
      if (started) showSuccessToast(messages.artifactDownloadStarted);
      else showErrorToast(messages.artifactDownloadFailed, messages.artifactNotDownloadable);
    } catch (reason) {
      showErrorToast(messages.artifactDownloadFailed, issueMessage({ reason }, messages));
    } finally {
      setArtifactDownloadBusy(null);
    }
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

  const submitArtifactEditForm = (artifactId: string, values: ArtifactFormValues): void => {
    if (artifactEditTarget === null) return;
    const target = artifactEditTarget.skillPackage;
    void runFormMutation(
      () => service.updateArtifact(target.id, artifactId, artifactCommandFromValues(values)).then(() => undefined),
      'editArtifactSuccess',
      () => setDetailRevision((value) => value + 1),
    );
  };

  const openShelfDialog = (next: ShelfDialogState): void => {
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

  const runFeaturedMutation = async (action: () => Promise<void>, success: SkillsNotice): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    try {
      await action();
      setFeaturedPickerOpen(false);
      setPendingFeaturedRemove(null);
      showSuccessToast(messages[success]);
      reloadFeaturedShelves();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setFormBusy(false);
    }
  };

  const shelfUpsertFromMembers = (
    shelf: EnterpriseFeaturedShelf,
    members: readonly EnterpriseFeaturedShelfMemberCommand[],
  ): EnterpriseFeaturedShelfUpsertCommand => ({
    shelfCode: shelf.shelfCode,
    kind: shelf.kind,
    title: shelf.title,
    ...(shelf.description.length > 0 ? { description: shelf.description } : {}),
    ...(shelf.artworkUrl !== null ? { artworkUrl: shelf.artworkUrl } : {}),
    sortOrder: shelf.sortOrder,
    visibility: shelf.visibility,
    allowedRoleCodes: shelf.allowedRoleCodes,
    members,
  });

  const memberCommand = (
    member: EnterpriseFeaturedShelfMember,
    sortOrder: number,
  ): EnterpriseFeaturedShelfMemberCommand => ({
    itemKey: member.itemKey,
    sortOrder,
    installWithCollection: member.installWithCollection,
    ...(member.displayName !== null ? { displayName: member.displayName } : {}),
    ...(member.displayDescription !== null ? { displayDescription: member.displayDescription } : {}),
  });

  const sortedMembers = (shelf: EnterpriseFeaturedShelf): readonly EnterpriseFeaturedShelfMember[] =>
    [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder);

  const submitFeaturedPicker = (selectedPackageKeys: readonly string[]): void => {
    const pickable = new Set((skillOptions ?? [])
      .filter((entry) => entry.status === 'active' && entry.packageKey.length > 0)
      .map((entry) => entry.packageKey));
    const existing = new Set((primaryFeaturedShelf?.items ?? []).map((member) => member.itemKey));
    // Keep the operator's click order, drop anything no longer pickable and
    // never append an already-featured member twice.
    const additions: string[] = [];
    for (const packageKey of selectedPackageKeys) {
      if (pickable.has(packageKey) && !existing.has(packageKey) && !additions.includes(packageKey)) {
        additions.push(packageKey);
      }
    }
    if (additions.length === 0) {
      showErrorToast(messages.operationFailed, issueMessage({ key: 'requiredShelfMember' }, messages));
      return;
    }
    if (primaryFeaturedShelf === null) {
      void runFeaturedMutation(
        () => service.upsertFeaturedShelf({
          shelfCode: 'featured-skills',
          kind: 'collection',
          title: messages.previewFeaturedTitle,
          visibility: 'organization',
          members: additions.map((itemKey, index) => ({ itemKey, sortOrder: index, installWithCollection: true })),
        }).then(() => undefined),
        'addedFeaturedSuccess',
      );
      return;
    }
    const shelf = primaryFeaturedShelf;
    const members = [
      ...sortedMembers(shelf).map((member, index) => memberCommand(member, index)),
      ...additions.map((itemKey, index) => ({
        itemKey,
        sortOrder: shelf.items.length + index,
        installWithCollection: true,
      })),
    ];
    void runFeaturedMutation(
      () => service.upsertFeaturedShelf(shelfUpsertFromMembers(shelf, members)).then(() => undefined),
      'addedFeaturedSuccess',
    );
  };

  const removeFeaturedMember = (): void => {
    if (pendingFeaturedRemove === null) return;
    const { shelf, member } = pendingFeaturedRemove;
    if (shelf.items.length <= 1) {
      void runFeaturedMutation(() => service.deleteFeaturedShelf(shelf.shelfCode), 'removedFeaturedSuccess');
      return;
    }
    const members = sortedMembers(shelf)
      .filter((entry) => entry.itemKey !== member.itemKey)
      .map((entry, index) => memberCommand(entry, index));
    void runFeaturedMutation(
      () => service.upsertFeaturedShelf(shelfUpsertFromMembers(shelf, members)).then(() => undefined),
      'removedFeaturedSuccess',
    );
  };

  const moveFeaturedMember = (shelf: EnterpriseFeaturedShelf, itemKey: string, direction: -1 | 1): void => {
    const members = sortedMembers(shelf);
    const from = members.findIndex((entry) => entry.itemKey === itemKey);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= members.length) return;
    const reordered = [...members];
    const [moved] = reordered.splice(from, 1);
    if (moved === undefined) return;
    reordered.splice(to, 0, moved);
    void runFeaturedMutation(
      () => service.upsertFeaturedShelf(
        shelfUpsertFromMembers(shelf, reordered.map((entry, index) => memberCommand(entry, index))),
      ).then(() => undefined),
      'reorderedFeaturedSuccess',
    );
  };

  const submitCategoryForm = (values: CategoryFormValues): void => {
    if (categoryDialog === null) return;
    const sortWeight = values.sortWeight.trim().length > 0 ? Number(values.sortWeight.trim()) : undefined;
    const attributes = parseCategoryAttributes(values.attributes);
    if (categoryDialog.kind === 'create') {
      const command: EnterpriseSkillCategoryCreateCommand = {
        code: values.code.trim(),
        name: values.name.trim(),
        categoryType: values.categoryType,
        tags: values.tags,
        visible: values.visible,
        status: values.active ? 1 : 0,
        ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
        ...(values.parentId.length > 0 ? { parentId: values.parentId } : {}),
        ...(sortWeight !== undefined ? { sortWeight } : {}),
        ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : {}),
        ...(values.permissionCode.trim().length > 0 ? { permissionCode: values.permissionCode.trim() } : {}),
        ...(attributes !== undefined ? { attributes } : {}),
      };
      void runFormMutation(() => service.createCategory(command).then(() => undefined), 'createdCategorySuccess');
      return;
    }
    const target = categoryDialog.category;
    const command: EnterpriseSkillCategoryUpdateCommand = {
      name: values.name.trim(),
      tags: values.tags,
      visible: values.visible,
      status: values.active ? 1 : 0,
      parentId: values.parentId.length > 0 ? values.parentId : null,
      iconRef: values.iconRef.trim().length > 0 ? values.iconRef.trim() : null,
      ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
      ...(sortWeight !== undefined ? { sortWeight } : {}),
      ...(values.permissionCode.trim().length > 0 ? { permissionCode: values.permissionCode.trim() } : {}),
      ...(attributes !== undefined ? { attributes } : {}),
    };
    void runFormMutation(() => service.updateCategory(target.id, command).then(() => undefined), 'updatedCategorySuccess');
  };

  const runCategoryMove = (category: EnterpriseSkillCategory, direction: EnterpriseSkillCategoryMoveDirection): void => {
    void runFormMutation(() => service.moveCategory(category.id, direction), 'movedCategorySuccess');
  };

  const runCategoryToggleStatus = (category: EnterpriseSkillCategory): void => {
    void runFormMutation(
      () => service.updateCategory(category.id, { status: category.active ? 0 : 1 }).then(() => undefined),
      'updatedCategorySuccess',
    );
  };

  const runSelectedCategoryStatus = async (
    targets: readonly EnterpriseSkillCategory[],
    status: 'active' | 'disabled',
  ): Promise<void> => {
    if (formBusy || targets.length === 0) return;
    setFormBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const category of targets) {
        try {
          await service.updateCategory(category.id, { status: status === 'active' ? 1 : 0 });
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

  const viewSkillsInCategory = (code: string): void => {
    setCategoryCode(code);
    setPage(1);
    setActiveTopTab('list');
  };

  const runBulkConfirm = (): void => {
    if (pendingBulk === null) return;
    const target = pendingBulk;
    void runFormMutation(async () => {
      const result = target.target === 'packages'
        ? await service.setPackagesStatus(target.status)
        : await service.setCategoriesStatus(target.status);
      showSuccessToast(formatMessage(messages.bulkResult, {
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
    try {
      await service.deletePackage(pendingDelete.id);
      showSuccessToast(messages.deletedSuccess);
      setPendingDelete(null);
      invalidateSkillOptions();
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
      setPendingDelete(null);
    } finally {
      setActionBusy(false);
    }
  };

  const topTabLabel = (tab: SkillsTopTab): string => {
    switch (tab) {
      case 'preview': return messages.clientPreviewTab;
      case 'list': return messages.skillListTab;
      case 'featured': return messages.featuredTab;
      case 'categories': return messages.categoriesTab;
      case 'policies': return messages.distributionPoliciesTab;
      case 'memberCustom': return messages.memberCustomSkillsTab;
    }
  };
  const filtersActive = debouncedKeyword.length > 0 || categoryCode.length > 0;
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
    { label: messages.active, value: summary?.active ?? null, hint: summaryMetricHint },
    { label: messages.disabled, value: summary?.disabled ?? null, hint: summaryMetricHint },
    { label: messages.featured, value: summary?.featured ?? null, hint: summaryMetricHint },
  ];

  return (
    <div className="ea-page-stack ea-skills-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {errorMessage ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {SKILLS_TOP_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-skills-toptab-${tab}`}
            className={`ea-tab${activeTopTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTopTab === tab ? 0 : -1}
            aria-selected={activeTopTab === tab}
            aria-controls={`ea-skills-toppanel-${tab}`}
            onClick={() => selectTopTab(tab)}
          >
            {topTabLabel(tab)}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {activeTopTab === 'list' ? (
            <>
              <button className="ea-button" type="button" onClick={() => setDataTemplateOpen(true)}>{messages.importDataTemplate}</button>
              <button className="ea-button" type="button" onClick={() => setPublicImportOpen(true)}>{messages.importFromPublicMarket}</button>
              <button className="ea-button is-primary" type="button" onClick={() => setImportOpen(true)}>+ {messages.createPackage}</button>
            </>
          ) : null}
        </div>
      </div>
      {activeTopTab === 'list' ? (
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
      {publicationsError !== null ? (
        <p className="ea-muted" role="status">
          {messages.publicationsLoadFailed} {publicationsErrorMessage}{' '}
          <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
        </p>
      ) : null}
      <section id="ea-skills-toppanel-list" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-list">
        <p className="ea-skills-manage-intro">{messages.skillsManageIntro}</p>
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
              {activeCategories.map((category) => (
                <option key={category.id} value={category.code}>
                  {category.parentId === null ? category.name : `— ${category.name}`}
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={() => openCapabilityDialog({ kind: 'manage' })}>{messages.manageCapabilities}</button>
          {categoriesErrorMessage ? (
            <button className="ea-button" type="button" onClick={() => setCategoryRevision((value) => value + 1)}>
              {messages.retryCategories}
            </button>
          ) : null}
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.refresh}</button>
        </div>
        {!loading && errorMessage === '' ? (
          <BulkSelectionBar
            selectedCount={selectedPackages.length}
            selectedLabel={formatMessage(messages.bulkSelectedCount, { count: selectedPackages.length })}
            enableAllLabel={messages.bulkEnablePackages}
            disableAllLabel={messages.bulkDisablePackages}
            enableSelectedLabel={messages.bulkEnableSelected}
            disableSelectedLabel={messages.bulkDisableSelected}
            busy={packageBulkBusy || actionBusy}
            onEnableAll={() => { setPendingBulk({ target: 'packages', status: 'active' }); }}
            onDisableAll={() => { setPendingBulk({ target: 'packages', status: 'disabled' }); }}
            onEnableSelected={() => void runSelectedPackageStatus('active')}
            onDisableSelected={() => void runSelectedPackageStatus('disabled')}
          />
        ) : null}
        <div className="ea-table-scroll">
          <table className="ea-table ea-skills-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th className="ea-check-cell">
                  <input
                    ref={packageSelectAllRef}
                    type="checkbox"
                    aria-label={messages.selectAllRows}
                    checked={allPackagesSelected}
                    disabled={loading || packages.length === 0 || packageBulkBusy}
                    onChange={(event) => togglePackagePageSelection(event.currentTarget.checked)}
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
              ) : packages.length > 0 ? packages.map((skillPackage) => (
                <tr key={skillPackage.id}>
                  <td className="ea-check-cell">
                    <input
                      type="checkbox"
                      aria-label={formatMessage(messages.selectRow, { name: skillPackage.name })}
                      checked={selectedPackageIds.has(skillPackage.id)}
                      disabled={packageBulkBusy}
                      onChange={(event) => togglePackageSelection(skillPackage.id, event.currentTarget.checked)}
                    />
                  </td>
                  <td>
                    <span className="ea-skills-identity">
                      <SkillAvatar skillPackage={skillPackage} />
                      <span className="ea-skills-name">
                        <button className="ea-text-button" type="button" onClick={() => setDetailPackage(skillPackage)}>
                          <strong>{skillPackage.name}</strong>
                        </button>
                        <small title={skillPackage.code}>{messages.code} {skillPackage.code}</small>
                      </span>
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
                  <td>{visibilityLabel(skillPackage.visibility, messages)}<br /><small>{roleVisibilityBadgeLabel(skillPackage.allowedRoleCodes, messages)}</small></td>
                  <td><time dateTime={skillPackage.updatedAt}>{formatDate(skillPackage.updatedAt, locale)}</time></td>
                  <td className="ea-action-cell">
                    {skillPackage.status === 'deleted' ? null : (
                      <>
                        <button type="button" onClick={() => setDetailPackage(skillPackage)}>{messages.open}</button>
                        <button type="button" disabled={actionBusy} onClick={() => openPackageDialog({ kind: 'edit', skillPackage })}>{messages.edit}</button>
                        <button type="button" disabled={actionBusy} onClick={() => { setRolesTarget(skillPackage); }}>{messages.setVisibleRoles}</button>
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
                        <DropdownMenu
                          label={messages.moreActions}
                          disabled={actionBusy}
                          items={[
                            {
                              id: 'status',
                              label: skillPackage.status === 'active' ? messages.disable : messages.enable,
                              disabled: actionBusy,
                              onSelect: () => { void runStatus(skillPackage, skillPackage.status === 'active' ? 'disabled' : 'active'); },
                            },
                            { id: 'edit-artifact', label: messages.editArtifact, disabled: actionBusy, onSelect: () => setArtifactEditTarget({ skillPackage }) },
                            { id: 'download-artifact', label: messages.downloadArtifact, disabled: actionBusy || artifactDownloadBusy !== null, onSelect: () => { void downloadPackageArtifact(skillPackage); } },
                            { id: 'classification', label: messages.classificationAndTags, disabled: actionBusy, onSelect: () => setClassificationTarget(skillPackage) },
                            { id: 'publish', label: messages.publishingSettings, disabled: actionBusy, onSelect: () => setPublishTarget(skillPackage) },
                            publishedPackageIds.has(skillPackage.id)
                              ? { id: 'unpublish-public-market', label: messages.unpublishFromPublicMarket, disabled: actionBusy, onSelect: () => { void runPublicMarketPublication(skillPackage); } }
                              : { id: 'publish-public-market', label: messages.publishToPublicMarket, disabled: actionBusy, onSelect: () => { void runPublicMarketPublication(skillPackage); } },
                            { id: 'delete', label: messages.delete, danger: true, disabled: actionBusy, onSelect: () => setPendingDelete(skillPackage) },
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
      </>
      ) : null}
      {previewVisited ? (
        <section id="ea-skills-toppanel-preview" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-preview" hidden={activeTopTab !== 'preview'}>
          <SkillsClientPreviewPanel
            service={service}
            locale={locale}
            categories={activeCategories}
            shelf={primaryFeaturedShelf}
            shelvesLoading={featuredShelvesLoading}
            shelvesError={featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : ''}
            onRetryShelves={reloadFeaturedShelves}
            skillByPackageKey={skillByPackageKey}
            messages={messages}
            onOpenPackage={setDetailPackage}
          />
        </section>
      ) : null}
      {activeTopTab === 'featured' ? (
        <section id="ea-skills-toppanel-featured" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-featured">
          <FeaturedSkillsPanel
            shelf={primaryFeaturedShelf}
            skillByPackageKey={skillByPackageKey}
            categoryName={categoryName}
            locale={locale}
            loading={featuredShelvesLoading}
            error={featuredShelvesError !== null ? issueMessage(featuredShelvesError, messages) : ''}
            messages={messages}
            busy={formBusy}
            onRetry={reloadFeaturedShelves}
            onImportPublic={() => setPublicFeaturedOpen(true)}
            onAdd={() => { setFeaturedPickerOpen(true); void loadSkillOptions(true); }}
            onManageShelves={() => openShelfDialog({ kind: 'manage' })}
            onRemove={(shelf, member, label) => { setPendingFeaturedRemove({ shelf, member, label }); }}
            onMove={moveFeaturedMember}
          />
        </section>
      ) : null}
      {activeTopTab === 'categories' ? (
        <section id="ea-skills-toppanel-categories" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-categories">
          <SkillsCategoriesPanel
            categories={[...categories].sort((a, b) => a.sortOrder - b.sortOrder)}
            loading={categoriesLoading}
            error={categoriesErrorMessage}
            messages={messages}
            locale={locale}
            busy={formBusy}
            onRetry={() => setCategoryRevision((value) => value + 1)}
            onImportPublic={() => setPublicCategoryOpen(true)}
            onOpenCategoryTemplate={() => setCategoryTemplateOpen(true)}
            onCreate={() => { setCategoryDialog({ kind: 'create' }); }}
            onEdit={(category) => { setCategoryDialog({ kind: 'edit', category }); }}
            onDelete={(category) => { setPendingCategoryDelete(category); }}
            onMove={runCategoryMove}
            onToggleStatus={runCategoryToggleStatus}
            onViewSkills={viewSkillsInCategory}
            onBulkEnable={() => { setPendingBulk({ target: 'categories', status: 'active' }); }}
            onBulkDisable={() => { setPendingBulk({ target: 'categories', status: 'disabled' }); }}
            onSelectedStatus={runSelectedCategoryStatus}
          />
        </section>
      ) : null}
      {activeTopTab === 'policies' ? (
        <section id="ea-skills-toppanel-policies" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-policies">
          <SkillsDistributionPoliciesPanel
            messages={messages}
            onOpenVisibilityPolicy={() => { setVisibilityOpen(true); }}
          />
        </section>
      ) : null}
      {activeTopTab === 'memberCustom' ? (
        <section id="ea-skills-toppanel-memberCustom" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-skills-toptab-memberCustom">
          <SkillsMemberCustomPanel messages={messages} />
        </section>
      ) : null}
      {detailPackage ? (
        <PackageDetailDrawer
          key={`${detailPackage.id}-${detailRevision}`}
          skillPackage={detailPackage}
          service={service}
          categoryName={categoryName}
          messages={messages}
          locale={locale}
          onClose={() => setDetailPackage(null)}
          onEdit={(skillPackage) => openPackageDialog({ kind: 'edit', skillPackage })}
          onSetRoles={(skillPackage) => { setRolesTarget(skillPackage); }}
          onPublishSettings={(skillPackage) => { setPublishTarget(skillPackage); }}
          onClassification={(skillPackage) => { setClassificationTarget(skillPackage); }}
          onAddArtifact={(skillPackage) => { setArtifactFor(skillPackage); }}
          onEditArtifact={(skillPackage, artifactId) => { setArtifactEditTarget({ skillPackage, ...(artifactId === undefined ? {} : { artifactId }) }); }}
          onDownloadArtifact={(skillPackage, artifact) => { void downloadSkillArtifact(skillPackage, artifact); }}
          downloadBusy={artifactDownloadBusy !== null}
          {...(uploadPort === undefined ? {} : { uploadPort })}
        />
      ) : null}
      {packageDialog !== null ? (
        <SkillPackageFormDialog
          skillPackage={packageDialog.kind === 'edit' ? packageDialog.skillPackage : null}
          service={service}
          messages={messages}
          busy={formBusy}
          error=""
          onUploadFile={uploadSkillArchiveFile}
          {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
          {...(importPrefill === null ? {} : { initialImport: importPrefill })}
          onClose={() => { if (!formBusy) { setPackageDialog(null); setImportPrefill(null); } }}
          onSubmit={submitPackageForm}
        />
      ) : null}
      {importOpen ? (
        <SkillImportDialog
          messages={messages}
          onClose={() => setImportOpen(false)}
          onManualCreate={() => { setImportOpen(false); setImportPrefill(null); openPackageDialog({ kind: 'create' }); }}
          onUploadFile={uploadSkillArchiveFile}
          onImported={(uploaded) => {
            setImportPrefill(uploaded);
            setImportOpen(false);
            openPackageDialog({ kind: 'create' });
          }}
        />
      ) : null}
      {publicImportOpen ? (
        <PublicSkillMarketDialog
          service={service}
          locale={locale}
          messages={messages}
          categoryName={categoryName}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setPublicImportOpen(false)}
          onImported={(created) => {
            const first = created[0];
            if (first === undefined) return;
            showSuccessToast(created.length === 1
              ? formatMessage(messages.publicSkillImported, { name: first.name })
              : formatMessage(messages.publicMarketImportedCount, { count: created.length }));
            // The cloned packages are pickable and resolvable right away.
            invalidateSkillOptions();
            refresh();
          }}
        />
      ) : null}
      {publicCategoryOpen ? (
        <PublicCategoryMarketDialog
          service={service}
          locale={locale}
          messages={messages}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setPublicCategoryOpen(false)}
          onImported={(created) => {
            const first = created[0];
            if (first === undefined) return;
            showSuccessToast(created.length === 1
              ? formatMessage(messages.publicCategoryImported, { name: first.name })
              : formatMessage(messages.publicCategoryImportedCount, { count: created.length }));
            // The cloned categories are pickable right away.
            invalidateSkillOptions();
            setCategoryRevision((value) => value + 1);
            refresh();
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
            invalidateSkillOptions();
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
          loadConfiguredCategories={async (signal) => (await service.listCategories(signal)).map((category) => category.code)}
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
            invalidateSkillOptions();
            setCategoryRevision((value) => value + 1);
            refresh();
          }}
        />
      ) : null}
      {publicFeaturedOpen ? (
        <PublicFeaturedShelfMarketDialog
          service={service}
          locale={locale}
          messages={messages}
          describeError={(reason) => issueMessage({ reason }, messages)}
          onClose={() => setPublicFeaturedOpen(false)}
          onImported={(created) => {
            const first = created[0];
            if (first === undefined) return;
            showSuccessToast(created.length === 1
              ? formatMessage(messages.publicFeaturedImported, { title: first.title })
              : formatMessage(messages.publicFeaturedImportedCount, { count: created.length }));
            // The imported shelf and any auto-imported member packages are
            // resolvable right away.
            invalidateSkillOptions();
            reloadFeaturedShelves();
            refresh();
          }}
        />
      ) : null}
      {rolesTarget !== null ? (
        <SkillPackageRolesDialog
          skillPackage={rolesTarget}
          service={service}
          messages={messages}
          busy={formBusy}
          error=""
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => { if (!formBusy) setRolesTarget(null); }}
          onSubmit={(codes) => {
            const target = rolesTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePackage(target.id, { allowedRoleCodes: codes });
              setDetailPackage((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {publishTarget !== null ? (
        <SkillPublishSettingsDialog
          skillPackage={publishTarget}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setPublishTarget(null); }}
          onSubmit={(command) => {
            const target = publishTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePackage(target.id, command);
              if (command.status === 'active' && target.status !== 'active') {
                setDetailRevision((value) => value + 1);
              }
              setDetailPackage((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {classificationTarget !== null ? (
        <SkillClassificationDialog
          skillPackage={classificationTarget}
          categories={categories}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setClassificationTarget(null); }}
          onSubmit={(command) => {
            const target = classificationTarget;
            void runFormMutation(async () => {
              const updated = await service.updatePackage(target.id, command);
              setDetailPackage((current) => (current?.id === target.id ? updated : current));
            }, 'updatedSuccess');
          }}
        />
      ) : null}
      {artifactFor !== null ? (
        <SkillArtifactFormDialog
          messages={messages}
          busy={formBusy}
          error=""
          onUploadFile={uploadSkillArchiveFile}
          {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
          onClose={() => { if (!formBusy) setArtifactFor(null); }}
          onSubmit={submitArtifactForm}
        />
      ) : null}
      {artifactEditTarget !== null ? (
        <SkillArtifactEditDialog
          service={service}
          skillPackage={artifactEditTarget.skillPackage}
          messages={messages}
          busy={formBusy}
          error=""
          {...(artifactEditTarget.artifactId === undefined ? {} : { initialArtifactId: artifactEditTarget.artifactId })}
          onUploadFile={uploadSkillArchiveFile}
          {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
          onClose={() => { if (!formBusy) setArtifactEditTarget(null); }}
          onSubmit={submitArtifactEditForm}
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
          error=""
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
          error=""
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => { if (!formBusy) setShelfDialog({ kind: 'manage' }); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeleteFeaturedShelfDialog
          shelf={shelfDialog.shelf}
          busy={formBusy}
          messages={messages}
          error=""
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
      {categoryDialog !== null ? (
        <SkillCategoryFormDialog
          category={categoryDialog.kind === 'edit' ? categoryDialog.category : null}
          categories={[...categories].sort((a, b) => a.sortOrder - b.sortOrder)}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setCategoryDialog(null); }}
          onSubmit={submitCategoryForm}
        />
      ) : null}
      {pendingCategoryDelete ? (
        <DeleteSkillCategoryDialog
          category={pendingCategoryDelete}
          busy={formBusy}
          messages={messages}
          error=""
          onClose={() => { if (!formBusy) setPendingCategoryDelete(null); }}
          onConfirm={() => {
            const target = pendingCategoryDelete;
            void runFormMutation(() => service.deleteCategory(target.id), 'deletedCategorySuccess');
          }}
        />
      ) : null}
      {featuredPickerOpen ? (
        <FeaturedSkillPickerDialog
          shelf={primaryFeaturedShelf}
          skillOptions={skillOptions}
          skillOptionsLoading={skillOptionsLoading}
          skillOptionsError={skillOptionsError !== null ? issueMessage(skillOptionsError, messages) : ''}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setFeaturedPickerOpen(false); }}
          onRetry={() => { void loadSkillOptions(true); }}
          onSubmit={submitFeaturedPicker}
        />
      ) : null}
      {pendingFeaturedRemove !== null ? (
        <RemoveFeaturedSkillDialog
          label={pendingFeaturedRemove.label}
          messages={messages}
          busy={formBusy}
          error=""
          onClose={() => { if (!formBusy) setPendingFeaturedRemove(null); }}
          onConfirm={removeFeaturedMember}
        />
      ) : null}
      {visibilityOpen ? (
        <SkillVisibilityPolicyDialog
          service={service}
          messages={messages}
          busy={formBusy}
          error=""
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
          hint={pendingBulk.target === 'packages' ? messages.bulkConfirmPackagesHint : messages.bulkConfirmCategoriesHint}
          busy={formBusy}
          error=""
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

/** Resolved display values for one featured-shelf member. */
function featuredMemberLabel(
  member: EnterpriseFeaturedShelfMember,
  skillByPackageKey: ReadonlyMap<string, EnterpriseSkillPackage>,
): string {
  return member.displayName ?? skillByPackageKey.get(member.itemKey)?.name ?? member.itemKey;
}

function featuredMemberDescription(
  member: EnterpriseFeaturedShelfMember,
  skillByPackageKey: ReadonlyMap<string, EnterpriseSkillPackage>,
): string {
  if (member.displayDescription !== null && member.displayDescription.length > 0) return member.displayDescription;
  const resolved = skillByPackageKey.get(member.itemKey);
  return resolved?.summary ?? resolved?.description ?? '';
}

/** The clockwise-arrow glyph of the featured shelf's "show another batch" control. */
function RefreshBatchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M20.6 4.4v5.4h-5.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20.2 14.6a8.4 8.4 0 1 1-2-8.2l1.6 1.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One client storefront card, anatomically identical to the member client's
 * markets skill card: two-character tile, name, two-line summary, and the
 * usage/version footer anchored to the bottom edge. In this admin preview the
 * card and its name open the admin detail drawer; the member-side favourite,
 * install, and try actions have no backend-admin operation and are not faked.
 */
function SkillStorefrontCard({ name, description, usageLabel, version, featured, badgeLabel, cardId, messages, onOpen }: {
  readonly name: string;
  readonly description: string;
  readonly usageLabel?: string | undefined;
  readonly version?: string | undefined;
  readonly featured?: boolean;
  readonly badgeLabel?: string;
  readonly cardId: string;
  readonly messages: SkillsMessages;
  readonly onOpen?: () => void;
}) {
  return (
    <article
      className={`ea-skills-storefront-card${featured === true ? ' is-featured' : ''}${onOpen !== undefined ? ' is-clickable' : ''}`}
      data-skill-card={cardId}
      data-skill-featured={featured === true ? '' : undefined}
      onClick={onOpen}
    >
      <div className="ea-skills-storefront-top">
        <span className="ea-skills-storefront-tile" data-tone={skillStorefrontTone(name)} aria-hidden="true">
          {skillStorefrontInitials(name)}
        </span>
        <div className="ea-skills-storefront-body">
          {onOpen !== undefined ? (
            <button
              className="ea-skills-storefront-name"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
            >{name}</button>
          ) : (
            <span className="ea-skills-storefront-name-static">{name}</span>
          )}
          {badgeLabel !== undefined ? <span className="ea-skills-storefront-badge">{badgeLabel}</span> : null}
        </div>
      </div>
      <p className="ea-skills-storefront-description">
        {description.trim().length > 0 ? description : messages.previewNoDescription}
      </p>
      <div className="ea-skills-storefront-meta">
        {usageLabel !== undefined ? <span className="ea-skills-storefront-stat">{usageLabel}</span> : null}
        {version !== undefined && version.trim().length > 0 ? (
          <span className="ea-skills-storefront-stat ea-skills-storefront-version">v{version}</span>
        ) : null}
      </div>
    </article>
  );
}

/** Cards shown per featured batch, mirroring the member client's featured row. */
const FEATURED_BATCH_SIZE = 5;

function FeaturedMemberCards({ shelf, skillByPackageKey, marketplaceByPackageId, locale, messages, headingTitle, rotateBatches, onOpenPackage }: {
  readonly shelf: EnterpriseFeaturedShelf;
  readonly skillByPackageKey: ReadonlyMap<string, EnterpriseSkillPackage>;
  /** Marketplace rows already read by the preview, keyed by package id, for the usage/version footer. */
  readonly marketplaceByPackageId?: ReadonlyMap<string, EnterpriseMarketplaceSkill>;
  readonly locale: string;
  readonly messages: SkillsMessages;
  /** Section heading to draw; `null` when the host surface draws its own head (featured tab). */
  readonly headingTitle: string | null;
  readonly rotateBatches: boolean;
  readonly onOpenPackage?: (skillPackage: EnterpriseSkillPackage) => void;
}) {
  const members = [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder);
  const [batchOffset, setBatchOffset] = useState(0);
  const visibleMembers = useMemo(() => {
    if (!rotateBatches || members.length <= FEATURED_BATCH_SIZE) return members;
    const start = batchOffset % members.length;
    const batch: EnterpriseFeaturedShelfMember[] = [];
    for (let index = 0; index < Math.min(FEATURED_BATCH_SIZE, members.length); index += 1) {
      const member = members[(start + index) % members.length];
      if (member !== undefined) batch.push(member);
    }
    return batch;
  }, [batchOffset, members, rotateBatches]);
  return (
    <>
      {headingTitle !== null ? (
        <div className="ea-skills-storefront-heading">
          <h3 className="ea-skills-storefront-title">{headingTitle}</h3>
          {rotateBatches && members.length > FEATURED_BATCH_SIZE ? (
            <button
              className="ea-skills-storefront-refresh"
              type="button"
              onClick={() => setBatchOffset((current) => (current + FEATURED_BATCH_SIZE) % Math.max(members.length, 1))}
            >
              <RefreshBatchIcon />{messages.previewRefreshFeatured}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="ea-skills-storefront-grid" data-featured-grid="">
        {visibleMembers.map((member) => {
          const resolved = skillByPackageKey.get(member.itemKey);
          const matched = resolved !== undefined ? marketplaceByPackageId?.get(resolved.id) : undefined;
          const badgeLabel = shelf.kind === 'collection'
            ? formatMessage(messages.previewCollectionBadge, { title: shelf.title })
            : shelf.title;
          return (
            <SkillStorefrontCard
              key={member.itemKey}
              cardId={member.itemKey}
              name={featuredMemberLabel(member, skillByPackageKey)}
              description={featuredMemberDescription(member, skillByPackageKey)}
              usageLabel={matched !== undefined
                ? formatMessage(messages.previewUsageCount, { count: formatStorefrontCount(matched.installCount, locale) })
                : undefined}
              version={matched?.version}
              featured
              badgeLabel={badgeLabel}
              messages={messages}
              {...(resolved !== undefined && onOpenPackage !== undefined ? { onOpen: () => onOpenPackage(resolved) } : {})}
            />
          );
        })}
      </div>
    </>
  );
}

/** Storefront grid sort, mirroring the member client's catalog sort capsule. */
type SkillsPreviewSort = 'comprehensive' | 'installs' | 'latest';
const SKILLS_PREVIEW_SORTS: readonly SkillsPreviewSort[] = ['comprehensive', 'installs', 'latest'];
/** Rows requested per storefront page (the member client's catalog page size). */
const PREVIEW_PAGE_SIZE = 48;
const PREVIEW_SKELETON_COUNT = 10;

function storefrontRecordKey(skill: EnterpriseMarketplaceSkill): string {
  return skill.id !== '' ? skill.id : skill.skillKey !== '' ? skill.skillKey : skill.packageId;
}

/**
 * Merge one fetched storefront page into the rows on screen: page 1 replaces
 * the list (a new filter), later pages append rows not already present,
 * keeping first-seen order so a card never jumps while it is read.
 */
function mergeStorefrontRows(
  current: readonly EnterpriseMarketplaceSkill[],
  incoming: readonly EnterpriseMarketplaceSkill[],
  page: number,
): readonly EnterpriseMarketplaceSkill[] {
  if (page <= 1) {
    const seen = new Set<string>();
    return incoming.filter((skill) => {
      const key = storefrontRecordKey(skill);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const seen = new Set(current.map(storefrontRecordKey));
  const appended = incoming.filter((skill) => {
    const key = storefrontRecordKey(skill);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return appended.length === 0 ? current : [...current, ...appended];
}

/**
 * Client-effect preview: the member client's skills storefront rendered from
 * the live catalog — the curated featured shelf on top (five cards per batch),
 * then the recommended grid over `marketplace.list` with the category strip
 * and sort capsule. Cards open the admin detail drawer for the same package.
 */
function SkillsClientPreviewPanel({ service, locale, categories, shelf, shelvesLoading, shelvesError, onRetryShelves, skillByPackageKey, messages, onOpenPackage }: {
  readonly service: EnterpriseAdminSkillsService;
  readonly locale: string;
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly shelvesLoading: boolean;
  readonly shelvesError: string;
  readonly onRetryShelves: () => void;
  readonly skillByPackageKey: ReadonlyMap<string, EnterpriseSkillPackage>;
  readonly messages: SkillsMessages;
  readonly onOpenPackage: (skillPackage: EnterpriseSkillPackage) => void;
}) {
  const recommendedTitleId = useId();
  const [selectedCode, setSelectedCode] = useState('');
  // No explicit sort configuration: show the newest skills first.
  const [sort, setSort] = useState<SkillsPreviewSort>('latest');
  const [items, setItems] = useState<readonly EnterpriseMarketplaceSkill[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<SkillsMessageIssue | null>(null);
  const [moreError, setMoreError] = useState<SkillsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [marketplaceByPackageId, setMarketplaceByPackageId] = useState<ReadonlyMap<string, EnterpriseMarketplaceSkill>>(new Map());
  const selectedCodeRef = useRef(selectedCode);
  selectedCodeRef.current = selectedCode;
  const moreControllerRef = useRef<AbortController | null>(null);
  const openingIdsRef = useRef(new Set<string>());

  const mergeMarketplaceByPackageId = useCallback((rows: readonly EnterpriseMarketplaceSkill[]): void => {
    setMarketplaceByPackageId((current) => {
      const next = new Map(current);
      for (const row of rows) next.set(row.packageId, row);
      return next;
    });
  }, []);

  useEffect(() => () => {
    moreControllerRef.current?.abort();
  }, []);

  useEffect(() => {
    moreControllerRef.current?.abort();
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    setMoreError(null);
    void service.listMarketplaceSkills({
      page: 1,
      pageSize: PREVIEW_PAGE_SIZE,
      ...(selectedCode ? { categoryCode: selectedCode } : {}),
      signal: controller.signal,
    }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setItems(mergeStorefrontRows([], next.items, 1));
      setPage(1);
      setTotal(next.total);
      mergeMarketplaceByPackageId(next.items);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [mergeMarketplaceByPackageId, revision, selectedCode, service]);

  const loadMore = (): void => {
    if (loadingMore || items.length >= total) return;
    const code = selectedCode;
    const nextPage = page + 1;
    const controller = new AbortController();
    moreControllerRef.current = controller;
    setLoadingMore(true);
    setMoreError(null);
    void service.listMarketplaceSkills({
      page: nextPage,
      pageSize: PREVIEW_PAGE_SIZE,
      ...(code ? { categoryCode: code } : {}),
      signal: controller.signal,
    }).then((next) => {
      if (controller.signal.aborted || selectedCodeRef.current !== code) return;
      setItems((current) => mergeStorefrontRows(current, next.items, nextPage));
      setPage(nextPage);
      setTotal(next.total);
      mergeMarketplaceByPackageId(next.items);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted && selectedCodeRef.current === code) setMoreError({ reason });
    }).finally(() => {
      if (moreControllerRef.current === controller) moreControllerRef.current = null;
      if (!controller.signal.aborted) setLoadingMore(false);
    });
  };

  /** Open the admin detail for one storefront card by reading its package first. */
  const openMarketplaceSkill = (skill: EnterpriseMarketplaceSkill): void => {
    if (openingIdsRef.current.has(skill.id)) return;
    openingIdsRef.current.add(skill.id);
    void service.retrievePackage(skill.packageId).then((skillPackage) => {
      onOpenPackage(skillPackage);
    }).catch((reason: unknown) => {
      setError({ reason });
    }).finally(() => {
      openingIdsRef.current.delete(skill.id);
    });
  };

  const visibleItems = useMemo(() => {
    const sorted = [...items];
    if (sort === 'installs') {
      sorted.sort((a, b) => compareDecimalStringDesc(a.installCount, b.installCount));
    } else if (sort === 'latest') {
      sorted.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return sorted;
  }, [items, sort]);

  const sortLabel = (value: SkillsPreviewSort): string => (
    value === 'installs'
      ? messages.previewSortInstalls
      : value === 'latest' ? messages.previewSortLatest : messages.previewSortComprehensive
  );
  const hasMore = total > items.length;

  return (
    <div className="ea-skills-panel-body ea-skills-preview-catalog">
      {shelvesLoading ? (
        <p className="ea-panel-muted" role="status">{messages.loading}</p>
      ) : shelvesError.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.loadFailed} {shelvesError}</p>
          <button className="ea-text-button" type="button" onClick={onRetryShelves}>{messages.retry}</button>
        </div>
      ) : shelf !== null && shelf.items.length > 0 ? (
        <FeaturedMemberCards
          shelf={shelf}
          skillByPackageKey={skillByPackageKey}
          marketplaceByPackageId={marketplaceByPackageId}
          locale={locale}
          messages={messages}
          headingTitle={messages.previewFeaturedTitle}
          rotateBatches
          onOpenPackage={onOpenPackage}
        />
      ) : null}
      <section className="ea-skills-storefront-section" aria-labelledby={recommendedTitleId}>
        <div className="ea-skills-storefront-heading">
          <h3 className="ea-skills-storefront-title" id={recommendedTitleId}>{messages.previewRecommendedTitle}</h3>
          <div className="ea-skills-storefront-sort" role="group" aria-label={messages.previewSortLabel}>
            {SKILLS_PREVIEW_SORTS.map((value) => (
              <button
                key={value}
                type="button"
                className="ea-skills-storefront-sort-tab"
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
              >{sortLabel(value)}</button>
            ))}
          </div>
        </div>
        {categories.length > 0 ? (
          <div className="ea-skills-storefront-chips" role="group" aria-label={messages.category}>
            <button
              type="button"
              aria-pressed={selectedCode === ''}
              className={`ea-skills-storefront-chip${selectedCode === '' ? ' is-active' : ''}`}
              onClick={() => setSelectedCode('')}
            >
              {messages.filterAll}
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={selectedCode === category.code}
                className={`ea-skills-storefront-chip${selectedCode === category.code ? ' is-active' : ''}`}
                onClick={() => setSelectedCode(category.code)}
              >
                {category.name}
              </button>
            ))}
          </div>
        ) : null}
        {loading && items.length === 0 ? (
          <div className="ea-skills-storefront-grid" role="status" aria-label={messages.loading}>
            {Array.from({ length: PREVIEW_SKELETON_COUNT }, (_, index) => (
              <div className="ea-skills-storefront-skeleton" key={index} aria-hidden="true">
                <span className="ea-skills-storefront-skeleton-icon" />
                <span className="ea-skills-storefront-skeleton-line" />
                <span className="ea-skills-storefront-skeleton-line is-short" />
              </div>
            ))}
          </div>
        ) : error !== null && items.length === 0 ? (
          <div className="ea-skills-state is-error" role="alert">
            <p>{messages.loadFailed} {issueMessage(error, messages)}</p>
            <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
          </div>
        ) : items.length === 0 ? (
          <div className="ea-skills-state">
            <p>{messages.previewEmpty}</p>
            {selectedCode ? (
              <button className="ea-button" type="button" onClick={() => setSelectedCode('')}>{messages.resetFilters}</button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="ea-skills-storefront-grid" data-skills-grid="">
              {visibleItems.map((skill) => (
                <SkillStorefrontCard
                  key={storefrontRecordKey(skill)}
                  cardId={skill.id}
                  name={skill.name}
                  description={skill.summary || skill.description}
                  usageLabel={formatMessage(messages.previewUsageCount, { count: formatStorefrontCount(skill.installCount, locale) })}
                  version={skill.version}
                  messages={messages}
                  onOpen={() => openMarketplaceSkill(skill)}
                />
              ))}
            </div>
            {moreError !== null ? (
              <div className="ea-skills-state is-error" role="alert">
                <p>{messages.loadFailed} {issueMessage(moreError, messages)}</p>
                <button className="ea-text-button" type="button" onClick={loadMore}>{messages.retry}</button>
              </div>
            ) : hasMore ? (
              <div className="ea-skills-storefront-more">
                <button className="ea-button" type="button" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? messages.previewLoadingMore : messages.previewLoadMore}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

type FeaturedStatusFilter = 'all' | 'active' | 'disabled';

/**
 * Featured-skill management surface: a client-effect preview strip of the
 * primary collection shelf plus its ordered member table. Adding goes
 * through the bounded enabled-only picker; removing and reordering write
 * the shelf back through `featuredShelves.update`.
 */
function FeaturedSkillsPanel({ shelf, skillByPackageKey, categoryName, locale, loading, error, messages, busy, onRetry, onImportPublic, onAdd, onManageShelves, onRemove, onMove }: {
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly skillByPackageKey: ReadonlyMap<string, EnterpriseSkillPackage>;
  readonly categoryName: (code: string) => string;
  readonly locale: string;
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onImportPublic: () => void;
  readonly onAdd: () => void;
  readonly onManageShelves: () => void;
  readonly onRemove: (shelf: EnterpriseFeaturedShelf, member: EnterpriseFeaturedShelfMember, label: string) => void;
  readonly onMove: (shelf: EnterpriseFeaturedShelf, itemKey: string, direction: -1 | 1) => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<FeaturedStatusFilter>('all');
  const members = shelf === null ? [] : [...shelf.items].sort((a, b) => a.sortOrder - b.sortOrder);
  const atCap = members.length >= ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS;
  const matchesSearch = (member: EnterpriseFeaturedShelfMember): boolean => {
    const needle = keyword.trim().toLowerCase();
    if (needle.length === 0) return true;
    const resolved = skillByPackageKey.get(member.itemKey);
    const haystack = [
      featuredMemberLabel(member, skillByPackageKey),
      member.itemKey,
      resolved?.code ?? '',
    ].join(' ').toLowerCase();
    return haystack.includes(needle);
  };
  const matchesStatus = (member: EnterpriseFeaturedShelfMember): boolean => {
    if (statusFilter === 'all') return true;
    const resolved = skillByPackageKey.get(member.itemKey);
    if (resolved === undefined) return false;
    return statusFilter === 'active' ? resolved.status === 'active' : resolved.status !== 'active';
  };
  const visibleMembers = members.filter((member) => matchesSearch(member) && matchesStatus(member));
  const isMemberVisible = (skillPackage: EnterpriseSkillPackage | undefined): boolean | null =>
    skillPackage === undefined ? null : skillPackage.status === 'active' && skillPackage.visibility !== 'private';

  return (
    <div className="ea-skills-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-skills-panel-title">
          <h3>{messages.featuredTab}</h3>
          <p>{messages.featuredHint}</p>
        </div>
      </div>
      {loading ? (
        <div className="ea-skills-state"><p role="status">{messages.loading}</p></div>
      ) : error.length > 0 ? (
        <div className="ea-skills-state is-error" role="alert">
          <p>{messages.loadFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : (
        <>
          <div className="ea-skills-featured-preview">
            <div className="ea-skills-featured-preview-head">
              <h3>{messages.featuredPreviewTitle}</h3>
              <span className="ea-toolbar-spacer" />
              <span className="ea-skills-featured-count">
                {messages.featuredCountLabel} <strong>{members.length}</strong>
              </span>
            </div>
            {shelf !== null && members.length > 0 ? (
              <FeaturedMemberCards shelf={shelf} skillByPackageKey={skillByPackageKey} locale={locale} messages={messages} headingTitle={null} rotateBatches={false} />
            ) : (
              <p className="ea-panel-muted">{messages.featuredEmpty}</p>
            )}
          </div>
          <div className="ea-skills-featured-toolbar">
            <label className="ea-search-field">
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={messages.featuredSearch}
                aria-label={messages.featuredSearch}
              />
              {keyword ? (
                <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
              ) : null}
            </label>
            <div className="ea-segmented-control" role="group" aria-label={messages.status}>
              {(['all', 'active', 'disabled'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={statusFilter === filter}
                  className={statusFilter === filter ? 'is-selected' : ''}
                  onClick={() => setStatusFilter(filter)}
                >
                  {filter === 'all' ? messages.filterAll : filter === 'active' ? messages.filterEnabled : messages.filterDisabled}
                </button>
              ))}
            </div>
            <span className="ea-toolbar-spacer" />
            <button className="ea-button" type="button" disabled={busy} onClick={onImportPublic}>{messages.importFromPublicMarket}</button>
            <button className="ea-button" type="button" disabled={busy} onClick={onManageShelves}>{messages.manageFeaturedShelves}</button>
            <button className="ea-button is-primary" type="button" disabled={busy || atCap} onClick={onAdd}>+ {messages.addFeaturedSkill}</button>
          </div>
          {shelf === null || members.length === 0 ? (
            <div className="ea-skills-state"><p>{messages.featuredEmpty}</p></div>
          ) : visibleMembers.length === 0 ? (
            <div className="ea-skills-state"><p>{messages.noResults}</p></div>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-skills-featured-table">
                <thead>
                  <tr>
                    <th>{messages.featuredIndex}</th>
                    <th>{messages.name}</th>
                    <th>{messages.category}</th>
                    <th>{messages.featuredSource}</th>
                    <th>{messages.featuredIsVisible}</th>
                    <th>{messages.visibility}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMembers.map((member, index) => {
                    const resolved = skillByPackageKey.get(member.itemKey);
                    const label = featuredMemberLabel(member, skillByPackageKey);
                    const visible = isMemberVisible(resolved);
                    const memberIndex = members.findIndex((entry) => entry.itemKey === member.itemKey);
                    return (
                      <tr key={member.itemKey}>
                        <td className="ea-skills-index-cell">{String(index + 1).padStart(2, '0')}</td>
                        <td>
                          <span className="ea-skills-identity">
                            <SkillAvatar skillPackage={resolved ?? { packageKey: member.itemKey, code: member.itemKey, name: label }} />
                            <span className="ea-skills-name">
                              <strong>{label}</strong>
                              <small>{member.itemKey}</small>
                            </span>
                          </span>
                        </td>
                        <td>
                          {resolved !== undefined && resolved.categories.length > 0
                            ? resolved.categories.map(categoryName).join(', ')
                            : messages.uncategorized}
                        </td>
                        <td>{resolved !== undefined ? messages.sourceEnterprise : messages.notProvided}</td>
                        <td>
                          {visible === null ? messages.notProvided : (
                            <span className={`ea-status-badge is-${visible ? 'active' : 'inactive'}`}>
                              <i />{visible ? messages.visibleYes : messages.visibleNo}
                            </span>
                          )}
                        </td>
                        <td>
                          {resolved === undefined
                            ? messages.notProvided
                            : resolved.allowedRoleCodes.length === 0
                              ? messages.allMembersVisible
                              : visibilityLabel(resolved.visibility, messages)}
                        </td>
                        <td className="ea-action-cell">
                          <div className="ea-skills-row-actions">
                            <button
                              type="button"
                              disabled={busy || memberIndex <= 0}
                              onClick={() => onMove(shelf, member.itemKey, -1)}
                            >{messages.moveUp}</button>
                            <button
                              type="button"
                              disabled={busy || memberIndex < 0 || memberIndex >= members.length - 1}
                              onClick={() => onMove(shelf, member.itemKey, 1)}
                            >{messages.moveDown}</button>
                            <button
                              type="button"
                              className="is-danger"
                              disabled={busy}
                              onClick={() => onRemove(shelf, member, label)}
                            >{messages.removeFeatured}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Featured-shelf picker: the generic centered skill picker in its default
 * multi-select mode. Candidates are the enabled live packages, already-featured
 * skills are listed disabled, and the open set never exceeds the documented
 * 20-card ceiling.
 */
function FeaturedSkillPickerDialog({ shelf, skillOptions, skillOptionsLoading, skillOptionsError, messages, busy, error, onClose, onRetry, onSubmit }: {
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly skillOptions: readonly EnterpriseSkillPackage[] | null;
  readonly skillOptionsLoading: boolean;
  readonly skillOptionsError: string;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onRetry: () => void;
  readonly onSubmit: (selectedPackageKeys: readonly string[]) => void;
}) {
  const existingKeys = new Set((shelf?.items ?? []).map((member) => member.itemKey));
  const existingCount = existingKeys.size;
  const candidates = (skillOptions ?? []).filter((entry) => entry.status === 'active' && entry.packageKey.length > 0);
  const packageByKey = new Map(candidates.map((entry) => [entry.packageKey, entry] as const));
  const items: readonly SkillPickerItem[] = candidates.map((entry) => {
    const alreadyFeatured = existingKeys.has(entry.packageKey);
    return {
      key: entry.packageKey,
      name: entry.name,
      description: entry.packageKey,
      disabled: alreadyFeatured,
      ...(alreadyFeatured ? { disabledLabel: messages.featuredAlreadyAdded } : {}),
    };
  });
  return (
    <SkillPickerDialog
      title={messages.featuredPickerTitle}
      items={skillOptions === null ? null : items}
      labels={messages}
      loading={skillOptionsLoading}
      loadError={skillOptionsError}
      error={error}
      busy={busy}
      maxSelected={Math.max(0, ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS - existingCount)}
      summary={(count) => formatMessage(messages.featuredSelectedCount, { count: existingCount + count })}
      renderLeading={(item) => {
        const skillPackage = packageByKey.get(item.key);
        return skillPackage === undefined ? null : <SkillAvatar skillPackage={skillPackage} />;
      }}
      onClose={onClose}
      onRetry={onRetry}
      onSubmit={onSubmit}
    />
  );
}

function RemoveFeaturedSkillDialog({ label, messages, busy, error, onClose, onConfirm }: {
  readonly label: string;
  readonly messages: SkillsMessages;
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
        <h2 id={titleId}>{messages.removeFeaturedTitle}</h2>
        <p><strong>{label}</strong></p>
        <p>{formatMessage(messages.removeFeaturedHint, { name: label })}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.removeFeatured}</button>
        </div>
      </section>
    </div>
  );
}

/**
 * Category management surface over the login-scope taxonomy the owning skills
 * module serves (an organization login reads its own organization's categories;
 * a tenant login reads the tenant-global categories) — mirroring the plugins
 * categories panel: search/filter the live category list, create and edit
 * categories, reorder siblings, jump to the category-filtered skill list,
 * delete categories, and flip every category in the current login scope.
 */
function SkillsCategoriesPanel({ categories, loading, error, messages, locale, busy, onRetry, onImportPublic, onOpenCategoryTemplate, onCreate, onEdit, onDelete, onMove, onToggleStatus, onViewSkills, onBulkEnable, onBulkDisable, onSelectedStatus }: {
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly loading: boolean;
  readonly error: string;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onImportPublic: () => void;
  readonly onOpenCategoryTemplate: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (category: EnterpriseSkillCategory) => void;
  readonly onDelete: (category: EnterpriseSkillCategory) => void;
  readonly onMove: (category: EnterpriseSkillCategory, direction: EnterpriseSkillCategoryMoveDirection) => void;
  readonly onToggleStatus: (category: EnterpriseSkillCategory) => void;
  readonly onViewSkills: (categoryCode: string) => void;
  readonly onBulkEnable: () => void;
  readonly onBulkDisable: () => void;
  readonly onSelectedStatus: (categories: readonly EnterpriseSkillCategory[], status: 'active' | 'disabled') => void;
}) {
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);
  const needle = keyword.trim().toLowerCase();
  const parentNameOf = (category: EnterpriseSkillCategory): string => {
    if (category.parentId === null) return messages.categoryTopLevel;
    const parent = categories.find((entry) => entry.id === category.parentId);
    return parent === undefined ? messages.notProvided : parent.name;
  };
  const visible = categories.filter((category) => {
    if (statusFilter === 'active' && !category.active) return false;
    if (statusFilter === 'disabled' && category.active) return false;
    if (needle.length === 0) return true;
    const haystack = [
      category.name,
      category.code,
      category.description,
      parentNameOf(category),
      ...category.tags,
    ].join(' ').toLowerCase();
    return haystack.includes(needle);
  });
  const siblingIndex = (category: EnterpriseSkillCategory): { readonly index: number; readonly count: number } => {
    const siblings = categories.filter((entry) => entry.parentId === category.parentId);
    return { index: siblings.findIndex((entry) => entry.id === category.id), count: siblings.length };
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
    <div className="ea-skills-panel-body">
      <div className="ea-table-toolbar">
        <div className="ea-skills-panel-title">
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
            <option value="active">{messages.statusActive}</option>
            <option value="disabled">{messages.statusDisabled}</option>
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
        <div className="ea-skills-state"><p role="status">{messages.loading}</p></div>
      ) : error.length > 0 ? (
        <div className="ea-skills-state is-error" role="alert">
          <p>{messages.categoriesFailed} {error}</p>
          <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
        </div>
      ) : categories.length === 0 ? (
        <div className="ea-skills-state"><p>{messages.noCategoriesAvailable}</p></div>
      ) : visible.length === 0 ? (
        <div className="ea-skills-state"><p>{messages.noResults}</p></div>
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table ea-skills-categories-table">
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
                <th>{messages.categories}</th>
                <th>{messages.categoryParent}</th>
                <th>{messages.categoryDescription}</th>
                <th>{messages.categoryTypeLabel}</th>
                <th>{messages.tags}</th>
                <th>{messages.sortWeightField}</th>
                <th>{messages.status}</th>
                <th>{messages.categoryClientVisible}</th>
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
                        aria-label={formatMessage(messages.selectRow, { name: category.name })}
                        checked={selectedIds.has(category.id)}
                        disabled={busy}
                        onChange={(event) => toggleCategorySelection(category.id, event.currentTarget.checked)}
                      />
                    </td>
                    <td>
                      <span className="ea-table-title">
                        <strong>{category.name}</strong>
                        <small title={category.code}>{category.code}</small>
                      </span>
                    </td>
                    <td>{parentNameOf(category)}</td>
                    <td>{category.description.length > 0 ? category.description : messages.notProvided}</td>
                    <td>{category.categoryType === 'skills_collection' ? messages.categoryTypeCollection : messages.categoryTypeMarket}</td>
                    <td>{category.tags.length > 0 ? category.tags.join(', ') : messages.notProvided}</td>
                    <td>{formatNumber(category.sortOrder)}</td>
                    <td>
                      <span className={`ea-status-badge is-${category.active ? 'active' : 'inactive'}`}>
                        <i />{category.active ? messages.statusActive : messages.statusDisabled}
                      </span>
                    </td>
                    <td>{category.visible && category.active ? messages.visibleYes : messages.visibleNo}</td>
                    <td className="ea-action-cell">
                      <div className="ea-skills-row-actions">
                        <button type="button" disabled={busy} onClick={() => onViewSkills(category.code)}>{messages.viewSkillsInCategory}</button>
                        <button type="button" disabled={busy} onClick={() => onEdit(category)}>{messages.edit}</button>
                        <button type="button" disabled={busy} onClick={() => onToggleStatus(category)}>{category.active ? messages.disableCategory : messages.enableCategory}</button>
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

/** Category ids that cannot become the parent of `category`: itself and every descendant. */
function categoryDescendantIds(
  categories: readonly EnterpriseSkillCategory[],
  category: EnterpriseSkillCategory,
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

function SkillCategoryFormDialog({ category, categories, messages, busy, error, onClose, onSubmit }: {
  readonly category: EnterpriseSkillCategory | null;
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: CategoryFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = category !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<CategoryFormValues>(() => ({
    code: category?.code ?? '',
    name: category?.name ?? '',
    categoryType: category?.categoryType ?? 'skill_market',
    description: category?.description ?? '',
    parentId: category?.parentId ?? '',
    sortWeight: category !== null ? String(category.sortOrder) : '',
    iconRef: category?.iconRef ?? '',
    tags: category?.tags ?? [],
    permissionCode: category?.permissionCode ?? '',
    attributes: category !== null
      ? Object.entries(category.attributes).map(([key, entry]) => `${key}=${entry}`).join('; ')
      : '',
    visible: category?.visible ?? true,
    active: category?.active ?? true,
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<CategoryFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const excludedIds = category === null ? new Set<string>() : categoryDescendantIds(categories, category);
  const parentOptions = categories.filter((entry) => !excludedIds.has(entry.id));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (values.name.trim().length === 0) { setFormError(messages.requiredCategoryName); return; }
    if (values.sortWeight.trim().length > 0) {
      const sortWeight = Number(values.sortWeight.trim());
      if (!Number.isSafeInteger(sortWeight) || sortWeight < 0) { setFormError(messages.invalidSortOrder); return; }
    }
    const iconRef = values.iconRef.trim();
    if (iconRef.length > 0 && !DRIVE_URI_PATTERN.test(iconRef)) { setFormError(messages.invalidIconRef); return; }
    const attributesText = values.attributes.trim();
    if (attributesText.length > 0 && parseCategoryAttributes(attributesText) === undefined) {
      setFormError(messages.invalidCategoryAttributes);
      return;
    }
    onSubmit(editing
      ? values
      : {
          ...values,
          code: generateUniqueEntityCode(values.name, categories.map((entry) => entry.code), {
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
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.categoryTypeLabel}</span>
                <select value={values.categoryType} disabled={busy} onChange={(event) => update({ categoryType: event.target.value as EnterpriseSkillCategoryType })}>
                  <option value="skill_market">{messages.categoryTypeMarket}</option>
                  <option value="skills_collection">{messages.categoryTypeCollection}</option>
                </select>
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
                <span>{messages.categoryParent}</span>
                <select value={values.parentId} disabled={busy} onChange={(event) => update({ parentId: event.target.value })}>
                  <option value="">{messages.categoryTopLevel}</option>
                  {parentOptions.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.parentId === null ? entry.name : `— ${entry.name}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.sortWeightField}</span>
                <input value={values.sortWeight} inputMode="numeric" disabled={busy} onChange={(event) => update({ sortWeight: event.target.value })} />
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
              <span>{messages.categoryAttributes}</span>
              <input value={values.attributes} disabled={busy} onChange={(event) => update({ attributes: event.target.value })} />
              <small>{messages.categoryAttributesHint}</small>
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.status}</span>
                <select value={values.active ? 'active' : 'disabled'} disabled={busy} onChange={(event) => update({ active: event.target.value === 'active' })}>
                  <option value="active">{messages.statusActive}</option>
                  <option value="disabled">{messages.statusDisabled}</option>
                </select>
              </label>
              <label className="ea-form-check">
                <input type="checkbox" checked={values.visible} disabled={busy} onChange={(event) => update({ visible: event.currentTarget.checked })} /> <span>{messages.categoryClientVisible}</span>
              </label>
            </div>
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

function DeleteSkillCategoryDialog({ category, busy, messages, error, onClose, onConfirm }: {
  readonly category: EnterpriseSkillCategory;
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
        <h2 id={titleId}>{messages.deleteCategoryTitle}</h2>
        <p><strong>{category.name}</strong> · {category.code}</p>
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

/**
 * Honest unavailable surface for skill distribution policies: the owning
 * skills backend publishes no allowlist/blocklist policy or permission
 * query operation, so no policy data is presented or fabricated here. The
 * live role-restriction visibility policy remains reachable from here.
 */
function SkillsDistributionPoliciesPanel({ messages, onOpenVisibilityPolicy }: {
  readonly messages: SkillsMessages;
  readonly onOpenVisibilityPolicy: () => void;
}) {
  return (
    <div className="ea-skills-state">
      <h3>{messages.policiesUnavailableTitle}</h3>
      <p>{messages.policiesUnavailableHint}</p>
      <p>{messages.policiesAlternativeHint}</p>
      <p>
        <button className="ea-button" type="button" onClick={onOpenVisibilityPolicy}>{messages.visibilityPolicy}</button>
      </p>
    </div>
  );
}

/**
 * Honest unavailable surface for member custom skills: the owning skills
 * backend publishes no member-custom-skill policy operation, so no policy
 * state is presented or fabricated here.
 */
function SkillsMemberCustomPanel({ messages }: { readonly messages: SkillsMessages }) {
  return (
    <div className="ea-skills-state">
      <h3>{messages.memberCustomUnavailableTitle}</h3>
      <p>{messages.memberCustomUnavailableHint}</p>
      <p>{messages.memberCustomOptionsHint}</p>
      <p>{messages.memberCustomSecurityHint}</p>
    </div>
  );
}

function ArtifactSourceSummary({ source, messages, locale }: {
  readonly source: EnterpriseSkillArtifactSourceInput;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
}) {
  const sizeValue = source.kind === 'drive_file' || source.kind === 'upload' ? source.sizeBytes : undefined;
  const size = sizeValue === undefined ? null : formatByteSize(sizeValue, locale);
  return (
    <div className="ea-skills-artifact-source">
      <div className="ea-skills-artifact-source-head">
        <span>{messages.sourceKind}</span>
        <strong>{artifactSourceKindLabel(source.kind, messages)}</strong>
      </div>
      {source.kind === 'drive_directory' || source.kind === 'drive_file' ? (
        <code className="ea-skills-code-block">{source.driveUri}</code>
      ) : null}
      {source.kind === 'upload' ? (
        <code className="ea-skills-code-block">{source.storageKey}</code>
      ) : null}
      {source.kind === 'git' ? (
        <dl className="ea-skills-source-facts">
          <div><dt>{messages.repositoryUrl}</dt><dd><code className="ea-skills-code-block">{source.repositoryUrl}</code></dd></div>
          <div><dt>{messages.repositoryPath}</dt><dd><code className="ea-skills-code-block">{source.repositoryPath}</code></dd></div>
          <div><dt>{messages.gitRef}</dt><dd>{source.gitRef ?? messages.notProvided}</dd></div>
        </dl>
      ) : null}
      {source.kind === 'drive_file' || source.kind === 'upload' ? (
        <dl className="ea-skills-source-facts">
          <div>
            <dt>{messages.checksumSha256}</dt>
            <dd><code className="ea-skills-code-block">{source.checksumSha256}</code></dd>
          </div>
          <div>
            <dt>{messages.sizeBytes}</dt>
            <dd>{size === null ? messages.notProvided : `${size.exact} B`}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}

function PackageDetailDrawer({ skillPackage, service, categoryName, messages, locale, onClose, onEdit, onAddArtifact, onEditArtifact, onDownloadArtifact, downloadBusy, uploadPort, onSetRoles, onPublishSettings, onClassification }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly service: EnterpriseAdminSkillsService;
  readonly categoryName: (code: string) => string;
  readonly messages: SkillsMessages;
  readonly locale: SkillsLocale;
  readonly onClose: () => void;
  readonly onEdit: (skillPackage: EnterpriseSkillPackage) => void;
  readonly onAddArtifact: (skillPackage: EnterpriseSkillPackage) => void;
  readonly onEditArtifact: (skillPackage: EnterpriseSkillPackage, artifactId?: string) => void;
  readonly onDownloadArtifact: (skillPackage: EnterpriseSkillPackage, artifact: EnterpriseSkillArtifact) => void;
  readonly downloadBusy: boolean;
  readonly uploadPort?: DriveUploadPort;
  readonly onSetRoles: (skillPackage: EnterpriseSkillPackage) => void;
  readonly onPublishSettings: (skillPackage: EnterpriseSkillPackage) => void;
  readonly onClassification: (skillPackage: EnterpriseSkillPackage) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [artifacts, setArtifacts] = useState<readonly EnterpriseSkillArtifact[] | null>(null);
  const [artifactsError, setArtifactsError] = useState<SkillsMessageIssue | null>(null);
  const [artifactsRevision, setArtifactsRevision] = useState(0);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);

  const artifactBaseId = titleId.replace(/[^a-zA-Z0-9_-]+/gu, '');
  const artifactPanelId = `${artifactBaseId}-artifact-panel`;
  const artifactTabId = (artifact: EnterpriseSkillArtifact): string =>
    `${artifactBaseId}-artifact-tab-${artifact.id.replace(/[^a-zA-Z0-9_-]+/gu, '-')}`;
  // Each artifact is one tab so operators switch versions/kinds in one click
  // instead of scanning a table; the first artifact stays selected by default
  // and a stale selection falls back to it after a refresh.
  const selectedArtifact = artifacts?.find((artifact) => artifact.id === selectedArtifactId) ?? artifacts?.[0] ?? null;
  const duplicateVersionLabels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const artifact of artifacts ?? []) {
      counts.set(artifact.versionLabel, (counts.get(artifact.versionLabel) ?? 0) + 1);
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([label]) => label));
  }, [artifacts]);
  const artifactTabLabel = (artifact: EnterpriseSkillArtifact): string =>
    duplicateVersionLabels.has(artifact.versionLabel)
      ? `${artifact.versionLabel} · ${invocationLabel(artifact.invocationKind, messages)}`
      : artifact.versionLabel;

  /** WAI-ARIA tab strip: arrows move focus and selection together, roving tabindex. */
  const handleArtifactTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    if (current < 0 || tabs.length === 0) return;
    event.preventDefault();
    const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
        : event.key === 'Home' ? 0 : tabs.length - 1;
    tabs[next]?.focus();
    tabs[next]?.click();
  };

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
      <aside ref={dialogRef} className="ea-drawer ea-skills-detail-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header ea-skills-detail-header">
          <div className="ea-skills-identity">
            <SkillAvatar skillPackage={skillPackage} />
            <div className="ea-skills-detail-heading">
              <h2 id={titleId}>{skillPackage.name}</h2>
              <div className="ea-skills-detail-meta">
                <span className={`ea-status-badge is-${skillPackage.status === 'active' ? 'active' : 'inactive'}`}><i />{packageStatusLabel(skillPackage.status, messages)}</span>
                <span className="ea-skills-meta-chip">{visibilityLabel(skillPackage.visibility, messages)}</span>
                {skillPackage.featured ? <span className="ea-skills-meta-chip">{messages.featuredField}</span> : null}
              </div>
            </div>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body ea-skills-detail-body">
          <p className="ea-skills-detail-summary">{skillPackage.summary || messages.notProvided}</p>
          <section className="ea-skills-detail-section" aria-label={messages.basicInfo}>
            <h3>{messages.basicInfo}</h3>
            <dl className="ea-skills-detail-facts">
              <div><dt>{messages.code}</dt><dd><code>{skillPackage.code}</code></dd></div>
              <div><dt>{messages.skillKey}</dt><dd><code>{skillPackage.skillKey}</code></dd></div>
              <div className="is-wide">
                <dt>{messages.descriptionField}</dt>
                <dd className="ea-skills-description-text">{skillPackage.description || messages.notProvided}</dd>
              </div>
              <div>
                <dt>{messages.categories}</dt>
                <dd>
                  {skillPackage.categories.length > 0 ? (
                    <span className="ea-skills-chip-row">
                      {skillPackage.categories.map((code) => <span key={code} className="ea-skills-chip">{categoryName(code)}</span>)}
                    </span>
                  ) : messages.uncategorized}
                </dd>
              </div>
              <div>
                <dt>{messages.tags}</dt>
                <dd>
                  {skillPackage.tags.length > 0 ? (
                    <span className="ea-skills-chip-row">
                      {skillPackage.tags.map((tag) => <span key={tag} className="ea-skills-chip">{tag}</span>)}
                    </span>
                  ) : messages.notProvided}
                </dd>
              </div>
              <div className="is-wide">
                <dt>{messages.allowedRoles}</dt>
                <dd>
                  {skillPackage.allowedRoleCodes.length > 0
                    ? `${formatMessage(messages.roleVisibilityRestrictedCount, { count: skillPackage.allowedRoleCodes.length })} (${skillPackage.allowedRoleCodes.join(', ')})`
                    : messages.visibleToAllRoles}
                </dd>
              </div>
            </dl>
          </section>
          <section className="ea-skills-detail-section" aria-label={messages.publishingSettings}>
            <h3>{messages.publishingSettings}</h3>
            <dl className="ea-skills-detail-facts">
              <div><dt>{messages.status}</dt><dd>{packageStatusLabel(skillPackage.status, messages)}</dd></div>
              <div><dt>{messages.visibility}</dt><dd>{visibilityLabel(skillPackage.visibility, messages)}</dd></div>
              <div><dt>{messages.owner}</dt><dd>{skillPackage.ownerUserId || messages.notProvided}</dd></div>
              <div><dt>{messages.updatedAt}</dt><dd>{formatDate(skillPackage.updatedAt, locale)}</dd></div>
              <div><dt>{messages.createdAt}</dt><dd>{formatDate(skillPackage.createdAt, locale)}</dd></div>
            </dl>
          </section>
          <section className="ea-skills-detail-section ea-skills-detail-artifacts" aria-label={messages.artifacts}>
            <div className="ea-skills-detail-section-head">
              <div>
                <h3>{messages.artifacts}</h3>
                {artifacts !== null ? (
                  <p>{formatMessage(messages.artifactCount, { count: new Intl.NumberFormat(locale).format(artifacts.length) })}</p>
                ) : null}
              </div>
              <div className="ea-page-actions">
                {selectedArtifact !== null ? (
                  <DropdownMenu
                    label={messages.moreActions}
                    disabled={downloadBusy}
                    items={[
                      {
                        id: 'edit-artifact',
                        label: messages.editArtifact,
                        disabled: downloadBusy,
                        onSelect: () => onEditArtifact(skillPackage, selectedArtifact.id),
                      },
                      {
                        id: 'download-artifact',
                        label: messages.downloadArtifact,
                        disabled: downloadBusy || artifactDownloadMode(selectedArtifact.source, uploadPort) === null,
                        onSelect: () => onDownloadArtifact(skillPackage, selectedArtifact),
                      },
                    ]}
                  />
                ) : null}
                <button className="ea-button" type="button" onClick={() => onAddArtifact(skillPackage)}>+ {messages.addArtifact}</button>
              </div>
            </div>
          {artifactsError !== null ? (
            <div className="ea-message is-error ea-skills-artifacts-error" role="alert">
              <p>{messages.artifactsFailed}</p>
              <button className="ea-text-button" type="button" onClick={() => setArtifactsRevision((value) => value + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : artifacts === null ? (
            <div className="ea-skills-artifacts-loading" role="status">
              <span className="ea-loading-dot" />
              <span>{messages.artifactsLoading}</span>
            </div>
          ) : artifacts.length === 0 ? (
            <div className="ea-skills-empty-artifacts">
              <strong>{messages.artifactsEmpty}</strong>
              <p>{messages.artifactEmptyHint}</p>
              <button className="ea-button" type="button" onClick={() => onAddArtifact(skillPackage)}>{messages.artifactAddFirst}</button>
            </div>
          ) : selectedArtifact !== null ? (
            <>
              <div
                className="ea-tabs ea-skill-artifact-tabs"
                role="tablist"
                aria-label={messages.artifacts}
                onKeyDown={handleArtifactTabKeyDown}
              >
                {artifacts.map((artifact) => {
                  const selected = artifact.id === selectedArtifact.id;
                  return (
                    <button
                      key={artifact.id}
                      id={artifactTabId(artifact)}
                      className={`ea-tab${selected ? ' is-active' : ''}`}
                      type="button"
                      role="tab"
                      tabIndex={selected ? 0 : -1}
                      aria-selected={selected}
                      aria-controls={artifactPanelId}
                      aria-label={`${artifact.versionLabel} · ${invocationLabel(artifact.invocationKind, messages)} · ${artifactStatusLabel(artifact.status, messages)}`}
                      onClick={() => setSelectedArtifactId(artifact.id)}
                    >
                      <span className="ea-skill-artifact-tab-version">{artifactTabLabel(artifact)}</span>
                      <span className="ea-skill-artifact-tab-meta">
                        {invocationLabel(artifact.invocationKind, messages)} · {artifactStatusLabel(artifact.status, messages)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                id={artifactPanelId}
                role="tabpanel"
                aria-labelledby={artifactTabId(selectedArtifact)}
                tabIndex={0}
              >
                <div className="ea-skills-artifact-panel">
                  <div className="ea-skills-artifact-panel-head">
                    <div>
                      <p className="ea-skills-artifact-panel-eyebrow">{messages.artifactVersion}</p>
                      <h4>{selectedArtifact.versionLabel}</h4>
                    </div>
                    <span className={`ea-status-badge is-${selectedArtifact.status === 'published' ? 'active' : 'inactive'}`}>
                      <i />{artifactStatusLabel(selectedArtifact.status, messages)}
                    </span>
                  </div>
                  <dl className="ea-skills-artifact-facts">
                    <div><dt>{messages.artifactInvocation}</dt><dd>{invocationLabel(selectedArtifact.invocationKind, messages)}</dd></div>
                    <div><dt>{messages.artifactEntrypoint}</dt><dd><code>{selectedArtifact.entrypoint}</code></dd></div>
                    <div>
                      <dt>{messages.artifactCapabilities}</dt>
                      <dd>
                        {selectedArtifact.capabilityKeys.length > 0 ? (
                          <span className="ea-skills-capability-list">
                            {selectedArtifact.capabilityKeys.map((key) => <code key={key}>{key}</code>)}
                          </span>
                        ) : messages.notProvided}
                      </dd>
                    </div>
                    <div>
                      <dt>{messages.artifactPublishedAt}</dt>
                      <dd>
                        {selectedArtifact.publishedAt === null
                          ? messages.notProvided
                          : <time dateTime={selectedArtifact.publishedAt}>{formatDate(selectedArtifact.publishedAt, locale)}</time>}
                      </dd>
                    </div>
                    <div><dt>{messages.createdAt}</dt><dd>{formatDate(selectedArtifact.createdAt, locale)}</dd></div>
                  </dl>
                  <ArtifactSourceSummary source={selectedArtifact.source} messages={messages} locale={locale} />
                </div>
              </div>
            </>
          ) : null}
          </section>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
          <button className="ea-button" type="button" onClick={() => onClassification(skillPackage)}>{messages.classificationAndTags}</button>
          <button className="ea-button" type="button" onClick={() => onSetRoles(skillPackage)}>{messages.setVisibleRoles}</button>
          <button className="ea-button" type="button" onClick={() => onPublishSettings(skillPackage)}>{messages.publishingSettings}</button>
          <button className="ea-button is-primary" type="button" onClick={() => onEdit(skillPackage)}>{messages.editPackage}</button>
        </footer>
      </aside>
    </div>
  );
}

/**
 * Row-level quick edit for one package's visible roles: same picker as the
 * full form, plus the catalog policy state that decides whether the grants
 * actually take effect (grants are stored either way; enforcement follows
 * the tenant policy the operator controls under Distribution policies).
 */
function SkillPackageRolesDialog({ skillPackage, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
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
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(skillPackage.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(skillPackage.allowedRoleCodes);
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
            <h2 id={titleId}>{messages.setVisibleRoles} · {skillPackage.name}</h2>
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
              labels={skillsRoleVisibilityLabels(messages)}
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

/**
 * Standalone publishing-settings quick edit, launched from the row
 * more-actions menu (or the detail drawer): status, visibility, sort
 * weight, and the featured flag live here instead of the create/edit
 * form, which keeps server defaults on creation. Saving sends only the
 * publishing fields.
 */
function SkillPublishSettingsDialog({ skillPackage, messages, busy, error, onClose, onSubmit }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseSkillPackageUpdateCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [status, setStatus] = useState<EnterpriseSkillPackageStatus>(skillPackage.status);
  const [visibility, setVisibility] = useState<EnterpriseSkillPackageVisibility>(skillPackage.visibility);
  const [sortWeight, setSortWeight] = useState(String(skillPackage.sortWeight));
  const [featured, setFeatured] = useState(skillPackage.featured);
  const [formError, setFormError] = useState<string | null>(null);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = sortWeight.trim();
    if (trimmed.length > 0) {
      const parsed = Number(trimmed);
      if (!Number.isSafeInteger(parsed) || parsed < -2147483648 || parsed > 2147483647) {
        setFormError(messages.invalidSortWeight);
        return;
      }
    }
    onSubmit({
      status,
      visibility,
      featured,
      ...(trimmed.length > 0 ? { sortWeight: Number(trimmed) } : {}),
    });
  };
  const combinedError = formError ?? error;
  const clearError = (): void => setFormError(null);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.publishingSettings} · {skillPackage.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.sectionPublishingHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.status}</span>
                <select value={status} disabled={busy} onChange={(event) => { clearError(); setStatus(event.target.value as EnterpriseSkillPackageStatus); }}>
                  <option value="draft">{messages.statusDraft}</option>
                  <option value="active">{messages.statusActive}</option>
                  <option value="disabled">{messages.statusDisabled}</option>
                  <option value="archived">{messages.statusArchived}</option>
                  <option value="deleted">{messages.statusDeleted}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.visibility}</span>
                <select value={visibility} disabled={busy} onChange={(event) => { clearError(); setVisibility(event.target.value as EnterpriseSkillPackageVisibility); }}>
                  <option value="private">{messages.visibilityPrivate}</option>
                  <option value="tenant">{messages.visibilityTenant}</option>
                  <option value="organization">{messages.visibilityOrganization}</option>
                  <option value="public">{messages.visibilityPublic}</option>
                </select>
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.sortWeightField}</span>
              <input
                value={sortWeight}
                inputMode="numeric"
                disabled={busy}
                aria-invalid={formError !== null}
                onChange={(event) => { clearError(); setSortWeight(event.target.value); }}
              />
            </label>
            <label className="ea-form-check">
              <input type="checkbox" checked={featured} disabled={busy} onChange={(event) => { clearError(); setFeatured(event.currentTarget.checked); }} /> <span>{messages.featuredField}</span>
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
 * Standalone classification quick edit (categories + tags), launched
 * from the row more-actions menu or the detail drawer. Kept out of the
 * create/edit form so creation stays quick; saving sends only the
 * classification fields.
 */
function SkillClassificationDialog({ skillPackage, categories, messages, busy, error, onClose, onSubmit }: {
  readonly skillPackage: EnterpriseSkillPackage;
  readonly categories: readonly EnterpriseSkillCategory[];
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseSkillPackageUpdateCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [selected, setSelected] = useState<readonly string[]>(skillPackage.categories);
  const [tags, setTags] = useState<readonly string[]>(skillPackage.tags);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit({ categories: selected, tags });
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.classificationAndTags} · {skillPackage.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.sectionClassificationHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            <SkillCategorySelect categories={categories} selected={selected} busy={busy} messages={messages} onChange={setSelected} />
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

interface PackageFormValues {
  readonly skillKey: string;
  readonly code: string;
  readonly displayName: string;
  readonly summary: string;
  readonly description: string;
  readonly categories: readonly string[];
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly roleVisibilityMode: RoleVisibilityMode;
  readonly status: EnterpriseSkillPackageStatus;
  readonly visibility: EnterpriseSkillPackageVisibility;
  readonly featured: boolean;
  readonly sortWeight: string;
  readonly artifact: ArtifactFormValues;
  /** Complete sources from the create form's tabs; the first becomes the initial artifact. */
  readonly sources: readonly EnterpriseSkillArtifactSourceInput[];
}

interface PackageArtifactUpdate {
  readonly artifactId: string;
  readonly command: ReturnType<typeof artifactCommandFromValues>;
}

interface CapabilityFormValues {
  readonly capabilityKey: string;
  readonly name: string;
  readonly description: string;
  readonly riskLevel: EnterpriseSkillCapabilityRiskLevel;
  readonly active: boolean;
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

function SkillPackageFormDialog({ skillPackage, service, messages, busy, error, onUploadFile, drivePickerPort, initialImport, onClose, onSubmit }: {
  readonly skillPackage: EnterpriseSkillPackage | null;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  readonly drivePickerPort?: DrivePickerPort;
  /** Verified import-first upload descriptor prefilling identity and artifact fields on create. */
  readonly initialImport?: EnterpriseUploadedSkillArchive;
  readonly onClose: () => void;
  readonly onSubmit: (values: PackageFormValues, artifactUpdates: readonly PackageArtifactUpdate[]) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const sortWeightRef = useRef<HTMLInputElement>(null);
  const editing = skillPackage !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<PackageFormValues>(() => {
    const imported = skillPackage === null ? initialImport : undefined;
    return {
      skillKey: skillPackage?.skillKey ?? '',
      code: skillPackage?.code ?? '',
      displayName: skillPackage?.name ?? imported?.name ?? '',
      summary: skillPackage?.summary ?? imported?.description ?? '',
      description: skillPackage?.description ?? imported?.description ?? '',
      categories: skillPackage?.categories ?? [],
      tags: skillPackage?.tags ?? [],
      allowedRoleCodes: skillPackage?.allowedRoleCodes ?? [],
      roleVisibilityMode: roleVisibilityModeForCodes(skillPackage?.allowedRoleCodes),
      status: skillPackage?.status ?? 'draft',
      visibility: skillPackage?.visibility ?? 'organization',
      featured: skillPackage?.featured ?? false,
      sortWeight: skillPackage !== null ? String(skillPackage.sortWeight) : '',
      artifact: imported !== undefined
        ? { ...EMPTY_ARTIFACT_VALUES, entrypoint: imported.skillFilePath }
        : EMPTY_ARTIFACT_VALUES,
      sources: [],
    };
  });
  const [artifactSourceDrafts, setArtifactSourceDrafts] =
    useState<ArtifactSourceDrafts>(() => (skillPackage === null && initialImport !== undefined
      ? {
          ...EMPTY_ARTIFACT_SOURCE_DRAFTS,
          upload: {
            fileName: initialImport.fileName,
            driveUri: initialImport.driveUri,
            checksumSha256: initialImport.checksumSha256,
            sizeBytes: initialImport.sizeBytes,
            skillFilePath: initialImport.skillFilePath,
            detectedName: initialImport.name ?? '',
            detectedDescription: initialImport.description ?? '',
          },
        }
      : EMPTY_ARTIFACT_SOURCE_DRAFTS));
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'displayName' | 'roles' | 'artifact' | 'sortWeight' | null>(null);
  const [touched, setTouched] = useState<Readonly<Record<string, boolean>>>({});
  const [artifacts, setArtifacts] = useState<readonly EnterpriseSkillArtifact[] | null>(null);
  const [artifactsError, setArtifactsError] = useState<SkillsMessageIssue | null>(null);
  const [artifactsRevision, setArtifactsRevision] = useState(0);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [artifactDrafts, setArtifactDrafts] = useState<Readonly<Record<string, ArtifactFormValues>>>({});
  const [dirtyArtifactIds, setDirtyArtifactIds] = useState<ReadonlySet<string>>(() => new Set());
  const touch = (field: string): void => setTouched((current) => (current[field] ? current : { ...current, [field]: true }));
  useEffect(() => {
    if (!editing || skillPackage === null) {
      setArtifacts(null);
      setArtifactsError(null);
      setSelectedArtifactId(null);
      setArtifactDrafts({});
      setDirtyArtifactIds(new Set());
      return;
    }
    const controller = new AbortController();
    let current = true;
    setArtifacts(null);
    setArtifactsError(null);
    void service.listArtifacts(skillPackage.id, controller.signal).then((next) => {
      if (!current) return;
      setArtifacts(next);
      const drafts: Record<string, ArtifactFormValues> = {};
      for (const artifact of next) drafts[artifact.id] = artifactFormValuesFromArtifact(artifact);
      setArtifactDrafts(drafts);
      setSelectedArtifactId((previous) => (previous !== null && next.some((artifact) => artifact.id === previous)
        ? previous
        : next[0]?.id ?? null));
      setDirtyArtifactIds(new Set());
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setArtifactsError({ reason });
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [artifactsRevision, editing, service, skillPackage]);
  const selectedArtifact = artifacts?.find((artifact) => artifact.id === selectedArtifactId) ?? artifacts?.[0] ?? null;
  const selectedArtifactValues = selectedArtifact === null ? undefined : artifactDrafts[selectedArtifact.id];
  const update = (patch: Partial<PackageFormValues>): void => {
    setFormError(null);
    setErrorField(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const updateSelectedArtifact = (patch: Partial<ArtifactFormValues>): void => {
    if (selectedArtifact === null) return;
    const artifactId = selectedArtifact.id;
    setFormError(null);
    setErrorField(null);
    setArtifactDrafts((current) => {
      const existing = current[artifactId];
      return existing === undefined ? current : { ...current, [artifactId]: { ...existing, ...patch } };
    });
    setDirtyArtifactIds((current) => {
      if (current.has(artifactId)) return current;
      const next = new Set(current);
      next.add(artifactId);
      return next;
    });
  };
  const updateArtifact = (patch: Partial<ArtifactFormValues>): void => {
    setFormError(null);
    setErrorField(null);
    setValues((current) => ({ ...current, artifact: { ...current.artifact, ...patch } }));
  };
  const reject = (message: string, field: 'displayName' | 'roles' | 'artifact' | 'sortWeight'): void => {
    setFormError(message);
    setErrorField(field);
    touch(field);
    if (field === 'displayName') displayNameRef.current?.focus();
    else if (field === 'sortWeight') sortWeightRef.current?.focus();
    else if (field === 'roles') formRef.current?.querySelector<HTMLElement>('.ea-role-visibility-field input')?.focus();
    else formRef.current?.querySelector<HTMLElement>('.ea-skills-artifact-form input:not([type="radio"]), .ea-skills-artifact-form select')?.focus();
  };
  const handleArchiveUploaded = (uploaded: EnterpriseUploadedSkillArchive): void => {
    setValues((current) => ({
      ...current,
      displayName: current.displayName.trim().length > 0 ? current.displayName : (uploaded.name ?? current.displayName),
      summary: current.summary.trim().length > 0 ? current.summary : (uploaded.description ?? current.summary),
      artifact: {
        ...current.artifact,
        entrypoint: current.artifact.entrypoint.trim().length > 0 ? current.artifact.entrypoint : uploaded.skillFilePath,
      },
    }));
  };
  const hintId = (name: string): string => `${titleId}-${name}-hint`;
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const artifactUpdates: PackageArtifactUpdate[] = [];
    if (!editing) {
      if (values.artifact.versionLabel.trim().length === 0) {
        reject(messages.requiredVersionLabel, 'artifact'); return;
      }
      if (values.artifact.entrypoint.trim().length === 0) {
        reject(messages.requiredEntrypoint, 'artifact'); return;
      }
      if (artifactSourcesFromDrafts(artifactSourceDrafts).length === 0) {
        reject(messages.sourceSummaryEmpty, 'artifact'); return;
      }
    } else {
      for (const artifact of artifacts ?? []) {
        if (!dirtyArtifactIds.has(artifact.id)) continue;
        const draft = artifactDrafts[artifact.id];
        if (draft === undefined) continue;
        const artifactError = artifactValidationError(draft, messages);
        if (artifactError !== null) {
          reject(artifactError, 'artifact'); return;
        }
        if (skillPackage?.status === 'active' && draft.status !== 'published') {
          const otherPublished = (artifacts ?? []).some((entry) => {
            if (entry.id === artifact.id) return false;
            const status = dirtyArtifactIds.has(entry.id)
              ? artifactDrafts[entry.id]?.status ?? entry.status
              : entry.status;
            return status === 'published';
          });
          if (!otherPublished) {
            reject(messages.activePackageRequiresPublishedArtifact, 'artifact'); return;
          }
        }
        artifactUpdates.push({ artifactId: artifact.id, command: artifactCommandFromValues(draft) });
      }
    }
    if (values.displayName.trim().length === 0) { reject(messages.requiredDisplayName, 'displayName'); return; }
    if (values.sortWeight.trim().length > 0) {
      const parsed = Number(values.sortWeight.trim());
      if (!Number.isSafeInteger(parsed) || parsed < -2147483648 || parsed > 2147483647) {
        reject(messages.invalidSortWeight, 'sortWeight'); return;
      }
    }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'SELECTION_REQUIRED') { reject(messages.roleVisibilitySelectRequired, 'roles'); return; }
    if (validateRoleVisibilitySelection(values.roleVisibilityMode, values.allowedRoleCodes) === 'TOO_MANY_CODES') { reject(messages.validationFailed, 'roles'); return; }
    onSubmit({
      ...values,
      skillKey: editing
        ? values.skillKey
        : generateEntityCode(values.displayName, { prefix: 'skill.', fallback: 'skill', maxBaseLength: 40 }),
      code: editing
        ? values.code
        : generateEntityCode(values.displayName, { fallback: 'skill', maxBaseLength: 40 }),
      sources: editing ? [] : artifactSourcesFromDrafts(artifactSourceDrafts),
    }, artifactUpdates);
  };
  const combinedError = formError ?? error;
  const fieldErrorId = (name: string): string => `${titleId}-${name}-error`;
  const displayNameError = values.displayName.trim().length === 0 && (touched.displayName || errorField === 'displayName')
    ? messages.requiredDisplayName
    : null;
  const basicComplete = values.displayName.trim().length > 0;
  const artifactComplete = editing
    || (values.artifact.versionLabel.trim().length > 0
      && values.artifact.entrypoint.trim().length > 0
      && artifactSourcesFromDrafts(artifactSourceDrafts).length > 0);
  const sectionBadge = (complete: boolean): ReactNode => (complete ? (
    <span className="ea-skills-section-complete">✓ {messages.sectionComplete}</span>
  ) : null);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-skills-form-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header ea-skills-form-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editPackage : messages.createPackage}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form ref={formRef} className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
          <div className="ea-drawer-body">
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <p className="ea-drawer-hint">{editing ? messages.packageFormSubtitleEdit : messages.packageFormSubtitleCreate}</p>
            <section className="ea-form-section" aria-label={messages.basicInfo}>
              <div className="ea-skills-form-section-head">
                <span className="ea-skills-step-index" aria-hidden="true">1</span>
                <div>
                  <h3 className="ea-form-section-title">{messages.basicInfo}</h3>
                  <p>{messages.sectionBasicHint}</p>
                </div>
                {sectionBadge(basicComplete)}
              </div>
              {editing && skillPackage !== null ? (
                <div className="ea-skills-edit-identity">
                  <SkillAvatar skillPackage={skillPackage} />
                  <div>
                    <strong>{skillPackage.skillKey}</strong>
                    <span>{messages.code} {skillPackage.code}</span>
                  </div>
                  <small>{messages.editIdentityHint}</small>
                </div>
              ) : null}
              <label className="ea-form-field">
                <span>{messages.displayNameField} <em aria-hidden="true">*</em></span>
                <input
                  ref={displayNameRef}
                  value={values.displayName}
                  disabled={busy}
                  maxLength={255}
                  placeholder={messages.displayNameField}
                  aria-invalid={displayNameError !== null}
                  aria-describedby={displayNameError !== null ? fieldErrorId('display-name') : undefined}
                  onChange={(event) => update({ displayName: event.target.value })}
                  onBlur={() => touch('displayName')}
                />
                {displayNameError !== null ? <small id={fieldErrorId('display-name')} className="ea-skills-field-error">{displayNameError}</small> : null}
              </label>
              <label className="ea-form-field">
                <span>{messages.summary}</span>
                <input
                  value={values.summary}
                  disabled={busy}
                  aria-describedby={hintId('summary')}
                  onChange={(event) => update({ summary: event.target.value })}
                />
                <small id={hintId('summary')}>{messages.summaryFieldHint}</small>
              </label>
              <label className="ea-form-field">
                <span>{messages.descriptionField}</span>
                <textarea
                  value={values.description}
                  rows={5}
                  disabled={busy}
                  aria-describedby={hintId('description')}
                  onChange={(event) => update({ description: event.target.value })}
                />
                <small id={hintId('description')}>{messages.descriptionFieldHint}</small>
              </label>
            </section>
            {!editing ? (
              <section className="ea-form-section" aria-label={messages.initialArtifactTitle}>
                <div className="ea-skills-form-section-head">
                  <span className="ea-skills-step-index" aria-hidden="true">2</span>
                  <div>
                    <h3 className="ea-form-section-title">{messages.initialArtifactTitle}</h3>
                    <p>{messages.sectionInitialArtifactHint}</p>
                  </div>
                  {sectionBadge(artifactComplete)}
                </div>
                <SkillArtifactFields
                  values={values.artifact}
                  update={updateArtifact}
                  messages={messages}
                  busy={busy}
                  showSource={false}
                />
                <SkillArtifactSourceTabs
                  drafts={artifactSourceDrafts}
                  onChange={setArtifactSourceDrafts}
                  messages={messages}
                  busy={busy}
                  {...(onUploadFile === undefined ? {} : { onUploadFile })}
                  {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
                  onArchiveUploaded={handleArchiveUploaded}
                />
              </section>
            ) : (
              <section className="ea-form-section" aria-label={messages.artifacts}>
                <div className="ea-skills-form-section-head">
                  <span className="ea-skills-step-index" aria-hidden="true">2</span>
                  <div>
                    <h3 className="ea-form-section-title">{messages.artifacts}</h3>
                    <p>{messages.artifactEditSectionHint}</p>
                  </div>
                  {sectionBadge(selectedArtifact !== null)}
                </div>
                {artifactsError !== null ? (
                  <div className="ea-message is-error" role="alert">
                    <p>{messages.artifactsFailed}</p>
                    <button className="ea-text-button" type="button" onClick={() => setArtifactsRevision((value) => value + 1)}>
                      {messages.retry}
                    </button>
                  </div>
                ) : artifacts === null ? (
                  <p className="ea-panel-muted" role="status">{messages.artifactsLoading}</p>
                ) : artifacts.length === 0 ? (
                  <p className="ea-panel-muted">{messages.artifactsEmpty}</p>
                ) : selectedArtifact !== null && selectedArtifactValues !== undefined ? (
                  <>
                    {artifacts.length > 1 ? (
                      <div className="ea-tabs ea-skill-artifact-tabs" role="tablist" aria-label={messages.selectArtifactVersion}>
                        {artifacts.map((artifact) => {
                          const selected = artifact.id === selectedArtifact.id;
                          const draft = artifactDrafts[artifact.id];
                          return (
                            <button
                              key={artifact.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              className={`ea-tab${selected ? ' is-active' : ''}`}
                              disabled={busy}
                              onClick={() => setSelectedArtifactId(artifact.id)}
                            >
                              <span className="ea-skill-artifact-tab-version">{artifact.versionLabel}</span>
                              <span className="ea-skill-artifact-tab-meta">
                                {artifactStatusLabel(draft?.status ?? artifact.status, messages)}
                                {dirtyArtifactIds.has(artifact.id) ? ' · *' : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    <SkillArtifactFields
                      key={selectedArtifact.id}
                      values={selectedArtifactValues}
                      update={updateSelectedArtifact}
                      messages={messages}
                      busy={busy}
                      {...(onUploadFile === undefined ? {} : { onUploadFile })}
                      {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
                    />
                  </>
                ) : null}
              </section>
            )}
          </div>
          <footer className="ea-drawer-footer ea-drawer-footer-split">
            <span className="ea-skills-required-note">{messages.requiredFieldsHint}</span>
            <div>
              <button ref={closeRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}

function SkillArtifactFormDialog({ messages, busy, error, onUploadFile, drivePickerPort, onClose, onSubmit }: {
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  readonly drivePickerPort?: DrivePickerPort;
  readonly onClose: () => void;
  readonly onSubmit: (values: ArtifactFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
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
    if (validation !== null) {
      setFormError(validation);
      formRef.current?.querySelector<HTMLElement>('.ea-skills-artifact-form input:not([type="radio"]), .ea-skills-artifact-form select')?.focus();
      return;
    }
    onSubmit(values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-skills-form-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header ea-skills-form-header">
          <div>
            <h2 id={titleId}>{messages.addArtifact}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form ref={formRef} className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
          <div className="ea-drawer-body">
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            <p className="ea-drawer-hint">{messages.artifactFormHint}</p>
            <div className="ea-form-section">
              <SkillArtifactFields
                values={values}
                update={update}
                messages={messages}
                busy={busy}
                {...(onUploadFile === undefined ? {} : { onUploadFile })}
                {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
              />
            </div>
          </div>
          <footer className="ea-drawer-footer ea-drawer-footer-split">
            <span className="ea-skills-required-note">{messages.requiredFieldsHint}</span>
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

function SkillArtifactEditDialog({ service, skillPackage, initialArtifactId, messages, busy, error, onUploadFile, drivePickerPort, onClose, onSubmit }: {
  readonly service: EnterpriseAdminSkillsService;
  readonly skillPackage: EnterpriseSkillPackage;
  readonly initialArtifactId?: string;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  readonly drivePickerPort?: DrivePickerPort;
  readonly onClose: () => void;
  readonly onSubmit: (artifactId: string, values: ArtifactFormValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [artifacts, setArtifacts] = useState<readonly EnterpriseSkillArtifact[] | null>(null);
  const [loadError, setLoadError] = useState<SkillsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Readonly<Record<string, ArtifactFormValues>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setArtifacts(null);
    setLoadError(null);
    setDrafts({});
    void service.listArtifacts(skillPackage.id, controller.signal).then((next) => {
      if (!current) return;
      setArtifacts(next);
      const nextDrafts: Record<string, ArtifactFormValues> = {};
      for (const artifact of next) nextDrafts[artifact.id] = artifactFormValuesFromArtifact(artifact);
      setDrafts(nextDrafts);
      setSelectedId((previous) => {
        if (previous !== null && next.some((artifact) => artifact.id === previous)) return previous;
        if (initialArtifactId !== undefined && next.some((artifact) => artifact.id === initialArtifactId)) return initialArtifactId;
        return next[0]?.id ?? null;
      });
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError({ reason });
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [initialArtifactId, revision, service, skillPackage.id]);
  const selectedArtifact = artifacts?.find((artifact) => artifact.id === selectedId) ?? artifacts?.[0] ?? null;
  const values = selectedArtifact === null ? undefined : drafts[selectedArtifact.id];
  const update = (patch: Partial<ArtifactFormValues>): void => {
    if (selectedArtifact === null) return;
    const artifactId = selectedArtifact.id;
    setFormError(null);
    setDrafts((current) => {
      const existing = current[artifactId];
      return existing === undefined ? current : { ...current, [artifactId]: { ...existing, ...patch } };
    });
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (selectedArtifact === null || values === undefined) return;
    const validation = artifactValidationError(values, messages);
    if (validation !== null) {
      setFormError(validation);
      formRef.current?.querySelector<HTMLElement>('.ea-skills-artifact-form input:not([type="radio"]), .ea-skills-artifact-form select')?.focus();
      return;
    }
    if (skillPackage.status === 'active' && values.status !== 'published') {
      const otherPublished = (artifacts ?? []).some((artifact) => artifact.id !== selectedArtifact.id && artifact.status === 'published');
      if (!otherPublished) {
        setFormError(messages.activePackageRequiresPublishedArtifact);
        return;
      }
    }
    onSubmit(selectedArtifact.id, values);
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-skills-form-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header ea-skills-form-header">
          <div>
            <h2 id={titleId}>{messages.editArtifact}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        {selectedArtifact === null || values === undefined ? (
          <>
            <div className="ea-drawer-body">
              {loadError !== null ? (
                <div className="ea-message is-error" role="alert">
                  <p>{messages.artifactsFailed} {issueMessage(loadError, messages)}</p>
                  <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                </div>
              ) : artifacts === null ? (
                <p className="ea-panel-muted" role="status">{messages.artifactsLoading}</p>
              ) : (
                <p className="ea-panel-muted">{messages.artifactsEmpty}</p>
              )}
            </div>
            <footer className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
            </footer>
          </>
        ) : (
          <form ref={formRef} className="ea-drawer-form" onSubmit={submit} aria-busy={busy} noValidate>
            <div className="ea-drawer-body">
              {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
              <p className="ea-drawer-hint">{messages.editArtifactFormHint} · {skillPackage.name}</p>
              {(artifacts ?? []).length > 1 ? (
                <div className="ea-tabs ea-skill-artifact-tabs" role="tablist" aria-label={messages.selectArtifactVersion}>
                  {(artifacts ?? []).map((artifact) => {
                    const selected = artifact.id === selectedArtifact.id;
                    return (
                      <button
                        key={artifact.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={`ea-tab${selected ? ' is-active' : ''}`}
                        disabled={busy}
                        onClick={() => setSelectedId(artifact.id)}
                      >
                        <span className="ea-skill-artifact-tab-version">{artifact.versionLabel}</span>
                        <span className="ea-skill-artifact-tab-meta">{artifactStatusLabel(artifact.status, messages)}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <div className="ea-form-section">
                <SkillArtifactFields
                  key={selectedArtifact.id}
                  values={values}
                  update={update}
                  messages={messages}
                  busy={busy}
                  {...(onUploadFile === undefined ? {} : { onUploadFile })}
                  {...(drivePickerPort === undefined ? {} : { drivePickerPort })}
                />
              </div>
            </div>
            <footer className="ea-drawer-footer ea-drawer-footer-split">
              <span className="ea-skills-required-note">{messages.requiredFieldsHint}</span>
              <div>
                <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
                <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
              </div>
            </footer>
          </form>
        )}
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
              <table className="ea-table ea-skills-capabilities-table">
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
                      <td>
                        <span className="ea-table-title">
                          {capability.name}
                          {capability.active ? null : <small>{messages.statusDisabled}</small>}
                          {capability.shared ? <small>{messages.sharedCatalogReadOnly}</small> : null}
                        </span>
                      </td>
                      <td>{capability.capabilityKey}</td>
                      <td>{capability.riskLevel === 'privileged' ? messages.riskPrivileged : capability.riskLevel === 'sensitive' ? messages.riskSensitive : messages.riskStandard}</td>
                      <td className="ea-action-cell">
                        <button type="button" disabled={busy || capability.shared} onClick={() => onEdit(capability)}>{messages.edit}</button>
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
    if (values.name.trim().length === 0) { setFormError(messages.requiredDisplayName); return; }
    onSubmit(editing
      ? values
      : { ...values, capabilityKey: generateEntityCode(values.name, { prefix: 'capability.', fallback: 'capability', maxBaseLength: 40 }) });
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
              <table className="ea-table ea-skills-shelves-table">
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

function SkillFeaturedShelfFormDialog({ shelf, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly shelf: EnterpriseFeaturedShelf | null;
  readonly service: EnterpriseAdminSkillsService;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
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
  const [allowedRoleCodes, setAllowedRoleCodes] = useState<readonly string[]>(shelf?.allowedRoleCodes ?? []);
  const [roleVisibilityMode, setRoleVisibilityMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(shelf?.allowedRoleCodes));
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
    if (editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0 || members.some((member) => member.itemKey.length === 0)) { setFormError(messages.requiredShelfMember); return; }
    if (kind === 'item' && members.length !== 1) { setFormError(messages.itemShelfSingleMember); return; }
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
            <RoleVisibilityField
              mode={roleVisibilityMode}
              codes={allowedRoleCodes}
              busy={busy}
              labels={skillsRoleVisibilityLabels(messages)}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(mode, codes) => { setFormError(null); setRoleVisibilityMode(mode); setAllowedRoleCodes(codes); }}
            />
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
