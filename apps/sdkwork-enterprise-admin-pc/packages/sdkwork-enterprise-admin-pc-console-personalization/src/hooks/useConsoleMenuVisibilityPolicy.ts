import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY,
  type ConsoleMenuVisibilityController,
  type ConsoleMenuVisibilityErrorCode,
  type ConsoleMenuVisibilityPolicy,
  type ConsoleMenuVisibilityStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminMenuVisibilityError,
  type EnterpriseAdminMenuVisibilityService,
} from '../services/enterpriseAdminMenuVisibilityService.ts';

export type { ConsoleMenuVisibilityController, ConsoleMenuVisibilityStatus };

function cloneDefaultPolicy(): ConsoleMenuVisibilityPolicy {
  return { defaultVisibility: DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY.defaultVisibility };
}

/**
 * Loads and edits the caller's menu-visibility policy. Loading is
 * fail-closed: while loading or on error the controller reports the default
 * (locked-visible) policy so menus never flash hidden or granted.
 */
export function useConsoleMenuVisibilityPolicy(
  service: EnterpriseAdminMenuVisibilityService | null,
  revision: string,
  enabled: boolean,
): ConsoleMenuVisibilityController {
  const [status, setStatus] = useState<ConsoleMenuVisibilityStatus>('loading');
  const [errorCode, setErrorCode] = useState<ConsoleMenuVisibilityErrorCode | null>(null);
  const [policy, setPolicy] = useState<ConsoleMenuVisibilityPolicy>(cloneDefaultPolicy);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const policyRef = useRef(policy);
  const mutations = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const currentGeneration = ++generation.current;
    policyRef.current = cloneDefaultPolicy();
    setPolicy(policyRef.current);
    setStatus('loading');
    setErrorCode(null);
    mutations.current.then(async () => {
      if (!enabled || service === null) {
        if (currentGeneration === generation.current) {
          setErrorCode(!enabled ? 'PERMISSION' : 'UNAVAILABLE');
          setStatus('error');
        }
        return;
      }
      try {
        const loaded = await service.retrieve();
        if (currentGeneration !== generation.current) return;
        policyRef.current = loaded;
        setPolicy(loaded);
        setStatus('ready');
      } catch (error) {
        if (currentGeneration !== generation.current) return;
        setErrorCode(toErrorCode(error));
        setStatus('error');
      }
    });
    return () => {
      if (currentGeneration === generation.current) generation.current += 1;
    };
  }, [attempt, enabled, revision, service]);

  const update = useCallback((nextPolicy: ConsoleMenuVisibilityPolicy): Promise<boolean> => {
    if (!enabled || service === null || status !== 'ready') return Promise.resolve(false);
    const currentGeneration = generation.current;
    setSaving(true);
    setErrorCode(null);
    const operation = mutations.current.then(async () => {
      if (currentGeneration !== generation.current) return false;
      const previous = policyRef.current;
      policyRef.current = nextPolicy;
      setPolicy(nextPolicy);
      try {
        const saved = await service.save(nextPolicy);
        if (currentGeneration !== generation.current) return false;
        policyRef.current = saved;
        setPolicy(saved);
        return true;
      } catch (error) {
        if (currentGeneration !== generation.current) return false;
        policyRef.current = previous;
        setPolicy(previous);
        setErrorCode(toErrorCode(error));
        return false;
      }
    }).finally(() => {
      if (currentGeneration === generation.current) setSaving(false);
    });
    mutations.current = operation.then(() => undefined);
    return operation;
  }, [enabled, service, status]);

  return {
    status,
    errorCode,
    policy,
    saving,
    retry: () => setAttempt((value) => value + 1),
    update,
  };
}

function toErrorCode(error: unknown): ConsoleMenuVisibilityErrorCode {
  return error instanceof EnterpriseAdminMenuVisibilityError ? error.code : 'NETWORK';
}
