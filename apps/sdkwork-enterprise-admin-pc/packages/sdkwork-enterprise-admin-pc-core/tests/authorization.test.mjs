import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createConsoleAuthorizationProjection,
  filterAuthorizedConsoleNavigation,
  isConsolePageAuthorized,
  permissionMatches,
} from '../src/authorization.ts';
import { consoleNavigation } from '../src/navigation.ts';

const projection = (...permissionScopes) => createConsoleAuthorizationProjection('test', permissionScopes);

test('permission matching mirrors the IAM wildcard grammar without prefix leakage', () => {
  assert.equal(permissionMatches('iam.roles.read', 'iam.roles.read'), true);
  assert.equal(permissionMatches(' IAM.ROLES.READ ', 'iam.roles.read'), true);
  assert.equal(permissionMatches('*', 'iam.roles.read'), true);
  assert.equal(permissionMatches('iam.*', 'iam.roles.read'), true);
  assert.equal(permissionMatches('iam.roles.*', 'iam.roles.read'), true);
  assert.equal(permissionMatches('*.read', 'iam.roles.read'), true);
  assert.equal(permissionMatches('iam.roles', 'iam.roles.read'), false);
  assert.equal(permissionMatches('iam.roles.read', 'iam.roles.update'), false);
  assert.equal(permissionMatches('iam.*.read', 'iam.roles.read'), false);
  assert.equal(permissionMatches('', 'iam.roles.read'), false);
});

test('page projection fails closed without a session projection or permissions', () => {
  assert.equal(isConsolePageAuthorized(null, 'roles'), false);
  assert.equal(isConsolePageAuthorized(null, 'workspace'), false);
  assert.deepEqual(filterAuthorizedConsoleNavigation(consoleNavigation, null), []);
  const empty = projection();
  for (const group of consoleNavigation) {
    for (const page of group.children) assert.equal(isConsolePageAuthorized(empty, page.id), false, page.id);
  }
});

test('agent expert and usage pages require the API-authoritative ai.agents.read permission', () => {
  const allowed = projection('ai.agents.read');
  for (const pageId of [
    'experts',
    'member-usage',
    'organization-usage',
    'application-usage',
    'usage-details',
    'analytics',
    'analytics-details',
  ]) {
    assert.equal(isConsolePageAuthorized(allowed, pageId), true, pageId);
  }
  assert.equal(isConsolePageAuthorized(projection('agent.business.list'), 'experts'), false);
  assert.equal(isConsolePageAuthorized(projection('agent.business.list'), 'analytics'), false);
  assert.equal(isConsolePageAuthorized(projection('agent.business.list'), 'agents'), true);
  assert.equal(isConsolePageAuthorized(projection('agent.business.session.list'), 'conversation-logs'), true);
});

test('memories navigation requires both space and record read permissions', () => {
  assert.equal(isConsolePageAuthorized(projection('memory.backend.spaces.read'), 'memories'), false);
  assert.equal(isConsolePageAuthorized(projection('memory.backend.records.read'), 'memories'), false);
  assert.equal(
    isConsolePageAuthorized(projection('memory.backend.spaces.read', 'memory.backend.records.read'), 'memories'),
    true,
  );
});

test('account-value read permission exposes the commerce review workspace', () => {
  assert.equal(isConsolePageAuthorized(projection('commerce.accountValue.read'), 'commerce'), true);
  assert.equal(isConsolePageAuthorized(projection('commerce.accountValue.review'), 'commerce'), false);
});

test('navigation and command surfaces share the same authorized page projection', () => {
  const groups = filterAuthorizedConsoleNavigation(consoleNavigation, projection('iam:self', 'iam.roles.read'));
  const pages = groups.flatMap((group) => group.children.map((entry) => entry.id));
  assert.equal(pages.includes('workspace'), true);
  assert.equal(pages.includes('roles'), true);
  assert.equal(pages.includes('models'), false);
  assert.equal(pages.includes('analytics'), false);
});
