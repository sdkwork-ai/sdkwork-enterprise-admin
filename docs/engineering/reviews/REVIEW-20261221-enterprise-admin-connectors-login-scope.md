# `/connectors` login-scope regression (ORGANIZATION + TENANT)

Date: 2026-12-21
Authority: repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.1 and §10.4.2), `IAM_SPEC.md` §5.1, `DATABASE_SPEC.md` §16,
`FRONTEND_SPEC.md` §6, and the enterprise console page → module matrix.

Scope: every capability of the enterprise console `/connectors` page and its owning backend
module `../sdkwork-mcp` (servers and summaries, bulk status, connectors, categories, tools,
resources, prompts, invocations, featured shelves, visibility policy, app-side catalog and
self-service server/connector paths). No database schema change was required.

## Findings fixed

1. **Console `40304` was reported as a generic permission denial.** The connectors service now
   maps `40304` / `organization_context_required` (SDK or problem code) to
   `ORGANIZATION_LOGIN_REQUIRED` before the generic forbidden branch, and the page renders the
   localized organization-login-required copy in both en-US and zh-CN. Service and page tests
   cover the mapping and the honest unavailable state.

2. **Shared category taxonomy was offered as editable.** MCP category reads intentionally combine
   the caller's owned tier with read-only tenant-global (`organization_id = 0`) and platform-global
   (`tenant_id = 0`) reference rows. The console previously rendered edit/disable/move/delete on
   every row, and the backend write path could update a shared row in place. The service now
   projects `shared` from the server-projected viewer scope (`tenantId`/`organizationId`, used only
   for presentation and never sent with a request): an ORGANIZATION login owns its positive
   organization rows, a TENANT login (organization `0`) owns its tenant-global rows, and the
   platform-global tier stays read-only. Shared rows remain selectable for server filtering and
   assignment; mutation actions are disabled with localized read-only copy and guarded in the
   page callbacks. The viewer scope is passed from the composition root.

3. **Single-code category lookup ignored organization precedence.** `get_category` now orders
   deterministically: caller organization row → tenant-global `0` row of the verified tenant →
   platform-global `tenant_id = 0` row. A TENANT login never reaches another organization's row.

4. **Category writes could mutate shared rows or mix tiers.** `save_category` now resolves only
   the caller's own `tenant_id + organization_id` row for update; a POST with a shared code creates
   the caller's own override instead of updating the shared row. PATCH/delete/move reject a
   fallback row with `NotFound`; move siblings, descendant checks and category reference server
   checks bind the caller's exact tenant+organization lane. Bulk status already bound the exact
   organization and now has regression coverage alongside the other write paths.

5. **Connector/tool/resource/prompt/invocation reads and deletes missed organization predicates.**
   The repository trait, service, shared operations, backend routes and app routes now thread the
   resolved organization through every connector/tool/resource/prompt list, page, detail and delete
   path. SQL predicates bind `tenant_id + organization_id + server_id`; the in-memory test double
   mirrors the same lane checks. App-facing sub-resource reads resolve the catalog-visible parent
   server record and bind children to that parent's owning organization, so a tenant/public server
   stays readable from another organization without widening child rows to every organization.

6. **Child upserts could attach a foreign parent/connector.** Connector upserts require the target
   server to exist in the same tenant+organization; tool/resource/prompt upserts additionally
   require the connector to belong to that same tenant+organization+server. Invocation append
   validates the same server/connector membership in SQL. The live PostgreSQL regression proves a
   cross-organization connector reference is rejected and that the caller's own connector accepts a
   new child.

7. **Featured shelves still used a tenant-global fallback.** Admin and consumer shelf reads,
   shelf-member reads and the in-memory double now bind the exact resolved organization. The
   `specs/organization-global-fallback.json` declaration is narrowed to the two read-only
   base-data taxonomy/catalog declarations; featured shelves are no longer listed. This matches
   the `/skills` login-scope decision and removes the duplicate/uneditable shared-shelf ambiguity.

8. **Verified principal precedence and operator identity.** Backend and app request helpers prefer
   the verified `WebRequestContext` principal over any injected extension for tenant,
   organization, actor and role codes. Server creation, invocation append, visibility-policy
   updates and shelf writes use the verified principal's operator id; app self-service ownership
   guards use the same resolved actor/tenant. Unscoped server listing and owned-server listing now
   also bind the resolved organization.

9. **Dotted capability keys were rejected by the owning backend.** The console contract and page
   validation accept dotted `tool_key` / `resource_key` / `prompt_key` values (for example
   `north.search`), but the MCP service used the dotless entity-key validator for records, detail
   lookups, deletes and tool/prompt invocation target keys. A dedicated bounded capability-key
   validator now accepts dotted segments and is covered by validation tests.

10. **Stale test fixtures and missing handler coverage.** Featured-shelf unit fixtures were aligned
    with the current organization/operator parameters, app shelf tests now seed organization-owned
    shelves for organization viewers, the in-memory repository implements server/child CRUD for
    route-level tests, and the backend suite now covers principal operator precedence, verified
    organization creation, child-route isolation, foreign parent lookups and denied foreign
    deletes.

## Verification

Run from `sdkwork-enterprise-admin` unless noted:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors test` → 38 passed, 0 failed
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors typecheck` → own=0 external=0
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-connectors/tests/connectorsPage.ui.test.tsx` → 36 passed
- `node --test tests/repository-contract.test.mjs` → 41 passed, 0 failed
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-mcp` → tenant isolation SQL standard ok
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` → passed
- `cargo test -p sdkwork-intelligence-mcp-service -p sdkwork-intelligence-mcp-repository-sqlx -p sdkwork-routes-mcp-shared -p sdkwork-routes-mcp-backend-api -p sdkwork-routes-mcp-app-api --lib --offline` (run in WSL against the checkout) → repository 29, service 26, app 15, backend 8, shared 28; all passed
- Live PostgreSQL repository suite `cargo test -p sdkwork-intelligence-mcp-repository-sqlx --test admin_list_default_order_live --offline` with `SDKWORK_MCP_POSTGRES_URL` pointing at a disposable PostgreSQL 18 cluster initialized from the committed MCP baseline → 7 passed, 0 failed. New live cases:
  `child_queries_and_deletes_bind_the_resolved_organization` and
  `shared_category_fallback_is_read_only_and_organization_rows_win`.

## 2026-12-21 contract continuation

The owning MCP API contract was normalized after the scope fix: all 55 operations use tag-free nested lowerCamel `operationId`s, POST create/upsert routes return `201` with `data.item`, DELETE routes return `204` without a body, OpenAPI authorities and both TypeScript/Flutter SDKs were regenerated, and all known consumers (enterprise-admin connectors/overview, sdkwork-mcp PC/H5, CloudRouter connector activation) now call the nested generated namespaces.

Continuation verification:

- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace ../sdkwork-mcp` → passed
- `pnpm api:check` and `pnpm sdk:generate:check` in `sdkwork-mcp` → passed
- `node ./bin/publish-core.mjs --language typescript --project-dir . --action check` and `--action build` for both MCP TypeScript SDK generated workspaces → passed
- `cargo test -p sdkwork-intelligence-mcp-service -p sdkwork-intelligence-mcp-repository-sqlx -p sdkwork-routes-mcp-shared -p sdkwork-routes-mcp-backend-api -p sdkwork-routes-mcp-app-api --lib --offline` → all passed
- `pnpm --dir apps/sdkwork-mcp-pc typecheck`, `pnpm --dir apps/sdkwork-mcp-h5 typecheck`, `pnpm --dir apps/sdkwork-mcp-pc test` → passed (18 PC tests)
- enterprise-admin connector service tests 38 passed, connector UI tests 36 passed, connector package typecheck own=0 external=0, full PC typecheck own=0 external=469
- `node --test tests/static/*.test.mjs` in `sdkwork-mcp` → 49 passed, 0 failed
- `pnpm db:validate` and `pnpm db:catalog-seed:check` in `sdkwork-mcp` → passed (catalog seed generator matches committed seeds: 7 entries, 22 servers, 44 prompts, 2 categories)
- Fresh PostgreSQL baseline install from `0001_mcp_baseline.sql` plus common catalog seed (applied twice to prove idempotency) → passed; full live repository suite 40 passed against that fresh database

## Follow-up (2026-12-22)

The shared category taxonomy fallback described above was superseded by
`REVIEW-20261222-enterprise-admin-categories-organization-scope.md`: MCP category pages,
listings, lookups and catalog-entry category labels now bind the resolved
`(tenant_id, organization_id)` exactly, the `ai_mcp_server_category` fallback declaration was
removed, and the console no longer projects or renders shared/read-only category rows.

## Residual notes

- No forward migration or schema contract model was changed in this continuation; the baseline only lost duplicate table declarations whose identical definitions remain in the folded `0004_mcp_connector_catalog` block.
- The owning MCP backend and shared service paths are covered for both ORGANIZATION (positive organization) and TENANT (sentinel `0`) scopes.
- The MCP API operation-pattern gate no longer reports violations; the earlier stale `tmp/op-baseline` OpenAPI scratch copies were removed so the checker sees only the current authorities.
- The earlier duplicate baseline table declarations were removed in `e224e20` (the identical definitions in folded migration `0004_mcp_connector_catalog` remain authoritative), and the catalog seed generator's category conflict target was aligned with the organization-scoped unique key in `331c515`. All MCP static tests now pass.
