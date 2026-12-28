# REVIEW-20261214 — Enterprise Admin PC Page Spacing Audit (AI Pages + Full Regression)

Date: 2026-12-14
Scope: every PC console page reachable from `ConsolePageId` (47 routes), with
deep checks on the AI-resources group (`models`, `skills`, `plugins`, `suites`,
`experts`, `connectors`, `apps`, `knowledge-bases`, `memories`, `instructions`,
`playbooks`) and the adjacent `agents` / `conversation-logs` surfaces; shared
shell components (drawer, modal, confirm dialog, table panel/toolbar,
pagination, settings, collection page); H5 shell and mini-program page
padding as a regression sweep.

Method: static cascade audit — every `padding`/`margin`/`gap` declaration in
the 17 PC stylesheets cross-checked against the rendered class structure of
each page (root classes, direct children of padding-less containers, two-class
padding combinations, negative-margin bleeds), with sibling pages as the
reference geometry. The documented correct pattern is
`.ea-skills-manage-intro` (skills page): a line that sits directly inside
`.ea-table-panel` (padding: 0, overflow: hidden) carries its own
`padding: 16px 18px 0`. `.ea-content` owns the single page inset
(32px sides / 16px top, 16px sides ≤720px). No live-browser screenshot pass
was possible in this session (no Playwright/Puppeteer installed and the
console requires IAM sign-in); layout was verified from the final cascade
and the production build output instead.

## Defects found and fixed

| # | Page(s) | Defect | Evidence | Fix |
| --- | --- | --- | --- | --- |
| S1 | plugins (manage tab) | `.ea-plugins-manage-intro` is a direct child of `.ea-table-panel` but had `margin` only — its text hugged the panel's left border and clipped against the rounded corner. | `AdminPluginsPage.tsx:756` inside `section.ea-panel.ea-table-panel`; `plugins.css` defined no padding for the class. Skills carries the inset and documents why. | `plugins.css`: added `.ea-table-panel > .ea-plugins-manage-intro { margin: 0; padding: 16px 18px 0; }`. |
| S2 | experts (experts tab) | Same defect for `.ea-experts-manage-intro`. | `AdminExpertsPage.tsx:699`; `experts.css` margin-only rule. | `experts.css`: added the scoped direct-child rule with the same inset. |
| S3 | applications (list tab) | Same defect for `.ea-applications-manage-intro`. | `AdminApplicationsPage.tsx:516`; `applications.css` margin-only rule. | `applications.css`: added the scoped direct-child rule with the same inset. |
| S4 | connectors (categories tab) | `.ea-connectors-manage-intro` had **no CSS rule at all** — the hint rendered flush against the panel border with browser-default paragraph margins. | `AdminConnectorsPage.tsx:557`; no definition in `connectors.css`/`connectors-preview.css`. | `connectors.css`: defined the intro with `margin: 0; padding: 16px 18px 0` and the sibling typography (muted, 11px, 1.6). |
| S5 | experts (client preview) | Preview catalog stacked two paddings: `.ea-experts-panel-body` 18px + `.ea-experts-preview-catalog` 16px sides / 40px bottom = 34px side inset and 58px bottom tail, against 18px / 42–50px on every sibling preview (skills, plugins, applications, connectors). | `AdminExpertsPage.tsx:2798` carries both classes; sibling previews add no side padding over the panel body. | `experts.css`: preview catalog padding is now `8px 0 32px` (panel body keeps the 18px sides; 8px top and 32px bottom match the plugins preview). |
| S6 | agents, agent editor, conversation logs | Page roots added asymmetric inline padding (`padding-right: 8px` on `.ea-agents-page`/`.ea-conversation-logs-page`, `10px` on `.ea-agents-editor`), so these pages' right edge sat 8–10px short of the uniform 32px content inset every other page uses. The ≤600px resets confirm it was a compensation hack, not geometry. | `admin-agents/src/styles.css:1,57,247`; `conversationLogs.css:1,41`; no other page root defines padding/margin. | Removed the three root rules and their ≤600px resets; `.ea-content` (plus its `scrollbar-gutter: stable`) already reserves the gutter uniformly. |
| S7 | every drawer/modal form (all packages) | A validation/operation `.ea-message` leading `.ea-drawer-body`/`.ea-modal-body` touched the first form field: message margin 0, field margin-top 0, no body rule between them. The agents/experts custom dialogs already patched this locally with `margin-bottom: 18px`; shell drawers (58 `.ea-drawer-body` usages) had no equivalent. | Shell `styles.css` drawer-body rule had no message rhythm; e.g. `AdminSkillsPage.tsx:2518`, `CollectionPage.tsx:422`. | Shell `styles.css`: `.ea-drawer-body > .ea-message, .ea-modal-body > .ea-message { margin-bottom: 18px; }`. |
| S8 | custom instructions (create dialog) | The dialog nests a full `.ea-drawer-header` + `.ea-drawer-form`/`.ea-drawer-body` inside the padded `.ea-confirm-dialog` (24px), stacking to a 48px inset on every edge and a 38px top offset for the title — against the 24px drawer standard used by every other form dialog. | `AdminInstructionsPage.tsx:408-418`; the only confirm-dialog in the codebase that contains a drawer header. | Shell `styles.css`: `.ea-confirm-dialog:has(> .ea-drawer-header) { padding: 0; overflow: hidden; }` plus `.ea-confirm-actions` bottom padding, mirroring the agents/experts create-dialog pattern. |

## Checked and confirmed correct (no change)

- Page roots of all other surfaces (overview, org/roles, seats, models,
  knowledge-bases, memories, instructions list, playbooks, usage, analytics,
  audit logs, orders, commerce, observability, subscriptions, downloads,
  appearance, workspace, settings/collection/unavailable pages) define no
  padding/margin; `:has(.ea-fill-page)` / `:has(.ea-org-page)` /
  `:has(.ea-models-groups-page)` content overrides are uniform
  (bottom inset 24px, pane scroll ownership documented in place).
- Client-downloads panel heading already carries its own inset
  (`clientDownloads.css`), the same pattern as S1–S4.
- Two-class padding combinations across all TSX (panel+table-panel,
  confirm+create dialog, overlay variants, picker dialogs) are intentional
  overrides decided by stylesheet order, each documented where it matters.
- Negative margins are intentional: sr-only utility, chart-summary optical
  pull (−2px), confirm-dialog footer bleed paired with the dialog padding
  (24px / 20px at ≤720px), and the −6px field hint/error pull-in shared by
  the shell and agents form fields.
- Settings sections use grid `gap: 18px` with no section margin (the audited
  `margin-top: 16px` was `scroll-margin-top`).
- Models groups workspace header/search/list gaps are single 12px steps
  (the search field sits between header and list).
- H5 shell: uniform 20px page gutters with safe-area insets on the login
  surface. Mini-program: single `.page` padding with safe-area insets.
  No AI pages exist on either surface.

## Regression test

`apps/sdkwork-enterprise-admin-pc/tests/spacingLayout.contract.test.mjs`
locks S1–S8: no page-root spacing rules, every used `*-manage-intro` class is
styled, direct-child intro insets on all five AI manage tabs, the experts
preview padding, the drawer-body message rhythm, and the confirm-dialog
`:has` guard. It follows the `tableAdaptive.contract.test.mjs` pattern and
runs under the existing `node --test tests/*.test.mjs` gate.

## Verification evidence (2026-12-14)

| Command | Result |
| --- | --- |
| `node --test tests/spacingLayout.contract.test.mjs` (PC app) | 6/6 pass |
| `node --test tests/*.test.mjs packages/*/tests/*.test.mjs` (PC app) | 628/628 pass |
| `pnpm exec vitest run` (PC app) | 553/554 pass; `agentsCreateFlow.ui.test.tsx` failed once on a busy-flag wait under parallel load and passed 9/9 standalone on re-run — CSS-only changes cannot affect its role queries |
| `pnpm typecheck` (PC app) | own projects 0 errors (230 external sibling errors reported as out-of-scope by the gate) |
| `pnpm build` (PC app) | PASS (`dist/cloud/prod`); built CSS verified to contain the new intro/preview/shell rules and to no longer contain `.ea-agents-page` padding |
| `node --test tests/repository-contract.test.mjs` (repo root) | 40/40 pass |

Residual risk: spacing was verified from the cascade and build output, not
from rendered pixels. A future visual pass (Playwright screenshot sweep per
page at desktop and ≤720px widths) is recommended when browser automation is
available in the workspace.
