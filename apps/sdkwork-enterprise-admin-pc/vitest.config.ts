import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { createOemBrandingVitePlugin } from '../../tools/oem-branding.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  // UI suites render the real auth root, whose logo comes from the same
  // virtual:oem-branding module the Vite build resolves. Without the plugin,
  // the test transform fails before any assertion can run.
  plugins: [createOemBrandingVitePlugin({ rootDir: REPOSITORY_ROOT, oemKey: undefined }), react()],
  resolve: {
    // The linked membership package can contain ignored, stale sibling `.js`
    // outputs from an earlier in-place tsc run. Prefer authored TypeScript so
    // app-root UI suites exercise the current capability-gated shared source.
    extensions: ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.json'],
    dedupe: ['react', 'react-dom', 'react-router-dom', 'lucide-react', '@sdkwork/sdk-common', '@sdkwork/utils'],
  },
  test: {
    environment: 'jsdom',
    // UI suites render the full console shell with many lazy module pages; a
    // cold transform under parallel CI load can exceed the 5s default without
    // indicating a real regression.
    // Some page suites mount the full console and several dialogs; under the
    // bounded two-worker run their cold transform can take tens of seconds.
    testTimeout: 45000,
    hookTimeout: 45000,
    // Bounded workers keep heavy jsdom page suites from starving each other on
    // small CI runners; the whole suite still runs well under the job budget.
    maxWorkers: 2,
    minWorkers: 1,
    server: {
      deps: {
        inline: [/^@sdkwork\//u, 'react-i18next'],
      },
    },
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'packages/*/tests/*.ui.test.tsx'],
    setupFiles: ['./tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
