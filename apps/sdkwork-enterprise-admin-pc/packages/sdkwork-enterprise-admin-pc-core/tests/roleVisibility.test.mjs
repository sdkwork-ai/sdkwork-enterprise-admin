import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_ROLE_VISIBILITY_CODES,
  mergeRoleVisibilityOptions,
  normalizeRoleVisibilityCodes,
  parseRoleVisibilityCodesInput,
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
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
