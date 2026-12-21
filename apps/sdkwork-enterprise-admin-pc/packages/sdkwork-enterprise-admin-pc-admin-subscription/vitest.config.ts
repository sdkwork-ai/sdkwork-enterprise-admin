import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // The linked membership package can contain ignored, stale sibling `.js`
    // outputs from an earlier in-place tsc run. Prefer the authored TypeScript
    // source for extensionless relative imports so tests exercise this change.
    extensions: ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.json'],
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
    // Match the app-root harness: page suites render the shared console toast
    // viewport and browser shims through the same setup file.
    setupFiles: ['../../tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
