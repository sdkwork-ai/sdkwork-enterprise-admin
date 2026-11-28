import type { SdkworkAppClient } from "@sdkwork/iam-app-sdk";
import type { AuthTokenManager } from "@sdkwork/sdk-common";
import { trim } from "@sdkwork/utils";
import type { MpSessionStorage, MpWechatCodeHost } from "../host";

export interface MpSession {
  readonly accessToken: string;
  readonly authToken: string;
  readonly refreshToken?: string;
  readonly user?: Record<string, unknown>;
}

export const MP_SESSION_STORAGE_KEY = "sdkwork-enterprise-admin-mp:session:v1";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

export function normalizeMpSession(value: unknown): MpSession | undefined {
  const root = asRecord(value);
  if (!root) {
    return undefined;
  }
  const pending: Record<string, unknown>[] = [root];
  const visited = new Set<Record<string, unknown>>();
  while (pending.length > 0) {
    const candidate = pending.pop();
    if (!candidate || visited.has(candidate)) {
      continue;
    }
    visited.add(candidate);
    const accessToken = trim(typeof candidate.accessToken === "string" ? candidate.accessToken : "");
    const authToken = trim(typeof candidate.authToken === "string" ? candidate.authToken : "");
    if (accessToken && authToken) {
      const refreshToken = trim(typeof candidate.refreshToken === "string" ? candidate.refreshToken : "");
      const user = asRecord(candidate.user);
      return {
        accessToken,
        authToken,
        ...(refreshToken ? { refreshToken } : {}),
        ...(user ? { user } : {}),
      };
    }
    for (const key of ["data", "item", "session"] as const) {
      const child = asRecord(candidate[key]);
      if (child) {
        pending.push(child);
      }
    }
  }
  return undefined;
}

export interface MpSessionService {
  readonly isAuthenticated: () => boolean;
  login(account: string, password: string): Promise<MpSession>;
  loginWithWechatCode(): Promise<MpSession>;
  logout(): Promise<void>;
  restore(): Promise<boolean>;
}

export function createMpSessionService(input: {
  readonly applicationAccessToken: string;
  readonly client: SdkworkAppClient;
  readonly codeHost: MpWechatCodeHost;
  readonly storage: MpSessionStorage;
  readonly tokenManager: AuthTokenManager;
}): MpSessionService {
  let current: MpSession | undefined;

  function applyApplicationToken(): void {
    input.tokenManager.clearTokens();
    input.tokenManager.setAccessToken(input.applicationAccessToken);
  }

  function commit(session: MpSession): MpSession {
    input.storage.set(MP_SESSION_STORAGE_KEY, JSON.stringify(session));
    current = session;
    input.tokenManager.setTokens({
      accessToken: session.accessToken,
      authToken: session.authToken,
      ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
    });
    return session;
  }

  function resetToApplicationSession(): void {
    current = undefined;
    applyApplicationToken();
  }

  function removeStoredSession(): void {
    try {
      input.storage.remove(MP_SESSION_STORAGE_KEY);
    } finally {
      resetToApplicationSession();
    }
  }

  applyApplicationToken();

  return {
    isAuthenticated: () => current !== undefined,
    async login(account, password) {
      const normalizedAccount = trim(account);
      if (!normalizedAccount || !trim(password)) {
        throw new Error("Account and password are required.");
      }
      const response = await input.client.auth.sessions.create({
        account: normalizedAccount,
        grantType: "password",
        password,
      });
      const session = normalizeMpSession(response);
      if (!session) {
        throw new Error("IAM returned an invalid session.");
      }
      return commit(session);
    },
    async loginWithWechatCode() {
      const response = await input.client.oauth.miniProgramSessions.create({
        jsCode: await input.codeHost.loginCode(),
        providerCode: "wechat_mini_program",
      });
      const session = normalizeMpSession(response);
      if (!session) {
        throw new Error("IAM returned an invalid mini program session.");
      }
      return commit(session);
    },
    async logout() {
      try {
        if (current) {
          await input.client.auth.sessions.current.delete();
        }
      } finally {
        removeStoredSession();
      }
    },
    async restore() {
      let raw: string | null;
      try {
        raw = input.storage.get(MP_SESSION_STORAGE_KEY);
      } catch {
        resetToApplicationSession();
        return false;
      }
      if (!raw) {
        resetToApplicationSession();
        return false;
      }
      let cached: MpSession | undefined;
      try {
        cached = normalizeMpSession(JSON.parse(raw) as unknown);
      } catch {
        cached = undefined;
      }
      if (!cached) {
        try {
          removeStoredSession();
        } catch {
          resetToApplicationSession();
        }
        return false;
      }
      input.tokenManager.setTokens({
        accessToken: cached.accessToken,
        authToken: cached.authToken,
        ...(cached.refreshToken ? { refreshToken: cached.refreshToken } : {}),
      });
      let validated: MpSession | undefined;
      try {
        validated = normalizeMpSession(await input.client.auth.sessions.current.retrieve());
      } catch {
        validated = undefined;
      }
      if (!validated) {
        try {
          removeStoredSession();
        } catch {
          resetToApplicationSession();
        }
        return false;
      }
      const restored = validated.refreshToken || !cached.refreshToken
        ? validated
        : { ...validated, refreshToken: cached.refreshToken };
      try {
        commit(restored);
      } catch {
        resetToApplicationSession();
        return false;
      }
      return true;
    },
  };
}
