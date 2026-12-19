import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function readExtensions(configText) {
  const match = configText.match(/extensions:\s*\[([^\]]*)\]/u);
  assert.ok(match, 'config must declare resolve.extensions');
  return match[1]
    .split(',')
    .map((value) => value.trim().replace(/^['"]|['"]$/gu, ''));
}

function assertTypeScriptFirst(configText, label) {
  const extensions = readExtensions(configText);
  const ts = extensions.indexOf('.ts');
  const js = extensions.indexOf('.js');
  assert.ok(ts >= 0, `${label}: .ts must be resolved`);
  assert.ok(js >= 0, `${label}: .js must remain a fallback`);
  assert.ok(ts < js, `${label}: .ts must precede .js so stale emitted JS is never picked`);
}

test('the enterprise PC Vite build resolves authored TypeScript before emitted JavaScript', () => {
  const config = readFileSync(
    fileURLToPath(new URL('../../../vite.config.ts', import.meta.url)),
    'utf8',
  );
  assertTypeScriptFirst(config, 'apps/sdkwork-enterprise-admin-pc/vite.config.ts');
});

test('the subscription package Vitest config uses the same TypeScript-first order', () => {
  const config = readFileSync(
    fileURLToPath(new URL('../vitest.config.ts', import.meta.url)),
    'utf8',
  );
  assertTypeScriptFirst(config, 'admin-subscription/vitest.config.ts');
});
