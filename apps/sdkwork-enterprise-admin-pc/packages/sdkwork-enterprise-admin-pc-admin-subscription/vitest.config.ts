import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Shared workspace packages resolve their own React copy; dedupe so every
    // rendered component and hook talks to the same React instance.
    // Match the app-root config: the linked shared package resolves its React
    // and icon packages from another workspace store unless every shared
    // singleton is deduped to this package's React instance.
    dedupe: [
      'react',
      'react-dom',
      'react-router-dom',
      'lucide-react',
      '@sdkwork/sdk-common',
      '@sdkwork/utils',
    ],
  },
  server: {
    deps: {
      // Upstream shared packages ship TypeScript source; inline them so Vite
      // transforms their JSX with the same React plugin/dedupe as this package.
      inline: [/^@sdkwork\//u, 'react-i18next'],
    },
  },
  test: {
    include: ['tests/**/*.ui.test.tsx'],
    environment: 'jsdom',
    clearMocks: true,
    restoreMocks: true,
  },
});
