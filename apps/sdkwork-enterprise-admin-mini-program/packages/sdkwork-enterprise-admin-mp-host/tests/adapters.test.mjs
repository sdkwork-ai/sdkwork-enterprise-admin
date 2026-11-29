import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createWeixinMediaHost } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/weixin/media.ts", import.meta.url)),
);
const { createWeixinCodeHost, createWeixinNavigationHost } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/weixin/navigation.ts", import.meta.url)),
);
const { createWeixinSessionStorage } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/weixin/storage.ts", import.meta.url)),
);
const {
  markWeixinRuntimeFailed,
  markWeixinRuntimeReady,
  markWeixinRuntimeStarting,
  readWeixinRuntimeStatus,
} = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/weixin/appGlobal.ts", import.meta.url)),
);

async function withWx(wx, action) {
  const original = globalThis.wx;
  globalThis.wx = wx;
  try {
    return await action();
  } finally {
    if (original === undefined) {
      delete globalThis.wx;
    } else {
      globalThis.wx = original;
    }
  }
}

test("media host exposes clamped host-byte ranges for Drive uploads", async () => {
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6]).buffer;
  await withWx({
    chooseMedia(options) {
      options.success({ tempFiles: [{ tempFilePath: "/tmp/photo.png", size: 6 }] });
    },
    getFileSystemManager() {
      return {
        readFile(options) {
          const position = options.position ?? 0;
          const length = options.length ?? bytes.byteLength - position;
          options.success({ data: bytes.slice(position, position + length) });
        },
      };
    },
  }, async () => {
    const file = await createWeixinMediaHost().chooseImage();
    assert.equal(file.name, "photo.png");
    assert.equal(file.type, "image/png");
    assert.deepEqual(Array.from(new Uint8Array(await file.readRange(1, 3))), [2, 3, 4]);
    assert.deepEqual(Array.from(new Uint8Array(await file.readRange(-5, 2))), [1, 2]);
    assert.deepEqual(Array.from(new Uint8Array(await file.readRange(4, 10))), [5, 6]);
    assert.equal((await file.readRange(20, 2)).byteLength, 0);
  });
});

test("navigation and WeChat code adapters own platform calls", async () => {
  const calls = [];
  await withWx({
    navigateTo(options) { calls.push(["navigateTo", options.url]); },
    reLaunch(options) { calls.push(["reLaunch", options.url]); },
    login(options) { options.success({ code: "wechat-code" }); },
  }, async () => {
    const navigation = createWeixinNavigationHost();
    navigation.navigateTo("pages/files/index");
    navigation.reLaunch("pages/login/index");
    assert.equal(await createWeixinCodeHost().loginCode(), "wechat-code");
  });
  assert.deepEqual(calls, [
    ["navigateTo", "/pages/files/index"],
    ["reLaunch", "/pages/login/index"],
  ]);
});

test("runtime status stays explicit across retry, success, and bootstrap failure", async () => {
  const globalData = { runtimeReady: true, runtimeError: "stale failure", sdkworkProfileId: "old" };
  const original = globalThis.getApp;
  globalThis.getApp = () => ({ globalData });
  try {
    markWeixinRuntimeStarting();
    assert.deepEqual(readWeixinRuntimeStatus(), { runtimeReady: false, runtimeError: "", sdkworkProfileId: "old" });
    markWeixinRuntimeReady("cloud.production");
    assert.deepEqual(readWeixinRuntimeStatus(), { runtimeReady: true, runtimeError: "", sdkworkProfileId: "cloud.production" });
    markWeixinRuntimeFailed("Unable to start");
    assert.deepEqual(readWeixinRuntimeStatus(), { runtimeReady: false, runtimeError: "Unable to start", sdkworkProfileId: "cloud.production" });
  } finally {
    if (original === undefined) delete globalThis.getApp;
    else globalThis.getApp = original;
  }
});

test("session storage ignores non-string host values and delegates mutation", async () => {
  const calls = [];
  await withWx({
    getStorageSync(key) { calls.push(["get", key]); return { invalid: true }; },
    setStorageSync(key, value) { calls.push(["set", key, value]); },
    removeStorageSync(key) { calls.push(["remove", key]); },
  }, async () => {
    const storage = createWeixinSessionStorage();
    assert.equal(storage.get("session"), null);
    storage.set("session", "stored");
    storage.remove("session");
  });
  assert.deepEqual(calls, [
    ["get", "session"],
    ["set", "session", "stored"],
    ["remove", "session"],
  ]);
});
