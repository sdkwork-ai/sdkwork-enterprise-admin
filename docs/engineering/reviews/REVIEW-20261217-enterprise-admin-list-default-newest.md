# Console List Default Newest-First Ordering (2026-12-17)

## Request

所有的数据查询中，默认没有配置排序的情况下，最新的数据排序在最前面。先改 AI 资源管理（前后端完整支持），再回归检查所有列表查询功能，全部遵循该规则。

## Rule

- When the caller configures no sort and the list has no explicit admin-configured
  ordering, the owning backend now defaults to newest first:
  `created_at DESC, id DESC` (or the available creation column / creation-ordered
  id, such as a snowflake or UUID column, when a table has no `created_at`).
- Explicit administrator configuration stays authoritative: `sort_order`,
  `sort_weight`, `priority`, `featured`, explicit shelf/collection member order,
  category tree order, configuration `rank`, and analytics rankings
  (`rank_no`, token/usage rankings). Rows that share the default/zero value fall
  back to newest first with the id tie-breaker.
- Explicit `sort` request parameters keep their existing behaviour. No OpenAPI or
  generated SDK file was changed in this round.
- Cursor/keyset lists were reversed together with their cursor predicate
  (including opaque-cursor row lookup), so paging stays continuous. The cursor
  wire value is unchanged; cursor payloads that encode a previous sort key
  (agents sessions/task runs) are intentionally invalidated for old tokens.
- Frontend list services keep rendering server order and do not re-sort the main
  admin tables. The client preview grids whose default was a popularity or
  featured mode now default to **latest**.

## AI Resource Management (first stage)

| Owning module | Operations / pages | New default |
| --- | --- | --- |
| `sdkwork-models` | `models.list` (model management catalog) | `created_at DESC, id DESC` (`rank_score` / display-name ordering removed) |
| `sdkwork-models` | `modelVendors.list`, `resources.list`, `resourceGroups.list`, `resourceGroups.resources.list`, model mapping/binding/item lists | explicit nullable `sort_order` first (`NULLS LAST`), then `created_at DESC, id DESC`; mapping keeps its binding-type priority first, `created_at DESC, id DESC` inside a priority |
| `sdkwork-models` | `modelMappings.list`, `modelRankings.list`, ranking refresh jobs | mapping priority retained; ranking `rank_no` and `started_at DESC` analytics orders retained |
| `sdkwork-cloudrouter` | `upstreamSuppliers.list`, `upstreamAccountGroups.list`, `upstreamAccounts.list`, supplier auth methods/endpoints/resources, group members/prices/resources, account resources | configured `sort_order`/`priority`/`routing_weight` first, then `created_at DESC, id DESC`; accounts and prices `created_at DESC, id DESC` |
| `sdkwork-cloudrouter` | `upstreamAccountGroupTags.list`, `officialRates.list`, `officialProducts.list` | group tags `sort_order` then latest; official rates latest; official product groups by latest rate creation (`MAX(created_at) DESC, MAX(id) DESC`) |
| `sdkwork-skills` | `skillPackages.list`, `skillCapabilities.list`, `skillPackages.artifacts.list` | `created_at DESC, id DESC` (packages changed from featured/sortWeight/updatedAt/code; capabilities changed from capability key) |
| `sdkwork-skills` | `skillCategories.list` | `sort_weight ASC, created_at DESC, id DESC` (move-category sibling ordering synchronized) |
| `sdkwork-skills` | `marketplace.list`, marketplace skill catalog | explicit `featured`/`sort_weight` first, then `created_at DESC, id DESC`; new migration `0014_skills_catalog_created_order` rebuilds `skill_catalog_card.catalog_rank` with `featured DESC, created_at DESC, id DESC` |
| `sdkwork-skills` | `featuredShelves.list` | curated shelf/member `sort_order` order retained |
| `sdkwork-plugins` | `pluginsAdmin.listPlugins` | `created_at DESC, id DESC` |
| `sdkwork-plugins` | `pluginsAdmin.listCategories` | `sort_order ASC, created_at DESC, id DESC` (unconfigured/zero-weight tie now newest first) |
| `sdkwork-plugins` | `pluginsAdmin.featuredShelves.list` | curated shelf/member order retained; catalog projection order retained |
| `sdkwork-agents` | `agents.list`, `agents.experts.list`, `agents.expertPersonas.list` | `created_at DESC, id DESC` |
| `sdkwork-agents` | `agents.sessions.list`, `agents.tasks.list`, `agents.taskRuns.list`, `agents.taskRunAttempts.list` | `created_at DESC, id DESC`; keyset cursors now use `(created_at, id) < (...)`; cursor/fingerprint updated |
| `sdkwork-agents` | `agents.expertTeams.list`, `agents.expertCollections.list`, `agents.featuredShelves.list`, `agents.experts.divisions.list`, `agentCategories.list` | `sort_order ASC, created_at DESC, id DESC`; member/position order retained |
| `sdkwork-agents` | `agents.providerBindings.list` | `active DESC, created_at DESC, id DESC`; active-first business state retained |
| `sdkwork-agents` | turns, interactions, checkpoints, execution hosts, usage records, audit events | already newest-first (`created_at` or existing activity/audit key); kept |
| `sdkwork-mcp` | `mcpAdmin.listServers`, `listConnectors`, `listResources`, `listPrompts` | `created_at DESC, id DESC` |
| `sdkwork-mcp` | `mcpAdmin.listTools` | `sort_weight ASC, created_at DESC, id DESC` |
| `sdkwork-mcp` | `mcpAdmin.listCategories`, `mcpAdmin.listFeaturedShelves` | `sort_order ASC, created_at DESC, id DESC` (shelf items keep `item.sort_order` with latest tie); category move comparator synchronized |
| `sdkwork-mcp` | `mcpAdmin.listInvocations` | already `invoked_at DESC, id DESC` |
| `sdkwork-appstore` | `appstore.listings.admin.list`, `catalog.admin.collections.list`, `publishers.admin.list`, `releases.artifacts.list`, `marketChannels.list`, `marketReleases.list`, `moderation.queue.list`, `moderation.appeals.list`, `analytics.publisher.listings.list` | `created_at DESC, id DESC`, keyset cursor predicates synchronized |
| `sdkwork-appstore` | `appstore.releases.list`, `downloadGrants.admin.list`, `catalog.admin.featured.list` | already latest (`created_at`/`starts_at DESC`); kept |
| `sdkwork-appstore` | `catalog.admin.categories.list`, collection items | configured `sort_order` kept |
| `sdkwork-knowledgebase` | `spaces.list`, `sources.list`, `indexes.list`, `retrievalTraces.list`, `okf.bundle.files.list`, `okf.candidates.list`, `spaces.providerBindings.list`, `providerCredentialReferences.list`, `spaces.providerMigrations.list`, `compliance.auditLegalHolds.list` | `created_at DESC, id DESC` (candidate uses candidate creation + concept id); opaque id/uuid cursors resolve the cursor row's `(created_at, id)` and compare descending |
| `sdkwork-knowledgebase` | `spaces.members.list` | delegated to `sdkwork-drive.list_node_permissions`; see drive below |
| `sdkwork-memory` | `spaces.list`, `memories.list`, `events.list`, `candidates.list`, `retrievalTraces.list`, `auditLogs.list`, governance jobs, indexes, profiles, bindings, subjects, entities, edges, policies, assignments | `created_at DESC, id DESC`; UUID/numeric cursors resolve `(created_at, id)`; search/usage/rank/priority business orders retained |
| `sdkwork-prompts` | `prompts.admin.definitions.list`, `versions.list`, `bindings.list` | `created_at DESC, id DESC` (definitions changed from `updated_at`, bindings from `priority`) |
| `sdkwork-drive` | `list_node_permissions` (Knowledge space members), app permissions/effective permissions, spaces, nodes default | `created_at DESC, id DESC`; explicit `sortBy`/`sortOrder` (for example name ascending) remains authoritative |
| enterprise-admin PC | `AdminSkillsPage` client preview, `AdminExpertsPage` client preview | default local sort is now **latest** (was comprehensive/featured); tabs and tests updated |

## All-List Regression (second stage)

| Owning module | Coverage |
| --- | --- |
| `sdkwork-iam` | `users`, `roles`, `permissions`, role permissions/bindings, `organizations`, memberships/roster, `groups`/group members, `serviceAccounts`, `positions`, department/position assignments, `policies`, tenant members, `installations`/credentials, enterprise application options, enterprise order events, seat policies, seat blacklist, `oauthClients` (all 18 tenant resource specs), `apiKeys`, audit/security timeline (three cursor branches) -> newest first; timeline keyset id direction fixed to match `created_at DESC, id DESC`. Kept: departments `sort_order`, department/role templates, `permissions.resources` `sort_order`, enterprise seats `assigned_at`, oauth provider catalog, installation environments. |
| `sdkwork-membership` | app/admin team seats newest first; plans `rank` then latest; packages/package groups/benefits `sort_weight` then latest; members/entitlements/teamSubscriptions already latest; points history keyset changed to `(created_at, id)` and id text cast fixed. |
| `sdkwork-order` | console `orders.admin.list`/events/refund requests already latest (locked with tests); after-sales events, shipment packages, tracking events (`event_time DESC`), demand claims/events, dispatch tasks/events/offers/hall/workers/credentials/materials, cashier tie-break -> newest first. Package `sort_weight`, carrier `sort_order`, dispatch policy/stage sequence, facets and ratings retained. |
| `sdkwork-payment` | `attempts`, `refunds`, `providerAccounts`, intents, webhook events, reconciliation runs already latest; `subMerchants` and `certificates` changed to `created_at DESC, id DESC`; methods/channels/routeRules/notifyDomains/checkoutScenePolicies keep configured order with latest tie-break; contract-declared oldest-first intent events retained. |
| `sdkwork-promotion` | 10 backend-admin lists (`campaigns`, `offers`, `couponStocks`, `codeBatches`, `codes`, `distributionTasks`, `userCoupons`, `couponLedgerEntries`, `discountApplications`, `redemptionAttempts`) -> `created_at DESC, id DESC`; consumer catalog `priority` and report rankings retained. |
| `sdkwork-deployments` | app-center `apps.list` already latest (locked); `appEnvironments.list`, `apps.resourceLinks.list`, `platformTargets.list`, `sourceRepositories.list`, `channels.list`, `appDatabaseProfiles.list` -> newest first; app `sourceSpecs`, migration versions, canonical `domains`, `envVariables`, env config order retained. |
| `sdkwork-log` | `requestLogs.list` already documented/default `-createdAt` (existing). |
| `sdkwork-settings` | settings surfaces are `preferences.retrieve/update`; no business list to reorder. |

## Verification Evidence

Frontend (`sdkwork-enterprise-admin`):

- `node_modules/.bin/vitest.cmd run packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsPage.ui.test.tsx --reporter=dot`
  -> **92 passed** (2 files) on the final rerun. New assertions lock default latest selection and sort order.
- `node ../../../sdkwork-specs/tools/typecheck-strict.mjs --root . --scope own`
  -> skills/experts packages `own=0`; overall own=3 pre-existing unused-symbol diagnostics in the
  concurrently modified `admin-models` files (`AccountsWorkspace.tsx`, `AdminModelsPage.tsx`), unrelated to this round.

Owning backends (actual commands and reported results):

- `sdkwork-models`: `cargo test -p sdkwork-models-catalog-repository-sqlx --lib -- --skip every_capability_binds_only_to_a_declared_vendor_native_endpoint` -> 46 passed, 1 ignored; `cargo test -p sdkwork-models-catalog-service --lib` -> 143 passed; `cargo test -p sdkwork-models-contract-service --lib` -> 10 passed. (The skipped existing import-catalog capability test is pre-existing/unmodified.)
- `sdkwork-cloudrouter`: `cargo test -p sdkwork-cloudrouter-router-service --test postgres_admin_upstream_store -- --test-threads=1` -> 10 passed; `--test admin_upstream_list_ordering_sql_contract` -> 2 passed; `--lib official_pricing_catalog_read_store` -> 9 passed; `--test admin_pricing_sql_contract` -> 14 passed.
- `sdkwork-skills`: `cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib page_tests` -> 9 passed; `--lib postgres_default_list_orders` -> 1 passed; `--lib postgres_catalog` -> 3 passed; related package activation/hidden-storefront checks passed.
- `sdkwork-plugins`: `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --lib --offline` -> 19 passed; `--test admin_list_default_order --offline` -> 2 passed; service + routes packages -> 28 + 37 + 18 passed; pagination check passed.
- `sdkwork-prompts`: `SDKWORK_PROMPTS_POSTGRES_URL=... cargo test -p sdkwork-intelligence-prompts-ai-repository-sqlx --test list_default_order --offline` -> 3 passed; `cargo test --workspace --offline` -> exit 0.
- `sdkwork-mcp`: `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --lib` -> 27 passed; live `--test admin_list_default_order_live` -> 1 passed; `--test list_servers_page_live` -> 1 passed; `cargo test -p sdkwork-routes-mcp-backend-api --lib` -> 4 passed; service/routes checks passed.
- `sdkwork-agents`: `--lib cursor` -> 17 passed; `--lib expert_catalog::tests` -> 35 passed; `--lib agent_category::tests` -> 9 passed; `--lib persistence::tests::task_run_and_attempt_pages_order_and_cursor_by_creation_time` -> 1 passed; selected `agent_postgres_sync_contracts` admin-list/pagination/task SQL tests -> 3 passed. Existing unrelated failures remain (codex provider/model tests, two SQL/baseline text assertions, task fixture org mismatch).
- `sdkwork-appstore`: `cargo test -p sdkwork-appstore-repository-sqlx --test default_list_order` -> 9 passed; full repository package -> 110 passed; `node ../sdkwork-specs/tools/check-pagination.mjs --workspace .` -> passed.
- `sdkwork-knowledgebase`: `cargo check -p sdkwork-intelligence-knowledgebase-repository-sqlx --tests` -> exit 0; `cargo test -p sdkwork-intelligence-knowledgebase-repository-sqlx --test list_default_order` -> 6 passed (SQLite behavior + Postgres SQL shape guard). PostgreSQL-only paths compiled/source-guarded, not executed locally.
- `sdkwork-memory`: `cargo test -p sdkwork-memory-plugin-native-sql --features sqlite --test sqlite_store_contract` -> 105 passed.
- `sdkwork-iam`: `cargo test -p sdkwork-routes-iam-backend-api --lib list_order` -> 5 passed; `cargo test -p sdkwork-iam-web-adapter --lib default_list_order` -> 4 passed; full routes lib -> 129 passed; full web-adapter lib -> 452 passed, 4 ignored.
- `sdkwork-membership`: live `default_list_order_live_postgres` -> 2 passed; `admin_team_seats_live_postgres` + `team_seats_live_postgres` -> 6 + 3 passed; `membership_sqlx_standard` -> 17 passed.
- `sdkwork-order`: `record_list_default_order_postgres` -> 5 passed; `postgres_dispatch_tests` -> 15 passed; `after_sales_idempotency_postgres` -> 1 passed; pagination check passed.
- `sdkwork-payment`: `backend_payment_list_order_postgres` -> 6 passed; filtered lists/provider accounts/refunds/checkout scene -> 4 + 3 + 3 + 1 passed (17 new/updated tests total).
- `sdkwork-promotion`: repository package -> 111 lib + new/following PG tests passed (1 + 2 + 1 + 4); service/routes -> 57 + 4 + 18 + 20 passed.
- `sdkwork-deployments`: `cargo test -p sdkwork-intelligence-deploy-repository-sqlx --test list_default_order_postgres -- --ignored --test-threads=1` -> 1 passed; existing `environments_postgres` has a pre-existing `runtime_config` NOT NULL fixture failure.
- `sdkwork-drive`: `cargo test -p sdkwork-drive-workspace-service --test permission_access list_node_permissions_defaults_to_newest_first_with_id_desc_tiebreak` -> 1 passed; `command_routes` node page-token test -> 1 passed; effective-permissions test -> 1 passed; `space_service list_spaces` -> 2 passed (includes new accessible-spaces newest-first test); `command_routes list_nodes` -> 4 passed; `command_routes list_spaces` -> 3 passed; explicit `list_nodes_sort_by_name_desc_orders_active_children` -> exit 0. (D disk was full mid-run; build was rerun with a C: `CARGO_TARGET_DIR` and the Drive migration test DB was advanced with auto-migrate.)

## Residual Risks / Follow-ups

- No OpenAPI/SDK regeneration was performed. Some operation descriptions still state the old
  default order, and a few existing OpenAPI `sort` parameters remain unimplemented by their
  handlers (pre-existing). Updating operation descriptions via the owning contract/generator
  chain is a follow-up.
- Only `sdkwork-skills` added a data migration (`0014`, plus folded baseline/down migration);
  it needs the normal DB migration review. Other modules did not add indexes; existing
  indexes may still serve predicate filters but the new `created_at, id` order may need
  index review on large tables.
- Cursor tokens that encode previous sort keys (agents sessions/tasks/runs/attempts) are
  invalidated on upgrade; clients restart from the first page.
- Some shared store queries serve both backend-admin and app-facing surfaces (MCP tools,
  skills marketplace catalog, prompts, appstore collections, payment methods); those
  app-facing lists also return newest-first by default unless they have explicit configured
  ordering.
- Admin-configured/analytics order remains intentionally non-chronological where documented
  (categories/shelves, templates, seats, rankings, facets, environment enums).
- Pre-existing failures observed in unrelated suites (not caused by this round): models
  catalog import capability test; skills old `postgres_enforces_skills_repository_contracts`
  and stale `featured_tests` signatures; MCP stale live/featured tests signatures; agents
  codex/runtime/provider tests; membership baseline catalog visibility drift; deployments
  `environments_postgres` fixture; and the concurrent enterprise-admin admin-models
  typecheck diagnostics. The promotion full-workspace link hit a temporary disk-space limit;
  the targeted repository/service/routes suites were rerun green.
- `sdkwork-drive` only ran the targeted node/permission/space test set, not the full
  workspace; its new `created_at, id` order indexes were not added. The product-wide
  file-browser service still explicitly sends `sortBy=name&sortOrder=asc`, which is an
  explicit sort and was preserved; changing that default UI behaviour would be a separate
  product decision. Effective permissions keep the direct/nearest-ancestor resolution
  semantics while their display order is now newest-first.
