import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTokenManager } from "@sdkwork/sdk-common";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const {
  createMpSessionService,
  MP_ORGANIZATION_LOGIN_REQUIRED_CODE,
  MP_SESSION_STORAGE_KEY,
  normalizeMpSession,
  resolveMpAccountScopePolicyFromRuntimeMetadata,
  resolveMpAllowedLoginScopes,
  resolveMpLoginMode,
} = await loadTypeScriptModule(fileURLToPath(new URL("../src/session/session.ts", import.meta.url)));
const APPLICATION_TOKEN = "public.application.token";

function organizationContext(overrides = {}) {
  return {
    appId: "enterprise-admin",
    authLevel: "password",
    dataScope: ["organization:o1"],
    deploymentMode: "saas",
    environment: "test",
    loginScope: "ORGANIZATION",
    organizationId: "o1",
    permissionScope: ["enterprise:read"],
    sessionId: "session-1",
    tenantId: "tenant-1",
    userId: "user-1",
    ...overrides,
  };
}

function organizationSession(overrides = {}) {
  return {
    accessToken: "session.access",
    authToken: "session.auth",
    context: organizationContext(),
    ...overrides,
  };
}

function loginChallenge(overrides = {}) {
  return {
    challengeType: "LOGIN_CONTEXT_SELECTION",
    continuationToken: "continuation-token",
    organizations: [
      { organizationId: "o1", displayName: "First organization", tenantId: "tenant-1" },
      { organizationId: "o2", displayName: "Second organization", tenantId: "tenant-2" },
    ],
    ...overrides,
  };
}

function createStorage(initialValue = null) {
  let value = initialValue;
  const calls = [];
  return {
    calls,
    get(key) {
      calls.push(["get", key]);
      return value;
    },
    remove(key) {
      calls.push(["remove", key]);
      value = null;
    },
    set(key, nextValue) {
      calls.push(["set", key]);
      value = nextValue;
    },
    read() {
      return value;
    },
  };
}

function createHarness(options = {}) {
  const tokenManager = createTokenManager({ accessToken: "stale.token" });
  const storage = createStorage(options.stored ?? null);
  const calls = {
    create: [],
    legacyContinue: [],
    officialContinue: [],
    remove: 0,
    restore: 0,
    wechat: [],
  };
  const client = {
    auth: {
      sessions: {
        async create(input) {
          calls.create.push(input);
          return options.response ?? { data: { session: organizationSession() } };
        },
        loginContextSelection: {
          async create(input) {
            calls.officialContinue.push(input);
            if (options.continuationError) throw options.continuationError;
            return options.continuationResponse ?? {
              data: {
                item: organizationSession({
                  accessToken: "selected.access",
                  authToken: "selected.auth",
                  context: organizationContext({
                    dataScope: [`organization:${input.organizationId}`],
                    organizationId: input.organizationId,
                    sessionId: "session-2",
                  }),
                }),
              },
            };
          },
        },
        organizationSelection: {
          async create(input) {
            calls.legacyContinue.push(input);
            if (options.continuationError) throw options.continuationError;
            return options.continuationResponse ?? {
              data: {
                item: organizationSession({
                  accessToken: "legacy.access",
                  authToken: "legacy.auth",
                  context: organizationContext({
                    dataScope: [`organization:${input.organizationId}`],
                    organizationId: input.organizationId,
                    sessionId: "session-2",
                  }),
                }),
              },
            };
          },
        },
        current: {
          async delete() {
            calls.remove += 1;
            if (options.logoutError) throw options.logoutError;
          },
          async retrieve() {
            calls.restore += 1;
            if (options.restoreError) throw options.restoreError;
            return options.currentResponse ?? {
              data: {
                item: organizationSession({
                  accessToken: "current.access",
                  authToken: "current.auth",
                  refreshToken: "current.refresh",
                }),
              },
            };
          },
        },
      },
    },
    oauth: {
      miniProgramSessions: {
        async create(input) {
          calls.wechat.push(input);
          return options.response;
        },
      },
    },
    system: {
      iam: {
        runtime: {
          async retrieve() {
            return options.accountScopeResponse ?? {};
          },
        },
      },
    },
  };
  const service = createMpSessionService({
    applicationAccessToken: APPLICATION_TOKEN,
    client,
    codeHost: { async loginCode() { return "wechat-code"; } },
    storage,
    tokenManager,
  });
  return { calls, client, service, storage, tokenManager };
}

function assertPublicSession(harness) {
  assert.equal(harness.service.isAuthenticated(), false);
  assert.equal(harness.service.getContext(), undefined);
  assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
  assert.equal(harness.tokenManager.getAuthToken(), undefined);
  assert.equal(harness.tokenManager.getRefreshToken(), undefined);
}

test("normalizeMpSession finds a complete organization session in nested envelopes", () => {
  const session = normalizeMpSession({
    code: 0,
    data: {
      item: {
        session: {
          accessToken: " access ",
          authToken: " auth ",
          refreshToken: " refresh ",
          context: organizationContext(),
          user: { id: "user-1" },
        },
      },
    },
  });
  assert.deepEqual(session, {
    accessToken: "access",
    authToken: "auth",
    refreshToken: "refresh",
    context: organizationContext(),
    user: { id: "user-1" },
  });
});

test("normalizeMpSession skips incomplete candidates and terminates on cycles", () => {
  const root = { session: { accessToken: "incomplete" } };
  root.session.self = root;
  root.item = { data: organizationSession({ accessToken: "nested.access", authToken: "nested.auth" }) };
  assert.deepEqual(normalizeMpSession(root), organizationSession({
    accessToken: "nested.access",
    authToken: "nested.auth",
  }));
  assert.equal(normalizeMpSession({ session: { accessToken: "only" } }), undefined);
  assert.equal(normalizeMpSession({ accessToken: "access", authToken: "auth" }), undefined);
  assert.equal(normalizeMpSession(null), undefined);
});

test("normalizeMpSession accepts coherent TENANT and ORGANIZATION contexts and rejects contradictions", () => {
  const tenant = organizationSession({
    context: organizationContext({ loginScope: "TENANT", organizationId: "0", dataScope: ["tenant:tenant-1"] }),
  });
  assert.deepEqual(normalizeMpSession(tenant), tenant);
  const tenantWithoutOrg = organizationSession({
    context: organizationContext({ loginScope: "TENANT", organizationId: undefined, dataScope: ["tenant:tenant-1"] }),
  });
  const normalizedTenant = normalizeMpSession(tenantWithoutOrg);
  assert.equal(normalizedTenant?.context.loginScope, "TENANT");
  assert.equal(normalizedTenant?.context.organizationId, undefined);
  for (const context of [
    organizationContext({ loginScope: "TENANT", organizationId: "o1" }),
    organizationContext({ organizationId: "0" }),
    organizationContext({ organizationId: " 0 " }),
  ]) {
    assert.throws(
      () => normalizeMpSession(organizationSession({ context })),
      (error) => error?.code === MP_ORGANIZATION_LOGIN_REQUIRED_CODE,
    );
  }
});

test("password login rejects blank account or password before IAM dispatch", async () => {
  const blankAccount = createHarness();
  await assert.rejects(blankAccount.service.login("  ", "secret"), /required/u);
  const blankPassword = createHarness();
  await assert.rejects(blankPassword.service.login("account", "\t"), /required/u);
  assert.equal(blankAccount.calls.create.length, 0);
  assert.equal(blankPassword.calls.create.length, 0);
});

test("password login trims account, preserves password, and exposes only organization context", async () => {
  const harness = createHarness();
  const result = await harness.service.login("  account@example.com  ", "  password with spaces  ");
  assert.deepEqual(harness.calls.create, [{
    account: "account@example.com",
    grantType: "password",
    loginScope: "ORGANIZATION",
    password: "  password with spaces  ",
  }]);
  assert.equal(result.status, "authenticated");
  assert.equal("accessToken" in result, false);
  assert.deepEqual(harness.service.getContext(), organizationContext());
  assert.equal(harness.tokenManager.getAccessToken(), "session.access");
  assert.equal(harness.tokenManager.getAuthToken(), "session.auth");
});

test("password login returns all organization choices without selecting or persisting a session", async () => {
  const harness = createHarness({ response: { data: { item: loginChallenge() } } });
  const result = await harness.service.login("account", "password");
  assert.deepEqual(result, {
    status: "organization-selection-required",
    organizations: [
      { organizationId: "o1", displayName: "First organization", tenantId: "tenant-1" },
      { organizationId: "o2", displayName: "Second organization", tenantId: "tenant-2" },
    ],
  });
  assert.equal("continuationToken" in result, false);
  assertPublicSession(harness);
  assert.equal(harness.storage.read(), null);
  assert.equal(harness.calls.officialContinue.length, 0);
  assert.equal(harness.calls.legacyContinue.length, 0);
});

test("challenge normalization accepts contract aliases and filters ineligible or duplicate organizations", async () => {
  const harness = createHarness({
    response: {
      data: {
        challenge_type: "LOGIN_CONTEXT_SELECTION",
        continuation_token: "aliased-continuation",
        organizations: [
          { organization_id: "o1", display_name: "Aliased organization", tenant_id: "tenant-1" },
          { id: "0", name: "Personal scope" },
          { id: "o2", name: "Named organization" },
          { organizationId: "o1", displayName: "Duplicate" },
        ],
      },
    },
  });
  assert.deepEqual(await harness.service.login("account", "password"), {
    status: "organization-selection-required",
    organizations: [
      { organizationId: "o1", displayName: "Aliased organization", tenantId: "tenant-1" },
      { organizationId: "o2", displayName: "Named organization" },
    ],
  });
  await harness.service.continueOrganizationLogin("o2");
  assert.deepEqual(harness.calls.officialContinue, [{
    continuationToken: "aliased-continuation",
    loginScope: "ORGANIZATION",
    organizationId: "o2",
  }]);
});

test("an empty organization challenge remains an explicit empty selection state", async () => {
  const harness = createHarness({ response: { data: loginChallenge({ organizations: [] }) } });
  assert.deepEqual(await harness.service.login("account", "password"), {
    status: "organization-selection-required",
    organizations: [],
  });
  assertPublicSession(harness);
});

test("WeChat login recognizes a challenge and does not navigate or commit credentials", async () => {
  const harness = createHarness({ response: { data: loginChallenge() } });
  const result = await harness.service.loginWithWechatCode();
  assert.equal(result.status, "organization-selection-required");
  assert.deepEqual(harness.calls.wechat, [{ jsCode: "wechat-code", loginScope: "ORGANIZATION", providerCode: "wechat_mini_program" }]);
  assertPublicSession(harness);
  assert.equal(harness.storage.read(), null);
});

test("organization continuation uses the official SDK method and commits the selected context", async () => {
  const harness = createHarness({ response: { data: loginChallenge() } });
  await harness.service.login("account", "password");
  const result = await harness.service.continueOrganizationLogin("o2");
  assert.deepEqual(harness.calls.officialContinue, [{
    continuationToken: "continuation-token",
    loginScope: "ORGANIZATION",
    organizationId: "o2",
  }]);
  assert.equal(harness.calls.legacyContinue.length, 0);
  assert.equal(result.status, "authenticated");
  assert.equal(harness.service.getContext()?.organizationId, "o2");
  assert.equal(harness.tokenManager.getAccessToken(), "selected.access");
  assert.equal(harness.tokenManager.getAuthToken(), "selected.auth");
  assert.equal(JSON.parse(harness.storage.read()).context.organizationId, "o2");
  await assert.rejects(harness.service.continueOrganizationLogin("o2"), /No organization selection/u);
});

test("legacy organization challenges use the compatibility SDK method", async () => {
  const harness = createHarness({
    response: { data: loginChallenge({ challengeType: "ORGANIZATION_SELECTION" }) },
  });
  await harness.service.login("account", "password");
  await harness.service.continueOrganizationLogin("o1");
  assert.deepEqual(harness.calls.legacyContinue, [{
    continuationToken: "continuation-token",
    organizationId: "o1",
  }]);
  assert.equal(harness.calls.officialContinue.length, 0);
  assert.equal(harness.tokenManager.getAccessToken(), "legacy.access");
});

test("continuation rejects unoffered and platform organization ids before SDK dispatch", async () => {
  for (const organizationId of ["other", "0", " "]) {
    const harness = createHarness({ response: { data: loginChallenge() } });
    await harness.service.login("account", "password");
    await assert.rejects(harness.service.continueOrganizationLogin(organizationId), /returned by IAM/u);
    assert.equal(harness.calls.officialContinue.length, 0);
    assert.equal(harness.calls.legacyContinue.length, 0);
    assertPublicSession(harness);
  }
});

test("continuation fails closed when IAM returns a personal session", async () => {
  const harness = createHarness({
    response: { data: loginChallenge() },
    continuationResponse: {
      data: organizationSession({
        context: organizationContext({ loginScope: "TENANT", organizationId: "0" }),
      }),
    },
  });
  await harness.service.login("account", "password");
  await assert.rejects(
    harness.service.continueOrganizationLogin("o1"),
    /different login scope/u,
  );
  assertPublicSession(harness);
  assert.equal(harness.storage.read(), null);
});

test("continuation fails closed when IAM returns a different organization context", async () => {
  const harness = createHarness({
    response: { data: loginChallenge() },
    continuationResponse: {
      data: organizationSession({
        context: organizationContext({ organizationId: "o2" }),
      }),
    },
  });
  await harness.service.login("account", "password");
  await assert.rejects(harness.service.continueOrganizationLogin("o1"), /different organization/u);
  assertPublicSession(harness);
  assert.equal(harness.storage.read(), null);
  await assert.rejects(harness.service.continueOrganizationLogin("o1"), /No organization selection/u);
});

test("direct personal login with explicit TENANT scope commits the tenant-global session", async () => {
  const tenantSession = organizationSession({
    context: organizationContext({ loginScope: "TENANT", organizationId: "0", dataScope: ["tenant:tenant-1"] }),
  });
  const harness = createHarness({ response: { data: tenantSession } });
  const result = await harness.service.login("account", "password", "TENANT");
  assert.equal(result.status, "authenticated");
  assert.equal(harness.calls.create[0].loginScope, "TENANT");
  assert.equal(harness.service.getContext()?.loginScope, "TENANT");
  assert.equal(harness.service.getContext()?.organizationId, "0");
  assert.equal(harness.tokenManager.getAccessToken(), "session.access");
  assert.equal(harness.tokenManager.getAuthToken(), "session.auth");
  assert.equal(JSON.parse(harness.storage.read()).context.loginScope, "TENANT");
});

test("direct personal login fails closed when the requested scope is not returned", async () => {
  const tenantHarness = createHarness({
    response: {
      data: organizationSession({
        context: organizationContext({ loginScope: "TENANT", organizationId: "0" }),
      }),
    },
  });
  await assert.rejects(
    tenantHarness.service.login("account", "password"),
    /different login scope/u,
  );
  assertPublicSession(tenantHarness);
  assert.equal(tenantHarness.storage.read(), null);

  const organizationHarness = createHarness({
    response: { data: organizationSession() },
  });
  await assert.rejects(
    organizationHarness.service.login("account", "password", "TENANT"),
    /different login scope/u,
  );
  assertPublicSession(organizationHarness);
  assert.equal(organizationHarness.storage.read(), null);
});

test("challenge continuation can commit a personal TENANT session", async () => {
  const tenantSession = organizationSession({
    accessToken: "personal.access",
    authToken: "personal.auth",
    context: organizationContext({ loginScope: "TENANT", organizationId: "0", dataScope: ["tenant:tenant-1"], sessionId: "session-2" }),
  });
  const harness = createHarness({
    response: { data: loginChallenge() },
    continuationResponse: { data: { item: tenantSession } },
  });
  await harness.service.login("account", "password");
  const result = await harness.service.continuePersonalLogin();
  assert.deepEqual(harness.calls.officialContinue, [{
    continuationToken: "continuation-token",
    loginScope: "TENANT",
  }]);
  assert.equal(result.status, "authenticated");
  assert.equal(harness.service.getContext()?.loginScope, "TENANT");
  assert.equal(harness.tokenManager.getAccessToken(), "personal.access");
  assert.equal(JSON.parse(harness.storage.read()).context.loginScope, "TENANT");
});

test("cancelLogin discards the transient continuation and prevents continuation", async () => {
  const harness = createHarness({ response: { data: loginChallenge() } });
  await harness.service.login("account", "password");
  harness.service.cancelLogin();
  await assert.rejects(harness.service.continueOrganizationLogin("o1"), /No organization selection/u);
  assert.equal(harness.calls.officialContinue.length, 0);
  assertPublicSession(harness);
});

test("session persistence happens before in-memory and token-manager mutation", async () => {
  const harness = createHarness();
  const originalSet = harness.storage.set.bind(harness.storage);
  harness.storage.set = (key, value) => {
    assert.equal(key, MP_SESSION_STORAGE_KEY);
    assert.equal(harness.service.isAuthenticated(), false);
    assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
    originalSet(key, value);
  };
  await harness.service.login("account", "password");
  assert.equal(harness.service.isAuthenticated(), true);
  assert.equal(harness.tokenManager.getAccessToken(), "session.access");
});

test("failed session persistence leaves the public session intact", async () => {
  const harness = createHarness();
  harness.storage.set = () => { throw new Error("storage full"); };
  await assert.rejects(harness.service.login("account", "password"), /storage full/u);
  assertPublicSession(harness);
});

test("construction and missing, malformed, or legacy token-only restore fail closed without network", async () => {
  for (const stored of [
    null,
    "not-json",
    JSON.stringify({ accessToken: "incomplete" }),
    JSON.stringify({ accessToken: "saved.access", authToken: "saved.auth" }),
  ]) {
    const harness = createHarness({ stored });
    assertPublicSession(harness);
    assert.equal(await harness.service.restore(), false);
    assertPublicSession(harness);
    assert.equal(harness.storage.read(), null);
    assert.equal(harness.calls.restore, 0);
  }
});

test("restore validates persisted organization context through IAM before committing", async () => {
  const harness = createHarness({
    stored: JSON.stringify({
      item: {
        data: organizationSession({
          accessToken: "saved.access",
          authToken: "saved.auth",
          refreshToken: "saved.refresh",
        }),
      },
    }),
    currentResponse: {
      data: {
        item: organizationSession({
          accessToken: "current.access",
          authToken: "current.auth",
          context: organizationContext({ organizationId: "o2", sessionId: "session-2" }),
        }),
      },
    },
  });
  assert.equal(await harness.service.restore(), true);
  assert.equal(harness.calls.restore, 1);
  assert.equal(harness.service.isAuthenticated(), true);
  assert.equal(harness.service.getContext()?.organizationId, "o2");
  assert.equal(harness.tokenManager.getAccessToken(), "current.access");
  assert.equal(harness.tokenManager.getAuthToken(), "current.auth");
  assert.equal(harness.tokenManager.getRefreshToken(), "saved.refresh");
});

test("failed restore persistence clears validated credentials and fails closed", async () => {
  const harness = createHarness({ stored: JSON.stringify(organizationSession()) });
  harness.storage.set = () => { throw new Error("storage full"); };
  assert.equal(await harness.service.restore(), false);
  assert.equal(harness.calls.restore, 1);
  assertPublicSession(harness);
});

test("failed or context-free current-session validation clears cache and fails closed", async () => {
  for (const options of [
    { restoreError: new Error("unauthorized") },
    { currentResponse: { data: { item: { accessToken: "incomplete" } } } },
    { currentResponse: { data: { item: organizationSession({ context: undefined }) } } },
  ]) {
    const harness = createHarness({ ...options, stored: JSON.stringify(organizationSession()) });
    assert.equal(await harness.service.restore(), false);
    assert.equal(harness.calls.restore, 1);
    assertPublicSession(harness);
    assert.equal(harness.storage.read(), null);
  }
});

test("restore accepts a persisted personal TENANT session validated by IAM", async () => {
  const tenantSession = organizationSession({
    context: organizationContext({ loginScope: "TENANT", organizationId: "0", dataScope: ["tenant:tenant-1"] }),
  });
  const harness = createHarness({
    stored: JSON.stringify(tenantSession),
    currentResponse: {
      data: {
        item: organizationSession({
          accessToken: "current.access",
          authToken: "current.auth",
          context: organizationContext({ loginScope: "TENANT", organizationId: "0", dataScope: ["tenant:tenant-1"] }),
        }),
      },
    },
  });
  assert.equal(await harness.service.restore(), true);
  assert.equal(harness.calls.restore, 1);
  assert.equal(harness.service.getContext()?.loginScope, "TENANT");
  assert.equal(harness.service.getContext()?.organizationId, "0");
  assert.equal(harness.tokenManager.getAccessToken(), "current.access");
});

test("logout clears a pending challenge without calling current-session deletion", async () => {
  const harness = createHarness({ response: { data: loginChallenge() } });
  await harness.service.login("account", "password");
  await harness.service.logout();
  assert.equal(harness.calls.remove, 0);
  await assert.rejects(harness.service.continueOrganizationLogin("o1"), /No organization selection/u);
  assertPublicSession(harness);
});

test("logout clears local state and restores the public token when remote deletion fails", async () => {
  const harness = createHarness({ logoutError: new Error("offline") });
  await harness.service.login("account", "password");
  await assert.rejects(harness.service.logout(), /offline/u);
  assert.equal(harness.calls.remove, 1);
  assert.equal(harness.storage.read(), null);
  assertPublicSession(harness);
});

test("logout restores the public token even when local removal fails", async () => {
  const harness = createHarness();
  await harness.service.login("account", "password");
  harness.storage.remove = () => { throw new Error("storage unavailable"); };
  await assert.rejects(harness.service.logout(), /storage unavailable/u);
  assertPublicSession(harness);
});

test("reads the IAM runtime account-scope policy and derives allowed login scopes", async () => {
  const enterpriseOnlyPolicy = resolveMpAccountScopePolicyFromRuntimeMetadata({
    auth: {
      accountScopePolicy: {
        personalLoginEnabled: false,
        enterpriseLoginEnabled: true,
        personalRegistrationEnabled: true,
        enterpriseRegistrationEnabled: true,
      },
    },
  });
  assert.deepEqual(enterpriseOnlyPolicy, {
    personalLoginEnabled: false,
    enterpriseLoginEnabled: true,
    personalRegistrationEnabled: false,
    enterpriseRegistrationEnabled: true,
  });
  assert.equal(resolveMpLoginMode(enterpriseOnlyPolicy), "ENTERPRISE_ONLY");
  assert.deepEqual(resolveMpAllowedLoginScopes(enterpriseOnlyPolicy), ["ORGANIZATION"]);

  const bothDisabled = resolveMpAccountScopePolicyFromRuntimeMetadata({
    accountScopePolicy: {
      personalLoginEnabled: false,
      enterpriseLoginEnabled: false,
    },
  });
  assert.equal(resolveMpLoginMode(bothDisabled), "UNAVAILABLE");
  assert.deepEqual(resolveMpAllowedLoginScopes(bothDisabled), []);
});

test("session service exposes the account-scope policy through the runtime resource", async () => {
  const harness = createHarness({
    accountScopeResponse: {
      accountScopePolicy: {
        personalLoginEnabled: true,
        enterpriseLoginEnabled: false,
        personalRegistrationEnabled: true,
        enterpriseRegistrationEnabled: false,
      },
    },
  });
  assert.deepEqual(await harness.service.getAccountScopePolicy(), {
    personalLoginEnabled: true,
    enterpriseLoginEnabled: false,
    personalRegistrationEnabled: true,
    enterpriseRegistrationEnabled: false,
  });
});

test("concurrent account-scope policy reads share one in-flight runtime request", async () => {
  const harness = createHarness();
  let reads = 0;
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  harness.client.system.iam.runtime.retrieve = async () => {
    reads += 1;
    await gate;
    return {
      accountScopePolicy: {
        personalLoginEnabled: true,
        enterpriseLoginEnabled: false,
      },
    };
  };
  const first = harness.service.getAccountScopePolicy();
  const second = harness.service.getAccountScopePolicy();
  release();
  const [firstPolicy, secondPolicy] = await Promise.all([first, second]);
  assert.equal(reads, 1);
  assert.deepEqual(firstPolicy, secondPolicy);
  assert.equal(firstPolicy?.enterpriseLoginEnabled, false);

  await harness.service.getAccountScopePolicy();
  assert.equal(reads, 2);
});

test("password reset requests and resets go through the generated IAM app SDK", async () => {
  const harness = createHarness();
  const resetRequests = [];
  const resets = [];
  harness.client.auth.passwordResetRequests = {
    async create(body) {
      resetRequests.push(body);
    },
  };
  harness.client.auth.passwordResets = {
    async create(body) {
      resets.push(body);
    },
  };

  await harness.service.requestPasswordReset(" owner@example.com ");
  assert.deepEqual(resetRequests, [
    { account: "owner@example.com", channel: "EMAIL" },
  ]);

  await harness.service.resetPassword({
    account: " owner@example.com ",
    code: " 123456 ",
    confirmPassword: "NewPassw0rd!",
    newPassword: "NewPassw0rd!",
  });
  assert.deepEqual(resets, [
    {
      account: "owner@example.com",
      code: "123456",
      confirmPassword: "NewPassw0rd!",
      newPassword: "NewPassw0rd!",
    },
  ]);
});
