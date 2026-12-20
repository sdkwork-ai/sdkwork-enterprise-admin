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

test('the member role transfer fills the remaining modal body height', () => {
  const body = declarations('.ea-role-settings-body');
  for (const declaration of ['display: flex', 'flex-direction: column', 'min-height: 0']) {
    assert.ok(body.includes(declaration), `.ea-role-settings-body must declare ${declaration}: ${body}`);
  }
  const transfer = declarations('.ea-role-settings-body .ea-transfer');
  for (const declaration of ['flex: 1 1 auto', 'min-height: 200px']) {
    assert.ok(transfer.includes(declaration), `.ea-role-settings-body .ea-transfer must declare ${declaration}: ${transfer}`);
  }
  for (const selector of ['.ea-role-settings-body .ea-transfer-list', '.ea-role-settings-body .ea-transfer-empty']) {
    const list = declarations(selector);
    for (const declaration of ['flex: 1 1 auto', 'min-height: 0']) {
      assert.ok(list.includes(declaration), `${selector} must declare ${declaration}: ${list}`);
    }
  }
  const list = declarations('.ea-role-settings-body .ea-transfer-list');
  assert.ok(list.includes('height: auto'), `.ea-role-settings-body .ea-transfer-list must not keep the fixed 260px height: ${list}`);
  const state = declarations('.ea-role-settings-body > .ea-role-settings-state');
  assert.ok(state.includes('flex: 1 1 auto'), `.ea-role-settings-state must fill the body while loading: ${state}`);
});

test('the shared transfer lists grow with their host instead of a fixed height', () => {
  const transferCss = readFileSync(new URL('../../sdkwork-enterprise-admin-pc-ui/src/transfer.css', import.meta.url), 'utf8');
  assert.ok(!transferCss.includes('height: 260px'), 'transfer lists must not pin a fixed 260px height');
  assert.ok(!transferCss.includes('height: 184px'), 'narrow transfer lists must not pin a fixed height');
  assert.ok(transferCss.includes('flex: 1 1 260px'), 'transfer lists keep 260px only as the natural-flow flex basis');
  assert.ok(transferCss.includes('flex-basis: 184px'), 'narrow transfer lists keep 184px only as the flex basis');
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
