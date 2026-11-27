import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const {
  createWeixinFetch,
  installWeixinAbortController,
  installWeixinFetch,
  installWeixinFetchRuntime,
} = await loadTypeScriptModule(fileURLToPath(new URL("../src/weixin/fetch.ts", import.meta.url)));

function successfulRequest(captured) {
  return (options) => {
    captured.push(options);
    options.success({ statusCode: 200, data: { ok: true }, header: { "Content-Type": "application/json" } });
    return { abort() {} };
  };
}

test("WeChat fetch resolves Request URLs and forwards method, headers, and body", async () => {
  const captured = [];
  const response = await createWeixinFetch(successfulRequest(captured))(
    new Request("https://api.example.test/resource"),
    { method: "post", headers: { "X-Test": "yes" }, body: "payload" },
  );
  assert.equal(captured[0]?.url, "https://api.example.test/resource");
  assert.equal(captured[0]?.method, "POST");
  assert.equal(captured[0]?.header["X-Test"], "yes");
  assert.equal(captured[0]?.header["Content-Type"], "application/json");
  assert.equal(captured[0]?.data, "payload");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test("WeChat fetch propagates request failures and removes abort listeners", async () => {
  const listeners = new Set();
  const signal = {
    aborted: false,
    addEventListener(_type, listener) { listeners.add(listener); },
    removeEventListener(_type, listener) { listeners.delete(listener); },
  };
  const fetch = createWeixinFetch((options) => {
    options.fail({ errMsg: "network down" });
    return { abort() {} };
  });
  await assert.rejects(fetch("https://api.example.test", { signal }), /network down/u);
  assert.equal(listeners.size, 0);
});

test("WeChat fetch removes abort listeners after synchronous success", async () => {
  const listeners = new Set();
  const signal = {
    aborted: false,
    addEventListener(_type, listener) { listeners.add(listener); },
    removeEventListener(_type, listener) { listeners.delete(listener); },
  };
  const response = await createWeixinFetch(successfulRequest([]))("https://api.example.test", { signal });
  assert.equal(response.ok, true);
  assert.equal(listeners.size, 0);
});

test("pre-aborted requests are rejected without dispatch", async () => {
  let dispatched = false;
  const controller = new AbortController();
  controller.abort();
  const fetch = createWeixinFetch(() => {
    dispatched = true;
    return { abort() {} };
  });
  await assert.rejects(fetch("https://api.example.test", { signal: controller.signal }), { name: "AbortError" });
  assert.equal(dispatched, false);
});

test("aborting an in-flight request aborts the host task and rejects once", async () => {
  const controller = new AbortController();
  let hostOptions;
  let abortCount = 0;
  const fetch = createWeixinFetch((options) => {
    hostOptions = options;
    return { abort() { abortCount += 1; } };
  });
  const pending = fetch("https://api.example.test", { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(abortCount, 1);
  hostOptions.fail({ errMsg: "request:fail abort" });
  assert.equal(abortCount, 1);
});

test("polyfill installation is injectable and preserves existing implementations", async () => {
  const target = {};
  const captured = [];
  assert.equal(installWeixinAbortController(target), true);
  assert.equal(installWeixinFetch(target, successfulRequest(captured)), true);
  assert.equal(typeof target.AbortController, "function");
  assert.equal(typeof target.fetch, "function");
  await target.fetch("https://api.example.test");
  assert.equal(captured.length, 1);

  const existingFetch = async () => new Response("existing");
  const existingController = class ExistingController {};
  const existing = { fetch: existingFetch, AbortController: existingController };
  assert.equal(installWeixinFetch(existing), false);
  assert.equal(installWeixinAbortController(existing), false);
  assert.equal(existing.fetch, existingFetch);
  assert.equal(existing.AbortController, existingController);
});

test("installed fetch and AbortController work together without mutating globals", async () => {
  const target = {};
  let abortCount = 0;
  installWeixinFetchRuntime(target, () => ({ abort() { abortCount += 1; } }));
  const controller = new target.AbortController();
  const pending = target.fetch("https://api.example.test", { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(abortCount, 1);
});
