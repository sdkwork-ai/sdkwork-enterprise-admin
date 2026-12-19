import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const read = (...segments) => fs.readFileSync(path.join(APP_ROOT, ...segments), 'utf8');

/** Declarations of one selector block, whitespace-normalized. */
function ruleBody(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(source);
  return match === null ? null : match[1].replace(/\s+/gu, ' ').trim();
}

test('the subscription page scopes the shared plan-card layout overrides', () => {
  const page = read(
    'packages',
    'sdkwork-enterprise-admin-pc-admin-subscription',
    'src',
    'pages',
    'TeamSubscriptionPage.tsx',
  );
  assert.match(page, /className="ea-page-stack ea-subscription-page"/u);

  const styles = read('src', 'styles.css');
  const header = ruleBody(styles, '.ea-subscription-page [data-team-plan-cards] > div:first-child');
  assert.ok(header?.includes('flex-wrap: wrap'), 'the plan-card header must wrap instead of squeezing its title');

  const title = ruleBody(
    styles,
    '.ea-subscription-page [data-team-plan-cards] > div:first-child > div:first-child',
  );
  assert.ok(title?.includes('flex: 1 1 18rem'), 'the title must keep a readable flex basis');
  assert.ok(title?.includes('min-width: min(100%, 18rem)'), 'the title must not collapse to one-character width');

  const controls = ruleBody(
    styles,
    '.ea-subscription-page [data-team-plan-cards] > div:first-child > div:last-child',
  );
  assert.ok(controls?.includes('flex-shrink: 1'), 'the cycle-tab row must be allowed to shrink');
  assert.ok(controls?.includes('min-width: 0'), 'the cycle-tab row must not force an intrinsic minimum width');

  const tabs = ruleBody(styles, '.ea-subscription-page [data-team-cycle-tabs]');
  assert.ok(tabs?.includes('min-width: 0'), 'the cycle-tab strip must shrink before pushing the title');
  assert.ok(tabs?.includes('max-width: 100%'), 'the cycle-tab strip must stay inside its container');
});
