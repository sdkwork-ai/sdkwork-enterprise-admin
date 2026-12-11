// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  return {
    listSpaces: vi.fn(async () => ({
      items: [{ id: 'space-1', name: 'Support KB', description: 'Help articles', status: 'active' as const, okfBundleInitialized: true }],
      nextCursor: null,
      hasMore: false,
    })),
    listSpaceMembers: vi.fn(async () => ({
      items: [{ subjectType: 'user', subjectId: 'user-1', role: 'editor', inherited: false }],
      nextCursor: null,
      hasMore: false,
    })),
    listSources: vi.fn(async () => ({
      items: [{ id: 'source-1', spaceId: 'space-1', sourceType: 'upload' as const, provider: null }],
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
  it('loads spaces and shows members and sources for the selected space', async () => {
    render(<KnowledgeBasesPage service={knowledgeService()} locale="en-US" />);
    expect(await screen.findByText('Support KB')).toBeTruthy();
    expect(await screen.findByText('user-1')).toBeTruthy();
    expect((await screen.findAllByText('upload')).length).toBeGreaterThan(0);
  });

  it('loads additional space members with the returned cursor', async () => {
    const listSpaceMembers = vi.fn()
      .mockResolvedValueOnce({
        items: [{ subjectType: 'user', subjectId: 'user-1', role: 'editor', inherited: false }],
        nextCursor: 'member-cursor', hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [{ subjectType: 'user', subjectId: 'user-2', role: 'viewer', inherited: false }],
        nextCursor: null, hasMore: false,
      });
    render(<KnowledgeBasesPage service={knowledgeService({ listSpaceMembers })} locale="en-US" />);
    expect(await screen.findByText('user-1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('user-2')).toBeTruthy();
    expect(listSpaceMembers).toHaveBeenLastCalledWith('space-1', { cursor: 'member-cursor', pageSize: 20 });
  });

  it('does not misrepresent the global source page as a selected-space inventory', async () => {
    const service = knowledgeService({
      listSources: vi.fn(async () => ({
        items: [{ id: 'source-2', spaceId: 'space-2', sourceType: 'url' as const, provider: null }],
        nextCursor: null,
        hasMore: false,
      })),
    });
    render(<KnowledgeBasesPage service={service} locale="en-US" />);
    expect(await screen.findByText('space-2')).toBeTruthy();
    expect(screen.getByText(/Global most recently loaded source page/u)).toBeTruthy();
    expect(screen.queryByText('No sources in the loaded page.')).toBeNull();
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
        items: [{ id: 'space-1', name: 'Support KB', description: null, status: 'active' as const, okfBundleInitialized: false }],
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
