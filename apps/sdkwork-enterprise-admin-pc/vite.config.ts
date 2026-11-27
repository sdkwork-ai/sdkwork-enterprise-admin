import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSdkworkCredentialEntryBootstrapVitePlugin } from '@sdkwork/iam-credential-entry/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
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
  ) {
    throw new Error(`Invalid browser runtime source for ${profileId}`);
  }
  return value.VITE_SDKWORK_API_BASE_URL;
}

export default defineConfig(({ mode }) => {
  const { deploymentProfile, environment, profileId } = resolveViteRuntimeProfile(mode, process.env);
  const apiBaseUrl = process.env.SDKWORK_DEV_API_BASE_URL_OVERRIDE
    ?? readBrowserRuntimeSource(profileId);
  const port = Number(process.env.SDKWORK_DEV_PORT ?? '4173');

  return {
    base: './',
    plugins: [
      createSdkworkCredentialEntryBootstrapVitePlugin({
        ...(process.env.SDKWORK_ACCESS_TOKEN !== undefined
          ? { accessToken: process.env.SDKWORK_ACCESS_TOKEN }
          : {}),
        environment,
        repoRoot: fileURLToPath(new URL('../../..', import.meta.url)),
      }),
      react(),
    ],
    resolve: {
      dedupe: ['react', 'react-dom', '@sdkwork/sdk-common', '@sdkwork/utils'],
    },
    optimizeDeps: {
      exclude: [
        '@sdkwork/appbase-pc-react',
        '@sdkwork/auth-runtime-pc-react',
        '@sdkwork/drive-app-sdk',
        '@sdkwork/iam-app-sdk',
        '@sdkwork/iam-credential-entry',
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
    },
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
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
