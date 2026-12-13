import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Table adaptivity contract.
 *
 * Every data table in the PC console renders inside `.ea-table-scroll`, declares
 * a table family class whose CSS pins the width below which its columns stop
 * being readable, and inherits the shared density breakpoints from the shell
 * baseline. The standard is recorded in
 * `docs/engineering/reviews/REVIEW-20261213-enterprise-admin-table-adaptive.md`.
 *
 * A table nested inside a split pane may instead keep the pane width, so the
 * family floor is a reading width rather than a guaranteed page width; the
 * shell removes it below 720px, where no panel is wide enough for it.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_ROOT = path.join(APP_ROOT, 'packages');
const SHELL_STYLES = path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-shell', 'src', 'styles.css');

/** Visually hidden data tables (chart fallbacks) are not scroll regions. */
const NON_SCROLL_TABLES = new Set(['ea-sr-only']);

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

const tsxFiles = listFiles(PACKAGES_ROOT, (file) => file.endsWith('.tsx'));
const cssFiles = listFiles(PACKAGES_ROOT, (file) => file.endsWith('.css'));
const cssSources = cssFiles.map((file) => read(file)).join('\n');

const tagPattern = /<\/div>|<div\b[^>]*\/>|<div\b[^>]*>|<table\b[^>]*>/gu;

/** Collect every rendered table with its source span, wrapper state, and classes. */
function collectTables() {
  const tables = [];
  for (const file of tsxFiles) {
    const source = read(file);
    const stack = [];
    let line = 1;
    let cursor = 0;
    for (const match of source.matchAll(tagPattern)) {
      line += source.slice(cursor, match.index).split('\n').length - 1;
      cursor = match.index;
      const tag = match[0];
      if (tag.startsWith('</div>')) {
        stack.pop();
        continue;
      }
      if (tag.startsWith('<div')) {
        stack.push(/ea-table-scroll/u.test(tag) ? 'scroll' : 'div');
        continue;
      }
      const rest = source.slice(match.index);
      const headEnd = rest.search(/<\/thead>|<\/table>/u);
      const head = headEnd === -1 ? rest.slice(0, 2000) : rest.slice(0, headEnd);
      tables.push({
        file: path.relative(APP_ROOT, file),
        line,
        className: (tag.match(/className="([^"]*)"/u) ?? [, ''])[1],
        wrapped: stack.includes('scroll'),
        headerCells: (head.match(/<th\b/gu) ?? []).length,
      });
    }
  }
  return tables;
}

const tables = collectTables();

function tableClasses(table) {
  return table.className.split(/\s+/u).filter(Boolean);
}

function declaresWidth(className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return new RegExp(`\\.${escaped}\\s*\\{[^}]*min-width:`, 'u').test(cssSources);
}

test('every data table renders inside its own ea-table-scroll port', () => {
  const failures = tables
    .filter((table) => !NON_SCROLL_TABLES.has(table.className.trim()))
    .filter((table) => !table.wrapped)
    .map((table) => `${table.file}:${table.line} [${table.className}]`);
  assert.deepEqual(failures, [], 'tables outside .ea-table-scroll overflow the console page instead of scrolling inside their panel');
  assert.ok(tables.length > 0, 'the table scan found no tables; the scan root or markup convention changed');
});

test('every multi-column table declares a family width rule', () => {
  const failures = [];
  for (const table of tables) {
    if (NON_SCROLL_TABLES.has(table.className.trim())) continue;
    if (table.headerCells < 3) continue;
    const specific = tableClasses(table).filter((value) => value !== 'ea-table');
    if (specific.length === 0) {
      failures.push(`${table.file}:${table.line} declares no table family class`);
      continue;
    }
    if (!specific.some(declaresWidth)) {
      failures.push(`${table.file}:${table.line} [${specific.join(' ')}] has no min-width rule`);
    }
  }
  assert.deepEqual(failures, [], 'a multi-column table without a family width squashes its columns on a narrow panel');
});

test('shell baseline keeps the table scrollport inside its panel', () => {
  const styles = read(SHELL_STYLES);
  const scrollRule = styles.match(/\.ea-table-scroll \{[^}]*\}/u)?.[0] ?? '';
  assert.match(scrollRule, /width: 100%;/u);
  assert.match(scrollRule, /max-width: 100%;/u);
  assert.match(scrollRule, /min-width: 0;/u, 'a scrollport that can grow past its panel turns one wide table into page overflow');
  assert.match(scrollRule, /overflow-x: auto;/u);
  assert.match(scrollRule, /overscroll-behavior-x: contain;/u);
  assert.match(styles, /\.ea-table \{[^}]*width: 100%;[^}]*white-space: nowrap;/u);
  assert.match(styles, /\.ea-table-panel \{[^}]*min-width: 0;/u);
});

test('shell baseline adapts table density at every console breakpoint', () => {
  const styles = read(SHELL_STYLES);
  const blocks = [...styles.matchAll(/@media \(max-width: (\d+)px\) \{[\s\S]*?\n\}/gu)];
  for (const breakpoint of [1180, 920, 720, 520]) {
    const block = blocks
      .filter((match) => Number(match[1]) === breakpoint)
      .map((match) => match[0])
      .find((source) => /\.ea-table (?:th|td)/u.test(source)) ?? '';
    assert.match(block, /\.ea-table (?:th|td)/u, `missing table density rule at ${breakpoint}px`);
  }
  assert.match(styles, /@media \(max-width: 720px\) \{[\s\S]*?\.ea-table-scroll > table\.ea-table \{ min-width: 0; \}/u);
  assert.match(styles, /\.ea-table \.ea-cell-wrap \{ white-space: normal; overflow-wrap: anywhere; \}/u);
  assert.match(styles, /\.ea-content \{[^}]*overflow-x: hidden;/u, 'the page pane must clip, and the table scrollport owns the overflow');
});

test('table family widths stay on the shared density scale', () => {
  const scale = new Set([430, 480, 520, 620, 700, 720, 780, 860, 940, 1040]);
  const widths = [...cssSources.matchAll(/\.(ea-[a-z0-9-]+-table)\s*\{[^}]*min-width:\s*(\d+)px/gu)];
  const offScale = widths
    .filter(([, , value]) => !scale.has(Number(value)))
    .map(([, selector, value]) => `${selector} ${value}px`);
  assert.deepEqual(offScale, [], 'a table width outside the shared scale breaks the aligned column density');
  assert.ok(widths.length >= tables.length - 8, 'fewer family width rules than wide tables; a table lost its alignment rule');
});
