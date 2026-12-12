import type { SdkworkAppClient } from '@sdkwork/settings-app-sdk';
import {
  DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY,
  normalizeConsoleMenuVisibilityPolicy,
  type ConsoleMenuVisibilityErrorCode,
  type ConsoleMenuVisibilityPolicy,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  preferenceEntryItems,
  resolvePreferenceErrorStatus,
  WORKSPACE_PREFERENCE_NAMESPACE,
  type PersonalizationRequestOptions,
} from './enterpriseAdminPersonalizationService.ts';

export const MENU_VISIBILITY_PREFERENCE_KEY = 'menu-visibility';

export type { ConsoleMenuVisibilityErrorCode, ConsoleMenuVisibilityPolicy };
export type EnterpriseAdminMenuVisibilityErrorCode = ConsoleMenuVisibilityErrorCode;

export class EnterpriseAdminMenuVisibilityError extends Error {
  readonly code: ConsoleMenuVisibilityErrorCode;

  constructor(code: ConsoleMenuVisibilityErrorCode) {
    super(code);
    this.name = 'EnterpriseAdminMenuVisibilityError';
    this.code = code;
  }
}

export interface EnterpriseAdminMenuVisibilityService {
  retrieve(options?: PersonalizationRequestOptions): Promise<ConsoleMenuVisibilityPolicy>;
  save(policy: ConsoleMenuVisibilityPolicy, options?: PersonalizationRequestOptions): Promise<ConsoleMenuVisibilityPolicy>;
}

function cloneDefaultPolicy(): ConsoleMenuVisibilityPolicy {
  return { defaultVisibility: DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY.defaultVisibility };
}

/**
 * Persists the caller's menu-visibility policy through the generated
 * settings-app preferences entries (same channel as workspace preferences).
 * The value is presentation-only: it can hide or lock menu entries for the
 * current account, but it never grants page access — permissions from the
 * IAM session projection remain authoritative. A stored value that fails
 * validation is sanitized by the core normalizer (fail-closed to locked).
 */
export function createEnterpriseAdminMenuVisibilityService(
  preferences: Pick<SdkworkAppClient['settings']['preferences']['entries'], 'list' | 'update'>,
): EnterpriseAdminMenuVisibilityService {
  return {
    async retrieve(options) {
      try {
        // Same first-run contract as workspace preferences: read through the
        // namespace list (200 with an empty page) instead of the single-entry
        // retrieve (40401 when the account has never saved a preference).
        // An absent menu-visibility entry in that page is the locked default.
        const page = await preferences.list(WORKSPACE_PREFERENCE_NAMESPACE, undefined, {
          ...(options?.signal !== undefined ? { signal: options.signal } : {}),
          timeout: 15_000,
        });
        const items = preferenceEntryItems(page);
        if (items === undefined) throw new EnterpriseAdminMenuVisibilityError('VALIDATION');
        const item = items.find((entry) => isRecord(entry)
          && entry.namespace === WORKSPACE_PREFERENCE_NAMESPACE
          && entry.preferenceKey === MENU_VISIBILITY_PREFERENCE_KEY);
        if (item === undefined) return cloneDefaultPolicy();
        if (!isMenuVisibilityPreference(item)) throw new EnterpriseAdminMenuVisibilityError('VALIDATION');
        return normalizeConsoleMenuVisibilityPolicy(item.preferenceValue);
      } catch (error) {
        if (error instanceof EnterpriseAdminMenuVisibilityError) throw error;
        throw mapMenuVisibilityError(error);
      }
    },
    async save(policy, options) {
      const normalized = normalizeConsoleMenuVisibilityPolicy(policy);
      try {
        const result = await preferences.update(WORKSPACE_PREFERENCE_NAMESPACE, MENU_VISIBILITY_PREFERENCE_KEY, {
          value: { menuVisibility: normalized },
          valueType: 'object',
        }, {
          ...(options?.signal !== undefined ? { signal: options.signal } : {}),
          timeout: 15_000,
        });
        if (!isMenuVisibilityPreference(result)) throw new EnterpriseAdminMenuVisibilityError('VALIDATION');
        return normalizeConsoleMenuVisibilityPolicy(result.preferenceValue);
      } catch (error) {
        if (error instanceof EnterpriseAdminMenuVisibilityError) throw error;
        throw mapMenuVisibilityError(error);
      }
    },
  };
}

function isMenuVisibilityPreference(value: unknown): value is { preferenceValue: Record<string, unknown> } {
  return isRecord(value)
    && value.namespace === WORKSPACE_PREFERENCE_NAMESPACE
    && value.preferenceKey === MENU_VISIBILITY_PREFERENCE_KEY
    && isRecord(value.preferenceValue);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mapMenuVisibilityError(error: unknown): EnterpriseAdminMenuVisibilityError {
  const status = resolvePreferenceErrorStatus(error);
  if (status === 401 || status === 403) return new EnterpriseAdminMenuVisibilityError('PERMISSION');
  if (status === 400 || status === 404 || status === 409 || status === 422) return new EnterpriseAdminMenuVisibilityError('VALIDATION');
  if (status !== undefined) return new EnterpriseAdminMenuVisibilityError('SERVER');
  return new EnterpriseAdminMenuVisibilityError('NETWORK');
}
