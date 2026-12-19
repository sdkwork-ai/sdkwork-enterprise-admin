import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(styles);
  assert.ok(match !== null, `missing CSS rule: ${selector}`);
  return match[1].replace(/\s+/gu, ' ');
}

test('role configuration and template libraries are centered 80 percent viewport modals', () => {
  const roleOverlay = declarations('.ea-overlay:has(> .ea-modal.ea-role-settings-modal)');
  assert.ok(roleOverlay.includes('align-items: center'));
  assert.ok(roleOverlay.includes('justify-content: center'));
  const departmentOverlay = declarations('.ea-overlay:has(> .ea-dept-template-modal)');
  assert.ok(departmentOverlay.includes('align-items: center'));
  assert.ok(departmentOverlay.includes('justify-content: center'));

  for (const selector of ['.ea-modal.ea-role-settings-modal, .ea-modal.ea-role-template-dialog', '.ea-modal.ea-dept-template-modal']) {
    const modal = declarations(selector);
    for (const size of ['width: 80vw', 'height: 80vh', 'height: 80dvh', 'max-height: 80vh', 'max-height: 80dvh', 'align-self: center']) {
      assert.ok(modal.includes(size), `${selector} must declare ${size}: ${modal}`);
    }
  }
});

test('template libraries stack their catalog and preview above the narrow breakpoint', () => {
  const baseIndex = styles.indexOf('.ea-dept-template-layout { display: grid;');
  assert.ok(baseIndex >= 0, 'missing two-pane template layout');
  const mediaIndex = styles.indexOf('@media (max-width: 900px) {', baseIndex);
  assert.ok(mediaIndex >= 0, 'missing narrow template breakpoint after the base rule');
  const start = styles.indexOf('{', mediaIndex) + 1;
  let depth = 1;
  let end = start;
  while (end < styles.length && depth > 0) {
    if (styles[end] === '{') depth += 1;
    if (styles[end] === '}') depth -= 1;
    end += 1;
  }
  const narrow = styles.slice(start, end - 1);
  assert.ok(narrow.includes('.ea-dept-template-layout'), 'missing stacked template layout after the base rule');
  assert.ok(narrow.includes('grid-template-columns: minmax(0, 1fr)'));
  assert.ok(narrow.includes('grid-template-rows: none'));
  assert.ok(narrow.includes('flex: 0 0 auto'));
});
