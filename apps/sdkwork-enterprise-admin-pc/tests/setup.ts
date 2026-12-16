import { createElement } from 'react';
import { afterEach, beforeEach } from 'vitest';
import { cleanup, configure, render } from '@testing-library/react';
import { ConsoleToastViewport } from '@sdkwork/enterprise-admin-pc-shell';

// Async UI queries default to 1s; heavy jsdom page suites can exceed that on a
// loaded CI runner without any real regression. Keep the default generous.
configure({ asyncUtilTimeout: 8000 });

const values = new Map<string, string>();
class MemoryStorage implements Storage {
  clear(): void { values.clear(); }
  getItem(key: string): string | null { return values.get(key) ?? null; }
  get length(): number { return values.size; }
  key(index: number): string | null { return [...values.keys()][index] ?? null; }
  removeItem(key: string): void { values.delete(key); }
  setItem(key: string, value: string): void { values.set(key, value); }
}
const storage = new MemoryStorage();
Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): MediaQueryList => ({
    addEventListener: () => undefined,
    dispatchEvent: () => false,
    matches: false,
    media: query,
    onchange: null,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }),
});
Object.defineProperty(window, 'scrollTo', { writable: true, value: () => undefined });

const { setConsoleLocale } = await import('@sdkwork/enterprise-admin-pc-core');
setConsoleLocale('en-US');

// Operation feedback is presented as toasts by the single console viewport
// (mounted by EnterpriseAdminApp in production); mount it for page-level
// suites that render a page without the full shell so toast text stays
// queryable. The viewport's single-owner guard keeps full-app suites from
// rendering toasts twice.
beforeEach(() => {
  render(createElement(ConsoleToastViewport, { closeLabel: 'Close' }));
});

afterEach(() => {
  cleanup();
  storage.clear();
});
