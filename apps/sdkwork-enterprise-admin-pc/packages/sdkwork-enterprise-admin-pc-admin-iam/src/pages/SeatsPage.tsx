import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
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
import { useSessionTenant } from '../hooks/useSessionTenant.ts';
import { permissionMatches } from '@sdkwork/enterprise-admin-pc-core';
import { resolveIamBackendOperationPermission } from '@sdkwork/iam-contracts';
import { downloadSeatCsv, canBulkReleaseSeat, formatSeatMessage, orderStatusLabel } from '../seatView.ts';
import { SeatOverview } from '../components/SeatOverview.tsx';
import { SeatMemberTable, type SeatFilter } from '../components/SeatMemberTable.tsx';
import { SeatPolicyPanel } from '../components/SeatPolicyPanel.tsx';
import { SeatBlacklistPanel } from '../components/SeatBlacklistPanel.tsx';
import { SeatMemberPicker, type SeatMemberCandidate } from '../components/SeatMemberPicker.tsx';
import { SeatPolicyDialog } from '../components/SeatPolicyDialog.tsx';
import { BatchReleaseDialog, DeletePolicyDialog, ReleaseSeatDialog, ResizeOrderDialog } from '../components/SeatActionDialogs.tsx';

export interface SeatsPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly organizationPort: OrganizationPort;
  readonly locale: IamLocale;
  readonly permissionScopes: readonly string[];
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
  | { readonly kind: 'assign' }
  | { readonly kind: 'blacklist'; readonly member: SeatMemberCandidate | null }
  | { readonly kind: 'release'; readonly seat: IamEnterpriseSeat }
  | { readonly kind: 'batchRelease'; readonly seats: readonly IamEnterpriseSeat[] }
  | { readonly kind: 'resize' }
  | { readonly kind: 'policy'; readonly policy: IamEnterpriseSeatPolicy | null }
  | { readonly kind: 'deletePolicy'; readonly policy: IamEnterpriseSeatPolicy }
  | null;

const ORDER_PAGE_SIZE = 20;
const POLICY_PAGE_SIZE = 8;
const BLACKLIST_PAGE_SIZE = 8;

export function SeatsPage({ service, organizationPort, locale, permissionScopes, renderSeatConsumption }: SeatsPageProps) {
  const messages = seatsMessagesFor(locale);
  const { signedIn, tenantId } = useSessionTenant();
  const [orderKeyword, setOrderKeyword] = useState('');
  const debouncedOrderKeyword = useDebouncedValue(orderKeyword.trim());
  const [orderPage, setOrderPage] = useState(1);
  const [orders, setOrders] = useState<IamPageResult<IamEnterpriseOrder> | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<SeatError | null>(null);
  const [orderRevision, setOrderRevision] = useState(0);
  const [orderId, setOrderId] = useState('');
  const [view, setView] = useState<SeatView>('members');
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [filter, setFilter] = useState<SeatFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [seats, setSeats] = useState<IamPageResult<IamEnterpriseSeat> | null>(null);
  const [excludedUserIds, setExcludedUserIds] = useState<ReadonlySet<string>>(new Set());
  const [exclusionsLoading, setExclusionsLoading] = useState(false);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatsError, setSeatsError] = useState<SeatError | null>(null);
  const [policyPage, setPolicyPage] = useState(1);
  const [policies, setPolicies] = useState<IamPageResult<IamEnterpriseSeatPolicy> | null>(null);
  const [allPolicies, setAllPolicies] = useState<readonly IamEnterpriseSeatPolicy[]>([]);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policyCatalogLoading, setPolicyCatalogLoading] = useState(false);
  const [policyCatalogError, setPolicyCatalogError] = useState<SeatError | null>(null);
  const [policiesError, setPoliciesError] = useState<SeatError | null>(null);
  const [blacklistPage, setBlacklistPage] = useState(1);
  const [blacklist, setBlacklist] = useState<IamPageResult<IamEnterpriseSeatBlacklistEntry> | null>(null);
  const [blacklistLoading, setBlacklistLoading] = useState(false);
  const [blacklistError, setBlacklistError] = useState<SeatError | null>(null);
  const [departments, setDepartments] = useState<readonly { readonly id: string; readonly name: string; readonly parentId: string | null; readonly sortOrder: number; readonly memberCount: number; readonly updatedAt: string }[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<ReadonlyMap<string, IamEnterpriseSeat>>(new Map());
  const [consumptionSeat, setConsumptionSeat] = useState<IamEnterpriseSeat | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<SeatError | null>(null);
  const [notice, setNotice] = useState<{ readonly key: SeatMessageKey } | null>(null);
  const [pageError, setPageError] = useState<SeatPageError | null>(null);
  const [revision, setRevision] = useState(0);
  const ordersRequest = useRef(0);
  const seatsRequest = useRef(0);
  const policiesRequest = useRef(0);
  const blacklistRequest = useRef(0);

  const selectedOrder = orders?.items.find((order) => order.id === orderId) ?? null;
  const canManage = selectedOrder !== null && selectedOrder.managementScope !== 'self' && permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseOrders.update') ?? 'iam.enterprise_orders.manage'));
  const canExport = signedIn && selectedOrder !== null && permissionScopes.some((scope) => permissionMatches(scope, resolveIamBackendOperationPermission('iam.enterpriseSeats.export') ?? 'iam.enterprise_seats.export'));
  const canAssign = selectedOrder !== null
    && selectedOrder.authorizationMode === 'seat'
    && selectedOrder.orderStatus === 'active'
    && (selectedOrder.expiresAt === null || Date.parse(selectedOrder.expiresAt) > Date.now())
    && (selectedOrder.activeSeatCount ?? 0) < (selectedOrder.seatCount ?? 0)
    && !exclusionsLoading
    && canManage;
  const refresh = useCallback((): void => {
    setSelectedSeats(new Map());
    setConsumptionSeat(null);
    setRevision((value) => value + 1);
    setOrderRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const request = ++ordersRequest.current;
    setOrdersLoading(true);
    setOrdersError(null);
    if (!signedIn || tenantId === null) {
      setOrders(null);
      setOrderId('');
      setOrdersLoading(false);
      setOrdersError({ key: 'authRequired' });
      return;
    }
    void service.listEnterpriseOrders(tenantId, { page: orderPage, pageSize: ORDER_PAGE_SIZE, ...(debouncedOrderKeyword ? { keyword: debouncedOrderKeyword } : {}) }).then((next) => {
      if (request !== ordersRequest.current) return;
      setOrders(next);
      setOrderId((current) => next.items.some((order) => order.id === current) ? current : next.items.find((order) => order.authorizationMode === 'seat' && order.orderStatus === 'active')?.id ?? next.items.find((order) => order.authorizationMode === 'seat')?.id ?? '');
    }).catch((reason: unknown) => {
      if (request === ordersRequest.current) setOrdersError({ reason });
    }).finally(() => { if (request === ordersRequest.current) setOrdersLoading(false); });
  }, [debouncedOrderKeyword, orderPage, orderRevision, ordersRequest, service, signedIn, tenantId]);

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
    void service.listSeats(tenantId, orderId, { page, pageSize, ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}) }, filter === 'all' ? undefined : filter).then((next) => {
      if (request !== seatsRequest.current) return;
      setSeats(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === seatsRequest.current) setSeatsError({ reason });
    }).finally(() => { if (request === seatsRequest.current) setSeatsLoading(false); });
  }, [debouncedKeyword, filter, orderId, page, pageSize, revision, seatsRequest, service, tenantId]);

  useEffect(() => {
    const request = ++policiesRequest.current;
    setPoliciesLoading(false);
    setPoliciesError(null);
    setPolicies(null);
    if (tenantId === null || orderId.length === 0 || view !== 'policies') return;
    setPoliciesLoading(true);
    void service.listSeatPolicies(tenantId, orderId, { page: policyPage, pageSize: POLICY_PAGE_SIZE }).then((next) => {
      if (request === policiesRequest.current) setPolicies(next);
    }).catch((reason: unknown) => {
      if (request === policiesRequest.current) setPoliciesError({ reason });
    }).finally(() => { if (request === policiesRequest.current) setPoliciesLoading(false); });
  }, [orderId, policyPage, policiesRequest, revision, service, tenantId, view]);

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
    setBlacklist(null);
    if (tenantId === null || orderId.length === 0 || view !== 'blacklist') return;
    setBlacklistLoading(true);
    void service.listSeatBlacklist(tenantId, orderId, { page: blacklistPage, pageSize: BLACKLIST_PAGE_SIZE }).then((next) => {
      if (request === blacklistRequest.current) setBlacklist(next);
    }).catch((reason: unknown) => {
      if (request === blacklistRequest.current) setBlacklistError({ reason });
    }).finally(() => { if (request === blacklistRequest.current) setBlacklistLoading(false); });
  }, [blacklistPage, blacklistRequest, orderId, revision, service, tenantId, view]);

  useEffect(() => {
    let current = true;
    setExcludedUserIds(new Set());
    setExclusionsLoading(false);
    if (tenantId === null || orderId.length === 0) return () => { current = false; };
    setExclusionsLoading(true);
    const collect = async (status?: 'active'): Promise<Set<string>> => {
      const ids = new Set<string>();
      let page = 1;
      while (current) {
        const result = status === undefined
          ? await service.listSeatBlacklist(tenantId, orderId, { page, pageSize: 100 })
          : await service.listSeats(tenantId, orderId, { page, pageSize: 100 }, status);
        for (const entry of result.items) ids.add(entry.userId);
        if (result.items.length === 0 || page >= Math.max(1, Math.ceil(result.total / result.pageSize))) return ids;
        page += 1;
      }
      return ids;
    };
    void Promise.all([collect('active'), collect()]).then(([seats, blacklist]) => {
      if (!current) return;
      setExcludedUserIds(new Set([...seats, ...blacklist]));
    }).catch((reason: unknown) => {
      if (current) setPageError({ reason });
    }).finally(() => { if (current) setExclusionsLoading(false); });
    return () => { current = false; };
  }, [orderId, revision, service, tenantId]);

  useEffect(() => {
    if (!pageError && !notice) return;
    const timer = window.setTimeout(() => { setPageError(null); setNotice(null); }, 6000);
    return () => window.clearTimeout(timer);
  }, [notice, pageError]);

  const selectOrder = (nextOrderId: string): void => {
    setOrderId(nextOrderId);
    setView('members');
    setPage(1);
    setPolicyPage(1);
    setBlacklistPage(1);
    setSelectedSeats(new Map());
    setConsumptionSeat(null);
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
      setNotice({ key: successMessage });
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
      setNotice({ key: successMessage });
      return;
    }
    setPageError({ partial: true, succeeded, failures });
  };
  const exportMembers = async (): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setDialogBusy(true);
    setPageError(null);
    try {
      const result = await service.exportSeats(tenantId, selectedOrder.id, {
        ...(filter === 'all' ? {} : { status: filter }),
        ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      });
      downloadSeatCsv(result.fileName, result.csv);
      setNotice({ key: 'exported' });
    } catch (reason) {
      setPageError({ reason });
    } finally {
      setDialogBusy(false);
    }
  };
  const removeBlacklist = async (entry: IamEnterpriseSeatBlacklistEntry): Promise<void> => {
    if (tenantId === null || selectedOrder === null) return;
    setPageError(null);
    try {
      await service.removeSeatBlacklistEntry(tenantId, selectedOrder.id, entry.id);
      setNotice({ key: 'blacklistRemoved' });
      refresh();
    } catch (reason) {
      setPageError({ reason });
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
  const seatOptions = orders?.items.filter((order) => order.authorizationMode === 'seat') ?? [];
  const selectedIds = new Set(selectedSeats.keys());
  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, id: SeatView): void => {
    const tabs: readonly SeatView[] = selectedOrder?.managementScope === 'self' ? ['members', 'blacklist'] : ['members', 'policies', 'blacklist'];
    const index = tabs.indexOf(id);
    const target = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index - 1 + tabs.length) % tabs.length] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : null;
    if (target === null || target === undefined) return;
    event.preventDefault();
    setView(target);
    window.requestAnimationFrame(() => document.getElementById(`ea-seat-tab-${target}`)?.focus());
  };

  return (
    <div className="ea-page-stack ea-seats-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.title}</h2><p>{messages.description}</p></div>
        <div className="ea-page-actions">
          <button className="ea-button" type="button" disabled={!canExport || dialogBusy} onClick={() => void exportMembers()}>{dialogBusy ? messages.exporting : messages.export}</button>
          {view === 'members' ? <button className="ea-button is-primary" type="button" disabled={!canAssign} onClick={() => openDialog({ kind: 'assign' })}>+ {messages.assign}</button> : null}
          {view === 'policies' && selectedOrder !== null && selectedOrder.managementScope !== 'self' ? <button className="ea-button is-primary" type="button" disabled={!canManage || policyCatalogLoading || policyCatalogError !== null} onClick={() => openDialog({ kind: 'policy', policy: null })}>+ {messages.addPolicy}</button> : null}
          {view === 'blacklist' && selectedOrder !== null && selectedOrder.managementScope !== 'self' ? <button className="ea-button is-primary" type="button" disabled={!canManage} onClick={() => openDialog({ kind: 'blacklist', member: null })}>+ {messages.addBlacklist}</button> : null}
        </div>
      </section>
      {!signedIn || tenantId === null ? <div className="ea-message is-error" role="alert">{messages.authRequired}</div> : null}
      {pageError ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{pageErrorText}</p><button className="ea-text-button" type="button" onClick={() => setPageError(null)}>{messages.close}</button></div> : null}
      {notice ? <div className="ea-message is-success" role="status">{messages[notice.key]}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}

      <section className="ea-panel ea-seat-order-panel" aria-label={messages.order}>
        <label className="ea-form-field"><span>{messages.order}</span><select value={orderId} disabled={ordersLoading || seatOptions.length === 0} onChange={(event) => selectOrder(event.target.value)}>
          <option value="">{ordersLoading ? messages.loading : messages.chooseOrder}</option>
          {seatOptions.map((order) => <option key={order.id} value={order.id}>{order.orderNo} · {order.seatName ?? order.enterpriseName ?? order.enterpriseTenantId} · {orderStatusLabel(order, messages)}</option>)}
        </select></label>
        <label className="ea-search-field"><input value={orderKeyword} onChange={(event) => { setOrderKeyword(event.target.value); setOrderPage(1); }} placeholder={messages.searchOrders} aria-label={messages.searchOrders} /></label>
        <div className="ea-order-pagination"><button className="ea-button" type="button" disabled={ordersLoading || orderPage <= 1} onClick={() => setOrderPage((value) => value - 1)}>‹</button><span>{orderPage} / {Math.max(1, Math.ceil((orders?.total ?? 0) / ORDER_PAGE_SIZE))}</span><button className="ea-button" type="button" disabled={ordersLoading || orderPage >= Math.ceil((orders?.total ?? 0) / ORDER_PAGE_SIZE)} onClick={() => setOrderPage((value) => value + 1)}>›</button></div>
        {ordersError ? <div className="ea-message is-error" role="alert"><p>{ordersErrorText}</p><button className="ea-button" type="button" onClick={() => setOrderRevision((value) => value + 1)}>{messages.retry}</button></div> : null}
        {!ordersLoading && !ordersError && seatOptions.length === 0 ? <div className="ea-seat-empty"><h3>{messages.noOrders}</h3><p>{messages.noOrdersHint}</p></div> : null}
      </section>

      {selectedOrder !== null ? <>
        <SeatOverview order={selectedOrder} activeCount={selectedOrder.activeSeatCount} messages={messages} locale={locale} canManage={canManage} onResize={() => openDialog({ kind: 'resize' })} />
        <div className="ea-tabs ea-seat-tabs" role="tablist" aria-label={messages.title}>
          <SeatTab id="members" selected={view} label={messages.membersTab} onSelect={setView} onKeyDown={(event) => handleTabKey(event, 'members')} />
          {selectedOrder.managementScope !== 'self' ? <SeatTab id="policies" selected={view} label={messages.policiesTab} onSelect={setView} onKeyDown={(event) => handleTabKey(event, 'policies')} /> : null}
          <SeatTab id="blacklist" selected={view} label={messages.blacklist} onSelect={setView} onKeyDown={(event) => handleTabKey(event, 'blacklist')} />
        </div>
        {view === 'members' ? <div id="ea-seat-panel-members" role="tabpanel" aria-labelledby="ea-seat-tab-members"><SeatMemberTable
          result={seats} loading={seatsLoading} error={seatsErrorText} keyword={keyword} filter={filter} selectedIds={selectedIds} policies={allPolicies}
          messages={messages} locale={locale} canManage={canManage} canReleaseSelected={selectedSeats.size > 0}
          onKeyword={setKeyword} onFilter={(next) => { setFilter(next); setPage(1); }} onRetry={refresh}
          onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }}
          onSelect={(seatId, selected) => setSelectedSeats((current) => { const next = new Map(current); const seat = seats?.items.find((item) => item.id === seatId); if (selected && seat) next.set(seatId, seat); else next.delete(seatId); return next; })}
          onSelectPage={(selected) => setSelectedSeats((current) => { const next = new Map(current); for (const seat of seats?.items ?? []) { if (!canBulkReleaseSeat(seat)) continue; if (selected) next.set(seat.id, seat); else next.delete(seat.id); } return next; })}
          onClearSelection={() => setSelectedSeats(new Map())} onBatchRelease={() => openDialog({ kind: 'batchRelease', seats: [...selectedSeats.values()] })}
          onRelease={(seat) => openDialog({ kind: 'release', seat })} onBlacklist={(seat) => openDialog({ kind: 'blacklist', member: { userId: seat.userId, displayName: seat.displayName } })}
          onAssign={() => openDialog({ kind: 'assign' })}
          {...(renderSeatConsumption === undefined ? {} : { onConsumption: (seat: IamEnterpriseSeat) => setConsumptionSeat(seat) })}
        /></div> : null}
        {view === 'members' && consumptionSeat !== null && renderSeatConsumption !== null && renderSeatConsumption !== undefined
          ? <div className="ea-seat-consumption-slot">{renderSeatConsumption(consumptionSeat, () => setConsumptionSeat(null))}</div>
          : null}
        {view === 'policies' ? <div id="ea-seat-panel-policies" role="tabpanel" aria-labelledby="ea-seat-tab-policies"><SeatPolicyPanel result={policies} loading={policiesLoading} error={policiesErrorText || policyCatalogErrorText} messages={messages} locale={locale} canManage={canManage} addDisabled={policyCatalogLoading || policyCatalogError !== null} onRetry={refresh} onPage={setPolicyPage} onAdd={() => openDialog({ kind: 'policy', policy: null })} onEdit={(policy) => openDialog({ kind: 'policy', policy })} onDelete={(policy) => openDialog({ kind: 'deletePolicy', policy })} /></div> : null}
        {view === 'blacklist' ? <div id="ea-seat-panel-blacklist" role="tabpanel" aria-labelledby="ea-seat-tab-blacklist"><SeatBlacklistPanel result={blacklist} loading={blacklistLoading} error={blacklistErrorText} messages={messages} locale={locale} canManage={canManage} onRetry={refresh} onPage={setBlacklistPage} onAdd={() => openDialog({ kind: 'blacklist', member: null })} onRemove={(entry) => void removeBlacklist(entry)} /></div> : null}
      </> : null}

      {dialog?.kind === 'assign' && selectedOrder ? <SeatMemberPicker
        title={messages.assignTitle} description={messages.assignHint} messages={messages} organizationPort={organizationPort}
        excludedUserIds={excludedUserIds} remaining={remaining} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog}
        onSubmit={(members) => {
          if (tenantId === null || selectedOrder === null) return;
          void runMemberAction(members, async (member) => {
            await service.assignSeat(tenantId, selectedOrder.id, member.userId, selectedOrder.enterpriseOrganizationId === '0' ? undefined : selectedOrder.enterpriseOrganizationId);
          }, 'assignedSuccess');
        }}
      /> : null}
      {dialog?.kind === 'blacklist' && selectedOrder ? <SeatMemberPicker
        title={messages.addBlacklist} description={messages.blacklistHint} messages={messages} organizationPort={organizationPort}
        excludedUserIds={excludedUserIds} initialMember={dialog.member}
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
      {dialog?.kind === 'resize' && selectedOrder && tenantId ? <ResizeOrderDialog order={selectedOrder} activeCount={selectedOrder.activeSeatCount} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={(seatName, seatCount) => void runAction(async () => {
        const updated = await service.updateEnterpriseOrder(tenantId, selectedOrder.id, { seatName, seatCount });
        setOrders((current) => current === null ? null : { ...current, items: current.items.map((order) => order.id === updated.id ? updated : order) });
      }, 'saveSuccess')} /> : null}
      {dialog?.kind === 'policy' && selectedOrder && tenantId ? <SeatPolicyDialog
        policy={dialog.policy} policies={allPolicies} departments={departments} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog}
        onSubmit={(departmentId, allocationType) => void runAction(async () => {
          if (dialog.policy === null) await service.createSeatPolicy(tenantId, selectedOrder.id, { departmentId, allocationType });
          else await service.updateSeatPolicy(tenantId, selectedOrder.id, dialog.policy.id, { departmentId, allocationType });
        }, dialog.policy === null ? 'policyCreated' : 'policyUpdated')}
      /> : null}
      {dialog?.kind === 'deletePolicy' && selectedOrder && tenantId ? <DeletePolicyDialog policy={dialog.policy} messages={messages} busy={dialogBusy} error={dialogErrorText} onClose={closeDialog} onConfirm={(disposition) => void runAction(() => service.deleteSeatPolicy(tenantId, selectedOrder.id, dialog.policy.id, disposition), 'policyDeleted')} /> : null}
    </div>
  );
}

function seatErrorText(error: SeatError, messages: ReturnType<typeof seatsMessagesFor>): string {
  return 'key' in error ? messages[error.key] : seatsErrorMessage(error.reason, messages);
}

function SeatTab({ id, selected, label, onSelect, onKeyDown }: { readonly id: SeatView; readonly selected: SeatView; readonly label: string; readonly onSelect: (view: SeatView) => void; readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void }) {
  return <button id={`ea-seat-tab-${id}`} className={`ea-tab${selected === id ? ' is-active' : ''}`} type="button" role="tab" tabIndex={selected === id ? 0 : -1} aria-selected={selected === id} aria-controls={`ea-seat-panel-${id}`} onClick={() => onSelect(id)} onKeyDown={onKeyDown}>{label}</button>;
}
