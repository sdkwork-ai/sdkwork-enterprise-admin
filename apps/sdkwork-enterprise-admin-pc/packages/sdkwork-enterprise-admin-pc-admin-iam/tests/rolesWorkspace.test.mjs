import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rolesZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';
import { rolesEnUs } from '../src/i18n/en-US/enterprise/admin-iam/roles/roles-page.ts';
import { formatRoleResourceName, isWildcardPermission, nextRoleWorkspaceTab, resolveRoleActionPermissions, ROLE_WORKSPACE_TABS, roleMenuEntriesToPolicy, roleMenuPolicyToEntries, rolePermissionChanges, summarizeRoleMenuAccess } from '../src/pages/roleWorkspaceModel.ts';

const permissions = [
  { id: 'read', code: 'iam.roles.read', name: 'Read roles', resource: 'iam.roles', action: 'read' },
  { id: 'update', code: 'iam.roles.update', name: 'Update roles', resource: 'iam.roles', action: 'update' },
  { id: 'wildcard', code: 'iam.roles.*', name: 'All role permissions', resource: 'iam.roles', action: 'manage' },
  { id: 'audit', code: 'iam.audit.read', name: 'Read audit', resource: 'iam.audit', action: 'read' },
];

function source(path) {
  return readFileSync(new URL(`../src/pages/${path}`, import.meta.url), 'utf8');
}

test('role workspace tabs wrap with arrows and support Home and End', () => {
  assert.deepEqual(ROLE_WORKSPACE_TABS, ['permissions', 'resources', 'members']);
  assert.equal(nextRoleWorkspaceTab('permissions', 'ArrowLeft'), 'members');
  assert.equal(nextRoleWorkspaceTab('members', 'ArrowRight'), 'permissions');
  assert.equal(nextRoleWorkspaceTab('resources', 'ArrowRight'), 'members');
  assert.equal(nextRoleWorkspaceTab('members', 'ArrowLeft'), 'resources');
  assert.equal(nextRoleWorkspaceTab('resources', 'Home'), 'permissions');
  assert.equal(nextRoleWorkspaceTab('resources', 'End'), 'members');
  for (const key of ['Enter', ' ', 'Tab', 'Escape']) assert.equal(nextRoleWorkspaceTab('members', key), null);
});

test('resource changes contain only additions and removals against persisted grants', () => {
  const changes = rolePermissionChanges(permissions, new Set(['read', 'audit']), new Set(['update', 'audit']));
  assert.deepEqual(changes.additions.map((permission) => permission.id), ['update']);
  assert.deepEqual(changes.removals.map((permission) => permission.id), ['read']);
  assert.deepEqual(rolePermissionChanges(permissions, new Set(['read']), new Set(['read'])), { additions: [], removals: [] });
  assert.deepEqual(rolePermissionChanges([], new Set(), new Set()), { additions: [], removals: [] });
});

test('menu access preview derives allowed and locked pages from granted codes', () => {
  const summary = summarizeRoleMenuAccess(['iam.roles.read', 'iam:self']);
  // 52 declared pages minus the product-hidden `suites` and `agents` menu entries.
  assert.equal(summary.total, 50);
  assert.equal(summary.allowed + summary.locked, 50);
  assert.equal(summary.groups.some((group) => group.allowedPageIds.includes('suites')), false);
  assert.equal(summary.groups.some((group) => group.allowedPageIds.includes('agents')), false);
  const rolesGroup = summary.groups.find((group) => group.groupId === 'roles');
  assert.deepEqual(rolesGroup.allowedPageIds, ['roles']);
  assert.equal(rolesGroup.lockedCount, 0);
  const settingsGroup = summary.groups.find((group) => group.groupId === 'settings');
  assert.deepEqual(settingsGroup.allowedPageIds, ['workspace', 'appearance']);
  assert.equal(summary.groups.some((group) => group.allowedPageIds.includes('models')), false);

  const none = summarizeRoleMenuAccess([]);
  assert.equal(none.allowed, 0);
  assert.equal(none.locked, 50);

  const all = summarizeRoleMenuAccess(['*']);
  assert.equal(all.allowed, 50);
  assert.equal(all.locked, 0);
  assert.equal(all.groups.some((group) => group.allowedPageIds.includes('suites')), false);
  assert.equal(all.groups.some((group) => group.allowedPageIds.includes('agents')), false);
});

test('role menu policy entries round-trip through the console policy shape', () => {
  const entries = [
    { targetKind: 'default', targetId: '*', visibility: 'locked' },
    { targetKind: 'group', targetId: 'settings', visibility: 'hidden' },
    { targetKind: 'page', targetId: 'roles', visibility: 'hidden' },
  ];
  const policy = roleMenuEntriesToPolicy(entries);
  assert.deepEqual(policy, {
    defaultVisibility: 'locked',
    pages: { roles: 'hidden' },
    groups: { settings: 'hidden' },
  });
  assert.deepEqual(roleMenuPolicyToEntries(policy), entries);
  // Preview honors the saved policy: hidden pages leave the visible menu.
  const summary = summarizeRoleMenuAccess(['*'], policy);
  assert.equal(summary.groups.some((group) => group.groupId === 'settings'), false);
  assert.equal(summary.groups.some((group) => group.groupId === 'roles'), false);
});

test('wildcard grants are identified without treating manage as an implicit wildcard', () => {
  assert.equal(isWildcardPermission(permissions[2]), true);
  assert.equal(isWildcardPermission({ ...permissions[1], code: 'iam.roles.manage' }), false);
});

test('permission resources get readable labels while technical identifiers stay intact', () => {
  assert.equal(formatRoleResourceName('iam.roles'), 'IAM Roles');
  assert.equal(formatRoleResourceName('mcp_servers'), 'MCP Servers');
  assert.equal(formatRoleResourceName('iam.role_bindings'), 'IAM Role Bindings');
  assert.equal(formatRoleResourceName('agents'), 'Agents');
  assert.equal(formatRoleResourceName('  '), '');
});

test('role actions resolve independently from page read access', () => {
  const readOnly = resolveRoleActionPermissions(['iam.roles.read']);
  assert.deepEqual(readOnly, {
    canCreateRole: false, canUpdateRole: false, canDeleteRole: false,
    canCreateBinding: false, canDeleteBinding: false,
    canGrantPermission: false, canRevokePermission: false,
    canReadMenuPolicy: false, canWriteMenuPolicy: false,
  });
  assert.equal(resolveRoleActionPermissions(['iam.role_menu_policies.read']).canReadMenuPolicy, true);
  assert.equal(resolveRoleActionPermissions(['iam.role_menu_policies.update']).canWriteMenuPolicy, true);
  assert.equal(resolveRoleActionPermissions(['iam.*']).canWriteMenuPolicy, true);
  const bindingManager = resolveRoleActionPermissions(['iam.role_bindings.create']);
  assert.equal(bindingManager.canCreateBinding, true);
  assert.equal(bindingManager.canDeleteBinding, false);
  assert.equal(bindingManager.canCreateRole, false);
  assert.equal(resolveRoleActionPermissions(['*.delete']).canDeleteBinding, true);
  assert.equal(resolveRoleActionPermissions(['iam.*.delete']).canDeleteBinding, false);
});

test('three tabs share one role selector and mount only the active workspace panel', () => {
  const page = source('RolesPage.tsx');
  const workspace = source('RoleWorkspace.tsx');
  assert.match(page, /<RoleListPanel[\s\S]*?selectedRoleId=\{selectedRoleId\}[\s\S]*?\/>/);
  assert.match(page, /<RoleWorkspace key=\{selectedRole\.id\}/);
  assert.equal((page.match(/<RoleListPanel/gu) ?? []).length, 1);
  assert.match(workspace, /<header className="ea-role-workspace-header">[\s\S]*?<div className="ea-role-tabs" role="tablist"/);
  assert.doesNotMatch(workspace, /<h3>\{role\.name\}<\/h3>/);
  assert.doesNotMatch(workspace, /ea-role-member-code/);
  assert.match(workspace, /role="tablist"/);
  assert.match(workspace, /role="tab"/);
  assert.match(workspace, /role="tabpanel"/);
  const permissionsTab = workspace.indexOf("value: 'permissions'");
  const resourcesTab = workspace.indexOf("value: 'resources'");
  const membersTab = workspace.indexOf("value: 'members'");
  assert.ok(permissionsTab !== -1 && permissionsTab < resourcesTab && resourcesTab < membersTab);
  assert.match(workspace, /aria-selected=\{activeTab === tab\.value\}/);
  assert.match(workspace, /aria-controls=/);
  assert.match(workspace, /hidden=\{activeTab !== tab\.value\}/);
  assert.match(workspace, /visitedTabs\.has\(tab\.value\) &&/);
  assert.match(workspace, /setVisitedTabs\(\(current\)[\s\S]*?new Set/);
  for (const panel of ['RoleMembersPanel', 'RoleResourcesPanel', 'RolePermissionsPanel']) assert.match(workspace, new RegExp(`<${panel}`));
});

test('role list loads the current-organization scope for organization sessions and the tenant scope for TENANT sessions', () => {
  const list = source('RoleListPanel.tsx');
  assert.match(list, /organizationScope: loginScope === 'TENANT' \? 'system' : 'current-organization'/);
  assert.doesNotMatch(list, /role="tablist"/);
  assert.doesNotMatch(list, /messages\.currentOrganizationTab/);
  assert.doesNotMatch(list, /messages\.systemRolesTab/);
  assert.doesNotMatch(list, /messages\.noSystemRoles/);
  assert.match(list, /<DropdownMenu/);
  assert.match(list, /openOnHover/);
  assert.match(list, /id: 'create', icon: '\+'/);
  assert.match(list, /id: 'initialize', icon: '✦'/);
  assert.match(list, /messages\.initializeRoles/);
  assert.match(list, /onInitializeRoles/);
  assert.doesNotMatch(list, /ea-role-scope-bar/);
  assert.doesNotMatch(list, /ea-role-scope-initialize/);
  assert.match(list, /!isSystemIamRole\(role\) \? <><button[^>]*messages\.edit/);
  assert.doesNotMatch(list, /!isStandardIamRole\(role\) && !isSystemIamRole\(role\)/);
  assert.ok(rolesZhCn.systemRoleHint.trim().length > 0, 'zh-CN: systemRoleHint');
  assert.ok(rolesEnUs.systemRoleHint.trim().length > 0, 'en-US: systemRoleHint');
});

test('role selection does not refetch the list and deleting the selected role clears its workspace', () => {
  const list = source('RoleListPanel.tsx');
  const page = source('RolesPage.tsx');
  assert.match(list, /selectedRoleIdRef\.current/);
  assert.doesNotMatch(list, /pageSize, selectedRoleId, service/);
  assert.match(list, /next\.items\.length === 0 && page > 1/);
  assert.match(page, /current\?\.id === deleteRole\.id \? null : current/);
});

test('resource mutations use role permission commands and preserve partial failure feedback', () => {
  const panel = source('RoleResourcesPanel.tsx');
  assert.match(panel, /service\.grantRolePermission\(role\.id, permission\.id\)/);
  assert.match(panel, /service\.revokeRolePermission\(role\.id, permission\.id\)/);
  assert.match(panel, /for \(const permission of additions\)[\s\S]*?for \(const permission of removals\)/);
  assert.match(panel, /setRevision\(\(value\) => value \+ 1\)/);
  assert.match(panel, /resourcePartialFailure/);
  const load = panel.slice(panel.indexOf('const load ='), panel.indexOf('useEffect(() => { void load();'));
  assert.doesNotMatch(load, /setError\(''\)/);
  assert.doesNotMatch(panel, /grantRoleResource|revokeRoleResource|iam_role_resource/);
});

test('resource and permission tabs share an authorization revision', () => {
  const workspace = source('RoleWorkspace.tsx');
  const resources = source('RoleResourcesPanel.tsx');
  const permissions = source('RolePermissionsPanel.tsx');
  assert.match(workspace, /authorizationRevision=\{authorizationRevision\}/);
  assert.match(workspace, /const refreshAuthorization = \(\): void => \{\s*setAuthorizationRevision\(\(value\) => value \+ 1\);\s*onAuthorizationChange\?\.\(\);\s*\};/);
  assert.equal(workspace.match(/onAuthorizationChange=\{refreshAuthorization\}/g)?.length, 3);
  for (const panel of [resources, permissions]) {
    assert.match(panel, /authorizationRevision = 0/);
    assert.match(panel, /observedAuthorizationRevision/);
    assert.match(panel, /onAuthorizationChange\?\.\(\)/);
  }
  assert.match(resources, /const \[drafts, setDrafts\]/);
  assert.match(resources, /setDrafts\(new Map\(\)\)/);
  assert.match(permissions, /<RoleMenuAccessPanel/);
});

test('role resource and permission catalogs are complete and non-empty in both locales', () => {
  assert.deepEqual(Object.keys(rolesZhCn).sort(), Object.keys(rolesEnUs).sort());
  for (const key of ['membersTab', 'resourcesTab', 'permissionsTab', 'resourcesHint', 'resourcesModelHint', 'resourcePartialFailure', 'totalPermissions', 'grantedNotice']) {
    assert.ok(rolesZhCn[key].trim().length > 0, `zh-CN: ${key}`);
    assert.ok(rolesEnUs[key].trim().length > 0, `en-US: ${key}`);
  }
  assert.notEqual(rolesZhCn.resourcesTab, rolesEnUs.resourcesTab);
  assert.notEqual(rolesZhCn.resourcesModelHint, rolesEnUs.resourcesModelHint);
});
