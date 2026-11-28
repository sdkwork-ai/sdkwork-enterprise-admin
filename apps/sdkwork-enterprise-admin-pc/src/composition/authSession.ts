import { z } from 'zod';
import type { SdkworkAppbasePcAuthSessionBridgeSession } from '@sdkwork/auth-runtime-pc-react';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';

export const ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY = 'sdkwork.enterprise-admin.authSession.v1';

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
  accessToken: z.string().optional(),
  authToken: z.string().optional(),
  context: contextSchema.optional(),
  expiresAt: z.union([z.number(), z.string()]).optional(),
  refreshToken: z.string().optional(),
  sessionId: z.string().optional(),
  user: z.unknown().optional(),
}).passthrough();

interface AuthSessionStorage {
  getItem(key: string): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
}

export function createEnterpriseAdminAuthSessionStore(options: { storage?: AuthSessionStorage } = {}) {
  const storage = options.storage ?? createBrowserAuthSessionStorage();
  const clear = (): void => {
    storage.removeItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
    sessionTokenManager.clearTokens();
  };

  return {
    clear,
    clearSession: clear,
    commitSession(session: SdkworkAppbasePcAuthSessionBridgeSession): void {
      const parsed = sessionSchema.parse(session);
      storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, JSON.stringify(parsed));
      if (parsed.accessToken && parsed.authToken) {
        const expiresAt = toTimestamp(parsed.expiresAt);
        sessionTokenManager.setTokens({
          accessToken: parsed.accessToken,
          authToken: parsed.authToken,
          ...(parsed.refreshToken ? { refreshToken: parsed.refreshToken } : {}),
          ...(expiresAt === undefined ? {} : { expiresAt }),
        });
      }
    },
    readSession(): SdkworkAppbasePcAuthSessionBridgeSession | null {
      const raw = storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
      if (raw === null) return null;
      const parsed = sessionSchema.safeParse(parseStoredValue(raw));
      if (!parsed.success) {
        clear();
        return null;
      }
      if (parsed.data.accessToken && parsed.data.authToken) {
        const expiresAt = toTimestamp(parsed.data.expiresAt);
        sessionTokenManager.setTokens({
          accessToken: parsed.data.accessToken,
          authToken: parsed.data.authToken,
          ...(parsed.data.refreshToken ? { refreshToken: parsed.data.refreshToken } : {}),
          ...(expiresAt === undefined ? {} : { expiresAt }),
        });
      }
      return toAuthSession(parsed.data);
    },
  };
}

function toAuthSession(session: z.infer<typeof sessionSchema>): SdkworkAppbasePcAuthSessionBridgeSession {
  const context = session.context;
  return {
    ...(session.accessToken === undefined ? {} : { accessToken: session.accessToken }),
    ...(session.authToken === undefined ? {} : { authToken: session.authToken }),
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
