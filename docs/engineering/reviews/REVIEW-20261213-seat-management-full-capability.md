# Review — Seat Management Full Capability (WorkBuddy Alignment)

Status: integration record
Owner: sdkwork-enterprise-admin (frontend-only integration) with owning modules `sdkwork-iam` (enterprise seats/policies/blocklist/orders/events) and `sdkwork-cloudrouter` (per-seat consumption summary)
Date: 2026-12-13
Specs: `APP_SDK_INTEGRATION_SPEC.md`, `BACKEND_UI_SPEC.md`, `PAGINATION_SPEC.md`, `I18N_SPEC.md`, and the seats row of `REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`.
Prior round: `REVIEW-20261130-seat-usage-commerce-alignment.md` (seat data model, usage attribution, commerce chains).

## 1. Why this round

The seat page already operated one order at a time through a paginated dropdown: assign, release, bulk release, department policies, blocklist, capacity resize and export were live, but the page did not answer the questions a professional enterprise subscription console answers first (WorkBuddy enterprise console reference):

1. How many seats do we own in total, how many are left, and which subscription expires or fills first?
2. Who in the organization does not have a seat yet?
3. Which seats are long-held, and how is usage distributed by department and allocation method?
4. What exactly happened to a seat, and who did it?
5. How do I move a seat from a departed member to a new one without losing capacity accounting?

## 2. Gap analysis (before → after)

| Capability | Before (2026-12-13) | After |
| --- | --- | --- |
| Subscription view | One order chosen from a 20-per-page dropdown; orders past page 1 reachable only by search | Subscription pool: every seat grant collected across pages, pooled capacity/active/available/utilization, full and expiring counts, per-order cards with status, usage bar and expiry countdown; card click switches order |
| Order health | Status label only | Unavailable (non-active/expired), expiring-≤30-days and seats-full warnings with operator guidance; overview facts add utilization, management scope and days left |
| Usage analytics | None (counts per page only) | Analytics panel computed from the complete active-seat collection: allocation-method breakdown, department distribution, long-held (>90 days) and blacklisted-active counts, per-policy assigned counts in the policy table |
| List filtering | Keyword + status only | Allocation-method and department filters verified against the complete active-seat collection (exact totals; labelled as such), analytics chips drive the same filters |
| Seat detail | Consumption panel bolted below the table | Detail drawer with full lineage (allocation source/policy, assigned/released by+at, organization, order) and the injected consumption summary inside it |
| Unassigned members | Hidden inside the assignment picker | Dedicated tab: server-paginated members annotated assigned/blacklisted/unassigned against the complete collections, direct assignment per row, exact totals once the bounded scan exhausts, lower-bound label and explicit truncation beyond 2,000 scanned members |
| Transfer | Release + re-assign as two unrelated steps | Single-member replace flow (release then assign) with a dedicated partial-failure message when the release lands but the assignment does not |
| Bulk operations | Bulk release only | Bulk release and bulk blocklist (blocklisting returns capacity server-side), assignments already multi-member with per-member partial reporting |
| Activity/audit | None on the seat page (order events lived only on the orders page) | Activity tab over `enterpriseOrders.events.list` with localized event labels and actor kinds |
| Blocklist removal | Immediate, unconfirmed | Confirmation dialog (removal re-enables assignment via policy/direct) |

## 3. Contract truth

Every operation the page invokes is reachable from `EnterpriseAdminIamService` (a `Pick` of the generated `@sdkwork/iam-backend-sdk` client) or the injected `OrganizationPort`/seat-consumption renderer:

- `enterpriseGrants.list` — complete seat-order pool (`authorizationMode: 'seat'` server-side).
- `enterpriseSeats.list/create/delete/bulkRelease/export` — assignment, individual/bulk release, transfer steps, export.
- `enterpriseSeatPolicies.list/create/update/delete`, `enterpriseSeatBlacklist.list/create/delete`, `enterpriseOrders.update`, `enterpriseOrders.events.list` (newly wired into the IAM service port; parser shared with the commerce service, which re-exports it unchanged).
- Organization members through `OrganizationPort.listMembers` (IAM roster behind the port) for the picker and the unassigned scan.
- CloudRouter `records.summary.retrieve` through the existing injected `renderSeatConsumption` renderer, now hosted by the detail drawer.

New pure model: `src/seatAnalytics.ts` (pool summary, expiry helpers, analytics builder, complete-collection filtering, member seat-state annotation), unit-tested in `tests/seatAnalytics.test.mjs`.

### Honest boundaries (no fabricated capability)

- **No CSV import / email-invite assignment**: the IAM contract assigns seats to existing tenant members (`enterpriseSeats.create` by user id). There is no import or invite operation to wire; inventing one client-side would fake membership. Member creation stays with the accounts/organization flows that already own it.
- **No priced purchase/renewal in this page**: buying seats is a commerce flow (`sdkwork-order`/`sdkwork-membership`, covered by the commerce/subscription surfaces); the seat page's capacity control is the owning module's capacity adjustment (`enterpriseOrders.update`), unchanged.
- **Transfer is two operations**: release-then-assign is reported honestly — if the assignment fails after release, the page says so by name and the freed seat can be re-assigned from the picker; it never claims atomicity the backend does not offer.
- **Long-held ≠ idle**: the IAM seat record carries assignment time, not last-use; analytics therefore label seats "held over 90 days" and leave last-use truth to the per-seat consumption summary. No idle/member-activity claim is invented.
- **Unassigned scan totals**: with no seat-state filter in the member contract, totals are exact only after the scan exhausts the queried range; before that they are labelled "at least {count}", and beyond 2,000 scanned members the panel reports truncation and asks for keyword/department narrowing.

## 4. Verification evidence (2026-12-13)

| Command | Result |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck` | pass — own=0 (2 external sibling errors owned by their repositories) |
| `node --test tests/seatWorkspace.test.mjs tests/seatAnalytics.test.mjs tests/enterpriseAdminIamService.test.mjs` (in the iam package) | pass — 42 tests |
| `pnpm exec vitest run tests/seatsPage.ui.test.tsx` (in the iam package, run twice) | pass — 16/16 both runs (pool switching + expiry/full warnings, unassigned assignment, transfer ordering release→assign, bulk blocklist, activity ledger, analytics-chip filtering, detail drawer consumption) |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam test` (full package) | 80 pass, 1 fail — `rolesWorkspace.ui.test.tsx > keeps resource controls locked while reloading grants…`. Pre-existing and unrelated: the same test fails alone, and fails identically with `enterpriseAdminIamService.ts`/`enterpriseAdminIamCommerceService.ts` temporarily restored to HEAD (roles panel files are untouched by this change). Recorded here so the failure is not attributed to the seat round. |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=1 — the single error is `EnterpriseAdminConsole.tsx` `onOpenMemory` in the concurrently dirty memory-detail WIP (`MemoriesPage.tsx`/`MemoryDetailPage.tsx`), outside this change; no error references seat files or the runtime wiring touched here. |

Matrix and completeness rows for `seats` were updated in the same change (`enterpriseGrants.list` pool collection and `enterpriseOrders.events.list` now named; the previous `publisherEnterpriseOrders.list` claim for this page was corrected — the page reads grantee grants).

## 5. Remaining (owned elsewhere)

- IAM backend: no import/invite/transfer operations exist; adding them is an owning-module contract decision, after which the console wires them through the same service port.
- Commerce: priced seat purchase/renewal/add-seats flows belong to order/membership (see the 2026-11-30 alignment review); the console surfaces remain orders/subscription/commerce.
- The rolesWorkspace failure above and the memory-detail typecheck error are pre-existing/concurrent work and should be closed by their owners before a release claim.

## 6. WorkBuddy screenshot alignment (2026-12-13, follow-up)

Reference: WorkBuddy enterprise seat-management documentation and its screenshots
(seat overview card, assigned-members / department-policy tabs, assign dialogs,
member blocklist page, role permission points).

Aligned in this follow-up, on top of the uncommitted round above:

- Overview card now speaks the screenshot sentence — enterprise-wide
  `已分配 X 席/共 Y 席，剩余 Z 席可分配`, and for department-scoped admins
  `您的管理范围内：已分配 A 席，全企业剩余 Z 席可分配` (A counted from the
  scope-filtered active-seat collection); the capacity button reads 变配席位.
- Members toolbar follows the screenshot order — 成员黑名单 | 批量释放 |
  导出名单 | 分配席位 — and 分配席位 opens the allocation-method chooser
  (指定成员 / 指定部门) before the member picker or the department-policy
  dialog. The member table gains avatar initials and a dedicated OneID ID
  column; department-automatic seats render a disabled 释放 action (with the
  policy hint) instead of none.
- Department-policy tab gains department search (server `q`), policy-type
  filter, 部门人数 column, 管理席位 jump (members tab pre-filtered by that
  department and allocation method), row selection and 批量删除 with the
  release/keep disposition dialog.
- Blocklist gains keyword search, row selection with 批量移除， 导出名单
  (client CSV over the filtered list, export permission gated), an
  auto-policy re-assignment hint on removal, and screenshot column labels
  (姓名 / OneID ID / 加入时间 / 移除）.
- Assign dialogs match the screenshots: 指定成员 dialog carries the seat bar
  (seat name + 剩余 N 席）, prompt line, department tree + searchable member
  list, and a 已选 panel with 清空； blocklisted members found by search render
  disabled with `该成员已在席位黑名单，无法分配席位`. 指定部门 dialog carries
  the same seat bar, 自动分配/登录分配 radios with their tooltips, a
  multi-select department tree with 已选 panel, the allocation notes, and
  确定； creating several department policies reports per-department partial
  failures through the shared partial-success surface.
- Release copy follows the screenshots （释放席位 / 批量释放席位）; batch
  release lists the selected members and, when login-policy seats are
  included, shows the may-be-reassigned warning naming them; single release
  of a login-policy seat carries the re-assignment-on-next-sign-in hint.
  Delete-policy dialogs name the department and policy type; the batch
  variant mirrors the screenshot （批量删除部门策略 with disposition radios).
- Department-scoped admins (department / department-and-children / self
  management scope) no longer see the department-policy tab, matching both
  the screenshot and the IAM backend rule that only tenant/organization
  administrators manage seat policies (`list_enterprise_seat_policies`).
- Terminology unified on 释放 (was 回收） across the seats catalogs (canonical
  and legacy, zh and en) and the orders event labels; the export CSV header
  stays the IAM backend's `姓名,部门,OneID ID,获取席位方式,分配席位名称,分配时间`.
- Deliberately unchanged: the IAM permission seed labels keep the platform
  path convention (`IAM · 企业 · 订单 · 查看/管理`, `IAM · 企业 · 席位 · 导出`)
  rather than WorkBuddy's 查看席位/管理席位/导出成员； the three codes map
  1:1 (read / manage / export) and renaming seeds is an IAM-owned change.

Verification (this follow-up):

| Command | Result |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck` | pass — own=0 (2 external sibling errors owned by their repositories) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass — own=0 across 20 projects |
| `node --test tests/seatWorkspace.test.mjs tests/seatAnalytics.test.mjs tests/enterpriseAdminIamService.test.mjs tests/iamI18n.test.mjs` | pass — 49 tests |
| `pnpm exec vitest run tests/seatsPage.ui.test.tsx` | pass — 17/17 (scoped overview, department chooser, batch policy delete, blocklist batch-remove, disabled auto-policy release, header method filter, single-release confirmation) |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam test` | 82 pass, 1 fail — the same pre-existing `rolesWorkspace` failure recorded in §4 (roles files untouched by this round) |

Right-content restructure (same follow-up, after visual review against the
WorkBuddy screenshots): the page shell above the tabs now matches the
document — visible 席位管理 title + scope subtitle, a single full-width
overview card (seat name, enterprise/scoped sentence, green progress bar,
black 变配席位 button), and one card holding the two tabs
（已分配成员名单 / 部门策略） with the toolbar and table inside it. The
subscription-pool panel renders only when more than one seat order exists;
the analytics panel, unassigned-members tab, activity tab, seat-detail
drawer and transfer flow were removed from the visible layout (their
components/service operations stay in the tree for the orders surface), the
member table is back to the screenshot columns
（姓名 / OneID ID / 分配方式 / 分配时间 / 操作） with the allocation-method
filter in the column header, row 释放 is green text (light blue when the
automatic department policy forbids individual release), and the blocklist
is a separate page behind the 成员黑名单 button with a back header, as in
the screenshots. Verified by rendering the restructured layout with the
shell stylesheet and comparing against the WorkBuddy screenshots
(overview card, tab card, toolbar order, disabled auto-policy release).
DOM coverage updated accordingly: 17/17 seat-page tests (detail-drawer,
unassigned, transfer, batch-blocklist, activity and analytics-chip cases
replaced by single-release confirmation, header method filter, scoped
heading and blocklist back-navigation cases); seatWorkspace source-contract
assertions now pin the absence of the removed components from the page.

Unsubscribed-state purchase flow (same follow-up): with no seat order the
page now renders a 未订阅 empty card （暂无席位订阅） with an 开通席位订阅 CTA
(disabled without `iam.enterprise_orders.manage`). The subscribe dialog
lists subscribable applications, seat count (1–1,000,000) and duration
(3/6/12 months), and submits to the new IAM buyer operation
`enterpriseOrders.subscribe`
(`POST /backend/v3/api/iam/tenants/{tenantId}/enterprise_orders`), which
creates the order already authorized (`active`, expiry from now) in one
transaction under the same publisher-installation and one-live-order gates
as publisher-created orders; the catalog comes from
`enterpriseApplications.list` (enabled installations with a deploy anchor
in other tenants). IAM backend, OpenAPI (materialized), the regenerated
`@sdkwork/iam-backend-sdk`, the console service port and composition wiring
land together; no payment rail is involved because enterprise orders carry
no price in this platform — the order is the subscription. Verified live:
`self_service_subscription_activates_and_enables_seat_assignment`
(IAM PostgreSQL test) proves catalog → subscribe → active → seat
assignable, plus duplicate-subscription conflict; console DOM tests cover
the empty state, permission gating and the submit payload.

Commit note: this round builds on the seat WIP above in a tree carrying
unrelated in-progress work (agents/experts/models/knowledge/memory). The seat
paths are left uncommitted for the seat-round owner to land as one coherent
change; nothing outside the seat paths was modified by this follow-up except
the shared shell stylesheet seat rules and the orders event labels (§6).
