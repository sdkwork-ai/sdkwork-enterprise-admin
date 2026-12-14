import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Page spacing contract.
 *
 * `.ea-content` owns the single uniform page inset (32px sides / 16px top,
 * 16px sides under 720px) and `.ea-table-panel` is padding-less by design,
 * so every page surface must follow two rules:
 *
 * 1. A page root (`ea-*-page` / editor roots rendered directly under
 *    `.ea-content`) never adds its own padding or margin; an asymmetric
 *    extra (the former agents/conversation-logs `padding-right`) shortens
 *    one edge against every other page.
 * 2. Text placed directly inside `.ea-table-panel` (the manage-tab intro
 *    lines) carries its own 16px/18px inset, mirroring
 *    `.ea-skills-manage-intro`; otherwise the first glyphs hug the panel
 *    border. Preview catalogs rendered inside a padded panel body must not
 *    stack a second side padding on top of the panel-body inset.
 * 3. Messages leading a drawer/modal body clear the first field by the
 *    18px form rhythm, and a confirm dialog carrying a full drawer
 *    header/form does not stack dialog padding under header/body padding.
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

const cssByFile = new Map(listFiles(PACKAGES_ROOT, (file) => file.endsWith('.css')).map((file) => [file, read(file)]));
const allCss = [...cssByFile.values()].join('\n');
const cssFor = (pkg, file) => read(path.join(PACKAGES_ROOT, pkg, 'src', file));

/** Declarations of one simple selector, whitespace-normalized. */
function ruleBody(source, selectorPattern) {
  const match = new RegExp(`${selectorPattern}\\s*\\{([^}]*)\\}`, 'u').exec(source);
  return match === null ? null : match[1].replace(/\s+/gu, ' ').trim();
}

test('page roots carry no padding or margin of their own', () => {
  for (const rootClass of ['ea-agents-page', 'ea-agents-editor', 'ea-conversation-logs-page']) {
    assert.equal(
      ruleBody(allCss, `\\.${rootClass}`),
      null,
      `.${rootClass} must not define spacing; .ea-content owns the page inset`,
    );
  }
});

test('every manage-intro line has a style rule', () => {
  const tsxSources = listFiles(PACKAGES_ROOT, (file) => file.endsWith('.tsx')).map((file) => read(file));
  const used = new Set();
  for (const source of tsxSources) {
    for (const match of source.matchAll(/className="ea-[a-z0-9-]*manage-intro"/gu)) {
      used.add(match[0].slice('className="'.length, -1));
    }
  }
  assert.ok(used.size >= 5, 'expected the manage-intro family across AI pages');
  for (const className of used) {
    assert.notEqual(ruleBody(allCss, `\\.${className}`), null, `.${className} is used but never styled`);
  }
});

test('manage-tab intros inside the padding-less table panel carry their own inset', () => {
  const cases = [
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', 'ea-plugins-manage-intro'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', 'ea-experts-manage-intro'],
    ['sdkwork-enterprise-admin-pc-admin-appstore', 'pages/applications.css', 'ea-applications-manage-intro'],
  ];
  for (const [pkg, file, className] of cases) {
    const body = ruleBody(cssFor(pkg, file), `\\.ea-table-panel > \\.${className}`);
    assert.ok(body !== null && body.includes('padding: 16px 18px 0'), `${pkg}: direct-child intro inset missing`);
  }
  const connectors = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-connectors', 'pages/connectors.css'),
    '\\.ea-connectors-manage-intro',
  );
  assert.ok(connectors !== null && connectors.includes('padding: 16px 18px 0'), 'connectors intro inset missing');
  const skills = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-skills', 'pages/skills.css'),
    '\\.ea-skills-manage-intro',
  );
  assert.ok(skills !== null && skills.includes('padding: 16px 18px 0'), 'skills intro inset regressed');
});

test('experts preview catalog does not stack side padding on the panel body', () => {
  const body = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css'),
    '\\.ea-experts-preview-catalog',
  );
  assert.ok(body !== null, 'experts preview catalog rule missing');
  assert.ok(body.includes('padding: 8px 0 32px'), `unexpected experts preview padding: ${body}`);
});

test('drawer and modal body messages clear the first field by the form rhythm', () => {
  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const body = ruleBody(shell, '\\.ea-drawer-body > \\.ea-message, \\.ea-modal-body > \\.ea-message');
  assert.ok(body !== null && body.includes('margin-bottom: 18px'), 'drawer-body message rhythm missing');
});

test('a confirm dialog carrying a drawer header does not double its padding', () => {
  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const body = ruleBody(shell, '\\.ea-confirm-dialog:has\\(> \\.ea-drawer-header\\)');
  assert.ok(body !== null && body.includes('padding: 0'), 'confirm-dialog drawer-header inset guard missing');
});
