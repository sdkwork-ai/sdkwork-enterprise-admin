import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  createConsoleAuthorizationProjection,
  resolveConsoleNavigationVisibility,
} from '../src/authorization.ts';
import { consoleNavigation } from '../src/navigation.ts';

const iamKernelManifestPath = new URL(
  '../../../../../../sdkwork-iam/iam/modules/iam-kernel/iam.module.manifest.json',
  import.meta.url,
);

function loadRolePatterns() {
  const manifest = JSON.parse(readFileSync(iamKernelManifestPath, 'utf8'));
  const patterns = new Map();
  for (const grant of manifest.roles?.roleGrantExtensions ?? []) {
    patterns.set(grant.roleCode, Array.isArray(grant.patterns) ? grant.patterns : []);
  }
  return patterns;
}

function allowedPages(rolePatterns, roleCodes) {
  const scopes = roleCodes.flatMap((code) => {
    const patterns = rolePatterns.get(code);
    assert.ok(Array.isArray(patterns) && patterns.length > 0, `missing IAM role grants for ${code}`);
    return patterns;
  });
  const projection = createConsoleAuthorizationProjection(`test:${roleCodes.join(',')}`, scopes);
  return new Set(
    resolveConsoleNavigationVisibility(consoleNavigation, projection)
      .flatMap((group) => group.entries)
      .filter((entry) => entry.access === 'allowed')
      .map((entry) => entry.entry.id),
  );
}

const hasManifest = existsSync(iamKernelManifestPath);

test(
  'shipped IAM account roles produce distinct enterprise-admin interfaces',
  { skip: hasManifest ? false : 'sibling sdkwork-iam manifest is not present' },
  () => {
    const rolePatterns = loadRolePatterns();
    const admin = allowedPages(rolePatterns, ['platform_super_admin', 'org_admin', 'app_user']);
    const developer = allowedPages(rolePatterns, ['platform_developer', 'app_user']);
    const openDeveloper = allowedPages(rolePatterns, ['open_platform_developer', 'app_user']);
    const ops = allowedPages(rolePatterns, ['platform_ops', 'app_user']);
    const finance = allowedPages(rolePatterns, ['platform_finance', 'app_user']);
    const contentOperator = allowedPages(rolePatterns, ['platform_content_operator', 'app_user']);
    const manager = allowedPages(rolePatterns, ['org_admin', 'app_user']);
    const auditor = allowedPages(rolePatterns, ['org_auditor', 'app_user']);
    const orgFinance = allowedPages(rolePatterns, ['org_finance', 'app_user']);
    const orgOperations = allowedPages(rolePatterns, ['org_operations', 'app_user']);
    const platformSecurityAdmin = allowedPages(rolePatterns, ['platform_security_admin', 'app_user']);
    const platformAuditor = allowedPages(rolePatterns, ['platform_auditor', 'app_user']);
    const platformSupport = allowedPages(rolePatterns, ['platform_support', 'app_user']);
    const platformCommerceOperator = allowedPages(rolePatterns, ['platform_commerce_operator', 'app_user']);
    const platformMediaOperator = allowedPages(rolePatterns, ['platform_media_operator', 'app_user']);
    const platformModerator = allowedPages(rolePatterns, ['platform_moderator', 'app_user']);
    const platformAiOperator = allowedPages(rolePatterns, ['platform_ai_operator', 'app_user']);
    const platformDataAnalyst = allowedPages(rolePatterns, ['platform_data_analyst', 'app_user']);
    const orgMerchantAdmin = allowedPages(rolePatterns, ['org_merchant_admin', 'app_user']);
    const orgContentCreator = allowedPages(rolePatterns, ['org_content_creator', 'app_user']);
    const orgModerator = allowedPages(rolePatterns, ['org_moderator', 'app_user']);
    const orgAiOperator = allowedPages(rolePatterns, ['org_ai_operator', 'app_user']);
    const orgDataAnalyst = allowedPages(rolePatterns, ['org_data_analyst', 'app_user']);
    const appCreator = allowedPages(rolePatterns, ['app_creator', 'app_user']);
    const appGuest = allowedPages(rolePatterns, ['app_guest', 'app_user']);

    // Super admin sees every product-visible page.
    assert.ok(admin.has('overview'));
    assert.ok(admin.has('models'));
    assert.ok(admin.has('commerce'));
    assert.ok(admin.has('roles'));

    // System developer operates the tenant's application, model, observability,
    // and commerce surfaces, while organization manager stays on organization
    // administration and commercial member surfaces.
    for (const pageId of ['overview', 'accounts', 'roles', 'models', 'app-center', 'observability', 'commerce', 'workspace']) {
      assert.ok(developer.has(pageId), `developer should see ${pageId}`);
    }
    assert.ok(manager.has('accounts'));
    assert.ok(manager.has('roles'));
    assert.ok(manager.has('commerce'));
    assert.equal(manager.has('models'), false);
    assert.equal(manager.has('app-center'), false);

    // Open-platform developer is scoped to its own applications: it can open
    // the app center and personal surfaces, but no tenant administration.
    for (const pageId of ['workspace', 'app-center', 'appearance', 'oauth-official-accounts']) {
      assert.ok(openDeveloper.has(pageId), `open_developer should see ${pageId}`);
    }
    for (const pageId of ['roles', 'models', 'admin-logs', 'observability']) {
      assert.equal(openDeveloper.has(pageId), false, `open_developer must not see ${pageId}`);
    }

    // Operations owns runtime/audit/read-only IAM inspection, not models.
    for (const pageId of ['overview', 'accounts', 'roles', 'admin-logs', 'app-center', 'observability']) {
      assert.ok(ops.has(pageId), `ops should see ${pageId}`);
    }
    assert.equal(ops.has('models'), false, 'ops must not see models');

    // Finance owns commercial orders, payments and subscriptions, not IAM/apps/models.
    for (const pageId of ['overview', 'commerce', 'subscription', 'admin-logs', 'workspace']) {
      assert.ok(finance.has(pageId), `finance should see ${pageId}`);
    }
    for (const pageId of ['roles', 'models', 'app-center']) {
      assert.equal(finance.has(pageId), false, `finance must not see ${pageId}`);
    }

    // Content operations enters catalog/app metadata through the app center,
    // not tenant IAM, money, or model operations.
    for (const pageId of ['overview', 'app-center', 'apps', 'workspace', 'appearance']) {
      assert.ok(contentOperator.has(pageId), `content_operator should see ${pageId}`);
    }
    for (const pageId of ['roles', 'models', 'observability', 'admin-logs']) {
      assert.equal(contentOperator.has(pageId), false, `content_operator must not see ${pageId}`);
    }

    // Organization compliance/audit roles remain read-oriented and distinct
    // from the commercial and operational roles.
    assert.ok(auditor.has('admin-logs'));
    assert.ok(auditor.has('roles'));
    assert.ok(auditor.has('models'));
    assert.ok(orgFinance.has('commerce'));
    assert.ok(orgFinance.has('subscription'));
    assert.equal(orgFinance.has('roles'), false);
    assert.ok(orgOperations.has('commerce'));
    assert.equal(orgOperations.has('admin-logs'), false);

    // Platform security administration owns IAM/security settings and audit
    // logs, not deployed-application operations or model management.
    for (const pageId of ['overview', 'accounts', 'roles', 'admin-logs', 'security', 'open-platform', 'workspace']) {
      assert.ok(platformSecurityAdmin.has(pageId), `platform_security_admin should see ${pageId}`);
    }
    assert.equal(platformSecurityAdmin.has('app-center'), false);
    assert.equal(platformSecurityAdmin.has('models'), false);
    assert.equal(platformSecurityAdmin.has('orders'), false);

    // Platform compliance audit is read-oriented across IAM, orders, apps,
    // analytics and commerce surfaces, without runtime app administration.
    for (const pageId of ['overview', 'accounts', 'roles', 'admin-logs', 'orders', 'analytics', 'commerce']) {
      assert.ok(platformAuditor.has(pageId), `platform_auditor should see ${pageId}`);
    }
    assert.equal(platformAuditor.has('apps'), false);
    assert.equal(platformAuditor.has('app-center'), false);
    assert.equal(platformAuditor.has('models'), false);

    // Platform support handles customer tickets and order lookup, not role or
    // model administration.
    assert.ok(platformSupport.has('accounts'));
    assert.ok(platformSupport.has('commerce'));
    assert.equal(platformSupport.has('roles'), false);
    assert.equal(platformSupport.has('models'), false);

    // Platform commerce/media operations keep business surfaces separate from
    // IAM governance and each other's domains.
    assert.ok(platformCommerceOperator.has('commerce'));
    assert.equal(platformCommerceOperator.has('roles'), false);
    assert.equal(platformCommerceOperator.has('models'), false);
    assert.ok(platformMediaOperator.has('apps'));
    assert.equal(platformMediaOperator.has('roles'), false);
    assert.equal(platformModerator.has('workspace'), true);
    assert.equal(platformModerator.has('roles'), false);

    // Platform AI operations see AI resource surfaces, not IAM roles or orders.
    for (const pageId of ['models', 'skills', 'plugins', 'connectors', 'knowledge-bases', 'memories', 'experts', 'analytics']) {
      assert.ok(platformAiOperator.has(pageId), `platform_ai_operator should see ${pageId}`);
    }
    assert.equal(platformAiOperator.has('roles'), false);
    assert.equal(platformAiOperator.has('orders'), false);

    // Platform data analysis is read-only across analytics and commerce, with
    // no role or audit-log administration.
    for (const pageId of ['overview', 'analytics', 'commerce']) {
      assert.ok(platformDataAnalyst.has(pageId), `platform_data_analyst should see ${pageId}`);
    }
    assert.equal(platformDataAnalyst.has('roles'), false);
    assert.equal(platformDataAnalyst.has('admin-logs'), false);

    // Organization merchant administration owns member and commerce surfaces;
    // content creators, moderators and app roles stay outside IAM governance.
    assert.ok(orgMerchantAdmin.has('accounts'));
    assert.ok(orgMerchantAdmin.has('commerce'));
    assert.equal(orgMerchantAdmin.has('roles'), false);
    assert.equal(orgContentCreator.has('roles'), false);
    assert.equal(orgContentCreator.has('workspace'), true);
    assert.equal(orgModerator.has('roles'), false);
    assert.equal(orgModerator.has('workspace'), true);
    assert.ok(orgAiOperator.has('models'));
    assert.equal(orgAiOperator.has('roles'), false);
    assert.ok(orgDataAnalyst.has('overview'));
    assert.ok(orgDataAnalyst.has('commerce'));
    assert.ok(orgDataAnalyst.has('analytics'));
    assert.equal(orgDataAnalyst.has('roles'), false);
    assert.ok(appCreator.has('workspace'));
    assert.equal(appCreator.has('roles'), false);
    assert.equal(appGuest.has('roles'), false);
    assert.equal(appGuest.has('admin-logs'), false);

    // The interfaces are not identical across the shipped operator roles.
    const signatures = [developer, openDeveloper, ops, finance, contentOperator]
      .map((pages) => [...pages].sort().join(','));
    assert.equal(new Set(signatures).size, signatures.length);
  },
);
