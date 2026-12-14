# REVIEW-20261215 — Enterprise Admin PC Visual & Interaction Audit (Round 2)

Date: 2026-12-15
Surface: `apps/sdkwork-enterprise-admin-pc`
Builds on: `REVIEW-20261214-enterprise-admin-visual-interaction-audit.md` (commit `564d4cd`)

## Scope and method

The first pass graded typography, the overview chart, role list, mobile tabs/pagination, and two picker
dialogs. This round expanded **rendered component coverage** beyond the first sample:

- the shell itself — desktop light zh-CN, 1024 dark en-US, 390/320 mobile with the navigation drawer opened
  (real `EnterpriseAdminApp`, real `EnterpriseAdminShell`, stateful locale/theme persistence, open/close
  navigation);
- `AdminModelsPage` — 8 modality tabs × 3 viewports (zh-CN light 1440/390, en-US dark 1024);
- `AdminExpertsPage` — 4 tabs × 3 viewports;
- `AdminApplicationsPage` — 6 tabs × 3 viewports;
- `AdminConnectorsPage` — 4 tabs × 3 viewports;
- the previously covered Overview, Skills, Roles, and shared pickers re-run as regression.

Each rendered page ran the real component + real stylesheet against an SDK-shaped in-memory service in a
test-only headless-Chrome Vite harness under `.tmp/visual-audit/`. For every tab the harness measured the
count of functional text below 11px, exposed/obscured overflow, clipped text, and (for cards) actual
bounding geometry; then captured a screenshot for visual review. No harness or fixture code is in
production source.

## Defects found and fixed in round 2

| # | Surface | Finding | Fix |
| --- | --- | --- | --- |
| V9 | Expert and App catalogue previews inside `.ea-fill-page` | The fill-page rule gave the scrolling card grid `flex: 1`, so a short result set (1–5 cards in five columns) stretched every card to the full panel height: expert cards became 450–580px tall, with the description at the top and usage/action pinned ~300px below. | Added `align-content: start` to the shared preview-grid fill rule (skills/experts/plugins/applications). Rows now take their intrinsic height; remaining pane space stays below. Verified expert cards return to ~122px and app cards to 150px in both light and dark. |
| V10 | Expert preview card titles | Long English expert names were forced into a single nowrap line and truncated to “Interface d…” / “Ops reliability spec…” even though the card had vertical space. | The card name now uses a 2-line clamp at the same 14.5px/21px metrics, matching the card's two-line description. No more artificial mid-title ellipsis. |
| V11 | App preview card titles | Long app names were truncated on one line (“Customer support h…”). | Same 2-line clamp (13px/18px), so “Customer support hub for global teams” is fully visible. |
| V12 | Expert list badge cell | The API can return an empty `badgeCode` string (only `null` was guarded). That rendered an empty colored status dot + empty pill. | Empty or whitespace-only badge codes now render the localized “Not provided” value in both the list and the detail summary. Added a UI regression test. |
| V13 | Connector preview cards | At desktop card width (~323px), the icon + content + inline actions squeezed the content column to ~117px; the second card's title broke into 1–3 word lines and the description wrapped several lines. Measured title width 60px. | Connector cards now always wrap: icon + content share the top row (243px content at desktop) and the action pair occupies a full-width bottom row aligned right. Both long names now render on two lines with the summary beneath; card height is 118px. |
| V14 | Mobile Applications pagination | The Applications list uses a flat `ea-pagination` row (summary, spacer, page-size, Previous/Next) rather than the grouped pagination primitives. The ≤720px shell rule switched all `.ea-pagination` to a column, so its 5 direct children stacked as five lines, with the spacer forcing gaps. | A narrow-screen rule targets only flat pagination rows (`:not(:has(.ea-pagination-controls, .ea-pagination-summary))`): keep flex-row wrapping, summary on its own line, then size + Previous + Next on one compact row. Grouped pagination still stacks as before. |
| V15 | Mobile topbar / navigation | The desktop sidebar-collapse handle was only hidden for the already-collapsed variant, so on mobile an extra circular arrow/close button overlapped the workspace switcher/logo in both the closed and open states (visible in the 390/320 screenshots). There were two close controls when the drawer opened. | On ≤720px hide `.ea-collapse-button` (both default and collapsed variants) unconditionally; navigation remains owned by the single topbar hamburger whose icon switches to X when open. |
| V16 | Connector toolbar server selector | A long server name in the native `<select>` gave the select label an intrinsic width of 410px inside the 346px panel; the panel's `overflow: hidden` silently cut ~64px of the control and dialog. | `.ea-select-field` now declares `min-width: 0; max-width: 100%`, and its `<select>` declares `min-width: 0` at all widths with ellipsis overflow. The server selector now stays inside the 390px panel; all other toolbar selects benefit from the same shrinkability guard. |

No issue was found in the Models page (8 modality tabs × 3 viewports: 0 small text, 0 overflow/clipping), in
the shell's dense nav labels at 320px, or in dark-mode contrast for the newly rendered pages. The remaining
checked "overflow" reports were intentional internal scrollports (the wide tables inside `.ea-table-scroll`,
the connector category rail, and the visually-hidden `.ea-sr-only` headings).

## Regression tests added

- `tests/visualPolish.contract.test.mjs` now 11 checks, adding: fill-page preview-grid `align-content`,
  mobile hide of the desktop collapse handle, flat-pagination mobile behaviour, shrinkable toolbar selects,
  2-line clamp on expert/app card titles, connector card top-row content + bottom-row actions.
- `packages/.../admin-experts/tests/expertsPage.ui.test.tsx` adds the empty `badgeCode` presentation case.

## Verification evidence (2026-12-15)

| Check | Result |
| --- | --- |
| Headless harnesses — 9 runs (roles, overview, skills, pickers, models, experts, applications, connectors, shell) | all exit 0; latest combined sweep shows no page-level horizontal overflow and no <11px functional text on rendered page content |
| Models: 8 tabs × 3 viewports | 24/24 tabs clean (0 tiny, 0 exposed/clipped) |
| Experts: 4 tabs × 3 viewports | 12/12 tabs clean after V9–V12 |
| Applications: 6 tabs × 3 viewports | 18/18 tabs clean after V9/V11/V14 |
| Connectors: 4 tabs × 3 viewports | 12/12 checks passed; server selector hidden overflow gone after V16; only the expected internal table-scroll width remains |
| Shell: 1440 / 1024 dark / 390 / 320 with mobile nav open | no body overflow, 0 tiny labels, 0 truncated nav labels, sidebar open confirmed at 390/320, collapse handle removed after V15 |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 across 20 projects (231 external sibling errors reported out of scope) |
| `node --test tests/*.test.mjs packages/*/tests/*.test.mjs` (PC app) | 642/642 pass |
| `pnpm exec vitest run --maxWorkers=2` (PC app) | 564/564 pass, 47/47 files |
| `SDKWORK_OEM_DOMAIN=sdkwork.com pnpm --dir apps/sdkwork-enterprise-admin-pc build` | PASS → `dist/cloud/prod/` |
| `node --test tests/repository-contract.test.mjs` (root) | 39/40; the single failure is the concurrently changed `etc/oem/birdcoder/oem.json` (staged binding now carries a repository anchor) — outside this UI change and not staged here |

## Residual risk

Headless harness data is test-only and deliberately not committed as production fixtures. Runtime coverage
now includes the shared shell, the densest AI management pages, all four shared catalog pickers/dialogs,
and the representative table/action/pagination/list primitives; the remaining routes stay covered by the
route coverage suite and the static cascade contracts rather than individual screenshots. Any future page
that introduces a new card/table/tab pattern should add a harness tab entry and a contract invariant.

The working tree concurrently carries unrelated OEM/topology materialization edits (including the
`birdcoder` anchor change that fails the pre-existing staged-binding repository contract). They are not
part of this UI commit and were left unstaged.
