# AI resources catalog and client-preview organization scope

Date: 2026-12-23
Authority: repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.1.1 and §10.4.1.2), `IAM_SPEC.md` §5.1, `FRONTEND_SPEC.md` §6, and the enterprise
console page → module matrix.

Scope: the enterprise console client-preview catalogs and curated shelves (`/skills`, `/plugins`,
`/experts`, `/connectors`, `/apps`), plus the owning-module repository reads they call. This round
follows the category-scope alignment recorded in
`REVIEW-20261222-enterprise-admin-categories-organization-scope.md`.

## Findings fixed

1. **The `/skills` client preview clipped large catalogs instead of scrolling.** The preview panel
   body contains a featured strip and a recommended grid but inherited `overflow: hidden` from the
   fill-page panel layout, so a catalog longer than the viewport was unreachable. The panel body
   (`ea-skills-preview-catalog`) is now the internal scroll region for the whole catalog (desktop
   fill-page), returning to pane scrolling at the `<=960px` breakpoint. Evidence: shell scroll
   contract test and the skills UI preview test.
2. **`/skills` marketplace reads merged tenant/public rows across organizations.** The skills
   marketplace skill list (`marketplace.list` / hub skills), marketplace package list/detail,
   `catalog_skill_package_visible`, `get_skill`, installable-artifact and install visibility
   predicates widened visibility with `p.visibility IN (1, 3)` and `p.visibility = 2 AND
   p.organization_id = …`, so an ORGANIZATION login received tenant-global (`0`) and public rows
   from other organizations. Every predicate now binds `p.organization_id` to the server-resolved
   lane exactly and applies the visibility matrix (`1/2/3` plus owner-only `0`) inside that lane.
3. **The skills catalog read-model/snapshot fast paths ignored organization scope.** The
   materialized-card usability check, the in-process snapshot, and the card page all read the
   tenant's whole card view. The usability guard now requires every card in the tenant view to
   belong to the resolved organization (and to keep no visibility-scoped rows); the snapshot
   records the single organization it covers and is refused for any other organization or for a
   multi-organization tenant, falling back to the exact-scope SQL statement.
4. **Skills curated featured shelves could surface another organization's package keys.** Shelf and
   member reads bound the shelf's organization, but the member existence check resolved
   `skills_package` by tenant + key only, and shelf writes accepted any member key. The member
   projection now resolves the package inside the shelf's exact organization; admin reads keep
   unknown/disabled curation keys but drop keys owned only by another organization, and shelf
   writes reject a member key owned only by another organization.
5. **Plugin curated featured shelves still spliced the tenant-global tier.** The plugin shelf and
   shelf-item reads used `organization_id IN (0, $3)`. They now bind the resolved organization
   exactly (`organization_id = $3`); the now-empty base-data fallback declaration was removed from
   `sdkwork-plugins/specs/organization-global-fallback.json`, and featured-shelf writes reject
   member keys owned only by another organization.
6. **Appstore admin cursor subqueries resolved the cursor tuple by tenant only.** The application
   list and listing-metrics cursors now bind the organization as well, so a cursor id from another
   organization cannot influence an admin page tuple.
7. **The applications client preview printed tenant-curated slot/collection members that were not
   in the current organization's inventory.** Editorial collections and featured slots are
   tenant-global storefront assets (ADR 20261217 §4), but the operator preview must not attribute
   another organization's listing to the current organization. The preview now keeps only slots
   and collection members that resolve in the current organization's loaded application inventory
   (hiding empty collections and raw foreign listing ids); the operator curation tab still manages
   the tenant-global storefront per the ADR.
8. **Audited without further changes.** Experts/agents expert catalog, teams, personas, collections,
   categories and featured shelves already bind the exact `(tenant_id, organization_id)` lane.
   MCP admin servers, categories, featured shelves, visibility policy and invocation records already
   bind the exact lane (the published MCP catalog-entry read remains the allowlisted base-data
   fallback). Appstore application listings, listing summary, listing visibility/status/role
   grants and categories already bind the exact organization lane; editorial collections and
   featured slots remain tenant-global storefront assets under
   `sdkwork-appstore/docs/architecture/decisions/ADR-20261217-appstore-organization-scope.md`
   §4, gated by the operator permission scope.

## Second regression round: remaining AI-resource child paths

The first round fixed the catalog and featured-shelf reads. This follow-up walked the remaining
agents/MCP child resources flagged in `REVIEW-20261220-ai-resources-organization-scope.md`.

9. **Agents versions, provider bindings and composition slots still trusted a tenant-wide agent
   lookup.** The app-api version create/activate handlers passed the resolved organization to the
   service, but the service re-read the agent by `(tenant_id, agent_id)` only. Provider-binding
   add/activate on the app-api skipped the organization pre-check, and composition-slot list passed
   `organization_id = None` while get/update/delete commands carried no organization at all.
   - Version create/activate now resolve the parent with
     `repository.get_in_organization(tenant_id, organization_id, agent_id)`.
   - All app-api version handlers and provider-binding add/activate/list handlers now require
     `ensure_agent_in_request_organization`; add/activate use the `_in_organization` service
     variants instead of the tenant-wide variant.
   - Composition-slot get/update/delete commands now carry the resolved `organization_id`, the
     service validates the parent agent in that organization before reading or mutating the slot,
     and app-api list/get/create/update/delete all pass the resolved organization.
   - Regression tests:
     `app_provider_binding_mutations_reject_a_foreign_organization_agent`,
     `app_agent_version_writes_reject_a_foreign_organization_agent`, and
     `app_composition_slots_reject_a_foreign_organization_agent`.
10. **MCP catalog-entry child rows were loaded by tenant and entry id only.** The batched
    `ai_mcp_catalog_server` and `ai_mcp_catalog_prompt` reads attached children to a page of entry
    ids without checking that the child row shared the entry's organization. Both statements now
    join `ai_mcp_catalog_entry` on `(tenant_id, organization_id, entry id)` and project the joined
    child, so the declared catalog-entry fallback remains readable while a child row can never be
    spliced into an entry from another organization. The repository test
    `catalog_child_queries_batch_one_page_of_entry_ids` now asserts the organization join.
11. **Audited in this round without additional changes.** IAM backend-api route SQL (no nullable
    organization predicate found), order dispatch and recharge base-data fallbacks (declared
    read-only), payment and membership declared base-data/payment fallbacks, cloudrouter monitor
    and admin operational reads (exact organization; static lint passed), deployment app inventory
    (tenant-bound sessions bind `organization_id = 0` for TENANT and the positive id for
    ORGANIZATION; `None` is only the no-tenant platform operator), prompts, log, settings,
    knowledgebase stores, memory SQL, and promotion (no organization fallback declaration or
    widening predicate).

## Page-by-page verdicts

| Page / capability | Verdict | Evidence |
| --- | --- | --- |
| `/skills` client preview (`marketplace.list`, featured strip) | LIVE (exact login scope, scrollable) | `enterpriseAdminSkillsService.ts` → generated `marketplace.list` / `featuredShelves.list`; skills SQL predicates bind `p.organization_id`; shell scroll CSS + `skillsPage.ui.test.tsx`; static scope regression + env-gated `postgres_login_scope_isolation_contracts` |
| `/skills` package list / detail / summary / artifacts / capabilities | LIVE (unchanged, exact scope) | existing exact organization predicates; repository tests 36 passed |
| `/skills` featured management | LIVE (exact login scope, member ownership checked) | `featuredShelves.*` admin reads exact; member existence + write validation; repository tests |
| `/plugins` client preview, list, featured | LIVE (admin list already exact; featured now exact) | `pluginsAdmin.listPlugins` and `featuredShelves.list`; plugin repository tests 23 passed |
| `/experts` catalog / teams / collections / shelves | LIVE (already exact) | agents expert catalog store binds tenant + organization; no widening predicate found |
| `/connectors` servers / categories / shelves / invocations | LIVE (already exact) | MCP repository `SERVER_PAGE_SQL`, category and shelf queries; declared catalog-entry fallback unchanged |
| `/apps` listing list / summary / categories | LIVE (already exact; cursor hardened) | appstore listing/catalog repositories; ADR 20261217 §4 tenant-global curated storefront note |
| `/apps` editorial collections / featured slots | LIVE (tenant-curated storefront by declared module decision) | `REVIEW-20261223` audit; ADR 20261217; not an organization-owned inventory |

## Verification evidence

Run from `../sdkwork-skills` unless noted:

- `cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib --offline` → **36 passed, 0 failed**
  (the PostgreSQL live tests skip when `SDKWORK_SKILLS_POSTGRES_URL` is absent; the static scope
  tests and the snapshot/read-model unit tests ran and passed).
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`.
- `node tools/skills_sdk_generate.mjs` (regenerated the materialized app/backend OpenAPI after
  adding the resolved-scope description to `marketplace.list`) and
  `node tools/skills_sdk_generate.mjs --check` → `[skills_openapi_materialize] ok app=16 backend=27`,
  `[skills_schema_quality_gate] ok`, `[skills_sdk_generate] check passed`.
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` →
  `api operation patterns check passed`.

Run from `../sdkwork-plugins`:

- `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --lib --offline` → **23 passed, 0 failed**.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`.

Run from `../sdkwork-appstore`:

- `cargo test -p sdkwork-appstore-repository-sqlx --lib --offline` → **11 passed, 0 failed**.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`.

Run from `../sdkwork-agents`:

- `cargo check -p sdkwork-intelligence-agents-service --lib --offline` → **exit 0**.
- `cargo test -p sdkwork-intelligence-agents-service --lib --offline composition_slot` →
  **10 passed, 0 failed**.
- `cargo test -p sdkwork-intelligence-agents-service --lib --offline provider_binding` →
  **10 passed, 0 failed**.
- `cargo test -p sdkwork-intelligence-agents-service --lib --offline agent_version` →
  **2 passed, 0 failed**.
- `cargo test -p sdkwork-intelligence-agents-service --lib --offline app_provider_binding`,
  `... app_agent_version`, and `... app_composition_slots` → **1 passed, 0 failed** each.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`.

Run from `../sdkwork-mcp`:

- `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --lib --offline` →
  **29 passed, 0 failed**.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`.

Run from the repository root (`sdkwork-enterprise-admin`):

- `node --test packages/sdkwork-enterprise-admin-pc-shell/tests/shellScrollLayout.test.mjs`
  (from `apps/sdkwork-enterprise-admin-pc`) → **9 passed, 0 failed**, including
  `the skills client preview catalog scrolls inside the fill-page panel`.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx --reporter=dot`
  (from `apps/sdkwork-enterprise-admin-pc`) → **54 passed, 0 failed**.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx --reporter=dot`
  (from `apps/sdkwork-enterprise-admin-pc`) → **22 passed, 0 failed**, including the new
  organization-inventory preview filter case.

## Residual notes

- Live PostgreSQL regressions for the modified skills/plugins/appstore repositories were not run in
  this environment (no disposable PostgreSQL server was available); the static SQL gates and
  repository unit suites passed, and the live suites remain env-gated (single-organization fixtures
  continue to satisfy the resolved-scope checks).
- The skills app-api and backend-api response shapes are unchanged, so no generated SDK type
  regeneration was required. Appstore editorial collections and featured slots are intentionally
  tenant-global per the module ADR; an organization admin still requires the standard operator
  permission and the console preview resolves only listings visible to the current organization.
- The pre-existing `sdkwork-plugins` OpenAPI operationId naming violations reported by
  `check-api-operation-patterns.mjs` (for example `pluginsAdmin.listPlugins` repeating the tag and
  using a non-verb action) are not introduced by this change and were left untouched to keep this
  round scoped to organization data isolation.
