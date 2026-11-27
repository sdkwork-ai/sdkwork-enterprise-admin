import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(ROOT, 'assets', 'capture', 'capture.config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/u, ''));
const outputRoot = path.resolve(ROOT, config.capture.outputRoot);
const relativeOutputRoot = path.relative(ROOT, outputRoot);

if (relativeOutputRoot.startsWith('..') || path.isAbsolute(relativeOutputRoot)) {
  throw new Error('Capture outputRoot must stay inside the repository.');
}

fs.mkdirSync(outputRoot, { recursive: true });
const commit = spawnSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT,
  encoding: 'utf8',
  windowsHide: true,
});
const unavailableReasons = {
  playwright: 'Playwright is not installed in this source-only scaffold.',
  'mini-program-automator': 'WeChat DevTools mini-program automation is not configured.',
  'ios-xctest': 'The Flutter iOS runner is absent; capture requires macOS with Xcode.',
  'android-instrumentation': 'The Flutter Android runner is absent; capture requires a managed device.',
};
const surfaces = config.surfaces.map((surface) => {
  const tool = surface.tool ?? config.capture.tool;
  const route = surface.routes[0];
  return {
    id: surface.id,
    platform: surface.platform,
    displayType: surface.displayType,
    captures: surface.locales.map((locale) => ({
      locale,
      ...(route?.id === undefined ? {} : { routeId: route.id }),
      status: 'failed',
      outputPath: `${relativeOutputRoot.replaceAll('\\', '/')}/${surface.id}/${locale}.png`,
      error: unavailableReasons[tool] ?? `Capture adapter ${tool} is not configured.`,
    })),
  };
});
const report = {
  schemaVersion: 1,
  kind: 'sdkwork.app-assets.capture-report',
  appKey: config.appKey,
  appVersion: config.appVersion,
  ...(commit.status === 0 && commit.stdout.trim() ? { commit: commit.stdout.trim() } : {}),
  generatedAt: new Date().toISOString(),
  tool: config.capture.tool,
  status: 'failed',
  surfaces,
};
fs.writeFileSync(path.join(outputRoot, 'capture-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.error(`Asset capture failed for ${surfaces.length} surface(s); see ${path.relative(ROOT, path.join(outputRoot, 'capture-report.json'))}.`);
process.exitCode = 1;
