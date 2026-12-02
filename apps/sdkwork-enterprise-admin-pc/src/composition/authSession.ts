import { z } from 'zod';
import type { SdkworkAppbasePcAuthSessionBridgeSession } from '@sdkwork/auth-runtime-pc-react';
import { assertIamSessionLoginScope } from '@sdkwork/auth-runtime-pc-react';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';

export const ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY = 'sdkwork.enterprise-admin.authSession.v1';
export const ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
export const ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE = 'ORGANIZATION' as const;

const tokenSchema = z.string().trim().min(1);

const contextSchema = z.object({
  appId: z.string(),
  authLevel: z.enum(['anonymous', 'password', 'mfa', 'system']),
  dataScope: z.array(z.string()),
  deploymentMode: z.enum(['saas', 'local', 'private']),
  environment: z.enum(['dev', 'test', 'prod']),
  loginScope: z.enum(['TENANT', 'ORGANIZATION']).optional(),
  organizationId: z.string().optional(),
  permissionScope: z.array(z.string()),
  sessionId: z.string(),
  standardRoleCodes: z.array(z.string()).optional(),
  tenantId: z.string(),
  userId: z.string(),
  userSurface: z.object({ app: z.boolean(), organizationMember: z.boolean() }).optional(),
}).passthrough();

const sessionSchema = z.object({
  accessToken: tokenSchema,
  authToken: tokenSchema,
  context: contextSchema.optional(),
  expiresAt: z.union([z.number(), z.string()]).optional(),
  refreshToken: z.string().optional(),
  retentionExpiresAt: z.number().int().positive().optional(),
  sessionId: z.string().optional(),
  user: z.unknown().optional(),
}).passthrough();

type AuthSession = z.infer<typeof sessionSchema>;

interface AuthSessionStorage {
  getItem(key: string): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
}

interface EnterpriseAdminAuthSessionStoreOptions {
  now?: () => number;
  storage?: AuthSessionStorage;
}

export function createEnterpriseAdminAuthSessionStore(options: EnterpriseAdminAuthSessionStoreOptions = {}) {
  const storage = options.storage ?? createBrowserAuthSessionStorage();
  const now = options.now ?? Date.now;
  const clear = (): void => {
    try {
      storage.removeItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
    } finally {
      sessionTokenManager.clearTokens();
    }
  };

  return {
    clear,
    clearSession: clear,
    commitSession(session: SdkworkAppbasePcAuthSessionBridgeSession): void {
      const parsed = sessionSchema.safeParse(session);
      if (!parsed.success) {
        clear();
        throw new Error('A complete dual-token IAM session is required.');
      }
      const current = parsed.data;
      const expiresAt = toTimestamp(current.expiresAt);
      if (current.expiresAt !== undefined && expiresAt === undefined) {
        clear();
        throw new Error('The IAM session expiry is invalid.');
      }
      if (expiresAt !== undefined && expiresAt <= now()) {
        clear();
        throw new Error('The IAM session has expired.');
      }
      // The canonical IAM runtime persists tokens before AppContext
      // (`createIamRuntime` calls `tokenStore.set` with the token-only session,
      // then writes the context store). A token-only commit therefore cannot
      // carry a login scope. The organization policy is enforced once, by the
      // `iam-service` `requiredLoginScope` gate, before any commit happens; this
      // store only re-checks a *complete* session so a stray TENANT commit can
      // never be persisted.
      if (current.context !== undefined) {
        try {
          assertIamSessionLoginScope(current.context, ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE);
        } catch (reason) {
          clear();
          throw reason;
        }
      }

      const previous = readStoredSession(storage);
      const sessionId = current.sessionId ?? current.context?.sessionId;
      const previousSessionId = previous?.sessionId ?? previous?.context?.sessionId;
      const retentionExpiresAt = sessionId !== undefined
        && sessionId === previousSessionId
        && previous?.accessToken === current.accessToken
        && previous?.authToken === current.authToken
        && previous?.refreshToken === current.refreshToken
        ? previous.retentionExpiresAt ?? now() + ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS
        : now() + ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS;
      if (retentionExpiresAt <= now()) {
        clear();
        throw new Error('The retained IAM session has expired.');
      }

      storage.setItem(
        ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY,
        JSON.stringify({ ...current, retentionExpiresAt }),
      );
    },
    readSession(): SdkworkAppbasePcAuthSessionBridgeSession | null {
      const raw = storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
      if (raw === null) return null;
      const parsed = sessionSchema.safeParse(parseStoredValue(raw));
      if (!parsed.success) {
        clear();
        return null;
      }
      const session = parsed.data;
      const expiresAt = toTimestamp(session.expiresAt);
      const expired = (session.expiresAt !== undefined && expiresAt === undefined)
        || (expiresAt !== undefined && expiresAt <= now())
        || session.retentionExpiresAt === undefined
        || session.retentionExpiresAt <= now();
      if (expired) {
        clear();
        return null;
      }
      // A session persisted between the token-only and AppContext commits has
      // no login scope yet; it is not a policy violation. Complete sessions are
      // still checked so a stray TENANT session never becomes authenticated.
      if (session.context !== undefined) {
        try {
          assertIamSessionLoginScope(session.context, ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE);
        } catch {
          clear();
          return null;
        }
      }

      sessionTokenManager.setTokens({
        accessToken: session.accessToken,
        authToken: session.authToken,
        ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
        ...(expiresAt === undefined ? {} : { expiresAt }),
      });
      return toAuthSession(session);
    },
  };
}

function readStoredSession(storage: AuthSessionStorage): AuthSession | null {
  const raw = storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
  if (raw === null) return null;
  const parsed = sessionSchema.safeParse(parseStoredValue(raw));
  return parsed.success ? parsed.data : null;
}

function toAuthSession(session: AuthSession): SdkworkAppbasePcAuthSessionBridgeSession {
  const context = session.context;
  return {
    accessToken: session.accessToken,
    authToken: session.authToken,
    ...(context === undefined ? {} : {
      context: {
        appId: context.appId,
        authLevel: context.authLevel,
        dataScope: context.dataScope,
        deploymentMode: context.deploymentMode,
        environment: context.environment,
        ...(context.loginScope === undefined ? {} : { loginScope: context.loginScope }),
        ...(context.organizationId === undefined ? {} : { organizationId: context.organizationId }),
        permissionScope: context.permissionScope,
        sessionId: context.sessionId,
        ...(context.standardRoleCodes === undefined ? {} : { standardRoleCodes: context.standardRoleCodes }),
        tenantId: context.tenantId,
        userId: context.userId,
        ...(context.userSurface === undefined ? {} : { userSurface: context.userSurface }),
      },
    }),
    ...(session.expiresAt === undefined ? {} : { expiresAt: session.expiresAt }),
    ...(session.refreshToken === undefined ? {} : { refreshToken: session.refreshToken }),
    ...(session.sessionId === undefined ? {} : { sessionId: session.sessionId }),
    ...(session.user === undefined ? {} : { user: session.user }),
  };
}

function parseStoredValue(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function toTimestamp(value: number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const numeric = typeof value === 'number' ? value : Number(value);
  const timestamp = Number.isFinite(numeric) ? numeric : typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(timestamp)) return undefined;
  return timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp;
}

function createBrowserAuthSessionStorage(): AuthSessionStorage {
  const memory = new Map<string, string>();
  try {
    const storage = window.localStorage;
    storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
    return storage;
  } catch {
    return {
      getItem: (key) => memory.get(key) ?? null,
      removeItem: (key) => { memory.delete(key); },
      setItem: (key, value) => { memory.set(key, value); },
    };
  }
}
