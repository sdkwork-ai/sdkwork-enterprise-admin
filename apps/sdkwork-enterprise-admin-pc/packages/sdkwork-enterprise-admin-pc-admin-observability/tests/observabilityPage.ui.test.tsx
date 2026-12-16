// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminObservabilityServiceError,
  type EnterpriseAdminObservabilityService,
  type EnterpriseAdminRequestLog,
  type EnterpriseAdminRequestLogDetail,
  type EnterpriseAdminRequestStatusSummary,
} from '../src/services/enterpriseAdminObservabilityService.ts';
import { AdminObservabilityPage } from '../src/pages/AdminObservabilityPage.tsx';

const firstRow: EnterpriseAdminRequestLog = {
  id: 'log-1',
  traceId: 'trace-1',
  requestId: 'req-1',
  tenantId: 'tenant-1',
  userId: 'user-1',
  userName: 'Ada Lovelace',
  apiSurface: 'backend-api',
  path: '/v1/users',
  method: 'GET',
  operationId: 'users.list',
  service: 'svc-iam',
  environment: 'prod',
  authMode: 'dual-token',
  statusCode: 200,
  durationMs: 42,
  errorCode: null,
  failedStage: null,
  queryParams: 'page=1',
  requestHeaders: null,
  clientIpMasked: '203.0.113.x',
  createdAt: '2026-11-29T10:00:00.000Z',
  expiresAt: '2026-12-06T10:00:00.000Z',
};

const secondRow: EnterpriseAdminRequestLog = {
  id: 'log-2',
  traceId: 'trace-2',
  requestId: 'req-2',
  tenantId: 'tenant-1',
  userId: 'user-2',
  userName: null,
  apiSurface: 'backend-api',
  path: '/v1/roles',
  method: 'POST',
  operationId: null,
  service: null,
  environment: null,
  authMode: null,
  statusCode: 500,
  durationMs: 1200,
  errorCode: 50002,
  failedStage: 'handler',
  queryParams: null,
  requestHeaders: null,
  clientIpMasked: null,
  createdAt: '2026-11-29T10:01:00.000Z',
  expiresAt: null,
};

const rows: readonly EnterpriseAdminRequestLog[] = [firstRow, secondRow];

const detail: EnterpriseAdminRequestLogDetail = {
  ...firstRow,
  requestBody: '{"page":1}',
  responseBody: '{"data":[]}',
};

const serverSummary: EnterpriseAdminRequestStatusSummary = {
  total: 12,
  unclassified: 0,
  counts: { '2xx': 8, '3xx': 1, '4xx': 2, '5xx': 1 },
  duration: { count: 9, avgDurationMs: 250, maxDurationMs: 1200, p95DurationMs: 980 },
};

function createFakeService() {
  const listRequests = vi.fn<EnterpriseAdminObservabilityService['listRequests']>(async (query) => ({
    items: rows,
    total: 12,
    page: query.page,
    pageSize: query.pageSize,
  }));
  const summarizeRequests = vi.fn<EnterpriseAdminObservabilityService['summarizeRequests']>(
    async () => serverSummary,
  );
  const retrieveRequest = vi.fn<EnterpriseAdminObservabilityService['retrieveRequest']>(async () => detail);
  const service: EnterpriseAdminObservabilityService = {
    listRequests,
    summarizeRequests,
    retrieveRequest,
  };
  return { service, listRequests, summarizeRequests, retrieveRequest };
}

function metricCard(label: string): HTMLElement {
  const card = screen.getByText(label).closest('article');
  if (card === null) throw new Error(`metric card ${label} not found`);
  return card;
}

afterEach(cleanup);

describe('enterprise admin observability page', () => {
  it('loads the first server page and the server status aggregate', async () => {
    const { service, listRequests, summarizeRequests } = createFakeService();
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    expect(screen.getByText('/v1/roles')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      pageSize: 20,
      signal: expect.anything(),
    }));
    expect(summarizeRequests).toHaveBeenCalledWith(expect.objectContaining({
      signal: expect.anything(),
    }));
    expect(screen.getByText(/12 records/u)).toBeTruthy();

    // Server aggregate counts are rendered with their source labelled.
    expect(within(metricCard('4xx + 5xx requests')).getByText('3')).toBeTruthy();
    expect(within(metricCard('5xx requests')).getByText('1')).toBeTruthy();
    expect(
      screen.getAllByText('Server-side count for the active filters across all status classes'),
    ).toHaveLength(2);

    // The duration card renders the server-side aggregate, including p95 and max.
    const durationCard = metricCard('Average duration');
    expect(within(durationCard).getByText('250 ms')).toBeTruthy();
    expect(within(durationCard).getByText(
      'Server-side over 9 timed requests; p95 980 ms; max 1,200 ms',
    )).toBeTruthy();
  });

  it('requests the server again when the method filter changes', async () => {
    const { service, listRequests } = createFakeService();
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    await screen.findByText('/v1/users');
    fireEvent.change(screen.getByRole('combobox', { name: 'HTTP method' }), { target: { value: 'POST' } });

    await waitFor(() => {
      expect(listRequests).toHaveBeenLastCalledWith(expect.objectContaining({
        method: 'POST',
        page: 1,
        pageSize: 20,
      }));
    });
  });

  it('sorts by duration on the server when the duration header is clicked', async () => {
    const listRequests = vi.fn<EnterpriseAdminObservabilityService['listRequests']>(async (query) => {
      const items = query.sort?.[0]?.direction === 'desc' ? [secondRow, firstRow] : rows;
      return { items, total: items.length, page: query.page, pageSize: query.pageSize };
    });
    const service: EnterpriseAdminObservabilityService = {
      listRequests,
      summarizeRequests: vi.fn(async () => serverSummary),
      retrieveRequest: vi.fn(),
    };
    const { container } = render(<AdminObservabilityPage service={service} locale="en-US" />);

    await screen.findByText('/v1/users');
    const durationHeader = screen.getByRole('columnheader', { name: /Duration/u });
    const durationButton = screen.getByRole('button', { name: /Duration/u });
    // Default order is newest first: duration is inactive, time reads descending.
    expect(durationHeader.getAttribute('aria-sort')).toBe('none');
    expect(screen.getByRole('columnheader', { name: /Time/u }).getAttribute('aria-sort')).toBe('descending');
    expect(durationButton.getAttribute('aria-label')).toContain('Click to sort descending');

    // First click: slowest first, applied by the server.
    fireEvent.click(durationButton);
    await waitFor(() => {
      expect(listRequests).toHaveBeenLastCalledWith(expect.objectContaining({
        sort: [{ field: 'durationMs', direction: 'desc' }],
        page: 1,
      }));
    });
    expect(durationHeader.getAttribute('aria-sort')).toBe('descending');
    expect(container.querySelectorAll('tbody tr')[0]?.textContent).toContain('/v1/roles');

    // Second click: fastest first.
    fireEvent.click(durationButton);
    await waitFor(() => {
      expect(listRequests).toHaveBeenLastCalledWith(expect.objectContaining({
        sort: [{ field: 'durationMs', direction: 'asc' }],
      }));
    });
    expect(durationHeader.getAttribute('aria-sort')).toBe('ascending');
    expect(container.querySelectorAll('tbody tr')[0]?.textContent).toContain('/v1/users');

    // Third click: back to the default order (no sort parameter sent).
    fireEvent.click(durationButton);
    await waitFor(() => {
      const query = listRequests.mock.lastCall?.[0];
      expect(query?.sort).toBeUndefined();
      expect(query?.page).toBe(1);
    });
    expect(durationHeader.getAttribute('aria-sort')).toBe('none');
  });

  it('filters the status class on the server and keeps rendering the server aggregate', async () => {
    const listRequests = vi.fn<EnterpriseAdminObservabilityService['listRequests']>(
      async (query) => ({
        items: query.statusClass === '5xx' ? [secondRow] : rows,
        total: query.statusClass === '5xx' ? 1 : rows.length,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );
    const summarizeRequests = vi.fn<EnterpriseAdminObservabilityService['summarizeRequests']>(
      async () => serverSummary,
    );
    const service: EnterpriseAdminObservabilityService = {
      listRequests,
      summarizeRequests,
      retrieveRequest: vi.fn(),
    };
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    await screen.findByText('/v1/users');
    fireEvent.change(screen.getByRole('combobox', { name: 'Status class' }), { target: { value: '5xx' } });

    await waitFor(() => {
      expect(listRequests).toHaveBeenLastCalledWith(expect.objectContaining({
        statusClass: '5xx',
        page: 1,
      }));
    });
    // The aggregate intentionally keeps describing the whole filter set, not only the selected class.
    expect(summarizeRequests).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ statusClass: '5xx' }),
    );
    expect(await screen.findByText('/v1/roles')).toBeTruthy();
    expect(screen.queryByText('/v1/users')).toBeNull();
    expect(screen.getByText('Status class is filtered on the server.')).toBeTruthy();

    expect(within(metricCard('4xx + 5xx requests')).getByText('3')).toBeTruthy();
    expect(within(metricCard('5xx requests')).getByText('1')).toBeTruthy();
  });

  it('falls back to clearly labelled current-page counts when the aggregate fails', async () => {
    const { service, summarizeRequests } = createFakeService();
    summarizeRequests.mockRejectedValue(
      new EnterpriseAdminObservabilityServiceError('SERVER_FAILED', 'unavailable'),
    );
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    expect(await screen.findByText(
      'Status-class totals are unavailable right now; the failure counts below come from the current page.',
    )).toBeTruthy();
    expect(within(metricCard('4xx + 5xx requests')).getByText('1')).toBeTruthy();
    expect(within(metricCard('5xx requests')).getByText('1')).toBeTruthy();
    expect(
      within(metricCard('4xx + 5xx requests')).getByText(
        'Current page only; the server aggregate did not load.',
      ),
    ).toBeTruthy();

    // Duration never falls back to a page-scoped estimate: it states the aggregate did not load.
    const durationCard = metricCard('Average duration');
    expect(within(durationCard).getByText('—')).toBeTruthy();
    expect(within(durationCard).getByText(
      'Not available: the server duration aggregate did not load.',
    )).toBeTruthy();
    // 42 ms and 1200 ms on this page average to 621 ms; a page-scoped value must never appear.
    expect(within(durationCard).queryByText('621 ms')).toBeNull();
  });

  it('renders the server-side average duration rather than a page-scoped estimate', async () => {
    const { service, summarizeRequests } = createFakeService();
    summarizeRequests.mockResolvedValue({
      ...serverSummary,
      duration: { count: 4, avgDurationMs: 7, maxDurationMs: 42, p95DurationMs: 40 },
    });
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    const durationCard = metricCard('Average duration');
    expect(within(durationCard).getByText('7 ms')).toBeTruthy();
    expect(within(durationCard).getByText(
      'Server-side over 4 timed requests; p95 40 ms; max 42 ms',
    )).toBeTruthy();
    // The two rendered rows would average to 621 ms; that page-scoped number must not appear.
    expect(within(durationCard).queryByText('621 ms')).toBeNull();
  });

  it('states that duration is not available when the response omits the aggregate', async () => {
    const { service, summarizeRequests } = createFakeService();
    summarizeRequests.mockResolvedValue({ ...serverSummary, duration: null });
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    const durationCard = metricCard('Average duration');
    expect(within(durationCard).getByText('—')).toBeTruthy();
    expect(within(durationCard).getByText(
      'Not available: this response carries no server duration aggregate.',
    )).toBeTruthy();
    expect(within(durationCard).queryByText('0 ms')).toBeNull();
  });

  it('states that no duration was recorded instead of showing a zero average', async () => {
    const { service, summarizeRequests } = createFakeService();
    summarizeRequests.mockResolvedValue({
      ...serverSummary,
      duration: { count: 0, avgDurationMs: null, maxDurationMs: null, p95DurationMs: null },
    });
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    const durationCard = metricCard('Average duration');
    expect(within(durationCard).getByText('—')).toBeTruthy();
    expect(within(durationCard).getByText(
      'Not available: no request in the active filters recorded a duration.',
    )).toBeTruthy();
    expect(within(durationCard).queryByText('0 ms')).toBeNull();
  });

  it('opens the accessible detail drawer from a request row and closes it with Escape', async () => {
    const { service, retrieveRequest } = createFakeService();
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByText('/v1/users'));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(retrieveRequest).toHaveBeenCalledWith({ id: 'log-1' }, expect.anything());
    expect(screen.getByText('trace-1')).toBeTruthy();
    expect(await screen.findByText('{"page":1}')).toBeTruthy();
    expect(screen.getByText('{"data":[]}')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('shows the localized error and retries the list', async () => {
    const listRequests = vi.fn<EnterpriseAdminObservabilityService['listRequests']>()
      .mockRejectedValueOnce(new EnterpriseAdminObservabilityServiceError('SERVER_FAILED', 'unavailable'))
      .mockResolvedValueOnce({ items: rows, total: rows.length, page: 1, pageSize: 20 });
    const summarizeRequests = vi.fn<EnterpriseAdminObservabilityService['summarizeRequests']>(
      async () => serverSummary,
    );
    const retrieveRequest = vi.fn<EnterpriseAdminObservabilityService['retrieveRequest']>();
    const service: EnterpriseAdminObservabilityService = {
      listRequests,
      summarizeRequests,
      retrieveRequest,
    };
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('The request log service is temporarily unavailable. Retry shortly.')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledTimes(2);
  });
});
