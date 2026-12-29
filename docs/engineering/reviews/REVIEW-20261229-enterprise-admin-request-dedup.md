# Enterprise Admin request amplification and session dedupe (2026-12-29)

- Scope: PC auth/session bootstrap, shared IAM auth runtime gate/controller, PC
  collection and catalog option reads, and role authorization refresh callers.
- Authorities: `APP_PERFORMANCE_ARCHITECTURE_SPEC.md`, `LIST_QUERY_SPEC.md`,
  `IAM_LOGIN_INTEGRATION_SPEC.md`, `FRONTEND_CODE_SPEC.md`, and repository
  `AGENTS.md`.

## 1. Root cause of repeated `/app/v3/api/auth/sessions/current` reads

1. `SdkworkAuthGate` (`sdkwork-iam` `@sdkwork/auth-pc-react`) triggered
   `controller.bootstrap()` from an effect whose dependencies included
   `location.pathname` and `location.search`, so every auth-gate route change
   re-read the current session.
2. `createSdkworkAuthController().bootstrap()` had no single-flight guard; the
   gate and `SdkworkAuthPage` both called bootstrap during the same mount and
   issued duplicate current-session reads.
3. `createSdkworkIamRuntimeAuthService().getCurrentSession()` and
   `getCurrentUser()` had no in-flight dedupe of their own.
4. The PC auth root passed the shared gate directly to route guards and auth
   pages without a one-bootstrap-per-controller guard.

## 2. Fixed request amplification

- Shared auth runtime (`sdkwork-iam` `@sdkwork/auth-pc-react`):
  - Gate bootstrap runs only when the controller has not been bootstrapped and
    no longer depends on the current location.
  - `bootstrap()`, `getCurrentSession()`, and `getCurrentUser()` share one
    in-flight promise; explicit later bootstraps still re-read the server.
  - `SdkworkAuthPage` skips a redundant bootstrap when the controller is
    already bootstrapped.
- PC auth root (`EnterpriseAdminAuthRoot`): wraps the shared controller with a
  memoized single-flight gate bootstrap that returns the bootstrapped state
  instead of issuing another remote session read; the console's explicit
  authorization refresh still re-reads the canonical session once.
- PC collection/catalog reads:
  - `CollectionPage` memoizes the localized definition and collection
    capabilities so parent rerenders no longer recreate `load` and re-fetch the
    list.
  - `AdminApplicationsPage` shares one in-flight listing-options walk.
  - `AdminSkillsPage` and `AdminExpertsPage` share one in-flight pickable
    options walk; `AdminExpertsPage` also clears its options loading state
    instead of leaving it pinned after completion.
- Role mutation callers continue to re-read the session after every attempted
  mutation (required because a failed response may still follow a committed
  server change); no caller was weakened.

## 3. Verification evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/auth.integration.test.tsx tests/authorizationRefresh.ui.test.tsx --config vitest.config.ts` | pass (17/17) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx --config vitest.config.ts` | pass (61/61) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-shell/tests/localeSwitch.ui.test.tsx packages/sdkwork-enterprise-admin-pc-shell/tests/unavailablePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx --config vitest.config.ts` | pass (4 files, 116 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx --config vitest.config.ts` | pass (53/53) |
| `pnpm --dir D:/sdkwork-space/sdkwork-iam exec vitest run apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react/tests/auth-gate.test.tsx apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react/tests/auth.controller.test.ts --config vitest.config.ts` | pass (22/22) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass, own=0 (25 projects) |

## 4. Second regression pass: repeated tab/effect reads

- Featured shelf loads in Applications, Plugins, Skills, and Experts now cache
  by their feature revision; revisiting the preview/featured tabs no longer
  repeats the same shelf request until a mutation or retry increments the
  revision.
- Agents media-tools view caches by its media-tools revision; switching away
  and back no longer re-reads the same list.
- Knowledge space creator-name resolution records attempted creator ids so an
  unresolved/deleted member id is not re-probed on every render/page change;
  the console composition also caches resolved names and probed ids for the
  composition lifetime so the tenant user-directory fallback is not re-scanned.
- Session management owner-name hydration records attempted owner ids and only
  commits a new map when a name was actually added, preventing repeated member
  batch reads when a server response omits an unknown id.
- Experts pickable catalogue loading now has a stable callback (state ref) so
  the usage-stats panel does not retrigger it when the catalogue state changes,
  and the background loading flag clears correctly after success/failure.

### Additional verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx --config vitest.config.ts` | pass (5 files, 225 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-agents/tests/sessionManagementPage.ui.test.tsx --config vitest.config.ts` | pass (7/7) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-agents/tests/agentsMediaToolsAndAudit.ui.test.tsx --config vitest.config.ts` | pass (10/10) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass, own=0 (25 projects) |

## 5. Third regression pass: tab revisit and hidden-view reads

- Tab panels that own fetches are kept mounted after first visit and hidden
  when inactive, preserving their loaded state and avoiding refetch on revisit:
  - Applications: preview, list, featured, categories, policies, stats.
  - Skills: client-effect preview marketplace read.
  - Plugins: preview plugin window read.
  - Experts: client preview catalog/collections and usage-stats reads.
  - Connectors: client preview first page, shelves and paging state.
  - Knowledge: provider settings panel (provider default + catalog reads).
- Open Platform clients/keys/installations effects now cache the last loaded
  page/revision key per tab, so switching back to an unchanged tab does not
  re-read the same page; explicit refresh/mutations still increment revision and
  reload.
- Team Seats audit now loads only while the Audit log view is active and caches
  per page/revision; policies, unmet candidates and blacklist pages also cache
  their last loaded key so revisiting an unchanged view does not refetch.
  Full-organization readers no longer trigger a seat-audit read on the initial
  members view.

### Third-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-connectors/tests/connectorsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx --config vitest.config.ts` | pass (6 files, 274 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/iamCommercePages.ui.test.tsx --config vitest.config.ts` | pass (2 files, 71 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass, own=0 (25 projects) |

## 6. Fourth regression pass: model workspace views and cached lists

- `AdminModelsPage` keeps each visited view mounted (hidden when inactive) so
  switching between default vendor accounts, model catalog, suppliers, model
  system, download strategy and account groups no longer remounts and re-runs
  their initial list reads. The active view alone receives `tabActionsHost`;
  hidden views render their actions inline.
- `KnowledgeBasesPage` caches listed spaces per scope + revision (including
  cursor `loadMore` results), so switching between personal/team/public/
  enterprise scopes within the same revision does not re-query the same page.
- `CommercePage` caches the last loaded list key per tab/filter/page/revision;
  switching back to an unchanged tab no longer repeats the same list request,
  while refresh or filter/page changes still reload.

### Fourth-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx --config vitest.config.ts` | pass (2 files, 63 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-commerce/tests/commercePage.ui.test.tsx --config vitest.config.ts` | pass (2 files, 56 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-models/tsconfig.json` | pass |

## 7. Fifth regression pass: client-downloads admin retention and model account reads

- `AdminClientDownloadsPage` now mounts its admin content on first open and keeps
  it mounted (hidden when the public view is active), so closing and reopening
  the admin view no longer remounts `ClientReleasesPanel` and
  `MarketDistributionPanel` and repeats their initial release/artifact/market
  reads.
- `AccountsWorkspace` caches the bounded full account scan per
  revision/status/query key, so changing pages while a status filter is active no
  longer re-walks every account page; supplier options are loaded once per
  revision instead of on every page/query change.

### Fifth-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/clientDownloadsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx --config vitest.config.ts` | pass (2 files, 36 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-appstore/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-models/tsconfig.json` | pass |

## 8. Sixth regression pass: filter page-reset races, overlays, H5, and mini program

- Payment configuration, OAuth accounts, and deployed applications pages no
  longer reset `page` to `1` from a post-render effect. Changing a filter or
  page size from a later page now resets the page in the same event handler as
  the filter state, so the list effect issues one read for page 1 instead of a
  stale read for the old page followed by the reset read. Search debounce only
  resets the page when the trimmed keyword actually changed; explicit reset
  restores the applied key immediately. OAuth accounts remounts its content
  per `kind` (React `key`) so switching between official-account and
  mini-program menus cannot leak state or issue a stale-kind list read.
- Orders page moves the order-events page reset out of the detail effect and
  into `selectOrder`/`closeDetail`, removing a stale page-2 events read followed
  by the page-1 read when another order opens.
- Agent editor derives the cover image and screenshot preview effects from the
  `coverImage` string and `screenshots` array reference instead of the whole
  `config` object, so editing name, prompt, or other fields no longer repeats
  `resolveDownloadUrl` for every drive-backed image on each keystroke.
- Knowledge space detail shares one attempted name-id set between member-list
  and creator-name hydration, and skips ids already requested. The creator and
  member effects can no longer issue overlapping `resolveNames` calls for the
  same user, and unresolved ids are not re-probed on every name-map update.
- H5 session service `getAccountScopePolicy()` now single-flights concurrent
  reads of the IAM runtime resource (StrictMode/double-mount or overlapping
  login mounts share one request); a later call after settlement still reads
  fresh policy.
- Mini-program login page no longer loads the account-scope policy in both
  `onLoad` and `onShow`; `onShow` (which always follows `onLoad`) owns the
  single read, and the core session service also single-flights concurrent
  `getAccountScopePolicy()` calls. Files page still loads its first page only
  on `onShow`, and upload completion refreshes through the existing in-flight
  guard.

### Sixth-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-payment-config/tests/paymentConfigPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-oauth-accounts/tests/oauthAccountsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-app-center/tests/appCenterPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/iamCommercePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-agents/tests/agentsMediaToolsAndAudit.ui.test.tsx --config vitest.config.ts` | pass (6 files, 96 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-payment-config/tests/paymentConfigPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-oauth-accounts/tests/oauthAccountsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-app-center/tests/appCenterPage.ui.test.tsx --config vitest.config.ts` | pass (3 files, 41 tests, including page-2 filter reset single-read regressions) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/iamCommercePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx --config vitest.config.ts` | pass (2 files, 49 tests, including order events reset and shared name-resolution regressions) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/iamCommercePages.ui.test.tsx --config vitest.config.ts` | pass (13/13, rerun after mock typing fix) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-agents/tests/agentEditorLocale.ui.test.tsx --config vitest.config.ts` | pass (1/1) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-payment-config/tsconfig.json; pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-oauth-accounts/tsconfig.json; pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-app-center/tsconfig.json` | pass (clean) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-knowledge/tsconfig.json` | pass (clean) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-iam/tsconfig.json` | only pre-existing external `sdkwork-iam-contracts` errors reported; no iam package error |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | timed out at 300s in this pass after the first project (`own=0` on the project reported); previous passes completed with `own=0` (25 projects) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 exec node --test packages/sdkwork-enterprise-admin-h5-core/tests/session.test.mjs` | pass (32/32, including concurrent policy single-flight) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 test` | pass (97/97) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | pass, own=0, external=11 (sibling sources) |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program exec node --test packages/sdkwork-enterprise-admin-mp-core/tests/session.test.mjs packages/sdkwork-enterprise-admin-mp-shell/tests/runtime.test.mjs` | pass (55/55, including login onLoad/onShow single policy read and shared policy single-flight) |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core typecheck` | pass, own=0, external=0 |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell typecheck` | pass, own=0, external=12 (federated sibling sources) |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program typecheck` | fails only on pre-existing external `sdkwork-appbase` source errors; no enterprise-admin mini-program file reported |

## 9. Seventh regression pass: debounced searches, cursor pages, commerce, Flutter

- Deployed applications (`AdminApplicationsPage`) cursor pagination now derives
  from the active filter key (`useCursorPaging`), and search input uses an
  applied keyword updated by a single 220 ms debounce callback. Typing while on
  a later cursor page no longer explicitly resets the cursor in the keystroke
  handler (which fired a list read per keystroke with the previous keyword) and
  then fires a second read when the debounce settles; filter changes issue one
  first-page read. Client release and market-distribution admin panels use the
  same filter-key cursor state, replacing their post-render cursor-reset effects
  that issued a stale cursor read plus the reset read.
- Public-market import dialogs for applications, MCP servers/categories/shelves,
  experts/categories/shelves, plugins/categories/shelves, skills, skill
  categories and skill featured shelves previously sent a server list request
  on every keystroke; they now debounce the search keyword (220 ms), apply it
  together with page 1 reset, and clear immediately from the reset control.
- Commerce page list search is debounced and resets to page 1 atomically; the
  order detail retry uses a detail revision instead of replacing the selected
  order (which retriggered the events read); selecting another order resets the
  event page in the click handler rather than in the detail effect.
- Connectors page server/connector search keywords use applied values updated
  by debounce together with page 1 reset, so typing no longer resets the page
  with the old debounced keyword; the same applied-keyword pattern was applied
  to IAM Orders, Audit Logs, seat policy/blacklist search, and the seat member
  picker.
- Flutter mobile session service `getAccountScopePolicy()` now single-flights
  concurrent policy reads on `EnterpriseAdminSessionService`, matching H5 and
  mini-program so overlapping login-page init/retry reads share one IAM runtime
  request; session restore/refresh/upload initialization were reviewed and
  already single-flight. Flutter SDK was not installed in this environment, so
  Dart analyzer/tests were not run here.

### Seventh-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/clientDownloadsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-commerce/tests/commercePage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-connectors/tests/connectorsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/auditLogsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/iamCommercePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx --config vitest.config.ts` | 9 files / 312 tests passed; seatsPage two assignment tests hit findByRole timeouts under parallel CPU contention |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx --config vitest.config.ts` | pass (19/19) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx -t "keeps partial assignment feedback" --config vitest.config.ts` | pass (1/1) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-appstore/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-connectors/tsconfig.json; pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-commerce/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-experts/tsconfig.json; ... plugins/tsconfig.json; ... skills/tsconfig.json; ... iam/tsconfig.json` | only pre-existing external `sdkwork-agents` and `sdkwork-iam-contracts` errors reported; no enterprise-admin package errors |
| `pnpm --dir apps/sdkwork-enterprise-admin-flutter-mobile ... flutter analyze/test` | not run: `flutter` command is not installed in this environment |

## 10. Eighth regression pass: dimension summaries, retained panels, reset races, and role workspace refresh echoes

- Grouped usage analytics (`UsageDimensionWorkspace`) now loads the filter
  summary and the selected dimension table in independent effects. The summary
  describes the active filters only, so switching Member/Department/Application
  reads the new grouped rows without re-reading the same summary; explicit
  refresh and filter apply still reload both, and combined loading/error state
  stays honest.
- Admin plugin surfaces keep first-visited distribution-policy and usage-stats
  panels mounted (hidden when inactive), so returning to a tab keeps local state
  and avoids remounting policy/statistics reads. Plugin usage statistics now load
  the list page and category summary independently, so paging the statistics
  rows no longer repeats `retrievePluginSummary` for the same category.
- Model catalog and supplier views cache the bounded full status scan per
  service/filter/status/revision key. Paging while an active/inactive status
  filter is applied now slices the cached scan instead of re-walking up to
  twenty catalog pages per page change; explicit refresh/mutation increments the
  revision to force a fresh scan.
- Debounced search reset races were removed across instructions, observability,
  collection pages, organization members, plugins, skills, experts, models,
  agents, and conversation logs: search clear buttons and toolbar/empty-state
  reset handlers apply the cleared keyword to the applied keyword state
  atomically with the page reset, so a clear/reset from a later page no longer
  fires a stale-keyword read followed by the debounced read. Observability's
  status-class-only reset also returns to page 1, and conversation logs clears
  both raw and applied keywords in every reset path.
- Experts category management stays mounted after first visit so switching tabs
  does not remount `CategoriesPanel` and repeat `listDivisionCategories`.
- IAM role workspace searches no longer reset the page immediately in the
  keystroke handler (which issued a page-1 read before the debounce settled and
  then a second identical read); both debounced permission searches apply the
  keyword and page reset together. Self-caused `authorizationRevision` echoes no
  longer double-load after role resource saves, permission grant/revoke, or menu
  policy saves: the panel that already loaded its data skips the next echo while
  sibling panels still refresh stale data. Role resource and member debounce
  timers also stop resetting the page when a save finishes without a keyword
  change. A resource search typed immediately before saving is replayed after
  the save completes if its load was deferred during the save.
- H5, mini-program, and Flutter runtime entry points were re-walked for the same
  classes of duplicate reads. H5/mini-program/Flutter account-scope policy reads
  keep their explicit single-flight concurrent semantics and intentional fresh
  sequential reads; Flutter `flutter` tooling remains unavailable in this
  environment.

### Eighth-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-usage/tests/usagePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx --config vitest.config.ts` | pass (3 files, 75 tests; includes dimension-summary single-read regression) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesMenuPreview.ui.test.tsx --config vitest.config.ts` | pass (2 files, 66 tests; includes revision-echo single-reload and exact pagination-filter request-count regressions) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-shell/tests/organizationMembersPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-shell/tests/unavailablePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-shell/tests/localeSwitch.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-prompts/tests/instructionsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-observability/tests/observabilityPage.ui.test.tsx --config vitest.config.ts` | pass (5 files, 74 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-shell/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-prompts/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-observability/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-usage/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-agents/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-agents/tests/conversationLogsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-agents/tests/agentsCreateFlow.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-agents/tests/agentsMediaToolsAndAudit.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx --config vitest.config.ts` | pass (5 files, 86 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-models/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-plugins/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-skills/tsconfig.json` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/featuredExpertsPage.ui.test.tsx --config vitest.config.ts` | pass (3 files, 128 tests; includes retained categories tab) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-experts/tsconfig.json` | only pre-existing external `sdkwork-agents` errors reported; no enterprise-admin package error |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-iam/tsconfig.json` | only pre-existing external `sdkwork-iam-contracts` errors reported; no enterprise-admin package error |
| H5 / mini-program / Flutter re-walk | no new code changes this pass; prior-pass session tests retained; Flutter `flutter` CLI remains unavailable |

## 11. Ninth regression pass: cached tab/view reads, poll overlap guards, and atomic filter resets

- `SeatsPage` department-policy and blocklist views cache the loaded page keyed
  by tenant/order/page/pageSize/applied keyword/revision. Switching tabs or
  returning from another view reuses the loaded page instead of re-reading the
  same server page; explicit refresh, mutations, and order changes invalidate
  the cache, and failed loads are never cached so retry still issues one fresh
  request.
- `AdminAppCenterPage` payment settings split provider merchant loading from
  payment-method loading. Methods carry every provider and are filtered
  client-side, so switching provider now reads only that provider's merchants
  instead of re-reading all methods on every switch; both errors merge into the
  provider error state. Merchant bindings depend on the active payment app id
  primitive rather than the recomputed app object, so app-list reloads do not
  re-read bindings for the unchanged app.
- Search clear (`×`) buttons on App Center, OAuth Accounts, and Payment Config
  now apply the cleared keyword to the applied-keyword state atomically with
  the page reset instead of waiting for the debounce timer and issuing a stale
  page read first.
- `AdminClientDownloadsPage` administrator client-release and market
  distribution filters now run through one debounced applied-filter effect and
  reset handlers commit inputs, applied filters, and cursor-key reset in one
  update, removing stale-cursor and stale-keyword intermediate reads.
- Relay recharge and subscription order dialogs guard order-status polls with
  an in-flight ref so overlapping interval ticks or manual "check payment"
  clicks issue one status read, and state a per-order completed marker so a
  paid order announces completion and refreshes its overview once.
- `KnowledgeSpaceDetailDialog` caches browser pages by space/view/parent with
  service identity and space revision. Switching browser view or folder and
  returning reuses the cached page; load-more updates the cached page and the
  retry button drops the current key before reloading.
- `TeamSeatsPage` caches visible-row roster hydration by revision and sorted
  visible user-id batch (plus port identity). Revisiting the member and
  blocklist views with the same visible ids reuses fetched names instead of
  re-issuing `organizationPort.listMembers`; explicit refresh/mutation revisions
  invalidate the cache.
- H5 `EnterpriseAdminShell` retains each first-visited tab panel hidden rather
  than unmounting it on tab switches, so returning to Overview, Components, or
  Files keeps local state and avoids remounting and refetching the page.
- Re-walked other candidate surfaces (`AdminApplicationsPage` operator
  dashboard, Connectors detail/preview, `DefaultVendorAccountsView`, mini-program
  page `onShow` lifecycle) without finding a new duplicate-read defect;
  connector message catalog lookups return stable module constants, and the
  mini-program page lifecycle's fresh `onShow` reads remain intentional.
- Test stabilization: the subscription policy-filter test now waits for the
  loaded policy option before changing the select; the previous timing race was
  exposed during this pass and the assertion was not weakened.

### Ninth-pass verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-app-center/tests/appCenterPage.ui.test.tsx --config vitest.config.ts --reporter=dot` | appCenter passed; new seats regression initially clicked the hidden blocklist entry from the policies tab (test fixed forward to return to members first) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/clientDownloadsPage.ui.test.tsx --config vitest.config.ts --reporter=dot` | pass (3 files, 73 tests; includes policy/blocklist revisit cache, browser view cache, atomic filter reset) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx -t "hydrates blacklist row names" --config vitest.config.ts --reporter=dot` | pass (1 passed / 58 skipped; roster revisit cache assertion) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx --config vitest.config.ts --reporter=dot` | first full run 58/59 (pre-existing option-load timing race in policy-filter test); after stabilizing the test wait, pass (59/59) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx -t "deduplicates overlapping relay recharge" --config vitest.config.ts --reporter=dot` | pass (1 passed / 46 skipped; overlapping status-check guard) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx --config vitest.config.ts --reporter=dot` | pass (47/47) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-oauth-accounts/tests/oauthAccountsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-payment-config/tests/paymentConfigPage.ui.test.tsx --config vitest.config.ts --reporter=dot` | pass (2 files, 26 tests) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 test` | pass (98/98; includes retained-tab shell boundary regression) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | pass, own=0 external=11 |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program test` | 91/93 pass; 2 pre-existing unrelated surface-contract failures (OEM descriptor defaults to `aidaxuesheng` vs test expectation `sdkwork`; missing `config/host` fixture directory); no mini-program source changed this pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-models/tsconfig.json` (and knowledge/app-center/appstore/oauth-accounts/payment-config) | pass (own=0) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-iam/tsconfig.json` | only pre-existing external `sdkwork-iam-contracts` unused-symbol errors; no enterprise-admin package errors |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-subscription/tsconfig.json` | only pre-existing federated external errors from appbase/iam/membership/order/promotion; no enterprise-admin package errors |
| Flutter analyzer/tests | not run: `flutter` CLI remains unavailable in this environment |

## 12. Result

The session endpoint is now read once per controller bootstrap (plus one
explicit read per console authorization refresh), not per route transition or
duplicate gate/page mount. Catalog option walks, collection list loads,
featured shelf tabs, media-tools views, filter page resets, cursor-page resets,
debounced search inputs, grouped usage dimension/summary reads, retained tab
panels, role workspace refresh echoes, order-event paging, preview image
resolution, seat/blocklist tab pages, knowledge browser views, roster batches,
order-status polling, and creator/owner name hydration share in-flight work,
cache by revision/filter keys, and avoid repeated reads across revisits,
overlays, and H5/mini-program/Flutter runtime entry points.
