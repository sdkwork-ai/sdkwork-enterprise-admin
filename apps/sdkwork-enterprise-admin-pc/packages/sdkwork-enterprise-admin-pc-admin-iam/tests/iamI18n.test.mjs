import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rolesZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';
import { rolesEnUs } from '../src/i18n/en-US/enterprise/admin-iam/roles/roles-page.ts';
import { seatsZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
import { seatsEnUs } from '../src/i18n/en-US/enterprise/admin-iam/seats/seats-page.ts';
import { rolesZhCn as legacyRolesZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/roles.ts';
import { rolesEnUs as legacyRolesEnUs } from '../src/i18n/en-US/enterprise/admin-iam/roles.ts';
import { seatsZhCn as legacySeatsZhCn } from '../src/i18n/zh-CN/enterprise/admin-iam/seats.ts';
import { seatsEnUs as legacySeatsEnUs } from '../src/i18n/en-US/enterprise/admin-iam/seats.ts';
import { auditLogsZhCn } from '../src/i18n/zh-CN/enterprise/audit-logs/page.ts';
import { auditLogsEnUs } from '../src/i18n/en-US/enterprise/audit-logs/page.ts';
import { auditLogsMessagesFor, localizedText, rolesMessagesFor, seatsMessagesFor } from '../src/i18n.ts';
import { rolesErrorMessage, seatsErrorMessage } from '../src/iamErrors.ts';
import { EnterpriseAdminIamServiceError, EnterpriseAdminIamValidationError } from '../src/services/enterpriseAdminIamService.ts';

const sourceRoot = new URL('../src/', import.meta.url);

async function sourceFiles(directory = sourceRoot) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const url = new URL(entry.name, directory);
    if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, directory));
    return /\.tsx?$/.test(entry.name) ? [url] : [];
  }));
  return nested.flat();
}

async function readSource(relativePath) {
  return readFile(new URL(relativePath, sourceRoot), 'utf8');
}

test('canonical role and seat catalogs preserve every legacy key and locale parity', () => {
  for (const [legacy, canonical] of [
    [legacyRolesZhCn, rolesZhCn], [legacyRolesEnUs, rolesEnUs],
    [legacySeatsZhCn, seatsZhCn], [legacySeatsEnUs, seatsEnUs],
  ]) {
    // The canonical page catalog may refresh copy over the legacy seed catalog;
    // every legacy key must still exist with a localized string value.
    for (const key of Object.keys(legacy)) {
      assert.equal(typeof canonical[key], 'string', key);
    }
    assert.equal(typeof canonical.networkFailed, 'string');
    assert.equal(typeof canonical.timeout, 'string');
    assert.equal(typeof canonical.serverFailed, 'string');
  }
  assert.deepEqual(Object.keys(rolesZhCn).sort(), Object.keys(rolesEnUs).sort());
  assert.deepEqual(Object.keys(seatsZhCn).sort(), Object.keys(seatsEnUs).sort());
});

test('message registries switch catalogs without browser locale state', () => {
  assert.equal(rolesMessagesFor('zh-CN'), rolesZhCn);
  assert.equal(rolesMessagesFor('en-US'), rolesEnUs);
  assert.equal(seatsMessagesFor('zh-CN'), seatsZhCn);
  assert.equal(seatsMessagesFor('en-US'), seatsEnUs);
  assert.notEqual(rolesZhCn.title, rolesEnUs.title);
  assert.notEqual(seatsZhCn.title, seatsEnUs.title);
});

test('localized role text follows the requested locale and supported aliases', () => {
  const values = { 'zh-CN': '中文', zh: '简体', 'en-US': 'English', en: 'English alias' };
  assert.equal(localizedText(values, 'zh-CN'), '中文');
  assert.equal(localizedText(values, 'en-US'), 'English');
  assert.equal(localizedText({ zh: '简体' }, 'zh-CN'), '简体');
  assert.equal(localizedText({ en: 'English alias' }, 'en-US'), 'English alias');
  assert.equal(localizedText({ 'en-US': 'English' }, 'zh-CN'), '');
  assert.equal(localizedText({ 'zh-CN': '中文' }, 'en-US'), '');
});

test('typed IAM failures use localized catalogs instead of raw exception messages', () => {
  const roleKeys = {
    PERMISSION_DENIED: 'permissionDenied', CONFLICT: 'bindingConflict', AUTH_REQUIRED: 'authRequired',
    VALIDATION_FAILED: 'validationFailed', NOT_FOUND: 'notFound', NETWORK_FAILED: 'networkFailed',
    TIMEOUT: 'timeout', SERVER_FAILED: 'serverFailed',
  };
  const seatKeys = { ...roleKeys, CONFLICT: 'conflict' };
  for (const locale of ['zh-CN', 'en-US']) {
    const roleMessages = rolesMessagesFor(locale);
    const seatMessages = seatsMessagesFor(locale);
    for (const [code, key] of Object.entries(roleKeys)) {
      const reason = new EnterpriseAdminIamServiceError(code, 'raw backend detail', null);
      assert.equal(rolesErrorMessage(reason, roleMessages), roleMessages[key]);
      assert.equal(seatsErrorMessage(reason, seatMessages), seatMessages[seatKeys[code]]);
    }
    for (const reason of [new Error('raw backend detail'), new EnterpriseAdminIamValidationError('raw validation detail')]) {
      assert.equal(rolesErrorMessage(reason, roleMessages), roleMessages.operationFailed);
      assert.equal(seatsErrorMessage(reason, seatMessages), seatMessages.operationFailed);
    }
  }
});

test('IAM pages require external locale props and avoid browser language detection', async () => {
  const pages = await Promise.all([
    readSource('pages/RolesPage.tsx'), readSource('pages/RoleMembersPanel.tsx'), readSource('pages/SeatsPage.tsx'),
  ]);
  for (const source of pages) {
    assert.doesNotMatch(source, /navigator\.language/);
    assert.match(source, /readonly locale: IamLocale/);
    assert.match(source, /from '\.\.\/i18n\.ts'/);
  }
  assert.match(pages[0], /rolesMessagesFor\(locale\)/);
  assert.match(pages[0], /localizedText\(role\.descriptions, locale\)/);
  assert.match(pages[0], /localizedText\(role\.labels, locale\)/);
  assert.match(pages[1], /rolesMessagesFor\(locale\)/);
  assert.match(pages[2], /seatsMessagesFor\(locale\)/);
  assert.doesNotMatch(await readSource('hooks/useSessionTenant.ts'), /navigator\.language/);
});

test('production sources no longer import legacy flat IAM catalogs', async () => {
  const legacyCatalog = /i18n\/(?:zh-CN|en-US)\/enterprise\/admin-iam\/(?:roles|seats)\.ts/;
  for (const file of await sourceFiles()) {
    const relativePath = fileURLToPath(file).replaceAll('\\', '/');
    if (/\/(?:roles|seats)\.ts$/.test(relativePath) && relativePath.includes('/i18n/')) continue;
    assert.doesNotMatch(await readFile(file, 'utf8'), legacyCatalog, relativePath);
  }
});

test('audit log catalog keeps locale parity and authored Han copy stays inside zh-CN', () => {
  assert.deepEqual(Object.keys(auditLogsZhCn).sort(), Object.keys(auditLogsEnUs).sort());
  for (const key of Object.keys(auditLogsZhCn)) {
    assert.ok(auditLogsZhCn[key].trim().length > 0, `zh-CN: ${key}`);
    assert.ok(auditLogsEnUs[key].trim().length > 0, `en-US: ${key}`);
    assert.equal(/[\u4E00-\u9FFF]/u.test(auditLogsEnUs[key]), false, `en-US carries Han copy: ${key}`);
  }
  assert.ok(Object.values(auditLogsZhCn).some((value) => /[\u4E00-\u9FFF]/u.test(value)));
  assert.equal(auditLogsMessagesFor('zh-CN'), auditLogsZhCn);
  assert.equal(auditLogsMessagesFor('en-US'), auditLogsEnUs);
  assert.notEqual(auditLogsZhCn.title, auditLogsEnUs.title);
});
