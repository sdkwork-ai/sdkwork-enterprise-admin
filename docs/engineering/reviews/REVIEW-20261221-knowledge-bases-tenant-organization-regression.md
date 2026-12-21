# REVIEW-20261221 — /knowledge-bases tenant/organization login regression

Status: passed
Owner: SDKWork maintainers
Surface: Enterprise Admin PC `/knowledge-bases`
Owning backend: `sdkwork-knowledgebase` (`knowledge.spaces.list`, `knowledge.spaces.create`)

## 1. Scope

This review covers every capability exposed by the `/knowledge-bases` page:

- scope tabs (`personal`, `team`, `public`, `enterprise`) and cursor pagination over
  `knowledge.spaces.list`;
- the create drawer over `knowledge.spaces.create`;
- loading, empty, error/retry, validation, permission-denied, and
  organization-login-required states.

The page never sends tenant or organization identity. The owning Knowledgebase
backend resolves the lane from the verified credential.

## 2. Findings Fixed

1. **TENANT/ORGANIZATION lane resolution.** `spaces.list` and `spaces.create`
   resolve `TENANT` to the tenant-global `organization_id=0` lane and
   `ORGANIZATION` to its verified positive organization, independent of the
   deployment-bound organization. The console service does not add a tenant or
   organization selector to either request.
2. **Organization-bound team-space mutations.** Creating or reclassifying a
   `team` space requires an organization login. A `TENANT` request now fails
   closed with HTTP 403 / platform code `40304` instead of a generic validation
   error or a tenant-global row.
3. **Honest unavailable state.** The console service maps `40304` to
   `ORGANIZATION_LOGIN_REQUIRED` before the generic permission-denied mapping.
   The list error state and create drawer render the localized
   organization-login-required message and never present an empty success.
4. **Backend route-contract regression gate.** The backend OpenAPI route test
   helper now maps `PUT` operations, so the provider-default contract operation
   is exercised alongside the other mounted backend operations.

## 3. Verification

Commands and results are recorded in the session closeout:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge test` — 8 passed.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge typecheck` — 0 errors.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx` — 16 passed.
- `node tests/repository-contract.test.mjs` — 41 passed.
- `cargo test -p sdkwork-routes-knowledgebase-backend-api` — 40 passed.
- `cargo test -p sdkwork-routes-knowledgebase-app-api --lib hosted_access::tests` — 7 passed.
- `cargo test -p sdkwork-routes-knowledgebase-app-api --test integration_tenant_isolation --no-run` — compiled.
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` — passed.
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` — passed.

The PostgreSQL-backed ignored integration tests in
`integration_tenant_isolation.rs` were updated to assert the two login lanes and
the `40304` team-space rejection; they require a PostgreSQL test environment and
were not executed in this session.
