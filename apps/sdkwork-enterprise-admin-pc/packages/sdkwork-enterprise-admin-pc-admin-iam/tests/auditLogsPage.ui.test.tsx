// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsoleListResult, ConsoleRecord } from '@sdkwork/enterprise-admin-pc-core';
import { AuditLogsPage } from '../src/pages/AuditLogsPage.tsx';
import { auditLogsMessagesFor } from '../src/i18n.ts';
import {
  EnterpriseAdminIamServiceError,
  type EnterpriseAdminIamService,
  type IamAuditEventDetail,
} from '../src/services/enterpriseAdminIamService.ts';

const en = auditLogsMessagesFor('en-US');

const actorUserId = 'iamu-admin';
const actorName = '林知远';

const userUpdateRecord: ConsoleRecord = {
  id: 'iamae-1',
  title: 'iam.user.update',
  subtitle: 'iam_user',
  status: 'unknown',
  category: 'iam_user',
  owner: actorName,
  meta: ['iamu-1', 'production', actorUserId],
  updatedAt: '2026-11-28T09:00:00Z',
};

const roleUpdateRecord: ConsoleRecord = {
  id: 'iamae-2',
  title: 'iam.role.update',
  subtitle: 'iam_role',
  status: 'unknown',
  category: 'iam_role',
  owner: '周宁',
  meta: ['iamr-1', 'staging', 'iamu-owner'],
  updatedAt: '2026-11-27T09:00:00Z',
};

const auditRows: readonly ConsoleRecord[] = [userUpdateRecord, roleUpdateRecord];

const auditEventDetail: IamAuditEventDetail = {
  id: 'iamae-1',
  action: 'iam.user.update',
  resourceType: 'iam_user',
  resourceId: 'iamu-1',
  actorUserId,
  actorName,
  environment: 'production',
  createdAt: '2026-11-28T09:00:00Z',
  payload: { before: { status: 'locked' }, after: { status: 'active' } },
};

function pageResult(items: readonly ConsoleRecord[], page = 1, pageSize = 8, total = items.length): ConsoleListResult {
  return { items, total, page, pageSize };
}

function createService() {
  return {
    listAuditEvents: vi.fn(async (query: { page: number; pageSize: number; keyword?: string }): Promise<ConsoleListResult> => (
      pageResult(auditRows, query.page, query.pageSize, 28)
    )),
    retrieveAuditEvent: vi.fn(async (auditEventId: string): Promise<IamAuditEventDetail> => ({ ...auditEventDetail, id: auditEventId })),
  };
}

function renderPage(service: ReturnType<typeof createService>) {
  return render(<AuditLogsPage service={service as unknown as EnterpriseAdminIamService} locale="en-US" />);
}

function buttonNamed(name: string): HTMLElement {
  const [button] = screen.getAllByRole('button', { name });
  if (button === undefined) throw new Error(`missing button: ${name}`);
  return button;
}

afterEach(cleanup);

describe('audit logs workspace', () => {
  it('renders the server page, then forwards search and pagination to the IAM service', async () => {
    const service = createService();
    renderPage(service);
    expect(await screen.findByText(userUpdateRecord.title)).toBeTruthy();
    expect(screen.getByText(roleUpdateRecord.title)).toBeTruthy();
    expect(screen.getByText(actorName)).toBeTruthy();
    expect(screen.getByText(actorUserId)).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: en.actorId })).toBeTruthy();
    expect(service.listAuditEvents).toHaveBeenCalledWith({ page: 1, pageSize: 20 });

    fireEvent.change(screen.getByRole('textbox', { name: en.searchPlaceholder }), { target: { value: 'iam.role.update' } });
    await waitFor(() => expect(service.listAuditEvents).toHaveBeenCalledWith({ page: 1, pageSize: 20, keyword: 'iam.role.update' }));

    fireEvent.click(buttonNamed(en.nextPage));
    await waitFor(() => expect(service.listAuditEvents).toHaveBeenCalledWith({ page: 2, pageSize: 20, keyword: 'iam.role.update' }));
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });

  it('shows the honest empty state and the loading state without inventing rows', async () => {
    const service = createService();
    service.listAuditEvents.mockResolvedValueOnce(pageResult([]));
    renderPage(service);
    expect(await screen.findByText(en.noLogs)).toBeTruthy();
    expect(screen.getByText(en.noLogsHint)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();

    const pending = createService();
    pending.listAuditEvents.mockReturnValueOnce(new Promise<ConsoleListResult>(() => {}));
    renderPage(pending);
    expect(screen.getByText(en.loading)).toBeTruthy();
    expect(pending.listAuditEvents).toHaveBeenCalledTimes(1);
  });

  it('keeps list failures visible and retries against the service', async () => {
    const service = createService();
    service.listAuditEvents.mockRejectedValueOnce(new Error('network down'));
    renderPage(service);
    expect(await screen.findByText(en.loadFailed)).toBeTruthy();
    fireEvent.click(buttonNamed(en.retry));
    expect(await screen.findByText(userUpdateRecord.title)).toBeTruthy();
    expect(service.listAuditEvents).toHaveBeenCalledTimes(2);
  });

  it('opens the drawer through auditEvents.retrieve and renders the raw payload as text', async () => {
    const service = createService();
    renderPage(service);
    expect(await screen.findByText(userUpdateRecord.title)).toBeTruthy();
    fireEvent.click(buttonNamed(en.viewDetails));
    await waitFor(() => expect(service.retrieveAuditEvent).toHaveBeenCalledWith(userUpdateRecord.id));

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText(en.detailsTitle)).toBeTruthy();
    expect(within(drawer).getByText(auditEventDetail.action)).toBeTruthy();
    expect(within(drawer).getByText(actorName)).toBeTruthy();
    expect(within(drawer).getByText(en.actorId)).toBeTruthy();
    expect(within(drawer).getByText(actorUserId)).toBeTruthy();
    const payloadBlock = within(drawer).getByLabelText(en.payloadTitle);
    expect(payloadBlock.tagName).toBe('PRE');
    expect(payloadBlock.textContent).toContain('"status": "locked"');
    expect(payloadBlock.textContent).toContain('"status": "active"');
  });

  it('restores focus and closes the drawer on Escape', async () => {
    const service = createService();
    renderPage(service);
    expect(await screen.findByText(userUpdateRecord.title)).toBeTruthy();
    const detailsButton = buttonNamed(en.viewDetails);
    detailsButton.focus();
    fireEvent.click(detailsButton);
    await screen.findByRole('dialog');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(detailsButton);
  });

  it('surfaces a typed retrieve failure and succeeds on retry', async () => {
    const service = createService();
    service.retrieveAuditEvent
      .mockRejectedValueOnce(new EnterpriseAdminIamServiceError('NOT_FOUND', 'raw backend detail', null))
      .mockResolvedValueOnce(auditEventDetail);
    renderPage(service);
    expect(await screen.findByText(userUpdateRecord.title)).toBeTruthy();
    fireEvent.click(buttonNamed(en.viewDetails));

    expect(await screen.findByText(en.detailLoadFailed)).toBeTruthy();
    expect(screen.getByText(en.notFound)).toBeTruthy();
    expect(screen.queryByLabelText(en.payloadTitle)).toBeNull();

    const drawer = screen.getByRole('dialog');
    fireEvent.click(within(drawer).getByRole('button', { name: en.retry }));
    expect(await screen.findByLabelText(en.payloadTitle)).toBeTruthy();
    expect(service.retrieveAuditEvent).toHaveBeenCalledTimes(2);
  });
});
