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
