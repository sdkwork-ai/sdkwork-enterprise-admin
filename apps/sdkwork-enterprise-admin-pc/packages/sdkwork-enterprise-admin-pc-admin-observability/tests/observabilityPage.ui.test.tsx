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
      pageSize: 10,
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
        pageSize: 10,
      }));
    });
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
        'Current page only; the log API does not aggregate duration.',
      ),
    ).toBeTruthy();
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
      .mockResolvedValueOnce({ items: rows, total: rows.length, page: 1, pageSize: 10 });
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
