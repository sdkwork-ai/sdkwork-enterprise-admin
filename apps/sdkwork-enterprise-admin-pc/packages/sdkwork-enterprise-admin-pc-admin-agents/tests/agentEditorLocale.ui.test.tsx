// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminAgentsService, EnterpriseAgent } from '../src/services/enterpriseAdminAgentsService.ts';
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

const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterAll(() => {
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});

afterEach(cleanup);

describe('agent editor locale switching', () => {
  it('retranslates labels and numbers while preserving unsaved input, focus, and loaded state', async () => {
    const service: EnterpriseAdminAgentsService = {
      list: vi.fn(),
      retrieveAgentSummary: vi.fn().mockResolvedValue({ total: 0, active: 0, localExecution: 0, archived: 0 }),
      retrieve: vi.fn().mockResolvedValue(agent),
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      restore: vi.fn(),
      setStatus: vi.fn(),
      bulkSetStatus: vi.fn(),
      retrieveVisibilityPolicy: vi.fn().mockResolvedValue({ roleRestrictionEnabled: false, version: '1', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' }),
      updateVisibilityPolicy: vi.fn(),
      listCategories: vi.fn().mockResolvedValue([]),
      createCategory: vi.fn(),
      updateCategory: vi.fn(),
      deleteCategory: vi.fn(),
      moveCategory: vi.fn(),
      setCategoriesStatus: vi.fn(),
      listMediaTools: vi.fn().mockResolvedValue([]),
      updateMediaTool: vi.fn(),
      listAuditEvents: vi.fn().mockResolvedValue({ items: [], nextCursor: null, total: null }),
      uploadLocalPackage: vi.fn(),
      preview: vi.fn(),
    };
    const view = render(<AgentEditorPage locale="en-US" service={service} agentId={agent.id} onBack={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'Agent configuration' })).toBeTruthy();
    const nameInput = screen.getByLabelText(/^Agent\s+\*$/);
    fireEvent.change(nameInput, { target: { value: 'Unsaved agent name' } });
    nameInput.focus();
    expect(screen.getByText('0.7')).toBeTruthy();

    view.rerender(<AgentEditorPage locale="zh-CN" service={service} agentId={agent.id} onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '智能体配置' })).toBeTruthy();
    expect(screen.getByLabelText(/^智能体\s+\*$/)).toBe(nameInput);
    expect(screen.getByDisplayValue('Unsaved agent name')).toBe(nameInput);
    expect(document.activeElement).toBe(nameInput);
    expect(screen.getByText(new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(0.7))).toBeTruthy();
    expect(service.retrieve).toHaveBeenCalledTimes(1);
  });
});
