// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrdersPage } from '../src/pages/OrdersPage.tsx';
import { SubscriptionPage } from '../src/pages/SubscriptionPage.tsx';
import { OpenPlatformPage } from '../src/pages/OpenPlatformPage.tsx';
import { openPlatformMessagesFor, ordersMessagesFor, subscriptionMessagesFor } from '../src/i18n.ts';
import type {
  EnterpriseAdminIamCommerceService,
  IamApiKey,
  IamApiKeySecret,
  IamEnterpriseOrderEvent,
  IamInstallation,
  IamOauthClient,
} from '../src/services/enterpriseAdminIamCommerceService.ts';
import type { IamEnterpriseOrder, IamPageResult } from '../src/services/enterpriseAdminIamService.ts';

const orderEn = ordersMessagesFor('en-US');
const subscriptionEn = subscriptionMessagesFor('en-US');
const openEn = openPlatformMessagesFor('en-US');
const DAY_MS = 24 * 60 * 60 * 1000;

const activeOrder: IamEnterpriseOrder = {
  id: 'order-active',
  orderNo: 'EO-2026-002',
  tenantId: 'publisher-1',
  applicationId: 'app-1',
  enterpriseTenantId: 'tenant-1',
  enterpriseOrganizationId: 'org-1',
  enterpriseName: 'Acme',
  authorizationMode: 'seat',
  seatName: 'Professional',
  managementScope: 'organization',
  seatCount: 10,
  activeSeatCount: 3,
  durationMonths: 12,
  orderStatus: 'active',
  expiresAt: '2027-11-28T00:00:00Z',
  cancellationReason: null,
};

const pendingOrder: IamEnterpriseOrder = {
  ...activeOrder,
  id: 'order-pending',
  orderNo: 'EO-2026-001',
  orderStatus: 'pending_authorization',
  activeSeatCount: 0,
  expiresAt: null,
};

const terminatedOrder: IamEnterpriseOrder = {
  ...activeOrder,
  id: 'order-terminated',
  orderNo: 'EO-2025-009',
  orderStatus: 'terminated',
  expiresAt: null,
};

const expiringOrder: IamEnterpriseOrder = {
  ...activeOrder,
  expiresAt: new Date(Date.now() + 20 * DAY_MS).toISOString(),
};

const orderEvents: readonly IamEnterpriseOrderEvent[] = [
  {
    id: 'event-1', orderId: activeOrder.id, eventType: 'seat_assigned', actorKind: 'enterprise_admin',
    actorId: 'user-admin', payload: { seatId: 'seat-1' }, createdAt: '2026-11-28T09:00:00Z',
  },
  {
    id: 'event-2', orderId: activeOrder.id, eventType: 'created', actorKind: 'publisher',
    actorId: null, payload: {}, createdAt: '2026-11-01T09:00:00Z',
  },
];

const oauthClient: IamOauthClient = {
  id: 'client-1',
  integrationId: 'integration-1',
  providerCode: 'wecom',
  clientCode: 'console_wecom',
  displayName: 'Console WeCom client',
  providerClientId: 'ww-app-1',
  providerAppId: null,
  providerTenantId: 'ww-tenant-1',
  providerAccountId: null,
  secretConfigStatus: 'configured',
  status: 'active',
  enabled: true,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-02T00:00:00Z',
};

const apiKey: IamApiKey = {
  id: 'key-1',
  name: 'CI key',
  status: 'active',
  keyPrefix: 'sdkwork-ak-1234567',
  organizationId: 'org-1',
  tenantId: 'tenant-1',
  userId: 'user-1',
  expiresAt: null,
  revokedAt: null,
};

const apiKeySecret: IamApiKeySecret = {
  apiKeyId: 'key-2',
  apiKey: 'sdkwork-ak-secret-value',
  keyPrefix: 'sdkwork-ak-7654321',
  name: 'CI key',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  appId: 'app-1',
  environment: 'prod',
  expiresAt: null,
  permissionScope: ['iam.users.read'],
  rotatedAt: null,
};

const installation: IamInstallation = {
  id: 'installation-1',
  appId: 'app-1',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  instanceKey: 'console',
  displayName: 'Console installation',
  environment: 'production',
  status: 'enabled',
  primaryDomain: 'console.example.com',
  applicationType: 'pc',
  accessPermissions: ['iam.users.read'],
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-02T00:00:00Z',
};

function pageResult<T>(items: readonly T[], page = 1, pageSize = 8): IamPageResult<T> {
  return { items, total: items.length, page, pageSize };
}

function createService() {
  return {
    listOrders: vi.fn(async () => pageResult([activeOrder])),
    listEnterpriseOrders: vi.fn(async () => pageResult([activeOrder])),
    retrieveOrder: vi.fn(async (orderId: string) => (orderId === pendingOrder.id ? pendingOrder : activeOrder)),
    updateOrder: vi.fn(async (_orderId: string, command: { seatName?: string; seatCount?: number }) => ({ ...activeOrder, ...command })),
    cancelOrder: vi.fn(async () => ({ ...pendingOrder, orderStatus: 'cancelled' as const })),
    terminateOrder: vi.fn(async () => ({ ...activeOrder, orderStatus: 'pending_termination' as const })),
    listOrderEvents: vi.fn(async () => pageResult([...orderEvents])),
    listGrants: vi.fn(async () => pageResult([activeOrder, terminatedOrder])),
    listOauthClients: vi.fn(async () => pageResult([oauthClient])),
    createOauthClient: vi.fn(async (command: Record<string, string>) => ({ ...oauthClient, ...command, id: 'client-created' })),
    updateOauthClient: vi.fn(async (_clientId: string, command: Record<string, unknown>) => ({ ...oauthClient, ...command })),
    deleteOauthClient: vi.fn(async () => undefined),
    listApiKeys: vi.fn(async () => pageResult([apiKey])),
    createApiKey: vi.fn(async () => apiKeySecret),
    revokeApiKey: vi.fn(async () => undefined),
    rotateApiKey: vi.fn(async () => apiKeySecret),
    listInstallations: vi.fn(async () => pageResult([installation])),
  };
}

afterEach(cleanup);

describe('enterprise order workspace', () => {
  it('lists publisher orders and renders the localized detail timeline from live IAM data', async () => {
    const service = createService();
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(activeOrder.orderNo)).toBeTruthy();
    expect(service.listEnterpriseOrders).toHaveBeenCalledWith({ page: 1, pageSize: 20, status: 'all' });
    fireEvent.click(screen.getByRole('button', { name: orderEn.viewDetails }));
    await waitFor(() => expect(service.retrieveOrder).toHaveBeenCalledWith(activeOrder.id, activeOrder.applicationId));
    expect(service.listOrderEvents).toHaveBeenCalledWith(activeOrder.id, activeOrder.applicationId, { page: 1, pageSize: 20 });
    expect(await screen.findByText(orderEn.eventSeatAssigned)).toBeTruthy();
    expect(screen.getByText(orderEn.eventCreated)).toBeTruthy();
    expect(screen.getByText(new RegExp(orderEn.actorEnterpriseAdmin))).toBeTruthy();
    expect(screen.getByText(/user-admin/u)).toBeTruthy();
  });

  it('resets the order event page to one without an extra read when another order opens', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockResolvedValue(pageResult([activeOrder, pendingOrder]));
    service.listOrderEvents.mockResolvedValue({ items: [...orderEvents], total: 30, page: 1, pageSize: 20 });
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(activeOrder.orderNo)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: orderEn.viewDetails })[0]!);
    const drawer = await screen.findByRole('dialog');
    await waitFor(() => expect(service.listOrderEvents).toHaveBeenLastCalledWith(
      activeOrder.id, activeOrder.applicationId, { page: 1, pageSize: 20 },
    ));
    fireEvent.click(within(drawer).getByRole('button', { name: orderEn.nextPage }));
    await waitFor(() => expect(service.listOrderEvents).toHaveBeenLastCalledWith(
      activeOrder.id, activeOrder.applicationId, { page: 2, pageSize: 20 },
    ));
    fireEvent.click(within(drawer).getAllByRole('button', { name: orderEn.close })[0]!);

    service.listOrderEvents.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: orderEn.viewDetails })[1]!);
    await waitFor(() => expect(service.listOrderEvents).toHaveBeenCalledWith(
      pendingOrder.id, pendingOrder.applicationId, { page: 1, pageSize: 20 },
    ));
    expect(service.listOrderEvents).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending order with an optional reason and reloads the server page', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockResolvedValue(pageResult([pendingOrder]));
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(pendingOrder.orderNo)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: orderEn.cancelOrder }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(orderEn.cancelTitle)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(orderEn.cancelReason), { target: { value: ' Duplicate purchase ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: orderEn.confirmCancel }));
    await waitFor(() => expect(service.cancelOrder).toHaveBeenCalledWith(
      pendingOrder.id,
      pendingOrder.applicationId,
      { reason: 'Duplicate purchase' },
    ));
    expect(await screen.findByText(orderEn.cancelSuccess)).toBeTruthy();
    await waitFor(() => expect(service.listEnterpriseOrders.mock.calls.length).toBeGreaterThan(1));
  });

  it('cancels a pending order without a reason when the input stays empty', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockResolvedValue(pageResult([pendingOrder]));
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(pendingOrder.orderNo)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: orderEn.cancelOrder }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: orderEn.confirmCancel }));
    await waitFor(() => expect(service.cancelOrder).toHaveBeenCalledWith(
      pendingOrder.id,
      pendingOrder.applicationId,
      {},
    ));
  });

  it('submits a termination reason through the injected service', async () => {
    const service = createService();
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(activeOrder.orderNo)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: orderEn.terminateOrder }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText(orderEn.terminateReason), { target: { value: 'Contract ended' } });
    fireEvent.click(within(dialog).getByRole('button', { name: orderEn.confirmTerminate }));
    await waitFor(() => expect(service.terminateOrder).toHaveBeenCalledWith(
      activeOrder.id,
      activeOrder.applicationId,
      'Contract ended',
    ));
    expect(await screen.findByText(orderEn.terminateSuccess)).toBeTruthy();
  });

  it('surfaces list failures and retries without hiding the error', async () => {
    const service = createService();
    service.listEnterpriseOrders.mockRejectedValueOnce(new Error('network down')).mockResolvedValue(pageResult([activeOrder]));
    render(<OrdersPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" permissionScopes={['*']} />);
    expect(await screen.findByText(orderEn.loadFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: orderEn.retry }));
    expect(await screen.findByText(activeOrder.orderNo)).toBeTruthy();
  });
});

describe('enterprise subscription workspace', () => {
  it('summarizes current orders, warns about expiration and lists grants read-only', async () => {
    const service = createService();
    service.listOrders.mockResolvedValue(pageResult([expiringOrder]));
    render(<SubscriptionPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    expect(await screen.findByText(subscriptionEn.summaryTitle)).toBeTruthy();
    const summaryCard = await screen.findByLabelText(expiringOrder.orderNo);
    expect(within(summaryCard).getByText('3 / 10')).toBeTruthy();
    expect(within(summaryCard).getByText(subscriptionEn.seatBased)).toBeTruthy();
    expect(await screen.findByText(new RegExp(`${expiringOrder.orderNo} expires in \\d+ days`))).toBeTruthy();
    expect(service.listGrants).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(await screen.findByText(terminatedOrder.orderNo)).toBeTruthy();
    expect(screen.getAllByText(subscriptionEn.terminated).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('note').some((node) => node.textContent?.includes(subscriptionEn.readOnlyHint) ?? false)).toBe(true);
  });

  it('keeps grant failures visible and retries the read-only table', async () => {
    const service = createService();
    service.listGrants.mockRejectedValueOnce(new Error('network down')).mockResolvedValue(pageResult([activeOrder, terminatedOrder]));
    render(<SubscriptionPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    expect(await screen.findByText(subscriptionEn.loadFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: subscriptionEn.retry }));
    expect(await screen.findByText(terminatedOrder.orderNo)).toBeTruthy();
  });
});

describe('open platform workspace', () => {
  it('creates an OAuth client with the SDK DTO fields', async () => {
    const service = createService();
    render(<OpenPlatformPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    expect(await screen.findByText(oauthClient.displayName)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `+ ${openEn.createClient}` }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.integrationId) }), { target: { value: 'integration-9' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.providerCode) }), { target: { value: 'dingtalk' } });
    expect(within(dialog).queryByRole('textbox', { name: new RegExp(openEn.clientCode) })).toBeNull();
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.displayName) }), { target: { value: 'Console DingTalk client' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.providerClientId) }), { target: { value: 'ding-app-1' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.providerTenantId) }), { target: { value: 'ding-tenant-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: openEn.create }));
    await waitFor(() => expect(service.createOauthClient).toHaveBeenCalledWith({
      integrationId: 'integration-9',
      providerCode: 'dingtalk',
      clientCode: expect.stringMatching(/^client-console-dingtalk-client-[a-z0-9]{16}$/u),
      displayName: 'Console DingTalk client',
      providerClientId: 'ding-app-1',
      providerTenantId: 'ding-tenant-1',
    }));
    expect(await screen.findByText(openEn.clientCreated)).toBeTruthy();
    await waitFor(() => expect(service.listOauthClients.mock.calls.length).toBeGreaterThan(1));
  });

  it('deletes an OAuth client after confirmation', async () => {
    const service = createService();
    render(<OpenPlatformPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    expect(await screen.findByText(oauthClient.displayName)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: openEn.deleteClient }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(openEn.deleteClientTitle)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: openEn.confirmDelete }));
    await waitFor(() => expect(service.deleteOauthClient).toHaveBeenCalledWith(oauthClient.id));
    expect(await screen.findByText(openEn.clientDeleted)).toBeTruthy();
  });

  it('creates an API key from name, app id and permission scope and shows the one-time secret', async () => {
    const service = createService();
    render(<OpenPlatformPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    await screen.findByText(oauthClient.displayName);
    fireEvent.click(screen.getByRole('tab', { name: openEn.tabsKeys }));
    expect(await screen.findByText(apiKey.name)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `+ ${openEn.createKey}` }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.keyName) }), { target: { value: 'CI key' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.keyAppId) }), { target: { value: 'app-1' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: new RegExp(openEn.permissionScope) }), { target: { value: 'iam.users.read, iam.roles.read' } });
    fireEvent.click(within(dialog).getByRole('button', { name: openEn.create }));
    await waitFor(() => expect(service.createApiKey).toHaveBeenCalledWith({
      name: 'CI key',
      appId: 'app-1',
      permissionScope: ['iam.users.read', 'iam.roles.read'],
    }));
    expect(await screen.findByText(new RegExp(apiKeySecret.apiKey))).toBeTruthy();
    expect(screen.getByText(openEn.apiKeyCreated)).toBeTruthy();
  });

  it('revokes an API key and rotates it only after confirmation', async () => {
    const service = createService();
    render(<OpenPlatformPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    await screen.findByText(oauthClient.displayName);
    fireEvent.click(screen.getByRole('tab', { name: openEn.tabsKeys }));
    expect(await screen.findByText(apiKey.name)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: openEn.revokeKey }));
    let dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: openEn.confirmRevoke }));
    await waitFor(() => expect(service.revokeApiKey).toHaveBeenCalledWith(apiKey.id));
    expect(await screen.findByText(openEn.keyRevoked)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: openEn.rotateKey }));
    dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: openEn.confirmRotate }));
    await waitFor(() => expect(service.rotateApiKey).toHaveBeenCalledWith(apiKey.id));
    expect(await screen.findByText(openEn.apiKeyRotated)).toBeTruthy();
  });

  it('renders live installations and retries client list failures', async () => {
    const service = createService();
    service.listOauthClients.mockRejectedValueOnce(new Error('network down')).mockResolvedValue(pageResult([oauthClient]));
    render(<OpenPlatformPage service={service as unknown as EnterpriseAdminIamCommerceService} locale="en-US" />);
    expect(await screen.findByText(openEn.loadFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: openEn.retry }));
    expect(await screen.findByText(oauthClient.displayName)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: openEn.tabsInstallations }));
    expect(await screen.findByText(installation.displayName)).toBeTruthy();
    expect(screen.getByRole('table', { name: openEn.installationsTableLabel })).toBeTruthy();
    expect(service.listInstallations).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });
});
