import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createMpPageFactory } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/pages/pageFactory.ts", import.meta.url)),
);

function createPage(definition) {
  const page = {
    data: { ...definition.data },
    setData(data) { Object.assign(this.data, data); },
  };
  for (const [name, handler] of Object.entries(definition)) {
    if (typeof handler === "function") page[name] = handler;
  }
  return page;
}

function createRuntime(overrides = {}) {
  const navigation = [];
  let authenticated = true;
  const uploads = [];
  return {
    navigation,
    uploads,
    runtime: {
      config: { environment: "development", profileId: "standalone.development" },
      drive: {
        async uploadImage() {
          uploads.push("image");
          return { nodeId: "node-1", uploadItemId: "item-1", uploadSessionId: "session-1" };
        },
      },
      navigation: {
        navigateTo(path) { navigation.push(["navigateTo", path]); },
        reLaunch(path) { navigation.push(["reLaunch", path]); },
      },
      sessionService: {
        isAuthenticated() { return authenticated; },
        async login() { authenticated = true; },
        async loginWithWechatCode() { authenticated = true; },
        async logout() {
          authenticated = false;
          if (overrides.logoutError) throw overrides.logoutError;
        },
      },
      ...overrides.runtime,
    },
  };
}

test("files page invokes the injected Drive capability and projects its result", async () => {
  const harness = createRuntime();
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.files"));
  await page.onChooseImage();
  assert.deepEqual(harness.uploads, ["image"]);
  assert.equal(page.data.uploadStatus, "completed");
  assert.equal(page.data.nodeId, "node-1");
  assert.equal(page.data.busy, false);
});

test("files page projects Drive failure into retryable presentation state", async () => {
  const harness = createRuntime({
    runtime: {
      drive: { async uploadImage() { throw new Error("offline"); } },
    },
  });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.files"));
  await page.onChooseImage();
  assert.equal(page.data.uploadStatus, "failed");
  assert.equal(page.data.busy, false);
  assert.match(page.data.errorText, /Upload failed/u);

  page.onRetry();
  assert.equal(page.data.uploadStatus, "idle");
  assert.equal(page.data.errorText, "");
  assert.equal(page.data.uploadText, "");
});

test("successful password login clears the password before navigation", async () => {
  const harness = createRuntime();
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  page.data.account = "account";
  page.data.password = "secret";
  await page.onLogin();
  assert.equal(page.data.password, "");
  assert.deepEqual(harness.navigation, [["reLaunch", "pages/overview/index"]]);
});

test("sign-out clears authenticated UI state and navigates even when remote logout rejects", async () => {
  const harness = createRuntime({ logoutError: new Error("offline") });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.overview"));
  page.data.authenticated = true;
  await page.onSignOut();
  assert.equal(page.data.authenticated, false);
  assert.equal(page.data.busy, false);
  assert.match(page.data.errorText, /Sign out failed/u);
  assert.deepEqual(harness.navigation, [["reLaunch", "pages/login/index"]]);
});
