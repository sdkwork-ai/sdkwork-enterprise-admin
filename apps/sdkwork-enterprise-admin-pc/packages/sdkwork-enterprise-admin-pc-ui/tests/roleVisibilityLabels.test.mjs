import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createRoleVisibilityLabels,
  formatRoleVisibilityMessage,
  roleVisibilityChromeLabels,
} from '../src/labels/roleVisibilityLabels.ts';

const host = {
  groupLabel: 'Visible roles',
  allRoles: 'All roles',
  allRolesHint: 'Everyone can see it.',
  restrictedRoles: 'Specific roles only',
  restrictedRolesHint: 'Only selected roles can see it.',
  rolesLoading: 'Loading roles…',
  rolesLoadFailed: 'Roles failed to load.',
  rolesUnavailable: 'No role directory available.',
};

test('built-in chrome resolves zh locales to zh-CN and everything else to en-US', () => {
  assert.equal(roleVisibilityChromeLabels('zh-CN').selectRoles, '选择角色');
  assert.equal(roleVisibilityChromeLabels('zh').confirmSelection, '确定');
  assert.equal(roleVisibilityChromeLabels('en-US').selectRoles, 'Select roles');
  assert.equal(roleVisibilityChromeLabels('fr-FR').selectRoles, 'Select roles');
});

test('createRoleVisibilityLabels merges host copy with locale chrome and honors overrides', () => {
  const zh = createRoleVisibilityLabels('zh-CN', host);
  assert.equal(zh.locale, 'zh-CN');
  assert.equal(zh.groupLabel, 'Visible roles');
  assert.equal(zh.searchRoles, '搜索角色名称或编码');
  assert.equal(zh.selectedCount, '已选 {count} 个');

  const overridden = createRoleVisibilityLabels('en-US', host, { selectRoles: 'Pick roles' });
  assert.equal(overridden.selectRoles, 'Pick roles');
  assert.equal(overridden.confirmSelection, 'Confirm');
});

test('formatRoleVisibilityMessage fills every placeholder', () => {
  assert.equal(formatRoleVisibilityMessage('Remove {name}', { name: 'Org admin (org_admin)' }), 'Remove Org admin (org_admin)');
  assert.equal(formatRoleVisibilityMessage('{count} selected', { count: 3 }), '3 selected');
});
