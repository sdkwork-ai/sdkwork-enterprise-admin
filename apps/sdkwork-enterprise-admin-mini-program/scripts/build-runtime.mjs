import * as esbuild from "esbuild";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_PACKAGE_TARGET_BYTES = 1.5 * 1024 * 1024;

function directoryBytes(directory) {
  let total = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) total += directoryBytes(full);
    else if (entry.isFile()) total += statSync(full).size;
  }
  return total;
}
const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    "deployment-profile": { type: "string", default: "standalone" },
    environment: { type: "string", default: "development" },
    "runtime-config": { type: "string" },
  },
  strict: true,
});
const deploymentProfile = values["deployment-profile"];
const environment = values.environment;
if (!["standalone", "cloud"].includes(deploymentProfile)) {
  throw new Error("--deployment-profile must be standalone or cloud.");
}
if (!["development", "test", "staging", "demo", "production"].includes(environment)) {
  throw new Error("--environment must be development, test, staging, demo, or production.");
}
const profileId = `${deploymentProfile}.${environment}`;
// `--runtime-config` is the online-dev overlay: the launcher generates it under
// `.sdkwork/tmp/online-dev/` from the committed profile plus the one selected
// edge. The committed profile itself is never edited per session.
const runtimeConfigPath = values["runtime-config"]
  ? path.resolve(appRoot, values["runtime-config"])
  : path.join(appRoot, "config", "mini-program", `runtime-env.${profileId}.json`);
if (!existsSync(runtimeConfigPath)) {
  throw new Error(`Missing mini program profile ${runtimeConfigPath}; run client environment materialization first.`);
}
const runtimeConfig = JSON.parse(readFileSync(runtimeConfigPath, "utf8").replace(/^\uFEFF/u, ""));
for (const [key, expected] of Object.entries({
  SDKWORK_DEPLOYMENT_PROFILE: deploymentProfile,
  SDKWORK_ENVIRONMENT: environment,
  SDKWORK_PROFILE_ID: profileId,
  SDKWORK_RUNTIME_TARGET: "mini-program",
})) {
  if (runtimeConfig[key] !== expected) {
    throw new Error(`${runtimeConfigPath} must declare ${key}=${expected}.`);
  }
}
const accessToken = runtimeConfig.SDKWORK_ACCESS_TOKEN;
if (typeof accessToken !== "string" || accessToken.split(".").length !== 3) {
  throw new Error(`${runtimeConfigPath} must contain a three-part SDKWORK_ACCESS_TOKEN.`);
}

const runtimeDir = path.join(appRoot, "src", "runtime");
mkdirSync(runtimeDir, { recursive: true });
const bundlePath = path.join(runtimeDir, "enterprise-admin-app.js");
await esbuild.build({
  entryPoints: [path.join(appRoot, "src", "bootstrap", "runtimeBundle.ts")],
  bundle: true,
  outfile: bundlePath,
  platform: "browser",
  format: "cjs",
  target: "es2020",
  legalComments: "none",
  logLevel: "info",
});

const projectionEntries = [
  "src/app.ts",
  "src/platform/runtimeModule.ts",
  "src/pages/login/index.ts",
  "src/pages/overview/index.ts",
  "src/pages/components/index.ts",
  "src/pages/files/index.ts",
  "src/pages/runtime-error/index.ts",
].map((entry) => path.join(appRoot, entry));
await esbuild.build({
  entryPoints: projectionEntries,
  bundle: false,
  outdir: path.join(appRoot, "src"),
  outbase: path.join(appRoot, "src"),
  platform: "browser",
  format: "cjs",
  target: "es2020",
  legalComments: "none",
  logLevel: "info",
});

const loaded = { exports: {} };
const factory = new Function("module", "exports", "require", readFileSync(bundlePath, "utf8"));
factory(loaded, loaded.exports, (specifier) => {
  throw new Error(`Mini program runtime bundle must be self-contained; received require(${JSON.stringify(specifier)}).`);
});
const runtime = loaded.exports;
const routes = runtime.ENTERPRISE_ADMIN_MP_ROUTES;
if (!routes || routes.length === 0) {
  throw new Error("Mini program runtime bundle did not export route contributions.");
}
const runtimeErrorPagePath = "pages/runtime-error/index";
for (const pagePath of [...routes.map((route) => route.pagePath), runtimeErrorPagePath]) {
  const pageRoot = path.join(appRoot, "src", pagePath);
  for (const suffix of [".ts", ".js", ".wxml", ".wxss"]) {
    if (!existsSync(`${pageRoot}${suffix}`)) {
      throw new Error(`Page ${pagePath} is missing ${suffix}.`);
    }
  }
}

const appJsonPath = path.join(appRoot, "src", "app.json");
const appJson = JSON.parse(readFileSync(appJsonPath, "utf8"));
const nextAppJson = {
  ...appJson,
  pages: [...routes.map((route) => route.pagePath), runtimeErrorPagePath],
};
writeFileSync(appJsonPath, `${JSON.stringify(nextAppJson, null, 2)}\n`, "utf8");
writeFileSync(path.join(runtimeDir, "runtime-env.js"), `module.exports = ${JSON.stringify(runtimeConfig, null, 2)};\n`, "utf8");
writeFileSync(path.join(runtimeDir, "build-manifest.json"), `${JSON.stringify({
  appKey: "sdkwork-enterprise-admin-mini-program",
  deploymentProfile,
  environment,
  profileId,
  runtimeTarget: "mini-program",
  platform: "MP_WEIXIN",
  runtimeConfig: path.relative(appRoot, runtimeConfigPath).replaceAll("\\", "/"),
  bundle: "src/runtime/enterprise-admin-app.js",
  pages: nextAppJson.pages,
}, null, 2)}\n`, "utf8");
const rootPackageBytes = directoryBytes(path.join(appRoot, "src"));
if (rootPackageBytes > ROOT_PACKAGE_TARGET_BYTES) {
  throw new Error(
    `Mini program root package is ${rootPackageBytes} bytes, above the ${ROOT_PACKAGE_TARGET_BYTES}-byte target; move non-startup pages into subpackages.`,
  );
}
console.log(
  `Enterprise Admin mini program built: ${profileId} (${nextAppJson.pages.length} pages, root package ${rootPackageBytes} bytes).`,
);
