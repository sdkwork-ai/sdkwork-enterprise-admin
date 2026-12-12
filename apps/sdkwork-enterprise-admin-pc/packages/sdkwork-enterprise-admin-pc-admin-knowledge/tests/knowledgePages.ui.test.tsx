// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { KnowledgeBasesPage } from '../src/pages/KnowledgeBasesPage.tsx';
import { MemoriesPage } from '../src/pages/MemoriesPage.tsx';
import type { EnterpriseAdminKnowledgeService } from '../src/services/knowledgeService.ts';
import type { EnterpriseAdminMemoryService } from '../src/services/memoryService.ts';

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
        spaceId: 'mspace-1', displayName: 'Team memory', spaceType: 'team', lifecycleStatus: 'active',
        ownerSubjectType: 'organization', ownerSubjectId: 'org-1',
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
      }],
      nextCursor: null,
      hasMore: false,
    })),
    retrieveSpace: vi.fn(async () => ({
      spaceId: 'mspace-1', displayName: 'Team memory', spaceType: 'team', lifecycleStatus: 'active',
      ownerSubjectType: 'organization', ownerSubjectId: 'org-1',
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
  it('loads spaces and records and opens record detail', async () => {
    render(<MemoriesPage service={memoryService()} locale="en-US" />);
    expect(await screen.findByText('Team memory')).toBeTruthy();
    expect(await screen.findByText('Deploy day')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Detail' }));
    expect(await screen.findByText('Deploy on Fridays')).toBeTruthy();
  });

  it('renders the empty state when the space has no memories', async () => {
    const service = memoryService({
      listMemories: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
    });
    render(<MemoriesPage service={service} locale="en-US" />);
    expect(await screen.findByText('Team memory')).toBeTruthy();
    expect(await screen.findByText('No memory records.')).toBeTruthy();
  });
});
