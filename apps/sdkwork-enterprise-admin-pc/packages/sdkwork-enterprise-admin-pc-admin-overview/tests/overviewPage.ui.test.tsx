// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { overviewEnUs } from '../src/i18n/en-US/enterprise/overview/page.ts';
import { overviewZhCn } from '../src/i18n/zh-CN/enterprise/overview/page.ts';
import { AdminOverviewPage } from '../src/pages/AdminOverviewPage.tsx';
import {
  EnterpriseAdminOverviewServiceError,
  type EnterpriseAdminOverview,
  type EnterpriseAdminOverviewService,
} from '../src/services/enterpriseAdminOverviewService.ts';

function overviewModel(): EnterpriseAdminOverview {
  return {
    organization: {
      id: 'org-1',
      name: 'Acme Enterprise',
      status: 'active',
      source: 'iam.organizations.retrieve',
    },
    members: {
      value: 1234,
      source: 'iam.organizationMemberships.roster.list',
      complete: true,
    },
    seats: {
      active: 12,
      released: 18,
      total: 30,
      source: 'iam.enterpriseSeats.list',
      complete: true,
    },
    orders: {
      total: 2,
      active: 2,
      source: 'iam.enterpriseOrders.list',
      complete: true,
    },
    agents: {
      total: 7,
      countsByStatus: { draft: 1, active: 4, disabled: 1, archived: 1, deleted: 0 },
      source: 'ai.agents.list',
      complete: true,
    },
    aiUsage: {
      turns: 1200,
      sessionCount: 340,
      inputTokens: 800000,
      outputTokens: 200000,
      cachedTokens: 50000,
      totalTokens: 1000000,
      cost: 123.45,
      source: 'ai.agents.usage.summary.retrieve',
    },
    requests: {
      total: 5000,
      unclassified: 10,
      counts: { '2xx': 4600, '3xx': 100, '4xx': 200, '5xx': 100 },
      duration: { count: 4800, avgDurationMs: 120, maxDurationMs: 900, p95DurationMs: 450 },
      source: 'log.requestLogs.statusSummary.retrieve',
    },
    skills: { total: 9, active: 7, complete: true, source: 'skills.skillPackages.list' },
    plugins: { total: 5, active: 3, complete: true, source: 'plugins.pluginsAdmin.listPlugins' },
    connectors: { total: 4, active: 4, complete: true, source: 'mcp.mcpAdmin.listServers' },
    models: { total: 12, active: 10, complete: true, source: 'ai.models.list' },
    finance: {
      ordersTotal: 3,
      refundsTotal: 1,
      loadedOrders: 3,
      loadedRefunds: 1,
      complete: true,
      currencies: [{
        currency: 'USD',
        orderAmountMinor: '30000',
        paidMinor: '20000',
        refundSucceededMinor: '5000',
        netPaidMinor: '15000',
        paidOrderCount: 2,
      }],
      source: 'order.orders.admin.list',
    },
    entitlements: {
      total: 2, active: 1, seatsPurchased: 30, seatsInUse: 12, complete: true, source: 'iam.enterpriseGrants.list',
    },
    publisherSales: {
      total: 3, active: 2, seatsPurchased: 100, seatsInUse: 80, complete: true, source: 'iam.publisherEnterpriseOrders.list',
    },
    auditActivity: { value: 2, source: 'iam.auditEvents.list', complete: true },
    recentAuditEvents: [
      {
        id: 'audit-1',
        action: 'iam.user.create',
        resourceType: 'user',
        resourceId: 'user-1',
        actorUserId: 'admin-1',
        createdAt: '2026-11-29T08:00:00Z',
        source: 'iam.auditEvents.list',
      },
      {
        id: 'audit-2',
        action: 'iam.role.update',
        resourceType: 'role',
        resourceId: null,
        actorUserId: null,
        createdAt: '2026-11-29T09:00:00Z',
        source: 'iam.auditEvents.list',
      },
    ],
    limitations: [],
  };
}

function createService(load: () => Promise<EnterpriseAdminOverview>) {
  const loadOverview = vi.fn(load);
  const service: EnterpriseAdminOverviewService = { loadOverview };
  return { service, loadOverview };
}

afterEach(cleanup);

describe('AdminOverviewPage', () => {
  it('renders live metrics with their real SDK sources, agent breakdown and audit rows', async () => {
    const { service } = createService(async () => overviewModel());
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect(await screen.findByText('Acme Enterprise')).toBeTruthy();
    expect(screen.getByText('active')).toBeTruthy();
    expect(screen.getByText('1,234')).toBeTruthy();
    expect(screen.getByText('12 / 30')).toBeTruthy();
    // Core operating KPIs: compact tokens, formatted cost, requests, turns.
    expect(screen.getByText('1M')).toBeTruthy();
    expect(screen.getAllByText('123.45').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('5,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1,200').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(overviewEnUs.sourceRoster)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.sourceSeats)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.sourceOrders)).toBeTruthy();
    expect(screen.getAllByText(overviewEnUs.sourceUsage).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(overviewEnUs.sourceRequests).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(overviewEnUs.sourceAgents).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(overviewEnUs.sourceAuditEvents).length).toBeGreaterThanOrEqual(1);

    // AI usage panel: full token breakdown and derived average per turn.
    const usagePanel = screen.getByText(overviewEnUs.usagePanelTitle).closest('section');
    if (usagePanel === null) throw new Error('missing usage panel');
    expect(within(usagePanel).getByText('1,000,000')).toBeTruthy();
    expect(within(usagePanel).getByText('800,000')).toBeTruthy();
    expect(within(usagePanel).getByText('50,000')).toBeTruthy();
    expect(within(usagePanel).getByText(overviewEnUs.usageAvgTokensPerTurn)).toBeTruthy();

    // Requests panel: status classes, error rate and duration aggregates.
    const requestsPanel = screen.getByText(overviewEnUs.requestsPanelTitle).closest('section');
    if (requestsPanel === null) throw new Error('missing requests panel');
    expect(within(requestsPanel).getAllByText('6%').length).toBeGreaterThanOrEqual(1);
    expect(within(requestsPanel).getByText(overviewEnUs.status5xx)).toBeTruthy();
    expect(within(requestsPanel).getByText('450 ms')).toBeTruthy();

    // Finance panel: per-currency order/paid/refund/net sums in major units.
    const financePanel = screen.getByText(overviewEnUs.financePanelTitle).closest('section');
    if (financePanel === null) throw new Error('missing finance panel');
    expect(within(financePanel).getByText('USD')).toBeTruthy();
    expect(within(financePanel).getByText('USD 200.00')).toBeTruthy();
    expect(within(financePanel).getByText('USD 150.00')).toBeTruthy();
    expect(within(financePanel).getByText(overviewEnUs.financeRevenueNote)).toBeTruthy();

    // Assets panel: catalog totals and active counts scoped per domain.
    const assetsPanel = screen.getByText(overviewEnUs.assetsPanelTitle).closest('section');
    if (assetsPanel === null) throw new Error('missing assets panel');
    expect(within(assetsPanel).getByText(overviewEnUs.skillsMetric)).toBeTruthy();
    expect(within(assetsPanel).getByText(overviewEnUs.connectorsMetric)).toBeTruthy();
    expect(within(assetsPanel).getByText(overviewEnUs.modelsMetric)).toBeTruthy();

    const activeBadge = within(assetsPanel).getAllByText(overviewEnUs.statusActive)
      .find((element) => element.closest('tr')?.parentElement?.tagName === 'TBODY');
    const activeRow = activeBadge?.closest('tr');
    if (activeRow === null || activeRow === undefined) throw new Error('missing active agent status row');
    expect(within(activeRow).getByText('4')).toBeTruthy();

    expect(screen.getByText('iam.user.create')).toBeTruthy();
    expect(screen.getByText('admin-1')).toBeTruthy();
    expect(screen.getByText(overviewEnUs.systemActor)).toBeTruthy();

    const subscriptionPanel = screen.getByText(overviewEnUs.subscriptionTitle).closest('section');
    if (subscriptionPanel === null) throw new Error('missing subscription panel');
    expect(within(subscriptionPanel).getByText(overviewEnUs.entitlementsActive)).toBeTruthy();
    expect(within(subscriptionPanel).getByText(overviewEnUs.seatsPurchased)).toBeTruthy();
    expect(within(subscriptionPanel).getByText(overviewEnUs.publisherSeatsSold)).toBeTruthy();
    expect(within(subscriptionPanel).getByText(overviewEnUs.publisherTitle)).toBeTruthy();
  });

  it('shows a loading state before the injected service resolves', async () => {
    let resolveOverview: (value: EnterpriseAdminOverview) => void = () => undefined;
    const loadOverview = vi.fn(() => new Promise<EnterpriseAdminOverview>((resolve) => {
      resolveOverview = resolve;
    }));
    const service: EnterpriseAdminOverviewService = { loadOverview };
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect(screen.getByText(overviewEnUs.loading)).toBeTruthy();
    resolveOverview(overviewModel());
    expect(await screen.findByText('Acme Enterprise')).toBeTruthy();
    expect(screen.queryByText(overviewEnUs.loading)).toBeNull();
  });

  it('marks omitted metrics as unavailable and surfaces limitation copy instead of fake zeros', async () => {
    const base = overviewModel();
    const partial: EnterpriseAdminOverview = {
      ...base,
      members: null,
      seats: null,
      orders: null,
      aiUsage: null,
      requests: null,
      skills: null,
      plugins: null,
      connectors: null,
      models: null,
      finance: null,
      entitlements: null,
      publisherSales: null,
      agents: { ...base.agents, complete: false },
      auditActivity: { value: 0, source: 'iam.auditEvents.list', complete: true },
      recentAuditEvents: [],
      limitations: [
        { code: 'membersUnavailable', source: 'iam.organizationMemberships.roster.list' },
        { code: 'seatsContextMissing', source: 'iam.enterpriseSeats.list' },
        { code: 'ordersContextMissing', source: 'iam.enterpriseOrders.list' },
        { code: 'usageUnavailable', source: 'ai.agents.usage.summary.retrieve' },
        { code: 'financeUnavailable', source: 'order.orders.admin.list' },
      ],
    };
    const { service } = createService(async () => partial);
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect((await screen.findAllByText(overviewEnUs.metricUnavailable)).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(overviewEnUs.limitationMembersUnavailable)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.limitationSeatsContextMissing)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.limitationOrdersContextMissing)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.limitationUsageUnavailable)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.limitationFinanceUnavailable)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.auditEmpty)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.partialDataHint)).toBeTruthy();
  });

  it('maps typed failures to localized error copy and reloads on retry', async () => {
    const loadOverview = vi.fn<(signal?: AbortSignal) => Promise<EnterpriseAdminOverview>>();
    loadOverview.mockRejectedValueOnce(new EnterpriseAdminOverviewServiceError('PERMISSION_DENIED', 'denied', null));
    loadOverview.mockResolvedValueOnce(overviewModel());
    const service: EnterpriseAdminOverviewService = { loadOverview };
    render(<AdminOverviewPage service={service} locale="en-US" />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(overviewEnUs.loadFailed);
    expect(alert.textContent).toContain(overviewEnUs.permissionDenied);
    fireEvent.click(within(alert).getByRole('button', { name: overviewEnUs.retry }));

    expect(await screen.findByText('Acme Enterprise')).toBeTruthy();
    expect(loadOverview).toHaveBeenCalledTimes(2);
  });

  it('routes quick links through onNavigate for the owning pages', async () => {
    const { service } = createService(async () => overviewModel());
    const onNavigate = vi.fn();
    render(<AdminOverviewPage service={service} locale="en-US" onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole('button', { name: overviewEnUs.linkAccounts }));
    fireEvent.click(screen.getByRole('button', { name: overviewEnUs.linkAdminLogs }));

    expect(onNavigate).toHaveBeenNthCalledWith(1, 'accounts');
    expect(onNavigate).toHaveBeenNthCalledWith(2, 'admin-logs');
  });

  it('switches localized copy without reloading the overview service', async () => {
    const { service, loadOverview } = createService(async () => overviewModel());
    const view = render(<AdminOverviewPage service={service} locale="zh-CN" />);

    expect(await screen.findByText(overviewZhCn.membersMetric)).toBeTruthy();
    view.rerender(<AdminOverviewPage service={service} locale="en-US" />);

    expect(await screen.findByText(overviewEnUs.membersMetric)).toBeTruthy();
    expect(screen.queryByText(overviewZhCn.membersMetric)).toBeNull();
    expect(loadOverview).toHaveBeenCalledTimes(1);
  });
});
