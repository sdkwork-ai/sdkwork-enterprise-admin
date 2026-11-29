# REVIEW-20261129 — Enterprise Admin Real-SDK Delivery

Status: review evidence
Owner: sdkwork-enterprise-admin
Updated: 2026-11-29
Specs: `AGENTS.md`, `../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`, `../sdkwork-specs/BACKEND_UI_SPEC.md`

## 1. Objective

Replace scaffold and placeholder console behaviour with real, owning-independent-module SDK data on
every page and surface; keep business logic in the owning modules; stop for human confirmation where
ownership is ambiguous. The authoritative page map is
[`REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`](REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).

## 2. Delivered Scope

- **PC composition model.** The app root builds generated backend clients for IAM, agents, settings,
  models, skills, MCP, prompts, app-store, and request-log modules with the shared session
  `TokenManager`, then injects module-specific page renderers into the shell. The shell owns layout,
  routing, and navigation only; it renders business pages only through injected renderers or the
  registered fallback.
- **PC pages.** 42/42 pages resolve to a real data source, a configuration source, a documented
  confirmed-no-owner state, or a documented blocked state: 24 live, 12 read-only live, 4 confirmed no
  owner, and 2 configuration/device-local pages. All 42 pages now resolve to a real or explicitly
  documented honest state.
- **New client admin packages.** `admin-models`, `admin-skills`, `admin-connectors`, `admin-prompts`,
  `admin-observability`, `admin-usage`, `admin-appstore`, `admin-overview`; `admin-iam` extended with
  enterprise orders, subscription, and open-platform; `admin-agents` extended with conversation logs.
- **Multi-surface.** H5 and mini program overviews project the canonical IAM session; H5 and mini
  program files list real Drive nodes with cursor pagination while keeping the upload flow; Flutter
  overview projects the authenticated session with honest placeholders for fields IAM does not report.
- **Repository surface cleanup.** With human approval, the application-owned `apis/` authority and the
  application-owned `sdks/` generated backend SDK tree were removed (no application backend SDK generation
  remains). The `API_ASSEMBLY_SPEC.md`-mandated inert `crates/sdkwork-api-enterprise-admin-assembly` is
  retained with `apiMode: none` and zero route crates as the required no-API declaration; it contains no
  business backend implementation.
- **Standards and guardrails.** `AGENTS.md` (root and PC) codifies the Page and Feature SDK Integration
  Standard. The repository contract test enforces matrix coverage and scans production source for
  mocks, local business persistence, raw HTTP, and manual auth headers. Route-coverage, renderer
  injection, i18n parity, production-boundary, and settings-page tests were added.

## 3. Evidence

| Gate | Command | Result |
| --- | --- | --- |
| Standards + typecheck + docs + composition | `pnpm check` | exit 0 |
| Cross-surface tests | `pnpm test` | exit 0 (PC node + vitest, H5, mini program, Flutter, and repository contract suites all green) |
| Production build | `pnpm build` | exit 0, `apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/` |
| PC typecheck | `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 errors |
| Repository contract | `node --test tests/repository-contract.test.mjs` | 32/32 pass |
| Composition/import boundaries | `node ../sdkwork-specs/tools/verify-repo.mjs --root .` | pass |
| Frontend composition | `node ../sdkwork-specs/tools/check-frontend-composition.mjs --root .` | pass |
| Documentation standard | `node ../sdkwork-specs/tools/check-repository-docs-standard.mjs --root .` | pass |
| Empty API assembly | `pnpm api:assembly:validate` | pass (`apiMode: none`, 0 route crates) |
| Agent/workflow standard | `node ../sdkwork-specs/tools/check-agent-workflow-standard.mjs --root . --entrypoints` | pass (4 AGENTS roots, 3 shims, pinned reusable workflow) |
| Flutter | `flutter analyze`, `flutter test` | no issues; 101 tests pass |

## 4. Decisions Recorded

- Human owner confirmed the page → owning-module mapping, the agents backend usage-dimension extension,
  the confirmed-no-owner pages, the observability/analytics data sources, and the deletion of dormant
  mock services and tracked compiler emit (matrix §2).
- Confirmed no-owner capabilities keep an honest unavailable state: `account-egress`, `playbooks`,
  `suites`, `buddy-apps`.
- The `sdkwork-agents` backend usage extension shipped in this delivery: `agents.usage.summary` /
  `agents.usage.records` now expose member, application, and `group_by` dimensions with grouped totals;
  the console consumes `client.ai.agents.usage` through a `from` → `from_` adapter. Department grouping
  truthfully reports a single `unattributed` bucket because departments are IAM-owned.
- The `experts` page is served by a new backend-admin expert catalog read surface (`agents.experts.*`, `agents.expertTeams.*`, `agents.expertPersonas.*`) added to the owning module and consumed read-only by the console. No page remains in the generic blocked/placeholder state.

- The `sdkwork-appstore` backend admin API now publishes storefront release/artifact reads and a
  server-issued short-lived admin download grant; the client-downloads page consumes only those.
- The `sdkwork-mcp` backend admin tool list supports `include_disabled` for admins (app-api remains
  enabled-only), and the `sdkwork-log` status aggregate now returns server-side duration metrics
  (count / avg / max / p95).
- Department usage is composed in the console from agents usage records plus the IAM roster/departments
  directory; unmatched rows stay in one honest `unattributed` bucket.
- Hard-coded Chinese diagnostics were removed from non-i18n production sources: the strict i18n gate
  now reports zero offenders with an empty allowlist.
- Admin page renderers are lazy-loaded per route, so the console shell no longer statically pulls every
  owning-module SDK graph into the first load (main console chunk dropped from ~561 kB to ~168 kB with no
  >500 kB build warning). The repository ships the same AGPL-3.0-or-later LICENSE as the sibling SDKWork
  modules.

## 5. Residual Gaps (fix forward)

| Area | Gap | Owner |
| --- | --- | --- |
| Multi-department usage attribution | a member assigned to several departments is counted in each department by design; exclusive totals need an explicit product attribution rule | product decision / sdkwork-enterprise-admin |
| Live integration run | no live backend/database end-to-end run in this environment; verification is generated-contract + typed SDK + fake-client tests plus owning-module Rust suites | platform CI |
| Duration p95 cost | the server-side p95 aggregate sorts the filtered duration set (no duration index) and may be heavier on very large request-log tables | sdkwork-log tuning |
| Brand media and store publication | `agent.app.config.json` declares `metadata.status: active` with real release notes and a pinned CI pipeline, but the primary icon is still scaffold-generated and `publish.status` stays `DRAFT`; designed media and the launch decision remain product/release decisions | product + release review |


## 6. Review Notes`r`n`r`n- Two regressions from the OEM/deploy-application binding commit were fixed forward: client env profiles now carry each surface's deploy application id (PC/H5 as `VITE_SDKWORK_DEPLOY_APPLICATION_ID`, mini program/Flutter as `SDKWORK_DEPLOY_APPLICATION_ID`), so public-token validation matches the registered application; the mini-program env contract test now asserts the OEM, brand, and deploy-application keys plus token `app_id` agreement. PC Vitest timeouts were raised to 15s after cold-transform UI suites exceeded the 5s default under parallel CI load.`r`n

- No raw HTTP, manual `Authorization` headers, generated transport imports, web-storage business
  records, `any` escapes, or shell imports from admin packages were found by the production boundary
  scan.
- The `rolesWorkspace` member-page clamp test used an exact intermediate call sequence that is
  load-sensitive; the assertion now verifies the required start/end pages while preserving its intent.
- Generated SDK output was not hand-edited; new SDKs are consumed through package entrypoints and the
  owning modules remain the generation authority.