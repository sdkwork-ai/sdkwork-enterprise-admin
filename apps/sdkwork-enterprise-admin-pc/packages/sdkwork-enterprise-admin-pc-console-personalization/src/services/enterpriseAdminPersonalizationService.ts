import type { SdkworkAppClient } from '@sdkwork/settings-app-sdk';
import { CONSOLE_MENU_HIDDEN_PAGE_IDS, isConsolePageAuthorized, type ConsoleAuthorizationProjection } from '@sdkwork/enterprise-admin-pc-core/authorization';
import { resolveConsolePageId, type ConsolePageId } from '@sdkwork/enterprise-admin-pc-core/navigation';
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
  preferences: Pick<SdkworkAppClient['settings']['preferences']['entries'], 'list' | 'update'>,
): EnterpriseAdminPersonalizationService {
  return {
    async retrieve(options) {
      try {
        // Read through the namespace list, not the single-entry retrieve:
        // `preferences.entries.retrieve` answers 40401 "user preference was
        // not found" for every first-run account that has never saved a
        // preference (reported via the cloud gateway, operation
        // `preferences.entries.retrieve`), while the list answers 200 with
        // an empty `items` page. An absent workspace entry in that page is
        // the defaults, not an error.
        const page = await preferences.list(WORKSPACE_PREFERENCE_NAMESPACE, undefined, {
          ...(options?.signal !== undefined ? { signal: options.signal } : {}),
          timeout: 15_000,
        });
        const item = findPreferenceEntry(page, WORKSPACE_PREFERENCE_NAMESPACE, WORKSPACE_PREFERENCE_KEY);
        if (item === undefined) return defaultWorkspacePreferences;
        if (!isWorkspacePreference(item)) throw new EnterpriseAdminPersonalizationError('VALIDATION');
        return normalizeWorkspacePreferences(item.preferenceValue);
      } catch (error) {
        if (error instanceof EnterpriseAdminPersonalizationError) throw error;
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
        if (!isRecord(entry) || typeof entry.pageId !== 'string' || typeof entry.visitedAt !== 'string') return [];
        const pageId = resolveConsolePageId(entry.pageId);
        if (pageId === null) return [];
        const visitedAt = Date.parse(entry.visitedAt);
        return Number.isFinite(visitedAt) ? [{ pageId, visitedAt: new Date(visitedAt).toISOString() }] : [];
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
  const allowed = (pageId: ConsolePageId): boolean => !CONSOLE_MENU_HIDDEN_PAGE_IDS.has(pageId) && isConsolePageAuthorized(authorization, pageId);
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
  const normalized: ConsolePageId[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const pageId = resolveConsolePageId(entry);
    if (pageId !== null && !normalized.includes(pageId)) normalized.push(pageId);
  }
  return normalized;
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

/** Returns the unwrapped `items` of a preferences list page, or `undefined` when the page shape is malformed. */
export function preferenceEntryItems(page: unknown): readonly unknown[] | undefined {
  return isRecord(page) && Array.isArray(page.items) ? page.items : undefined;
}

function findPreferenceEntry(page: unknown, namespace: string, key: string): unknown {
  const items = preferenceEntryItems(page);
  if (items === undefined) throw new EnterpriseAdminPersonalizationError('VALIDATION');
  return items.find((entry) => isRecord(entry) && entry.namespace === namespace && entry.preferenceKey === key);
}

const ERROR_NAME_STATUSES: Readonly<Record<string, number>> = {
  NotFoundError: 404,
  AuthenticationError: 401,
  TokenExpiredError: 401,
  TokenInvalidError: 401,
  ForbiddenError: 403,
  ValidationError: 400,
  ConflictError: 409,
  RateLimitError: 429,
  ServerError: 500,
  BadGatewayError: 502,
  ServiceUnavailableError: 503,
  GatewayTimeoutError: 504,
};

const ERROR_CODE_STATUSES: Readonly<Record<string, number>> = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  TOKEN_EXPIRED: 401,
  TOKEN_INVALID: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMIT: 429,
  SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
};

function statusFromCode(code: unknown): number | undefined {
  if (typeof code === 'string') return ERROR_CODE_STATUSES[code];
  // Gateway problem codes are the HTTP status times 100 plus a sequence
  // digit (40401, 40101, 40301, 50001, ...); legacy result codes carry the
  // bare HTTP status (404).
  if (typeof code === 'number' && Number.isInteger(code) && code >= 400 && code <= 599) {
    return code;
  }
  if (typeof code === 'number' && Number.isInteger(code) && code >= 10_000 && code <= 59_999) {
    return Math.floor(code / 100);
  }
  return undefined;
}

function statusFromRecord(record: Record<string, unknown>): number | undefined {
  for (const field of ['status', 'httpStatus', 'statusCode'] as const) {
    const value = record[field];
    if (typeof value === 'number') return value;
  }
  const fromCode = statusFromCode(record.code);
  if (fromCode !== undefined) return fromCode;
  if (typeof record.name === 'string') return ERROR_NAME_STATUSES[record.name];
  return undefined;
}

/**
 * Resolves the HTTP status of a generated-SDK failure across the shapes the
 * cloud gateway can surface it in: a plain `{status}` test fake, the SDK
 * `SdkError` family (`httpStatus`, string `code` such as `NOT_FOUND`, class
 * `name` such as `NotFoundError`), and the gateway `ProblemDetail` body
 * carried on `error.problem` (`status` plus numeric `code` such as 40401).
 */
export function resolvePreferenceErrorStatus(error: unknown): number | undefined {
  if (!isRecord(error)) return undefined;
  const direct = statusFromRecord(error);
  if (direct !== undefined) return direct;
  return isRecord(error.problem) ? statusFromRecord(error.problem) : undefined;
}

function mapPreferenceError(error: unknown): EnterpriseAdminPersonalizationError {
  const status = resolvePreferenceErrorStatus(error);
  if (status === 401 || status === 403) return new EnterpriseAdminPersonalizationError('PERMISSION');
  if (status === 400 || status === 404 || status === 409 || status === 422) return new EnterpriseAdminPersonalizationError('VALIDATION');
  if (status !== undefined) return new EnterpriseAdminPersonalizationError('SERVER');
  return new EnterpriseAdminPersonalizationError('NETWORK');
}
