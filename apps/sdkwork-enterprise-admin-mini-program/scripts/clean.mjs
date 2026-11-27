import { rmSync, rmdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const generatedFiles = [
  "src/app.js",
  "src/platform/runtimeModule.js",
  "src/pages/login/index.js",
  "src/pages/overview/index.js",
  "src/pages/components/index.js",
  "src/pages/files/index.js",
  "src/runtime/enterprise-admin-app.js",
  "src/runtime/runtime-env.js",
  "src/runtime/build-manifest.json",
];
for (const relativePath of generatedFiles) {
  rmSync(path.join(appRoot, relativePath), { force: true });
}
try {
  rmdirSync(path.join(appRoot, "src", "runtime"));
} catch {
  // The directory may contain host-local artifacts owned by WeChat DevTools.
}
