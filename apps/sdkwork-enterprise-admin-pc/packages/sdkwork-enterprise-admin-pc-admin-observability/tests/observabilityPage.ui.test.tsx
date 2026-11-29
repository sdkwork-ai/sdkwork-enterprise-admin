// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminObservabilityServiceError,
  type EnterpriseAdminObservabilityService,
  type EnterpriseAdminRequestLog,
  type EnterpriseAdminRequestLogDetail,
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

function createFakeService() {
  const listRequests = vi.fn<EnterpriseAdminObservabilityService['listRequests']>(async (query) => ({
    items: rows,
    total: 12,
    page: query.page,
    pageSize: query.pageSize,
  }));
  const retrieveRequest = vi.fn<EnterpriseAdminObservabilityService['retrieveRequest']>(async () => detail);
  const service: EnterpriseAdminObservabilityService = { listRequests, retrieveRequest };
  return { service, listRequests, retrieveRequest };
}

afterEach(cleanup);

describe('enterprise admin observability page', () => {
  it('loads the first server page with ten rows per page', async () => {
    const { service, listRequests } = createFakeService();
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    expect(screen.getByText('/v1/roles')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      pageSize: 10,
      signal: expect.anything(),
    }));
    expect(screen.getByText(/12 records/u)).toBeTruthy();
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

  it('narrows the rendered rows by the current-page status class filter', async () => {
    const { service } = createFakeService();
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    await screen.findByText('/v1/users');
    fireEvent.change(screen.getByRole('combobox', { name: 'Status class' }), { target: { value: '5xx' } });

    expect(screen.queryByText('/v1/users')).toBeNull();
    expect(screen.getByText('/v1/roles')).toBeTruthy();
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
    const retrieveRequest = vi.fn<EnterpriseAdminObservabilityService['retrieveRequest']>();
    const service: EnterpriseAdminObservabilityService = { listRequests, retrieveRequest };
    render(<AdminObservabilityPage service={service} locale="en-US" />);

    expect(await screen.findByText('The request log service is temporarily unavailable. Retry shortly.')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('/v1/users')).toBeTruthy();
    expect(listRequests).toHaveBeenCalledTimes(2);
  });
});
