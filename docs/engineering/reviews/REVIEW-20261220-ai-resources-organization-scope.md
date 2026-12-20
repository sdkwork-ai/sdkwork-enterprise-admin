# AI resources: organization-scoped administration (in progress)

Status: implementation and verification in progress. This is an evidence log, not a release approval.

## Authority and ownership

Read the repository routing rules, `../sdkwork-specs/SOUL.md`, API_SPEC §10.4–10.6
(including its two explicit read registries), IAM_SPEC §5.1, PERMISSION_STANDARD_SPEC
actor/scope separation, EXPERTS_CATALOG_SPEC and the enterprise console's page → module
matrix. The local management console is frontend-only. Backend changes belong in the
source-checked-out modules under `../sdkwork-*`; specs belong in `../sdkwork-specs`.

| Surface | Owning module | SDK consumed here | Known boundary |
| --- | --- | --- | --- |
| 专家、分类、专家团、人设、精选专家 | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | experts are managed agents; team RPCs use `expertTeams` and `expertTeamRoles` |
| 技能、分类、制品、精选与角色策略 | `sdkwork-skills`, with Drive for uploads | `@sdkwork/skills-backend-sdk` | marketplace and admin are distinct; installations and grants have their own ownership rules |
| 连接器/MCP、服务端工具与精选 | `sdkwork-mcp` | `@sdkwork/mcp-backend-sdk` | seeded catalog and credential-bearing connectors are distinct isolation classes |
| 插件、插件分类、制品、精选与策略 | `sdkwork-plugins` | `@sdkwork/plugins-backend-sdk` | list/detail/summary/featured/category writes must use a common authorization scope |
| 应用管理、商店目录、发布制品 | `sdkwork-appstore` | `@sdkwork/appstore-backend-sdk` | listing ownership is separate from buyer library, publisher work and global storefront |
| 知识库、文档、来源、索引与空间 | `sdkwork-knowledgebase`, with Drive for attachments | `@sdkwork/knowledgebase-backend-sdk` | a selected publishing tier is not permission to include every tier; runtime/default org cannot stand in for the verified login scope |

Work already present in the shared working trees (styles/i18n in the console, for example)
is preserved. Do not claim unrelated module changes as this task's work. Pre-existing package
management changes in the source modules are likewise not ours.

## Scope protocol

- `ORGANIZATION` reads only the positive verified organization within the verified tenant.
- `TENANT` binds sentinel `0` within that tenant. It is neither an all-organization token nor
  a prohibition on a valid tenant-level catalog read.
- Platform staff are granted explicitly by server-verified IAM state and a declared capability.
  A role name alone, an application route, a request-selected scope, or a wildcard permission
  in an unauthenticated client does not establish that state. Cross-tenant inventory is a
  separate read contract and cannot be inherited by writes, actor ownership or secrets.
- List rows, aggregate/totals, detail lookups, exports, dependency existence/validation,
  mutation target lookups, idempotency keys, and caches must agree. Shared catalogs are
  explicit reads; they cannot be silently merged into a business-resource list.
- Missing/forged, revoked, or mismatched scope/identity rejects; do not catch it and display an
  empty list. On switching context invalidate prior state and use the new pair of tokens.

## Baseline diagnostics (before this review's fixes)

Read-only `check-tenant-isolation-sql.mjs --root <module>` passed for the six owning modules at
the baseline. Passing SQL lint is not proof of operation-level security; table columns, joins,
route context, totals and write existence checks require behavioral tests too. The
`EXPERTS_CATALOG_SPEC` §3/§4 and Agents list defaults previously described tenant-wide visibility;
those statements conflict with API_SPEC §10.4 when implemented as a `0 OR organization_id`
union. The resolution must distinguish data ownership from explicit read-model grants.

### sdkwork-agents
- `expert_catalog.rs` had an organization-0 fallback on every expert, persona, team and shelf
  read (plus an SQL union for taxonomy). The fallback was not restricted to allowlisted
  reference data; the declaration also named team writes, although the fallback was described
  as read-only.
- The `ai_agent` table uses its id `(tenant_id, agent_id)`, not `(tenant_id, organization_id, agent_id)`.
  Changing SQL filters alone does not fix creation/status/delete by id across organization lanes.
- Existing tests for admin reads deliberately accept private records created by other users
  in the tenant; those tests are not interchangeable with organization or platform-scope tests.
- Admin categories were already bound to a lane, but client category/reorder actions need to
  avoid treating catalog seed rows as owned mutable rows.

### sdkwork-skills
- Package and category admin RPCs pass tenant/org through common handlers; repository paths
  contain both shared and private data. The default list queries were checked before changing
  any sharing semantics. A catalog shelf and a package are different resources.
- The existing endpoint map and generated SDK have separate names for package CRUD, category
  CRUD, artifacts, capabilities, featured shelves and visibility policy.

### sdkwork-mcp
- `McpBackendRequestContext` projects a tenant and organization; direct Web Framework mapping
  also exists. Admin server/category reads include default-to-0 and shared-taxonomy query
  paths. The tool/resource/prompt list/get/upsert/delete implementations initially operate by
  tenant and numeric server id, while server existence is separately checked. Guarding only the
  server header is insufficient if a numeric id exists in another organization or tenant.
- Connector reads and deletes must prove the connector belongs to the authorized server as
  well as the resolved lane.

### sdkwork-plugins
- The backend has tenant/org request projections and full category/shelf APIs. Shared seed
  rows appear in lists and in some featured/category predicates. Server-trust evidence must
  distinguish admin wildcard grants from ordinary org admin grants, rather than renaming
  every `organization_id` filter to a global read.

### sdkwork-appstore
- Listing rows persist `tenant_id` and `organization_id`, and most repository filters use the
  projected organization. The common context holds verified principal data plus scopes;
  operator reads have to be separated from publishing and per-user app-library access.
  A published storefront is not an authorization scan.

### sdkwork-knowledgebase
- `PostgresKnowledgeSpaceStore::effective_organization_id(None)` substitutes the store's
  deployment organization. `TENANT` must use `0`, not this fallback. Explicitly scoped read
  and write functions exist, but every call path and nested document/source/index/audit path
  must use the one projected scope. The app-api gateway has separate runtime routing and
  hosted adapters; fixing only the admin port leaves the member surface inconsistent.

## Verification procedure

1. Test the owning service/route with verified two-token context or a resolver double that
   supplies verified principal projections, never a client-chosen scope header.
2. Create same tenant / different organization and different-tenant records; exercise read,
   count/summary, detail, related child lookup, update, state transition, delete and replay.
3. Compare tenant 0 and platform staff results, including explicit platform grants and
   absence of a grant. Check raw denied operations and scope changes.
4. Use an isolated disposable PostgreSQL database for live SQL tests. Do not probe production,
   reset user databases, or claim a live test from a unit-only run.
5. Regenerate the owning generated SDK with the canonical generator; integrate only the
   generated client through feature-service ports. Re-run service and page tests covering
   loading, empty, typed error/retry and validation. Keep localStorage/sessionStorage free of
   business data.

## Completion evidence

### 2026-12-20: standards and Agent catalog change (not yet acceptance)

**Delivery status: incomplete; do not deploy as a completed organization-isolation fix.**
The standards clarification is in working trees (not committed/published). This review
preserves the pre-existing linked-worktree edits and records only the changes made during
this investigation. Remaining backend/API work requires verification in each owner module.

- `../sdkwork-specs/API_SPEC.md` §10.4.1.1 distinguishes ordinary resource scope, explicitly
  read shared shelves, and server-authenticated platform inventory. The §10.4.2 fallback
  allowlist was not expanded. `EXPERTS_CATALOG_SPEC.md` §4 no longer says an organization
  inherits the `0` seeded catalog. These are forward clarifications of existing §10.4 and
  actor-scope separation, not a new bypass or super-admin wildcard policy.
- `node --test ../sdkwork-specs/tools/check-tenant-isolation-sql.test.mjs`: 14 passed,
  0 failed. Read-only SQL lint passed for all six module roots before edits; it is static
  lint, not a proof that routes/operations honor the scope.
- The shared `sdkwork-agents` Postgres expert/persona/team/shelf and taxonomy reads now bind
  exact tenant and organization. Removed union/merge and shared snapshot fallback for
  ordinary reads. A snapshot is reusable only when it covers the exact
  `(tenant, organization)` pair; an organization snapshot cannot answer tenant `0`.
  The local in-memory store remains a unit-test double with no tenant partitioning; do
  not treat those unit tests as isolation tests.
- The platform wildcard projection attempted earlier was **removed**: its permission name
  was not declared by any owning contract or IAM manifest, and role-code matching alone
  cannot establish a verified platform staff grant. The platform all-organizations
  inventory for these AI resource domains is therefore **not implemented**; ordinary
  reads retain one resolved lane. Do not infer platform authority from an admin role or
  from `organization_id = 0`.
- Appstore's experimental catalog guards were also removed after review: denying every
  positive organization access to tenant-curated storefronts would change product behavior
  without an owning OpenAPI opt-in or regression tests. API_SPEC §10.4.1.2 states the
  standard for the required explicit curated-read contract; the Appstore implementation
  and generated SDK still need that change.
- Existing organizations on the route are normalized and target ids are checked against
  the read contract. The old allowlisted, manually named fallback helpers no longer drive
  list/detail scoping; `organization-global-fallback.json` and lint declarations for those
  operations still need removal/replacement before release.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-<capability> test` ran for experts,
  skills, connectors, plugins, appstore and knowledge: 54, 38, 37, 15, 39 and 7 passed;
  none failed. These are **baseline console tests**, not new three-scope regressions.
  The console's experts package type-check reported an existing unused
  `ExpertShelfMemberFormValue`; the backend tests are still being compiled and are not
  green yet. No regeneration/digest claim is made.
- Current implementation is **not delivered**. Remaining items include actual
  ORGANIZATION/TENANT/platform route regressions, re-querying every mutation and child
  path, live disposable PostgreSQL verification, SDK regeneration, and integration across
  the other five modules. Existing Skills/MCP/Plugins catalog fallback and global curated
  shelf declarations require operation-by-operation review; they cannot be reused as an
  authority for org business records.
- Concrete unclosed defects found while tracing the requested scope:
  - Agents' generic `ai_agent` POST/PATCH/status/delete are still keyed by the former
    tenant-wide identity. A GET scope filter alone does not stop SQL updates on a shared id.
    Dependency provider-binding/version/audit and managed task/session paths must use a
    scoped lookup too.
  - MCP's admin category and catalog-entry lookups use shared/global rows alongside the
    caller's lane; server/connector reads and writes also need a scope check in every SQL
    query, not only the HTTP pre-check.
  - Skills and Plugins deliberately declare read-only catalog/taxonomy sharing. Keep an
    explicit shelf read visibly separate from an org's own packages/plugins; do not grant
    ownership or let a generic list default merge tiers. Owned mutation paths still need
    end-to-end role and scope evidence.
  - Knowledgebase's `PostgresKnowledgeSpaceStore::effective_organization_id(None)` uses its
    deployment organization when the verified login is TENANT (`0`). This substitutes an
    organization without authorization. Its admin adapters and app/group routes also need
    one consistent server-resolved scope.
  - Appstore's owner/publisher/library contexts have different rights from its admin
    storefront listing projection; repository admin list/summary filters bind the
    principal organization. Storefront discovery is not permission to list draft or
    unpublished records. Cross-organization listing inventory still needs an explicitly
    authorized `platform super admin` contract and tests, and the catalog/moderation/
    publisher/library paths need the same scope checks.
- After removing the undeclared platform projection and repairing the tenant-team creation
  path, the complete default-feature library check passed in the Linux toolchain:
  `cargo check -p sdkwork-intelligence-agents-service --lib --offline --target-dir /tmp/sdkwork-agents-scope-final`
  finished successfully (`Finished dev profile`, exit 0, cold compile 11m18s). This was
  compilation verification before the final ordering/test-only edits.
- Targeted tests then built and ran with all default features, `--lib --offline`, private
  Cargo home `/tmp/agents-cargo-home`, and `SDKWORK_AGENTS_POSTGRES_URL` pointing to a new
  PostgreSQL 16.4 cluster initialized under `.tmp/expert-scope-verify/pg-scope-data` on
  `127.0.0.1:55439`. Final result: **36 passed, 0 failed**, including
  `expert_catalog::tests::live_expert_catalog_statements_page_fill_and_detail` and the new
  `an_organization_snapshot_never_answers_the_tenant_global_lane`. The live test applied
  the real Agents baseline and `0019_expert_catalog_read_model` migration into unique
  schemas, seeded tenant `100001` organization `0` experts and one organization `200001`
  expert, and asserted page, exact summary, detail, role-filter, pagination and fill reads
  plus cross-tenant exclusion. The cluster was stopped after the run. This is not HTTP
  token/resolver end-to-end coverage or production data verification.
- The first live run exposed two pre-existing test/query defects: a broad
  `contains("IN (")` assertion matched `JOIN (` syntax, and the outer page query did not
  restate its order after translation/profile joins. The assertion now checks the exact
  organization predicate; the outer query explicitly repeats `created_at DESC, id DESC`
  and the fixture timestamps are deterministic (the first run's timestamp assumption made
  all rows appear in the same ordering instant). These fixes preserve pagination order and
  are exercised by the passing live test.
- The test-only `GenerateSoundEffectInput` initializer in `generations_tool_port.rs` also
  needed two optional current sibling fields (`None`). The sibling Generations repository
  was concurrently modified during this run; this compile-only test adjustment does not
  change runtime behavior or claim ownership of that module.
- **Open cleanup:** `sdkwork-agents/specs/organization-global-fallback.json` is now stale:
  it still declares division reads and the write operations `agents.expertTeams.create` and
  `agents.expertTeams.update` in a `readOnly` base-data declaration, while the Postgres
  statements no longer use fallback. Clearing the array fails DB102 (the validator requires
  a non-empty array); deleting the tracked declaration file needs explicit human review
  under the destructive-operation rule. The file was restored unchanged rather than leaving
  a failing declaration or claiming it was removed. Its presence does not make the removed
  SQL fallback come back, but it must be deleted or narrowed in a reviewed change before
  release. Agent SQL lint passes with the historical declaration still present, so that
  pass is not evidence that the declaration is accurate.
- Full HTTP/CRUD tests, platform all-organization inventory, other five module
  implementations, generated SDKs, and console UI changes are not delivered in this pass.
  Existing console tests remain baseline coverage only. The managed-agent service CRUD
  path was added in the continuation below.

### Continuation: scoped managed-agent read/update/status/delete/restore

- Added `AgentsService::{get_agent_in_organization, update_agent_as_in_organization,
  change_status_in_organization, delete_agent_as_in_organization,
  restore_agent_in_organization}`. Existing internal/unqualified service entry points stay
  compatible; resource-facing HTTP handlers now call the scoped variants.
- Added `AgentRepository::get_in_organization` and the SQL adapter's
  `get_row_in_organization`. PostgreSQL executes
  `SQL_SELECT_AGENT_BY_TENANT_ORGANIZATION_AND_AGENT_ID` with
  `tenant_id = $1 AND organization_id = $2 AND agent_id = $3`; it no longer loads a
  tenant-wide row and filters in memory. The default in-memory repository keeps the same
  logical scope check.
- Backend admin GET, management-profile pre-read, update, status change, bulk status
  lookup/mutation, DELETE and restore now use the verified request scope. App/public GET
  retains its existing visibility matrix (including tenant/public discovery) rather than
  silently treating shared discovery as organization-owned data.
- Evidence in this continuation:
  - `cargo check -p sdkwork-intelligence-agents-service --lib --offline` passed with full
    default features (exit 0).
  - New service regression `application::agent_ownership_tests::scoped_agent_operations_never_cross_the_organization_lane`
    passed: scoped get/update/change-status/delete/restore against the wrong positive
    organization cannot read or mutate the tenant-global agent; the original record and
    version remain unchanged and the owning lane still works.
  - Live PostgreSQL test `expert_catalog::tests::live_expert_catalog_statements_page_fill_and_detail`
    passed with additional direct scoped-agent SQL assertions: the same tenant's `0`
    lane is readable, organization `200001` reads its own row, cannot read organization
    `0`'s row, and another tenant cannot read `200001`'s row.
  - `check-tenant-isolation-sql.mjs --root ../sdkwork-agents` passes. It is static
    evidence alongside the live query assertions, not a substitute for HTTP auth tests.
- Still open in Agents: other nested resources (sessions/tasks/versions/provider bindings/
  audit/calls/toolkits and every remaining CRUD/action route) have not been exhaustively
  audited or converted; bulk operations other than status; real dual-token HTTP resolver
  tests for cross-organization admin requests; platform read-only all-organization
  inventory; regenerated SDK and console behavior. Do not describe the module as fully
  isolated yet.

### Continuation: knowledgebase app/backend request organization scope

- Removed the deployment-organization substitution at the trusted request helpers in
  `sdkwork-routes-knowledgebase-app-api/src/hosted_access.rs`: the organization used for
  app space read/list/create/update/delete and membership operations is now the verified
  request organization, with absent/`0` mapped to TENANT sentinel `0`.
- Removed the same fallback in `hosted_backend.rs`: admin space reads, member listing, and
  provider execution context now use `context.organization_id.unwrap_or(0)` after the
  existing runtime-tenant match check. Tenant `0` is no longer converted to a positive
  deployment organization at these request boundaries.
- Verification:
  - Full default-feature `cargo check -p sdkwork-routes-knowledgebase-app-api --lib --offline`
    passed (exit 0).
  - `hosted_access::tests::request_organization_lane_keeps_tenant_zero_and_positive_scope`
    passed.
  - `hosted_backend::organization_scope_tests::tenant_level_request_uses_zero_not_a_deployment_organization`
    passed.
- Still open in knowledgebase: this pass changes the request scope helpers, not the
  repository's internal `effective_organization_id(None)` default for deployment-bound
  jobs/service calls, nested document/source/index/retrieval/provider/queue/audit stores,
  group-space adapters and other app/open/MCP/group-launch paths. Those need explicit
  scope arguments and tests before the repository default can be changed without breaking
  legitimate internal runtime-bound work. No live HTTP resolver, database integration,
  generated SDK or frontend artifact was regenerated or verified for knowledgebase in this
  pass. The module is not fully isolated.

#### Follow-up: agent-chat retrieval adapter

- Found a remaining request path in
  `sdkwork-routes-knowledgebase-app-api/src/agent_chat_runtime.rs`:
  `RuntimeKnowledgebaseRetrievalClient::retrieve` constructed `KnowledgeAppRequestContext`
  with `organization_id: None`, which made `effective_organization_id` fall back to the
  deployment organization. The per-turn client already holds a verified
  `KnowledgeEngineExecutionContext` with numeric `organization_id`.
- Changed the adapter to pass
  `organization_id: Some(self.execution_context.organization_id)`. Thus tenant login passes
  `Some(0)` and organization login passes `Some(positive org)` into hosted retrieval
  instead of triggering the deployment default. No contract or generated SDK shape changed.
- `cargo check -p sdkwork-routes-knowledgebase-app-api --lib --offline` passed in 1m09s.
  The existing pure hosted-access scope test covers `None→0` and positive passthrough, but
  no dedicated agent-chat retrieval test was added for this adapter propagation. Other
  runtime/service `None` call sites and nested retrieval/provider/index stores remain open.
- Follow-up repo-wide request-context audit: production `KnowledgeAppRequestContext`
  constructors now propagate scope (`hosted_open` forwards `context.organization_id`,
  app web bootstrap uses verified principal projection, hosted access/backend helpers use
  the fixed request lane, and the agent retrieval adapter is fixed above). Remaining
  `organization_id: None` hits in this search are test fixtures under backend-api
  permission/handler tests and dev-auth/default test setup, not a protected production
  constructor. `KnowledgeAppRequestContext.organization_id` remains `Option<u64>` for
  internal compatibility; passing explicit `Some(0)`/`Some(org)` is the verified request
  contract. No additional production-code change was required by this follow-up.
- Extracted the adapter's context construction into `retrieval_app_context` and added
  `agent_chat_runtime::retrieval_scope_tests::retrieval_context_preserves_tenant_zero_and_positive_organization`:
  `retrieval_app_context(tenant=100001, actor=7, org=0)` yields `Some(0)`;
  org `42` yields `Some(42)`. Test command
  `cargo test -p sdkwork-routes-knowledgebase-app-api --lib --offline --target-dir /tmp/sdkwork-kb-scope-final retrieval_context_preserves_tenant_zero_and_positive_organization -- --nocapture`
  compiled in 2m02s; **1 passed, 0 failed**. This locks the projection, not the complete
  chat turn with a live provider or database.

#### Cross-module static gate rerun

- Ran `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-<module>`
  for agents, skills, mcp, plugins, appstore, knowledgebase: all six exited 0 with
  `tenant isolation SQL standard ok (1 root(s) scanned)`.
- Ran `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .`: exit 0,
  `api operation patterns check passed`.
- These gates confirm static contract/predicate shape only. They do not close the documented
  uncovered endpoints, runtime database behavior, generated SDK regeneration or console
  acceptance gaps, and the Agents declaration file issue remains a release blocker as
  recorded above.

#### Delivery hygiene

- Ran enumerated-path `git diff --check` on the modified isolation files in all six owning
  repositories (Agents catalog/CRUD, Skills handlers, MCP routes/shared/SQL repo, Plugins
  routes, Appstore listing/catalog/publisher repo + listing service/tests, Knowledgebase
  app hosted/access/backend/agent-chat). All six commands exited 0; only expected
  LF-to-CRLF working-copy notices were emitted, no whitespace errors. This does not stage,
  commit or claim completion of the remaining open items.

### Continuation: MCP verified-principal precedence

- `sdkwork-routes-mcp-backend-api/src/lib.rs` request resolvers now take tenant and
  organization from the server-authenticated `WebRequestContext.principal` first. An
  injected `McpBackendRequestContext` is consulted only when no principal exists
  (internal/test callers); it can no longer override a verified principal with stale or
  contradictory scope. Resolution maps a missing/unparseable principal organization to
  the `0` sentinel and never falls back to a deployment organization. The bootstrap
  projection in `web_bootstrap.rs` already projected the verified principal; no change
  there was needed.
- `cargo check -p sdkwork-routes-mcp-backend-api --lib --offline` (default features)
  passed. No new route-level test was run in this sub-step; broader MCP repository
  predicates (servers/connectors/tools/catalog/admin categories/featured shelves) and
  generated SDK/client integration remain open. This is request-context hardening, not
  full MCP organization isolation sign-off.
- Added and ran
  `tests::verified_principal_scope_wins_over_an_injected_backend_context`:
  `cargo test -p sdkwork-routes-mcp-backend-api --lib --target-dir /tmp/sdkwork-mcp-scope-final verified_principal_scope_wins_over_an_injected_backend_context -- --nocapture`
  passed (1 passed, 0 failed). It proves a stale tenant/organization extension cannot
  override an authenticated principal, principal-less internal contexts retain their
  supplied scope, and no context yields organization `0`. This is resolver coverage only,
  not repository or route authorization coverage.

### Continuation: MCP repository lane audit

- Inspected `sdkwork-intelligence-mcp-repository-sqlx/src/postgres.rs`:
  `SERVER_PAGE_SQL` and `SERVER_SUMMARY_SQL` bind `tenant_id = $1` and
  `organization_id = $8/$6`; `SERVER_SET_STATUS_SQL` binds both; `get_server_by_id`
  binds `tenant_id + organization_id + id`; category status writes bind tenant and org.
  The `IN (0, ...)` category/catalog/featured reads are explicitly declared read-only
  base-data fallback in `sdkwork-mcp/specs/organization-global-fallback.json`.
- This confirms the audited admin server paths, but is not exhaustive MCP repository
  coverage: connectors/tools/resources/prompts/invocation/admin categories/featured
  writes, all HTTP routes, generated SDKs and console UI still need per-operation
  inspection and tests. No code changed in this audit sub-step.

### Continuation: MCP connector parent-scope audit and SQL gates

- `list_connectors`, `list_connectors_page`, `get_connector` query children by
  `tenant_id + server_id` only because the repository API has no caller organization
  parameter. The backend handlers first call `ensure_server_in_organization` with the
  verified request organization before reaching these child queries (and upsert/delete),
  so the parent ownership check is the boundary rather than a direct SQL organization
  predicate. This is secure only while every caller preserves that precondition; direct
  service/repository reuse without the parent check remains a risk and is recorded as
  open work. No signature change was attempted in this audit.
- Ran `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-mcp`
  and the same checker against `../sdkwork-appstore`: both exited 0 with
  `tenant isolation SQL standard ok (1 root(s) scanned)`. These are static predicate gates,
  not proof of authorization correctness or module completion.
- Follow-up fix for the direct-reuse risk: `upsert_connector`'s conflict target remains
  the schema's `(tenant_id, server_id, connector_key)`, but its `DO UPDATE` now has
  `WHERE ai_mcp_connector.organization_id = EXCLUDED.organization_id`. The statement uses
  `fetch_optional` and an empty result returns `McpServiceError::NotFound(connector_key)`
  instead of updating a foreign-organization row or surfacing a raw row-not-found error.
  `cargo check -p sdkwork-intelligence-mcp-repository-sqlx --lib --offline` passed in
  30.05s. A direct PostgreSQL/SQLite cross-organization connector-upsert regression and
  connector child read/write paths remain to be tested.
- Continued to the sibling MCP child upserts. `upsert_tool`, `upsert_resource`, and
  `upsert_prompt` had the same schema conflict keys `(tenant_id, server_id, <key>)` and
  no organization predicate on `DO UPDATE`; all three now require the existing row's
  `organization_id = EXCLUDED.organization_id`. Their statements now use
  `fetch_optional` and return `NotFound` using the attempted tool/resource/prompt key when
  no row is updated/returned. `cargo check -p sdkwork-intelligence-mcp-repository-sqlx --lib
  --offline` passed in 9.86s. Direct cross-organization write regressions for these three
  tables, and delete/read child paths, are still open.
- MCP delete-path follow-up: `delete_tool`, `delete_resource`, `delete_prompt` remain
  low-level signature `(tenant_id, server_id, key)` and are called from the service and
  shared route ops. They rely on the preceding `ensure_server_in_organization`. Moving the
  organization parameter across repository trait, in-memory impl, SQL impl, service and
  route ops was assessed as a cross-layer change and not attempted; this remains an
  explicit open direct-reuse risk.
- Follow-up: the HTTP backend delete entries now pass the verified `organization_id` to
  shared `delete_tool/delete_resource/delete_prompt`. Shared ops first read the existing
  record and return `NotFound` when its `organization_id` does not match, then call the
  low-level delete. This adds an explicit organization check at the reachable backend
  operation without changing repository trait signatures. The low-level service/repository
  delete methods still accept no org and remain an open direct-reuse risk for callers that
  bypass shared ops. `cargo check -p sdkwork-routes-mcp-shared -p
  sdkwork-routes-mcp-backend-api --lib --offline` passed in 18.44s. No route-level
  cross-organization delete regression was added.
- Test-fixture audit for the preceding delete fix: `InMemoryMcpRepository` implements
  only featured curation and admin server paging; tool/resource/prompt methods call
  `unsupported(...)` and there is no seed API for those records. Therefore a route-level
  handler regression cannot be written against this fixture without adding a dedicated
  fake repository or new in-memory capabilities. No fake/test was fabricated in this
  round; the compiled scoped-delete change still needs either a focused fake-repository
  test or a PostgreSQL live regression. Remaining missing test coverage is explicit.
- Extracted the three delete ops' organization comparison into
  `ensure_child_organization(record_org, request_org, key)` and added
  `service_ops::child_organization_tests::a_child_is_visible_only_in_its_exact_organization_lane`.
  It asserts exact `42==42` passes and `42 vs 0`, `0 vs 42`, `42 vs 43` return
  `McpServiceError::NotFound(key)`. Command ran the MCP shared crate lib tests with the
  named filter; compiled in 33.05s, **1 passed, 0 failed** (28 filtered). This locks the
  comparison helper, not the full handler/read-then-delete sequence; the dedicated fake
  repository or PostgreSQL live route regression remains open.
- Hardened the private `replace_visibility_grants` used by `upsert_server`: it now takes
  the record organization. Grant DELETE/INSERT include an `EXISTS` check that the target
  server row matches tenant + organization + server id; the `role_restricted` UPDATE binds
  tenant + organization + id. This is defense-in-depth inside the upsert transaction even
  if a future caller passes a foreign server id. `cargo check -p
  sdkwork-intelligence-mcp-repository-sqlx --lib --offline` passed (13.59s). Direct DB
  transaction regression for cross-organization grant replacement was not added; delete
  child paths remain open as above.
- Platform inventory gap rechecked against `API_SPEC.md` §10.4.1.1 and current Agents/MCP
  `specs`: no owning operation-specific platform read permission or verified platform staff
  credential projection was found in these manifests. A role code such as
  `platform_super_admin` alone is insufficient and no `platform` query selector exists.
  Therefore no speculative platform-wide branch was added to the ordinary expert/server
  handlers. This remains a deliberate fail-closed gap: platform read-only all-organization
  inventory requires an explicit owning-contract operation, staff grant evidence and tests
  in IAM/backend/console. Tenant/organization login behavior is not affected.
- Skills visibility-policy audit: unlike Appstore's tenant-only switch, the skills
  policy table and SQL include `organization_id`. `get_visibility_policy`,
  `update_visibility_policy`, and `get_visibility_policy_in_tx` read
  `WHERE tenant_id = $1 AND organization_id = $2`, so a positive organization operates on
  its own policy row and needs no tenant-only restriction. Ran `node
  ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-skills`: exit 0,
  `tenant isolation SQL standard ok`. This is an audit/static gate; skills route/UI/SDK
  acceptance remains open.
- Knowledgebase static gate: ran
  `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-knowledgebase`;
  exit 0, `tenant isolation SQL standard ok`. Rechecked the repository helper:
  `PostgresKnowledgeSpaceStore::effective_organization_id(Option<u64>)` still maps `None`
  to its deployment-bound store organization for internal/job callers; the verified
  request helpers fixed earlier supply `Some(0)` or `Some(positive)` and therefore no
  longer hit that default. This static gate does not replace the still-open audit of every
  internal `None` call and nested app/open/MCP/queue/audit store path.
- Publisher repository further audit/fix: `find_publisher_by_id` and
  `find_publisher_by_owner` now bind request organization in addition to id/owner and
  tenant. `find_publisher_by_organization` requires both its target organization argument
  and the verified request organization, so passing another organization's target cannot
  resolve it. Extended the SQLite publisher regression: owning organization `0` resolves
  by id, owner and organization; request organization `other-org` with the same id/owner/
  target returns `None` for all three. Rebuilt and ran in 16.55s: **1 passed, 0 failed**.
- Remaining publisher repository queries tightened: `list_publishers` non-cursor and
  cursor branches now bind `organization_id`; both cursor subqueries that load the cursor
  row also require its organization. `find_verification` now requires request organization;
  `update_verification` binds id + tenant + organization. Extended the SQLite regression
  so owning organization lists one publisher and `other-org` lists none; rebuilt/ran in
  21.42s: **1 passed, 0 failed**. Verification-row read/update organization behavior still
  needs its own seeded test; cursor publisher list regression also not directly asserted
  in this pass.
- Added that publisher cursor regression: seed a second organization-`0` publisher with
  older `created_at`; owning request using the first publisher id as cursor returns exactly
  `publisher-org-next`, while `other-org` with the same cursor returns empty. The verification
  seeded test remains in the same test (owner read/update, foreign None/NotFound, stored
  status preserved). Rerun compiled in 13.98s: **1 passed, 0 failed**.
- Cross-repository audit found the same `find_publisher_member_role` predicate duplicated
  in `compliance_repository.rs`, `moderation_repository.rs`, and `release_repository.rs`.
  All three still bound only tenant + publisher + user in both owner/member UNION branches,
  so a user's stale binding from another organization could authorize compliance,
  moderation or release operations. Fixed all three with `organization_id` predicates and
  matching binds, matching the listing repository fix. `cargo check -p
  sdkwork-appstore-repository-sqlx --lib --offline` passed in 18.47s. Direct SQLite
  regressions for these three repository copies are still required; only the listing copy
  was covered by the current seeded test.
- Added the three missing SQLite assertions using the real
  `SqlxComplianceRepository`, `SqlxModerationRepository`, and `SqlxReleaseRepository`.
  For each, active member `publisher-member` resolves `Some("admin")` under owning
  organization `0` and `None` under `other-org`. First compile exposed test-context type
  differences (`Option` fields and compliance/release lacking trace_id); fixture
  construction was fixed without changing production code. Rerun compiled in 21.10s:
  **1 passed, 0 failed**. These direct tests now cover all four repository copies of the
  membership role lookup for the active-member branch.
- Extended those same three repository blocks to the owner branch: for each repository,
  `publisher-owner` under organization `0` resolves `Some("owner")`; the same owner lookup
  under `other-org` returns `None`. Rerun compiled in 11.38s: **1 passed, 0 failed**.
  Both UNION branches of the four membership-role repository copies now have direct tests.
- Follow-up repository scan found exactly four `find_publisher_member_role`
  implementations (compliance/listing/moderation/release); no fifth copy exists under
  the SQLx repository tree. All four now bind request organization in both branches and
  all four have direct SQLite scope regressions. This closes the membership-role lookup
  duplication, not other compliance/moderation/release queries or their HTTP routes.
- Next audit pass over compliance/moderation SQLx repositories: their owned-record
  updates already bind tenant + organization (compliance profile/disclosure updates;
  moderation review/decision/appeal updates). Several read-by-id/by-listing queries bind
  only tenant + id. Those may serve shared public listing compliance/moderation reads
  through service-level visibility checks, so no blind SQL tightening was applied without
  mapping each caller. This is recorded as open authorization/read-surface audit work, not
  asserted safe. Only the duplicated publisher-member lookup was conclusively fixed in
  these repositories so far.
- Follow-up concrete compliance admin fix: `ensure_listing_publisher_access` returned
  `Ok(())` for any `appstore.listings.admin` without comparing the listing organization.
  Added `ComplianceRepositoryPort::find_listing_organization_id` (the only SQLx
  implementation was updated) reading tenant + listing id; admin requests now require an
  `organization_id` in context and `request_org == listing_org`, otherwise return
  `NotFound` (missing org gives permission denied). Public visible reads still use the
  unchanged read access path and are not restricted by this admin mutation gate.
  `cargo check -p sdkwork-appstore-compliance-service -p
  sdkwork-appstore-repository-sqlx --lib --offline` passed in 24.73s. A direct compliance
  service/SQLite test for foreign-organization admin compliance update/read is still
  needed; only compile evidence exists for this fix.
- Added the missing SQLite regression in the expanded listing test: construct
  `ComplianceService::new(SqlxComplianceRepository)` and call
  `update_compliance_profile` with a context organization `other-org` holding both
  `appstore.listings.write` and `appstore.listings.admin`, against seeded organization-0
  listing `org-listing`. The operation returns typed `NotFound` before profile write.
  Test compiled in 19.54s and passed **1 passed, 0 failed**. This covers the foreign-admin
  compliance write denial; a positive owning-organization update through the service and
  compliance public-read regression remain open.
- Added the positive path: same `appstore.listings.write` + `appstore.listings.admin`
  scopes with owning organization `0` updates compliance profile for seeded `org-listing`
  successfully (new profile creation). Rerun compiled in 20.02s: **1 passed, 0 failed**.
  Thus the admin organization gate is tested as allow-own/deny-foreign for this service
  operation; compliance public-read and other operations remain separately scoped.
- After all Appstore repository/service/test changes in this span, reran the complete
  `listing_role_visibility` SQLite file: **7 passed, 0 failed**, compiled 12.95s. This
  confirms the expanded organization regression (publisher owner/member/list/verification
  and compliance allow/deny plus duplicate membership-role copies) coexists with prior
  grant, policy, visibility, catalog and install/download tests. It is still scope-level
  integration, not full HTTP/SDK/console acceptance.
- Also ran the complete `default_list_order` SQLite file after moderation list/detail
  scoping: **9 passed, 0 failed**, compiled 24.68s. Existing moderation queue/appeal
  ordering and pagination tests (now with cross-organization empty-lane assertions),
  publisher/admin collections, shared collections, market releases/channels, featured
  windows, and publisher analytics list ordering all remained green.
- Release repository audit (read-only): release rows and child artifacts/notes/rollouts
  are written with organization conditions on most update paths, and filtered list queries
  accept an optional organization parameter. However several lookup paths
  (`find_release_by_id`, `find_release_by_no`, latest/channel release queries, artifacts
  and notes by release id, download grants by id) bind only tenant + id/key. They can serve
  public storefront/release resolution and must be classified per caller before tightening;
  the optional organization filter also needs contract/service proof that request scope is
  always supplied. No blind change was made in this pass; this remains a significant open
  Appstore release/moderation/compliance route audit item.
- Concrete release-list fix: `find_releases_filtered` and
  `find_download_grants_filtered` used `(? IS NULL OR organization_id = ?)` with an
  optional context organization; a missing org widened the page to the entire tenant.
  Both now use required `tenant_id AND organization_id`, normalize missing context to
  TENANT `0`, and bind org in both cursor lookup subqueries with matching parameter order.
  `cargo check -p sdkwork-appstore-repository-sqlx --lib --offline` passed in 30.89s.
  Existing market-release cursor/order test passed (**1 passed, 0 failed**, compiled
  30.68s) confirming None→0 compatibility; a dual-organization release/grant list
  regression is still required. Other release lookup/artifact/grant methods remain open.
- Reran `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root
  ../sdkwork-appstore` after the release list guard and moderation/compliance changes:
  exit 0, `tenant isolation SQL standard ok`. The existing market release pagination test
  exercises a different service/repository path, so direct dual-org tests for the modified
  release-repository/grant filters remain explicitly open.
- Added direct SQLite fixtures in the expanded listing test: insert one owning-organization
  `appstore_application_release` row and one `appstore_download_grant` row. Using the real
  `SqlxReleaseRepository`: organization `0` `find_releases_filtered(Default, None)` returns
  one and a cursor equal to the seeded release returns empty; `other-org` returns empty.
  `find_download_grants_filtered(Default, None)` returns one for organization `0` and empty
  for `other-org`. Initial fixture used invalid GrantReason `download`; corrected to legal
  `admin` per domain enum. Rebuilt in 28.93s: **1 passed, 0 failed**. This now directly
  covers the two changed list methods with both lanes.
- Release service admin gate fixed similarly to compliance:
  `ensure_listing_publisher_access` now, for `appstore.listings.admin`, resolves the
  listing organization through new `ReleaseRepositoryPort::find_listing_organization_id`
  (only SQLx implementation) and requires the request context organization to match;
  missing org returns permission denied, mismatch returns `NotFound`. Only owners' publisher
  membership path is unchanged for non-admin users (and now uses the org-scoped membership
  lookup). `cargo check -p sdkwork-appstore-release-service -p
  sdkwork-appstore-repository-sqlx --lib --offline` passed in 23.03s. A direct foreign-admin
  release update test is not yet added; the new lookup only affects management gates, not
  public release retrieval.
- Reran the complete expanded `listing_role_visibility` SQLite file after the release
  repository/service changes and new release/grant fixtures: **7 passed, 0 failed**,
  compiled 27.97s. The existing seven test groups plus the large organization regression
  remain green. The foreign-admin release-service assertion itself is still not present;
  this run covers compile/regression compatibility and repository fixtures, not that
  service-path denial.
- Added the missing service-path release denial regression: after release/grant fixture
  assertions, construct `ReleaseService::new(SqlxReleaseRepository)`, give request context
  `other-org` both `appstore.listings.write` and `appstore.listings.admin`, and call
  `update_release("release-org-scope")`. It returns typed `NotFound` from the tightened
  listing-organization gate before status logic. Test compiled/ran 26.94s: **1 passed,
  0 failed**. The positive same-organization release update service path is not separately
  asserted here.
- Added positive release service path: context `release_owner` (organization `0`) with
  `appstore.listings.write` + `appstore.listings.admin` calls
  `update_release("release-org-scope")` and succeeds. Rerun compiled in 20.13s:
  **1 passed, 0 failed**. Release admin gate now has direct allow-own / deny-foreign
  service evidence in this SQLite test; other release operations/rollouts/grants still
  need their own service-level organization coverage.
- Admin-only release detail/inventory reads were still tenant-only: `find_release_by_id`
  has no org predicate, and `retrieve_release_for_admin` / `list_release_artifacts` only
  checked `ADMIN_READ_SCOPE`. Both admin methods now compare `release.organization_id` with
  request context organization (missing normalized to `0`): admin detail returns
  `not_found` on mismatch, admin artifact list returns typed `NotFound`. Public release
  retrieval remains unchanged because `find_release_by_id` itself was not tightened.
  `cargo check -p sdkwork-appstore-release-service --lib --offline` passed in 22.26s.
  Direct foreign-admin detail/artifact tests and other admin-only release operations remain
  open.
- Admin-only release mutations were audited next. `create_admin_download_grant`,
  `admin_update_rollout`, and `admin_retire_release` required ADMIN action scope and read
  release by tenant/id without comparing organization. Added inherent
  `ensure_release_organization(context, release)` (request organization normalized to `0`;
  mismatch returns typed `NotFound`) and call it in all three paths immediately after
  release retrieval, before published/idempotency/state logic. `cargo check -p
  sdkwork-appstore-release-service --lib --offline` passed in 25.68s. No direct SQLite
  assertions for these three admin-only operations were added; other admin-only grant
  inventory/action paths remain to be audited.
- Added service-level denial evidence for `admin_retire_release`: seeded draft
  `release-org-scope` exists in organization `0`; context `other-org` with
  `appstore.listings.write` + `appstore.listings.admin` calls admin retire and receives
  typed `NotFound` before the publication-state/reason checks. Test compiled/ran in
  15.80s: **1 passed, 0 failed**. Admin rollout and admin download-grant mutations still
  need equivalent direct seeded assertions.
- Added equivalent rollout denial: `other-org` context with admin action scope calls
  `admin_update_rollout(AdminUpdateRolloutRequest::new("release-org-scope","full",100))`
  against the organization-0 draft and receives typed `NotFound` at the release
  organization helper before rollout state logic. Rerun compiled in 22.65s:
  **1 passed, 0 failed**. Admin download-grant mutation remains without a direct seeded
  cross-organization assertion.
- Added admin download-grant denial: seed a verified `artifact-org-scope` attached to the
  organization-0 release; `other-org` admin passes scope/artifact checks then
  `create_admin_download_grant` returns typed `NotFound` at the release-organization
  guard before provider URL generation or grant insertion. Compiled/ran 43.77s:
  **1 passed, 0 failed**. All three tightened admin-only release mutations now have direct
  foreign-organization SQLite service assertions; broader release/grant inventory paths
  and HTTP routes remain open.
- Final regression for the expanded Appstore organization test set: full
  `listing_role_visibility` SQLite file passed **7 tests, 0 failed**, compiled 28.05s.
  The single expanded test now includes publisher owner/member/list/verification,
  compliance allow/deny, release/grant list filters, and foreign-admin release detail/
  mutation checks together with previous role visibility, policy and catalog tests.
- Added admin release detail read regression using same seeded release:
  `other-org` context with only `appstore.listings.admin.read` calls
  `retrieve_release_for_admin("release-org-scope")` and gets `release=None`; organization-0
  context with same scope gets `Some(release)`. Test recompiled/ran in 25.40s:
  **1 passed, 0 failed**. This covers the admin detail gate; admin artifact listing still
  needs its own direct assertion.
- Added admin artifact inventory regression with seeded verified artifact: `other-org`
  admin.read context calls `list_release_artifacts("release-org-scope")` and gets typed
  `NotFound`; owning organization `0` context with the same scope lists exactly one
  artifact. Test compiled/ran 25.39s: **1 passed, 0 failed**. Both admin-only read paths
  added in the prior fix now have direct allow/deny evidence.
- `revoke_download_grant` audit/fix: admin action scope + tenant/id grant lookup still
  lacked organization validation. After `find_grant_by_id`, it now compares
  `grant.organization_id` with request organization (None normalized to `0`) and returns
  `NotFound` before idempotent/status/reason logic. Repository grant update paths were not
  further changed. Added direct regression with seeded active `grant-org-scope` owned by
  organization `0`: `other-org` admin with action scope calls revoke and gets typed
  `NotFound`. Disabled grant remains untouched (not explicitly reread). Compiled/ran in
  21.65s: **1 passed, 0 failed**. Positive revocation and grant consume/resolve paths
  remain to be covered separately.
- Added owning-organization grant revocation: organization-0 admin with action scope
  calls `revoke_download_grant("grant-org-scope")` with reason code/detail and succeeds.
  Rebuilt/ran in 17.22s: **1 passed, 0 failed**. Thus grant revocation now has direct
  allow-own/deny-foreign evidence. Other grant operations (consume/resolve/create) remain
  to be audited separately.
- Download-grant consumption fix: `consume_grant_atomically` UPDATE bound id, tenant,
  user and expiry/status but not organization, so the same user could consume another
  organization's active grant in the same tenant. Added
  `AND organization_id = ?` binding request organization (None normalized to `0`), keeping
  status, remaining-count, expiration and user checks unchanged. Seeded grant now has
  `user_id='publisher-owner'`; `foreign_release_writer` (same user, other-org) calls
  `consume_download_grant` and gets `NotFound`; subsequent organization-0 revoke still
  succeeds, confirming foreign consume did not change grant state. Compiled/ran 23.33s:
  **1 passed, 0 failed**. Positive consumption path, grant resolve-by-id, and other
  grant lookup operations remain open.
- Fixed `find_grant_by_id` itself: its query used
  `id + tenant + (? IS NULL OR organization_id = ?)`, widening to tenant when organization
  was absent. Now requires `organization_id = ?` normalized `None→0`. This protects the
  grant revoke lookup and `resolve_download` grant lookup at repository level; service
  revoke organization check remains as defense in depth. Existing expanded SQLite test
  (foreign revoke/consume denied, owner revoke succeeds) passed **1 passed, 0 failed**,
  compiled 20.92s. Positive grant consumption/resolve and direct repository lookup tests
  remain open; other grant operations still require audit.
- Added positive consumption: seed a second active grant `grant-org-consume` for
  organization `0` and user `publisher-owner`; owner context consumes it and returned
  grant status is `Consumed`. Compiled/ran in 25.20s: **1 passed, 0 failed**. With prior
  foreign-org denial and owner revoke tests, the atomic consume guard now has direct
  allow-own/deny-foreign evidence. Resolve-download/public resolution and remaining grant
  operations still require their own tests.
- Final full-file regression after grant by-id / consumption scoping: complete
  `listing_role_visibility` SQLite file passed **7 tests, 0 failed**, compiled 21.87s.
  This confirms all current Appstore organization fixtures (publisher, compliance,
  release, grants, moderation-adjacent role tests in this file plus original visibility
  groups) remain green together. Other SQLite files/tests and all HTTP/SDK/console paths
  are not implied.
- Re-ran `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root
  ../sdkwork-appstore` after all latest release, compliance, moderation, publisher and
  grant changes: exit 0, `tenant isolation SQL standard ok`. This closes static predicate
  verification for the accumulated Appstore edits; runtime/service/route/SDK/console open
  items listed above remain.
- Pre-validation ordering fix: `create_admin_download_grant` previously checked
  `artifact_status == Verified` before checking release organization, so a foreign admin
  could receive `InvalidState("Artifact is not verified")` vs verified behavior and infer
  artifact state. Moved verified-status check after `ensure_release_organization`; foreign
  admins now receive `NotFound` for either verified or pending artifacts. Added a second
  artifact fixture (`aarch64`, status `pending`) and asserted foreign admin gets `NotFound`;
  owning inventory now lists both artifacts (2). First run failed on unique artifact tuple,
  fixed by different architecture; second failed old inventory count=1, updated to 2.
  Final run compiled 19.10s and passed **1 passed, 0 failed**. Other ordering/state oracles
  in other admin operations still need similar review.
- Re-ran the full `listing_role_visibility` SQLite file after that ordering fix and
  pending-artifact fixture: **7 passed, 0 failed**, compiled 11.56s. All expanded
  organization allow/deny tests and original role/policy/catalog tests remain green.
- Final Appstore hygiene pass on the enumerated modified paths:
  `git diff --check` exited 0 with only LF/CRLF notices. Current `git status --short`
  shows nine modified Appstore files in this session's scope (compliance service/port,
  release service/port, compliance/moderation/release SQL repositories, moderation test
  ordering file, listing role visibility test). Earlier listing/catalog/publisher
  changes are no longer shown as uncommitted by this status query; this report does not
  claim who committed them or that all six repositories are committed. No staging/commit
  was performed in this step.

### Follow-up optional-organization pattern scan

- Searched all six owning crate trees for `IS NULL OR organization_id` and equivalent
  optional widening forms. Agents hits were other optional filters (agent/project/etc.)
  whose organization predicates were already required. Appstore hits remain in
  `market_repository.rs` and some release/artifact/notes by-id/release lookups that may
  serve the shared public storefront; these were not blindly changed. The previously
  fixed `find_releases_filtered`, `find_download_grants_filtered`, and
  `find_grant_by_id` no longer use the optional organization predicate. This is a
  discovery scan, not authorization proof for all remaining hits.
- Re-ran the Appstore tenant-isolation SQL gate after admin detail/artifact ordering,
  grant by-id and atomic consumption fixes: exit 0, `tenant isolation SQL standard ok`.
  Runtime allow/deny evidence remains the SQLite tests described above; other public/
  management release paths remain open.

### Current delivery status (not full-objective completion)

| Module | Verified in this work span | Still open before module sign-off |
| --- | --- | --- |
| Agents experts/teams/categories | Exact tenant+organization catalog reads; scoped agent get/update/status/delete/restore; catalog/CRUD unit+live PostgreSQL tests passed earlier; backend provider-binding list/add/activate all have passing cross-organization HTTP 404 regressions; all five backend composition-slot list/create/get/update/delete handlers have passing foreign-org HTTP 404 tests; backend audit-events list now scoped parent-checked with passing foreign-org 404 test; App keeps existing readable semantics; scoped-agent regression passed | Underlying provider/composition service/repo child operations and signatures mostly still unscoped; other nested resources/actions, exhaustive route checks, platform read-only inventory, stale fallback declaration release blocker, frontend/SDK acceptance |
| Skills | Backend context projection already exact with tests; package/owned-definition guard regression passed; static SQL gate passed | Live package/category/archive/artifact DB and route tests, featured shelves, app-side reads, SDK/console integration |
| MCP | Principal precedence resolver + backend/shared/repository lib tests passed; exact admin server SQL audited; connector/tool/resource/prompt conflict upserts directly verified by PostgreSQL live tests (org mismatch NotFound, originals preserved); same-organization visibility-grant replacement/clear live test passed (old grant removal, role_restricted true/false); backend delete shared ops org check/helper test; static SQL gate passed; existing repository live tests passed | Direct handler-level delete regression (in-memory fixture lacks child CRUD), connector child reads/deletes and invocation/admin category/featured paths, routes/SDK/console |
| Plugins | Principal precedence test passed; conflict keys include organization for installation/category/featured; static SQL gate passed | Repository visibility/list/install/admin routes tests, generated SDK/console |
| Appstore | SQLite organization regression passed repeatedly for publisher identity/list/verification, compliance allow/deny, moderation lists/details, release list/detail/admin mutations, download grant list/by-id/revoke/consume; static SQL gate passed | Remaining release/artifact/grant/admin paths, other services, HTTP resolver, complete SDK/console acceptance |
| Knowledgebase | Hosted app/backend request helpers use exact org; agent retrieval propagates verified org; all production `KnowledgeSpaceService::new` callers (hosted access + group space) now set explicit org, group space builder omission fixed; SQL dialect/manifest and SQLite fixture parity fixed; app library 36 passed/1 ignored, repository --tests 108 passed/1 ignored, service lib 198 passed; static SQL gate passed | Dedicated foreign-org group lifecycle/live tests, remaining job/nested document/source/index/retrieval/provider/queue/audit paths, broader app/backend route and live DB integration, SDK/frontend acceptance |

Cross-cutting: platform staff + explicit platform read permission + read-only all-organization
inventory is not implemented because owning contracts/credential evidence were not present;
ordinary org/tenant handlers deliberately have no speculative platform branch. No frontend
source was changed during the initial backend-only span; a later frontend hardening span
added the PC auth subtree session/organization remount key and regression test, and removed
one unused expert-page type to restore PC own typecheck. H5 and mini-program were tested
without source changes. No generated SDK artifact was regenerated (behavior-only backend
changes kept existing operation shapes). Full dual-token HTTP participation, generated-
client runtime integration and page-level cross-organization console acceptance remain
open, and PC's full Vitest/visual suites are not green as recorded below.

### Frontend scope handoff audit

- PC `src/composition/authSession.ts` enforces `ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE =
  ORGANIZATION` on complete persisted sessions, clears tokens/storage on malformed, expired
  or scope-invalid sessions, and has auth-session/IAM integration tests covering TENANT
  rejection and ORGANIZATION scope. It does not itself own a query cache; no `QueryClient`
  or global query cache was found in PC `src` or its packages. Feature services maintain
  local module caches and invalidate after their own mutations; those were not exhaustively
  audited for organization-switch/40304 invalidation.
- H5/mini-program session code documents ORGANIZATION login semantics, but was only located
  by grep, not reviewed or tested in this span. Applicable frontend sign-off therefore
  remains open; do not claim full console data isolation from this backend work.
- Follow-up frontend switch audit: the PC subscription port's `switchOrganization`
  refuses account-level switching, and its UI service test expects
  `organization_sign_in_required`. A grep across `apps/` found no other organization
  switch entry point; the only other hits were shell copy ("current organization"/"switch
  module") and subscription i18n. PC therefore relies on a new ORGANIZATION login/session
  for scope changes rather than in-place cache preservation. These frontend tests were
  inspected but not rerun in this backend change span; H5/mini-program applicability and
  page-level behavior remain open.
- Executed the PC auth-session focused test:
  `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/authSession.test.ts`.
  Result: **11 tests passed, 0 failed**, duration 30.24s. This covers the existing
  ORGANIZATION/TENANT session persistence/validation behavior in that one test file only;
  no frontend source changed in this work span, and full frontend build/typecheck/page tests
  were not rerun here.
- Executed the PC subscription port focused test:
  `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPort.ui.test.tsx`.
  Result: **7 tests passed, 0 failed**, duration 6.14s. This includes the test that binds
  only the current organization and rejects account-level `switchOrganization` with
  `organization_sign_in_required`. It verifies the refusal contract, not all page-level
  cache/state behavior after token refresh or relogin.
- Executed the PC IAM session runtime integration test:
  `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/iamSessionRuntime.integration.test.ts`.
  Result: **6 tests passed, 0 failed**, duration 5.26s. This covers the canonical IAM
  session runtime integration with ORGANIZATION/TENANT contexts. As above, it does not
  constitute full page/component regression or prove every feature cache is cleared.
- Executed PC auth integration UI tests:
  `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/auth.integration.test.tsx`.
  Result: **10 tests passed, 0 failed**, duration 10.33s. Covers scoped auth/session UI
  integration at the PC root (including TENANT/ORGANIZATION context behavior exercised by
  the file); broader per-page/capability tests remain open.
- Ran a targeted grep across PC package tests for explicit
  `organizationId|organization_id|TENANT|organization_login|loginScope` assertions.
  Explicit organization/session references were found in IAM roles/workspace/commerce,
  subscription, and app-center tests. No direct organization-switch / foreign-organization
  denial scenario was identified in the Experts, Skills, MCP, Plugins, or Appstore PC
  capability test sources. The existing tests were not run by this grep-only pass; these
  page-level gaps remain open frontend acceptance work.
- Inspected PC `EnterpriseAdminAuthRoot`: `authorization.revision` includes sessionId,
  expiresAt, organizationId, sorted permission scopes and menu visibility. The IAM
  RolesPage consumes revision; grep found no shell-level use of authorization.revision as
  a subtree key. Unauthenticated/logout rendering removes the authenticated shell, so
  re-login naturally remounts pages, but in-place token refresh and per-feature cache
  invalidation were not dynamically tested. No claim that every module cache is reset is
  made from the revision string alone.
- Frontend hardening applied: PC `src/auth/EnterpriseAdminAuthRoot.tsx` now wraps
  authenticated render-prop children in a React `Fragment` keyed only by
  `${sessionId ?? ''}:${organizationId ?? ''}`. This forces the entire authenticated
  feature subtree to unmount/remount when session or organization changes, dropping
  feature-local caches, while intentionally excluding expiry and full permission
  revision from the key to avoid whole-tree resets on token refresh or presentation-only
  changes. Login/sign-out behavior is unchanged.
- Verification after this change: PC targeted Vitest run of
  `tests/auth.integration.test.tsx`, `tests/authSession.test.ts`,
  `tests/iamSessionRuntime.integration.test.ts` passed **27 tests, 0 failed** (3 files,
  30.59s). `git diff --check` for the file passed. This proves the existing auth tests
  still pass and adds structural remount protection; it is not a full frontend
  typecheck/build or a page-level cross-organization regression.
- Added the dedicated remount regression in
  `apps/sdkwork-enterprise-admin-pc/tests/auth.integration.test.tsx` using a mount-count
  probe. Asserts: initial authenticated mount count 1; access-token refresh with same
  session/organization does not remount (stays 1); organizationId change remounts (2);
  sessionId change increases the count again. First runs exposed a test-fixture assertion
  on mocked organization name and a misplaced counter before session change; both were
  fixed in the test without production changes. Final focused run:
  **11 passed, 0 failed**, duration 8.35s. This directly verifies the key's intended
  session/organization boundary and no token-refresh remount for the tested transitions.
- PC `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` was rerun after frontend
  changes: exit 1. `typecheck-strict` reports 25 projects, own=2 external=459; the only
  displayed own diagnosis is the pre-existing unused type
  `ExpertShelfMemberFormValue` in `admin-experts/src/pages/AdminExpertsPage.tsx`.
  No diagnostics were emitted for the changed auth root/test files. This is not a green
  typecheck: overall gate remains red due that existing own error, and full build/page
  suite was not run. Do not claim frontend complete.
- Final diff review of the two PC files confirms only: Fragment import + keyed
  authenticated children in `EnterpriseAdminAuthRoot.tsx`; `useEffect` import, RemountProbe
  test helper, and one new regression test in `auth.integration.test.tsx`. Enumerated
  `git diff --check` for both exited 0. No unrelated concurrent file was modified by this
  frontend change.
- Removed the now-unused file-local legacy interface `ExpertShelfMemberFormValue` from
  `admin-experts/src/pages/AdminExpertsPage.tsx` (grep confirmed zero references outside
  its declaration; current shelf command is `EnterpriseExpertShelfUpsertCommand`). This was
  necessary to clear the previously documented typecheck blocker and is type hygiene, not
  an isolation behavior change. Re-ran `pnpm --dir apps/sdkwork-enterprise-admin-pc
  typecheck`: exit 0, 25 projects, **own=0**, external=459 reported as sibling-owned (not
  blocking own scope). No full PC build or full page test suite was run.
- Ran the complete PC script `pnpm --dir apps/sdkwork-enterprise-admin-pc test` after the
  auth remount change: exit 1. Node contract phase reports **791 tests, 786 passed,
  5 failed**. All five failures are unrelated visual-polish contracts:
  gap-less card bottom rhythm, query filter single-line layout, multi-column table family
  width declaration, shared density-scale width, typography >=11px (found 10px functional
  copy). `tests/visualPolish.contract.test.mjs` is the failing file. Because the package
  script chains with `&&`, the full Vitest phase did not run; targeted auth Vitest files
  were run separately and passed. Do not claim complete PC test suite green.
- Because the package script stopped after Node contracts, independently ran
  `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run`: exit 1, duration 133.16s,
  **62 test files: 58 passed, 4 failed; 803 tests: 788 passed, 15 failed**. Failures are
  confined to `admin-experts/tests/featuredExpertsPage.ui.test.tsx` (3),
  `admin-experts/tests/expertsPage.ui.test.tsx` (3),
  `admin-skills/tests/skillsPage.ui.test.tsx` (1), and
  `admin-agents/tests/agentsCreateFlow.ui.test.tsx` (8). None is the changed auth test or
  remount implementation. They remain unresolved frontend page regressions and must be
  triaged by their owners; this span does not claim the PC suite green.
- Executed the complete H5 test script `pnpm --dir apps/sdkwork-enterprise-admin-h5 test`:
  exit 0, **88 tests passed, 0 failed**, duration ~1.22s. Includes all H5 contract tests,
  organization-only login/shell behavior, file capability tests, component contracts and
  browser bootstrap checks, not just the session subset.
- Executed the complete mini-program test script
  `pnpm --dir apps/sdkwork-enterprise-admin-mini-program test`: exit 0, **84 tests passed,
  0 failed**, duration ~954ms. Includes native route projection, deployment/profile
  identity, explicit/fail-closed organization login projection, shared IAM/Drive token
  boundary, files capability, contracts, and no global/raw transport source scan, not just
  the core session subset. PC remains the only surface with unrelated failing page/visual
  suites noted above.
- Executed H5 `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck`: exit 0, 5 projects,
  own=0, external=11 (sibling-owned not blocking own scope). Executed mini-program
  `pnpm --dir apps/sdkwork-enterprise-admin-mini-program typecheck`: exit 0. These complete
  mobile-surface type gates alongside their full test-script passes; PC remains red on the
  unrelated full page/visual suites above. Mobile no-change verification confirms existing
  scope/login contracts but does not add resource-level isolation tests.

#### Knowledgebase app route library unit run

- Ran `cargo test -p sdkwork-routes-knowledgebase-app-api --lib --offline --target-dir
  /tmp/sdkwork-kb-scope-final`: **36 passed, 0 failed, 1 ignored**. Ignored test
  `wechat_config_lock::tests::advisory_lock_serializes_across_connections_and_releases`
  requires `SDKWORK_DATABASE_URL` pointing at PostgreSQL. Passing coverage includes hosted
  access user/profile binding tests, the tenant-zero backend request test, group launch
  nonzero-organization/identity correlation tests, hosted MCP identity preservation,
  route manifest idempotency, pagination/cursor validation, runtime memory-mode and
  provider credential resolver semantics, plus the newly added retrieval-context scope
  projection test. Database advisory-lock and full live integration/other nested stores
  remain unverified by this lib run.

#### Appstore listing service library unit run

- Ran `cargo test -p sdkwork-appstore-listing-service --lib --offline --target-dir
  /tmp/sdkwork-appstore-scope-final`: **7 passed, 0 failed**, test profile compiled 1m03s.
  Covers listing summary int64 serialization, role visibility normalization/validation/limit,
  and app binding validation tests. It does not replace the SQLite repository/service
  organization integration tests; other service files/routes remain open.

#### Appstore compliance/release service library unit run

- Ran `cargo test -p sdkwork-appstore-compliance-service --lib --offline ...`: compile
  succeeded but **0 tests** exist in that service crate lib target; this is a coverage gap.
- Ran `cargo test -p sdkwork-appstore-release-service --lib --offline ...`: **3 passed,
  0 failed**, covering drive-node batch validation dedupe/empty batch and free pricing
  entitlement bypass. These unit tests do not cover the admin organization guards; those
  are exercised by the later SQLite service/repository integration test documented above.
- Ran Appstore SQLx repository library unit tests:
  `cargo test -p sdkwork-appstore-repository-sqlx --lib --offline --target-dir /tmp/sdkwork-appstore-scope-final`.
  Result: **11 passed, 0 failed**: SQL dialect adaptation, SQLite placeholder/cast handling,
  and catalog expert cursor format validation. This supplements but does not replace the
  SQLite integration files for organization scoping above.
- Ran the complete MCP shared-route library unit test suite:
  `cargo test -p sdkwork-routes-mcp-shared --lib --offline --target-dir /tmp/sdkwork-mcp-scope-final`.
  Result: **29 passed, 0 failed**. This includes query/filter/cursor validation, response
  page projections, catalog visibility, invocation admin-vs-owner scope, sub-resource
  parent visibility, and the new exact child-organization guard test. It is not the full
  MCP backend/repository live suite.
- Ran the complete MCP backend route library unit tests:
  `cargo test -p sdkwork-routes-mcp-backend-api --lib --offline --target-dir /tmp/sdkwork-mcp-scope-final`.
  Result: **6 passed, 0 failed**, test profile compiled 29.10s. Includes verified-principal
  resolver regression, admin server summary scope/filter behavior, featured shelf foreign
  scope rejection and route mount checks, featured shelf PUT validation/idempotency/delete
  cascade, and int64 string request IDs. The in-memory fixture still does not implement
  tool/resource/prompt CRUD, so the new delete-route gate lacks direct handler evidence
  as documented above.
- Ran the MCP SQL repository library unit tests:
  `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --lib --offline --target-dir /tmp/sdkwork-mcp-scope-final`.
  Result: **29 passed, 0 failed**. Covers keyword escaping, SQL snapshot/fallback statement
  selection, catalog visibility predicates, paged category/connector/server/invocation
  query construction, admin-vs-catalog split, resource/prompt/tool enabled gate, summary
  aggregate, and the tenant-global fallback allowlist declaration. These are library-level
  unit tests; live PostgreSQL tests for the changed connector/tool/resource/prompt upserts
  and grant replacement remain open.
- Inspected MCP PostgreSQL live-test harness: tests call
  `support::live_test_postgres_url("SDKWORK_MCP_POSTGRES_URL")`, refuse any URL whose
  database name is not exactly disposable `sdkwork_ai_test`, and create per-run isolated
  schemas from committed baseline. No live MCP test was run in this span because no
  `SDKWORK_MCP_POSTGRES_URL` targeting that database was established; do not report those
  tests as passed/skipped. Next validation step is provisioning a disposable
  `sdkwork_ai_test` database, then running the repository live tests (still no new live
  coverage for the upsert/grant SQL changes unless tests are added).
- Follow-up MCP live execution: started the disposable Windows PostgreSQL cluster on
  127.0.0.1:55439 using `.tmp/expert-scope-verify/pg-scope-data`, created fresh database
  `sdkwork_ai_test` through WSL `psql`, set
  `SDKWORK_MCP_POSTGRES_URL=postgres://postgres@127.0.0.1:55439/sdkwork_ai_test` (exact
  disposable database name accepted by harness), and ran
  `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --offline --target-dir /tmp/sdkwork-mcp-scope-final`.
  Result: exit 0 — library **29 passed**, live integration **5 passed** (admin list 1,
  server list/page filter combinations 1, summary aggregate 1, visibility policy/migration
  2), total **34 passed, 0 failed**; doc-tests 0. Then stopped the cluster with
  `pg_ctl -m fast -w stop` (exit 0). These existing live tests do not directly exercise
  the newly added connector/tool/resource/prompt organization-safe conflict upserts or
  visibility-grant replacement; dedicated live regressions remain open.
- Added a dedicated live PostgreSQL regression
  `connector_conflict_cannot_overwrite_another_organizations_row` to
  `sdkwork-intelligence-mcp-repository-sqlx/tests/admin_list_default_order_live.rs`:
  seeds organization-0 connector id401/server101/key `shared-conflict-key` with
  endpoint `https://org-zero.invalid/original`; direct repository
  `upsert_connector` with organization42, same tenant/server/key and a replacement endpoint
  returns `McpServiceError::NotFound`. Reading original returns organization 0, original
  endpoint and version 0 unchanged. The test provisions/drops its own schema.
- Re-ran the full `admin_list_default_order_live` file against disposable
  `sdkwork_ai_test`: **2 passed, 0 failed** (new conflict test + existing ordering test),
  then stopped PostgreSQL (`pg_ctl` exit 0). Tool/resource/prompt conflict upserts and
  visibility-grant replacement still lack equivalent dedicated live regressions.
- Added `tool_conflict_cannot_overwrite_another_organizations_row`: seeds org-0 tool
  id403 on server102 key `shared-tool-key`; direct repository `upsert_tool` from
  organization42 with same tenant/server/key and replacement name returns
  `McpServiceError::NotFound`. Reread verifies organization 0, original name
  `shared-tool-key`, version 0 unchanged. Test provisioned its own schema and passed against
  disposable `sdkwork_ai_test` (**1 passed, 0 failed**); PostgreSQL stopped afterward.
  Resource/prompt conflict upserts and grant replacement still need equivalent live tests.
- Added `resource_and_prompt_conflicts_cannot_overwrite_another_organizations_rows`:
  seeds org-0 resource id404/uri marker and prompt id405/name marker on server103 with
  shared keys; direct repository upserts from organization42 both return
  `McpServiceError::NotFound`; rereads verify organization 0, original resource URI,
  original prompt name and version 0 unchanged. Full MCP admin live file then ran:
  **4 passed, 0 failed** (connector, tool, resource+prompt conflict tests plus existing
  ordering test); temporary PostgreSQL stopped with exit 0. Visibility-grant replacement
  still lacks a dedicated live regression.
- Style follow-up for the expanded MCP live test file: `git diff --check` passed;
  `rustfmt --edition 2021` was run only on
  `admin_list_default_order_live.rs` after `cargo fmt --check` found line wrapping;
  `rustfmt --check` and diff-check then exited 0. Recompiled test binary with `--no-run`
  (5.92s) successfully. This is formatting-only after the recorded live passes; live tests
  were not rerun after rustfmt.
- Ran the complete plugin backend route library unit tests:
  `cargo test -p sdkwork-routes-plugins-backend-api --lib --offline --target-dir /tmp/sdkwork-plugins-scope-final`.
  Result: **21 passed, 0 failed**. Includes archive zip-slip/phantom-source validation,
  route manifests/permissions, list query/catalog filters, response pagination, and the
  new verified-principal precedence regression. Plugin SQL repository/visibility/install
  behavior is not covered by this route lib test file and remains open.
- Ran the complete skills backend route library unit tests:
  `cargo test -p sdkwork-routes-skills-backend-api --lib --offline --target-dir /tmp/sdkwork-skills-scope-final`.
  Result: **6 passed, 0 failed**, test profile compiled 22.23s. Includes the organization
  scope guard test, featured-shelf path constants/contracts, upload-archive route
  permission and package summary route contract. Skills SQL repository/live handlers and
  app-side reads remain open beyond this route lib file.
- Source boundary audit of the six resource PC packages (`admin-experts`, `admin-skills`,
  `admin-connectors` (MCP UI), `admin-plugins`, `admin-appstore`, `admin-knowledge`):
  production `src` contains zero occurrences of `organizationId`, `organization_id`,
  `tenantId`, or `tenant_id`, so these clients do not send their own current scope.
  Searching for JWT decode / raw Authorization / Bearer produced only four localized
  connector help-text hits (words "authorization"), no token decoding or header-building
  code. This is static source evidence, not runtime frontend isolation acceptance; the
  display/projection of scope may live in shared shell/IAM code separately.

### Generated SDK handoff audit

- Located six installed generated backend SDK junctions
  (`agents`, `skills`, `mcp`, `plugins`, `appstore`, `knowledgebase`) and checked
  `git status --short -- sdks` in each owning repo: all six clean/unmodified by these
  backend behavioral fixes.
- First search under package `src` covered only thin handwritten entrypoints; corrected to
  inspect `generated/server-openapi/src` (e.g. MCP 182 generated TypeScript files). Response/
  model types contain `organizationId`/`organization_id` ownership fields as expected.
  Filtering the generated `api/` operation files (4/4/4/4/13/4 files respectively) found
  **zero** request parameters named `organizationId` or `organization_id` in all six SDKs,
  so generated operation signatures do not offer a current-organization selector.
- No contract shape changed in this backend behavior work, so no SDK regeneration or
  hand-edit was performed. This static signature audit is not a generated-client runtime
  isolation/regression run; feature-service and page integration tests listed as open
  remain required.

### H5 session integration audit

- Located H5 core session tests by source-only grep. Executed
  `node --test apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-core/tests/session.test.mjs`.
  Result: **23 tests passed, 0 failed**, duration ~272ms. Coverage includes ORGANIZATION
  selection from IAM challenges, rejection of unlisted/personal/organization-zero choices
  without dispatch, single-purpose continuation-token handling, typed continuation
  failure, rejection of session whose returned organization differs from the selected
  one, pending credential cleanup on cancel/logout, cache restore validation against IAM,
  and logout cleanup even if remote deletion fails.
- This is H5 session-layer evidence only. It was not rerun for the shell/boundary tests or
  every resource page; single-page UI behavior and all feature cache clearing remain
  unverified. PC and H5 should not be treated as equivalent mode architectures without
  page-level checks.
- Also executed H5 shell boundary tests:
  `node --test apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-shell/tests/boundaries.test.mjs`.
  Result: **8 tests passed, 0 failed**, duration ~216ms. Relevant coverage: login waits
  for explicit organization selection before authenticated shell; organization-only login
  disables personal scope and keeps accessible choice states; logout remains local-first
  even when remote rejection occurs. Remaining shell tests cover Drive/browser-history/
  mobile styles. Still not resource-page-level data isolation.
- Executed mini-program session tests:
  `node --test apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core/tests/session.test.mjs`.
  Result: **25 tests passed, 0 failed**, duration ~735ms. Coverage includes organization
  choice normalization/filtering, no credentials persisted before explicit organization
  selection, rejection of unoffered/platform-organization ids before SDK dispatch,
  fail-closed when IAM returns personal or a different organization context, directive
  cache validation on restore, and logout/persistence failure handling. This is still the
  mini-program session layer, not all mini-program resource pages/feature caches.
- Mini-program shell has no `boundaries.test.mjs`; executed its runtime tests instead:
  `node --test apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell/tests/runtime.test.mjs`.
  Result: **21 tests passed, 0 failed**, duration ~574ms. Scope-relevant coverage:
  login challenge displays every organization with no default selection/navigation;
  continuation requires an explicit returned-organization choice; empty challenge shows
  denied state and disables continuation; changing account cancels pending organization
  choice; cancel returns to credentials; personal-session and backend membership rejection
  show organization-only copy without navigation; required continuation failures clear
  challenge and fail closed; WeChat login waits for explicit continuation; sign-out clears
  authenticated UI even when remote logout rejects. Other tests cover injected Drive and
  overview data. Still not full resource-page isolation across all six modules.
- Moderation list audit found `list_reviews` (queue) and `list_appeals` filtered only
  `tenant_id`, so the moderation list operations could include same-tenant rows from other
  organizations. Both list queries and their cursor lookup subqueries now bind the request
  organization (`context.organization_id`, missing normalized to TENANT `0`); the SQL also
  includes explicit `organization_id` predicates in the cursor tuple lookup. Status/cursor
  bind order was updated. `cargo check -p sdkwork-appstore-repository-sqlx --lib --offline`
  passed in 16.30s. Direct SQLite moderation queue/appeal listing tests for different
  organizations were not added in this pass; moderation write/read-by-id and remaining
  services remain open.
- Follow-up moderation detail scope: `find_review_by_id`, `find_review_by_submission`,
  `find_decision_by_id`, `find_decisions_by_review`, and `find_appeal_by_id` now include
  `organization_id = ?` and bind `context.organization_id` (missing normalized to TENANT
  `0`). Known IDs can no longer retrieve another organization's moderation review,
  decision, or appeal through the repository detail methods. Submission lookup by listing
  remains a helper behind those scoped records. `cargo check -p
  sdkwork-appstore-repository-sqlx --lib --offline` passed in 10.85s. Direct SQLite tests
  for moderation detail isolation are still not added; moderation HTTP/service tests and
  remaining write paths remain open.
- Regression compatibility check for the moderation list scope change: ran
  `cargo test -p sdkwork-appstore-repository-sqlx --test default_list_order --offline --target-dir /tmp/sdkwork-appstore-scope-final moderation_ -- --nocapture`.
  Both existing moderation tests passed (**2 passed, 0 failed**; test profile compiled
  29.34s), confirming tenant-scoped `organization_id=None` normalizes to TENANT `0` and
  existing queue/appeal ordering, status filters and cursor pagination still work. Those
  fixtures seed only organization 0, so a new two-organization listing test for these
  queries and moderation detail lookups is still required.
- Added the dual-organization list assertion using the existing fixture:
  `ctx.organization_id=None` (normalized `0`) lists the seeded org-0 reviews/appeals, while
  cloned contexts with `Some("org-2")` return empty for `list_reviews` and `list_appeals`.
  Re-ran the moderation filter: **2 passed, 0 failed**, compiled in 20.76s. This covers
  direct queue/appeal list SQL isolation; moderation detail-by-ID SQL and higher layers
  still need their own seeded two-organization regression.
- Added direct detail regression using existing seeded moderation rows: organization `0`
  (None normalized) finds review `rev-b` by id and appeal `appeal-b` by id; request
  organization `org-2` returns `None` for the same review id, review-by-submission
  (`submission-rev-b`), and appeal id. Reran moderation tests: **2 passed, 0 failed**,
  compiled in 18.58s. Decision-by-id/decisions-by-review detail queries and compliance
  admin organization regression still require seeded tests.
- Added a seeded `appstore_moderation_decision` row (`decision-scope` for `rev-b`) and
  asserted: organization `0` finds it by id and lists one decision for `rev-b`; `org-2`
  gets `None` by id and an empty decisions-by-review list. Rerun the moderation queue
  filtered test: **1 passed, 0 failed** (compiled 18.63s). This closes direct SQL detail
  scope regression for all five moderation read-by-id/list methods.
- `update_verification` now checks `rows_affected`: a missing row, including one outside
  the request tenant/organization, returns typed `NotFound` instead of silent success.
  An initial broad patch accidentally landed in `insert_publisher`; it was repaired forward
  (insert restored, guard placed only on `UPDATE appstore_publisher_verification`), then
  `cargo check -p sdkwork-appstore-repository-sqlx --lib --offline` passed in 26.11s.
  No verification-row SQLite regression has yet been seeded for read scoping and this
  zero-row update outcome; that remains open evidence.
- Added that missing seeded SQLite regression: insert a pending identity verification
  owned by organization `0`; owner lookup sees `Pending`; owner update to `Verified`
  succeeds; request context `other-org` gets `None` on lookup and typed `NotFound` on
  update; owner reread remains `Verified` (not the foreign `Rejected` attempt). First test
  compile caught a moved-context test bug, fixed by cloning context construction; rerun
  compiled in 25.35s and passed **1 passed, 0 failed**. Verification record path now has
  direct cross-organization evidence; broader publisher service/routes still incomplete.
- Re-ran the complete `listing_role_visibility` SQLite file after all publisher/repository
  changes above: **7 passed, 0 failed**, test profile compiled in 24.06s. This includes the
  expanded organization regression alongside existing role grant, policy, install/download,
  listing and catalog visibility tests. Still not an HTTP resolver/console/SDK acceptance run.
- Plugin repository audit: installation upsert conflicts on
  `(tenant_id, organization_id, user_id, host_id, plugin_key)`, category upsert conflicts
  on `(tenant_id, organization_id, category_code)`, featured shelves conflict on
  `(tenant_id, organization_id, scope, shelf_code)`; plugin and category bulk status SQL
  bind tenant + organization. Ran `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs
  --root ../sdkwork-plugins`: exit 0, `tenant isolation SQL standard ok`. This is a subset
  audit/static gate, not plugin module acceptance.

### Continuation: plugin verified-principal precedence

- Applied the same request-boundary hardening to
  `sdkwork-routes-plugins-backend-api/src/lib.rs`: authenticated `principal` tenant and
  organization take precedence over an optional `PluginsBackendRequestContext` extension.
  The extension is used only for principal-less internal/test calls; an authenticated
  request's missing organization maps to `0`, not a deployment organization. The plugin
  bootstrap injector already projected the verified principal exactly.
- `cargo check -p sdkwork-routes-plugins-backend-api --lib` passed after fetching the
  missing build-only `aws-lc-rs` crate into the shared Cargo cache. No plugin route/UI/SDK
  regression was added in this sub-step. Plugin repository predicates for owned records,
  visibility, categories/shelves, installations and generated clients remain open for
  module-level verification.
- Later added and ran
  `request_scope_tests::verified_principal_scope_wins_over_an_injected_backend_context`
  (test profile finished in 1m00s; 1 passed, 0 failed). Verified principal tenant `100002`
  and organization `42` override stale extension values `1`/`9`; principal-less internal
  context retains its values; no context yields organization `0`. Repository and route
  authorization tests are still required for plugin sign-off.

### Continuation: skills scope guards

- Skills backend already projects `SkillsBackendRequestContext` from the verified
  principal in `sdkwork-api-skills-assembly/src/context.rs`, with existing tests for
  TENANT `0`, positive organization `42`, and no injection without a principal. Package
  reads/updates/deletes receive the context organization directly; category/capability
  writes use `ensure_owned_definition` to reject inherited or foreign rows.
- Added `handlers::scope_guard_tests::wrong_organization_and_inherited_definitions_are_rejected`
  to lock package-scope and owned-definition guards. Command:
  `cargo test -p sdkwork-routes-skills-backend-api --lib --target-dir /tmp/sdkwork-skills-scope-final wrong_organization_and_inherited_definitions_are_rejected -- --nocapture`.
  Result: test profile compiled in 33s; **1 passed, 0 failed**.
- This is guard-level regression, not live package/category database or route tests. Skills
  catalog fallback declarations/mutations, archive/artifact ownership, featured shelves,
  app-side skills reads, generated SDK and admin UI integration remain open.

### Continuation: Appstore application download profile scope

- Found a concrete management-write leak in
  `sdkwork-appstore-repository-sqlx/src/repository/listing_repository.rs`:
  `find_app_download_profile` filtered only `tenant_id` + `app_id`, and
  `upsert_app_download_profile` updated the `(tenant_id, app_id)` conflict row without an
  organization predicate. A same-tenant operator in another organization could resolve the
  profile through the repository and overwrite its scan targets.
- The read now binds `tenant_id AND organization_id AND app_id`. The upsert's
  `ON CONFLICT ... DO UPDATE` carries
  `WHERE appstore_application_download_profile.organization_id = EXCLUDED.organization_id`;
  zero affected rows (including a conflicting foreign-organization row) returns typed
  `PermissionDenied` rather than silently succeeding. No schema change was made: the
  existing unique key remains `(tenant_id, app_id)` because an application key is already
  tenant-owned; a mismatched legacy profile must not be hijacked to a new organization.
- `cargo check -p sdkwork-appstore-repository-sqlx --lib` passed after resolving missing
  cached `cc` dependency online (55s). Existing SQLite download-profile tests were not
  rerun and no new same-tenant cross-organization test was added in this sub-step; that is
  the next required verification for this fix. Publisher/library/market/catalog routes,
  SDK and frontend remain open.
- Added and ran the direct same-tenant cross-organization regression in
  `tests/backend_admin_download_profile.rs`. The whole file passed **8 tests, 0 failed**:
  owner organization write/read works; a foreign organization's repository read returns
  `None`; forcing an upsert of the same app with the foreign organization returns
  `PermissionDenied`; the original QR URL and owning organization remain unchanged.
  Command used the SQLite baseline fixture and
  `cargo test -p sdkwork-appstore-repository-sqlx --test backend_admin_download_profile --offline --target-dir /tmp/sdkwork-appstore-scope-final`.
- Continued the same repository audit and fixed two additional cross-organization
  application lookups: `find_app_distribution` now binds `id + tenant_id + organization_id`;
  `find_app_by_key` binds `tenant_id + organization_id + app_key`. The organization-scoped
  regression also asserts same-tenant `org-2` cannot resolve `org-1`'s distribution or app
  key. The test file was rebuilt in 34.21s and passed **8 tests, 0 failed** again. Other
  listing/release/moderation/publisher/library/market/catalog query sites, route-level
  tests, generated SDKs and console work remain open.
- Further tightened `find_listing_by_app_id`, used by the publisher listing-create path,
  from tenant + app id to tenant + organization + app id. Another organization can no
  longer trigger an `AlreadyExists` result or occupy the app-id check for a foreign
  listing. `find_listing_by_slug` intentionally remains the separately authorized public
  storefront lookup and was not changed. Repository `cargo check` passed in 15.89s after
  this lookup change; no direct app-id listing-create cross-organization test was added.
- `find_listings_by_publisher` was also tenant-only in both cursor branches; an operator
  with admin scope bypasses the service publisher-membership check and could list a
  publisher's same-tenant records from another organization. Both branches now bind
  `tenant_id` and `organization_id` before publisher predicate, with matching bind order.
  Repository `cargo check` passed (16.55s). Direct cross-organization publisher-list
  regression and remaining repository/route coverage still open.
- `find_publisher_member_role` likewise matched publisher ownership/membership only by
  tenant + publisher + user. A user who still has a tenant-level binding for `org-1`'s
  publisher could pass that check while the request is scoped to `org-2`. Both UNION
  branches (publisher owner and active member) now bind the request `organization_id`
  with matching bind order. Repository `cargo check` passed (33.59s). No direct
  cross-organization membership regression was added; identity/role tests in the Appstore
  SQLite suite remain required before module sign-off.
- Added and ran
  `publisher_membership_and_publisher_listings_require_the_active_organization` in
  `tests/listing_role_visibility.rs`. It proved the owner membership and one seeded listing
  are visible in organization `0`, while the same owner identity with an `other-org`
  request context gets no membership, an empty publisher listing, and `None` for the
  organization-bound app-id lookup. The SQLite test passed (**1 passed, 0 failed**);
  compiled test profile in 37.04s. This covers owner branch and relevant queries; active
  member branch, cursor branch mutation tests, all listing child resources, routes, SDK
  and console acceptance remain open.
- Extended the SQLite regression with an active `admin` member row. In owning organization
  `0`, both `find_publisher_member_role` and catalog `find_publisher_id_by_member` resolve
  the publisher; with `other-org`, both return `None`. Recompiled and ran the same test in
  20.67s: **1 passed, 0 failed**. Cursor pagination branch and downstream service/route
  behavior remain open.
- Added the cursor branch regression in the same test: after seeding a second listing in
  the owning lane, `find_listings_by_publisher(..., Some("org-listing"), 20)` returns exactly
  `org-listing-2`; the same cursor under `other-org` returns an empty page. Recomputed test
  profile in 23.43s, **1 passed, 0 failed**. This closes direct query coverage for the
  three recently fixed Appstore lookups, not full Appstore route/service acceptance.
- Closed an admin write gate in `sdkwork-appstore-listing-service/src/service/listing_service.rs`:
  `ensure_listing_publisher_access` returned `Ok(())` for any holder of
  `appstore.listings.admin` without checking the listing's organization. It now returns
  `NotFound` when an organization-scoped admin addresses a listing from another
  organization, before publisher-member fallback. Public storefront reads do not use this
  mutation gate and remain unchanged. `cargo check -p sdkwork-appstore-listing-service --lib`
  passed (25.79s); after the gate change the full
  `listing_role_visibility` SQLite test file passed **7 tests, 0 failed** (15.73s).
  A dedicated admin-other-organization mutation assertion is still needed; the service
  has not been signed off across all listing child resources or routes.
- `update_listing_role_grants` was found to be an independent admin write path that did
  not use that gate. The service now rejects a listing whose organization differs from the
  verified request organization with `NotFound`; the repository transaction's listing
  update binds `tenant_id + organization_id + id + version`. The grant rows remain keyed
  by the tenant-owned listing id, but are only replaced inside that scoped transaction.
  The extended SQLite test now performs an owning-organization grant update (version 2),
  attempts a foreign-organization replacement (denied with `NotFound`), and confirms the
  stored roles remain `org_finance`, not `org_admin`. Rebuilt/ran in 22.18s: **1 passed,
  0 failed**.
- Tenant-only policy gap: `appstore_listing_visibility_policy` is stored by tenant and has
  no organization column, yet `retrieve_visibility_policy` and
  `update_visibility_policy` let a positive-organization admin read/modify it. Both now
  require the tenant-global sentinel (`organization_id == "0"`); positive organization
  requests receive `PermissionDenied` rather than treating a tenant-shared switch as their
  own resource policy. Tenant login (`0`) behavior and permission requirement are unchanged.
  Extended the SQLite regression to assert positive organization read and update are denied.
  Rebuilt/ran the whole role-visibility file: **7 passed, 0 failed** (14.39s). Broader
  visibility-policy HTTP mapping, SDK and console behavior remain to be checked.
- Publisher service repository audit found four more member queries bound only by tenant
  (plus publisher/user): `find_publisher_by_member` (JOIN now requires publisher and member
  rows to share organization, and binds the request organization on both),
  `find_members_by_publisher` cursor and non-cursor branches, and `find_member_by_user`.
  All now bind `organization_id` with matching bind order. This matters even after the
  listing/catalog lookups were fixed because the publisher service has its own repository
  implementation and identity surface. `cargo check -p sdkwork-appstore-repository-sqlx --lib`
  passed in 15.60s. Direct publisher-service SQLite regressions for these four queries were
  not added in this sub-step; that remains required.
- Extended the SQLite test with the real `SqlxPublisherRepository`: owning organization
  `0` resolves the publisher by member, lists the member with and without cursor, and finds
  the member by user; `other-org` returns `None`/empty for all four query branches. Test
  rebuilt in 24.71s, **1 passed, 0 failed**. This closes direct query coverage for those
  four changes, not the complete publisher service/HTTP surface.
- Continued into `catalog_repository.rs`: `find_publisher_id_by_owner` and
  `find_publisher_id_by_member` also resolved a publisher by tenant + user without the
  requesting organization. Both now bind the exact organization; the member JOIN also
  requires publisher and member rows to share `organization_id`, preventing a stale
  cross-organization grant from resolving a publisher. Extended the same SQLite test to
  assert the catalog owner lookup returns the publisher only in owning organization `0`
  and `None` under `other-org`; rebuilt in 28.58s, **1 passed, 0 failed**. Active-member
  reverse lookup and broader catalog/service/route paths remain untested.
- After those operation-level checks, no production release claim is justified. A shared
  read projection alone is not completion across all six repositories.
- MCP grant-replacement live completion: added
  `server_visibility_grants_are_replaced_with_the_same_organization_transaction`.
  Seed org-0 server id104 and stale grant `stale_role`; fetch real record, set
  `org_finance/org_admin`, repository `upsert_server`; reread roles normalize to
  `org_admin/org_finance`, stale grant gone, `role_restricted=true`. Then clear roles and
  upsert: role count 0 and `role_restricted=false`. This exercises the new grant
  DELETE/INSERT EXISTS organization guards on PostgreSQL. Full
  `admin_list_default_order_live` file passed **5 tests, 0 failed**; temporary PostgreSQL
  stopped cleanly. The foreign-organization failure branch of the private grant
  replacement is unreachable through public upsert without violating server primary
  key/conflict semantics and remains defense-in-depth without a directly invocable test.
- Agents nested resource audit found `list_provider_bindings` was tenant/agent-only:
  HTTP `execute_list_provider_bindings` built `ProviderBindingListQuery::for_agent`
  without organization, and application validation loaded parent via unscoped
  `repository.get`. Added optional `ProviderBindingListQuery.organization_id` with
  `with_organization`, handler now parses the verified scope organization and passes it;
  application list validates parent using `load_agent_record_in_scope` (scoped repository
  `get_in_organization`, plus deleted check using existing behavior). Internal callers of
  `for_agent` retain `None` for compatibility. First compile caught a misplaced scope
  variable in adjacent composition-slot list; corrected placement. Final
  `cargo check -p sdkwork-intelligence-agents-service --lib --offline` passed in 1m05s.
  Provider-binding create/update/delete/get routes remain to audit; no direct scoped
  provider-binding list test was added.
- Verification after provider-binding parent scope change: recompiled/ran existing
  `application::agent_ownership_tests::scoped_agent_operations_never_cross_the_organization_lane`
  (Agents service lib test target): **1 passed, 0 failed**, test profile compiled 2m23s
  (574 filtered). This confirms the reused scoped Agent-load/CRUD lane, not a direct seeded
  provider-binding list response test. Provider-binding create/update/delete/get remain
  un-audited and may still need explicit parent-scope validation.
- Follow-up backend Provider binding writes: added HTTP helper
  `ensure_agent_in_request_organization` which converts the verified scope + path agent id
  to `GetAgentCommand` and calls `service.get_agent_in_organization` before entering the
  unscoped add/activate command. Wired only to `backend_add_provider_binding` and
  `backend_activate_provider_binding`; app add/activate deliberately unchanged because
  app callers may be permitted to bind publicly readable agents, and changing that surface
  requires explicit contract validation. `cargo check -p sdkwork-intelligence-agents-service
  --lib --offline` passed in 1m26s. Backend add/activate now have a parent preflight but
  no direct handler test was added for cross-org rejection; underlying service/repo methods
  remain unscoped for other/internal callers, and no backend update/delete Provider routes
  were found in the inspected HTTP handler list.
- Added direct HTTP regression
  `http::tests::backend_provider_binding_add_rejects_a_foreign_organization_agent`:
  shared in-memory state, owner context org0 creates `agent.binding.owner`, then the same
  authorized subject with `with_organization_id("42")` POSTs backend provider binding add.
  Final result **1 passed, 0 failed**, test profile compiled 1m56s. Initial version used a
  different subject/user and got policy 403 before reaching the new parent guard; changed
  to the same authorized subject with only organization altered, then the expected scoped
  parent rejection returned 404. This directly verifies backend add rejection; activate
  shares the preflight but has no separate direct handler regression yet.
- Added direct HTTP regression
  `http::tests::backend_provider_binding_activate_rejects_a_foreign_organization_agent`:
  owner org0 creates agent `agent.binding.activate` and app provider binding `binding.codex`;
  same authorized subject with organization42 POSTs the backend activate route with
  `requestedAt`. Response is `404` (parent scope preflight), before the unscoped activate
  command. Final run **1 passed, 0 failed**, test target compiled 2m05s. Backend add and
  activate now both have direct HTTP cross-organization denial evidence.
- Added direct HTTP regression
  `http::tests::backend_provider_binding_list_rejects_a_foreign_organization_agent`:
  owner org0 creates agent `agent.binding.list` and app provider binding; same authorized
  subject with organization42 GETs backend provider bindings list. Result `404`, directly
  verifying scoped parent lookup introduced for this list. Final run **1 passed, 0 failed**,
  test target compiled 2m35s. All three inspected backend provider-binding routes
  (list/add/activate) now have direct cross-organization HTTP denial evidence.
- Full Agents service lib test run after all scope changes:
  `cargo test -p sdkwork-intelligence-agents-service --lib --offline --target-dir /tmp/sdkwork-agents-scope-final`
  exited 101: **547 passed, 31 failed, 0 ignored**, tests ran 20.99s. The three new
  provider-binding HTTP regressions are not in the failure list. Failures are in
  `provider_session_sync::tests` (22), http model/runtime tests (7),
  `runtime_facade_bridge::tests` (2), and `toolkit::tests::approval_gated...` (1), spanning
  session sync, model configuration/platform model, runtime facade, toolkit approval and
  runtime create status. These are separate from the touched provider-binding paths but
  full suite must be triaged by owners; do not claim Agents lib green. Targeted scope tests
  remain green.
- Triaged actual panic bodies from that full run: representative failures report
  `codex provider is not enabled in this build (enable the codex-provider feature to integrate it)`
  and HTTP `40001 unsupported engineId "codex"` / `400 instead of 200/201` on codex tests;
  session-sync cases panic at `engine default model` because that provider is absent. Thus
  the 31 failures are explained by the lib test command being compiled without the
  `codex-provider` feature, not by the organization-scope changes or the three new
  provider-binding tests. A feature-enabled full run has not been executed, so the suite
  is still not recorded green; targeted tests without that dependency pass.
- Attempted correctly configured feature run:
  `cargo test -p sdkwork-intelligence-agents-service --lib --features codex-test ...`.
  Offline attempt could not download newly required `Inflector v0.11.4`; online attempt
  downloaded and compiled dependencies but then failed in external
  `sdkwork-kernel/external/codex/codex-rs/network-proxy`, with 25 Rust compile errors
  (e.g. `OpaqueError::from_boxed` absent in resolved `rama-error 0.3.0`, plus E0053/
  E0277/E0432/E0433/E0599). Cargo exited 101 before running Agents tests. This is an
  external codex test-feature dependency/API compatibility block, not the scoped Agents
  changes; the feature-enabled full suite remains unexecuted. No manifest or vendored
  Codex source was modified.
- Follow-up hygiene check after the online feature run: `git status --short` for Agents
  root/workspace manifests and service manifest, and `git diff --stat` for `Cargo.lock` +
  both manifests, produced no output. The dependency download/build attempt did not leave
  a Cargo.lock or manifest modification in the workspace.
- Agents composition-slot list audit found the same tenant/agent-only gap:
  `backend_list_composition_slots` shared an execute path with App and application
  `list_composition_slots` used unscoped `repository.get`. Added optional
  `CompositionSlotListQuery.organization_id` + `with_organization`, made application parent
  validation call `load_agent_record_in_scope`, and extended the shared execute helper with
  `Option<u64>`. App handler passes `None` to preserve its existing public-agent readable
  semantics after `ensure_app_agent_readable`; backend handler passes its verified
  organization, so scoped parent lookup rejects foreign agents. `cargo check ... --lib
  --offline` passed 1m05s. Added direct HTTP test
  `http::tests::backend_composition_slot_list_rejects_a_foreign_organization_agent`
  (same authorized subject, org42 reading org0 agent slots): **1 passed, 0 failed**, test
  profile compiled 2m01s. Other composition-slot operations (create/get/update/delete)
  remain unscoped/unaudited, and App public-agent readable behavior was intentionally not
  redefined.
- Extended backend composition-slot protection: `backend_create_composition_slot`,
  `backend_get_composition_slot`, `backend_update_composition_slot`, and
  `backend_delete_composition_slot` now call the existing
  `ensure_agent_in_request_organization` on the path agent before entering their
  unscoped/shared execute commands. App composition handlers are unchanged. Recompiled
  `cargo check -p sdkwork-intelligence-agents-service --lib --offline`: exit 0 in 1m02s.
  Thus all five backend composition-slot list/create/get/update/delete handlers now
  preflight a verified scoped parent Agent at the HTTP boundary. Only list has a direct
  foreign-org HTTP regression; the other four have compile evidence but no dedicated
  rejection test. Application/repository child operations remain unscoped for internal
  callers.
- Added direct HTTP regression
  `http::tests::backend_composition_slot_create_rejects_a_foreign_organization_agent`
  using the valid slot body from existing tests. First run **FAILED** with actual `201`
  vs expected `404`, revealing that the similar-context patch had put the create preflight
  in `app_create_composition_slot`, while backend create remained unprotected. Restored the
  App create handler to its original inline RequestScope/no-preflight behavior and moved
  the preflight to `backend_create_composition_slot` (get/update/delete were already in
  correct backend locations). Re-run: **1 passed, 0 failed**, test target compiled 1m40s.
  Important evidence that compile alone had missed the handler-placement defect; backend
  composition list/create now both have direct cross-organization 404 tests.
- Added direct HTTP regression
  `http::tests::backend_composition_slot_get_rejects_a_foreign_organization_agent`:
  owner org0 creates agent `agent.composition.get` and a real slot through App, foreign
  same-subject org42 GETs backend slot `slot.skill.primary`. Result **1 passed, 0 failed**,
  test target compiled 1m31s, response 404. Backend composition-slot list/create/get now
  each have direct cross-organization HTTP denial evidence; update/delete still rely on
  the compile-verified HTTP preflight without dedicated tests.
- Added combined regression
  `backend_composition_slot_update_and_delete_reject_a_foreign_organization_agent`:
  owner org0 creates agent `agent.composition.mutate` and real slot through App; foreign
  same-subject org42 PATCHes valid `{requestedAt, priority:20}` and DELETEs the same slot,
  both responses 404. Final correct-filter run **1 passed, 0 failed**, 41.29s compile,
  581 filtered. Two earlier runs reported 0 tests because the filter misspelled `rejects`
  while the test name has `...update_and_delete_reject...`; zero-test runs were not counted
  as evidence. Backend composition-slot list/create/get/update/delete now all five have
  direct cross-organization HTTP denial evidence.
- Consolidated verification ran the `foreign_organization_agent` filter over Agents
  service lib: **7 passed, 0 failed**, test target compiled 1m05s, 575 filtered. All seven
  new cases ran together: provider-binding list/add/activate; composition-slot
  list/create/get and update+delete combined. This avoids treating individually copied
  test logs as the only evidence for the current set.
- Agents audit-event list audit found a stronger gap: `backend_list_agent_audit_events`
  built `AuditEventListQuery::for_agent(tenant, agent)` without organization and
  application `list_agent_audit_events` only authorized the action then directly called
  `audit_sink.list_events` with no parent Agent existence/scope check. Added optional
  `AuditEventListQuery.organization_id` + `with_organization`; backend handler passes
  verified organization; application now, when organization is present, loads parent via
  `load_agent_record_in_scope` and returns NotFound for foreign/missing/deleted parent
  before reading events. Internal `None` callers keep compatibility. Compile passed 1m07s.
  Added direct HTTP regression
  `backend_agent_audit_events_reject_a_foreign_organization_agent`: owner org0 creates
  agent `agent.audit.owner`; same authorized subject org42 GETs backend audit_events list;
  previously would return 200 empty list, now **1 passed, 0 failed**, test compiled 2m08s,
  response 404. App audit callers (if any) not revalidated.
- Consolidated foreign-org HTTP regression rerun after adding audit event case:
  `foreign_organization_agent` filter ran **8 passed, 0 failed**, test target compiled
  52.17s, 575 filtered. Includes provider-binding list/add/activate, composition-slot
  list/create/get/update+delete, and agent audit events.
- Remaining Agents application parent-lookup scan (grep for `.get(command[.query].tenant_id,
  ...agent_id)`): 13 hits mapped to create_agent, provider add/activate,
  describe toolkit, preview response, prompt optimization, create agent call, composition-slot
  create, workspace-default lookups, another workspace/project lookup, task create, and
  execute_turn_internal. Workspace defaults/task create/turn paths manually compare the
  fetched record's organization_id with command.organization_id after lookup. Provider
  add/activate and composition-slot create remain tenant+agent-only inside service methods
  (backend HTTP preflight covers the audited routes; App/internal calls retain old
  semantics). App toolkit/preview/prompt/call behavior was not tightened or revalidated.
  This is the next concrete audit/refactor queue.
- Follow-up grep for `ListAgentAuditEventsCommand` confirms only one production command
  construction in `http.rs` (`backend_list_agent_audit_events`); there is no App-side
  alternate audit list handler or unscoped HTTP constructor. The scoped parent fix covers
  that sole handler. Struct imports/command definition are the only other matches.
- Post-live formatting pass for the expanded MCP live test file: `rustfmt --check` found
  line wrapping; formatted only that file with rustfmt edition 2021, then both
  `rustfmt --check` and diff-check passed and `cargo test ... --no-run` compiled in 8.29s.
  Formatting-only after the recorded live run; live tests not rerun after formatting.
- Final complete MCP SQL repository test run after all added live regressions:
  `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --offline --target-dir /tmp/sdkwork-mcp-scope-final`
  against disposable `sdkwork_ai_test`: exit 0. **29 lib + 5 admin-live + 1 server-page
  + 1 summary + 2 visibility-policy = 38 passed, 0 failed**; doc-tests 0. The five
  admin-live tests include connector/tool/resource+prompt foreign-org conflict denials,
  same-org visibility grant replacement/clear, and existing ordering. PostgreSQL stopped
  cleanly afterward.
- Complete Appstore SQLx repository test run after all organization-scope changes:
  `cargo test -p sdkwork-appstore-repository-sqlx --tests --offline --target-dir /tmp/sdkwork-appstore-scope-final`
  exited 0 with **116 passed, 0 failed** across lib + 12 integration test files.
  File counts: lib11, app_api_visibility11, backend_admin_download_profile8,
  backend_admin_operator_lifecycle15, backend_admin_release_reads12, default_list_order9,
  entitlement_integration3, expert_catalog_integration7, integration_test24,
  listing_role_visibility7, user_store_owner_scope4, web_stores_integration5.
  This is substantial repository/SQLite coverage but still not Appstore HTTP/SDK/console
  acceptance or every service crate's route behavior.
- Complete Skills SQL repository test run:
  `cargo test -p sdkwork-intelligence-skills-repository-sqlx --tests --offline --target-dir /tmp/sdkwork-skills-scope-final`
  exited 0 with **35 passed, 0 failed** (lib 33 including postgres repository contract,
  package summary aggregation/filter/scope and SQL int64 conversion/catalog snapshot tests;
  artifact source migration check 1; artifact upload integrity migration check 1).
  This was a no-external-DB run as provided by the crate and validates existing SQL/migration
  behavior, not newly added organization-specific skills live routes. Those remain open.
- Complete Plugin SQL repository test run:
  `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --tests --offline --target-dir /tmp/sdkwork-plugins-scope-final`
  exited 0 with **36 passed, 0 failed** (lib 22, admin list ordering 2, admin plugin
  summary 1, seed/migration checks 11). Coverage includes repository contracts,
  seed idempotency, installation snapshots, curated shelves by scope, role-policy audience,
  catalog snapshot loader, migration idempotency. This existing SQL/migration suite does
  not supply dedicated new foreign-organization list/installation route tests; plugin
  HTTP/UI/SDK acceptance remains open.
- Knowledgebase SQL repository broad run:
  `cargo test -p sdkwork-intelligence-knowledgebase-repository-sqlx --tests --offline --target-dir /tmp/sdkwork-kb-scope-final`
  exited 101 at `tests/migration_manifest.rs::runtime_sql_value_bindings_are_generated_by_database_dialect`:
  `postgres_import_stores.rs` must use `SqlTimestampDialect::sql_json_expr` instead of
  hard-coded PostgreSQL JSONB casts. In that migration_manifest binary 26 passed, 1 failed.
  This is an existing generated-dialect/migration contract failure surfaced by the broad
  run, unrelated to the request-scope helper edits; cargo stopped at the failed target so
  remaining test binaries were not reported by this invocation. The repository `--lib`
  tests were then run separately: **33 passed, 0 failed**. Do not claim the full KB repo
  suite green; the hard-coded cast contract needs owner triage/fix.
- Follow-up KB migration dialect fix: in
  `postgres_import_stores.rs::update_provider_sync_metadata`, replaced the sole
  hard-coded `CAST($5 AS JSONB)` with
  `self.timestamp_dialect.sql_json_expr("$5")` interpolated into the UPDATE. Binds,
  tenant/organization/status WHERE predicates, and return shape unchanged. The previously
  failing `migration_manifest` file then passed **27 passed, 0 failed**. Re-running the
  complete repository `--tests` advanced to an independent baseline-parity failure in
  `sqlite_fixture_parity.rs` (4 passed, 2 failed): SQLite fixture is missing PostgreSQL
  table `kb_provider_default` and functional indexes
  `uk_kb_provider_default_scope`, `uk_kb_provider_default_uuid`. Those migration/fixture
  assets were not altered here; full KB repository tests remain not green pending owner
  alignment.

#### Follow-up after user requested remaining blockers be handled (new goal rounds)

- Added the missing SQLite fixture migration
  `tests/fixtures/database/sqlite/migrations/202612170001_provider_default.up.sql` mirroring
  PostgreSQL `0010_provider_default.up.sql`: `kb_provider_default` 13 columns, tenant/org
  and status checks, composite credential-reference FK, `uk_kb_provider_default_uuid`
  and partial unique `uk_kb_provider_default_scope` for `status = 1`. Only the test
  fixture changed; production PostgreSQL migration/baseline untouched.
- `sqlite_fixture_parity` now passes **6 passed, 0 failed** (was 4 passed, 2 failed).
- Full KB SQL repository `--tests` now exits 0: **14 test binaries, 108 passed, 0 failed,
  1 intentionally ignored** (destructive exclusive PostgreSQL audit-persistence test).
  This supersedes the earlier KB full-suite failure entries above; KB SQL repo suite is
  green under its declared offline run, while live/destructive tests and broader app/HTTP
  acceptance remain separate.

#### Agents explicit service organization methods (follow-up)

- Added private `AgentApplicationService::ensure_agent_exists_in_scope(tenant,
  Option<organization>, agent)` using `load_agent_record_in_scope`; when organization is
  present it rejects missing/deleted parent, and `None` retains the legacy unscoped lookup.
- Added public `add_provider_binding_in_organization` and
  `activate_provider_binding_in_organization`; existing public unscoped methods now
  delegate to private `_in_scope(..., None)` implementations. Backend provider-binding
  add/activate handlers now call the explicit-organization methods via shared execute
  parameters (`Some(org)` for backend; App retains `None`). Existing HTTP preflight also
  remains as early denial.
- `create_composition_slot` now uses the explicit `command.organization_id` it already
  carried with the same scoped parent helper. A similar-context patch initially hit
  `create_preview_response` (compile error: that command has no organization field); this
  was detected by compiler, restored exactly, and reapplied to the intended function.
- Verification: `cargo check -p sdkwork-intelligence-agents-service --lib --offline`
  passed in 55.50s; reran all `foreign_organization_agent` HTTP tests: **8 passed,
  0 failed**, 575 filtered, 1m25s compile. App/internal behavior remains explicit opt-in
  (None) except composition create now enforces its existing command organization.

#### Follow-up blocker handling (user requested remaining issues be processed)

**Knowledgebase fixture parity fixed**
- Added SQLite fixture migration `202612170001_provider_default.up.sql` mirroring
  PostgreSQL table/index definitions. `sqlite_fixture_parity`: 6 passed, 0 failed (was
  4/2). Full KB SQL repository `--tests` then passed: 14 binaries, 108 passed, 0 failed,
  1 ignored (destructive exclusive Postgres test).

**Agents service internal organization contract improved**
- Added optional-organization helper `ensure_agent_exists_in_scope`; provider binding add
  and activate now expose `*_in_organization` methods and backend HTTP routes use them;
  App routes retain unscoped entry intentionally. `create_composition_slot` now uses its
  existing explicit `command.organization_id` for scoped parent validation. Existing 8
  `foreign_organization_agent` HTTP regressions still pass after these changes.

**PC failing tests and visual contracts fixed**
- Agents page UI test fake was missing new `retrieveAgentSummary`; added consistent summary
  fixture -> file 9/9 passed.
- Experts page suite real fixes in shared `@sdkwork/agents-pc-agent-selector` dependency:
  single-select radios now replace the selected member (were disabled/blocked by multi cap);
  localized `{name}` remove-label templates are substituted instead of appended twice.
  Experts page: replaced `event.currentTarget.checked` delayed read inside state updater
  with synchronously captured boolean (React currentTarget is null after event); added
  stable `aria-label` for New shelf/Select experts buttons; updated stale test wording and
  stale DOM interactions; Experts page now 42/42 passed, legacy featured page 4/4 passed.
- Visual contracts: raised two Appstore download functional font declarations from 10px to
  11px; removed obsolete Experts shelf-card contract case (card view intentionally gone);
  changed Team Seats filter fields to horizontal `.ea-select-field` and added shell style;
  gave eight subscription multi-column tables distinct family classes with shared-scale
  widths (520/620/700). Three visual contract files now 28/28 passed.
- Final PC `pnpm test`: Node contracts **791/791 passed**, Vitest **62 files, 803/803
  passed** (177.47s). PC typecheck after changes: 25 projects, **own=0** (external=459
  sibling-owned). Earlier sole full-run IAM debounce timeout passed 59/59 in isolation and
  full rerun.
- Shared `@sdkwork/agents-pc-agent-selector` package after the two component fixes:
  own typecheck exit 0; package test exit 0 with 2/2 contract tests passed.

**Dependency blocker still external**
- `codex-test` needs `Inflector` online; after download build fails inside read-only
  `sdkwork-kernel/external/codex/codex-rs/network-proxy` against pinned rama 0.3.0
  (25 Rust API errors). crates.io has no rama-error 0.3.1; latest is 0.5.0. No vendored
  Codex or manifest modified by this handling. Full feature-enabled Agents suite remains
  unexecuted; this external compatibility upgrade needs owner decision/review.

**Remaining static audit additions**
- Production Rust `organization_id: None` scan: Skills 0; Plugins 0; MCP 0; Appstore
  matches only tenant-scoped/public anonymous contexts (protected context projects verified
  principal organization) and tests; KB has hosted-access explicit org builders plus
  default-None service/group constructors still requiring per-path audit. Thus "un-audited
  paths" are reduced, not eliminated; no claim of six-module completion.

#### KB generic space service default-None closure

- Follow-up found `group_space.rs::space_service(scope)` built `KnowledgeSpaceService::new`
  and set drive/wiki/access control but omitted `.with_organization_id(scope.organization_id)`.
  That generic space service is used by group reservation initialization/activation and
  other operations; its optional organization was therefore falling back to store-bound
  deployment lane. Added `.with_organization_id(scope.organization_id)`.
- Re-scan: all production `KnowledgeSpaceService::new` call sites now immediately chain
  `.with_organization_id(...)` (hosted_access 5 + group_space); remaining default-None
  constructors are tests/direct generic service use. `KnowledgeGroupKnowledgeSpaceService`
  workers were not modified and their group binding scope behavior remains distinct.
- Verification: `cargo test -p sdkwork-intelligence-knowledgebase-service --lib --offline
  --target-dir /tmp/sdkwork-kb-scope-final` passed **198 passed, 0 failed**, including 5
  `group_space::tests` cases (owner/admin ensure, bounded snapshot, archive retry/cleanup,
  trusted-IM actor checks). Existing group tests do not directly assert the builder's
  organization field, so this is compile + suite regression evidence for the added scope
  binding, not a dedicated cross-organization group lifecycle live test.
