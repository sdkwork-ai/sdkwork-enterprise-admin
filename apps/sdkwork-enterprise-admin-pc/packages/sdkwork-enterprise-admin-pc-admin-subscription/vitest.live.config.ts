import { defineConfig } from 'vitest/config';

/**
 * Explicit live HTTP contract tests. These are excluded from the regular UI
 * suite because they need a running owning-module server (the disposable
 * PostgreSQL run in sdkwork-membership starts one and provides its URL).
 */
export default defineConfig({
  // The owning module's generated SDK ships its authoritative API as TypeScript
  // next to stale compiler sidecar `.js` files. The live test must exercise the
  // generated TS contract (with the current team-seat operations), so resolve
  // TypeScript before JavaScript here.
  resolve: {
    extensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  },
  test: {
    include: ['tests/**/*.live.test.ts'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
  },
});
