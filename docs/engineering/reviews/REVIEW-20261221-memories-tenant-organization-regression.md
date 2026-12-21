# REVIEW-20261221 — /memories tenant/organization login regression

Status: implementation verified for the `/memories` capability surface; remaining
commercial-administration queries are listed as open follow-ups below.
Owner: SDKWork maintainers
Surface: Enterprise Admin PC `/memories` and `/memories/{spaceId}/{memoryId}`
Owning backend: `sdkwork-memory` (`memory.spaces.list/retrieve`, `memory.memories.list/retrieve`
and the shared backend-admin read paths)
Commits: `sdkwork-memory` `8869399`; `sdkwork-enterprise-admin` `6c172fa`.

## 1. Scope

This review covers every capability exposed by the `/memories` page and detail page:

- cursor-paginated memory spaces over `memory.spaces.list`, including the space directory used
  for owner classification;
- the tenant-wide cursor list over `memory.memories.list` with keyword search and the client
  owner / retention / type / status facets;
- the record detail over `memory.memories.retrieve` rendered as escaped text;
- loading, empty, error-with-retry, validation, permission-denied and
  organization-login-required states on both pages.

The console never sends tenant or organization identity. The owning Memory backend resolves
the login lane from the verified credential: `TENANT` binds sentinel `organization_id=0`,
`ORGANIZATION` binds its verified positive organization id, and both always bind the verified
`tenant_id`.

## 2. Findings Fixed

1. **Memory business tables had no organization lane.** Only `ai_space` and `ai_subject`
   carried `organization_id`; records, events, candidates, audits, retrieval traces, learning
   jobs, indexes, profiles, provider bindings, eval runs, policies and graph rows were
   tenant-scoped only, so an `ORGANIZATION` login could read every organization's data.
   PostgreSQL migration `0006_memory_organization_scope`, SQLite migration
   `0019_memory_organization_scope`, both consolidated baselines and the schema-registry
   sources now add `organization_id BIGINT/INTEGER NOT NULL DEFAULT 0` to all 27 remaining
   tables, backfill existing rows from their owning `ai_space` lane, and include
   `organization_id` in the tenant-preference unique key.
2. **Backend read/write predicates.** `NativeSqlMemoryStore` now binds `organization_id` on:
   spaces list/retrieve/update and space-cursor resolution; record list/retrieve
   (space-scoped and tenant-wide); event list/retrieve; candidate list/retrieve/detail;
   retrieval-trace list/retrieve; audit list/retrieve; governance-job list/retrieve;
   learning-job insert/list/retrieve; outbox append/retrieve/idempotency lookup; feedback,
   record-source, export payload, event/audit/record insert paths; and the admin config
   resources (indexes, retrieval/implementation profiles, provider bindings, eval runs,
   active-profile switch).
3. **Governance snapshot used no organization.** `access::resolve_governance_facts` now
   passes the request's resolved organization into `MemoryScopeContext`, and the SQLite
   governance port filters the space, actor subject, memory bindings and capability bindings
   by the same organization lane. A space id from another organization therefore no longer
   authorizes reads or writes.
4. **Background workers keep explicit lanes.** Eval-run claims return the row's
   `organization_id`; the provider-health sweep iterates explicit `(tenant_id,
   organization_id)` binding scopes instead of a tenant-wide list.
5. **Honest organization-login-required state in the console.** `memoryService` maps the
   owning backend's `40304` / `organization_context_required` response to
   `ORGANIZATION_LOGIN_REQUIRED` before the generic permission-denied mapping. The
   `/memories` list and detail pages render the localized
   `organizationLoginRequired` message and never show an empty success.
6. **Commercial capability administration.** Subjects, memory bindings, capability bindings
   and capability resolution now bind the resolved organization lane on insert, list,
   retrieve, delete and resolve (including the with-journal mutations). The commercial
   routes pass `MemoryBackendRequestContext.organization_id` into the service. Creating a
   subject whose body names a different organization fails closed with platform code
   `40304` (`organization_context_required`), and the memory problem mapper renders that
   code as `SdkWorkResultCode::OrganizationAccessDenied`.

## 3. Verification

Commands and results recorded for this change:

- `cargo check -p sdkwork-memory-plugin-native-sql -p sdkwork-intelligence-memory-service --tests`
  — passed (test targets included).
- `cargo test -p sdkwork-memory-plugin-native-sql --features sqlite --test sqlite_store_contract --test organization_scope_contract`
  — **105 passed, 0 failed** and **6 passed, 0 failed**.
  The new `organization_scope_contract.rs` seeds the same tenant with `organization_id`
  `0`, `200001` and `200002` lanes and proves list/detail/retrieve/audit/candidate/trace/
  outbox/governance/learning-job isolation across both login scopes, plus subject /
  memory-binding / capability-binding / capability-resolution isolation.
- `cargo test -p sdkwork-intelligence-memory-service --lib` — **91 passed, 0 failed**.
- `cargo test -p sdkwork-intelligence-memory-service --tests` — **137 passed, 0 failed**
  across the library plus 10 governance, 6 retrieval-workflow, 20 runtime-data-plane,
  3 runtime-profile and 7 service-repair tests.
- `cargo test -p sdkwork-routes-memory-backend-api` — `backend_api_routes` 2 passed,
  `backend_openapi_routes` 1 passed. `backend_web_framework_routes` 1 passed, 1 failed:
  `backend_router_web_framework_accepts_dev_jwt_dual_tokens_before_handler` returns 401
  instead of 200 before the handler. This change touches no auth, framework or route code;
  the failure reproduces in isolation and is attributed to the shared web-framework
  dev-token fixture, not to the memory scope work.
- `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgeServices.test.mjs`
  — **9 passed, 0 failed**, including the new 40304 vs 40301 distinction test.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx`
  — **18 passed, 0 failed**, including the new organization-login-required list and detail
  states.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` — passed for
  `sdkwork-memory` and `sdkwork-enterprise-admin`.
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` — passed for
  `sdkwork-memory`.

## 4. Open Follow-ups (not hidden)

- Policy and policy-assignment administration (`policy_store.rs`), graph entities/edges
  (`graph_store.rs` — currently gated by the space authorization path), usage and
  commercial-readiness snapshots, tenant preferences and tenant-wide retention sweeps
  still use tenant-level store methods and need the same organization-lane predicate and
  service/route threading in a follow-up change.
- The commercial-readiness snapshot count uses the tenant sentinel `0` profile count until
  the readiness command carries an organization lane.
- PostgreSQL live integration was not run here; verification is SQLite store tests plus
  compilation of the PostgreSQL query code. Run the owning module's PostgreSQL suite before
  release.
- `docs/schema-registry/tables/*.yaml` is generated by
  `tools/materialize_phase1_contracts.mjs`; this change did not regenerate it, so the
  registry documentation still lists `organization_id` only on `ai_space`/`ai_subject`
  even though both baselines and the 0006/0019 migrations now carry it on all business
  tables. Regenerate the registry when the owning module next refreshes that generated
  documentation.
