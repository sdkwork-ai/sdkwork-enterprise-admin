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
  type EnterpriseAdminOverviewTrendGranularity,
  type EnterpriseAdminOverviewTrends,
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
      used: 12,
      available: 18,
      total: 30,
      source: 'membership.teamSeatOverview.retrieve',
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
    connectors: { total: 4, active: 4, complete: true, source: 'mcp.servers.list' },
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
    modelRanking: {
      entries: [
        { key: 'model-1', label: 'GPT-5', turns: 800, totalTokens: 700000, inputTokens: 500000, outputTokens: 200000 },
        { key: 'model-2', label: 'Claude Sonnet', turns: 300, totalTokens: 250000, inputTokens: 180000, outputTokens: 70000 },
        { key: 'model-3', label: 'DeepSeek', turns: 100, totalTokens: 50000, inputTokens: 40000, outputTokens: 10000 },
      ],
      truncated: false,
      source: 'ai.agents.usage.records.list',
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

function trendsModel(granularity: EnterpriseAdminOverviewTrendGranularity): EnterpriseAdminOverviewTrends {
  void granularity;
  return {
    granularity,
    windowStart: '2026-12-10T00:00:00.000Z',
    windowEnd: '2026-12-12T10:30:00.000Z',
    buckets: [
      { start: '2026-12-10T00:00:00.000Z', end: '2026-12-11T00:00:00.000Z' },
      { start: '2026-12-11T00:00:00.000Z', end: '2026-12-12T00:00:00.000Z' },
      { start: '2026-12-12T00:00:00.000Z', end: '2026-12-12T10:30:00.000Z' },
    ],
    usage: [
      { bucketStart: '2026-12-10T00:00:00.000Z', tokens: 1000, calls: 10 },
      { bucketStart: '2026-12-11T00:00:00.000Z', tokens: 2500, calls: 25 },
      { bucketStart: '2026-12-12T00:00:00.000Z', tokens: 500, calls: 5 },
    ],
    usageComplete: true,
    orders: [
      { bucketStart: '2026-12-10T00:00:00.000Z', orderCount: 2, amountsMinor: { USD: '10000', EUR: '500' } },
      { bucketStart: '2026-12-11T00:00:00.000Z', orderCount: 5, amountsMinor: { USD: '25050' } },
      { bucketStart: '2026-12-12T00:00:00.000Z', orderCount: 1, amountsMinor: { USD: '999' } },
    ],
    ordersComplete: true,
    orderCurrencies: ['USD', 'EUR'],
    limitations: [],
  };
}

function createService(
  load: () => Promise<EnterpriseAdminOverview>,
  loadTrendsImpl?: (granularity: EnterpriseAdminOverviewTrendGranularity) => Promise<EnterpriseAdminOverviewTrends>,
) {
  const loadOverview = vi.fn(load);
  const loadTrends = vi.fn(loadTrendsImpl ?? (async (granularity: EnterpriseAdminOverviewTrendGranularity) => trendsModel(granularity)));
  const service: EnterpriseAdminOverviewService = { loadOverview, loadTrends };
  return { service, loadOverview, loadTrends };
}

afterEach(cleanup);

describe('AdminOverviewPage', () => {
  it('renders live metrics with their real SDK sources, agent breakdown and audit rows', async () => {
    const { service } = createService(async () => overviewModel());
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect(await screen.findByText('1,234')).toBeTruthy();
    expect(screen.getByText('12 / 30')).toBeTruthy();
    // Core operating KPIs: compact tokens, formatted cost, requests, turns.
    expect(screen.getByText('1M')).toBeTruthy();
    expect(screen.getAllByText('123.45').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('5,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1,200').length).toBeGreaterThanOrEqual(1);
    // No per-card source badges: provenance stays in the limitations area only.
    expect(document.querySelector('.ea-source-badge')).toBeNull();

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
    expect(within(financePanel).getByText('$200.00')).toBeTruthy();
    expect(within(financePanel).getByText('$150.00')).toBeTruthy();
    expect(within(financePanel).getByText(overviewEnUs.financeRevenueNote)).toBeTruthy();

    // Model ranking: entries in token order with turns and share of ranked tokens.
    const rankingPanel = screen.getByText(overviewEnUs.modelsRankingTitle).closest('section');
    if (rankingPanel === null) throw new Error('missing model ranking panel');
    const rankingRows = within(rankingPanel).getAllByRole('listitem');
    expect(rankingRows).toHaveLength(3);
    expect(rankingRows[0]?.textContent).toContain('GPT-5');
    expect(rankingRows[1]?.textContent).toContain('Claude Sonnet');
    expect(rankingRows[2]?.textContent).toContain('DeepSeek');
    expect(within(rankingPanel).getByText('700K')).toBeTruthy();
    expect(within(rankingPanel).getByText('800 turns')).toBeTruthy();
    expect(within(rankingPanel).getByText('Share 70%')).toBeTruthy();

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
    const service: EnterpriseAdminOverviewService = {
      loadOverview,
      loadTrends: async (granularity) => trendsModel(granularity),
    };
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect(screen.getByText(overviewEnUs.loading)).toBeTruthy();
    resolveOverview(overviewModel());
    expect(await screen.findByText('1,234')).toBeTruthy();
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
      modelRanking: null,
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
        { code: 'modelRankingUnavailable', source: 'ai.agents.usage.records.list' },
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
    expect(screen.getByText(overviewEnUs.limitationModelRankingUnavailable)).toBeTruthy();
    const rankingPanel = screen.getByText(overviewEnUs.modelsRankingTitle).closest('section');
    if (rankingPanel === null) throw new Error('missing model ranking panel');
    expect(within(rankingPanel).getByText(overviewEnUs.metricUnavailable)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.auditEmpty)).toBeTruthy();
    expect(screen.getByText(overviewEnUs.partialDataHint)).toBeTruthy();
  });

  it('maps typed failures to localized error copy and reloads on retry', async () => {
    const loadOverview = vi.fn<(signal?: AbortSignal) => Promise<EnterpriseAdminOverview>>();
    loadOverview.mockRejectedValueOnce(new EnterpriseAdminOverviewServiceError('PERMISSION_DENIED', 'denied', null));
    loadOverview.mockResolvedValueOnce(overviewModel());
    const service: EnterpriseAdminOverviewService = {
      loadOverview,
      loadTrends: async (granularity) => trendsModel(granularity),
    };
    render(<AdminOverviewPage service={service} locale="en-US" />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(overviewEnUs.loadFailed);
    expect(alert.textContent).toContain(overviewEnUs.permissionDenied);
    fireEvent.click(within(alert).getByRole('button', { name: overviewEnUs.retry }));

    expect(await screen.findByText('1,234')).toBeTruthy();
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

  it('localizes duration units, currency amounts, source badges and model ranking in zh-CN', async () => {
    const { service } = createService(async () => overviewModel());
    render(<AdminOverviewPage service={service} locale="zh-CN" />);

    await screen.findByText('1,234');

    // Durations use the localized millisecond unit.
    expect(screen.getByText('450 毫秒')).toBeTruthy();
    expect(screen.queryByText('450 ms')).toBeNull();

    // Money keeps its exact minor-unit digits under the zh-CN currency format.
    const financePanel = screen.getByText(overviewZhCn.financePanelTitle).closest('section');
    if (financePanel === null) throw new Error('missing finance panel');
    expect(within(financePanel).getByText('US$200.00')).toBeTruthy();
    expect(within(financePanel).queryByText('USD 200.00')).toBeNull();

    // Source badges are localized names, never raw operation keys such as
    // "sdkwork-agents · agents.usage.summary.retrieve".
    expect(document.querySelector('.ea-source-badge')).toBeNull();
    expect(screen.queryByText(/\.retrieve|\.listPlugins|\.listServers|\.records\.list/)).toBeNull();
    expect(document.body.textContent).not.toContain('sdkwork-agents ·');

    // Model ranking renders localized labels, turns and share.
    const rankingPanel = screen.getByText(overviewZhCn.modelsRankingTitle).closest('section');
    if (rankingPanel === null) throw new Error('missing model ranking panel');
    expect(within(rankingPanel).getByText('GPT-5')).toBeTruthy();
    expect(within(rankingPanel).getByText('800 轮对话')).toBeTruthy();
    expect(within(rankingPanel).getByText('占比 70%')).toBeTruthy();
  });

  it('shows an honest empty state when no model usage is recorded', async () => {
    const { service } = createService(async () => ({
      ...overviewModel(),
      modelRanking: { entries: [], truncated: false, source: 'ai.agents.usage.records.list' as const },
    }));
    render(<AdminOverviewPage service={service} locale="en-US" />);

    expect(await screen.findByText(overviewEnUs.modelsRankingEmpty)).toBeTruthy();
  });

  it('switches trend metric tabs, chart kind, granularity, and currency with exact stats', async () => {
    const { service, loadTrends } = createService(async () => overviewModel());
    render(<AdminOverviewPage service={service} locale="en-US" />);

    const trendsPanel = (await screen.findByText(overviewEnUs.trendsTitle)).closest('section');
    if (trendsPanel === null) throw new Error('missing trends panel');

    // Default: token usage line chart for the day window with total/average/peak stats.
    expect(await within(trendsPanel).findByRole('img', { name: overviewEnUs.trendMetricTokens })).toBeTruthy();
    expect(trendsPanel.querySelector('[data-chart-kind="line"]')).toBeTruthy();
    // Read stats from their labelled stat blocks: the peak value also appears
    // in the chart's visually hidden data table, so a panel-wide text query
    // for it would match twice.
    const trendStatValue = (label: string): string | undefined =>
      [...trendsPanel.querySelectorAll('.ea-trend-stat')]
        .find((element) => element.querySelector('span')?.textContent === label)
        ?.querySelector('strong')?.textContent ?? undefined;
    expect(trendStatValue(overviewEnUs.trendsTotal)).toBe('4,000');
    expect(trendStatValue(overviewEnUs.trendsAverage)).toBe('1,333');
    expect(trendStatValue(overviewEnUs.trendsPeak)).toBe('2,500');
    expect(within(trendsPanel).getByRole('tab', { name: overviewEnUs.trendMetricTokens }).getAttribute('aria-selected')).toBe('true');

    // Token calls tab re-points the same series at the turns dimension.
    fireEvent.click(within(trendsPanel).getByRole('tab', { name: overviewEnUs.trendMetricCalls }));
    expect(await within(trendsPanel).findByRole('img', { name: overviewEnUs.trendMetricCalls })).toBeTruthy();
    expect(within(trendsPanel).getByText('40')).toBeTruthy();

    // Bar toggle switches the rendering of the active series.
    fireEvent.click(within(trendsPanel).getByRole('button', { name: overviewEnUs.trendChartBar }));
    expect(trendsPanel.querySelector('[data-chart-kind="bar"]')).toBeTruthy();

    // Granularity switch reloads trends for the requested bucket size.
    fireEvent.click(within(trendsPanel).getByRole('button', { name: overviewEnUs.trendGranularityHour }));
    expect(await within(trendsPanel).findByRole('img', { name: overviewEnUs.trendMetricCalls })).toBeTruthy();
    expect(loadTrends).toHaveBeenCalledWith('hour', expect.any(AbortSignal));

    // Order count tab: totals come from the bucketed order scan.
    fireEvent.click(within(trendsPanel).getByRole('tab', { name: overviewEnUs.trendMetricOrders }));
    expect(await within(trendsPanel).findByRole('img', { name: overviewEnUs.trendMetricOrders })).toBeTruthy();
    expect(within(trendsPanel).getByText('8')).toBeTruthy();

    // Order amount tab: currency selector appears and money stats stay exact in minor units.
    fireEvent.click(within(trendsPanel).getByRole('tab', { name: overviewEnUs.financeOrderAmount }));
    expect(await within(trendsPanel).findByRole('img', { name: `${overviewEnUs.financeOrderAmount} (USD)` })).toBeTruthy();
    expect(within(trendsPanel).getByLabelText(overviewEnUs.trendCurrencyLabel)).toBeTruthy();
    expect(trendStatValue(overviewEnUs.trendsTotal)).toBe('$360.49');
    expect(trendStatValue(overviewEnUs.trendsPeak)).toBe('$250.50');
  });

  it('keeps a trends failure inside its panel and reloads on retry', async () => {
    let attempts = 0;
    const { service } = createService(
      async () => overviewModel(),
      async (granularity) => {
        attempts += 1;
        if (attempts === 1) {
          throw new EnterpriseAdminOverviewServiceError('NETWORK_FAILED', 'down', null);
        }
        return trendsModel(granularity);
      },
    );
    render(<AdminOverviewPage service={service} locale="en-US" />);

    const trendsPanel = (await screen.findByText(overviewEnUs.trendsTitle)).closest('section');
    if (trendsPanel === null) throw new Error('missing trends panel');

    // The rest of the overview still renders; only the trends panel shows the failure.
    expect(await screen.findByText('1,234')).toBeTruthy();
    const alert = await within(trendsPanel).findByRole('alert');
    expect(alert.textContent).toContain(overviewEnUs.loadFailed);
    expect(alert.textContent).toContain(overviewEnUs.networkFailed);

    fireEvent.click(within(alert).getByRole('button', { name: overviewEnUs.retry }));
    expect(await within(trendsPanel).findByRole('img', { name: overviewEnUs.trendMetricTokens })).toBeTruthy();
    expect(attempts).toBeGreaterThanOrEqual(2);
  });
});
