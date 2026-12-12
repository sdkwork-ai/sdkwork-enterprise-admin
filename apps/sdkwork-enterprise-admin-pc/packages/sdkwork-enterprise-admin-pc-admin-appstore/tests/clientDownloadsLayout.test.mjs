import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pageSource = readFileSync(
  new URL('../src/pages/AdminClientDownloadsPage.tsx', import.meta.url),
  'utf8',
);
const stylesSource = readFileSync(
  new URL('../src/pages/clientDownloads.css', import.meta.url),
  'utf8',
);

test('client-downloads page loads its scoped layout stylesheet', () => {
  assert.match(pageSource, /import '\.\/clientDownloads\.css';/u);
  assert.match(pageSource, /ea-page-stack ea-client-downloads-page/u);
});

test('panel headings inside the flush table panel carry their own padding', () => {
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table-panel > \.ea-panel-heading \{[^}]*padding: 18px 18px 0;/us,
  );
});

test('the four toolbar search fields share a row instead of fixing 260px each', () => {
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table-toolbar \.ea-search-field \{[^}]*flex: 1 1 160px;[^}]*min-width: 0;/us,
  );
});

test('long identifiers wrap in cells while headers and actions stay on one line', () => {
  assert.match(stylesSource, /\.ea-client-downloads-page \.ea-table,\s*\.ea-client-downloads-drawer \.ea-table \{[^}]*white-space: normal;/us);
  assert.match(stylesSource, /overflow-wrap: anywhere;/u);
  assert.match(stylesSource, /\.ea-action-cell \{[^}]*white-space: nowrap;/us);
});

test('drawers use the wide client-downloads surface and wrap long tokens', () => {
  assert.equal(pageSource.match(/ea-drawer ea-client-downloads-drawer/gu)?.length, 2);
  assert.match(stylesSource, /\.ea-drawer\.ea-client-downloads-drawer \{[^}]*width: min\(880px, 100%\);/us);
  assert.match(stylesSource, /\.ea-client-downloads-drawer \.ea-table \{[^}]*min-width: 720px;/us);
  assert.match(stylesSource, /\.ea-client-downloads-checksum-cell \{[^}]*max-width: 220px;/us);
  assert.match(pageSource, /ea-client-downloads-checksum-cell/u);
  assert.match(pageSource, /ea-text-button ea-client-downloads-download-url/u);
  assert.match(stylesSource, /\.ea-client-downloads-download-url \{[^}]*overflow-wrap: anywhere;/us);
});
