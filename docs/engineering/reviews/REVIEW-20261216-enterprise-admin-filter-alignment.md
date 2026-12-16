# Enterprise Admin Filter-Bar Alignment Audit (2026-12-16)

## Defect

On `/observability` the query row was not on one horizontal line: the
开始日期 / 结束日期 fields used the vertical `.ea-form-field` pattern
(label above the control, `margin-bottom: 18px`), so they rendered taller
than the neighbouring 请求方法 / 状态类别 `.ea-select-field` boxes (34px,
label on the left inside the box) and the path search field. The row read
as two staggered baselines.

## Rule applied

Every list-page query/filter row is one horizontal line:

- each field is the 34px `.ea-search-field` or `.ea-select-field` box;
- the label sits on the LEFT inside the box (`<span>` before the control),
  never above it;
- `.ea-table-toolbar` centers the row (`align-items: center`);
- date/text inputs inside `.ea-select-field` render borderless and
  transparent like the select beside them;
- the vertical `.ea-form-field` pattern stays reserved for drawer/modal
  edit forms, where stacking is correct.

## Fixes

| Page | Defect | Fix |
| --- | --- | --- |
| observability (`AdminObservabilityPage.tsx`) | date fields used `.ea-form-field` (label above, taller box) | date labels switched to `.ea-select-field` (label left, 34px) |
| memories (`MemoriesPage.tsx` facet bar) | `.ea-memory-filter-field` was a label-above column; the bar bottom-aligned (`flex-end`) against the search field | fields switched to shell `.ea-select-field`; facet bar now `align-items: center`; page-local column rules removed |
| conversation logs (`conversationLogs.css`) | toolbar used `align-items: flex-end`, offsetting 34px fields against 36px buttons | toolbar now `align-items: center` like every other table toolbar |
| usage pages (`UsageFilterBar.tsx`), applications stats toolbar | already label-left `.ea-select-field`, but date/text `<input>` inside had no CSS rule and rendered as native bordered controls | shell gained `.ea-select-field input` (borderless, transparent, shrinkable) plus a nowrap label-span rule and `:focus-within` ring |

## Regression audit — every query/list page checked

Already one-line label-left (verified, unchanged):
agents list + categories, playbooks agent select, applications list +
categories, client downloads list + orders, commerce, connectors servers +
categories + roles, experts list + categories + usage stats, audit logs,
orders, role members, seats member/policy/blacklist/pool search, models
vendors/suppliers, plugins list + categories + stats, skills list +
categories + featured, instructions, generic `CollectionPage`, organization
members controls, department-template dialog toolbar.

Not a horizontal query row (verified, intentionally unchanged):
subscription grants toolbar (heading only), models account-pool edit dialog
row (label-left inline edit row inside a drawer form, not a list query),
role workspace column search fields (vertical panel layout by design),
knowledge bases (scope tabs, no text query), files page (no filter form),
overview trend toolbar (buttons only), settings/workspace pages (settings
rows, not list queries). Drawer/modal forms everywhere keep the vertical
`.ea-form-field` pattern — that stacking is correct inside an edit form.

Pagination rows were also checked: `.ea-pagination` already centers its
controls on one line; unchanged.

Mobile: under 720px the shell already makes `.ea-select-field` flex and
`.ea-search-field` full-width, so fields wrap full-width each keeping the
label on the left.

## Evidence

- `apps/sdkwork-enterprise-admin-pc/tests/spacingLayout.contract.test.mjs`
  new test `query filter fields stay on one horizontal line with the label
  on the left`: asserts the 34px centered shell field + borderless input
  rule, scans every `.tsx` under `packages/` for a vertical form field
  inside any table-toolbar segment, asserts every `type="date"` query input
  (observability, usage, applications) sits in `.ea-select-field`, and pins
  the memories facet bar and conversation-logs toolbar to the centered row.
  Result: `node --test tests/spacingLayout.contract.test.mjs
  tests/visualPolish.contract.test.mjs` — 22 pass, 0 fail.
- `@sdkwork/enterprise-admin-pc-admin-observability` test — 32 node + 9 UI
  tests pass; typecheck pass.
- `@sdkwork/enterprise-admin-pc-admin-knowledge` test + typecheck pass.
- `@sdkwork/enterprise-admin-pc-admin-usage` test — 30 pass.
- conversation-logs UI test (`conversationLogsPage.ui.test.tsx`) — 4 pass.

Pre-existing failures in the dirty working tree, unrelated to this change
(they assert source contracts/dependency lists of in-progress work):
`pc-admin-appstore` downloads-service dependency list,
`pc-admin-agents` `agentsPages.test.mjs` media-tools notice contract.
