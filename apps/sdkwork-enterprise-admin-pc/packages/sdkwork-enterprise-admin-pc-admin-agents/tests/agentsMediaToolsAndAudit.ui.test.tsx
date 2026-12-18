// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminAgentAuditEvent,
  EnterpriseAdminAgentAuditPage,
  EnterpriseAdminAgentAuditQuery,
  EnterpriseAdminAgentsService,
  EnterpriseAdminMediaTool,
  EnterpriseAgent,
} from '../src/services/enterpriseAdminAgentsService.ts';
import { EnterpriseAdminAgentsServiceError } from '../src/services/enterpriseAdminAgentsService.ts';
import { AgentsPage } from '../src/pages/AgentsPage.tsx';
import { AgentEditorPage } from '../src/pages/AgentEditorPage.tsx';

const agent: EnterpriseAgent = {
  id: 'agent-1',
  agentId: 'agent-1',
  code: 'enterprise-assistant',
  name: 'Enterprise assistant',
  description: 'Enterprise knowledge assistant',
  kind: 'conversation',
  implementationType: 'rig-rust',
  implementationKind: 'typed-local-provider',
  implementationProviderId: null,
  status: 'draft',
  visibility: 'private',
  version: '1',
  tags: [],
  manifest: {},
  managementProfile: {},
  config: {
    name: 'Enterprise assistant',
    description: 'Enterprise knowledge assistant',
    categoryCode: '',
    avatar: '',
    coverImage: '',
    screenshots: [],
    model: 'enterprise-default',
    systemPrompt: 'Answer enterprise questions.',
    temperature: 0.7,
    knowledgeBaseIds: [],
    knowledgeTopK: null,
    knowledgeMinScore: null,
    toolIds: [],
    skillIds: [],
    mcpServerKeys: [],
    voiceIds: [],
    memorySpaceId: '',
    welcomeMessage: '',
    suggestedPrompts: [],
    tags: [],
    allowedRoleCodes: [],
    visibility: 'private',
    executionRoute: 'in_process',
    memoryEnabled: true,
    runtimeEngine: '',
    debugMode: false,
    jsonMode: false,
    advanced: {
      webSearch: false,
      vectorMemory: true,
      longTermMemory: false,
      showSuggestedPrompts: true,
      maxTokens: 2048,
    },
  },
  updatedAt: '2026-11-29T00:00:00.000Z',
  createdAt: '2026-11-28T00:00:00.000Z',
  localPackage: null,
};

const mediaTool: EnterpriseAdminMediaTool = {
  toolId: 'media.image.generate',
  category: 'image',
  name: 'image.generate',
  displayName: 'Image generation',
  version: '1.4.0',
  description: 'Generate an image from a text prompt',
  enabled: true,
  saveToDriveDefault: false,
  configured: true,
  sideEffectLevel: 'read-write',
  timeoutMs: 45000,
};

const auditEvent: EnterpriseAdminAgentAuditEvent = {
  eventId: 'evt-1',
  eventType: 'agent.updated',
  severity: 'info',
  payload: '{"note":"<b>raw</b>"}',
  occurredAt: '2026-11-28T10:00:00.000Z',
};

interface ServiceHandlers {
  readonly listMediaTools?: (signal?: AbortSignal) => Promise<readonly EnterpriseAdminMediaTool[]>;
  readonly updateMediaTool?: (toolId: string, command: { readonly enabled: boolean }) => Promise<EnterpriseAdminMediaTool>;
  readonly listAuditEvents?: (agentId: string, query: EnterpriseAdminAgentAuditQuery) => Promise<EnterpriseAdminAgentAuditPage>;
}

function createService(handlers: ServiceHandlers = {}) {
  const list = vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 }));
  const retrieveAgentSummary = vi.fn(async () => ({ total: 57, active: 31, localExecution: 4, archived: 9 }));
  const retrieve = vi.fn(async () => agent);
  const create = vi.fn();
  const update = vi.fn();
  const archive = vi.fn();
  const restore = vi.fn();
  const setStatus = vi.fn();
  const bulkSetStatus = vi.fn(async () => ({ total: 0, succeeded: 0, failed: 0 }));
  const listCategories = vi.fn(async () => []);
  const uploadLocalPackage = vi.fn();
  const preview = vi.fn();
  const listMediaTools = vi.fn(async (signal?: AbortSignal) => handlers.listMediaTools
    ? handlers.listMediaTools(signal)
    : [mediaTool]);
  const updateMediaTool = vi.fn(async (toolId: string, command: { readonly enabled: boolean }) => handlers.updateMediaTool
    ? handlers.updateMediaTool(toolId, command)
    : { ...mediaTool, toolId, enabled: command.enabled });
  const listAuditEvents = vi.fn(async (agentId: string, query: EnterpriseAdminAgentAuditQuery) => handlers.listAuditEvents
    ? handlers.listAuditEvents(agentId, query)
    : { items: [auditEvent], nextCursor: null, total: 1 });
  const service: EnterpriseAdminAgentsService = {
    list,
    retrieveAgentSummary,
    retrieve,
    create,
    update,
    archive,
    restore,
    setStatus,
    bulkSetStatus,
    retrieveVisibilityPolicy: vi.fn(async () => ({ roleRestrictionEnabled: false, version: '1', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' })),
    updateVisibilityPolicy: vi.fn(async () => ({ roleRestrictionEnabled: true, version: '2', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' })),
    listCategories,
    createCategory: vi.fn(async () => { throw new Error('unreachable'); }),
    updateCategory: vi.fn(async () => { throw new Error('unreachable'); }),
    deleteCategory: vi.fn(async () => undefined),
    moveCategory: vi.fn(async () => undefined),
    setCategoriesStatus: vi.fn(async () => ({ updatedCount: 0, sourceStatus: 'active' as const, targetStatus: 'disabled' as const })),
    listMediaTools,
    updateMediaTool,
    listAuditEvents,
    uploadLocalPackage,
    preview,
  };
  return { service, list, retrieveAgentSummary, retrieve, listCategories, listMediaTools, updateMediaTool, listAuditEvents };
}

function mediaToolsPanel(): HTMLElement {
  const panel = document.getElementById('ea-agents-panel-mediaTools');
  if (panel === null) throw new Error('The media tools panel is missing.');
  return panel;
}

async function openMediaTools(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole('tab', { name: 'Media tools' }));
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Media tools' }).getAttribute('aria-selected')).toBe('true'));
  return mediaToolsPanel();
}

const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterAll(() => {
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});

afterEach(cleanup);

describe('agents media tools view', () => {
  it('renders tenant-wide summary counters instead of current-page agent rows', async () => {
    const { service, retrieveAgentSummary } = createService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });

    const metrics = screen.getByRole('region', { name: 'Agent management' });
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    await waitFor(() => expect(cardText('Total agents')).toContain('57'));
    expect(cardText('Active')).toContain('31');
    expect(cardText('Local execution')).toContain('4');
    expect(cardText('Archived')).toContain('9');
    expect(within(metrics).getAllByText('All filtered results')).toHaveLength(4);
    expect(retrieveAgentSummary).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('shows an honest unavailable summary instead of page-derived agent counts', async () => {
    const { service, retrieveAgentSummary } = createService();
    retrieveAgentSummary.mockRejectedValueOnce(new Error('summary unavailable'));
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });

    const metrics = screen.getByRole('region', { name: 'Agent management' });
    await waitFor(() => expect(within(metrics).getAllByText('Summary failed to load').length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText('Active')).toContain('—');
    expect(cardText('Local execution')).toContain('—');
    expect(cardText('Archived')).toContain('—');
  });

  it('switches tabs with the keyboard and loads the live tool directory', async () => {
    const { service, listMediaTools } = createService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });

    const agentsTab = screen.getByRole('tab', { name: 'Agents' });
    agentsTab.focus();
    fireEvent.keyDown(agentsTab, { key: 'ArrowRight' });

    await waitFor(() => expect(listMediaTools).toHaveBeenCalledTimes(1));
    const mediaTab = screen.getByRole('tab', { name: 'Media tools' });
    expect(mediaTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(mediaTab);

    const panel = mediaToolsPanel();
    expect(within(panel).getByText('Image generation')).toBeTruthy();
    expect(within(panel).getByText('media.image.generate')).toBeTruthy();
    expect(within(panel).getByText('image')).toBeTruthy();
    expect(within(panel).getByText('read-write')).toBeTruthy();
    expect(within(panel).getByText('Configured')).toBeTruthy();
  });

  it('saves an enable toggle through the service and never writes an unchanged row', async () => {
    const { service, listMediaTools, updateMediaTool } = createService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });
    const panel = await openMediaTools();
    await waitFor(() => expect(listMediaTools).toHaveBeenCalledTimes(1));

    const saveButton = within(panel).getByRole('button', { name: 'Save' });
    expect(saveButton.hasAttribute('disabled')).toBe(true);
    fireEvent.click(saveButton);
    expect(updateMediaTool).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Enable Image generation' }));
    await waitFor(() => expect(saveButton.hasAttribute('disabled')).toBe(false));
    fireEvent.click(saveButton);

    await waitFor(() => expect(updateMediaTool).toHaveBeenCalledWith('media.image.generate', { enabled: false }));
    const status = await screen.findByRole('status', { name: 'Media tool configuration saved.' });
    expect(status.textContent).toContain('Media tool configuration saved.');
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true));
  });

  it('renders an honest empty directory state', async () => {
    const { service } = createService({ listMediaTools: async () => [] });
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });
    const panel = await openMediaTools();

    expect(await within(panel).findByText('No media tools are published')).toBeTruthy();
    expect(within(panel).getByText('The agents module returned an empty media tool directory for this tenant.')).toBeTruthy();
  });

  it('surfaces a permission failure and retries through the injected service', async () => {
    const { service, listMediaTools } = createService();
    listMediaTools.mockRejectedValueOnce(new EnterpriseAdminAgentsServiceError('PERMISSION_DENIED', 'forbidden', undefined));
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent management' });
    const panel = await openMediaTools();

    expect(await within(panel).findByText('Could not load media tools')).toBeTruthy();
    expect(within(panel).getByText('You do not have agent management permission.')).toBeTruthy();

    fireEvent.click(within(panel).getAllByRole('button', { name: 'Retry' }).at(-1) ?? within(panel).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(listMediaTools).toHaveBeenCalledTimes(2));
    expect(await within(panel).findByText('Image generation')).toBeTruthy();
  });
});

describe('agent audit events panel', () => {
  it('loads the first page and renders event type, severity, occurred time, and escaped payload text', async () => {
    const { service, listAuditEvents } = createService();
    const view = render(<AgentEditorPage locale="en-US" service={service} agentId="agent-1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent configuration' });

    await waitFor(() => expect(listAuditEvents).toHaveBeenCalledWith('agent-1', expect.objectContaining({ pageSize: 20 })));
    expect(await screen.findByText('agent.updated')).toBeTruthy();
    expect(screen.getByText('info')).toBeTruthy();
    expect(view.container.querySelector(`time[datetime="${auditEvent.occurredAt}"]`)).toBeTruthy();
    expect(screen.getByText(auditEvent.payload)).toBeTruthy();
    expect(view.container.querySelector('script')).toBeNull();
    expect(view.container.querySelector('pre')?.textContent).toBe(auditEvent.payload);
  });

  it('renders an honest empty audit history', async () => {
    const { service } = createService({ listAuditEvents: async () => ({ items: [], nextCursor: null, total: 0 }) });
    render(<AgentEditorPage locale="en-US" service={service} agentId="agent-1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent configuration' });

    expect(await screen.findByText('No audit events')).toBeTruthy();
    expect(screen.getByText('This agent has no recorded audit events yet.')).toBeTruthy();
  });

  it('surfaces a load failure and retries the first page', async () => {
    const { service, listAuditEvents } = createService();
    listAuditEvents.mockRejectedValueOnce(new EnterpriseAdminAgentsServiceError('SERVER_FAILED', 'agent service unavailable', undefined));
    render(<AgentEditorPage locale="en-US" service={service} agentId="agent-1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent configuration' });

    expect(await screen.findByText('Could not load audit events')).toBeTruthy();
    expect(screen.getByText('The agent service is unavailable. Retry later.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(listAuditEvents).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('agent.updated')).toBeTruthy();
  });

  it('appends the next cursor page through Load more and stops at the end', async () => {
    const { service, listAuditEvents } = createService();
    listAuditEvents
      .mockResolvedValueOnce({ items: [auditEvent], nextCursor: 'cursor-2', total: 2 })
      .mockResolvedValueOnce({ items: [{ ...auditEvent, eventId: 'evt-2', eventType: 'agent.restored', severity: 'warning' }], nextCursor: null, total: 2 });
    const view = render(<AgentEditorPage locale="en-US" service={service} agentId="agent-1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Agent configuration' });

    expect(await screen.findByText('agent.updated')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    await waitFor(() => expect(listAuditEvents).toHaveBeenLastCalledWith('agent-1', expect.objectContaining({ pageSize: 20, cursor: 'cursor-2' })));
    expect(await screen.findByText('agent.restored')).toBeTruthy();
    expect(view.container.querySelectorAll('pre').length).toBe(2);
    expect(screen.getByText('No further audit events.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });
});
