import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createMpPageFactory } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/pages/pageFactory.ts", import.meta.url)),
);

const AUTHENTICATED_RESULT = {
  status: "authenticated",
  context: { organizationId: "o1" },
};
const ORGANIZATION_CHOICES = [
  { organizationId: "o1", displayName: "First organization" },
  { organizationId: "o2", displayName: "Second organization" },
];
const CHALLENGE_RESULT = {
  status: "organization-selection-required",
  organizations: ORGANIZATION_CHOICES,
};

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
  const continuations = [];
  const cancellations = [];
  const uploads = [];
  let authenticated = true;
  return {
    navigation,
    continuations,
    cancellations,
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
        cancelLogin() { cancellations.push("cancel"); },
        async login() {
          if (overrides.loginError) throw overrides.loginError;
          const result = overrides.loginResult ?? AUTHENTICATED_RESULT;
          if (result.status === "authenticated") authenticated = true;
          return result;
        },
        async loginWithWechatCode() {
          if (overrides.wechatError) throw overrides.wechatError;
          const result = overrides.wechatResult ?? AUTHENTICATED_RESULT;
          if (result.status === "authenticated") authenticated = true;
          return result;
        },
        async continueOrganizationLogin(organizationId) {
          continuations.push(organizationId);
          if (overrides.continuationError) throw overrides.continuationError;
          authenticated = true;
          return AUTHENTICATED_RESULT;
        },
        async logout() {
          authenticated = false;
          if (overrides.logoutError) throw overrides.logoutError;
        },
      },
      ...overrides.runtime,
    },
  };
}

function organizationEvent(organizationId) {
  return { currentTarget: { dataset: { organizationId } } };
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

test("files page retries the Drive workflow instead of only clearing its error", async () => {
  let attempts = 0;
  const harness = createRuntime({
    runtime: {
      drive: {
        async uploadImage() {
          attempts += 1;
          if (attempts === 1) throw new Error("offline");
          return { nodeId: "node-1", uploadItemId: "item-1", uploadSessionId: "session-1" };
        },
      },
    },
  });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.files"));
  await page.onChooseImage();
  assert.equal(page.data.uploadStatus, "failed");
  assert.equal(page.data.busy, false);
  assert.match(page.data.errorText, /Upload failed/u);

  await page.onRetry();
  assert.equal(attempts, 2);
  assert.equal(page.data.uploadStatus, "completed");
  assert.equal(page.data.errorText, "");
  assert.equal(page.data.nodeId, "node-1");
  assert.equal(page.data.busy, false);
});

test("components page presents an explicit empty filter result", () => {
  const harness = createRuntime();
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.components"));
  page.onComponentQuery({ detail: { value: "not-installed" } });
  assert.deepEqual(page.data.components, []);
  assert.match(page.data.componentEmptyText, /No matching components/u);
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

test("a login challenge shows every organization without default selection or navigation", async () => {
  const harness = createRuntime({ loginResult: CHALLENGE_RESULT });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  page.data.account = "account";
  page.data.password = "secret";
  await page.onLogin();
  assert.equal(page.data.password, "");
  assert.equal(page.data.busy, false);
  assert.equal(page.data.organizationSelectionRequired, true);
  assert.deepEqual(page.data.organizations, ORGANIZATION_CHOICES);
  assert.equal(page.data.selectedOrganizationId, "");
  assert.deepEqual(harness.navigation, []);
  assert.deepEqual(harness.continuations, []);
  assert.doesNotMatch(JSON.stringify(page.data), /continuationToken|accessToken|authToken/u);
});

test("organization continuation requires an explicit returned-organization choice", async () => {
  const harness = createRuntime({ loginResult: CHALLENGE_RESULT });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onLogin();
  await page.onContinueOrganization();
  page.onSelectOrganization(organizationEvent("not-returned"));
  assert.equal(page.data.selectedOrganizationId, "");
  assert.deepEqual(harness.continuations, []);

  page.onSelectOrganization(organizationEvent("o2"));
  assert.equal(page.data.selectedOrganizationId, "o2");
  await page.onContinueOrganization();
  assert.deepEqual(harness.continuations, ["o2"]);
  assert.deepEqual(harness.navigation, [["reLaunch", "pages/overview/index"]]);
  assert.equal(page.data.password, "");
});

test("an empty organization challenge presents a denied state and disables continuation", async () => {
  const harness = createRuntime({
    loginResult: { status: "organization-selection-required", organizations: [] },
  });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onLogin();
  assert.equal(page.data.organizationSelectionRequired, true);
  assert.deepEqual(page.data.organizations, []);
  assert.match(page.data.organizationEmptyText, /No active, verified organizations/u);
  await page.onContinueOrganization();
  assert.deepEqual(harness.continuations, []);
  assert.deepEqual(harness.navigation, []);
});

test("changing the account cancels the transient organization choice", async () => {
  const harness = createRuntime({ loginResult: CHALLENGE_RESULT });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  page.data.account = "first";
  await page.onLogin();
  page.onSelectOrganization(organizationEvent("o1"));
  page.onAccountInput({ detail: { value: "second" } });
  assert.equal(page.data.account, "second");
  assert.equal(page.data.organizationSelectionRequired, false);
  assert.equal(page.data.selectedOrganizationId, "");
  assert.deepEqual(page.data.organizations, []);
  assert.deepEqual(harness.cancellations, ["cancel", "cancel"]);
});

test("the user can cancel organization selection and return to credentials", async () => {
  const harness = createRuntime({ loginResult: CHALLENGE_RESULT });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  page.data.password = "secret";
  await page.onLogin();
  page.onSelectOrganization(organizationEvent("o1"));
  page.onCancelOrganizationSelection();
  assert.equal(page.data.organizationSelectionRequired, false);
  assert.equal(page.data.selectedOrganizationId, "");
  assert.equal(page.data.password, "");
  assert.deepEqual(harness.continuations, []);
});

test("personal-session rejection presents organization-only copy without navigation", async () => {
  const error = new Error("sensitive upstream details");
  error.code = "iam_organization_login_required";
  const harness = createRuntime({ loginError: error });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onLogin();
  assert.match(page.data.errorText, /requires an active, verified organization/u);
  assert.doesNotMatch(page.data.errorText, /sensitive upstream/u);
  assert.equal(page.data.organizationSelectionRequired, false);
  assert.deepEqual(harness.navigation, []);
});

test("organization-required continuation failure clears the challenge and fails closed", async () => {
  const error = new Error("personal session");
  error.code = "iam_organization_login_required";
  const harness = createRuntime({ loginResult: CHALLENGE_RESULT, continuationError: error });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onLogin();
  page.onSelectOrganization(organizationEvent("o1"));
  await page.onContinueOrganization();
  assert.equal(page.data.organizationSelectionRequired, false);
  assert.equal(page.data.selectedOrganizationId, "");
  assert.match(page.data.errorText, /requires an active, verified organization/u);
  assert.deepEqual(harness.navigation, []);
});

test("generic continuation failure preserves choices for an explicit retry", async () => {
  const harness = createRuntime({
    loginResult: CHALLENGE_RESULT,
    continuationError: new Error("offline"),
  });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onLogin();
  page.onSelectOrganization(organizationEvent("o2"));
  await page.onContinueOrganization();
  assert.equal(page.data.organizationSelectionRequired, true);
  assert.equal(page.data.selectedOrganizationId, "o2");
  assert.match(page.data.errorText, /could not continue/u);
  assert.equal(page.data.busy, false);
  assert.deepEqual(harness.navigation, []);
});

test("WeChat login also waits for explicit organization continuation", async () => {
  const harness = createRuntime({ wechatResult: CHALLENGE_RESULT });
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  await page.onWechatLogin();
  assert.equal(page.data.organizationSelectionRequired, true);
  assert.equal(page.data.selectedOrganizationId, "");
  assert.deepEqual(harness.navigation, []);
});

test("busy login state prevents duplicate submissions", async () => {
  const harness = createRuntime();
  const page = createPage(createMpPageFactory(harness.runtime)("app.enterprise.admin.login"));
  let submissions = 0;
  harness.runtime.sessionService.login = async () => {
    submissions += 1;
    return AUTHENTICATED_RESULT;
  };
  page.data.busy = true;
  await page.onLogin();
  assert.equal(submissions, 0);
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
