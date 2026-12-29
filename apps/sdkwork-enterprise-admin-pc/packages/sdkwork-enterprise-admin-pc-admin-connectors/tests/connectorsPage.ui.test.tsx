// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminConnectorsPage } from '../src/pages/AdminConnectorsPage.tsx';
import { connectorsMessagesFor } from '../src/i18n.ts';
import { resolveConnectorPreviewCategory } from '../src/connectorsView.ts';
import {
  EnterpriseAdminConnectorsServiceError,
  type ConnectorsPageResult,
  type EnterpriseAdminConnectorsService,
  type McpConnector,
  type McpInvocation,
  type McpPrompt,
  type McpResource,
  type McpServer,
  type McpServerCategory,
  type McpTool,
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

const tool: McpTool = {
  id: '41',
  uuid: 'tool-uuid-41',
  serverId: '11',
  connectorId: '21',
  toolKey: 'north.search',
  name: 'North search',
  description: 'Searches the north index',
  enabled: true,
  lifecycleStatus: 'active',
  riskLevel: 'low',
  requiresApproval: false,
};

const disabledTool: McpTool = {
  ...tool,
  id: '42',
  uuid: 'tool-uuid-42',
  toolKey: 'north.legacy',
  name: 'North legacy',
  description: 'Legacy north endpoint',
  enabled: false,
};

const resource: McpResource = {
  id: '51',
  uuid: 'res-uuid-51',
  serverId: '11',
  connectorId: '21',
  resourceKey: 'north.docs',
  uri: 'drive://spaces/alpha/nodes/north-docs',
  name: 'North docs',
  enabled: true,
  lifecycleStatus: 'active',
};

const disabledResource: McpResource = {
  ...resource,
  id: '52',
  uuid: 'res-uuid-52',
  resourceKey: 'north.legacy',
  name: 'Legacy docs',
  enabled: false,
};

const prompt: McpPrompt = {
  id: '61',
  uuid: 'prompt-uuid-61',
  serverId: '11',
  connectorId: '21',
  promptKey: 'north.summarize',
  name: 'North summarize',
  enabled: true,
  lifecycleStatus: 'active',
};

const disabledPrompt: McpPrompt = {
  ...prompt,
  id: '62',
  uuid: 'prompt-uuid-62',
  promptKey: 'north.legacy',
  name: 'Legacy summarize',
  enabled: false,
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
  attributes: {},
  lifecycleStatus: 'active',
};

function pageOf<T>(items: readonly T[], page = 1, pageSize = 20): ConnectorsPageResult<T> {
  return { items, total: items.length, page, pageSize };
}

function createFakeService(overrides: Partial<EnterpriseAdminConnectorsService> = {}): EnterpriseAdminConnectorsService {
  return {
    listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => pageOf([server, secondServer])),
    retrieveServerSummary: vi.fn<EnterpriseAdminConnectorsService['retrieveServerSummary']>(async () => ({
      total: 57,
      active: 31,
      disabled: 4,
    })),
    listCategories: vi.fn<EnterpriseAdminConnectorsService['listCategories']>(async () => [category]),
    listCategoryTemplates: vi.fn<EnterpriseAdminConnectorsService['listCategoryTemplates']>(async () => ({
      catalogVersion: '2026.12.1',
      updatedAt: '2026-12-25T00:00:00Z',
      industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
      templates: [{
        templateCode: 'mcp-general',
        industryCode: 'general',
        industryName: '通用企业',
        industryNameEn: 'General Enterprise',
        name: '通用企业 MCP 分类模板',
        nameEn: 'General Enterprise MCP Taxonomy',
        description: 'MCP taxonomy.',
        descriptionEn: 'MCP taxonomy.',
        version: '1.0.0',
        sortOrder: 10,
        quickStart: false,
        nodeCount: 1,
        maxDepth: 1,
        nodes: [{ code: 'mcp-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
      }],
    })),
    applyCategoryTemplate: vi.fn<EnterpriseAdminConnectorsService['applyCategoryTemplate']>(async (templateCode) => ({
      templateCode,
      templateVersion: '1.0.0',
      industryCode: 'general',
      createdCount: 1,
      reusedCount: 0,
      totalCount: 1,
    })),
    listDataTemplates: vi.fn<EnterpriseAdminConnectorsService['listDataTemplates']>(async () => ({
      catalogVersion: '2026.12.1',
      updatedAt: '2026-12-25T00:00:00Z',
      industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
      templates: [{
        templateCode: 'mcp-general',
        industryCode: 'general',
        industryName: '通用企业',
        industryNameEn: 'General Enterprise',
        name: '通用企业 MCP 数据模板',
        nameEn: 'General Enterprise MCP Data',
        description: 'MCP starter data.',
        descriptionEn: 'MCP starter data.',
        version: '1.0.0',
        sortOrder: 10,
        quickStart: false,
        requiredCategoryCodes: ['mcp-general-missing'],
        itemCount: 1,
        items: [{
          itemCode: 'mcp-general-office-starter',
          categoryCode: 'mcp-general-missing',
          name: '办公 MCP',
          nameEn: 'Office MCP',
          description: 'Office MCP server.',
          descriptionEn: 'Office MCP server.',
          tags: ['office'],
          sortOrder: 10,
        }],
      }],
    })),
    applyDataTemplate: vi.fn<EnterpriseAdminConnectorsService['applyDataTemplate']>(async (templateCode) => ({
      templateCode,
      templateVersion: '1.0.0',
      industryCode: 'general',
      createdCount: 1,
      reusedCount: 0,
      totalCount: 1,
    })),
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
    getCategory: vi.fn<EnterpriseAdminConnectorsService['getCategory']>(async () => category),
    createCategory: vi.fn<EnterpriseAdminConnectorsService['createCategory']>(async (command) => ({ ...category, id: '9', categoryCode: command.categoryCode, name: command.name })),
    updateCategory: vi.fn<EnterpriseAdminConnectorsService['updateCategory']>(async (_categoryCode, command) => ({ ...category, lifecycleStatus: command.lifecycleStatus ?? category.lifecycleStatus })),
    deleteCategory: vi.fn<EnterpriseAdminConnectorsService['deleteCategory']>(async () => undefined),
    moveCategory: vi.fn<EnterpriseAdminConnectorsService['moveCategory']>(async () => undefined),
    setCategoriesStatus: vi.fn<EnterpriseAdminConnectorsService['setCategoriesStatus']>(async () => ({ updatedCount: 3, sourceStatus: 'active', targetStatus: 'disabled' })),
    getConnector: vi.fn<EnterpriseAdminConnectorsService['getConnector']>(async () => connector),
    getTool: vi.fn<EnterpriseAdminConnectorsService['getTool']>(async () => tool),
    upsertTool: vi.fn<EnterpriseAdminConnectorsService['upsertTool']>(async () => tool),
    deleteTool: vi.fn<EnterpriseAdminConnectorsService['deleteTool']>(async () => undefined),
    getResource: vi.fn<EnterpriseAdminConnectorsService['getResource']>(async () => resource),
    upsertResource: vi.fn<EnterpriseAdminConnectorsService['upsertResource']>(async () => resource),
    deleteResource: vi.fn<EnterpriseAdminConnectorsService['deleteResource']>(async () => undefined),
    getPrompt: vi.fn<EnterpriseAdminConnectorsService['getPrompt']>(async () => prompt),
    upsertPrompt: vi.fn<EnterpriseAdminConnectorsService['upsertPrompt']>(async () => prompt),
    deletePrompt: vi.fn<EnterpriseAdminConnectorsService['deletePrompt']>(async () => undefined),
    listConnectors: vi.fn<EnterpriseAdminConnectorsService['listConnectors']>(async () => pageOf([connector])),
    listTools: vi.fn<EnterpriseAdminConnectorsService['listTools']>(async () => pageOf([tool])),
    listResources: vi.fn<EnterpriseAdminConnectorsService['listResources']>(async () => pageOf([resource])),
    listPrompts: vi.fn<EnterpriseAdminConnectorsService['listPrompts']>(async () => pageOf([prompt])),
    upsertConnector: vi.fn<EnterpriseAdminConnectorsService['upsertConnector']>(async (_serverId, command) => ({
      ...connector,
      connectorKey: command.connectorKey,
      transport: command.transport,
      endpointUrl: command.endpointUrl ?? null,
    })),
    deleteConnector: vi.fn<EnterpriseAdminConnectorsService['deleteConnector']>(async () => undefined),
    listInvocations: vi.fn<EnterpriseAdminConnectorsService['listInvocations']>(async () => pageOf([invocation])),
    setServersStatus: vi.fn<EnterpriseAdminConnectorsService['setServersStatus']>(async () => ({ updatedCount: 5, sourceStatus: 'disabled', targetStatus: 'active' })),
    listFeaturedShelves: vi.fn<EnterpriseAdminConnectorsService['listFeaturedShelves']>(async () => [{
      shelfCode: 'featured-main',
      scope: 'mcp',
      kind: 'collection',
      title: 'Featured main',
      description: '',
      artworkUrl: null,
      sortOrder: 1,
      visibility: 'organization',
      allowedRoleCodes: [],
      items: [{ itemKey: 'mcp.alpha', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
    }]),
    upsertFeaturedShelf: vi.fn<EnterpriseAdminConnectorsService['upsertFeaturedShelf']>(async () => ({
      shelfCode: 'featured-main',
      scope: 'mcp',
      kind: 'collection',
      title: 'Featured main',
      description: '',
      artworkUrl: null,
      sortOrder: 1,
      visibility: 'organization',
      allowedRoleCodes: [],
      items: [],
    })),
    deleteFeaturedShelf: vi.fn<EnterpriseAdminConnectorsService['deleteFeaturedShelf']>(async () => undefined),
    listPublicMarketServers: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketServers']>(async () => pageOf([
      { ...server, serverKey: 'mcp.public', name: 'Public server', sourceScope: 'tenant' as const },
    ])),
    importPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['importPublicMarketServer']>(async (serverKey) => ({
      ...server,
      id: '91',
      uuid: 'srv-uuid-91',
      serverKey,
      name: 'Imported public server',
    })),
    listPublicMarketServerPublications: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketServerPublications']>(async () => ['11']),
    publishPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['publishPublicMarketServer']>(async () => undefined),
    unpublishPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['unpublishPublicMarketServer']>(async () => undefined),
    listPublicMarketCategories: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketCategories']>(async () => pageOf([
      { ...category, categoryCode: 'public-cat', name: 'Public category', sourceScope: 'tenant' as const },
    ])),
    importPublicMarketCategory: vi.fn<EnterpriseAdminConnectorsService['importPublicMarketCategory']>(async (categoryCode) => ({
      ...category,
      id: '92',
      uuid: 'cat-uuid-92',
      categoryCode,
      name: 'Imported public category',
    })),
    listPublicMarketFeaturedShelves: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketFeaturedShelves']>(async () => pageOf([{
      shelfCode: 'public-featured',
      scope: 'mcp',
      kind: 'collection',
      title: 'Public featured',
      description: '',
      artworkUrl: null,
      sortOrder: 1,
      visibility: 'organization',
      allowedRoleCodes: [],
      items: [{ itemKey: 'mcp.public', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
      sourceScope: 'tenant' as const,
    }])),
    importPublicMarketFeaturedShelf: vi.fn<EnterpriseAdminConnectorsService['importPublicMarketFeaturedShelf']>(async (shelfCode) => ({
      shelfCode,
      scope: 'mcp',
      kind: 'collection',
      title: 'Imported public featured',
      description: '',
      artworkUrl: null,
      sortOrder: 1,
      visibility: 'organization',
      allowedRoleCodes: [],
      items: [],
    })),
    retrieveVisibilityPolicy: vi.fn<EnterpriseAdminConnectorsService['retrieveVisibilityPolicy']>(async () => ({
      roleRestrictionEnabled: false,
      version: '1',
      updatedAt: '2026-12-01T09:00:00.000Z',
      updatedBy: 'admin-1',
    })),
    updateVisibilityPolicy: vi.fn<EnterpriseAdminConnectorsService['updateVisibilityPolicy']>(async () => ({
      roleRestrictionEnabled: true,
      version: '2',
      updatedAt: '2026-12-02T09:00:00.000Z',
      updatedBy: 'admin-1',
    })),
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
    expect(service.listServers).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(service.listCategories).toHaveBeenCalledTimes(1);
  });

  it('renders tenant-wide server summary metrics instead of current-page rows', async () => {
    const service = createFakeService({
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => ({
        ...pageOf([server, secondServer]),
        total: 42,
      })),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Alpha server')).toBeTruthy();

    const metrics = screen.getByRole('region', { name: messages.title });
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    await waitFor(() => expect(cardText(messages.totalCategories)).toContain('1'));
    expect(cardText(messages.totalServers)).toContain('57');
    expect(cardText(messages.serversActive)).toContain('31');
    expect(cardText(messages.serversDisabled)).toContain('4');
    expect(within(metrics).getAllByText(messages.summaryHint).length).toBeGreaterThanOrEqual(3);
    expect(service.retrieveServerSummary).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));

    fireEvent.click(screen.getByRole('tab', { name: messages.connectorsTab }));
    expect(await screen.findByText('north')).toBeTruthy();
    expect(screen.queryByRole('region', { name: messages.title })).toBeNull();
  });

  it('shows an honest unavailable server summary instead of page-derived counts', async () => {
    const service = createFakeService({
      retrieveServerSummary: vi.fn<EnterpriseAdminConnectorsService['retrieveServerSummary']>(async () => {
        throw new Error('summary unavailable');
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Alpha server')).toBeTruthy();

    const metrics = screen.getByRole('region', { name: messages.title });
    await waitFor(() => expect(within(metrics).getAllByText(messages.summaryFailed).length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText(messages.serversActive)).toContain('—');
    expect(cardText(messages.serversDisabled)).toContain('—');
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
    await waitFor(() => expect(service.listConnectors).toHaveBeenCalledWith('11', { page: 1, pageSize: 20 }));
    expect(await screen.findByText('north')).toBeTruthy();
    expect(screen.getByText('https://mcp.example.com/north')).toBeTruthy();
  });

  it('creates a server from the drawer with the generated create command shape', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: /New server/u }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText(/Server key/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Name$/u), { target: { value: 'Gamma server' } });
    const firstTagField = within(dialog).getByLabelText('Tags 1');
    fireEvent.change(firstTagField, { target: { value: 'alpha' } });
    fireEvent.keyDown(firstTagField, { key: 'Enter' });
    const secondTagField = within(dialog).getByLabelText('Tags 2');
    fireEvent.change(secondTagField, { target: { value: 'beta' } });
    fireEvent.keyDown(secondTagField, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove tag beta' }));
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.createServer).toHaveBeenCalledTimes(1));
    expect(service.createServer).toHaveBeenCalledWith(expect.objectContaining({
      serverKey: expect.stringMatching(/^mcp\.gamma-server-[a-z0-9]{16}$/u),
      name: 'Gamma server',
      transport: 'streamable-http',
      visibility: 'organization',
      tags: ['alpha'],
    }));
    expect(await screen.findByText(messages.createdServer)).toBeTruthy();
  });

  it('requires the contract confirmation value before deleting a server', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(within(screen.getByText('Alpha server').closest('tr') as HTMLElement).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: messages.delete }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: messages.confirmDelete });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(messages.confirmDelete), { target: { value: 'mcp.alpha' } });
    expect((within(dialog).getByRole('button', { name: messages.confirmDelete }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: messages.confirmDelete }));
    await waitFor(() => expect(service.deleteServer).toHaveBeenCalledWith('mcp.alpha'));
    expect(await screen.findByText(messages.deletedServer)).toBeTruthy();
  });

  it('toggles lifecycle status from the inline row action', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: `${messages.disableServer} Alpha server` }));
    await waitFor(() => expect(service.updateServer).toHaveBeenCalledWith('mcp.alpha', { lifecycleStatus: 'disabled' }));
  });

  it('edits publishing settings from the more-actions menu', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(within(screen.getByText('Alpha server').closest('tr') as HTMLElement).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: messages.publishingSettings }));
    const dialog = await screen.findByRole('dialog', { name: /Publishing settings/u });
    fireEvent.change(within(dialog).getByLabelText(/^Visibility$/u), { target: { value: 'public' } });
    fireEvent.change(within(dialog).getByLabelText(/Lifecycle status/u), { target: { value: 'disabled' } });
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));

    await waitFor(() => expect(service.updateServer).toHaveBeenCalledWith('mcp.alpha', expect.objectContaining({
      visibility: 'public',
      lifecycleStatus: 'disabled',
    })));
  });

  it('creates a connector against the selected server', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.connectorsTab }));
    await screen.findByText('north');
    fireEvent.click(screen.getByRole('button', { name: /New connector/u }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText(/Connector key/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Endpoint URL/u), { target: { value: 'https://mcp.example.com/east' } });
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.upsertConnector).toHaveBeenCalledTimes(1));
    expect(service.upsertConnector).toHaveBeenCalledWith('11', expect.objectContaining({
      connectorKey: expect.stringMatching(/^connector-.+-[a-z0-9]{16}$/u),
      transport: 'streamable-http',
      endpointUrl: 'https://mcp.example.com/east',
    }));
  });

  it('opens the detail drawer with live connectors, tools, resources, prompts, and invocations', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    // Drawer headers carry the title only: no eyebrow or subtitle in the header.
    expect(within(dialog).getByRole('heading', { name: 'Alpha server' })).toBeTruthy();
    expect(within(dialog).queryByText(messages.detailTitle)).toBeNull();
    await waitFor(() => expect(service.listInvocations).toHaveBeenCalledWith('11', { page: 1, pageSize: 5 }));
    await waitFor(() => expect(service.listTools).toHaveBeenCalledWith({ serverId: '11', page: 1, pageSize: 5 }));
    await waitFor(() => expect(service.listResources).toHaveBeenCalledWith({ serverId: '11', page: 1, pageSize: 5 }));
    await waitFor(() => expect(service.listPrompts).toHaveBeenCalledWith({ serverId: '11', page: 1, pageSize: 5 }));
    const toolsTable = await within(dialog).findByRole('table', { name: messages.detailToolsTitle });
    expect(within(toolsTable).getByText('North search')).toBeTruthy();
    expect(within(toolsTable).getByText('north.search')).toBeTruthy();
    expect(within(toolsTable).getByText('Searches the north index')).toBeTruthy();
    const resourcesTable = await within(dialog).findByRole('table', { name: messages.detailResourcesTitle });
    expect(within(resourcesTable).getByText('North docs')).toBeTruthy();
    expect(within(resourcesTable).getByText('north.docs')).toBeTruthy();
    expect(within(resourcesTable).getByText('drive://spaces/alpha/nodes/north-docs')).toBeTruthy();
    const promptsTable = await within(dialog).findByRole('table', { name: messages.detailPromptsTitle });
    expect(within(promptsTable).getByText('North summarize')).toBeTruthy();
    expect(within(promptsTable).getByText('north.summarize')).toBeTruthy();
    expect(within(dialog).getByText(messages.detailToolsTitle)).toBeTruthy();
    expect(within(dialog).getByText(messages.detailResourcesTitle)).toBeTruthy();
    expect(within(dialog).getByText(messages.detailPromptsTitle)).toBeTruthy();
  });

  it('renders the honest empty tool state when a server has no enabled tools', async () => {
    const service = createFakeService({
      listTools: vi.fn<EnterpriseAdminConnectorsService['listTools']>(async () => pageOf([])),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(messages.emptyTools)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyToolsHint)).toBeTruthy();
  });

  it('renders the honest empty resource and prompt states when a server has no enabled rows', async () => {
    const service = createFakeService({
      listResources: vi.fn<EnterpriseAdminConnectorsService['listResources']>(async () => pageOf([])),
      listPrompts: vi.fn<EnterpriseAdminConnectorsService['listPrompts']>(async () => pageOf([])),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(messages.emptyResources)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyResourcesHint)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyPrompts)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyPromptsHint)).toBeTruthy();
  });

  it('applies the shared admin include-disabled toggle to tools, resources, and prompts', async () => {
    const listTools = vi.fn<EnterpriseAdminConnectorsService['listTools']>(async ({ includeDisabled }) => (
      includeDisabled ? pageOf([tool, disabledTool]) : pageOf([tool])
    ));
    const listResources = vi.fn<EnterpriseAdminConnectorsService['listResources']>(async ({ includeDisabled }) => (
      includeDisabled ? pageOf([resource, disabledResource]) : pageOf([resource])
    ));
    const listPrompts = vi.fn<EnterpriseAdminConnectorsService['listPrompts']>(async ({ includeDisabled }) => (
      includeDisabled ? pageOf([prompt, disabledPrompt]) : pageOf([prompt])
    ));
    const service = createFakeService({ listTools, listResources, listPrompts });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    const toggle = await within(dialog).findByRole('checkbox', { name: messages.includeDisabled });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(within(dialog).getByText(messages.includeDisabledHint)).toBeTruthy();

    // `enabledStatus` (the column header) and `enabledYes` (the row badge) share
    // the same English copy, so the badge assertion counts occurrences.
    const toolsTable = await within(dialog).findByRole('table', { name: messages.detailToolsTitle });
    const resourcesTable = await within(dialog).findByRole('table', { name: messages.detailResourcesTitle });
    const promptsTable = await within(dialog).findByRole('table', { name: messages.detailPromptsTitle });
    expect(within(toolsTable).getAllByText(messages.enabledYes).length).toBe(2);
    expect(within(resourcesTable).getAllByText(messages.enabledYes).length).toBe(2);
    expect(within(promptsTable).getAllByText(messages.enabledYes).length).toBe(2);
    expect(within(toolsTable).queryByText('North legacy')).toBeNull();
    expect(within(resourcesTable).queryByText('Legacy docs')).toBeNull();
    expect(within(promptsTable).queryByText('Legacy summarize')).toBeNull();

    fireEvent.click(toggle);

    expect(await within(dialog).findByText('North legacy')).toBeTruthy();
    expect(within(dialog).getByText('Legacy docs')).toBeTruthy();
    expect(within(dialog).getByText('Legacy summarize')).toBeTruthy();
    const updatedToolsTable = await within(dialog).findByRole('table', { name: messages.detailToolsTitle });
    const updatedResourcesTable = await within(dialog).findByRole('table', { name: messages.detailResourcesTitle });
    const updatedPromptsTable = await within(dialog).findByRole('table', { name: messages.detailPromptsTitle });
    expect(within(updatedToolsTable).getByText(messages.enabledNo)).toBeTruthy();
    expect(within(updatedResourcesTable).getByText(messages.enabledNo)).toBeTruthy();
    expect(within(updatedPromptsTable).getByText(messages.enabledNo)).toBeTruthy();
    await waitFor(() => expect(listTools).toHaveBeenLastCalledWith({
      serverId: '11',
      page: 1,
      pageSize: 5,
      includeDisabled: true,
    }));
    await waitFor(() => expect(listResources).toHaveBeenLastCalledWith({
      serverId: '11',
      page: 1,
      pageSize: 5,
      includeDisabled: true,
    }));
    await waitFor(() => expect(listPrompts).toHaveBeenLastCalledWith({
      serverId: '11',
      page: 1,
      pageSize: 5,
      includeDisabled: true,
    }));
    expect((toggle as HTMLInputElement).checked).toBe(true);
  });

  it('explains the empty include-disabled listings instead of claiming no enabled rows', async () => {
    const service = createFakeService({
      listTools: vi.fn<EnterpriseAdminConnectorsService['listTools']>(async () => pageOf([])),
      listResources: vi.fn<EnterpriseAdminConnectorsService['listResources']>(async () => pageOf([])),
      listPrompts: vi.fn<EnterpriseAdminConnectorsService['listPrompts']>(async () => pageOf([])),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(messages.emptyTools)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyResources)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyPrompts)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: messages.includeDisabled }));
    expect(await within(dialog).findByText(messages.emptyAllTools)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyAllToolsHint)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyAllResources)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyAllResourcesHint)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyAllPrompts)).toBeTruthy();
    expect(within(dialog).getByText(messages.emptyAllPromptsHint)).toBeTruthy();
  });

  it('surfaces a typed tool error inside the drawer and retries only real data', async () => {
    let attempt = 0;
    const service = createFakeService({
      listTools: vi.fn<EnterpriseAdminConnectorsService['listTools']>(async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new EnterpriseAdminConnectorsServiceError('SERVER_FAILED', 'raw backend detail', null);
        }
        return pageOf([tool]);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    const alert = await within(dialog).findByRole('alert');
    expect(within(alert).getByText(messages.serverFailed)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: messages.retry }));
    expect(await within(dialog).findByText('North search')).toBeTruthy();
    expect(service.listTools).toHaveBeenCalledTimes(2);
  });

  it('pages the drawer tool list through the server-side pagination contract', async () => {
    const service = createFakeService({
      listTools: vi.fn<EnterpriseAdminConnectorsService['listTools']>(async ({ page }) => (page === 1
        ? { items: [tool], total: 7, page: 1, pageSize: 5 }
        : {
            items: [{ ...tool, id: '42', uuid: 'tool-uuid-42', toolKey: 'north.lookup', name: 'North lookup' }],
            total: 7,
            page: 2,
            pageSize: 5,
          })),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    const toolsSection = await within(dialog).findByRole('region', { name: messages.detailToolsTitle });
    expect(await within(toolsSection).findByText('North search')).toBeTruthy();
    fireEvent.click(within(toolsSection).getByRole('button', { name: messages.nextPage }));
    expect(await within(toolsSection).findByText('North lookup')).toBeTruthy();
    expect(service.listTools).toHaveBeenLastCalledWith({ serverId: '11', page: 2, pageSize: 5 });
  });

  it('pages the drawer resource and prompt lists through the same server-side pagination contract', async () => {
    const service = createFakeService({
      listResources: vi.fn<EnterpriseAdminConnectorsService['listResources']>(async ({ page }) => (page === 1
        ? { items: [resource], total: 6, page: 1, pageSize: 5 }
        : {
            items: [{ ...resource, id: '53', uuid: 'res-uuid-53', resourceKey: 'north.manual', name: 'North manual' }],
            total: 6,
            page: 2,
            pageSize: 5,
          })),
      listPrompts: vi.fn<EnterpriseAdminConnectorsService['listPrompts']>(async ({ page }) => (page === 1
        ? { items: [prompt], total: 6, page: 1, pageSize: 5 }
        : {
            items: [{ ...prompt, id: '63', uuid: 'prompt-uuid-63', promptKey: 'north.translate', name: 'North translate' }],
            total: 6,
            page: 2,
            pageSize: 5,
          })),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const dialog = await screen.findByRole('dialog');
    const resourcesSection = await within(dialog).findByRole('region', { name: messages.detailResourcesTitle });
    const promptsSection = await within(dialog).findByRole('region', { name: messages.detailPromptsTitle });
    expect(await within(resourcesSection).findByText('North docs')).toBeTruthy();
    fireEvent.click(within(resourcesSection).getByRole('button', { name: messages.nextPage }));
    expect(await within(resourcesSection).findByText('North manual')).toBeTruthy();
    expect(service.listResources).toHaveBeenLastCalledWith({ serverId: '11', page: 2, pageSize: 5 });

    expect(await within(promptsSection).findByText('North summarize')).toBeTruthy();
    fireEvent.click(within(promptsSection).getByRole('button', { name: messages.nextPage }));
    expect(await within(promptsSection).findByText('North translate')).toBeTruthy();
    expect(service.listPrompts).toHaveBeenLastCalledWith({ serverId: '11', page: 2, pageSize: 5 });
  });

  it('filters servers by category and fully manages categories on the categories tab', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    const filter = screen.getByLabelText(messages.categoryFilter);
    expect(within(filter as HTMLElement).getByRole('option', { name: 'Productivity' })).toBeTruthy();
    fireEvent.change(filter, { target: { value: 'productivity' } });
    await waitFor(() => expect(service.listServers).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'productivity' })));

    // Category administration: create, per-row disable, and delete.
    fireEvent.click(screen.getByRole('tab', { name: messages.categoriesTab }));
    expect(await screen.findByText('Productivity')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: `${messages.disableCategory} Productivity` }));
    await waitFor(() => expect(service.updateCategory).toHaveBeenCalledWith('productivity', expect.objectContaining({ lifecycleStatus: 'disabled' })));
    expect(await screen.findByText('Category updated.')).toBeTruthy();

    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: new RegExp(messages.createCategory, 'u') }));
    const form = await screen.findByRole('dialog', { name: new RegExp(messages.createCategory, 'u') });
    expect(within(form).queryByLabelText(/Category code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(messages.name), { target: { value: 'Automation' } });
    fireEvent.click(within(form).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.createCategory).toHaveBeenCalledWith(expect.objectContaining({
      categoryCode: expect.stringMatching(/^automation-[a-z0-9]{16}$/u),
      name: 'Automation',
    })));
    expect(await screen.findByText('Category created.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: `${messages.deleteCategoryTitle} Productivity` }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.change(within(confirm).getByLabelText(messages.confirmDelete), { target: { value: 'productivity' } });
    fireEvent.click(within(confirm).getByRole('button', { name: messages.confirmDelete }));
    await waitFor(() => expect(service.deleteCategory).toHaveBeenCalledWith('productivity'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();
  });

  it('initializes categories from an industry template and refreshes the catalog', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('tab', { name: messages.categoriesTab }));
    fireEvent.click(await screen.findByRole('button', { name: messages.importCategoryTemplate }));
    const dialog = await screen.findByRole('dialog', { name: messages.categoryTemplateTitle });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise MCP Taxonomy/ })).toBeTruthy();
    expect(service.listCategoryTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply template' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('mcp-general', 'en-US'));
    expect(await screen.findByText('Template applied: 1 categories created, 0 existing categories reused.')).toBeTruthy();
  });

  it('initializes missing categories before importing an industry data template', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: messages.importDataTemplate }));
    const dialog = await screen.findByRole('dialog', { name: messages.dataTemplateTitle });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise MCP Data/ })).toBeTruthy();
    expect(service.listDataTemplates).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText('1 of 1 prerequisite categories are missing: mcp-general-missing')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize categories & import data' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('mcp-general', 'en-US'));
    await waitFor(() => expect(service.applyDataTemplate).toHaveBeenCalledWith('mcp-general', 'en-US'));
    expect(await screen.findByText('Data template applied: 1 created, 0 reused, 1 total.')).toBeTruthy();
  });

  it('keeps every login-scope category row editable', async () => {
    const secondCategory: McpServerCategory = {
      ...category,
      id: '32',
      uuid: 'cat-uuid-32',
      categoryCode: 'operations',
      name: 'Operations',
      sortOrder: 2,
    };
    const service = createFakeService({
      listCategories: vi.fn<EnterpriseAdminConnectorsService['listCategories']>(async () => [
        category,
        secondCategory,
      ]),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.categoriesTab }));
    expect(await screen.findByText('Operations')).toBeTruthy();
    expect(screen.queryByText(messages.sharedCatalogReadOnly)).toBeNull();

    const edit = screen.getByRole('button', { name: `${messages.editCategory} Operations` });
    const toggle = screen.getByRole('button', { name: `${messages.disableCategory} Operations` });
    const moveUp = screen.getByRole('button', { name: `${messages.moveCategoryUp} Operations` });
    const moveDown = screen.getByRole('button', { name: `${messages.moveCategoryDown} Operations` });
    const remove = screen.getByRole('button', { name: `${messages.deleteCategoryTitle} Operations` });
    expect((edit as HTMLButtonElement).disabled).toBe(false);
    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    expect((moveUp as HTMLButtonElement).disabled).toBe(false);
    expect((moveDown as HTMLButtonElement).disabled).toBe(true);
    expect((remove as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: `${messages.viewServersInCategory} Operations` }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: `${messages.editCategory} Productivity` }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('upserts and deletes a tool from the server detail drawer', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: `${messages.details} Alpha server` }));
    const drawer = await screen.findByRole('dialog', { name: new RegExp('Alpha server', 'u') });
    const toolsSection = await within(drawer).findByRole('region', { name: messages.detailToolsTitle });
    expect(await within(toolsSection).findByText('North search')).toBeTruthy();

    fireEvent.click(within(toolsSection).getByRole('button', { name: new RegExp(messages.createTool, 'u') }));
    const form = await screen.findByRole('dialog', { name: new RegExp(messages.createTool, 'u') });
    expect(within(form).queryByLabelText(messages.toolKey)).toBeNull();
    fireEvent.change(within(form).getByLabelText(messages.name), { target: { value: 'North lookup' } });
    fireEvent.click(within(form).getByRole('button', { name: messages.save }));

    await waitFor(() => expect(service.upsertTool).toHaveBeenCalledTimes(1));
    const upsertCall = (service.upsertTool as ReturnType<typeof vi.fn>).mock.calls[0] as unknown[];
    expect(upsertCall[0]).toBe('11');
    expect(upsertCall[1]).toMatchObject({
      toolKey: expect.stringMatching(/^tool\.north-lookup-[a-z0-9]{16}$/u),
      name: 'North lookup',
    });

    const drawerAgain = await screen.findByRole('dialog', { name: new RegExp('Alpha server', 'u') });
    const toolsAgain = within(drawerAgain).getByRole('region', { name: messages.detailToolsTitle });
    fireEvent.click(within(toolsAgain).getByRole('button', { name: messages.delete }));
    const confirm = await screen.findByRole('alertdialog');
    const input = within(confirm).getByLabelText(messages.confirmDelete);
    fireEvent.change(input, { target: { value: 'north.search' } });
    fireEvent.click(within(confirm).getByRole('button', { name: messages.confirmDelete }));
    await waitFor(() => expect(service.deleteTool).toHaveBeenCalledWith('11', 'north.search'));
  });

  it('manages featured shelves, visibility policy, and tenant-wide bulk flips', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: messages.manageFeaturedShelves }));
    const manager = await screen.findByRole('dialog', { name: new RegExp(messages.manageFeaturedShelves, 'u') });
    expect(await within(manager).findByText('Featured main')).toBeTruthy();

    fireEvent.click(within(manager).getByRole('button', { name: new RegExp(messages.createFeaturedShelf, 'u') }));
    const form = await screen.findByRole('dialog', { name: new RegExp(messages.createFeaturedShelf, 'u') });
    expect(within(form).queryByLabelText(/Shelf code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(form).getByLabelText(/Member server/u), { target: { value: 'mcp.alpha' } });
    fireEvent.click(within(form).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(messages.createdShelfSuccess)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: messages.visibilityPolicy }));
    const visibility = await screen.findByRole('dialog', { name: new RegExp(messages.visibilityPolicyTitle, 'u') });
    fireEvent.click(await within(visibility).findByLabelText(new RegExp(messages.roleRestrictionEnabled, 'u')));
    fireEvent.click(within(visibility).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.updateVisibilityPolicy).toHaveBeenCalledWith(true));
    expect(await screen.findByText(messages.visibilitySavedSuccess)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: messages.bulkEnableServers }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText(/every MCP server of the current tenant/u)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: messages.save }));
    await waitFor(() => expect(service.setServersStatus).toHaveBeenCalledWith('active', undefined));
    expect(await screen.findByText('Updated 5 records (disabled → active)')).toBeTruthy();
  });

  it('renders bulk actions in the selection bar and updates selected servers', async () => {
    const service = createFakeService();
    const { container } = render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    const bar = container.querySelector('.ea-bulk-selection-bar') as HTMLElement;
    const toolbar = container.querySelector('.ea-table-toolbar') as HTMLElement;
    expect(within(bar).getByText('0 selected')).toBeTruthy();
    expect(within(bar).getByRole('button', { name: messages.bulkEnableServers })).toBeTruthy();
    expect(within(toolbar).queryByRole('button', { name: messages.bulkEnableServers })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alpha server' }));
    expect(within(bar).getByText('1 selected')).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: messages.bulkDisableSelected }));
    await waitFor(() => expect(service.updateServer).toHaveBeenCalledWith('mcp.alpha', { lifecycleStatus: 'disabled' }));
  });

  it('allows personalizing a featured shelf code from the edit drawer', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: messages.manageFeaturedShelves }));
    const manager = await screen.findByRole('dialog', { name: new RegExp(messages.manageFeaturedShelves, 'u') });
    await within(manager).findByText('Featured main');
    fireEvent.click(within(manager).getByRole('button', { name: new RegExp(messages.edit, 'u') }));
    const form = await screen.findByRole('dialog', { name: new RegExp(messages.editFeaturedShelf, 'u') });
    const codeInput = within(form).getByLabelText(/Shelf code/u) as HTMLInputElement;
    expect(codeInput.value).toBe('featured-main');
    fireEvent.change(codeInput, { target: { value: 'featured-team-picks' } });
    fireEvent.click(within(form).getByRole('button', { name: messages.save }));

    await waitFor(() => expect(service.upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(service.upsertFeaturedShelf).toHaveBeenCalledWith(expect.objectContaining({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      title: 'Featured main',
    }));
    expect(await screen.findByText(messages.updatedShelfSuccess)).toBeTruthy();
  });

  it('changes visible roles from the row operation and sends only the grants', async () => {
    const service = createFakeService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
      ]),
    };
    render(<AdminConnectorsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Alpha server');
    expect(screen.getAllByText('Specific roles · 1').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Set visible roles Alpha server/u }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText(/Catalog role restriction is not enabled yet/u)).toBeTruthy();
    // The shared picker confirms into tags; the outer Save reaches the service.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(within(picker).getByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    expect(within(dialog).getByText(/Organization auditor \(org_auditor\)/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: messages.save }));

    await waitFor(() => expect(service.updateServer).toHaveBeenCalledWith('mcp.alpha', { allowedRoleCodes: ['org_admin', 'org_auditor'] }));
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

  it('renders the honest organization-login-required state for a 40304 scope rejection', async () => {
    const service = createFakeService({
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => {
        throw new EnterpriseAdminConnectorsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization login required', null);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(messages.organizationLoginRequired)).toBeTruthy();
    expect(within(alert).queryByText(messages.permissionDenied)).toBeNull();
  });

  const previewFinanceServer: McpServer = {
    ...server,
    id: '13',
    uuid: 'srv-uuid-13',
    serverKey: 'mcp.wind',
    name: 'Windcope stock data',
    description: 'Global equity archives and market indicators',
    categoryCode: 'finance',
    categoryId: null,
    transport: 'streamable-http',
    visibility: 'public',
  };

  const previewLocalServer: McpServer = {
    ...server,
    id: '14',
    uuid: 'srv-uuid-14',
    serverKey: 'mcp.local-parser',
    name: 'Local document parser',
    description: 'Local files and online links with OCR parsing',
    categoryCode: null,
    categoryId: null,
    transport: 'stdio',
    visibility: 'private',
  };

  function createPreviewService(
    servers: readonly McpServer[],
    overrides: Partial<EnterpriseAdminConnectorsService> = {},
  ): EnterpriseAdminConnectorsService {
    return createFakeService({
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(
        async (query) => (query.pageSize === 48 ? pageOf(servers, query.page, query.pageSize) : pageOf([server])),
      ),
      ...overrides,
    });
  }

  it('resolves preview categories through the client alias taxonomy', () => {
    const names = new Map([['custom-x', '金融投资'], ['p', 'Productivity']]);
    expect(resolveConnectorPreviewCategory('finance', names)).toBe('finance-investment');
    expect(resolveConnectorPreviewCategory('custom-x', names)).toBe('finance-investment');
    expect(resolveConnectorPreviewCategory('p', names)).toBe('productivity');
    expect(resolveConnectorPreviewCategory('developer-tools', names)).toBe('developer-tools');
    expect(resolveConnectorPreviewCategory('unknown-code', names)).toBe('other');
    expect(resolveConnectorPreviewCategory(null, names)).toBe('other');
  });

  it('renders the documented top tabs with the servers tab selected by default', async () => {
    const service = createPreviewService([server, previewFinanceServer, previewLocalServer]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    for (const tabName of [messages.clientPreviewTab, messages.serversTab, messages.connectorsTab, messages.categoriesTab]) {
      expect(screen.getByRole('tab', { name: tabName })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: messages.serversTab }).getAttribute('aria-selected')).toBe('true');
  });

  it('previews the client connectors market with toolbar, rail, banner, sections, and cards', async () => {
    const service = createPreviewService([server, previewFinanceServer, previewLocalServer]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    await waitFor(() => expect(service.listServers).toHaveBeenCalledWith({ page: 1, pageSize: 48 }));

    // Toolbar: live market count, search, add connection, refresh.
    expect(screen.getByRole('tab', { name: new RegExp(messages.previewMarketTab, 'u') })).toBeTruthy();
    expect(screen.getByPlaceholderText(messages.previewSearchPlaceholder)).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(messages.previewAddConnection, 'u') })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.previewRefresh })).toBeTruthy();

    // Category rail: All pressed by default, official and recommended present.
    expect(screen.getByRole('button', { name: messages.previewCategoryAll }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: messages.previewCategoryOfficial })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.previewCategoryRecommended })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.previewCategoryFinanceInvestment })).toBeTruthy();

    // First-use banner on the unfiltered market.
    expect(await screen.findByText(messages.previewFirstUseTitle)).toBeTruthy();
    expect(screen.getByText(messages.previewFirstUseBody)).toBeTruthy();

    // All shows one flat grid across every category: no grouped sections.
    await waitFor(() => {
      const grid = document.querySelector('[data-connectors-grid]');
      expect(grid?.querySelector('[data-server-key="mcp.alpha"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.wind"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.local-parser"]')).toBeTruthy();
    });
    expect(document.querySelector('[data-market-section]')).toBeNull();

    // Card anatomy: name, local-runtime tag for stdio, 详情 / 配置 actions.
    const localCard = document.querySelector('[data-connectors-grid] [data-server-key="mcp.local-parser"]') as HTMLElement;
    expect(within(localCard).getByText(messages.previewLocalRuntime)).toBeTruthy();
    expect(within(localCard).getByRole('button', { name: formatPreviewLabel(messages.previewCardDetailsLabel, 'Local document parser') })).toBeTruthy();
    expect(within(localCard).getByRole('button', { name: formatPreviewLabel(messages.previewCardConfigureLabel, 'Local document parser') })).toBeTruthy();
  });

  function formatPreviewLabel(template: string, name: string): string {
    return template.replace('{name}', name);
  }

  it('filters the preview by rail category, official scope, recommended shelf, and search', async () => {
    const service = createPreviewService([server, previewFinanceServer, previewLocalServer]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    await screen.findByText(messages.previewFirstUseTitle);

    fireEvent.click(screen.getByRole('button', { name: messages.previewCategoryFinanceInvestment }));
    await waitFor(() => {
      const grid = document.querySelector('[data-connectors-grid]');
      expect(grid?.querySelector('[data-server-key="mcp.wind"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.alpha"]')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: messages.previewCategoryOfficial }));
    await waitFor(() => {
      const grid = document.querySelector('[data-connectors-grid]');
      expect(grid?.querySelector('[data-server-key="mcp.wind"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.local-parser"]')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: messages.previewCategoryRecommended }));
    await waitFor(() => {
      const grid = document.querySelector('[data-connectors-grid]');
      expect(grid?.querySelector('[data-server-key="mcp.alpha"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.wind"]')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: messages.previewCategoryAll }));
    await screen.findByText(messages.previewFirstUseTitle);
    fireEvent.change(screen.getByPlaceholderText(messages.previewSearchPlaceholder), { target: { value: 'Local document' } });
    await waitFor(() => {
      const grid = document.querySelector('[data-connectors-grid]');
      expect(grid?.querySelector('[data-server-key="mcp.local-parser"]')).toBeTruthy();
      expect(grid?.querySelector('[data-server-key="mcp.wind"]')).toBeNull();
    });
    expect(screen.queryByText(messages.previewFirstUseTitle)).toBeNull();
  });

  function bulkServers(count: number, financeFrom: number): McpServer[] {
    return Array.from({ length: count }, (_, index) => ({
      ...server,
      id: `6${index}`,
      uuid: `srv-uuid-6${index}`,
      serverKey: `mcp.bulk-${index + 1}`,
      name: `Bulk connector ${index + 1}`,
      categoryCode: index >= financeFrom ? 'finance' : 'productivity',
      categoryId: null,
    }));
  }

  function pagedListServers(all: readonly McpServer[]) {
    return vi.fn<EnterpriseAdminConnectorsService['listServers']>(async (query) => {
      if (query.pageSize !== 48) return pageOf([server], query.page, query.pageSize);
      const start = (query.page - 1) * query.pageSize;
      return {
        items: all.slice(start, start + query.pageSize),
        total: all.length,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  it('pages to the bottom under All as one flat grid, with no grouped sections', async () => {
    const all = bulkServers(60, 48);
    const listServers = pagedListServers(all);
    const service = createPreviewService(all, { listServers });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    expect(await screen.findByText('Bulk connector 1')).toBeTruthy();

    const grid = document.querySelector('[data-connectors-grid]') as HTMLElement;
    expect(grid.querySelectorAll('[data-connector-card]').length).toBe(48);
    expect(within(grid).queryByText('Bulk connector 49')).toBeNull();
    expect(document.querySelector('[data-market-section]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: messages.previewLoadMore }));
    await waitFor(() => expect(listServers).toHaveBeenCalledWith({ page: 2, pageSize: 48 }));
    await waitFor(() => expect(within(grid).getByText('Bulk connector 49')).toBeTruthy());
    expect(grid.querySelectorAll('[data-connector-card]').length).toBe(60);
    expect(screen.queryByRole('button', { name: messages.previewLoadMore })).toBeNull();
  });

  it('keeps pulling backend pages while a sparse category filter is below a batch', async () => {
    const all = bulkServers(60, 55);
    const listServers = pagedListServers(all);
    const service = createPreviewService(all, { listServers });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    expect(await screen.findByText('Bulk connector 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: messages.previewCategoryFinanceInvestment }));
    await waitFor(() => expect(listServers).toHaveBeenCalledWith({ page: 2, pageSize: 48 }));
    const grid = document.querySelector('[data-connectors-grid]') as HTMLElement;
    await waitFor(() => expect(within(grid).getByText('Bulk connector 56')).toBeTruthy());
    expect(grid.querySelectorAll('[data-connector-card]').length).toBe(5);
  });

  it('opens the first-use guide and jumps to recommended from the banner', async () => {
    const service = createPreviewService([server, previewFinanceServer]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    await screen.findByText(messages.previewFirstUseTitle);

    fireEvent.click(screen.getByRole('button', { name: messages.previewFirstUseGuide }));
    const guide = await screen.findByRole('dialog', { name: new RegExp(messages.previewGuideTitle, 'u') });
    expect(within(guide).getByText(messages.previewGuideIntro)).toBeTruthy();
    expect(within(guide).getByText(messages.previewGuideStep1)).toBeTruthy();
    expect(within(guide).getByText(messages.previewGuideStep4)).toBeTruthy();
    fireEvent.click(within(guide).getAllByRole('button', { name: messages.close })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(messages.previewGuideTitle, 'u') })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: messages.previewFirstUseRecommended }));
    await waitFor(() => expect(screen.getByRole('button', { name: messages.previewCategoryRecommended }).getAttribute('aria-pressed')).toBe('true'));
    const grid = document.querySelector('[data-connectors-grid]') as HTMLElement;
    expect(within(grid).getByText('Alpha server')).toBeTruthy();
  });

  it('shows the honest installed and tools states instead of faking client data', async () => {
    const service = createPreviewService([server]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    await screen.findByText(messages.previewFirstUseTitle);

    fireEvent.click(screen.getByRole('tab', { name: messages.previewInstalledTab }));
    expect(await screen.findByText(messages.previewInstalledTitle)).toBeTruthy();
    expect(screen.getByText(messages.previewInstalledBody)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.previewBackToMarket }));
    expect(await screen.findByText(messages.previewFirstUseTitle)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: messages.previewToolsTab }));
    expect(await screen.findByText(messages.previewToolsTitle)).toBeTruthy();
    expect(screen.getByText(messages.previewToolsBody)).toBeTruthy();
  });

  it('opens add-connection, refresh reloads, and card actions reach the real dialogs', async () => {
    const service = createPreviewService([server, previewFinanceServer]);
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    await screen.findByText(messages.previewFirstUseTitle);

    const callsBefore = (service.listServers as ReturnType<typeof vi.fn>).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: messages.previewRefresh }));
    await waitFor(() => expect((service.listServers as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(callsBefore));

    fireEvent.click(screen.getByRole('button', { name: new RegExp(messages.previewAddConnection, 'u') }));
    const createDialog = await screen.findByRole('dialog', { name: new RegExp(messages.createServer, 'u') });
    fireEvent.click(within(createDialog).getByRole('button', { name: messages.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(messages.createServer, 'u') })).toBeNull());

    const configureButton = await screen.findByRole('button', {
      name: formatPreviewLabel(messages.previewCardConfigureLabel, 'Windcope stock data'),
    });
    fireEvent.click(configureButton);
    const editDialog = await screen.findByRole('dialog', { name: new RegExp(messages.editServer, 'u') });
    fireEvent.click(within(editDialog).getByRole('button', { name: messages.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(messages.editServer, 'u') })).toBeNull());

    const detailsButton = await screen.findByRole('button', {
      name: formatPreviewLabel(messages.previewCardDetailsLabel, 'Windcope stock data'),
    });
    fireEvent.click(detailsButton);
    const drawer = await screen.findByRole('dialog', { name: new RegExp('Windcope stock data', 'u') });
    expect(within(drawer).getByRole('heading', { name: 'Windcope stock data' })).toBeTruthy();
  });

  it('surfaces a typed preview load error and retries the catalog read', async () => {
    let previewAttempts = 0;
    const service = createPreviewService([server], {
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async (query) => {
        if (query.pageSize === 48) {
          previewAttempts += 1;
          if (previewAttempts === 1) {
            throw new EnterpriseAdminConnectorsServiceError('SERVER_FAILED', 'raw backend detail', null);
          }
        }
        return pageOf([server], query.page, query.pageSize);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/temporarily unavailable/u)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: messages.retry }));
    expect(await screen.findAllByText('Alpha server')).toBeTruthy();
    expect(previewAttempts).toBeGreaterThanOrEqual(2);
  });

  it('imports public-market MCP servers through the list-style checklist dialog', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('button', { name: messages.importFromPublicMarket }));
    const dialog = await screen.findByRole('dialog', { name: messages.publicServerTitle });
    expect(await within(dialog).findByText('Public server')).toBeTruthy();
    expect(service.listPublicMarketServers).toHaveBeenCalledWith({ page: 1, pageSize: 10 });

    fireEvent.click(within(dialog).getByRole('checkbox', { name: messages.publicMarketSelectAll }));
    const importSelected = within(dialog).getByRole('button', { name: messages.publicMarketImportSelected }) as HTMLButtonElement;
    expect(importSelected.disabled).toBe(false);
    fireEvent.click(importSelected);

    await waitFor(() => expect(service.importPublicMarketServer).toHaveBeenCalledWith('mcp.public'));
    expect(await screen.findByText('MCP connector "Imported public server" was imported from the public market.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: messages.publicServerTitle })).toBeNull());
  });

  it('surfaces tenant-login and duplicate conflicts honestly in the public import dialog', async () => {
    const service = createFakeService({
      importPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['importPublicMarketServer']>(async () => {
        throw new EnterpriseAdminConnectorsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization login required', null);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: messages.importFromPublicMarket }));
    const dialog = await screen.findByRole('dialog', { name: messages.publicServerTitle });
    await within(dialog).findByText('Public server');

    fireEvent.click(within(dialog).getByRole('button', { name: messages.publicSkillImport }));
    expect(await within(dialog).findByText(messages.publicImportRequiresOrganization)).toBeTruthy();
  });

  it('imports public-market categories from the categories tab and featured shelves from the shelves dialog', async () => {
    const service = createFakeService();
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');

    fireEvent.click(screen.getByRole('tab', { name: messages.categoriesTab }));
    await screen.findByText('Productivity');
    fireEvent.click(screen.getByRole('button', { name: messages.importFromPublicMarket }));
    const categoryDialog = await screen.findByRole('dialog', { name: messages.publicCategoryTitle });
    expect(await within(categoryDialog).findByText('Public category')).toBeTruthy();
    fireEvent.click(within(categoryDialog).getByRole('checkbox', { name: /Select Public category/u }));
    fireEvent.click(within(categoryDialog).getByRole('button', { name: messages.publicMarketImportSelected }));
    await waitFor(() => expect(service.importPublicMarketCategory).toHaveBeenCalledWith('public-cat'));
    expect(await screen.findByText('Category "Imported public category" was imported from the public market.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: messages.manageFeaturedShelves }));
    const shelvesDialog = await screen.findByRole('dialog', { name: messages.manageFeaturedShelves });
    fireEvent.click(within(shelvesDialog).getByRole('button', { name: messages.importFromPublicMarket }));
    const featuredDialog = await screen.findByRole('dialog', { name: messages.publicFeaturedTitle });
    expect(await within(featuredDialog).findByText('Public featured')).toBeTruthy();
    fireEvent.click(within(featuredDialog).getByRole('button', { name: messages.publicSkillImport }));
    await waitFor(() => expect(service.importPublicMarketFeaturedShelf).toHaveBeenCalledWith('public-featured'));
    expect(await screen.findByText('Featured shelf "Imported public featured" was imported from the public market.')).toBeTruthy();
  });

  it('shows a retryable public-market load error and its empty state', async () => {
    let attempts = 0;
    const service = createFakeService({
      listPublicMarketServers: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketServers']>(async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new EnterpriseAdminConnectorsServiceError('NETWORK_FAILED', 'network down', null);
        }
        return pageOf([]);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    fireEvent.click(screen.getByRole('button', { name: messages.importFromPublicMarket }));
    const dialog = await screen.findByRole('dialog', { name: messages.publicServerTitle });
    expect(await within(dialog).findByText(messages.publicServerLoadFailed)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: messages.retry }));
    expect(await within(dialog).findByText(messages.publicServerEmpty)).toBeTruthy();
    expect(within(dialog).getByText(messages.publicServerEmptyHint)).toBeTruthy();
  });

  it('publishes and unpublishes one MCP server from its row actions menu', async () => {
    let published = false;
    const service = createFakeService({
      listPublicMarketServerPublications: vi.fn<EnterpriseAdminConnectorsService['listPublicMarketServerPublications']>(async () => (published ? ['11'] : [])),
      publishPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['publishPublicMarketServer']>(async () => { published = true; }),
      unpublishPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['unpublishPublicMarketServer']>(async () => { published = false; }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    await waitFor(() => expect(service.listPublicMarketServerPublications).toHaveBeenCalled());

    let row = screen.getByText('Alpha server').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: messages.publishToPublicMarket }));
    await waitFor(() => expect(service.publishPublicMarketServer).toHaveBeenCalledWith('mcp.alpha'));
    expect(await screen.findByText('MCP connector "Alpha server" was published to the public market.')).toBeTruthy();

    await waitFor(() => expect((service.listPublicMarketServerPublications as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(1));
    row = (await screen.findByText('Alpha server')).closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: messages.unpublishFromPublicMarket }));
    await waitFor(() => expect(service.unpublishPublicMarketServer).toHaveBeenCalledWith('mcp.alpha'));
    expect(await screen.findByText('MCP connector "Alpha server" was unpublished from the public market.')).toBeTruthy();
  });

  it('unpublishes an already published MCP server and reports scope errors honestly', async () => {
    const service = createFakeService({
      unpublishPublicMarketServer: vi.fn<EnterpriseAdminConnectorsService['unpublishPublicMarketServer']>(async () => {
        throw new EnterpriseAdminConnectorsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization login required', null);
      }),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    await screen.findByText('Alpha server');
    await waitFor(() => expect(service.listPublicMarketServerPublications).toHaveBeenCalled());

    const row = screen.getByText('Alpha server').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: messages.unpublishFromPublicMarket }));
    await waitFor(() => expect(service.unpublishPublicMarketServer).toHaveBeenCalledWith('mcp.alpha'));
    expect(await screen.findByText(messages.organizationLoginRequired)).toBeTruthy();
  });

  it('renders the honest empty catalog state in the preview', async () => {
    const service = createPreviewService([], {
      listServers: vi.fn<EnterpriseAdminConnectorsService['listServers']>(async () => pageOf([])),
    });
    render(<AdminConnectorsPage service={service} locale="en-US" />);
    expect(await screen.findByText(messages.emptyServers)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: messages.clientPreviewTab }));
    expect(await screen.findByText(messages.previewEmptyCatalog)).toBeTruthy();
  });
});
