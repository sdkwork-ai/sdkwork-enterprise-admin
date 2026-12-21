import { afterEach, describe, expect, it } from 'vitest';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import {
  createEnterpriseAdminAuthSessionStore,
  ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS,
  ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY,
} from '../src/composition/authSession';

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => { values.delete(key); },
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

const session = {
  accessToken: 'access-token',
  authToken: 'auth-token',
  refreshToken: 'refresh-token',
  expiresAt: 2_000_000_000_000,
  sessionId: 'session-1',
  context: {
    appId: 'sdkwork-enterprise-admin',
    authLevel: 'password' as const,
    dataScope: [],
    deploymentMode: 'local' as const,
    environment: 'dev' as const,
    loginScope: 'ORGANIZATION' as const,
    organizationId: 'org-1',
    permissionScope: ['enterprise.read'],
    sessionId: 'session-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
  },
  user: { displayName: 'Ada Lovelace', email: 'ada@example.com' },
};

afterEach(() => sessionTokenManager.clearTokens());

describe('enterprise admin IAM session store', () => {
  it('restores the full session and shared token manager after a reload', () => {
    const storage = createStorage();
    createEnterpriseAdminAuthSessionStore({ storage }).commitSession(session);
    sessionTokenManager.clearTokens();

    const restored = createEnterpriseAdminAuthSessionStore({ storage }).readSession();

    expect(restored).toEqual(session);
    expect(sessionTokenManager.getTokens()).toMatchObject({
      accessToken: session.accessToken,
      authToken: session.authToken,
      refreshToken: session.refreshToken,
      expiresAt: session.expiresAt,
    });
  });

  it('persists the token-only intermediate commit the IAM runtime performs before AppContext', () => {
    const storage = createStorage();
    const store = createEnterpriseAdminAuthSessionStore({ storage });

    store.commitSession({
      accessToken: 'intermediate-access',
      authToken: 'intermediate-auth',
      expiresAt: 2_000_000_000_000,
      refreshToken: 'intermediate-refresh',
    });

    const intermediate = JSON.parse(
      storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY) ?? '{}',
    ) as { accessToken?: string; context?: unknown; retentionExpiresAt?: number };
    expect(intermediate.accessToken).toBe('intermediate-access');
    expect(intermediate.context).toBeUndefined();
    expect(intermediate.retentionExpiresAt).toBeTypeOf('number');

    store.commitSession(session);
    const completed = JSON.parse(
      storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY) ?? '{}',
    ) as { context?: { organizationId?: string } };
    expect(completed.context?.organizationId).toBe('org-1');
  });

  it('clears malformed persisted credentials without exposing them', () => {
    const storage = createStorage();
    storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, '{invalid-json');
    sessionTokenManager.setTokens({ accessToken: 'stale', authToken: 'stale' });

    expect(createEnterpriseAdminAuthSessionStore({ storage }).readSession()).toBeNull();
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionTokenManager.hasToken()).toBe(false);
  });

  it('rejects incomplete sessions without persisting them and clears stale tokens', () => {
    const storage = createStorage();
    sessionTokenManager.setTokens({ accessToken: 'current', authToken: 'current' });

    expect(() => createEnterpriseAdminAuthSessionStore({ storage }).commitSession({
      accessToken: 'access-only',
    })).toThrow('complete dual-token');

    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionTokenManager.hasToken()).toBe(false);
  });

  it('persists both TENANT and ORGANIZATION sessions', () => {
    const storage = createStorage();
    const store = createEnterpriseAdminAuthSessionStore({ storage });
    const tenantSession = {
      ...session,
      context: { ...session.context, loginScope: 'TENANT' as const, organizationId: '0' },
    };

    store.commitSession(tenantSession);
    expect(store.readSession()?.context).toMatchObject({ loginScope: 'TENANT', organizationId: '0' });

    store.commitSession(session);
    expect(store.readSession()?.context).toMatchObject({ loginScope: 'ORGANIZATION', organizationId: 'org-1' });
  });

  it('restores a persisted personal TENANT session and its tokens', () => {
    const storage = createStorage();
    const tenantSession = {
      ...session,
      context: { ...session.context, loginScope: 'TENANT', organizationId: '0' },
    };
    storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
      ...tenantSession,
      retentionExpiresAt: Date.now() + ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS,
    }));
    sessionTokenManager.setTokens({ accessToken: 'stale', authToken: 'stale' });

    const restored = createEnterpriseAdminAuthSessionStore({ storage }).readSession();
    expect(restored?.context).toMatchObject({ loginScope: 'TENANT', organizationId: '0' });
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).not.toBeNull();
    expect(sessionTokenManager.getTokens()).toMatchObject({
      accessToken: session.accessToken,
      authToken: session.authToken,
    });
  });

  it('does not update the token manager when durable persistence fails', () => {
    const storage = {
      ...createStorage(),
      setItem: () => { throw new Error('storage unavailable'); },
    };
    sessionTokenManager.setTokens({ accessToken: 'current', authToken: 'current' });

    expect(() => createEnterpriseAdminAuthSessionStore({ storage }).commitSession(session)).toThrow('storage unavailable');
    expect(sessionTokenManager.getTokens()).toMatchObject({ accessToken: 'current', authToken: 'current' });
  });

  it('clears expired sessions and legacy sessions without a retention deadline', () => {
    const storage = createStorage();
    storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, JSON.stringify({
      ...session,
      retentionExpiresAt: Date.now() - 1,
    }));
    expect(createEnterpriseAdminAuthSessionStore({ storage }).readSession()).toBeNull();
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();

    storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    expect(createEnterpriseAdminAuthSessionStore({ storage }).readSession()).toBeNull();
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('preserves the retention deadline for context-only updates but resets it for token rotation', () => {
    const storage = createStorage();
    let now = 1_800_000_000_000;
    const store = () => createEnterpriseAdminAuthSessionStore({ storage, now: () => now });
    store().commitSession(session);
    now += 29 * 24 * 60 * 60 * 1_000;
    store().commitSession({ ...session, user: { displayName: 'Updated' } });
    const retained = JSON.parse(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY) ?? '{}') as { retentionExpiresAt: number };
    expect(retained.retentionExpiresAt).toBe(1_800_000_000_000 + 30 * 24 * 60 * 60 * 1_000);

    store().commitSession({ ...session, accessToken: 'rotated-access', authToken: 'rotated-auth' });
    const rotated = JSON.parse(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY) ?? '{}') as { retentionExpiresAt: number };
    expect(rotated.retentionExpiresAt).toBe(now + 30 * 24 * 60 * 60 * 1_000);
    now += 2 * 24 * 60 * 60 * 1_000;
    expect(store().readSession()).not.toBeNull();
  });

  it('rejects restoration at the 30-day retention boundary', () => {
    const storage = createStorage();
    const startedAt = 1_800_000_000_000;
    createEnterpriseAdminAuthSessionStore({ storage, now: () => startedAt }).commitSession(session);

    const restored = createEnterpriseAdminAuthSessionStore({
      storage,
      now: () => startedAt + ENTERPRISE_ADMIN_AUTH_SESSION_RETENTION_MS,
    }).readSession();

    expect(restored).toBeNull();
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('clears persisted and in-memory credentials on sign-out', () => {
    const storage = createStorage();
    const store = createEnterpriseAdminAuthSessionStore({ storage });
    store.commitSession(session);

    store.clear();

    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionTokenManager.hasToken()).toBe(false);
  });
});
