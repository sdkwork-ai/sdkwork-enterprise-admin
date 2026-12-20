# Review — /seats seat-management page layout

- Status: implemented this round
- Date: `2026-12-20`
- Owner: `sdkwork-enterprise-admin` PC surface, `sdkwork-enterprise-admin-pc-admin-subscription`
- Business baseline: `docs/product/prd/PRD-workbuddy-seat-management.md` (FR-01, FR-02, FR-04,
  FR-06, FR-07, FR-09, FR-11, FR-12, FR-15) and the WorkBuddy reference screenshots.
- Prior rounds: `REVIEW-20261218-workbuddy-seat-alignment.md`,
  `REVIEW-20261216-seat-management-department-scope.md`.

## 1. Problem

After a seat subscription is activated, `/seats` (the commercial team-seat page,
`TeamSeatsPage`) rendered every module as a sibling in one `ea-page-stack ea-seats-page ea-fill-page`:

- the 11-metric-card `TeamSubscriptionSummary` (or the 7-card scoped summary),
- the global seat-policy panel,
- the assigned-seat list panel,
- the department-policy panel,
- the unmet-candidate panel,
- the member-blacklist panel,
- the change-log audit panel,
- the export panel.

`.ea-fill-page` pins the console content pane to the viewport and gives every direct non-table
panel `flex: 0 1 auto; overflow-y: auto`. With eight stacked modules, every panel collapsed to a
few dozen pixels and each got its own scrollbar; the seat list's `.ea-table-scroll` was measured at
`clientHeight: 0` against `scrollHeight: 1579` at 1600×900, so the roster could not be seen at all.

Measured on the baseline render (1600×900): 8 inner scroll containers (sections 45–109 px tall);
`.ea-content` itself had `overflow: hidden` because of the fill-page rule.

## 2. Change

Layout only — no service port, SDK operation, generated contract, or business rule changed.

| Area | Before | After |
| --- | --- | --- |
| Page scroll | `.ea-fill-page` fixed-height pane, per-module scrollbars | `.ea-fill-page` removed from `.ea-seats-page`; the console content pane is the single vertical scroll container |
| Overview | `TeamSubscriptionSummary` wall of 11 metric cards (or 7-card scoped summary) | `TeamSeatSummary`: plan title + status badge, one capacity sentence (`overviewEnterprise` / `overviewScoped`), usage progress bar, one inline fact row (utilization, seat policy, expiry, data updated, service availability) and the pool actions |
| Navigation | all modules stacked | WorkBuddy-style card tabs: `已分配成员名单`, `部门策略` (full-organization only), `操作审计` (full-organization only); inactive panels are not mounted |
| Roster | panel heading + large filter form; separate seat-number column; source cell repeated all sources and first source per row | toolbar with search / source / state filters, `成员黑名单`, `导出名单` and `分配席位`; seat number folded under the member name; source cell shows primary source and source count; the blocked-release note wraps inside the action column |
| Selection | selection bar always visible | selection bar appears only while rows are selected |
| Export | inline export panel below every other module | drawer opened from `导出名单`; the export-only account (no seat read permission) still gets the standalone export card |
| Seat policy | separate always-visible panel | compact `席位策略` strip at the top of `部门策略`; unmet candidates stay in that tab |
| Secondary operations | 7 header buttons | header keeps `刷新`; summary holds `更多操作` (reconcile, allocate free seats, record login allocation — as applicable to the management scope), `扩容席位`, `缩容席位`; `分配席位` lives in the roster toolbar |
| Operation feedback | transient success/error text rendered as inline `.ea-message` banners at the top of the page (e.g. `已导出 0 条黑名单记录。`) | dispatched through the shared console toast viewport via `showSuccessToast` / `showErrorToast` (`@sdkwork/enterprise-admin-pc-core`); the `TeamSubscriptionPage` `onNotify` bridge does the same. Inline stays only for contextual warnings/permission hints, form validation, load-failure retry states, dialog-local errors and functional receipts (export result with download, bulk/policy/shrink/blacklist result detail). |
| Member blacklist | a tab inside the roster card with an inline add form and no export/bulk remove | its own view opened by the roster-toolbar `成员黑名单` button (same WorkBuddy layout as the IAM seat page): back icon + title + description header, toolbar search, `批量移除`, `导出名单`, `添加黑名单`; checked rows + select-all; member / user ID / added-at / remove columns; footer count; the header add button opens a centered dual-list transfer dialog over the organization roster (available members ⇄ selected members, source/target search, select-all, move selected/all, count, optional shared reason; already-blacklisted members are excluded from candidates; scoped managers without a roster fall back to the member-ID field); remove is confirmed as a single or bulk dialog and loops the single owning `teamSeatBlacklist.delete` operation (same pattern as the IAM seat page); the CSV is built from the loaded scoped blacklist list; name / user ID search is local because the owning list has no keyword parameter |

Accessibility: tab roles (`tablist` / `tab` / `tabpanel`), `aria-selected`, roving `tabIndex`,
ArrowLeft/ArrowRight/Home/End keyboard handling; an unavailable tab falls back to `已分配成员名单`
when the management scope shrinks. Disabled actions keep their existing text reasons.

CSS additions live in the shell stylesheet beside the existing seat styles: compact summary meta
row, toolbar filter form, tab surface (flush panels inside a tab card), wrapping roster cells and
inline text-action spacing. The `更多操作` menu reuses the existing `DropdownMenu` from
`@sdkwork/enterprise-admin-pc-ui` (new workspace dependency of the subscription package).

## 3. PRD behavior retained

- FR-01 overview fields: seat plan name, total, assigned, remaining, utilization, expiry/status,
  data updated; scoped view keeps "in your scope assigned" plus "organization-wide available".
- FR-02/FR-06 roster: member identity fields, state, primary source, source count, assigned time,
  details drawer (first source, supporting sources, assignments, claims, change log).
- FR-04/FR-05: department policy creation/update/delete, unmet candidates by policy.
- FR-07: single release, bulk release with per-item result, idempotency key.
- FR-09: scoped blacklist management; the blacklist view gives read-only viewers no mutation controls,
  keeps export behind the independent export permission, and the admin's assign picker keeps a
  blacklisted member visible but disabled with the "already on the seat blacklist" reason.
- FR-11: restricted managers never get the department-policy or audit tabs; the existing
  permission hints stay visible.
- FR-12: export permission remains independent; export-only account never calls seat reads.
- FR-15: change log tab unchanged in content and paging.

## 4. Verification

Browser harness: the real `TeamSeatsPage` with in-page service doubles, compiled shell CSS, at
1600×900 and 1366×768, full-scope and restricted-scope variants, clicking every tab and opening
the `更多操作` menu and the export drawer. Measurements:

| Render | `.ea-content` | Inner vertical scroll containers |
| --- | --- | --- |
| before, 1600×900 | `overflow: hidden`, page h 3457 | 8 collapsed sections (45–109 px) + `.ea-table-scroll` clientHeight 0 |
| after, 1600×900 | `overflow-y: auto`, clientHeight 836 / scrollHeight 2013 | 0 |
| after, 1366×768 | `overflow-y: auto`, 704 / 2013 | 0 (roster cells wrap; no table horizontal scroll) |
| after, all tabs, both scopes | only `.ea-content` scrolls | 0 |

Commands (from `apps/sdkwork-enterprise-admin-pc` unless noted):

| Command | Result |
| --- | --- |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests` | 3 files / 51 tests passed (42 `TeamSeatsPage` tests, including the new layout/export-dialog and blacklist-view/picker tests) |
| `node --test tests/*.test.mjs` (subscription package) | 39 passed |
| `node ../../../sdkwork-specs/tools/typecheck-strict.mjs --root . --scope own` | 25 projects, own=0 (external federated sibling errors unchanged) |
| `node --test tests/*.test.mjs` (PC surface) | 54 passed |
| `node --test tests/repository-contract.test.mjs` (repository root) | 41 passed |
| `vitest run` (whole PC surface) | 804 of 805 passed; the only failure was `tests/auth.login.interaction.test.tsx` (an unrelated auth form value race under the parallel run) and passed alone in 321 ms. No auth file is touched by this change. |
| `pnpm install --lockfile-only --frozen-lockfile --offline` | lockfile matches manifests after adding the UI workspace dependency |

New UI tests assert that `.ea-seats-page` does not use `ea-fill-page`, that the three tabs exist
for a full-organization manager and only the active panel is mounted, that keyboard navigation
switches tabs, that the roster export dialog opens and exports through the service port, that
the blacklist opens as its own back-navigable view with search / export / bulk remove / header
add dialog, that the add dialog is a transfer over the roster and adds every selected member
with the shared reason, and that the assign picker disables a blacklisted member with the
blocked reason. The transfer dialog was rendered at 1600×900 and 1366×768: 960×658, inside the
viewport with no horizontal overflow.

Toast: a failed seat operation now renders an error toast (`.ea-toast.is-error`,
`role="alert"`, persistent) and a successful one a `.ea-toast.is-success`; the page itself no
longer renders an inline `role="status"`/`role="alert"` operation banner.

Blacklist-view browser render at 1600×900 and 1366×768 and the restricted variant: `.ea-content`
is the only scrollable region, no panel or table scrolls vertically, and the add / remove /
bulk-remove dialogs and the assign picker render as expected.

## 5. Notes

- No API, database, auth, release, or generated-SDK surface is touched by this round.
  The `seats` row in `REVIEW-20261129-enterprise-admin-page-sdk-matrix.md` keeps the same
  owning module and SDK operations; a dated change-log entry documents this layout round.
- `specs/component.spec.json` lists the new `dropdown-menu` required port for
  `@sdkwork/enterprise-admin-pc-ui`.
- The `subscription` page (`TeamSubscriptionPage`) is unchanged and continues to use
  `TeamSubscriptionSummary`.
- The pre-existing working-tree seat-detail table width/`ea-select-field` adjustments
  (SeatDetailDrawer CSS classes) are kept; they are part of the same layout cleanup.

## 6. Terminology alignment (2026-12-20)

All zh-CN seat copy in this repository now uses `席位` instead of the older wording (the shared
team-surface copy, its test fixture and the change-log quote). The owning
`sdkwork-membership` zh-CN team-surface fallbacks, plan/qualification locale seed and the zh-CN
locale-set checksum/version were updated in `cc1553f` so the console displays the same wording.
