import type { AuthTokenManager } from '@sdkwork/sdk-common';

import {
  isLoginEligibleOrganizationId,
  normalizeH5LoginContextChallenge,
  toH5OrganizationSelection,
  type H5LoginContextChallenge,
  type H5LoginScope,
  type H5OrganizationSelectionRequired,
} from './loginContext.js';

export type {
  H5LoginContextChallengeType,
  H5LoginScope,
  H5OrganizationChoice,
  H5OrganizationSelectionRequired,
} from './loginContext.js';

export interface H5SessionRecord {
  readonly [key: string]: unknown;
}

export interface H5Session {
  readonly accessToken: string;
  readonly authToken: string;
  readonly refreshToken?: string;
  readonly expiresAt?: string;
  readonly sessionId?: string;
  readonly tenantId?: string;
  readonly organizationId?: string;
  readonly loginScope?: H5LoginScope;
  readonly user?: H5SessionRecord;
  readonly context?: H5SessionRecord;
}

export interface H5SessionStorage {
  read(): string | null;
  write(value: string): void;
  clear(): void;
}

export interface H5SessionContextStore {
  setAppContext(context: H5SessionRecord): void | Promise<void>;
  clear(): void | Promise<void>;
}

export interface H5SessionClient {
  readonly auth: {
    readonly passwordResetRequests?: {
      create(body: Record<string, unknown>): Promise<unknown>;
    };
    readonly passwordResets?: {
      create(body: Record<string, unknown>): Promise<unknown>;
    };
    readonly sessions: {
      create(body: {
        readonly grantType: 'password';
        readonly account: string;
        readonly loginScope: H5LoginScope;
        readonly password: string;
      }): Promise<unknown>;
      readonly loginContextSelection: {
        create(body: {
          readonly continuationToken: string;
          readonly loginScope: H5LoginScope;
          readonly organizationId?: string;
        }): Promise<unknown>;
      };
      readonly current: {
        retrieve(): Promise<unknown>;
        delete(): Promise<void>;
      };
    };
  };
  readonly system?: {
    readonly iam?: {
      readonly runtime?: {
        retrieve?(): Promise<unknown>;
      };
    };
  };
}

export interface H5AccountScopePolicy {
  readonly personalLoginEnabled: boolean;
  readonly enterpriseLoginEnabled: boolean;
  readonly personalRegistrationEnabled: boolean;
  readonly enterpriseRegistrationEnabled: boolean;
}

export type H5LoginMode =
  | 'PERSONAL_ONLY'
  | 'ENTERPRISE_ONLY'
  | 'BOTH'
  | 'UNAVAILABLE';

export interface H5SessionLoginSuccess {
  readonly kind: 'session';
  readonly session: H5Session;
}

export type H5LoginResult = H5SessionLoginSuccess | H5OrganizationSelectionRequired;

export interface H5SessionService {
  getAccountScopePolicy(): Promise<H5AccountScopePolicy | undefined>;
  requestPasswordReset(account: string, channel?: 'EMAIL' | 'SMS'): Promise<void>;
  resetPassword(input: {
    readonly account: string;
    readonly code: string;
    readonly confirmPassword: string;
    readonly newPassword: string;
  }): Promise<void>;
  login(account: string, password: string, loginScope?: H5LoginScope): Promise<H5LoginResult>;
  selectOrganization(organizationId: string): Promise<H5Session>;
  continueWithPersonal(): Promise<H5Session>;
  cancelLogin(): void;
  logout(): Promise<void>;
  restore(): Promise<H5Session | null>;
  current(): H5Session | null;
}

function readOptionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  const value = record[key];
  return typeof value === 'boolean' ? value : undefined;
}

/**
 * Reads the IAM runtime account-scope policy from the generated SDK response.
 *
 * This is the interim H5 adapter for the enterprise-admin application: the
 * shared resolver lives in `@sdkwork/iam-contracts`, which this H5 core package
 * does not depend on yet. The semantics mirror that resolver so the surface
 * never widens a server-disabled channel or self-heals an all-disabled policy.
 */
export function resolveH5AccountScopePolicyFromRuntimeMetadata(
  value: unknown,
): H5AccountScopePolicy | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const root = value as Record<string, unknown>;
  const auth = typeof root.auth === 'object' && root.auth !== null && !Array.isArray(root.auth)
    ? root.auth as Record<string, unknown>
    : undefined;
  const policy = typeof root.accountScopePolicy === 'object'
    && root.accountScopePolicy !== null
    && !Array.isArray(root.accountScopePolicy)
    ? root.accountScopePolicy as Record<string, unknown>
    : auth && typeof auth.accountScopePolicy === 'object'
      && auth.accountScopePolicy !== null
      && !Array.isArray(auth.accountScopePolicy)
      ? auth.accountScopePolicy as Record<string, unknown>
      : undefined;
  if (!policy) {
    return undefined;
  }
  const personalLoginEnabled = readOptionalBoolean(policy, 'personalLoginEnabled') ?? true;
  const enterpriseLoginEnabled = readOptionalBoolean(policy, 'enterpriseLoginEnabled') ?? true;
  return {
    personalLoginEnabled,
    enterpriseLoginEnabled,
    personalRegistrationEnabled: personalLoginEnabled
      && (readOptionalBoolean(policy, 'personalRegistrationEnabled') ?? true),
    enterpriseRegistrationEnabled: enterpriseLoginEnabled
      && (readOptionalBoolean(policy, 'enterpriseRegistrationEnabled') ?? true),
  };
}

export function resolveH5LoginMode(
  policy: H5AccountScopePolicy | undefined,
): H5LoginMode {
  if (!policy) {
    return 'BOTH';
  }
  if (!policy.personalLoginEnabled && !policy.enterpriseLoginEnabled) {
    return 'UNAVAILABLE';
  }
  if (policy.personalLoginEnabled && policy.enterpriseLoginEnabled) {
    return 'BOTH';
  }
  return policy.personalLoginEnabled ? 'PERSONAL_ONLY' : 'ENTERPRISE_ONLY';
}

export function resolveH5AllowedLoginScopes(
  policy: H5AccountScopePolicy | undefined,
): H5LoginScope[] {
  const mode = resolveH5LoginMode(policy);
  if (mode === 'PERSONAL_ONLY') {
    return ['TENANT'];
  }
  if (mode === 'ENTERPRISE_ONLY') {
    return ['ORGANIZATION'];
  }
  if (mode === 'UNAVAILABLE') {
    return [];
  }
  return ['ORGANIZATION', 'TENANT'];
}

export type H5SessionErrorCode =
  | 'invalid-credentials'
  | 'invalid-session'
  | 'invalid-login-context'
  | 'organization-selection-required'
  | 'login-request-failed'
  | 'organization-selection-failed'
  | 'storage-read-failed'
  | 'session-persistence-failed'
  | 'context-propagation-failed'
  | 'session-clear-failed';

export class H5SessionError extends Error {
  readonly code: H5SessionErrorCode;

  constructor(code: H5SessionErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'H5SessionError';
    this.code = code;
  }
}

export const H5_SESSION_STORAGE_KEY = 'sdkwork-enterprise-admin-h5:session:v1';

const H5_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE = 'iam_enterprise_membership_required';
const H5_ORGANIZATION_REQUIRED_MESSAGE = 'Signed in with a personal account, but this application requires an organization session. If you belong to an organization, sign in again or contact your administrator. If you do not, ask an administrator to add you to an active organization.';

function isEnterpriseMembershipRequiredError(cause: unknown): boolean {
  if (typeof cause !== 'object' || cause === null) {
    return false;
  }
  const record = cause as Record<string, unknown>;
  const code = typeof record.code === 'string' ? record.code.trim() : '';
  const message = cause instanceof Error ? cause.message : '';
  // The backend rejects an enterprise login whose account has no active
  // organization membership, and refuses personal login on an
  // enterprise-only application; surface both as the organization-required
  // state.
  return code === H5_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE
    || code === 'iam_personal_login_disabled'
    || message.includes(H5_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE)
    || message.includes('iam_personal_login_disabled');
}

function optionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

function optionalIdentifier(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return String(value);
  }
  return optionalString(value);
}

function optionalLoginScope(value: unknown): H5LoginScope | undefined {
  return value === 'TENANT' || value === 'ORGANIZATION' ? value : undefined;
}

function recordLoginScope(record: H5SessionRecord | undefined): H5LoginScope | undefined {
  return optionalLoginScope(record?.loginScope) ?? optionalLoginScope(record?.login_scope);
}

function recordOrganizationId(record: H5SessionRecord | undefined): string | undefined {
  return optionalIdentifier(record?.organizationId) ?? optionalIdentifier(record?.organization_id);
}

function normalizeRecord(value: unknown): H5SessionRecord | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

export function normalizeH5Session(value: unknown): H5Session | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = normalizeRecord(value);
  if (!record) return null;
  const candidates: unknown[] = [record, record.session, record.item];
  const data = normalizeRecord(record.data);
  if (data) candidates.push(data, data.session, data.item);

  for (const candidate of candidates) {
    const source = normalizeRecord(candidate);
    if (!source) continue;
    if (source.challengeType !== undefined
      || source.challenge_type !== undefined
      || source.continuationToken !== undefined
      || source.continuation_token !== undefined) {
      continue;
    }
    const accessToken = optionalString(source.accessToken);
    const authToken = optionalString(source.authToken);
    if (!accessToken || !authToken) continue;

    const context = normalizeRecord(source.context);
    const user = normalizeRecord(source.user);
    const refreshToken = optionalString(source.refreshToken);
    const expiresAt = optionalString(source.expiresAt);
    const sessionId = optionalString(source.sessionId) ?? optionalIdentifier(context?.sessionId);
    const tenantId = optionalIdentifier(source.tenantId) ?? optionalIdentifier(context?.tenantId);
    const organizationId = optionalIdentifier(source.organizationId) ?? recordOrganizationId(context);
    const loginScope = optionalLoginScope(source.loginScope)
      ?? optionalLoginScope(source.login_scope)
      ?? recordLoginScope(context);

    return {
      accessToken,
      authToken,
      ...(refreshToken ? { refreshToken } : {}),
      ...(expiresAt ? { expiresAt } : {}),
      ...(sessionId ? { sessionId } : {}),
      ...(tenantId ? { tenantId } : {}),
      ...(organizationId ? { organizationId } : {}),
      ...(loginScope ? { loginScope } : {}),
      ...(user ? { user } : {}),
      ...(context ? { context } : {}),
    };
  }
  return null;
}

export function isH5OrganizationSession(value: H5Session): boolean {
  const organizationId = optionalIdentifier(value.organizationId);
  const contextOrganizationId = optionalIdentifier(value.context?.organizationId);
  return value.loginScope === 'ORGANIZATION'
    && optionalLoginScope(value.context?.loginScope) === 'ORGANIZATION'
    && Boolean(organizationId && isLoginEligibleOrganizationId(organizationId))
    && Boolean(contextOrganizationId && isLoginEligibleOrganizationId(contextOrganizationId))
    && organizationId === contextOrganizationId;
}

/**
 * Validates a complete session of either login scope. The server resolves the
 * data lane from the verified token pair; the client only checks that the
 * projected scope and organization claims are coherent.
 */
export function isH5LoginSession(value: H5Session): boolean {
  const scope = value.loginScope;
  if (scope !== 'TENANT' && scope !== 'ORGANIZATION') return false;
  if (optionalLoginScope(value.context?.loginScope) !== scope) return false;
  const organizationId = optionalIdentifier(value.organizationId);
  const contextOrganizationId = optionalIdentifier(value.context?.organizationId);
  if (scope === 'ORGANIZATION') {
    return Boolean(organizationId && isLoginEligibleOrganizationId(organizationId))
      && Boolean(contextOrganizationId && isLoginEligibleOrganizationId(contextOrganizationId))
      && organizationId === contextOrganizationId;
  }
  // TENANT: the tenant-global sentinel is '0' or absent in both projections.
  return (organizationId === undefined || organizationId === '0')
    && (contextOrganizationId === undefined || contextOrganizationId === '0');
}

export function createH5SessionService(input: {
  readonly client: H5SessionClient;
  readonly tokenManager: AuthTokenManager;
  readonly storage: H5SessionStorage;
  readonly bootstrapAccessToken?: string | undefined;
  readonly contextStore?: H5SessionContextStore;
}): H5SessionService {
  let session: H5Session | null = null;
  let pendingChallenge: H5LoginContextChallenge | null = null;
  const contextStore = input.contextStore ?? createMemoryH5SessionContextStore();

  const syncTokenManager = (value: H5Session): void => {
    input.tokenManager.setTokens({
      accessToken: value.accessToken,
      authToken: value.authToken,
      ...(value.refreshToken ? { refreshToken: value.refreshToken } : {}),
    });
  };

  const resetTokenManager = (): void => {
    input.tokenManager.clearTokens();
    if (input.bootstrapAccessToken) {
      input.tokenManager.setAccessToken(input.bootstrapAccessToken);
    }
  };

  const discardLocalState = async (): Promise<unknown[]> => {
    session = null;
    pendingChallenge = null;
    resetTokenManager();
    const results = await Promise.allSettled([
      Promise.resolve().then(() => input.storage.clear()),
      Promise.resolve().then(() => contextStore.clear()),
    ]);
    return results
      .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      .map((result) => result.reason);
  };

  const throwIfLocalClearFailed = (errors: unknown[]): void => {
    if (errors.length > 0) {
      throw new H5SessionError('session-clear-failed', 'The local H5 session could not be fully cleared.', {
        cause: errors[0],
      });
    }
  };

  const commit = async (value: H5Session): Promise<H5Session> => {
    if (!isH5LoginSession(value)) {
      await discardLocalState();
      throw new H5SessionError('invalid-session', H5_ORGANIZATION_REQUIRED_MESSAGE);
    }

    try {
      input.storage.write(JSON.stringify(value));
    } catch (error) {
      await discardLocalState();
      throw new H5SessionError('session-persistence-failed', 'The H5 session could not be persisted.', {
        cause: error,
      });
    }

    try {
      if (value.context) {
        await contextStore.setAppContext(value.context);
      } else {
        await contextStore.clear();
      }
    } catch (error) {
      await discardLocalState();
      throw new H5SessionError('context-propagation-failed', 'The H5 session context could not be applied.', {
        cause: error,
      });
    }

    session = value;
    syncTokenManager(value);
    return value;
  };

  return {
    async getAccountScopePolicy() {
      const retrieveRuntime = input.client.system?.iam?.runtime?.retrieve;
      if (typeof retrieveRuntime !== 'function') {
        return undefined;
      }
      return resolveH5AccountScopePolicyFromRuntimeMetadata(await retrieveRuntime());
    },

    async requestPasswordReset(account, channel = 'EMAIL') {
      const normalizedAccount = account.trim();
      if (!normalizedAccount) {
        throw new H5SessionError('invalid-credentials', 'Account is required.');
      }
      const createRequest = input.client.auth.passwordResetRequests?.create;
      if (typeof createRequest !== 'function') {
        throw new H5SessionError(
          'login-request-failed',
          'Password reset is unavailable in this IAM client.',
        );
      }
      await createRequest.call(input.client.auth.passwordResetRequests, {
        account: normalizedAccount,
        channel: channel === 'SMS' ? 'SMS' : 'EMAIL',
      });
    },

    async resetPassword(resetInput) {
      const account = resetInput.account.trim();
      const code = resetInput.code.trim();
      if (!account || !code) {
        throw new H5SessionError('invalid-credentials', 'Account and verification code are required.');
      }
      if (!resetInput.newPassword) {
        throw new H5SessionError('invalid-credentials', 'A new password is required.');
      }
      if (resetInput.newPassword !== resetInput.confirmPassword) {
        throw new H5SessionError('invalid-credentials', 'The passwords do not match.');
      }
      const createReset = input.client.auth.passwordResets?.create;
      if (typeof createReset !== 'function') {
        throw new H5SessionError(
          'login-request-failed',
          'Password reset is unavailable in this IAM client.',
        );
      }
      await createReset.call(input.client.auth.passwordResets, {
        account,
        code,
        confirmPassword: resetInput.confirmPassword,
        newPassword: resetInput.newPassword,
      });
    },

    async login(account, password, loginScope = 'ORGANIZATION') {
      pendingChallenge = null;
      const normalizedAccount = account.trim();
      if (!normalizedAccount || !password) {
        throw new H5SessionError('invalid-credentials', 'Account and password are required.');
      }
      const requestedScope: H5LoginScope = loginScope === 'TENANT' ? 'TENANT' : 'ORGANIZATION';

      let response: unknown;
      try {
        response = await input.client.auth.sessions.create({
          grantType: 'password',
          account: normalizedAccount,
          loginScope: requestedScope,
          password,
        });
      } catch (error) {
        if (isEnterpriseMembershipRequiredError(error)) {
          throw new H5SessionError('invalid-session', H5_ORGANIZATION_REQUIRED_MESSAGE, { cause: error });
        }
        throw new H5SessionError('login-request-failed', 'The IAM login request failed.', { cause: error });
      }

      const challenge = normalizeH5LoginContextChallenge(response);
      if (challenge) {
        pendingChallenge = challenge;
        return toH5OrganizationSelection(challenge);
      }

      const nextSession = normalizeH5Session(response);
      if (!nextSession || !isH5LoginSession(nextSession) || nextSession.loginScope !== requestedScope) {
        await discardLocalState();
        throw new H5SessionError('invalid-session', H5_ORGANIZATION_REQUIRED_MESSAGE);
      }
      return { kind: 'session', session: await commit(nextSession) };
    },

    async selectOrganization(organizationId) {
      const challenge = pendingChallenge;
      if (!challenge) {
        throw new H5SessionError(
          'organization-selection-required',
          'Sign in again before selecting an organization.',
        );
      }

      const selectedOrganizationId = optionalString(organizationId);
      if (!selectedOrganizationId
        || !isLoginEligibleOrganizationId(selectedOrganizationId)
        || !challenge.organizations.some((choice) => choice.organizationId === selectedOrganizationId)) {
        throw new H5SessionError(
          'invalid-login-context',
          'Select an organization returned by IAM.',
        );
      }

      pendingChallenge = null;
      let response: unknown;
      try {
        response = await input.client.auth.sessions.loginContextSelection.create({
          continuationToken: challenge.continuationToken,
          loginScope: 'ORGANIZATION',
          organizationId: selectedOrganizationId,
        });
      } catch (error) {
        throw new H5SessionError(
          'organization-selection-failed',
          'The organization selection request failed.',
          { cause: error },
        );
      }

      const nextSession = normalizeH5Session(response);
      if (!nextSession
        || !isH5LoginSession(nextSession)
        || nextSession.loginScope !== 'ORGANIZATION'
        || nextSession.organizationId !== selectedOrganizationId) {
        await discardLocalState();
        throw new H5SessionError(
          'invalid-session',
          'IAM did not return a session for the selected organization.',
        );
      }
      return commit(nextSession);
    },

    async continueWithPersonal() {
      const challenge = pendingChallenge;
      if (!challenge) {
        throw new H5SessionError(
          'organization-selection-required',
          'Sign in again before selecting a login scope.',
        );
      }
      pendingChallenge = null;
      let response: unknown;
      try {
        response = await input.client.auth.sessions.loginContextSelection.create({
          continuationToken: challenge.continuationToken,
          loginScope: 'TENANT',
        });
      } catch (error) {
        throw new H5SessionError(
          'organization-selection-failed',
          'The personal login continuation request failed.',
          { cause: error },
        );
      }
      const nextSession = normalizeH5Session(response);
      if (!nextSession || !isH5LoginSession(nextSession) || nextSession.loginScope !== 'TENANT') {
        await discardLocalState();
        throw new H5SessionError(
          'invalid-session',
          'IAM did not return a personal TENANT session.',
        );
      }
      return commit(nextSession);
    },

    cancelLogin() {
      pendingChallenge = null;
    },

    async logout() {
      pendingChallenge = null;
      let remoteError: unknown;
      try {
        await input.client.auth.sessions.current.delete();
      } catch (error) {
        remoteError = error;
      }

      const localErrors = await discardLocalState();
      if (remoteError !== undefined) throw remoteError;
      throwIfLocalClearFailed(localErrors);
    },

    async restore() {
      pendingChallenge = null;
      let raw: string | null;
      try {
        raw = input.storage.read();
      } catch (error) {
        session = null;
        pendingChallenge = null;
        resetTokenManager();
        await Promise.allSettled([Promise.resolve().then(() => contextStore.clear())]);
        throw new H5SessionError('storage-read-failed', 'The stored H5 session could not be read.', {
          cause: error,
        });
      }

      if (!raw) {
        const errors = await discardLocalState();
        throwIfLocalClearFailed(errors);
        return null;
      }

      let cached: H5Session | null;
      try {
        cached = normalizeH5Session(JSON.parse(raw) as unknown);
      } catch {
        cached = null;
      }
      if (!cached || !isH5LoginSession(cached)) {
        const errors = await discardLocalState();
        throwIfLocalClearFailed(errors);
        return null;
      }

      syncTokenManager(cached);
      let current: H5Session | null;
      try {
        current = normalizeH5Session(await input.client.auth.sessions.current.retrieve());
      } catch {
        current = null;
      }
      if (!current || !isH5LoginSession(current)) {
        const errors = await discardLocalState();
        throwIfLocalClearFailed(errors);
        return null;
      }

      const restored = current.refreshToken || !cached.refreshToken
        ? current
        : { ...current, refreshToken: cached.refreshToken };
      return commit(restored);
    },

    current() {
      return session;
    },
  };
}

export interface MemoryH5SessionContextStore extends H5SessionContextStore {
  current(): H5SessionRecord | null;
}

export function createMemoryH5SessionContextStore(): MemoryH5SessionContextStore {
  let context: H5SessionRecord | null = null;
  return {
    setAppContext(value) {
      context = value;
    },
    clear() {
      context = null;
    },
    current() {
      return context;
    },
  };
}

export function createBrowserH5SessionStorage(): H5SessionStorage {
  const getStorage = (): Storage => {
    try {
      const storage = globalThis.localStorage;
      if (!storage) throw new Error('localStorage is unavailable.');
      return storage;
    } catch (error) {
      throw new H5SessionError('storage-read-failed', 'Browser session storage is unavailable.', {
        cause: error,
      });
    }
  };

  return {
    read() {
      try {
        return getStorage().getItem(H5_SESSION_STORAGE_KEY);
      } catch (error) {
        if (error instanceof H5SessionError) throw error;
        throw new H5SessionError('storage-read-failed', 'The stored H5 session could not be read.', {
          cause: error,
        });
      }
    },
    write(value) {
      try {
        getStorage().setItem(H5_SESSION_STORAGE_KEY, value);
      } catch (error) {
        throw new H5SessionError('session-persistence-failed', 'The H5 session could not be persisted.', {
          cause: error,
        });
      }
    },
    clear() {
      try {
        getStorage().removeItem(H5_SESSION_STORAGE_KEY);
      } catch (error) {
        throw new H5SessionError('session-clear-failed', 'The stored H5 session could not be cleared.', {
          cause: error,
        });
      }
    },
  };
}
