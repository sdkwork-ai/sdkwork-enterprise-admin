import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { ENTERPRISE_ADMIN_MP_MESSAGES, mpMessage } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/index.ts", import.meta.url)),
);

test("commons aggregates fragmented mini-program messages", () => {
  assert.equal(mpMessage("enterprise.admin.mp.login.title"), "Sign in");
  assert.equal(mpMessage("enterprise.admin.mp.files.uploading"), "Uploading through Drive");
  assert.equal(mpMessage("enterprise.admin.mp.common.signoutFailed"), "Sign out failed. Please retry.");
  assert.ok(Object.keys(ENTERPRISE_ADMIN_MP_MESSAGES).length > 20);
});

test("unknown message keys fail visibly without leaking another message", () => {
  assert.equal(mpMessage("enterprise.admin.mp.missing"), "enterprise.admin.mp.missing");
});
