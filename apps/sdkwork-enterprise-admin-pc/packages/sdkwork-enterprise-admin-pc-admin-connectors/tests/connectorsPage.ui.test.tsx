// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminConnectorsPage } from '../src/pages/AdminConnectorsPage.tsx';
import { connectorsMessagesFor } from '../src/i18n.ts';
import {
  EnterpriseAdminConnectorsServiceError,
  type ConnectorsPageResult,
  type EnterpriseAdminConnectorsService,
  type McpConnector,
  type McpInvocation,
  type McpServer,
  type McpServerCategory,
} from '../src/services/enterpriseAdminConnectorsService.ts';

const messages = connectorsMessagesFor('en-US');

const server: McpServer = {
  id: '11',
  uuid: 'srv-uuid-11',
  serverKey: 'mcp.alpha',
  name: 'Alpha server',
  description: 'Primary MCP server',
  categoryId: '3',
  categoryCode: 'productivity',
  transport: 'streamable-http',
  visibility: 'organization',
  dataScope: 'organization',
  healthStatus: 'healthy',
  lifecycleStatus: 'active',
  tags: ['core'],
  allowedRoleCodes: ['org_admin'],
  iconRef: null,
};

const secondServer: McpServer = {
  ...server,
  id: '12',
  uuid: 'srv-uuid-12',
  serverKey: 'mcp.beta',
  name: 'Beta server',
  transport: 'stdio',
  visibility: 'private',
  healthStatus: 'degraded',
  lifecycleStatus: 'draft',
};

const connector: McpConnector = {
  id: '21',
  uuid: 'con-uuid-21',
  serverId: '11',
  connectorKey: 'north',
  transport: 'http',
  publishStatus: 'published',
  lifecycleStatus: 'active',
  endpointUrl: 'https://mcp.example.com/north',
};

const invocation: McpInvocation = {
  id: '31',
  uuid: 'inv-uuid-31',
  serverId: '11',
  invocationKind: 'tool',
  targetKey: 'north.search',
  requestId: 'req-1',
  traceId: 'trace-1',
  status: 'succeeded',
  invokedAt: '2026-11-28T09:00:00Z',
};

const category: McpServerCategory = {
  id: '3',
  uuid: 'cat-uuid-3',
  categoryCode: 'productivity',
  name: 'Productivity',
  description: null,
  parentId: null,
  sortOrder: 1,
  iconRef: null,
  tags: [],
  lifecycleStatus: 'active',
};

function pageOf<T>(items: readonly T[], page = 1, pageSize = 8): ConnectorsPageResult<T> {
  return { items, total: items.length, page, pageSize };
}

function createFakeService(overrides: Partial<EnterpriseAdminConnectorsService> = {}): EnterpriseAdminConnectorsService {
  return {
    listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => pageOf([server, secondServer])),
    listCategories: vi.fn<EnterpriseAdminConnectorsService['listCategories']>(async () => [category]),
    createServer: vi.fn<EnterpriseAdminConnectorsService['createServer']>(async (command) => ({
      ...server,
      id: '99',
      uuid: 'srv-uuid-99',
      serverKey: command.serverKey,
      name: command.name,
      transport: command.transport,
    })),
    updateServer: vi.fn<EnterpriseAdminConnectorsService['updateServer']>(async (_serverKey, command) => ({
      ...server,
      name: command.name ?? server.name,
      transport: command.transport ?? server.transport,
      visibility: command.visibility ?? server.visibility,
      lifecycleStatus: command.lifecycleStatus ?? server.lifecycleStatus,
    })),
    deleteServer: vi.fn<EnterpriseAdminConnectorsService['deleteServer']>(async () => undefined),
    listConnectors: vi.fn<EnterpriseAdminConnectorsService['listConnectors']>(async () => pageOf([connector])),
    upsertConnector: vi.fn<EnterpriseAdminConnectorsService['upsertConnector']>(async (_serverId, command) => ({
      ...connector,
      connectorKey: command.connectorKey,
      transport: command.transport,
      endpointUrl: command.endpointUrl ?? null,
    })),
    deleteConnector: vi.fn<EnterpriseAdminConnectorsService['deleteConnector']>(async () => undefined),
    listInvocations: vi.fn<EnterpriseAdminConnectorsService['listInvocations']>(async () => pageOf([invocation])),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe('AdminConnectorsPage', () => {
  it('loads the live server list through the injected service port', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Alpha server')).toBeTruthy();
    expect(screen.getByText('mcp.alpha')).toBeTruthy();
    expect(screen.getByText('Beta server')).toBeTruthy();
    expect(service.listServers).toHaveBeenCalledWith({ page: 1, pageSize: 8 });
    expect(service.listCategories).toHaveBeenCalledTimes(1);
  });

  it('renders the honest empty state when the backend has no servers', async () => {
    const service = createFakeService({
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => pageOf([])),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    expect(await screen.findByText(messages.emptyServers)).toBeTruthy();
    expect(screen.getByText(messages.emptyServersHint)).toBeTruthy();
  });

  it('switches tabs and loads connectors for the selected server', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.connectorsTab }));
    await waitFor(() => expect(service.listConnectors).toHaveBeenCalledWith('11', { page: 1, pageSize: 8 }));
    expect(await screen.findByText('north')).toBeTruthy();
    expect(screen.getByText('https://mcp.example.com/north')).toBeTruthy();
  });

  it('creates a server from the drawer with the generated create command shape', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: /New server/u }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Server key/u), { target: { value: 'mcp.gamma' } });
    fireEvent.change(within(dialog).getByLabelText(/^Name$/u), { target: { value: 'Gamma server' } });
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.createServer).toHaveBeenCalledTimes(1));
    expect(service.createServer).toHaveBeenCalledWith(expect.objectContaining({
      serverKey: 'mcp.gamma',
      name: 'Gamma server',
      transport: 'streamable-http',
      visibility: 'organization',
    }));
    expect(await screen.findByText(messages.createdServer)).toBeTruthy();
  });

  it('requires the contract confirmation value before deleting a server', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.deleteServerTitle} Alpha server` }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: messages.confirmDelete });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(messages.confirmDelete), { target: { value: 'mcp.alpha' } });
    expect((within(dialog).getByRole('button', { name: messages.confirmDelete }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: messages.confirmDelete }));
    await waitFor(() => expect(service.deleteServer).toHaveBeenCalledWith('mcp.alpha'));
    expect(await screen.findByText(messages.deletedServer)).toBeTruthy();
  });

  it('creates a connector against the selected server', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.connectorsTab }));
    await screen.findByText('north');
    fireEvent.click(screen.getByRole('button', { name: /New connector/u }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Connector key/u), { target: { value: 'east' } });
    fireEvent.change(within(dialog).getByLabelText(/Endpoint URL/u), { target: { value: 'https://mcp.example.com/east' } });
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.upsertConnector).toHaveBeenCalledTimes(1));
    expect(service.upsertConnector).toHaveBeenCalledWith('11', expect.objectContaining({
      connectorKey: 'east',
      transport: 'streamable-http',
      endpointUrl: 'https://mcp.example.com/east',
    }));
  });

  it('opens the detail drawer with live connectors and invocations', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(messages.detailTitle)).toBeTruthy();
    await waitFor(() => expect(service.listInvocations).toHaveBeenCalledWith('11', { page: 1, pageSize: 5 }));
    expect(await within(dialog).findByText('north.search')).toBeTruthy();
    expect(within(dialog).getByText(messages.toolCapabilityNote)).toBeTruthy();
  });

  it('surfaces a typed error and retries the failed request', async () => {
    let attempt = 0;
    const service = createFakeService({
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new EnterpriseAdminConnectorsServiceError('PERMISSION_DENIED', 'raw backend detail', null);
        }
        return pageOf([server]);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(messages.permissionDenied)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: messages.retry }));
    expect(await screen.findByText('Alpha server')).toBeTruthy();
    expect(service.listServers).toHaveBeenCalledTimes(2);
  });
});
