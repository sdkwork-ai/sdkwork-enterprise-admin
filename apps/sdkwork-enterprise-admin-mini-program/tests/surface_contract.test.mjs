import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTokenManager } from "@sdkwork/sdk-common";
import { loadTypeScriptModule } from "./helpers/typescript.mjs";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const repositoryRoot = path.resolve(appRoot, "../..");
const coreRoot = path.join(appRoot, "packages/sdkwork-enterprise-admin-mp-core");
const driveRoot = path.join(appRoot, "packages/sdkwork-enterprise-admin-mp-drive");
const hostRoot = path.join(appRoot, "packages/sdkwork-enterprise-admin-mp-host");
const profileIds = [
  "standalone.development",
  "standalone.test",
  "standalone.staging",
  "standalone.demo",
  "standalone.production",
  "cloud.development",
  "cloud.test",
  "cloud.staging",
  "cloud.demo",
  "cloud.production",
];
const packageDefinitions = [
  {
    directory: "sdkwork-enterprise-admin-mp-commons",
    name: "@sdkwork/enterprise-admin-mp-commons",
    capability: "commons",
    exports: ["."],
  },
  {
    directory: "sdkwork-enterprise-admin-mp-core",
    name: "@sdkwork/enterprise-admin-mp-core",
    capability: "core",
    exports: [".", "./sdk", "./modules", "./host", "./session", "./composition"],
  },
  {
    directory: "sdkwork-enterprise-admin-mp-drive",
    name: "@sdkwork/enterprise-admin-mp-drive",
    capability: "drive",
    exports: ["."],
  },
  {
    directory: "sdkwork-enterprise-admin-mp-host",
    name: "@sdkwork/enterprise-admin-mp-host",
    capability: "host",
    exports: [".", "./weixin", "./weixin/fetch", "./weixin/storage", "./weixin/media", "./weixin/navigation"],
  },
  {
    directory: "sdkwork-enterprise-admin-mp-shell",
    name: "@sdkwork/enterprise-admin-mp-shell",
    capability: "shell",
    exports: ["."],
  },
];

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(appRoot, relativePath), "utf8").replace(/^\uFEFF/u, ""));
}

function readText(relativePath) {
  return readFileSync(path.join(appRoot, relativePath), "utf8");
}

function listTypeScriptFiles(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(target);
    return entry.isFile() && target.endsWith(".ts") ? [target] : [];
  });
}

function assertInside(root, target) {
  const relative = path.relative(root, target);
  assert.ok(relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)),
    `${target} must stay inside ${root}`);
}

function decodeJwtPart(value) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}

const [
  routeModule,
  configModule,
  clientsModule,
  sessionModule,
  uploadModule,
  messageModule,
] = await Promise.all([
  loadTypeScriptModule(path.join(coreRoot, "src/routes.ts")),
  loadTypeScriptModule(path.join(coreRoot, "src/config.ts")),
  loadTypeScriptModule(path.join(coreRoot, "src/sdk/clients.ts")),
  loadTypeScriptModule(path.join(coreRoot, "src/session/session.ts")),
  loadTypeScriptModule(path.join(driveRoot, "src/index.ts")),
  loadTypeScriptModule(path.join(appRoot, "packages/sdkwork-enterprise-admin-mp-commons/src/i18n/index.ts")),
]);

const authoredSourceFiles = [
  ...listTypeScriptFiles(path.join(appRoot, "src")),
  ...packageDefinitions.flatMap(({ directory }) => listTypeScriptFiles(path.join(appRoot, "packages", directory, "src"))),
];

test("component contracts exist and match package identities and public exports", () => {
  const requiredFiles = [
    "README.md",
    "specs/README.md",
    "specs/component.spec.json",
    "specs/upload.declaration.json",
    "config/components/appbase.json",
    "config/components/drive.json",
    "config/components/iam.json",
    "etc/README.md",
    "etc/sdkwork.deployment.config.json",
    ...packageDefinitions.flatMap(({ directory }) => [
      `packages/${directory}/README.md`,
      `packages/${directory}/specs/component.spec.json`,
    ]),
  ];
  for (const file of requiredFiles) {
    assert.ok(existsSync(path.join(appRoot, file)), `Missing contract file: ${file}`);
  }

  const rootManifest = readJson("package.json");
  const rootSpec = readJson("specs/component.spec.json");
  assert.equal(rootSpec.schemaVersion, 1);
  assert.equal(rootSpec.kind, "sdkwork.component.spec");
  assert.equal(rootSpec.component.name, rootManifest.name);
  assert.equal(rootSpec.component.version, rootManifest.version);
  assert.equal(rootSpec.component.type, rootManifest.sdkwork.componentType);
  assert.equal(rootSpec.contracts.layerRole, "runtime-composition");
  assert.equal(rootSpec.contracts.packageCount, packageDefinitions.length);
  assert.deepEqual(rootSpec.contracts.publicExports, ["."]);
  assert.deepEqual(rootSpec.contracts.sdkDependencies.map((entry) => entry.packageName).sort(), [
    "@sdkwork/drive-app-sdk",
    "@sdkwork/iam-app-sdk",
  ]);
  for (const surface of rootSpec.contracts.dependencyApiSurfaces) {
    assert.equal(surface.requiredBaseUrlKey, "SDKWORK_API_BASE_URL");
    assert.equal(surface.runtimeMode, "remote-sdk");
  }
  assert.doesNotMatch(JSON.stringify(rootSpec), /VITE_|browser-local-storage|public\/runtime-env/u);
  assert.ok(rootManifest.dependencies["@sdkwork/enterprise-admin-mp-drive"]);
  assert.deepEqual(readJson("packages/sdkwork-enterprise-admin-mp-drive/package.json").dependencies, {
    "@sdkwork/enterprise-admin-mp-core": "workspace:*",
  });
  assert.ok(readJson("packages/sdkwork-enterprise-admin-mp-shell/package.json").dependencies["@sdkwork/enterprise-admin-mp-drive"]);

  const specs = [rootSpec];
  for (const definition of packageDefinitions) {
    const packageRoot = path.join("packages", definition.directory);
    const manifest = readJson(`${packageRoot}/package.json`);
    const spec = readJson(`${packageRoot}/specs/component.spec.json`);
    assert.equal(spec.schemaVersion, 1);
    assert.equal(spec.kind, "sdkwork.component.spec");
    assert.equal(spec.component.name, definition.name);
    assert.equal(manifest.name, definition.name);
    assert.equal(spec.component.version, manifest.version);
    assert.equal(spec.component.capability, definition.capability);
    assert.equal(manifest.sdkwork.capability, definition.capability);
    assert.equal(spec.component.root, `apps/sdkwork-enterprise-admin-mini-program/${packageRoot.replaceAll(path.sep, "/")}`);
    assert.deepEqual(Object.keys(manifest.exports), definition.exports);
    assert.deepEqual(spec.contracts.publicExports, definition.exports);
    assert.equal(manifest.private, true);
    assert.equal(spec.component.generated, false);
    for (const port of spec.contracts.providedPorts) {
      assert.ok(spec.contracts.publicExports.includes(port.export), `${definition.name} provides an undeclared export`);
    }
    for (const port of spec.contracts.requiredPorts) {
      assert.equal(typeof port.name, "string");
      assert.equal(typeof port.export, "string");
      assert.ok(port.name && port.export);
    }
    specs.push(spec);
  }

  const requiredCanonicalSpecs = new Set([
    "COMPONENT_SPEC.md",
    "CODE_STYLE_SPEC.md",
    "NAMING_SPEC.md",
    "TYPESCRIPT_CODE_SPEC.md",
    "MINI_PROGRAM_APP_ARCHITECTURE_SPEC.md",
    "APP_MINI_PROGRAM_UI_SPEC.md",
    "TEST_SPEC.md",
  ]);
  for (const spec of specs) {
    const files = new Set(spec.canonicalSpecs.map((entry) => entry.file));
    for (const required of requiredCanonicalSpecs) {
      assert.ok(files.has(required), `${spec.component.name} must reference ${required}`);
    }
    for (const canonical of spec.canonicalSpecs) {
      assert.equal(path.basename(canonical.path), canonical.file);
      const resolved = path.resolve(repositoryRoot, spec.component.root, canonical.path);
      assert.ok(existsSync(resolved), `${spec.component.name} has an unresolved canonical spec: ${canonical.path}`);
    }
  }
});

test("deployment descriptor and all ten native runtime profiles have matching secret-free identity", () => {
  const descriptorPath = path.join(appRoot, "etc/sdkwork.deployment.config.json");
  const descriptor = readJson("etc/sdkwork.deployment.config.json");
  assert.equal(descriptor.schemaVersion, 1);
  assert.equal(descriptor.kind, "sdkwork.component-deployment");
  assert.equal(descriptor.runtimeTarget, "mini-program");
  assert.equal(descriptor.application, "sdkwork-enterprise-admin-mini-program");
  assert.deepEqual(Object.keys(descriptor.profiles), profileIds);
  assert.equal(descriptor.materialization.output, "../src/runtime/runtime-env.js");
  assert.equal("checkMode" in descriptor.materialization, false);
  assert.equal(existsSync(path.join(appRoot, "specs/topology.spec.json")), false);

  for (const field of ["parentDeploymentConfig", "parentTopologySpec"]) {
    const resolved = path.resolve(path.dirname(descriptorPath), descriptor[field]);
    assertInside(repositoryRoot, resolved);
    assert.ok(existsSync(resolved), `Unresolved deployment parent: ${field}`);
  }
  const topology = JSON.parse(readFileSync(path.resolve(path.dirname(descriptorPath), descriptor.parentTopologySpec), "utf8"));
  assert.equal(topology.schemaVersion, 5);
  assert.equal(topology.kind, "sdkwork.app.topology");

  const profileDirectory = path.join(appRoot, "config/mini-program");
  const profileFiles = readdirSync(profileDirectory).filter((name) => name.endsWith(".json")).sort();
  assert.deepEqual(profileFiles, profileIds.map((id) => `runtime-env.${id}.json`).sort());
  const expectedKeys = [
    "SDKWORK_ACCESS_TOKEN",
    "SDKWORK_API_BASE_URL",
    "SDKWORK_BRAND_NAME",
    "SDKWORK_DEPLOY_APPLICATION_ID",
    "SDKWORK_DEPLOYMENT_PROFILE",
    "SDKWORK_ENVIRONMENT",
    "SDKWORK_OEM",
    "SDKWORK_PRIMARY_DOMAIN",
    "SDKWORK_PROFILE_ID",
    "SDKWORK_RUNTIME_TARGET",
    "SDKWORK_VENDOR_NAME",
    "SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL",
    "SDKWORK_ENTERPRISE_ADMIN_DEPLOYMENT_PROFILE",
    "SDKWORK_ENTERPRISE_ADMIN_ENVIRONMENT",
    "SDKWORK_ENTERPRISE_ADMIN_PROFILE_ID",
    "SDKWORK_ENTERPRISE_ADMIN_RUNTIME_TARGET",
  ].sort();
  const cloudHosts = {
    "cloud.development": "https://api-dev.sdkwork.com",
    "cloud.test": "https://api-test.sdkwork.com",
    "cloud.staging": "https://api-staging.sdkwork.com",
    "cloud.demo": "https://api-demo.sdkwork.com",
    "cloud.production": "https://api.sdkwork.com",
  };

  for (const profileId of profileIds) {
    const [deploymentProfile, environment] = profileId.split(".");
    const source = descriptor.profiles[profileId].source;
    assert.equal(source, `../config/mini-program/runtime-env.${profileId}.json`);
    const sourcePath = path.resolve(path.dirname(descriptorPath), source);
    assertInside(appRoot, sourcePath);
    assert.ok(existsSync(sourcePath));

    const profile = readJson(`config/mini-program/${path.basename(source)}`);
    assert.deepEqual(Object.keys(profile).sort(), expectedKeys);
    assert.equal(profile.SDKWORK_DEPLOYMENT_PROFILE, deploymentProfile);
    assert.equal(profile.SDKWORK_ENVIRONMENT, environment);
    assert.equal(profile.SDKWORK_PROFILE_ID, profileId);
    assert.equal(profile.SDKWORK_RUNTIME_TARGET, "mini-program");
    assert.equal(profile.SDKWORK_OEM, "sdkwork");
    assert.equal(profile.SDKWORK_BRAND_NAME, "SDKWork");
    const tokenPayload = JSON.parse(
      Buffer.from(String(profile.SDKWORK_ACCESS_TOKEN).split(".")[1], "base64url").toString("utf8"),
    );
    assert.equal(profile.SDKWORK_DEPLOY_APPLICATION_ID, tokenPayload.app_id);
    assert.equal(profile.SDKWORK_ENTERPRISE_ADMIN_DEPLOYMENT_PROFILE, deploymentProfile);
    assert.equal(profile.SDKWORK_ENTERPRISE_ADMIN_ENVIRONMENT, environment);
    assert.equal(profile.SDKWORK_ENTERPRISE_ADMIN_PROFILE_ID, profileId);
    assert.equal(profile.SDKWORK_ENTERPRISE_ADMIN_RUNTIME_TARGET, "mini-program");
    assert.equal(profile.SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL, profile.SDKWORK_API_BASE_URL);
    assert.equal(new URL(profile.SDKWORK_API_BASE_URL).protocol, "https:");
    if (deploymentProfile === "standalone") {
      assert.equal(profile.SDKWORK_API_BASE_URL, "https://sdkwork-enterprise-admin.invalid");
    } else {
      assert.equal(profile.SDKWORK_API_BASE_URL, cloudHosts[profileId]);
    }

    const tokenParts = profile.SDKWORK_ACCESS_TOKEN.split(".");
    assert.equal(tokenParts.length, 3);
    const [header, payload] = tokenParts.slice(0, 2).map(decodeJwtPart);
    assert.equal(header.alg, "none");
    assert.equal(header.kid, "public-app-token");
    assert.equal(payload.token_class, "application");
    assert.equal(payload.deployment_profile, deploymentProfile);
    assert.equal(payload.environment, environment);
    assert.equal(payload.runtime_target, "mini-program");
    assert.deepEqual(payload.permission_scope, ["iam:self"]);
    assert.deepEqual(configModule.readMpRuntimeConfig(profile), {
      accessToken: profile.SDKWORK_ACCESS_TOKEN,
      apiBaseUrl: profile.SDKWORK_API_BASE_URL,
      deploymentProfile,
      environment,
      profileId,
    });
  }

  const manifest = readJson("agent.app.config.json");
  assert.equal(manifest.runtime.family, "mini-program");
  assert.equal(manifest.runtime.framework, "weixin-mini-program");
  assert.equal(manifest.runtime.defaultPlatform, "MP_WEIXIN");
  assert.deepEqual(manifest.runtime.supportedDeploymentProfiles, ["standalone", "cloud"]);
  assert.deepEqual(manifest.backend.accessTokenPermissionScope, ["iam:self"]);
});

test("component integration config projects the repository selection authority to native WeChat", () => {
  const selection = JSON.parse(readFileSync(path.join(repositoryRoot, "specs/components.selected.json"), "utf8"));
  const selected = new Map(selection.components.map((component) => [component.id, component]));
  const files = readdirSync(path.join(appRoot, "config/components")).filter((name) => name.endsWith(".json")).sort();
  assert.deepEqual(files, ["appbase.json", "drive.json", "iam.json"]);

  for (const id of ["appbase", "drive", "iam"]) {
    const integration = readJson(`config/components/${id}.json`);
    const authority = selected.get(id);
    const runtime = authority.architectures["mini-program"];
    assert.equal(integration.schemaVersion, 1);
    assert.equal(integration.kind, "sdkwork.component.integration");
    assert.equal(integration.component, id);
    assert.equal(integration.title, authority.title);
    assert.equal(integration.enabled, true);
    assert.equal(integration.runtime.architecture, "mini-program");
    assert.equal(integration.runtime.mode, runtime.mode);
    assert.equal(integration.runtime.supported, runtime.supported);
    assert.equal(integration.runtime.reason, null);
    assert.equal(runtime.language, "typescript");
    assert.equal(integration.sdk.package, runtime.packageName);
    assert.equal(integration.sdk.family, authority.sdkFamily);
    assert.deepEqual(integration.permissions, authority.permissions);
    assert.ok(readJson("package.json").dependencies[integration.sdk.package]);
  }

  assert.deepEqual(readJson("config/components/appbase.json").config, selected.get("appbase").config);
  assert.deepEqual(readJson("config/components/drive.json").config, selected.get("drive").config);
  const iam = readJson("config/components/iam.json");
  assert.deepEqual(iam.config, {
    ...selected.get("iam").config,
    sessionPersistence: "wechat-storage",
  });
  assert.equal(iam.config.requiredLoginScope, "ORGANIZATION");
  assert.equal("currentSessionValidation" in iam.config, false);
  assert.equal(iam.sdk.credentialMode, "authenticated-app-api");
  assert.equal(readJson("config/components/drive.json").sdk.credentialMode, "authenticated-app-api");
});

test("four core route contributions project to native root-package pages and build outputs", () => {
  const expectedRoutes = [
    {
      auth: "public",
      capability: "admin",
      domain: "enterprise",
      id: "app.enterprise.admin.login",
      miniProgram: { pagePath: "pages/login/index", rootPackage: true },
      pagePath: "pages/login/index",
      screen: "login",
      surface: "app",
      titleKey: "enterprise.admin.mp.login.title",
    },
    {
      auth: "required",
      capability: "admin",
      domain: "enterprise",
      id: "app.enterprise.admin.overview",
      miniProgram: { pagePath: "pages/overview/index", rootPackage: true },
      pagePath: "pages/overview/index",
      screen: "overview",
      surface: "app",
      titleKey: "enterprise.admin.mp.overview.title",
    },
    {
      auth: "required",
      capability: "admin",
      domain: "enterprise",
      id: "app.enterprise.admin.components",
      miniProgram: { pagePath: "pages/components/index", rootPackage: true },
      pagePath: "pages/components/index",
      permissionHint: "enterprise:read",
      screen: "components",
      surface: "app",
      titleKey: "enterprise.admin.mp.components.title",
    },
    {
      auth: "required",
      capability: "admin",
      domain: "enterprise",
      id: "app.enterprise.admin.files",
      miniProgram: { pagePath: "pages/files/index", rootPackage: true },
      pagePath: "pages/files/index",
      screen: "files",
      surface: "app",
      titleKey: "enterprise.admin.mp.files.title",
    },
  ];
  assert.deepEqual(routeModule.ENTERPRISE_ADMIN_MP_ROUTES, expectedRoutes);
  const appJson = readJson("src/app.json");
  assert.deepEqual(appJson.pages, [...expectedRoutes.map((route) => route.pagePath), "pages/runtime-error/index"]);
  assert.equal("subpackages" in appJson, false);
  assert.equal("tabBar" in appJson, false);
  assert.equal(appJson.style, "v2");
  assert.equal(appJson.lazyCodeLoading, "requiredComponents");
  const project = readJson("project.config.json");
  assert.equal(project.miniprogramRoot, "src/");
  assert.equal(project.compileType, "miniprogram");
  assert.equal(project.appid, "touristappid");

  const buildSource = readText("scripts/build-runtime.mjs");
  assert.ok(buildSource.includes('for (const suffix of [".ts", ".js", ".wxml", ".wxss"])'));
  assert.ok(buildSource.includes("pages: [...routes.map((route) => route.pagePath), runtimeErrorPagePath]"));
  for (const route of expectedRoutes) {
    assert.equal(routeModule.resolveMpRoutePagePath(route.id), route.pagePath);
    assert.notEqual(messageModule.mpMessage(route.titleKey), route.titleKey);
    for (const suffix of [".ts", ".wxml", ".wxss"]) {
      const file = `src/${route.pagePath}${suffix}`;
      assert.ok(existsSync(path.join(appRoot, file)), `Missing native projection: ${file}`);
      if (suffix !== ".wxss") {
        assert.ok(readText(file).trim().length > 0, `Empty native projection: ${file}`);
      }
    }
    const wrapper = readText(`src/${route.pagePath}.ts`);
    assert.match(wrapper, /Page\(/u);
    assert.ok(wrapper.includes(route.id));
    assert.doesNotMatch(wrapper, /\bwx\s*\.|createMpSdkClients|createDriveUploadPort/u);
    assert.ok(buildSource.includes(`"src/${route.pagePath}.ts"`));
  }
});

test("runtime bootstrap failures use a retryable native page instead of an unusable login route", () => {
  const appSource = readText("src/app.ts");
  const pageSource = readText("src/pages/runtime-error/index.ts");
  const template = readText("src/pages/runtime-error/index.wxml");
  assert.match(appSource, /markWeixinRuntimeStarting\(\)/u);
  assert.match(appSource, /markWeixinRuntimeReady\(runtime\.config\.profileId\)/u);
  assert.match(appSource, /markWeixinRuntimeFailed\(mpMessage\("enterprise\.admin\.mp\.app\.runtimeFailed"\)\)/u);
  assert.match(appSource, /reLaunch\("pages\/runtime-error\/index"\)/u);
  assert.doesNotMatch(appSource, /reLaunch\("pages\/login\/index"\)/u);
  assert.match(pageSource, /bootstrapEnterpriseAdminMpRuntime\(runtimeEnv\)/u);
  assert.match(pageSource, /await runtime\.sessionService\.restore\(\)/u);
  assert.match(pageSource, /resolveEnterpriseAdminMpLaunchPagePath/u);
  assert.ok(readText("scripts/build-runtime.mjs").includes('"src/pages/runtime-error/index.ts"'));
  assert.match(template, /role="alert"/u);
  assert.match(template, /bindtap="onRetry"/u);
  assert.doesNotMatch(pageSource, /\bwx\s*\.|error\.message|String\(error\)/u);
  for (const suffix of [".ts", ".wxml", ".wxss"]) {
    assert.ok(existsSync(path.join(appRoot, `src/pages/runtime-error/index${suffix}`)));
  }
});

test("organization login remains explicit, transient, and fail-closed in the native projection", () => {
  const loginTemplate = readText("src/pages/login/index.wxml");
  const pageFactory = readText("packages/sdkwork-enterprise-admin-mp-shell/src/pages/pageFactory.ts");
  const sessionSource = readText("packages/sdkwork-enterprise-admin-mp-core/src/session/session.ts");
  const appSource = readText("src/app.ts");
  const coreSpec = readJson("packages/sdkwork-enterprise-admin-mp-core/specs/component.spec.json");
  const rootSpec = readJson("specs/component.spec.json");

  assert.match(loginTemplate, /wx:if="\{\{organizationSelectionRequired\}\}"/u);
  assert.match(loginTemplate, /data-organization-id="\{\{item\.organizationId\}\}"/u);
  assert.match(loginTemplate, /disabled="\{\{busy \|\| !selectedOrganizationId \|\| organizations\.length === 0\}\}"/u);
  assert.match(pageFactory, /selectedOrganizationId: ""/u);
  assert.match(pageFactory, /runtime\.sessionService\.continueOrganizationLogin/u);
  assert.doesNotMatch(pageFactory, /organizations\s*\[\s*0\s*\]/u);
  assert.match(sessionSource, /auth\.sessions\.loginContextSelection\.create/u);
  assert.match(sessionSource, /auth\.sessions\.organizationSelection\.create/u);
  assert.match(sessionSource, /assertMpSessionLoginScope/u);
  assert.match(sessionSource, /auth\.sessions\.current\.retrieve/u);
  assert.doesNotMatch(sessionSource, /console\./u);
  assert.doesNotMatch(appSource, /error\.message|String\(error\)/u);
  assert.match(coreSpec.integration.sessionPolicy, /auth\.sessions\.current\.retrieve/u);
  assert.match(rootSpec.integration.sessionPolicy, /ORGANIZATION/u);
});

test("IAM and Drive share one core-owned token manager and session boundary", async () => {
  const tokenManagerCreators = authoredSourceFiles.filter((file) => /\bcreateTokenManager\s*\(/u.test(readFileSync(file, "utf8")));
  assert.deepEqual(tokenManagerCreators, [path.join(coreRoot, "src/sdk/clients.ts")]);
  const coreSourceRoot = `${path.join(coreRoot, "src")}${path.sep}`;
  const directSdkImporters = authoredSourceFiles.filter((file) => /@sdkwork\/(?:iam|drive)-app-sdk/u.test(readFileSync(file, "utf8")));
  assert.ok(directSdkImporters.length > 0);
  assert.ok(directSdkImporters.every((file) => file.startsWith(coreSourceRoot)));

  const bootstrap = readText("src/bootstrap/runtime.ts");
  assert.ok(bootstrap.includes("createMpSdkClients(config)"));
  assert.ok(bootstrap.includes("tokenManager: clients.tokenManager"));
  assert.ok(bootstrap.includes('from "../../config/components/iam.json"'));
  assert.ok(bootstrap.includes("requiredLoginScope: resolveRequiredLoginScope()"));
  assert.ok(bootstrap.includes('if (scope !== "ORGANIZATION")'));
  assert.ok(bootstrap.includes("createDriveUploadPort(clients.drive, resolveUploadAttribution())"));
  assert.ok(bootstrap.includes('from "@sdkwork/enterprise-admin-mp-drive"'));
  assert.ok(bootstrap.includes("createDriveCapability({ media, uploadPort })"));
  assert.ok(bootstrap.includes("createDriveFilesPort(clients.drive)"));
  assert.ok(bootstrap.includes("createMpPageFactory({ config, drive, driveFiles, navigation, sessionService })"));
  assert.equal((bootstrap.match(/createMpSessionService\(/gu) ?? []).length, 1);

  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      accessToken: new Headers(init?.headers).get("Access-Token"),
      authToken: new Headers(init?.headers).get("Authorization"),
    });
    return new Response(JSON.stringify({ code: 0, data: {} }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const clients = clientsModule.createMpSdkClients({
      accessToken: "public.application.token",
      apiBaseUrl: "https://api.example.test",
      deploymentProfile: "standalone",
      environment: "development",
      profileId: "standalone.development",
    });
    assert.equal(clients.tokenManager.getAccessToken(), "public.application.token");
    clients.tokenManager.setTokens({ accessToken: "shared.access", authToken: "shared.auth" });
    await clients.iam.http.get("/contract/iam");
    await clients.drive.http.get("/contract/drive");
    assert.equal(requests.length, 2);
    for (const request of requests) {
      assert.equal(request.accessToken, "shared.access");
      assert.equal(request.authToken, "Bearer shared.auth");
    }

    let stored;
    let persistedBeforeTokenMutation = false;
    const organizationContext = {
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
    };
    const storage = {
      get() { return stored ?? null; },
      set(key, value) {
        assert.equal(key, sessionModule.MP_SESSION_STORAGE_KEY);
        persistedBeforeTokenMutation = clients.tokenManager.getAccessToken() === "public.application.token";
        stored = value;
      },
      remove() { stored = undefined; },
    };
    const service = sessionModule.createMpSessionService({
      applicationAccessToken: "public.application.token",
      client: {
        auth: {
          sessions: {
            async create() {
              return {
                data: {
                  session: {
                    accessToken: "session.access",
                    authToken: "session.auth",
                    context: organizationContext,
                  },
                },
              };
            },
          },
        },
      },
      codeHost: { async loginCode() { return "wechat-code"; } },
      requiredLoginScope: "ORGANIZATION",
      storage,
      tokenManager: clients.tokenManager,
    });
    await service.login("account", "password");
    assert.equal(persistedBeforeTokenMutation, true);
    assert.equal(service.isAuthenticated(), true);
    assert.deepEqual(service.getContext(), organizationContext);
    assert.equal(clients.tokenManager.getAccessToken(), "session.access");
    assert.equal(clients.tokenManager.getAuthToken(), "session.auth");
    assert.deepEqual(JSON.parse(stored), {
      accessToken: "session.access",
      authToken: "session.auth",
      context: organizationContext,
    });

    await clients.iam.http.get("/contract/selected-iam");
    await clients.drive.http.get("/contract/selected-drive");
    assert.equal(requests.length, 4);
    for (const request of requests.slice(2)) {
      assert.equal(request.accessToken, "session.access");
      assert.equal(request.authToken, "Bearer session.auth");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Drive upload delegates only to the generated uploader and has no provider lifecycle implementation", async () => {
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
    async readRange() { return new Uint8Array([1, 2, 3]).buffer; },
  };
  const result = await uploadModule.createDriveUploadPort(client, {
    appResourceId: "sdkwork-enterprise-admin",
    appResourceType: "enterprise.attachment",
    scene: "enterprise-admin-attachment",
    source: "enterprise-admin-mini-program",
  }).uploadAttachment({ file });
  assert.deepEqual(Object.keys(received).sort(), [
    "appResourceId",
    "appResourceType",
    "contentType",
    "file",
    "originalFileName",
    "scene",
    "source",
  ]);
  assert.equal(received.file, file);
  assert.equal(received.originalFileName, "photo.png");
  assert.equal(received.contentType, "image/png");
  assert.deepEqual(result, { nodeId: "node-1", uploadItemId: "item-1", uploadSessionId: "session-1" });

  const forbiddenPatterns = [
    /\bpresign(?:ed|ing)?\b/iu,
    /\bobject[\s_-]*keys?\b/iu,
    /\bprovider[\s_-]*sessions?\b/iu,
    /\bcreateUploadSession\b/iu,
    /\buploadSessions\b/iu,
    /\buploader\.uploads\b/iu,
    /\bmarkUploaded\b/iu,
    /\b(?:s3|oss|minio)\b/iu,
  ];
  for (const filePath of authoredSourceFiles) {
    const source = readFileSync(filePath, "utf8");
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(source, pattern, `Forbidden Drive provider lifecycle in ${filePath}`);
    }
  }
  const uploadSource = readText("packages/sdkwork-enterprise-admin-mp-drive/src/services/driveUploadService.ts");
  assert.equal((uploadSource.match(/client\.uploader\.uploadAttachment/gu) ?? []).length, 1);
  assert.doesNotMatch(uploadSource, /client\.http|fetch\s*\(|\bwx\s*\./iu);
  const shellUploadSource = readText("packages/sdkwork-enterprise-admin-mp-shell/src/services/driveUploadService.ts");
  assert.match(shellUploadSource, /from "@sdkwork\/enterprise-admin-mp-drive"/u);
  assert.doesNotMatch(shellUploadSource, /uploadAttachment|chooseImage|client\.uploader/u);
  const pageFactorySource = readText("packages/sdkwork-enterprise-admin-mp-shell/src/pages/pageFactory.ts");
  assert.match(pageFactorySource, /runtime\.drive\.uploadImage\(\)/u);
  assert.doesNotMatch(pageFactorySource, /runtime\.media|runtime\.uploadPort|uploadAttachment/iu);
  assert.match(readText("packages/sdkwork-enterprise-admin-mp-core/src/driveUpload.ts"), /uploadSessionId/u);
});

test("files page renders the SDK-backed list through the injected files port", () => {
  const template = readText("src/pages/files/index.wxml");
  const pageFactorySource = readText("packages/sdkwork-enterprise-admin-mp-shell/src/pages/pageFactory.ts");
  assert.match(template, /wx:for="\{\{files\}\}"/u);
  assert.match(template, /\{\{filesError\}\}/u);
  assert.match(template, /bindtap="onLoadFiles"/u);
  assert.match(template, /bindtap="onLoadMoreFiles"/u);
  assert.match(template, /\{\{filesEmptyText\}\}/u);
  assert.match(template, /\{\{filesLoadMoreText\}\}/u);
  assert.match(pageFactorySource, /runtime\.driveFiles\.list\(/u);
  assert.match(pageFactorySource, /\.\.\.\(pageToken \? \{ pageToken \} : \{\}\)/u);
  assert.match(pageFactorySource, /filesLoading: true/u);
  assert.match(pageFactorySource, /filesNextPageToken: result\.nextPageToken \?\? ""/u);
  assert.doesNotMatch(pageFactorySource, /localStorage|sessionStorage|fetch\s*\(/u);
});

test("platform globals and business transport remain outside feature source", () => {
  const hostSourceRoot = `${path.join(hostRoot, "src")}${path.sep}`;
  const hostFiles = authoredSourceFiles.filter((file) => file.startsWith(hostSourceRoot));
  const featureFiles = authoredSourceFiles.filter((file) => !file.startsWith(hostSourceRoot));
  assert.ok(hostFiles.length > 0);
  assert.ok(hostFiles.some((file) => /\bwx\s*\./u.test(readFileSync(file, "utf8"))));
  for (const file of featureFiles) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /(?<![\w$])(?:wx|my|dd|tt)\s*\./u, `Platform global leaked into ${file}`);
    assert.doesNotMatch(source, /Access-Token|Authorization|X-API-Key/u, `Manual auth header leaked into ${file}`);
    assert.doesNotMatch(source, /\/app\/v3\/api/u, `Raw API path leaked into ${file}`);
  }
  assert.ok(existsSync(path.join(appRoot, "config/host")));
  assert.ok(existsSync(path.join(appRoot, "types/miniprogram.d.ts")));
});
