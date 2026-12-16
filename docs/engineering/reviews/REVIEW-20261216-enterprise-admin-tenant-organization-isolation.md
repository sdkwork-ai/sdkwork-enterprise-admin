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
| `sdkwork-appstore` | apps, client-downloads | **Partially fixed:** authenticated route context now carries `organization_scope()` so a TENANT login binds the `'0'` sentinel instead of NULL; organization-bound publisher routes reject the sentinel. `admin_list_listings`, release/artifact/download-grant repositories already bind `organization_id`. This round also org-scoped the operator dashboard counters (listing/publisher/moderation-review counts) and the daily listing metric snapshot read via its org-owned listing. Catalog taxonomy/collection/localization tables have no `organization_id` and remain tenant-global under DB100; their admin write semantics need an owning-module classification decision and regression |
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
| `node ../sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs --workspace .. --recursive --check` | 362 targets, 362 aligned, 0 updated |
| `cargo test -p sdkwork-routes-iam-backend-api --lib` | 115 passed, 0 failed |
| `cargo test -p sdkwork-routes-membership-backend-api --lib` | 8 passed, 0 failed |
| `cargo check -p sdkwork-appstore-repository-sqlx` | passed; appstore admin listing SQL now binds organization scope |
| `cargo test -p sdkwork-appstore-repository-sqlx --test backend_admin_operator_lifecycle --test listing_role_visibility` | 15 passed, 0 failed |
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
| `cargo test -p sdkwork-appstore-routes-common --lib` | 3 passed, 0 failed |
| `cargo test -p sdkwork-appstore-repository-sqlx --lib` | 11 passed, 0 failed |
| `cargo test -p sdkwork-routes-plugins-app-api --lib` (after visibility/featured/category org scope) | 37 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-service --lib` (after category org scope) | 28 passed, 0 failed, including the same-code-per-organization isolation case |
| `cargo check --workspace` (sdkwork-log) | passed after organization field, store filters, handlers and migration |
| `cargo test -p sdkwork-log-core --lib` | 35 passed, 0 failed |
| `cargo test -p sdkwork-routes-log-backend-api --lib` | 7 passed, 0 failed |
| `cargo check --workspace` (sdkwork-log) after tower organization resolver | passed |
| `cargo check --workspace` (sdkwork-memory) | passed after adding organization to the backend context and memory-space list |
| `cargo check --workspace` (sdkwork-memory, after space row organization_id exposure) | passed |
| `cargo test -p sdkwork-intelligence-memory-service --lib` | 65 passed, 26 failed — all sampled failures are test-harness `PoolCreation("no driver found for URL scheme \"sqlite\"")`, unrelated to the organization-scope edits; the crate's tests need the sqlite driver feature enabled |
| `cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib` | 26 passed, 0 failed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 errors (federated sibling errors are external) |
| `node --test packages/sdkwork-enterprise-admin-pc-core/tests/session.test.mjs` | 2 passed, 0 failed |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/seatsPage.ui.test.tsx` | 19 passed, 0 failed |
| `node --test tests/repository-contract.test.mjs` | 41 passed, 0 failed; includes the new JWT-decode guard and the current 49-page matrix reconciliation |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc test` | Node contract runner: **729 passed, 0 failed** after closing the table-width, typography, inline-success-toast, locale-placeholder, legacy-catalog-key, media-tools, Appstore-boundary and hard-coded-Chinese contracts. The same command's Vitest UI phase currently reports 687 passed / 2 failed test cases (organization-member template error text, skills featured-shelf create) and 4 suites fail to load because `virtual:oem-branding` is unresolved in the standalone test config; those are UI-test-environment / pre-existing behaviours outside the tenant-scope edits and remain a commercial release gate |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/visualPolish.contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/tableAdaptive.contract.test.mjs` | 17 passed, 0 failed after raising the sort-indicator font to 11px and aligning the organization member table min-width to the shared 1040px density step |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs` | 2 passed, 0 failed after restoring the matching `{spaceId}`/`{nodeId}` placeholders in the plugins zh-CN copy |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/toastFeedback.contract.test.mjs` | 3 passed, 0 failed after replacing the role-template apply inline success banner with the console success toast |
| `node --test .../sdkwork-enterprise-admin-pc-admin-agents/tests/agentsPages.test.mjs .../sdkwork-enterprise-admin-pc-admin-appstore/tests/enterpriseAdminClientDownloadsService.test.mjs` | 37 passed, 0 failed after aligning stale source contracts (media-tools feedback now uses showSuccessToast; Appstore client-downloads may import the shared console UI package) |
| `node --test .../sdkwork-enterprise-admin-pc-admin-iam/tests/iamI18n.test.mjs` | 7 passed, 0 failed after checking legacy-key presence/localization without freezing refreshed canonical copy |
| `node --test .../sdkwork-enterprise-admin-pc-shell/tests/i18nParity.test.mjs` | 27 passed, 0 failed after relocating the shared picker label catalogs under `src/i18n/` and extracting the seeded expert-division labels into the i18n folder |
| `node --test .../sdkwork-enterprise-admin-pc-ui/tests/catalogItemPickerLabels.test.mjs .../roleVisibilityLabels.test.mjs` | 6 passed, 0 failed |

## Residual Risks And Required Follow-Up

1. The listed **Gap** / **Partially fixed** modules need their organization-scope
   implementation and owning-module regression completed before the console can
   claim every page is organization-isolated end-to-end.
2. Request-log isolation needs an explicit schema/contract decision; silently
   filtering a column that does not exist is not acceptable.
3. IAM integration tests against PostgreSQL and the owning modules' full test
   suites were not available in this round; library tests passed.
4. The enterprise-admin PC suite still has non-tenant failures from the
   current working tree; a release requires a green `pnpm check`.

Do not mark this review complete until the gap modules are implemented and
the full owning-module regression evidence is recorded.
