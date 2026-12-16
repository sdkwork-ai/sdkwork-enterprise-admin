import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_ROLE_VISIBILITY_CODES,
  filterRoleVisibilityOptions,
  mergeRoleVisibilityOptions,
  normalizeRoleVisibilityCodes,
  parseRoleVisibilityCodesInput,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  roleVisibilityOptionLabel,
  validateRoleVisibilitySelection,
} from '../src/roleVisibility.ts';

test('empty grant list means every role can see the resource', () => {
  assert.equal(roleVisibilityModeForCodes(undefined), 'all');
  assert.equal(roleVisibilityModeForCodes([]), 'all');
  assert.equal(roleVisibilityModeForCodes(['', '  ']), 'all');
  assert.equal(roleVisibilityModeForCodes(['org_admin']), 'restricted');
});

test('all mode always sends the explicit empty grant list that clears restrictions', () => {
  assert.deepEqual(roleVisibilityCodesForMode('all', ['org_admin']), []);
  assert.deepEqual(roleVisibilityCodesForMode('restricted', [' Org_Admin ', 'org_admin', 'team_lead']), ['Org_Admin', 'team_lead']);
});

test('normalization trims, drops empties, and de-duplicates case-insensitively', () => {
  assert.deepEqual(normalizeRoleVisibilityCodes([' a ', 'A', '', 'b']), ['a', 'b']);
  assert.deepEqual(parseRoleVisibilityCodesInput('org_admin, team_lead;ops\norg_admin'), ['org_admin', 'team_lead', 'ops']);
});

test('validation mirrors the owning-module grant rules', () => {
  assert.equal(validateRoleVisibilitySelection('all', []), null);
  assert.equal(validateRoleVisibilitySelection('restricted', []), 'SELECTION_REQUIRED');
  assert.equal(validateRoleVisibilitySelection('restricted', ['org_admin']), null);
  const tooMany = Array.from({ length: MAX_ROLE_VISIBILITY_CODES + 1 }, (_, index) => `role_${index}`);
  assert.equal(validateRoleVisibilitySelection('restricted', tooMany), 'TOO_MANY_CODES');
});

test('picker options keep stored codes the directory no longer returns', () => {
  const merged = mergeRoleVisibilityOptions(
    [{ code: 'org_admin', label: 'Organization admin' }],
    ['org_admin', 'legacy_role'],
  );
  assert.deepEqual(merged, [
    { code: 'org_admin', label: 'Organization admin' },
    { code: 'legacy_role', label: 'legacy_role' },
  ]);
});

test('picker search matches label and code case-insensitively across separators', () => {
  const options = [
    { code: 'org_admin', label: 'Organization admin' },
    { code: 'org_auditor', label: 'Organization auditor' },
    { code: 'course_learner', label: 'Course learner' },
  ];
  assert.deepEqual(filterRoleVisibilityOptions(options, ''), options);
  assert.deepEqual(filterRoleVisibilityOptions(options, '  '), options);
  assert.deepEqual(filterRoleVisibilityOptions(options, undefined), options);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'AUDITOR'), [options[1]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'course_learner'), [options[2]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'course learner'), [options[2]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'org admin'), [options[0]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'missing'), []);
});

test('picker label resolves localized names before the canonical label and code', () => {
  const bilingual = {
    code: 'org_admin',
    label: 'Organization admin',
    labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' },
  };
  assert.equal(roleVisibilityOptionLabel(bilingual, 'zh-CN'), '组织管理员');
  assert.equal(roleVisibilityOptionLabel(bilingual, 'en-US'), 'Organization admin');
  const shortKeyed = { code: 'x_role', label: 'X role', labels: { zh: 'X角色' } };
  assert.equal(roleVisibilityOptionLabel(shortKeyed, 'zh-CN'), 'X角色');
  const zhOnly = { code: 'x_role', label: 'X role', labels: { 'zh-CN': 'X角色' } };
  assert.equal(roleVisibilityOptionLabel(zhOnly, 'en-US'), 'X角色');
  assert.equal(roleVisibilityOptionLabel({ code: 'x_role', label: 'X role' }, 'zh-CN'), 'X role');
  assert.equal(roleVisibilityOptionLabel({ code: 'x_role', label: '  ' }, 'zh-CN'), 'x_role');
});

test('picker search matches every localized label regardless of display locale', () => {
  const options = [
    { code: 'org_admin', label: 'Organization admin', labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' } },
    { code: 'course_learner', label: 'Course learner', labels: { 'en-US': 'Course learner', 'zh-CN': '课程学员' } },
  ];
  assert.deepEqual(filterRoleVisibilityOptions(options, '组织管理'), [options[0]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, 'organization admin'), [options[0]]);
  assert.deepEqual(filterRoleVisibilityOptions(options, '学员'), [options[1]]);
});
