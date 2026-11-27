import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createDriveUploadPort } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/services/driveUploadService.ts", import.meta.url)),
);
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
  const file = {
    name: "photo.png",
    size: 3,
    type: "image/png",
    async readRange(offset, length) { return new Uint8Array([1, 2, 3]).buffer.slice(offset, offset + length); },
  };
  const uploads = [];
  return {
    file,
    navigation,
    uploads,
    runtime: {
      config: { environment: "development", profileId: "standalone.development" },
      media: { async chooseImage() { return file; } },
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
      uploadPort: {
        async uploadAttachment(input) {
          uploads.push(input);
          return { nodeId: "node-1", uploadItemId: "item-1", uploadSessionId: "session-1" };
        },
      },
      ...overrides.runtime,
    },
  };
}

test("Drive upload port delegates only to client.uploader.uploadAttachment", async () => {
  let received;
  const client = {
    uploader: {
      async uploadAttachment(input) {
        received = input;
        return { uploadItem: { id: "item-1", nodeId: "node-1" }, uploadSession: { id: "session-1" } };
      },
    },
  };
  const file = {
    name: "photo.png",
    size: 3,
    type: "image/png",
    async readRange(offset, length) { return new Uint8Array([1, 2, 3]).buffer.slice(offset, offset + length); },
  };
  const result = await createDriveUploadPort(client, {
    appResourceId: "sdkwork-enterprise-admin",
    appResourceType: "enterprise.attachment",
    scene: "enterprise-admin-attachment",
    source: "enterprise-admin-mini-program",
  }).uploadAttachment({ file });
  assert.equal(received.file, file);
  assert.deepEqual(Object.keys(received).sort(), [
    "appResourceId", "appResourceType", "contentType", "file", "originalFileName", "scene", "source",
  ]);
  assert.deepEqual(Array.from(new Uint8Array(await received.file.readRange(0, 3))), [1, 2, 3]);
  assert.deepEqual(result, { nodeId: "node-1", uploadItemId: "item-1", uploadSessionId: "session-1" });
});

test("files page selects through media host and uploads through the injected Drive port", async () => {
  const harness = createRuntime();
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.files"));
  await page.onChooseImage();
  assert.equal(harness.uploads.length, 1);
  assert.equal(harness.uploads[0]?.file, harness.file);
  assert.deepEqual(Object.keys(harness.uploads[0]).sort(), ["file", "originalFileName"]);
  assert.equal(page.data.uploadStatus, "completed");
  assert.equal(page.data.nodeId, "node-1");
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
