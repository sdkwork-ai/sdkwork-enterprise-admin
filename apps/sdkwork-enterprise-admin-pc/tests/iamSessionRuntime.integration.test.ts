import { afterEach, describe, expect, it, vi } from 'vitest';
import { Buffer } from 'node:buffer';
import { createClient } from '@sdkwork/iam-app-sdk';
import {
  createSdkworkAppbasePcAuthRuntime,
  type SdkworkAppbasePcAuthRuntimeComposition,
} from '@sdkwork/auth-runtime-pc-react';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import {
  createEnterpriseAdminAuthSessionStore,
  ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY,
} from '../src/composition/authSession';

// Regression guard for REVIEW-20261202-enterprise-admin-iam-login-integration.
// The canonical IAM runtime commits tokens first and AppContext second, so this
// app's session store MUST accept the token-only intermediate commit. Driving
// the real runtime, service, bridge, and store together is the only way to
// prove that: a hand-written commit call skipped the intermediate step and let
// the old organization assertion break every login, refresh, and reload.
const BASE_URL = 'http://127.0.0.1:18079';
const APP_ID = 'sdkwork-enterprise-admin';

function createJwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  return [
    encode({ alg: 'none', typ: 'JWT' }),
    encode({
      app_id: APP_ID,
      deployment_mode: 'saas',
      environment: 'dev',
      login_scope: 'ORGANIZATION',
      organization_id: 'org-1',
      session_id: 'session-1',
      tenant_id: 'tenant-1',
      token_version: 1,
      user_id: 'user-1',
      ...claims,
    }),
    'signature',
  ].join('.');
}

const ACCESS_TOKEN = createJwt({ marker: 'access' });
const AUTH_TOKEN = createJwt({ auth_level: 'password', marker: 'auth' });
const ROTATED_ACCESS_TOKEN = createJwt({ marker: 'rotated-access' });
const ROTATED_AUTH_TOKEN = createJwt({ auth_level: 'password', marker: 'rotated-auth' });

interface TestStorage {
  getItem(key: string): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
}

interface StoredAuthSession {
  accessToken?: string;
  authToken?: string;
  context?: { loginScope?: string; organizationId?: string; sessionId?: string };
  refreshToken?: string;
  retentionExpiresAt?: number;
}

interface AppContextPayload {
  appId: string;
  authLevel: 'password';
  dataScope: string[];
  deploymentMode: 'saas';
  environment: 'dev';
  loginScope: 'ORGANIZATION' | 'TENANT';
  organizationId: string;
  permissionScope: string[];
  sessionId: string;
  tenantId: string;
  userId: string;
}

interface SessionPayload {
  accessToken: string;
  authToken: string;
  context: AppContextPayload;
  expiresAt: string;
  refreshToken?: string;
}

interface FakePayloads {
  readonly create?: () => unknown;
  readonly continuation?: () => unknown;
  readonly current?: () => unknown;
  readonly refresh?: () => unknown;
  readonly registrations?: () => unknown;
}

function createStorage(): TestStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

function organizationContext(): AppContextPayload {
  return {
    appId: APP_ID,
    authLevel: 'password',
    dataScope: ['tenant:tenant-1'],
    deploymentMode: 'saas',
    environment: 'dev',
    loginScope: 'ORGANIZATION',
    organizationId: 'org-1',
    permissionScope: ['iam:self'],
    sessionId: 'session-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
  };
}

function sessionPayload(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    accessToken: ACCESS_TOKEN,
    authToken: AUTH_TOKEN,
    context: organizationContext(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1_000).toISOString(),
    refreshToken: 'refresh-token-1',
    ...overrides,
  };
}

function sessionPayloadWithoutRefreshToken(): SessionPayload {
  const { refreshToken: _refreshToken, ...rest } = sessionPayload();
  return rest;
}

function rotatedSessionPayloadWithoutRefreshToken(): SessionPayload {
  const { refreshToken: _refreshToken, ...rest } = sessionPayload({
    accessToken: ROTATED_ACCESS_TOKEN,
    authToken: ROTATED_AUTH_TOKEN,
  });
  return rest;
}

function loginChallenge(): Record<string, unknown> {
  return {
    challengeType: 'LOGIN_CONTEXT_SELECTION',
    continuationToken: 'continuation-token-1',
    organizations: [
      { displayName: 'North organization', organizationId: 'org-1' },
      { displayName: 'South organization', organizationId: 'org-2' },
    ],
  };
}

function stubMethod(resource: object, method: string, implementation: () => Promise<unknown>): void {
  Reflect.set(resource, method, vi.fn(implementation));
}

function createAppbaseApp(payloads: FakePayloads = {}) {
  const client = createClient({ baseUrl: BASE_URL });
  const createSession = payloads.create ?? (() => sessionPayload());
  const continuationSession = payloads.continuation ?? (() => sessionPayload());
  const currentSession = payloads.current ?? (() => sessionPayloadWithoutRefreshToken());
  const refreshSession = payloads.refresh ?? (() => sessionPayload());
  const registrationSession = payloads.registrations ?? (() => sessionPayload());

  stubMethod(client.auth.sessions, 'create', async () => ({ data: createSession() }));
  stubMethod(client.auth.sessions.loginContextSelection, 'create', async () => ({ data: continuationSession() }));
  stubMethod(client.auth.sessions, 'refresh', async () => ({ data: refreshSession() }));
  stubMethod(client.auth.sessions.current, 'retrieve', async () => ({ data: currentSession() }));
  stubMethod(client.auth.sessions.current, 'update', async () => ({ data: sessionPayload() }));
  stubMethod(client.auth.sessions.current, 'delete', async () => ({ data: {} }));
  stubMethod(client.auth.registrations, 'create', async () => ({ data: registrationSession() }));
  return client;
}

function createRuntime(
  storage: TestStorage,
  payloads: FakePayloads = {},
): SdkworkAppbasePcAuthRuntimeComposition {
  return createSdkworkAppbasePcAuthRuntime({
    app: { appId: APP_ID, deploymentMode: 'saas', environment: 'dev', platform: 'pc' },
    baseUrls: { appbaseAppApiBaseUrl: BASE_URL },
    createAppbaseAppClient: () => createAppbaseApp(payloads),
    sessionAuth: false,
    sessionBridge: createEnterpriseAdminAuthSessionStore({ storage }),
    tokenManager: sessionTokenManager,
  });
}

function readStoredSession(storage: TestStorage): StoredAuthSession | null {
  const raw = storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw) as StoredAuthSession;
}

afterEach(() => {
  sessionTokenManager.clearTokens();
});

describe('enterprise admin IAM runtime session bridge', () => {
  it('commits a real organization login through the canonical runtime', async () => {
    const storage = createStorage();
    const composition = createRuntime(storage);

    const session = await composition.runtime.service.auth.sessions.create({
      grantType: 'password',
      password: 'correct-password',
      username: 'ada',
    });

    expect(session).toMatchObject({
      accessToken: ACCESS_TOKEN,
      authToken: AUTH_TOKEN,
      refreshToken: 'refresh-token-1',
    });
    const stored = readStoredSession(storage);
    expect(stored?.context).toMatchObject({
      loginScope: 'ORGANIZATION',
      organizationId: 'org-1',
    });
    expect(stored?.retentionExpiresAt).toBeTypeOf('number');
    expect(sessionTokenManager.getTokens()).toMatchObject({
      accessToken: ACCESS_TOKEN,
      authToken: AUTH_TOKEN,
      refreshToken: 'refresh-token-1',
    });
  });

  it('commits a registration session with the same bridge', async () => {
    const storage = createStorage();
    const composition = createRuntime(storage);

    await composition.runtime.service.auth.registrations.create({
      email: 'ada@example.com',
      password: 'correct-password',
      username: 'ada',
    });

    expect(readStoredSession(storage)?.context).toMatchObject({
      loginScope: 'ORGANIZATION',
      organizationId: 'org-1',
    });
  });

  it('restores the current session and keeps the stored refresh token', async () => {
    const storage = createStorage();
    const composition = createRuntime(storage);

    await composition.runtime.service.auth.sessions.create({
      grantType: 'password',
      password: 'correct-password',
      username: 'ada',
    });
    const restored = await composition.runtime.service.auth.sessions.current.retrieve();

    expect(restored).toMatchObject({ accessToken: ACCESS_TOKEN, authToken: AUTH_TOKEN });
    expect(readStoredSession(storage)?.refreshToken).toBe('refresh-token-1');
    expect(readStoredSession(storage)?.context).toMatchObject({ loginScope: 'ORGANIZATION' });
  });

  it('does not commit a login-context challenge and commits the continuation', async () => {
    const storage = createStorage();
    const composition = createRuntime(storage, { create: () => loginChallenge() });

    const challenge = await composition.runtime.service.auth.sessions.create({
      grantType: 'password',
      password: 'correct-password',
      username: 'ada',
    });

    expect(challenge).toMatchObject({
      challengeType: 'LOGIN_CONTEXT_SELECTION',
      continuationToken: 'continuation-token-1',
    });
    expect(storage.getItem(ENTERPRISE_ADMIN_AUTH_SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionTokenManager.hasToken()).toBe(false);

    await composition.runtime.service.auth.sessions.loginContextSelection.create({
      continuationToken: 'continuation-token-1',
      loginScope: 'ORGANIZATION',
      organizationId: 'org-1',
    });

    expect(readStoredSession(storage)?.context).toMatchObject({
      loginScope: 'ORGANIZATION',
      organizationId: 'org-1',
    });
  });

  it('rotates tokens on refresh and keeps the stored refresh token', async () => {
    const storage = createStorage();
    const composition = createRuntime(storage, {
      refresh: () => rotatedSessionPayloadWithoutRefreshToken(),
    });

    await composition.runtime.service.auth.sessions.create({
      grantType: 'password',
      password: 'correct-password',
      username: 'ada',
    });
    await composition.runtime.service.auth.sessions.refresh({ refreshToken: 'refresh-token-1' });

    expect(sessionTokenManager.getTokens()).toMatchObject({
      accessToken: ROTATED_ACCESS_TOKEN,
      authToken: ROTATED_AUTH_TOKEN,
      refreshToken: 'refresh-token-1',
    });
    expect(readStoredSession(storage)).toMatchObject({
      accessToken: ROTATED_ACCESS_TOKEN,
      authToken: ROTATED_AUTH_TOKEN,
      refreshToken: 'refresh-token-1',
    });
  });

  it('commits a real personal TENANT session through the canonical runtime', async () => {
    const storage = createStorage();
    const tenantAccessToken = createJwt({
      login_scope: 'TENANT',
      organization_id: '0',
      marker: 'tenant-access',
    });
    const tenantAuthToken = createJwt({
      auth_level: 'password',
      login_scope: 'TENANT',
      organization_id: '0',
      marker: 'tenant-auth',
    });
    const composition = createRuntime(storage, {
      create: () => sessionPayload({
        accessToken: tenantAccessToken,
        authToken: tenantAuthToken,
        context: { ...organizationContext(), loginScope: 'TENANT', organizationId: '0' },
      }),
    });

    const session = await composition.runtime.service.auth.sessions.create({
      grantType: 'password',
      password: 'correct-password',
      username: 'ada',
    });

    expect(session).toMatchObject({
      accessToken: tenantAccessToken,
      authToken: tenantAuthToken,
    });
    expect(readStoredSession(storage)?.context).toMatchObject({
      loginScope: 'TENANT',
      organizationId: '0',
    });
    expect(sessionTokenManager.getTokens()).toMatchObject({
      accessToken: tenantAccessToken,
      authToken: tenantAuthToken,
    });
  });
});
