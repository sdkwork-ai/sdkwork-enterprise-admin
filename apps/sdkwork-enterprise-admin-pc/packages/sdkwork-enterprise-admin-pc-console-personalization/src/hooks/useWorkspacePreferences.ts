import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConsolePageId,
  WorkspacePreferenceController,
  WorkspacePreferenceErrorCode,
  WorkspacePreferenceStatus,
  WorkspacePreferences,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  defaultWorkspacePreferences,
  EnterpriseAdminPersonalizationError,
  recordWorkspaceVisit,
  type EnterpriseAdminPersonalizationService,
} from '../services/enterpriseAdminPersonalizationService.ts';

export type { WorkspacePreferenceController, WorkspacePreferenceStatus } from '@sdkwork/enterprise-admin-pc-core';

export function useWorkspacePreferences(
  service: EnterpriseAdminPersonalizationService | null,
  revision: string,
  enabled: boolean,
): WorkspacePreferenceController {
  const [status, setStatus] = useState<WorkspacePreferenceStatus>('loading');
  const [errorCode, setErrorCode] = useState<WorkspacePreferenceErrorCode | null>(null);
  const [preferences, setPreferences] = useState<WorkspacePreferences>(defaultWorkspacePreferences);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  const preferencesRef = useRef(preferences);
  const mutations = useRef<Promise<void>>(Promise.resolve());
  const loads = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);

  useEffect(() => {
    const currentGeneration = ++generation.current;
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    preferencesRef.current = defaultWorkspacePreferences;
    pending.current = 0;
    setPreferences(defaultWorkspacePreferences);
    setStatus('loading');
    setErrorCode(null);
    setSaving(false);
    const pendingMutations = mutations.current;
    loads.current = pendingMutations.then(async () => {
      if (!enabled || service === null) {
        if (currentGeneration === generation.current) {
          setErrorCode(!enabled ? 'PERMISSION' : 'UNAVAILABLE');
          setStatus('error');
        }
        return;
      }
      try {
        const loaded = await service.retrieve({ signal: controller.signal });
        if (currentGeneration !== generation.current) return;
        preferencesRef.current = loaded;
        setPreferences(loaded);
        setStatus('ready');
      } catch (error) {
        if (currentGeneration !== generation.current) return;
        setErrorCode(toErrorCode(error));
        setStatus('error');
      }
    });
    return () => {
      if (currentGeneration === generation.current) generation.current += 1;
      controller.abort();
    };
  }, [attempt, enabled, revision, service]);

  const update = useCallback((updater: (current: WorkspacePreferences) => WorkspacePreferences): Promise<boolean> => {
    if (!enabled || service === null || status !== 'ready') return Promise.resolve(false);
    const currentGeneration = generation.current;
    pending.current += 1;
    setSaving(true);
    setErrorCode(null);
    const operation = mutations.current.then(async () => {
      if (currentGeneration !== generation.current) return false;
      const previous = preferencesRef.current;
      const next = updater(previous);
      preferencesRef.current = next;
      setPreferences(next);
      try {
        const saved = await service.save(next, loadController.current?.signal === undefined ? {} : { signal: loadController.current.signal });
        if (currentGeneration !== generation.current) return false;
        preferencesRef.current = saved;
        setPreferences(saved);
        return true;
      } catch (error) {
        if (currentGeneration !== generation.current) return false;
        preferencesRef.current = previous;
        setPreferences(previous);
        setErrorCode(toErrorCode(error));
        return false;
      }
    }).finally(() => {
      if (currentGeneration === generation.current) {
        pending.current = Math.max(0, pending.current - 1);
        if (pending.current === 0) setSaving(false);
      }
    });
    mutations.current = operation.then(() => undefined);
    return operation;
  }, [enabled, service, status]);

  const recordVisit = useCallback((pageId: ConsolePageId): void => {
    void update((current) => recordWorkspaceVisit(current, pageId, new Date().toISOString()));
  }, [update]);

  return { status, errorCode, preferences, saving, retry: () => setAttempt((value) => value + 1), update, recordVisit };
}

function toErrorCode(error: unknown): WorkspacePreferenceErrorCode {
  return error instanceof EnterpriseAdminPersonalizationError ? error.code : 'NETWORK';
}
