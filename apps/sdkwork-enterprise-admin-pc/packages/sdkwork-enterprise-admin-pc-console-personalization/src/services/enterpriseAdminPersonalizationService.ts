import type { SdkworkAppClient } from '@sdkwork/settings-app-sdk';
import { isConsolePageAuthorized, type ConsoleAuthorizationProjection } from '@sdkwork/enterprise-admin-pc-core/authorization';
import { isConsolePageId, type ConsolePageId } from '@sdkwork/enterprise-admin-pc-core/navigation';
import type { WorkspacePreferences } from '@sdkwork/enterprise-admin-pc-core/workspacePreferences';
export type { WorkspaceDensity, WorkspacePreferences, WorkspaceRecentPage } from '@sdkwork/enterprise-admin-pc-core/workspacePreferences';

export const WORKSPACE_PREFERENCE_NAMESPACE = 'enterprise-admin';
export const WORKSPACE_PREFERENCE_KEY = 'workspace';
const RECENT_PAGE_LIMIT = 8;
const FAVORITE_PAGE_LIMIT = 12;

export interface PersonalizationRequestOptions {
  readonly signal?: AbortSignal;
}
export interface EnterpriseAdminPersonalizationService {
  retrieve(options?: PersonalizationRequestOptions): Promise<WorkspacePreferences>;
  save(preferences: WorkspacePreferences, options?: PersonalizationRequestOptions): Promise<WorkspacePreferences>;
}
export type EnterpriseAdminPersonalizationErrorCode = 'UNAVAILABLE' | 'NETWORK' | 'SERVER' | 'VALIDATION' | 'PERMISSION';

export class EnterpriseAdminPersonalizationError extends Error {
  readonly code: EnterpriseAdminPersonalizationErrorCode;

  constructor(code: EnterpriseAdminPersonalizationErrorCode) {
    super(code);
    this.name = 'EnterpriseAdminPersonalizationError';
    this.code = code;
  }
}

export const defaultWorkspacePreferences: WorkspacePreferences = {
  favoritePages: [],
  recentPages: [],
  density: 'comfortable',
};

export function createEnterpriseAdminPersonalizationService(
  preferences: Pick<SdkworkAppClient['settings']['preferences']['entries'], 'retrieve' | 'update'>,
): EnterpriseAdminPersonalizationService {
  return {
    async retrieve(options) {
      try {
        const item = await preferences.retrieve(WORKSPACE_PREFERENCE_NAMESPACE, WORKSPACE_PREFERENCE_KEY, {
          ...(options?.signal !== undefined ? { signal: options.signal } : {}),
          timeout: 15_000,
        });
        if (!isWorkspacePreference(item)) throw new EnterpriseAdminPersonalizationError('VALIDATION');
        return normalizeWorkspacePreferences(item.preferenceValue);
      } catch (error) {
        if (preferenceErrorStatus(error) === 404) return defaultWorkspacePreferences;
        throw mapPreferenceError(error);
      }
    },
    async save(value, options) {
      const normalized = normalizeWorkspacePreferences(value);
      try {
        const result = await preferences.update(WORKSPACE_PREFERENCE_NAMESPACE, WORKSPACE_PREFERENCE_KEY, {
          value: { preferences: normalized },
          valueType: 'object',
        }, {
          ...(options?.signal !== undefined ? { signal: options.signal } : {}),
          timeout: 15_000,
        });
        if (!isWorkspacePreference(result)) throw new EnterpriseAdminPersonalizationError('VALIDATION');
        return normalizeWorkspacePreferences(result.preferenceValue);
      } catch (error) {
        if (error instanceof EnterpriseAdminPersonalizationError) throw error;
        throw mapPreferenceError(error);
      }
    },
  };
}

export function normalizeWorkspacePreferences(value: unknown): WorkspacePreferences {
  if (!isRecord(value)) return defaultWorkspacePreferences;
  const preferences = isRecord(value.preferences) ? value.preferences : value;
  const favoritePages = normalizePageIds(preferences.favoritePages).slice(0, FAVORITE_PAGE_LIMIT);
  const recentPages = Array.isArray(preferences.recentPages)
    ? preferences.recentPages.flatMap((entry) => {
        if (!isRecord(entry) || typeof entry.pageId !== 'string' || !isConsolePageId(entry.pageId) || typeof entry.visitedAt !== 'string') return [];
        const visitedAt = Date.parse(entry.visitedAt);
        return Number.isFinite(visitedAt) ? [{ pageId: entry.pageId, visitedAt: new Date(visitedAt).toISOString() }] : [];
      }).filter((entry, index, entries) => entries.findIndex((candidate) => candidate.pageId === entry.pageId) === index).slice(0, RECENT_PAGE_LIMIT)
    : [];
  return {
    favoritePages,
    recentPages,
    density: preferences.density === 'compact' ? 'compact' : 'comfortable',
  };
}

export function projectWorkspacePreferences(
  preferences: WorkspacePreferences,
  authorization: ConsoleAuthorizationProjection,
): WorkspacePreferences {
  const allowed = (pageId: ConsolePageId): boolean => isConsolePageAuthorized(authorization, pageId);
  return {
    ...preferences,
    favoritePages: preferences.favoritePages.filter((pageId) => allowed(pageId)),
    recentPages: preferences.recentPages.filter((entry) => allowed(entry.pageId)),
  };
}

export function recordWorkspaceVisit(preferences: WorkspacePreferences, pageId: ConsolePageId, visitedAt: string): WorkspacePreferences {
  if (pageId === 'workspace') return preferences;
  return normalizeWorkspacePreferences({
    ...preferences,
    recentPages: [{ pageId, visitedAt }, ...preferences.recentPages.filter((entry) => entry.pageId !== pageId)],
  });
}

function normalizePageIds(value: unknown): ConsolePageId[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry, index, entries): entry is ConsolePageId =>
    typeof entry === 'string' && isConsolePageId(entry) && entries.indexOf(entry) === index,
  );
}

function isWorkspacePreference(value: unknown): value is { preferenceValue: Record<string, unknown> } {
  return isRecord(value)
    && value.namespace === WORKSPACE_PREFERENCE_NAMESPACE
    && value.preferenceKey === WORKSPACE_PREFERENCE_KEY
    && isRecord(value.preferenceValue);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function preferenceErrorStatus(error: unknown): number | undefined {
  if (!isRecord(error)) return undefined;
  if (typeof error.status === 'number') return error.status;
  if (typeof error.httpStatus === 'number') return error.httpStatus;
  if (isRecord(error.problem) && typeof error.problem.status === 'number') return error.problem.status;
  return undefined;
}

function mapPreferenceError(error: unknown): EnterpriseAdminPersonalizationError {
  const status = preferenceErrorStatus(error);
  if (status === 401 || status === 403) return new EnterpriseAdminPersonalizationError('PERMISSION');
  if (status === 400 || status === 404 || status === 409 || status === 422) return new EnterpriseAdminPersonalizationError('VALIDATION');
  if (status !== undefined) return new EnterpriseAdminPersonalizationError('SERVER');
  return new EnterpriseAdminPersonalizationError('NETWORK');
}
