# REVIEW-20261221 — /plugins tenant/organization login regression

Status: passed
Owner: SDKWork maintainers
Surface: Enterprise Admin PC `/plugins`
Owning backend: `sdkwork-plugins` (`@sdkwork/plugins-backend-sdk`)

## 1. Scope

This review covers every capability exposed by the `/plugins` page and its owning
`pluginsAdmin` / `featuredShelves` backend operations:

- 客户端预览 / 使用统计: `pluginsAdmin.listPlugins`, `pluginsAdmin.summarizePlugins`,
  `pluginsAdmin.featuredShelves.list`;
- 插件列表: create / update / delete / bulk status over `pluginsAdmin.createPlugin`,
  `updatePlugin`, `deletePlugin`, `setPluginsStatus`, with the injected IAM role directory
  and Drive upload/picker ports;
- 精选插件管理: `pluginsAdmin.featuredShelves.list/upsert/delete`;
- 分类管理: `pluginsAdmin.listCategories/createCategory/updateCategory/deleteCategory/moveCategory/setCategoriesStatus`;
- 下发策略: `pluginsAdmin.getVisibilityPolicy/updateVisibilityPolicy`;
- owning-module app-api reads and installation sync (`plugins.list/retrieve/listCategories/listFeaturedShelves/syncInstallation`).

The page is login-scope neutral: it receives no tenant or organization selector, decodes no
token, and sends no current-scope field. The owning `sdkwork-plugins` backend resolves the
lane from the verified dual-token principal.

## 2. Lane resolution model

| Login lane | Resolved organization scope | Plugin-owned rows | Read-only taxonomy / shelf fallback |
| --- | --- | --- | --- |
| `TENANT` | sentinel `0` | only `organization_id = 0` rows of the verified tenant | tenant-global `0` rows plus the platform tier (`tenant_id = 0`) where declared |
| `ORGANIZATION` | verified positive organization | only that organization's rows in the verified tenant | only the explicitly declared read-only `organization_id = 0` base-data fallback (categories, shelves) |

All plugin, category, shelf, visibility-policy and installation writes bind the resolved
`(tenant_id, organization_id)` exactly. Category and featured-shelf reads are the only
allowlisted base-data fallbacks (`specs/organization-global-fallback.json` in
`sdkwork-plugins`). A `TENANT` request is never widened to every organization, and an
`ORGANIZATION` request never mutates a shared fallback row.

## 3. Findings fixed

1. **App-api verified-principal precedence.** `sdkwork-routes-plugins-app-api` resolved
   tenant, organization, actor and viewer roles from the injected `PluginsAppRequestContext`
   extension first. The extension is a projection of the principal, but a stale or
   principal-less context could override the verified token pair. The resolver now reads
   tenant / organization / actor / role codes from the verified `WebRequestContext`
   principal and uses the extension only for principal-less internal calls.
   Regression tests cover ORGANIZATION, TENANT (absent and `"0"` organization claim), stale
   extension precedence and principal-less fallback.
2. **Backend-api operator identity.** `sdkwork-routes-plugins-backend-api` now resolves the
   operator/audit actor from the verified principal first (falling back to the injected
   context only for internal calls), matching the existing tenant/organization precedence
   fix. The redundant organization derivation in `create_plugin_handler` was removed so the
   create path uses the same resolved scope as every other admin write.
3. **Single-category tier precedence.** The repository's single-row category lookup
   (`get_category`) used `organization_id IN (0, $3)` with `LIMIT 1` and no ordering, and
   omitted the platform tier, so an ORGANIZATION or TENANT write guard could pick a shared
   row instead of the caller's own tier. It now reads the same three tiers as the category
   listings and orders the most specific row first:
   `tenant_id IN (0, $1) AND organization_id IN (0, $3)`, ordered by
   `(tenant_id = $1) DESC, (organization_id = $3) DESC, id DESC`. The in-memory test double
   mirrors the platform fallback.
4. **Honest `40304` state.** The console service maps an organization-bound platform code
   `40304` (on `error.problem.code` or the error code) to `ORGANIZATION_LOGIN_REQUIRED`
   before the generic `403` → `PERMISSION_DENIED` mapping. The page renders localized
   `en-US` / `zh-CN` organization-login-required copy instead of an empty success or a
   permission-denied message.
5. **Scope-neutral source contract.** The plugins service test now rejects
   `organizationId` / `tenantId` identifiers in production source alongside raw HTTP,
   manual auth headers and local business persistence. The module contract and README
   record the dual-lane behavior.

## 4. Verification

Commands were run from `D:\sdkwork-space\sdkwork-enterprise-admin` <!-- WORKSPACE-PATH:allow --> unless noted.

| Command | Result |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-plugins test` | 16 passed, 0 failed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-plugins/tests/pluginsPage.ui.test.tsx` | 36 passed, 0 failed |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-plugins typecheck` | own=0, external=0 |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/auth.integration.test.tsx tests/authSession.test.ts tests/iamSessionRuntime.integration.test.ts` | 29 passed, 0 failed (shared dual-scope session prerequisite) |
| `node tests/repository-contract.test.mjs` | 41 passed, 0 failed |
| `cargo test -p sdkwork-routes-plugins-app-api --lib` (in `sdkwork-plugins`) | 40 passed, 0 failed |
| `cargo test -p sdkwork-routes-plugins-backend-api --lib` | 21 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --lib` | 23 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-service --lib` | 33 passed, 0 failed |
| `cargo test -p sdkwork-intelligence-plugins-repository-sqlx --tests` | 37 passed (lib 23 + integration 14), 0 failed |
| `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root ../sdkwork-plugins` | `tenant isolation SQL standard ok (1 root(s) scanned)` |
| `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` | `api operation patterns check passed` |
| `git diff --check` on the modified plugins files in both repositories | exit 0 |

The PostgreSQL-backed integration tests in `sdkwork-plugins` return early when
`SDKWORK_PLUGINS_POSTGRES_URL` is unset; no live PostgreSQL database was exercised in this
session. The Rust suites above still compile and run the static SQL/predicate regressions.

## 5. Residual notes

- Shared tenant-global / platform category and featured-shelf rows are readable fallback
  rows; writes bind the caller's exact scope and never mutate or claim ownership of a shared
  row. The console currently renders the served rows without a per-row ownership badge.
- Running the API-operation-pattern gate against the whole `sdkwork-plugins` repository
  still reports the module's pre-existing operationId/action contract findings in its
  OpenAPI authority; this behavior-only change did not rename published operations or
  regenerate SDKs.
