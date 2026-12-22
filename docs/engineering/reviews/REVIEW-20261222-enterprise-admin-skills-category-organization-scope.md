# `/skills` category organization-scope alignment

Date: 2026-12-22
Authority: repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.2), `IAM_SPEC.md` §5.1, `FRONTEND_SPEC.md` §6, and the enterprise console
page → module matrix.

Scope: `/skills` category management (categories tab, category assignment in package forms,
and category chips in the client preview) and the owning `../sdkwork-skills` category
contract.

## Findings fixed

1. **Category reads merged shared tiers into an organization login.** The skills repository
   read categories with `tenant_id IN (0, $tenant) AND organization_id IN (0, $organization)`,
   so an ORGANIZATION login received the tenant-global (`organization_id = 0`) and
   platform-global (`tenant_id = 0`) categories alongside its own rows and the console
   rendered them as read-only shared rows. This violated the default exact-scope rule in
   `API_SPEC.md` §10.4; skill categories are organization/tenant configuration data, not an
   allowlisted base-data dictionary.
2. **Category lookup and category-code resolution also crossed tiers.** `get_category` used
   the same widened predicate and `replace_category_bindings` resolved a package's category
   code through an `organization → tenant-global → platform-global` ordering. Both now bind
   `tenant_id = resolved tenant` and `organization_id = resolved scope` exactly:
   ORGANIZATION → the verified positive organization id, TENANT → the sentinel `0`.
3. **The fallback declaration over-claimed categories.** The `skills_category` /
   `skills_category_binding` declaration was removed from
   `../sdkwork-skills/specs/organization-global-fallback.json`; the read-only
   `skills_capability` catalog declaration remains unchanged. The public
   `skillCategories.list` (app-api and backend-api) and `skillCategories.retrieve` API
   descriptions now state the exact resolved scope and were re-materialized into both
   OpenAPI authorities.
4. **The console carried an obsolete shared-category model.** `EnterpriseSkillCategory.shared`
   and the categories-panel read-only branch were removed; every served category row belongs
   to the resolved login scope and is editable. Shared read-only handling stays for the
   capability catalog, which retains its declared fallback. Categories copy (en-US/zh-CN)
   now describes the current login scope (organization login shows that organization's
   categories; tenant login shows tenant-level categories) instead of a tenant-only
   taxonomy.
5. **Tests and documentation were updated.** The PostgreSQL login-scope isolation contract
   now proves that ORGANIZATION sees only its own categories, TENANT sees only tenant-global
   categories, neither can list/retrieve the platform tier, and package category binding
   rejects out-of-scope codes. Console service/UI tests cover the editable category rows and
   the capability-only shared read-only state; the component spec, README, page matrix and
   completeness record were updated.

## Page-by-page verdicts

| Capability | Verdict | Evidence |
| --- | --- | --- |
| Categories tab (list/create/edit/delete/move/bulk-status) | LIVE (exact login scope) | `enterpriseAdminSkillsService.ts` → `skillCategories.*`; repository SQL binds tenant + organization exactly; UI test `keeps login-scope categories editable while rendering shared capability rows read-only`; live `postgres_login_scope_isolation_contracts` |
| Category assignment in package forms / detail / preview chips | LIVE (exact login scope) | Same `skillCategories.list` / category-code resolution; `replace_category_bindings` exact-scope lookup; `postgres_login_scope_isolation_contracts` rejects shared/platform codes |
| Capabilities dialog | LIVE (declared read-only catalog fallback unchanged) | `skillCapabilities.*` and `sharedCapabilityRow`; UI test asserts shared capability rows remain read-only |

## Verification evidence

Run from `../sdkwork-skills` unless noted:

- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` →
  `tenant isolation SQL standard ok (1 root(s) scanned)`
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` →
  `api operation patterns check passed`
- `node tools/skills_sdk_generate.mjs --check` →
  `[skills_openapi_materialize] ok app=16 backend=27`, `[skills_schema_quality_gate] ok`,
  `[skills_sdk_generate] check passed`
- `cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib` → 34 passed, 0 failed
  (includes the exact-scope SQL/fallback static regressions)
- `cargo test -p sdkwork-intelligence-skills-service -p sdkwork-routes-skills-common -p sdkwork-routes-skills-backend-api -p sdkwork-routes-skills-app-api -p sdkwork-api-skills-assembly --lib`
  → 22 + 27 + 6 + 23 + 8 passed, 0 failed
- Live PostgreSQL on a disposable local cluster:
  `SDKWORK_SKILLS_POSTGRES_URL=postgresql://postgres@127.0.0.1:55439/postgres cargo test -p sdkwork-intelligence-skills-repository-sqlx --lib postgres_login_scope_isolation_contracts -- --nocapture`
  → 1 passed, 0 failed

Run from `../sdkwork-enterprise-admin` unless noted:

- `node --test tests/enterpriseAdminSkillsService.test.mjs` (from
  `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-skills`) →
  31 passed, 0 failed
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-skills/tests/skillsPage.ui.test.tsx`
  → 54 passed, 0 failed
- `node ../../../../../sdkwork-specs/tools/typecheck-strict.mjs --root . --scope own` (from the
  skills package) → own=0, external=21 (federated sibling-owned errors)
- `git diff --check` in both repositories → clean

## Residual environment notes

- The package `node --test tests/*.test.mjs` run and the repository contract test currently
  stop before executing their tests because the sibling `sdkwork-utils` TypeScript source
  imports `*.js` specifiers that Node cannot resolve to the `*.ts` files in this workspace
  (`src/runtime/sha256.js`, `src/httpApi.js`). This is a pre-existing sibling-workspace
  resolution issue, unrelated to the category scope change; the skills service test file was
  run directly and passed.
- Vitest initially required the sibling `sdkwork-sdk-common` `dist/` build output; after
  building that sibling package the skills UI suite passed.
