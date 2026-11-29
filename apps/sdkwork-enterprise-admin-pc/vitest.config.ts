import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom', 'lucide-react', '@sdkwork/sdk-common', '@sdkwork/utils'],
  },
  test: {
    environment: 'jsdom',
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
