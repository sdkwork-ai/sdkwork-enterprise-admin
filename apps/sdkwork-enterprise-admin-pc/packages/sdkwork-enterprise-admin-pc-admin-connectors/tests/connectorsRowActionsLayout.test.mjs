import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pageSource = readFileSync(
  new URL('../src/pages/AdminConnectorsPage.tsx', import.meta.url),
  'utf8',
);
const stylesSource = readFileSync(
  new URL('../src/pages/connectors.css', import.meta.url),
  'utf8',
);
const tableSources = ['ServerTable.tsx', 'ConnectorTable.tsx', 'CategoriesPanel.tsx'].map(
  (name) => readFileSync(new URL(`../src/components/${name}`, import.meta.url), 'utf8'),
);

test('connectors page loads its scoped layout stylesheet', () => {
  assert.match(pageSource, /import '\.\/connectors\.css';/u);
});

test('every connectors table row-actions container is defined in the page stylesheet', () => {
  for (const source of tableSources) {
    assert.match(source, /ea-connectors-row-actions/u);
  }
  assert.match(
    stylesSource,
    /\.ea-connectors-row-actions \{[^}]*display: flex;[^}]*flex-wrap: nowrap;[^}]*justify-content: flex-end;[^}]*gap: 4px 12px;/us,
  );
});

test('row-action buttons rely on the flex gap alone and show a disabled state', () => {
  assert.match(stylesSource, /\.ea-connectors-row-actions button \{[^}]*margin-left: 0;/us);
  assert.match(stylesSource, /\.ea-connectors-row-actions button:disabled \{[^}]*opacity: 0\.45;/us);
});
