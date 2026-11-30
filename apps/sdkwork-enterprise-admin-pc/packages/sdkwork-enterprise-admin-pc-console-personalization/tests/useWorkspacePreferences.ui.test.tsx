// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkspacePreferences } from '@sdkwork/enterprise-admin-pc-core';
import { useWorkspacePreferences } from '../src/hooks/useWorkspacePreferences.ts';
import {
  defaultWorkspacePreferences,
  EnterpriseAdminPersonalizationError,
  type EnterpriseAdminPersonalizationService,
} from '../src/services/enterpriseAdminPersonalizationService.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createService(initial: WorkspacePreferences = defaultWorkspacePreferences): EnterpriseAdminPersonalizationService {
  return {
    retrieve: vi.fn(async () => initial),
    save: vi.fn(async (value) => value),
  };
}

describe('useWorkspacePreferences', () => {
  it('serializes overlapping mutations so later saves retain earlier changes', async () => {
    const firstSave = deferred<WorkspacePreferences>();
    const service = createService();
    vi.mocked(service.save).mockReturnValueOnce(firstSave.promise);
    const { result } = renderHook(() => useWorkspacePreferences(service, 'one', true));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => {
      first = result.current.update((current) => ({ ...current, density: 'compact' }));
      second = result.current.update((current) => ({ ...current, favoritePages: ['roles'] }));
    });
    await waitFor(() => expect(service.save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(service.save).mock.calls[0]?.[0].density).toBe('compact');

    await act(async () => {
      firstSave.resolve({ ...defaultWorkspacePreferences, density: 'compact' });
      expect(await first).toBe(true);
    });
    await waitFor(() => expect(service.save).toHaveBeenCalledTimes(2));
    expect(vi.mocked(service.save).mock.calls[1]?.[0]).toEqual({
      density: 'compact',
      favoritePages: ['roles'],
      recentPages: [],
    });
    await act(async () => { expect(await second).toBe(true); });
    expect(result.current.saving).toBe(false);
  });

  it('rolls back an optimistic change after a failed save', async () => {
    const service = createService({ ...defaultWorkspacePreferences, density: 'compact' });
    vi.mocked(service.save).mockRejectedValueOnce(new EnterpriseAdminPersonalizationError('SERVER'));
    const { result } = renderHook(() => useWorkspacePreferences(service, 'one', true));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      expect(await result.current.update((current) => ({ ...current, density: 'comfortable' }))).toBe(false);
    });

    expect(result.current.preferences.density).toBe('compact');
    expect(result.current.errorCode).toBe('SERVER');
    expect(result.current.saving).toBe(false);
  });

  it('does not load or mutate preferences without iam:self', async () => {
    const service = createService();
    const { result } = renderHook(() => useWorkspacePreferences(service, 'one', false));
    await waitFor(() => expect(result.current.errorCode).toBe('PERMISSION'));
    expect(service.retrieve).not.toHaveBeenCalled();
    expect(await result.current.update((current) => current)).toBe(false);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('aborts the old session and ignores its late response after a revision change', async () => {
    const previous = deferred<WorkspacePreferences>();
    const nextPreferences: WorkspacePreferences = { ...defaultWorkspacePreferences, favoritePages: ['roles'] };
    const retrieve = vi.fn<EnterpriseAdminPersonalizationService['retrieve']>()
      .mockReturnValueOnce(previous.promise)
      .mockResolvedValueOnce(nextPreferences);
    const service = { retrieve, save: vi.fn(async (value: WorkspacePreferences) => value) };
    const { result, rerender } = renderHook(
      ({ revision }) => useWorkspacePreferences(service, revision, true),
      { initialProps: { revision: 'one' } },
    );
    await waitFor(() => expect(retrieve).toHaveBeenCalledTimes(1));
    const signal = retrieve.mock.calls[0]?.[0]?.signal;
    expect(signal?.aborted).toBe(false);

    rerender({ revision: 'two' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(signal?.aborted).toBe(true);
    expect(result.current.preferences).toEqual(nextPreferences);

    await act(async () => { previous.resolve({ ...defaultWorkspacePreferences, density: 'compact' }); });
    expect(result.current.preferences).toEqual(nextPreferences);
  });

  it('finishes an old generation save before reading a new revision', async () => {
    const save = deferred<WorkspacePreferences>();
    const nextPreferences: WorkspacePreferences = { ...defaultWorkspacePreferences, density: 'compact' };
    const service: EnterpriseAdminPersonalizationService = {
      retrieve: vi.fn()
        .mockResolvedValueOnce(defaultWorkspacePreferences)
        .mockResolvedValueOnce(nextPreferences),
      save: vi.fn(async (value: WorkspacePreferences) => value),
    };
    vi.mocked(service.save).mockReturnValueOnce(save.promise);
    const { result, rerender } = renderHook(
      ({ revision }) => useWorkspacePreferences(service, revision, true),
      { initialProps: { revision: 'one' } },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let mutation!: Promise<boolean>;
    act(() => {
      mutation = result.current.update((current) => ({ ...current, favoritePages: ['roles'] }));
    });
    await waitFor(() => expect(service.save).toHaveBeenCalledTimes(1));

    rerender({ revision: 'two' });
    expect(service.retrieve).toHaveBeenCalledTimes(1);

    await act(async () => {
      save.resolve({ ...defaultWorkspacePreferences, favoritePages: ['roles'] });
      expect(await mutation).toBe(false);
    });
    await waitFor(() => expect(service.retrieve).toHaveBeenCalledTimes(2));
    expect(result.current.preferences).toEqual(nextPreferences);
  });

  it('records recent visits through the same mutation queue', async () => {
    const service = createService();
    const { result } = renderHook(() => useWorkspacePreferences(service, 'one', true));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.recordVisit('roles');
      result.current.recordVisit('agents');
    });

    await waitFor(() => expect(service.save).toHaveBeenCalledTimes(2));
    expect(result.current.preferences.recentPages.map((entry) => entry.pageId)).toEqual(['agents', 'roles']);
    expect(Number.isFinite(Date.parse(result.current.preferences.recentPages[0]!.visitedAt))).toBe(true);
  });
});
