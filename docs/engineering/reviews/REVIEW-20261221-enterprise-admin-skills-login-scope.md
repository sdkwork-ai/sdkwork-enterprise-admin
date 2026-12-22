# `/skills` login-scope regression (ORGANIZATION + TENANT)

Date: 2026-12-21
Authority: repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.1 and §10.4.2), `IAM_SPEC.md` §5.1, `FRONTEND_SPEC.md` §6, and the enterprise
console page → module matrix.

Scope: every capability of the enterprise console `/skills` page and its owning backend module
`../sdkwork-skills` (packages, summaries, bulk status, artifacts/archives, categories,
capabilities, featured shelves, visibility policy, app-side catalog/installations, and the
shared skill picker surface).

## Findings fixed

1. **The console did not know the viewer scope used to classify shared rows.** The skills
   service now receives the server-projected `{ tenantId, organizationId }` viewer scope from the
   composition (presentation only, never sent with a request) and computes `shared` relative to
   it: ORGANIZATION login makes foreign tiers read-only; TENANT login (organization `0`) keeps
   its tenant-global rows editable while platform-global rows remain read-only. The IAM login
   policy itself stays owned by the auth integration; the skills package no longer assumes an
   ORGANIZATION-only session.
2. **Shared reference rows were offered as editable in the console.** Category/capability list
   reads intentionally combine the caller's owned tier with read-only tenant-global
   (`organization_id = 0`) and platform-global (`tenant_id = 0`) reference rows. The console
   projected neither ownership nor mutability and rendered Edit/Delete/Move/Toggle for inherited
   rows, which the backend correctly rejects. The service now projects `shared` against the
   server-projected viewer scope passed from the composition (`tenantId`/`organizationId`, used
   only for presentation and never sent as request context): an ORGANIZATION login sees its own
   organization rows as mutable and tenant-global/platform-global rows as shared; a TENANT login
   (organization `0`) sees its tenant-global rows as mutable and platform-global (`tenant_id = 0`)
   rows as shared. The categories/capabilities surfaces disable edit/toggle/move/delete for shared
   rows with localized read-only copy.
3. **Category move mixed tiers.** `move_category` built its sibling list from the merged catalog
   view, so an organization category with shared siblings swapped against rows the organization
   cannot write and failed with a conflict. Sibling ordering and descendant checks now use only
   the caller's own tenant+organization tier; create/edit placement validation still sees the
   shared parent taxonomy.
4. **Category reference counts crossed organizations.** `count_skills_in_category` joined
   `skills_definition` without binding `organization_id`, so a TENANT login deleting a shared
   category counted every organization's skills and an organization could be blocked by another
   organization's stale binding. The count now binds `tenant_id` and the resolved
   `organization_id` of the skill row.
5. **Single-code taxonomy resolution ignored organization.** Category-code and capability-key
   lookup during package/artifact writes used `tenant_id IN (0, tenant) ORDER BY tenant_id DESC`,
   which could resolve another organization's row on a tie. Resolution is now deterministic:
   caller organization row → tenant-global 0 row → platform-global tier, with a TENANT login
   (organization 0) never reaching another organization's row. The declaration in
   `specs/organization-global-fallback.json` records the lookup direction and read-only scope.
6. **Package mutations missed organization predicates.** `update_skill_package` (package row,
   definition row, visibility-grant role_restricted flip), `delete_skill_package` definition
   soft-delete, and the internal artifact read-back now bind `organization_id` in addition to
   `tenant_id`; app-side installation visibility is enforced in the repository lookup as well.
7. **Curated featured shelves merged tiers without a distinguishable wire shape.** The admin and
   consumer shelf reads returned `organization_id IN (0, caller)` rows while the wire record
   omitted `organizationId`, so an ORGANIZATION admin could see a tenant-global shelf it cannot
   delete or replace and a delete could report success while the shared shelf remained. Shelf
   reads are now exact-scope (`organization_id = caller`): an ORGANIZATION login sees/mutates its
   own shelves; a TENANT login sees/mutates the tenant-global (`0`) shelves. The curated-shelf
   fallback declaration was removed from `organization-global-fallback.json`; only the declared
   read-only category/capability reference catalogs remain.
8. **Scope guards returned the generic permission code.** Package/definition scope mismatches now
   return platform `40304` (`ORGANIZATION_ACCESS_DENIED`) and tenant mismatches `40303`
   (`TENANT_ACCESS_DENIED`); an organization installation target requested by a TENANT login is
   rejected with `40304`. The console maps `problem.code === 40304` to the typed
   `ORGANIZATION_SCOPE_REQUIRED` error and localized "organization login required" copy instead
   of the generic permission message.
9. **Bulk-status operation IDs violated the operation-action standard.** `bulk_status` routes
   published `skillPackages.bulkStatus.update` / `skillCategories.bulkStatus.update`; the API
   operation-pattern gate requires the final action `bulkStatus`. They are now
   `skillPackages.bulkStatus` and `skillCategories.bulkStatus` in the contract constants,
   materialized OpenAPI and regenerated backend SDK; the console service, port slice, and tests
   use the direct methods.
10. **Stale test doubles and live-test fixtures were updated.** App-api repository stubs gained
    the organization parameters, the featured-shelf service tests use the current
    tenant/organization/operator signatures, and the PostgreSQL live tests were brought back to
    the resolved organization scope. A new live regression
    `postgres_login_scope_isolation_contracts` covers package/category/capability/artifact/shelf/
    policy/bulk-status/install isolation for both login scopes.

## Page-by-page verdicts

| Capability | Verdict | Evidence |
| --- | --- | --- |
| Skill list / summary / create / edit / delete / status / bulk status | LIVE | `enterpriseAdminSkillsService.ts` → generated `skillPackages.*`; organization predicate in repository SQL; UI tests loading/empty/error/validation/mutation; `postgres_login_scope_isolation_contracts` |
| Artifacts (Drive/Git/upload sources) and archive upload | LIVE | `skillPackages.artifacts.*` + injected Drive uploader; artifact read-back and capability lookup scope-bound; app-api archive and scope-guard tests 23 passed |
| Categories tab | LIVE (owned tier mutable, shared reference read-only) | `skillCategories.*`; scope-aware `shared` projection (ORGANIZATION and TENANT); owned-sibling move; scoped count; UI read-only shared-row test |
| Capabilities dialog | LIVE (owned tier mutable, shared reference read-only) | `skillCapabilities.*`; scope-aware `shared` projection (ORGANIZATION and TENANT); deterministic capability-key resolution; UI read-only shared-row test |
| Featured skills | LIVE | `featuredShelves.*` exact organization scope; shelf upsert/delete and visibility tests |
| Visibility policy | LIVE | per `(tenant_id, organization_id)` policy row; organization 42 policy does not leak to organization 32 or tenant 0 |
| Client preview / marketplace | LIVE | `marketplace.list` storefront visibility; category reference read; no client-supplied scope |
| Distribution policies / member custom skills | NO-OWNER (honest unavailable) | unchanged; owning module publishes no such operations |

## Verification evidence

Run from `../sdkwork-skills` unless noted:

- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → `tenant isolation SQL standard ok (1 root(s) scanned)`
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` → `api operation patterns check passed`
- `pnpm api:check` → `[skills_openapi_materialize] ok app=16 backend=27`, `[skills_schema_quality_gate] ok`, `[skills_sdk_generate] check passed`
- `cargo test -p sdkwork-intelligence-skills-service -p sdkwork-routes-skills-common -p sdkwork-routes-skills-backend-api --lib` → 22 + 27 + 6 passed
- `cargo test -p sdkwork-routes-skills-app-api --lib` → 23 passed
- `cargo test -p sdkwork-intelligence-skills-repository-sqlx -p sdkwork-api-skills-assembly --lib` (no `SDKWORK_SKILLS_POSTGRES_URL`, live tests skip) → 34 + 8 passed
- Live PostgreSQL tests, each run serially on a fresh disposable cluster because the baseline creates `pg_trgm` per schema:
  - `postgres_enforces_skills_repository_contracts` → 1 passed
  - `postgres_login_scope_isolation_contracts` → 1 passed
  - `postgres_catalog_state_total_scope` → 1 passed
  - `postgres_catalog_card_read_model` → 1 passed
  - `postgres_catalog_snapshot_loader` → 1 passed
  - `postgres_disabled_package_is_hidden_from_storefront` → 1 passed
  - `postgres_default_list_orders` → 1 passed
  - `postgres_package_activation_artifact_guard` → 1 passed
  - `postgres_package_summary_aggregates_filters_and_scope` → 1 passed
- Backend SDK regenerated from `apis/backend-api/skills/skills-backend-api.openapi.json`; `pnpm typecheck:sdks` passes both SDK workspaces.
- Run from `../sdkwork-enterprise-admin`:
  - `pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills test` → 40 passed
  - `pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills typecheck` → own=0 external=0
  - `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx` (from `apps/sdkwork-enterprise-admin-pc`) → 54 passed
  - `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` → own=0 external=459 (sibling-owned external errors remain)
  - `node --test tests/repository-contract.test.mjs` → 41 passed

## App SDK binary download gap (resolved)

`pnpm sdk:generate` previously stopped at the app SDK because the existing binary download
operation (`skillArtifactContent.retrieve`, `application/zip` success) was rejected by the SDK
generator's JSON-envelope check and the TypeScript client had no binary response path. The
generator now recognises explicit binary success schemas for app SDKs, emits `binaryResponse: true`
on the generated operation and returns a `Blob` from the shared HTTP client without JSON decoding
(`490e951` in `../sdkwork-sdk-generator`). The base client's `rawResponse` path was fixed to check
`response.ok` before reading bytes so successful binary downloads no longer throw
(`60267ac` in `../sdkwork-sdk-commons`). The skills app SDK was regenerated from the unchanged
authority (`8b857e5` in `../sdkwork-skills`): the manifest now carries all 16 operations, including
`skillArtifactContent.retrieve` (returns `Promise<Blob>`) and `skillPackages.upload`; the backend
SDK was regenerated with the shared client option. A runtime check with a mocked `application/zip`
response returned a 4-byte `Blob` for the expected download URL.

## Follow-up verification (same day)

- `pnpm check` in `../sdkwork-skills` now passes end to end: pnpm script standard, agent workflow
  standard, `verify-repo`, API response envelope, database framework standard, `api:check`,
  `typecheck:sdks`, topology validation and API assembly validation all pass.
- The former non-standard `catalog:*` scripts are renamed to the standard `skills:catalog:*`
  vocabulary across `package.json`, the READMEs and the publish helper (`3189f23`). The workspace
  consumer registry in `../sdkwork-specs` now declares the runtime packages the skills app already
  depends on (command/search/drive-upload workspace packages), the generated workspace file is
  re-synced and `allowBuilds: esbuild` is restored; the lockfile was refreshed with the aligned
  catalog (`fe81635` in `../sdkwork-skills`, `4e0f512` in `../sdkwork-specs`).
- The skills PC app typecheck passes after repointing its backend service bulk-status calls to
  the direct `skillPackages.bulkStatus` / `skillCategories.bulkStatus` methods and routing Drive
  picker types through the core public export.
- `pnpm sdk:generate` in `../sdkwork-skills` now completes and is idempotent (second run: 0 created,
  0 updated, 0 deleted); `pnpm typecheck:sdks` passes both SDK workspaces.

## Follow-up (2026-12-22)

The category/capability shared-reference fallback described above was superseded for
**categories** by `REVIEW-20261222-enterprise-admin-skills-category-organization-scope.md`:
skill category reads and category-code resolution now bind the resolved `(tenant_id, organization_id)`
exactly (ORGANIZATION → own organization, TENANT → sentinel `0`), the `skills_category`
fallback declaration was removed, and the console no longer projects categories as shared/read-only.
The read-only `skills_capability` fallback remains as recorded in the owning module's
`organization-global-fallback.json`.
