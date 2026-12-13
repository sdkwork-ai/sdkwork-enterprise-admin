import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validatePolicySelection } from '../src/seatPolicyModel.ts';
import { canBulkReleaseSeat, canReleaseSeat, canTransferSeat, formatSeatDateTime, formatSeatMessage } from '../src/seatView.ts';
import { seatsZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
import { seatsEnUs } from '../src/i18n/en-US/enterprise/admin-iam/seats/seats-page.ts';

const departments = [
  { id: 'root', name: '总部', parentId: null, sortOrder: 0, memberCount: 10, updatedAt: '' },
  { id: 'child', name: '产品部', parentId: 'root', sortOrder: 0, memberCount: 5, updatedAt: '' },
  { id: 'grandchild', name: '平台组', parentId: 'child', sortOrder: 0, memberCount: 2, updatedAt: '' },
  { id: 'other', name: '财务部', parentId: 'root', sortOrder: 1, memberCount: 3, updatedAt: '' },
];
const policy = (id, departmentId, allocationType = 'auto') => ({
  id, tenantId: 'tenant', orderId: 'order', applicationId: 'app', organizationId: 'org', departmentId,
  departmentName: departmentId, allocationType, createdBy: null, createdAt: null, updatedAt: null,
});
const conflict = (name) => `conflict:${name}`;

test('department policies enforce parent precedence and same-department uniqueness', () => {
  assert.equal(validatePolicySelection('child', 'login', undefined, [policy('p', 'root')], departments, conflict), 'conflict:root');
  assert.equal(validatePolicySelection('root', 'auto', undefined, [policy('p', 'child')], departments, conflict), 'conflict:child');
  assert.equal(validatePolicySelection('root', 'login', undefined, [policy('p', 'child')], departments, conflict), '');
  assert.equal(validatePolicySelection('child', 'login', undefined, [policy('p', 'child')], departments, conflict), 'conflict:child');
  assert.equal(validatePolicySelection('other', 'auto', undefined, [policy('p', 'child')], departments, conflict), '');
  assert.equal(validatePolicySelection('', 'auto', undefined, [policy('p', 'root')], departments, conflict), '');
});

test('editing excludes itself and ancestor walks terminate on malformed cycles', () => {
  assert.equal(validatePolicySelection('child', 'login', 'p', [policy('p', 'child')], departments, conflict), '');
  const cyclic = departments.map((department) => department.id === 'grandchild' ? { ...department, parentId: 'grandchild' } : department);
  assert.equal(validatePolicySelection('other', 'auto', undefined, [policy('p', 'grandchild')], cyclic, conflict), '');
});

test('individual and bulk release follow their distinct backend allocation rules', () => {
  assert.equal(canReleaseSeat({ seatStatus: 'active', allocationMethod: 'manual', blacklisted: false }), true);
  assert.equal(canReleaseSeat({ seatStatus: 'active', allocationMethod: 'department_auto', blacklisted: false }), false);
  assert.equal(canReleaseSeat({ seatStatus: 'active', allocationMethod: 'department_login', blacklisted: false }), true);
  assert.equal(canReleaseSeat({ seatStatus: 'active', allocationMethod: 'manual', blacklisted: true }), false);
  assert.equal(canReleaseSeat({ seatStatus: 'released', allocationMethod: 'manual', blacklisted: false }), false);
  assert.equal(canBulkReleaseSeat({ seatStatus: 'active', allocationMethod: 'manual', blacklisted: false }), true);
  assert.equal(canBulkReleaseSeat({ seatStatus: 'active', allocationMethod: 'department_login', blacklisted: false }), false);
  assert.equal(canBulkReleaseSeat({ seatStatus: 'active', allocationMethod: 'department_auto', blacklisted: false }), false);
  assert.equal(canBulkReleaseSeat({ seatStatus: 'active', allocationMethod: 'manual', blacklisted: true }), false);
  assert.equal(canTransferSeat({ seatStatus: 'active', allocationMethod: 'manual', blacklisted: false }), true);
  assert.equal(canTransferSeat({ seatStatus: 'active', allocationMethod: 'department_login', blacklisted: false }), true);
  assert.equal(canTransferSeat({ seatStatus: 'active', allocationMethod: 'department_auto', blacklisted: false }), false);
  assert.equal(canTransferSeat({ seatStatus: 'released', allocationMethod: 'manual', blacklisted: false }), false);
});

test('seat formatting handles interpolation and invalid dates safely', () => {
  assert.equal(formatSeatMessage('{count} / {total}', { count: 2, total: 8 }), '2 / 8');
  assert.equal(formatSeatDateTime(null, 'zh-CN'), '—');
  assert.equal(formatSeatDateTime('not-a-date', 'zh-CN'), '—');
});

test('seat copy is complete and localized in both languages', () => {
  assert.deepEqual(Object.keys(seatsZhCn).sort(), Object.keys(seatsEnUs).sort());
  for (const key of ['assignTitle', 'policyAutoHint', 'policyLoginHint', 'keepMembersHint', 'batchReleasePolicyHint', 'blacklistReasonPlaceholder', 'export', 'closeDialog', 'searchOrders', 'partialSuccess']) {
    assert.ok(seatsZhCn[key].trim().length > 0, `zh-CN: ${key}`);
    assert.ok(seatsEnUs[key].trim().length > 0, `en-US: ${key}`);
  }
});

test('seat page keeps server pagination and does not call the single-seat action for bulk release', () => {
  const page = readFileSync(new URL('../src/pages/SeatsPage.tsx', import.meta.url), 'utf8');
  const table = readFileSync(new URL('../src/components/SeatMemberTable.tsx', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('../src/components/SeatMemberPicker.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /readAllLookupPages|MAX_LOOKUP_PAGES|pageSize: 200/);
  assert.match(page, /organizationPort/);
  assert.match(table, /onClick=\{props\.onBatchRelease\}/);
  assert.doesNotMatch(table, /onRelease\(items\.find/);
  assert.match(picker, /revisionRef\.current/);
  assert.match(picker, /initialMember/);
  assert.match(page, /runMemberAction/);
  assert.doesNotMatch(page, /runTransfer|SeatAnalyticsPanel|SeatUnassignedPanel|SeatActivityPanel|SeatDetailDrawer|TransferSeatDialog|BatchBlacklistDialog/);
  const pool = readFileSync(new URL('../src/components/SeatPoolPanel.tsx', import.meta.url), 'utf8');
  assert.match(pool, /searchOrders/);
  assert.match(table, /allocationMethodLabel/);
  assert.doesNotMatch(table, /onTransfer|onDetail|onBatchBlacklist/);
  for (const component of ['SeatOverview', 'SeatPoolPanel', 'SeatPolicyPanel', 'SeatBlacklistPanel', 'SeatMemberPicker', 'SeatPolicyDialog', 'AssignChooserDialog', 'BatchReleaseDialog', 'BatchRemoveBlacklistDialog', 'BatchDeletePolicyDialog', 'RemoveBlacklistDialog', 'DeletePolicyDialog', 'ResizeOrderDialog']) {
    assert.match(page, new RegExp(`<${component}`));
  }
});
