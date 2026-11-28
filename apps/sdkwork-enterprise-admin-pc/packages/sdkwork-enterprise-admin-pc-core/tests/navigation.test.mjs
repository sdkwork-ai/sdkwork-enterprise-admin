import assert from 'node:assert/strict';
import test from 'node:test';

import {
  consoleNavigation,
  createConsoleHash,
  defaultConsolePage,
  isConsolePageId,
  parseConsoleHash,
  resolveConsoleNavigation,
} from '../src/navigation.ts';

test('enterprise navigation exposes 16 groups and unique page routes', () => {
  const pages = consoleNavigation.flatMap((group) => group.children.map((entry) => entry.id));
  assert.equal(consoleNavigation.length, 16);
  assert.equal(pages.length, 41);
  assert.equal(new Set(pages).size, pages.length);
  assert.equal(isConsolePageId('client-downloads'), true);
  assert.equal(isConsolePageId('missing'), false);
});

test('hash routing is canonical and falls back to overview', () => {
  assert.equal(createConsoleHash('accounts'), '#/accounts');
  assert.equal(parseConsoleHash('#/accounts'), 'accounts');
  assert.equal(parseConsoleHash('#/models?view=grid'), 'models');
  assert.equal(parseConsoleHash(''), defaultConsolePage);
  assert.equal(parseConsoleHash('#/missing'), defaultConsolePage);
});

test('navigation resolution returns the owning group and item', () => {
  const resolved = resolveConsoleNavigation('connectors');
  assert.equal(resolved.group.id, 'ai-resources');
  assert.equal(resolved.item.label, '连接器管理');
  assert.equal(resolveConsoleNavigation('missing').item.id, defaultConsolePage);
});
