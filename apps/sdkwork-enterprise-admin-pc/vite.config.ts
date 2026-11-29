import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSdkworkPublicApplicationAccessTokenVitePlugin } from '@sdkwork/iam-credential-entry/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { resolveBrowserDistOutDir } from '../../../sdkwork-specs/tools/browser-dist-layout.mjs';
import { resolveViteRuntimeProfile } from '../../../sdkwork-specs/tools/vite-runtime-profile.mjs';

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

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), ['SDKWORK_', 'VITE_']), ...process.env };
  const { deploymentProfile, environment, profileId } = resolveViteRuntimeProfile(mode, env);
  const deploymentApplicationId = (env.VITE_SDKWORK_DEPLOY_APPLICATION_ID ?? env.SDKWORK_DEPLOY_APPLICATION_ID)?.trim();
  const productionDev = command === 'serve'
    && deploymentProfile === 'cloud'
    && environment === 'production';
  const developmentDev = command === 'serve' && environment === 'development';
  const sameOriginDev = productionDev || developmentDev;
  const selectedOemKey = (env.SDKWORK_OEM ?? '').trim();
  const materializedOemKey = (env.VITE_SDKWORK_OEM ?? '').trim();
  if (command === 'build' && selectedOemKey && materializedOemKey !== selectedOemKey) {
    throw new Error(
      `The app env is materialized for OEM ${materializedOemKey || '<none>'}, but the build selected `
      + `${selectedOemKey}; re-materialize the client env for the selected OEM.`,
    );
  }
  // The generated `.env.<profile>` carries the selected OEM's API origin; the
  // shared config/browser source is the default-brand fallback only.
  const apiBaseUrl = sameOriginDev
    ? '/'
    : (env.VITE_SDKWORK_API_BASE_URL ?? '').trim() || readBrowserRuntimeSource(profileId);
  const backendApiBaseUrl = sameOriginDev
    ? '/'
    : (env.VITE_SDKWORK_BACKEND_API_BASE_URL ?? '').trim() || readBrowserBackendRuntimeSource(profileId);
  const port = Number(process.env.SDKWORK_DEV_PORT ?? '4173');
  const proxyTarget = productionDev
    ? env.SDKWORK_DEV_API_PROXY_TARGET
    : deploymentProfile === 'standalone'
      ? env.SDKWORK_DEV_API_PROXY_TARGET ?? 'http://127.0.0.1:8080'
      : env.SDKWORK_LOCAL_PLATFORM_API_GATEWAY_HTTP_URL ?? 'http://127.0.0.1:3900';
  if (productionDev && !proxyTarget) {
    throw new Error('SDKWORK_DEV_API_PROXY_TARGET is required for the cloud.production development surface.');
  }
  if (typeof proxyTarget !== 'string' || proxyTarget.length === 0) {
    throw new Error('A non-empty SDKWork development API proxy target is required.');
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

  return {
    base: '/',
    plugins: [
      createSdkworkPublicApplicationAccessTokenVitePlugin({
        accessToken: env.SDKWORK_ACCESS_TOKEN ?? '',
        ...(deploymentApplicationId === undefined || deploymentApplicationId.length === 0
          ? {}
          : { applicationId: deploymentApplicationId }),
        environment,
        profileId,
      }) as Plugin,
      react(),
      tailwindcss(),
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react-router-dom', '@sdkwork/sdk-common', '@sdkwork/utils'],
    },
    optimizeDeps: {
      include: [
        'react-router-dom',
        '@sdkwork/agents-backend-sdk',
        '@sdkwork/appbase-pc-react',
        '@sdkwork/auth-pc-react',
        '@sdkwork/auth-runtime-pc-react',
        '@sdkwork/core-pc-react',
        '@sdkwork/drive-app-sdk',
        '@sdkwork/settings-backend-sdk',
        '@sdkwork/iam-app-sdk',
        '@sdkwork/iam-backend-sdk',
        '@sdkwork/i18n-pc-react',
        '@sdkwork/messaging-app-sdk',
        '@sdkwork/sdk-common',
        '@sdkwork/ui-pc-react',
        '@sdkwork/utils',
      ],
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
      outDir: resolveBrowserDistOutDir(environment, deploymentProfile),
      emptyOutDir: true,
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalizedId = id.replaceAll('\\', '/');
            if (/\/(?:react|react-dom|scheduler)\//u.test(normalizedId)) return 'react-vendor';
            if (normalizedId.includes('/sdkwork-iam/apps/')) return 'sdkwork-iam-auth';
            if (normalizedId.includes('/sdkwork-iam/sdks/sdkwork-iam-app-sdk/')) return 'sdkwork-iam-app-sdk';
            if (normalizedId.includes('/sdkwork-iam/sdks/sdkwork-iam-backend-sdk/')) return 'sdkwork-iam-backend-sdk';
            if (normalizedId.includes('/sdkwork-messaging/')) return 'sdkwork-messaging';
            if (normalizedId.includes('/sdkwork-settings/')) return 'sdkwork-settings-backend-sdk';
            if (normalizedId.includes('/sdkwork-agents/')) return 'sdkwork-agents-backend-sdk';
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
