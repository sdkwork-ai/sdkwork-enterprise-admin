import type { AuthTokenManager } from '@sdkwork/sdk-common';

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
    readonly sessions: {
      create(body: {
        readonly grantType: 'password';
        readonly account: string;
        readonly password: string;
      }): Promise<unknown>;
      readonly current: {
        retrieve(): Promise<unknown>;
        delete(): Promise<void>;
      };
    };
  };
}

export interface H5SessionService {
  login(account: string, password: string): Promise<H5Session>;
  logout(): Promise<void>;
  restore(): Promise<H5Session | null>;
  current(): H5Session | null;
}

export type H5SessionErrorCode =
  | 'invalid-credentials'
  | 'invalid-session'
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
    const accessToken = optionalString(source.accessToken);
    const authToken = optionalString(source.authToken);
    if (!accessToken || !authToken) continue;

    const context = normalizeRecord(source.context);
    const user = normalizeRecord(source.user);
    const refreshToken = optionalString(source.refreshToken);
    const expiresAt = optionalString(source.expiresAt);
    const sessionId = optionalString(source.sessionId) ?? optionalIdentifier(context?.sessionId);
    const tenantId = optionalIdentifier(source.tenantId) ?? optionalIdentifier(context?.tenantId);
    const organizationId = optionalIdentifier(source.organizationId)
      ?? optionalIdentifier(context?.organizationId);

    return {
      accessToken,
      authToken,
      ...(refreshToken ? { refreshToken } : {}),
      ...(expiresAt ? { expiresAt } : {}),
      ...(sessionId ? { sessionId } : {}),
      ...(tenantId ? { tenantId } : {}),
      ...(organizationId ? { organizationId } : {}),
      ...(user ? { user } : {}),
      ...(context ? { context } : {}),
    };
  }
  return null;
}

export function createH5SessionService(input: {
  readonly client: H5SessionClient;
  readonly tokenManager: AuthTokenManager;
  readonly storage: H5SessionStorage;
  readonly bootstrapAccessToken?: string | undefined;
  readonly contextStore?: H5SessionContextStore;
}): H5SessionService {
  let session: H5Session | null = null;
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
    async login(account, password) {
      const normalizedAccount = account.trim();
      if (!normalizedAccount || !password) {
        throw new H5SessionError('invalid-credentials', 'Account and password are required.');
      }
      const response = await input.client.auth.sessions.create({
        grantType: 'password',
        account: normalizedAccount,
        password,
      });
      const nextSession = normalizeH5Session(response);
      if (!nextSession) {
        throw new H5SessionError('invalid-session', 'IAM returned an incomplete session.');
      }
      return commit(nextSession);
    },

    async logout() {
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
      let raw: string | null;
      try {
        raw = input.storage.read();
      } catch (error) {
        session = null;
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
      if (!cached) {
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
      if (!current) {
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
