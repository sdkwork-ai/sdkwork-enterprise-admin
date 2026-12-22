# Plugin, expert, MCP and application category organization-scope regression

Date: 2026-12-22
Authority: repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.2), `IAM_SPEC.md` §5.1, `FRONTEND_SPEC.md` §6, and the enterprise console
page → module matrix.

Scope: category management of `/plugins`, `/experts`, `/connectors` (MCP), `/apps` and `/agents`,
following the `/skills` category fix. Each owning module resolves the login lane from the
verified credential; the console never sends tenant or organization selectors.

## Findings fixed

1. **`sdkwork-plugins` merged shared category tiers into organization reads.** Category page,
   list, catalog-list, single-row lookup and the resolved-category plugin visibility gate now
   bind `tenant_id = resolved tenant` and `organization_id = resolved scope` exactly
   (ORGANIZATION → positive organization id, TENANT → sentinel `0`). The `ai_plugin_category`
   read-only fallback declaration was removed from `specs/organization-global-fallback.json`;
   the featured-shelf fallback declaration is unchanged. The in-memory repository double
   mirrors the exact category scope.
2. **`sdkwork-mcp` merged shared category tiers and category labels across tiers.** Category
   admin/catalog pages, listings and `get_category` now bind the exact tenant + organization
   scope. Catalog-entry category labels join categories in the entry's own
   `(tenant_id, organization_id)` scope (both the paged statement and the snapshot fill, plus
   the by-key correlated lookup); no platform/tenant-global category label tier remains. The
   category fallback declaration was removed; the published-catalog-entry fallback declaration
   remains with its resources narrowed to `ai_mcp_catalog_entry`.
3. **`sdkwork-appstore` categories had no organization partition.** Migration
   `0015_appstore_category_organization_scope` adds `organization_id TEXT NOT NULL DEFAULT '0'`
   to `appstore_category` and `appstore_category_localization` and moves their unique keys to
   `(tenant_id, organization_id, category_code)` and
   `(tenant_id, organization_id, category_id, locale)`. The PostgreSQL and SQLite baselines were
   updated to the same end state. Catalog category reads/writes/localizations and category-code
   generation now bind the resolved scope (public reads default to `0`); listing category
   enrichment joins the category/localization in the listing's organization lane. The ADR
   `ADR-20261217-appstore-organization-scope` records the 2026-12-22 amendment.
4. **`sdkwork-agents` category and expert-division SQL was already exact-scope**, including
   expert counts and team category resolution. Its `specs/organization-global-fallback.json`
   still declared the removed expert-division fallback, so the stale declaration file was
   removed (no fallback remains and `check-tenant-isolation-sql` passes).
5. **The console still modelled shared read-only MCP categories and tenant-only copy.**
   `admin-connectors` drops `McpServerCategory.shared`, the viewer-scope argument and the
   read-only mutation guards; `admin-connectors` also stops receiving `{ tenantId, organizationId }`
   from the composition root. Plugin, connector, agent and appstore category copy now describes
   the current login scope (ORGANIZATION own organization data; TENANT tenant-global data).

## Page-by-page verdicts

| Page / capability | Verdict | Evidence |
| --- | --- | --- |
| `/plugins` 分类管理 (list/create/edit/delete/move/bulk) | LIVE, exact login scope | `sdkwork-plugins` category SQL exact tenant+organization; fallback declaration removed; plugin repo/service tests; console JS/UI tests |
| `/connectors` (MCP) 分类管理 | LIVE, exact login scope, all rows editable | `sdkwork-mcp` category SQL exact; label joins bound to entry scope; fallback declaration narrowed; console shared projection removed; connectors JS 35/UI 36 tests |
| `/experts` divisions / expert-team category assignment | LIVE, exact login scope (already exact, declaration removed) | `sdkwork-agents` `EXPERT_DIVISIONS_SQL` / `EXPERT_FILL_SQL` bind `tenant_id` + `organization_id`; category store exact; `check-tenant-isolation-sql` passes |
| `/agents` 分类管理 | LIVE, exact login scope (already exact, declaration removed) | `ai_agent_category` queries bind tenant+organization; console agents service 40/page 18 tests; copy updated |
| `/apps` 分类管理 / `/apps` listing category projection | LIVE, exact login scope | `sdkwork-appstore` migration 0015 + exact repository predicates; appstore repository + catalog service suite passed; console appstore service 15/UI 21 tests |
| Category options used by plugin/MCP/app/agent pickers | LIVE, same owning-module list reads | Exact-scope list operations above; no console-side scope filtering or fallback |

## Verification evidence

Run from the owning repository unless noted:

- `sdkwork-plugins`:
  - `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → ok
  - `cargo test -p sdkwork-intelligence-plugins-service -p sdkwork-intelligence-plugins-repository-sqlx --lib`
    → repository 23 passed + service 33 passed, 0 failed
  - `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --tests` → all passed
    (23 + 2 + 1 + 11 + 11)
- `sdkwork-mcp`:
  - `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → ok
  - `cargo test -p sdkwork-intelligence-mcp-repository-sqlx -p sdkwork-intelligence-mcp-service --lib`
    → repository 29 passed + service 26 passed, 0 failed
  - `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --tests` → all passed
    (live PostgreSQL tests skipped without `SDKWORK_MCP_POSTGRES_URL`; the updated live category
    case could not run because the disposable local cluster lacks the required
    `sdkwork_ai_test` database)
- `sdkwork-agents`:
  - `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → ok
  - Rust test compilation is blocked by a pre-existing sibling
    `sdkwork-generations-provider-adapter` / `cloudrouter-open-sdk` type mismatch (64 E0308
    errors in 64 unrelated lines); the agents category SQL itself is unchanged exact-scope code.
- `sdkwork-appstore`:
  - `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → ok
  - `node ../sdkwork-specs/tools/check-database-framework-standard.mjs --root .` → passed
  - `cargo test -p sdkwork-appstore-repository-sqlx -p sdkwork-appstore-catalog-service` → all
    passed, including the new `test_category_reads_and_writes_bind_the_exact_organization_scope`
  - SQLite baseline fixture updated; PostgreSQL baseline + migration 0015 added
- `sdkwork-enterprise-admin`:
  - connectors service 35 passed; plugins service 16 passed; connectors + plugins UI 72 passed
  - agents service 40 passed; agents page tests 18 passed
  - appstore service 15 passed; applications UI 21 passed
  - package `typecheck-strict --scope own` → own=0 for connectors, plugins, agents, appstore;
    app-level `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` → own=0 (459 federated
    sibling external errors)
  - `git diff --check` clean in all touched repositories

## Residual notes

- Existing Appstore category rows take the migration default `organization_id = '0'`, so the
  committed tenant-global seeds remain the TENANT/public taxonomy. Existing organization listings
  that were bound to a tenant-global category keep that binding id, but the category label now
  resolves only inside the listing's own organization lane, so the old tenant-global category is
  not displayed to an organization login.
- Agents Rust tests and the repository-contract test remain blocked by pre-existing sibling
  workspace compile/import issues (not caused by this change).
