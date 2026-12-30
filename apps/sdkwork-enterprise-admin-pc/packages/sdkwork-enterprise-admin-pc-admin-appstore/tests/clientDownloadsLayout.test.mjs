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
  assert.match(pageSource, /ea-client-downloads-hero/u);
  assert.match(pageSource, /ea-client-downloads-artifact-grid/u);
});

test('client-downloads keeps the shared scrolling pane instead of clipping a fill-page', () => {
  // The page stacks hero, catalog, versions and management sections; it must
  // scroll through .ea-content rather than clip under the fill-page contract.
  assert.doesNotMatch(pageSource, /ea-client-downloads-page ea-fill-page/u);
});

test('the download-first hero and installer cards keep responsive layout rules', () => {
  assert.match(
    stylesSource,
    /\.ea-client-downloads-hero \{[^}]*display: flex;[^}]*flex-wrap: wrap;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-client-downloads-artifact-grid \{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(250px, 1fr\)\);/us,
  );
  assert.match(
    stylesSource,
    /@media \(max-width: 720px\) \{.*\.ea-client-downloads-artifact-grid \{[^}]*grid-template-columns: minmax\(0, 1fr\);/us,
  );
  assert.match(
    stylesSource,
    /\.ea-client-downloads-artifact\.is-recommended \{[^}]*border-color:/us,
  );
});

test('management panels inside the flush table panel carry heading padding and flexible search fields', () => {
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table-panel > \.ea-panel-heading \{[^}]*padding: 18px 18px 0;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table-toolbar \.ea-search-field \{[^}]*flex: 1 1 160px;[^}]*min-width: 0;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table \{[^}]*white-space: normal;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-client-downloads-page \.ea-table \.ea-action-cell \{[^}]*white-space: nowrap;/us,
  );
});

test('both detail drawers use the wide client-downloads surface and wrap long tokens', () => {
  assert.equal(pageSource.match(/ea-drawer ea-client-downloads-drawer/gu)?.length, 2);
  assert.match(
    stylesSource,
    /\.ea-drawer\.ea-client-downloads-drawer \{[^}]*width: min\(760px, 100%\);/us,
  );
  assert.match(pageSource, /ea-client-downloads-download-url/u);
  assert.match(
    stylesSource,
    /\.ea-client-downloads-download-url \{[^}]*overflow-wrap: anywhere;/us,
  );
  assert.match(pageSource, /ea-client-downloads-file-details/u);
  assert.match(
    stylesSource,
    /\.ea-client-downloads-file-details code \{[^}]*overflow-wrap: anywhere;/us,
  );
  assert.match(stylesSource, /\.ea-client-downloads-tech-details/u);
});

test('administrator tables keep readable minimum widths and scroll inside the table scrollport', () => {
  assert.match(stylesSource, /\.ea-client-downloads-releases-table \{ min-width: 860px; \}/u);
  assert.match(stylesSource, /\.ea-client-downloads-market-table \{ min-width: 940px; \}/u);
});
