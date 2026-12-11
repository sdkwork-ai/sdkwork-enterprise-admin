# Enterprise Admin Full Regression & WorkBuddy Alignment Review (2026-12-10)

Status: verification ledger for the 2026-12-10 full regression round
Owner: sdkwork-enterprise-admin
Companion matrix: `REVIEW-20261129-enterprise-admin-page-sdk-matrix.md` (§8.2 known owning-module gaps)
Specs: `../sdkwork-specs/SOUL.md`, `APP_SDK_INTEGRATION_SPEC.md`, `BACKEND_UI_SPEC.md`,
`APP_PC_ARCHITECTURE_SPEC.md`, `APP_PC_REACT_UI_SPEC.md`, `FLUTTER_APP_MOBILE_ARCHITECTURE_SPEC.md`,
`APP_FLUTTER_UI_SPEC.md`, `DART_CODE_SPEC.md`

## 1. Method

Full-surface regression against the current `main` baseline (HEAD `7db545e` at round start):
`pnpm check`, `pnpm test`, `pnpm build:pc:prod:cloud`, `node --test tests/repository-contract.test.mjs`,
plus per-gate isolation of every `pnpm check` step. WorkBuddy capability baseline taken from the
official documentation sitemap and pages fetched 2026-12-10 (`workbuddy.ai/docs/zh/workbuddy/*`:
Overview, Connector, Automation, Data-Management, invoice, and the full zh sitemap listing).
Sibling owning-module surfaces were inventoried from generated backend SDK OpenAPI authorities
(read-only; no sibling source edited except the single IAM build-blocking defect in §2, D2).

## 2. Defects found and fixed in this round

| # | Defect | Evidence | Fix |
| --- | --- | --- | --- |
| D11 | `pnpm check` red: Flutter 3.50.2 deprecates `package:flutter/material.dart`, `package:flutter/cupertino.dart`, `GlobalMaterialLocalizations`, `GlobalCupertinoLocalizations`; 38 info diagnostics made `flutter analyze` exit 1, failing the whole check gate before standards gates ran. | `flutter analyze` → 38 `deprecated_member_use` infos, exit 1 (Flutter 3.50.2, Dart 3.14.2). All other check steps isolated green (see §3). | Migrated the Flutter surface to the replacement packages: `material_ui ^1.13.0` + `cupertino_ui ^1.1.8` added to root, `commons`, and `shell` pubspecs (`pubspec.lock` regenerated); 24 Dart files switched imports; the i18n generator template (`scripts/generate-i18n.mjs`) switched so regenerated `shell_localizations.dart` stays migrated; 7 files that consume `Global*Localizations` now `hide GlobalMaterialLocalizations, GlobalCupertinoLocalizations` from `flutter_localizations` and take them from `material_ui`/`cupertino_ui`. `dart format` applied to touched files only. |
| D12 | PC production build red: `pnpm build:pc:prod:cloud` failed in full `tsc` on a sibling-owned error — `sdkwork-iam` `AuthPage.tsx:797` passed `accountTypesForMode[0]` (`SdkworkAuthAccountType \| undefined` under `noUncheckedIndexedAccess`) to `setAccountType`. The console's scoped typecheck (`own=0`) could not see it; the build's full typecheck could. | Build log TS2345 at `../../../sdkwork-iam/.../AuthPage.tsx(797,20)`; sibling repo clean on `main` at round start, so the defect is at the sibling HEAD, not local drift. | Fixed forward in the owning repository (`sdkwork-iam`, `AuthPage.tsx`): hoist `accountTypesForMode[0]` to `firstAccountType` and return early when `undefined` (the empty-list case previously guarded by `length === 0`; semantics unchanged). Verified with the owning package's `typecheck` and `test` (both exit 0) and by the now-green console production build. |

No other production-code defects were found: the 44-page matrix stayed truthful
(`tests/repository-contract.test.mjs` 38/38), PC scoped typecheck `own=0` across 18 projects,
and the forbidden-pattern scan stayed clean.

## 3. Regression evidence (exact commands, this round)

```
node --test tests/repository-contract.test.mjs          → 38/38 pass (exit 0)
pnpm check (before fix)                                  → exit 1 at Flutter analyze (D11); all 15 standards gates isolated exit 0, client-env/OEM check exit 0, PC typecheck own=0
flutter analyze (after D11)                              → No issues found (exit 0)
flutter test (root suite)                                → All tests passed (exit 0)
pnpm check (after fix)                                   → exit 0 (typecheck all surfaces + client-env + 15 standards gates + Flutter TLS)
pnpm test                                                → exit 0 (node:test root 434/434; PC vitest 35 files / 367 tests; H5, mini-program, Flutter suites green within the run)
pnpm build:pc:prod:cloud (before D12 fix)                → exit 1, TS2345 in sibling sdkwork-iam AuthPage.tsx:797
pnpm --filter @sdkwork/auth-pc-react typecheck (iam)     → exit 0
pnpm --filter @sdkwork/auth-pc-react test (iam)          → exit 0
pnpm build:pc:prod:cloud (after D12 fix)                 → exit 0, built to apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/
```

Follow-up slices in the same round (automation page, commerce memberships/promotions,
knowledge/memory pages; console now 46 pages):

```
pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge typecheck → own=0 (exit 0), 19 PC projects own=0 overall
pnpm --filter @sdkwork/enterprise-admin-pc-admin-agents test          → node:test 75/75 (incl. automations service)
pnpm --filter @sdkwork/enterprise-admin-pc-admin-commerce test        → 26/26 (incl. memberships/promotions)
pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge test       → node:test 4/4; vitest knowledgePages 5/5
cargo test -p sdkwork-commerce-promotion-service --lib (promotion)    → 47/47; repository cargo check exit 0
pnpm check / pnpm test / pnpm build:pc:prod:cloud (final)             → all exit 0 (PC vitest 37 files / 384 tests)
node --test tests/repository-contract.test.mjs                        → 38/38 at 46 pages
```

Residual pre-existing noise, not introduced here: `dart format --set-exit-if-changed` over the
whole Flutter tree reports drift in files this round did not touch (formatter version drift under
Dart 3.14); only touched files were formatted, to keep the diff minimal. Sibling-owned external
typecheck errors remain `external=229` in the scoped PC gate (owned by originating repositories).

## 4. WorkBuddy official capability alignment

Source: official docs sitemap `workbuddy.ai/docs/sitemap-workbuddy-zh-workbuddy.xml` (38 zh pages)
and page bodies fetched 2026-12-10. The public docs describe the end-user client and account
surface; no public WorkBuddy Enterprise admin-console specification is published in the sitemap,
so enterprise-admin alignment is assessed against (a) the client capabilities an enterprise
console must govern and (b) industry-standard enterprise AI-admin scope. Verdicts:

| WorkBuddy official capability (docs page) | Enterprise console counterpart | Verdict |
| --- | --- | --- |
| Experts center (`Expert-Center`), expert teams/personas | `experts` (READ-ONLY over agents backend catalog) | Aligned, deployment-dependent: backend-admin routes must be present in the deployed gateway manifest (re-probe required before release; §5). |
| Skills (`Skills`) upload/distribution | `skills` (LIVE over skills backend SDK) | Aligned. |
| Connectors: built-in + custom MCP connectors, enable/disable (`Connector`) | `connectors` (LIVE over mcp backend-admin: servers/connectors/tools/resources/prompts/invocations) | Aligned for MCP; see IM-platform row below. |
| Model configuration (`Model-Configuration`) | `models` (LIVE, 7 canonical types) | Aligned. |
| Tasks / conversation / results (`Create-Task`, `Task-Management`, `Conversation`, `Results`) | `agents` + `conversation-logs` | Aligned for admin observation; end-user task execution belongs to the client apps, not this console. |
| Automation: scheduled/recurring tasks, templates, run history, test-run (`Automation`) | `playbooks` page (Automations) over `sdkwork-agents` `agents.tasks.*`/`agents.taskRuns.*` | **Aligned 2026-12-10.** The agents backend-admin surface already publishes agent/session-scoped scheduled tasks (one-time + cron, timezones, misfire/overlap policies, optimistic versions) with pause/resume/cancel/execute-now and run history with retry/cancel; the formerly no-owner `playbooks` page now governs them. Task *templates* as reusable starting points remain a client-side concept with no backend-admin template operation. |
| Data management: shared files/tasks, share-link copy/revoke, archive/restore (`Data-Management`) | `client-sharing` (Settings PREF, no verified enforcement consumer) | **Partial / release-blocked.** Policy persistence exists; share-link lifecycle governance and runtime enforcement are not verified (§5). |
| Platform integration: Slack / Telegram / Discord bots (`Platform-Integration/*`) | `connectors` (MCP) only | **Gap.** No console surface governs IM-platform bot credentials/bindings. Owning module unidentified; `sdkwork-connect`/`sdkwork-im` exist in the workspace but no mapping has been human-confirmed for this console. Stop-for-confirmation item. |
| Assistant remote control (`Assistant-Remote-Control`) | None | **Gap (unscoped).** No page, no identified owning admin API. Product must decide whether remote-control governance is enterprise-console scope. |
| Subscription, credits, usage, billing (`Subscription`, `credits`, `usage`, `billing`, `pricing`) | `subscription`, `member-usage`, `organization-usage`, `application-usage`, `usage-details`, `analytics*`, `orders`, `commerce`, `seats`, `metering` | Mostly aligned; export and department attribution remain release-blocked (§5); `metering` is PREF-only. |
| Invoice download/management (`invoice`) | No invoice surface (`commerce` covers orders/payments/refunds) | **Gap.** Invoice issue/list/download capability not present in the commerce page. Owning operation unidentified in current IAM/Order/Payment wiring; requires owning-module confirmation before any UI is added. |
| System settings (`System-Settings`), help/feedback | `security`, `client-security`, `company-info`, `appearance`, `proxy`, `network`, `client-*` settings pages | Aligned as preference persistence; enforcement unverified for security/network/proxy/metering (§5). |

Already-aligned enterprise scope with no WorkBuddy-client-docs counterpart but industry-standard:
organization/departments/members, directory visibility, RBAC roles/bindings, seat lifecycle +
policies + blacklist, custom instructions, open platform (OAuth clients/API keys/installations),
admin audit logs, request-log observability, CloudRouter seat consumption, client downloads via
short-lived grants, personal workspace. These remain LIVE/READ-ONLY as recorded in the matrix §8.

## 5. Release-blocked items (re-verified this round; unchanged ownership)

These are not frontend defects and cannot be fixed inside this frontend-only repository
(AGENTS.md frontend-only boundary). Each needs its owning module plus SDK regeneration, and/or a
human product decision. The console must keep rendering honest states for them:

1. **Policy enforcement (PREF)** — `security`, `client-security`, `proxy`, `network`, `metering`
   persist Settings preferences with no verified runtime consumer (MFA/session/device/watermark/
   DLP/network/proxy/budget). UI already labels runtime effect unverified. Release must not count
   these controls as active until each key has an owning runtime, consume path, and integration test.
2. **Usage export** — `usage-details` has no owning-module export operation; navigation no longer
   advertises export. Needs an authorized/audited export contract in `sdkwork-agents`.
3. **Department attribution** — `organization-usage` composes client-side and falls back to a single
   honest `unattributed` bucket; durable department membership on turn records is owning-module work.
4. **Experts/settings gateway routes** — **re-probed 2026-12-10: closed at the route layer.**
   Unauthenticated probes against `https://api.sdkwork.com` for agents, experts,
   expert_collections, settings enterprise_admin preferences, knowledge spaces, memory spaces,
   memberships/team_subscriptions, and promotions/campaigns all answer `401` (registered,
   authentication required), replacing the 2026-11-29 `404 route-not-in-manifest` evidence.
   Authenticated envelope verification with a real tenant credential remains release evidence.
   The console keeps mapping list 404 to actionable `CATALOG_UNAVAILABLE` as a forward guard.
   The 79-key consumer trace was also refreshed 2026-12-10: every enterprise_admin preference
   key was searched across 19 workspace repositories (iam, settings, agents, cloudrouter,
   gateway, appbase, drive, mcp, appstore, order, payment, log, knowledgebase, memory,
   membership, promotion, birdcoder2, company/portal/manager/aiadmin clients); outside the
   settings contract definition itself, no runtime consumer reads these preferences, confirming
   the PREF verdict in item 1. Same-name hits elsewhere (welcome/branding/proxy identifiers)
   are unrelated local code, not preference consumption. IM platform governance was likewise
   inventoried: `sdkwork-im` backend operations are internal social-runtime sync/ops surfaces
   (`social.runtime.*`, `social.sharedChannelPolicies.*`) with no tenant bot-governance API, so
   Slack/Telegram/Discord-style integration governance remains without an owning surface.
5. **Join approval & enterprise IdP lifecycle** — no member join-approval operation and no
   SSO/SCIM data-source lifecycle in the current IAM authority (OAuth client admin ≠ IdP lifecycle).
6. **Confirmed no-owner (3)** — `account-egress`, `suites`, `buddy-apps` render the honest
   unavailable state. (`playbooks` left this set on 2026-12-10 when automation ownership was
   assigned to `sdkwork-agents`; see §4.)
7. **Release identity** — `agent.app.config.json` remains `publish.status: DRAFT`, version `0.1.0`
   DEV channel, scaffold placeholder icon, no screenshots/store listings. Commercial release
   requires brand media, channel promotion, and the release checklist in AGENTS.md.
8. **Live/runtime evidence** — authenticated E2E (login → representative pages per surface),
   real PostgreSQL execution of owning-module migrations, and deployed-gateway probes remain
   outstanding environment evidence, as recorded in the completeness ledger §§5, 9–12.

## 6. Sibling backend inventory (not yet consumed by this console)

Generated backend OpenAPI authorities inventoried read-only on 2026-12-10. Presence of an API
does **not** by itself authorize console integration: permission surface and tenant scoping must
match this console's `iam:self` tenant-admin credential (AGENTS.md tenant-identity standard).

| Module | Backend operations | Permission family | Fit assessment |
| --- | --- | --- | --- |
| `sdkwork-membership` | 26 (plans, package groups/packages, members, entitlements, team subscriptions/seats, programs) | `commerce.memberships.*` | **Integrated 2026-12-10 (narrowed by evidence).** Handler inspection (`admin_router.rs`) proves tenant scope is resolved from the backend principal for team subscriptions; the plan catalog itself is platform-global across audiences (personal/token, angel/investment, board/community), so the console exposes read-only `teamSubscriptions.list` + `plans.list` with audience forced to `team`, and deliberately does not expose global catalog mutations. Membership team-seat operations are not wired: IAM enterprise seats remain authoritative in this console and the parallel TokenBank seat system must not be double-governed here. |
| `sdkwork-promotion` | 34 (overview, offers, coupon stocks, codes/batches, campaigns, user coupons, ledger, redemptions, settlements/releases) | `commerce.marketing.*` | **Integrated 2026-12-10 (scoped slice).** Backend subject (`PromotionAdminScope::new(tenant_id, organization_id, user_id)`) proves tenant scoping. The console exposes `campaigns.list/create/update/delete` + `offers.list` (read-only). Sensitive operations (code reveals/exports, reissues, voids, extensions, settlements/releases, coupon stocks) are deliberately not exposed to tenant admins. Owning-module defect fixed forward in `sdkwork-promotion`: campaigns list ignored `status` and the OpenAPI shared Status enum (`active`/`disabled`) contradicted the 7-state campaign lifecycle; repository now filters by status, service validates the lifecycle enum, API authority corrected, SDK regenerated (`publish-core check/build` green, service tests 47/47). Pre-existing app-SDK generation failure (`codes.redemptions.create missing permission`) is unchanged and unrelated. |
| `sdkwork-knowledgebase` | 52 (spaces, sources, indexes, retrieval profiles/traces, OKF bundle/candidates, provider credentials/health, compliance audit export/anonymize) | `knowledge.platform.manage` | **Integrated 2026-12-10 (read-only).** Every sampled backend operation declares dual-token auth with `x-sdkwork-tenant-scope: tenant`; runtime resolves tenant via Postgres RLS (`require_postgres_rls_tenant_id`); `knowledge.platform.manage` and finer `knowledge.spaces.read`/`knowledge.okf.*` permissions exist in the IAM module catalog and are grantable to tenant roles. New `knowledge-bases` page (46-page console) over `spaces.list`, `spaces.members.list`, `sources.list` with cursor pagination; no writes exposed. |
| `sdkwork-memory` | 83 (spaces, memories, events, candidates, extraction/consolidation jobs, indexes, profiles, provider bindings/health, eval runs, retention, audit logs, usage) | `memory.backend.*` | **Integrated 2026-12-10 (read-only).** Sampled operations declare dual-token auth with `x-sdkwork-tenant-scope: tenant`; tenant quota/subject resolution exists in the service; `memory.backend.spaces.read`/`memory.backend.records.read` exist in the IAM module catalog and are tenant-role grantable. New `memories` page over `spaces.list/retrieve`, `memory.list/retrieve` (space-scoped, searchable); record text renders as escaped text only, and no mutation/export/candidate-review operation is exposed to tenant admins. |

## 7. Commercial-delivery checklist (remaining, in dependency order)

Human decisions recorded 2026-12-10 (this round): membership/promotion → integrate into
`commerce` (done, §6, evidence-narrowed); knowledgebase/memory → confirm permissions first,
then add pages (done: confirmation plus both read-only pages shipped in this round, §6);
automation → `sdkwork-agents` owns it (done: `playbooks` page repurposed to Automations over
`agents.tasks.*`/`agents.taskRuns.*`, formerly NO-OWNER); policy enforcement + invoice →
included in release scope and scheduled (§5 items 1 and §4 invoice row remain owning-module
work). Still undecided: IM-platform (Slack/Telegram/Discord) governance ownership and the
remaining three no-owner pages (`account-egress`, `suites`, `buddy-apps`).

1. Remaining human decisions: IM-platform integration ownership; invoice owning operation;
   no-owner three (adopt or remove from navigation by recorded decision).
2. Owning-module work: policy-enforcement consumers (§5.1), usage export (§5.2), department
   attribution (§5.3), join approval + IdP lifecycle (§5.5), invoice operation (§4).
3. Regenerate affected SDKs in owning repos; then console wiring per page with service+page
   tests, i18n parity, matrix and `component.spec.json` updates (Page Delivery Acceptance).
4. Deployment evidence: gateway route re-probes (experts, settings), authenticated E2E per
   surface, PostgreSQL migration execution in owning repos.
5. Release mechanics: brand media replacing scaffold icon, screenshots, `publish.status`
   promotion from DRAFT, version/channel bump, `pnpm check:oem:release` per brand, deploy plan.
6. Re-run `pnpm verify` green on final HEADs of every touched repository.

Until items 1–3 are decided and evidenced, this console is **not** claimable as commercially
complete against WorkBuddy Enterprise scope, regardless of the green local regression gates.

## 8. Approved follow-up designs (human decisions 2026-12-10)

### 8.1 Invoice capability (`sdkwork-order`) — design recorded, implementation gated on review

Full design: `../sdkwork-order/docs/engineering/plans/INVOICE-CAPABILITY-DESIGN.md`
(new `order_invoice` aggregate, migration 0038, app-api apply/list/retrieve +
backend-admin list/issue/void, tenant scope from the verified principal, amount
snapshot revalidated at issue, void→reissue chain, metadata-only download in
slice one). Open review questions: permission codes (`commerce.invoices.*` proposed),
snapshot timing, `content_ref` storage, electronic-invoice delivery obligation.
The design was not implemented in this round because the order repository has a
parallel session editing its OpenAPI route tests; implementation proceeds after
contract review to avoid collision and to satisfy the API-contract human-review rule.

### 8.2 Usage export + department attribution (`sdkwork-agents`)

Current state (verified in source): `usage.rs` documents department as NOT durable
(turns carry `owner_user_id` only; cross-module joins forbidden), so
`group_by=department` returns the single `unattributed` bucket and a
`department_id` filter is rejected. Approved implementation:

- **Export**: **implemented 2026-12-10** in `sdkwork-agents` as backend-admin
  `agents.usage.exports.create` (`ai.agents.read`, tenant-scoped): service-layer
  cursor walk over the existing records feed (no repository change), hard cap
  10,000 rows with explicit `truncated` flag, RFC 4180 CSV, and a fail-closed
  audit event (`agent.usage.export`, new `usage_export` aggregate type)
  recording row count/truncation. Action classified read-only in
  `IamGatedPolicyProvider` (`usage.export`). OpenAPI authority
  (`crates/.../specs/openapi/agents-backend-api.openapi.yaml`) + materialized
  snapshot updated; SDK regenerated and `publish-core check/build` green.
  Console: `usage-details` Export CSV action downloads the server CSV and
  surfaces truncation; navigation disclaimer removed. Evidence: agents usage
  tests 15/15 (incl. new export walk/rejection test), console usage service +
  page tests green, full `pnpm check/test/build` green. Also fixed in passing:
  pre-existing registry drift — 4 expert-team mutation operations existed in
  routes/OpenAPI but were missing from `AGENT_BACKEND_API_OPERATIONS`
  (81 vs 85 at HEAD); registered now (86 with the export operation), making
  `surface_operation_counts_match_canonical_inventory` pass.
  Remaining agents lib failures (32) are pre-existing at HEAD — proven by
  re-running the 7 HTTP failures in a clean HEAD worktree (all fail identically)
  plus codex-provider feature-gated session-sync failures — unrelated to this change.
- **Department attribution**: **implemented 2026-12-11** as designed — migration
  `0020_turn_department_snapshot` (+ baseline fold-in, `db:validate` green),
  `ai_agent_turn.department_id` TEXT snapshot, `TurnDepartmentResolver` port
  (best-effort: absence/failure ⇒ unattributed, never blocks turn creation),
  turn creation snapshots via `resolvers` wired through
  `AgentsService::with_turn_department_resolver` / `AgentHttpState::set_turn_department_resolver`,
  Postgres + in-memory usage grouped/filtered by snapshot, CSV export carries
  `department_id`, backend DTO populates it. Evidence: agents usage tests
  17/17 (incl. new snapshot grouping/filter and resolver degradation tests),
  SDK regenerated + `publish-core build` green. Remaining wire-up: an
  IAM-backed resolver implementation in the composition root (roster lookup
  for the owner's primary department) — until wired, production turns stay
  unattributed and the mechanism is test-proven but dormant. Multi-department
  membership remains out of scope (primary department only).

### 8.3 Policy enforcement schedule (per key, owning runtime first)

79 enterprise_admin preference keys were traced 2026-12-10 (§5.4): zero runtime
consumers exist today. Enforcement lands key-group by key-group, each with an
owning runtime, a read/consume path, and an integration test before the console
may drop the `runtimeEffect: 'unverified'` label:

| Order | Keys | Owning runtime | Acceptance |
| --- | --- | --- | --- |
| 1 | `requireSso`, `requireMfa`, `sessionTimeout`, `blockUnknownDevice` | `sdkwork-iam` (auth/session) | Login/session integration tests prove enforcement |
| 2 | `allowedNetworks`, `blockUnknownIp` | API gateway (`sdkwork-api-cloud-gateway`) | Gateway policy tests per profile |
| 3 | `desktopWatermark`, `mobileWatermark`, `screenshotWatermark`, `watermarkContent`, `clipboardRestriction`, `blockDownload`, `disableCache` | Client apps (desktop/H5/Flutter/MP) reading Settings app preferences | Client integration tests per surface |
| 4 | `proxyEnabled`, `proxyProtocol`, `proxyHost`, `proxyPort`, `proxyUsername` (secret stays in deployment key management), `proxyBypassLocal` | Client network layer | Connection tests against enterprise proxy |
| 5 | `meteringMode`, `monthlyBudget`, `budgetAlert`, `budgetThreshold`, `allowOverage` | Gateway/agents quota enforcement | Quota refusal + alert tests |
| 6 | Visibility/sharing/notification/client-feature keys | Owning module per key (IAM directory, Drive sharing, notification) | Per-key consumer + test |

Until a row ships, its console pages keep the honest unverified-runtime labeling.
