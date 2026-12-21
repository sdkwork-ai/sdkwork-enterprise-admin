import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Commerce list layout contract.
 *
 * The commerce page is a fill page with a tab strip. Its toolbar and
 * pagination keep their natural height; everything between them (loading,
 * error, empty, and the table itself) lives in one growing list region so the
 * panel always consumes the available height and only the table scrolls.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_ROOT = path.join(APP_ROOT, 'packages');
const SHELL_STYLES = path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-shell', 'src', 'styles.css');
const COMMERCE_PAGE = path.join(
  PACKAGES_ROOT,
  'sdkwork-enterprise-admin-pc-admin-commerce',
  'src',
  'components',
  'CommercePage.tsx',
);

const read = (file) => fs.readFileSync(file, 'utf8');

function ruleBody(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`,'u').exec(source);
  return match === null ? null : match[1].replace(/\s+/gu, ' ').trim();
}

test('commerce list region consumes the remaining panel height', () => {
  const styles = read(SHELL_STYLES);
  const list = ruleBody(styles, '.ea-fill-page .ea-commerce-list');
  assert.ok(list !== null, 'commerce list region rule missing');
  for (const declaration of ['display: flex', 'min-height: 0', 'flex: 1 1 auto', 'flex-direction: column', 'overflow: hidden']) {
    assert.ok(list.includes(declaration), `commerce list region must declare ${declaration}`);
  }
  const scroll = ruleBody(styles, '.ea-fill-page .ea-commerce-list > .ea-table-scroll');
  assert.ok(
    scroll !== null && scroll.includes('flex: 1 1 auto') && scroll.includes('overflow: auto'),
    'commerce table scrollport must grow and scroll inside the list region',
  );
  const state = ruleBody(styles, '.ea-fill-page .ea-commerce-list > .ea-table-state');
  assert.ok(
    state !== null && state.includes('flex: 1 1 auto') && state.includes('min-height: 0'),
    'commerce loading/empty/error states must grow with the list region',
  );
  const mobile = styles.match(/@media \(max-width: 960px\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.ok(
    mobile.includes('.ea-fill-page .ea-commerce-list { flex: none; overflow: visible; }'),
    'narrow layouts must release the fixed-height list region',
  );
  assert.ok(
    mobile.includes('.ea-fill-page .ea-commerce-list > .ea-table-state { min-height: 200px; flex: none; }'),
    'narrow layouts must restore the minimum state height',
  );
});

test('commerce page wraps every list state and table in the growing list region', () => {
  const page = read(COMMERCE_PAGE);
  const start = page.indexOf('<div className="ea-commerce-list">');
  const end = page.indexOf('<div className="ea-pagination">', start);
  assert.ok(start !== -1 && end > start, 'commerce list region markup missing');
  const region = page.slice(start, end);
  for (const marker of [
    "state.status === 'loading'",
    "state.status === 'error'",
    "state.status === 'ready' && currentPage?.items.length === 0",
    '<OrderTable',
    '<AttemptTable',
    '<RefundTable',
    '<OrderRefundRequestTable',
    '<TeamSubscriptionTable',
    '<CampaignTable',
  ]) {
    assert.ok(region.includes(marker), `commerce list state/table ${marker} must render inside .ea-commerce-list`);
  }
  assert.ok(
    region.includes('<div className="ea-table-state"><div className="ea-message is-error" role="alert">'),
    'commerce error state must fill the list region through .ea-table-state',
  );
  const pagination = page.indexOf('<div className="ea-pagination">');
  assert.ok(pagination === end, 'commerce pagination must stay outside the growing list region');
});

test('memberships page keeps one primary table and opens the plan catalog separately', () => {
  const page = read(COMMERCE_PAGE);
  const listStart = page.indexOf('<div className="ea-commerce-list">');
  const listEnd = page.indexOf('<div className="ea-pagination">', listStart);
  const list = page.slice(listStart, listEnd);
  assert.ok(list.includes('<TeamSubscriptionTable'), 'team subscriptions must be the primary table');
  assert.ok(!list.includes('MembershipPlanTable'), 'the plan catalog must not render as a second page table');
  assert.ok(!list.includes('messages.membershipPlans'), 'plan catalog copy must stay outside the subscription list');
  const modal = page.indexOf('<MembershipPlanCatalogDialog');
  assert.ok(modal > listEnd, 'the plan catalog dialog must mount outside the primary table region');

  const styles = read(SHELL_STYLES);
  assert.ok(styles.includes('.ea-commerce-plan-cards { display: grid;'), 'the plan catalog must render as cards, not a table');
  assert.ok(!styles.includes('.ea-commerce-plans-table'), 'the obsolete second table width must be removed');
});

test('promotions page keeps one campaign table and opens the offer catalog separately', () => {
  const page = read(COMMERCE_PAGE);
  const listStart = page.indexOf('<div className="ea-commerce-list">');
  const listEnd = page.indexOf('<div className="ea-pagination">', listStart);
  const list = page.slice(listStart, listEnd);
  assert.ok(list.includes('<CampaignTable'), 'campaigns must be the primary table');
  assert.ok(!list.includes('<OfferTable'), 'offers must not render as a second page table');
  assert.ok(!list.includes('messages.offers'), 'offer catalog copy must stay outside the campaign list');
  const modal = page.indexOf('<PromotionOfferCatalogDialog');
  assert.ok(modal > listEnd, 'the offer catalog dialog must mount outside the primary table region');

  const styles = read(SHELL_STYLES);
  assert.ok(styles.includes('.ea-commerce-campaigns-table { min-width: 860px; }'), 'the campaign table must use the compact seven-column width');
  assert.ok(!styles.includes('.ea-commerce-offers-table'), 'the obsolete second table width must be removed');
});
