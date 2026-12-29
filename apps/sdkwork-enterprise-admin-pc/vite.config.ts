import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSdkworkCredentialEntryBootstrapVitePlugin,
  createSdkworkPublicApplicationAccessTokenVitePlugin,
} from '@sdkwork/iam-credential-entry/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { resolveBrowserDistOutDir } from '../../../sdkwork-specs/tools/browser-dist-layout.mjs';
import { resolveViteRuntimeProfile } from '../../../sdkwork-specs/tools/vite-runtime-profile.mjs';
import { createOemBrandingVitePlugin } from '../../tools/oem-branding.mjs';
import {
  createHtmlBootPlugin,
  createPerformanceDeliveryGatePlugin,
  createStaticChunkCycleGuardPlugin,
} from '../../tools/vite-performance.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const APP_DIR = fileURLToPath(new URL('.', import.meta.url));

/**
 * Workspace-linked packages Vite pre-bundles for the dev server. Served raw,
 * their extensionless TypeScript imports resolve to sibling `.js` URLs that do
 * not exist, so the optimizer must prebundle them from source.
 */
const OPTIMIZE_DEPS_INCLUDE = [
  'react-router-dom',
  '@sdkwork/agents-backend-sdk',
  '@sdkwork/appbase-pc-react',
  '@sdkwork/appstore-backend-sdk',
  '@sdkwork/auth-pc-react',
  '@sdkwork/auth-runtime-pc-react',
  '@sdkwork/cloudrouter-backend-sdk',
  '@sdkwork/core-pc-react',
  '@sdkwork/deployments-app-sdk',
  '@sdkwork/drive-app-sdk',
  '@sdkwork/i18n-pc-react',
  '@sdkwork/iam-app-sdk',
  '@sdkwork/iam-backend-sdk',
  '@sdkwork/knowledgebase-backend-sdk',
  '@sdkwork/log-backend-sdk',
  '@sdkwork/mcp-backend-sdk',
  '@sdkwork/membership-app-sdk',
  '@sdkwork/membership-backend-sdk',
  '@sdkwork/membership-pc-subscription',
  '@sdkwork/memory-backend-sdk',
  '@sdkwork/messaging-app-sdk',
  '@sdkwork/models-backend-sdk',
  '@sdkwork/order-app-sdk',
  '@sdkwork/order-backend-sdk',
  '@sdkwork/order-service',
  '@sdkwork/payment-backend-sdk',
  '@sdkwork/plugins-backend-sdk',
  '@sdkwork/promotion-backend-sdk',
  '@sdkwork/prompts-backend-sdk',
  '@sdkwork/sdk-common',
  '@sdkwork/settings-app-sdk',
  '@sdkwork/settings-backend-sdk',
  '@sdkwork/skills-backend-sdk',
  '@sdkwork/ui-pc-react',
  '@sdkwork/utils',
] as const;

const WORKSPACE_SDK_SOURCE_DIRS = ['src', 'generated', 'composed', 'dist'] as const;
const WORKSPACE_SDK_SOURCE_FILE_PATTERN = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|json)$/u;
const OPTIMIZE_DEPS_FINGERPRINT_FILE = 'sdkwork-linked-sdk-sources.fingerprint';

function collectWorkspaceSdkFiles(root: string, relativeDir: string, files: string[]): void {
  const directory = relativeDir.length === 0 ? root : join(root, relativeDir);
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules'
      || entry.name === '.git'
      || entry.name === 'target'
    ) {
      continue;
    }
    const relative = relativeDir.length === 0 ? entry.name : `${relativeDir}/${entry.name}`;
    if (entry.isDirectory()) {
      collectWorkspaceSdkFiles(root, relative, files);
    } else if (WORKSPACE_SDK_SOURCE_FILE_PATTERN.test(entry.name)) {
      files.push(relative);
    }
  }
}

/**
 * Vite keys its `optimizeDeps` cache on the lockfile and config only. The
 * `@sdkwork/*` packages are workspace links whose sources change without any
 * lockfile edit (for example a regenerated MCP SDK whose operation namespaces
 * changed from `mcp.mcpAdmin` to `mcp.servers`/`mcp.categories`). Without an
 * explicit invalidation the dev server keeps serving the stale pre-bundle and
 * the current app source throws on the old SDK shape before it can dispatch a
 * request. Fingerprint the linked SDK sources so a changed SDK forces a fresh
 * pre-bundle on the next dev-server start.
 */
function workspaceSdkSourceFingerprint(packageNames: readonly string[]): string {
  const hash = createHash('sha256');
  for (const packageName of [...packageNames].sort()) {
    const entry = join(APP_DIR, 'node_modules', packageName);
    if (!existsSync(entry)) continue;
    let real: string;
    try {
      real = realpathSync(entry);
    } catch {
      continue;
    }
    hash.update(`package:${packageName}:${real}\n`);
    const manifest = join(real, 'package.json');
    if (existsSync(manifest)) {
      const stat = statSync(manifest);
      hash.update(`package.json:${stat.size}:${stat.mtimeMs}\n`);
    }
    for (const sourceDir of WORKSPACE_SDK_SOURCE_DIRS) {
      const root = join(real, sourceDir);
      if (!existsSync(root)) continue;
      const files: string[] = [];
      collectWorkspaceSdkFiles(root, '', files);
      files.sort();
      for (const file of files) {
        const stat = statSync(join(root, file));
        hash.update(`${sourceDir}/${file}:${stat.size}:${stat.mtimeMs}\n`);
      }
    }
  }
  return hash.digest('hex');
}

function readWorkspaceSdkSourceFingerprint(): string {
  try {
    return readFileSync(
      join(APP_DIR, 'node_modules', '.vite', OPTIMIZE_DEPS_FINGERPRINT_FILE),
      'utf8',
    ).trim();
  } catch {
    // First run after the invalidation gate was added: force one fresh pre-bundle.
    return '';
  }
}

function writeWorkspaceSdkSourceFingerprint(fingerprint: string): void {
  try {
    const cacheDir = join(APP_DIR, 'node_modules', '.vite');
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(join(cacheDir, OPTIMIZE_DEPS_FINGERPRINT_FILE), fingerprint, 'utf8');
  } catch {
    // A read-only cache still gets the forced re-bundle for this process.
  }
}

function resolveWorkspaceSdkWatchRoots(): string[] {
  const roots: string[] = [];
  for (const packageName of OPTIMIZE_DEPS_INCLUDE) {
    if (!packageName.startsWith('@sdkwork/')) continue;
    const entry = join(APP_DIR, 'node_modules', packageName);
    if (!existsSync(entry)) continue;
    let real: string;
    try {
      real = realpathSync(entry);
    } catch {
      continue;
    }
    for (const sourceDir of WORKSPACE_SDK_SOURCE_DIRS) {
      const root = join(real, sourceDir);
      if (existsSync(root)) roots.push(root);
    }
  }
  return roots;
}

const WORKSPACE_SDK_RESTART_DEBOUNCE_MS = 500;

/**
 * The fingerprint marker is written only once the dev server is actually
 * created, so every config resolution during that startup still forces the
 * fresh pre-bundle. A later start sees the marker and reuses the valid cache.
 *
 * A long-running server also watches the linked SDK source roots: Vite only
 * rebuilds its pre-bundle on startup (or lockfile/config change), so a sibling
 * SDK regenerated while the server is running would otherwise leave the stale
 * pre-bundle in place (missing a new API namespace such as
 * `knowledge.documents`) and the console would fail at composition until the
 * server is restarted manually. When the fingerprint changes, restart the dev
 * server once so the next config resolution forces a fresh pre-bundle.
 */
function createWorkspaceSdkOptimizeDepsRefreshPlugin(
  refresh: boolean,
  fingerprint: string,
): Plugin {
  return {
    name: 'sdkwork-refresh-linked-sdk-optimize-deps',
    apply: 'serve',
    configureServer(server) {
      if (refresh) writeWorkspaceSdkSourceFingerprint(fingerprint);
      let timer: ReturnType<typeof setTimeout> | undefined;
      let restarting = false;
      const scheduleCheck = (): void => {
        if (restarting) return;
        if (timer !== undefined) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = undefined;
          if (restarting) return;
          let nextFingerprint: string;
          try {
            nextFingerprint = workspaceSdkSourceFingerprint(
              OPTIMIZE_DEPS_INCLUDE.filter((specifier) => specifier.startsWith('@sdkwork/')),
            );
          } catch {
            return;
          }
          if (nextFingerprint === readWorkspaceSdkSourceFingerprint()) return;
          restarting = true;
          void server.restart().catch(() => {
            restarting = false;
          });
        }, WORKSPACE_SDK_RESTART_DEBOUNCE_MS);
      };
      const onSdkSourceChange = (file: string): void => {
        if (!WORKSPACE_SDK_SOURCE_FILE_PATTERN.test(file)) return;
        scheduleCheck();
      };
      const watchRoots = resolveWorkspaceSdkWatchRoots();
      for (const root of watchRoots) {
        server.watcher.add(root);
      }
      server.watcher.on('add', onSdkSourceChange);
      server.watcher.on('change', onSdkSourceChange);
      server.watcher.on('unlink', onSdkSourceChange);
      const stopWatching = (): void => {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
        }
        server.watcher.off('add', onSdkSourceChange);
        server.watcher.off('change', onSdkSourceChange);
        server.watcher.off('unlink', onSdkSourceChange);
        for (const root of watchRoots) {
          server.watcher.unwatch(root);
        }
      };
      server.httpServer?.once('close', stopWatching);
      server.ws?.on?.('server:restart', stopWatching);
    },
  };
}

function readBrowserRuntimeSource(profileId: string): string {
  const value: unknown = JSON.parse(readFileSync(
    new URL(`./config/browser/runtime-env.${profileId}.json`, import.meta.url),
    'utf8',
  ));
  if (
    typeof value !== 'object'
    || value === null
    || !('profileId' in value)
    || value.profileId !== profileId
    || !('VITE_SDKWORK_API_BASE_URL' in value)
    || typeof value.VITE_SDKWORK_API_BASE_URL !== 'string'
    || value.VITE_SDKWORK_API_BASE_URL.trim().length === 0
    || !('VITE_SDKWORK_BACKEND_API_BASE_URL' in value)
    || typeof value.VITE_SDKWORK_BACKEND_API_BASE_URL !== 'string'
    || value.VITE_SDKWORK_BACKEND_API_BASE_URL.trim().length === 0
  ) {
    throw new Error(`Invalid browser runtime source for ${profileId}`);
  }
  return value.VITE_SDKWORK_API_BASE_URL;
}

function readBrowserBackendRuntimeSource(profileId: string): string {
  const value: unknown = JSON.parse(readFileSync(
    new URL(`./config/browser/runtime-env.${profileId}.json`, import.meta.url),
    'utf8',
  ));
  if (
    typeof value !== 'object'
    || value === null
    || !('VITE_SDKWORK_BACKEND_API_BASE_URL' in value)
    || typeof value.VITE_SDKWORK_BACKEND_API_BASE_URL !== 'string'
    || value.VITE_SDKWORK_BACKEND_API_BASE_URL.trim().length === 0
  ) {
    throw new Error(`Invalid browser backend runtime source for ${profileId}`);
  }
  return value.VITE_SDKWORK_BACKEND_API_BASE_URL;
}

/**
 * `cloud.oem-dev` is a developer-only provider-selection profile: a local dev
 * session whose API origin is another brand's remote gateway. It is a dev
 * profile only, so a build refuses it and keeps the five-lifecycle vocabulary
 * of `ENVIRONMENT_SPEC.md` §5.1.1. It is the one carrier an OEM selection may
 * repoint, which keeps every shipped profile byte unchanged.
 */
const OEM_DEV_PROFILE_ID = 'cloud.oem-dev';

/**
 * Dev-only: drop conditional request headers before Vite's internal
 * middlewares run. Together with the `server.headers` no-store below, this
 * removes the ETag/304 revalidation path entirely: a legacy or corrupt
 * browser cache entry self-heals with a full 200 response instead of being
 * read back after a 304 (ERR_CACHE_READ_FAILURE). Preview/build unaffected.
 */
function stripDevConditionalCacheHeaders(): Plugin {
  return {
    name: 'sdkwork-dev-strip-conditional-cache-headers',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        delete request.headers['if-none-match'];
        delete request.headers['if-modified-since'];
        next();
      });
    },
  };
}

function resolvePcRuntimeProfile(
  mode: string,
  env: Record<string, string | undefined>,
): { deploymentProfile: string; environment: string; profileId: string } {
  const requestedMode = String(env.SDKWORK_PROFILE_ID ?? '').trim() || String(mode ?? '').trim();
  if (requestedMode === OEM_DEV_PROFILE_ID) {
    return { deploymentProfile: 'cloud', environment: 'development', profileId: OEM_DEV_PROFILE_ID };
  }
  if (requestedMode.endsWith('.oem-dev')) {
    throw new Error(`Unsupported OEM dev profile: ${requestedMode}; expected ${OEM_DEV_PROFILE_ID}.`);
  }
  return resolveViteRuntimeProfile(mode, env);
}

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), ['SDKWORK_', 'VITE_']), ...process.env };
  const { deploymentProfile, environment, profileId } = resolvePcRuntimeProfile(mode, env);
  const brandingOemKey = (env.SDKWORK_OEM ?? env.VITE_SDKWORK_OEM ?? '').trim();
  const deploymentApplicationId = (env.VITE_SDKWORK_DEPLOY_APPLICATION_ID ?? env.SDKWORK_DEPLOY_APPLICATION_ID)?.trim();
  const productionDev = command === 'serve'
    && deploymentProfile === 'cloud'
    && environment === 'production';
  // A `cloud` dev session against a *remote* API must call that API directly.
  // Only a same-origin fallback (a `standalone` dev session, or a `cloud`
  // development session with no remote gateway configured) may use `'/'`.
  // Previously every `development` serve forced same-origin, so a `cloud`
  // session silently called its own origin instead of the OEM's API.
  const remoteCloudDev = command === 'serve'
    && deploymentProfile === 'cloud'
    && (
      (env.VITE_SDKWORK_API_BASE_URL ?? '').trim().length > 0
      || (env.VITE_SDKWORK_ENTERPRISE_ADMIN_PLATFORM_API_GATEWAY_HTTP_URL ?? '').trim().length > 0
      || (env.SDKWORK_ENTERPRISE_ADMIN_PLATFORM_API_GATEWAY_HTTP_URL ?? '').trim().length > 0
    );
  // `productionDev` is the documented `pnpm prod` fan-out and always stays
  // same-origin: the committed `cloud.production` carrier records another
  // brand's Deploy/IAM host and its topology override names the remote gateway,
  // so Vite must forward `/app/v3/api` and `/backend/v3/api` from the loopback
  // renderer. A materialized `VITE_SDKWORK_API_BASE_URL` is the *build*
  // identity; letting it flip this entry into a direct cross-origin session
  // makes every browser request CORS-blocked against production. Other remote
  // cloud dev sessions (including `cloud.oem-dev`) still call their gateway
  // directly.
  const developmentDev = !remoteCloudDev && command === 'serve' && (
    deploymentProfile === 'standalone'
    || environment === 'development'
  );
  // Explicit cross-origin production dev exception.
  //
  // `pnpm prod` keeps the browser document same-origin by default
  // (`PNPM_SCRIPT_SPEC.md` section 3.1: the deployed edge is reached by local
  // ingress fan-out, never by a cross-origin browser base). This switch exists
  // only so an operator can deliberately exercise the browser's direct call to
  // the deployed edge domain. It is opt-in, valid only for the
  // `cloud.production` dev surface, and requires the gateway CORS allow-list to
  // include the loopback page origin; nothing else changes profile identity.
  const browserApiOrigin = (env.SDKWORK_BROWSER_API_ORIGIN ?? '').trim();
  if (browserApiOrigin && !productionDev) {
    throw new Error(
      'SDKWORK_BROWSER_API_ORIGIN is only valid for the cloud.production dev surface '
      + '(pnpm prod -- --browser-api-origin <origin>); every other dev profile keeps its own '
      + 'origin contract.',
    );
  }
  if (browserApiOrigin && (env.SDKWORK_OEM_API_BASE_URL ?? '').trim().length > 0) {
    throw new Error('SDKWORK_BROWSER_API_ORIGIN and SDKWORK_OEM_API_BASE_URL are mutually exclusive.');
  }
  const crossOriginDev = productionDev && browserApiOrigin.length > 0;
  const sameOriginDev = !crossOriginDev && (productionDev || developmentDev);
  // Authority for the OEM origin in a remote `cloud` dev session:
  //   1. an explicit OEM API override (the provider-selection switch),
  //   2. `etc/oem/<key>/oem.json` environments.<env>.apiBaseUrl,
  //   3. the materialized `.env.<profile>` / topology gateway origin.
  // The provider selection only moves cloud origins; it never changes profile
  // identity, file names, or a standalone same-origin surface.
  const oemApiBaseUrlOverride = (env.SDKWORK_OEM_API_BASE_URL ?? '').trim();
  // Every profile whose carrier is still the default brand is either a
  // shipped reference profile or a shared cloud.production override that
  // points at another brand's Deploy/IAM host; neither may be edited just to
  // run one OEM locally.
  const OEM_PROVIDER_PRESERVED_PROFILES = new Set(['cloud.production', 'standalone.production']);
  if (oemApiBaseUrlOverride && OEM_PROVIDER_PRESERVED_PROFILES.has(profileId) && command === 'serve') {
    throw new Error(
      `${profileId} is a shipped reference profile and cannot be repointed at `
      + `${oemApiBaseUrlOverride} without editing a committed carrier that represents another brand. `
      + 'Run pnpm dev:cloud -- --profile cloud.oem-dev --oem-domain <domain> instead.',
    );
  }
  const selectedOemKey = (env.SDKWORK_OEM ?? '').trim();
  const materializedOemKey = (env.VITE_SDKWORK_OEM ?? '').trim();
  if (command === 'build' && profileId === OEM_DEV_PROFILE_ID) {
    throw new Error(
      `${OEM_DEV_PROFILE_ID} is a local dev provider-selection profile and cannot be built; `
      + 'build the selected OEM through build-browser-client.mjs --oem-domain <domain>.',
    );
  }
  if (command === 'build' && selectedOemKey && materializedOemKey !== selectedOemKey) {
    throw new Error(
      `The app env is materialized for OEM ${materializedOemKey || '<none>'}, but the build selected `
      + `${selectedOemKey}; re-materialize the client env for the selected OEM.`,
    );
  }
  const apiBaseUrl = browserApiOrigin
    ? browserApiOrigin
    : oemApiBaseUrlOverride
      ? oemApiBaseUrlOverride
      : sameOriginDev
        ? '/'
        : (env.VITE_SDKWORK_API_BASE_URL ?? '').trim() || readBrowserRuntimeSource(profileId);
  const backendApiBaseUrl = browserApiOrigin
    ? browserApiOrigin
    : oemApiBaseUrlOverride
      ? oemApiBaseUrlOverride
      : sameOriginDev
        ? '/'
        : (env.VITE_SDKWORK_BACKEND_API_BASE_URL ?? '').trim() || readBrowserBackendRuntimeSource(profileId);
  const port = Number(process.env.SDKWORK_DEV_PORT ?? '4173');
  const proxyTarget = oemApiBaseUrlOverride
    ? oemApiBaseUrlOverride
    : productionDev
      ? env.SDKWORK_DEV_API_PROXY_TARGET
      : deploymentProfile === 'standalone'
        ? env.SDKWORK_DEV_API_PROXY_TARGET ?? 'http://127.0.0.1:8080'
        : env.SDKWORK_LOCAL_PLATFORM_API_GATEWAY_HTTP_URL ?? 'http://127.0.0.1:3900';
  // A committed carrier that records another brand cannot be overridden from
  // the process environment: the shipped reference profiles and the shared
  // cloud.production override belong to the default brand. The dedicated OEM
  // dev profile is the only carrier a provider selection may repoint.
  const carrierOemKey = (env.VITE_SDKWORK_OEM ?? '').trim();
  if (
    oemApiBaseUrlOverride
    && command === 'serve'
    && carrierOemKey
    && selectedOemKey
    && carrierOemKey !== selectedOemKey
  ) {
    throw new Error(
      `The ${profileId} carrier records OEM ${carrierOemKey}, but ${selectedOemKey} was selected; `
      + 'a shipped carrier is never repointed, and the OEM dev profile exists for that test.',
    );
  }
  if (productionDev && !proxyTarget) {
    throw new Error('SDKWORK_DEV_API_PROXY_TARGET is required for the cloud.production development surface.');
  }
  if (typeof proxyTarget !== 'string' || proxyTarget.length === 0) {
    throw new Error('A non-empty Enterprise Admin development API proxy target is required.');
  }
  const proxyOptions = {
    target: proxyTarget,
    changeOrigin: deploymentProfile === 'cloud',
    secure: true,
    ws: false,
  };
  const devProxy = sameOriginDev
    ? {
        '/app/v3/api': proxyOptions,
        '/backend/v3/api': proxyOptions,
      }
    : undefined;
  const workspaceSdkSourceFingerprintValue = command === 'serve'
    ? workspaceSdkSourceFingerprint(
        OPTIMIZE_DEPS_INCLUDE.filter((specifier) => specifier.startsWith('@sdkwork/')),
      )
    : '';
  const refreshWorkspaceSdkOptimizeDeps = command === 'serve'
    && readWorkspaceSdkSourceFingerprint() !== workspaceSdkSourceFingerprintValue;
  const outDir = resolveBrowserDistOutDir(environment, deploymentProfile);
  const developmentBootstrapPlugin = command === 'serve' && environment === 'development'
    ? createSdkworkCredentialEntryBootstrapVitePlugin({
        ...(env.SDKWORK_ACCESS_TOKEN === undefined ? {} : { accessToken: env.SDKWORK_ACCESS_TOKEN }),
        environment,
      })
    : undefined;
  const credentialEntryPlugins: Plugin[] = developmentBootstrapPlugin !== undefined
    ? [developmentBootstrapPlugin as Plugin]
    : command === 'serve' && environment === 'development'
      ? []
      : [
          createSdkworkPublicApplicationAccessTokenVitePlugin({
            accessToken: env.SDKWORK_ACCESS_TOKEN ?? '',
            ...(deploymentApplicationId === undefined || deploymentApplicationId.length === 0
              ? {}
              : { applicationId: deploymentApplicationId }),
            environment,
            profileId,
          }) as Plugin,
        ];

  return {
    base: '/',
    plugins: [
      stripDevConditionalCacheHeaders(),
      createWorkspaceSdkOptimizeDepsRefreshPlugin(
        refreshWorkspaceSdkOptimizeDeps,
        workspaceSdkSourceFingerprintValue,
      ),
      createOemBrandingVitePlugin({ rootDir: REPOSITORY_ROOT, oemKey: brandingOemKey }),
      ...credentialEntryPlugins,
      createHtmlBootPlugin(),
      react(),
      tailwindcss(),
      createStaticChunkCycleGuardPlugin(),
      createPerformanceDeliveryGatePlugin({
        outDir,
        html: 'index.html',
        pageClass: 'admin-dense',
      }),
    ],
    resolve: {
      // Sibling packages can contain ignored stale emitted `.js` next to their
      // authored `.ts`; Vite's default order would pick that stale JS in a real
      // build. Prefer TypeScript so tests and production resolve the same source.
      extensions: ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.json'],
      dedupe: ['react', 'react-dom', 'react-router-dom', '@sdkwork/sdk-common', '@sdkwork/utils'],
    },
    // Every sibling-linked SDK/app package is prebundled from its TypeScript
    // source entry. Served raw, Vite rewrites their extensionless imports to
    // `/@fs/<sibling>/.../index.js` URLs that do not exist (only `.ts` files
    // are on disk) and `fs.allow` rejects the sibling tree, so the first
    // post-login import of the console chunk 404s its whole SDK graph.
    optimizeDeps: {
      ...(refreshWorkspaceSdkOptimizeDeps ? { force: true } : {}),
      include: [...OPTIMIZE_DEPS_INCLUDE],
      exclude: ['@sdkwork/iam-credential-entry'],
    },
    define: {
      'import.meta.env.VITE_SDKWORK_DEPLOYMENT_PROFILE': JSON.stringify(deploymentProfile),
      'import.meta.env.VITE_SDKWORK_ENVIRONMENT': JSON.stringify(environment),
      'import.meta.env.VITE_SDKWORK_PROFILE_ID': JSON.stringify(profileId),
      'import.meta.env.VITE_SDKWORK_RUNTIME_TARGET': JSON.stringify('browser'),
      'import.meta.env.VITE_SDKWORK_API_BASE_URL': JSON.stringify(apiBaseUrl),
      'import.meta.env.VITE_SDKWORK_BACKEND_API_BASE_URL': JSON.stringify(backendApiBaseUrl),
    },
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
      // Sibling SDK repositories live next to this repository under the
      // workspace root; without this, any non-prebundled sibling source is
      // rejected with 403 in dev.
      fs: {
        allow: [REPOSITORY_ROOT, resolve(REPOSITORY_ROOT, '..')],
      },
      // Dev-transformed modules must never enter the browser HTTP disk cache.
      // Vite's default `no-cache` + ETag revalidation turns a corrupt or locked
      // cache entry into ERR_CACHE_READ_FAILURE on the 304 path, which cascades
      // into failed lazy imports; `no-store` keeps dev responses uncached.
      // Production and preview assets keep their own immutable caching.
      headers: {
        'Cache-Control': 'no-store',
      },
      watch: {
        // Test runners create short-lived `<file>.tmpdir` trees under package
        // tests; watching them can emit EBUSY on Windows and kill the dev
        // server mid-session. They are never application modules.
        // Polling avoids native fs.watch EBUSY while another process (test,
        // typecheck, or a concurrent editor) holds a source file.
        usePolling: true,
        interval: 500,
        ignored: ['**/*.tmpdir/**', '**/coverage/**', '**/dist/**'],
      },
      ...(devProxy === undefined ? {} : { proxy: devProxy }),
    },
    preview: {
      host: '127.0.0.1',
      port,
      strictPort: true,
    },
    build: {
      outDir,
      emptyOutDir: true,
      // Production static output must never publish source maps
      // (APP_PERFORMANCE_ARCHITECTURE_SPEC.md section 5 / SECURITY_SPEC.md section 4).
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalizedId = id.replaceAll('\\', '/');
            if (/\/(?:react|react-dom|scheduler)\//u.test(normalizedId)) return 'vendor-react';
            if (/\/node_modules\/react-router(?:-dom)?\//u.test(normalizedId)) return 'vendor-router';
            if (normalizedId.includes('/sdkwork-iam/apps/sdkwork-iam-common/packages/sdkwork-iam-credential-entry/')) {
              return 'sdkwork-credential-entry';
            }
            // Every other module stays with its dynamic import owner so a lazy
            // route or admin feature never sweeps sibling SDK/auth/UI modules
            // into the entry graph (or into one giant catch-all chunk).
            return undefined;
          },
        },
      },
    },
  };
});
