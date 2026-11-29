# Enterprise Admin Page/Feature SDK Completeness Review

Status: normative verification ledger
Owner: sdkwork-enterprise-admin
Updated: 2026-11-29
Companion matrix: `REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`
Specs: `../../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`, `../../../sdkwork-specs/BACKEND_UI_SPEC.md`, `../../../sdkwork-specs/SDK_SPEC.md`, `../../../sdkwork-specs/API_SPEC.md`

## 1. Purpose and method

This ledger records the page-by-page audit required by the root `AGENTS.md` "Page Delivery Acceptance"
rule. Every `ConsolePageId` in
`apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-core/src/navigation.ts` was walked
through the chain

```
navigation id → page renderer (src/EnterpriseAdminConsole.tsx or consolePageRegistry)
             → injected service port (feature package services/)
             → owning generated SDK namespace (Pick<...> / generated type)
             → page states (loading / empty / error+retry / validation / success)
             → service test (node:test + SDK-shaped fake) and page test (vitest)
```

Verdicts: `LIVE` (read + write through the owning SDK), `READ-ONLY` (owning SDK reads only),
`CFG` (configuration-derived, no business data), `DEVICE` (device-local presentation only),
`NO-OWNER` (confirmed no owning module; honest unavailable state).

No page consumes `fetch`, `XMLHttpRequest`, `axios`, manual `Authorization` headers, web-storage business
records, mocks, or seeded data. `tests/repository-contract.test.mjs` enforces this scan.

## 2. Defects found and fixed

| # | Defect | Evidence | Fix |
| --- | --- | --- | --- |
| D1 | Matrix row 15 claimed `agents.tools.*` and `agents.auditEvents.list`, but no console code referenced either owning-module namespace. | `grep` over `packages/**/src` found zero `tools`/`auditEvents` call sites before this change. | `enterpriseAdminAgentsService` now ports `ai.agents.tools.list/update` and `ai.agents.auditEvents.list`; `AgentsPage` gained an accessible **Agents / Media tools** tab set with per-tool enablement save; `AgentEditorPage` gained an **Audit events** panel with cursor pagination and escaped raw payload. |
| D2 | Matrix row 11 claimed `agents.experts.retrieve` and `agents.expertCollections.list`, but the page only listed experts, divisions, teams, and personas; the expert persona (the market's core content) was never readable. | `enterpriseAdminExpertsService.ts` had no `retrieve`/`expertCollections` call. | Service now ports `experts.retrieve` and `expertCollections.list`; the drawer loads the locale-scoped persona through `retrieveExpert` with loading/empty/error+retry; a collections panel lists curated collections and opens an expert from a member chip. |
| D3 | Matrix row 11 additionally claimed `agents.expertTeams.retrieve`; the team catalog already returns full records, so no capability used it and the port over-declared. | No page capability needs a second team read. | Removed `retrieve` from the `expertTeams` port and from the matrix row; the package README records the reason. |
| D3a | Matrix rows 41 and 42 claimed `iam.oauth.clients.retrieve` and `enterpriseOrders.retrieve`, but only the publisher order read and the client list are invoked; both ports over-declared the operation. | `grep` of the commerce service showed no `oauthClients.retrieve` / `enterpriseOrders.retrieve` call. | Removed both operations from the port and from the matrix rows. |
| D4 | Matrix row 32 claimed `auditEvents.retrieve`, but `admin-logs` rendered the generic collection page over `ConsolePort`, which only lists and projects rows from the list DTO. | `enterpriseAdminIamService` ported `auditEvents` with `'list'` only. | New dedicated `AuditLogsPage` (`@sdkwork/enterprise-admin-pc-admin-iam/audit-logs`) ports `auditEvents.list` + `retrieve`, with server pagination and a retrieve-backed detail drawer that renders the raw event payload as escaped text. |
| D5 | Matrix rows 2, 5, 6, 15, 25, and 41 used wildcard operation claims (`roles.*`, `enterpriseSeats.*`, …) that hid which operations the console actually invokes, violating matrix truth. | Starred operation cells. | Rows now enumerate the exact wired operation set. |
| D6 | Baseline `pnpm test` was red: `pageRegistryCoverage.ui.test.tsx` waited only 5 s for the lazy page heading, while its Vitest `testTimeout` is 15 s; the cold `/account-visibility` chunk took 5.1 s under the full suite's CPU contention (passed in isolation). | Baseline failure: `1 failed | 272 passed (273)`, `/account-visibility ... 5077ms`. | The heading/status waits use 12 s (below `testTimeout`), with the reason documented in the test. This preserves the assertion — it only stops the wait from timing out on a healthy page. |
| D7 | `SettingsPage` (13 settings pages) had no load retry and kept the previous error visible after a successful reload; nothing tested loading, load failure, or save failure. | `SettingsPage.tsx` set `loading` only; error alert had no action. | Added a `loadFailed` state, a **Reload** action in the load error alert, `setError(null)` on every load, and tests for loading, load failure + retry, and typed save failure. |
| D8 | Several high-traffic pages had no test for their honest empty/validation states even though the states existed: models empty catalog and create-form validation, organization department/member load failures and empty members. | UI suites only exercised the success/mutation path. | Added the missing state tests (see §3 evidence). |
| D9 | A catalog *list* 404 was reported as "the expert does not exist or has been removed", which is wrong for a list endpoint: the owning list handlers answer an empty catalog with `200` and an empty `items` list, so a 404 means the backend-admin route is not published by the deployment. | The production gateway answers `404/40401 "route is not registered in the gateway route manifest"` for the expert backend routes (see §7). | Added `CATALOG_UNAVAILABLE` to the experts service error contract: list/collection reads map 404 to an actionable deployment message, while `retrieveExpert` keeps `NOT_FOUND` for a genuinely missing expert. Covered by service and page tests. |

## 3. PC page ledger (42 pages)

All service tests use a fake that mirrors the generated SDK operation shapes; all page tests inject a
fake service. `settings-preference` rows share `enterpriseAdminSettingsService.test.mjs` and
`packages/sdkwork-enterprise-admin-pc-shell/tests/settingsPages.ui.test.tsx`.

| # | Page | Verdict | Wired operations (owning module) | Page states tested |
| --- | --- | --- | --- | --- |
| 1 | `overview` | LIVE | IAM `organizations.retrieve`, `organizationMemberships.roster.list`, `enterpriseSeats.list`, `enterpriseOrders.list`, `auditEvents.list`; agents `agents.list` | loading, empty metrics, partial-capability limitation, permission error, retry |
| 2 | `accounts` | LIVE | IAM `departments.list/create/update/delete`, `organizationMemberships.roster.list`, `organizationMemberships.departments.update`, `users.list/create/update/delete` | department load failure + retry, member load failure + retry, empty members, membership removal confirm, zh/en copy |
| 3 | `account-visibility` | LIVE | Settings `enterpriseAdmin.preferences.retrieve/update` | loading, load failure + reload, save failure, live sections |
| 4 | `account-egress` | NO-OWNER | — | honest no-owner copy |
| 5 | `roles` | LIVE | IAM `roles.list/retrieve/create/update/delete`, `roles.permissions.list/create/delete`, `permissions.list`, `permissions.resources.list`, `roleBindings.list/create/update/delete` | loading, error + retry, permission denied, tab keyboard, create/edit/delete, partial save |
| 6 | `seats` | LIVE | IAM `enterpriseSeats.list/create/delete/bulkRelease/export`, `enterpriseSeatPolicies.list/create/retrieve/update/delete`, `enterpriseSeatBlacklist.list/create/delete` | loading, error, permission denied, individual + bulk release, policy precedence |
| 7 | `models` | LIVE | Models `ai.models.list/create/update/delete`, `ai.modelVendors.list` | loading, empty catalog, create validation, error + retry, create/edit/delete, all seven create types |
| 8 | `playbooks` | NO-OWNER | — | honest no-owner copy |
| 9 | `skills` | LIVE | Skills `skillPackages.list/retrieve/update/delete`, `artifacts.list`, `skillCategories.list` | loading, empty, error + retry, status update, delete |
| 10 | `suites` | NO-OWNER | — | honest no-owner copy |
| 11 | `experts` | READ-ONLY | Agents `experts.list/retrieve`, `experts.divisions.list`, `expertTeams.list`, `expertPersonas.list`, `expertCollections.list` | loading, empty, error + retry, persona loading/empty/error+retry, collections and empty collection |
| 12 | `instructions` | LIVE | Prompts `definitions.list/create`, `versions.list/create/publish`, `bindings.list` | loading, empty, error + retry, create, publish |
| 13 | `connectors` | LIVE | MCP `mcpAdmin.listServers/createServer/updateServer/deleteServer`, `listConnectors/upsertConnector/deleteConnector`, `listCategories`, `listTools(include_disabled)/listResources/listPrompts`, `listInvocations` | loading, empty, error + retry, permission denied, create/delete, detail tabs, include-disabled, pagination |
| 14 | `buddy-apps` | NO-OWNER | — | honest no-owner copy |
| 15 | `agents` | LIVE | Agents `agents.list/create/retrieve/update/restore`, `agents.status.create`, `agents.sessions.create`, `agents.turns.stream`, `agentCategories.list`, `agents.tools.list/update`, `agents.auditEvents.list` | list loading/empty/error, editor load/save/publish/archive, media-tools loading/empty/error+retry/save, audit events loading/empty/error+retry/load-more |
| 16 | `observability` | READ-ONLY | Log `requestLogs.list/retrieve/statusSummary.retrieve` | loading, error + retry, status-class filtering, detail, honest duration-unavailable |
| 17 | `client-capabilities` | CFG | `specs/components.selected.json` + runtime component status | component status rendering, locale |
| 18 | `client-customization` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 19 | `client-landing` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 20 | `client-assistant` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 21 | `client-sharing` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 22 | `client-packaging` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 23 | `client-features` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 24 | `client-downloads` | READ-ONLY | Appstore `releases.list/retrieve`, `releases.artifacts.list`, `downloadGrants.create`, `marketReleases.list`, `marketChannels.list` | loading, empty, error + retry, grant download, no URL construction |
| 25 | `subscription` | READ-ONLY | IAM `enterpriseOrders.list`, `enterpriseGrants.list` | loading, empty, error + retry |
| 26 | `member-usage` | READ-ONLY | Agents `usage.summary.retrieve` (user dimension), `usage.records.list` | loading, empty, error + retry, grouped rows |
| 27 | `organization-usage` | READ-ONLY | Agents `usage.records.list` + IAM `organizationMemberships.roster.list`, `departments.list` (console composition; honest `unattributed`) | loading, empty, error + retry, composed department rows |
| 28 | `application-usage` | READ-ONLY | Agents `usage.summary.retrieve` (application dimension), `usage.records.list` | loading, empty, error + retry |
| 29 | `usage-details` | READ-ONLY | Agents `usage.records.list` (cursor pagination) | loading, empty, error + retry, next cursor |
| 30 | `analytics` | READ-ONLY | Agents `usage.summary.retrieve`, `usage.records.list` (bounded client aggregation) | loading, empty, error + retry, summary/metrics |
| 31 | `analytics-details` | READ-ONLY | Agents `usage.records.list` (bounded client aggregation) | loading, empty, error + retry, dimension rows |
| 32 | `admin-logs` | READ-ONLY | IAM `auditEvents.list`, `auditEvents.retrieve` | loading, empty, error + retry, server pagination, retrieve detail payload |
| 33 | `conversation-logs` | READ-ONLY | Agents `sessions.list/retrieve`, `sessionItems.list`, `turns.list` | loading, empty, error + retry, scope-required, detail drawer |
| 34 | `security` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 35 | `client-security` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 36 | `company-info` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 37 | `appearance` | DEVICE | device-local theme/locale presentation only | theme migration, invalid storage fallback |
| 38 | `proxy` | LIVE | Settings `preferences.retrieve/update` (secrets stay in deployment key management) | shared settings states |
| 39 | `network` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 40 | `metering` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 41 | `open-platform` | LIVE | IAM `iam.oauth.clients.list/create/update/delete`, `apiKeys.list/create/revoke/rotate`, `installations.list` | loading, empty, error + retry, permission denied, create/revoke/rotate |
| 42 | `orders` | LIVE | IAM `publisherEnterpriseOrders.list/retrieve`, `enterpriseOrders.update/cancel/terminate`, `events.list` | loading, empty, error + retry, cancel with/without reason, terminate, event timeline |

## 4. Non-PC surface ledger

| Surface | Page | Owning SDK | Verdict | Evidence |
| --- | --- | --- | --- | --- |
| H5 | login / overview / files | IAM app SDK, Drive app SDK | LIVE | IAM session projection tests; Drive files service/hook/page tests (loading, empty, error, retry, load-more, upload refresh) |
| WeChat mini program | login / overview / files | IAM app SDK, Drive app SDK | LIVE | session restore/continuation tests; Drive port and files page tests; host adapter tests |
| Flutter | login / overview / files | `sdkwork_iam_app_sdk`, `sdkwork_drive_app_sdk_generated_flutter` | LIVE | `flutter test` 101 tests: session, routing, auth gate, overview projection, Drive upload controller |

## 5. Verification evidence

Commands run from the repository root unless noted. Exact final results:

```
pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck
  typecheck-strict: 15 project(s), own=0, external=224, scope=own   (exit 0)

pnpm verify                                                          (exit 0)
  check:  typecheck + SDKWork standards gates, repository baseline, workspace layout,
          docs, manifest, pnpm scripts, composition, API assembly — all pass
  test:   node:test all suites green — 604/604, 399/399, 83/83, 81/81
          vitest 303/303 (28 files)
          flutter 101/101
  build:  PC + H5 cloud.production and the mini program built
          (apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/)

node --test tests/repository-contract.test.mjs                      (exit 0)
  32/32 pass — 42-page matrix coverage and forbidden-pattern scan
```

Targeted evidence for the repaired packages (from `apps/sdkwork-enterprise-admin-pc`):

```
node --test packages/sdkwork-enterprise-admin-pc-admin-experts/tests/*.test.mjs          → 23 pass
node --test tests/experts.backend-contract.test.mjs                                      → 6 pass
node --test packages/sdkwork-enterprise-admin-pc-admin-agents/tests/*.test.mjs           → 68 pass
node --test packages/sdkwork-enterprise-admin-pc-admin-iam/tests/*.test.mjs              → 77 pass
vitest run packages/.../admin-experts/tests packages/.../admin-agents/tests \
  packages/.../admin-iam/tests/auditLogsPage.ui.test.tsx \
  packages/.../shell/tests/{pageRegistryCoverage,settingsPages,organizationMembersPage}.ui.test.tsx \
  packages/.../admin-models/tests/modelsPage.ui.test.tsx                                 → 9 files, 126 tests pass
```

Backend-side parity proof (from `../sdkwork-agents`):

```
cargo test -p sdkwork-intelligence-agents-service --lib \
  serves_the_same_expert_catalog_on_the_backend_admin_surface
  → test result: ok. 1 passed; 0 failed (435 filtered out)
```

This owning-module test mounts both surfaces and asserts that every backend-admin expert route returns
the same status and byte-identical JSON body as its `/app/v3/api` counterpart (divisions, list, detail,
teams, team detail, personas, collections). It proves the handlers and payloads behind the console's
generated SDK are the real catalog query, not a second implementation.

## 6. Deliberate boundaries and residual decisions

- `agents.tools.update` exposes the typed boolean tenant configuration (`enabled`, optional
  `saveToDriveDefault`). The generated body also accepts free-form `defaultArguments` and an optional
  `expectedVersion`; the list operation does not return a version token and the console has no owning-module
  schema to validate arbitrary default arguments, so it sends neither rather than inventing a version or
  accepting unvalidated JSON. Extending this requires an owning-module contract decision.
- `expertPersonas.list` (whole-catalog locale sync) is implemented in the experts service for catalog sync
  tooling but is intentionally not rendered by the page; the page reads personas through `experts.retrieve`.
- `account-egress`, `playbooks`, `suites`, and `buddy-apps` remain confirmed no-owner capabilities. They
  render the honest unavailable state and must be revisited only when an owning module publishes a contract.
- Human-decision residuals that are not SDK defects remain unchanged: brand media/launch, exclusive
  multi-department attribution, live end-to-end execution evidence, and p95 cost in analytics.

## 7. Experts frontend/backend alignment (2026-11-29)

The experts page consumes only `sdkwork-agents`; this section records the explicit FE↔BE check requested
after the page audit. Authority chain:

```
AdminExpertsPage
  → enterpriseAdminExpertsService (injected client.ai.agents.* port)
  → @sdkwork/agents-backend-sdk (generated from agents-backend-api.openapi.yaml)
  → sdkwork-agents backend-admin routes
```

### 7.1 Static alignment (automated)

`apps/sdkwork-enterprise-admin-pc/tests/experts.backend-contract.test.mjs` is a committed gate that reads
the owning module's authority and generated SDK and asserts:

- `agents.experts.list/retrieve`, `agents.experts.divisions.list`, `agents.expertTeams.list`,
  `agents.expertPersonas.list`, and `agents.expertCollections.list` are `GET` operations with
  `AuthToken` + `AccessToken`, `x-sdkwork-permission: ai.agents.read`, and tenant scope;
- the generated SDK maps `/ai/expert_divisions`, `/ai/experts`, `/ai/experts/{slug}`, `/ai/expert_teams`,
  `/ai/expert_personas`, and `/ai/expert_collections` with the `page`/`page_size`/`q`/`division`/`locale`
  parameters the console sends, and unwraps `page`/`item` envelopes;
- every response field the parsers read is declared by the generated DTOs, and the parsers round-trip a
  DTO built from that schema without inventing or dropping data;
- the page envelope exposes `items` and the `pageInfo` metadata the service reads.

`node --test tests/experts.backend-contract.test.mjs` → **6/6 pass**.

### 7.2 Live deployment probe

Unauthenticated probes against the deployed cloud gateway (`https://api.sdkwork.com`) on 2026-11-29:

| Probe | Result | Interpretation |
| --- | --- | --- |
| `GET /backend/v3/api/ai/agents` | `401` | The agents backend surface is published and requires auth. |
| `GET /backend/v3/api/ai/experts` | `404` `{"code":40401,...,"detail":"route is not registered in the gateway route manifest","reason":"route-not-in-manifest"}` | The deployed manifest predates the expert backend routes. |
| `GET /backend/v3/api/ai/expert_collections` | `404` same reason | Same deployment gap. |
| `GET /backend/v3/api/settings/enterprise_admin/preferences` | `404` same reason | Another backend route newer than the deployed manifest, corroborating a stale manifest rather than an agents-only defect. |
| `GET /app/v3/api/ai/experts` | `401` | The app-api expert route is published; only the backend-admin mirror is missing from the manifest. |

The current module source mounts the backend routes (`expert_catalog::backend_routes()` in
`http.rs`) and its assembly generates the route manifest from the OpenAPI authority, so a gateway rebuilt
from the current `sdkwork-agents` assembly will register them. No console, SDK, or owning-module contract
change is needed for this gap.

### 7.3 Console behaviour for the deployment gap

Because a list-endpoint 404 cannot mean "expert removed", the experts service now raises
`CATALOG_UNAVAILABLE` for 404 on list/collection reads and the page renders
"The expert catalog backend route is not available in this deployment. Verify the sdkwork-agents
backend-admin routes are deployed and registered in the gateway route manifest." (zh-CN parity kept).
`retrieveExpert` still maps 404 to `NOT_FOUND` for a genuinely missing expert or persona.

### 7.4 Remediation and re-verification

Follow `docs/runbooks/experts-backend-alignment.md`: rebuild/redeploy the cloud gateway from the current
agents assembly, re-probe `/backend/v3/api/ai/experts` until it answers `401` unauthenticated, then run the
authenticated probes and confirm the `200` `data.items` / `data.item` envelopes. The static contract gate
and the package tests stay green throughout.
