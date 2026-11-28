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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), ['SDKWORK_', 'VITE_']);
  const { deploymentProfile, environment, profileId } = resolveViteRuntimeProfile(mode, { ...process.env, ...env });
  const deploymentApplicationId = env.SDKWORK_DEPLOY_APPLICATION_ID?.trim();
  const apiBaseUrl = process.env.SDKWORK_DEV_API_BASE_URL_OVERRIDE
    ?? readBrowserRuntimeSource(profileId);
  const backendApiBaseUrl = process.env.SDKWORK_DEV_BACKEND_API_BASE_URL_OVERRIDE
    ?? readBrowserBackendRuntimeSource(profileId);
  const port = Number(process.env.SDKWORK_DEV_PORT ?? '4173');
  const proxyTarget = process.env.SDKWORK_DEV_API_PROXY_TARGET ?? 'http://127.0.0.1:8080';
  const developmentProxy = deploymentProfile === 'standalone' && environment === 'development'
    ? {
        '/app/v3/api': { target: proxyTarget, changeOrigin: false },
        '/backend/v3/api': { target: proxyTarget, changeOrigin: false },
      }
    : undefined;

  return {
    base: './',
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
      dedupe: ['react', 'react-dom', '@sdkwork/sdk-common', '@sdkwork/utils'],
    },
    optimizeDeps: {
      exclude: [
        '@sdkwork/appbase-pc-react',
        '@sdkwork/auth-pc-react',
        '@sdkwork/auth-runtime-pc-react',
        '@sdkwork/core-pc-react',
        '@sdkwork/drive-app-sdk',
        '@sdkwork/iam-app-sdk',
        '@sdkwork/iam-credential-entry',
        '@sdkwork/i18n-pc-react',
        '@sdkwork/sdk-common',
        '@sdkwork/ui-pc-react',
        '@sdkwork/utils',
      ],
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
      ...(developmentProxy === undefined ? {} : { proxy: developmentProxy }),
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
