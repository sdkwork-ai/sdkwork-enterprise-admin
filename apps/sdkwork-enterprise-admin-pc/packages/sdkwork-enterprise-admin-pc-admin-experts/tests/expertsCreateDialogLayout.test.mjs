import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pageSource = readFileSync(
  new URL('../src/pages/AdminExpertsPage.tsx', import.meta.url),
  'utf8',
);
const stylesSource = readFileSync(
  new URL('../src/pages/experts.css', import.meta.url),
  'utf8',
);
const agentsStylesSource = readFileSync(
  new URL('../../sdkwork-enterprise-admin-pc-admin-agents/src/styles.css', import.meta.url),
  'utf8',
);
const shellStylesSource = readFileSync(
  new URL('../../sdkwork-enterprise-admin-pc-shell/src/styles.css', import.meta.url),
  'utf8',
);

test('create-expert overlay reserves exactly the dialog max-height budget', () => {
  assert.match(pageSource, /ea-overlay ea-experts-overlay/u);
  assert.match(
    stylesSource,
    /\.ea-experts-overlay \{[^}]*padding-top: 5vh;[^}]*padding-bottom: 5vh;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-experts-create-dialog \{[^}]*max-height: calc\(100dvh - 10vh\);/us,
  );
});

test('create-expert footer is not bled outside the padded confirm dialog', () => {
  // The shared .ea-confirm-dialog footer bleeds with negative margins that
  // assume dialog padding. The create dialog sets padding: 0, so its footer
  // must reset the margin and stay shrink-proof inside the flex column.
  assert.match(
    stylesSource,
    /\.ea-confirm-dialog\.ea-experts-create-dialog \.ea-drawer-footer \{[^}]*flex: 0 0 auto;[^}]*margin: 0;/us,
  );
});

test('create-expert form is a shrinkable flex column with a scrolling body', () => {
  assert.match(
    stylesSource,
    /\.ea-experts-create-dialog form \{[^}]*flex: 1;[^}]*min-height: 0;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-experts-dialog-body \{[^}]*flex: 1;[^}]*min-height: 0;[^}]*overflow-y: auto;/us,
  );
});

test('native select options carry the surface colors in both color modes', () => {
  assert.match(
    shellStylesSource,
    /\.ea-form-field select option[^{]*\{[^}]*background-color: var\(--ea-surface\);[^}]*color: var\(--ea-text\);/us,
  );
  assert.match(
    stylesSource,
    /\.ea-experts-create-dialog select option \{[^}]*background: var\(--ea-surface\);[^}]*color: var\(--ea-text\);/us,
  );
});

test('every expert renders an independent enlarged avatar, largest in the detail drawer', () => {
  assert.match(pageSource, /<ExpertAvatar expert=\{expert\} \/>/u, 'each catalog row must render its own avatar');
  assert.match(pageSource, /className=.*ea-experts-detail-identity/u, 'the detail drawer must carry the large avatar');
  assert.match(
    stylesSource,
    /\.ea-experts-avatar \{[^}]*width: 56px;[^}]*height: 56px;/us,
    'the list avatar must be enlarged well beyond inline text size',
  );
  assert.match(
    stylesSource,
    /\.ea-experts-avatar\.is-large \{ width: 88px; height: 88px;/us,
    'the detail avatar must be larger than the list avatar',
  );
  assert.match(
    stylesSource,
    /\.ea-experts-avatar-button \{[^}]*width: 96px;[^}]*height: 96px;/us,
    'the create-dialog upload avatar must be enlarged',
  );
});

test('agents create and picker dialogs share the same footer contract', () => {
  assert.match(
    agentsStylesSource,
    /\.ea-confirm-dialog\.ea-agents-create-dialog \.ea-drawer-footer,\s*\.ea-confirm-dialog\.ea-agents-picker-dialog \.ea-drawer-footer \{[^}]*margin: 0;/us,
  );
  assert.match(
    agentsStylesSource,
    /\.ea-agents-create-dialog form \{[^}]*flex: 1;[^}]*min-height: 0;/us,
  );
  assert.match(
    agentsStylesSource,
    /\.ea-agents-dialog-body \{[^}]*flex: 1;[^}]*min-height: 0;/us,
  );
});
