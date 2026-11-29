import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { createMpOverviewModel } from "../src/overview.ts";

const config = {
  apiBaseUrl: "https://api-test.sdkwork.com",
  appId: "sdkwork-enterprise-admin",
  deploymentProfile: "cloud",
  environment: "test",
  profileId: "cloud.test",
  runtimeTarget: "mini-program",
};

const context = {
  appId: "sdkwork-enterprise-admin",
  authLevel: "password",
  dataScope: ["organization"],
  deploymentMode: "saas",
  environment: "test",
  loginScope: "ORGANIZATION",
  organizationId: "org-42",
  permissionScope: ["iam:self"],
  sessionId: "session-7",
  tenantId: "100001",
  userId: "user-9",
};

test("projects the canonical mini-program IAM context into the overview model", () => {
  const model = createMpOverviewModel(config, context);

  assert.equal(model.authenticated, true);
  assert.equal(model.tenantId, "100001");
  assert.equal(model.organizationId, "org-42");
  assert.equal(model.userId, "user-9");
  assert.equal(model.sessionId, "session-7");
  assert.equal(model.profileId, "cloud.test");
  assert.equal(model.environment, "test");
});

test("never fabricates session facts when the context is absent", () => {
  const model = createMpOverviewModel(config, undefined);

  assert.equal(model.authenticated, false);
  assert.equal(model.tenantId, "");
  assert.equal(model.organizationId, "");
  assert.equal(model.userId, "");
  assert.equal(model.sessionId, "");
  assert.equal(model.profileId, "cloud.test");
});

test("overview projection has no raw HTTP or local business persistence", () => {
  const read = (relativePath) => readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
  const projection = read("../src/overview.ts");
  assert.doesNotMatch(projection, /\bfetch\s*\(/u);
  assert.doesNotMatch(projection, /localStorage|sessionStorage/u);
  assert.doesNotMatch(projection, /Authorization/u);

  const wxml = read("../../../src/pages/overview/index.wxml");
  assert.match(wxml, /overviewRows/u);
  assert.doesNotMatch(wxml, />\s*<view class="value">\s*\{\{profileId\}\}/u);
});
