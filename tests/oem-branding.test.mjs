import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  OEM_BRAND_LOGO_URL,
  createOemBrandingVitePlugin,
  resolveOemBranding,
  validateOemBrandingSet,
} from '../tools/oem-branding.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('aidaxuesheng exposes the copied AI学伴 mark as its OEM logo', () => {
  const branding = resolveOemBranding(root, 'aidaxuesheng');
  assert.ok(branding, 'aidaxuesheng declares branding.json');
  assert.equal(branding.logoUrl, OEM_BRAND_LOGO_URL);
  const digest = createHash('sha256').update(branding.logoBytes).digest('hex');
  assert.equal(
    digest,
    'f6ac40528ddc766c53a06c4afb33ab8e72a3733ec39481c9cb058db9b940381a',
    'the aidaxuesheng logo is the sdkwork-daxuedazi web favicon copied verbatim',
  );
});

test('bindings without a logo declaration keep the default console mark', () => {
  assert.equal(resolveOemBranding(root, 'sdkwork'), null);
  assert.equal(resolveOemBranding(root, ''), null);
  assert.throws(() => resolveOemBranding(root, '../sdkwork'), /Invalid OEM key/u);
});

test('the OEM branding set covers every declared catalog binding', () => {
  const results = validateOemBrandingSet(root);
  assert.deepEqual(results.map((result) => result.oem).sort(), ['aidaxuesheng', 'birdcoder', 'sdkwork']);
  const aidaxuesheng = results.find((result) => result.oem === 'aidaxuesheng');
  assert.equal(aidaxuesheng?.logoUrl, OEM_BRAND_LOGO_URL);
  const sdkwork = results.find((result) => result.oem === 'sdkwork');
  assert.equal(sdkwork?.logoUrl, null);
});

test('the Vite plugin emits, serves and advertises the selected OEM logo only', () => {
  const plugin = createOemBrandingVitePlugin({ rootDir: root, oemKey: 'aidaxuesheng' });
  assert.equal(plugin.resolveId('virtual:oem-branding'), '\0virtual:oem-branding');
  assert.equal(plugin.resolveId('some-other-module'), null);
  assert.match(String(plugin.load('\0virtual:oem-branding')), /brandLogoUrl = "\/brand\/logo\.png"/u);

  const emitted = [];
  plugin.generateBundle.call({ emitFile: (file) => emitted.push(file) });
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].type, 'asset');
  assert.equal(emitted[0].fileName, 'brand/logo.png');
  assert.ok(Buffer.isBuffer(emitted[0].source));

  const html = plugin.transformIndexHtml('<html><head></head><body></body></html>');
  assert.match(html, /<link rel="icon" type="image\/png" href="\/brand\/logo\.png" \/>/u);
  assert.equal(
    plugin.transformIndexHtml(html),
    html,
    'the favicon link is injected once',
  );

  const fallback = createOemBrandingVitePlugin({ rootDir: root, oemKey: 'sdkwork' });
  assert.match(String(fallback.load('\0virtual:oem-branding')), /brandLogoUrl = undefined/u);
  const fallbackEmitted = [];
  fallback.generateBundle.call({ emitFile: (file) => fallbackEmitted.push(file) });
  assert.equal(fallbackEmitted.length, 0);
  assert.equal(
    fallback.transformIndexHtml('<html><head></head></html>'),
    '<html><head></head></html>',
  );
});
