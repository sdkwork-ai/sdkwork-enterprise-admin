import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTokenManager } from "@sdkwork/sdk-common";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createMpSessionService, normalizeMpSession } =
  await loadTypeScriptModule(fileURLToPath(new URL("../src/session/session.ts", import.meta.url)));
const APPLICATION_TOKEN = "public.application.token";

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
  const calls = { create: [], remove: 0, restore: 0 };
  const client = {
    auth: {
      sessions: {
        async create(input) {
          calls.create.push(input);
          return options.response ?? {
            data: { session: { accessToken: "session.access", authToken: "session.auth" } },
          };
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
              data: { item: { accessToken: "current.access", authToken: "current.auth" } },
            };
          },
        },
      },
    },
    oauth: { miniProgramSessions: { async create() { return options.response; } } },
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

test("normalizeMpSession finds a complete session in nested session/item/data envelopes", () => {
  const session = normalizeMpSession({
    code: 0,
    data: {
      item: {
        session: {
          accessToken: " access ",
          authToken: " auth ",
          refreshToken: " refresh ",
          user: { id: "user-1" },
        },
      },
    },
  });
  assert.deepEqual(session, {
    accessToken: "access",
    authToken: "auth",
    refreshToken: "refresh",
    user: { id: "user-1" },
  });
});

test("normalizeMpSession skips incomplete candidates and terminates on cycles", () => {
  const root = { session: { accessToken: "incomplete" } };
  root.session.self = root;
  root.item = { data: { accessToken: "nested.access", authToken: "nested.auth" } };
  assert.deepEqual(normalizeMpSession(root), {
    accessToken: "nested.access",
    authToken: "nested.auth",
  });
  assert.equal(normalizeMpSession({ session: { accessToken: "only" } }), undefined);
  assert.equal(normalizeMpSession(null), undefined);
});

test("password login rejects blank account or password before IAM dispatch", async () => {
  const blankAccount = createHarness();
  await assert.rejects(blankAccount.service.login("  ", "secret"), /required/u);
  const blankPassword = createHarness();
  await assert.rejects(blankPassword.service.login("account", "\t"), /required/u);
  assert.equal(blankAccount.calls.create.length, 0);
  assert.equal(blankPassword.calls.create.length, 0);
});

test("password login trims account but preserves the submitted password", async () => {
  const harness = createHarness();
  await harness.service.login("  account@example.com  ", "  password with spaces  ");
  assert.deepEqual(harness.calls.create, [{
    account: "account@example.com",
    grantType: "password",
    password: "  password with spaces  ",
  }]);
  assert.equal(harness.service.isAuthenticated(), true);
  assert.equal(harness.tokenManager.getAccessToken(), "session.access");
  assert.equal(harness.tokenManager.getAuthToken(), "session.auth");
});

test("session persistence happens before in-memory and token-manager mutation", async () => {
  const harness = createHarness();
  const originalSet = harness.storage.set.bind(harness.storage);
  harness.storage.set = (key, value) => {
    assert.equal(harness.service.isAuthenticated(), false);
    assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
    originalSet(key, value);
  };
  await harness.service.login("account", "password");
  assert.equal(harness.service.isAuthenticated(), true);
  assert.equal(harness.tokenManager.getAccessToken(), "session.access");
});

test("failed session persistence leaves the previous in-memory public session intact", async () => {
  const harness = createHarness();
  harness.storage.set = () => { throw new Error("storage full"); };
  await assert.rejects(harness.service.login("account", "password"), /storage full/u);
  assert.equal(harness.service.isAuthenticated(), false);
  assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
  assert.equal(harness.tokenManager.getAuthToken(), undefined);
});

test("construction and missing or invalid restore establish the public application token", async () => {
  for (const stored of [null, "not-json", JSON.stringify({ accessToken: "incomplete" })]) {
    const harness = createHarness({ stored });
    assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
    assert.equal(await harness.service.restore(), false);
    assert.equal(harness.service.isAuthenticated(), false);
    assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
    assert.equal(harness.tokenManager.getAuthToken(), undefined);
    assert.equal(harness.storage.read(), null);
    assert.equal(harness.calls.restore, 0);
  }
});

test("restore validates a complete persisted session through IAM before committing it", async () => {
  const harness = createHarness({
    stored: JSON.stringify({
      item: { data: { accessToken: "saved.access", authToken: "saved.auth", refreshToken: "saved.refresh" } },
    }),
  });
  assert.equal(await harness.service.restore(), true);
  assert.equal(harness.calls.restore, 1);
  assert.equal(harness.service.isAuthenticated(), true);
  assert.equal(harness.tokenManager.getAccessToken(), "current.access");
  assert.equal(harness.tokenManager.getAuthToken(), "current.auth");
  assert.equal(harness.tokenManager.getRefreshToken(), "saved.refresh");
});

test("failed restore persistence clears validated credentials and fails closed", async () => {
  const harness = createHarness({
    stored: JSON.stringify({ accessToken: "saved.access", authToken: "saved.auth" }),
  });
  harness.storage.set = () => { throw new Error("storage full"); };
  assert.equal(await harness.service.restore(), false);
  assert.equal(harness.calls.restore, 1);
  assert.equal(harness.service.isAuthenticated(), false);
  assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
  assert.equal(harness.tokenManager.getAuthToken(), undefined);
  assert.equal(harness.tokenManager.getRefreshToken(), undefined);
});

test("failed current-session validation clears the cached session and fails closed", async () => {
  for (const options of [
    { restoreError: new Error("unauthorized") },
    { currentResponse: { data: { item: { accessToken: "incomplete" } } } },
  ]) {
    const harness = createHarness({
      ...options,
      stored: JSON.stringify({ accessToken: "saved.access", authToken: "saved.auth" }),
    });
    assert.equal(await harness.service.restore(), false);
    assert.equal(harness.calls.restore, 1);
    assert.equal(harness.service.isAuthenticated(), false);
    assert.equal(harness.storage.read(), null);
    assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
    assert.equal(harness.tokenManager.getAuthToken(), undefined);
    assert.equal(harness.tokenManager.getRefreshToken(), undefined);
  }
});

test("logout clears local state and restores the public token when remote deletion fails", async () => {
  const harness = createHarness({ logoutError: new Error("offline") });
  await harness.service.login("account", "password");
  await assert.rejects(harness.service.logout(), /offline/u);
  assert.equal(harness.calls.remove, 1);
  assert.equal(harness.storage.read(), null);
  assert.equal(harness.service.isAuthenticated(), false);
  assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
  assert.equal(harness.tokenManager.getAuthToken(), undefined);
  assert.equal(harness.tokenManager.getRefreshToken(), undefined);
});

test("logout restores the public token even when local removal fails", async () => {
  const harness = createHarness();
  await harness.service.login("account", "password");
  harness.storage.remove = () => { throw new Error("storage unavailable"); };
  await assert.rejects(harness.service.logout(), /storage unavailable/u);
  assert.equal(harness.service.isAuthenticated(), false);
  assert.equal(harness.tokenManager.getAccessToken(), APPLICATION_TOKEN);
  assert.equal(harness.tokenManager.getAuthToken(), undefined);
});
