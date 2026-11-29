import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.ui.test.tsx'],
    environment: 'jsdom',
    clearMocks: true,
    restoreMocks: true,
  },
});
