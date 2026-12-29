// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UsageLocale } from '../src/i18n/manifest.ts';
import type {
  EnterpriseAdminUsageService,
  UsageAnalyticsSnapshot,
  UsageDimension,
  UsageDimensionResult,
  UsageQuery,
  UsageRecord,
  UsageRecordResult,
  UsageSummary,
} from '../src/services/enterpriseAdminUsageService.ts';
import { AdminUsagePage } from '../src/pages/AdminUsagePage.tsx';
import { AdminOrganizationUsagePage } from '../src/pages/AdminOrganizationUsagePage.tsx';
import { AdminApplicationUsagePage } from '../src/pages/AdminApplicationUsagePage.tsx';
import { AdminUsageDetailsPage } from '../src/pages/AdminUsageDetailsPage.tsx';
import { AdminAnalyticsPage } from '../src/pages/AdminAnalyticsPage.tsx';
import { AdminAnalyticsDetailsPage } from '../src/pages/AdminAnalyticsDetailsPage.tsx';

const LOCALE: UsageLocale = 'en-US';

const summary: UsageSummary = {
  turns: 12,
  sessionCount: 4,
  tokens: { input: 1200, output: 800, cached: null, total: 2000 },
  cost: null,
};

function dimensionResult(dimension: UsageDimension): UsageDimensionResult {
  const firstLabel = dimension === 'department' ? 'Product' : dimension === 'application' ? 'Chat' : 'Alice';
  const secondLabel = dimension === 'user' ? 'Bob' : 'Sales';
  return {
    dimension,
    items: [
      {
        dimension,
        key: 'row-1',
        label: firstLabel,
        turns: 7,
        tokens: { input: 700, output: 500, cached: null, total: 1200 },
        share: 0.6,
      },
      {
        dimension,
        key: 'row-2',
        label: secondLabel,
        turns: 5,
        tokens: { input: 300, output: 200, cached: null, total: 800 },
        share: 0.4,
      },
    ],
    totalTurns: 12,
    totalTokens: 2000,
    aggregation: 'client',
    truncated: false,
  };
}

function emptyDimensionResult(dimension: UsageDimension): UsageDimensionResult {
  return {
    dimension,
    items: [],
    totalTurns: 0,
    totalTokens: 0,
    aggregation: 'server',
    truncated: false,
  };
}

function usageRecord(id: string, userDisplayName: string): UsageRecord {
  return {
    id,
    occurredAt: '2026-11-20T10:00:00.000Z',
    status: 'completed',
    turns: 1,
    tokens: { input: 10, output: 5, cached: null, total: 15 },
    userId: `user-${id}`,
    userDisplayName,
    departmentId: 'dept-1',
    departmentName: 'Product',
    agentId: 'agent-1',
    agentName: 'Support agent',
    applicationId: 'app-1',
    applicationName: 'Chat',
    modelId: 'model-1',
  };
}

const firstRecordPage: UsageRecordResult = {
  items: [usageRecord('1', 'Alice'), usageRecord('2', 'Carol')],
  total: 3,
  page: 1,
  pageSize: 20,
  nextCursor: 'cursor-2',
};

const secondRecordPage: UsageRecordResult = {
  items: [usageRecord('3', 'Bob')],
  total: 3,
  page: 2,
  pageSize: 20,
  nextCursor: null,
};

const analytics: UsageAnalyticsSnapshot = {
  summary,
  daily: [
    { date: '2026-11-20', turns: 2, tokens: { input: 40, output: 20, cached: null, total: 60 } },
    { date: '2026-11-21', turns: 1, tokens: { input: 10, output: 5, cached: null, total: 15 } },
  ],
  topAgents: [
    { key: 'agent-1', label: 'Support', turns: 2, tokens: { input: 40, output: 20, cached: null, total: 60 } },
  ],
  topModels: [
    { key: 'model-1', label: 'model-1', turns: 3, tokens: { input: 50, output: 25, cached: null, total: 75 } },
  ],
  recordCount: 3,
  truncated: false,
};

function createService(overrides: Partial<EnterpriseAdminUsageService> = {}): EnterpriseAdminUsageService {
  return {
    retrieveSummary: overrides.retrieveSummary ?? (async () => summary),
    listRecords: overrides.listRecords ?? (async () => firstRecordPage),
    exportUsageRecords: overrides.exportUsageRecords ?? (async () => ({ csv: 'turn_id\nturn-1\n', rowCount: 1, truncated: false })),
    listUsageByDimension: overrides.listUsageByDimension ?? (async (dimension) => dimensionResult(dimension)),
    buildAnalytics: overrides.buildAnalytics ?? (async () => analytics),
  };
}

afterEach(cleanup);

describe('member usage page', () => {
  it('renders summary metric cards and grouped member rows', async () => {
    render(<AdminUsagePage service={createService()} locale={LOCALE} />);

    const metrics = await screen.findByLabelText('Usage summary');
    expect(within(metrics).getByText('Turns')).toBeTruthy();
    expect(within(metrics).getByText('2,000')).toBeTruthy();

    const table = await screen.findByRole('table', { name: 'Member usage' });
    expect(within(table).getByText('Alice')).toBeTruthy();
    expect(within(table).getByText('Bob')).toBeTruthy();
    expect(within(table).getByText('60%')).toBeTruthy();
  });

  it('applies agent, model, and date filters through the injected service', async () => {
    const listUsageByDimension = vi.fn(async (dimension: UsageDimension, _query: UsageQuery): Promise<UsageDimensionResult> => dimensionResult(dimension));
    const retrieveSummary = vi.fn(async (): Promise<UsageSummary> => summary);
    render(
      <AdminUsagePage
        service={createService({ listUsageByDimension, retrieveSummary })}
        locale={LOCALE}
      />,
    );
    await screen.findByText('Alice');

    fireEvent.change(screen.getByLabelText('Agent'), { target: { value: 'agent-1' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'model-1' } });
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => expect(listUsageByDimension).toHaveBeenCalledTimes(2));
    expect(retrieveSummary).toHaveBeenCalledTimes(2);
    expect(listUsageByDimension.mock.calls[1]?.[1]).toMatchObject({
      agentId: 'agent-1',
      modelId: 'model-1',
      from: '2026-11-01T00:00:00.000Z',
    });
  });
});

describe('organization and application usage pages', () => {
  it('renders per-department rows and the honest empty state', async () => {
    const first = render(<AdminOrganizationUsagePage service={createService()} locale={LOCALE} />);
    const table = await screen.findByRole('table', { name: 'Organization usage' });
    expect(within(table).getByText('Product')).toBeTruthy();
    first.unmount();

    const service = createService({
      retrieveSummary: async () => ({ ...summary, turns: 0, tokens: { input: 0, output: 0, cached: null, total: 0 } }),
      listUsageByDimension: async (dimension) => emptyDimensionResult(dimension),
    });
    render(<AdminOrganizationUsagePage service={service} locale={LOCALE} />);
    expect(await screen.findByText('No usage data')).toBeTruthy();
  });

  it('renders per-application rows', async () => {
    render(<AdminApplicationUsagePage service={createService()} locale={LOCALE} />);
    const table = await screen.findByRole('table', { name: 'Application usage' });
    expect(within(table).getByText('Chat')).toBeTruthy();
    expect(within(table).getByText('40%')).toBeTruthy();
  });

  it('renders department rows composed with the IAM directory plus the unattributed bucket', async () => {
    const service = createService({
      listUsageByDimension: async (dimension: UsageDimension): Promise<UsageDimensionResult> => ({
        dimension,
        items: [
          {
            dimension,
            key: 'dept-1',
            label: 'Product',
            turns: 7,
            tokens: { input: 700, output: 500, cached: null, total: 1200 },
            share: 0.8,
          },
          {
            dimension,
            key: 'unattributed',
            label: null,
            turns: 3,
            tokens: { input: 200, output: 100, cached: null, total: 300 },
            share: 0.2,
          },
        ],
        totalTurns: 10,
        totalTokens: 1500,
        aggregation: 'client-directory',
        truncated: false,
        directory: 'composed',
        recordCount: 10,
      }),
    });
    render(<AdminOrganizationUsagePage service={service} locale={LOCALE} />);

    const table = await screen.findByRole('table', { name: 'Organization usage' });
    expect(within(table).getByText('Product')).toBeTruthy();
    expect(within(table).getByText('Unattributed')).toBeTruthy();
    expect(screen.queryByText(/sdkwork-agents usage records and the sdkwork-iam organization roster/u)).toBeNull();
    expect(
      screen.getByText(/Composed in the console from 10 sdkwork-agents usage records mapped through the sdkwork-iam organization roster\./u),
    ).toBeTruthy();
  });

  it('states the honest fallback when the IAM directory is unavailable', async () => {
    const service = createService({
      listUsageByDimension: async (dimension: UsageDimension): Promise<UsageDimensionResult> => ({
        ...dimensionResult(dimension),
        aggregation: 'client',
        directory: 'unavailable',
      }),
    });
    render(<AdminOrganizationUsagePage service={service} locale={LOCALE} />);

    expect(await screen.findByText(/IAM organization directory was not available/u)).toBeTruthy();
  });
});

describe('usage details page', () => {
  it('renders turn-level records and loads the next cursor page', async () => {
    const listRecords = vi.fn(async (query: UsageQuery): Promise<UsageRecordResult> => (
      query.cursor === 'cursor-2' ? secondRecordPage : firstRecordPage
    ));
    render(<AdminUsageDetailsPage service={createService({ listRecords })} locale={LOCALE} />);

    const table = await screen.findByRole('table', { name: 'Usage details' });
    expect(within(table).getByText('Alice')).toBeTruthy();
    expect(within(table).getByText('Carol')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    await waitFor(() => expect(listRecords).toHaveBeenCalledTimes(2));
    expect(listRecords.mock.calls[1]?.[0]).toMatchObject({ cursor: 'cursor-2', pageSize: 20 });
    expect(await screen.findByText('Bob')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull());
    expect(screen.getByText('No more records')).toBeTruthy();
  });

  it('renders an error state and retries through the service', async () => {
    const listRecords = vi.fn(async (): Promise<UsageRecordResult> => {
      throw new Error('usage unavailable');
    });
    render(<AdminUsageDetailsPage service={createService({ listRecords })} locale={LOCALE} />);

    expect(await screen.findByText('Usage data could not be loaded.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(listRecords).toHaveBeenCalledTimes(2));
  });
});

describe('usage analytics pages', () => {
  it('renders the daily series, top agents, and top models derived from records', async () => {
    render(<AdminAnalyticsPage service={createService()} locale={LOCALE} />);

    const dailyTable = await screen.findByRole('table', { name: 'Daily usage series' });
    expect(within(dailyTable).getByText('2026-11-20')).toBeTruthy();
    expect(within(dailyTable).getByText('2026-11-21')).toBeTruthy();

    const topAgents = await screen.findByRole('table', { name: 'Top agents' });
    expect(within(topAgents).getByText('Support')).toBeTruthy();
    expect(await screen.findByRole('table', { name: 'Top models' })).toBeTruthy();
    expect(screen.getByLabelText('Usage summary').textContent).toContain('2,000');
  });

  it('switches the analytics detail dimension and reloads grouped totals without re-reading the summary', async () => {
    const listUsageByDimension = vi.fn(async (dimension: UsageDimension, _query: UsageQuery): Promise<UsageDimensionResult> => dimensionResult(dimension));
    const retrieveSummary = vi.fn(async () => summary);
    render(
      <AdminAnalyticsDetailsPage
        service={createService({ listUsageByDimension, retrieveSummary })}
        locale={LOCALE}
      />,
    );
    await screen.findByText('Alice');

    fireEvent.click(screen.getByRole('button', { name: 'Department' }));

    await waitFor(() => expect(listUsageByDimension).toHaveBeenCalledTimes(2));
    expect(listUsageByDimension.mock.calls[1]?.[0]).toBe('department');
    expect(retrieveSummary).toHaveBeenCalledTimes(1);
    const table = await screen.findByRole('table', { name: 'Analytics details' });
    expect(within(table).getByText('Product')).toBeTruthy();
  });
});

describe('usage details export', () => {
  it('downloads the audited CSV export for the applied filters', async () => {
    const exportUsageRecords = vi.fn(async () => ({ csv: 'turn_id\nturn-1\n', rowCount: 1, truncated: false }));
    const createObjectURL = vi.fn(() => 'blob:usage-export');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<AdminUsageDetailsPage service={createService({ exportUsageRecords })} locale={LOCALE} />);
    await screen.findByText('Alice');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/Export ready: 1 records/)).toBeTruthy();
    expect(exportUsageRecords).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalled();
    anchorClick.mockRestore();
  });

  it('surfaces explicit truncation when the server cap cuts the export', async () => {
    const exportUsageRecords = vi.fn(async () => ({ csv: 'turn_id\n', rowCount: 10000, truncated: true }));
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:usage-export'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<AdminUsageDetailsPage service={createService({ exportUsageRecords })} locale={LOCALE} />);
    await screen.findByText('Alice');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/Export truncated at the server row cap/)).toBeTruthy();
  });
});

describe('usage error states', () => {
  it('renders a localized failure instead of fabricated summary data', async () => {
    const service = createService({
      retrieveSummary: async () => { throw new Error('backend offline'); },
      listUsageByDimension: async () => { throw new Error('backend offline'); },
    });
    render(<AdminUsagePage service={service} locale={LOCALE} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Usage data could not be loaded.');
    expect(screen.queryByText('Alice')).toBeNull();
  });
});
