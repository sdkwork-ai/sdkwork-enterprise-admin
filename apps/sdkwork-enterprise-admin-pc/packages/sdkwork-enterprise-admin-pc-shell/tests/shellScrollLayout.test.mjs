import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const stylesSource = readFileSync(
  new URL('../src/styles.css', import.meta.url),
  'utf8',
);
const shellSource = readFileSync(
  new URL('../src/EnterpriseAdminShell.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(
  new URL('../src/EnterpriseAdminApp.tsx', import.meta.url),
  'utf8',
);
const agentsStylesSource = readFileSync(
  new URL('../../sdkwork-enterprise-admin-pc-admin-agents/src/styles.css', import.meta.url),
  'utf8',
);
const rootStylesSource = readFileSync(
  new URL('../../../src/index.css', import.meta.url),
  'utf8',
);

test('the app root locks the viewport while the shell bounds the content pane', () => {
  assert.match(rootStylesSource, /html,\s*body,\s*#root \{[^}]*height: 100%;[^}]*overflow: hidden;/us);
  assert.match(
    stylesSource,
    /\.ea-app \{[^}]*height: 100dvh;[^}]*grid-template-rows: var\(--ea-header-height\) minmax\(0, 1fr\);[^}]*overflow: hidden;/us,
  );
  assert.doesNotMatch(stylesSource, /grid-template-rows: var\(--ea-header-height\) minmax\(calc\(100vh/u);
});

test('the right-hand content pane is the single vertical scroll container for every page', () => {
  assert.match(
    stylesSource,
    /\.ea-workspace \{[^}]*height: 100%;[^}]*min-height: 0;[^}]*overflow: hidden;/us,
  );
  assert.match(
    stylesSource,
    /\.ea-content \{[^}]*height: 100%;[^}]*min-height: 0;[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/us,
  );
});

test('no page-specific shell fixups remain: org pages opt out, knowledge pages use the shared fill layout', () => {
  assert.doesNotMatch(stylesSource, /\.ea-app:has\(\.ea-knowledge-page\)/u);
  assert.match(
    stylesSource,
    /\.ea-app:has\(\.ea-org-page\) \.ea-content \{[^}]*overflow: hidden; \}/u,
  );
  // At <=920px the org/roles layouts stack into explicit-height panels, so
  // the pane itself must scroll again or the lower panels are unreachable.
  const stackedOrgRules = stylesSource.match(/@media \(max-width: 920px\) \{[\s\S]*?\.ea-org-page \{ height: auto; \}/u);
  assert.ok(stackedOrgRules !== null, 'expected the <=920px org stacking block');
  assert.match(
    stackedOrgRules[0],
    /\.ea-app:has\(\.ea-org-page\) \.ea-content \{ height: 100%; overflow-y: auto; \}/u,
  );
});

test('fill pages stretch their table panels to the pane height with internal scrolling', () => {
  // Shared contract for every table/list-primary page (.ea-fill-page):
  // the pane stops scrolling, table panels share the remaining height,
  // and the table area scrolls internally under a sticky header while
  // toolbar/state/pagination stay pinned.
  assert.match(
    stylesSource,
    /\.ea-app:has\(\.ea-fill-page\) \.ea-content \{[^}]*overflow: hidden; \}/u,
  );
  assert.match(stylesSource, /\.ea-fill-page \{ height: 100%; min-height: 0; \}/u);
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-panel \{[^}]*min-height: 0; flex: 1;[^}]*flex-direction: column;[^}]*overflow: hidden; \}/u,
  );
  assert.match(stylesSource, /\.ea-fill-page \.ea-table-panel\[hidden\] \{ display: none; \}/u);
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-scroll \{[^}]*flex: 1 1 auto; overflow: auto;/u,
  );
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-scroll > \.ea-table thead \{ position: sticky; top: 0;/u,
  );
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-scroll > \.ea-table:has\(> tbody > tr:only-child \.ea-table-state\) \{ height: 100%; \}/u,
  );
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-panel > \.ea-skills-panel-body/u,
  );
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-panel > \.ea-skills-panel-body[^{]*\{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain; \}/us,
  );
  // At <=960px the pane scrolls again and panels size to their content.
  assert.match(
    stylesSource,
    /\.ea-app:has\(\.ea-fill-page\) \.ea-content \{ height: 100%; overflow-y: auto; \}/u,
  );
  assert.match(stylesSource, /\.ea-fill-page \{ height: auto; \}/u);
});

test('the groups workspace fills the available content height with internally scrolling panels', () => {
  // Same fixed-height contract as the org/roles pages: the pane stops
  // scrolling and the workspace stretches to the remaining pane height.
  assert.match(
    stylesSource,
    /\.ea-app:has\(\.ea-models-groups-page\) \.ea-content \{[^}]*overflow: hidden; \}/u,
  );
  assert.match(stylesSource, /\.ea-models-groups-page \{ height: 100%; min-height: 0; \}/u);
  assert.match(
    stylesSource,
    /\.ea-models-groups-page \.ea-models-tabpanel \{[^}]*min-height: 0; flex: 1;/u,
  );
  assert.match(
    stylesSource,
    /\.ea-groups-workspace \{[^}]*min-height: 0; flex: 1;[^}]*align-items: stretch;/u,
  );
  assert.doesNotMatch(stylesSource, /\.ea-groups-workspace \{[^}]*align-items: start;/u);
  assert.match(
    stylesSource,
    /\.ea-groups-list-panel \{[^}]*flex-direction: column; overflow: hidden; \}/u,
  );
  assert.match(stylesSource, /\.ea-group-list \{[^}]*overflow-y: auto;/u);
  assert.match(
    stylesSource,
    /\.ea-groups-detail-panel > \.ea-panel \{[^}]*flex: 1;[^}]*overflow: hidden; \}/u,
  );
  assert.match(
    stylesSource,
    /\.ea-groups-detail-panel \.ea-table-panel > \.ea-table-scroll \{[^}]*overflow: auto;/u,
  );
  // At <=960px the workspace stacks into explicit-height panels, so the
  // pane itself must scroll again or the detail panel is unreachable.
  assert.match(
    stylesSource,
    /\.ea-app:has\(\.ea-models-groups-page\) \.ea-content \{ height: 100%; overflow-y: auto; \}/u,
  );
  assert.match(stylesSource, /\.ea-models-groups-page \{ height: auto; \}/u);
});

test('the skills client preview catalog scrolls inside the fill-page panel', () => {
  // The preview stacks the featured strip and the recommended grid inside one
  // panel body; that whole catalog is the scroll region instead of being
  // clipped by the fill-page panel's overflow.
  assert.match(
    stylesSource,
    /\.ea-fill-page \.ea-table-panel > \.ea-skills-panel-body\.ea-skills-preview-catalog \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;[^}]*scrollbar-gutter: stable; \}/u,
  );
  assert.match(
    stylesSource,
    /@media \(max-width: 960px\) \{[\s\S]*?\.ea-fill-page \.ea-table-panel > \.ea-skills-panel-body\.ea-skills-preview-catalog \{ flex: none; overflow-y: visible; \}/u,
  );
});

test('the mobile shell keeps the workspace below the topbar as the scroll bound', () => {
  const mobileBlock = stylesSource.match(/@media \(max-width: 720px\) \{[\s\S]*?\.ea-sidebar \{/u);
  assert.ok(mobileBlock !== null, 'expected the <=720px shell block');
  assert.match(
    mobileBlock[0],
    /\.ea-workspace \{[^}]*height: calc\(100dvh - var\(--ea-header-height\)\);/u,
  );
});

test('sticky elements inside the pane use content-relative offsets, not document offsets', () => {
  assert.match(stylesSource, /\.ea-section-nav \{[^}]*position: sticky; top: 16px;/u);
  assert.match(stylesSource, /\.ea-appearance-preview \{[^}]*position: sticky; top: 16px;/u);
  assert.match(stylesSource, /\.ea-settings-section \{[^}]*scroll-margin-top: 16px;/u);
  assert.doesNotMatch(stylesSource, /top: 92px|scroll-margin-top: 92px/u);
  assert.match(
    agentsStylesSource,
    /\.ea-agents-prompt-panel, \.ea-agents-preview-panel \{[^}]*position: sticky; top: 16px;/u,
  );
});

test('every route change resets the content pane scroll, including sub-routes', () => {
  assert.match(shellSource, /const scrollResetKey = routeKey \?\? activePage;/u);
  assert.match(shellSource, /mainContent\.scrollTop = 0;/u);
  assert.match(appSource, /routeKey=\{`[^`]*route\.pageId\}:[^`]*route\.agentId[^`]*`\}/u);
});
