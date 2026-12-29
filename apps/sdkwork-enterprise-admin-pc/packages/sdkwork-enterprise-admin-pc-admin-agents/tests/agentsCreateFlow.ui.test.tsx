import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AgentsPage } from '../src/pages/AgentsPage.tsx';
import { AgentEditorPage } from '../src/pages/AgentEditorPage.tsx';
import type {
  EnterpriseAdminAgentsService,
  EnterpriseAgent,
} from '../src/services/enterpriseAdminAgentsService.ts';
import type { EnterpriseAgentEditorCatalogs } from '../src/services/enterpriseAdminAgentCatalogs.ts';

const category = {
  id: 'cat-support',
  code: 'customer-service',
  name: 'Customer service',
  description: '',
  parentId: null,
  sortOrder: 1,
  iconRef: null,
  tags: [],
  attributes: {},
  status: 'active' as const,
  active: true,
  version: '1',
};
const childCategory = {
  id: 'cat-support-answers',
  code: 'customer-answers',
  name: 'Answers',
  description: '',
  parentId: 'cat-support',
  sortOrder: 1,
  iconRef: null,
  tags: [],
  attributes: {},
  status: 'active' as const,
  active: true,
  version: '1',
};

function makeAgent(overrides: Partial<EnterpriseAgent> = {}): EnterpriseAgent {
  return {
    id: '1',
    agentId: 'agent-one',
    code: 'agent-one',
    name: 'Enterprise assistant',
    description: 'Answers questions',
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
      description: 'Answers questions',
      categoryCode: 'customer-answers',
      avatar: '',
      coverImage: '',
      screenshots: [],
      model: 'gpt-4o-mini',
      systemPrompt: 'Be helpful.',
      temperature: 0.7,
      knowledgeBaseIds: [],
      knowledgeTopK: null,
      knowledgeMinScore: null,
      toolIds: [],
      skillIds: [],
      mcpServerKeys: [],
      voiceIds: [],
      memorySpaceId: '',
      welcomeMessage: 'Hello from the agent.',
      suggestedPrompts: ['What can you do?'],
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
    ...overrides,
  };
}

function makeService(overrides: Partial<EnterpriseAdminAgentsService> = {}): EnterpriseAdminAgentsService {
  const agent = makeAgent();
  return {
    list: vi.fn(async () => ({ items: [agent], total: 1, page: 1, pageSize: 20 })),
    retrieveAgentSummary: vi.fn(async () => ({ total: 1, active: 1, localExecution: 0, archived: 0 })),
    retrieve: vi.fn(async () => agent),
    create: vi.fn(async () => agent),
    update: vi.fn(async () => makeAgent({ version: '2' })),
    archive: vi.fn(async () => agent),
    restore: vi.fn(async () => agent),
    setStatus: vi.fn(async () => agent),
    bulkSetStatus: vi.fn(async () => ({ total: 1, succeeded: 1, failed: 0 })),
    retrieveVisibilityPolicy: vi.fn(async () => ({ roleRestrictionEnabled: false, version: '1', updatedAt: '2026-12-01T09:00:00.000Z', updatedBy: 'admin-1' })),
    updateVisibilityPolicy: vi.fn(async () => ({ roleRestrictionEnabled: true, version: '2', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: 'admin-1' })),
    listCategories: vi.fn(async () => [category, childCategory]),
    createCategory: vi.fn(async () => category),
    updateCategory: vi.fn(async () => category),
    deleteCategory: vi.fn(async () => undefined),
    moveCategory: vi.fn(async () => undefined),
    setCategoriesStatus: vi.fn(async () => ({ updatedCount: 1, sourceStatus: 'active' as const, targetStatus: 'disabled' as const })),
    listMediaTools: vi.fn(async () => []),
    updateMediaTool: vi.fn(),
    listAuditEvents: vi.fn(async () => ({ items: [], nextCursor: null, total: 0 })),
    uploadLocalPackage: vi.fn(async () => ({
      kind: 'archive' as const,
      format: 'zip' as const,
      archiveRef: 'archive.sdkwork.openclaw',
      driveUri: 'drive://spaces/space-1/nodes/node-1',
      fileName: 'agent.zip',
      sizeBytes: '4',
      checksum: 'c'.repeat(64),
      version: '1.0.0',
      installMode: 'extract' as const,
    })),
    preview: vi.fn(async () => ({ sessionId: 'session-1', text: 'Preview answer' })),
    ...overrides,
  } as EnterpriseAdminAgentsService;
}

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

describe('agents management page', () => {
  it('filters the server list by lifecycle status', async () => {
    const service = makeService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);

    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();
    const agentsPanel = document.getElementById('ea-agents-panel-agents') as HTMLElement;
    const statusSelect = within(agentsPanel).getByLabelText(/^Status$/);
    fireEvent.change(statusSelect, { target: { value: 'draft' } });

    await waitFor(() => {
      expect(service.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'draft' }));
    });
  });

  it('changes visible roles from the row operation through the editor update path', async () => {
    const service = makeService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
      ]),
    };
    render(<AgentsPage locale="en-US" service={service} roleOptionsPort={roleOptionsPort} onOpenEditor={vi.fn()} />);
    await screen.findByText('Enterprise assistant');
    expect(screen.getByText('All roles')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    fireEvent.click(within(dialog).getByLabelText('Specific roles only'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(await within(picker).findByLabelText(/Organization admin \(org_admin\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.update).toHaveBeenCalledWith('agent-one', expect.objectContaining({
      expectedVersion: '1',
      config: expect.objectContaining({ allowedRoleCodes: ['org_admin'] }),
    })));
  });

  it('fully manages agent categories on the categories tab', async () => {
    const service = makeService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    const panel = document.getElementById('ea-agents-panel-categories') as HTMLElement;
    expect((await within(panel).findAllByText('Customer service')).length).toBeGreaterThan(0);

    // Per-row disable round-trips the whole upsert command.
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Disable' })[0] as HTMLElement);
    await waitFor(() => expect(service.updateCategory).toHaveBeenCalledWith('customer-service', expect.objectContaining({
      name: 'Customer service',
      status: 'disabled',
      expectedVersion: '1',
    })));
    expect(await screen.findByText('Category updated.')).toBeTruthy();

    // Create through the drawer form (wait for the busy flag to clear first).
    const createButton = within(panel).getByRole('button', { name: /New category/u });
    await waitFor(() => expect(createButton).toHaveProperty('disabled', false));
    fireEvent.click(createButton);
    const form = await screen.findByRole('dialog', { name: /New category/u });
    expect(within(form).queryByLabelText(/^Code$/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/^Agent$/u), { target: { value: 'K12 education' } });
    const firstTagField = within(form).getByLabelText('Tags 1');
    fireEvent.change(firstTagField, { target: { value: 'alpha' } });
    fireEvent.keyDown(firstTagField, { key: 'Enter' });
    const secondTagField = within(form).getByLabelText('Tags 2');
    fireEvent.change(secondTagField, { target: { value: 'beta' } });
    fireEvent.keyDown(secondTagField, { key: 'Enter' });
    fireEvent.click(within(form).getByRole('button', { name: 'Remove beta' }));
    fireEvent.click(within(form).getByRole('button', { name: /New category/u }));
    await waitFor(() => expect(service.createCategory).toHaveBeenCalledWith(expect.stringMatching(/^k12-education-[a-z0-9]{16}$/u), expect.objectContaining({ name: 'K12 education', tags: ['alpha'] })));
    expect(await screen.findByText('Category created.')).toBeTruthy();

    // Delete through the confirmation dialog (wait for the busy flag to clear first).
    const deleteButton = within(panel).getAllByRole('button', { name: 'Delete' })[0] as HTMLElement;
    await waitFor(() => expect(deleteButton).toHaveProperty('disabled', false));
    fireEvent.click(deleteButton);
    const confirm = await screen.findByRole('alertdialog', { name: /Delete category/u });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(service.deleteCategory).toHaveBeenCalledWith('customer-service'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();
  });

  it('runs the bulk enable confirmation through the bulk status operation', async () => {
    const service = makeService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Enable all' }));
    const enableButtons = await screen.findAllByRole('button', { name: 'Enable all' });
    fireEvent.click(enableButtons[enableButtons.length - 1] as HTMLElement);

    await waitFor(() => {
      expect(service.bulkSetStatus).toHaveBeenCalledWith({ targetStatus: 'active' });
    });
    expect(await screen.findByText('1 enabled · 0 failed')).toBeTruthy();
  });

  it('renders bulk actions in the selection bar and updates selected agents', async () => {
    const service = makeService();
    const { container } = render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();
    const bar = container.querySelector('.ea-bulk-selection-bar') as HTMLElement;
    const toolbar = container.querySelector('.ea-table-toolbar') as HTMLElement;
    expect(within(bar).getByText('0 selected')).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Enable all' })).toBeTruthy();
    expect(within(toolbar).queryByRole('button', { name: 'Enable all' })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Enterprise assistant' }));
    expect(within(bar).getByText('1 selected')).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Disable selected' }));
    await waitFor(() => expect(service.setStatus).toHaveBeenCalledWith('agent-one', 'disabled', '1'));
  });

  it('saves the catalog visibility policy through the service', async () => {
    const service = makeService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Visibility policy' }));
    const dialog = await screen.findByRole('dialog', { name: /Agent catalog visibility policy/u });
    fireEvent.click(await within(dialog).findByLabelText(/Enable role restriction/u));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(service.updateVisibilityPolicy).toHaveBeenCalledWith(true);
    });
    expect(await screen.findByText('Visibility policy saved.')).toBeTruthy();
  });

  it('offers platform categories read-only: filter options without a category manager', async () => {
    const service = makeService();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    // Categories are platform-owned taxonomy: the enterprise page lists them
    // for filtering/selection but exposes no category administration.
    expect(screen.queryByRole('button', { name: 'Manage categories' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Customer service' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Industry/u), { target: { value: 'customer-service' } });
    await waitFor(() => expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'customer-service' })));
  });
});

describe('agent creation flow', () => {
  it('requires a leaf category for conversation agents, then opens the editor', async () => {
    const service = makeService();
    const onOpenEditor = vi.fn();
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={onOpenEditor} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create agent/ }));
    const dialog = await screen.findByRole('dialog');
    const nameInput = dialog.querySelector<HTMLInputElement>('input[maxlength="120"]');
    expect(nameInput).not.toBeNull();
    fireEvent.change(nameInput as HTMLInputElement, { target: { value: 'Support bot' } });

    const nextButton = () => screen.getByRole('button', { name: 'Continue' });
    expect((nextButton() as HTMLButtonElement).disabled).toBe(true);

    const selects = dialog.querySelectorAll('select');
    fireEvent.change(selects[0] as HTMLSelectElement, { target: { value: 'cat-support' } });
    fireEvent.change(selects[1] as HTMLSelectElement, { target: { value: 'customer-answers' } });
    expect((nextButton() as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(nextButton());
    await waitFor(() => {
      expect(service.create).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Support bot',
        kind: 'conversation',
        categoryCode: 'customer-answers',
      }));
    });
    await waitFor(() => expect(onOpenEditor).toHaveBeenCalledWith('agent-one'));
  });

  it('local agents pick an engine, then upload the archive in step two', async () => {
    const localAgent = makeAgent({
      kind: 'local-execution',
      localPackage: {
        kind: 'archive',
        format: 'zip',
        archiveRef: 'archive.sdkwork.codex-cli',
        driveUri: '',
        fileName: '',
        sizeBytes: '',
        checksum: null,
        version: '1.0.0',
        entrypoint: 'codex/manifest.json',
        installMode: 'extract',
      },
    });
    const service = makeService({
      create: vi.fn(async () => localAgent),
    });
    render(<AgentsPage locale="en-US" service={service} onOpenEditor={vi.fn()} />);
    expect(await screen.findByText('Enterprise assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create agent/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(screen.getByLabelText(/Local execution/));
    const nameInput = dialog.querySelector<HTMLInputElement>('input[maxlength="120"]');
    fireEvent.change(nameInput as HTMLInputElement, { target: { value: 'Repo bot' } });

    const engineSelect = [...dialog.querySelectorAll('select')].find((select) =>
      [...select.options].some((option) => option.value === 'codex'));
    expect(engineSelect).toBeTruthy();
    fireEvent.change(engineSelect as HTMLSelectElement, { target: { value: 'codex' } });

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(service.create).toHaveBeenCalledWith(expect.objectContaining({
        kind: 'local-execution',
        categoryCode: 'local-execution',
        runtimeEngine: 'codex',
      }));
    });

    expect((await screen.findAllByText('Upload the installation package')).length).toBeGreaterThan(0);
    const dropzone = dialog.querySelector('.ea-agents-package-dropzone') as HTMLElement;
    const file = new File(['zip'], 'agent.zip', { type: 'application/zip' });
    fireEvent.dragOver(dropzone);
    expect(dropzone.getAttribute('data-upload-drag-active')).toBe('true');
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });
    expect(dropzone.getAttribute('data-upload-drag-active')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Upload and finish' }));

    await waitFor(() => {
      expect(service.uploadLocalPackage).toHaveBeenCalledWith('agent-one', file, undefined, expect.any(Function));
    });
    await waitFor(() => {
      expect(service.update).toHaveBeenCalledWith('agent-one', expect.objectContaining({
        expectedVersion: '1',
        localPackage: expect.objectContaining({ driveUri: 'drive://spaces/space-1/nodes/node-1' }),
      }));
    });
    expect(await screen.findByText('Agent created as a draft.')).toBeTruthy();
  });
});

describe('agent editor catalogs and preview', () => {
  it('picks knowledge bases from the injected catalog and seeds the welcome preview', async () => {
    const catalogs: EnterpriseAgentEditorCatalogs = {
      listModels: vi.fn(async () => [{ id: 'gpt-4o-mini', label: 'GPT-4o mini' }]),
      listKnowledgeBases: vi.fn(async () => [{ id: 'kb-1', label: 'Support handbook' }]),
    };
    const service = makeService();
    render(<AgentEditorPage locale="en-US" service={service} agentId="agent-one" catalogs={catalogs} onBack={vi.fn()} />);

    expect((await screen.findAllByText('Hello from the agent.')).length).toBeGreaterThan(1);
    fireEvent.click(await screen.findByRole('button', { name: '+ Knowledge bases' }));

    const handbook = await screen.findByLabelText(/Support handbook/);
    fireEvent.click(handbook);
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    const saveButton = screen.getByRole('button', { name: 'Save draft' });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(service.update).toHaveBeenCalledWith('agent-one', expect.objectContaining({
        config: expect.objectContaining({ knowledgeBaseIds: ['kb-1'] }),
      }));
    });
  });
});
