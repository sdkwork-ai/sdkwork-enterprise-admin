import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Toast feedback contract.
 *
 * Transient operation feedback (mutation success and page-level operation
 * failure) is presented as toasts through the single console viewport
 * instead of inline `.ea-message.is-success` banners that push page content
 * down, or modal feedback dialogs that block the working area. Form
 * validation, dialog-local errors, load-failure states with a retry
 * affordance, and functional receipts below stay in place by design.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_ROOT = path.join(APP_ROOT, 'packages');

const read = (file) => fs.readFileSync(file, 'utf8');

function listFiles(directory, predicate, collected = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'generated') continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) listFiles(full, predicate, collected);
    else if (predicate(full)) collected.push(full);
  }
  return collected;
}

// The only inline success surfaces allowed to remain: each carries
// functional content that must stay available (a one-time secret to copy, a
// download grant URL/expiry/checksum, or an upload receipt with ids), so an
// auto-dismissing toast would destroy the information it presents.
const INLINE_SUCCESS_ALLOWLIST = new Map([
  [
    'sdkwork-enterprise-admin-pc-admin-iam/src/pages/OpenPlatformPage.tsx',
    'one-time API key secret must remain copyable in place',
  ],
  [
    'sdkwork-enterprise-admin-pc-admin-appstore/src/pages/AdminApplicationsPage.tsx',
    'download grant URL and expiry are functional content inside the detail dialog',
  ],
  [
    'sdkwork-enterprise-admin-pc-admin-appstore/src/pages/AdminClientDownloadsPage.tsx',
    'download grant URL, expiry and checksum are functional content inside the drawer',
  ],
  [
    'sdkwork-enterprise-admin-pc-shell/src/components/DriveUploadPanel.tsx',
    'upload receipt ids are the panel content, not transient feedback',
  ],
  [
    'sdkwork-enterprise-admin-pc-admin-models/src/pages/RelayAccountCommerceDialogs.tsx',
    'coupon redemption receipt shows the granted benefit and order number until the operator redeems another code',
  ],
]);

test('no production page renders an inline success banner outside the allowlist', () => {
  const offenders = [];
  for (const file of listFiles(PACKAGES_ROOT, (f) => f.endsWith('.tsx') && !f.includes(`${path.sep}tests${path.sep}`))) {
    const source = read(file);
    if (!source.includes('ea-message is-success')) continue;
    const relative = path.relative(PACKAGES_ROOT, file).split(path.sep).join('/');
    if (!INLINE_SUCCESS_ALLOWLIST.has(relative)) offenders.push(relative);
  }
  assert.deepEqual(
    offenders,
    [],
    'transient success feedback must use showSuccessToast from @sdkwork/enterprise-admin-pc-core, not an inline .ea-message.is-success banner',
  );
});

test('the shell mounts exactly one toast viewport and core owns the dispatch', () => {
  const app = read(path.join(
    PACKAGES_ROOT,
    'sdkwork-enterprise-admin-pc-shell',
    'src',
    'EnterpriseAdminApp.tsx',
  ));
  assert.ok(app.includes('<ConsoleToastViewport'), 'EnterpriseAdminApp must mount the toast viewport');
  const coreToast = read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-core', 'src', 'toast.ts'));
  assert.ok(coreToast.includes('export function showSuccessToast'), 'core must export showSuccessToast');
  assert.ok(coreToast.includes('export function showErrorToast'), 'core must export showErrorToast');
  const shellCss = read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-shell', 'src', 'styles.css'));
  assert.ok(shellCss.includes('.ea-toast-viewport'), 'shell styles must define the toast viewport');
  assert.ok(shellCss.includes('@media (prefers-reduced-motion: reduce)'), 'toast motion must respect reduced-motion');
});

test('no feedback modal dialog remains for role or workspace save outcomes', () => {
  const rolesPage = read(path.join(
    PACKAGES_ROOT,
    'sdkwork-enterprise-admin-pc-admin-iam',
    'src',
    'pages',
    'RolesPage.tsx',
  ));
  assert.equal(rolesPage.includes('RoleFeedbackDialog'), false, 'role success/failure must be toasts, not a dialog');
  const workspacePage = read(path.join(
    PACKAGES_ROOT,
    'sdkwork-enterprise-admin-pc-console-personalization',
    'src',
    'pages',
    'AdminWorkspacePage.tsx',
  ));
  assert.equal(workspacePage.includes('PreferenceNotice'), false, 'workspace save outcomes must be toasts, not an overlay notice');
});
