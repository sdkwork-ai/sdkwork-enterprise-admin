import assert from 'node:assert/strict';
import test from 'node:test';

import {
  consoleModules,
  consoleNavigation,
  createConsolePath,
  createAgentEditorPath,
  defaultConsolePage,
  isConsolePageId,
  parseConsolePath,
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

test('history routing is canonical and falls back to overview', () => {
  assert.equal(createConsolePath('accounts'), '/accounts');
  assert.equal(parseConsolePath('/accounts'), 'accounts');
  assert.equal(parseConsolePath('/models?view=grid'), 'models');
  assert.equal(parseConsolePath('/'), defaultConsolePage);
  assert.equal(parseConsolePath(''), defaultConsolePage);
  assert.equal(parseConsolePath('/missing'), defaultConsolePage);
});

test('legacy hash routes remain readable alongside canonical pathname routes', () => {
  assert.equal(createConsolePath('roles'), '/roles');
  assert.equal(parseConsolePath('/#/roles'), 'roles');
  assert.deepEqual(parseConsoleRoute('/#/agents/agent.pc.research.123456789abc?view=config'), {
    pageId: 'agents',
    agentId: 'agent.pc.research.123456789abc',
  });
  assert.equal(parseConsolePath('/#/missing'), defaultConsolePage);
});

test('agent editor routes preserve the business agent id', () => {
  const agentId = 'agent.pc.research.123456789abc';
  const path = createAgentEditorPath(agentId);
  assert.equal(path, `/agents/${agentId}`);
  assert.deepEqual(parseConsoleRoute(path), { pageId: 'agents', agentId });
  assert.deepEqual(parseConsoleRoute('/agents/agent.pc.research.123456789abc?view=config'), { pageId: 'agents', agentId });
  assert.deepEqual(parseConsoleRoute('/agents'), { pageId: 'agents' });
  assert.deepEqual(parseConsoleRoute('/roles/agent-1'), { pageId: 'roles' });
});

test('agent editor routes decode escaped ids and reject malformed escapes', () => {
  assert.deepEqual(parseConsoleRoute(createAgentEditorPath('agent/research 1')), {
    pageId: 'agents',
    agentId: 'agent/research 1',
  });
  assert.deepEqual(parseConsoleRoute('/agents/%E0%A4%A'), { pageId: defaultConsolePage });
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
