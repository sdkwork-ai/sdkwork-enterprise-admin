import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * The sign-in route is a lazy chunk that renders before the console shell
 * stylesheet loads. Its shared `--ea-*` tokens must therefore live in the
 * eager entry stylesheet, and dark-mode sign-in surfaces must stay visibly
 * separated from the near-black page canvas.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(APP_ROOT, relativePath), 'utf8');

const indexCss = read('src/index.css');
const tokensCss = read('packages/sdkwork-enterprise-admin-pc-shell/src/tokens.css');
const shellCss = read('packages/sdkwork-enterprise-admin-pc-shell/src/styles.css');
const authPage = read('src/auth/EnterpriseAdminAuthPage.tsx');

test('entry stylesheet loads the shared theme tokens eagerly', () => {
  assert.ok(
    indexCss.includes('@import "../packages/sdkwork-enterprise-admin-pc-shell/src/tokens.css";'),
    'src/index.css must import the shared shell tokens so the sign-in route resolves --ea-* variables',
  );
  for (const token of ['--ea-bg', '--ea-surface', '--ea-surface-soft', '--ea-sidebar', '--ea-text', '--ea-line', '--ea-line-strong']) {
    assert.equal(
      tokensCss.match(new RegExp(`${token}:`, 'gu'))?.length,
      2,
      `${token} must be declared for both light and dark modes in tokens.css`,
    );
  }
  assert.equal(
    shellCss.includes(':root {'),
    false,
    'the lazy shell stylesheet must not be the only owner of the shared theme tokens',
  );
});

test('dark-mode sign-in card, aside, and fields define elevated contrast surfaces', () => {
  const darkBlock = indexCss.match(/:root\[data-sdk-color-mode="dark"\] \.ea-auth-page \{([^}]*)\}/u);
  assert.ok(darkBlock, 'dark-mode .ea-auth-page variable block is missing');
  for (const variable of [
    '--ea-auth-card-bg',
    '--ea-auth-card-border',
    '--ea-auth-content-bg',
    '--ea-auth-aside-top',
    '--ea-auth-aside-bottom',
    '--ea-auth-field-bg',
  ]) {
    assert.ok(
      new RegExp(`${variable}:\\s*color-mix\\(in srgb, var\\(--ea-text\\)`, 'u').test(darkBlock[1]),
      `${variable} must derive an elevated contrast colour from the active background`,
    );
  }
  assert.ok(
    /background:\s*radial-gradient\([^;]*linear-gradient\(/u.test(darkBlock[1]),
    'dark-mode sign-in page itself must render a gradient backdrop instead of a flat black fill',
  );
  assert.ok(indexCss.includes('background: var(--ea-auth-card-bg) !important;'));
  assert.ok(indexCss.includes('border-color: var(--ea-auth-card-border) !important;'));
  assert.ok(indexCss.includes('background: var(--ea-auth-content-bg) !important;'));
});

test('sign-in appearance consumes the auth surface tokens', () => {
  assert.ok(authPage.includes("fieldBackgroundColor: 'var(--ea-auth-field-bg, var(--ea-surface-soft))'"));
  assert.ok(authPage.includes("contentBackgroundColor: 'var(--ea-auth-content-bg, var(--ea-surface))'"));
  assert.ok(authPage.includes("shellBackgroundColor: 'var(--ea-auth-card-bg, var(--ea-surface))'"));
  assert.ok(authPage.includes("shellBorderColor: 'var(--ea-auth-card-border, var(--ea-line))'"));
});
