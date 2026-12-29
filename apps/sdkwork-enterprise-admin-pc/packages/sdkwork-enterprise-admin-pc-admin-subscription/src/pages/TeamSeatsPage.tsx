import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type {
  TeamSeatAssignment,
  TeamSeatAuditEntry,
  TeamSeatBlacklistEntry,
  TeamSeatBulkReleaseResult,
  TeamSeatExportResult,
  TeamSeatPolicy,
  TeamSeatPolicyDeleteResult,
  TeamSeatUnmetCandidate,
} from '@sdkwork/membership-app-sdk';
import type {
  OrganizationDepartment,
  OrganizationMember,
  OrganizationPort,
} from '@sdkwork/enterprise-admin-pc-core';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import {
  DropdownMenu,
  Transfer,
  type DropdownMenuItem,
  type TransferLabels,
} from '@sdkwork/enterprise-admin-pc-ui';
import { teamSubscriptionMessagesFor, type TeamSubscriptionLocale, type TeamSubscriptionMessages } from '../i18n/index.ts';
import {
  isTeamSeatPermissionError,
  readTeamSeatErrorReason,
  type EnterpriseAdminTeamSubscriptionService,
  type TeamSeatAllocationType,
  type TeamSeatOverviewView,
  type TeamSeatPolicyDeleteDisposition,
  type TeamSeatSource,
  type TeamSeatState,
  type TeamSubscriptionOverviewView,
} from '../services/teamSubscriptionService.ts';
import type { TeamSeatCapabilities } from '../teamSeatCapabilities.ts';
import {
  allocationAnomalyMessage,
  formatCopy,
  formatDate,
  formatUtilization,
  serviceAvailabilityLabel,
  subscriptionStatusLabel,
} from '../components/TeamSubscriptionSummary.tsx';
import { TeamSeatSummary } from '../components/TeamSeatSummary.tsx';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { SeatShrinkDialog } from '../components/SeatShrinkDialog.tsx';
import { SeatDetailDrawer } from '../components/SeatDetailDrawer.tsx';
import { createSeatRequestKey } from '../seatRequestKey.ts';
import { scopedSeatIdentityFields, scopedSeatIdentityName } from '../seatIdentity.ts';
import { resolveSeatWriteAccess, type SeatWriteAccess } from '../seatAccess.ts';
import {
  seatSourceLabel,
  seatStateLabel,
} from '../seatLabels.ts';

const AUDIT_PAGE_SIZE = 20;
const SEAT_DEFAULT_PAGE_SIZE = 20;
const SEAT_PAGE_SIZES = [20, 50, 100] as const;
const ROSTER_PAGE_SIZE = 200;
const POLICY_PAGE_SIZE = 100;
const BLACKLIST_PAGE_SIZE = 100;
const UNMET_PAGE_SIZE = 100;

type SeatSource = TeamSeatSource;

type TeamSeatView = 'members' | 'policies' | 'blacklist' | 'audit';

interface SeatFilterState {
  readonly q: string;
  readonly source: 'all' | SeatSource;
  readonly state: 'all' | TeamSeatState;
}

const EMPTY_SEAT_FILTERS: SeatFilterState = { q: '', source: 'all', state: 'all' };

export interface TeamSeatUsageSummary {
  readonly seatId: string;
  readonly points: string;
  readonly requestCount: string;
}

/** Narrow usage reader injected from the owning CloudRouter summary service. */
export interface TeamSeatUsageReader {
  fetchSeatSummaries(query: {
    readonly membershipSeatAssignmentIds: readonly string[];
  }): Promise<readonly TeamSeatUsageSummary[]>;
}

type SeatUsageState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly summary: TeamSeatUsageSummary }
  | { readonly status: 'error' };

export interface TeamSeatsPageProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly organizationPort: OrganizationPort;
  readonly capabilities: TeamSeatCapabilities;
  readonly locale: TeamSubscriptionLocale;
  /** Opens the subscription page where the shared team package catalogue is. */
  readonly onOpenSubscription: () => void;
  /** CloudRouter per-seat usage summary reader; absent keeps the column honest. */
  readonly seatUsageReader?: TeamSeatUsageReader | null;
  /** Renders the owning CloudRouter consumption panel inside the detail drawer. */
  readonly renderSeatConsumption?: (seat: TeamSeatAssignment, displayName: string) => ReactNode;
}

/**
 * Token Plan enterprise seat management. Reads use the scoped seat overview so
 * restricted administrators only see the counts and rows inside their IAM
 * management scope. Mutations are guarded by the session-derived capabilities
 * and re-authorized by the owning membership service.
 */
export function TeamSeatsPage({
  service,
  organizationPort,
  capabilities,
  locale,
  onOpenSubscription,
  seatUsageReader = null,
  renderSeatConsumption,
}: TeamSeatsPageProps) {
  const messages = teamSubscriptionMessagesFor(locale);
  const [overview, setOverview] = useState<TeamSeatOverviewView | null>(null);
  const [subscription, setSubscription] = useState<TeamSubscriptionOverviewView | null>(null);
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [rosterCandidates, setRosterCandidates] = useState<readonly OrganizationMember[]>([]);
  const [departments, setDepartments] = useState<readonly OrganizationDepartment[]>([]);
  const [policies, setPolicies] = useState<readonly TeamSeatPolicy[]>([]);
  const [unmet, setUnmet] = useState<readonly TeamSeatUnmetCandidate[]>([]);
  const [blacklist, setBlacklist] = useState<readonly TeamSeatBlacklistEntry[]>([]);
  const [loading, setLoading] = useState(capabilities.read);
  const [error, setError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [detailsError, setDetailsError] = useState(false);
  const [blacklistError, setBlacklistError] = useState(false);
  const [departmentLoadFailed, setDepartmentLoadFailed] = useState(false);
  const [enrichmentError, setEnrichmentError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const policiesLoadedKey = useRef('');
  const unmetLoadedKey = useRef('');
  const blacklistLoadedKey = useRef('');
  const auditLoadedKey = useRef('');
  const rosterCache = useRef(new Map<string, {
    readonly organizationPort: OrganizationPort;
    readonly items: readonly OrganizationMember[];
  }>());

  // Server-paginated seat list (filters and page live on the server).
  const [seats, setSeats] = useState<readonly TeamSeatAssignment[]>([]);
  const [seatTotal, setSeatTotal] = useState(0);
  const [seatPage, setSeatPage] = useState(1);
  const [seatPageSize, setSeatPageSize] = useState(SEAT_DEFAULT_PAGE_SIZE);
  const [seatHasMore, setSeatHasMore] = useState(false);
  const [seatFilters, setSeatFilters] = useState<SeatFilterState>(EMPTY_SEAT_FILTERS);
  const [seatQuery, setSeatQuery] = useState<SeatFilterState>(EMPTY_SEAT_FILTERS);
  const [seatListLoading, setSeatListLoading] = useState(false);
  const [seatListError, setSeatListError] = useState<'load' | 'forbidden' | null>(null);
  const [seatListRevision, setSeatListRevision] = useState(0);
  const [seatUsage, setSeatUsage] = useState<ReadonlyMap<string, SeatUsageState>>(() => new Map());
  const seatRequest = useRef(0);

  // Seat audit (full-organization read scope only).
  const [auditItems, setAuditItems] = useState<readonly TeamSeatAuditEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<'load' | 'forbidden' | null>(null);
  const [auditDetailTarget, setAuditDetailTarget] = useState<TeamSeatAuditEntry | null>(null);

  // Server-paginated policy, unmet-candidate and blacklist views.
  const [policyPage, setPolicyPage] = useState(1);
  const [policyTotal, setPolicyTotal] = useState(0);
  const [policyHasMore, setPolicyHasMore] = useState(false);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [unmetPage, setUnmetPage] = useState(1);
  const [unmetTotal, setUnmetTotal] = useState(0);
  const [unmetHasMore, setUnmetHasMore] = useState(false);
  const [unmetLoading, setUnmetLoading] = useState(false);
  const [blacklistPage, setBlacklistPage] = useState(1);
  const [blacklistTotal, setBlacklistTotal] = useState(0);
  const [blacklistHasMore, setBlacklistHasMore] = useState(false);
  const [blacklistLoading, setBlacklistLoading] = useState(false);

  const [assignOpen, setAssignOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<TeamSeatAssignment | null>(null);
  const [detailTarget, setDetailTarget] = useState<TeamSeatAssignment | null>(null);

  const [selectedSeats, setSelectedSeats] = useState<ReadonlyMap<string, TeamSeatAssignment>>(() => new Map());
  const [bulkOpen, setBulkOpen] = useState(false);
  /** Snapshot of the payload the current idempotency key was created for. */
  const [bulkTargets, setBulkTargets] = useState<readonly TeamSeatAssignment[]>([]);
  const [bulkIdempotencyKey, setBulkIdempotencyKey] = useState('');
  const [bulkResult, setBulkResult] = useState<TeamSeatBulkReleaseResult | null>(null);
  const [bulkError, setBulkError] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const bulkKeyRef = useRef<{ readonly key: string; readonly signature: string } | null>(null);
  const bulkHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const [policyDeleteResult, setPolicyDeleteResult] = useState<TeamSeatPolicyDeleteResult | null>(null);
  const [shrinkOpen, setShrinkOpen] = useState(false);

  const [autoAssign, setAutoAssign] = useState(false);
  const [policyDepartmentId, setPolicyDepartmentId] = useState('');
  const [policyAllocationType, setPolicyAllocationType] = useState<TeamSeatAllocationType>('auto');
  const [policyValidation, setPolicyValidation] = useState('');
  const [allocationTarget, setAllocationTarget] = useState<TeamSeatPolicy | null>(null);
  const [allocationNext, setAllocationNext] = useState<TeamSeatAllocationType>('auto');
  const [deleteTarget, setDeleteTarget] = useState<TeamSeatPolicy | null>(null);
  const [deleteDisposition, setDeleteDisposition] = useState<TeamSeatPolicyDeleteDisposition | null>(null);
  const [deleteValidation, setDeleteValidation] = useState('');
  const [unmetPolicyId, setUnmetPolicyId] = useState('');
  const [blacklistUserId, setBlacklistUserId] = useState('');
  const [blacklistReason, setBlacklistReason] = useState('');
  const [blacklistValidation, setBlacklistValidation] = useState('');
  const [blacklistAddOpen, setBlacklistAddOpen] = useState(false);
  const [blacklistAddSelected, setBlacklistAddSelected] = useState<readonly string[]>([]);
  const [blacklistRemoveTargets, setBlacklistRemoveTargets] = useState<readonly TeamSeatBlacklistEntry[]>([]);
  const [blacklistQuery, setBlacklistQuery] = useState('');
  const [selectedBlacklist, setSelectedBlacklist] = useState<ReadonlySet<string>>(() => new Set());
  const [view, setView] = useState<TeamSeatView>('members');
  const [exportOpen, setExportOpen] = useState(false);

  const [exportQuery, setExportQuery] = useState('');
  const [exportState, setExportState] = useState<'all' | 'active' | 'suspended'>('all');
  const [exportSource, setExportSource] = useState<'all' | SeatSource>('all');
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<TeamSeatExportResult | null>(null);
  const [exportError, setExportError] = useState('');
  const exportRequest = useRef(0);

  const fullScope = overview?.managementScope === 'all_organization';
  const hasSubscription = overview?.hasSubscription === true;
  const canAssign = capabilities.read && capabilities.manage && hasSubscription;
  const canReleaseSeats = capabilities.read && capabilities.manage && hasSubscription;
  const canSeeDetails = capabilities.read && fullScope === true;
  const canSeeAudit = canSeeDetails;
  const canManageBlacklist = capabilities.read && capabilities.manage && hasSubscription;
  const canManagePolicies = fullScope === true
    && capabilities.read
    && capabilities.manage
    && overview?.canManagePolicies === true;
  const available = overview?.organizationSeatsAvailable ?? 0;
  const anomalyText = overview === null ? undefined : allocationAnomalyMessage(overview, messages);

  const writeAccess = overview === null ? null : resolveSeatWriteAccess(overview, subscription, messages);
  const subscriptionActive = writeAccess?.statusAllowsWrites === true;
  // Policy configuration is not new occupancy: the owning service allows it
  // while the subscription term is usable even if new allocation is paused
  // by account service availability. Keep status/expiry gating, but do not
  // inherit the assignment availability gate here.
  const canConfigurePolicies = canManagePolicies
    && writeAccess?.statusAllowsWrites === true
    && writeAccess.expiryAllowsWrites === true;
  /** Status, expiry and service availability permit new seat occupancy. */
  const canWriteSeats = canAssign && writeAccess?.allowed === true;
  /** New occupancy is also blocked by the server-reported seat data anomaly. */
  const canMutateSeats = canWriteSeats && overview?.allocationBlocked !== true;
  /** Reconcile/allocate are narrower: the owning service allows active|grace only. */
  const canReconcileSeats = canMutateSeats && writeAccess?.statusAllowsReconcile === true;
  // Blacklisting is a protective action: the backend permits it whenever the
  // latest bound subscription exists, even if occupancy is paused (expired
  // term, zero Credits, or an allocation anomaly). Do not inherit the
  // new-occupancy gate here.
  const canMutateBlacklist = canManageBlacklist;
  const mutationBlockedReason = !hasSubscription || !capabilities.manage || anomalyText !== undefined
    ? undefined
    : writeAccess?.blockedReason;
  const assignBlockedReason = mutationBlockedReason ?? (available <= 0 ? messages.seatsExhausted : undefined);
  const reconcileBlockedReason = canReconcileSeats || !hasSubscription || !fullScope || !capabilities.manage
    ? undefined
    : writeAccess?.reconcileBlockedReason ?? (available <= 0 ? messages.seatsExhausted : mutationBlockedReason);
  const shrinkEntryVisible = fullScope === true && capabilities.read && capabilities.manage && hasSubscription;
  const shrinkBlocker = resolveShrinkBlocker({
    visible: shrinkEntryVisible,
    hasSubscription,
    subscription,
    overview,
    writeAccess,
    anomalyText,
    messages,
  });
  const effectiveCanExport = capabilities.export && (capabilities.read ? overview?.canExport === true : true);
  const suspendedCount = seats.filter((seat) => seat.state === 'suspended').length;
  // The unmet list is filtered and paginated by the owning membership API.
  const filteredUnmet = unmet;
  const availableSeatTabs: readonly TeamSeatView[] = [
    'members',
    ...(canSeeDetails === true ? ['policies' as const] : []),
    ...(canSeeAudit ? ['audit' as const] : []),
  ];
  const activeView: TeamSeatView = view === 'blacklist'
    ? (capabilities.read ? 'blacklist' : 'members')
    : availableSeatTabs.includes(view) ? view : 'members';
  const inBlacklistView = activeView === 'blacklist' && hasSubscription;
  // Seat rows carry the backend-scoped member identity. Only the visible rows
  // of the active view (and any explicitly opened member dialog target) need
  // IAM name projection; fetch those ids in one scoped batch instead of
  // walking the complete organization roster.
  const seatsNeedRoster = seats.some((seat) => (
    [seat.memberName, seat.memberUsername, seat.memberOneId, seat.memberEmail, seat.memberPhone]
      .every((value) => typeof value !== 'string' || value.trim().length === 0)
  ));
  const rosterBatchIds = useMemo(() => {
    if (!capabilities.read || fullScope !== true || !hasSubscription) return [];
    const ids = new Set<string>();
    if (activeView === 'members' && seatsNeedRoster) {
      for (const seat of seats) ids.add(seat.userId);
    }
    if (activeView === 'blacklist') {
      for (const entry of blacklist) ids.add(entry.userId);
    }
    if (activeView === 'policies') {
      for (const candidate of unmet) ids.add(candidate.userId);
    }
    if (activeView === 'audit') {
      for (const entry of auditItems) {
        if (entry.userId !== null) ids.add(entry.userId);
      }
    }
    for (const target of [releaseTarget, detailTarget, auditDetailTarget]) {
      if (target !== null && target.userId !== null) ids.add(target.userId);
    }
    return [...ids].filter((id) => id.length > 0).slice(0, 200);
  }, [
    activeView,
    auditDetailTarget,
    auditItems,
    blacklist,
    capabilities.read,
    detailTarget,
    fullScope,
    hasSubscription,
    releaseTarget,
    seats,
    seatsNeedRoster,
    unmet,
  ]);
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const departmentById = useMemo(() => new Map(departments.map((department) => [department.id, department])), [departments]);
  const selectedSeatIds = useMemo(() => new Set(selectedSeats.keys()), [selectedSeats]);
  const allPageSelected = seats.length > 0 && seats.every((seat) => selectedSeatIds.has(seat.userId));
  const seatTotalPages = seatTotal > 0 ? Math.max(1, Math.ceil(seatTotal / Math.max(1, seatPageSize))) : 1;
  const auditTotalPages = auditTotal > 0 ? Math.max(1, Math.ceil(auditTotal / AUDIT_PAGE_SIZE)) : 1;
  const policyTotalPages = policyTotal > 0 ? Math.max(1, Math.ceil(policyTotal / POLICY_PAGE_SIZE)) : 1;
  const unmetTotalPages = unmetTotal > 0 ? Math.max(1, Math.ceil(unmetTotal / UNMET_PAGE_SIZE)) : 1;
  const blacklistTotalPages = blacklistTotal > 0 ? Math.max(1, Math.ceil(blacklistTotal / BLACKLIST_PAGE_SIZE)) : 1;
  const blacklistSearchTerm = blacklistQuery.trim().toLowerCase();
  const blacklistSearchPlaceholder = fullScope === true
    ? messages.blacklistSearchPlaceholder
    : messages.blacklistSearchPlaceholderScoped;
  const filteredBlacklist = blacklistSearchTerm.length === 0 ? blacklist : blacklist.filter((entry) => {
    const member = memberById.get(entry.userId);
    return [entry.userId, member?.name, member?.username, member?.email, member?.phone]
      .some((value) => (value ?? '').toLowerCase().includes(blacklistSearchTerm));
  });
  const allFilteredBlacklistSelected = filteredBlacklist.length > 0
    && filteredBlacklist.every((entry) => selectedBlacklist.has(entry.userId));
  const blacklistedUserIds = useMemo(() => new Set(blacklist.map((entry) => entry.userId)), [blacklist]);
  const blacklistCandidateItems = useMemo(() => rosterCandidates
    .filter((member) => !blacklistedUserIds.has(member.id))
    .map((member) => ({
      id: member.id,
      title: member.name,
      description: [member.username, member.email].filter((value) => value.trim().length > 0).join(' · '),
      leading: member.name.trim().charAt(0) || '?',
      searchText: [member.id, member.username, member.email, member.phone].join(' '),
    })), [blacklistedUserIds, rosterCandidates]);

  const reload = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);
  const refresh = useCallback((): void => {
    // A mutation invalidates any bulk selection snapshot: rows may have moved
    // or been released and the idempotency key belongs to the old payload.
    setSelectedSeats(new Map());
    setSelectedBlacklist(new Set());
    bulkKeyRef.current = null;
    reload();
  }, [reload]);

  // Overview and the supplemental owner reads (subscription enrichment, policies,
  // unmet, blacklist). The blacklist read is scoped by the backend for restricted
  // callers, so it is loaded for every seat read scope.
  useEffect(() => {
    const id = ++request.current;
    setError(false);
    setForbidden(false);
    setDetailsError(false);
    setBlacklistError(false);
    setDepartmentLoadFailed(false);
    setEnrichmentError(false);
    if (!capabilities.read) {
      setOverview(null);
      setSubscription(null);
      setMembers([]);
      setDepartments([]);
      setPolicies([]);
      setUnmet([]);
      setBlacklist([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const nextOverview = await service.getSeatOverview();
        if (id !== request.current) return;
        setOverview(nextOverview);
        if (!nextOverview.hasSubscription) {
          setSubscription(null);
          setMembers([]);
          setDepartments([]);
          setPolicies([]);
          setUnmet([]);
          setBlacklist([]);
          setEnrichmentError(false);
          return;
        }
        const allOrganization = nextOverview.managementScope === 'all_organization';
        const readDetails = allOrganization && capabilities.read;
        const [subscriptionResult, departmentResult] = await Promise.all([
          // Full-organization seat readers get status/expiry enrichment without
          // also holding the generic membership read permission.
          allOrganization
            ? settled(service.getSubscription(), null)
            : Promise.resolve({ ok: false, value: null }),
          readDetails
            ? settled(organizationPort.listDepartments(), [] as readonly OrganizationDepartment[])
            : Promise.resolve({ ok: true, value: [] as readonly OrganizationDepartment[] }),
        ]);
        if (id !== request.current) return;
        setSubscription(subscriptionResult.ok ? subscriptionResult.value : null);
        setDepartments(departmentResult.value);
        setDepartmentLoadFailed(!departmentResult.ok);
        // Policy, unmet and blacklist views load one server page on demand in
        // their own effects (active tab only) instead of walking every page.
        setDetailsError(false);
        setBlacklistError(false);
        setEnrichmentError(
          allOrganization
          && (!subscriptionResult.ok || !departmentResult.ok),
        );
        const nextSubscription = subscriptionResult.ok ? subscriptionResult.value : null;
        if (nextSubscription !== null) setAutoAssign(nextSubscription.autoAssignSeat);
      } catch (reason: unknown) {
        if (id !== request.current) return;
        if (isTeamSeatPermissionError(reason)) {
          setOverview(null);
          setSubscription(null);
          setSeats([]);
          setMembers([]);
          setDepartments([]);
          setPolicies([]);
          setPolicyTotal(0);
          setUnmet([]);
          setUnmetTotal(0);
          setBlacklist([]);
          setBlacklistTotal(0);
          setForbidden(true);
          setEnrichmentError(false);
        } else {
          setError(true);
          setEnrichmentError(false);
        }
      } finally {
        if (id === request.current) setLoading(false);
      }
    })();
  }, [
    capabilities.manage,
    capabilities.read,
    organizationPort,
    revision,
    service,
  ]);

  // Resolve only the visible row ids for the active view in one batch.
  const rosterBatchKey = rosterBatchIds.join('|');
  useEffect(() => {
    if (rosterBatchIds.length === 0) {
      setMembers([]);
      return undefined;
    }
    const cacheKey = `${revision}:${rosterBatchKey}`;
    const cached = rosterCache.current.get(cacheKey);
    if (cached !== undefined && cached.organizationPort === organizationPort) {
      setMembers(cached.items);
      return undefined;
    }
    let active = true;
    void organizationPort.listMembers({
      departmentId: null,
      includeDescendants: false,
      keyword: '',
      status: 'all',
      userIds: rosterBatchIds,
      page: 1,
      pageSize: rosterBatchIds.length,
    }).then((result) => {
      if (!active) return;
      rosterCache.current.set(cacheKey, { organizationPort, items: result.items });
      setMembers(result.items);
    }).catch(() => {
      if (!active) return;
      setMembers([]);
      setEnrichmentError(true);
    });
    return () => { active = false; };
  }, [organizationPort, revision, rosterBatchIds, rosterBatchKey]);

  // The blacklist add dialog searches the active organization roster; load it
  // only for this explicit action, never for normal seat/policy/audit views.
  useEffect(() => {
    if (!blacklistAddOpen || !capabilities.read || fullScope !== true || !hasSubscription) return undefined;
    let active = true;
    void loadRoster(organizationPort).then((next) => {
      if (active) setRosterCandidates(next);
    }).catch(() => {
      if (active) setRosterCandidates([]);
    });
    return () => { active = false; };
  }, [blacklistAddOpen, capabilities.read, fullScope, hasSubscription, organizationPort, revision]);

  // Department policies tab: one server page per request (active tab only).
  useEffect(() => {
    if (activeView !== 'policies' || !canSeeDetails || !hasSubscription) return undefined;
    const loadKey = `${policyPage}:${revision}`;
    if (policiesLoadedKey.current === loadKey) return undefined;
    let active = true;
    setPoliciesLoading(true);
    setDetailsError(false);
    void service.listSeatPolicies(policyPage, POLICY_PAGE_SIZE).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, Math.ceil(result.total / Math.max(1, result.pageSize)));
      setPolicies(result.items);
      setPolicyTotal(result.total);
      setPolicyHasMore(result.hasMore ?? result.page < lastPage);
      policiesLoadedKey.current = loadKey;
      if (result.page > lastPage) setPolicyPage(lastPage);
    }).catch(() => {
      if (!active) return;
      setPolicies([]);
      setPolicyTotal(0);
      setPolicyHasMore(false);
      setDetailsError(true);
    }).finally(() => {
      if (active) setPoliciesLoading(false);
    });
    return () => { active = false; };
  }, [activeView, canSeeDetails, hasSubscription, policyPage, revision, service]);

  // Unmet candidates: server-filtered by policy and server-paginated.
  useEffect(() => {
    if (activeView !== 'policies' || !canSeeDetails || !hasSubscription) return undefined;
    const loadKey = `${unmetPage}:${unmetPolicyId}:${revision}`;
    if (unmetLoadedKey.current === loadKey) return undefined;
    let active = true;
    setUnmetLoading(true);
    void service.listUnmetSeatCandidates(
      unmetPolicyId.length === 0 ? null : unmetPolicyId,
      unmetPage,
      UNMET_PAGE_SIZE,
    ).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, Math.ceil(result.total / Math.max(1, result.pageSize)));
      setUnmet(result.items);
      setUnmetTotal(result.total);
      setUnmetHasMore(result.hasMore ?? result.page < lastPage);
      unmetLoadedKey.current = loadKey;
      if (result.page > lastPage) setUnmetPage(lastPage);
    }).catch(() => {
      if (!active) return;
      setUnmet([]);
      setUnmetTotal(0);
      setUnmetHasMore(false);
      setDetailsError(true);
    }).finally(() => {
      if (active) setUnmetLoading(false);
    });
    return () => { active = false; };
  }, [activeView, canSeeDetails, hasSubscription, unmetPage, unmetPolicyId, revision, service]);

  // Member blacklist view: one server page per request (active view only).
  useEffect(() => {
    if (activeView !== 'blacklist' || !capabilities.read || !hasSubscription) return undefined;
    const loadKey = `${blacklistPage}:${revision}`;
    if (blacklistLoadedKey.current === loadKey) return undefined;
    let active = true;
    setBlacklistLoading(true);
    setBlacklistError(false);
    void service.listSeatBlacklist(blacklistPage, BLACKLIST_PAGE_SIZE).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, Math.ceil(result.total / Math.max(1, result.pageSize)));
      setBlacklist(result.items);
      setBlacklistTotal(result.total);
      setBlacklistHasMore(result.hasMore ?? result.page < lastPage);
      blacklistLoadedKey.current = loadKey;
      if (result.page > lastPage) setBlacklistPage(lastPage);
    }).catch(() => {
      if (!active) return;
      setBlacklist([]);
      setBlacklistTotal(0);
      setBlacklistHasMore(false);
      setBlacklistError(true);
    }).finally(() => {
      if (active) setBlacklistLoading(false);
    });
    return () => { active = false; };
  }, [activeView, blacklistPage, capabilities.read, hasSubscription, revision, service]);

  // True server pagination: only the requested page leaves the browser.
  useEffect(() => {
    const id = ++seatRequest.current;
    setSeatListError(null);
    if (!capabilities.read || overview === null || overview.hasSubscription !== true) {
      setSeats([]);
      setSeatTotal(0);
      setSeatHasMore(false);
      setSeatListLoading(false);
      return;
    }
    setSeatListLoading(true);
    void (async () => {
      try {
        const result = await service.listSeats({
          page: seatPage,
          pageSize: seatPageSize,
          q: seatQuery.q.trim(),
          source: seatQuery.source === 'all' ? null : seatQuery.source,
          state: seatQuery.state === 'all' ? null : seatQuery.state,
        });
        if (id !== seatRequest.current) return;
        setSeats(result.items);
        setSeatTotal(result.total);
        setSeatHasMore(result.hasMore);
        setSeatPage(result.page);
        setSeatPageSize(result.pageSize);
      } catch (reason: unknown) {
        if (id !== seatRequest.current) return;
        setSeats([]);
        setSeatTotal(0);
        setSeatHasMore(false);
        setSeatListError(isTeamSeatPermissionError(reason) ? 'forbidden' : 'load');
      } finally {
        if (id === seatRequest.current) setSeatListLoading(false);
      }
    })();
  }, [
    capabilities.read,
    overview,
    revision,
    seatListRevision,
    seatPage,
    seatPageSize,
    seatQuery,
    service,
  ]);

  // Per-seat usage points come from the owning CloudRouter batch summary
  // endpoint: the visible page issues ONE bounded request independent of the
  // seat count. Failure marks the usage column unavailable without retrying
  // per row.
  useEffect(() => {
    if (seatUsageReader === null || seats.length === 0) {
      setSeatUsage(new Map());
      return;
    }
    let active = true;
    const assignmentIdOf = (seat: TeamSeatAssignment): string => (
      typeof seat.assignmentId === 'string' ? seat.assignmentId.trim() : ''
    );
    const assignmentIds: string[] = [];
    const initial = new Map<string, SeatUsageState>();
    for (const seat of seats) {
      const assignmentId = assignmentIdOf(seat);
      if (assignmentId.length === 0) {
        // Legacy or partial membership rows cannot be attributed; never send an
        // empty selector to the CloudRouter summary endpoint.
        initial.set(assignmentId, { status: 'error' });
        continue;
      }
      initial.set(assignmentId, { status: 'loading' });
      if (!assignmentIds.includes(assignmentId)) assignmentIds.push(assignmentId);
    }
    setSeatUsage(initial);
    if (assignmentIds.length === 0) {
      return () => { active = false; };
    }
    void seatUsageReader.fetchSeatSummaries({ membershipSeatAssignmentIds: assignmentIds }).then((summaries) => {
      if (!active) return;
      const bySeat = new Map(summaries.map((summary) => [summary.seatId, summary]));
      const entries = new Map<string, SeatUsageState>();
      for (const seat of seats) {
        const assignmentId = assignmentIdOf(seat);
        const summary = assignmentId.length === 0 ? undefined : bySeat.get(assignmentId);
        entries.set(
          assignmentId,
          assignmentId.length > 0 && summary !== undefined
            ? {
                status: 'ready',
                summary: {
                  seatId: assignmentId,
                  points: summary.points,
                  requestCount: summary.requestCount,
                },
              }
            : { status: 'error' },
        );
      }
      setSeatUsage(entries);
    }).catch(() => {
      if (!active) return;
      const entries = new Map<string, SeatUsageState>();
      for (const seat of seats) entries.set(assignmentIdOf(seat), { status: 'error' });
      setSeatUsage(entries);
    });
    return () => { active = false; };
  }, [seatUsageReader, seats]);

  // The audit is a full-organization seat-read operation and loads only when
  // its view is active (one cached read per page/revision).
  useEffect(() => {
    let active = true;
    if (!canSeeAudit || !hasSubscription) {
      auditLoadedKey.current = '';
      setAuditError(null);
      setAuditItems([]);
      setAuditTotal(0);
      setAuditHasMore(false);
      setAuditLoading(false);
      return () => { active = false; };
    }
    if (activeView !== 'audit') return () => { active = false; };
    const loadKey = `${auditPage}:${revision}`;
    if (auditLoadedKey.current === loadKey) return () => { active = false; };
    setAuditError(null);
    setAuditLoading(true);
    void service.listSeatAudit(auditPage, AUDIT_PAGE_SIZE).then((result) => {
      if (!active) return;
      setAuditItems(result.items);
      setAuditTotal(result.total);
      setAuditHasMore(result.hasMore);
      auditLoadedKey.current = loadKey;
    }).catch((reason: unknown) => {
      if (!active) return;
      setAuditItems([]);
      setAuditTotal(0);
      setAuditHasMore(false);
      setAuditError(isTeamSeatPermissionError(reason) ? 'forbidden' : 'load');
    }).finally(() => {
      if (active) setAuditLoading(false);
    });
    return () => { active = false; };
  }, [activeView, auditPage, canSeeAudit, hasSubscription, revision, service]);

  useEffect(() => {
    if (bulkOpen && bulkResult !== null) {
      // The confirm button disappears when the async result replaces the
      // confirmation view; move focus onto the result heading instead of
      // leaving it on a detached node.
      bulkHeadingRef.current?.focus();
    }
  }, [bulkOpen, bulkResult]);

  useEffect(() => {
    if (unmetPolicyId.length === 0) return;
    const selectedIsAutoPolicy = policies.some(
      (policy) => policy.policyId === unmetPolicyId && policy.allocationType === 'auto',
    );
    if (!selectedIsAutoPolicy) {
      setUnmetPolicyId('');
      setUnmetPage(1);
    }
  }, [policies, unmetPolicyId]);

  useEffect(() => {
    // A result belongs to the exact filter snapshot that produced it. Do not
    // let an old CSV remain downloadable after the operator changes a filter,
    // and ignore an in-flight response that belongs to the old snapshot.
    exportRequest.current += 1;
    setExportResult(null);
    setExportError('');
    setExporting(false);
  }, [exportQuery, exportSource, exportState]);

  /**
   * Operation outcomes are toasts: successes fade on their own, while failures
   * stay until the operator dismisses them so partial batch detail is not
   * lost. Contextual warnings, form validation and load-failure states stay
   * inline because they explain a persistent page state.
   */
  const showOperationFailure = useCallback((description: string): void => {
    showErrorToast(
      messages.operationFailed,
      description === messages.operationFailed ? undefined : description,
      { durationMs: 0 },
    );
  }, [messages]);

  const run = useCallback((action: () => Promise<void>): void => {
    setBusy(true);
    void action().catch((reason: unknown) => {
      // A failed mutation may have changed server state (or the cached
      // version); always re-read the overview, subscription version and seats.
      refresh();
      if (isTeamSeatPermissionError(reason)) {
        showOperationFailure(messages.permissionDenied);
        return;
      }
      const reasonText = readTeamSeatErrorReason(reason);
      if (reasonText === 'team_subscription_inactive') {
        showOperationFailure(messages.actionRequiresActiveSubscription);
      } else if (reasonText === 'seat_auto_assigned') {
        showOperationFailure(messages.releaseDisabledAuto);
      } else if (reasonText === 'seat_source_readonly') {
        showOperationFailure(messages.releaseDisabledExternal);
      } else if (reasonText === 'seat_capacity_exceeded') {
        showOperationFailure(messages.seatsExhausted);
      } else {
        showOperationFailure(messages.operationFailed);
      }
    }).finally(() => {
      setBusy(false);
    });
  }, [messages, refresh, showOperationFailure]);

  const reconcile = (): void => {
    run(async () => {
      await service.reconcileSeats();
      showSuccessToast(messages.reconcileSuccess);
      refresh();
    });
  };

  const allocate = (): void => {
    run(async () => {
      const granted = await service.allocateSeats();
      showSuccessToast(granted.length === 0 ? messages.allocateNone : messages.allocateSuccess);
      refresh();
    });
  };

  const savePolicy = (): void => {
    if (!canConfigurePolicies) {
      showOperationFailure(writeAccess?.blockedReason ?? messages.actionRequiresActiveSubscription);
      return;
    }
    run(async () => {
      const updated = await service.updateSeatPolicy({ seatPolicy: 'strict', autoAssignSeat: autoAssign });
      setSubscription(updated);
      showSuccessToast(messages.policySaved);
      refresh();
    });
  };

  const assign = (userId: string, alreadySeated = false): void => {
    setAssignOpen(false);
    run(async () => {
      await service.assignSeat(userId);
      showSuccessToast(alreadySeated ? messages.assignDirectSourceSuccess : messages.assignSuccess);
      refresh();
    });
  };

  const triggerLogin = (userId: string): void => {
    setLoginOpen(false);
    run(async () => {
      await service.triggerSeatLogin(userId);
      showSuccessToast(messages.triggerLoginSuccess);
      refresh();
    });
  };

  const release = (): void => {
    const target = releaseTarget;
    setReleaseTarget(null);
    if (target === null) return;
    run(async () => {
      await service.revokeSeat(target.userId);
      showSuccessToast(messages.releaseSuccess);
      refresh();
    });
  };

  const createPolicy = (): void => {
    if (!canConfigurePolicies) {
      showOperationFailure(writeAccess?.blockedReason ?? messages.actionRequiresActiveSubscription);
      return;
    }
    if (policyDepartmentId.trim().length === 0) {
      setPolicyValidation(messages.policyDepartmentRequired);
      return;
    }
    setPolicyValidation('');
    run(async () => {
      await service.createSeatPolicy(policyDepartmentId, policyAllocationType);
      showSuccessToast(messages.policyCreated);
      setPolicyDepartmentId('');
      setPolicyAllocationType('auto');
      refresh();
    });
  };

  const confirmAllocationUpdate = (): void => {
    const target = allocationTarget;
    if (target === null) return;
    if (!canConfigurePolicies) {
      showOperationFailure(writeAccess?.blockedReason ?? messages.actionRequiresActiveSubscription);
      return;
    }
    setAllocationTarget(null);
    run(async () => {
      await service.updateSeatPolicyAllocation(target.policyId, allocationNext);
      showSuccessToast(messages.policyUpdateSuccess);
      refresh();
    });
  };

  const confirmPolicyDelete = (): void => {
    const target = deleteTarget;
    if (target === null) return;
    if (deleteDisposition === null) {
      setDeleteValidation(messages.policyDeleteDispositionRequired);
      return;
    }
    setDeleteValidation('');
    setDeleteTarget(null);
    const disposition = deleteDisposition;
    setDeleteDisposition(null);
    run(async () => {
      const result = await service.deleteSeatPolicy(target.policyId, disposition);
      setPolicyDeleteResult(result);
      showSuccessToast(messages.policyDeleteSuccess);
      refresh();
    });
  };

  const addBlacklist = (): void => {
    if (blacklistUserId.trim().length === 0) {
      setBlacklistValidation(messages.userIdRequired);
      return;
    }
    setBlacklistValidation('');
    const userId = blacklistUserId;
    const reason = blacklistReason;
    run(async () => {
      await service.addSeatBlacklist(userId, reason);
      showSuccessToast(messages.blacklistAddSuccess);
      setBlacklistUserId('');
      setBlacklistReason('');
      setBlacklistAddOpen(false);
      refresh();
    });
  };

  const addSelectedBlacklist = (): void => {
    const userIds = [...blacklistAddSelected];
    if (userIds.length === 0) {
      setBlacklistValidation(messages.blacklistAddEmptySelection);
      return;
    }
    setBlacklistValidation('');
    const reason = blacklistReason;
    setBusy(true);
    void (async () => {
      let added = 0;
      let failed = 0;
      for (const userId of userIds) {
        try {
          await service.addSeatBlacklist(userId, reason);
          added += 1;
        } catch {
          failed += 1;
        }
      }
      setBusy(false);
      if (failed === 0) {
        showSuccessToast(formatCopy(messages.blacklistAddBulkSuccess, { count: added }));
        setBlacklistAddOpen(false);
        setBlacklistAddSelected([]);
        setBlacklistReason('');
      } else if (added === 0) {
        showOperationFailure(messages.blacklistAddFailed);
      } else {
        showOperationFailure(formatCopy(messages.blacklistAddBulkPartial, { added, failed }));
        setBlacklistAddSelected([]);
      }
      refresh();
    })();
  };

  const confirmBlacklistRemove = (): void => {
    const targets = blacklistRemoveTargets;
    if (targets.length === 0) return;
    setBlacklistRemoveTargets([]);
    setBusy(true);
    void (async () => {
      let succeeded = 0;
      let failed = 0;
      for (const target of targets) {
        try {
          await service.removeSeatBlacklist(target.userId);
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
      setBusy(false);
      if (failed === 0) {
        showSuccessToast(targets.length === 1
          ? messages.blacklistRemoveSuccess
          : formatCopy(messages.blacklistBulkRemoved, { count: succeeded }));
      } else if (targets.length === 1) {
        showOperationFailure(messages.blacklistRemoveFailed);
      } else {
        showOperationFailure(formatCopy(messages.blacklistBulkRemovePartial, { succeeded, failed }));
      }
      refresh();
    })();
  };

  const toggleBlacklistSelected = (userId: string): void => {
    setSelectedBlacklist((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const toggleBlacklistAll = (): void => {
    setSelectedBlacklist((current) => {
      const next = new Set(current);
      if (allFilteredBlacklistSelected) {
        for (const entry of filteredBlacklist) next.delete(entry.userId);
      } else {
        for (const entry of filteredBlacklist) next.add(entry.userId);
      }
      return next;
    });
  };

  const exportBlacklist = (): void => {
    const rows = filteredBlacklist;
    const lines = [
      [
        messages.member,
        messages.memberUserId,
        messages.blacklistAddedAtColumn,
        messages.blacklistReasonColumn,
      ].map(csvCell).join(','),
      ...rows.map((entry) => {
        const member = memberById.get(entry.userId);
        return [
          member?.name ?? formatCopy(messages.memberFallback, { id: entry.userId }),
          entry.userId,
          entry.addedAt,
          entry.reason ?? '',
        ].map(csvCell).join(',');
      }),
    ];
    downloadCsv(
      {
        fileName: messages.blacklistExportFileName,
        csv: `${lines.join('\n')}\n`,
        rowCount: rows.length,
        truncated: false,
      },
      messages.blacklistExportFileName,
    );
    showSuccessToast(formatCopy(messages.blacklistExported, { count: rows.length }));
  };

  const runExport = (): void => {
    const requestId = ++exportRequest.current;
    setExporting(true);
    setExportError('');
    void service.exportSeats({
      q: exportQuery.trim().length === 0 ? null : exportQuery,
      state: exportState === 'all' ? null : exportState,
      source: exportSource === 'all' ? null : exportSource,
    }).then((result) => {
      if (requestId === exportRequest.current) setExportResult(result);
    }).catch((reason: unknown) => {
      if (requestId !== exportRequest.current) return;
      setExportResult(null);
      setExportError(isTeamSeatPermissionError(reason) ? messages.permissionDenied : messages.exportFailed);
    }).finally(() => {
      if (requestId === exportRequest.current) setExporting(false);
    });
  };

  const applySeatFilters = (): void => {
    setSelectedSeats(new Map());
    bulkKeyRef.current = null;
    setSeatPage(1);
    setSeatQuery({ ...seatFilters });
    setSeatListRevision((value) => value + 1);
  };

  const resetSeatFilters = (): void => {
    setSelectedSeats(new Map());
    bulkKeyRef.current = null;
    setSeatFilters(EMPTY_SEAT_FILTERS);
    setSeatQuery(EMPTY_SEAT_FILTERS);
    setSeatPage(1);
    setSeatListRevision((value) => value + 1);
  };

  const changeSeatPageSize = (next: number): void => {
    setSelectedSeats(new Map());
    bulkKeyRef.current = null;
    setSeatPageSize(next);
    setSeatPage(1);
    setSeatListRevision((value) => value + 1);
  };

  const toggleSeatSelected = (seat: TeamSeatAssignment): void => {
    setSelectedSeats((current) => {
      const next = new Map(current);
      if (next.has(seat.userId)) next.delete(seat.userId);
      else next.set(seat.userId, seat);
      return next;
    });
  };

  const toggleSeatPageSelected = (): void => {
    setSelectedSeats((current) => {
      const next = new Map(current);
      if (seats.every((seat) => next.has(seat.userId))) {
        for (const seat of seats) next.delete(seat.userId);
      } else {
        for (const seat of seats) next.set(seat.userId, seat);
      }
      return next;
    });
  };

  const openBulkRelease = (): void => {
    if (selectedSeats.size === 0) {
      showOperationFailure(messages.bulkSelectionRequired);
      return;
    }
    if (selectedSeats.size > 200) {
      showOperationFailure(messages.bulkTooMany);
      return;
    }
    const targets = [...selectedSeats.values()];
    // The owning service fingerprints the bulk command by its exact userIds
    // order. Keep the client key signature order-sensitive too: a reordered
    // retry is a new command and must not reuse the old key (the server would
    // reject that replay permanently as an idempotency conflict).
    const signature = targets.map((seat) => seat.userId).join('\n');
    if (bulkKeyRef.current === null || bulkKeyRef.current.signature !== signature) {
      bulkKeyRef.current = {
        key: createSeatRequestKey('ea-seat-bulk'),
        signature,
      };
    }
    setBulkTargets(targets);
    setBulkIdempotencyKey(bulkKeyRef.current.key);
    setBulkResult(null);
    setBulkError('');
    setBulkOpen(true);
  };

  const confirmBulkRelease = (): void => {
    if (bulkSubmitting) return;
    setBulkSubmitting(true);
    setBulkError('');
    void service.bulkReleaseSeats({
      userIds: bulkTargets.map((seat) => seat.userId),
      idempotencyKey: bulkIdempotencyKey,
    }).then((result) => {
      setBulkResult(result);
      showSuccessToast(messages.bulkSuccess);
      refresh();
    }).catch((reason: unknown) => {
      setBulkError(isTeamSeatPermissionError(reason) ? messages.permissionDenied : messages.bulkFailed);
      // The server may have applied part of the atomic batch before the
      // transport failed. Re-read without discarding the payload/key so the
      // same idempotency key can be retried until the outcome is known.
      reload();
    }).finally(() => {
      setBulkSubmitting(false);
    });
  };

  const closeBulkDialog = (): void => {
    if (bulkSubmitting) return;
    setBulkOpen(false);
    setBulkError('');
    if (bulkResult !== null) {
      setBulkResult(null);
      setSelectedSeats(new Map());
      bulkKeyRef.current = null;
    }
    setBulkTargets([]);
  };

  const openAllocationUpdate = (policy: TeamSeatPolicy): void => {
    setAllocationNext(policy.allocationType === 'auto' ? 'login' : 'auto');
    setAllocationTarget(policy);
  };

  const openPolicyDelete = (policy: TeamSeatPolicy): void => {
    setDeleteDisposition(null);
    setDeleteValidation('');
    setDeleteTarget(policy);
  };

  const closeExport = (): void => {
    if (exporting) return;
    setExportOpen(false);
  };

  const exportControls = (
    <>
      <div className="ea-seat-policy-row">
        <label className="ea-form-field">
          <span>{messages.exportSearch}</span>
          <input
            value={exportQuery}
            maxLength={128}
            onChange={(event) => { setExportQuery(event.target.value) }}
            placeholder={messages.exportSearch}
          />
        </label>
        <label className="ea-form-field">
          <span>{messages.exportSourceFilter}</span>
          <select
            aria-label={messages.exportSourceFilter}
            value={exportSource}
            onChange={(event) => { setExportSource(event.target.value as 'all' | SeatSource) }}
          >
            <option value="all">{messages.seatSourceAll}</option>
            <option value="direct">{messages.sourceDirect}</option>
            <option value="dept_auto">{messages.sourceDeptAuto}</option>
            <option value="dept_login">{messages.sourceDeptLogin}</option>
            <option value="external">{messages.sourceExternal}</option>
          </select>
        </label>
        <label className="ea-form-field">
          <span>{messages.exportStateFilter}</span>
          <select
            aria-label={messages.exportStateFilter}
            value={exportState}
            onChange={(event) => { setExportState(event.target.value as 'all' | 'active' | 'suspended') }}
          >
            <option value="all">{messages.exportStateAll}</option>
            <option value="active">{messages.exportStateActive}</option>
            <option value="suspended">{messages.exportStateSuspended}</option>
          </select>
        </label>
        <button className="ea-button is-primary" type="button" disabled={exporting} onClick={runExport}>
          {exporting ? messages.exporting : messages.exportAction}
        </button>
      </div>
      {exportError ? <div className="ea-message is-error" role="alert"><strong>{exportError}</strong></div> : null}
      {exportResult !== null ? (
        <div className="ea-message" role="status">
          <p>{formatCopy(messages.exportReady, { count: exportResult.rowCount })}</p>
          {exportResult.rowCount === 0 ? <p>{messages.exportEmpty}</p> : null}
          {exportResult.truncated ? (
            <p className="ea-message is-warning" role="note">
              {formatCopy(messages.exportTruncated, { count: exportResult.rowCount })}
            </p>
          ) : null}
          <button
            className="ea-button"
            type="button"
            disabled={exportResult.csv.length === 0}
            onClick={() => { downloadCsv(exportResult, messages.exportFileNameFallback) }}
          >
            {messages.downloadCsv}
          </button>
        </div>
      ) : null}
    </>
  );

  const exportOnlyPanel = effectiveCanExport && !capabilities.read ? (
    <section className="ea-panel" aria-label={messages.exportTitle}>
      <div className="ea-panel-heading">
        <div>
          <h3>{messages.exportTitle}</h3>
          <p>{messages.exportHint}</p>
        </div>
      </div>
      <div className="ea-message is-info" role="note">{messages.exportOnlyHint}</div>
      {exportControls}
    </section>
  ) : null;

  const onSeatTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: TeamSeatView): void => {
    const index = availableSeatTabs.indexOf(current);
    let target: TeamSeatView | undefined;
    if (event.key === 'ArrowRight') target = availableSeatTabs[(index + 1) % availableSeatTabs.length];
    else if (event.key === 'ArrowLeft') target = availableSeatTabs[(index - 1 + availableSeatTabs.length) % availableSeatTabs.length];
    else if (event.key === 'Home') target = availableSeatTabs[0];
    else if (event.key === 'End') target = availableSeatTabs[availableSeatTabs.length - 1];
    if (target === undefined) return;
    event.preventDefault();
    setView(target);
    window.requestAnimationFrame(() => { document.getElementById(`ea-team-seat-tab-${target}`)?.focus(); });
  };

  const moreActions: DropdownMenuItem[] = [];
  if (fullScope === true && capabilities.manage) {
    moreActions.push(
      { id: 'reconcile', label: messages.reconcile, disabled: busy || !canReconcileSeats, onSelect: reconcile },
      { id: 'allocate', label: messages.allocate, disabled: busy || !canReconcileSeats || available <= 0, onSelect: allocate },
    );
  }
  if (capabilities.manage) {
    moreActions.push({
      id: 'trigger-login',
      label: messages.triggerLogin,
      disabled: busy || !canMutateSeats,
      onSelect: () => { setLoginOpen(true) },
    });
  }

  // The progress bar and the utilization fact must tell the same story. The
  // owning overview defines utilization as occupied / purchased for the pool;
  // restricted summaries keep their scope-only capacity sentence, but must
  // not derive a second, different percentage from scope-used + available.
  const summaryUsed = overview?.seatsUsed ?? 0;
  const summaryTotal = overview?.seatsPurchased ?? 0;
  const serverUtilization = overview?.utilization;
  const summaryPercent = serverUtilization !== null
    && serverUtilization !== undefined
    && Number.isFinite(serverUtilization)
    ? serverUtilization * 100
    : summaryTotal > 0 ? (summaryUsed / summaryTotal) * 100 : 0;
  const summaryStatus = (fullScope === true
    ? (subscription?.subscriptionStatus ?? subscription?.status ?? overview?.subscriptionStatus)
    : overview?.subscriptionStatus) ?? null;
  const summaryExpires = fullScope === true
    ? (subscription?.subscriptionExpiresAt ?? subscription?.expiresAt ?? overview?.subscriptionExpiresAt)
    : overview?.subscriptionExpiresAt;
  const summaryTitle = fullScope === true && subscription !== null
    ? (subscription.planName ?? subscription.planId ?? messages.currentPlan)
    : messages.scopeSummaryLabel;
  const summaryFacts = overview === null ? [] : [
    { label: messages.utilization, value: formatUtilization(overview, messages, locale) },
    ...(fullScope === true && subscription !== null
      ? [{
        label: messages.seatPolicy,
        value: subscription.seatPolicy === 'flex_overflow' ? messages.policyFlex : messages.policyStrict,
      }]
      : []),
    { label: messages.expiresAt, value: formatDate(summaryExpires ?? undefined, locale) },
    { label: messages.dataUpdatedAt, value: formatDate(overview.dataUpdatedAt ?? undefined, locale) },
    {
      label: messages.serviceAvailability,
      value: (
        <>
          <span>{serviceAvailabilityLabel(overview.serviceAvailability, messages)}</span>
          {overview.serviceUnavailableReason !== null && overview.serviceUnavailableReason !== undefined ? (
            <>
              <span aria-hidden="true"> · </span>
              <span>{formatCopy(messages.serviceUnavailableReasonValue, { reason: overview.serviceUnavailableReason })}</span>
            </>
          ) : null}
        </>
      ),
    },
  ];

  const summaryBalances = overview === null ? [] : fullScope === true
    ? [
      { label: messages.seatsPurchased, value: summaryTotal },
      { label: messages.seatsUsed, value: summaryUsed },
      { label: messages.organizationSeatsAvailable, value: overview.organizationSeatsAvailable ?? 0 },
    ]
    : [
      { label: messages.scopedSeatsUsed, value: overview.inScopeSeatsUsed ?? 0 },
      { label: messages.organizationSeatsAvailable, value: overview.organizationSeatsAvailable ?? 0 },
    ];

  const blacklistTransferLabels: TransferLabels = {
    sourceTitle: messages.blacklistAddSourceTitle,
    targetTitle: messages.blacklistAddTargetTitle,
    sourceSearchPlaceholder: messages.blacklistAddSourceSearch,
    targetSearchPlaceholder: messages.blacklistAddTargetSearch,
    clearSearch: messages.blacklistAddClearSearch,
    sourceEmpty: messages.blacklistAddSourceEmpty,
    targetEmpty: messages.blacklistAddTargetEmpty,
    sourceNoMatches: messages.blacklistAddSourceNoMatches,
    targetNoMatches: messages.blacklistAddTargetNoMatches,
    selectAll: messages.blacklistAddSelectAll,
    clearSelection: messages.blacklistAddClearSelection,
    moveSelectedToTarget: messages.blacklistAddMoveSelected,
    moveAllToTarget: messages.blacklistAddMoveAll,
    moveSelectedToSource: messages.blacklistAddRemoveSelected,
    moveAllToSource: messages.blacklistAddRemoveAll,
    sourceSummary: messages.blacklistAddSourceSummary,
    targetSummary: messages.blacklistAddTargetSummary,
  };

  const seatSummary = overview === null ? null : (
    <TeamSeatSummary
      ariaLabel={messages.scopeSummaryLabel}
      title={summaryTitle}
      status={(
        <span className={`ea-status-badge ${writeAccess?.statusAllowsWrites ? 'is-success' : writeAccess?.status === 'expired' ? 'is-error' : 'is-warning'}`}>
          <i />{subscriptionStatusLabel(summaryStatus, overview.hasSubscription, messages)}
        </span>
      )}
      capacitySentence={fullScope === true
        ? formatCopy(messages.overviewEnterprise, {
          used: summaryUsed,
          total: summaryTotal,
          remaining: overview.organizationSeatsAvailable ?? 0,
        })
        : formatCopy(messages.overviewScoped, {
          used: overview.inScopeSeatsUsed,
          remaining: overview.organizationSeatsAvailable,
        })}
      balancesLabel={messages.seatBalanceLabel}
      balances={summaryBalances}
      used={summaryUsed}
      total={summaryTotal}
      percent={summaryPercent}
      progressLabel={messages.utilization}
      facts={summaryFacts}
      actions={(
        <>
          {moreActions.length > 0 ? (
            <DropdownMenu label={messages.moreActions} items={moreActions} disabled={busy} />
          ) : null}
          {shrinkEntryVisible ? (
            <button
              className="ea-button is-danger"
              type="button"
              disabled={busy || shrinkBlocker !== undefined}
              aria-describedby={shrinkBlocker === undefined ? undefined : 'ea-team-shrink-reason'}
              onClick={() => { setShrinkOpen(true) }}
            >
              {messages.shrinkSeats}
            </button>
          ) : null}
          {capabilities.subscriptionRead ? (
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={onOpenSubscription}>
              {messages.buyMoreSeats}
            </button>
          ) : null}
        </>
      )}
    />
  );

  return (
    <div className="ea-page-stack ea-seats-page">
      {inBlacklistView ? (
        <header className="ea-seats-page-header">
          <button
            className="ea-icon-button ea-seat-back-button"
            type="button"
            aria-label={messages.backToSeats}
            onClick={() => { setSelectedBlacklist(new Set()); setView('members'); }}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <h2>{messages.blacklistTitle}</h2>
          <p>{messages.blacklistHint}</p>
          <span className="ea-toolbar-spacer" />
          {capabilities.read ? (
            <button className="ea-button" type="button" disabled={busy || loading} onClick={refresh}>
              {messages.refresh}
            </button>
          ) : null}
        </header>
      ) : (
        <header className="ea-seats-page-header">
          <div>
            <h2>{messages.titleSeats}</h2>
            <p>{messages.descriptionSeats}</p>
          </div>
          <span className="ea-toolbar-spacer" />
          {capabilities.read ? (
            <button className="ea-button" type="button" disabled={busy || loading} onClick={refresh}>
              {messages.refresh}
            </button>
          ) : null}
        </header>
      )}

      {!inBlacklistView && shrinkEntryVisible && shrinkBlocker !== undefined ? (
        <p id="ea-team-shrink-reason" className="ea-muted" role="note">{shrinkBlocker}</p>
      ) : null}
      {!inBlacklistView && capabilities.read && hasSubscription && fullScope && capabilities.manage && reconcileBlockedReason !== undefined ? (
        <p id="ea-team-seat-reconcile-reason" className="ea-muted" role="note">{reconcileBlockedReason}</p>
      ) : null}
      {!inBlacklistView && capabilities.read && hasSubscription && capabilities.manage && assignBlockedReason !== undefined ? (
        <p id="ea-team-seat-mutation-reason" className="ea-muted" role="note">{assignBlockedReason}</p>
      ) : null}

      {capabilities.read && enrichmentError ? (
        <div className="ea-message is-warning" role="alert">
          <strong>{messages.enrichmentLoadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {!capabilities.read && !capabilities.export ? (
        <div className="ea-message is-error" role="alert"><strong>{messages.readPermissionRequired}</strong></div>
      ) : null}

      {capabilities.read && forbidden ? (
        <section className="ea-seat-empty-card" role="alert">
          <h3>{messages.permissionDenied}</h3>
          <p>{messages.readPermissionRequired}</p>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </section>
      ) : null}

      {capabilities.read && !forbidden && loading && overview === null ? (
        <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
      ) : null}

      {capabilities.read && !forbidden && error && overview === null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {capabilities.read && !forbidden && error && overview !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {capabilities.read && !forbidden && overview !== null && overview.hasSubscription === false ? (
        <section className="ea-seat-empty-card">
          <h3>{messages.noSubscriptionTitle}</h3>
          <p>{messages.noSubscriptionHint}</p>
          {capabilities.subscriptionRead ? (
            <button className="ea-button is-primary" type="button" onClick={onOpenSubscription}>{messages.subscribeNow}</button>
          ) : null}
        </section>
      ) : null}

      {capabilities.read && !forbidden && overview !== null && overview.hasSubscription ? (
        <>
          {inBlacklistView ? (
            <section className="ea-panel ea-table-panel ea-seat-blacklist-view" aria-label={messages.blacklistTitle}>
              <div className="ea-table-toolbar">
                <label className="ea-search-field">
                  <input
                    value={blacklistQuery}
                    placeholder={blacklistSearchPlaceholder}
                    aria-label={messages.blacklistSearch}
                    onChange={(event) => { setBlacklistQuery(event.target.value); setSelectedBlacklist(new Set()) }}
                  />
                  {blacklistQuery.length > 0 ? (
                    <button
                      type="button"
                      aria-label={messages.seatFilterReset}
                      onClick={() => { setBlacklistQuery(''); setSelectedBlacklist(new Set()) }}
                    >
                      ×
                    </button>
                  ) : null}
                </label>
                <span className="ea-toolbar-spacer" />
                {canManageBlacklist ? (
                  <button
                    className="ea-button"
                    type="button"
                    disabled={selectedBlacklist.size === 0 || busy || !canMutateBlacklist}
                    onClick={() => { setBlacklistRemoveTargets(filteredBlacklist.filter((entry) => selectedBlacklist.has(entry.userId))) }}
                  >
                    {messages.blacklistBulkRemove}{selectedBlacklist.size > 0 ? ` (${selectedBlacklist.size})` : ''}
                  </button>
                ) : null}
                {effectiveCanExport ? (
                  <button className="ea-button" type="button" onClick={exportBlacklist}>
                    {messages.exportListAction}
                  </button>
                ) : null}
                {canManageBlacklist ? (
                  <button
                    className="ea-button is-primary"
                    type="button"
                    disabled={busy || !canMutateBlacklist}
                    onClick={() => {
                      setBlacklistValidation('');
                      setBlacklistAddSelected([]);
                      setBlacklistAddOpen(true);
                    }}
                  >
                    {messages.blacklistAddAction}
                  </button>
                ) : null}
              </div>
              {blacklistError ? (
                <div className="ea-message is-warning" role="alert">
                  <strong>{messages.blacklistLoadFailed}</strong>
                  <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
                </div>
              ) : blacklistLoading && blacklist.length === 0 ? (
                <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
              ) : blacklist.length === 0 ? (
                <div className="ea-table-state"><strong>{messages.blacklistEmpty}</strong><p>{messages.blacklistEmptyHint}</p></div>
              ) : filteredBlacklist.length === 0 ? (
                <div className="ea-table-state"><strong>{messages.blacklistNoMatch}</strong><p>{messages.blacklistNoMatchHint}</p></div>
              ) : (
                <div className="ea-table-scroll">
                  <table className="ea-table ea-seat-blacklist-table" aria-label={messages.blacklistTitle}>
                    <thead>
                      <tr>
                        {canManageBlacklist ? (
                          <th scope="col">
                            <input
                              type="checkbox"
                              aria-label={messages.blacklistSelectAll}
                              checked={allFilteredBlacklistSelected}
                              onChange={toggleBlacklistAll}
                            />
                          </th>
                        ) : null}
                        <th scope="col">{messages.blacklistUserColumn}</th>
                        <th scope="col">{messages.memberUserId}</th>
                        <th scope="col">{messages.blacklistAddedAtColumn}</th>
                        {canManageBlacklist ? <th scope="col">{messages.blacklistActionsColumn}</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBlacklist.map((entry) => {
                        const member = memberById.get(entry.userId);
                        const name = member?.name ?? formatCopy(messages.memberFallback, { id: entry.userId });
                        const reason = entry.reason?.trim() ?? '';
                        return (
                          <tr key={entry.userId} className={selectedBlacklist.has(entry.userId) ? 'is-selected' : undefined}>
                            {canManageBlacklist ? (
                              <td>
                                <input
                                  type="checkbox"
                                  aria-label={formatCopy(messages.blacklistSelectRow, { name })}
                                  checked={selectedBlacklist.has(entry.userId)}
                                  onChange={() => { toggleBlacklistSelected(entry.userId) }}
                                />
                              </td>
                            ) : null}
                            <td>
                              <span className="ea-seat-avatar" aria-hidden="true">{name.trim().charAt(0) || '?'}</span>
                              <strong>{name}</strong>
                              {reason.length > 0 ? (
                                <div className="ea-muted">{messages.blacklistReasonColumn}: {reason}</div>
                              ) : null}
                            </td>
                            <td>{entry.userId}</td>
                            <td>{formatDate(entry.addedAt, locale)}</td>
                            {canManageBlacklist ? (
                              <td>
                                <button
                                  className="ea-text-button"
                                  type="button"
                                  disabled={busy || !canMutateBlacklist}
                                  onClick={() => { setBlacklistRemoveTargets([entry]) }}
                                >
                                  {messages.blacklistRemove}
                                </button>
                              </td>
                            ) : null}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {!blacklistError && (blacklistLoading || blacklistTotal > 0) ? (
                <div className="ea-pagination">
                  <span>
                    {formatCopy(messages.total, {
                      total: blacklistSearchTerm.length > 0 ? filteredBlacklist.length : blacklistTotal,
                    })}
                  </span>
                  <span>{formatCopy(messages.pageLabel, { page: blacklistPage, pages: blacklistTotalPages })}</span>
                  <div className="ea-pagination-controls">
                    <button
                      className="ea-button"
                      type="button"
                      disabled={blacklistLoading || blacklistPage <= 1}
                      onClick={() => { setBlacklistPage((current) => Math.max(1, current - 1)) }}
                    >
                      {messages.previousPage}
                    </button>
                    <button
                      className="ea-button"
                      type="button"
                      disabled={blacklistLoading || (!blacklistHasMore && blacklistPage >= blacklistTotalPages)}
                      onClick={() => { setBlacklistPage((current) => current + 1) }}
                    >
                      {messages.nextPage}
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : (
            <>
          {seatSummary}

          {anomalyText === undefined ? null : (
            <div className="ea-message is-warning" role="note">
              <strong>{messages.allocationBlocked}</strong>
              <span> {anomalyText}</span>
            </div>
          )}
          {overview.serviceAvailability !== 'available' && overview.serviceAvailability !== 'byok' ? (
            <div className="ea-message is-warning" role="note">{messages.serviceAvailabilityBlocked}</div>
          ) : null}
          {fullScope && subscription !== null && writeAccess !== null && writeAccess.status !== null && !subscriptionActive ? (
            <div className="ea-message is-warning" role="note">{messages.expiredSubscriptionWarning}</div>
          ) : null}
          {suspendedCount > 0 ? (
            <div className="ea-message is-warning" role="note">
              {formatCopy(messages.suspendedSeatsWarning, { count: suspendedCount })}
            </div>
          ) : null}
          {fullScope && subscription !== null && subscription.seatPolicy === 'flex_overflow' ? (
            <div className="ea-message is-warning" role="note">{messages.legacyFlexWarning}</div>
          ) : null}
          {!fullScope && overview.hasOrganizationPolicy ? (
            <div className="ea-message is-info" role="note">{messages.organizationPolicyHint}</div>
          ) : null}
          {!capabilities.manage ? (
            <div className="ea-message is-info" role="note">{messages.readOnlyBanner}</div>
          ) : null}
          {!fullScope && capabilities.read ? (
            <div className="ea-message" role="note">{messages.policyDetailsPermissionHint}</div>
          ) : null}
          {fullScope && subscription !== null && subscription.seatsUsed > subscription.seatsPurchased ? (
            <div className="ea-message is-warning" role="note">{messages.overflowWarning}</div>
          ) : null}

          <div className="ea-seat-tabcard">
          <div className="ea-tabs ea-seat-tabs" role="tablist" aria-label={messages.seatTabsLabel}>
            <button
              id="ea-team-seat-tab-members"
              className={`ea-tab${activeView === 'members' ? ' is-active' : ''}`}
              type="button"
              role="tab"
              tabIndex={activeView === 'members' ? 0 : -1}
              aria-selected={activeView === 'members'}
              aria-controls="ea-team-seat-panel-members"
              onClick={() => { setView('members') }}
              onKeyDown={(event) => { onSeatTabKeyDown(event, 'members') }}
            >
              {messages.membersTab}
            </button>
            {canSeeDetails ? (
              <button
                id="ea-team-seat-tab-policies"
                className={`ea-tab${activeView === 'policies' ? ' is-active' : ''}`}
                type="button"
                role="tab"
                tabIndex={activeView === 'policies' ? 0 : -1}
                aria-selected={activeView === 'policies'}
                aria-controls="ea-team-seat-panel-policies"
                onClick={() => { setView('policies') }}
                onKeyDown={(event) => { onSeatTabKeyDown(event, 'policies') }}
              >
                {messages.policiesTab}
              </button>
            ) : null}
            {canSeeAudit ? (
              <button
                id="ea-team-seat-tab-audit"
                className={`ea-tab${activeView === 'audit' ? ' is-active' : ''}`}
                type="button"
                role="tab"
                tabIndex={activeView === 'audit' ? 0 : -1}
                aria-selected={activeView === 'audit'}
                aria-controls="ea-team-seat-panel-audit"
                onClick={() => { setView('audit') }}
                onKeyDown={(event) => { onSeatTabKeyDown(event, 'audit') }}
              >
                {messages.auditTab}
              </button>
            ) : null}
          </div>
          {activeView === 'members' ? (
          <div id="ea-team-seat-panel-members" role="tabpanel" aria-labelledby="ea-team-seat-tab-members">
          <section className="ea-panel ea-table-panel ea-seat-tab-surface" aria-label={messages.seatListTitle}>
            <div className="ea-table-toolbar">
              <form
                className="ea-seat-filter-form"
                aria-label={messages.seatFiltersLabel}
                onSubmit={(event) => { event.preventDefault(); applySeatFilters() }}
              >
                <label className="ea-search-field">
                  <input
                    value={seatFilters.q}
                    maxLength={128}
                    placeholder={messages.seatSearchPlaceholder}
                    aria-label={messages.seatSearch}
                    onChange={(event) => { setSeatFilters((current) => ({ ...current, q: event.target.value })) }}
                  />
                </label>
                <label className="ea-select-field">
                  <span>{messages.seatSourceFilter}</span>
                  <select
                    aria-label={messages.seatSourceFilter}
                    value={seatFilters.source}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSeatFilters((current) => ({
                        ...current,
                        source: value === 'direct' || value === 'dept_auto' || value === 'dept_login' || value === 'external'
                          ? value
                          : 'all',
                      }));
                    }}
                  >
                    <option value="all">{messages.seatSourceAll}</option>
                    <option value="direct">{messages.sourceDirect}</option>
                    <option value="dept_auto">{messages.sourceDeptAuto}</option>
                    <option value="dept_login">{messages.sourceDeptLogin}</option>
                    <option value="external">{messages.sourceExternal}</option>
                  </select>
                </label>
                <label className="ea-select-field">
                  <span>{messages.seatStateFilter}</span>
                  <select
                    aria-label={messages.seatStateFilter}
                    value={seatFilters.state}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSeatFilters((current) => ({ ...current, state: value === 'active' || value === 'suspended' ? value : 'all' }));
                    }}
                  >
                    <option value="all">{messages.seatStateAll}</option>
                    <option value="active">{messages.seatStateActive}</option>
                    <option value="suspended">{messages.seatStateSuspended}</option>
                  </select>
                </label>
                <button className="ea-button" type="submit">{messages.seatFilterApply}</button>
                <button className="ea-button" type="button" onClick={resetSeatFilters}>{messages.seatFilterReset}</button>
              </form>
              <div className="ea-seat-toolbar-actions">
                <button
                  className="ea-button"
                  type="button"
                  onClick={() => { setSelectedBlacklist(new Set()); setView('blacklist') }}
                >
                  {messages.blacklistEntry}
                </button>
                {effectiveCanExport ? (
                  <button className="ea-button" type="button" disabled={exporting} onClick={() => { setExportOpen(true) }}>
                    {messages.exportListAction}
                  </button>
                ) : null}
                {capabilities.manage ? (
                  <button
                    className="ea-button is-primary"
                    type="button"
                    disabled={busy || !canMutateSeats}
                    aria-describedby={assignBlockedReason === undefined ? undefined : 'ea-team-seat-mutation-reason'}
                    onClick={() => { setAssignOpen(true) }}
                  >
                    {messages.assignSeat}
                  </button>
                ) : null}
              </div>
            </div>

            {canReleaseSeats && selectedSeats.size > 0 ? (
              <div className="ea-selection-bar">
                <span>{formatCopy(messages.seatSelectedCount, { count: selectedSeats.size })}</span>
                <button
                  className="ea-button is-danger"
                  type="button"
                  disabled={busy}
                  onClick={openBulkRelease}
                >
                  {messages.releaseSelected}
                </button>
              </div>
            ) : null}

            {seatListLoading && seats.length === 0 ? (
              <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.seatListLoading}</p></div>
            ) : seatListError !== null ? (
              <div className="ea-message is-error" role="alert">
                <strong>{seatListError === 'forbidden' ? messages.seatListForbidden : messages.seatListLoadFailed}</strong>
                <button className="ea-button" type="button" onClick={() => { setSeatListRevision((value) => value + 1) }}>{messages.retry}</button>
              </div>
            ) : seats.length === 0 ? (
              <div className="ea-table-state">
                <strong>{messages.noSeats}</strong>
                <p>{messages.noSeatsHint}</p>
              </div>
            ) : (
              <div className="ea-table-scroll" aria-busy={seatListLoading}>
                {seatListLoading ? <p className="ea-muted" role="status">{messages.seatListLoading}</p> : null}
                <table className="ea-table ea-team-seats-table" aria-label={messages.seatListTitle}>
                  <thead>
                    <tr>
                      {canReleaseSeats ? (
                        <th scope="col">
                          <input
                            type="checkbox"
                            aria-label={messages.seatSelectAll}
                            checked={allPageSelected}
                            onChange={toggleSeatPageSelected}
                          />
                        </th>
                      ) : null}
                      <th scope="col">{messages.member}</th>
                      <th scope="col">{messages.seatStateColumn}</th>
                      <th scope="col">{messages.sourceLabel}</th>
                      {seatUsageReader === null ? null : <th scope="col">{messages.seatUsageColumn}</th>}
                      <th scope="col">{messages.assignedAt}</th>
                      <th scope="col">{messages.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seats.map((seat) => {
                      const member = memberById.get(seat.userId);
                      const state = seat.state ?? 'active';
                      const sources = seat.supportingSources ?? [];
                      const primary = seat.primarySource ?? sources[0] ?? null;
                      const sourceCount = seat.supportingCount ?? sources.length ?? (primary === null ? 0 : 1);
                      const releaseBlocked = releaseBlockedReason(seat, messages);
                      const displayName = scopedSeatIdentityName(seat, member?.name, messages, seat.userId);
                      const identityFields = scopedSeatIdentityFields(seat, messages);
                      return (
                        <tr key={seat.userId}>
                          {canReleaseSeats ? (
                            <td>
                              <input
                                type="checkbox"
                                aria-label={formatCopy(messages.seatSelectRow, { name: displayName })}
                                checked={selectedSeatIds.has(seat.userId)}
                                onChange={() => { toggleSeatSelected(seat) }}
                              />
                            </td>
                          ) : null}
                          <td>
                            <span className="ea-seat-avatar" aria-hidden="true">{displayName.trim().charAt(0) || '?'}</span>
                            <strong>{displayName}</strong>
                            <div className="ea-muted">{formatCopy(messages.seatUsed, { no: seat.seatNo })}</div>
                            {identityFields.length > 0 ? (
                              <div className="ea-muted">
                                {identityFields.map((field) => `${field.label}: ${field.value}`).join(' · ')}
                              </div>
                            ) : member?.username ? <div className="ea-muted">{member.username}</div> : null}
                          </td>
                          <td>
                            <span className={`ea-status-badge ${state === 'suspended' ? 'is-pending' : 'is-active'}`}>
                              <i />{seatStateLabel(state, messages)}
                            </span>
                          </td>
                          <td>
                            <strong>{seatSourceLabel(primary, messages)}</strong>
                            {sourceCount > 1 ? (
                              <div className="ea-muted">{formatCopy(messages.sourceCount, { count: sourceCount })}</div>
                            ) : null}
                          </td>
                          {seatUsageReader === null ? null : (
                            <td>
                              {(() => {
                                const usageKey = typeof seat.assignmentId === 'string' ? seat.assignmentId.trim() : '';
                                const usage = seatUsage.get(usageKey);
                                if (usage === undefined || usage.status === 'loading') {
                                  return <span className="ea-muted">{messages.seatUsageLoading}</span>;
                                }
                                if (usage.status === 'error') {
                                  return <span className="ea-muted">{messages.seatUsageUnavailable}</span>;
                                }
                                return (
                                  <>
                                    <strong className="ea-seat-usage-points">{usage.summary.points}</strong>
                                    <div className="ea-muted">
                                      {formatCopy(messages.seatUsageRequests, { count: usage.summary.requestCount })}
                                    </div>
                                  </>
                                );
                              })()}
                            </td>
                          )}
                          <td>{formatDate(seat.assignedAt, locale)}</td>
                          <td>
                            <button
                              className="ea-text-button"
                              type="button"
                              onClick={() => { setDetailTarget(seat) }}
                            >
                              {messages.seatDetails}
                            </button>
                            {canReleaseSeats ? (
                              <button
                                className="ea-text-button"
                                type="button"
                                disabled={busy || releaseBlocked !== undefined}
                                aria-describedby={releaseBlocked === undefined ? undefined : `ea-team-release-blocked-${seat.userId}`}
                                onClick={() => { setReleaseTarget(seat) }}
                              >
                                {messages.release}
                              </button>
                            ) : null}
                            {releaseBlocked !== undefined ? (
                              <div id={`ea-team-release-blocked-${seat.userId}`} className="ea-muted" role="note">
                                {releaseBlocked}
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {seatListError === null && seatTotal > 0 ? (
              <div className="ea-pagination">
                <span>
                  {formatCopy(messages.seatPageSummary, { page: seatPage, pages: seatTotalPages })}
                  {' · '}
                  {formatCopy(messages.seatResultCount, { total: seatTotal })}
                </span>
                <div className="ea-pagination-controls">
                  <label className="ea-form-field">
                    <span>{messages.seatPageSize}</span>
                    <select
                      aria-label={messages.seatPageSize}
                      value={seatPageSize}
                      onChange={(event) => { changeSeatPageSize(Number(event.target.value)) }}
                    >
                      {SEAT_PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>{formatCopy(messages.seatPageSizeOption, { count: size })}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="ea-button"
                    type="button"
                    disabled={seatListLoading || seatPage <= 1}
                    onClick={() => {
                      setSeatPage((current) => Math.max(1, current - 1));
                    }}
                  >
                    {messages.previousPage}
                  </button>
                  <button
                    className="ea-button"
                    type="button"
                    disabled={seatListLoading || (!seatHasMore && seatPage >= seatTotalPages)}
                    onClick={() => {
                      setSeatPage((current) => current + 1);
                    }}
                  >
                    {messages.nextPage}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
          </div>
          ) : null}

          {activeView === 'policies' && canSeeDetails ? (
          <div id="ea-team-seat-panel-policies" role="tabpanel" aria-labelledby="ea-team-seat-tab-policies" className="ea-seat-tab-surface">
              {detailsError ? (
                <div className="ea-message is-warning" role="alert">
                  <strong>{messages.sectionDetailsError}</strong>
                  <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
                </div>
              ) : null}

              {fullScope && subscription !== null && capabilities.manage ? (
                <section className="ea-panel" aria-label={messages.seatPolicy}>
                  <div className="ea-seat-policy-strip">
                    <div>
                      <h3>{messages.seatPolicy}</h3>
                      <p className="ea-muted">{messages.policyHint}</p>
                    </div>
                    <div className="ea-seat-policy-controls">
                      <span className="ea-muted">{messages.policyStrict}</span>
                      <label className="ea-check-field">
                        <input
                          type="checkbox"
                          aria-label={messages.autoAssignSeat}
                          checked={autoAssign}
                          disabled={busy}
                          onChange={(event) => { setAutoAssign(event.target.checked) }}
                        />
                        <span>{messages.autoAssignSeat}</span>
                      </label>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={busy || !canConfigurePolicies}
                        onClick={savePolicy}
                      >
                        {messages.updatePolicy}
                      </button>
                    </div>
                  </div>
                </section>
              ) : null}

              <section className="ea-panel" aria-label={messages.policySectionTitle}>
                <div className="ea-panel-heading">
                  <div>
                    <h3>{messages.policySectionTitle}</h3>
                    <p>{messages.policySectionHint}</p>
                  </div>
                  <span className="ea-panel-count">{formatCopy(messages.total, { total: policyTotal })}</span>
                </div>
                {canManagePolicies ? (
                  <div className="ea-seat-policy-row">
                    <label className="ea-form-field">
                      <span>{messages.policyDepartment}</span>
                      <select
                        aria-label={messages.policyDepartment}
                        value={policyDepartmentId}
                        disabled={busy || departmentLoadFailed || departments.length === 0}
                        onChange={(event) => { setPolicyDepartmentId(event.target.value); setPolicyValidation('') }}
                      >
                        <option value="">{messages.policyDepartmentPlaceholder}</option>
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>{department.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="ea-form-field">
                      <span>{messages.policyAllocation}</span>
                      <select
                        aria-label={messages.policyAllocation}
                        value={policyAllocationType}
                        disabled={busy}
                        onChange={(event) => { setPolicyAllocationType(event.target.value === 'login' ? 'login' : 'auto') }}
                      >
                        <option value="auto">{messages.policyAllocationAuto}</option>
                        <option value="login">{messages.policyAllocationLogin}</option>
                      </select>
                    </label>
                    <button
                      className="ea-button is-primary"
                      type="button"
                      disabled={busy || departments.length === 0 || !canConfigurePolicies}
                      onClick={createPolicy}
                    >
                      {busy ? messages.policyCreating : messages.policyCreate}
                    </button>
                  </div>
                ) : null}
                {policyValidation ? <p className="ea-form-error" role="alert">{policyValidation}</p> : null}
                {departmentLoadFailed ? (
                  <div className="ea-message is-warning" role="alert">
                    <strong>{messages.policyDepartmentsFailed}</strong>
                    <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
                  </div>
                ) : canManagePolicies && departments.length === 0 ? (
                  <div className="ea-message" role="note">{messages.policyDepartmentsEmpty}</div>
                ) : null}
                <p className="ea-muted">{messages.policyAllocationHint}</p>
                {policiesLoading && policies.length === 0 ? (
                  <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
                ) : policies.length === 0 ? (
                  <div className="ea-table-state"><strong>{messages.policyEmpty}</strong><p>{messages.policyEmptyHint}</p></div>
                ) : (
                  <div className="ea-table-scroll">
                    <table className="ea-table ea-seat-policy-table" aria-label={messages.policySectionTitle}>
                      <thead>
                        <tr>
                          <th scope="col">{messages.policyDepartmentColumn}</th>
                          <th scope="col">{messages.policyAllocationColumn}</th>
                          <th scope="col">{messages.policyAllocatedColumn}</th>
                          <th scope="col">{messages.policyUnmetColumn}</th>
                          {canManagePolicies ? <th scope="col">{messages.policyActionsColumn}</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {policies.map((policy) => (
                          <tr key={policy.policyId}>
                            <td>{departmentById.get(policy.departmentId)?.name ?? policy.departmentId}</td>
                            <td>{allocationLabel(policy.allocationType, messages)}</td>
                            <td>{policy.allocatedCount}</td>
                            <td>{policy.unmetCount}</td>
                            {canManagePolicies ? (
                              <td>
                                <button
                                  className="ea-text-button"
                                  type="button"
                                  disabled={busy || !canConfigurePolicies}
                                  onClick={() => { openAllocationUpdate(policy) }}
                                >
                                  {messages.policyUpdate}
                                </button>
                                <button className="ea-text-button" type="button" disabled={busy} onClick={() => { openPolicyDelete(policy) }}>
                                  {messages.policyDelete}
                                </button>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {policiesLoading || policyTotal > 0 ? (
                  <div className="ea-pagination">
                    <span>{formatCopy(messages.pageLabel, { page: policyPage, pages: policyTotalPages })}</span>
                    <div className="ea-pagination-controls">
                      <button
                        className="ea-button"
                        type="button"
                        disabled={policiesLoading || policyPage <= 1}
                        onClick={() => { setPolicyPage((current) => Math.max(1, current - 1)) }}
                      >
                        {messages.previousPage}
                      </button>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={policiesLoading || (!policyHasMore && policyPage >= policyTotalPages)}
                        onClick={() => { setPolicyPage((current) => current + 1) }}
                      >
                        {messages.nextPage}
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="ea-panel" aria-label={messages.unmetTitle}>
                <div className="ea-panel-heading">
                  <div>
                    <h3>{messages.unmetTitle}</h3>
                    <p>{messages.unmetHint}</p>
                  </div>
                  <span className="ea-panel-count">
                    {formatCopy(messages.unmetCount, { count: unmetTotal })}
                  </span>
                </div>
                <div className="ea-seat-policy-row">
                  <label className="ea-form-field">
                    <span>{messages.unmetPolicyFilter}</span>
                    <select
                      aria-label={messages.unmetPolicyFilter}
                      value={unmetPolicyId}
                      onChange={(event) => {
                        setUnmetPolicyId(event.target.value);
                        setUnmetPage(1);
                      }}
                    >
                      <option value="">{messages.unmetAllPolicies}</option>
                      {policies.filter((policy) => policy.allocationType === 'auto').map((policy) => (
                        <option key={policy.policyId} value={policy.policyId}>
                          {departmentById.get(policy.departmentId)?.name ?? policy.departmentId}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {unmetLoading && filteredUnmet.length === 0 ? (
                  <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
                ) : filteredUnmet.length === 0 ? (
                  <div className="ea-table-state"><strong>{messages.unmetEmpty}</strong><p>{messages.unmetEmptyHint}</p></div>
                ) : (
                  <div className="ea-table-scroll">
                    <table className="ea-table ea-seat-unmet-table" aria-label={messages.unmetTitle}>
                      <thead>
                        <tr>
                          <th scope="col">{messages.unmetUserColumn}</th>
                          <th scope="col">{messages.unmetPolicyColumn}</th>
                          <th scope="col">{messages.unmetDepartmentColumn}</th>
                          <th scope="col">{messages.unmetReasonColumn}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUnmet.map((candidate) => (
                          <tr key={`${candidate.policyId}:${candidate.userId}`}>
                            <td>{memberById.get(candidate.userId)?.name ?? formatCopy(messages.memberFallback, { id: candidate.userId })}</td>
                            <td>{departmentById.get(policyDepartment(policies, candidate.policyId))?.name ?? candidate.policyId}</td>
                            <td>{departmentById.get(candidate.memberDepartmentId)?.name ?? candidate.memberDepartmentId}</td>
                            <td>{unmetReasonLabel(candidate.reason, messages)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {unmetLoading || unmetTotal > 0 ? (
                  <div className="ea-pagination">
                    <span>{formatCopy(messages.pageLabel, { page: unmetPage, pages: unmetTotalPages })}</span>
                    <div className="ea-pagination-controls">
                      <button
                        className="ea-button"
                        type="button"
                        disabled={unmetLoading || unmetPage <= 1}
                        onClick={() => { setUnmetPage((current) => Math.max(1, current - 1)) }}
                      >
                        {messages.previousPage}
                      </button>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={unmetLoading || (!unmetHasMore && unmetPage >= unmetTotalPages)}
                        onClick={() => { setUnmetPage((current) => current + 1) }}
                      >
                        {messages.nextPage}
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
          </div>
          ) : null}

          {activeView === 'audit' && canSeeAudit ? (
            <section
              id="ea-team-seat-panel-audit"
              role="tabpanel"
              aria-labelledby="ea-team-seat-tab-audit"
              className="ea-panel ea-seat-tab-surface"
            >
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.auditTitle}</h3>
                  <p>{messages.auditHint}</p>
                </div>
                <span className="ea-panel-count">{formatCopy(messages.auditCount, { total: auditTotal })}</span>
              </div>
              {auditError !== null ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{auditError === 'forbidden' ? messages.auditForbidden : messages.auditLoadFailed}</strong>
                  <button className="ea-button" type="button" onClick={() => { setAuditPage(1); refresh() }}>{messages.retry}</button>
                </div>
              ) : auditLoading && auditItems.length === 0 ? (
                <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
              ) : auditItems.length === 0 ? (
                <div className="ea-table-state"><strong>{messages.auditEmpty}</strong><p>{messages.auditEmptyHint}</p></div>
              ) : (
                <>
                  <div className="ea-table-scroll" aria-busy={auditLoading}>
                    <table className="ea-table ea-seat-audit-table" aria-label={messages.auditTitle}>
                      <thead>
                        <tr>
                          <th scope="col">{messages.auditTimeColumn}</th>
                          <th scope="col">{messages.auditActionColumn}</th>
                          <th scope="col">{messages.detailOutcomeColumn}</th>
                          <th scope="col">{messages.auditMemberColumn}</th>
                          <th scope="col">{messages.auditActorColumn}</th>
                          <th scope="col">{messages.auditReasonColumn}</th>
                          <th scope="col">{messages.auditRequestColumn}</th>
                          <th scope="col">{messages.actions}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditItems.map((entry) => (
                          <tr key={entry.id}>
                            <td>{formatDate(entry.createdAt, locale)}</td>
                            <td>{entry.action}</td>
                            <td>{changeOutcomeLabel(entry.outcome, messages)}</td>
                            <td>{entry.userId === null ? '—' : (memberById.get(entry.userId)?.name ?? formatCopy(messages.memberFallback, { id: entry.userId }))}</td>
                            <td>{entry.actorUserId ?? '—'}</td>
                            <td>{entry.reason ?? '—'}</td>
                            <td>{entry.batchId ?? '—'}</td>
                            <td>
                              <button
                                className="ea-text-button"
                                type="button"
                                aria-label={formatCopy(messages.auditDetailsFor, { action: entry.action })}
                                onClick={() => { setAuditDetailTarget(entry) }}
                              >
                                {messages.auditDetails}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="ea-pagination">
                    <span>{formatCopy(messages.pageLabel, { page: auditPage, pages: auditTotalPages })}</span>
                    <div className="ea-pagination-controls">
                      <button
                        className="ea-button"
                        type="button"
                        disabled={auditLoading || auditPage <= 1}
                        onClick={() => { setAuditPage((current) => Math.max(1, current - 1)) }}
                      >
                        {messages.previousPage}
                      </button>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={auditLoading || (!auditHasMore && auditPage >= auditTotalPages)}
                        onClick={() => { setAuditPage((current) => current + 1) }}
                      >
                        {messages.nextPage}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          ) : null}
          </div>
            </>
          )}
        </>
      ) : null}

      {exportOnlyPanel}
      {exportOpen && effectiveCanExport && capabilities.read ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-export-title"
          onClose={closeExport}
          busy={exporting}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-export-title">{messages.exportTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={exporting} onClick={closeExport}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p className="ea-muted">{messages.exportHint}</p>
            {exportControls}
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={exporting} onClick={closeExport}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {capabilities.read && fullScope && assignOpen ? (
        <SeatMemberPickerDialog
          service={service}
          organizationPort={organizationPort}
          messages={messages}
          locale={locale}
          canAssignNewSeat={available > 0}
          onClose={() => { setAssignOpen(false) }}
          onPick={assign}
        />
      ) : null}

      {capabilities.read && fullScope === false && assignOpen ? (
        <MemberIdActionDialog
          messages={messages}
          title={messages.assignById}
          hint={messages.assignByIdHint}
          actionLabel={messages.assignSeat}
          onClose={() => { setAssignOpen(false) }}
          onSubmit={assign}
        />
      ) : null}

      {capabilities.read && loginOpen ? (
        <MemberIdActionDialog
          messages={messages}
          title={messages.triggerLoginTitle}
          hint={messages.triggerLoginHint}
          actionLabel={messages.triggerLogin}
          onClose={() => { setLoginOpen(false) }}
          onSubmit={triggerLogin}
        />
      ) : null}

      {releaseTarget !== null ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-release-title"
          onClose={() => { setReleaseTarget(null) }}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-release-title">{messages.releaseTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => { setReleaseTarget(null) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p>{releaseTarget.state === 'suspended' ? messages.releaseSuspendedHint : messages.releaseHint}</p>
            <p>
              <strong>
                {scopedSeatIdentityName(releaseTarget, memberById.get(releaseTarget.userId)?.name, messages, releaseTarget.userId)}
              </strong>
            </p>
            <p className="ea-muted">
              {seatSourceLabel(releaseTarget.primarySource, messages)}
            </p>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setReleaseTarget(null) }}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={release}>{messages.confirm}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {detailTarget !== null ? (
        <SeatDetailDrawer
          seat={detailTarget}
          {...(memberById.get(detailTarget.userId)?.name === undefined
            ? {}
            : { rosterName: memberById.get(detailTarget.userId)?.name })}
          service={service}
          messages={messages}
          locale={locale}
          {...(renderSeatConsumption === undefined ? {} : { renderSeatConsumption })}
          onClose={() => { setDetailTarget(null) }}
        />
      ) : null}

      {auditDetailTarget !== null ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-audit-detail-title"
          onClose={() => { setAuditDetailTarget(null) }}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-audit-detail-title">{messages.auditDetailTitle}</h2></div>
            <button
              className="ea-icon-button"
              type="button"
              aria-label={messages.close}
              onClick={() => { setAuditDetailTarget(null) }}
            >
              ×
            </button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p className="ea-drawer-hint">{messages.auditDetailHint}</p>
            <dl className="ea-definition-list">
              <div><dt>{messages.auditTimeColumn}</dt><dd>{formatDate(auditDetailTarget.createdAt, locale)}</dd></div>
              <div><dt>{messages.auditActionColumn}</dt><dd>{auditDetailTarget.action}</dd></div>
              <div><dt>{messages.detailOutcomeColumn}</dt><dd>{changeOutcomeLabel(auditDetailTarget.outcome, messages)}</dd></div>
              <div>
                <dt>{messages.auditMemberColumn}</dt>
                <dd>
                  {auditDetailTarget.userId === null
                    ? '—'
                    : (memberById.get(auditDetailTarget.userId)?.name
                      ?? formatCopy(messages.memberFallback, { id: auditDetailTarget.userId }))}
                </dd>
              </div>
              <div><dt>{messages.auditActorColumn}</dt><dd>{auditDetailTarget.actorUserId ?? messages.detailUnsupportedValue}</dd></div>
              <div><dt>{messages.auditActorTypeColumn}</dt><dd>{auditDetailTarget.actorType ?? messages.detailUnsupportedValue}</dd></div>
              <div><dt>{messages.auditActorRoleColumn}</dt><dd>{auditDetailTarget.actorRole ?? messages.detailUnsupportedValue}</dd></div>
              <div><dt>{messages.auditActorScopeColumn}</dt><dd>{auditDetailTarget.actorScope ?? messages.detailUnsupportedValue}</dd></div>
              <div><dt>{messages.auditReasonColumn}</dt><dd>{auditDetailTarget.reason ?? '—'}</dd></div>
              <div><dt>{messages.auditRequestColumn}</dt><dd>{auditDetailTarget.batchId ?? '—'}</dd></div>
              <div><dt>{messages.auditSubscriptionColumn}</dt><dd>{auditDetailTarget.subscriptionId}</dd></div>
            </dl>
            <section>
              <h3>{messages.auditDetailColumn}</h3>
              {Object.keys(auditDetailTarget.detail).length === 0 ? (
                <p className="ea-muted">{messages.auditDetailEmpty}</p>
              ) : (
                <pre className="ea-seat-audit-detail-json">{JSON.stringify(auditDetailTarget.detail, null, 2)}</pre>
              )}
            </section>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setAuditDetailTarget(null) }}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {bulkOpen ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-bulk-title"
          busy={bulkSubmitting}
          onClose={closeBulkDialog}
        >
          <header className="ea-drawer-header">
            <div>
              <h2 id="ea-team-bulk-title" ref={bulkHeadingRef} tabIndex={-1}>
                {bulkResult === null ? messages.bulkTitle : messages.bulkResultTitle}
              </h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={bulkSubmitting} onClick={closeBulkDialog}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            {bulkResult === null ? (
              <>
                <p>{messages.bulkHint}</p>
                <p className="ea-muted">{messages.bulkIrreversible}</p>
                <p className="ea-muted">{formatCopy(messages.bulkRequestKey, { key: bulkIdempotencyKey })}</p>
                <ul className="ea-team-member-list">
                  {bulkTargets.map((seat) => (
                    <li key={seat.userId}>
                      {scopedSeatIdentityName(seat, memberById.get(seat.userId)?.name, messages, seat.userId)}
                    </li>
                        ))}
                </ul>
                {bulkError ? <div className="ea-message is-error" role="alert"><strong>{bulkError}</strong></div> : null}
              </>
            ) : (
              <>
                <div className="ea-message" role="status">
                  <p>{formatCopy(messages.bulkReleasedCount, { count: bulkResult.successCount })}</p>
                  <p>{formatCopy(messages.bulkSkippedCount, { count: bulkResult.skippedCount })}</p>
                  <p>{formatCopy(messages.bulkFailedCount, { count: bulkResult.failedCount })}</p>
                  <p className="ea-muted">{formatCopy(messages.bulkBatchId, { id: bulkResult.batchId })}</p>
                  <p className="ea-muted">
                    {formatCopy(messages.bulkRequestKey, { key: bulkIdempotencyKey })}
                  </p>
                </div>
                {bulkResult.items.length === 0 ? (
                  <p className="ea-muted">{messages.bulkNoItems}</p>
                ) : (
                  <div className="ea-table-scroll">
                    <table className="ea-table ea-seat-bulk-result-table" aria-label={messages.bulkResultTitle}>
                      <thead>
                        <tr>
                          <th scope="col">{messages.bulkItemColumn}</th>
                          <th scope="col">{messages.bulkStatusColumn}</th>
                          <th scope="col">{messages.bulkReasonColumn}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkResult.items.map((item) => {
                          const seat = bulkTargets.find((target) => target.userId === item.userId);
                          const label = seat === undefined
                            ? formatCopy(messages.memberFallback, { id: item.userId })
                            : scopedSeatIdentityName(seat, memberById.get(item.userId)?.name, messages, item.userId);
                          return (
                            <tr key={item.userId}>
                              <td>{label}</td>
                              <td>{bulkStatusLabel(item.status, messages)}</td>
                              <td>{item.reason ?? '—'}</td>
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
          <footer className="ea-drawer-footer">
            {bulkResult === null ? (
              <>
                <button className="ea-button" type="button" disabled={bulkSubmitting} onClick={closeBulkDialog}>{messages.cancel}</button>
                <button className="ea-button is-primary" type="button" disabled={bulkSubmitting} onClick={confirmBulkRelease}>
                  {bulkSubmitting ? messages.bulkSubmitting : messages.bulkConfirm}
                </button>
              </>
            ) : (
              <button className="ea-button" type="button" onClick={closeBulkDialog}>{messages.close}</button>
            )}
          </footer>
        </AccessibleDialog>
      ) : null}

      {allocationTarget !== null ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-policy-allocation-title"
          onClose={() => { setAllocationTarget(null) }}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-policy-allocation-title">{messages.policyUpdateTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => { setAllocationTarget(null) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p>{messages.policyUpdateHint}</p>
            <label className="ea-form-field">
              <span>{messages.policyAllocation}</span>
              <select
                aria-label={messages.policyAllocation}
                value={allocationNext}
                onChange={(event) => { setAllocationNext(event.target.value === 'login' ? 'login' : 'auto') }}
              >
                <option value="auto">{messages.policyAllocationAuto}</option>
                <option value="login">{messages.policyAllocationLogin}</option>
              </select>
            </label>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setAllocationTarget(null) }}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={confirmAllocationUpdate}>{messages.confirm}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {deleteTarget !== null ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-policy-delete-title"
          onClose={() => { setDeleteTarget(null) }}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-policy-delete-title">{messages.policyDeleteTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => { setDeleteTarget(null) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p>{messages.policyDeleteHint}</p>
            <fieldset className="ea-seat-disposition">
              <legend>{messages.policyDeleteDispositionLegend}</legend>
              <label>
                <input
                  type="radio"
                  name="ea-team-policy-disposition"
                  checked={deleteDisposition === 'release'}
                  onChange={() => { setDeleteDisposition('release'); setDeleteValidation('') }}
                />
                <span>
                  <strong>{messages.policyDeleteRelease}</strong>
                  <small>{messages.policyDeleteReleaseHint}</small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name="ea-team-policy-disposition"
                  checked={deleteDisposition === 'keep'}
                  onChange={() => { setDeleteDisposition('keep'); setDeleteValidation('') }}
                />
                <span>
                  <strong>{messages.policyDeleteKeep}</strong>
                  <small>{messages.policyDeleteKeepHint}</small>
                </span>
              </label>
            </fieldset>
            {deleteValidation ? <p className="ea-form-error" role="alert">{deleteValidation}</p> : null}
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={() => { setDeleteTarget(null) }}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={confirmPolicyDelete}>{messages.confirm}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {policyDeleteResult !== null ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-policy-delete-result-title"
          onClose={() => { setPolicyDeleteResult(null) }}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-policy-delete-result-title">{messages.policyDeleteResultTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => { setPolicyDeleteResult(null) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p>{messages.policyDeleteResultHint}</p>
            <p className="ea-muted">{formatCopy(messages.policyDeleteResultPolicy, { id: policyDeleteResult.policyId })}</p>
            <dl className="ea-definition-list">
              <div><dt>{messages.policyDeleteReleasedCount}</dt><dd>{policyDeleteResult.releasedCount}</dd></div>
              <div><dt>{messages.policyDeleteRetainedCount}</dt><dd>{policyDeleteResult.retainedCount}</dd></div>
              <div><dt>{messages.policyDeleteConvertedCount}</dt><dd>{policyDeleteResult.convertedToDirectCount}</dd></div>
              <div>
                <dt>{messages.policyDeleteSeatsAfter}</dt>
                <dd>{formatCopy(messages.policyDeleteSeatsValue, { used: policyDeleteResult.seatsUsed, purchased: policyDeleteResult.seatsPurchased })}</dd>
              </div>
            </dl>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button is-primary" type="button" onClick={() => { setPolicyDeleteResult(null) }}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {blacklistRemoveTargets.length > 0 ? (
        <AccessibleDialog
          className="ea-drawer ea-subscribe-dialog"
          overlayClassName="ea-drawer-overlay"
          labelledBy="ea-team-blacklist-remove-title"
          onClose={() => { if (!busy) setBlacklistRemoveTargets([]) }}
          busy={busy}
        >
          <header className="ea-drawer-header">
            <div>
              <h2 id="ea-team-blacklist-remove-title">
                {blacklistRemoveTargets.length === 1 ? messages.blacklistRemoveTitle : messages.blacklistBulkRemoveTitle}
              </h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={() => { setBlacklistRemoveTargets([]) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-subscribe-body">
            <p>
              {blacklistRemoveTargets.length === 1 ? messages.blacklistRemoveHint : messages.blacklistBulkRemoveHint}
            </p>
            <ul className="ea-team-member-list">
              {blacklistRemoveTargets.map((target) => (
                <li key={target.userId}>
                  {memberById.get(target.userId)?.name
                    ?? formatCopy(messages.memberFallback, { id: target.userId })}
                </li>
              ))}
            </ul>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={() => { setBlacklistRemoveTargets([]) }}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={confirmBlacklistRemove}>{messages.blacklistRemove}</button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {blacklistAddOpen ? (
        <AccessibleDialog
          className="ea-modal ea-seat-blacklist-add-dialog"
          overlayClassName="ea-seat-blacklist-add-overlay"
          labelledBy="ea-team-blacklist-add-title"
          onClose={() => { if (!busy) setBlacklistAddOpen(false) }}
          busy={busy}
        >
          <header className="ea-drawer-header">
            <div><h2 id="ea-team-blacklist-add-title">{messages.blacklistAddTitle}</h2></div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={() => { setBlacklistAddOpen(false) }}>×</button>
          </header>
          <div className="ea-drawer-body ea-seat-blacklist-add-body">
            <p className="ea-drawer-hint">{messages.blacklistHint}</p>
            {fullScope === true ? (
              <Transfer
                items={blacklistCandidateItems}
                value={blacklistAddSelected}
                labels={blacklistTransferLabels}
                ariaLabel={messages.blacklistAddTransferLabel}
                disabled={busy || !canMutateBlacklist}
                onChange={(next) => { setBlacklistAddSelected(next); setBlacklistValidation('') }}
              />
            ) : (
              <label className="ea-form-field">
                <span>{messages.memberUserId}</span>
                <input
                  value={blacklistUserId}
                  disabled={busy || !canMutateBlacklist}
                  placeholder={messages.memberUserId}
                  onChange={(event) => { setBlacklistUserId(event.target.value); setBlacklistValidation('') }}
                />
              </label>
            )}
            <label className="ea-form-field">
              <span>{messages.blacklistReason}</span>
              <input
                value={blacklistReason}
                disabled={busy || !canMutateBlacklist}
                placeholder={messages.blacklistReasonPlaceholder}
                onChange={(event) => { setBlacklistReason(event.target.value) }}
              />
            </label>
            {blacklistValidation ? <p className="ea-form-error" role="alert">{blacklistValidation}</p> : null}
          </div>
          <footer className="ea-drawer-footer">
            <span className="ea-seat-blacklist-add-count ea-muted">
              {fullScope === true
                ? formatCopy(messages.blacklistAddSelectedCount, { count: blacklistAddSelected.length })
                : null}
            </span>
            <button className="ea-button" type="button" disabled={busy} onClick={() => { setBlacklistAddOpen(false) }}>{messages.cancel}</button>
            <button
              className="ea-button is-primary"
              type="button"
              disabled={busy || !canMutateBlacklist || (fullScope === true && blacklistAddSelected.length === 0)}
              onClick={fullScope === true ? addSelectedBlacklist : addBlacklist}
            >
              {messages.blacklistAdd}
            </button>
          </footer>
        </AccessibleDialog>
      ) : null}

      {shrinkOpen && overview !== null && fullScope ? (
        <SeatShrinkDialog
          service={service}
          messages={messages}
          locale={locale}
          subscriptionId={subscription?.subscriptionId ?? ''}
          expectedVersion={subscription?.subscriptionVersion ?? overview.subscriptionVersion ?? null}
          currentSeats={overview.seatsPurchased ?? 0}
          occupiedSeats={overview.seatsUsed ?? 0}
          {...(shrinkBlocker === undefined ? {} : { unavailableReason: shrinkBlocker })}
          onClose={() => { setShrinkOpen(false) }}
          onChanged={refresh}
        />
      ) : null}
    </div>
  );
}

interface Settled<T> {
  readonly ok: boolean;
  readonly value: T;
}

async function settled<T>(promise: Promise<T>, fallback: T): Promise<Settled<T>> {
  try {
    return { ok: true, value: await promise };
  } catch {
    return { ok: false, value: fallback };
  }
}

async function loadRoster(port: OrganizationPort): Promise<readonly OrganizationMember[]> {
  const collected: OrganizationMember[] = [];
  let total = Number.POSITIVE_INFINITY;
  for (let page = 1; collected.length < total; page += 1) {
    const result = await port.listMembers({
      departmentId: null,
      includeDescendants: false,
      keyword: '',
      status: 'active',
      page,
      pageSize: ROSTER_PAGE_SIZE,
    });
    collected.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
  }
  return collected;
}

function resolveShrinkBlocker(input: {
  readonly visible: boolean;
  readonly hasSubscription: boolean;
  readonly subscription: TeamSubscriptionOverviewView | null;
  readonly overview: TeamSeatOverviewView | null;
  readonly writeAccess: SeatWriteAccess | null;
  readonly anomalyText: string | undefined;
  readonly messages: TeamSubscriptionMessages;
}): string | undefined {
  if (!input.visible || !input.hasSubscription || input.overview === null) return undefined;
  if (input.subscription === null || (input.subscription.subscriptionId ?? '').trim().length === 0) {
    return input.messages.shrinkUnavailable;
  }
  const version = input.subscription.subscriptionVersion ?? input.overview.subscriptionVersion;
  if (version === undefined || !/^\d+$/u.test(version)) {
    return input.messages.shrinkVersionRequired;
  }
  if (input.writeAccess === null || input.writeAccess.status === null) {
    return input.messages.subscriptionStatusUnknown;
  }
  if (!input.writeAccess.statusAllowsShrink) {
    return input.messages.shrinkInactive;
  }
  if (!input.writeAccess.expiryKnown) {
    return input.messages.subscriptionExpiryUnknown;
  }
  if (input.writeAccess.expired) {
    return input.messages.subscriptionExpiredBlocked;
  }
  if (input.anomalyText !== undefined) {
    return input.messages.shrinkAnomalyBlocked;
  }
  if (input.overview.seatsPurchased > 0 && input.overview.seatsUsed >= input.overview.seatsPurchased) {
    return input.messages.shrinkAllSeatsOccupied;
  }
  return undefined;
}

function policyDepartment(policies: readonly TeamSeatPolicy[], policyId: string): string {
  return policies.find((policy) => policy.policyId === policyId)?.departmentId ?? policyId;
}

function allocationLabel(type: TeamSeatAllocationType, messages: TeamSubscriptionMessages): string {
  return type === 'login' ? messages.policyAllocationLogin : messages.policyAllocationAuto;
}

function unmetReasonLabel(reason: TeamSeatUnmetCandidate['reason'], messages: TeamSubscriptionMessages): string {
  return reason === 'capacity_exhausted' ? messages.unmetReasonCapacityExhausted : messages.unmetReasonUnknown;
}

function bulkStatusLabel(status: TeamSeatBulkReleaseResult['items'][number]['status'], messages: TeamSubscriptionMessages): string {
  switch (status) {
    case 'success': return messages.outcomeSuccess;
    case 'skipped': return messages.outcomeSkipped;
    case 'failed': return messages.outcomeFailure;
    default: return messages.outcomeUnknown;
  }
}

function changeOutcomeLabel(outcome: TeamSeatAuditEntry['outcome'], messages: TeamSubscriptionMessages): string {
  switch (outcome) {
    case 'success': return messages.outcomeSuccess;
    case 'skipped': return messages.outcomeSkipped;
    case 'failure': return messages.outcomeFailure;
    default: return messages.outcomeUnknown;
  }
}

function releaseBlockedReason(seat: TeamSeatAssignment, messages: TeamSubscriptionMessages): string | undefined {
  const sources = seat.supportingSources ?? [];
  if (sources.includes('dept_auto') || (sources.length === 0 && seat.primarySource === 'dept_auto')) {
    return messages.releaseDisabledAuto;
  }
  if (
    (sources.length > 0 && sources.every((source) => source === 'external'))
    || (sources.length === 0 && seat.primarySource === 'external')
  ) {
    return messages.releaseDisabledExternal;
  }
  return undefined;
}

function csvCell(value: string): string {
  const text = value.replaceAll('"', '""');
  return /[",\n\r]/.test(value) ? `"${text}"` : text;
}

function downloadCsv(result: TeamSeatExportResult, fallbackName: string): void {
  const fileName = result.fileName.trim().length > 0 ? result.fileName : fallbackName;
  const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8' });
  const canObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  const url = canObjectUrl
    ? URL.createObjectURL(blob)
    : `data:text/csv;charset=utf-8,${encodeURIComponent(result.csv)}`;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  if (canObjectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

interface MemberIdActionDialogProps {
  readonly messages: TeamSubscriptionMessages;
  readonly title: string;
  readonly hint: string;
  readonly actionLabel: string;
  readonly onClose: () => void;
  readonly onSubmit: (userId: string) => void;
}

function MemberIdActionDialog({ messages, title, hint, actionLabel, onClose, onSubmit }: MemberIdActionDialogProps) {
  const [userId, setUserId] = useState('');
  const [validation, setValidation] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const submit = (): void => {
    if (userId.trim().length === 0) {
      setValidation(messages.userIdRequired);
      return;
    }
    setValidation('');
    onSubmit(userId.trim());
  };
  return (
    <AccessibleDialog
      className="ea-drawer ea-subscribe-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy="ea-team-member-id-title"
      initialFocusRef={inputRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div><h2 id="ea-team-member-id-title">{title}</h2></div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body ea-subscribe-body">
        <p>{hint}</p>
        <label className="ea-form-field">
          <span>{messages.memberUserId}</span>
          <input
            ref={inputRef}
            value={userId}
            placeholder={messages.memberUserId}
            onChange={(event) => { setUserId(event.target.value); setValidation('') }}
          />
        </label>
        {validation ? <p className="ea-form-error" role="alert">{validation}</p> : null}
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="button" onClick={submit}>{actionLabel}</button>
      </footer>
    </AccessibleDialog>
  );
}

interface SeatMemberPickerDialogProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly organizationPort: OrganizationPort;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: TeamSubscriptionLocale;
  readonly canAssignNewSeat: boolean;
  readonly onClose: () => void;
  readonly onPick: (userId: string, alreadySeated: boolean) => void;
}

function SeatMemberPickerDialog({
  service,
  organizationPort,
  messages,
  canAssignNewSeat,
  onClose,
  onPick,
}: SeatMemberPickerDialogProps) {
  const [keyword, setKeyword] = useState('');
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [occupiedUserIds, setOccupiedUserIds] = useState<ReadonlySet<string>>(() => new Set());
  const [blacklistedUserIds, setBlacklistedUserIds] = useState<ReadonlySet<string>>(() => new Set());
  const [revision, setRevision] = useState(0);
  const search = keyword.trim();
  const searchRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    let active = true;
    const handle = window.setTimeout(() => {
      setLoading(true);
      setFailed(false);
      void (async () => {
        const result = await organizationPort.listMembers({
          departmentId: null,
          includeDescendants: false,
          keyword: search,
          status: 'active',
          page: 1,
          pageSize: 100,
        });
        if (!active) return;
        const userIds = result.items.map((member) => member.id);
        let occupiedIds: ReadonlySet<string> = new Set();
        let blacklistedIds: ReadonlySet<string> = new Set();
        if (userIds.length > 0) {
          const [seatPage, blacklistPage] = await Promise.all([
            service.listSeats({ page: 1, pageSize: 200, userIds }),
            service.listSeatBlacklist(1, 200, { userIds }),
          ]);
          if (!active) return;
          occupiedIds = new Set(seatPage.items.map((seat) => seat.userId));
          blacklistedIds = new Set(blacklistPage.items.map((entry) => entry.userId));
        }
        if (!active) return;
        setMembers(result.items);
        setOccupiedUserIds(occupiedIds);
        setBlacklistedUserIds(blacklistedIds);
      })().catch(() => {
        if (!active) return;
        setMembers([]);
        setOccupiedUserIds(new Set());
        setBlacklistedUserIds(new Set());
        setFailed(true);
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [organizationPort, revision, search, service]);

  return (
    <AccessibleDialog
      className="ea-drawer ea-subscribe-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy="ea-team-assign-title"
      initialFocusRef={searchRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div><h2 id="ea-team-assign-title">{messages.assignTitle}</h2></div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body ea-subscribe-body">
        <p className="ea-drawer-hint">{messages.assignHint}</p>
        <label className="ea-form-field">
          <span>{messages.searchMembers}</span>
          <input
            ref={searchRef}
            value={keyword}
            maxLength={128}
            onChange={(event) => { setKeyword(event.target.value) }}
            placeholder={messages.searchMembers}
          />
        </label>
        {loading ? (
          <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
        ) : failed ? (
          <div className="ea-table-state" role="alert">
            <strong>{messages.loadFailed}</strong>
            <button className="ea-button" type="button" onClick={() => { setRevision((value) => value + 1) }}>{messages.retry}</button>
          </div>
        ) : members.length === 0 ? (
          <div className="ea-table-state"><strong>{messages.noMembers}</strong></div>
        ) : (
          <ul className="ea-team-member-list">
            {members.map((member) => {
              const blacklisted = blacklistedUserIds.has(member.id);
              const occupied = occupiedUserIds.has(member.id);
              const seatBlocked = !occupied && !canAssignNewSeat;
              return (
                <li key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{[member.username, member.email].filter((value) => value.trim().length > 0).join(' · ')}</small>
                    {occupied ? <small role="note">{messages.memberAlreadySeated}</small> : null}
                    {blacklisted ? <small role="note">{messages.blacklistAssignBlocked}</small> : null}
                  </div>
                  <button
                    className="ea-button"
                    type="button"
                    disabled={blacklisted || seatBlocked}
                    title={blacklisted
                      ? messages.blacklistAssignBlocked
                      : seatBlocked ? messages.seatsExhausted : undefined}
                    onClick={() => { onPick(member.id, occupied) }}
                  >
                    {occupied ? messages.assignDirectSource : messages.assignSeat}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
      </footer>
    </AccessibleDialog>
  );
}
