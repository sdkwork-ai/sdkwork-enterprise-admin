import { afterEach, describe, expect, it } from 'vitest';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import {
  createEnterpriseAdminAuthSessionStore,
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

  it('clears malformed persisted credentials without exposing them', () => {
    const storage = createStorage();
    storage.setItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY, '{invalid-json');
    sessionTokenManager.setTokens({ accessToken: 'stale', authToken: 'stale' });

    expect(createEnterpriseAdminAuthSessionStore({ storage }).readSession()).toBeNull();
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionTokenManager.hasToken()).toBe(false);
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
