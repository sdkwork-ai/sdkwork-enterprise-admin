# REVIEW-20261214 — Enterprise Admin PC Visual & Interaction Audit

Date: 2026-12-14
Surface: `apps/sdkwork-enterprise-admin-pc` (PC console, 47 routes from `ConsolePageId`)

## Scope and method

The whole PC console was inventoried from the navigation authority (`core/src/navigation.ts`) and the
47 page ids were walked against their owning packages. All 17 authored PC stylesheets (the app shell plus
every feature package) and the changed React components were reviewed for:

- typography legibility, line-height and clipping;
- responsive grid/flex min-content behaviour and page-level horizontal overflow;
- compact-column layouts (role list, table actions, card grids, pagination, tab bars);
- chart label geometry at desktop and phone widths;
- keyboard/focus primitives on the two shared catalog pickers.

**Rendered harness evidence.** A temporary, test-only Vite harness in `.tmp/visual-audit/` mounted the
real page components/styles with SDK-shaped service fakes in headless Chrome. No mock or fixture data is
present in production source. Captures covered:

| Sample | Viewports / state |
| --- | --- |
| `AdminOverviewPage` | 1440×1000 light zh-CN; 1024×900 dark en-US; 720×900 light zh-CN; 390×844 light zh-CN |
| `RoleListPanel` inside `.ea-roles-layout` | 1280/320px panel, 1024/280px dark en-US panel, 800/280px zh-CN panel |
| `AdminSkillsPage` — 客户端预览 / 技能列表 / 精选技能管理 / 分类管理 | 1440×1000 and 390×844 light zh-CN (8 captures) |
| `ExpertPickerDialog` and `SkillPickerDialog` | 1440×900 and 390×844, multi-select, selected/disabled rows |
| Login/auth surface | 1440×900 capture already recorded in `.tmp/pc-console-online3.png`; no regression in the shell/auth CSS changes |

Runtime measurements were complemented by the static route-by-route cascade review. The authenticated
production console was not used for these harness screenshots; the live IAM session/redirect boundary was
exercised only through the documented auth entry point.

## Defects found and fixed

| # | Surface | Finding | Fix |
| --- | --- | --- | --- |
| V1 | Every console page / dialog / form | The UI type scale had 402 declarations at 8–11px (plus 8–9px table headers, status badges, inputs, buttons and captions). The overview alone rendered 150 leaf elements below 11px; dense Chinese/English copy looked miniature and metadata below accessibility-comfortable size. | Raised the functional floor across 15 stylesheets: 8/9→11px, 10→12px, 11→12px, 12.5→13px; added the 11px floor for `<small>` inside tables. The only remaining sub-11px text is the deliberately scaled-down 5/6px appearance-preview miniature. Recorded the floor in the root design tokens comment. |
| V2 | Overview trend chart | The SVG used a fixed 720px viewBox, so its 12px axis labels rendered around 5px on a 390px phone and widened to ~19px on a 1440px desktop; the first/last x-axis labels were centre-anchored at the plot edge, clipping the final glyph (e.g. “12月12日”). | The chart now measures its container with `ResizeObserver`/`useLayoutEffect`, sets its viewBox to the measured width (min 280px), and reduces the x-label count on narrow charts. The first and last line-chart labels anchor to `start`/`end`; bar labels stay centred. Paddings were increased for the real 12px tick type. Added `overviewTrendChart.ui.test.tsx`. |
| V3 | Overview at 390px | Flexible `1fr` single-column grid tracks reached their min-content width; a wide table stretched the track to 478px and the page overflowed horizontally. Separately, the four 96px metric tabs could not fit and pushed the panel wider. | All 21 single-column responsive grid definitions now use `minmax(0, 1fr)`. The amount-metric tabs become a 2×2 grid at ≤520px. Verified page-level overflow is gone at 390/720/1024/1440. |
| V4 | Overview — model ranking at phone width | Auto-placement put the progress bar in row two and the value back in column one, splitting “70万” across two lines and left-aligning the metric. | Named mobile grid areas (`rank / model / bar / value`) keep the model name and metric on the top row, bar below the name, and a nowrap value in the trailing column. |
| V5 | Roles workspace — role list | In the 280–320px role column the four inline icon actions consumed 111px. Names wrapped character-by-character (“平 台 管 理 员”, then vertical at 280px), rows grew from 56px to 67–112px. | Compact 2×2 action rail (24px targets), single-line ellipsised name/slug, secondary “organization role” chip hidden in the ≤1100px compact column. All three layout cases now measure 56px single-line rows with no overflow. |
| V6 | Skills tabs / primary action at 390px | Six tabs did not fit in a non-scrolling tab row: “技能下发策略”, “成员自定义技能” and the page-level “+ 新建技能包” action were clipped off-screen. | Added a narrow-screen tab rule **after** the base tab cascade: tabs wrap and `.ea-tabs-actions` gets its own full-width row. This applies to all nine tabbed console pages. |
| V7 | Skills / components — action columns and badges | Multi-action cells wrapped their buttons vertically (e.g. 上移/下移/移出 in the featured table, five to six actions in categories); the collection badge in preview cards stretched to full card width because a flex-column item defaults to stretch. | Row-action rails stay on one line across agents/connectors/experts/plugins/skills; tables scroll inside their panel rather than stacking actions. Storefront badge gets `align-self: flex-start`. |
| V8 | Shared mobile pagination | With page numbers hidden, `justify-content: space-between` spread the arrows and jump form across the full row, leaving a sparse, hard-to-scan footer. | On ≤720px the page-size + previous/next controls group at the leading edge and the jump form sits at the trailing edge with `margin-left: auto`. |

## Regression tests added/updated

- `tests/visualPolish.contract.test.mjs` — 6 contract checks: type floor, `minmax(0,1fr)` grid tracks, role
  list rails/single-line names, overview chart/ranking geometry, mobile tab wrapping after base cascade,
  intrinsic storefront/row-action widths.
- `packages/.../admin-overview/tests/overviewTrendChart.ui.test.tsx` — line-chart edge anchors and
  viewBox/label positioning, bar-label centring.
- Updated `tabsLayout.test.mjs` to expect the intentional two-rule desktop + mobile tab-actions cascade.
- Updated the connectors row-action contract to the nowrap rail.

## Verification evidence (2026-12-14)

| Check | Result |
| --- | --- |
| Headless harness — overview at 1440/1024-dark/720/390 | 0 elements below 11px, no page-level overflow at all four widths; only the intentional visually-hidden `<h2>` is reported as clipped |
| Headless harness — skills 4 tabs at 1440 and 390 | 0 elements below 11px, 0 exposed overflow, 0 clipped text; tab wrap/action visibility confirmed at 390 |
| Headless harness — role list at 1280/1024/800 | single-row footer, no panel/row overflow, single-line role names, row height 56px, compact rows pass |
| Headless picker harness — expert/skill dialog at 1440/390 | dialog fits viewport, footer does not wrap, no exposed overflow, initial focus lands on Close |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 errors across 20 projects (230 pre-existing external sibling errors reported out of scope) |
| `node --test tests/*.test.mjs packages/*/tests/*.test.mjs` (PC app) | 637/637 pass |
| `pnpm exec vitest run --maxWorkers=2` (PC app) | 563/563 pass, 47/47 files |
| `node --test tests/repository-contract.test.mjs` (root) | 40/40 pass |
| `SDKWORK_OEM_DOMAIN=sdkwork.com pnpm --dir apps/sdkwork-enterprise-admin-pc build` | PASS → `dist/cloud/prod/` |

Residual risk: the checked-in harness is intentionally kept under `.tmp/` (ignored) rather than as a
production dependency. Runtime layout was exercised on representative pages plus all changed shared
primitives; the remaining pages were verified through the complete stylesheet/cascade sweep, existing
page-registry/UI tests, typecheck and production build. A future CI screenshot pass can reuse the same
harness approach and the contract tests guard the specific regressions above.

Unrelated pending OEM/config materialization changes in the working tree were not part of this review
and were not staged in the UI commit.
