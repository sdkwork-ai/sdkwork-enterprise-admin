import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import type {
  EnterpriseAdminIamService,
  IamEnterpriseOrder,
  IamEnterpriseSeat,
  IamEnterpriseSeatBlacklistEntry,
  IamEnterpriseSeatPolicy,
  IamPageResult,
} from '../services/enterpriseAdminIamService.ts';
import { seatsMessagesFor, type IamLocale } from '../i18n.ts';
import { seatsErrorMessage } from '../iamErrors.ts';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { permissionMatches } from '@sdkwork/enterprise-admin-pc-core';
import { resolveIamBackendOperationPermission } from '@sdkwork/iam-contracts';
import { downloadSeatCsv, canBulkReleaseSeat, formatSeatMessage, orderStatusLabel } from '../seatView.ts';
import { daysUntilSeatExpiry, filterActiveSeats, isSeatOrderExpired, type SeatAllocationFilter } from '../seatAnalytics.ts';
import { SeatOverview } from '../components/SeatOverview.tsx';
import { SeatPoolPanel } from '../components/SeatPoolPanel.tsx';
import { SeatMemberTable } from '../components/SeatMemberTable.tsx';
import { SeatPolicyPanel, type SeatPolicyTypeFilter } from '../components/SeatPolicyPanel.tsx';
import { SeatBlacklistPanel } from '../components/SeatBlacklistPanel.tsx';
import { SeatMemberPicker, type SeatMemberCandidate } from '../components/SeatMemberPicker.tsx';
import { SeatPolicyDialog } from '../components/SeatPolicyDialog.tsx';
import { SeatSubscribeDialog } from '../components/SeatSubscribeDialog.tsx';
import { AssignChooserDialog, BatchDeletePolicyDialog, BatchReleaseDialog, BatchRemoveBlacklistDialog, DeletePolicyDialog, ReleaseSeatDialog, RemoveBlacklistDialog, ResizeOrderDialog } from '../components/SeatActionDialogs.tsx';

export interface SeatsPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly organizationPort: OrganizationPort;
  readonly locale: IamLocale;
  readonly permissionScopes: readonly string[];
  /**
   * Tenant id projected by the verified IAM session. The seats admin API uses
   * a tenant target path; this value is display/target context projected by
   * the server, never decoded from a token by the console.
   */
  readonly tenantId: string | null;
  readonly renderSeatConsumption?: (seat: IamEnterpriseSeat, onClose: () => void) => ReactNode;
}

type SeatView = 'members' | 'policies' | 'blacklist';
type SeatMessageKey = keyof ReturnType<typeof seatsMessagesFor>;
type SeatError = { readonly reason: unknown } | { readonly key: 'authRequired' };
type SeatPageError = SeatError | {
  readonly partial: boolean;
  readonly succeeded: number;
  readonly failures: readonly { readonly member: string; readonly reason: unknown }[];
};
type DialogState =
  | { readonly kind: 'subscribe' }
  | { readonly kind: 'assignChoose' }
  | { readonly kind: 'assign'; readonly initialMember?: SeatMemberCandidate | null }
  | { readonly kind: 'blacklist'; readonly member: SeatMemberCandidate | null }
  | { readonly kind: 'release'; readonly seat: IamEnterpriseSeat }
  | { readonly kind: 'batchRelease'; readonly seats: readonly IamEnterpriseSeat[] }
  | { readonly kind: 'removeBlacklist'; readonly entry: IamEnterpriseSeatBlacklistEntry }
  | { readonly kind: 'resize' }
  | { readonly kind: 'policy'; readonly policy: IamEnterpriseSeatPolicy | null }
  | { readonly kind: 'deletePolicy'; readonly policy: IamEnterpriseSeatPolicy }
  | { readonly kind: 'batchDeletePolicies'; readonly policies: readonly IamEnterpriseSeatPolicy[] }
  | { readonly kind: 'batchRemoveBlacklist'; readonly entries: readonly IamEnterpriseSeatBlacklistEntry[] }
  | null;

const DEFAULT_PAGE_SIZE = 20;
const COLLECT_PAGE_SIZE = 100;

export function SeatsPage({ service, organizationPort, locale, permissionScopes, tenantId }: SeatsPageProps) {
  const messages = seatsMessagesFor(locale);
  const signedIn = tenantId !== null;
  const [orderKeyword, setOrderKeyword] = useState('');
  const debouncedOrderKeyword = useDebouncedValue(orderKeyword.trim());
  const [ordersAll, setOrdersAll] = useState<readonly IamEnterpriseOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<SeatError | null>(null);
  const [orderRevision, setOrderRevision] = useState(0);
  const [orderId, setOrderId] = useState('');
  const [view, setView] = useState<SeatView>('members');
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [methodFilter, setMethodFilter] = useState<SeatAllocationFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [policyPageSize, setPolicyPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [blacklistPageSize, setBlacklistPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [seats, setSeats] = useState<IamPageResult<IamEnterpriseSeat> | null>(null);
  const [activeSeatsAll, setActiveSeatsAll] = useState<readonly IamEnterpriseSeat[]>([]);
  const [activeSeatsComplete, setActiveSeatsComplete] = useState(false);
  const [blacklistIds, setBlacklistIds] = useState<ReadonlySet<string> | null>(null);
  const [exclusionsLoading, setExclusionsLoading] = useState(false);
  const [exclusionsFailed, setExclusionsFailed] = useState(false);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatsError, setSeatsError] = useState<SeatError | null>(null);
  const [policyKeyword, setPolicyKeyword] = useState('');
  const [appliedPolicyKeyword, setAppliedPolicyKeyword] = useState('');
  const appliedPolicyKeywordRef = useRef('');
  const [policyTypeFilter, setPolicyTypeFilter] = useState<SeatPolicyTypeFilter>('all');
  const [selectedPolicies, setSelectedPolicies] = useState<ReadonlyMap<string, IamEnterpriseSeatPolicy>>(new Map());
  const [policyPage, setPolicyPage] = useState(1);
  const [policies, setPolicies] = useState<IamPageResult<IamEnterpriseSeatPolicy> | null>(null);
  const [allPolicies, setAllPolicies] = useState<readonly IamEnterpriseSeatPolicy[]>([]);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policyCatalogLoading, setPolicyCatalogLoading] = useState(false);
  const [policyCatalogError, setPolicyCatalogError] = useState<SeatError | null>(null);
  const [policiesError, setPoliciesError] = useState<SeatError | null>(null);
  const [blacklistKeyword, setBlacklistKeyword] = useState('');
  const [appliedBlacklistKeyword, setAppliedBlacklistKeyword] = useState('');
  const appliedBlacklistKeywordRef = useRef('');
  const [selectedBlacklistEntries, setSelectedBlacklistEntries] = useState<ReadonlyMap<string, IamEnterpriseSeatBlacklistEntry>>(new Map());
  const [blacklistExporting, setBlacklistExporting] = useState(false);
  const [blacklistPage, setBlacklistPage] = useState(1);
  const [blacklist, setBlacklist] = useState<IamPageResult<IamEnterpriseSeatBlacklistEntry> | null>(null);
  const [blacklistLoading, setBlacklistLoading] = useState(false);
  const [blacklistError, setBlacklistError] = useState<SeatError | null>(null);
  const [departments, setDepartments] = useState<readonly { readonly id: string; readonly name: string; readonly parentId: string | null; readonly sortOrder: number; readonly memberCount: number; readonly updatedAt: string }[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<ReadonlyMap<string, IamEnterpriseSeat>>(new Map());
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<SeatError | null>(null);
  const [pageError, setPageError] = useState<SeatPageError | null>(null);
  const [revision, setRevision] = useState(0);
  const ordersRequest = useRef(0);
  const seatsRequest = useRef(0);
  const policiesRequest = useRef(0);
  const blacklistRequest = useRef(0);
  const policiesLoadedKey = useRef('');
  const blacklistLoadedKey = useRef('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = policyKeyword.trim();
      if (next === appliedPolicyKeywordRef.current) return;
      appliedPolicyKeywordRef.current = next;
      setAppliedPolicyKeyword(next);
      setPolicyPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [policyKeyword]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = blacklistKeyword.trim();
      if (next === appliedBlacklistKeywordRef.current) return;
      appliedBlacklistKeywordRef.current = next;
      setAppliedBlacklistKeyword(next);
      setBlacklistPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [blacklistKeyword]);

  const selectedOrder = ordersAll.find((order) => order.id === orderId) ?? null;
  const hasManagePermission = permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseOrders.update') ?? 'iam.enterprise_orders.manage'));
  // Backend mirrors this split: tenant/organization scopes manage the order
  // (resize, policies, blacklist); department scopes manage only the seats
  // inside their scope (assign/release), never the order itself.
  const canManageOrders = selectedOrder !== null
    && (selectedOrder.managementScope === 'tenant' || selectedOrder.managementScope === 'organization')
    && hasManagePermission;
  const canManageSeats = selectedOrder !== null && selectedOrder.managementScope !== 'self' && hasManagePermission;
  const canResize = canManageOrders && selectedOrder !== null && selectedOrder.orderStatus === 'active'
    && (selectedOrder.expiresAt === null || Date.parse(selectedOrder.expiresAt) > Date.now());
  const canExport = signedIn && selectedOrder !== null && permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseSeats.export') ?? 'iam.enterprise_seats.export'));
  const canSubscribe = signedIn && tenantId !== null && permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseOrders.subscribe') ?? 'iam.enterprise_orders.manage'));
  const canAssign = selectedOrder !== null
    && selectedOrder.authorizationMode === 'seat'
    && selectedOrder.orderStatus === 'active'
    && (selectedOrder.expiresAt === null || Date.parse(selectedOrder.expiresAt) > Date.now())
    && (selectedOrder.activeSeatCount ?? 0) < (selectedOrder.seatCount ?? 0)
    && !exclusionsLoading
    && !exclusionsFailed
    && canManageSeats;
  const refresh = useCallback((): void => {
    setSelectedSeats(new Map());
    setSelectedPolicies(new Map());
    setSelectedBlacklistEntries(new Map());
    setRevision((value) => value + 1);
    setOrderRevision((value) => value + 1);
    policiesLoadedKey.current = '';
    blacklistLoadedKey.current = '';
  }, []);

  useEffect(() => {
    const request = ++ordersRequest.current;
    setOrdersLoading(true);
    setOrdersError(null);
    if (!signedIn || tenantId === null) {
      setOrdersAll([]);
      setOrderId('');
      setOrdersLoading(false);
      setOrdersError({ key: 'authRequired' });
      return;
    }
    const collect = async (): Promise<readonly IamEnterpriseOrder[]> => {
      const items: IamEnterpriseOrder[] = [];
      let nextPage = 1;
      for (;;) {
        const result = await service.listEnterpriseOrders(tenantId, { page: nextPage, pageSize: COLLECT_PAGE_SIZE });
        items.push(...result.items);
        if (result.items.length === 0 || items.length >= result.total) return items;
        nextPage += 1;
      }
    };
    void collect().then((next) => {
      if (request !== ordersRequest.current) return;
      setOrdersAll(next);
      setOrderId((current) => next.some((order) => order.id === current) ? current : next.find((order) => order.authorizationMode === 'seat' && order.orderStatus === 'active')?.id ?? next.find((order) => order.authorizationMode === 'seat')?.id ?? '');
    }).catch((reason: unknown) => {
      if (request === ordersRequest.current) setOrdersError({ reason });
    }).finally(() => { if (request === ordersRequest.current) setOrdersLoading(false); });
  }, [orderRevision, ordersRequest, service, signedIn, tenantId]);

  useEffect(() => {
    let current = true;
    setDepartments([]);
    if (!signedIn) return () => { current = false; };
    void organizationPort.listDepartments().then((next) => { if (current) setDepartments(next); }).catch((reason: unknown) => {
      if (current) setPageError({ reason });
    });
    return () => { current = false; };
  }, [organizationPort, revision, signedIn]);

  useEffect(() => {
    const request = ++seatsRequest.current;
    setSeatsLoading(false);
    setSeatsError(null);
    setSeats(null);
    if (tenantId === null || orderId.length === 0) return;
    setSeatsLoading(true);
    void service.listSeats(tenantId, orderId, { page, pageSize, ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}) }).then((next) => {
      if (request !== seatsRequest.current) return;
      setSeats(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === seatsRequest.current) setSeatsError({ reason });
    }).finally(() => { if (request === seatsRequest.current) setSeatsLoading(false); });
  }, [debouncedKeyword, orderId, page, pageSize, revision, seatsRequest, service, tenantId]);

  useEffect(() => {
    const request = ++policiesRequest.current;
    setPoliciesLoading(false);
    setPoliciesError(null);
    if (tenantId === null || orderId.length === 0 || view !== 'policies') return;
    const loadKey = `${tenantId}:${orderId}:${policyPage}:${policyPageSize}:${appliedPolicyKeyword}:${revision}`;
    if (policiesLoadedKey.current === loadKey) return;
    setPoliciesLoading(true);
    setPolicies(null);
    void service.listSeatPolicies(tenantId, orderId, { page: policyPage, pageSize: policyPageSize, ...(appliedPolicyKeyword ? { keyword: appliedPolicyKeyword } : {}) }).then((next) => {
      if (request !== policiesRequest.current) return;
      setPolicies(next);
      policiesLoadedKey.current = loadKey;
    }).catch((reason: unknown) => {
      if (request === policiesRequest.current) setPoliciesError({ reason });
    }).finally(() => { if (request === policiesRequest.current) setPoliciesLoading(false); });
  }, [appliedPolicyKeyword, orderId, policyPage, policyPageSize, policiesRequest, revision, service, tenantId, view]);

  useEffect(() => {
    let current = true;
    setAllPolicies([]);
    setPolicyCatalogLoading(false);
    setPolicyCatalogError(null);
    if (tenantId === null || orderId.length === 0) return () => { current = false; };
    setPolicyCatalogLoading(true);
    const collect = async (): Promise<void> => {
      const items: IamEnterpriseSeatPolicy[] = [];
      let page = 1;
      while (current) {
        const result = await service.listSeatPolicies(tenantId, orderId, { page, pageSize: 100 });
        items.push(...result.items);
        if (result.items.length === 0 || page >= Math.max(1, Math.ceil(result.total / result.pageSize))) break;
        page += 1;
      }
      if (current) setAllPolicies(items);
    };
    void collect().catch((reason: unknown) => {
      if (current) setPolicyCatalogError({ reason });
    }).finally(() => { if (current) setPolicyCatalogLoading(false); });
    return () => { current = false; };
  }, [orderId, revision, service, tenantId]);

  useEffect(() => {
    const request = ++blacklistRequest.current;
    setBlacklistLoading(false);
    setBlacklistError(null);
    if (tenantId === null || orderId.length === 0 || view !== 'blacklist') return;
    const loadKey = `${tenantId}:${orderId}:${blacklistPage}:${blacklistPageSize}:${appliedBlacklistKeyword}:${revision}`;
    if (blacklistLoadedKey.current === loadKey) return;
    setBlacklistLoading(true);
    setBlacklist(null);
    void service.listSeatBlacklist(tenantId, orderId, { page: blacklistPage, pageSize: blacklistPageSize, ...(appliedBlacklistKeyword ? { keyword: appliedBlacklistKeyword } : {}) }).then((next) => {
      if (request !== blacklistRequest.current) return;
      setBlacklist(next);
      blacklistLoadedKey.current = loadKey;
    }).catch((reason: unknown) => {
      if (request === blacklistRequest.current) setBlacklistError({ reason });
    }).finally(() => { if (request === blacklistRequest.current) setBlacklistLoading(false); });
  }, [appliedBlacklistKeyword, blacklistPage, blacklistPageSize, blacklistRequest, orderId, revision, service, tenantId, view]);

  useEffect(() => {
    let current = true;
    setActiveSeatsAll([]);
    setActiveSeatsComplete(false);
    setBlacklistIds(null);
    setExclusionsFailed(false);
    setExclusionsLoading(false);
    if (tenantId === null || orderId.length === 0) return () => { current = false; };
    setExclusionsLoading(true);
    const collectActiveSeats = async (): Promise<{ readonly seats: readonly IamEnterpriseSeat[]; readonly complete: boolean }> => {
      const collected: IamEnterpriseSeat[] = [];
      let nextPage = 1;
      for (;;) {
        const result = await service.listSeats(tenantId, orderId, { page: nextPage, pageSize: COLLECT_PAGE_SIZE }, 'active');
        collected.push(...result.items);
        if (result.items.length === 0) return { seats: collected, complete: collected.length >= result.total };
        if (collected.length >= result.total) return { seats: collected, complete: true };
        nextPage += 1;
      }
    };
    const collectBlacklistIds = async (): Promise<ReadonlySet<string>> => {
      const ids = new Set<string>();
      let nextPage = 1;
      for (;;) {
        const result = await service.listSeatBlacklist(tenantId, orderId, { page: nextPage, pageSize: COLLECT_PAGE_SIZE });
        for (const entry of result.items) ids.add(entry.userId);
        if (result.items.length === 0 || ids.size >= result.total) return ids;
        nextPage += 1;
      }
    };
    void Promise.all([collectActiveSeats(), collectBlacklistIds()]).then(([active, blacklist]) => {
      if (!current) return;
      setActiveSeatsAll(active.seats);
      setActiveSeatsComplete(active.complete);
      setBlacklistIds(blacklist);
    }).catch((reason: unknown) => {
      if (!current) return;
      // Fail closed: without the complete exclusion sets the picker would
      // offer already-seated/blacklisted members, so assignment stays off.
      setExclusionsFailed(true);
      setPageError({ reason });
    }).finally(() => { if (current) setExclusionsLoading(false); });
    return () => { current = false; };
  }, [orderId, revision, service, tenantId]);

  // Operation outcomes are toasts: successes fade on their own, while
  // operation failures (including partial batch results with per-member
  // detail) stay until the operator dismisses them so the detail is not
  // lost. Load failures above keep their inline page error because they
  // explain a persistent page state (e.g. assignment staying disabled).
  const showNoticeToast = (key: SeatMessageKey, values?: Readonly<Record<string, string | number>>): void => {
    showSuccessToast(values === undefined ? messages[key] : formatSeatMessage(messages[key], values));
  };
  const showOperationErrorToast = (operationError: SeatPageError): void => {
    const description = 'partial' in operationError
      ? formatSeatMessage(messages.partialSuccess, {
        success: operationError.succeeded,
        failed: operationError.failures.length,
        errors: operationError.failures.map((failure) => `${failure.member}: ${seatErrorText({ reason: failure.reason }, messages)}`).join('; '),
      })
      : seatErrorText(operationError, messages);
    showErrorToast(messages.operationFailed, description, { durationMs: 0 });
  };

  const activeSeatUserIds = useMemo(() => new Set(activeSeatsAll.map((seat) => seat.userId)), [activeSeatsAll]);
  const excludedUserIds = useMemo(() => {
    const next = new Set(activeSeatUserIds);
    for (const userId of blacklistIds ?? []) next.add(userId);
    return next;
  }, [activeSeatUserIds, blacklistIds]);
  const localMode = activeSeatsComplete && methodFilter !== 'all';
  const filteredActiveSeats = useMemo(
    () => filterActiveSeats(activeSeatsAll, { method: methodFilter, departmentId: null, keyword: debouncedKeyword }),
    [activeSeatsAll, debouncedKeyword, methodFilter],
  );
  const displayedSeats: IamPageResult<IamEnterpriseSeat> | null = localMode
    ? { items: filteredActiveSeats.slice((page - 1) * pageSize, page * pageSize), total: filteredActiveSeats.length, page, pageSize }
    : seats;

  const policiesLocalMode = policyTypeFilter !== 'all';
  const filteredPolicies = useMemo(() => {
    const term = appliedPolicyKeyword.toLowerCase();
    return allPolicies.filter((policy) => policy.allocationType === policyTypeFilter && (term.length === 0 || policy.departmentName.toLowerCase().includes(term)));
  }, [allPolicies, appliedPolicyKeyword, policyTypeFilter]);
  const displayedPolicies: IamPageResult<IamEnterpriseSeatPolicy> | null = policiesLocalMode
    ? { items: filteredPolicies.slice((policyPage - 1) * policyPageSize, policyPage * policyPageSize), total: filteredPolicies.length, page: policyPage, pageSize: policyPageSize }
    : policies;

  useEffect(() => {
    if (!policiesLocalMode) return;
    const lastPage = Math.max(1, Math.ceil(filteredPolicies.length / policyPageSize));
    if (policyPage > lastPage) setPolicyPage(lastPage);
  }, [filteredPolicies.length, policiesLocalMode, policyPage, policyPageSize]);

  const departmentMemberCounts = useMemo(() => new Map(departments.map((department) => [department.id, department.memberCount])), [departments]);
  const canSeePolicies = selectedOrder !== null && (selectedOrder.managementScope === 'tenant' || selectedOrder.managementScope === 'organization');
  // The grants list now carries scope-filtered active counts for every
  // non-tenant scope, so the overview sentence and bar share one number.
  const scopedActiveCount = selectedOrder !== null && selectedOrder.managementScope !== null && selectedOrder.managementScope !== undefined && selectedOrder.managementScope !== 'tenant'
    ? selectedOrder.scopedActiveSeatCount ?? null
    : null;
  const displayedOrders = useMemo(() => {
    const term = debouncedOrderKeyword.toLowerCase();
    if (term.length === 0) return ordersAll;
    return ordersAll.filter((order) => order.orderNo.toLowerCase().includes(term)
      || (order.enterpriseName ?? '').toLowerCase().includes(term)
      || (order.seatName ?? '').toLowerCase().includes(term));
  }, [debouncedOrderKeyword, ordersAll]);
  const subscribedApplicationKeys = useMemo(() => new Set(
    ordersAll
      .filter((order) => order.orderStatus === 'pending_authorization' || order.orderStatus === 'active' || order.orderStatus === 'pending_termination')
      .map((order) => `${order.tenantId}::${order.applicationId}`),
  ), [ordersAll]);

  useEffect(() => {
    if (!localMode) return;
    const lastPage = Math.max(1, Math.ceil(filteredActiveSeats.length / pageSize));
    if (page > lastPage) setPage(lastPage);
  }, [filteredActiveSeats.length, localMode, page, pageSize]);

  const selectOrder = (nextOrderId: string): void => {
    setOrderId(nextOrderId);
    setView('members');
    policiesLoadedKey.current = '';
    blacklistLoadedKey.current = '';
    setPage(1);
    setPolicyPage(1);
    setBlacklistPage(1);
    setMethodFilter('all');
    appliedPolicyKeywordRef.current = '';
    setPolicyKeyword('');
    setAppliedPolicyKeyword('');
    setPolicyTypeFilter('all');
    appliedBlacklistKeywordRef.current = '';
    setBlacklistKeyword('');
    setAppliedBlacklistKeyword('');
    setSelectedSeats(new Map());
    setSelectedPolicies(new Map());
    setSelectedBlacklistEntries(new Map());
    setDialog(null);
  };
  const openDialog = (next: DialogState): void => {
    setDialogError(null);
    setDialog(next);
  };
  const closeDialog = (): void => {
    if (!dialogBusy) setDialog(null);
  };
  const runAction = async (action: () => Promise<void>, successMessage: SeatMessageKey): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setDialogError(null);
    try {
      await action();
      setDialog(null);
      showNoticeToast(successMessage);
      refresh();
    } catch (reason) {
      setDialogError({ reason });
      refresh();
    } finally {
      setDialogBusy(false);
    }
  };
  const runMemberAction = async (
    members: readonly SeatMemberCandidate[],
    action: (member: SeatMemberCandidate) => Promise<void>,
    successMessage: SeatMessageKey,
  ): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setDialogError(null);
    setPageError(null);
    let succeeded = 0;
    const failures: { readonly member: string; readonly reason: unknown }[] = [];
    for (const member of members) {
      try {
        await action(member);
        succeeded += 1;
      } catch (reason) {
        failures.push({ member: member.displayName, reason });
      }
    }
    setDialogBusy(false);
    refresh();
    setDialog(null);
    if (failures.length === 0) {
      showNoticeToast(successMessage);
      return;
    }
    showOperationErrorToast({ partial: true, succeeded, failures });
  };
  const runPolicyCreates = async (departmentIds: readonly string[], allocationType: 'auto' | 'login'): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setDialogError(null);
    setPageError(null);
    const nameById = new Map(departments.map((department) => [department.id, department.name]));
    let succeeded = 0;
    const failures: { readonly member: string; readonly reason: unknown }[] = [];
    for (const departmentId of departmentIds) {
      try {
        await service.createSeatPolicy(tenantId, selectedOrder.id, { departmentId, allocationType });
        succeeded += 1;
      } catch (reason) {
        failures.push({ member: nameById.get(departmentId) ?? departmentId, reason });
      }
    }
    setDialogBusy(false);
    refresh();
    setDialog(null);
    if (failures.length === 0) {
      showNoticeToast(succeeded > 1 ? 'policiesCreated' : 'policyCreated', succeeded > 1 ? { count: succeeded } : undefined);
      return;
    }
    showOperationErrorToast({ partial: true, succeeded, failures });
  };
  const runBatchDeletePolicies = async (batch: readonly IamEnterpriseSeatPolicy[], disposition: 'release' | 'keep'): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setDialogError(null);
    setPageError(null);
    let succeeded = 0;
    const failures: { readonly member: string; readonly reason: unknown }[] = [];
    for (const policy of batch) {
      try {
        await service.deleteSeatPolicy(tenantId, selectedOrder.id, policy.id, disposition);
        succeeded += 1;
      } catch (reason) {
        failures.push({ member: policy.departmentName, reason });
      }
    }
    setDialogBusy(false);
    refresh();
    setDialog(null);
    if (failures.length === 0) {
      showNoticeToast('policiesDeleted');
      return;
    }
    showOperationErrorToast({ partial: true, succeeded, failures });
  };
  const runBatchRemoveBlacklist = async (entries: readonly IamEnterpriseSeatBlacklistEntry[]): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setDialogError(null);
    setPageError(null);
    let succeeded = 0;
    const failures: { readonly member: string; readonly reason: unknown }[] = [];
    for (const entry of entries) {
      try {
        await service.removeSeatBlacklistEntry(tenantId, selectedOrder.id, entry.id);
        succeeded += 1;
      } catch (reason) {
        failures.push({ member: entry.displayName, reason });
      }
    }
    setDialogBusy(false);
    refresh();
    setDialog(null);
    if (failures.length === 0) {
      showNoticeToast('batchRemoveBlacklistSuccess');
      return;
    }
    showOperationErrorToast({ partial: true, succeeded, failures });
  };
  const exportBlacklist = async (): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setBlacklistExporting(true);
    setPageError(null);
    try {
      const collected: IamEnterpriseSeatBlacklistEntry[] = [];
      let nextPage = 1;
      for (;;) {
        const result = await service.listSeatBlacklist(tenantId, selectedOrder.id, { page: nextPage, pageSize: COLLECT_PAGE_SIZE, ...(appliedBlacklistKeyword ? { keyword: appliedBlacklistKeyword } : {}) });
        collected.push(...result.items);
        if (result.items.length === 0 || collected.length >= result.total) break;
        nextPage += 1;
      }
      const cell = (value: string | null | undefined): string => {
        const text = (value ?? '').replaceAll('"', '""');
        return /[",\n]/.test(text) ? `"${text}"` : text;
      };
      const csv = [
        [messages.member, messages.department, messages.oneId, messages.joinedAt].join(','),
        ...collected.map((entry) => [cell(entry.displayName), cell(entry.departmentName), cell(entry.oneIdId ?? entry.userId), cell(entry.createdAt)].join(',')),
      ].join('\n');
      downloadSeatCsv(`${selectedOrder.orderNo}-blacklist.csv`, csv);
      showNoticeToast('blacklistExported');
    } catch (reason) {
      showOperationErrorToast({ reason });
    } finally {
      setBlacklistExporting(false);
    }
  };
  const runSubscribe = async (command: Parameters<EnterpriseAdminIamService['subscribeEnterpriseOrder']>[1]): Promise<void> => {
    if (tenantId === null) return;
    setDialogBusy(true);
    setDialogError(null);
    try {
      const order = await service.subscribeEnterpriseOrder(tenantId, command);
      setDialog(null);
      showNoticeToast('subscribedSuccess');
      setOrderId(order.id);
      refresh();
    } catch (reason) {
      setDialogError({ reason });
      refresh();
    } finally {
      setDialogBusy(false);
    }
  };
  const exportMembers = async (): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setPageError(null);
    try {
      const result = await service.exportSeats(tenantId, selectedOrder.id, {
        ...(localMode ? { status: 'active' as const } : {}),
        ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      });
      downloadSeatCsv(result.fileName, result.csv);
      showNoticeToast('exported');
    } catch (reason) {
      showOperationErrorToast({ reason });
    } finally {
      setDialogBusy(false);
    }
  };
  const ordersErrorText = ordersError === null ? '' : seatErrorText(ordersError, messages);
  const seatsErrorText = seatsError === null ? '' : seatErrorText(seatsError, messages);
  const policiesErrorText = policiesError === null ? '' : seatErrorText(policiesError, messages);
  const policyCatalogErrorText = policyCatalogError === null ? '' : seatErrorText(policyCatalogError, messages);
  const blacklistErrorText = blacklistError === null ? '' : seatErrorText(blacklistError, messages);
  const dialogErrorText = dialogError === null ? '' : seatErrorText(dialogError, messages);
  const pageErrorText = pageError === null ? '' : 'partial' in pageError
    ? formatSeatMessage(messages.partialSuccess, {
      success: pageError.succeeded,
      failed: pageError.failures.length,
      errors: pageError.failures.map((failure) => `${failure.member}: ${seatErrorText({ reason: failure.reason }, messages)}`).join('; '),
    })
    : seatErrorText(pageError, messages);
  const remaining = Math.max(0, (selectedOrder?.seatCount ?? 0) - (selectedOrder?.activeSeatCount ?? 0));
  const selectedIds = new Set(selectedSeats.keys());
  const orderDaysLeft = selectedOrder === null ? null : daysUntilSeatExpiry(selectedOrder.expiresAt);
  const assignable = selectedOrder !== null && selectedOrder.orderStatus === 'active' && !isSeatOrderExpired(selectedOrder);
  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, id: SeatView): void => {
    const tabs: readonly SeatView[] = canSeePolicies ? ['members', 'policies'] : ['members'];
    const index = tabs.indexOf(id);
    const target = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index - 1 + tabs.length) % tabs.length] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : null;
    if (target === null || target === undefined) return;
    event.preventDefault();
    setView(target);
    window.requestAnimationFrame(() => document.getElementById(`ea-seat-tab-${target}`)?.focus());
  };
  const applyMethodFilter = (method: SeatAllocationFilter): void => {
    setMethodFilter(method);
    setPage(1);
  };
  return (
    <div className="ea-page-stack ea-seats-page ea-fill-page">
      <header className="ea-seats-page-header">
        <h2>{messages.title}</h2><p>{messages.description}</p>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button is-primary" type="button" disabled={!canSubscribe} title={canSubscribe ? undefined : messages.permissionDenied} onClick={() => openDialog({ kind: 'subscribe' })}>{messages.subscribeNow}</button>
      </header>
      {!signedIn || tenantId === null ? <div className="ea-message is-error" role="alert">{messages.authRequired}</div> : null}
      {pageError ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{pageErrorText}</p><button className="ea-text-button" type="button" onClick={() => setPageError(null)}>{messages.close}</button></div> : null}

      {ordersLoading || ordersError !== null || ordersAll.length > 1 ? <SeatPoolPanel
        orders={displayedOrders} statsOrders={ordersAll} selectedOrderId={orderId} loading={ordersLoading} error={ordersErrorText} keyword={orderKeyword}
        messages={messages} locale={locale}
        onKeyword={(value) => setOrderKeyword(value)} onSelect={selectOrder} onRetry={() => setOrderRevision((value) => value + 1)}
      /> : null}

      {!ordersLoading && ordersError === null && ordersAll.length === 0 && signedIn && tenantId !== null ? <section className="ea-seat-empty-card">
        <h3>{messages.noSubscriptionTitle}</h3>
        <p>{messages.noSubscriptionHint}</p>
        <button className="ea-button is-primary" type="button" disabled={!canSubscribe} title={canSubscribe ? undefined : messages.permissionDenied} onClick={() => openDialog({ kind: 'subscribe' })}>{messages.subscribeNow}</button>
      </section> : null}

      {selectedOrder !== null && view === 'blacklist' ? <>
        <div className="ea-seat-blacklist-head">
          <button className="ea-icon-button" type="button" aria-label={messages.backToSeats} onClick={() => setView('members')}>‹</button>
          <div><h3>{messages.blacklistTitle}</h3><p>{messages.blacklistHint}</p></div>
        </div>
        <SeatBlacklistPanel result={blacklist} loading={blacklistLoading} error={blacklistErrorText} messages={messages} locale={locale} canManage={canManageOrders} canExport={canExport} exporting={blacklistExporting} keyword={blacklistKeyword} selectedEntryIds={new Set(selectedBlacklistEntries.keys())} onKeyword={(value) => setBlacklistKeyword(value)} onToggleEntry={(entry, selected) => setSelectedBlacklistEntries((current) => { const next = new Map(current); if (selected) next.set(entry.id, entry); else next.delete(entry.id); return next; })} onTogglePageEntries={(selected) => setSelectedBlacklistEntries((current) => { const next = new Map(current); for (const entry of blacklist?.items ?? []) { if (selected) next.set(entry.id, entry); else next.delete(entry.id); } return next; })} onBatchRemove={() => openDialog({ kind: 'batchRemoveBlacklist', entries: [...selectedBlacklistEntries.values()] })} onExport={() => void exportBlacklist()} onRetry={refresh} onPage={setBlacklistPage} onPageSize={(size) => { setBlacklistPageSize(size); setBlacklistPage(1); }} onAdd={() => openDialog({ kind: 'blacklist', member: null })} onRemove={(entry) => openDialog({ kind: 'removeBlacklist', entry })} />
      </> : null}

      {selectedOrder !== null && view !== 'blacklist' ? <>
        <SeatOverview order={selectedOrder} activeCount={selectedOrder.activeSeatCount} scopedActiveCount={scopedActiveCount} messages={messages} canManage={canResize} onResize={() => openDialog({ kind: 'resize' })} />
        {!assignable ? <div className="ea-message is-warning" role="note">{formatSeatMessage(messages.orderUnavailableHint, { status: orderStatusLabel(selectedOrder, messages) })}</div> : null}
        {assignable && orderDaysLeft !== null && orderDaysLeft > 0 && orderDaysLeft <= 30 ? <div className="ea-message is-warning" role="note">{formatSeatMessage(messages.expiringSoon, { days: orderDaysLeft })}</div> : null}
        {assignable && remaining === 0 ? <div className="ea-message is-warning" role="note">{messages.seatFullHint}</div> : null}
        <div className="ea-seat-tabcard">
        {canSeePolicies ? <div className="ea-tabs ea-seat-tabs" role="tablist" aria-label={messages.title}>
          <SeatTab id="members" selected={view} label={messages.membersTab} onSelect={setView} onKeyDown={(event) => handleTabKey(event, 'members')} />
          <SeatTab id="policies" selected={view} label={messages.policiesTab} onSelect={setView} onKeyDown={(event) => handleTabKey(event, 'policies')} />
        </div> : <div className="ea-seat-scoped-heading"><h3>{messages.assignedMembersHeading}</h3><p>{messages.assignedMembersScopeHint}</p></div>}
        {view === 'members' ? <div id="ea-seat-panel-members" role="tabpanel" aria-labelledby="ea-seat-tab-members">
          <SeatMemberTable
            result={displayedSeats} loading={localMode ? exclusionsLoading : seatsLoading} error={localMode ? '' : seatsErrorText} keyword={keyword}
            methodFilter={methodFilter}
            selectedIds={selectedIds}
            messages={messages} locale={locale} canManage={canManageSeats} canAssign={canAssign} canExport={canExport} exporting={dialogBusy} canReleaseSelected={selectedSeats.size > 0}
            onKeyword={setKeyword} onMethodFilter={applyMethodFilter} onRetry={refresh}
            onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }}
            onSelect={(seatId, selected) => setSelectedSeats((current) => { const next = new Map(current); const seat = displayedSeats?.items.find((item) => item.id === seatId); if (selected && seat) next.set(seatId, seat); else next.delete(seatId); return next; })}
            onSelectPage={(selected) => setSelectedSeats((current) => { const next = new Map(current); for (const seat of displayedSeats?.items ?? []) { if (!canBulkReleaseSeat(seat)) continue; if (selected) next.set(seat.id, seat); else next.delete(seat.id); } return next; })}
            onBatchRelease={() => openDialog({ kind: 'batchRelease', seats: [...selectedSeats.values()] })}
            onRelease={(seat) => openDialog({ kind: 'release', seat })}
            onBlacklistTab={() => setView('blacklist')}
            onAssign={() => openDialog({ kind: 'assignChoose' })} onExport={() => void exportMembers()}
          /></div> : null}
        {view === 'policies' ? <div id="ea-seat-panel-policies" role="tabpanel" aria-labelledby="ea-seat-tab-policies"><SeatPolicyPanel result={displayedPolicies} loading={policiesLocalMode ? policyCatalogLoading : policiesLoading} error={policiesLocalMode ? policyCatalogErrorText : policiesErrorText || policyCatalogErrorText} messages={messages} locale={locale} canManage={canManageOrders} departmentMemberCounts={departmentMemberCounts} addDisabled={policyCatalogLoading || policyCatalogError !== null} keyword={policyKeyword} typeFilter={policyTypeFilter} selectedPolicyIds={new Set(selectedPolicies.keys())} onKeyword={(value) => setPolicyKeyword(value)} onTypeFilter={(filter) => { setPolicyTypeFilter(filter); setPolicyPage(1); }} onTogglePolicy={(policy, selected) => setSelectedPolicies((current) => { const next = new Map(current); if (selected) next.set(policy.id, policy); else next.delete(policy.id); return next; })} onTogglePagePolicies={(selected) => setSelectedPolicies((current) => { const next = new Map(current); for (const policy of displayedPolicies?.items ?? []) { if (selected) next.set(policy.id, policy); else next.delete(policy.id); } return next; })} onBatchDelete={() => openDialog({ kind: 'batchDeletePolicies', policies: [...selectedPolicies.values()] })} onRetry={refresh} onPage={setPolicyPage} onPageSize={(size) => { setPolicyPageSize(size); setPolicyPage(1); }} onAdd={() => openDialog({ kind: 'policy', policy: null })} onManage={(policy) => { applyMethodFilter(policy.allocationType === 'auto' ? 'department_auto' : 'department_login'); setView('members'); }} onDelete={(policy) => openDialog({ kind: 'deletePolicy', policy })} /></div> : null}
        </div>
      </> : null}

      {dialog?.kind === 'subscribe' && tenantId !== null ? <SeatSubscribeDialog
        service={service} tenantId={tenantId} subscribedKeys={subscribedApplicationKeys} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog}
        onSubmit={(command) => void runSubscribe(command)}
      /> : null}
      {dialog?.kind === 'assignChoose' && selectedOrder ? <AssignChooserDialog
        messages={messages} busy={dialogBusy} onClose={closeDialog}
        onChooseMember={() => openDialog({ kind: 'assign', initialMember: null })}
        onChooseDepartment={() => openDialog({ kind: 'policy', policy: null })}
      /> : null}
      {dialog?.kind === 'assign' && selectedOrder ? <SeatMemberPicker
        title={messages.assignTitle} description="" messages={messages} organizationPort={organizationPort}
        excludedUserIds={excludedUserIds} blacklistedUserIds={blacklistIds ?? new Set()} seatName={selectedOrder.seatName} promptLabel={messages.selectMembersPrompt} initialMember={dialog.initialMember ?? null} remaining={remaining} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog}
        onSubmit={(members) => {
          if (tenantId === null || selectedOrder === null) return;
          void runMemberAction(members, async (member) => {
            await service.assignSeat(tenantId, selectedOrder.id, member.userId, selectedOrder.enterpriseOrganizationId === '0' ? undefined : selectedOrder.enterpriseOrganizationId);
          }, 'assignedSuccess');
        }}
      /> : null}
      {dialog?.kind === 'blacklist' && selectedOrder ? <SeatMemberPicker
        title={messages.addBlacklist} description={messages.blacklistHint} messages={messages} organizationPort={organizationPort}
        excludedUserIds={excludedUserIds} blacklistedUserIds={blacklistIds ?? new Set()} seatName={selectedOrder.seatName} initialMember={dialog.member}
        reasonLabel={messages.blacklistReason} reasonPlaceholder={messages.blacklistReasonPlaceholder}
        busy={dialogBusy} error={dialogErrorText} onClose={closeDialog}
        onSubmit={(members, reason) => {
          if (tenantId === null || selectedOrder === null) return;
          void runMemberAction(members, async (member) => {
            await service.addSeatBlacklistEntry(tenantId, selectedOrder.id, { userId: member.userId, ...(reason ? { reason } : {}) });
          }, 'blacklistAdded');
        }}
      /> : null}
      {dialog?.kind === 'release' && tenantId ? <ReleaseSeatDialog seat={dialog.seat} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={() => void runAction(() => service.releaseSeat(tenantId, selectedOrder?.id ?? dialog.seat.orderId, dialog.seat.id), 'releasedSuccess')} /> : null}
      {dialog?.kind === 'batchRelease' && tenantId ? <BatchReleaseDialog seats={dialog.seats} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={() => void runAction(async () => { await service.bulkReleaseSeats(tenantId, selectedOrder?.id ?? '', { items: dialog.seats.map((seat) => ({ seatId: seat.id })) }); }, 'batchReleaseSuccess')} /> : null}
      {dialog?.kind === 'removeBlacklist' && selectedOrder && tenantId ? <RemoveBlacklistDialog displayName={dialog.entry.displayName} autoPolicy={allPolicies.some((policy) => policy.allocationType === 'auto' && policy.departmentName === dialog.entry.departmentName)} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={() => void runAction(() => service.removeSeatBlacklistEntry(tenantId, selectedOrder.id, dialog.entry.id), 'blacklistRemoved')} /> : null}
      {dialog?.kind === 'batchRemoveBlacklist' && tenantId ? <BatchRemoveBlacklistDialog entries={dialog.entries} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={() => void runBatchRemoveBlacklist(dialog.entries)} /> : null}
      {dialog?.kind === 'resize' && selectedOrder && tenantId ? <ResizeOrderDialog order={selectedOrder} activeCount={selectedOrder.activeSeatCount} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={(seatName, seatCount) => void runAction(async () => {
        const updated = await service.updateEnterpriseOrder(tenantId, selectedOrder.id, { seatName, seatCount });
        setOrdersAll((current) => current.map((order) => order.id === updated.id ? updated : order));
      }, 'saveSuccess')} /> : null}
      {dialog?.kind === 'policy' && selectedOrder && tenantId ? <SeatPolicyDialog
        policy={dialog.policy} policies={allPolicies} departments={departments} messages={messages} busy={dialogBusy} error={dialogErrorText} seatName={selectedOrder.seatName} remaining={dialog.policy === null ? remaining : undefined} onClose={closeDialog}
        onSubmit={(departmentIds, allocationType) => {
          const editingPolicy = dialog.policy;
          if (editingPolicy === null) void runPolicyCreates(departmentIds, allocationType);
          else void runAction(async () => {
            const departmentId = departmentIds[0];
            if (departmentId !== undefined) await service.updateSeatPolicy(tenantId, selectedOrder.id, editingPolicy.id, { departmentId, allocationType });
          }, 'policyUpdated');
        }}
      /> : null}
      {dialog?.kind === 'deletePolicy' && selectedOrder && tenantId ? <DeletePolicyDialog policy={dialog.policy} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={(disposition) => void runAction(() => service.deleteSeatPolicy(tenantId, selectedOrder.id, dialog.policy.id, disposition), 'policyDeleted')} /> : null}
      {dialog?.kind === 'batchDeletePolicies' && tenantId ? <BatchDeletePolicyDialog policies={dialog.policies} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={(disposition) => void runBatchDeletePolicies(dialog.policies, disposition)} /> : null}
    </div>
  );
}

function seatErrorText(error: SeatError, messages: ReturnType<typeof seatsMessagesFor>): string {
  return 'key' in error ? messages[error.key] : seatsErrorMessage(error.reason, messages);
}

function SeatTab({ id, selected, label, onSelect, onKeyDown }: { readonly id: SeatView; readonly selected: SeatView; readonly label: string; readonly onSelect: (view: SeatView) => void; readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void }) {
  return <button id={`ea-seat-tab-${id}`} className={`ea-tab${selected === id ? ' is-active' : ''}`} type="button" role="tab" tabIndex={selected === id ? 0 : -1} aria-selected={selected === id} aria-controls={`ea-seat-panel-${id}`} onClick={() => onSelect(id)} onKeyDown={onKeyDown}>{label}</button>;
}
