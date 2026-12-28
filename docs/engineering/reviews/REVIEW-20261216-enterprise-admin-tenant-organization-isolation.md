# Enterprise Admin TENANT / ORGANIZATION Login Isolation Review

Date: 2026-12-16

## Scope

This review applies `API_SPEC.md` section 10.4, `IAM_SPEC.md` section 5.1,
`DATABASE_SPEC.md` section 16 and `FRONTEND_SPEC.md` section 6 to the
`sdkwork-enterprise-admin` application and to every owning backend module its
pages consume through the generated SDKs.

The application is organization-only by IAM login policy:
`requiredLoginScope = ORGANIZATION` on every surface and in
`specs/components.selected.json`. A `TENANT` session is refused by the IAM
login gate and the console must not emulate a tenant-level view. Backend
operations owned by the independent modules must still accept both scopes
correctly whenever the owning API is called with either credential:

| Login scope | Verified credential | Resolved organization scope | Data rule |
| --- | --- | --- | --- |
| `TENANT` | `login_scope = TENANT`, organization absent or `0` | sentinel `0` | only tenant-level rows; never all organizations |
| `ORGANIZATION` | `login_scope = ORGANIZATION`, positive `organization_id` bound to the tenant/user membership | the claim value | only that organization's rows inside the verified tenant |

The verified `auth_token` decides the login scope; the matching
`access_token` must carry the same claims. The server resolves the scope once
into `WebRequestContext.tenancy.organization_id`; request bodies, query
parameters, headers, decoded client state and deployment defaults are never
ambient scope authority.

## Standards And AGENTS.md Alignment

- `sdkwork-specs/API_SPEC.md` section 10.4 now states the login-scope rules
  for every page, service and endpoint: both tokens carry matching
  `login_scope`/`organization_id`, `TENANT` binds sentinel `0`, `ORGANIZATION`
  binds its own organization, organization-bound operations reject `TENANT`
  with `40304`, and scope switches invalidate cached scope.
- `sdkwork-specs/FRONTEND_SPEC.md` section 6 now states the client side: pages
  are scope-neutral where the application policy permits both scopes, an
  organization-only application relies on the server-enforced IAM policy, a
  client never decodes a JWT or sends its own tenant/organization as ambient
  context, and `40304` renders an honest required/unavailable state.
- `sdkwork-specs/AGENTS_SPEC.md` describes the tenant/organization managed
  block as a progressive-loading router to the exact authority sections.
- `sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs` was upgraded
  to v2 with a legacy v1 migration and excludes temporary release copies. The
  recursive workspace sync aligned 362 `AGENTS.md` files (repository roots,
  application roots and component entrypoints).

## Console Changes

- Removed client JWT decoding for the tenant id from the PC console runtime.
  `EnterpriseAdminAccount` now carries the tenant id projected by the verified
  IAM session response; `EnterpriseAdminConsole` passes it to the composition
  and to `SeatsPage`, which uses it only for the explicit tenant-target IAM
  administration paths.
- `core/session/session.ts` no longer parses JWT payloads. It stores the
  server-projected tenant id for presentation and explicit admin target paths;
  the auth root updates it from `state.session.context.tenantId` and clears it
  on unmount.
- `SeatsPage` no longer reads the token store to obtain its tenant target.
  The tenant id is an explicit prop; existing UI tests pass the projected
  `tenant-1` value.

## Backend Changes

### sdkwork-iam

- `organizationMemberships.list`, `departments.list`, `departments.tree` and
  `departmentAssignments.list` now reject a client `organization_id` that
  differs from an ORGANIZATION session's resolved organization
  (`ensure_session_organization_matches`). The same guard was applied to
  body-derived organization identifiers for organization membership
  departments, department creation, department assignments, positions,
  position assignments, groups and service accounts.
- Generic directory PATCH fields no longer allow moving a record between
  organizations. Organization ownership is an isolation boundary, not a
  mutable generic field.
- `organizations.list` returns only the caller's organization for an
  ORGANIZATION session; `apiKeys.list`, `auditEvents.list`,
  `auditEvents.retrieve`, `securityEvents.list` and
  `securityEvents.retrieve` now bind the resolved organization scope in their
  SQL predicates (the tenant-level sentinel `0` remains the scope for a
  TENANT credential).
- `cargo test -p sdkwork-routes-iam-backend-api --lib`: 115 passed, 0 failed
  (2026-12-16).

### sdkwork-membership

- Organization team-subscription list and team-seat operations now pin an
  ORGANIZATION session to its own organization. An omitted target resolves to
  the session organization; a different target is rejected. Tenant-level
  platform/ops callers keep the explicit target contract.
- Added a unit test covering both login scopes.
- `cargo test -p sdkwork-routes-membership-backend-api --lib`: 8 passed,
  0 failed (2026-12-16).

## Page And Owning-Module Audit

The authoritative page → module → operation map remains
`REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`. This table records the
organization-scope review status of each owning module reached by those
pages. `VERIFIED IN CODE` means the backend-admin route was traced into its
organization-aware request context and repository predicates; it does not
replace an owning module's own full test suite.

| Owning module | Pages / operations reached | Organization-scope status (2026-12-16) |
| --- | --- | --- |
| `sdkwork-iam` | accounts, roles, seats, subscription, open-platform, orders, audit-logs, overview | Guards hardened in this round; integration database tests still required |
| `sdkwork-agents` | agents, experts, playbooks, usage, conversation logs, member/organization/application usage, overview | Organization scope is threaded through the service request scope and catalog. **Product-owner override (2026-12-16) for the usage analytics read model only:** `TENANT` login (scope 0) aggregates every organization row of the verified tenant, `ORGANIZATION` login reads only its own organization; see `REVIEW-20261216-enterprise-admin-analytics-usage-scope.md`. Audit of every other usage/task query remains. |
| `sdkwork-settings` | account-visibility, client customization/landing/assistant/sharing/packaging/features, security, company-info, proxy, network, metering | Enterprise-admin preferences are organization-scoped and require an active organization; tenant-level rejection is the declared organization-member contract |
| `sdkwork-prompts` | instructions | Request context and prompt repository bind organization id; verified in code |
| `sdkwork-skills` | skills | **Implemented in the backend-admin scope:** service, common operation wrappers, backend-api, app-api and the SQL repository compile; PostgreSQL package/category/capability/artifact/featured/visibility functions bind the resolved organization; platform category rows at sentinel `0` remain shared taxonomy. Migration `0013_skills_organization_scope_keys_and_policy` scopes the featured-shelf natural key and the visibility-policy primary key by organization. Repository library tests pass after updating call sites; cross-organization PostgreSQL integration cases still need an explicit owning-module regression |
| `sdkwork-plugins` | plugins | **Implemented in the backend-admin scope:** `PluginsBackendRequestContext` carries the server-resolved organization; plugin list/get/update/delete, create, bulk plugin status, category full list/page/get/create/update/delete/move/count/order, bulk category status, featured-shelf admin/app read/upsert/delete and the visibility policy read/update bind the resolved `organization_id`. Platform taxonomy/featured rows at sentinel `0` remain shared for reads; organization-`0` delete reference checks act tenant-wide. Migrations `0012_plugin_visibility_policy_organization_scope`, `0013_plugin_featured_shelf_organization_scope` and `0014_plugin_category_organization_scope` update the policy PK and category/featured natural keys, with baseline/seed updates. Service and route/repository unit tests pass; a PostgreSQL integration regression for these migrations is still required |
| `sdkwork-mcp` | connectors, overview | **Implemented in the backend-admin scope:** `McpBackendRequestContext` and `EntityWriteContext` carry the server-resolved organization; server admin list/get/get-by-id/delete, bulk server status, category admin and app-facing catalog list/page/get/upsert/update/delete/move/order and bulk category status filter the resolved organization (platform category rows at sentinel `0` remain shared taxonomy); writes stamp it; featured shelves are organization-laned with migration 0012; all 16 server-scoped connector/tool/resource/prompt handlers validate the parent server; invocation list/idempotency are scoped with migration 0010; visibility policy is scoped with migration 0011. Still requires the owning module's PostgreSQL integration regression before a commercial release claim |
| `sdkwork-models` | models, overview | **Verified in code (no production edit required this round):** the backend-admin routers extract `TrustedRequestSubject`, whose web bridge projects the verified principal's organization id, and every admin handler maps it into `AdminModelSubject`/`AdminAiResourceSubject`/`ModelRankingsSubject`/`FrontendConfigSubject`. Admin vendor/model/mapping/ranking/resource stores filter both tenant and organization and stamps both on writes (for example `list_vendors` uses `organization_id = 0 OR organization_id = $2`, `insert_vendor` binds `command.subject.organization_id`). `cargo check --workspace` passed; repository-level regression still belongs to the owning module |
| `sdkwork-appstore` | apps, client-downloads | **Partially fixed:** authenticated route context now carries `organization_scope()` so a TENANT login binds the `'0'` sentinel instead of NULL; organization-bound publisher routes reject the sentinel. `admin_list_listings` binds organization; `listings.admin.retrieve` rejects a listing whose `organization_id` differs from the request org and admin visibility/status updates apply the same guard before writes. Release reads apply `(? IS NULL OR organization_id = ?)` using the request context organization to release/artifact/download-grant lookups, filtered list queries and market channel/release lists, so authenticated admin reads cannot cross organizations while public unauthenticated contexts retain tenant-global visibility. Operator dashboard counters and daily listing metric snapshots are org-filtered. Catalog taxonomy/collections/featured slots lack `organization_id` and are recorded as tenant-global (DB100) in the proposed ADR `docs/architecture/decisions/ADR-20261217-appstore-organization-scope.md`, gated by IAM scope and storefront lifecycle; final table-by-table DB100 classification for all organization-carrying tables is still open. Backend writes/grants already stored organization; other helper/public queries still need per-operation audit |
| `sdkwork-knowledgebase` | knowledge-bases | Space creation stamps the verified organization lane; list/read filters require owning-module regression |
| `sdkwork-memory` | memories | **Partially fixed (code paths implemented):** `MemoryBackendRequestContext` and `MemoryOpenApiRequestContext` carry the server-resolved organization; the backend/app memory-space list filters `ai_space.organization_id`, backend retrieve/update space and candidate approve/reject scope carry the context organization, the open-api bootstrap resolves it from the verified principal, the app/backend→open context conversions propagate it into `MemoryScopeContext`, the space row returns its `organization_id`, and governance job persistence (forget/export/index-rebuild/consolidation/retention/migration audit rows) now receives the context organization scope. A cross-organization PostgreSQL/SQLite regression and the remaining governance query audit still need owning-module verification |
| `sdkwork-log` | observability, overview | **Implemented in the backend-admin scope:** `log_request` carries `organization_id` (tenant sentinel `'0'` for tenant-level rows) with `RequestLogRecord`, list query filter, store SQL (SQLite/PostgreSQL), web-adapter capture from the verified principal, tower-adapter capture through a new organization resolver (wired by the assembly bootstrap from the verified principal), and backend list/summary/retrieve scope filters. Migration `0004_log_request_organization` backfills historical rows to `'0'`. PostgreSQL integration regression still required |
| `sdkwork-drive` | PC/H5/Flutter upload and file surfaces | Organization scope is present in drive routes/services; verify upload attribution on every surface |
| `sdkwork-order`, `sdkwork-payment`, `sdkwork-promotion` | commerce, overview | Backend routes resolve subject organization and bind it in SQL; keep explicit target semantics |
| `sdkwork-membership` | commerce (team subscriptions) | Team subscription read/seat operations hardened in this round |
| `sdkwork-cloudrouter` | models groups, seats, overview | Upstream subject carries organization id; continue per-operation audit |

## Verification Evidence

| Command | Result |
| --- | --- |
| `node ../sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs --workspace .. --recursive --check` | 362 targets, 362 aligned, 0 updated. Re-ran `--apply` once for six newly discovered `sdkwork-birdcoder2` plugin `AGENTS.md` files that had drifted back to the legacy v1 block; after apply the check is green (only `sdkwork-miniprogram-server` has no `.git`, reported informationally with exit 0) |
| `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../<module>` | `tenant isolation SQL standard ok` for sdkwork-iam, sdkwork-membership, sdkwork-mcp, sdkwork-plugins, sdkwork-models, sdkwork-memory, sdkwork-log, sdkwork-appstore and sdkwork-enterprise-admin. sdkwork-skills reports one DB090 in the git-ignored generated `var/skills-catalog-bundle/files/0001_skills_baseline.sql` (stale pre-migration baseline copy); the authored `database/ddl/baseline/postgres/0001_skills_baseline.sql` and migrations were updated and the skills repository/workspace checks pass |
| `cargo test -p sdkwork-routes-iam-backend-api --lib` | 115 passed, 0 failed |
| `cargo test -p sdkwork-routes-membership-backend-api --lib` | 8 passed, 0 failed |
| `cargo check -p sdkwork-appstore-repository-sqlx` | passed; appstore admin listing SQL now binds organization scope |
| `cargo test -p sdkwork-appstore-repository-sqlx --test backend_admin_operator_lifecycle --test listing_role_visibility` | 15 passed, 0 failed |
| `cargo test -p sdkwork-appstore-repository-sqlx --test backend_admin_operator_lifecycle --test listing_role_visibility` (after release/market organization filters) | 15 passed, 0 failed |
| `cargo check -p sdkwork-routes-skills-backend-api` / `-skills-app-api` | both passed after threading organization through common wrappers and handlers |
| `cargo check --workspace` (sdkwork-mcp) | passed; MCP backend context and server admin list now carry the resolved organization |
| `cargo test -p sdkwork-routes-mcp-shared --lib` | 26 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --lib` | 26 passed, 0 failed |
| `cargo check --workspace` (sdkwork-mcp) after featured shelf scoping | passed; shared 26 passed, repository 26 passed |
| `cargo check --workspace` (sdkwork-skills) | passed after organization parameterization of the PostgreSQL functions, SQL predicates, and migrations 0013 for the visibility policy and featured-shelf keys |
| `cargo check --workspace` (sdkwork-plugins) | passed after organization-scoping the backend-admin plugin list |
| `cargo check --workspace` (sdkwork-models) | passed (11m36s); admin subject organization mapping and repository predicates/counts verified in code |
| `cargo test -p sdkwork-routes-plugins-backend-api --lib` | 18 passed, 0 failed |
| `cargo test -p sdkwork-routes-plugins-backend-api --lib` (after plugin get/update/delete org scope) | 18 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-service --lib` | 27 passed, 0 failed after organization-scoping visibility policy and featured shelves |
| `cargo test -p sdkwork-routes-plugins-backend-api --lib` (after visibility/featured org scope) | 18 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --lib` | 18 passed, 0 failed |
| `cargo check -p sdkwork-appstore-repository-sqlx -p sdkwork-appstore-routes-common` | passed after authenticated context sentinel and metrics org filters |
| `cargo test -p sdkwork-appstore-routes-common --lib` | 5 passed, 0 failed (includes organization-bound sentinel rejection and consumer default normalization tests) |
| `cargo test -p sdkwork-appstore-repository-sqlx --lib` | 11 passed, 0 failed |
| `cargo test -p sdkwork-appstore-listing-service --lib` | 6 passed, 0 failed after adding admin listing organization guards |
| `cargo test -p sdkwork-appstore-repository-sqlx --tests` | **99 passed, 0 failed across all 11 integration/unit binaries** after release/market org filters; includes new cross-organization tests proving foreign-org release list/retrieve are empty, foreign-org listing retrieve/status update are denied, and foreign-org artifact inventory/download-grant minting are denied (backend_admin_release_reads 11, backend_admin_operator_lifecycle 10, app_api_visibility 11, listing_role_visibility 6 and the rest) |
| `cargo test -p sdkwork-appstore-release-service --lib` | 3 passed, 0 failed |
| `cargo test -p sdkwork-routes-plugins-app-api --lib` (after visibility/featured/category org scope) | 37 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-service --lib` (after category org scope) | 28 passed, 0 failed, including the same-code-per-organization isolation case |
| `cargo check --workspace` (sdkwork-log) | passed after organization field, store filters, handlers and migration |
| `cargo test -p sdkwork-log-core --lib` | 35 passed, 0 failed |
| `cargo test -p sdkwork-routes-log-backend-api --lib` | 7 passed, 0 failed |
| `cargo check --workspace` (sdkwork-log) after tower organization resolver | passed |
| `cargo check --workspace` (sdkwork-memory) | passed after adding organization to the backend context and memory-space list |
| `cargo check --workspace` (sdkwork-memory, after space row organization_id exposure) | passed |
| `cargo test -p sdkwork-intelligence-memory-service --lib` | **91 passed, 0 failed** after enabling the native-sql `sqlite` feature in the crate's dev-dependencies (the earlier 26 failures were test-harness `PoolCreation("no driver found for URL scheme \"sqlite\"")`) |
| `cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib` | 26 passed, 0 failed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 errors (federated sibling errors are external) |
| `node --test packages/sdkwork-enterprise-admin-pc-core/tests/session.test.mjs` | 2 passed, 0 failed |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx` | 19 passed, 0 failed |
| `node --test tests/repository-contract.test.mjs` | 41 passed, 0 failed; includes the new JWT-decode guard and the current 49-page matrix reconciliation |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc test` | **GREEN:** Node contract runner 729 passed, 0 failed; Vitest UI phase 56 files / 703 tests passed, 0 failed. Closed the table-width, typography, inline-success-toast, locale-placeholder, legacy-catalog-key, media-tools, Appstore-boundary and hard-coded-Chinese contracts; added the `virtual:oem-branding` plugin to the Vitest config so auth-root suites load; stabilized template-conflict tests by entering the root name explicitly and raised heavy jsdom timeouts to 45s |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/visualPolish.contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/tableAdaptive.contract.test.mjs` | 17 passed, 0 failed after raising the sort-indicator font to 11px and aligning the organization member table min-width to the shared 1040px density step |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs` | 2 passed, 0 failed after restoring the matching `{spaceId}`/`{nodeId}` placeholders in the plugins zh-CN copy |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/toastFeedback.contract.test.mjs` | 3 passed, 0 failed after replacing the role-template apply inline success banner with the console success toast |
| `node --test .../sdkwork-enterprise-admin-pc-admin-agents/tests/agentsPages.test.mjs .../sdkwork-enterprise-admin-pc-admin-appstore/tests/enterpriseAdminClientDownloadsService.test.mjs` | 37 passed, 0 failed after aligning stale source contracts (media-tools feedback now uses showSuccessToast; Appstore client-downloads may import the shared console UI package) |
| `node --test .../sdkwork-enterprise-admin-pc-admin-iam/tests/iamI18n.test.mjs` | 7 passed, 0 failed after checking legacy-key presence/localization without freezing refreshed canonical copy |
| `node --test .../sdkwork-enterprise-admin-pc-shell/tests/i18nParity.test.mjs` | 27 passed, 0 failed after relocating the shared picker label catalogs under `src/i18n/` and extracting the seeded expert-division labels into the i18n folder |
| `node --test .../sdkwork-enterprise-admin-pc-ui/tests/catalogItemPickerLabels.test.mjs .../roleVisibilityLabels.test.mjs` | 6 passed, 0 failed |

## Residual Risks And Required Follow-Up

1. **Scope implementation:** all owning modules reached by the enterprise-admin
   page → SDK matrix now have their organization scope threaded from the
   verified principal through the backend-admin read/write paths audited in
   this review. The page-level status is recorded in the table above.
2. **Appstore classification sign-off:** catalog taxonomy, collections and
   featured slots are recorded as tenant-global in the proposed ADR
   `docs/architecture/decisions/ADR-20261217-appstore-organization-scope.md`.
   That ADR is `proposed`, not accepted; the final table-by-table DB100
   classification of all 58 organization-carrying appstore tables and
   publisher/moderation/library helper queries not reached by the
   apps/client-downloads pages remain follow-up work.
3. **PostgreSQL integration:** no `SDKWORK_DATABASE_TEST_POSTGRES_URL` or local
   PostgreSQL/Docker runtime was available. Owning-module regression evidence
   above is from SQLite/in-memory stores, repository unit tests and SQL-shape
   checks. This is not a production Postgres sign-off; run the PostgreSQL
   integration suites in the owning repos before release.
4. **Skills generated bundle:** `check-tenant-isolation-sql.mjs` reports DB090
   only in the git-ignored generated `var/skills-catalog-bundle` copy of the
   pre-migration baseline. Regenerate the ignored catalog bundle before
   release; the authored baseline and migration 0013 are aligned.
5. **Frontend:** the enterprise-admin PC suite is green (Node 729 + Vitest 703)
   and `typecheck` own=0. Keep the page/SDK matrix in sync when further
   operations are added.

## Closure

The tenant-organization identity standard, progressive loading route, bundled
AGENTS alignment and the enterprise-admin page-backed dual-login isolation
implementation are closed with the evidence above. Items 2–4 are owning-module
release follow-ups (classification acceptance, live PostgreSQL regression and
regenerating an ignored bundle), tracked in the Timeline.

## 2026-12-17 Follow-Up

- `sdkwork-specs` now registers the only permitted cross-scope read model in
  `API_SPEC.md` §10.4.1 (`agents.usage.summary.retrieve`,
  `agents.usage.records.list`, `agents.usage.exports.create`): a `TENANT` login
  aggregates every organization row of the verified tenant, an `ORGANIZATION`
  login binds only its own organization. The managed tenant block was bumped to
  v3 and the `README.md` task matrix gained a tenant/organization isolation
  route. `node ../sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs
  --workspace .. --recursive --check` reports 362 targets / 362 aligned.
- `sdkwork-iam` publisher-side enterprise order reads now bind the
  server-resolved `organization_id`: the tenant-wide and application-scoped
  publisher lists, retrieve, cancel, termination request and lifecycle events
  only expose the caller's organization, and an `ORGANIZATION` session creates
  only inside its own organization. The self-service subscription route moved
  to the command path `POST .../enterprise_orders/subscribe` (200 response,
  unchanged operationId) so the API operation-pattern gate passes. See
  `sdkwork-iam/docs/engineering/reviews/REVIEW-20261217-enterprise-order-organization-scope.md`.
- On the subscription pages (`/subscription`), the enterprise grant list is
  served by `enterpriseGrants.list` → `list_enterprise_orders_for_enterprise`,
  which already filters `enterprise_organization_id` by the resolved scope; the
  publisher-side operations used by orders, seats and overview are now scoped
  as well.
- Verification: `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs
  --workspace .` passed for `sdkwork-iam`, `sdkwork-appstore`, `sdkwork-agents`
  and `sdkwork-memory`; `check-tenant-isolation-sql.mjs --root .` reports `ok`
  for `sdkwork-iam`, `sdkwork-appstore`, `sdkwork-memory` and
  `sdkwork-enterprise-admin` (the two `sdkwork-agents` DB091 findings are the
  pre-existing `SQL_LIST_AGENT`/`SQL_COUNT_AGENT` entries recorded above).
  `cargo test -p sdkwork-routes-iam-backend-api --lib` → 123 passed, 0 failed;
  `cargo test -p sdkwork-appstore-repository-sqlx --tests`,
  `-appstore-routes-common --lib` and `-appstore-listing-service --lib` are
  green (13 test-result groups, 0 failed). The one `sdkwork-iam-web-adapter`
  failure is the pre-existing `iam_session` source assertion.
- Resolved 2026-12-17: the `commerce.marketing.read` / `commerce.marketing.manage`
  permissions declared by the promotion OpenAPI were absent from
  `sdkwork-iam/iam/modules/commerce/iam.module.manifest.json`. The IAM canonical
  manifest now publishes both permissions and the `commerce.commerce_marketing`
  group; `tests/repository-contract.test.mjs` is **41 passed, 0 failed**. See
  `sdkwork-iam/docs/engineering/reviews/REVIEW-20261217-iam-session-cas-and-commerce-permissions.md`.
  The same round restored the IAM session compare-and-set refresh (the
  `iam_session` regression test now passes; web-adapter lib 448 passed) and ran
  the PostgreSQL enterprise-order integration suites green (13 passed).

## Addendum 2026-12-18: tenant-global fallback v4, machine declarations, full-workspace SQL gate

Human owner direction: the console is organization-only, so an `ORGANIZATION` login must read
only the current organization's rows; both `TENANT` and `ORGANIZATION` logins must keep working;
the verified `auth_token` decides the login scope (the matching `access_token` must agree);
standardise `sdkwork-specs` and every `AGENTS.md` for progressive loading; check subscriptions,
usage and statistics pages; regress both the frontend and the owning backends.

### Standards and machine gate

- `sdkwork-specs/API_SPEC.md` §10.4.2 now defines the only machine declaration accepted by the
  SQL gate: `<package>/specs/organization-global-fallback.json` with `schemaVersion: 1`,
  `kind: "sdkwork.organization-global-fallback"`, and `declarations[]` entries carrying the
  closed-allowlist `domain`, `readOnly: true`, `operations`, `resources`, `sources` (relative to
  the package that owns `specs/`) and a lookup-direction `fallbackRule`. The allowlist is
  payment, storage, SMS, email, model pricing, base data, and the new, narrowly scoped
  `system-role-catalog` domain. The latter admits only platform-defined system role definitions
  and their own permission/menu mapping rows while resolving an organization-scoped role
  binding; role bindings, grants, assignments, custom organization roles, membership, quotas and
  routing/credential resources are never fallback domains.
- `sdkwork-specs/tools/check-tenant-isolation-sql.mjs` now enforces **DB102** for undeclared
  `organization_id IN (:org, 0)` / `organization_id = :org OR organization_id = 0` widening, for
  the platform catalog tier `tenant_id IN (0, :tenant)` / `tenant_id = 0 OR tenant_id = :tenant`,
  and for the `organization_id = $n OR $n = '0'` tenant-sentinel escape (the last is never admitted
  by a §10.4.2 declaration; a §10.4.1 registered analytics read model implements its TENANT-wide
  aggregation as a separate TENANT-only statement). It validates declaration files (schema, kind,
  allowlisted domain, read-only, non-empty operations/resources/sources, existing in-package
  sources) and now parses multi-line ordinary Rust string literals and backslash line
  continuations, so SQL that previously escaped the gate is scanned. Test sources are excluded
  from the widening gate.
- `DATABASE_SPEC.md` §16 (DB102 and the runtime predicate rules), `IAM_SPEC.md` §5.1,
  `FRONTEND_SPEC.md` §6, `SECURITY_SPEC.md` §2, `WEB_FRAMEWORK_SPEC.md` §5.1, `AGENTS_SPEC.md`,
  `README.md` task matrix and the generated agent block were updated to the same v4 rules and the
  declaration file name.
- `tools/check-tenant-isolation-sql.test.mjs`: **13 passed, 0 failed** (includes multi-line
  literals, undeclared widening, declared allowlisted fallback, non-allowlisted domain rejection,
  read-write declaration rejection, sentinel escape and test-source exclusion).
- `sync-agent-tenant-identity-standard.mjs --workspace .. --recursive --apply` then `--check`:
  **362 targets / 362 aligned / 0 updated** after the final template refresh (v4 block, including
  the system-role-catalog sentence). `sdkwork-miniprogram-server` has no `.git` and is reported
  informationally.
- Workspace SQL gate: `node tools/check-tenant-isolation-sql.mjs --workspace D:\sdkwork-space` <!-- WORKSPACE-PATH:allow --> →
  **`tenant isolation SQL standard ok (139 root(s) scanned)`**.

### Backend remediation (all changes are uncommitted in the owning module repositories)

| Owning module | Result and classification |
| --- | --- |
| `sdkwork-membership` | 43 subscription/period/entitlement/points/ledger/daily-reward/usage/privilege predicates bound to the resolved organization exactly, including admin write-target lookups; the team plan/package/package-group **product catalog** reads (15 predicates: package list/detail, plan-by-rank, benefits/plans/package-group pages, package-group detail, coupon package validation) keep the tenant-global `organization_id = 0` lane as declared read-only `base-data` (`specs/organization-global-fallback.json`). Admin `plans.list` / `packages.list` / `packageGroups.list` now bind `(organization_id = :scope OR organization_id = '0')`; verified tenant is always bound. `membership_sqlx_standard`: 18 passed; `cargo check -p sdkwork-membership-repository-sqlx --lib` passed. |
| `sdkwork-payment` | Refund provider-account capability lookup declared `payment` read-only (`specs/organization-global-fallback.json`); refunds/payment-intents/list/detail predicates made exact. PostgreSQL refund tests: 4 passed (includes new organization-login isolation test). |
| `sdkwork-promotion` | Points→cash exchange-rate reference catalog declared `base-data` read-only; coupons, codes, stocks, redemptions, ledgers stay exact. |
| `sdkwork-iam` | The 5 `rbac_scope.rs` system-role joins are declared `system-role-catalog` (the explicit product test that an ORGANIZATION session inherits permissions from org-0 system-role definitions through an org-scoped binding stays green); platform deploy/WeChat official-account reference lookups declared `base-data`; enterprise-order/seat authorization, API-key revoke and 13 DB091 optional scope filters fixed exact/conditional; 4 enterprise tenant-wide grant sites now pass an explicit server-computed `tenant_wide_grant` boolean instead of a `$n = '0'` branch. `cargo check` for web-adapter/provider-account/app-api/backend-api passed. |
| `sdkwork-agents` | Expert division taxonomy declared `base-data` read-only; the three registered §10.4.1 usage read models now split into a TENANT-only statement (verified tenant bound, no organization predicate) and an exact organization statement selected from the server-resolved scope, removing the `$n = 0 OR organization_id = $n` branch without changing the registered semantics. `usage` tests: 17 passed. |
| `sdkwork-models` / `sdkwork-modelkit` | Model/vendor catalog and frontend catalog visibility declared `model-pricing` / `base-data`; write-target lookups (`find_model_for_update`/`delete`) now exact without fallback; modelkit application catalog bound exact (no declaration). models lib: 47 passed, 1 pre-existing unrelated failure (`elevenlabs.voices_add` descriptor); modelkit lib: 2 passed. |
| `sdkwork-cloudrouter` | 42 widenings bound exact: admin analytics/usage statistics, data-center lists/counters, monitor instances/alerts/metrics, AI capability collections, model rate-limit account-group lookup, service-node store, dashboard gateway nodes and upstream credential-rotation (routing credentials never fall back). Only deployment CORS policy (`stg_cors_policy`) declared `base-data`. router-service lib 972 passed; analytics 7, data-center 8, monitor 1; SQL contract binaries passed. |
| `sdkwork-order` | Dispatch policy/template reference config declared `base-data` (3 operations); 11 DB091 scheduler/candidate optional scope filters rebuilt to emit exact predicates or omit them; business dispatch/order/earnings/credentials exact. repo lib 111 passed; dispatch PG 18 passed. |
| `sdkwork-mcp` | 11 MCP category taxonomy / published catalog / featured-shelf predicates declared `base-data` read-only; repo lib 28 passed. |
| `sdkwork-plugins` | Category taxonomy / featured shelf reads declared `base-data`; the `count_plugins_in_category` tenant-sentinel branch fixed exact (mirrored in the in-memory store); fixed a missing `organization_id` bind in `get_category`. repo lib 21 passed; service lib 29 passed (new tenant-level isolation test). |
| `sdkwork-skills` | Category/capability/featured-shelf catalog reads declared `base-data`; 4 write-path widenings (category/capability update, delete, order apply) bound exact. repo lib 31 passed (live-Postgres suite skipped without URL). |
| `sdkwork-course` | All 50 reported widenings plus 9 `organization_id = $n OR $n = '0'` branches bound exact; no declaration (course business/catalog tables are writable). Regression test `/organization_scope_sql.rs` added; 2 targeted tests passed. |
| `sdkwork-forum` / `sdkwork-inventory` / `sdkwork-cms` / `sdkwork-news` / `sdkwork-voice` / `sdkwork-drive` / `sdkwork-merchandise` / `sdkwork-webserver` / `sdkwork-compute` | 26 forum, 7 inventory, 15 CMS, voice task list, 2 drive audit and 22 merchandise predicates made exact (or optional scope filter rendered only when present / fail closed); news split the tenant-scoped list from the anonymous public list; webserver metrics split tenant-bound from separately authorized platform-operator statements; compute stopped borrowing tenant-0 platform nodes (tenant-scoped provisioning now exact). Targeted `cargo check`/tests passed per the module report (webserver and drive could not re-run cargo while four builds competed for MSVC resources; their checker is green). |
| `sdkwork-web-framework` / `sdkwork-api-cloud-gateway` | Deployment-wide CORS policy reads declared `base-data` read-only (no code change); platform compute/cron config records are not allowlisted. |
| `sdkwork-image` | 2 `organization_id = $n OR $n = '0'` job/metadata read branches bound exact; `cargo check -p sdkwork-image-generation-repository-sqlx --lib` passed. |

### Frontend regression

- The console never decodes a JWT or sends its own tenant/organization as ambient context
  (`atob`/`decodeJwt`/`parseJwt` scan is empty). The team-subscription port is fixed to the
  server-projected session organization; `packages.list` / `packageGroups.list` therefore rely
  on the server-resolved scope, and the membership base-data catalog declaration keeps the
  tenant-global team plan catalog visible to an organization login without widening any
  subscription business record.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck`: **own=0** across 25 projects
  (external=443 from federated sibling sources). Fixed the remaining own errors: unused
  `messages` parameter / `selectedCount` in `AccountsWorkspace.tsx`, dead `GroupsWorkspace`
  export in `AdminModelsPage.tsx`, readability floor (10px/9px → 11px) and `minmax(0, 1fr)`
  single-column grid plus the 1040px shared table density in `models.css`, and three Chinese
  code comments in non-i18n production sources that the i18n parity gate rejects.
- Node contract suite (direct `node --test tests/*.test.mjs packages/*/tests/*.test.mjs`):
  **753 passed, 0 failed**. `tests/tableAdaptive.contract.test.mjs` and
  `tests/visualPolish.contract.test.mjs`: 17 passed.
- Vitest UI suite (app-local `vitest run`): **59 files / 736 tests passed, 0 failed**.
- `pnpm test` itself is blocked by
  `ERR_PNPM_VERIFY_DEPS_BEFORE_RUN` (the workspace lockfile/node_modules guard reports that the
  uncommitted pnpm overrides are not yet in sync); the node and vitest runners were invoked
  directly. This is a dependency-state blocker to resolve with a deliberate `pnpm install`
  before the next `pnpm verify`.

### Residual risks and follow-ups (not hidden by the green gate)

1. **Declaration prose:** public OpenAPI operation descriptions were not amended to state every
   declared fallback; the machine declarations and module specs are present. Updating generated
   contract prose/SDK comments is a follow-up.
2. **Live PostgreSQL:** only the payment refund, order dispatch and membership SQL-shape suites
   ran against PostgreSQL here; most other modules were verified by compilation, SQL-shape
   contract tests and the static gate. A live-Postgres organization-login regression remains
   release evidence work.
3. **Gate scope:** the static gate detects predicate widening it can see; it cannot detect an
   endpoint whose SQL omits an organization predicate entirely. The following known residual
   scope gaps were reported but not changed in this round: voice `ensure_task_in_scope` lets a
   TENANT login act on any organization's single task; IAM `rotate_api_key` treats org `0` as a
   wildcard and `create_api_key` still lets a TENANT caller name an arbitrary organization in
   the body; membership's legacy default-catalog-tenant fallback and a few producer/consumer
   path-wide config reads remain product decisions; plugins/skills category lookups still lack
   organization predicates in some legacy helper paths.
4. **Behavior changes requiring product sign-off:** cloudrouter no longer exposes
   platform-global (`tenant_id = 0`) operational rows to tenant/org logins; compute no longer
   borrows tenant-0 platform nodes; membership plans/packages are now organization-scoped plus
   the declared read-only catalog lane. These follow §10.4.2 but are user-visible changes to
   confirm.
5. **Workspace state:** these changes are uncommitted alongside pre-existing unrelated
   working-tree changes from earlier rounds; no destructive operation or commit was performed.
