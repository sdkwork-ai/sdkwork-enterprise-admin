import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const stylesSource = readFileSync(
  new URL('../src/styles.css', import.meta.url),
  'utf8',
);

test('tab labels never wrap onto a second line inside the tabs row', () => {
  assert.match(
    stylesSource,
    /\.ea-tab \{[^}]*white-space: nowrap;/us,
  );
});

test('commerce tabs scroll horizontally instead of wrapping or clipping at narrow widths', () => {
  assert.match(
    stylesSource,
    /\.ea-commerce-tabs \{[^}]*overflow-x: auto;[^}]*scrollbar-width: none;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-commerce-tabs::-webkit-scrollbar \{[^}]*display: none;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-commerce-tabs \.ea-tab \{[^}]*flex: 0 0 auto;/us,
  );
});

test('tabs actions sit in the right area of the tabs row instead of hugging the left', () => {
  assert.equal(stylesSource.match(/\.ea-tabs-actions \{/gu)?.length, 1);
  assert.match(
    stylesSource,
    /\.ea-tabs-actions \{[^}]*display: flex;[^}]*margin-left: auto;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-tabs-actions \{[^}]*justify-content: flex-end;/us,
  );
});
