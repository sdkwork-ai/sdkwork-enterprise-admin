import assert from 'node:assert/strict';
import test from 'node:test';

import { readFileSync } from 'node:fs';

import {
  consoleCapabilityPermissionCodes,
  CONSOLE_MENU_HIDDEN_PAGE_IDS,
  consolePageAuthorization,
  createConsoleAuthorizationProjection,
  DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY,
  filterAuthorizedConsoleNavigation,
  isConsolePageAuthorized,
  mergeConsoleMenuVisibilityPolicies,
  normalizeConsoleMenuVisibilityPolicy,
  permissionMatches,
  resolveConsoleNavigationVisibility,
  resolveConsolePageAccess,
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
  assert.equal(isConsolePageAuthorized(projection('agent.business.session.list'), 'session-management'), true);
});

test('memories navigation requires both space and record read permissions', () => {
  assert.equal(isConsolePageAuthorized(projection('memory.backend.spaces.read'), 'memories'), false);
  assert.equal(isConsolePageAuthorized(projection('memory.backend.records.read'), 'memories'), false);
  assert.equal(
    isConsolePageAuthorized(projection('memory.backend.spaces.read', 'memory.backend.records.read'), 'memories'),
    true,
  );
});

test('knowledge-bases accepts the enterprise read permission or the platform manage permission', () => {
  assert.equal(isConsolePageAuthorized(projection('knowledge.spaces.read'), 'knowledge-bases'), true);
  assert.equal(isConsolePageAuthorized(projection('knowledge.platform.manage'), 'knowledge-bases'), true);
  assert.equal(isConsolePageAuthorized(projection('knowledge.spaces.write'), 'knowledge-bases'), false);
});

test('account-value read permission exposes the commerce review workspace', () => {
  assert.equal(isConsolePageAuthorized(projection('commerce.accountValue.read'), 'commerce'), true);
  assert.equal(isConsolePageAuthorized(projection('commerce.accountValue.review'), 'commerce'), false);
});

test('every dotted page permission exists in the reviewed IAM catalog snapshot', () => {
  const snapshot = JSON.parse(readFileSync(new URL('./permissionCatalogSnapshot.json', import.meta.url), 'utf8'));
  const catalogCodes = new Set(snapshot.permissions.map((entry) => entry.code));
  const snapshotCodes = [];
  for (const entry of snapshot.permissions) {
    assert.equal(typeof entry.code, 'string');
    assert.equal(typeof entry.source, 'string');
    snapshotCodes.push(entry.code);
  }
  assert.equal(new Set(snapshotCodes).size, snapshotCodes.length, 'snapshot codes must be unique');

  const requiredCodes = new Set();
  for (const requirement of Object.values(consolePageAuthorization)) {
    for (const code of [requirement.requiredPermission, ...(requirement.anyOfPermissions ?? []), ...(requirement.allOfPermissions ?? [])]) {
      if (code === undefined) continue;
      assert.equal(typeof code, 'string');
      requiredCodes.add(code);
    }
  }
  // `iam:self` is the bootstrap session scope, not a catalog permission.
  assert.equal(requiredCodes.has('iam:self'), true);
  for (const code of requiredCodes) {
    if (code === 'iam:self') continue;
    assert.equal(catalogCodes.has(code), true, `page permission ${code} missing from catalog snapshot`);
  }
  const capabilityOnlyCodes = new Set(consoleCapabilityPermissionCodes);
  for (const code of catalogCodes) {
    assert.equal(
      requiredCodes.has(code) || capabilityOnlyCodes.has(code),
      true,
      `catalog snapshot code ${code} is not required by any page or capability (stale snapshot?)`,
    );
  }
  // Regression: the appstore backend requires listings.admin.read for release
  // reads; the previously mapped appstore.releases.read does not exist.
  assert.equal(consolePageAuthorization['client-downloads'].requiredPermission, 'appstore.listings.admin.read');
  // Published-application management reads the same operator inventory.
  assert.equal(consolePageAuthorization['apps'].requiredPermission, 'appstore.listings.admin.read');
  // Commercial team seats are membership-owned. The legacy IAM application
  // order permission and generic membership read must not reveal the seats
  // management page; seat read and export open the page while manage alone
  // cannot render its read-gated surface and is therefore not a page-entry grant.
  assert.deepEqual(consolePageAuthorization.seats.anyOfPermissions, [
    'commerce.memberships.seats.read',
    'commerce.memberships.seats.export',
  ]);
  assert.equal(isConsolePageAuthorized(projection('commerce.memberships.seats.manage'), 'seats'), false);
  assert.equal(isConsolePageAuthorized(projection('commerce.memberships.seats.read'), 'seats'), true);
  assert.equal(isConsolePageAuthorized(projection('commerce.memberships.seats.export'), 'seats'), true);
  assert.equal(consolePageAuthorization.seats.requiredPermission, undefined);
  assert.equal(consolePageAuthorization.subscription.requiredPermission, 'commerce.memberships.read');
});

test('three-state access resolves allowed, locked, and hidden with policy precedence', () => {
  const allowed = projection('iam.roles.read');
  assert.equal(resolveConsolePageAccess(allowed, 'roles'), 'allowed');
  assert.equal(resolveConsolePageAccess(allowed, 'models'), 'locked');
  assert.equal(resolveConsolePageAccess(null, 'roles'), 'locked');
  assert.equal(resolveConsolePageAccess(projection('*'), 'models'), 'allowed');

  // Hidden wins over a granted permission; page override beats group override
  // beats the default.
  const policy = {
    defaultVisibility: 'locked',
    groups: { roles: 'hidden' },
    pages: { seats: 'hidden', models: 'locked' },
  };
  assert.equal(resolveConsolePageAccess(projection('*'), 'roles', policy), 'hidden');
  assert.equal(resolveConsolePageAccess(projection('*'), 'seats', policy), 'hidden');
  assert.equal(resolveConsolePageAccess(projection('*'), 'models', policy), 'allowed');
  assert.equal(resolveConsolePageAccess(projection(), 'models', policy), 'locked');
  // A locked policy entry never demotes an allowed page.
  assert.equal(resolveConsolePageAccess(allowed, 'models', { defaultVisibility: 'locked' }), 'locked');
  // Hidden default hides everything without a locked override.
  assert.equal(resolveConsolePageAccess(projection('*'), 'roles', { defaultVisibility: 'hidden' }), 'hidden');
  assert.equal(
    resolveConsolePageAccess(projection(), 'roles', { defaultVisibility: 'hidden', pages: { roles: 'locked' } }),
    'locked',
  );
  // Product-hidden pages (`suites`, `agents`) stay hidden for every caller and
  // policy: a wildcard grant or an explicit locked override cannot unhide them.
  assert.deepEqual([...CONSOLE_MENU_HIDDEN_PAGE_IDS], ['suites', 'agents']);
  for (const pageId of ['suites', 'agents']) {
    assert.equal(resolveConsolePageAccess(projection('*'), pageId), 'hidden');
    assert.equal(resolveConsolePageAccess(projection('*'), pageId, { defaultVisibility: 'locked', pages: { [pageId]: 'locked' } }), 'hidden');
    assert.equal(resolveConsolePageAccess(null, pageId), 'hidden');
  }
});

test('navigation visibility drops hidden entries and empty groups only', () => {
  const resolved = resolveConsoleNavigationVisibility(
    consoleNavigation,
    projection('iam:self'),
    { defaultVisibility: 'locked', groups: { roles: 'hidden' }, pages: { models: 'hidden' } },
  );
  const groupIds = resolved.map((entry) => entry.group.id);
  assert.equal(groupIds.includes('roles'), false);
  const flat = resolved.flatMap((entry) => entry.entries.map((child) => [child.entry.id, child.access]));
  assert.equal(flat.some(([id]) => id === 'roles'), false);
  assert.equal(flat.some(([id]) => id === 'models'), false);
  assert.deepEqual(flat.find(([id]) => id === 'workspace'), ['workspace', 'allowed']);
  assert.deepEqual(flat.find(([id]) => id === 'accounts'), ['accounts', 'locked']);
  // Default policy keeps the discoverable menu (locked) for empty scopes,
  // except product-hidden pages, which never appear (52 declared - `suites` - `agents`).
  const everything = resolveConsoleNavigationVisibility(consoleNavigation, projection());
  assert.equal(everything.flatMap((entry) => entry.entries).length, 50);
  for (const pageId of ['suites', 'agents']) {
    assert.equal(everything.flatMap((entry) => entry.entries).some((child) => child.entry.id === pageId), false);
  }
  assert.equal(everything.every((entry) => entry.entries.every((child) => child.access === 'locked')), true);
  // Fully hidden default yields no navigation at all.
  assert.deepEqual(
    resolveConsoleNavigationVisibility(consoleNavigation, projection('*'), { defaultVisibility: 'hidden' }),
    [],
  );
  assert.deepEqual(DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY, { defaultVisibility: 'locked' });
});

test('menu visibility policy normalization drops unknown pages, groups, and values', () => {
  assert.deepEqual(normalizeConsoleMenuVisibilityPolicy(null), { defaultVisibility: 'locked' });
  assert.deepEqual(normalizeConsoleMenuVisibilityPolicy('junk'), { defaultVisibility: 'locked' });
  assert.deepEqual(
    normalizeConsoleMenuVisibilityPolicy({
      defaultVisibility: 'hidden',
      pages: { roles: 'hidden', models: 'locked', 'not-a-page': 'hidden', seats: 'visible' },
      groups: { settings: 'hidden', 'no-such-group': 'hidden', roles: 3 },
    }),
    {
      defaultVisibility: 'hidden',
      pages: { roles: 'hidden', models: 'locked' },
      groups: { settings: 'hidden' },
    },
  );
  // Wrapped preference values ({ menuVisibility: ... }) unwrap the same way.
  assert.deepEqual(
    normalizeConsoleMenuVisibilityPolicy({ menuVisibility: { pages: { roles: 'hidden' } } }),
    { defaultVisibility: 'locked', pages: { roles: 'hidden' }, groups: {} },
  );
});

test('role policy merges under the personal preference with hidden hard-wins', () => {
  const rolePolicy = {
    defaultVisibility: 'locked',
    pages: { roles: 'hidden', models: 'locked' },
    groups: { settings: 'hidden' },
  };
  const personal = {
    defaultVisibility: 'locked',
    pages: { roles: 'locked', seats: 'hidden' },
    groups: { settings: 'locked' },
  };
  assert.deepEqual(mergeConsoleMenuVisibilityPolicies(rolePolicy, personal), {
    defaultVisibility: 'locked',
    // Role-hidden roles stays hidden despite the personal locked entry;
    // personal-only seats hidden is honored; role-only models locked kept.
    pages: { roles: 'hidden', models: 'locked', seats: 'hidden' },
    groups: { settings: 'hidden' },
  });
  // No role policy: personal applies unchanged.
  assert.deepEqual(mergeConsoleMenuVisibilityPolicies(undefined, personal), personal);
  // Hidden default from either layer hides by default.
  assert.equal(
    mergeConsoleMenuVisibilityPolicies(rolePolicy, { defaultVisibility: 'hidden' }).defaultVisibility,
    'hidden',
  );
  assert.equal(
    mergeConsoleMenuVisibilityPolicies({ defaultVisibility: 'hidden' }, personal).defaultVisibility,
    'hidden',
  );
});

test('navigation and command surfaces share the same authorized page projection', () => {
  const groups = filterAuthorizedConsoleNavigation(consoleNavigation, projection('iam:self', 'iam.roles.read'));
  const pages = groups.flatMap((group) => group.children.map((entry) => entry.id));
  assert.equal(pages.includes('workspace'), true);
  assert.equal(pages.includes('roles'), true);
  // Product-hidden pages never appear in the authorized navigation projection.
  assert.equal(pages.includes('suites'), false);
  assert.equal(pages.includes('agents'), false);
  assert.equal(pages.includes('models'), false);
  assert.equal(pages.includes('analytics'), false);
});
