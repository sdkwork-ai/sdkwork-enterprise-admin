# Enterprise Admin list-query N+1 regression (2026-12-28)

- Scope: `sdkwork-enterprise-admin` PC production list surfaces and services, plus the owning
  `sdkwork-cloudrouter` backend read model/API used by the seat roster.
- Authority: `../sdkwork-specs/LIST_QUERY_SPEC.md`, `PAGINATION_SPEC.md` v1.4,
  `API_SPEC.md` §14.1/§16, `APP_SDK_INTEGRATION_SPEC.md`, and the synchronized
  `SDKWORK-LIST-QUERY-STANDARD` AGENTS block.

## 1. Method

Scanned all production TypeScript/TSX under `apps/sdkwork-enterprise-admin-pc/packages` and
`apps/sdkwork-enterprise-admin-pc/src` for:

- `Promise.all(rows.map(async ...))`, `.map(async ...)`, `mapWithConcurrency`;
- `for`/`while` loops containing `await service/port/apis/client` calls;
- `useEffect` list loads issuing per-row requests;
- service pagination loops (`for (let page ...) await ...`), option `listAll` walks, and explicit
  user-triggered batch write loops;
- CloudRouter/enterprise-admin seat usage summary calls (`records.summary.retrieve`).

## 2. Fixed in this round

### 2.1 Team seat usage N+1 (fixed end to end)

**Defect:** `TeamSeatsPage` loaded a server-paginated seat page and then called
`seatUsageReader.fetchSeatSummary({ membershipSeatAssignmentId })` once per visible seat inside
`Promise.all(seats.map(async ...))`, which meant up to 100 `GET /backend/v3/api/system/records/summary`
requests per page (and the same defect in CloudRouter's own `MembershipTeamSeatsPage`).

**Owner repair (`sdkwork-cloudrouter`):**
- New backend read operation `GET /backend/v3/api/system/records/summaries`
  (`records.seatSummaries.list`, bounded max 100 items, requested-id order, zero-total entry for
  requested seats without traces) with contract/OpenAPI/route-manifest/SDK regeneration.
- `AdminRecordStore::summarize_membership_seats` executes one SQL statement for the whole requested
  id set (no per-seat query loop): per-seat resolved window/user set, unresolved denominator,
  token/point totals and per-currency costs.
- CloudRouter PC `MembershipTeamSeatsPage` now calls
  `fetchMembershipsAdminTeamSeatUsages(assignmentIds)` once per page.

**Consumer repair (`sdkwork-enterprise-admin`):**
- `seatConsumptionService.fetchSeatSummaries` validates 1-100 unique assignment ids before
  dispatch, validates complete set equality and order, and maps the single batch result.
- `TeamSeatsPage` uses one `fetchSeatSummaries` call per visible seat page; missing assignment ids
  never dispatch an empty selector; batch failure marks usage unavailable without per-row retry.
  The detail drawer still loads single-seat `records.summary.retrieve` only on explicit click.
- Evidence: `seatConsumptionService.test.mjs` 8/8 (one-call batch, dedupe/order, validation,
  incomplete/mismatched response); `teamSubscriptionPages.ui.test.tsx` multi-row page asserts one
  batch call and request count (`12 rows -> 1 request`); CloudRouter
  `admin_record_api.rs`/`postgres_admin_record_keyset.rs` tests cover validation and batched SQL
  equality. Detailed owner record:
  `../../../sdkwork-cloudrouter/docs/engineering/reviews/REVIEW-20261228-admin-record-seat-summary-batch.md`.

### 2.2 Default vendor account membership fallback N+1 (removed)

**Defect:** `DefaultVendorAccountsView` had a list-driven legacy fallback that ran
`mapWithConcurrency` over every referenced group and called `upstreamAccountGroups.members.list`
once per group when an account response lacked embedded `memberships`; the account editor and
drawer repeated the same per-group fallback.

**Repair:** the owning `sdkwork-cloudrouter` contract now always embeds `memberships` on
`upstreamAccounts.list/retrieve/create/update` (one set-based query per page, already released in
the generated SDK). Removed the legacy fallback from `DefaultVendorAccountsView` (list rows and
editor) and `AccountsWorkspace`; rows/editors now read embedded memberships only.
`upstreamAccountGroups.members.list` remains only for the selected group's own pool editor
(explicit single-row action). Updated `modelGroupsPage.ui.test.tsx` fixtures to model the current
account read model (embedded memberships); 36/36 passed. Component spec updated accordingly.
The now-unused `requestConcurrency.ts` helper and its test were removed.

### 2.3 Team seat policy / unmet / blacklist full-download walks (removed)

**Defect:** `TeamSeatsPage` called `loadAllPolicies`, `loadAllUnmet` and `loadAllBlacklist` on mount;
each helper looped `for (page = 1; collected.length < total; page += 1)` until every server page
was downloaded. The unmet filter and blacklist search then filtered those fully downloaded arrays
client-side, and the blacklist was fetched even when its view was not open.

**Repair:** each supplemental list now uses the owning membership read with one server page per
request and active-view loading:
- `service.listSeatPolicies(policyPage, 100)` when the Department policies tab is active;
- `service.listUnmetSeatCandidates(unmetPolicyId || null, unmetPage, 100)` with server-side policy
  filtering and `setUnmetPage(1)` on filter change;
- `service.listSeatBlacklist(blacklistPage, 100)` only while the blacklist view is active;
- policies, unmet and blacklist each expose server page controls (`pageLabel`/`Previous`/`Next`)
  and loading states; totals/counts come from server `total` instead of `array.length`;
- list helpers `loadAllPolicies`/`loadAllUnmet` deleted. New UI regression
  `loads department policies one server page at a time instead of walking every page` proves a
  250-policy dataset issues only page 1 then page 2 (`listSeatPolicies(1,100)`, `(2,100)`), never
  the full walk.

### 2.4 Overview agent breakdown full-page scan (replaced with owner summary)

**Defect:** `enterpriseAdminOverviewService.loadAgents` looped up to 20 pages of 100 agents
(`MAX_AGENT_PAGES`, `agents.list`) on every dashboard load just to count statuses client-side
(up to 20 sequential requests / 2000 parsed rows, then `agentsPartial` for larger tenants).

**Repair:** the overview agent breakdown now uses the owning agents aggregate
`agents.summary.retrieve` (server total/active/archived counters) plus two status-filtered
`agents.list({ page:1, pageSize:1, status })` totals for `draft`/`disabled` in parallel — a
constant **3 requests** independent of tenant agent count. `deleted` stays consistent with the
previous default (non-deleted scope) as the remainder of the server total, `complete` is true
from the server aggregate, and `source` is `ai.agents.summary.retrieve` (UI source label added).
The old paging constants and `agentsPartial` cap path are gone. Tests updated: baseline overview
uses the summary counters; new regression
`reads the agent breakdown from the server summary with a constant request count` asserts 5000
agents yield exactly 3 agent requests and no `agentsPartial`.

### 2.5 Organization member roster/department scans (owner contract extended and consumer rewired)

**Defect:** `OrganizationMembersPage` sent `status` / `excludeDepartmentId` queries through
`enterpriseAdminOrganizationService.listMembers`, which walked every roster page and then sliced
the filtered array client-side. `listDepartments` walked every roster page again just to compute
department subtree member counts, and every roster read also walked the complete IAM users
directory to overlay user status/last login. Department deletion and member mutations repeated
the roster/user directory walks.

**Owner repair (`sdkwork-iam`):**
- `organizationMemberships.roster.list` now accepts server-side `status`
  (`active|inactive|locked|all`), `exclude_department_id`, single `user_id`, and batched
  comma-separated `user_ids` (deduplicated, max 200) filters; it projects the effective
  `userStatus` and `lastLoginAt` on each row so consumers do not read the user directory.
- `departments.list` projects `memberCount` (unique active members in the department subtree)
  in the same list SQL, replacing the consumer-side roster scan.
- `organizationMemberships.list` accepts exact `user_id` for single-membership resolution.
- IAM backend OpenAPI/SDK contract regenerated for the new query parameters.

**Consumer repair (`sdkwork-enterprise-admin`):**
- `createEnterpriseAdminOrganizationPort` maps every member list to one server page with
  `status`/`excludeDepartmentId`/`userIds` forwarded; no `readAllPages` + `.slice()` and no
  full `users.list` directory cache for list reads.
- `listDepartments` reads `memberCount` directly from the department rows.
- `findMembership`, `fetchRosterItem`, `removeDepartment`, `addMemberToDepartment`,
  `removeMemberFromDepartment` now resolve with filtered single page / department count checks
  instead of full roster walks.
- Tests: `enterpriseAdminOrganizationService.test.mjs` 26/26 (includes one-request server filters,
  batch `userIds`, server member counts and no user/roster walk assertions);
  `organizationMembersPage.ui.test.tsx` 36/36.

### 2.6 Member-scoped seat picker projection (owner contract extended and consumer rewired)

**Defect:** the `TeamSeatsPage` assign dialog walked every occupied-seat page and every blacklist
page on open to build two complete user-id sets, even though only the current server page of
roster candidates is shown.

**Owner repair (`sdkwork-membership`):**
- `teamSeats.list` and `teamSeatBlacklist.list` accept optional comma-separated `user_ids`
  (max 200), scoped to the resolved organization/management scope. Seats filter in SQL within
  the existing count/page query; blacklist filtering is applied in SQL before paging.
- Membership app OpenAPI and `@sdkwork/membership-app-sdk` TypeScript generated output updated.

**Consumer repair (`sdkwork-enterprise-admin`):**
- `enterpriseAdminTeamSubscriptionService.listSeats`/`listSeatBlacklist` normalize and forward
  `userIds` (dedupe, max 200).
- `SeatMemberPickerDialog` loads the current roster page first, then issues exactly two batched
  requests (`teamSeats.list(..., userIds)` and `teamSeatBlacklist.list(..., userIds)`) for the
  visible member ids in parallel. `loadOccupiedSeatUserIds` and `loadAllBlacklist` page-walk
  helpers were deleted; no seat/blacklist page walking occurs.
- Tests: subscription service 26/26 (userId filter forwarding/validation); subscription UI 59/59
  (policy/unmet/blacklist server paging, member-scoped assign projection, and batched visible-row
  name hydration).

### 2.7 Session-management roster scan (server paging + batched owner-name resolution)

**Defect:** `SessionManagementPage` walked up to 50 pages of the organization roster on mount and
filtered member options in the browser, purely to populate the member switcher and resolve a
handful of session owner names.

**Repair:** the page now reads departments once, resolves only the distinct owner user ids of
loaded session rows through batched `listMembers({ userIds })` calls (chunks of at most 200), and
searches/pages the member switcher on the server with keyword debounce. All roster requests stay
at page 1 with pageSize <= 100; no full-directory loop remains.
Evidence: `sessionManagementPage.ui.test.tsx` 7/7 including a regression that asserts batched
owner lookup and server-side picker search; `enterpriseAdminSessionManagementService.test.mjs`
9/9; admin-agents typecheck own=0.

### 2.8 TeamSeats visible-row name projection and seat-port page sizing

**Defect:** `TeamSeatsPage` still walked the complete active IAM roster whenever the active view
needed member names (members fallback, unmet candidates, blacklist, audit), even though each view
rendered at most one server page. The shared subscription port also requested fixed 100-row pages
even when the caller asked for a small seat cap.

**Repair:**
- `TeamSeatsPage` now computes the unique user ids actually rendered by the active view (plus any
  open release/detail/audit target) and resolves them in ONE batched
  `organizationPort.listMembers({ userIds, page: 1, pageSize: ids.length })` call (at most 200).
- The blacklist add dialog loads the active organization roster only when that explicit dialog is
  opened; normal seat/policy/audit/blacklist views no longer walk the full roster.
- `teamSubscriptionPort.listSeatAssignments` requests pages sized to the remaining cap (max 200 per
  server page), so small caps no longer over-fetch 100 rows per request.
- Regression UI test verified blacklist view names come from one scoped user-id batch and no full
  roster call runs; `teamSubscriptionPages.ui.test.tsx` 59/59, `teamSubscriptionPort.ui.test.tsx`
  passes.

### 2.9 OAuth account lists now use the IAM server filters/pagination directly

**Defect:** `enterpriseAdminOAuthAccountService.listAccounts` walked up to 10 server pages
(200 rows each), filtered by kind/enabled client-side, then sliced the collected array to the
requested page and reported a synthetic `truncated` warning.

**Repair:** the owning IAM backend already exposes `resource_account_kind`, `account_type`,
`authorization_status`, `enabled`, `q`, `page` and `page_size` on
`iam.oauth.resourceAccounts.list`. The console service now issues exactly ONE server page request
with `resourceAccountKind: kind`, `enabled: '1'|'0'` when selected, `q` and the requested
`page/pageSize`, reads `totalItems`/`hasMore` from the server pageInfo, and returns `truncated:
false` (no synthetic scan cap). UI page filters/search/pagination are unchanged.

Evidence: `enterpriseAdminOAuthAccountService.test.mjs` 11/11 (server-filter params, single
request, server total/hasMore, no extra page walk), `oauthAccountsPage.ui.test.tsx` 10/10;
`admin-oauth-accounts` typecheck own=0.

### 2.10 Conversation logs use server cursor pages instead of a 100-page client scan

**Defect:** `enterpriseAdminAgentsSessionService` walked up to 100 cursor pages for sessions,
session items and turns, filtered session keyword/status in the browser, sorted the collected rows
and sliced the requested numeric page. The session UI also showed page/total controls derived from
that full client download.

**Repair:** the session service now uses the owning server-filtered
`agents.organizationSessions.list` (keyword/status/agentId + opaque cursor) for the list and the
owning cursor pages of `agents.sessionItems.list` and `agents.turns.list` for the drawer. Each
call issues exactly one SDK request and returns `{ items, nextCursor, hasMore }`; the page keeps a
cursor stack for Previous/Next navigation and no longer slices client arrays or renders synthetic
totals. The composition root injects `organizationSessions`, and the page copy distinguishes the
cursor page indicator.

Evidence: `enterpriseAdminAgentsSessionService.test.mjs` 22/22 (one request per cursor page,
server filters forwarded, no client scan/order rewrite), `conversationLogsPage.ui.test.tsx` 4/4
(cursor next-page request), `admin-agents` typecheck own=0.

### 2.11 Plugin usage statistics use the owner summary and one server page

**Defect:** the `AdminPluginsPage` usage-statistics tab walked up to five 200-row pages of
`listPlugins`, filtered by category locally, ranked all loaded rows by `usageCount` and derived
active/featured/loaded counters from the downloaded array.

**Repair:** the tab now calls the owning `plugins.summary.retrieve` (with the selected
`categoryCode`) for tenant-wide total/active/featured/draft counters and `plugins.list` for one
server page at a time, with the shared server pagination control. No category walk, local filtering,
local ranking or full-window download remains.

Evidence: `pluginsPage.ui.test.tsx` 42/42, `admin-plugins` typecheck own=0.

## 3. Audited and classified (not row fan-out)

### 3.1 Explicit single-row detail reads on user action — allowed (§8/§9.1)

- `AdminModelsPage` group pool editor `service.listMembers(group.id)` (selected group only).
- `SeatConsumptionPanel` single-seat `records.summary.retrieve` (opened from the detail drawer).
- `SeatDetailDrawer`, `ServerDetailDrawer`, `ClientPreviewPanel`, `FeaturedShelvesDialog`,
  `CommercePage` detail/events/plans/offers, `AdminApplicationsPage` detail/releases/artifacts,
  `ConversationLogsPage` detail/items/turns, `AgentEditorPage` audit, `OrganizationMembersPage`
  modal role/position lists, etc. — each triggered by opening/selecting one explicit row/tab.

### 3.2 Explicit user-triggered bulk writes — not list reads (allowed §9.2; tracked for owner bulk APIs)

- `SeatsPage` `runMemberAction`, `runPolicyCreates`, `runBatchDeletePolicies`,
  `runBatchRemoveBlacklist`, `exportBlacklist` (user-confirmed dialogs; per-item partial failure
  reporting).
- `OrganizationMembersPage` `addExistingMembers` / `associateExistingMember` (confirmed
  department assignment dialogs).
- `TeamSeatsPage` blacklist add/remove loops (`addSeatBlacklist`, `removeSeatBlacklist`).
  Note: team seat bulk release already uses the owner `teamSeats.bulkRelease` operation.
- `AdminSkillsPage` artifact create/update loops on package save and featured-shelf membership
  loops; `AdminApplicationsPage`/`AdminConnectorsPage`/`AdminExpertsPage`/`AdminPluginsPage`
  public-market import loops; `RoleResourcesPanel` permission grant/revoke loops;
  `enterpriseAdminOrganizationService` role/position loops; `enterpriseAdminIamConsolePort` user
  delete loop; `enterpriseAdminAgentsService` featured-slot sync deletes.
- These are user-invoked writes with modal progress/partial-result handling, not list mount/filter
  reads. They are recorded here as remaining owner bulk-API opportunities, not N+1 list defects.

### 3.3 Bounded option/directory/page walks — not per-row fan-out (recorded pagination debt)

The following loops issue a bounded number of whole-page reads (constant page cap or full bounded
directory scan) to populate dropdowns, pickers, or aggregates; request count is O(pages), never
O(rows): `AdminPluginsPage` package-option walks (≤5 pages), `AdminSkillsPage` option walk (≤5),
`AdminExpertsPage` option/preview walks (≤10), `AdminApplicationsPage` category/collection/listing
option walks (`OPTIONS_MAX_PAGES`), `AdminConnectorsPage` `FeaturedShelvesDialog` walk (≤5),
`enterpriseAdminAgentsService`/
`SkillsService`/`ExpertsService`/`ApplicationsService`/`UsageService` pagination helpers,
`SeatsPage` policy/active-seat/blacklist complete-set collect for exclusion/filter pickers
(unrouted legacy IAM page; client-side filter mode slices the collected bounded set),
`TeamSeatsPage` full active-roster walk only when the explicit blacklist-add dialog opens
(visible-row names now use batched `listMembers({userIds})` and the assign picker uses scoped
`user_ids` projections), `DefaultVendorAccountsView`
default-account (`keyword: 'default'`, 20-page cap) / supplier (10-page cap) walks and its
client-side page slice over the fully loaded default accounts (flagged by `check-pagination`),
`Memory`/`MemoriesPage` space/record option walks, and `enterpriseAdminRuntime` team package page
walks.
These are pre-existing pagination/option-list patterns (not row fan-out) and should be retired as
their owning modules publish server-side option/search/exclusion projections; none may be used as
a template for list row hydration.

### 3.4 Non-record local loops — allowed

- `AdminPluginsPage`/`SkillImportDialog` client folder→ZIP byte packing
  (`Promise.all(entries.map(file.arrayBuffer()))`), `AgentEditorPage` image preview URL resolution
  for a single agent's screenshots, and `KnowledgeBasesPage` fixed two-request `Promise.all` are
  local/detail operations, not business-record list fan-out.

## 4. Verification

```bash
# enterprise-admin targeted checks
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-cloudrouter/tests/seatConsumptionService.test.mjs
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/enterpriseAdminModelGroupsService.test.mjs
vitest run packages/sdkwork-enterprise-admin-pc-admin-cloudrouter/tests/seatConsumptionPanel.ui.test.tsx \
  packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx
vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx \
  packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx
node ../sdkwork-specs/tools/check-pagination.mjs --workspace .
node --test tests/repository-contract.test.mjs
```

Observed (third wave + follow-up): `sdkwork-iam` `cargo check -p sdkwork-routes-iam-backend-api` passed
(pre-existing warnings only); `sdkwork-membership` `cargo check -p sdkwork-membership-repository-sqlx --lib`
and `cargo check -p sdkwork-routes-membership-app-api --lib` passed (pre-existing warnings only; the
router helper now maps invalid `user_ids` filters to ApiProblem bad-request); organization service tests 26/26, organization members UI 36/36,
subscription service 26/26, TeamSeats UI 59/59 and team subscription port UI pass,
session-management UI 7/7 (batched owner names + server picker search), session management service
9/9; OAuth account service 11/11 and UI 10/10 (single server-filtered page request); plugin service
23/23 and UI 42/42; conversation-log service 22/22 and UI 4/4; i18n 2/2;
`repository-contract.test.mjs` 41/41; typecheck-strict own=0 for core,
admin-iam, admin-subscription, admin-agents. `check-pagination.mjs --workspace .` currently reports
one smell in the concurrently modified `DefaultVendorAccountsView.tsx` (client slice pagination),
tracked above; `sdkwork-membership` app-api router compile and unit test now cover invalid
`user_ids` validation mapping; `sync-agent-list-query-standard.mjs --check` aligned 1/1.
Observed (second wave): subscription page UI 58/58 (including the new server-pagination
regression); overview service tests 21/21 and overview UI tests 12/12 (including constant
3-request agent summary test); typecheck-strict own=0 for admin-subscription and admin-overview.
Observed (first wave): seatConsumptionService 8/8; model groups service 26/26; combined node
tests for the three touched packages 101/101; cloudrouter panel + subscription UI 62/62;
modelGroupsPage 36/36 and modelsPage 18/18; enterprise-admin `check-pagination.mjs --workspace .`
passed;
`sync-agent-list-query-standard.mjs --root . --check` aligned 1/1; `typecheck-strict` for
admin-cloudrouter `own=0 external=0`, admin-models `own=0 external=0`, admin-subscription
`own=0` (external sibling diagnostics 122 unchanged); app-wide `typecheck-strict` reports only
pre-existing admin-app-center/admin-plugins and root composition errors, none in touched files;
`repository-contract.test.mjs` 40/41 passed (the single failure is the pre-existing missing
`yaml` package in the deployment manifest test, unrelated to this change).

## 5. Remaining owner-contract gaps (no per-row request, follow-up owner work)

These are not row-level N+1 calls (they issue fixed or bounded page scans instead of one request
per row), but they still download multiple pages of owner data and need owning-module contracts to
retire fully:

- `sdkwork-iam` `enterpriseSeats.list` / `enterpriseSeatPolicies.list`: add allocation-method/type
  filters if the unrouted legacy `SeatsPage` is ever restored (currently records client-side
  paging in its local filter mode).
- `TeamSeatsPage` loads the full active roster only when the explicit blacklist-add transfer dialog
  opens; replacing that transfer with a server-search selector is the remaining owner/UI follow-up.
  Visible-row name hydration already uses batched `listMembers({ userIds })`.
- `sdkwork-cloudrouter`: add server-side filters/pagination for the default-vendor-account
  semantic projection (kind/group/model-config/modality) to remove the client-side filter and
  page slice in `DefaultVendorAccountsView`.
- `sdkwork-cloudrouter` `upstreamAccounts.list` has no `group_id` filter yet, so the group
  workspace in `AccountsWorkspace` filters/derives counts from the current server page when a
  group is selected; add the owner group-membership filter and wire the workspace page to it.
- `sdkwork-skills` / `sdkwork-plugins` / `sdkwork-mcp` / `sdkwork-agents` / `sdkwork-appstore` /
  `sdkwork-models`: option-selector methods currently walk category/shelf/capability/package/
  model catalog pages to populate dropdowns; expose bounded search/picker queries or summary
  counters so pages do not fetch every catalog page for options.
- `sdkwork-agents` editor catalogs in `enterpriseAdminRuntime` (roles/models/skills/MCP/knowledge/
  memory option lists) and `AdminApplicationsPage` collection/listing/category option walks;
  switch to server-search picker endpoints.
- Explicit user-triggered bulk writes (RoleResourcesPanel grant/revoke, organization member
  department loops, TeamSeats blacklist multi-add/remove, skill plugin artifact loops, public
  market import loops) remain per-item sequential writes until the owning modules publish bulk
  commands; they are documented as explicit write exceptions, not list reads.

CloudRouter owner checks: contract manifest / OpenAPI / route-manifest current,
`check-api-operation-patterns.mjs --workspace .` passed, team-seat service + DOM tests 26/26 passed.
Rust `cargo check` was pending on a shared WSL target-directory lock held by a sibling cargo test;
the API/store Rust tests were added and are runnable once the lock clears.
