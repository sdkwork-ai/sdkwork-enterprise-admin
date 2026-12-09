#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { isIP } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTopologyRuntime, loadTopologySpec } from '@sdkwork/app-topology';
import { ensureRepoBootstrapAccessToken } from '@sdkwork/iam-application-bootstrap';
import {
  readCredentialBundle,
  resolveRepoBootstrapAccessTokenPaths,
} from '@sdkwork/iam-credential-entry/node-bootstrap';
import {
  assertApplicationAccessToken,
  createApplicationAccessToken,
  decodeApplicationAccessToken,
  isApplicationAccessTokenPendingAppId,
} from '../../sdkwork-specs/tools/app-access-token.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS_TOOLS = path.resolve(ROOT, '../sdkwork-specs/tools');
const APPS_ROOT = path.join(ROOT, 'apps');
const SESSION_FILE = path.join(ROOT, '.sdkwork', 'tmp', 'dev-session.json');
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const PNPM_EXECPATH = process.env.npm_execpath;
const APP_NAME_PREFIX = 'sdkwork-enterprise-admin-';
const ENVIRONMENT_ALIASES = new Map([
  ['dev', 'development'],
  ['development', 'development'],
  ['test', 'test'],
  ['staging', 'staging'],
  ['demo', 'demo'],
  ['prod', 'production'],
  ['production', 'production'],
]);
const CLEAN_TARGETS = [
  { architecture: 'pc', relativePath: 'apps/sdkwork-enterprise-admin-pc/dist' },
  { architecture: 'h5', relativePath: 'apps/sdkwork-enterprise-admin-h5/dist' },
  { architecture: 'flutter', relativePath: 'apps/sdkwork-enterprise-admin-flutter-mobile/build' },
  { architecture: 'flutter', relativePath: 'apps/sdkwork-enterprise-admin-flutter-mobile/.dart_tool' },
];

function fail(message) {
  console.error(`error: ${message}`);
  return 1;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/u, ''));
}

export function resolveDefaultBuildDeploymentProfile() {
  const manifest = readJson(path.join(ROOT, 'agent.app.config.json'));
  const deploymentProfile = String(manifest.runtime?.defaultDeploymentProfile ?? '').trim();
  const supported = manifest.runtime?.supportedDeploymentProfiles ?? [];
  if (!['standalone', 'cloud'].includes(deploymentProfile) || !supported.includes(deploymentProfile)) {
    throw new Error('agent.app.config.json runtime.defaultDeploymentProfile must be a supported standalone or cloud profile');
  }
  return deploymentProfile;
}

function parseArguments(argv) {
  const flags = {};
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith('--')) {
      positional.push(item);
      continue;
    }
    const [name, inline] = item.slice(2).split('=', 2);
    if (inline !== undefined) {
      flags[name] = inline;
    } else if (argv[index + 1] && !argv[index + 1].startsWith('--')) {
      flags[name] = argv[index + 1];
      index += 1;
    } else {
      flags[name] = true;
    }
  }
  return { command: positional[0] ?? 'check', flags };
}

function listApplications() {
  if (!fs.existsSync(APPS_ROOT)) return [];
  return fs.readdirSync(APPS_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(APP_NAME_PREFIX))
    .map((entry) => {
      const directory = path.join(APPS_ROOT, entry.name);
      const packagePath = path.join(directory, 'package.json');
      if (!fs.existsSync(packagePath)) return null;
      const manifest = readJson(packagePath);
      const suffix = entry.name.slice(APP_NAME_PREFIX.length);
      const kind = manifest.sdkwork?.kind
        ?? (suffix === 'flutter-mobile' ? 'flutter' : 'web');
      return {
        directory,
        name: manifest.name,
        kind,
        surface: manifest.sdkwork?.surface ?? suffix,
        architecture: manifest.sdkwork?.architecture
          ?? (suffix === 'flutter-mobile' ? 'flutter' : suffix),
        runtimeTarget: manifest.sdkwork?.runtimeTarget
          ?? (kind === 'web' ? 'browser' : kind === 'flutter' ? 'flutter-android' : suffix),
        devPort: Number(manifest.sdkwork?.devPort ?? 4173),
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function run(command, args, cwd, env = {}, shell = undefined) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: shell ?? (process.platform === 'win32' && command === PNPM),
    windowsHide: true,
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function pnpmInvocation(args) {
  if (PNPM_EXECPATH) {
    if (/\.(?:cjs|mjs|js)$/iu.test(PNPM_EXECPATH)) {
      return { command: process.execPath, args: [PNPM_EXECPATH, ...args], shell: false };
    }
    return { command: PNPM_EXECPATH, args, shell: false };
  }
  return { command: PNPM, args, shell: process.platform === 'win32' };
}

function runPnpm(args, cwd, env = {}) {
  const invocation = pnpmInvocation(args);
  return run(invocation.command, invocation.args, cwd, env, invocation.shell);
}

function normalizeEnvironment(value, fallback) {
  const token = String(value ?? fallback).trim();
  const environment = ENVIRONMENT_ALIASES.get(token);
  if (!environment) {
    throw new Error(`environment must be one of ${[...ENVIRONMENT_ALIASES.keys()].join(', ')}`);
  }
  return environment;
}

function runtimeEnvironment(flags, defaultEnvironment) {
  const deploymentProfile = String(flags['deployment-profile'] ?? 'standalone');
  if (!['standalone', 'cloud'].includes(deploymentProfile)) {
    throw new Error('deployment-profile must be standalone or cloud');
  }
  const environment = normalizeEnvironment(flags.environment, defaultEnvironment);
  // `--profile cloud.oem-dev` selects the local OEM provider-selection profile
  // instead of the canonical `<deployment-profile>.<environment>` id. It is a
  // dev-only carrier: nothing is written, and a build never resolves it.
  const requestedProfile = String(flags.profile ?? '').trim();
  if (requestedProfile && requestedProfile !== OEM_DEV_PROFILE_ID) {
    throw new Error(`--profile accepts only ${OEM_DEV_PROFILE_ID}`);
  }
  const profileId = requestedProfile || `${deploymentProfile}.${environment}`;
  const oem = String(flags.oem ?? process.env.SDKWORK_OEM ?? '').trim();
  if (requestedProfile && !oem) {
    throw new Error(`--profile ${OEM_DEV_PROFILE_ID} requires --oem <key>.`);
  }
  return {
    SDKWORK_DEPLOYMENT_PROFILE: deploymentProfile,
    SDKWORK_ENVIRONMENT: environment,
    SDKWORK_PROFILE_ID: profileId,
    SDKWORK_ENTERPRISE_ADMIN_DEPLOYMENT_PROFILE: deploymentProfile,
    SDKWORK_ENTERPRISE_ADMIN_ENVIRONMENT: environment,
    SDKWORK_ENTERPRISE_ADMIN_PROFILE_ID: profileId,
    ...(oem ? { SDKWORK_OEM: oem } : {}),
  };
}

function selectedApplications(flags) {
  const apps = listApplications();
  const architecture = flags.architecture ? String(flags.architecture) : null;
  const runtimeTarget = flags['runtime-target'] ? String(flags['runtime-target']) : null;
  return apps
    .filter((app) => (
      (architecture === null || app.architecture === architecture)
      && (
        runtimeTarget === null
        || app.runtimeTarget === runtimeTarget
        || (
          app.kind === 'flutter'
          && ['flutter-ios', 'flutter-android'].includes(runtimeTarget)
        )
      )
    ))
    .map((app) => (
      app.kind === 'flutter' && runtimeTarget
        ? { ...app, runtimeTarget }
        : app
    ));
}

function withApplications(flags, callback, emptyMessage) {
  const apps = selectedApplications(flags);
  if (apps.length === 0) {
    return fail(emptyMessage);
  }
  let status = 0;
  for (const app of apps) {
    const result = callback(app);
    if (result !== 0) status = result;
  }
  return status;
}

function runFlutter(args, directory, env) {
  return run('flutter', args, directory, env, process.platform === 'win32');
}

function typecheck(flags) {
  const env = runtimeEnvironment(flags, 'development');
  return withApplications(flags, (app) => {
    if (app.kind === 'web' || app.kind === 'mini-program') {
      return runPnpm(['run', 'typecheck'], app.directory, env);
    }
    if (app.kind === 'flutter') {
      const i18nStatus = runPnpm(['run', 'i18n:check'], app.directory, env);
      if (i18nStatus !== 0) return i18nStatus;
      const envStatus = runPnpm(['run', 'env:generate'], app.directory, env);
      if (envStatus !== 0) return envStatus;
      return runFlutter(['analyze'], app.directory, env);
    }
    return fail(`unsupported application kind: ${app.kind}`);
  }, 'no application surfaces matched the requested architecture.');
}

function buildRuntimeEnvironment(flags) {
  const deploymentProfile = String(flags['deployment-profile'] ?? resolveDefaultBuildDeploymentProfile());
  return runtimeEnvironment({ ...flags, 'deployment-profile': deploymentProfile }, 'production');
}

function buildBrowser(app, flags) {
  const env = buildRuntimeEnvironment(flags);
  const args = [
    path.join(SPECS_TOOLS, 'build-browser-client.mjs'),
    '--root', '.',
    '--architecture', app.architecture,
    '--environment', env.SDKWORK_ENVIRONMENT,
    '--deployment-profile', env.SDKWORK_DEPLOYMENT_PROFILE,
  ];
  return run(process.execPath, args, ROOT, env);
}

function requireFlutterRunner(app, platform) {
  const runner = path.join(app.directory, platform);
  if (!fs.existsSync(runner)) {
    return fail(
      `${app.name} has no ${platform} runner; native ${platform} packaging is not delivered by this source-only scaffold.`,
    );
  }
  return 0;
}

function build(flags) {
  const env = buildRuntimeEnvironment(flags);
  if (!flags.architecture && !flags['runtime-target']) {
    return withApplications({ ...flags, architecture: 'pc' }, (app) => (
      buildBrowser(app, flags)
    ), 'no default PC application surface found.');
  }
  return withApplications(flags, (app) => {
    if (app.kind === 'web') return buildBrowser(app, flags);
    if (app.kind === 'mini-program') {
      const typecheckStatus = runPnpm(['run', 'typecheck'], app.directory, env);
      if (typecheckStatus !== 0) return typecheckStatus;
      return run(process.execPath, [
        'scripts/build-runtime.mjs',
        '--deployment-profile', env.SDKWORK_DEPLOYMENT_PROFILE,
        '--environment', env.SDKWORK_ENVIRONMENT,
      ], app.directory, env);
    }
    if (app.kind === 'flutter') {
      const platform = app.runtimeTarget === 'flutter-android' ? 'android' : 'ios';
      const runnerStatus = requireFlutterRunner(app, platform);
      if (runnerStatus !== 0) return runnerStatus;
      if (platform === 'ios' && process.platform !== 'darwin') {
        return fail('iOS Flutter builds require macOS with Xcode.');
      }
      const envStatus = runPnpm(['run', 'env:generate'], app.directory, env);
      if (envStatus !== 0) return envStatus;
      return runFlutter([
        'build', platform,
        '--dart-define-from-file', `env/sdkwork.${env.SDKWORK_PROFILE_ID}.json`,
      ], app.directory, env);
    }
    return fail(`unsupported application kind: ${app.kind}`);
  }, 'no application surfaces matched the requested build target.');
}

function test(flags) {
  const env = runtimeEnvironment(flags, 'development');
  const nodeStatus = run(process.execPath, [
    '--test',
    'tests/*.test.mjs',
    'apps/*/tests/*.test.mjs',
    'apps/*/packages/*/tests/*.test.mjs',
  ], ROOT, env);
  if (nodeStatus !== 0) return nodeStatus;
  return withApplications(flags, (app) => (
    runPnpm(['run', 'test'], app.directory, env)
  ), 'no application surfaces matched the requested architecture.');
}

function runSpecCheck(tool, args = []) {
  const toolPath = path.join(SPECS_TOOLS, tool);
  if (!fs.existsSync(toolPath)) return fail(`required sdkwork-specs tool is missing: ${toolPath}`);
  console.log(`checking ${tool}`);
  const status = run(process.execPath, [toolPath, ...args], ROOT);
  return status === 0 ? status : fail(`${tool} failed`);
}

function standardsCheck() {
  const checks = [
    ['check-workspace-layout.mjs', ['--root', '.']],
    ['check-repository-docs-standard.mjs', ['--root', '.']],
    ['check-app-manifest-standard.mjs', ['--root', '.']],
    ['check-pnpm-script-standard.mjs', ['--root', '.']],
    ['check-browser-build-scripts.mjs', ['--root', '.']],
    ['check-workspace-packages-layout.mjs', ['--root', '.', '--mode', 'enforce']],
    ['check-workspace-federation-paths.mjs', ['--root', '.']],
    ['check-app-assets-standard.mjs', ['--root', '.']],
    ['check-source-config-standard.mjs', ['--root', '.']],
    ['check-vite-workspace-aliases.mjs', ['--root', '.']],
    ['check-application-layering.mjs', ['--root', '.']],
    ['check-topology-deployment-profiles.mjs', ['--root', '.']],
    ['check-destructive-operation-patterns.mjs', ['--workspace', '.']],
    ['verify-repo.mjs', ['--root', '.']],
    ['audit-repository-baseline.mjs', ['--root', '.']],
  ];
  for (const [tool, args] of checks) {
    const status = runSpecCheck(tool, args);
    if (status !== 0) return status;
  }
  const tlsStatus = run(process.execPath, [path.join(ROOT, 'scripts/check-flutter-tls.mjs')], ROOT);
  return tlsStatus === 0 ? 0 : fail('exact Flutter TLS trust check failed');
}

function check(flags) {
  const typecheckStatus = typecheck(flags);
  if (typecheckStatus !== 0) return typecheckStatus;
  const clientEnvStatus = run(process.execPath, [
    path.join(ROOT, 'scripts', 'materialize-client-env.mjs'), '--check',
  ], ROOT, runtimeEnvironment(flags, 'development'));
  if (clientEnvStatus !== 0) return clientEnvStatus;
  return standardsCheck();
}

function verify(flags) {
  const checkStatus = check(flags);
  if (checkStatus !== 0) return checkStatus;
  const testStatus = test(flags);
  if (testStatus !== 0) return testStatus;
  const architectures = flags.architecture || flags['runtime-target']
    ? null
    : ['pc', 'h5', 'mini-program'];
  if (architectures === null) return build(flags);
  for (const architecture of architectures) {
    const status = build({ ...flags, architecture, 'runtime-target': undefined });
    if (status !== 0) return status;
  }
  return 0;
}

function containedCleanTarget(relativePath) {
  const resolved = path.resolve(ROOT, relativePath);
  const relative = path.relative(ROOT, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`refusing to clean path outside repository: ${relativePath}`);
  }
  if (!fs.existsSync(resolved)) return null;
  if (fs.lstatSync(resolved).isSymbolicLink()) {
    throw new Error(`refusing to clean symbolic link: ${relativePath}`);
  }
  return resolved;
}

function clean(flags) {
  const architecture = flags.architecture ? String(flags.architecture) : null;
  for (const target of CLEAN_TARGETS) {
    if (architecture !== null && target.architecture !== architecture) continue;
    const resolved = containedCleanTarget(target.relativePath);
    if (resolved === null) continue;
    fs.rmSync(resolved, { recursive: true });
    console.log(`removed generated artifacts: ${target.relativePath}`);
  }
  if (architecture === null || architecture === 'mini-program') {
    const miniClean = path.join(APPS_ROOT, 'sdkwork-enterprise-admin-mini-program', 'scripts', 'clean.mjs');
    if (fs.existsSync(miniClean)) {
      const status = run(process.execPath, [miniClean], ROOT);
      if (status !== 0) return status;
    }
  }
  if (architecture === null) {
    const session = containedCleanTarget('.sdkwork/tmp/dev-session.json');
    if (session !== null) {
      fs.unlinkSync(session);
      console.log('removed development session registry: .sdkwork/tmp/dev-session.json');
    }
  }
  return 0;
}

function writeSession(session) {
  fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
  fs.writeFileSync(SESSION_FILE, `${JSON.stringify(session, null, 2)}\n`, 'utf8');
}

function readSession() {
  if (!fs.existsSync(SESSION_FILE)) return null;
  try {
    return readJson(SESSION_FILE);
  } catch {
    return null;
  }
}

function terminate(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // The recorded process already exited.
    }
  }
}

function stop() {
  const session = readSession();
  if (!session) {
    console.log('no development session registered');
    return 0;
  }
  for (const child of session.children ?? []) terminate(child.pid);
  const target = containedCleanTarget('.sdkwork/tmp/dev-session.json');
  if (target !== null) fs.unlinkSync(target);
  console.log(`stopped ${(session.children ?? []).length} development process(es)`);
  return 0;
}

export function resolveProductionProxyTarget(value) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    throw new Error(
      'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET is required for cloud.production; '
      + 'declare it in etc/topology/overrides/cloud.production.env and materialize the topology env.',
    );
  }
  let target;
  try {
    target = new URL(raw);
  } catch {
    throw new Error('SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET must be an absolute HTTPS origin.');
  }
  const authority = raw.slice(raw.indexOf('//') + 2).split(/[/?#]/u, 1)[0];
  if (
    target.protocol !== 'https:'
    || !/^https:\/\//iu.test(raw)
    || target.username !== ''
    || target.password !== ''
    || target.pathname !== '/'
    || target.search !== ''
    || target.hash !== ''
    || target.hostname === 'localhost'
    || target.hostname === '127.0.0.1'
    || target.hostname === '[::1]'
    || isIP(target.hostname.replace(/^\[|\]$/gu, '')) !== 0
    || /:\d+$/u.test(authority)
  ) {
    throw new Error('SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET must be a domain-only HTTPS origin.');
  }
  return target.origin;
}

function isPublicApplicationAccessToken(token) {
  try {
    decodeApplicationAccessToken(token);
    return true;
  } catch {
    return false;
  }
}

export async function resolveProductionCredential({ env = process.env, homeDir, backendBaseUrl } = {}) {
  const { bundlePath } = resolveRepoBootstrapAccessTokenPaths(ROOT, 'production', 'cloud', {
    ...(homeDir === undefined ? {} : { homeDir }),
  });
  const bundle = readCredentialBundle(bundlePath);
  if (
    bundle
    && (bundle.environment !== 'production' || bundle.deploymentProfile !== 'cloud')
  ) {
    throw new Error(`production credential bundle must declare environment=production and deploymentProfile=cloud: ${bundlePath}`);
  }
  const processToken = env.SDKWORK_ACCESS_TOKEN?.trim();
  const bundleToken = bundle?.accessToken?.trim();
  if (!processToken && !bundleToken) {
    throw new Error(
      'SDKWORK_ACCESS_TOKEN is required for cloud.production; provision it from a private secret source '
      + `in ${bundlePath} or the process environment.`,
    );
  }
  const applicationId = String(
    env.SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_PC
    ?? env.SDKWORK_DEPLOY_APPLICATION_ID
    ?? bundle?.appId
    ?? '',
  ).trim();
  if (!applicationId || isApplicationAccessTokenPendingAppId(applicationId)) {
    throw new Error(
      'a provisioned SDKWORK_DEPLOY_APPLICATION_ID (or PC-scoped anchor) is required for cloud.production.',
    );
  }
  const expected = {
    appId: applicationId,
    deploymentProfile: 'cloud',
    environment: 'production',
    loginScope: 'TENANT',
    organizationId: '0',
    ownershipScope: 'TENANT',
    runtimeTarget: 'browser',
    tenantId: '100001',
  };
  const candidate = processToken || bundleToken;
  if (isPublicApplicationAccessToken(candidate)) {
    assertApplicationAccessToken(candidate, expected);
    return { accessToken: candidate, applicationId };
  }
  const lifecycle = await ensureRepoBootstrapAccessToken({
    repoRoot: ROOT,
    env: {
      ...env,
      SDKWORK_ACCESS_TOKEN: processToken || undefined,
      SDKWORK_DEPLOY_APPLICATION_ID: applicationId,
      SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
      SDKWORK_ENVIRONMENT: 'production',
      SDKWORK_PROFILE_ID: 'cloud.production',
      ...(backendBaseUrl === undefined ? {} : { SDKWORK_BACKEND_BASE_URL: backendBaseUrl }),
    },
    environment: 'production',
    deploymentProfile: 'cloud',
    tryApplicationBootstrap: false,
    ...(homeDir === undefined ? {} : { homeDir }),
  });
  if (lifecycle.status !== 'configured' || !lifecycle.token) {
    throw new Error(
      'SDKWORK_ACCESS_TOKEN is required for cloud.production; provision it from a private secret source '
      + `in ${bundlePath} or the process environment. ${lifecycle.reason ?? 'No reusable production credential was found.'}`,
    );
  }
  assertApplicationAccessToken(lifecycle.token, expected);
  return { accessToken: lifecycle.token, applicationId };
}

export async function assertProductionApiReachable(target, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(`${target}/healthz`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new Error(
      `production API is unreachable at ${target}/healthz: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!response.ok) {
    throw new Error(`production API health check failed at ${target}/healthz with HTTP ${response.status}.`);
  }
}

/**
 * Asserts the `--api-origin` selector names the edge the profile already
 * declares.
 *
 * `prod` is the one governed dev surface against a deployed environment and its
 * fan-out target is a topology value (`APP_RUNTIME_ENV_SPEC`, `PNPM_SCRIPT_SPEC`
 * §3.1). The selector exists so an operator can state the API domain on the
 * command line — it never introduces a second authority, so a mismatch fails
 * closed instead of silently repointing the edge.
 */
export function assertProductionApiOrigin(requested, declared) {
  const requestedOrigin = resolveProductionProxyTarget(requested);
  const declaredOrigin = resolveProductionProxyTarget(declared);
  if (requestedOrigin !== declaredOrigin) {
    throw new Error(
      `--api-origin ${requestedOrigin} does not match the cloud.production fan-out target `
      + `${declaredOrigin} declared in etc/topology/overrides/cloud.production.env; `
      + 'the production dev surface never repoints the topology profile.',
    );
  }
  return declaredOrigin;
}

async function productionDevConfiguration(app, flags = {}) {
  if (app.architecture !== 'pc') {
    throw new Error('prod supports only the PC browser surface.');
  }
  const specPath = path.join(ROOT, 'specs', 'topology.spec.json');
  const topology = createTopologyRuntime(loadTopologySpec(specPath), ROOT, specPath);
  const profile = topology.loadProfile('cloud.production');
  const declaredTarget = resolveProductionProxyTarget(profile.SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET);
  const requestedApiOrigin = String(flags['api-origin'] ?? '').trim();
  const target = requestedApiOrigin
    ? assertProductionApiOrigin(requestedApiOrigin, declaredTarget)
    : declaredTarget;
  const requestedBrowserApiOrigin = String(flags['browser-api-origin'] ?? '').trim();
  const browserApiOrigin = requestedBrowserApiOrigin
    ? assertProductionApiOrigin(requestedBrowserApiOrigin, declaredTarget)
    : '';
  const port = Number(profile.SDKWORK_ENTERPRISE_ADMIN_PC_INTERNAL_DEV_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SDKWORK_ENTERPRISE_ADMIN_PC_INTERNAL_DEV_PORT must be an integer between 1 and 65535.');
  }
  if (profile.SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_INGRESS_BIND !== `127.0.0.1:${port}`) {
    throw new Error('cloud.production WEB_DEV_INGRESS_BIND must match the PC loopback renderer port.');
  }
  const credential = await resolveProductionCredential({ backendBaseUrl: target });
  await assertProductionApiReachable(target);
  return {
    port,
    browserApiOrigin,
    env: {
      SDKWORK_ACCESS_TOKEN: credential.accessToken,
      SDKWORK_DEPLOY_APPLICATION_ID: credential.applicationId,
      SDKWORK_DEV_API_PROXY_TARGET: target,
      ...(browserApiOrigin === ''
        ? {}
        : {
          SDKWORK_BROWSER_API_ORIGIN: browserApiOrigin,
          VITE_SDKWORK_API_BASE_URL: browserApiOrigin,
          VITE_SDKWORK_BACKEND_API_BASE_URL: browserApiOrigin,
        }),
    },
  };
}

/**
 * OEM dev profile: a local dev session whose API origin is the selected OEM's
 * remote gateway. The origin is read from the committed binding, so a staged
 * binding can be exercised locally without registering deploy applications or
 * fabricating an anchor. Nothing is written: the selected origin reaches Vite
 * through the environment only, and the shipped profile carriers stay bytes
 * for byte the default brand's.
 */
const OEM_DEV_PROFILE_ID = 'cloud.oem-dev';
/**
 * Lifecycle whose binding origins a `cloud.oem-dev` session targets. The OEM
 * dev profile carries a remote origin, so it defaults to the brand's
 * `production` gateway (`https://api.<base>`); `--oem-environment` selects
 * another lifecycle explicitly.
 */
const DEFAULT_OEM_DEV_ENVIRONMENT = 'production';
const OEM_DEV_API_URL_PATTERN = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\/?$/u;

function resolveBindingApiBaseUrl(oemKey, environment) {
  const catalog = readJson(path.join(ROOT, 'etc', 'oem', 'oem.catalog.json'));
  const bindingEntry = catalog?.oems?.[oemKey];
  if (!bindingEntry?.binding) {
    return fail(`OEM binding "${oemKey}" is not declared in etc/oem/oem.catalog.json.`);
  }
  const bindingPath = path.join(ROOT, 'etc', 'oem', path.normalize(String(bindingEntry.binding)));
  if (!fs.existsSync(bindingPath)) {
    return fail(`OEM binding file is missing: ${path.relative(ROOT, bindingPath)}.`);
  }
  const binding = readJson(bindingPath);
  const apiBaseUrl = String(binding?.environments?.[environment]?.apiBaseUrl ?? '').trim();
  if (!apiBaseUrl) {
    return fail(`OEM binding "${oemKey}" declares no environments.${environment}.apiBaseUrl.`);
  }
  if (!OEM_DEV_API_URL_PATTERN.test(apiBaseUrl)) {
    return fail(
      `OEM binding "${oemKey}" environments.${environment}.apiBaseUrl must be a remote `
      + `domain-only HTTPS origin, got ${apiBaseUrl}.`,
    );
  }
  return apiBaseUrl;
}

async function dev(flags) {
  const env = runtimeEnvironment(flags, 'development');
  const production = env.SDKWORK_PROFILE_ID === 'cloud.production';
  if (env.SDKWORK_ENVIRONMENT !== 'development' && !production) {
    return fail('development commands support development, or cloud.production through pnpm prod.');
  }
  const apps = selectedApplications(flags);
  if (apps.length !== 1) {
    return fail('dev requires exactly one matching application surface.');
  }
  const app = apps[0];
  if (app.kind === 'mini-program') {
    const typecheckStatus = runPnpm(['run', 'typecheck'], app.directory, env);
    if (typecheckStatus !== 0) return typecheckStatus;
    const status = run(process.execPath, [
      'scripts/build-runtime.mjs',
      '--deployment-profile', env.SDKWORK_DEPLOYMENT_PROFILE,
      '--environment', env.SDKWORK_ENVIRONMENT,
    ], app.directory, env);
    if (status === 0) {
      console.log(`open ${path.relative(ROOT, app.directory)} in WeChat DevTools`);
    }
    return status;
  }
  if (app.kind === 'flutter') {
    const platform = app.runtimeTarget === 'flutter-android' ? 'android' : 'ios';
    const runnerStatus = requireFlutterRunner(app, platform);
    if (runnerStatus !== 0) return runnerStatus;
    if (platform === 'ios' && process.platform !== 'darwin') {
      return fail('iOS Flutter development requires macOS with Xcode.');
    }
    const envStatus = runPnpm(['run', 'env:generate'], app.directory, env);
    if (envStatus !== 0) return envStatus;
    return runFlutter([
      'run', '-d', platform,
      '--dart-define-from-file', `env/sdkwork.${env.SDKWORK_PROFILE_ID}.json`,
    ], app.directory, env);
  }
  if (app.kind !== 'web') return fail(`unsupported development target: ${app.kind}`);

  const existing = readSession();
  if (existing) {
    const running = (existing.children ?? []).filter((child) => {
      try {
        process.kill(child.pid, 0);
        return true;
      } catch {
        return false;
      }
    });
    if (running.length > 0) {
      return fail('a development session is already running; run "pnpm stop" first.');
    }
    const stale = containedCleanTarget('.sdkwork/tmp/dev-session.json');
    if (stale !== null) fs.unlinkSync(stale);
  }

  const requestedApiOrigin = String(flags['api-origin'] ?? '').trim();
  if (requestedApiOrigin && !production) {
    return fail(
      '--api-origin is only valid for the production dev surface (pnpm prod), '
      + 'which runs deployment profile cloud against environment production.',
    );
  }
  const requestedBrowserApiOrigin = String(flags['browser-api-origin'] ?? '').trim();
  if (requestedBrowserApiOrigin && !production) {
    return fail(
      '--browser-api-origin is only valid for the production dev surface (pnpm prod), '
      + 'which runs deployment profile cloud against environment production.',
    );
  }
  const productionConfig = production ? await productionDevConfiguration(app, flags) : null;
  const devPort = productionConfig?.port ?? app.devPort;
  const oemDev = env.SDKWORK_PROFILE_ID === OEM_DEV_PROFILE_ID;
  const oemDevEnvironment = oemDev
    ? normalizeEnvironment(flags['oem-environment'], DEFAULT_OEM_DEV_ENVIRONMENT)
    : '';
  const oemApiBaseUrl = oemDev
    ? resolveBindingApiBaseUrl(env.SDKWORK_OEM, oemDevEnvironment)
    : '';
  if (oemApiBaseUrl === 1) {
    return 1;
  }
  // The OEM dev profile has no committed per-scope env file, so it carries the
  // documented pending-anchor public application token: a real `token_class:
  // application` token whose `app_id` is the committed placeholder that IAM
  // cannot resolve. It lets the console boot and every request fail closed with
  // the gateway's own error instead of silently using another brand's anchor.
  const oemAccessToken = oemDev
    ? createApplicationAccessToken({
      appId: `__SDKWORK_DEPLOY_APPLICATION_ID_${env.SDKWORK_OEM.toUpperCase()}_SDKWORK_ENTERPRISE_ADMIN_PC__`,
      tenantId: '100001',
      organizationId: '0',
      environment: env.SDKWORK_ENVIRONMENT,
      deploymentProfile: env.SDKWORK_DEPLOYMENT_PROFILE,
      runtimeTarget: 'browser',
      ownershipScope: 'TENANT',
    })
    : '';
  const proxyTarget = oemApiBaseUrl
    || productionConfig?.env.SDKWORK_DEV_API_PROXY_TARGET
    || (env.SDKWORK_DEPLOYMENT_PROFILE === 'standalone'
      ? process.env.SDKWORK_DEV_API_PROXY_TARGET ?? 'http://127.0.0.1:8080'
      : process.env.SDKWORK_LOCAL_PLATFORM_API_GATEWAY_HTTP_URL ?? 'http://127.0.0.1:3900');
  const devEnv = {
    ...process.env,
    ...env,
    ...productionConfig?.env,
    VITE_SDKWORK_DEPLOYMENT_PROFILE: env.SDKWORK_DEPLOYMENT_PROFILE,
    VITE_SDKWORK_ENVIRONMENT: env.SDKWORK_ENVIRONMENT,
    VITE_SDKWORK_PROFILE_ID: env.SDKWORK_PROFILE_ID,
    VITE_SDKWORK_RUNTIME_TARGET: 'browser',
    ...(oemDev
      ? {
        SDKWORK_ACCESS_TOKEN: oemAccessToken,
        SDKWORK_OEM_API_BASE_URL: oemApiBaseUrl,
        VITE_SDKWORK_API_BASE_URL: oemApiBaseUrl,
        VITE_SDKWORK_BACKEND_API_BASE_URL: oemApiBaseUrl,
        SDKWORK_DEV_API_PROXY_TARGET: proxyTarget,
      }
      : {
        SDKWORK_DEV_API_BASE_URL_OVERRIDE: '/',
        SDKWORK_DEV_BACKEND_API_BASE_URL_OVERRIDE: '/',
        SDKWORK_DEV_API_PROXY_TARGET: proxyTarget,
      }),
  };
  const invocation = pnpmInvocation([
    'exec', 'vite', '--host', '127.0.0.1', '--port', String(devPort), '--strictPort',
    '--mode', env.SDKWORK_PROFILE_ID,
  ]);
  const child = spawn(invocation.command, invocation.args, {
    cwd: app.directory,
    stdio: 'inherit',
    env: devEnv,
    detached: process.platform !== 'win32',
    shell: invocation.shell,
    windowsHide: true,
  });
  const children = [{ pid: child.pid, name: app.name, surface: app.surface, port: devPort }];
  writeSession({ startedAt: new Date().toISOString(), children });
  child.on('error', (error) => console.error(`[${app.name}] failed to start: ${error.message}`));
  console.log(`development surface: ${app.surface}:${devPort} (${env.SDKWORK_PROFILE_ID})`);
  if (oemDev) {
    console.log(`OEM ${env.SDKWORK_OEM} API origin: ${oemApiBaseUrl} (binding ${oemDevEnvironment}, direct cross-origin)`);
  }
  if (productionConfig) {
    console.log(productionConfig.browserApiOrigin
      ? `production API origin: ${productionConfig.browserApiOrigin} (${env.SDKWORK_PROFILE_ID}, `
        + 'cloud mode, direct cross-origin browser base)'
      : `production API origin: ${proxyTarget} (${env.SDKWORK_PROFILE_ID}, cloud mode, `
        + 'server-side fan-out; the browser document stays same-origin `/`)');
  }
  if (productionConfig?.browserApiOrigin) {
    console.warn(
      `warning: cross-origin browser API mode is on (${productionConfig.browserApiOrigin}). `
      + 'This is an explicit exception to PNPM_SCRIPT_SPEC section 3.1: the deployed gateway must '
      + `list http://127.0.0.1:${devPort} in its CORS allow-list, otherwise every API call fails preflight.`,
    );
  }

  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    for (const item of children) terminate(item.pid);
    const target = containedCleanTarget('.sdkwork/tmp/dev-session.json');
    if (target !== null) fs.unlinkSync(target);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return 0;
}

async function main() {
  const { command, flags } = parseArguments(process.argv.slice(2));
  switch (command) {
    case 'dev':
      process.exitCode = await dev(flags);
      return;
    case 'stop':
      process.exitCode = stop();
      return;
    case 'build':
      process.exitCode = build(flags);
      return;
    case 'typecheck':
      process.exitCode = typecheck(flags);
      return;
    case 'test':
      process.exitCode = test(flags);
      return;
    case 'check':
      process.exitCode = check(flags);
      return;
    case 'verify':
      process.exitCode = verify(flags);
      return;
    case 'clean':
      process.exitCode = clean(flags);
      return;
    case 'help':
    case '--help':
      console.log('Usage: node scripts/sdkwork-command.mjs <dev|stop|build|typecheck|test|check|verify|clean> [--architecture <pc|h5|mini-program|flutter>] [--runtime-target <target>] [--deployment-profile <standalone|cloud>] [--environment <name>]');
      return;
    default:
      process.exitCode = fail(`unknown command "${command}"`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    process.exitCode = fail(error instanceof Error ? error.message : String(error));
  }
}
