// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
    personal: [{ id: 'space-personal', name: 'My KB', description: 'Personal notes', status: 'active' as const, okfBundleInitialized: true, scope: 'personal' as const }],
    team: [{ id: 'space-team', name: 'Team KB', description: 'Team handbook', status: 'active' as const, okfBundleInitialized: false, scope: 'team' as const }],
    public: [{ id: 'space-public', name: 'Public KB', description: 'Published', status: 'active' as const, okfBundleInitialized: true, scope: 'public' as const }],
    enterprise: [{ id: 'space-enterprise', name: 'Enterprise KB', description: 'Official', status: 'active' as const, okfBundleInitialized: true, scope: 'enterprise' as const }],
  };
  return {
    listSpaces: vi.fn(async (query: { scope?: keyof typeof byScope }) => ({
      items: byScope[query.scope ?? 'personal'],
      nextCursor: null,
      hasMore: false,
    })),
    createSpace: vi.fn(async (input: { name: string; description?: string; scope?: keyof typeof byScope }) => ({
      id: 'space-created',
      name: input.name,
      description: input.description ?? null,
      status: 'active' as const,
      okfBundleInitialized: false,
      scope: input.scope ?? 'personal',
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
      'Space ID', 'Name', 'Status', 'Description', 'OKF bundle',
    ]);
    expect(within(spacesTable).getByText('space-personal')).toBeTruthy();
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
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Team KB')).toBeTruthy();
    expect(service.createSpace).toHaveBeenCalledWith({
      name: 'New Team KB',
      description: 'Team handbook draft',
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
    expect(createSpace).toHaveBeenCalledWith({ name: 'Official KB', scope: 'enterprise' });
    expect(screen.getByRole('dialog', { name: 'New knowledge base' })).toBeTruthy();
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
        items: [{ id: 'space-1', name: 'Support KB', description: null, status: 'active' as const, okfBundleInitialized: false, scope: 'personal' as const }],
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
