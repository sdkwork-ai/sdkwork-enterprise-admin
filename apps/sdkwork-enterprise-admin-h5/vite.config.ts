import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createSdkworkCredentialEntryBootstrapVitePlugin,
  createSdkworkPublicApplicationAccessTokenVitePlugin,
  type PublicApplicationAccessTokenVitePlugin,
} from '@sdkwork/iam-credential-entry/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { resolveBrowserDistOutDir } from '../../../sdkwork-specs/tools/browser-dist-layout.mjs';
import { resolveViteRuntimeProfile } from '../../../sdkwork-specs/tools/vite-runtime-profile.mjs';
import { createOemBrandingVitePlugin } from '../../tools/oem-branding.mjs';
import {
  createHtmlBootPlugin,
  createPerformanceDeliveryGatePlugin,
  createStaticChunkCycleGuardPlugin,
} from '../../tools/vite-performance.mjs';

const ENV_DIR = fileURLToPath(new URL('.', import.meta.url));
const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));

function adaptPublicTokenPlugin(plugin: PublicApplicationAccessTokenVitePlugin): Plugin {
  return {
    name: plugin.name,
    configureServer(server) {
      plugin.configureServer({
        middlewares: {
          use(handler) {
            server.middlewares.use((request, response, next) => {
              handler(
                request.url === undefined ? {} : { url: request.url },
                response,
                next,
              );
            });
          },
        },
      });
    },
    generateBundle() {
      plugin.generateBundle.call({
        emitFile: (file) => this.emitFile(file),
      });
    },
    transformIndexHtml: plugin.transformIndexHtml,
  };
}

function readBrowserRuntimeSource(
  profileId: string,
  deploymentProfile: string,
  environment: string,
): string {
  const value: unknown = JSON.parse(readFileSync(
    new URL(`./config/browser/runtime-env.${profileId}.json`, import.meta.url),
    'utf8',
  ));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid browser runtime source for ${profileId}.`);
  }

  const source = value as Record<string, unknown>;
  const expectedOriginMode = deploymentProfile === 'standalone' ? 'same-origin' : 'cross-origin';
  if (
    source.profileId !== profileId
    || source.deploymentProfile !== deploymentProfile
    || source.environment !== environment
    || source.runtimeTarget !== 'browser'
    || source.browserOriginMode !== expectedOriginMode
  ) {
    throw new Error(`Browser runtime identity does not match ${profileId}.`);
  }

  const baseUrlKeys = ['appApiBaseUrl', 'driveAppApiBaseUrl', 'appbaseAppApiBaseUrl'] as const;
  const apiBaseUrl = source.VITE_SDKWORK_API_BASE_URL;
  if (typeof apiBaseUrl !== 'string' || !apiBaseUrl.trim()) {
    throw new Error(`Browser runtime source for ${profileId} requires VITE_SDKWORK_API_BASE_URL.`);
  }
  for (const key of baseUrlKeys) {
    if (source[key] !== apiBaseUrl) {
      throw new Error(`Browser runtime source for ${profileId} has a mismatched ${key}.`);
    }
  }
  return apiBaseUrl;
}

export default defineConfig(({ mode, command }) => {
  const env = { ...loadEnv(mode, ENV_DIR, ['SDKWORK_', 'VITE_']), ...process.env };
  const { deploymentProfile, environment, profileId } = resolveViteRuntimeProfile(mode, env);
  const brandingOemKey = (env.SDKWORK_OEM ?? env.VITE_SDKWORK_OEM ?? '').trim();
  const deploymentApplicationId = (env.VITE_SDKWORK_DEPLOY_APPLICATION_ID ?? env.SDKWORK_DEPLOY_APPLICATION_ID)?.trim();
  const selectedOemKey = (env.SDKWORK_OEM ?? '').trim();
  const materializedOemKey = (env.VITE_SDKWORK_OEM ?? '').trim();
  if (command === 'build' && selectedOemKey && materializedOemKey !== selectedOemKey) {
    throw new Error(
      `The app env is materialized for OEM ${materializedOemKey || '<none>'}, but the build selected `
      + `${selectedOemKey}; re-materialize the client env for the selected OEM.`,
    );
  }
  const sourceApiBaseUrl = readBrowserRuntimeSource(profileId, deploymentProfile, environment);
  // The generated `.env.<profile>` carries the selected OEM's API origin; the
  // shared config/browser source is the default-brand fallback only.
  const materializedApiBaseUrl = (env.VITE_SDKWORK_API_BASE_URL ?? '').trim();
  // `pnpm prod --architecture h5` is the same governed online-dev surface as
  // PC: the browser document stays same-origin and Vite forwards canonical API
  // paths to the selected deployed edge. `--browser-api-origin` is the only
  // explicit cross-origin exception (`PNPM_SCRIPT_SPEC.md` section 3.1).
  const productionDev = command === 'serve'
    && deploymentProfile === 'cloud'
    && environment === 'production';
  const browserApiOrigin = (env.SDKWORK_BROWSER_API_ORIGIN ?? '').trim();
  if (browserApiOrigin && !productionDev) {
    throw new Error(
      'SDKWORK_BROWSER_API_ORIGIN is only valid for the cloud.production dev surface '
      + '(pnpm prod -- --browser-api-origin <origin>).',
    );
  }
  const sameOriginDev = productionDev && browserApiOrigin.length === 0;
  const proxyTarget = productionDev ? (env.SDKWORK_DEV_API_PROXY_TARGET ?? '').trim() : '';
  if (sameOriginDev && proxyTarget.length === 0) {
    throw new Error('SDKWORK_DEV_API_PROXY_TARGET is required for the cloud.production H5 dev surface.');
  }
  const apiBaseUrl = command === 'serve'
    ? productionDev
      ? (browserApiOrigin || '/')
      : env.SDKWORK_DEV_API_BASE_URL_OVERRIDE ?? (materializedApiBaseUrl || sourceApiBaseUrl)
    : (materializedApiBaseUrl || sourceApiBaseUrl);
  const port = Number(env.SDKWORK_DEV_PORT ?? '4174');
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
          adaptPublicTokenPlugin(createSdkworkPublicApplicationAccessTokenVitePlugin({
            ...(env.SDKWORK_ACCESS_TOKEN !== undefined
              ? { accessToken: env.SDKWORK_ACCESS_TOKEN }
              : {}),
            ...(deploymentApplicationId
              ? { applicationId: deploymentApplicationId }
              : { applicationId: 'sdkwork-enterprise-admin' }),
            environment,
            profileId,
          })),
        ];

  return {
    base: '/',
    envDir: ENV_DIR,
    plugins: [
      createOemBrandingVitePlugin({ rootDir: REPOSITORY_ROOT, oemKey: brandingOemKey }),
      ...credentialEntryPlugins,
      createHtmlBootPlugin(),
      react(),
      createStaticChunkCycleGuardPlugin(),
      createPerformanceDeliveryGatePlugin({
        outDir,
        html: 'index.html',
        pageClass: 'web-mobile',
      }),
    ],
    resolve: {
      dedupe: ['react', 'react-dom', '@sdkwork/sdk-common', '@sdkwork/utils'],
    },
    optimizeDeps: {
      exclude: [
        '@sdkwork/appbase-mobile-react',
        '@sdkwork/drive-app-sdk',
        '@sdkwork/iam-app-sdk',
        '@sdkwork/iam-credential-entry',
        '@sdkwork/sdk-common',
        '@sdkwork/utils',
      ],
    },
    define: {
      'import.meta.env.VITE_SDKWORK_DEPLOYMENT_PROFILE': JSON.stringify(deploymentProfile),
      'import.meta.env.VITE_SDKWORK_ENVIRONMENT': JSON.stringify(environment),
      'import.meta.env.VITE_SDKWORK_PROFILE_ID': JSON.stringify(profileId),
      'import.meta.env.VITE_SDKWORK_RUNTIME_TARGET': JSON.stringify('browser'),
      'import.meta.env.VITE_SDKWORK_API_BASE_URL': JSON.stringify(apiBaseUrl),
    },
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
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
            if (normalizedId.includes('/sdkwork-iam/')) return 'sdkwork-iam';
            if (normalizedId.includes('/sdkwork-drive/')) return 'sdkwork-drive';
            if (normalizedId.includes('/sdkwork-appbase/')) return 'sdkwork-appbase';
            if (
              normalizedId.includes('/sdkwork-sdk-commons/')
              || normalizedId.includes('/sdkwork-utils/')
            ) return 'sdkwork-shared';
            return undefined;
          },
        },
      },
    },
  };
});
