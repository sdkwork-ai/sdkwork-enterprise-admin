# `/experts` TENANT / ORGANIZATION login-scope regression

Status: implementation and targeted verification complete; full cross-surface
release acceptance is not claimed.

## Authority

- `../sdkwork-specs/SOUL.md`
- `../sdkwork-specs/API_SPEC.md` §10.4–10.6 (especially §10.4.1.1)
- `../sdkwork-specs/IAM_SPEC.md` §5.1
- `../sdkwork-specs/IAM_LOGIN_INTEGRATION_SPEC.md` §5.0–5.2
- `../sdkwork-specs/EXPERTS_CATALOG_SPEC.md` §4
- `../sdkwork-specs/PAGINATION_SPEC.md` (expert catalog lists already offset/cursor paged)

## Capability coverage

The `/experts` page consumes generated `@sdkwork/agents-backend-sdk` operations
through `enterpriseAdminExpertsService`: client preview, expert list/detail,
summary counters, division taxonomy and `expert-*` category administration,
team CRUD/roles/avatar, persona sync, curated collections, featured shelves,
expert creation/activation/avatar/package/role visibility, visibility policy,
turn-usage summary, department usage, and CSV export. None of these calls sends
a client-selected tenant or organization; the verified request credential is
the only authority.

Per `EXPERTS_CATALOG_SPEC.md` §4 the catalog data lane belongs to the verified
scope: `TENANT` reads organization `0` (including the seeded catalog), while
`ORGANIZATION` reads its own positive organization lane and does not inherit
`0` rows. The console must not merge those lanes or synthesize an organization.

## Changes

### PC authentication and console composition

- Removed the forced `ORGANIZATION` login gate from the PC IAM runtime config,
  built-in IAM component config, and selected component config.
- The IAM session bridge now accepts, persists, and restores both `TENANT`
  (`organizationId = "0"`) and `ORGANIZATION` sessions; the canonical IAM
  runtime still validates token claims and server policy.
- The auth page advertises both personal and enterprise login; it no longer
  hard-codes enterprise-only account scope.
- A TENANT session loads the current user without calling the organization
  reader, builds the console with the tenant-global sentinel, renders no
  fabricated organization, and is not signed out as "organization required".
- Session/organization/login-scope changes remount the authenticated subtree so
  feature-local caches cannot survive a scope switch; token refresh alone does
  not remount.

### Owning module `sdkwork-agents`

- Added migration `0022_agent_visibility_policy_organization_scope` and folded
  it into the PostgreSQL baseline. `agent_visibility_policy` is keyed by
  `(tenant_id, organization_id)`; existing rows become the `0` lane.
- Repository, service, HTTP visibility-policy get/update, agent catalog
  consumer filtering, and expert catalog role filtering now carry the resolved
  organization id. `TENANT` binds `0`; `ORGANIZATION` binds its positive
  organization; no `organization_id IN (..., 0)` fallback is introduced.
- Added an HTTP scope regression that drives every `/experts` catalog/team/
  shelf/policy endpoint with both `0` and `77`, asserting every store call
  receives the exact verified `(tenant, organization)`.
- Updated the live PostgreSQL visibility-policy regression to prove two policy
  rows in one tenant remain isolated. Also fixed its stale list/count fixture
  to bind the exact organization parameter introduced by the prior lane-scoping
  change.
- Updated test-only generation DTO initializers for the current sibling
  `sdkwork-generations` input shape so the Agents test target compiles; no
  production generation behavior changed.

## Verification evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/authorizationRefresh.ui.test.tsx tests/authSession.test.ts tests/iamSessionRuntime.integration.test.ts tests/auth.integration.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests --reporter=dot` | **7 files, 85 tests passed** (auth, console composition, existing expert page/picker/featured tests) |
| `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-experts/tests/enterpriseAdminExpertsService.test.mjs apps/sdkwork-enterprise-admin-pc/tests/experts.backend-contract.test.mjs` | **54 tests passed** |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | exit 0, 25 projects, **own=0** (external sibling diagnostics only) |
| `cargo test -p sdkwork-intelligence-agents-service expert_catalog --lib --offline` (WSL, cached target dir) | **59 passed, 0 failed** including new dual-scope HTTP test |
| `SDKWORK_AGENTS_POSTGRES_URL=... cargo test -p sdkwork-intelligence-agents-service live_expert_catalog_statements_page_fill_and_detail --lib ...` | **1 passed, 0 failed** against disposable PostgreSQL |
| `cargo test -p sdkwork-intelligence-agents-service --test agent_visibility_policy_live ...` | **2 passed, 0 failed** (policy rows at organization `0` and `77` read independently; migration shape check) |
| `cargo test -p sdkwork-intelligence-agents-service visibility --lib ...` | **5 passed, 0 failed** |
| `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` | `tenant isolation SQL standard ok (1 root(s) scanned)` |
| `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` | `api operation patterns check passed` |
| `pnpm db:validate` (agents) | `Database framework standard passed` |
| `node scripts/verify-expert-catalog.mjs` (agents) | `410 experts, 24 divisions, 59 teams, 278 members, 43 collections, 410 market profiles` verified |

## Residual risk

- The HTTP scope regression uses the verified-context injection boundary and a
  recording store; the live PostgreSQL tests cover the catalog statements and
  visibility-policy migration/schema. A full running-gateway dual-token HTTP
  probe was not performed in this pass.
- The PC typecheck and targeted Vitest suites are green; the complete PC
  contract/build matrix was not rerun in this pass because sibling modules were
  being edited concurrently.
- Migration `0022` down removes organization-specific policy rows when
  collapsing back to the legacy per-tenant key; this is recorded in the down
  migration and must be considered before rollback.
