import type { SdkworkAppClient } from "@sdkwork/iam-app-sdk";
import type { AuthTokenManager } from "@sdkwork/sdk-common";
import { trim } from "@sdkwork/utils";
import type { MpSessionStorage, MpWechatCodeHost } from "../host";

export interface MpAppContext {
  readonly appId: string;
  readonly authLevel: "anonymous" | "password" | "mfa" | "system";
  readonly dataScope: readonly string[];
  readonly deploymentMode: "saas" | "local" | "private";
  readonly environment: "dev" | "test" | "prod";
  readonly loginScope?: "TENANT" | "ORGANIZATION";
  readonly organizationId?: string;
  readonly permissionScope: readonly string[];
  readonly sessionId: string;
  readonly standardRoleCodes?: readonly string[];
  readonly tenantId: string;
  readonly userId: string;
  readonly userSurface?: {
    readonly app: boolean;
    readonly organizationMember: boolean;
  };
}

interface MpLoginContextOrganizationChoice {
  readonly displayName?: string;
  readonly name?: string;
  readonly organizationId: string;
  readonly tenantId?: string;
}

interface MpLoginContextSelectionChallenge {
  readonly challengeType: "LOGIN_CONTEXT_SELECTION" | "ORGANIZATION_SELECTION";
  readonly continuationToken: string;
  readonly organizations: readonly MpLoginContextOrganizationChoice[];
}

type MpLoginContextSelectionBody = {
  readonly continuationToken: string;
  readonly loginScope: "TENANT" | "ORGANIZATION";
  readonly organizationId?: string;
};

export interface MpSession {
  readonly accessToken: string;
  readonly authToken: string;
  readonly context: MpAppContext;
  readonly refreshToken?: string;
  readonly user?: Record<string, unknown>;
}

export interface MpOrganizationChoice {
  readonly displayName: string;
  readonly organizationId: string;
  readonly tenantId?: string;
}

export interface MpAuthenticatedLoginResult {
  readonly context: MpAppContext;
  readonly status: "authenticated";
}

export interface MpOrganizationSelectionRequiredResult {
  readonly organizations: readonly MpOrganizationChoice[];
  readonly status: "organization-selection-required";
}

export type MpLoginResult =
  | MpAuthenticatedLoginResult
  | MpOrganizationSelectionRequiredResult;

export interface MpAccountScopePolicy {
  readonly personalLoginEnabled: boolean;
  readonly enterpriseLoginEnabled: boolean;
  readonly personalRegistrationEnabled: boolean;
  readonly enterpriseRegistrationEnabled: boolean;
}

export type MpLoginMode =
  | "PERSONAL_ONLY"
  | "ENTERPRISE_ONLY"
  | "BOTH"
  | "UNAVAILABLE";

export const MP_SESSION_STORAGE_KEY = "sdkwork-enterprise-admin-mp:session:v1";
export const MP_ORGANIZATION_LOGIN_REQUIRED_CODE = "iam_organization_login_required";

export class MpOrganizationLoginRequiredError extends Error {
  readonly code = MP_ORGANIZATION_LOGIN_REQUIRED_CODE;

  constructor() {
    super("Signed in with a personal account, but this application requires an organization session. If you belong to an organization, sign in again or contact your administrator. If you do not, ask an administrator to add you to an active organization.");
    this.name = "MpOrganizationLoginRequiredError";
  }
}

export interface MpSessionService {
  readonly getAccountScopePolicy: () => Promise<MpAccountScopePolicy | undefined>;
  readonly getContext: () => MpAppContext | undefined;
  readonly isAuthenticated: () => boolean;
  cancelLogin(): void;
  continueOrganizationLogin(organizationId: string): Promise<MpAuthenticatedLoginResult>;
  continuePersonalLogin(): Promise<MpAuthenticatedLoginResult>;
  login(account: string, password: string, loginScope?: "TENANT" | "ORGANIZATION"): Promise<MpLoginResult>;
  loginWithWechatCode(loginScope?: "TENANT" | "ORGANIZATION"): Promise<MpLoginResult>;
  logout(): Promise<void>;
  requestPasswordReset(account: string): Promise<void>;
  resetPassword(input: {
    readonly account: string;
    readonly code: string;
    readonly confirmPassword: string;
    readonly newPassword: string;
  }): Promise<void>;
  restore(): Promise<boolean>;
}

function readOptionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  const value = record[key];
  return typeof value === "boolean" ? value : undefined;
}

/**
 * Reads the IAM runtime account-scope policy from the generated SDK response.
 *
 * Semantics mirror `@sdkwork/iam-contracts`: absent fields default open,
 * explicit false is honored, registration requires its matching login channel,
 * and an explicitly both-disabled policy remains unavailable instead of being
 * self-healed into personal login.
 */
export function resolveMpAccountScopePolicyFromRuntimeMetadata(
  value: unknown,
): MpAccountScopePolicy | undefined {
  const root = asRecord(value);
  if (!root) {
    return undefined;
  }
  const auth = asRecord(root.auth);
  const policy = asRecord(root.accountScopePolicy) ?? (auth ? asRecord(auth.accountScopePolicy) : undefined);
  if (!policy) {
    return undefined;
  }
  const personalLoginEnabled = readOptionalBoolean(policy, "personalLoginEnabled") ?? true;
  const enterpriseLoginEnabled = readOptionalBoolean(policy, "enterpriseLoginEnabled") ?? true;
  return {
    personalLoginEnabled,
    enterpriseLoginEnabled,
    personalRegistrationEnabled: personalLoginEnabled
      && (readOptionalBoolean(policy, "personalRegistrationEnabled") ?? true),
    enterpriseRegistrationEnabled: enterpriseLoginEnabled
      && (readOptionalBoolean(policy, "enterpriseRegistrationEnabled") ?? true),
  };
}

export function resolveMpLoginMode(policy: MpAccountScopePolicy | undefined): MpLoginMode {
  if (!policy) {
    return "BOTH";
  }
  if (!policy.personalLoginEnabled && !policy.enterpriseLoginEnabled) {
    return "UNAVAILABLE";
  }
  if (policy.personalLoginEnabled && policy.enterpriseLoginEnabled) {
    return "BOTH";
  }
  return policy.personalLoginEnabled ? "PERSONAL_ONLY" : "ENTERPRISE_ONLY";
}

export function resolveMpAllowedLoginScopes(
  policy: MpAccountScopePolicy | undefined,
): Array<"TENANT" | "ORGANIZATION"> {
  const mode = resolveMpLoginMode(policy);
  if (mode === "PERSONAL_ONLY") {
    return ["TENANT"];
  }
  if (mode === "ENTERPRISE_ONLY") {
    return ["ORGANIZATION"];
  }
  if (mode === "UNAVAILABLE") {
    return [];
  }
  return ["ORGANIZATION", "TENANT"];
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function optionalString(value: unknown): string | undefined {
  const normalized = typeof value === "string" ? trim(value) : "";
  return normalized || undefined;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const normalized: string[] = [];
  for (const entry of value) {
    const item = optionalString(entry);
    if (!item) {
      return undefined;
    }
    normalized.push(item);
  }
  return normalized;
}

function normalizeMpAppContext(value: unknown): MpAppContext | undefined {
  const context = asRecord(value);
  if (!context) {
    return undefined;
  }
  const appId = optionalString(context.appId);
  const sessionId = optionalString(context.sessionId);
  const tenantId = optionalString(context.tenantId);
  const userId = optionalString(context.userId);
  const authLevel = optionalString(context.authLevel);
  const deploymentMode = optionalString(context.deploymentMode);
  const environment = optionalString(context.environment);
  const loginScope = optionalString(context.loginScope)?.toUpperCase();
  const dataScope = stringArray(context.dataScope);
  const permissionScope = stringArray(context.permissionScope);
  if (
    !appId
    || !sessionId
    || !tenantId
    || !userId
    || (authLevel !== "anonymous" && authLevel !== "password" && authLevel !== "mfa" && authLevel !== "system")
    || (deploymentMode !== "saas" && deploymentMode !== "local" && deploymentMode !== "private")
    || (environment !== "dev" && environment !== "test" && environment !== "prod")
    || (loginScope !== "TENANT" && loginScope !== "ORGANIZATION")
    || !dataScope
    || !permissionScope
  ) {
    return undefined;
  }

  const organizationId = optionalString(context.organizationId);
  const standardRoleCodes = context.standardRoleCodes === undefined
    ? undefined
    : stringArray(context.standardRoleCodes);
  if (context.standardRoleCodes !== undefined && !standardRoleCodes) {
    return undefined;
  }
  const userSurfaceRecord = asRecord(context.userSurface);
  const userSurfaceApp = userSurfaceRecord?.app;
  const userSurfaceOrganizationMember = userSurfaceRecord?.organizationMember;
  if (context.userSurface !== undefined && (
    typeof userSurfaceApp !== "boolean"
    || typeof userSurfaceOrganizationMember !== "boolean"
  )) {
    return undefined;
  }

  return {
    appId,
    authLevel,
    dataScope,
    deploymentMode,
    environment,
    loginScope,
    ...(organizationId ? { organizationId } : {}),
    permissionScope,
    sessionId,
    ...(standardRoleCodes ? { standardRoleCodes } : {}),
    tenantId,
    userId,
    ...(typeof userSurfaceApp === "boolean" && typeof userSurfaceOrganizationMember === "boolean" ? {
      userSurface: {
        app: userSurfaceApp,
        organizationMember: userSurfaceOrganizationMember,
      },
    } : {}),
  };
}

function isEligibleOrganizationId(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const normalized = optionalString(value);
  return Boolean(normalized) && normalized !== "0";
}

function assertMpSessionLoginScope(
  context: MpAppContext,
  requiredLoginScope?: "TENANT" | "ORGANIZATION",
): void {
  // Coherence of the projected scope and organization claims for either login
  // scope: ORGANIZATION requires a positive eligible organization id, TENANT
  // keeps the tenant-global sentinel '0' or an absent id.
  const coherent = context.loginScope === "ORGANIZATION"
    ? isEligibleOrganizationId(context.organizationId)
    : context.loginScope === "TENANT"
      && (context.organizationId === undefined || context.organizationId === "0");
  if (!coherent) {
    throw new MpOrganizationLoginRequiredError();
  }
  if (
    requiredLoginScope === "ORGANIZATION"
    && context.loginScope !== "ORGANIZATION"
  ) {
    throw new MpOrganizationLoginRequiredError();
  }
}

function normalizeLoginContextSelectionChallenge(
  value: unknown,
): MpLoginContextSelectionChallenge | undefined {
  const challenge = asRecord(value);
  if (!challenge) {
    return undefined;
  }
  const challengeType = optionalString(challenge.challengeType)
    || optionalString(challenge.challenge_type);
  const continuationToken = optionalString(challenge.continuationToken)
    || optionalString(challenge.continuation_token);
  if (
    (challengeType !== "LOGIN_CONTEXT_SELECTION" && challengeType !== "ORGANIZATION_SELECTION")
    || !continuationToken
  ) {
    return undefined;
  }
  const organizations: MpLoginContextOrganizationChoice[] = [];
  if (Array.isArray(challenge.organizations)) {
    for (const value of challenge.organizations) {
      const organization = asRecord(value);
      if (!organization) {
        continue;
      }
      const organizationId = optionalString(organization.organizationId)
        || optionalString(organization.organization_id)
        || optionalString(organization.id);
      if (!isEligibleOrganizationId(organizationId)) {
        continue;
      }
      const displayName = optionalString(organization.displayName)
        || optionalString(organization.display_name);
      const name = optionalString(organization.name);
      const tenantId = optionalString(organization.tenantId)
        || optionalString(organization.tenant_id);
      organizations.push({
        organizationId,
        ...(displayName ? { displayName } : {}),
        ...(name ? { name } : {}),
        ...(tenantId ? { tenantId } : {}),
      });
    }
  }
  return { challengeType, continuationToken, organizations };
}

function buildOrganizationLoginContextSelectionBody(
  continuationToken: string,
  organizationId: string,
): MpLoginContextSelectionBody {
  const normalizedOrganizationId = optionalString(organizationId);
  const normalizedContinuationToken = optionalString(continuationToken);
  if (!isEligibleOrganizationId(normalizedOrganizationId) || !normalizedContinuationToken) {
    throw new Error("Organization continuation credentials are required.");
  }
  return {
    continuationToken: normalizedContinuationToken,
    loginScope: "ORGANIZATION",
    organizationId: normalizedOrganizationId,
  };
}

export function normalizeMpSession(
  value: unknown,
  requiredLoginScope?: "TENANT" | "ORGANIZATION",
): MpSession | undefined {
  const pending: Record<string, unknown>[] = [];
  const root = asRecord(value);
  if (!root) {
    return undefined;
  }
  pending.push(root);
  const visited = new Set<Record<string, unknown>>();
  while (pending.length > 0) {
    const candidate = pending.pop();
    if (!candidate || visited.has(candidate)) {
      continue;
    }
    visited.add(candidate);
    const accessToken = optionalString(candidate.accessToken);
    const authToken = optionalString(candidate.authToken);
    if (accessToken && authToken) {
      const context = normalizeMpAppContext(candidate.context);
      if (context) {
        assertMpSessionLoginScope(context, requiredLoginScope);
        const refreshToken = optionalString(candidate.refreshToken);
        const user = asRecord(candidate.user);
        return {
          accessToken,
          authToken,
          context,
          ...(refreshToken ? { refreshToken } : {}),
          ...(user ? { user } : {}),
        };
      }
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

function normalizeOrganizationChoices(
  organizations: readonly MpLoginContextOrganizationChoice[],
): MpOrganizationChoice[] {
  const choices: MpOrganizationChoice[] = [];
  const seen = new Set<string>();
  for (const organization of organizations) {
    if (seen.has(organization.organizationId)) {
      continue;
    }
    seen.add(organization.organizationId);
    choices.push({
      displayName: organization.displayName || organization.name || organization.organizationId,
      organizationId: organization.organizationId,
      ...(organization.tenantId ? { tenantId: organization.tenantId } : {}),
    });
  }
  return choices;
}

interface AuthPayload {
  readonly challenge?: MpLoginContextSelectionChallenge;
  readonly value: Record<string, unknown>;
}

function findAuthPayload(value: unknown): AuthPayload | undefined {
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
    const challenge = normalizeLoginContextSelectionChallenge(candidate);
    if (challenge) {
      return { challenge, value: candidate };
    }
    if (optionalString(candidate.accessToken) && optionalString(candidate.authToken)) {
      return { value: candidate };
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

export function createMpSessionService(input: {
  readonly applicationAccessToken: string;
  readonly client: SdkworkAppClient;
  readonly codeHost: MpWechatCodeHost;
  readonly requiredLoginScope?: "TENANT" | "ORGANIZATION";
  readonly storage: MpSessionStorage;
  readonly tokenManager: AuthTokenManager;
}): MpSessionService {
  let current: MpSession | undefined;
  let pendingChallenge: MpLoginContextSelectionChallenge | undefined;

  function applyApplicationToken(): void {
    input.tokenManager.clearTokens();
    input.tokenManager.setAccessToken(input.applicationAccessToken);
  }

  function commit(session: MpSession): void {
    input.storage.set(MP_SESSION_STORAGE_KEY, JSON.stringify(session));
    current = session;
    input.tokenManager.setTokens({
      accessToken: session.accessToken,
      authToken: session.authToken,
      ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
    });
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

  function prepareLogin(): void {
    pendingChallenge = undefined;
    removeStoredSession();
  }

  function resolveLoginResponse(
    value: unknown,
    allowChallenge: boolean,
    expectedOrganizationId?: string,
    expectedLoginScope?: "TENANT" | "ORGANIZATION",
  ): MpLoginResult {
    const payload = findAuthPayload(value);
    if (!payload) {
      throw new Error("IAM returned an invalid session response.");
    }
    if (payload.challenge) {
      if (!allowChallenge) {
        pendingChallenge = undefined;
        resetToApplicationSession();
        throw new Error("IAM returned an unexpected login selection challenge.");
      }
      pendingChallenge = payload.challenge;
      return {
        organizations: normalizeOrganizationChoices(payload.challenge.organizations),
        status: "organization-selection-required",
      };
    }
    const session = normalizeMpSession(payload.value, input.requiredLoginScope);
    if (!session) {
      throw new Error("IAM returned an invalid organization session.");
    }
    if (expectedLoginScope !== undefined && session.context.loginScope !== expectedLoginScope) {
      pendingChallenge = undefined;
      resetToApplicationSession();
      throw new Error("IAM returned a session for a different login scope.");
    }
    if (expectedOrganizationId && session.context.organizationId !== expectedOrganizationId) {
      pendingChallenge = undefined;
      resetToApplicationSession();
      throw new Error("IAM returned a session for a different organization.");
    }
    commit(session);
    pendingChallenge = undefined;
    return { context: session.context, status: "authenticated" };
  }

  applyApplicationToken();

  return {
    async getAccountScopePolicy() {
      return resolveMpAccountScopePolicyFromRuntimeMetadata(
        await input.client.system.iam.runtime.retrieve(),
      );
    },
    getContext: () => current?.context,
    isAuthenticated: () => current !== undefined,
    cancelLogin() {
      pendingChallenge = undefined;
    },
    async continueOrganizationLogin(organizationId) {
      const challenge = pendingChallenge;
      const normalizedOrganizationId = optionalString(organizationId);
      if (!challenge) {
        throw new Error("No organization selection is pending.");
      }
      if (
        !normalizedOrganizationId
        || !challenge.organizations.some((organization) => organization.organizationId === normalizedOrganizationId)
      ) {
        throw new Error("Select an organization returned by IAM.");
      }

      current = undefined;
      applyApplicationToken();
      const body = buildOrganizationLoginContextSelectionBody(
        challenge.continuationToken,
        normalizedOrganizationId,
      );
      const response = challenge.challengeType === "ORGANIZATION_SELECTION"
        ? await input.client.auth.sessions.organizationSelection.create({
          continuationToken: challenge.continuationToken,
          organizationId: normalizedOrganizationId,
        })
        : await input.client.auth.sessions.loginContextSelection.create(body);
      const result = resolveLoginResponse(response, false, normalizedOrganizationId, "ORGANIZATION");
      if (result.status !== "authenticated") {
        throw new Error("IAM did not return an authenticated organization session.");
      }
      return result;
    },
    async continuePersonalLogin() {
      const challenge = pendingChallenge;
      if (!challenge) {
        throw new Error("No organization selection is pending.");
      }
      current = undefined;
      applyApplicationToken();
      const response = await input.client.auth.sessions.loginContextSelection.create({
        continuationToken: challenge.continuationToken,
        loginScope: "TENANT",
      });
      const result = resolveLoginResponse(response, false, undefined, "TENANT");
      if (result.status !== "authenticated") {
        throw new Error("IAM did not return an authenticated personal session.");
      }
      return result;
    },
    async login(account, password, loginScope = "ORGANIZATION") {
      const normalizedAccount = trim(account);
      if (!normalizedAccount || !trim(password)) {
        throw new Error("Account and password are required.");
      }
      const requestedScope: "TENANT" | "ORGANIZATION" = loginScope === "TENANT" ? "TENANT" : "ORGANIZATION";
      prepareLogin();
      const response = await input.client.auth.sessions.create({
        account: normalizedAccount,
        grantType: "password",
        loginScope: requestedScope,
        password,
      });
      return resolveLoginResponse(response, true, undefined, requestedScope);
    },
    async loginWithWechatCode(loginScope = "ORGANIZATION") {
      const requestedScope: "TENANT" | "ORGANIZATION" = loginScope === "TENANT" ? "TENANT" : "ORGANIZATION";
      prepareLogin();
      const response = await input.client.oauth.miniProgramSessions.create({
        jsCode: await input.codeHost.loginCode(),
        loginScope: requestedScope,
        providerCode: "wechat_mini_program",
      });
      return resolveLoginResponse(response, true, undefined, requestedScope);
    },
    async logout() {
      pendingChallenge = undefined;
      try {
        if (current) {
          await input.client.auth.sessions.current.delete();
        }
      } finally {
        removeStoredSession();
      }
    },
    async requestPasswordReset(account) {
      const normalizedAccount = trim(account);
      if (!normalizedAccount) {
        throw new Error("Account is required.");
      }
      await input.client.auth.passwordResetRequests.create({
        account: normalizedAccount,
        channel: "EMAIL",
      });
    },
    async resetPassword(resetInput) {
      const account = trim(resetInput.account);
      const code = trim(resetInput.code);
      if (!account || !code || !resetInput.newPassword) {
        throw new Error("Account, verification code, and new password are required.");
      }
      if (resetInput.newPassword !== resetInput.confirmPassword) {
        throw new Error("The passwords do not match.");
      }
      await input.client.auth.passwordResets.create({
        account,
        code,
        confirmPassword: resetInput.confirmPassword,
        newPassword: resetInput.newPassword,
      });
    },
    async restore() {
      pendingChallenge = undefined;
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
        cached = normalizeMpSession(JSON.parse(raw) as unknown, input.requiredLoginScope);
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
        validated = normalizeMpSession(
          await input.client.auth.sessions.current.retrieve(),
          input.requiredLoginScope,
        );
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
        try {
          removeStoredSession();
        } catch {
          resetToApplicationSession();
        }
        return false;
      }
      return true;
    },
  };
}
