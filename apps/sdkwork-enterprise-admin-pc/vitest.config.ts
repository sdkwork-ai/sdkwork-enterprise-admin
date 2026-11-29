import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom', 'lucide-react', '@sdkwork/sdk-common', '@sdkwork/utils'],
  },
  test: {
    environment: 'jsdom',
    // UI suites render the full console shell with many lazy module pages; a
    // cold transform under parallel CI load can exceed the 5s default without
    // indicating a real regression.
    testTimeout: 15000,
    hookTimeout: 15000,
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
