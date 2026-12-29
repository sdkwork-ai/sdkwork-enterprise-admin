// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { KnowledgeBasesPage } from '../src/pages/KnowledgeBasesPage.tsx';
import { MemoriesPage } from '../src/pages/MemoriesPage.tsx';
import { MemoryDetailPage } from '../src/pages/MemoryDetailPage.tsx';
import {
  EnterpriseAdminKnowledgeServiceError,
  type EnterpriseAdminKnowledgeService,
} from '../src/services/knowledgeService.ts';
import {
  EnterpriseAdminMemoryServiceError,
  type EnterpriseAdminMemoryService,
} from '../src/services/memoryService.ts';

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
});

function knowledgeService(handlers: Partial<EnterpriseAdminKnowledgeService> = {}): EnterpriseAdminKnowledgeService {
  const byScope = {
    personal: [{ id: 'space-personal', name: 'My KB', description: 'Personal notes', icon: '📘', createdBy: 'user-1', status: 'active' as const, okfBundleInitialized: true, scope: 'personal' as const }],
    team: [{ id: 'space-team', name: 'Team KB', description: 'Team handbook', icon: '📗', createdBy: 'user-2', status: 'active' as const, okfBundleInitialized: false, scope: 'team' as const }],
    public: [{ id: 'space-public', name: 'Public KB', description: 'Published', icon: '🌟', createdBy: 'user-1', status: 'active' as const, okfBundleInitialized: true, scope: 'public' as const }],
    enterprise: [{ id: 'space-enterprise', name: 'Enterprise KB', description: 'Official', icon: '🚀', createdBy: null, status: 'active' as const, okfBundleInitialized: true, scope: 'enterprise' as const }],
  };
  return {
    listSpaces: vi.fn(async (query: { scope?: keyof typeof byScope }) => ({
      items: byScope[query.scope ?? 'personal'],
      nextCursor: null,
      hasMore: false,
    })),
    createSpace: vi.fn(async (input: { name: string; description?: string; icon?: string | null; scope?: keyof typeof byScope }) => ({
      id: 'space-created',
      name: input.name,
      description: input.description ?? null,
      icon: input.icon ?? null,
      createdBy: 'user-operator',
      status: 'active' as const,
      okfBundleInitialized: false,
      scope: input.scope ?? 'personal',
    })),
    retrieveSpace: vi.fn(async (spaceId: string) => {
      const match = Object.values(byScope).flat().find((item) => item.id === spaceId);
      return match ?? {
        id: spaceId,
        name: 'My KB',
        description: 'Personal notes',
        icon: '📘',
        createdBy: 'user-1',
        status: 'active' as const,
        okfBundleInitialized: true,
        scope: 'personal' as const,
      };
    }),
    listSpaceBrowser: vi.fn(async (spaceId: string, query: { view: 'files' | 'okf_bundle' | 'outputs'; parentId?: string | null }) => ({
      spaceId,
      driveSpaceId: 'drive-space-1',
      parentId: query.parentId ?? 'drive-root-1',
      view: query.view,
      pageSize: 50,
      items: [
        {
          id: 'node-folder',
          nodeType: 'folder',
          name: 'guides',
          parentId: null,
          path: '/guides',
          driveNodeId: 'drive-folder-1',
          documentId: null,
          mimeType: null,
          sizeBytes: null,
          ingestState: null,
          parseState: null,
          indexState: null,
          okfState: null,
          childrenCount: '1',
          updatedAt: '2026-12-29T00:00:00.000Z',
        },
        {
          id: 'node-doc',
          nodeType: 'document',
          name: 'Spec',
          parentId: null,
          path: '/Spec.md',
          driveNodeId: 'drive-node-1',
          documentId: 'doc-1',
          mimeType: 'text/markdown',
          sizeBytes: '2048',
          ingestState: 'ready',
          parseState: 'parsed',
          indexState: 'indexed',
          okfState: null,
          childrenCount: null,
          updatedAt: '2026-12-29T00:00:00.000Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    })),
    retrieveDocumentContent: vi.fn(async (documentId: string) => ({
      documentId,
      contentMarkdown: '# Spec\n\nKnowledge base content preview.',
      contentSource: 'drive_object',
      contentVersion: 'v1',
    })),
    listSpaceMembers: vi.fn(async () => ({
      items: [{ subjectType: 'user', subjectId: 'user-1', role: 'owner', inherited: false }],
      nextCursor: null,
      hasMore: false,
    })),
    listSpaceProviderBindings: vi.fn(async () => ({
      items: [
        {
          id: 'binding-1',
          implementationId: 'engine.knowledge.external.ragflow',
          remoteResourceType: 'dataset',
          remoteResourceId: 'dataset-1',
          lifecycleState: 'active',
          lastTestedAt: '2026-12-29T00:00:00.000Z',
          activatedAt: '2026-12-29T00:00:00.000Z',
          lastErrorCategory: null,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })),
    getProviderDefault: vi.fn(async () => ({
      implementationId: 'engine.knowledge.okf.native',
      knowledgeMode: 'okf_bundle' as const,
      credentialReferenceId: null,
      configured: false,
      updatedBy: null,
      updatedAt: null,
      version: '0',
    })),
    listProviderCatalog: vi.fn(async () => [
      {
        implementationId: 'engine.knowledge.external.ragflow',
        displayName: 'RAGFlow (external adapter)',
        knowledgeMode: 'external' as const,
        agentProviderId: 'provider.knowledge.external.ragflow',
        native: false,
        capabilities: ['health', 'search'],
      },
      {
        implementationId: 'engine.knowledge.external.dify',
        displayName: 'Dify (external adapter)',
        knowledgeMode: 'external' as const,
        agentProviderId: 'provider.knowledge.external.dify',
        native: false,
        capabilities: ['health', 'search'],
      },
    ]),
    updateProviderDefault: vi.fn(async (input: { implementationId: string; credentialReferenceId?: string | null; clearCredentialReference?: boolean }) => ({
      implementationId: input.implementationId,
      knowledgeMode: 'external' as const,
      credentialReferenceId: input.clearCredentialReference ? null : input.credentialReferenceId ?? null,
      configured: true,
      updatedBy: 'operator',
      updatedAt: '2026-12-28T00:00:00.000Z',
      version: '1',
    })),
    listProviderCredentials: vi.fn(async (query: { implementationId?: string }) => ({
      items: query.implementationId === 'engine.knowledge.external.ragflow' ? [
        {
          id: 'cred-1',
          implementationId: 'engine.knowledge.external.ragflow',
          displayName: 'Production RAGFlow',
          rotationState: 'current' as const,
          lastRotatedAt: null,
          version: '2',
        },
      ] : [],
      nextCursor: null,
      hasMore: false,
    })),
    createProviderCredential: vi.fn(async (input: { implementationId: string; displayName: string }) => ({
      id: 'cred-new',
      implementationId: input.implementationId,
      displayName: input.displayName,
      rotationState: 'current' as const,
      lastRotatedAt: null,
      version: '1',
    })),
    rotateProviderCredential: vi.fn(async () => undefined),
    revokeProviderCredential: vi.fn(async () => undefined),
    retrieveProviderHealth: vi.fn(async () => ({
      status: 'ok',
      providerId: 'engine.knowledge.okf.native,engine.knowledge.rag.native',
      checkedAt: '2026-12-28T00:00:00.000Z',
    })),
    ...handlers,
  };
}

function memoryService(handlers: Partial<EnterpriseAdminMemoryService> = {}): EnterpriseAdminMemoryService {
  const record = {
    memoryId: 'mem-1', spaceId: 'mspace-1', memoryType: 'semantic' as const, status: 'active' as const,
    scope: 'organization', subject: 'deploy', canonicalText: 'Deploy on Fridays', summaryText: 'Deploy day',
    confidence: 0.9, sensitivityLevel: 'internal',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
  };
  return {
    listSpaces: vi.fn(async () => ({
      items: [{
        spaceId: 'mspace-1', displayName: 'Team memory', spaceType: 'personal', lifecycleStatus: 'active',
        ownerSubjectType: 'user', ownerSubjectId: 'user-1',
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
      }],
      nextCursor: null,
      hasMore: false,
    })),
    retrieveSpace: vi.fn(async () => ({
      spaceId: 'mspace-1', displayName: 'Team memory', spaceType: 'personal', lifecycleStatus: 'active',
      ownerSubjectType: 'user', ownerSubjectId: 'user-1',
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
    })),
    listMemories: vi.fn(async () => ({ items: [record], nextCursor: null, hasMore: false })),
    retrieveMemory: vi.fn(async () => record),
    ...handlers,
  };
}

describe('KnowledgeBasesPage', () => {
  it('shows the four scope tabs and loads personal spaces by default with an ID column', async () => {
    const service = knowledgeService();
    const { container } = render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    expect(service.listSpaces).toHaveBeenLastCalledWith({ pageSize: 20, scope: 'personal' });
    expect(screen.getByRole('tablist', { name: 'Knowledge spaces' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Personal knowledge bases' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Team knowledge bases' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Public knowledge bases' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Enterprise knowledge bases' })).toBeTruthy();
    const spacesTable = screen.getByRole('table', { name: 'Personal knowledge bases' });
    expect(within(spacesTable).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Avatar', 'Space ID', 'Name', 'Status', 'Creator', 'Description', 'OKF bundle',
    ]);
    expect(within(spacesTable).getByText('space-personal')).toBeTruthy();
    expect(within(spacesTable).getAllByText('📘').length).toBeGreaterThan(0);
    expect(within(spacesTable).getByText('Unknown member')).toBeTruthy();
    expect(container.querySelector('.ea-table-toolbar')).toBeNull();
    expect(screen.queryByRole('heading', { name: /Members/u })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Sources' })).toBeNull();
  });

  it('filters by scope on the server when a tab is selected', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Team knowledge bases' }));
    expect(await screen.findByText('Team KB')).toBeTruthy();
    expect(service.listSpaces).toHaveBeenLastCalledWith({ pageSize: 20, scope: 'team' });
    expect(screen.queryByText('My KB')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Enterprise knowledge bases' }));
    expect(await screen.findByText('Enterprise KB')).toBeTruthy();
    expect(service.listSpaces).toHaveBeenLastCalledWith({ pageSize: 20, scope: 'enterprise' });
  });

  it('creates a space from the tabs-right new button under the selected tab scope and refreshes', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    const tablist = screen.getByRole('tablist', { name: 'Knowledge spaces' });
    const newButton = within(tablist).getByRole('button', { name: /New knowledge base/u });
    fireEvent.click(screen.getByRole('tab', { name: 'Team knowledge bases' }));
    expect(await screen.findByText('Team KB')).toBeTruthy();
    fireEvent.click(newButton);
    const dialog = await screen.findByRole('dialog', { name: 'New knowledge base' });
    expect(within(dialog).getByText(/Scope: Team knowledge bases/u)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Enter a knowledge base name'), { target: { value: '  New Team KB  ' } });
    fireEvent.change(screen.getByPlaceholderText('Enter a description (optional)'), { target: { value: 'Team handbook draft' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choose knowledge base avatar: 🚀' }));
    expect(within(dialog).getByRole('button', { name: 'Choose knowledge base avatar: 🚀' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Team KB')).toBeTruthy();
    expect(service.createSpace).toHaveBeenCalledWith({
      name: 'New Team KB',
      description: 'Team handbook draft',
      icon: '🚀',
      scope: 'team',
    });
    expect(screen.queryByRole('dialog', { name: 'New knowledge base' })).toBeNull();
    expect(service.listSpaces).toHaveBeenLastCalledWith({ pageSize: 20, scope: 'team' });
  });

  it('validates the create dialog name before calling the service', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New knowledge base/u }));
    const dialog = await screen.findByRole('dialog', { name: 'New knowledge base' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByText('Enter a knowledge base name.')).toBeTruthy();
    expect(service.createSpace).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'New knowledge base' })).toBeTruthy();
  });

  it('shows the mapped permission error in the create dialog and keeps it open', async () => {
    const createSpace = vi.fn(async () => {
      throw new EnterpriseAdminKnowledgeServiceError('PERMISSION_DENIED', 'denied');
    });
    const service = knowledgeService({ createSpace });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Enterprise knowledge bases' }));
    expect(await screen.findByText('Enterprise KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New knowledge base/u }));
    const dialog = await screen.findByRole('dialog', { name: 'New knowledge base' });
    fireEvent.change(screen.getByPlaceholderText('Enter a knowledge base name'), { target: { value: 'Official KB' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByText('You do not have knowledge governance permission.')).toBeTruthy();
    expect(createSpace).toHaveBeenCalledWith({ name: 'Official KB', icon: '📘', scope: 'enterprise' });
    expect(screen.getByRole('dialog', { name: 'New knowledge base' })).toBeTruthy();
  });

  it('opens the knowledge base detail dialog with live metadata, files, preview, members and bindings', async () => {
    const service = knowledgeService();
    const resolveNames = vi.fn(async (ids: readonly string[]) => new Map(
      ids.filter((id) => id === 'user-1').map((id) => [id, 'Alice Chen']),
    ));
    render(
      <KnowledgeBasesPage
        service={service}
        memberDirectory={{ resolveNames }}
        locale="en-US"
      />,
    );
    expect(await screen.findByText('My KB')).toBeTruthy();
    resolveNames.mockClear();
    fireEvent.click(screen.getByText('My KB'));

    const dialog = await screen.findByRole('dialog', { name: 'Knowledge base details' });
    expect(service.retrieveSpace).toHaveBeenCalledWith('space-personal', expect.anything());
    expect(await within(dialog).findByText('Spec')).toBeTruthy();
    expect(await within(dialog).findByText('guides')).toBeTruthy();
    expect(await within(dialog).findAllByText('Alice Chen').then((nodes) => nodes.length)).toBeGreaterThan(0);
    expect(resolveNames).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText('engine.knowledge.external.ragflow')).toBeTruthy();
    expect(within(dialog).getByText(/Owner/u)).toBeTruthy();
    expect(within(dialog).getByText('No file selected')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /Spec/ }));
    expect(service.retrieveDocumentContent).toHaveBeenCalledWith('doc-1', expect.anything());
    expect(await within(dialog).findByText(/Knowledge base content preview\./u)).toBeTruthy();
    expect(within(dialog).getAllByText('drive_object').length).toBeGreaterThan(0);

    fireEvent.click(within(dialog).getByRole('button', { name: /guides/ }));
    await waitFor(() => expect(service.listSpaceBrowser).toHaveBeenLastCalledWith(
      'space-personal',
      expect.objectContaining({ view: 'files', parentId: 'drive-folder-1' }),
    ));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Knowledge base details' })).toBeNull();
  });

  it('renders the detail dialog empty browser state and switches browser views', async () => {
    const listSpaceBrowser = vi.fn(async (spaceId: string, query: { view: 'files' | 'okf_bundle' | 'outputs' }) => ({
      spaceId,
      driveSpaceId: 'drive-space-1',
      parentId: null,
      view: query.view,
      pageSize: 50,
      items: [],
      nextCursor: null,
      hasMore: false,
    }));
    const service = knowledgeService({ listSpaceBrowser });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByText('My KB'));
    const dialog = await screen.findByRole('dialog', { name: 'Knowledge base details' });
    expect(await within(dialog).findByText('This knowledge base is empty')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('tab', { name: 'OKF bundle' }));
    await waitFor(() => expect(listSpaceBrowser).toHaveBeenLastCalledWith(
      'space-personal',
      expect.objectContaining({ view: 'okf_bundle' }),
    ));
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Outputs' }));
    await waitFor(() => expect(listSpaceBrowser).toHaveBeenLastCalledWith(
      'space-personal',
      expect.objectContaining({ view: 'outputs' }),
    ));
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Files' }));
    await waitFor(() => expect(within(dialog).getByRole('tab', { name: 'Files' }).getAttribute('aria-selected')).toBe('true'));
    expect(listSpaceBrowser).toHaveBeenCalledTimes(3);
  });

  it('shows a detail load failure with retry inside the dialog', async () => {
    const retrieveSpace = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        id: 'space-personal',
        name: 'My KB',
        description: 'Personal notes',
        icon: '📘',
        createdBy: 'user-1',
        status: 'active' as const,
        okfBundleInitialized: true,
        scope: 'personal' as const,
      });
    const service = knowledgeService({ retrieveSpace });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByText('My KB'));
    const dialog = await screen.findByRole('dialog', { name: 'Knowledge base details' });
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByText('Spec')).toBeTruthy();
  });

  it('resolves creator member names in one batch for the loaded page', async () => {
    const resolveNames = vi.fn(async (ids: readonly string[]) => new Map(
      ids.filter((id) => id === 'user-1').map((id) => [id, 'Alice Chen']),
    ));
    render(
      <KnowledgeBasesPage
        service={knowledgeService()}
        memberDirectory={{ resolveNames }}
        locale="en-US"
      />,
    );
    expect(await screen.findByText('My KB')).toBeTruthy();
    expect(await screen.findByText('Alice Chen')).toBeTruthy();
    expect(resolveNames).toHaveBeenCalledTimes(1);
    expect(resolveNames).toHaveBeenCalledWith(['user-1']);
    const spacesTable = screen.getByRole('table', { name: 'Personal knowledge bases' });
    expect(within(spacesTable).getByText('Alice Chen')).toBeTruthy();
    expect(within(spacesTable).queryByText('Unknown member')).toBeNull();
  });

  it('renders an honest organization-login-required state instead of an empty success', async () => {
    const service = knowledgeService({
      listSpaces: vi.fn(async () => {
        throw new EnterpriseAdminKnowledgeServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization required');
      }),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText(
      'This action requires an organization login. Sign in again and choose an organization.',
    )).toBeTruthy();
    expect(screen.queryByText('No records')).toBeNull();
  });

  it('keeps the create dialog open with the organization-login-required message', async () => {
    const service = knowledgeService({
      createSpace: vi.fn(async () => {
        throw new EnterpriseAdminKnowledgeServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization required');
      }),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Team knowledge bases' }));
    expect(await screen.findByText('Team KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New knowledge base/u }));
    const dialog = await screen.findByRole('dialog', { name: 'New knowledge base' });
    fireEvent.change(screen.getByPlaceholderText('Enter a knowledge base name'), { target: { value: 'Team KB 2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByText(
      'This action requires an organization login. Sign in again and choose an organization.',
    )).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'New knowledge base' })).toBeTruthy();
  });

  it('closes the create dialog on cancel without calling the service', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New knowledge base/u }));
    const dialog = await screen.findByRole('dialog', { name: 'New knowledge base' });
    fireEvent.change(screen.getByPlaceholderText('Enter a knowledge base name'), { target: { value: 'Draft KB' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'New knowledge base' })).toBeNull();
    expect(service.createSpace).not.toHaveBeenCalled();
  });

  it('renders the empty state when no spaces exist', async () => {
    const service = knowledgeService({
      listSpaces: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('No records')).toBeTruthy();
  });

  it('shows load failure with retry and recovers', async () => {
    const listSpaces = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        items: [{ id: 'space-1', name: 'Support KB', description: null, icon: null, createdBy: null, status: 'active' as const, okfBundleInitialized: false, scope: 'personal' as const }],
        nextCursor: null,
        hasMore: false,
      });
    render(<KnowledgeBasesPage service={knowledgeService({ listSpaces })} locale="en-US" />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    const retryButtons = screen.getAllByRole('button', { name: 'Retry' });
    const first = retryButtons[0];
    if (first === undefined) throw new Error('retry missing');
    fireEvent.click(first);
    expect(await screen.findByText('Support KB')).toBeTruthy();
  });

  it('adds a knowledge base settings tab that defaults the provider selector to RAGFlow', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    const selector = await screen.findByRole('combobox', { name: 'Default provider' });
    expect((selector as HTMLSelectElement).value).toBe('engine.knowledge.external.ragflow');
    expect(within(selector).getByRole('option', { name: /RAGFlow/u })).toBeTruthy();
    expect(within(selector).getByRole('option', { name: /Dify/u })).toBeTruthy();
    expect(screen.getByText(/System default/u)).toBeTruthy();
    expect(service.getProviderDefault).toHaveBeenCalledTimes(1);
    expect(service.listProviderCatalog).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /New knowledge base/u })).toBeNull();
  });

  it('saves the default provider with the loaded version fence and reports success', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    const selector = await screen.findByRole('combobox', { name: 'Default provider' });
    fireEvent.change(selector, { target: { value: 'engine.knowledge.external.dify' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save default provider' }));
    expect(await screen.findByText('Default provider saved.')).toBeTruthy();
    expect(service.updateProviderDefault).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.dify',
      expectedVersion: '0',
      clearCredentialReference: true,
    });
    expect((screen.getByRole('combobox', { name: 'Default provider' }) as HTMLSelectElement).value)
      .toBe('engine.knowledge.external.dify');
  });

  it('keeps the selected provider and shows the mapped error when saving fails', async () => {
    const updateProviderDefault = vi.fn(async () => {
      throw new EnterpriseAdminKnowledgeServiceError('PERMISSION_DENIED', 'denied');
    });
    const service = knowledgeService({ updateProviderDefault });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    await screen.findByRole('combobox', { name: 'Default provider' });
    fireEvent.click(screen.getByRole('button', { name: 'Save default provider' }));
    expect(await screen.findByText('You do not have knowledge governance permission.')).toBeTruthy();
    expect((screen.getByRole('combobox', { name: 'Default provider' }) as HTMLSelectElement).value)
      .toBe('engine.knowledge.external.ragflow');
    expect(updateProviderDefault).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.ragflow',
      expectedVersion: '0',
      clearCredentialReference: true,
    });
  });

  it('shows a settings load failure with retry and recovers', async () => {
    const getProviderDefault = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        implementationId: 'engine.knowledge.okf.native',
        knowledgeMode: 'okf_bundle' as const,
        credentialReferenceId: null,
        configured: false,
        updatedBy: null,
        updatedAt: null,
        version: '0',
      });
    const service = knowledgeService({ getProviderDefault });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('combobox', { name: 'Default provider' })).toBeTruthy();
    expect(getProviderDefault).toHaveBeenCalledTimes(2);
  });

  it('saves the default provider with the selected credential reference', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByRole('option', { name: /Production RAGFlow/u })).toBeTruthy();
    const credentialSelect = screen.getByRole('combobox', { name: 'Default credential' });
    fireEvent.change(credentialSelect, { target: { value: 'cred-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save default provider' }));
    expect(await screen.findByText('Default provider saved.')).toBeTruthy();
    expect(service.updateProviderDefault).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.ragflow',
      expectedVersion: '0',
      credentialReferenceId: 'cred-1',
      clearCredentialReference: false,
    });
  });

  it('creates and selects a credential for a different external provider before saving', async () => {
    let created = false;
    const service = knowledgeService({
      listProviderCredentials: vi.fn(async (query: { implementationId?: string }) => ({
        items: created && query.implementationId === 'engine.knowledge.external.dify'
          ? [{
              id: 'cred-dify',
              implementationId: 'engine.knowledge.external.dify',
              displayName: 'Production Dify',
              rotationState: 'current' as const,
              lastRotatedAt: null,
              version: '1',
            }]
          : [],
        nextCursor: null,
        hasMore: false,
      })),
      createProviderCredential: vi.fn(async (input: { implementationId: string; displayName: string }) => {
        created = true;
        return {
          id: 'cred-dify',
          implementationId: input.implementationId,
          displayName: input.displayName,
          rotationState: 'current' as const,
          lastRotatedAt: null,
          version: '1',
        };
      }),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    const providerSelect = await screen.findByRole('combobox', { name: 'Default provider' });
    fireEvent.change(providerSelect, { target: { value: 'engine.knowledge.external.dify' } });
    expect(await screen.findByText('No credentials recorded for this provider.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Credential name' }), {
      target: { value: ' Production Dify ' },
    });
    fireEvent.change(screen.getByLabelText('Credential reference locator'), {
      target: { value: ' env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_DIFY_API_KEY ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add credential' }));
    expect(await screen.findByText('Credential added.')).toBeTruthy();
    expect(service.createProviderCredential).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.dify',
      displayName: 'Production Dify',
      referenceLocator: 'env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_DIFY_API_KEY',
    });
    await waitFor(() => {
      expect((screen.getByRole('combobox', { name: 'Default credential' }) as HTMLSelectElement).value)
        .toBe('cred-dify');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save default provider' }));
    expect(await screen.findByText('Default provider saved.')).toBeTruthy();
    expect(service.updateProviderDefault).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.dify',
      expectedVersion: '0',
      credentialReferenceId: 'cred-dify',
      clearCredentialReference: false,
    });
  });

  it('validates credential input before calling the service', async () => {
    const service = knowledgeService({
      listProviderCredentials: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByText('No credentials recorded for this provider.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add credential' }));
    expect(await screen.findByText('Enter a credential name.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Credential name' }), {
      target: { value: 'Production RAGFlow' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add credential' }));
    expect(await screen.findByText('Enter a credential reference locator.')).toBeTruthy();
    expect(service.createProviderCredential).not.toHaveBeenCalled();
  });

  it('updates and revokes a provider credential with its version fence', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByRole('option', { name: /Production RAGFlow/u })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update credential' }));
    fireEvent.change(await screen.findByLabelText('New reference locator'), {
      target: { value: ' env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY_V2 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save credential' }));
    expect(await screen.findByText('Credential updated.')).toBeTruthy();
    expect(service.rotateProviderCredential).toHaveBeenCalledWith({
      credentialReferenceId: 'cred-1',
      referenceLocator: 'env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY_V2',
      expectedVersion: '2',
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(await screen.findByText('Credential revoked.')).toBeTruthy();
    expect(confirmSpy).toHaveBeenCalledWith(
      'Revoke this credential reference? Consumers will no longer be able to resolve it.',
    );
    expect(service.revokeProviderCredential).toHaveBeenCalledWith({
      credentialReferenceId: 'cred-1',
      expectedVersion: '2',
    });
    confirmSpy.mockRestore();
  });

  it('runs a provider health check and shows the backend result', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    await screen.findByRole('combobox', { name: 'Default provider' });
    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    const health = await screen.findByText(/Health status: Healthy/u);
    expect(health.textContent).toContain('engine.knowledge.okf.native,engine.knowledge.rag.native');
    expect(health.textContent).toContain('2026-12-28T00:00:00.000Z');
    expect(service.retrieveProviderHealth).toHaveBeenCalledTimes(1);
  });

  it('shows a credential list failure with retry and recovers', async () => {
    const listProviderCredentials = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        items: [{
          id: 'cred-1',
          implementationId: 'engine.knowledge.external.ragflow',
          displayName: 'Production RAGFlow',
          rotationState: 'current' as const,
          lastRotatedAt: null,
          version: '2',
        }],
        nextCursor: null,
        hasMore: false,
      });
    const service = knowledgeService({ listProviderCredentials });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByText('Operation failed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('option', { name: /Production RAGFlow/u })).toBeTruthy();
    expect(listProviderCredentials).toHaveBeenCalledTimes(2);
  });

  it('hides credential management for native providers', async () => {
    const service = knowledgeService();
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    const providerSelect = await screen.findByRole('combobox', { name: 'Default provider' });
    fireEvent.change(providerSelect, { target: { value: 'engine.knowledge.okf.native' } });
    expect(screen.queryByRole('combobox', { name: 'Default credential' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add credential' })).toBeNull();
  });

  it('preserves the loaded default credential when saving the same provider', async () => {
    const service = knowledgeService({
      getProviderDefault: vi.fn(async () => ({
        implementationId: 'engine.knowledge.external.ragflow',
        knowledgeMode: 'external' as const,
        credentialReferenceId: 'cred-1',
        configured: true,
        updatedBy: 'operator',
        updatedAt: '2026-12-28T00:00:00.000Z',
        version: '4',
      })),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    await waitFor(() => {
      expect((screen.getByRole('combobox', { name: 'Default credential' }) as HTMLSelectElement).value)
        .toBe('cred-1');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save default provider' }));
    expect(await screen.findByText('Default provider saved.')).toBeTruthy();
    expect(service.updateProviderDefault).toHaveBeenCalledWith({
      implementationId: 'engine.knowledge.external.ragflow',
      expectedVersion: '4',
      credentialReferenceId: 'cred-1',
      clearCredentialReference: false,
    });
  });

  it('shows mapped errors for credential create and health probe failures', async () => {
    const createProviderCredential = vi.fn(async () => {
      throw new EnterpriseAdminKnowledgeServiceError('VALIDATION_FAILED', 'invalid locator');
    });
    const retrieveProviderHealth = vi.fn(async () => {
      throw new EnterpriseAdminKnowledgeServiceError('PERMISSION_DENIED', 'denied');
    });
    const service = knowledgeService({
      listProviderCredentials: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
      createProviderCredential,
      retrieveProviderHealth,
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByText('No credentials recorded for this provider.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Credential name' }), {
      target: { value: 'Production RAGFlow' },
    });
    fireEvent.change(screen.getByLabelText('Credential reference locator'), {
      target: { value: 'env://SDKWORK_KNOWLEDGEBASE_PROVIDER_SECRET_RAGFLOW_API_KEY' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add credential' }));
    expect(await screen.findByText('The request contained invalid values.')).toBeTruthy();
    expect(createProviderCredential).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    expect(await screen.findByText('You do not have knowledge governance permission.')).toBeTruthy();
    expect(retrieveProviderHealth).toHaveBeenCalledTimes(1);
  });

  it('loads more credential references through the cursor page', async () => {
    const listProviderCredentials = vi.fn()
      .mockResolvedValueOnce({
        items: [{
          id: 'cred-1',
          implementationId: 'engine.knowledge.external.ragflow',
          displayName: 'Production RAGFlow',
          rotationState: 'current' as const,
          lastRotatedAt: null,
          version: '2',
        }],
        nextCursor: 'cursor-1',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [{
          id: 'cred-2',
          implementationId: 'engine.knowledge.external.ragflow',
          displayName: 'Archive RAGFlow',
          rotationState: 'rotation_due' as const,
          lastRotatedAt: '2026-12-01T00:00:00.000Z',
          version: '3',
        }],
        nextCursor: null,
        hasMore: false,
      });
    const service = knowledgeService({ listProviderCredentials });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('My KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Knowledge base settings' }));
    expect(await screen.findByText('Production RAGFlow')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Archive RAGFlow')).toBeTruthy();
    expect(listProviderCredentials).toHaveBeenLastCalledWith({
      implementationId: 'engine.knowledge.external.ragflow',
      cursor: 'cursor-1',
      pageSize: 50,
    });
  });
});

describe('MemoriesPage', () => {
  it('loads one tenant-wide classified list and opens the standalone detail page from the record title', async () => {
    const service = memoryService();
    const onOpenMemory = vi.fn();
    render(<MemoriesPage service={service} locale="en-US" onOpenMemory={onOpenMemory} />);
    expect(await screen.findByText('Deploy day')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Memory records' })).toBeTruthy();
    expect(service.listMemories).toHaveBeenCalledWith(
      expect.not.objectContaining({ spaceId: expect.anything() }),
    );
    expect(screen.getByText('Team memory')).toBeTruthy();
    expect(screen.getAllByText('Semantic memory').length).toBeGreaterThan(0);
    expect(screen.getAllByText('User memories').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Long-term memory').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Detail' })).toBeNull();
    expect(screen.queryByText('Deploy on Fridays')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Deploy day' }));
    expect(onOpenMemory).toHaveBeenCalledWith('mspace-1', 'mem-1');
  });

  it('filters the single list by owning subject', async () => {
    render(<MemoriesPage service={memoryService()} locale="en-US" onOpenMemory={vi.fn()} />);
    expect(await screen.findByText('Deploy day')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agent memories' }));
    expect(await screen.findByText('No memory records.')).toBeTruthy();
    expect(screen.queryByText('Deploy day')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'User memories' }));
    expect(await screen.findByText('Deploy day')).toBeTruthy();
  });

  it('filters the single list by retention lifecycle', async () => {
    render(<MemoriesPage service={memoryService()} locale="en-US" onOpenMemory={vi.fn()} />);
    expect(await screen.findByText('Deploy day')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Lifecycle' }), { target: { value: 'working' } });
    expect(await screen.findByText('No memory records.')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Lifecycle' }), { target: { value: 'longterm' } });
    expect(await screen.findByText('Deploy day')).toBeTruthy();
  });

  it('renders the empty state when the tenant has no memories', async () => {
    const service = memoryService({
      listMemories: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
    });
    render(<MemoriesPage service={service} locale="en-US" onOpenMemory={vi.fn()} />);
    expect(await screen.findByText('No memory records.')).toBeTruthy();
  });

  it('renders an honest organization-login-required state instead of an empty success', async () => {
    const service = memoryService({
      listMemories: vi.fn(async () => {
        throw new EnterpriseAdminMemoryServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization required');
      }),
    });
    render(<MemoriesPage service={service} locale="en-US" onOpenMemory={vi.fn()} />);
    expect(await screen.findByText(
      'This action requires an organization login. Sign in again and choose an organization.',
    )).toBeTruthy();
    expect(screen.queryByText('No memory records.')).toBeNull();
  });
});

describe('MemoryDetailPage', () => {
  it('renders the record as its own page with facts and a back action', async () => {
    const service = memoryService();
    const onBack = vi.fn();
    render(
      <MemoryDetailPage service={service} locale="en-US" spaceId="mspace-1" memoryId="mem-1" onBack={onBack} />,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Deploy day' })).toBeTruthy();
    expect(service.retrieveMemory).toHaveBeenCalledWith('mem-1', 'mspace-1');
    expect(await screen.findByText('Deploy on Fridays')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
    expect(screen.getAllByText('Team memory').length).toBeGreaterThan(0);
    expect(screen.getAllByText('User memories').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Long-term memory').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Semantic memory').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Back to memory list/u }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows load failure with retry and recovers', async () => {
    const record = {
      memoryId: 'mem-1', spaceId: 'mspace-1', memoryType: 'semantic' as const, status: 'active' as const,
      scope: 'organization', subject: 'deploy', canonicalText: 'Deploy on Fridays', summaryText: 'Deploy day',
      confidence: 0.9, sensitivityLevel: 'internal',
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
    };
    const retrieveMemory = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(record);
    render(
      <MemoryDetailPage
        service={memoryService({ retrieveMemory })}
        locale="en-US"
        spaceId="mspace-1"
        memoryId="mem-1"
        onBack={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Deploy day' })).toBeTruthy();
  });

  it('renders the organization-login-required state for a scoped record detail', async () => {
    const service = memoryService({
      retrieveMemory: vi.fn(async () => {
        throw new EnterpriseAdminMemoryServiceError('ORGANIZATION_LOGIN_REQUIRED', 'organization required');
      }),
    });
    render(
      <MemoryDetailPage service={service} locale="en-US" spaceId="mspace-1" memoryId="mem-1" onBack={vi.fn()} />,
    );
    expect(await screen.findByText(
      'This action requires an organization login. Sign in again and choose an organization.',
    )).toBeTruthy();
    expect(screen.queryByText('Deploy on Fridays')).toBeNull();
  });
});
