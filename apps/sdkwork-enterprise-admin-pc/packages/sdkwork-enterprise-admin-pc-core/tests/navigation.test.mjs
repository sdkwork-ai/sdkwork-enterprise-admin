import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canonicalizeConsolePath,
  consoleModules,
  consoleNavigation,
  createConsolePath,
  createAgentEditorPath,
  createMemoryDetailPath,
  defaultConsolePage,
  isConsolePageId,
  parseConsolePath,
  parseConsoleRoute,
  resolveConsoleModule,
  resolveConsoleNavigation,
  resolveConsolePageId,
} from '../src/navigation.ts';

test('enterprise navigation exposes 17 groups and unique page routes', () => {
  const pages = consoleNavigation.flatMap((group) => group.children.map((entry) => entry.id));
  assert.equal(consoleNavigation.length, 17);
  assert.equal(pages.length, 51);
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
  // The suites route stays declared (menu-hidden only; see authorization.ts).
  assert.equal(parseConsolePath('/suites'), 'suites');
  assert.equal(isConsolePageId('suites'), true);
});

test('the published applications route is /apps and the old segment stays readable', () => {
  assert.equal(createConsolePath('apps'), '/apps');
  assert.equal(parseConsolePath('/apps'), 'apps');
  assert.equal(parseConsolePath('/apps?view=preview'), 'apps');
  // `/buddy-apps` predates the route-id rename; old links canonicalize to `apps`.
  assert.equal(parseConsolePath('/buddy-apps'), 'apps');
  assert.deepEqual(parseConsoleRoute('/buddy-apps'), { pageId: 'apps' });
  assert.equal(isConsolePageId('apps'), true);
  assert.equal(resolveConsolePageId('apps'), 'apps');
  assert.equal(resolveConsolePageId('buddy-apps'), 'apps');
  assert.equal(resolveConsolePageId('missing'), null);
  assert.equal(canonicalizeConsolePath('/buddy-apps'), '/apps');
  assert.equal(canonicalizeConsolePath('/buddy-apps?tab=preview'), '/apps?tab=preview');
  assert.equal(canonicalizeConsolePath('/apps'), '/apps');
  assert.equal(canonicalizeConsolePath('/agents/agent-1'), '/agents/agent-1');
  assert.equal(canonicalizeConsolePath('/missing'), '/missing');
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

test('memory detail routes preserve the space and memory ids', () => {
  const path = createMemoryDetailPath('mspace-1', 'mem-42');
  assert.equal(path, '/memories/mspace-1/mem-42');
  assert.deepEqual(parseConsoleRoute(path), { pageId: 'memories', memorySpaceId: 'mspace-1', memoryId: 'mem-42' });
  assert.deepEqual(parseConsoleRoute('/memories/mspace-1/mem-42?view=full'), { pageId: 'memories', memorySpaceId: 'mspace-1', memoryId: 'mem-42' });
  assert.deepEqual(parseConsoleRoute('/memories'), { pageId: 'memories' });
  assert.deepEqual(parseConsoleRoute('/memories/mspace-1'), { pageId: 'memories' });
  assert.deepEqual(parseConsoleRoute('/roles/mspace-1/mem-42'), { pageId: 'roles' });
  assert.equal(parseConsolePath(path), 'memories');
});

test('memory detail routes decode escaped ids and reject malformed escapes', () => {
  assert.deepEqual(parseConsoleRoute(createMemoryDetailPath('space/1', 'mem 42')), {
    pageId: 'memories',
    memorySpaceId: 'space/1',
    memoryId: 'mem 42',
  });
  assert.deepEqual(parseConsoleRoute('/memories/%E0%A4%A/mem-42'), { pageId: defaultConsolePage });
});

test('navigation resolution returns the owning group and item with locale-neutral fallback copy', () => {
  const resolved = resolveConsoleNavigation('connectors');
  assert.equal(resolved.group.id, 'ai-resources');
  assert.equal(resolved.item.label, 'Connector management');
  assert.equal(resolveConsoleNavigation('missing').item.id, defaultConsolePage);
});

test('automations are listed last in the AI resources group', () => {
  const group = consoleNavigation.find((entry) => entry.id === 'ai-resources');
  const pageIds = group?.children.map((entry) => entry.id) ?? [];
  assert.deepEqual(
    pageIds,
    ['models', 'skills', 'plugins', 'suites', 'experts', 'connectors', 'apps', 'knowledge-bases', 'memories', 'instructions', 'playbooks'],
  );
  // Application management sits directly below connectors, and custom
  // instructions sit directly above automations, in the AI resources menu.
  assert.equal(pageIds.indexOf('apps'), pageIds.indexOf('connectors') + 1);
  assert.equal(pageIds.indexOf('instructions'), pageIds.indexOf('playbooks') - 1);
});

test('the OAuth account center is split into separate official-account and mini-program menu pages', () => {
  assert.equal(createConsolePath('oauth-official-accounts'), '/oauth-official-accounts');
  assert.equal(createConsolePath('oauth-mini-program-accounts'), '/oauth-mini-program-accounts');
  assert.equal(parseConsolePath('/oauth-official-accounts'), 'oauth-official-accounts');
  assert.equal(parseConsolePath('/oauth-mini-program-accounts'), 'oauth-mini-program-accounts');
  assert.equal(isConsolePageId('oauth-official-accounts'), true);
  assert.equal(isConsolePageId('oauth-mini-program-accounts'), true);
  // The former combined route is a read-only alias landing on the former
  // default tab (official accounts); it is no longer a page id itself.
  assert.equal(isConsolePageId('oauth-accounts'), false);
  assert.equal(resolveConsolePageId('oauth-accounts'), 'oauth-official-accounts');
  assert.equal(parseConsolePath('/oauth-accounts'), 'oauth-official-accounts');
  assert.equal(canonicalizeConsolePath('/oauth-accounts'), '/oauth-official-accounts');
  assert.equal(canonicalizeConsolePath('/oauth-official-accounts'), '/oauth-official-accounts');
  assert.equal(canonicalizeConsolePath('/oauth-mini-program-accounts'), '/oauth-mini-program-accounts');
});

test('the development management group owns Deployed applications, the two OAuth account pages and Payment configuration', () => {
  const group = consoleNavigation.find((entry) => entry.id === 'development');
  assert.equal(group?.label, 'Development management');
  assert.deepEqual(group?.children.map((entry) => entry.id), ['app-center', 'oauth-official-accounts', 'oauth-mini-program-accounts', 'payment-config']);
  assert.equal(resolveConsoleNavigation('app-center').item.label, 'Deployed applications');
  assert.equal(resolveConsoleNavigation('payment-config').item.label, 'Payment configuration');
  assert.equal(resolveConsoleNavigation('app-center').group.id, 'development');
  assert.equal(resolveConsoleNavigation('oauth-official-accounts').group.id, 'development');
  assert.equal(resolveConsoleNavigation('oauth-mini-program-accounts').group.id, 'development');
  assert.equal(resolveConsoleNavigation('payment-config').group.id, 'development');
  assert.equal(resolveConsoleNavigation('payment-config').item.id, 'payment-config');

  const ordersGroup = consoleNavigation.find((entry) => entry.id === 'orders');
  assert.deepEqual(ordersGroup?.children.map((entry) => entry.id), ['orders', 'commerce']);
});

test('account navigation uses the organization and member product naming', () => {
  const resolved = resolveConsoleNavigation('accounts');
  assert.equal(resolved.group.label, 'Members & accounts');
  assert.equal(resolved.item.label, 'Organization & members');
  assert.equal(resolved.item.keywords.includes('organization'), true);
});

test('header modules currently expose home as the active workspace module', () => {
  assert.deepEqual(consoleModules.map((module) => module.id), ['home']);
  assert.equal(consoleModules[0]?.label, 'Home');
  assert.equal(consoleModules[0]?.landingPage, defaultConsolePage);
  assert.equal(resolveConsoleModule('appearance').id, 'home');
  assert.equal(resolveConsoleModule('missing').id, 'home');
});

test('canonical navigation defaults stay locale-neutral so catalogs own localized copy', () => {
  const han = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
  const labels = consoleNavigation.flatMap((group) => [
    group.label,
    ...group.children.flatMap((entry) => [entry.label, entry.description, ...entry.keywords]),
  ]);
  labels.push(consoleModules[0]?.label ?? '', consoleModules[0]?.description ?? '');
  assert.deepEqual(labels.filter((label) => han.test(label)), []);
});
