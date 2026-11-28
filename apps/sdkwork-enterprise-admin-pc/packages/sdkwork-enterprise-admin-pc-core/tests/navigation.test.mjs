import assert from 'node:assert/strict';
import test from 'node:test';

import {
  consoleModules,
  consoleNavigation,
  createConsoleHash,
  createAgentEditorHash,
  defaultConsolePage,
  isConsolePageId,
  parseConsoleHash,
  parseConsoleRoute,
  resolveConsoleModule,
  resolveConsoleNavigation,
} from '../src/navigation.ts';

test('enterprise navigation exposes 16 groups and unique page routes', () => {
  const pages = consoleNavigation.flatMap((group) => group.children.map((entry) => entry.id));
  assert.equal(consoleNavigation.length, 16);
  assert.equal(pages.length, 42);
  assert.equal(new Set(pages).size, pages.length);
  assert.equal(isConsolePageId('client-downloads'), true);
  assert.equal(isConsolePageId('appearance'), true);
  assert.equal(isConsolePageId('missing'), false);
});

test('hash routing is canonical and falls back to overview', () => {
  assert.equal(createConsoleHash('accounts'), '#/accounts');
  assert.equal(parseConsoleHash('#/accounts'), 'accounts');
  assert.equal(parseConsoleHash('#/models?view=grid'), 'models');
  assert.equal(parseConsoleHash(''), defaultConsolePage);
  assert.equal(parseConsoleHash('#/missing'), defaultConsolePage);
});

test('agent editor routes preserve the business agent id', () => {
  const agentId = 'agent.pc.research.123456789abc';
  const hash = createAgentEditorHash(agentId);
  assert.equal(hash, `#/agents/${agentId}`);
  assert.deepEqual(parseConsoleRoute(hash), { pageId: 'agents', agentId });
  assert.deepEqual(parseConsoleRoute('#/agents/agent.pc.research.123456789abc?view=config'), { pageId: 'agents', agentId });
  assert.deepEqual(parseConsoleRoute('#/agents'), { pageId: 'agents' });
  assert.deepEqual(parseConsoleRoute('#/roles/agent-1'), { pageId: 'roles' });
});

test('navigation resolution returns the owning group and item', () => {
  const resolved = resolveConsoleNavigation('connectors');
  assert.equal(resolved.group.id, 'ai-resources');
  assert.equal(resolved.item.label, '连接器管理');
  assert.equal(resolveConsoleNavigation('missing').item.id, defaultConsolePage);
});

test('account navigation uses the organization and member product naming', () => {
  const resolved = resolveConsoleNavigation('accounts');
  assert.equal(resolved.group.label, '成员与账号');
  assert.equal(resolved.item.label, '组织与成员');
  assert.equal(resolved.item.keywords.includes('组织'), true);
});

test('header modules currently expose home as the active workspace module', () => {
  assert.deepEqual(consoleModules.map((module) => module.id), ['home']);
  assert.equal(consoleModules[0]?.label, '首页');
  assert.equal(consoleModules[0]?.landingPage, defaultConsolePage);
  assert.equal(resolveConsoleModule('appearance').id, 'home');
  assert.equal(resolveConsoleModule('missing').id, 'home');
});
