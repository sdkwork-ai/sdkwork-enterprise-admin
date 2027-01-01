#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { isIP } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTopologyRuntime, loadTopologySpec } from '@sdkwork/app-topology';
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
import { OEM_DOMAIN_ENV, resolveSelectedOem } from '../../sdkwork-specs/tools/oem-binding.mjs';
import { assertOemSurfaceConfigFile } from '../../sdkwork-specs/tools/oem-surface-config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS_TOOLS = path.resolve(ROOT, '../sdkwork-specs/tools');
const APPS_ROOT = path.join(ROOT, 'apps');
const SESSION_FILE = path.join(ROOT, '.sdkwork', 'tmp', 'dev-session.json');
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const PNPM_EXECPATH = process.env.npm_execpath;
const APP_NAME_PREFIX = 'sdkwork-enterprise-admin-';
const ONLINE_DEV_PROFILE_ID = 'cloud.production';
const ONLINE_DEV_STATE_DIR = path.join(ROOT, '.sdkwork', 'tmp', 'online-dev');
const WECHAT_DEVTOOLS_CLI_ENV = 'SDKWORK_WECHAT_DEVTOOLS_CLI';
const WECHAT_SKIP_DOMAIN_VERIFICATION =
  '不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书';
/**
 * One entry per client runtime this repository ships. `prod` is the single
 * governed online-dev entry point (`APP_ONLINE_DEV_SPEC.md` section 6.1), so the
 * launcher owns the registry instead of each surface inventing a command.
 */
export const ONLINE_DEV_SURFACES = Object.freeze([
  {
    id: 'pc',
    applicationRoot: 'apps/sdkwork-enterprise-admin-pc',
    kind: 'web',
    runner: 'vite',
    edgeInjection: 'same-origin-dev-proxy',
    browser: true,
    defaultPort: 4173,
    portEnv: 'SDKWORK_ENTERPRISE_ADMIN_PC_INTERNAL_DEV_PORT',
    ingressBindEnv: 'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_INGRESS_BIND',
  },
  {
    id: 'h5',
    applicationRoot: 'apps/sdkwork-enterprise-admin-h5',
    kind: 'web',
    runner: 'vite',
    edgeInjection: 'same-origin-dev-proxy',
    browser: true,
    defaultPort: 4174,
    portEnv: 'SDKWORK_ENTERPRISE_ADMIN_H5_INTERNAL_DEV_PORT',
    ingressBindEnv: 'SDKWORK_ENTERPRISE_ADMIN_H5_WEB_DEV_INGRESS_BIND',
  },
  {
    id: 'mini-program',
    applicationRoot: 'apps/sdkwork-enterprise-admin-mini-program',
    kind: 'mini-program',
    runner: 'wechat-devtools-project',
    edgeInjection: 'generated-runtime-env',
    browser: false,
    toolchain: 'WeChat DevTools CLI',
  },
  {
    id: 'flutter',
    applicationRoot: 'apps/sdkwork-enterprise-admin-flutter-mobile',
    kind: 'flutter',
    runner: 'flutter-run',
    edgeInjection: 'dart-define',
    browser: false,
    toolchain: 'flutter',
  },
]);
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
    if (item === '--') continue;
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

function findOnlineDevSurface(id) {
  return ONLINE_DEV_SURFACES.find((surface) => surface.id === id) ?? null;
}

/**
 * Resolves the runtime targets one `prod` invocation selects.
 *
 * `all` is every locally runnable surface this repository ships, in registry
 * order (`APP_ONLINE_DEV_SPEC.md` section 2). `prod` keeps `pc` as its default
 * so `pnpm prod` still means the PC dev surface.
 */
export function resolveOnlineDevSurfaceIds(architecture = 'pc') {
  const requested = String(architecture ?? '').trim() || 'pc';
  const tokens = requested
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return ['pc'];
  }
  const selected = [];
  const add = (id) => {
    if (!selected.includes(id)) {
      selected.push(id);
    }
  };
  for (const token of tokens) {
    if (token === 'all') {
      for (const surface of ONLINE_DEV_SURFACES) {
        add(surface.id);
      }
      continue;
    }
    if (token === 'browser') {
      for (const surface of ONLINE_DEV_SURFACES.filter((entry) => entry.browser === true)) {
        add(surface.id);
      }
      continue;
    }
    if (findOnlineDevSurface(token) === null) {
      throw new Error(
        `--architecture must be one of ${ONLINE_DEV_SURFACES.map((surface) => surface.id).join(', ')}, `
        + `or all, the browser alias, or a comma-separated list of those; received "${requested}".`,
      );
    }
    add(token);
  }
  return selected;
}

function parseOnlineDevPort(value, label) {
  if (value === true || value === false || String(value ?? '').trim() === '') {
    throw new Error(`${label} requires an integer between 1 and 65535.`);
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${label} must be an integer between 1 and 65535.`);
  }
  return port;
}

/**
 * Normalizes the declared edge allow-list. The primary fan-out target is always
 * a member, so the profile stays the single edge authority even when an
 * operator enumerates more than one declared domain.
 */
export function resolveProductionProxyTargets(value, primary) {
  const primaryOrigin = resolveProductionProxyTarget(primary);
  const raw = String(value ?? '').trim();
  const targets = raw
    ? [...new Set(raw.split(/[\s,;]+/u).filter(Boolean).map((entry) => resolveProductionProxyTarget(entry)))]
    : [primaryOrigin];
  if (!targets.includes(primaryOrigin)) {
    throw new Error(
      'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGETS must include the primary '
      + 'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET.',
    );
  }
  return targets;
}

function onlineDevAllowList(allowList, primary) {
  if (Array.isArray(allowList) && allowList.length > 0) {
    const targets = [...new Set(allowList.map((entry) => resolveProductionProxyTarget(entry)))];
    if (!targets.includes(primary)) {
      throw new Error(
        'the cloud.production edge allow-list must include '
        + 'SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET.',
      );
    }
    return targets;
  }
  return resolveProductionProxyTargets(allowList, primary);
}

function assertOnlineDevOriginAllowed(requested, allowList, label) {
  const origin = resolveProductionProxyTarget(requested);
  if (!allowList.includes(origin)) {
    throw new Error(
      `${label} ${origin} is not declared by cloud.production; allowed edges: `
      + `${allowList.join(', ')}. The production dev surface never repoints the topology profile.`,
    );
  }
  return origin;
}

export function miniProgramRuntimeEnvPath(surface = findOnlineDevSurface('mini-program')) {
  if (!surface) {
    throw new Error('the mini-program online dev surface is not registered.');
  }
  return path.join(ONLINE_DEV_STATE_DIR, surface.id, `runtime-env.${ONLINE_DEV_PROFILE_ID}.json`);
}

/**
 * Builds the generated mini-program runtime env for one online dev session.
 *
 * The committed `config/mini-program/runtime-env.cloud.production.json` is an
 * immutable source profile. This overlay is written under `.sdkwork/tmp/` and
 * handed to the surface build, so a session never edits a committed profile.
 * The committed public application token stays the bootstrap credential; no
 * fixture token is synthesized here.
 */
export function buildMiniProgramRuntimeEnv(baseProfile, { edge, profileId = ONLINE_DEV_PROFILE_ID } = {}) {
  if (baseProfile === null || typeof baseProfile !== 'object' || Array.isArray(baseProfile)) {
    throw new Error('the mini-program cloud.production runtime profile must be a JSON object.');
  }
  if (profileId !== ONLINE_DEV_PROFILE_ID) {
    throw new Error('the mini-program online dev surface selects only cloud.production.');
  }
  const selectedEdge = resolveProductionProxyTarget(edge);
  if (
    baseProfile.SDKWORK_DEPLOYMENT_PROFILE !== 'cloud'
    || baseProfile.SDKWORK_ENVIRONMENT !== 'production'
    || baseProfile.SDKWORK_PROFILE_ID !== profileId
    || baseProfile.SDKWORK_RUNTIME_TARGET !== 'mini-program'
  ) {
    throw new Error(
      'the mini-program source profile must declare cloud.production and runtime target mini-program.',
    );
  }
  const accessToken = String(baseProfile.SDKWORK_ACCESS_TOKEN ?? '').trim();
  if (!accessToken) {
    throw new Error('the mini-program source profile is missing SDKWORK_ACCESS_TOKEN.');
  }
  return {
    ...baseProfile,
    SDKWORK_API_BASE_URL: selectedEdge,
    SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL: selectedEdge,
    SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
    SDKWORK_ENVIRONMENT: 'production',
    SDKWORK_PROFILE_ID: profileId,
    SDKWORK_RUNTIME_TARGET: 'mini-program',
  };
}

/**
 * Compile-time Flutter defines. The canonical API selector carries the
 * `/app/v3/api` prefix required by `APP_ONLINE_DEV_SPEC.md`; the Flutter runtime
 * config normalizes it to the origin the generated SDK clients expect.
 */
export function buildFlutterDartDefines({ edge, profileId = ONLINE_DEV_PROFILE_ID } = {}) {
  const selectedEdge = resolveProductionProxyTarget(edge);
  if (profileId !== ONLINE_DEV_PROFILE_ID) {
    throw new Error('the Flutter online dev surface selects only cloud.production.');
  }
  return {
    SDKWORK_API_BASE_URL: `${selectedEdge}/app/v3/api`,
    SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
    SDKWORK_ENVIRONMENT: 'production',
    SDKWORK_PROFILE_ID: profileId,
  };
}

export function flutterRuntimeEnvPath(surface = findOnlineDevSurface('flutter')) {
  if (!surface) {
    throw new Error('the Flutter online dev surface is not registered.');
  }
  return path.join(ONLINE_DEV_STATE_DIR, surface.id, `sdkwork.${ONLINE_DEV_PROFILE_ID}.json`);
}

/**
 * Builds the generated Flutter profile for one online dev session.
 *
 * The command still carries the normative compile-time defines, while the
 * generated typed `EnvConfig` is projected from this overlay so runtime code
 * keeps reading one generated module (`APP_RUNTIME_ENV_SPEC.md` section 3.1).
 * The committed `env/sdkwork.cloud.production.json` is never edited.
 */
export function buildFlutterRuntimeEnv(baseProfile, { edge, profileId = ONLINE_DEV_PROFILE_ID } = {}) {
  if (baseProfile === null || typeof baseProfile !== 'object' || Array.isArray(baseProfile)) {
    throw new Error('the Flutter cloud.production runtime profile must be a JSON object.');
  }
  if (profileId !== ONLINE_DEV_PROFILE_ID) {
    throw new Error('the Flutter online dev surface selects only cloud.production.');
  }
  const selectedEdge = resolveProductionProxyTarget(edge);
  if (
    baseProfile.SDKWORK_DEPLOYMENT_PROFILE !== 'cloud'
    || baseProfile.SDKWORK_ENVIRONMENT !== 'production'
    || baseProfile.SDKWORK_PROFILE_ID !== profileId
  ) {
    throw new Error('the Flutter source profile must declare cloud.production.');
  }
  const accessToken = String(baseProfile.SDKWORK_ACCESS_TOKEN ?? '').trim();
  if (!accessToken) {
    throw new Error('the Flutter source profile is missing SDKWORK_ACCESS_TOKEN.');
  }
  return {
    ...baseProfile,
    SDKWORK_API_BASE_URL: `${selectedEdge}/app/v3/api`,
    SDKWORK_ENTERPRISE_ADMIN_APPLICATION_PUBLIC_HTTP_URL: `${selectedEdge}/app/v3/api`,
    SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
    SDKWORK_ENVIRONMENT: 'production',
    SDKWORK_PROFILE_ID: profileId,
  };
}

export function flutterDartDefineArgs(defines) {
  return Object.entries(defines).map(([key, value]) => `--dart-define=${key}=${value}`);
}

export function parseFlutterDevices(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(String(stdout ?? ''));
  } catch {
    throw new Error('flutter devices --machine did not return JSON.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('flutter devices --machine must return a JSON array.');
  }
  return parsed
    .filter((device) => device !== null && typeof device === 'object' && typeof device.id === 'string')
    .map((device) => ({
      id: device.id,
      name: typeof device.name === 'string' ? device.name : device.id,
      targetPlatform: typeof device.targetPlatform === 'string' ? device.targetPlatform : '',
      isSupported: device.isSupported !== false,
    }));
}

export function selectFlutterDevice(devices, requested) {
  const available = Array.isArray(devices) ? devices.filter((device) => device.isSupported !== false) : [];
  const wanted = String(requested ?? '').trim();
  if (wanted) {
    const match = available.find((device) => device.id === wanted || device.name === wanted);
    if (!match) {
      throw new Error(
        `--device ${wanted} is not available to flutter run; available devices: `
        + `${available.map((device) => `${device.id} (${device.name})`).join(', ') || '<none>'}.`,
      );
    }
    return match;
  }
  if (available.length === 0) {
    throw new Error(
      'flutter run has no available device; connect a device or start an emulator, '
      + 'then pass --device <id> (run "flutter devices" to list them).',
    );
  }
  if (available.length > 1) {
    throw new Error(
      'flutter run needs an explicit --device when more than one device is available: '
      + `${available.map((device) => `${device.id} (${device.name})`).join(', ')}.`,
    );
  }
  return available[0];
}

/**
 * Builds the plan artifact of `APP_ONLINE_DEV_SPEC.md` section 2. It never
 * resolves credentials, probes the network, or starts a child process.
 */
export function buildOnlineDevPlan({
  architecture = 'pc',
  edge,
  allowList = [],
  browserApiOrigin = '',
  device = '',
  ports = {},
  requestedPort = 0,
} = {}) {
  const selectedEdge = resolveProductionProxyTarget(edge);
  const declaredEdges = onlineDevAllowList(allowList, selectedEdge);
  const surfaceIds = resolveOnlineDevSurfaceIds(architecture);
  const browserSurfaces = surfaceIds
    .map((id) => findOnlineDevSurface(id))
    .filter((surface) => surface?.browser === true);
  const requestedBrowserOrigin = String(browserApiOrigin ?? '').trim();
  if (requestedBrowserOrigin && browserSurfaces.length === 0) {
    throw new Error(
      '--browser-api-origin applies only to browser surfaces (pc, h5).',
    );
  }
  const selectedBrowserOrigin = requestedBrowserOrigin
    ? assertOnlineDevOriginAllowed(requestedBrowserOrigin, declaredEdges, '--browser-api-origin')
    : '';
  const explicitPort = requestedPort === undefined
    || requestedPort === null
    || requestedPort === ''
    || requestedPort === 0
    ? 0
    : parseOnlineDevPort(requestedPort, '--port');
  if (explicitPort > 0 && surfaceIds.length > 1) {
    throw new Error(
      '--port applies to one browser surface; selecting it with more than one surface fails closed.',
    );
  }
  if (explicitPort > 0 && browserSurfaces.length === 0) {
    throw new Error('--port applies only to browser surfaces (pc, h5).');
  }

  const surfaces = surfaceIds.map((id) => {
    const surface = findOnlineDevSurface(id);
    if (surface === null) {
      throw new Error(`the online dev surface ${id} is not registered.`);
    }
    if (surface.browser) {
      const port = explicitPort
        || parseOnlineDevPort(ports[id] ?? surface.defaultPort, `${surface.portEnv} or the app dev port`);
      const injection = selectedBrowserOrigin
        ? {
          SDKWORK_DEV_API_PROXY_TARGET: selectedEdge,
          SDKWORK_BROWSER_API_ORIGIN: selectedBrowserOrigin,
          VITE_SDKWORK_API_BASE_URL: selectedBrowserOrigin,
          VITE_SDKWORK_BACKEND_API_BASE_URL: selectedBrowserOrigin,
        }
        : {
          SDKWORK_DEV_API_PROXY_TARGET: selectedEdge,
          SDKWORK_DEV_API_BASE_URL_OVERRIDE: '/',
          SDKWORK_DEV_BACKEND_API_BASE_URL_OVERRIDE: '/',
        };
      return {
        id,
        applicationRoot: surface.applicationRoot,
        runner: surface.runner,
        port,
        originMode: selectedBrowserOrigin ? 'cross-origin' : 'same-origin',
        url: `http://127.0.0.1:${port}`,
        injection,
      };
    }
    if (surface.kind === 'mini-program') {
      const generated = miniProgramRuntimeEnvPath(surface);
      return {
        id,
        applicationRoot: surface.applicationRoot,
        runner: surface.runner,
        toolchain: surface.toolchain,
        generatedRuntimeEnvPath: path.relative(ROOT, generated).replaceAll('\\', '/'),
        injection: {
          SDKWORK_API_BASE_URL: selectedEdge,
          SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
          SDKWORK_ENVIRONMENT: 'production',
          SDKWORK_PROFILE_ID: ONLINE_DEV_PROFILE_ID,
          SDKWORK_RUNTIME_TARGET: 'mini-program',
        },
      };
    }
    const defines = buildFlutterDartDefines({ edge: selectedEdge });
    return {
      id,
      applicationRoot: surface.applicationRoot,
      runner: surface.runner,
      toolchain: surface.toolchain,
      device: String(device ?? '').trim() || null,
      generatedRuntimeEnvPath: path.relative(ROOT, flutterRuntimeEnvPath(surface)).replaceAll('\\', '/'),
      injection: defines,
      command: ['flutter', 'run', '-d', String(device ?? '').trim() || '<device>', ...flutterDartDefineArgs(defines)],
    };
  });

  return {
    profileId: ONLINE_DEV_PROFILE_ID,
    edge: selectedEdge,
    allowedEdges: declaredEdges,
    browserApiOrigin: selectedBrowserOrigin,
    surfaces,
  };
}

export function formatOnlineDevPlan(plan) {
  const lines = [
    'online dev plan (dry run; no process, mutation, or network access)',
    `  profile: ${plan.profileId}`,
    `  edge: ${plan.edge}`,
    `  allowed edges: ${plan.allowedEdges.join(', ')}`,
    `  browser origin: ${plan.browserApiOrigin || 'same-origin / (server-side fan-out)'}`,
    `  surfaces (${plan.surfaces.length}):`,
  ];
  for (const surface of plan.surfaces) {
    const target = surface.url ? `${surface.url} ` : '';
    lines.push(`    - ${surface.id}: ${surface.runner} ${target}(${surface.applicationRoot})`);
    if (surface.device === null) {
      lines.push('      device: <required at runtime; pass --device <id>>');
    } else if (surface.device) {
      lines.push(`      device: ${surface.device}`);
    }
    if (surface.generatedRuntimeEnvPath) {
      lines.push(`      generated runtime env: ${surface.generatedRuntimeEnvPath}`);
    }
    if (surface.command) {
      lines.push(`      command: ${surface.command.join(' ')}`);
    }
    for (const [key, value] of Object.entries(surface.injection)) {
      lines.push(`      ${key}=${value}`);
    }
  }
  return lines.join('\n');
}

/**
 * Locates the WeChat DevTools CLI. The online dev session is fail-closed when
 * the declared devtools runner is unavailable, so the launcher never pretends
 * an interactive project is openable.
 */
export function findWechatDevtoolsCli({
  env = process.env,
  exists = (candidate) => fs.existsSync(candidate),
  platform = process.platform,
} = {}) {
  const explicit = String(env[WECHAT_DEVTOOLS_CLI_ENV] ?? '').trim();
  if (explicit) {
    if (!exists(explicit)) {
      throw new Error(
        `${WECHAT_DEVTOOLS_CLI_ENV} points at a missing path: ${explicit}.`,
      );
    }
    return explicit;
  }
  const candidates = platform === 'win32'
    ? [
      path.join(env.ProgramFiles ?? 'C:\\Program Files', 'Tencent', '微信web开发者工具', 'cli.bat'),
      path.join(env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Tencent', '微信web开发者工具', 'cli.bat'),
      path.join(env.LOCALAPPDATA ?? '', 'Programs', '微信web开发者工具', 'cli.bat'),
      path.join(env.LOCALAPPDATA ?? '', '微信web开发者工具', 'cli.bat'),
    ]
    : platform === 'darwin'
      ? ['/Applications/wechatwebdevtools.app/Contents/MacOS/cli']
      : ['/usr/local/bin/wechat-devtools-cli', '/usr/bin/wechat-devtools-cli'];
  const found = candidates.find((candidate) => candidate && exists(candidate));
  if (!found) {
    throw new Error(
      'WeChat DevTools CLI is required for pnpm prod --architecture mini-program; install WeChat '
      + `DevTools and set ${WECHAT_DEVTOOLS_CLI_ENV} to its cli executable, then reopen the project `
      + 'from the printed instructions.',
    );
  }
  return found;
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
  const requestedDomain = String(flags['oem-domain'] ?? process.env[OEM_DOMAIN_ENV] ?? '').trim();
  if (requestedProfile && !requestedDomain) {
    throw new Error(`--profile ${OEM_DEV_PROFILE_ID} requires --oem-domain <domain>.`);
  }
  let oem = '';
  if (requestedDomain) {
    const selected = resolveSelectedOem({
      rootDir: ROOT,
      domain: requestedDomain,
      env: {},
    });
    if (!selected) {
      throw new Error(`OEM domain ${requestedDomain} does not resolve to a declared binding.`);
    }
    oem = selected.key;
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
        '--release',
        '--tree-shake-icons',
        '--split-debug-info=build/symbols',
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
    ['check-app-performance-standard.mjs', ['--root', '.']],
    ['check-tailwind-integration.mjs', ['--root', '.']],
    ['check-topology-deployment-profiles.mjs', ['--root', '.']],
    ['check-online-dev-standard.mjs', ['--root', '.']],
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
  const oemBrandingStatus = run(process.execPath, [
    path.join(ROOT, 'scripts', 'check-oem-branding.mjs'),
  ], ROOT);
  if (oemBrandingStatus !== 0) return oemBrandingStatus;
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
  const { ensureRepoBootstrapAccessToken } = await import('@sdkwork/iam-application-bootstrap');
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
export function assertProductionApiOrigin(requested, declared, allowList = []) {
  const requestedOrigin = resolveProductionProxyTarget(requested);
  const declaredOrigin = resolveProductionProxyTarget(declared);
  const allowed = Array.isArray(allowList) && allowList.length > 0
    ? [...new Set(allowList.map((entry) => resolveProductionProxyTarget(entry)))]
    : [declaredOrigin];
  if (!allowed.includes(declaredOrigin)) {
    throw new Error(
      'the cloud.production edge allow-list must include the declared fan-out target '
      + `${declaredOrigin}.`,
    );
  }
  if (!allowed.includes(requestedOrigin)) {
    throw new Error(
      `--api-origin ${requestedOrigin} does not match the cloud.production fan-out target `
      + `${declaredOrigin} (allowed edges: ${allowed.join(', ')}); an undeclared edge fails before `
      + 'any surface starts, and the production dev surface never repoints the topology profile.',
    );
  }
  return requestedOrigin;
}

function parseDotenvContents(contents) {
  const values = {};
  for (const rawLine of String(contents ?? '').split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/u, '$2');
    values[key] = value;
  }
  return values;
}

function findApplicationByRoot(applicationRoot) {
  return listApplications().find((app) => app.directory === path.resolve(ROOT, applicationRoot)) ?? null;
}

function requireApplicationForSurface(surface) {
  const app = findApplicationByRoot(surface.applicationRoot);
  if (app === null) {
    throw new Error(`the ${surface.id} application root is missing: ${surface.applicationRoot}.`);
  }
  return app;
}

function readCommittedProfile(file, label) {
  if (!fs.existsSync(file)) {
    throw new Error(`${label} is missing: ${path.relative(ROOT, file)}.`);
  }
  return readJson(file);
}

/**
 * Resolves the H5 browser bootstrap credential from the materialized
 * `cloud.production` client env. The committed value is the canonical public
 * application token for the H5 deploy anchor, never a fixture. A surface-scoped
 * process variable overrides it for provisioning scenarios.
 */
function resolveH5ProductionCredential(app, processEnv = process.env) {
  const envPath = path.join(app.directory, `.env.${ONLINE_DEV_PROFILE_ID}`);
  if (!fs.existsSync(envPath)) {
    throw new Error(
      `the H5 cloud.production client env is missing: ${path.relative(ROOT, envPath)}; `
      + 'run pnpm workflow:materialize-client-env.',
    );
  }
  const values = parseDotenvContents(fs.readFileSync(envPath, 'utf8'));
  const applicationId = String(
    values.VITE_SDKWORK_DEPLOY_APPLICATION_ID ?? values.SDKWORK_DEPLOY_APPLICATION_ID ?? '',
  ).trim();
  if (!applicationId || isApplicationAccessTokenPendingAppId(applicationId)) {
    throw new Error(
      'the H5 cloud.production client env must declare a provisioned '
      + 'VITE_SDKWORK_DEPLOY_APPLICATION_ID.',
    );
  }
  const surfaceOverride = String(
    processEnv.SDKWORK_ACCESS_TOKEN_SDKWORK_ENTERPRISE_ADMIN_H5
    ?? processEnv.SDKWORK_ACCESS_TOKEN_H5
    ?? '',
  ).trim();
  const candidates = (surfaceOverride
    ? [surfaceOverride]
    : [String(values.SDKWORK_ACCESS_TOKEN ?? '').trim()]).filter(Boolean);
  if (candidates.length === 0) {
    throw new Error(
      'the H5 cloud.production client env is missing SDKWORK_ACCESS_TOKEN; provision it from a '
      + 'private secret source or re-run pnpm workflow:materialize-client-env.',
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
  let lastError;
  for (const candidate of candidates) {
    if (!isPublicApplicationAccessToken(candidate)) {
      lastError = new Error('the H5 credential is not a canonical public application token.');
      continue;
    }
    try {
      assertApplicationAccessToken(candidate, expected);
      return { accessToken: candidate, applicationId };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error('the H5 cloud.production credential could not be resolved.');
}

async function resolveBrowserSurfaceCredential(surface, edge) {
  const app = requireApplicationForSurface(surface);
  if (surface.id === 'pc') {
    return resolveProductionCredential({ backendBaseUrl: edge });
  }
  if (surface.id === 'h5') {
    return resolveH5ProductionCredential(app);
  }
  throw new Error(`unsupported browser surface: ${surface.id}`);
}

function resolveOnlineDevPorts(profile, surfaceIds) {
  const ports = {};
  for (const id of surfaceIds) {
    const surface = findOnlineDevSurface(id);
    if (surface === null || !surface.browser) continue;
    const raw = profile[surface.portEnv];
    const port = parseOnlineDevPort(
      raw ?? requireApplicationForSurface(surface).devPort,
      `${ONLINE_DEV_PROFILE_ID} ${surface.portEnv}`,
    );
    const bind = String(profile[surface.ingressBindEnv] ?? '').trim();
    if (bind !== `127.0.0.1:${port}`) {
      throw new Error(
        `${ONLINE_DEV_PROFILE_ID} ${surface.ingressBindEnv} must be 127.0.0.1:${port} `
        + `to match the ${surface.id} loopback renderer port.`,
      );
    }
    ports[id] = port;
  }
  return ports;
}

function browserDevEnvironment(surface, port, edge, browserApiOrigin, runtimeEnv, credential, oemProfile = null) {
  return {
    ...process.env,
    ...runtimeEnv,
    SDKWORK_ACCESS_TOKEN: credential.accessToken,
    SDKWORK_DEPLOY_APPLICATION_ID: credential.applicationId,
    SDKWORK_DEV_API_PROXY_TARGET: edge,
    SDKWORK_DEV_PORT: String(port),
    VITE_SDKWORK_DEPLOYMENT_PROFILE: runtimeEnv.SDKWORK_DEPLOYMENT_PROFILE,
    VITE_SDKWORK_ENVIRONMENT: runtimeEnv.SDKWORK_ENVIRONMENT,
    VITE_SDKWORK_PROFILE_ID: runtimeEnv.SDKWORK_PROFILE_ID,
    VITE_SDKWORK_RUNTIME_TARGET: 'browser',
    ...(browserApiOrigin
      ? {
        SDKWORK_BROWSER_API_ORIGIN: browserApiOrigin,
        VITE_SDKWORK_API_BASE_URL: browserApiOrigin,
        VITE_SDKWORK_BACKEND_API_BASE_URL: browserApiOrigin,
      }
      : {
        SDKWORK_DEV_API_BASE_URL_OVERRIDE: '/',
        SDKWORK_DEV_BACKEND_API_BASE_URL_OVERRIDE: '/',
      }),
    ...(oemProfile
      ? {
        ...oemProfile.browserEnv,
        SDKWORK_OEM: oemProfile.key,
        SDKWORK_OEM_DOMAIN: oemProfile.domain,
        SDKWORK_OEM_BINDING_SHA256: oemProfile.digest,
        SDKWORK_DEPLOY_APPLICATION_ID: oemProfile.applicationId,
        SDKWORK_ACCESS_TOKEN: oemProfile.accessToken,
        VITE_SDKWORK_API_BASE_URL: oemProfile.edge,
        VITE_SDKWORK_BACKEND_API_BASE_URL: oemProfile.edge,
        SDKWORK_DEPLOYMENT_PROFILE: runtimeEnv.SDKWORK_DEPLOYMENT_PROFILE,
        SDKWORK_ENVIRONMENT: runtimeEnv.SDKWORK_ENVIRONMENT,
        SDKWORK_PROFILE_ID: runtimeEnv.SDKWORK_PROFILE_ID,
      }
      : {}),
  };
}

function startViteSurface(surface, port, edge, browserApiOrigin, runtimeEnv, credential, oemProfile = null) {
  const app = requireApplicationForSurface(surface);
  const viteArgs = [
    '--host', '127.0.0.1', '--port', String(port), '--strictPort',
    '--mode', runtimeEnv.SDKWORK_PROFILE_ID,
  ];
  const viteBin = [
    path.join(app.directory, 'node_modules', 'vite', 'bin', 'vite.js'),
    path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
  ].find((candidate) => fs.existsSync(candidate));
  const invocation = viteBin
    ? { command: process.execPath, args: [viteBin, ...viteArgs], shell: false }
    : pnpmInvocation(['exec', 'vite', ...viteArgs]);
  const child = spawn(invocation.command, invocation.args, {
    cwd: app.directory,
    stdio: 'inherit',
    env: browserDevEnvironment(surface, port, edge, browserApiOrigin, runtimeEnv, credential, oemProfile),
    detached: process.platform !== 'win32',
    shell: invocation.shell,
    windowsHide: true,
  });
  child.on('error', (error) => console.error(`[${app.name}] failed to start: ${error.message}`));
  return {
    child,
    record: { pid: child.pid, name: app.name, surface: surface.id, port, runner: surface.runner },
  };
}

function miniProgramInstructions(surface, overlayPath, edge) {
  return [
    `WeChat DevTools project: ${surface.applicationRoot}`,
    `generated runtime env: ${path.relative(ROOT, overlayPath).replaceAll('\\', '/')} (targets ${edge})`,
    '  1. Open WeChat DevTools and import/select that project directory.',
    `  2. Details -> Local settings -> enable "${WECHAT_SKIP_DOMAIN_VERIFICATION}".`,
    '     This is a workstation setting only: it is not a contract, and the deployed gateway',
    '     CORS/domain allow-list is never widened by the online dev session.',
    '  3. Compile in DevTools; the mini program calls the selected edge directly.',
    '  4. Generated src/runtime/* files are local build output and must not be committed.',
  ].join('\n');
}

function ensureContainedStatePath(file) {
  const resolved = path.resolve(file);
  const relative = path.relative(ROOT, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`refusing to write online dev state outside the repository: ${file}`);
  }
  return resolved;
}

function runMiniProgramOnlineDev(surface, edge, runtimeEnv) {
  findWechatDevtoolsCli();
  const app = requireApplicationForSurface(surface);
  const sourcePath = path.join(app.directory, 'config', 'mini-program', `runtime-env.${ONLINE_DEV_PROFILE_ID}.json`);
  const baseProfile = readCommittedProfile(sourcePath, 'the mini-program cloud.production runtime profile');
  const overlay = buildMiniProgramRuntimeEnv(baseProfile, { edge });
  const overlayPath = ensureContainedStatePath(miniProgramRuntimeEnvPath(surface));
  fs.mkdirSync(path.dirname(overlayPath), { recursive: true });
  fs.writeFileSync(overlayPath, `${JSON.stringify(overlay, null, 2)}\n`, 'utf8');
  console.log(`mini-program runtime env generated: ${path.relative(ROOT, overlayPath).replaceAll('\\', '/')}`);

  const typecheckStatus = runPnpm(['run', 'typecheck'], app.directory, runtimeEnv);
  if (typecheckStatus !== 0) return typecheckStatus;
  const status = run(process.execPath, [
    'scripts/build-runtime.mjs',
    '--deployment-profile', 'cloud',
    '--environment', 'production',
    '--runtime-config', overlayPath,
  ], app.directory, runtimeEnv);
  if (status === 0) {
    console.log(miniProgramInstructions(surface, overlayPath, edge));
  }
  return status;
}

function runFlutterCapture(args, cwd, env) {
  return spawnSync('flutter', args, {
    cwd,
    env,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    windowsHide: true,
  });
}

function assertFlutterToolchain(app, runtimeEnv) {
  const result = runFlutterCapture(['--version'], app.directory, runtimeEnv);
  if (result.error || (result.status ?? 1) !== 0) {
    throw new Error(
      'flutter is not available on PATH; install the Flutter SDK and re-run '
      + 'pnpm prod --architecture flutter, or use --dry-run to inspect the plan. '
      + `${result.error?.message ?? String(result.stderr ?? '').trim()}`,
    );
  }
}

function readFlutterDevices(app, runtimeEnv) {
  const result = runFlutterCapture(['devices', '--machine'], app.directory, runtimeEnv);
  if (result.error || (result.status ?? 1) !== 0) {
    throw new Error(
      `flutter devices --machine failed: ${result.error?.message ?? String(result.stderr ?? '').trim()}`,
    );
  }
  return parseFlutterDevices(result.stdout);
}

function assertFlutterRunner(app, platform) {
  const runner = path.join(app.directory, platform);
  if (!fs.existsSync(runner)) {
    throw new Error(
      `${app.name} has no ${platform}/ runner; native ${platform} packaging is not delivered by this `
      + 'source-only scaffold. Add the platform runner before pnpm prod --architecture flutter.',
    );
  }
}

async function runFlutterOnlineDev(surface, edge, device, runtimeEnv) {
  const app = requireApplicationForSurface(surface);
  const sourcePath = path.join(app.directory, 'env', `sdkwork.${ONLINE_DEV_PROFILE_ID}.json`);
  const profile = readCommittedProfile(sourcePath, 'the Flutter cloud.production runtime profile');
  if (
    profile.SDKWORK_DEPLOYMENT_PROFILE !== 'cloud'
    || profile.SDKWORK_ENVIRONMENT !== 'production'
    || profile.SDKWORK_PROFILE_ID !== ONLINE_DEV_PROFILE_ID
  ) {
    throw new Error('the Flutter source profile must declare cloud.production.');
  }

  const overlay = buildFlutterRuntimeEnv(profile, { edge });
  const overlayPath = ensureContainedStatePath(flutterRuntimeEnvPath(surface));
  fs.mkdirSync(path.dirname(overlayPath), { recursive: true });
  fs.writeFileSync(overlayPath, `${JSON.stringify(overlay, null, 2)}\n`, 'utf8');
  const envStatus = run(process.execPath, [
    'scripts/build-runtime.mjs',
    '--env-profile', overlayPath,
  ], app.directory, {
    ...runtimeEnv,
    SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
    SDKWORK_ENVIRONMENT: 'production',
    SDKWORK_PROFILE_ID: ONLINE_DEV_PROFILE_ID,
  });
  if (envStatus !== 0) {
    throw new Error('Flutter env generation failed; the cloud.production profile could not be projected.');
  }

  const defines = buildFlutterDartDefines({ edge });
  const child = spawn('flutter', [
    'run',
    '-d', device,
    ...flutterDartDefineArgs(defines),
  ], {
    cwd: app.directory,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...runtimeEnv,
      SDKWORK_DEPLOYMENT_PROFILE: 'cloud',
      SDKWORK_ENVIRONMENT: 'production',
      SDKWORK_PROFILE_ID: ONLINE_DEV_PROFILE_ID,
    },
    detached: process.platform !== 'win32',
    shell: process.platform === 'win32',
    windowsHide: true,
  });
  child.on('error', (error) => console.error(`[${app.name}] flutter run failed: ${error.message}`));
  return {
    child,
    record: {
      pid: child.pid,
      name: app.name,
      surface: surface.id,
      device,
      runner: surface.runner,
    },
  };
}

const OEM_PC_SURFACE_ID = 'sdkwork-enterprise-admin-pc';

/**
 * Resolve and verify the selected OEM's committed PC browser profile for an
 * online dev session. The binding is selected through the canonical OEM
 * resolver, and the domain-named surface config is verified against its
 * manifest and binding digest before any of its identity, origin, or public
 * application token may reach the local renderer.
 */
export function resolveOemOnlineDevProfile({
  flags = {},
  env = process.env,
  rootDir = ROOT,
  surfaceId = OEM_PC_SURFACE_ID,
} = {}) {
  const requestedDomain = String(flags['oem-domain'] ?? env[OEM_DOMAIN_ENV] ?? '').trim();
  if (!requestedDomain) {
    return null;
  }
  const selected = resolveSelectedOem({
    rootDir,
    domain: requestedDomain,
    env: {},
  });
  if (!selected) {
    throw new Error('OEM online dev selection requires a declared OEM binding.');
  }
  if (selected.binding.release?.enabled === false) {
    throw new Error(
      `OEM binding ${selected.key} is staged (release.enabled=false); `
      + 'complete registration before starting an online dev session.',
    );
  }
  const domain = String(selected.binding.brand?.primaryDomain ?? '').trim();
  const environment = 'production';
  const deploymentProfile = 'cloud';
  const profileId = ONLINE_DEV_PROFILE_ID;
  const bindingEnvironment = selected.binding.environments?.[environment];
  if (!bindingEnvironment) {
    throw new Error(`OEM binding ${selected.key} declares no ${environment} environment.`);
  }
  const edge = resolveProductionProxyTarget(bindingEnvironment.apiBaseUrl);
  const applicationId = String(selected.binding.surfaces?.[surfaceId]?.deployApplicationId ?? '').trim();
  if (!applicationId || isApplicationAccessTokenPendingAppId(applicationId)) {
    throw new Error(`OEM binding ${selected.key} has no provisioned deploy application anchor for ${surfaceId}.`);
  }
  const verified = assertOemSurfaceConfigFile({
    rootDir,
    domain,
    surfaceId,
    profileId,
    format: 'vite',
  });
  const values = parseDotenvContents(fs.readFileSync(verified.filePath, 'utf8'));
  const expected = {
    VITE_SDKWORK_OEM: selected.key,
    VITE_SDKWORK_PRIMARY_DOMAIN: domain,
    VITE_SDKWORK_API_BASE_URL: edge,
    VITE_SDKWORK_DEPLOY_APPLICATION_ID: applicationId,
    VITE_SDKWORK_PROFILE_ID: profileId,
    VITE_SDKWORK_DEPLOYMENT_PROFILE: deploymentProfile,
    VITE_SDKWORK_ENVIRONMENT: environment,
  };
  if (surfaceId === OEM_PC_SURFACE_ID) {
    expected.VITE_SDKWORK_BACKEND_API_BASE_URL = edge;
  }
  for (const [key, value] of Object.entries(expected)) {
    if (values[key] !== value) {
      throw new Error(
        `OEM profile ${domain}/${surfaceId}/${profileId} declares ${key}=${values[key] ?? '<missing>'}, `
        + `expected ${value}.`,
      );
    }
  }
  const accessToken = String(values.SDKWORK_ACCESS_TOKEN ?? '').trim();
  if (!accessToken) {
    throw new Error(`OEM profile ${domain}/${surfaceId}/${profileId} is missing SDKWORK_ACCESS_TOKEN.`);
  }
  const organizationId = String(bindingEnvironment.organizationId ?? '0').trim();
  const ownershipScope = String(selected.binding.tokens?.ownershipScope ?? 'TENANT').trim();
  assertApplicationAccessToken(accessToken, {
    appId: applicationId,
    tenantId: String(bindingEnvironment.tenantId ?? '').trim(),
    organizationId,
    environment,
    deploymentProfile,
    runtimeTarget: 'browser',
    loginScope: organizationId === '0' ? 'TENANT' : 'ORGANIZATION',
    ownershipScope,
  });
  return {
    key: selected.key,
    domain,
    profileId,
    environment,
    deploymentProfile,
    edge,
    applicationId,
    accessToken,
    digest: selected.digest,
    surfaceId,
    configPath: verified.filePath,
    browserEnv: Object.fromEntries(
      Object.entries(values).filter(([key]) => key.startsWith('VITE_SDKWORK_')),
    ),
  };
}

async function onlineDev(flags, runtimeEnv) {
  const specPath = path.join(ROOT, 'specs', 'topology.spec.json');
  const topology = createTopologyRuntime(loadTopologySpec(specPath), ROOT, specPath);
  const profile = topology.loadProfile(ONLINE_DEV_PROFILE_ID);
  const requestedOemDomain = String(flags['oem-domain'] ?? process.env[OEM_DOMAIN_ENV] ?? '').trim();
  const surfaceIds = resolveOnlineDevSurfaceIds(
    flags.architecture ?? (requestedOemDomain ? 'pc,h5' : 'pc'),
  );
  const oemProfiles = new Map();
  if (requestedOemDomain) {
    for (const surfaceId of surfaceIds) {
      if (surfaceId !== 'pc' && surfaceId !== 'h5') {
        throw new Error('OEM online dev supports the verified PC/H5 browser surfaces only.');
      }
      oemProfiles.set(surfaceId, resolveOemOnlineDevProfile({ flags, surfaceId: `sdkwork-enterprise-admin-${surfaceId}` }));
    }
  }
  const oemProfile = oemProfiles.get('pc') ?? oemProfiles.get('h5') ?? null;
  const declaredTarget = oemProfile
    ? oemProfile.edge
    : resolveProductionProxyTarget(
      profile.SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET,
    );
  const allowList = oemProfile
    ? [oemProfile.edge]
    : resolveProductionProxyTargets(
      profile.SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGETS,
      declaredTarget,
    );
  const requestedApiOrigin = String(flags['api-origin'] ?? '').trim();
  const edge = requestedApiOrigin
    ? assertProductionApiOrigin(requestedApiOrigin, declaredTarget, allowList)
    : declaredTarget;
  const requestedBrowserApiOrigin = String(flags['browser-api-origin'] ?? '').trim();
  const browserApiOrigin = requestedBrowserApiOrigin
    ? assertProductionApiOrigin(requestedBrowserApiOrigin, declaredTarget, allowList)
    : oemProfile
      ? oemProfile.edge
      : '';
  const ports = resolveOnlineDevPorts(profile, surfaceIds);
  const plan = buildOnlineDevPlan({
    architecture: surfaceIds.join(','),
    edge,
    allowList,
    browserApiOrigin,
    device: String(flags.device ?? '').trim(),
    ports,
    requestedPort: flags.port ?? 0,
  });
  if (flags['dry-run'] === true || String(flags['dry-run'] ?? '').toLowerCase() === 'true') {
    const oemLines = [...oemProfiles.values()].flatMap((selected) => [
      `  OEM: ${selected.key} (${selected.domain})`,
      `  verified surface config: ${path.relative(ROOT, selected.configPath).replaceAll('\\', '/')}`,
      `  surface token anchor: ${selected.surfaceId} -> ${selected.applicationId}`,
    ]);
    console.log([
      formatOnlineDevPlan(plan),
      ...(oemLines.length > 0 ? ['  OEM online dev:', ...oemLines] : []),
    ].join('\n'));
    return 0;
  }

  const browserSurfaces = plan.surfaces.filter((surface) => findOnlineDevSurface(surface.id)?.browser);
  const miniSurface = plan.surfaces.find((surface) => surface.id === 'mini-program');
  const flutterSurface = plan.surfaces.find((surface) => surface.id === 'flutter');
  const selectedDevice = String(flags.device ?? '').trim();

  // Every lookup that can fail closed runs before the first child process.
  await assertProductionApiReachable(edge);
  const credentials = new Map();
  for (const surface of browserSurfaces) {
    const registry = findOnlineDevSurface(surface.id);
    credentials.set(
      surface.id,
      oemProfiles.has(surface.id)
        ? {
          accessToken: oemProfiles.get(surface.id).accessToken,
          applicationId: oemProfiles.get(surface.id).applicationId,
        }
        : await resolveBrowserSurfaceCredential(registry, edge),
    );
  }
  if (miniSurface) {
    findWechatDevtoolsCli();
  }
  let flutterDeviceId = '';
  if (flutterSurface) {
    flutterDeviceId = await runFlutterOnlineDevPreflight(
      flutterSurface,
      edge,
      selectedDevice,
      runtimeEnv,
    );
  }

  const children = [];
  const records = [];
  try {
    for (const surface of browserSurfaces) {
      const registry = findOnlineDevSurface(surface.id);
      const credential = credentials.get(surface.id);
      const started = startViteSurface(
        registry,
        surface.port,
        edge,
        browserApiOrigin,
        runtimeEnv,
        credential,
        oemProfiles.get(surface.id) ?? null,
      );
      children.push(started.child);
      records.push(started.record);
    }
    if (miniSurface) {
      const status = runMiniProgramOnlineDev(findOnlineDevSurface('mini-program'), edge, runtimeEnv);
      if (status !== 0) {
        for (const child of children) terminate(child.pid);
        return status;
      }
    }
    if (flutterSurface) {
      const started = await runFlutterOnlineDev(
        findOnlineDevSurface('flutter'),
        edge,
        flutterDeviceId,
        runtimeEnv,
      );
      children.push(started.child);
      records.push(started.record);
    }
  } catch (error) {
    for (const child of children) terminate(child.pid);
    throw error;
  }

  writeSession({
    startedAt: new Date().toISOString(),
    profileId: ONLINE_DEV_PROFILE_ID,
    edge,
    ...(oemProfile
      ? { oem: oemProfile.key, domain: oemProfile.domain, applicationId: oemProfile.applicationId }
      : {}),
    surfaces: surfaceIds,
    children: records,
  });
  console.log(
    `online dev session: ${surfaceIds.join(', ')} (${ONLINE_DEV_PROFILE_ID}); edge ${edge}`,
  );
  for (const selected of oemProfiles.values()) {
    console.log(
      `OEM binding: ${selected.key} (${selected.domain}); verified ${selected.surfaceId} `
      + `${path.relative(ROOT, selected.configPath).replaceAll('\\', '/')}`,
    );
  }
  if (browserApiOrigin) {
    console.warn(
      `warning: cross-origin browser API mode is on (${browserApiOrigin}). This is an explicit `
      + 'exception to PNPM_SCRIPT_SPEC section 3.1; the deployed gateway must list each local '
      + 'renderer origin in its CORS allow-list.',
    );
  }
  if (browserSurfaces.length > 0) {
    console.log(
      browserApiOrigin
        ? `production API origin: ${browserApiOrigin} (direct cross-origin browser base)`
        : `production API origin: ${edge} (server-side fan-out; the browser document stays same-origin '/')`,
    );
  }

  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    for (const child of children) terminate(child.pid);
    const target = containedCleanTarget('.sdkwork/tmp/dev-session.json');
    if (target !== null) fs.unlinkSync(target);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return 0;
}

async function runFlutterOnlineDevPreflight(surface, edge, device, runtimeEnv) {
  const app = requireApplicationForSurface(surface);
  const sourcePath = path.join(app.directory, 'env', `sdkwork.${ONLINE_DEV_PROFILE_ID}.json`);
  const profile = readCommittedProfile(sourcePath, 'the Flutter cloud.production runtime profile');
  const runtimeTarget = String(profile.SDKWORK_RUNTIME_TARGET ?? '').trim();
  assertFlutterRunner(app, runtimeTarget === 'flutter-ios' ? 'ios' : 'android');
  assertFlutterToolchain(app, runtimeEnv);
  const selected = selectFlutterDevice(readFlutterDevices(app, runtimeEnv), device);
  console.log(`flutter device: ${selected.id} (${selected.name}); edge ${edge}`);
  return selected.id;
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
  if (production) {
    return onlineDev(flags, env);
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
  if (requestedApiOrigin) {
    return fail(
      '--api-origin is only valid for the production dev surface (pnpm prod), '
      + 'which runs deployment profile cloud against environment production.',
    );
  }
  const requestedBrowserApiOrigin = String(flags['browser-api-origin'] ?? '').trim();
  if (requestedBrowserApiOrigin) {
    return fail(
      '--browser-api-origin is only valid for the production dev surface (pnpm prod), '
      + 'which runs deployment profile cloud against environment production.',
    );
  }
  const devPort = app.devPort;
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
    || (env.SDKWORK_DEPLOYMENT_PROFILE === 'standalone'
      ? process.env.SDKWORK_DEV_API_PROXY_TARGET ?? 'http://127.0.0.1:8080'
      : process.env.SDKWORK_LOCAL_PLATFORM_API_GATEWAY_HTTP_URL ?? 'http://127.0.0.1:3900');
  const devEnv = {
    ...process.env,
    ...env,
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
  if (Object.hasOwn(flags, 'oem')) {
    throw new Error('--oem <key> is not supported; pass --oem-domain <domain> instead.');
  }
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
      console.log('Usage: node scripts/sdkwork-command.mjs <dev|stop|build|typecheck|test|check|verify|clean> [--architecture <pc|h5|mini-program|flutter|all>] [--runtime-target <target>] [--deployment-profile <standalone|cloud>] [--environment <name>]');
      console.log('  prod (dev --deployment-profile cloud --environment production):');
      console.log('    --architecture <pc|h5|mini-program|flutter|all>   default pc; all = every locally runnable surface');
      console.log('    --api-origin <https origin>                         confirm an edge declared by cloud.production');
      console.log('    --browser-api-origin <https origin>                 browser-only cross-origin exception');
      console.log('    --port <port>                                       one browser surface only');
      console.log('    --device <id>                                       flutter run device');
      console.log('    --dry-run                                           print the resolved plan and start nothing');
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
