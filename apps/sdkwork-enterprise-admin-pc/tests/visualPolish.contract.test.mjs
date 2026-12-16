import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Commercial visual baseline for the PC console.
 *
 * These are cascade invariants, not brittle pixel snapshots: the smallest
 * readable type floor, single-column grid tracks that cannot be widened by a
 * wide table's min-content, compact action rails, and mobile controls that
 * must remain reachable instead of clipping off the viewport.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_ROOT = path.join(APP_ROOT, 'packages');

const read = (file) => fs.readFileSync(file, 'utf8');

function listFiles(directory, predicate, collected = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'generated') continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) listFiles(full, predicate, collected);
    else if (predicate(full)) collected.push(full);
  }
  return collected;
}

const cssFiles = listFiles(PACKAGES_ROOT, (file) => file.endsWith('.css'));
const cssByName = new Map(cssFiles.map((file) => [file, read(file)]));
const allCss = [...cssByName.values()].join('\n');
const shellCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-shell', 'src', 'styles.css')) ?? '';
const skillsCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-skills', 'src', 'pages', 'skills.css')) ?? '';
const expertsCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-experts', 'src', 'pages', 'experts.css')) ?? '';
const applicationsCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-appstore', 'src', 'pages', 'applications.css')) ?? '';
const connectorPreviewCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-connectors', 'src', 'pages', 'connectors-preview.css')) ?? '';

test('console typography keeps functional copy at 11px or larger', () => {
  const belowFloor = [...allCss.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/gu)]
    .filter((match) => Number(match[1]) < 11)
    .map((match) => match[0]);
  // The appearance preview intentionally renders a miniature UI preview on a
  // 5/6px scale; no production page copy is allowed below the 11px floor.
  assert.deepEqual(belowFloor, ['font-size: 5px', 'font-size: 6px', 'font-size: 6px']);
});

test('single-column responsive grid tracks cannot be widened by min-content', () => {
  assert.equal(/grid-template-columns:\s*1fr\s*;/u.test(allCss), false, 'use minmax(0, 1fr) for a single-column grid track');
  assert.ok(shellCss.includes('.ea-overview-grid, .ea-overview-grid-bottom { grid-template-columns: minmax(0, 1fr); }'));
});

test('operation confirmations stay centered instead of pinned to a drawer edge', () => {
  assert.ok(shellCss.includes('.ea-overlay:has(> [role="alertdialog"]) { align-items: center; justify-content: center; padding: 20px; }'));
});

test('role list names stay on one line and use a compact action rail', () => {
  assert.ok(shellCss.includes('.ea-role-list-select .ea-member-identity strong,'));
  assert.ok(shellCss.includes('text-overflow: ellipsis; white-space: nowrap;'));
  assert.ok(shellCss.includes('.ea-role-list-actions { display: grid; flex: 0 0 auto; grid-template-columns: repeat(2, 24px);'));
  assert.ok(shellCss.includes('.ea-role-list-meta .ea-status-badge + .ea-status-badge { display: none; }'));
});

test('overview mobile chart controls and ranking cards keep explicit geometry', () => {
  const trendCss = cssByName.get(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-overview', 'src', 'components', 'overviewTrendChart.css')) ?? '';
  assert.ok(trendCss.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'));
  assert.ok(shellCss.includes('grid-template-areas: "rank model value" "rank bar value";'));
  assert.ok(shellCss.includes('.ea-ranking-value strong { white-space: nowrap; }'));
});

test('long mobile tab bars wrap instead of clipping later tabs or the primary action', () => {
  const mobileTabsRule = '.ea-tabs { flex-wrap: wrap; column-gap: 18px; row-gap: 2px; }';
  const mobileActionsRule = '.ea-tabs-actions { width: 100%; margin-left: 0; justify-content: flex-start; padding-bottom: 10px; }';
  const baseActionsIndex = shellCss.indexOf('.ea-tabs-actions { display: flex;');
  assert.ok(baseActionsIndex >= 0, 'base tab action rule is missing');
  assert.ok(shellCss.indexOf(mobileTabsRule) > baseActionsIndex, 'mobile tab wrapping must follow the base tab cascade');
  assert.ok(shellCss.indexOf(mobileActionsRule) > baseActionsIndex, 'mobile tab actions must follow the base tab cascade');
  assert.ok(shellCss.includes('.ea-pagination-controls { width: 100%; flex-wrap: wrap; justify-content: flex-start; gap: 8px 10px; }'));
  assert.ok(shellCss.includes('.ea-page-jump { width: auto; margin-left: auto; justify-content: flex-end; }'));
});

test('storefront and row-action trailing content keeps its intrinsic width', () => {
  assert.ok(skillsCss.includes('align-self: flex-start;'));
  const rowActionClasses = [
    'ea-agents-row-actions',
    'ea-connectors-row-actions',
    'ea-experts-row-actions',
    'ea-plugins-row-actions',
    'ea-skills-row-actions',
  ];
  for (const className of rowActionClasses) {
    const found = [...cssByName.entries()].some(([, source]) => (
      new RegExp(`(?:^|\\n)\\.${className} \\{ display: flex; flex-wrap: nowrap;`, 'u').test(source)
    ));
    assert.equal(found, true, `.${className} must keep row actions inline; tables scroll instead of stacking actions`);
  }
});

test('fill-page preview grids keep short card rows at the top instead of stretching cards', () => {
  assert.ok(
    shellCss.includes('.ea-fill-page .ea-skills-preview-grid, .ea-fill-page .ea-experts-preview-grid, .ea-fill-page .ea-plugins-preview-grid, .ea-fill-page .ea-applications-preview-grid { min-height: 0; flex: 1; overflow-y: auto; overscroll-behavior: contain; align-content: start; }'),
    'preview card grids must align rows to the top while remaining scrollable',
  );
});

test('mobile navigation does not render the desktop collapse handle over the logo', () => {
  assert.ok(
    shellCss.includes('.ea-collapse-button, .ea-app.is-collapsed .ea-collapse-button { display: none; }'),
    'the desktop sidebar collapse control must stay hidden on narrow screens',
  );
});

test('flat pagination rows stay horizontal on mobile while grouped pagination stacks', () => {
  const flatRule = '.ea-pagination:not(:has(.ea-pagination-controls, .ea-pagination-summary)) {';
  const flatIndex = shellCss.indexOf(flatRule);
  const mobileIndex = shellCss.indexOf('@media (max-width: 720px)');
  assert.ok(flatIndex > mobileIndex, 'the flat pagination rule belongs to the mobile block');
  assert.ok(shellCss.includes('flex-direction: row;\n    flex-wrap: wrap;'), 'flat pagination controls must fit on one wrapped row');
  assert.ok(shellCss.includes('.ea-pagination:not(:has(.ea-pagination-controls, .ea-pagination-summary)) > span:first-child { flex-basis: 100%; }'));
});

test('toolbar select fields can shrink to the panel width', () => {
  assert.ok(shellCss.includes('.ea-select-field { display: flex; min-width: 0; max-width: 100%;'), 'select wrappers must cap at the toolbar width');
  assert.ok(shellCss.includes('.ea-select-field select { min-width: 0; height: 100%;'), 'native selects must declare a shrinkable minimum');
});

test('catalogue cards clamp two-line titles and keep connector actions on their own row', () => {
  for (const [name, source] of [['experts', expertsCss], ['applications', applicationsCss]]) {
    assert.ok(source.includes('-webkit-line-clamp: 2;'), `${name} card names must allow a readable two-line title`);
    assert.ok(source.includes('display: -webkit-box;'), `${name} card names must use a line clamp container`);
  }
  assert.ok(connectorPreviewCss.includes('flex-wrap: wrap;'), 'connector cards must wrap their action row');
  assert.ok(connectorPreviewCss.includes('.ea-connectors-preview-actions {\n  display: flex;\n  width: 100%;'), 'connector actions must own the card width instead of squeezing the title');
  assert.ok(connectorPreviewCss.includes('.ea-connectors-preview-name {\n  min-width: 0;\n  flex: 0 1 auto;'), 'connector titles must be shrinkable inside the name row');
});
