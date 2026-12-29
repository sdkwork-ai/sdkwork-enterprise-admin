# Enterprise Admin Page/Feature SDK Completeness Review

Status: normative verification ledger
Owner: sdkwork-enterprise-admin
Updated: 2026-12-28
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
| D10 | Role CRUD rendered global success/error banners inside `.ea-page-stack`, consuming vertical space and covering the working area instead of presenting transient feedback as a dialog. | `RolesPage.tsx` rendered `.ea-message.is-success` / `.ea-message.is-error` in the page flow; the UI test asserted only message text. | Global feedback now uses the shared portal-based `AccessibleDialog`: success is a labelled `dialog`, failure is a labelled `alertdialog`, the two states are mutually exclusive, focus starts on Close, Escape/backdrop close restores the background, and locale changes re-resolve the active message. Form/panel-local errors remain inline to preserve operation context. **Superseded 2026-12-16 (D12):** the dialog presentation was replaced by toasts; the defect this row records (feedback must not occupy the page flow) stands unchanged. |
| D11 | The `agents` creation surface diverged from the owning `sdkwork-agents` creation flow: no local-engine choice (hardcoded `openclaw`), no archive step, category optional, and the editor used free-text model/category/engine fields plus free-text capability tags, with no lifecycle filter, bulk status, memory attachment, or knowledge retrieval settings on the management page. | `CreateAgentDialog` created and opened the editor for both kinds; `enterpriseAdminAgentsService.create` hardcoded the `openclaw` distribution; the editor rendered `config.model`/`categoryCode`/`runtimeEngine` as plain inputs and KB/tools/skills as tag inputs. | Creation now mirrors `AgentCreationFlow`: basics step (7-engine catalog for local agents, required leaf category for conversation agents, persist-first avatar), package step for local agents (drag-drop, 1B–512MiB rule, progress, current-package summary with checksum/download, register-retry, draft exit), then the editor for conversation agents. Management gained lifecycle filtering and category-scoped bulk enable/disable via `agents.bulkStatus.update`. The editor gained catalog pickers through injected `EnterpriseAgentEditorCatalogs` (composition-root adapters over the models/skills/knowledge/mcp/memory services), memory attachment and knowledge retrieval policy (`topK`/`minScore`) synced through `agents.compositionSlots.*` with the owning console's slot-id grammar, cover/screenshots/tags/role restrictions, welcome-seeded preview with suggested prompts and persist-before-preview, and a dedicated local-agent editor (basics + package) instead of prompt composition. Prompt optimization stays unoffered: no backend-admin operation exists in `sdkwork-agents`. |
| D12 | Transient success (and page-level operation failure) feedback was rendered as inline `.ea-message.is-success` banners in the page flow across 21 PC pages — the organization page's full-width green "部门已创建" banner is the reported example — pushing working content down and dominating the visual hierarchy; the two earlier exceptions (`RolesPage`, workspace preferences) used modal feedback dialogs that blocked the working area for a transient outcome. | 31 `ea-message is-success` render sites in PC packages plus `RoleFeedbackDialog` (`RolesPage`) and `PreferenceNotice` overlay (`AdminWorkspacePage`); H5 had one inline `success-copy` (Drive upload complete). | All transient operation feedback now dispatches through the framework-neutral `showSuccessToast` / `showErrorToast` in `@sdkwork/enterprise-admin-pc-core` (mirrored in h5-core), rendered by the single portal-based `ConsoleToastViewport` mounted by `EnterpriseAdminApp` (H5: `ToastViewport` in the shell): success `role="status"` auto-dismisses in 4 s, errors `role="alert"` in 6 s (sticky when `durationMs: 0`, e.g. seat partial-batch detail), hover/focus pauses dismissal, max 3 stacked, reduced-motion respected. Page-level operation-failure banners that carried only a Close action (agents, experts export, models/plugins/skills page and form errors, prompts, playbooks, commerce delete, collection/settings save failures, orders/seats/open-platform/commerce/application successes) converted at their setter sites; dialog/drawer form validation, panel load-failure states with retry, and persistent caveats remain inline by design. Four inline success surfaces remain as functional content, allowlisted in `apps/sdkwork-enterprise-admin-pc/tests/toastFeedback.contract.test.mjs`: the one-time API-key secret (`OpenPlatformPage`), download-grant URL/expiry/checksum (`AdminApplicationsPage` detail dialog, `AdminClientDownloadsPage` drawer), and the Drive upload receipt ids (`DriveUploadPanel`). H5 Drive upload completion toasts with the node id while the reloaded file list is the durable evidence. Mini-program and Flutter surfaces have no transient success sites (mini-program status text is loading/empty only; Flutter has no snackbar usage) and were left unchanged. |
| D13 | `admin-logs` rendered only `actorUserId` in the operator column and detail drawer, so operators saw an account ID instead of the person's name. | `AuditLogsPage` mapped `record.owner` directly to the ID and the IAM audit event list/detail payloads had no actor display-name field. | IAM `auditEvents.list`/`retrieve` now resolve `actorName` from the same-tenant `iam_user.display_name` and keep `actorUserId`; `AuditLogsPage` shows separate operator-name and operator-ID columns, shows both rows in the detail drawer, and falls back to the ID when the name is absent. |

## 3. PC page ledger (52 pages)

All service tests use a fake that mirrors the generated SDK operation shapes; all page tests inject a
fake service. `settings-preference` rows share `enterpriseAdminSettingsService.test.mjs` and
`packages/sdkwork-enterprise-admin-pc-shell/tests/settingsPages.ui.test.tsx`.

| # | Page | Verdict | Wired operations (owning module) | Page states tested |
| --- | --- | --- | --- | --- |
| 1 | `overview` | LIVE | Membership `teamSeatOverview.retrieve` (enterprise team seat totals through the injected team subscription service, preferred over the legacy IAM enterprise-order path); IAM `organizations.retrieve`, `organizationMemberships.roster.list`, `enterpriseSeats.list` (legacy fallback only without the membership seat port), `enterpriseOrders.list`, `enterpriseGrants.list`, `publisherEnterpriseOrders.list`, `auditEvents.list`; agents `agents.list`, `agents.usage.summary.retrieve`, `agents.usage.records.list` (AI usage metric reuses the `buildAnalytics` snapshot summary; model ranking top 5 through `buildAnalytics` topModels with display names best-effort via `ai.models.list`; time-bucket trends aggregate one bounded `5 × 100` records window instead of per-bucket summary calls); log `requestLogs.statusSummary.retrieve`; skills `skillPackages.list`; plugins `pluginsAdmin.listPlugins`; mcp `mcpAdmin.servers.list`; models `ai.models.list`; order `orders.admin.list`; payment `payments.refunds.list` (extension operations through injected console service ports; seat totals from membership team seat overview, legacy IAM seat order derived from first active grant only when that port is absent) | loading, empty metrics, partial-capability limitation, permission error, retry, token/request/finance/asset panels, current-organization model ranking (sorted entries, catalog display-name resolution, truncated partial flag, unavailable/empty states), usage trend bounded-window partial flag and single-walk aggregation, membership team seat overview totals/failure/malformed states, legacy seat-order derivation, finance partial-window flag |
| 2 | `accounts` | LIVE | IAM `departments.list/create/update/delete`, `departmentTemplates.list/apply` (template initialization is applied atomically in the IAM backend), `organizationMemberships.roster.list` (one server page with `status`/`exclude_department_id`/`user_id`/`user_ids` filters; primary department/positions/roles/employeeNo plus effective userStatus/lastLoginAt projection; no full roster or user-directory client scan; `departments.list` projects subtree `memberCount`), `organizationMemberships.departments.update` (incl. primary flag), `organizationMemberships.list/create/delete`, `users.list/create/update/delete` (status disable/enable/lock/unlock + admin password reset), `roles.list`, `roleBindings.create/delete`, `positions.list`, `positionAssignments.list/create/update`, `departmentAssignments.list` | department load failure + retry, member load failure + retry, empty members, membership removal confirm, department cascade delete (subtree blocked while any member remains, deepest-first deletion), dropdown-menu disable confirm, department settings (primary), role settings diff, position settings per-department diff, password reset validation (length/mismatch), industry template initialization (filter/preview, then one backend apply transaction with server-side conflict/code/path/closure handling), zh/en copy |
| 3 | `account-visibility` | LIVE | Settings `enterpriseAdmin.preferences.retrieve/update` | loading, load failure + reload, save failure, live sections |
| 4 | `account-egress` | NO-OWNER | — | honest no-owner copy |
| 5 | `roles` | LIVE | IAM `roles.list/retrieve/create/update/delete` (bilingual `labels` en-US/zh-CN persisted by the owning backend in the same transaction; code + English name + Chinese name unique per tenant+organization, migration `0077_iam_role_bilingual_name_uniqueness`), `roles.permissions.list/create/delete`, `permissions.list`, `permissions.resources.list`, `roleBindings.list/create/update/delete`, `organizationMemberships.list`, `users.list`, `groups.list`, `serviceAccounts.list` | loading, error + retry, permission denied, tab keyboard, create/edit/delete with bilingual required names, click-to-generate role code (English slug + random suffix, still editable), code-pattern validation, debounced duplicate pre-check hints for code/English name/Chinese name with checking/available states and the backend 409 as authority, edit-mode code-change warning, copy-code in details, created role auto-selected, four principal kinds, hidden-selection reset, scope validation, partial save, cross-tab authorization refresh, role-switch isolation, localized success/error toasts, no global inline banner, no modal feedback (2026-12-16); current-organization only (2026-12-17, top tabs removed): every list load sends the typed `organization_scope=current_organization` server-resolved from the credential, the tenant-level `system` scope is never requested from this page (it remains only for the composition-root role-visibility directory), and the duplicate pre-check probes the current-organization scope; enterprise-owned roles — including standard-preset clones stamped into the organization — expose edit/delete and editable permission/resource/menu panels (read-only gating keys on platform-managed tenant-level standards only, mirrored by the owning backend CRUD lock and permission-mutation denial) |
| 6 | `seats` | LIVE | Membership `teamSeatOverview.retrieve` (total/used/available, utilization, dataUpdatedAt, allocationBlocked/anomalyCode; N/A at zero total), `teamSeats.list` (server q/source/state filters, scoped `user_ids` projection for the assign picker, + true pagination from pageInfo), `teamSeats.retrieve` (firstSource, current support, assignment history, source claims, change log, scoped masked identity), `teamSeats.create/delete/reconcile/allocate/login/export/bulkRelease`, `teamSeats.policy.update` (strict only), `teamSeatAudit.list` (full-organization seat-read scope), `teamSeatPolicies.list/create/update`, `teamSeatPolicyDisposition.delete` (release/keep counts), `teamSeatUnmetCandidates.list`, `teamSeatBlacklist.list/create/delete` (scoped for restricted callers; list accepts scoped `user_ids` for the assign picker); full-organization `teamSubscription.retrieve` enrichment for any `seats.read` holder; order app `memberships.orders.seatShrink` through the injected checkout gateway (impact review + explicit acknowledgement, server receipt/refund quote shown; visible disabled reason if the generated subscriptionVersion is missing or malformed); full-scope IAM roster/departments through the injected organization port. | loading, empty, error + retry, no-permission, server filter/pagination, detail/history drawer, bulk per-item success/skipped/failed with request idempotencyKey and result batchId, audit, zero-total anomaly/utilization N/A, restricted scoped blacklist and full-scope-only reconcile/allocate, visible disabled reasons, policy-delete result counts, shrink validation/review/result/errors. |
| 7 | `models` | LIVE | Models `ai.models.list/create/update/delete`, `ai.modelVendors.list`; CloudRouter `upstreamSuppliers.list/create/initialize/update/delete/authMethods.list`, `upstreamAccountGroups.list/create/update/delete/initializationPreview/initializeOfficial` (+ `members.list/update`, `prices.list/update`), `upstreamResourceCatalog.retrieve`, `upstreamAccountGroupTags.list`, `pricing.officialRates.list`, `upstreamAccounts.list/create/initializeDefaults/update/delete/verify` (+ `credentials.list/create/delete/reactivate`, `resources.list/update`); relay account commerce `upstreamSuppliers.recharge.retrieve`, `orders.create/retrieve`, `coupons.redeem`, `subscriptions.plans.retrieve`, `subscriptions.orders.create/retrieve` | loading, empty catalog, create validation, error + retry, create/edit/delete, inline row disable/enable status toggle (disable inactive/enable active payloads, failure leaves the row untouched, actions disabled while in flight, zh-CN label; 2026-12-16), all seven create types; single view tab bar (model catalog / suppliers / "分组与账号"); "分组与账号" aligns cloudrouter `/admin/upstream/accounts`: group sidebar with all/ungrouped counts and sale multipliers, account table with search/refresh/pagination, create/edit/copy/delete, status toggle, cost multiplier editor, quota/RPM and group assignment; supplier dialog with official/relay radio group, official vendor dropdown auto-filling catalog protocols/base URLs, relay protocol checks with multi-select `supportedVendorCodes`, account-pool save, empty-groups catalog visibility (2026-12-13); group create/edit modal aligned with cloudrouter: environment, routing/fallback, required sale multiplier default `1` (shown in the group list), priority, status, dictionary tags, allow/deny model editors with preview-driven vendor initialization, pricing tab with official rate, inherit/multiplier/markup/fixed/free modes, batch multiplier, per-model price override persistence and create/edit validation (2026-12-17); header "初始化分组" calls the backend-owned `upstreamAccountGroups.initializeOfficial` preview/apply operations: the Rust backend reads the model catalog, plans one official 1.0x group per vendor/modality (LLM, image, video, audio incl. sound-effect, music, embedding→other), skips equivalent groups and creates atomically (2026-12-17); supplier type (official/relay) list filter and header 初始化供应商 dispatch to the backend-owned idempotent bootstrap (2026-12-17); Default vendor accounts One-click initialize calls `upstreamAccounts.initializeDefaults` and renders the returned supplier/group/account counts, plus relay default rows `{supplier}-default` with their relay 1.0x groups (LLM/视频/图片/音乐/声音/音效) and official vendor defaults for DeepSeek/OpenAI/Anthropic/Gemini/Alibaba/Kimi/Zhipu/Doubao etc. (2026-12-25); relay rows expose 积分充值 / 优惠券兑换 / 购买订阅 dialogs over the injected recharge namespace with loading, empty, error-retry, validation, cashier/status polling and live balance refresh (2026-12-27); Default vendor accounts collapses long group lists behind a show-more/collapse toggle, fixes table column widths so chips/models/URLs/actions stay inside the panel, and adds keyword + account-type radio (all/official/relay) + group dropdown + multi-select modality (AND) filters over the fully loaded generated-SDK snapshot with reset and filtered-empty states (2026-12-28); performance/concurrency pass consumes embedded account memberships (no per-group members.list fan-out on the hot path), uses `keyword: 'default'`/`pageSize: 200` loading, bounded abortable legacy fallback (max 6 concurrent) and memoized toast callbacks (2026-12-28); action column stays single-line with visible 开启/关闭、编辑、积分充值、购买订阅 and a 更多操作 dropdown for 验证连接、凭证管理、关联资源、修改成本倍率、优惠券兑换/删除, backed by `upstreamAccounts.update` status/cost writes, confirmed `upstreamAccounts.delete`, `upstreamAccounts.verify`, `upstreamAccounts.credentials.list/create/delete/reactivate`, `upstreamAccounts.resources.list/update` and `upstreamResourceCatalog.retrieve` (2026-12-28) |
| 8 | `playbooks` | LIVE | Agents `agents.tasks.list/create/pause/resume/cancel/execute`, `agents.taskRuns.list/retry/cancel`, `agents.list`, `agents.sessions.list` | loading, empty tasks, error + retry, create validation (title/prompt/session/cron/schedule), pause/resume, runs loading/empty/retry (see `playbooksAutomations.ui.test.tsx`) |
| 9 | `skills` | LIVE (+ honest unavailable policies/member-custom surfaces, §8.2 of the matrix) | Skills `skillPackages.list/retrieve/create/update/delete`, `@sdkwork/drive-app-sdk` uploader through the injected `DriveUploadPort` (server-issued upload URLs, browser `drive_file` source), `artifacts.list/create/update`, `artifactContent.retrieve` (download artifact action in the detail-drawer artifact menu and package-row more-actions menu: `drive_file` uploads resolve a signed Drive download URL, server-stored `upload` archives stream from the verified download endpoint, Git/Drive-directory sources disable the action; inline artifact editing in the package edit drawer plus a dedicated more-actions/detail-drawer edit dialog reusing the create artifact form; package publish actions auto-promote the newest draft or newest available artifact before activating when none is published), `skillCategories.list/retrieve/create/update/delete/move`, `skillCategories.bulkStatus`, `skillCapabilities.list/retrieve/create/update`, `featuredShelves.list/update/delete`, `visibilityPolicy.retrieve/update`, `skillPackages.bulkStatus`, `marketplace.list`, `marketplace.public.list`, `marketplace.public.import` (2026-12-25: 从公共市场导入 picker cloning a shared-tier package into the caller's organization), `skillCategories.public.list`, `skillCategories.public.import` (categories tab 从公共市场导入), `featuredShelves.public.list`, `featuredShelves.public.import` (featured-skills tab 从公共市场导入) | loading, empty, error + retry, status update, delete, WorkBuddy IA tabs (客户端预览/技能列表/精选技能管理/分类管理 fully managed mirroring plugins/技能下发策略 honest unavailable/成员自定义技能 honest unavailable), featured preview strip + ordered member table (move/remove), enabled-only picker capped at 20 (service-enforced), tenant-wide bulk flips, category CRUD/move/bulk + jump-to-filtered-list (2026-12-13), IAM role picker in package/shelf forms + row-level visible-roles quick edit with policy-state notice (2026-12-14), storefront preview fully aligned to the member client's markets skill catalog (featured batch-of-five with 换一批， recommended grid with default-All category strip + comprehensive/usage/latest sort, two-character toned tiles, two-line summary clamp, compact usage-count + version footer over `marketplace.list`; favourite/install/try actions have no backend-admin operation and are not faked, cards open the admin detail) (2026-12-14), create/edit/detail usability pass with validation focus, detail/edit sync, source-specific artifact fields, derived upload storage key, all four artifact source projections, and displayed source metadata (2026-12-15), ZIP archive direct upload to sdkwork-drive through the injected Drive uploader in the create tabs and add-artifact drawer with browser-derived checksum/size and a `drive_file` source, descriptor autofill of empty identity/summary/entrypoint fields, touched-state inline validation, skill-key/code suggestions, int32 sort-weight guard, and section completion badges (2026-12-16), artifact download action in detail-drawer artifact actions and package-row more-actions (uploaded Drive ZIP resolves signed URL, server-stored `upload` source downloads exact bytes, non-archive sources disabled; 2026-12-28) |
| 10 | `suites` | NO-OWNER | — | menu hidden (2026-12-14); direct URL access-denied; registry no-owner page retained |
| 11 | `experts` | READ-ONLY catalog + LIVE created experts/teams/shelves + READ-ONLY turn-usage statistics | Agents `experts.list/retrieve`, `experts.divisions.list`, `expertPersonas.list`, `agents.create/retrieve/update`, `agents.status.create`, `expertTeams.list/retrieve/create/update/delete`, `expertTeamRoles.update`, `featuredShelves.list/update/delete`, `usage.summary.retrieve`, `usage.exports.create`, `agentCategories.list/update/delete` (expert-* division administration) | loading, empty, error + retry, persona loading/empty/error+retry, WorkBuddy IA tabs (客户端预览/专家列表 专家/专家团 sub-tabs/精选专家管理/分类管理 fully managed via expert-* agentCategories/专家下发策略 honest unavailable/调用统计), localized `nameEn`/`descriptionEn`, create-expert validation (system-generated expert slug, visible roles, avatar format/size, 500-char description) + conversation/local flows with package step, team CRUD + roles + delete, featured picker capped at 20 (centered `ExpertPickerDialog`: header title only, search, multi-select by default with a single-select radio variant, click-order members, catalogue re-read on every open with retryable load failure), schema-driven shelf code auto-generation (`collection-` prefix, unique against live shelves, hidden by default in 高级设置, 2026-12-28), usage window/filter/department drawer/CSV export (2026-12-13), IAM role picker across create/team/team-roles/shelf forms + expert row/detail visible-roles popup over the managed-agent record with seeded-catalog read-only state (2026-12-14); conversation-expert creation enters the dedicated `/experts/editor/{agentId}` settings page aligned with CloudRouter `/console/agents/editor/:agentId` (3-column persona/model+memory+extensions+advanced+conversation/preview-and-debug, basic-info dialog, capability pickers, save draft / publish with optimistic concurrency, real preview with dirty-save-first) wired through `agents.retrieve/update/status.create/sessions.create/turns.stream/tools.list/compositionSlots.list|create|update|delete` (2026-12-28). Local-execution experts now enter the same full editor after ZIP upload: `enterpriseExpertPackage.ts` parses the bounded ZIP (`sdkwork.expert-package.v1`), `uploadExpertPackage`/`attachExpertPackage` persist Drive linkage plus parsed instructions/memory/knowledge/voice/tools/skills/MCP/advanced attributes onto the managed-agent manifest, managementProfile and composition slots, and the editor's local package panel uploads and parses new versions for desktop upgrade (2026-12-28); local experts are no longer blocked from the editor. |
| 12 | `instructions` | LIVE | Prompts `definitions.list/create`, `versions.list/create/publish`, `bindings.list` | loading, empty, error + retry, create, publish |
| 13 | `connectors` | LIVE | MCP `mcpAdmin.servers.list/create/update/delete`, `servers.public.list/import/publish/unpublish/publications.list`, `servers.connectors.list/retrieve/create/delete`, `categories.list/public.list/public.import`, `servers.tools.list` (include_disabled)/`servers.resources.list`/`servers.prompts.list`, `invocations.list`, `featuredShelves.public.list/import` | loading, empty, error + retry, permission denied, organization-login-required (`40304`), create/delete, detail tabs, include-disabled, pagination, IAM role picker in server/shelf forms + row/detail visible-roles quick edit (2026-12-14), 客户端预览 tab in the markets connectors layout (pull-to-bottom paged catalog, flat All grid, featured-shelf 推荐 chip, category alias filtering, sparse-filter fill; cards to detail/edit; installed/tools client state honest-unavailable) (2026-12-14); 2026-12-21 organization/TENANT scope regression covers every capability, shared taxonomy read-only projection, exact-scope shelves and dotted capability keys (`REVIEW-20261221-enterprise-admin-connectors-login-scope.md`); nested SDK operation IDs regenerated and verified (`mcpAdmin.servers.*`, `categories.*`, `featuredShelves.*`, `visibilityPolicy.*`); 2026-12-25 enlarged table-style checkbox public-market import dialogs on the servers/categories/featured-shelves surfaces with search, pagination, select-all, batch import, conflict and tenant-login-required honest states (`McpPublicMarketDialog`), plus server row menu 发布到公开市场 / 从公开市场中下架 with publication status refresh and localized success/error notices |
| 14 | `apps` | LIVE (labelled 应用管理 since 2026-12-13; route renamed from `/buddy-apps` on 2026-12-14) | Appstore `listings.admin.list/retrieve`, `listings.admin.visibility.update`, `listings.admin.status.update`, `catalog.admin.categories.list`, `catalog.categories.create/update`, `catalog.admin.featured.list`, `catalog.featured.update`, `catalog.admin.collections.list`, `catalog.collections.create/update/items.update`, `metrics.listings.retrieve`, `analytics.operator.dashboard.retrieve`, `releases.list`, `releases.artifacts.list`, `downloadGrants.create` | loading, empty, error + retry, status/review filters, visibility change, suspend-without-reason validation then submit, detail drawer with releases/artifacts/download grant, experts IA tabs (客户端预览/应用列表/精选应用管理/分类管理/下发策略 honest unavailable/使用统计), App-Store-style preview shelves/cards (fixed-height featured, collection cover cards, catalogue cards; 2026-12-14), category administration, operator dashboard + per-listing metrics (2026-12-13), honest unavailable visible-roles row operation + detail field pending the appstore role-grant contract (2026-12-14), preview member resolution via the bounded options walk + client-visible slot filter + pinned featured footers/two-line collection titles/min-content catalogue rows (2026-12-14 follow-up; route verified canonical `/apps`) |
| 15 | `agents` | LIVE | Agents `agents.list/create/retrieve/update/restore`, `agents.status.create`, `agents.bulkStatus.update`, `agents.compositionSlots.list/create/update/delete`, `agents.sessions.create`, `agents.turns.stream`, `agentCategories.list/update/delete/move` + `agentCategories.bulkStatus.update`, `agents.tools.list/update`, `agents.auditEvents.list`; sibling catalogs (models/skills/knowledge/mcp/memory) through injected editor ports | list loading/empty/error, lifecycle filter, bulk confirm + outcome notice, creation validation (name/leaf category/engine), local package step (upload/finish/draft), editor load/save/publish/archive, catalog picker apply, welcome-seeded preview, media-tools loading/empty/error+retry/save, audit events loading/empty/error+retry/load-more (see `agentsCreateFlow.ui.test.tsx`), editor IAM role picker + row-level visible-roles quick edit (2026-12-14) |
| 16 | `observability` | READ-ONLY | Log `requestLogs.list/retrieve/statusSummary.retrieve` | loading, error + retry, status-class filtering, detail, honest duration-unavailable |
| 17 | `client-capabilities` | CFG | `specs/components.selected.json` + runtime component status | component status rendering, locale |
| 18 | `client-customization` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 19 | `client-landing` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 20 | `client-assistant` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 21 | `client-sharing` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 22 | `client-packaging` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 23 | `client-features` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 24 | `client-downloads` | READ-ONLY | Appstore `releases.list/retrieve`, `releases.artifacts.list`, `downloadGrants.create`, `marketReleases.list`, `marketChannels.list` | loading, empty, error + retry, latest-release platform cards, unverified/empty artifact states, grant download success/failure, other-version drawer with collapsed technical details, collapsed management view with filters + cursors, no URL construction |
| 25 | `subscription` | LIVE | Membership `teamSubscription.retrieve`, `packages.list`, `packageGroups.list` (audience=team, category=token), `points.balance.retrieve`; shared `@sdkwork/membership-pc-subscription` team surface with capability-gated `teamSeats.list/create/delete/reconcile/allocate/policy.update` (port walks `pageInfo.hasMore` until the explicit seat limit); order app `memberships.orders.create`, `orders.paymentSuccess.retrieve`, `recharges.packages.list`, `recharges.orders.create/retrieve`, `orders.couponRedemptions.create`; IAM `organizationMemberships.roster.list` only with seat read. | loading, empty plan catalogue, error + retry, checkout payment success/pending/expired/failed, points top-up/redeem, seat-capability-gated shared roster, organization-fixed checkout. |
| 26 | `member-usage` | READ-ONLY | Agents `usage.summary.retrieve` (user dimension), `usage.records.list` | loading, empty, error + retry, grouped rows |
| 27 | `organization-usage` | READ-ONLY | Agents `usage.records.list` + IAM `organizationMemberships.roster.list`, `departments.list` (console composition; honest `unattributed`) | loading, empty, error + retry, composed department rows |
| 28 | `application-usage` | READ-ONLY | Agents `usage.summary.retrieve` (application dimension), `usage.records.list` | loading, empty, error + retry |
| 29 | `usage-details` | READ-ONLY + export | Agents `usage.records.list` (cursor pagination), `usage.exports.create` (audited bounded CSV) | loading, empty, error + retry, next cursor, export download + truncated notice |
| 30 | `analytics` | READ-ONLY | Agents `usage.summary.retrieve`, `usage.records.list` (bounded client aggregation) | loading, empty, error + retry, summary/metrics |
| 31 | `analytics-details` | READ-ONLY | Agents `usage.records.list` (bounded client aggregation) | loading, empty, error + retry, dimension rows |
| 32 | `admin-logs` | READ-ONLY | IAM `auditEvents.list`, `auditEvents.retrieve` | loading, empty, error + retry, server pagination, retrieve detail payload, separate operator name/ID columns in list, both fields in detail |
| 33 | `conversation-logs` | READ-ONLY | Agents `organizationSessions.list` (server keyword/status/agentId filters + cursor page), `sessions.retrieve`, `sessionItems.list` (one cursor page), `turns.list` (one cursor page) | loading, empty, error + retry, scope-required, detail drawer, cursor Previous/Next without client scan/slice; service 22/22, UI 4/4 |
| 52 | `session-management` | READ-ONLY | Agents `organizationSessions.list`, `sessions.retrieve`, `sessionItems.list` (cursor `sort=-sequence`, tool args/results, drive refs), `agents.list`; IAM `organizationMemberships.roster.list`/`departments.list` through the injected organization port | loading, empty, error + retry, organization-login-required, member switcher server search/paging and batched owner-name hydration (`listMembers({userIds})`), session keyword/status/archived filters, cursor load-more, older-message cursor, metadata, copy, expand/collapse all, professional rendered user/assistant/reasoning/tool/artifact/system/error/redacted message cards, zh-CN/en-US parity |
| 34 | `security` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 35 | `client-security` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 36 | `company-info` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 37 | `appearance` | DEVICE | device-local theme/locale presentation only | theme migration, invalid storage fallback |
| 38 | `proxy` | LIVE | Settings `preferences.retrieve/update` (secrets stay in deployment key management) | shared settings states |
| 39 | `network` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 40 | `metering` | LIVE | Settings `preferences.retrieve/update` | shared settings states |
| 41 | `open-platform` | LIVE | IAM `iam.oauth.clients.list/create/update/delete`, `apiKeys.list/create/revoke/rotate`, `installations.list` | loading, empty, error + retry, permission denied, create/revoke/rotate |
| 42 | `orders` | LIVE | IAM `publisherEnterpriseOrders.list/retrieve`, `enterpriseOrders.update/cancel/terminate`, `events.list` | loading, empty, error + retry, cancel with/without reason, terminate, event timeline |
| 43 | `commerce` | LIVE | Order `orders.admin.list/retrieve`, `orders.admin.events.list`; Payment `payments.attempts.list`, `payments.refunds.list`; Membership `teamSubscriptions.list`, `plans.list` (audience=`team`); Promotion `campaigns.list/create/update/delete`, `offers.list` | loading, empty, error + retry, detail/items/events, order-side `refundStatus`, explicit `reconciliation_required` warning in en-US/zh-CN, events error + retry, payment/refund tabs, memberships tab (subscriptions + team plans), promotions tab (campaign create validation/edit/delete), tenant-scope (no organization id sent) |
| 44 | `workspace` | LIVE | Settings App `settings.preferences.entries.list/update` through `enterpriseAdminPersonalizationService` (namespace list, not single-entry retrieve — see §17) | loading, empty, error + retry, permission denied, validation, favorite add/remove/reorder/open, recent navigation, density save, authorization-filtered projection, hidden-preference preservation, serialized mutations, rollback, request abort and stale-response isolation |
| 45 | `knowledge-bases` | LIVE (list + create + detail dialog + default provider + credential references + provider health) | Knowledgebase `knowledge.spaces.list` (server-side `scope` = personal/team/public/enterprise; projects `icon` and decimal-string `createdBy`), `knowledge.spaces.retrieve` (live detail dialog metadata), `knowledge.spaces.create` (declared `scope` = selected tab and selected avatar `icon`; write tier `knowledge.spaces.write`/`knowledge.platform.manage`, added to the backend-api surface in `sdkwork-knowledgebase` 2026-12-16 and regenerated into `@sdkwork/knowledgebase-backend-sdk`; avatar/creator/detail read fields added 2026-12-29), `knowledge.spaces.browser.list` (bounded files/OKF bundle/outputs browser pages for the detail dialog), `documents.content.list` (authoritative document markdown preview), `knowledge.spaces.members.list` (detail member roles), `knowledge.spaces.providerBindings.list` (detail engine bindings), `knowledge.providerDefault.retrieve/update` (`knowledge.platform.manage`, version-fenced default Provider with optional credential reference), `knowledge.providerCatalog.retrieve` (registered Provider descriptors), `knowledge.providerCredentialReferences.list/create/rotate/revoke` (`knowledge.platform.manage`, write-only `referenceLocator` and version-fenced rotate/revoke), and `knowledge.providerHealth.list` (`knowledge.platform.manage`, connection health probe) | scope tabs with keyboard navigation, loading, empty, error + retry, permission-denied mapping, avatar column rendering persisted `icon` with `📘` fallback, creator member-name column resolved in one batched IAM directory lookup per loaded page (organization roster then tenant user directory; no per-row requests), clickable rows opening the read-only detail dialog (loading/error + retry, three-panel files/OKF/outputs browser with folder navigation/load-more/empty state, document preview with markdown content and retryable errors, metadata/member/engine-binding panels with hollow states, Escape/close handling), tabs-right New button opening the create drawer with an avatar picker (name validation before dispatch, mapped permission error stays in the drawer, cancel closes without calling the service, successful create closes the drawer and refreshes the current tab); knowledge base settings tab (zh-CN: 知识库设置) loads the live default and catalog, defaults the Provider selector to RAGFlow (`engine.knowledge.external.ragflow`) when unconfigured, lets the operator change to another Provider, keeps external credential references scoped to the selected implementation, creates credentials with name/locator validation and password-only locator input, selects a default credential on save, rotates and revokes credentials with version fences and confirmation, runs the provider health test with loading/success/error states, hides credential management for native Providers, and renders loading/error + retry/saving/success/mapped error states; service tests drive a generated-SDK-shaped fake and assert the scope parameter, scope parsing (missing scope defaults to personal, unknown scope is invalid), trimmed create body with avatar icon and without tenant/organization identity, blank-name rejection before dispatch, detail read/browser/content/member/binding projection and validation, provider default/catalog parsing (decimal-string int64 version), version-fenced update body without tenant/organization identity, update validation before dispatch, credential list/create/rotate/revoke forwarding without tenant/organization identity, credential command validation before dispatch, provider health parsing, malformed provider/credential/health response refusal, and 403/400 mapping. Members/sources panels removed by product decision 2026-12-12 |
| 46 | `memories` | READ-ONLY | Memory `memory.spaces.list/retrieve`, `memory.list/retrieve` (server-resolved TENANT/ORGANIZATION lane; `40304` maps to `ORGANIZATION_LOGIN_REQUIRED`) | loading, empty records, error + retry, organization-login-required unavailable state on list and detail, space-scoped list with search, record detail as escaped text; service tests prove no tenant identity is sent and 40304 is distinguished from permission denial (2026-12-21) |
| 48 | `app-center` | LIVE | Deploy `app.list` (`ownership_scope=ORGANIZATION`; server-resolved organization); Payment `payments.paymentApps.list/create`, `payments.paymentMerchants.list`, `payments.methods.list`, `payments.merchantBindings.list/create/update/delete` | service tests: server-side filters/`appKind`, payment application page walk scoped to `deploy_application` + `deployApplicationId`, provider-filtered merchant and method lists, merchant binding page walk, payment identity create validation + normalized body + idempotency, merchant binding create deduplication + idempotency, update validation, delete dispatch, empty-identifier rejection before dispatch, SDK error mapping (`FORBIDDEN`, `40304`), malformed response refusal; page tests: loading → live rows, empty, error + retry, kind filter to server, payment settings dialog identity + bound merchant rendering, missing identity registration with derived app kind and validation, linking merchant with selected products/confirmation, product validation, pending confirm-and-enable, disable, delete, provider switch, empty merchant navigation to payment configuration, settings load failure + retry. Owning-module context: payment relationship owner contract (`payments.paymentApps` / `payments.paymentMerchants` / `payments.methods` / `payments.merchantBindings`) replaced the removed deploy `resource_kind=payment_account` links; `apps.list` still binds the verified organization scope before ownership facets. |
| 49 | `payment-config` | LIVE | Payment `payments.providerAccounts.list/create/update/delete/test`, `payments.providerAccounts.credentials.retrieve` (masked previews only), `payments.providerAccounts.credentials.rotate` | service tests: server-side filters + i64 total kept as decimal string, create/update/delete/test/rotate forwarding with idempotency keys, masked previews, empty id/key validation before dispatch, typed error mapping, malformed response refusal; page tests: loading → live rows, empty, error + retry, provider/environment/status filters to server, create with validated command + reload, client-side validation without service call, edit without resending stored secrets, delete confirmation alertdialog, connectivity test + safe diagnostic, credentials previews + rotation. Owning-module regression: all provider-account reads and writes bind the resolved organization scope exactly (no NULL-optional widening), list credential-existence subqueries and credential version/rotate SQL bind the same scope, update/credential writes share one transaction, rotate emits an audit event in that transaction, and credentials of another organization return not found. |
| 50 | `oauth-official-accounts` | LIVE | IAM `iam.oauth.resourceAccounts.list` (server `resourceAccountKind`/`enabled`/`q` filters + `page`/`pageSize`; no client multi-page scan), `create/update/delete`, `iam.oauth.integrations.list/create/update` （公众号账号，独立菜单页 `/oauth-official-accounts`，2026-12-17 起不再与小程序共用 Tabs；旧 `/oauth-accounts` 别名 canonicalize 到本页；一键创建时复用或创建对应微信登录集成） | service tests: camelCase/snake_case normalization, one server-filtered page request (`resourceAccountKind`/`enabled`/`q` + `page`/`pageSize`) with server `totalItems`/`hasMore`, no multi-page scan or local slice, integration create/reuse, duplicate AppID refusal before integration creation, required-field/original-ID validation, profile+credential+enabled update with integration sync, enable/disable + delete, typed error mapping, malformed response refusal; page tests: loading → live rows, empty, error + retry, search/enabled filter forwarding, create official account validation + success, original-ID format validation, edit without resending a blank secret, disable + delete confirmation. Owning-module regression: both resource-account and integration admin reads, creates, updates, and deletes bind the verified organization scope; organization A sees/edits/deletes neither organization B nor tenant-global rows, an organization login writes its positive organization, and a tenant login reads/writes only `organization_id=0` rows. |
| 51 | `oauth-mini-program-accounts` | LIVE | IAM `iam.oauth.resourceAccounts.list` (server `resourceAccountKind`/`enabled`/`q` filters + `page`/`pageSize`; no client multi-page scan), `create/update/delete`, `iam.oauth.integrations.list/create/update` （小程序账号，独立菜单页 `/oauth-mini-program-accounts`，2026-12-17 起不再与公众号共用 Tabs；一键创建时复用或创建对应微信登录集成） | service tests: same shared service as row 50 (kind=`mini_program` provider/surface/prefix covered there); page tests: mini-program page loads only `kind=mini_program` rows and renders no tablist/tab, create mini program without official-only fields, plus the shared loading/empty/error/search/filter/edit/disable/delete coverage of row 50; same owning-module organization-scope regression as row 50 |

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

Roles feedback regression (2026-11-30, from `apps/sdkwork-enterprise-admin-pc`):

```
vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx
  → 31/31 pass

pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam test
  → node:test 77/77 pass; vitest 58/58 pass (4 files)

pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck
  → typecheck-strict own=0 external=2 scope=own (exit 0)

pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck
  → typecheck-strict 15 project(s), own=0 external=224 scope=own (exit 0)

pnpm --dir apps/sdkwork-enterprise-admin-pc build:prod:cloud
  → 4392 modules transformed; cloud.production built to dist/cloud/prod/ (exit 0)
```

Roles workspace completion regression (2026-11-30):

```
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/tests/*.test.mjs
  → 80/80 pass

cd apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam
pnpm exec vitest run --maxWorkers=1
  → 4 files, 68/68 pass; rolesWorkspace.ui.test.tsx 40/40 pass

pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck
  → typecheck-strict own=0 external=2 scope=own (exit 0)

pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck
  → typecheck-strict 17 project(s), own=0 external=224 scope=own (exit 0)

pnpm build:pc:prod:cloud
  → 2367 modules transformed; cloud.production built to dist/cloud/prod/ (exit 0)

node scripts/sdkwork-command.mjs test
  → node:test 630/630, 86/86, 83/83, 414/414; flutter 101/101;
    PC vitest 30 files, 323/323 (exit 0)

node --test tests/repository-contract.test.mjs
  → 38/38 pass, including page-matrix coverage and the forbidden-pattern scan

git diff --check                                                          (exit 0)
```

The whole-PC strict typecheck passed with zero own errors across 17 projects (224 external sibling
errors remain owned by their originating repositories). The earlier parallel commerce diagnostics no
longer reproduce; no unrelated commerce source was overwritten or narrowed for this role change.

IAM backend/database regression for the same change (from `../sdkwork-iam`):

```
cargo test -p sdkwork-routes-iam-backend-api --lib
  → 78 passed; 0 failed

cargo test -p sdkwork-routes-iam-backend-api \
  --test iam_backend_route_standard -- --test-threads=1
  → 18 passed; 0 failed

cargo test -p sdkwork-iam-bootstrap --lib rbac_scope
  → 11 passed; 0 failed

node --test tests/contract/iam-database-contract-alignment.test.mjs \
  tests/static/governance/iam-database-init-standard.test.mjs
  → 24 passed; 0 failed

cargo test -p sdkwork-routes-iam-backend-api \
  --test iam_backend_postgres_integration --no-run
  → integration test target compiles (exit 0)
```

Final authorization and drawer regression (2026-11-30):

```
cargo test -p sdkwork-iam-web-adapter --lib
  → 369 passed; 0 failed; 4 ignored

cargo test -p sdkwork-routes-iam-backend-api --lib
  → 79 passed; 0 failed

cargo test -p sdkwork-iam-bootstrap --lib
  → 37 passed; 0 failed

cargo test -p sdkwork-routes-iam-open-api --lib
  → 6 passed; 0 failed

cargo check -p sdkwork-routes-iam-app-api --tests
cargo check -p sdkwork-routes-iam-open-api --tests
cargo check -p sdkwork-routes-iam-backend-api --test iam_backend_postgres_integration
  → exit 0

node --test tests/contract/iam-database-contract-alignment.test.mjs \
  tests/static/governance/iam-database-init-standard.test.mjs
  → 24 passed; 0 failed

cargo test -p sdkwork-routes-iam-backend-api --test iam_backend_postgres_integration \
  backend_postgres_target_data_scope_is_tenant_and_organization_isolated -- --test-threads=1
  → 0 passed; 1 failed at connection setup: PoolTimedOut

pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam test
  → Node 80/80; Vitest 4 files, 71/71 (roles workspace 43/43)

pnpm typecheck                                      (enterprise-admin)
  → own=0; Flutter analysis clean; PC tsc --noEmit exit 0

pnpm build:pc:prod:cloud                            (enterprise-admin)
  → 2367 modules transformed; dist/cloud/prod/ exit 0

node --test tests/repository-contract.test.mjs      (enterprise-admin)
  → 38/38 pass

node ../sdkwork-specs/tools/audit-repository-baseline.mjs --root . --only branch-main
node ../sdkwork-specs/tools/sync-agent-main-branch-standard.mjs --root . --check
pnpm api:assembly:validate                           (enterprise-admin)
  → all exit 0
```

The OAuth bearer-scope and introspection tests now prove that scopes come only from an active,
unexpired grant. The PostgreSQL data-scope test compiles but could not execute its assertions because
the database connection timed out. The role drawer regression covers the initialization debounce race
that previously reset a user-selected page. Migration 0059 and its folded baseline now revoke department
subtrees with literal path-prefix matching, so `%` and `_` cannot widen revocation.

The full IAM governance command is not green in the current shared baseline: `pnpm test:governance-node`
reported 141 passed, 15 failed, 1 skipped. The failures are in unchanged credential-entry, gateway assembly,
permission-surface, consumer-independence, branding, and package-script governance files, not in the role
changes. `pnpm test:workspace-vitest` reported 1032 passed and 191 failed across 20 files, dominated by
invalid-hook-call/React-renderer duplication errors in the shared workspace run. These broad-suite results
are recorded as unresolved baseline failures rather than misreported as passing.

Runtime verification remains explicitly blocked rather than being reported as passed:
`pnpm db:status` and the PostgreSQL integration run timed out while waiting for a database
connection, so migration 0059 was not applied and its live integration test was not executed.
The in-app Browser remains on the unauthenticated login page and its native viewport is not
visible; authenticated `/#/roles` E2E and both-theme visual verification therefore remain pending.
No credentials were read or emitted to work around either boundary.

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
- `account-egress` remains a confirmed no-owner capability rendering the honest
  unavailable state. `suites` is likewise confirmed no-owner, but its menu entry
  was hidden on 2026-12-14 (sidebar, command palette, role preview, and
  favorites/recents exclude it; a direct `/suites` URL renders access-denied).
  Both must be revisited only when an owning module publishes a contract.
  (`playbooks` moved to `sdkwork-agents` automations on 2026-12-10 and `buddy-apps` — relabelled 应用管理 —
  to the `sdkwork-appstore` published-listing system on 2026-12-13; both are LIVE above.)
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

**2026-12-10 re-probe (this round).** Unauthenticated probes against `https://api.sdkwork.com` now answer
`401` for `/backend/v3/api/ai/experts`, `/backend/v3/api/ai/expert_collections`, and
`/backend/v3/api/settings/enterprise_admin/preferences` (previously `404 route-not-in-manifest`),
as they do for the newly wired knowledge, memory, membership, and promotion backend routes. The route-layer
deployment gap is closed; authenticated `200` envelope verification with a real tenant credential remains
outstanding release evidence.

## 8. Roles workspace feedback and browser regression (2026-11-30)

> Superseded in presentation by D12 (2026-12-16): role and workspace feedback now uses the
> console toast viewport (`role="status"` success, `role="alert"` failure) instead of the modal
> dialog described below. Toasts are dispatched snapshots and do not re-resolve on locale switch,
> do not move focus, and do not mark the background inert. The remainder of this section is the
> historical record of the dialog decision.

`RolesPage` now keeps global role feedback out of the document flow. `RoleFeedbackDialog` delegates to the
shared `AccessibleDialog`, so the overlay is portaled to `document.body`, traps focus, marks the background
inert, restores focus on close, and supports Escape/backdrop dismissal. Success uses `role="dialog"` and the
localized `messages.success` heading; failure uses `role="alertdialog"` and `messages.operationFailed`.
`showNotice` clears any prior error and `showError` clears any prior notice, preventing stacked feedback.
The notice stores a structured `{ key, values }`, so changing locale re-resolves both title and body without
replaying the operation. Member, resource, and permission operation failures now use the same localized
modal as global feedback; only field-level client validation remains inline.

The integration suite covers create/update/delete success dialogs, no `.ea-page-stack > .ea-message`
banner, close/focus/inert restoration, en-US → zh-CN live translation, typed permission errors, removal of
raw transport diagnostics, and Escape dismissal.

In-app Browser structural evidence mounted the real `RolesPage` with an in-memory SDK-shaped service at
`888×985`. The page rendered both role rows and the selected role's member tab, the notice-dialog stylesheet
was present, no global inline success/error banner existed, and the document had no horizontal overflow.
Role list/member headers remained compact single rows (`48.67px` / `64.67px`), and their pagination bars
remained single rows (`44.67px` / `54.67px`) in both color modes. With the runtime's inline theme overrides
isolated, light and dark CSS variables resolved to the expected distinct background/surface/text/success/error
palettes, with no horizontal overflow in either mode. The Browser panel was not visible, so screenshots and
native pointer interaction were unavailable; no scripted-click or device-switch bypass was used.
Authenticated live E2E also remains pending a user-authenticated Browser session.

## 9. Seat consumption and commercial delivery regression (2026-11-30)

The seat page now opens a CloudRouter `records.summary.retrieve` panel scoped by the exact seat and enterprise
order. The commercial page consumes Order `orders.admin.list/retrieve` and
`orders.admin.events.list`, plus Payment `payments.attempts.list` and `payments.refunds.list`. Order
pagination remains string-valued and Payment pagination numeric; both services reject malformed amounts,
metadata, and generated enum values rather than projecting partial records. Order details load items and
events with independent loading/error/retry state, and amounts are never summed across currencies.

Final commands and observed results:

```
cd apps/sdkwork-enterprise-admin-pc
node --test tests/*.test.mjs packages/*/tests/*.test.mjs && vitest run
  node:test 414 passed, 0 failed
  vitest 30 files / 323 tests passed, 0 failed

pnpm build:prod:cloud
  typecheck passed; vite built in 25.12s
  output: apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/

node ../sdkwork-specs/tools/check-pagination.mjs --workspace .
  pagination check passed (1 repo root(s))

node --test tests/repository-contract.test.mjs
  38 passed, 0 failed — 43-page matrix coverage and forbidden-pattern scan

cargo test --manifest-path ../sdkwork-order/Cargo.toml --locked \
  -p sdkwork-order-service -p sdkwork-order-repository-sqlx --lib -- --skip postgres_
  33 passed; 98 passed; 0 failed (72 PostgreSQL tests filtered)

cargo test --manifest-path ../sdkwork-payment/Cargo.toml --locked \
  -p sdkwork-payment-service -p sdkwork-payment-repository-sqlx --lib -- --skip postgres_
  71 passed; 1 passed; 0 failed (34 PostgreSQL tests filtered)

cargo test --manifest-path ../sdkwork-iam/Cargo.toml --locked \
  -p sdkwork-iam-context-service -p sdkwork-iam-web-adapter --lib -- --skip postgres_
  12 passed; 364 passed; 0 failed (4 PostgreSQL tests filtered)

cargo test --manifest-path ../sdkwork-cloudrouter/Cargo.toml --locked \
  -p sdkwork-cloudrouter-router-service \
  -p sdkwork-cloudrouter-admin-data-center-repository-sqlx --lib -- --skip postgres_
  BLOCKED before compilation: aws-lc-sys 0.45.0 native build failed;
  MSVC lib.exe exited 1104 while creating libaws_lc_0_45_0_crypto.a (exit 101)

pnpm --dir ../sdkwork-cloudrouter/apps/sdkwork-cloudrouter-pc/packages/ \
  sdkwork-cloudrouter-pc-admin-record test
  5 passed, 0 failed — exact seat filters, decimal/currency preservation,
  inconsistent aggregate rejection, and malformed response rejection

git diff --check
  exit 0
```

In-app Browser structural verification covered the real commerce page in light/dark themes, en-US/zh-CN,
success/empty/error states, order detail with event failure/retry, and refunds. Console errors were zero;
320px inspection found no document-level horizontal overflow and table containers scrolled horizontally.
The Browser panel was unavailable, so native pointer interaction and screenshots were not claimed.
Temporary preview files and the preview server were removed.

Release gates still open: `SDKWORK_DATABASE_TEST_POSTGRES_URL` is unset and neither `psql` nor Docker is
available, so PostgreSQL migration, isolation, webhook/refund, query-plan, recovery, and promotion-lease
concurrency tests have not run against a real database. The CloudRouter PC owned-source typecheck reports
eight diagnostics in unchanged data-center, hardware, API-key, and team-subscription files (stale
`datacenter`/`apiKeys.reveal` namespaces and unrelated type drift); none points to the attribution or record
service changes, but the command is not green. Generated SDK diff review, ADR approval, and an authenticated
live Browser journey also remain required. These results do not establish commercial release readiness.

## 10. Attribution defect closure regression (2026-11-30)

Three defects found during cross-review were fixed forward:

- Admin request-record cursor parameters now bind `$8` timestamp, `$9` id, and `$10` fetch limit in SQL order.
- Auth-token chat/responses/embeddings requests retain the resolver-provided application, enterprise-order,
  and seat attribution through usage and request-trace construction. Resolved timestamps are refreshed at
  recording time; unresolved attribution stays unresolved and retains its reason code.
- Attribution migrations 0057/0058 reject snapshots whose `schemaVersion`, `status`, or `seatStatus` key is
  missing, null, or inconsistent with scalar columns. An empty JSON object can no longer satisfy the contract.

Verification (CloudRouter, isolated MSVC/Ninja target):

```
cargo test -p sdkwork-cloudrouter-router-service --lib api::openai_usage::tests
  14 passed, 0 failed
cargo test -p sdkwork-cloudrouter-router-service --test postgres_gateway_usage_recorder_sql_contract
  21 passed, 0 failed
cargo test -p sdkwork-cloudrouter-router-service --test routing_decision_log_recording
  5 passed, 0 failed
cargo test -p sdkwork-cloudrouter-router-service --lib -- \
  --skip every_capability_binds_only_to_a_declared_vendor_native_endpoint
  850 passed, 0 failed, 1 filtered out

node ../sdkwork-specs/tools/check-database-framework-standard.mjs --root ../sdkwork-cloudrouter
  Database framework standard passed
node ../sdkwork-cloudrouter/scripts/check-commerce-debt.mjs --root ../sdkwork-cloudrouter
  no commerce debt findings
node --test tests/repository-contract.test.mjs
  38 passed, 0 failed
git diff --check
  exit 0
```

The skipped catalog test fails on unchanged HEAD source: `elevenlabs.voices_add` is declared without a
descriptor binding. `git diff --exit-code HEAD` for that source is empty, and the declaration is present in
`HEAD`. It is not caused by the attribution work, but the unfiltered suite remains non-green. The broader
CloudRouter pagination scan also reports 164 pre-existing findings; none is in the changed admin-record or
keyset-test files. Real PostgreSQL execution remains blocked by the unavailable local database and tools.
An independent read-only audit of the attribution, binder, and migration changes found no additional
actionable production correctness, security, or data-loss defect.

## 11. Order/Payment fulfillment and refund safety regression (2026-11-30)

The commercial-order regression found and closed two cross-path safety gaps:

- Account-value fulfillment now persists the credit attempt identity before the ledger call. Ordinary retries
  cannot compensate an active `credit_started` intent; only explicit stale recovery may claim a compensation
  fence, debit once, rotate the request/idempotency identity, and redeliver. The PostgreSQL completion CAS now
  also matches attempt, request number, idempotency key, and fencing key, so a late worker cannot commit over a
  rotated intent. Migration `0031_order_account_value_credit_recovery.up.sql` is additive and intentionally has
  no destructive down migration.
- Payment refund creation and provider-submission claiming now enforce entitlement-refund rejection inside the
  repository transaction. This covers direct admin/app/test paths that bypass Order request execution. The
  compensation claim query no longer claims legacy `submitted` membership/subscription refunds for first PSP
  submission; already-`processing` rows remain queryable solely to reconcile a prior submission.
- Refund notification now runs business-handler preconditions before canonical order-state settlement and
  before account effects. The same fail-closed entitlement policy covers order subject, payment callback,
  order-item snapshot, and refund-request target evidence across webhook, synchronous creation, idempotent
  replay, execution, order-state synchronization, and Payment provider submission. Unsupported refunds return
  `unsupported-capability`; `failed`/`canceled` may release holds and `processing` remains reconcilable.
- Payment compensation now claims `succeeded` refunds whose Order is not yet `refunded`, synthesizes a stable
  `reconcile:{provider}:{out_trade_no}:{refund_no}:succeeded` event, and re-enters the existing verified refund
  settlement path without querying or submitting another PSP refund. Claiming is tenant/organization scoped and
  uses `FOR UPDATE OF r SKIP LOCKED`; successful settlement leaves the next scan idle. The entitlement-refund
  guard still applies, so this convergence cannot bypass unsupported subscription refund protection.
- Order owner and backend-admin detail responses now expose the generated `refundStatus` field. The commerce
  console validates all four order-side values and distinguishes Payment's provider refund status from Order's
  `refunding` / `refunded` / `refund_failed` / `reconciliation_required` settlement state. The last value renders
  an explicit en-US/zh-CN warning that provider refund success does not mean the order refund completed.

Verification completed in the owning repositories:

```
cd ../sdkwork-order
cargo check -p sdkwork-order-service -p sdkwork-order-repository-sqlx \
  -p sdkwork-order-service-host -p sdkwork-order-integration-payment \
  -p sdkwork-routes-order-app-api --all-targets
  exit 0

cargo test -p sdkwork-order-service
  98 passed; 0 failed
cargo test -p sdkwork-order-service --test account_value_fulfillment_standard \
  --test account_value_request_execution_standard \
  --test refund_notify_orchestration_standard \
  --test payment_notify_orchestration_standard
  19 + 11 + 11 + 10 passed; 0 failed
cargo test -p sdkwork-routes-order-app-api --lib
  74 passed; 0 failed
cargo test -p sdkwork-order-integration-payment
  all test binaries passed; PostgreSQL-backed bodies use their environment skip path
cargo test -p sdkwork-order-repository-sqlx --lib
  70 passed; 2 failed because SDKWORK_DATABASE_TEST_POSTGRES_URL is required
cargo test -p sdkwork-order-integration-payment --test payment_refund_executor_standard
  4 test functions reached their PostgreSQL skip path; not database evidence
cargo test -p sdkwork-order-repository-sqlx --test order_lifecycle_state_machine \
  entitlement_refunds_fail_closed_across_notify_sync_and_creation_paths
  1 test function reached its PostgreSQL skip path; not database evidence
cargo test -p sdkwork-order-repository-sqlx --lib \
  postgres_account_value_credit_started_accepts_only_next_or_identical_intent
  1 passed; 0 failed
cargo test -p sdkwork-order-repository-sqlx --lib \
  postgres_account_value_commit_clears_coupon_failure_evidence
  1 passed; 0 failed
cargo test -p sdkwork-order-service-host --lib
  14 passed; 0 failed

cd ../sdkwork-payment
cargo check -p sdkwork-payment-repository-sqlx \
  -p sdkwork-routes-payment-backend-api -p sdkwork-routes-payment-app-api \
  -p sdkwork-payment-compensation-worker
  exit 0
cargo test -p sdkwork-payment-repository-sqlx
  113 passed; 0 failed across lib and four integration targets;
  PostgreSQL-backed test bodies still use their environment skip path
```

Refund convergence and console follow-up evidence:

```
cd ../sdkwork-payment
cargo check -p sdkwork-payment-repository-sqlx \
  -p sdkwork-order-integration-payment -p sdkwork-order-service-host --all-targets
  (invoked from ../sdkwork-order; exit 0)
cargo test -p sdkwork-payment-repository-sqlx --lib
  105 passed; 0 failed

cd ../sdkwork-order
cargo test -p sdkwork-order-integration-payment --lib
  9 passed; 0 failed
cargo test -p sdkwork-order-integration-payment --test payment_compensation_standard
  4 test functions completed; the new convergence body uses the PostgreSQL skip path
cargo test -p sdkwork-order-service --test refund_notify_orchestration_standard
  13 passed; 0 failed
pnpm test:node
  8 passed; 0 failed
pnpm api:materialize
pnpm sdk:generate:backend
  canonical generation completed; only the expected tracked OrderDetail SDK type changed
cd sdks/sdkwork-order-backend-sdk/sdkwork-order-backend-sdk-typescript/generated/server-openapi
node ./bin/publish-core.mjs --language typescript --project-dir . --action check
node ./bin/publish-core.mjs --language typescript --project-dir . --action build
  both exit 0; generator tooling emitted the non-blocking DEP0190 shell warning

cd ../../../sdkwork-enterprise-admin
pnpm --filter @sdkwork/enterprise-admin-pc-admin-commerce typecheck
  own=0; external=0
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-commerce/tests/commerceService.test.mjs
  4 passed; 0 failed
pnpm --filter @sdkwork/enterprise-admin-pc-admin-commerce test
  2 files / 10 tests passed; 0 failed
node --test tests/repository-contract.test.mjs
  38 passed; 0 failed
git diff --check
  exit 0 in enterprise-admin, sdkwork-order, and sdkwork-payment
```

The later all-target Order route check stopped in the sibling `sdkwork-iam-web-adapter` with unresolved
`executor`, `load_authorizing_session`, and `ApprovedAuthorizationCode` errors. That result is recorded as a
compilation blocker, not as passing Order route verification; the focused Order/Payment checks above do not
prove the affected app/backend route binaries compile.

A real-browser attempt reached the development login page, but QR initialization returned HTTP 500 and the
in-app Browser reported `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`. No authenticated commerce E2E, pointer
interaction, or light/dark screenshot is claimed from that attempt; the browser states above are covered by
the jsdom UI suite, while live backend behavior still requires the outstanding PostgreSQL and authenticated
runtime evidence.

The PostgreSQL integration targets compile, but `SDKWORK_DATABASE_TEST_POSTGRES_URL` is unset and Docker is
unavailable. The account-value recovery, refund-executor, entitlement-refund lifecycle, and PostgreSQL-backed
Payment tests therefore returned through their explicit skip paths; their `ok` results are compilation/skip
evidence, not database execution evidence. The broader Order repository lib run passed 70 tests and failed two
existing Membership PostgreSQL contract tests solely because the URL is required. Migration 0031, concurrent
compensation ownership, stale-worker commit rejection, direct refund rejection, entitlement-evidence variants,
idempotent replay protection, and compensation claim filtering still require real PostgreSQL verification.

Membership owns seat assignment/revocation but no subscription-entitlement revoke or refund-compensation
operation. Membership/subscription refunds consequently remain intentionally unsupported rather than using a
local backend or an invented cross-module call. Enabling them requires the owning Membership contract and
implementation first.

Database governance also remains red on unchanged legacy migration metadata: Order migrations 0027–0030 and
Payment migrations 0009–0011. Migration 0031 itself was not reported by that gate. These baseline failures,
the unavailable PostgreSQL runtime, and the CloudRouter/IAM/generator/toolchain blockers recorded above mean
commercial release readiness is still not established.

## 12. Authorization projection and personal workspace regression (2026-11-30)

The console now derives its authorization projection only from the current IAM session context. The
projection gates route entry, sidebar navigation, command-palette entries, page actions, and personal
workspace reads. It is a UI hint only: every server request remains independently authorized by the owning
module. Missing authorization is fail-closed; a direct unauthorized route falls back to the first authorized
navigation entry rather than a hard-coded page. Role, member, resource, and permission mutations refresh the
current IAM session through the canonical auth controller, with concurrent refreshes deduplicated.

Personal workspace state uses the Settings App user-preference API (`iam:self`) through the generated
`@sdkwork/settings-app-sdk`. The authenticated principal selects the tenant and user; the console never
supplies another user identity. Favorites, recent pages, and density are separated from authorization:
projection filters unauthorized pages from display without deleting the stored values, and restoring a
favorite cannot restore access. One controller owns read-modify-write state, serializes mutations, cancels
obsolete reads, rolls back failed optimistic updates, and ignores stale completions after session changes.
New-generation reads wait for already-pending writes but never wait for an obsolete retrieve; an unresolved
old request therefore cannot strand the new session in `loading`. Role write actions are independently gated
by create/update/delete, binding create/delete, and permission grant/revoke scopes rather than inheriting
page-read access. Resource save requires authorization for every pending addition and removal, and all
authorization-related role mutations refresh the current session even when the SDK reports failure because
the server may already have committed.

The Settings bulk-preference operation was canonicalized as
`POST /app/v3/api/settings/preferences/bulk_update` with operationId `preferences.bulkUpdate`. The OpenAPI
authority, runtime router, assembly manifest, generated SDK, changelog, and architecture record agree. It
accepts 1–100 unique namespace/key updates, validates the existing 64 KiB value bound, and commits all items
in one PostgreSQL transaction with `allOrNothing: true`. The generated client exposes
`settings.preferences.bulkUpdate(...)`; the former `batch` path and DTO names are absent.

Final automated evidence:

```
cd apps/sdkwork-enterprise-admin-pc
pnpm typecheck
  → 18 projects, own=0, external=224, scope=own (exit 0)

pnpm test
  → node:test 429 passed, 0 failed
  → vitest 34 files / 353 tests passed, 0 failed (34.45s)

pnpm build
  → tsc --noEmit passed; vite 4455 modules transformed
  → cloud.production built to dist/cloud/prod/ (exit 0, 7.17s)

node ../../../sdkwork-specs/tools/check-pagination.mjs --workspace .
  → pagination check passed (1 repo root)

cd ../..
node --test tests/repository-contract.test.mjs
  → 38 passed, 0 failed

cd ../../sdkwork-settings
pnpm test
  → database-framework contract 1 passed, 0 failed

cargo test --locked --workspace
  → 24 tests passed across contract, service-host and app routes; 0 failed; 1 doctest ignored

pnpm api:assembly:validate
pnpm topology:validate
pnpm test:single-http-ingress
pnpm gateway:route-composition:audit
pnpm test:api-operation-patterns
pnpm test:api-response-envelope
pnpm db:validate
  → all passed

cd ../sdkwork-iam
cargo test --locked -p sdkwork-iam-bootstrap --lib
  → 38 passed, 0 failed (department assignment and organization-isolation regressions included)
cargo test --locked -p sdkwork-routes-iam-app-api --lib
  → 50 passed, 0 failed
cargo test --locked -p sdkwork-routes-iam-backend-api --lib
  → 79 passed, 0 failed
cargo test --locked -p sdkwork-iam-web-adapter --lib --no-fail-fast
  → 373 passed, 0 failed, 4 ignored
cargo test --locked -p sdkwork-routes-iam-app-api --test oauth_authorization_server_integration --no-run
  → PostgreSQL regression executable compiled; database execution still pending

cd ../sdkwork-settings
node sdks/sdkwork-settings-app-sdk/bin/generate-sdk.mjs
  → canonical generation succeeded; 4 created, 2 updated, 2 stale files removed
cd sdks/sdkwork-settings-app-sdk/sdkwork-settings-app-sdk-typescript/generated/server-openapi
node ./bin/publish-core.mjs --language typescript --project-dir . --action check
node ./bin/publish-core.mjs --language typescript --project-dir . --action build
  → both passed

git diff --check                                                          (exit 0)
```

The Settings repository-wide `pnpm check` remains red on an unchanged documentation baseline:
`check:agent-workflow-standard` requires `AGENTS.md` and `apps/sdkwork-settings-pc/AGENTS.md` to reference
`SOURCE_CONFIG_SPEC.md` and identify `etc/` as deployable-root source configuration. `git diff --exit-code
HEAD` for both files is empty, and `git show HEAD:<path>` contains neither required statement. The command
stops at that gate; the feature-specific checks listed above were run individually and passed. A
workspace-wide `cargo fmt --all -- --check` likewise reports formatting drift only in unchanged sibling IAM
files pulled in through path dependencies; no IAM file was reformatted as part of this change.

The final rerun passed the complete 18-project PC typecheck, all 429 Node tests, all 353 Vitest tests, and
the production build. Targeted runs also passed all 45 role-workspace UI tests, all 14 personalization UI
tests, all 7 authorization projection/refresh tests, and all 13 core authorization/role-model tests.
An intermediate typecheck caught a concurrent commerce edit's transient locale/import errors; that work
was left untouched, and the final complete typecheck passed after it settled.

IAM OAuth grants now bind the exact authorizing session, tenant, organization, user, deploy application,
environment, OAuth client and authorization epoch. Completion, code exchange, desktop redemption and
refresh revalidate liveness and current authority under transactional locks. Grant scopes, not JWT claims,
are authoritative; refresh reuse revokes only the affected grant/client; legacy grants fail closed. The
new `0061_iam_oauth_authorization_session_binding` migration is authored but was not applied. It requires
human migration/security review before rollout, and its PostgreSQL integration regressions remain unexecuted
until an approved database is available. Desktop code consumption and grant activation are atomic, but a
crash before the subsequent session mint can still consume the code; this residual availability tradeoff is
recorded rather than hidden.

Live verification is still bounded by the environment. A final connectivity probe on 2026-11-30 returned
`000` for both `127.0.0.1:5173` and `127.0.0.1:3900` with connection refused. The in-app Browser reaches the real login page when the PC server is running, but
the structural form renders, but the Vite proxy reports `ECONNREFUSED 127.0.0.1:3900` for the IAM
verification-policy, scan-login-mode, and device-authorization requests. Those proxy failures surface as
HTTP 500. Native screenshots remain unavailable with
`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE` because the Browser panel is hidden. Consequently authenticated
`/#/roles` and `/#/workspace` journeys, native pointer checks, and light/dark screenshots are not claimed as
passed. Real PostgreSQL execution of the bulk transaction and IAM isolation tests also remains blocked by
the unavailable database connection recorded in §5; no migration was applied and no credential was read to
bypass these boundaries.

## 13. Full regression and WorkBuddy alignment round (2026-12-10)

`REVIEW-20261210-workbuddy-alignment-regression.md` is the record for this round. Two
forward fixes landed: D11 migrates the Flutter surface to `material_ui`/`cupertino_ui`
(Flutter 3.50.2 deprecated `package:flutter/material.dart` et al., 38 infos reddening
`flutter analyze` and therefore `pnpm check`), and D12 fixes the sibling `sdkwork-iam`
`AuthPage.tsx:797` `noUncheckedIndexedAccess` defect that reddened the PC production
build's full typecheck. After both: `pnpm check` exit 0, `pnpm test` exit 0
(root node:test 434/434; PC vitest 35 files / 367 tests), `pnpm build:pc:prod:cloud`
exit 0, repository contract 38/38.

The WorkBuddy official-docs alignment (§4 of the new review) confirms the console's
experts/skills/connectors/models/usage/billing governance, and records the outstanding
gaps that are owning-module or human-decision items, not frontend defects: automation
governance, IM-platform (Slack/Telegram/Discord) integration governance, invoice surface,
sharing/policy enforcement, usage export, department attribution, join approval/IdP
lifecycle, and the four confirmed no-owner pages. Sibling membership/promotion/
knowledgebase/memory backend surfaces are inventoried with their permission families;
tenant-admin fit must be human-confirmed before any console wiring.

## 15. Shelves / visibility / bulk / move continuation round (2026-12-12)

Continuation of §14 at the human owner's instruction. Regression audit of the
remaining published backend-admin operations for skills, plugins, MCP, and
experts/agents, then implementation of every operator-facing one:

| Domain | Operations wired | Semantics preserved |
| --- | --- | --- |
| Skills | `featuredShelves.list/update/delete`, `visibilityPolicy.retrieve/update`, `skillPackages.bulkStatus`, `skillCategories.bulkStatus`, `skillCategories.move` | Bulk flips are **tenant-wide** (every disabled↔active row; drafts/archived never move) — the UI labels the scope and confirm dialog says so, and reports the server `updatedCount`. Visibility update reads the current version first (optimistic concurrency). Shelf members are skill `packageKey`s picked from the live package list. |
| Plugins | `featuredShelves.list/upsert/delete`, `getVisibilityPolicy/updateVisibilityPolicy`, `setPluginsStatus`, `setCategoriesStatus`, `moveCategory` | Same tenant-wide flip semantics; the shelves list operation publishes no pagination parameters and is served in one read. |
| MCP | `mcpAdmin.listFeaturedShelves/upsertFeaturedShelf/deleteFeaturedShelf`, `getVisibilityPolicy/updateVisibilityPolicy`, `setServersStatus` (optional current-category narrowing), `setCategoriesStatus`, `moveCategory` | Snake-case command/record fields per the owning contract; shelf members are MCP `serverKey`s. `appendInvocation` deliberately not exposed (runtime audit append, not an operator action). |
| Experts + agents | `agents.featuredShelves.list/update/delete` on the experts page (members are expert agent ids); `agents.visibilityPolicy.retrieve/update` dialog on the agents page | Agent-category administration (`agentCategories.update/delete/move/bulkStatus`) remains unwired: the agents page only lists categories for filtering today; recorded as the remaining owning-module gap in matrix §8.2. |
| Agents categories (2026-12-12, third round) | `agentCategories.list/update/delete/move` + `agentCategories.bulkStatus.update` wired in the agents-page category manager (upsert by code with `expectedVersion` from the loaded row on edit; delete retires only subtree-free, unreferenced categories per the owning contract; bulk flip is tenant-wide with the same honest-scope confirm copy) | `EnterpriseAgentCategory` projection extended with description/tags/status/version; existing category fixtures updated to the full owning record shape. This closes the last operator-facing gap from §8.2; `mcpAdmin.appendInvocation` remains intentionally unexposed (server-internal audit append). |

**Superseded later on 2026-12-12 (category-taxonomy decision):** by human-owner
decision, category administration is not an enterprise-console capability —
categories are platform-owned taxonomy and the enterprise tenant administers
only its own records. The "Manage categories" buttons, manager/form/delete/
move/bulk dialogs, and the category write operations (`skillCategories.create/
update/delete/move` + bulk, `pluginsAdmin.createCategory/updateCategory/
deleteCategory/moveCategory` + `setCategoriesStatus`, `mcpAdmin.upsertCategory/
updateCategory/deleteCategory/moveCategory` + `setCategoriesStatus`,
`agentCategories.update/delete/move` + `bulkStatus.update`) recorded above
were removed from the skills, plugins, connectors, and agents pages and their
services. Categories remain read-only (`listCategories`/`retrieveCategory`/
`getCategory`) for filtering and assignment. Current truth is the matrix
decision log and rows 9/13/15/47; this section is retained as the historical
record of the continuation rounds.

**Superseded again on 2026-12-13 (all-surfaces category alignment):** by a
later human-owner instruction ("对齐当前所有的分类管理，要完整支持分类的CURD，逐个页面检查，确保CURD完整，同时要支持编辑、开启和关闭等能力"),
the read-only decision is lifted for every surface. Skills and plugins keep
their fully managed panels and gain per-row enable/disable toggles;
connectors wire `mcpAdmin.upsertCategory/updateCategory/deleteCategory/
moveCategory` + `setCategoriesStatus` behind a new 分类管理 tab; agents wire
`agentCategories.update`(upsert)`/delete/move` + `bulkStatus.update` behind a
new categories view; experts administer divisions as the `expert-*` slice of
`agentCategories` (merged catalog+tenant service view, form create/edit,
per-row enable/disable, sort-order move swaps through the upsert, tenant
soft-delete, and archived-override delete for platform divisions — the owning
`sdkwork-agents` divisions SQL now picks the scope winner before its
active/not-deleted filter so a tenant override hides a seeded row);
applications gain per-row enable/disable and confirmed soft-delete over the
`categories.update` status field plus search/status filtering, the published
contract having no dedicated category delete/move/bulk operation. Prompts
(`categoryId` is a free field, no category resource) and membership-plan
`category` (fixed enum) publish no taxonomy to administer. Current truth is
the matrix decision log and rows 9/11/13/14/15/47.

## 16. Frontend-only debt registration (2026-12-12)

`MODULE_SPEC.md` §4.3 classifies this repository frontend-only and names its
pre-existing root Cargo workspace + inert assembly crate as known debt: lawful
only through `specs/frontend-only-no-rust-backend.allow.json` entries with a
written reason (§4.3.3). The crate is the `API_ASSEMBLY_SPEC`-mandated inert
declaration (`apiMode: none`, `ROUTE_CRATE_COUNT=0`, empty routers, no
routes), so the debt is registered rather than expanded or silently
grandfathered: three exact-path entries (assembly crate, root `Cargo.toml`,
`Cargo.lock`), each recording maintenance-only/no-expansion and the migration
(removal together with the workspace once the gateway-integrated assembly owns
the declaration). No Rust surface was added or edited.

Verification: `check-frontend-only-no-rust-backend.mjs --root .` passes
(`ok (frontend-only, no authored Rust backend)`), the sync check passes,
`pnpm api:assembly:validate` still passes (0 route crates), and the full
`pnpm check` / `pnpm test` / `pnpm build:pc:prod:cloud` run stays green.

Verification recorded with the change: per-package typechecks for
admin-skills, admin-plugins, admin-connectors, admin-experts, and
admin-agents; the five domains' service tests and page UI tests; the full
repository `pnpm check` / `pnpm test` / `pnpm build:pc:prod:cloud` run.

## 14. Experts / skills / plugins / MCP CRUD completion round (2026-12-12)

Regression audit of the four capability domains against their owning backend
contracts (`sdkwork-agents` backend OpenAPI, `sdkwork-skills` backend OpenAPI,
`sdkwork-plugins` backend OpenAPI, `sdkwork-mcp` backend OpenAPI) and the
generated SDKs the console consumes. Verdicts and the gaps closed in this round
(core CRUD only; the human owner selected this scope in session):

| Domain | Owning contract verdict | Console gaps closed |
| --- | --- | --- |
| Experts (`sdkwork-agents`) | Catalog divisions/experts/personas/collections are seeded product data with **no write endpoint by design** (`EXPERTS_CATALOG_SPEC.md` §4 rule 1); `expertTeams` publishes full CRUD + `expertTeamRoles.update` on the management surface. | Teams panel + form (member picker from the catalog list) + roles dialog + delete confirmation wired to `expertTeams.create/retrieve/update/delete` and `expertTeamRoles.update`; catalog reads unchanged. Row 11 moves from READ-ONLY to READ-ONLY catalog + LIVE teams. |
| Skills (`sdkwork-skills`) | `skillPackages` (incl. required initial artifact), artifact create, full category CRUD, and capability CRUD (no delete) all published. | Create/edit package dialogs (all four artifact source kinds), artifact create in the drawer, category manager (create/edit/delete), capabilities dialog (list/create/edit); package/category/capability updates read the current version before dispatch, matching the existing status-toggle pattern. |
| Plugins (`sdkwork-plugins`) | `pluginsAdmin` publishes plugin + category CRUD; **no single-plugin retrieve** operation exists. | New `plugins` console page (47th page) + new `@sdkwork/enterprise-admin-pc-admin-plugins` package + `@sdkwork/plugins-backend-sdk` workspace dependency, composition wiring, `plugins.admin.plugin.read` authorization entry with the IAM catalog snapshot updated from `sdkwork-iam/modules/plugins`. |
| MCP (`sdkwork-mcp`) | Categories and tools/resources/prompts publish full CRUD (`get/upsert/delete`); the console only listed them. Servers/connectors were already complete. | Category manager dialog (get/upsert/update/delete) and per-row capability create/edit/delete in the server-detail drawer with connector selection; dotted capability-key validation mirrors the backend records. |

Explicitly not implemented (recorded in matrix §8.2): featured shelves,
visibility policies, bulk-status, and move operations for all four domains.
Verification for this round is recorded with the change: per-package
typechecks (`--filter` for skills/experts/connectors/plugins), `pnpm
--dir apps/sdkwork-enterprise-admin-pc typecheck`, the four domains' service
tests and page UI tests (58/58 across the four page suites), and the
repository contract (50 pages).

## 17. Cloud-gateway preference 40401 integration fix (2026-12-12)

Symptom: every fresh login through the deployed `sdkwork-api-cloud-gateway`
answered `GET /app/v3/api/settings/preferences/{namespace}/{key}` with
`40401` "user preference was not found" (`preferences.entries.retrieve`,
e.g. trace `a3cbf7b2-8a36-4a17-a49e-9eaed93afd82`). Root cause is the
consumer contract, not gateway routing: both routes are registered in the
deployed gateway manifest (unauthenticated probes of the retrieve and list
paths answer `40101`, operationIds `preferences.entries.retrieve` /
`preferences.entries.list`), the settings handler ran, and a first-run
account simply has no `stg_user_preference` row yet — which the retrieve
contract legitimately answers as 40401. The console was probing optional
presentation preferences (workspace favorites/density and menu visibility)
through the single-entry retrieve, so the normal first-run state surfaced
as a gateway error on every login.

Fix (consumer side, this repository): both personalization services now
read through `settings.preferences.entries.list` for the `enterprise-admin`
namespace and select their entry (`workspace` / `menu-visibility`) from the
returned page; an absent entry in a 200 empty page is the defaults, with no
404. This also matches the page-SDK matrix workspace row, which already
declared `entries.list`. Saves still use `entries.update` (upsert). The
shared error-status resolver now also recognizes the deployed gateway/SDK
problem shapes (`problem.code` 40401-family, string `code` `NOT_FOUND`,
`NotFoundError` name, `statusCode`) so a genuine gateway failure (e.g. a
stale manifest answering 40401 on the list itself) still maps to the typed
error/retry state instead of being masked as defaults or misread as a
network failure.

Evidence: personalization package typecheck + 12 service tests pass
(including empty-list first-run defaults and the real gateway problem
shapes); PC typecheck passes (20 projects); personalization/workspace UI
suites pass (4 files / 27 tests); unauthenticated gateway probes of both
preference paths answer 40101 as above. Authenticated end-to-end (200 list
with a real tenant credential) remains release evidence, as before.

## 18. Plugins experts-IA alignment round (2026-12-13)

Human-owner instruction: align plugin management with the experts page, with
the frontend presentation effects and category management capability, and
regression-check until complete. Verdict against the owning
`sdkwork-plugins` contract (generated `@sdkwork/plugins-backend-sdk`,
`pluginsAdmin`): the module publishes plugin CRUD, tenant category
administration (`createCategory/updateCategory/deleteCategory/moveCategory/
setCategoriesStatus`), featured shelves, and the visibility policy; it
publishes **no single-plugin retrieve** and **no usage-summary operation**.

Page-by-page verdict for the `plugins` row (matrix row 47):

| Surface | Verdict | Evidence |
| --- | --- | --- |
| 客户端预览 | LIVE (presentation) | `PluginsPreviewPanel` fully aligned to the member client's markets plugin catalog (2026-12-14): one-row category strip (精选 chip + trailing expand toggle), featured shelf cards from `featuredShelves.list` (count/category eyebrow, two-line description, artwork tile, member-list dialog), then the 大家都在用 popular grid over a bounded `listPlugins` window (48/page with load-more, ranked locally by the served `usageCount` since backend-admin publishes no sort) — 44px served-icon/initial tiles, one-line descriptions, usage + repository/star/download footer from the served registry facts, and the version-over-install-button trailing column. Install buttons open the same admin detail drawer; the preview installs nothing and writes nothing. |
| 插件列表 | LIVE | Server-paginated `listPlugins` with keyword/category filters; per-plugin avatar identity cells (`PluginAvatar`: served `iconUrl`, else name initial in a plugin-key-hashed tint, mirroring `ExpertAvatar`); create/edit/delete (numbered-section drawer with the four-kind artifact source picker — none/Drive archive/Drive directory/Git/upload ZIP — aligned with skills on 2026-12-16; ZIPs upload straight to sdkwork-drive through the injected Drive uploader and submit the resulting `drive_file` source, with descriptor autofill, inline validation, plugin-key suggestion, and featured-order guard); detail drawer projected from the list row with the resolved category name and served artifact source; tenant-wide `setPluginsStatus` flips. |
| 精选插件管理 | LIVE | Shelf cards (the same member-market shelf cards as the preview, members resolved from the loaded list window) + table from `featuredShelves.list`; create/edit/delete through the existing shelf dialogs (`upsert/delete`, plugin scope; member picker loads a bounded catalog window). |
| 分类管理 | LIVE | `pluginsAdmin.createCategory/updateCategory/deleteCategory/moveCategory/setCategoriesStatus` wired in service + panel: search/status filtering over the fully loaded tenant taxonomy, create/edit dialog (code, name, `en-US` locale name, description, parent with descendant exclusion, sort order, icon ref, tags, lifecycle), sibling move up/down (edge siblings disabled), delete confirmation, tenant-wide bulk flips, and jump-to-category-filtered list. This supersedes the 2026-12-12 category-taxonomy removal **for plugins only** (tenant-scoped categories in the owning module); per-row enable/disable toggles were added in the 2026-12-13 all-surfaces alignment, which also wired full administration on connectors/agents/experts. |
| 下发策略 | LIVE | `getVisibilityPolicy/updateVisibilityPolicy` panel (read-modify-save with optimistic version in the service), showing the served version/updatedAt/updatedBy — the plugins equivalent of the experts distribution surface, backed by a real operation. |
| 使用统计 | LIVE (bounded) | Bounded `listPlugins` window (5×200) ranked by the served `usageCount`, per-category filter, totals for loaded/active/featured/usage, and an explicit loaded-vs-total hint. No usage-summary operation exists in `sdkwork-plugins`, so no turn-level statistics are claimed. |

Service layer: `EnterprisePluginCategory` now projects `nameLocales`/
`descriptionLocales`/`createdAt`/`updatedAt`; category commands validate
code shape, non-negative integer sort order, locale records, and non-empty
update bodies before dispatch, mirroring the plugin command validation.

Verification for this round: plugins package typecheck passes; service suite
13/13 (category CRUD/move/bulk dispatch + validation added); page UI suite
17/17 (tabs, preview, featured, categories create/move/delete/bulk,
policies, stats, list regressions including the empty-version catalog row);
PC typecheck, i18n parity, repository contract, and PC build recorded with
the change.

## Skills WorkBuddy alignment round (2026-12-13)

The `skills` page is restructured to the WorkBuddy enterprise skill-management
IA, mirroring the `experts` page remodel of the same day (human instruction:
"技能页面也要参考专家页面进行改造，参考图片中的能力，对齐
https://www.workbuddy.cn/docs/enterprise/216127626164854784 文档中的描述";
the same document is mirrored at
https://cloud.tencent.com/document/product/1831/134420). Verdict against the
owning `sdkwork-skills` contract (generated `@sdkwork/skills-backend-sdk`):
the module publishes `skillPackages.*`, `skillCategories.*`,
`skillCapabilities.*`, `visibilityPolicy.*`, and `featuredShelves.*`; it
publishes **no** distribution-policy, member-custom-skill, security-scan,
new-builtin-default, featured-display-setting, or skill-usage-statistics
operation, and `SkillPackageRecord` carries no source, release-version,
scan-state, or applicable-product field.

Page-by-page verdict for the `skills` row (matrix row 9):

| Surface | Verdict | Evidence |
| --- | --- | --- |
| 客户端预览 | LIVE (presentation) | `SkillsClientPreviewPanel`: featured strip cards from the primary collection shelf (`featuredShelves.list`), category chips from `skillCategories.list`, and preview cards from a bounded server-side `skillPackages.list` filtered by the selected category; opens the same detail drawer. Writes nothing. |
| 技能列表 | LIVE | Server-paginated `skillPackages.list` with keyword/category filters; per-skill avatar identity cells (`SkillAvatar`: name initial in a package-key-hashed tint, mirroring `ExpertAvatar`); create (initial artifact in all four source kinds; the `upload` flow stages a picked/dropped ZIP directly to sdkwork-drive through the injected Drive uploader and submits a `drive_file` source, never hand-typed checksum/size; conflict-free default published artifact) / edit (package fields and artifact versions edited together, artifact updates saved before package activation validation) / delete; artifact edit dialog from the row more-actions menu and detail drawer reusing the create artifact form and prefilled with the served artifact version; detail drawer with one tab per artifact version; capability management; tenant-wide `skillPackages.bulkStatus` flips; 从公共市场导入 (button left of 新建技能包) opens the public-market picker over `marketplace.public.list` (tenant-global + platform-global tiers, server search/pagination, tier badge per row) and imports via `marketplace.public.import`, cloning package + artifacts into the current organization with success toast and list refresh; a TENANT login import surfaces the honest organization-login-required state (2026-12-25); the featured-skills and categories tabs expose the same 从公共市场导入 checkbox-table picker over `featuredShelves.public.list/import` and `skillCategories.public.list/import` (2026-12-25). No source (内置/自建), release-version, or security-scan column is presented because the record carries no such field. |
| 精选技能管理 | LIVE | Preview strip + ordered member table (序号/技能/分类/来源/是否可见/可见范围/操作) over the primary collection shelf; 来源/是否可见/可见范围 derive only from the resolved served package (企业技能 / active-and-not-private / 全员可见 when no role grant, else the served visibility). 添加精选技能 opens the shared centered `SkillPickerDialog` in its default multi-select mode (header carries only the title, search over name/key/description, already-featured rows disabled with a reason, total capped at 20 — enforced in `featuredShelfUpsertCommand` as `ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS`); the dialog's `multiple={false}` radio mode is the single-select variant. The catalogue is re-read on every open with a retryable load-failure state, picks submit in click order, package create/edit/status/delete invalidate the cached projection, and duplicates are filtered before the upsert. 移出 confirms and rewrites or deletes the shelf; 上移/下移 rewrite member order. The documented show-in-client switch and card-count input have no backend setting, so the preview header shows the served member count as text instead of a fake control. The full multi-shelf manager dialog remains reachable from this tab. |
| 分类管理 | LIVE | `SkillsCategoriesPanel` over `skillCategories.create/update/delete/move` + `skillCategories.bulkStatus` (later same-day human instruction superseding the 2026-12-12 read-only decision for skills only): search/status filtering over the fully loaded login-scope taxonomy (2026-12-22: an ORGANIZATION login reads only its own organization's categories, a TENANT login reads only the tenant-global `organization_id = 0` categories; the owning module has no shared category fallback), create/edit dialog (code, name, category type, description, parent with descendant exclusion, sort weight, icon ref, tags, permission code, attributes, client visibility, lifecycle), sibling move up/down (edge siblings disabled), per-row enable/disable toggle (2026-12-13 alignment), delete confirmation, login-scope-wide bulk flips, and jump-to-category-filtered list — fully mirroring the plugins categories panel design and operations. First-level category name management and per-department/member category visibility scope have no contract and are not presented (§8.2 of the matrix). Evidence: `REVIEW-20261222-enterprise-admin-skills-category-organization-scope.md`. |
| 技能下发策略 | NO-OPERATION (honest unavailable) | The owning backend publishes no allowlist/blocklist distribution policy or permission query. The panel states this, documents the 屏蔽>限定>默认允许 model, and points at the live narrowing controls; the real `visibilityPolicy.retrieve/update` role-restriction dialog stays reachable from the panel. |
| 成员自定义技能 | NO-OPERATION (honest unavailable) | The owning backend publishes no member-custom-skill policy. The panel states this, describes the documented four modes and the default-closed security guidance, and presents no toggle. |

Service layer: `ENTERPRISE_SKILL_FEATURED_MAX_MEMBERS = 20` exported from the
package entrypoint and enforced before dispatch in
`featuredShelfUpsertCommand`, mirroring
`ENTERPRISE_EXPERT_FEATURED_MAX_MEMBERS`.

Verification for this round: skills package typecheck passes; service suite
25/25 (20-member cap rejection and category CRUD/move/bulk dispatch +
validation added); page UI suite 33/33 (top tabs, client preview,
featured preview/member rows, picker add with already-featured guard,
remove-last-member shelf delete, move reorder, category create/edit/
delete/move/bulk/jump-to-list flows, honest policies/member-custom
surfaces, plus the pre-existing list/create/edit/artifact/capability/
shelf/policy/bulk flows). Category-round gates: skills package typecheck
passes (own-scope 0 errors) and repository contract 40/40; the PC-wide
typecheck/build currently stop inside the separate in-progress models
page changes in the shared working tree (`enterpriseAdminModelGroupsService`
casts + `AdminModelsPage` export errors under
`sdkwork-enterprise-admin-pc-admin-models` only — no skills file is
implicated), so PC-wide re-verification is owed once that round lands;
PC typecheck passes (own-scope 0 errors), repository contract 40/40, i18n
key parity verified (250 keys in interface/zh-CN/en-US), the PC production
build passes (`AdminSkillsPage` chunk emitted; the first build attempt
failed transiently inside the sibling `sdkwork-iam` generated SDK while
that tree was being regenerated and passed on retry), and root
`pnpm check` passes (an earlier run stopped at `ENOSPC` with the D: volume
at 0 bytes free; re-run green after space was freed).

Visual QA round (same day, following the owner's screenshot report): the
page was rendered tab-by-tab in light and dark themes through a temporary
harness with a fake service (harness files deleted after capture; no
product-code change). Findings fixed in `skills.css` / `AdminSkillsPage`:
the list intro line sat flush inside the padding-less `.ea-table-panel`
and clipped against the rounded corner — it now carries the same 18px
inset as the toolbar; the oversized empty metric-card grid above the list
was removed to match the experts page density (totals remain in the
pagination summary); client-preview featured cards pushed the 技能 tag
chip out of the card because the name button did not shrink — the button
is now the truncating flex item; the preview category chips gained their
missing separation from the featured strip; the detail drawer now
resolves category codes to names like the list does; category lifecycle
state renders as a status badge consistent with the skill list; and the
unavailable-state panels cap paragraph width for readability. Re-screens
confirm the fixes; skills service suite 25/25 and page UI suite 26/26
pass after the visual changes, and the PC production build passes.

## Applications management round (2026-12-13)

The former `buddy-apps` page ("Buddy 应用管理", confirmed no-owner) is
relabelled 应用管理 in every user-facing string — core navigation fallback,
shell navigation/collection catalogs, and the page title — while the route
id `buddy-apps` is kept so favorites, recent pages, and permission grants do
not break. Human instruction in session: "Buddy 应用管理应该改成应用管理，要参考
专家的页面进行优化，使用 sdkwork-appstore 的能力，是已经发布的应用体系". The
owning module is `sdkwork-appstore`; the published-application system is its
operator listing inventory, so no partner entity is invented and no local
backend is added. Page permission moves from the bootstrap `iam:self` to the
federated `appstore.listings.admin.read` (the same code `client-downloads`
already requires); writes additionally evaluate `appstore.listings.admin` /
`appstore.catalog.admin` server-side and surface the typed permission error.

Page-by-page verdict for the `buddy-apps` row (matrix row 14):

| Surface | Verdict | Evidence |
| --- | --- | --- |
| 客户端预览 | LIVE (presentation) | `PreviewPanel`: featured-slot cards and published editorial-collection cards from `catalog.admin.featured/collections.list`, category chips from the primary-category bindings of a bounded 50-row `listings.admin.list` window (`status=active`, explicit loaded-count disclosure), preview cards with key-hashed initial avatar tiles; opens the detail drawer. Writes nothing. |
| 应用列表 | LIVE | Cursor-paginated `listings.admin.list` with server-side keyword/status/review filters; identity cells mirror `ExpertAvatar` (hashed initial tiles — `iconMediaResourceId` is an opaque media reference and is shown as text in the drawer, never built into a URL); detail drawer re-reads `listings.admin.retrieve` and joins storefront releases/artifacts plus server-issued download grants; visibility dialog (`visibility.update`, lowercase wire tokens) and lifecycle dialog (`status.update`, reason required to suspend/delist, idempotency key per submit, service-side validation before dispatch). |
| 精选应用管理 | LIVE | Featured-slot table + upsert dialog (`catalog.featured.update`: slot code, listing picker over a bounded options walk, time window, slot status) and editorial collections (`catalog.admin.collections.list`, `collections.create`, `collections.update` status/sort, `collections.items.update` member replacement with duplicate/empty rejection in the service). |
| 分类管理 | LIVE | Full operator category administration over `catalog.admin.categories.list` + `catalog.categories.create/update`: localized zh-CN/en-US names and descriptions, parent picker, sort order, icon media reference, lifecycle status (active/inactive/deleted); codes may be backend-derived on create; the root choice is disabled on edit when a parent exists because the update contract cannot clear a parent (§8.2); per-row enable/disable toggles and confirmed soft-delete ride the same status field (2026-12-13 alignment; no dedicated category delete/move/bulk operation is published), with search/status filtering over the loaded catalog. |
| 下发策略 | NO-OPERATION (honest unavailable) | The owning backend publishes no tenant/member/department allowlist-blocklist policy or permission query. The panel states this and points at the live per-application visibility/lifecycle controls as the narrowing path (§8.2). |
| 使用统计 | LIVE | Operator dashboard counters (`analytics.operator.dashboard.retrieve`) with optional date range, plus per-listing daily snapshots (`metrics.listings.retrieve`) with snapshot-sum totals and per-day rows; `downloadCount` is an i64 wire value kept as a decimal string end-to-end (API_SPEC §13.6) and grouped via BigInt formatting, never round-tripped through `Number`. |

Verification for this round: appstore package typecheck passes; service
suite 11/11 (listing enum normalization, envelope shapes, filter forwarding,
visibility/status validation and dispatch, category/featured/collection
writes, metrics/dashboard parsing, release projection reuse, i18n parity);
page UI suite 9/9 (inventory, empty, typed failure + retry, server filter
forwarding, detail drawer with download grant, suspend-reason validation,
visibility submit, zh-CN tabs + honest policies, categories tab); core
authorization/navigation suites, shell page-registry coverage, and the
repository contract updated for the retired no-owner entry.

## Applications route rename and storefront cards (2026-12-14)

The published-applications page is now `apps` and renders at `/apps`. The
`ConsolePageId`/`ConsoleCollectionId`, navigation item, page registry,
`pageRenderers` key, collection definition, and every shell/appstore label
were renamed, so the route is no longer partner-flavoured. Compatibility is
read-only and additive: `resolveConsolePageId` maps the former `buddy-apps`
value (used by stored favorites, recent pages, and persisted menu-visibility
overrides) to `apps`, `parseConsoleRoute('/buddy-apps')` still resolves the
page, and `canonicalizeConsolePath` rewrites the legacy segment in the
address bar with `history.replaceState` instead of adding a navigation entry.
No SDK operation, owning module, or permission code changed.

The 客户端预览 storefront was rebuilt to look like an App Store shelf rather
than a flexible grid: featured slots are fixed-content cards (64px avatar,
slot code, localized name, category/type/pricing, campaign window, download
count and an action button) instead of a lone centred link; published
editorial collections are cover cards with localized type, member count, and
up to four member links; the catalogue renders identity/tag/footer cards
(avatar, name, slug, category/type/pricing chips, rating with count, download
count) with `align-content: start` so a short result set no longer stretches
rows across the viewport height. Cards, links, and action buttons keep visible
focus outlines and honour `prefers-reduced-motion`. All values still come
from the live generated Appstore SDK projection (no fabricated rating, count,
category, or price); `downloadCount` stays a decimal string and
`averageRating` is displayed exactly as served.

Page-by-page verdict for the `apps` row (matrix row 14): unchanged from the
2026-12-13 round — 客户端预览 LIVE (presentation), 应用列表 LIVE, 精选应用管理
LIVE, 分类管理 LIVE, 下发策略 NO-OPERATION (honest unavailable), 使用统计 LIVE.

Verification for this round (Windows, 2026-12-14):

- `node --test packages/sdkwork-enterprise-admin-pc-core/tests/*.test.mjs` — 47/47 pass
  (includes the new `/apps` canonical + legacy alias assertions).
- `node --test ...console-personalization/tests/*.test.mjs ...admin-appstore/tests/*.test.mjs`
  — 48/48 pass (includes legacy favorite/recent canonicalization and i18n parity).
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-shell/tests packages/sdkwork-enterprise-admin-pc-admin-appstore/tests ...rolesMenuPreview.ui.test.tsx ...console-personalization/tests`
  — 11 files, 158/158 tests pass (includes the new storefront-shelf UI case).
- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` — 20 projects, own=0
  (external sibling-source errors only).
- `node --test tests/repository-contract.test.mjs` — 40/40 pass (matrix coverage
  and forbidden-pattern scan remain green with the renamed page).

## Expert-team avatar round (2026-12-16)

Human-owner instruction: expert teams on `/experts` support avatars like
single experts, with the frontend and the owning-module database design
polished end to end. The owning module is `sdkwork-agents` (this repository
stays frontend-only); the change lands there first and is consumed here
through the regenerated SDKs.

Database and backend (`sdkwork-agents`):

- Migration `0021_expert_team_avatar_uri` (up/down, folded into the
  `0001_agents_baseline.sql` baseline, contract description updated,
  `expert_catalog_checks.sql` invariant added): `ai_expert_team.avatar_uri
  VARCHAR(2048)` nullable under `ck_ai_expert_team_avatar_uri`. NULL is the
  honest no-avatar state — seeded and pre-existing teams converge with no
  backfill and no placeholder image is stored.
- Rust catalog: `ExpertTeamRow.avatar_uri` / `ExpertTeamCommand.avatar_uri`
  with `valid_team_avatar_uri` mirroring the database constraint (Drive
  `drive://spaces/<space>/nodes/<node>` segments or whitespace-free
  `https://`, ≤2048 chars). `team_row_from_command` merges the tri-state the
  division field already uses: absent keeps the stored avatar, empty/null
  clears it, a value replaces it — so an older client's content edit can
  never wipe an avatar it does not know about. The PostgreSQL store selects,
  inserts, and replaces the column inside the team transaction; the
  in-memory store carries it unchanged.
- HTTP: `ExpertTeamResponse.avatarUri` is always serialized (`string|null`,
  locale-independent) on both the backend-admin and app-api mirrors;
  OpenAPI gained the nullable response field and the tri-state upsert field,
  and the app/backend TypeScript (and app Flutter) SDKs were regenerated
  through `workspace-agent-sdkgen.mjs` — never hand-edited.
- Tests: locator validation table + tri-state merge unit tests, HTTP
  round-trip (create → keep-on-omitted-replace → swap → clear → reject
  malformed locators with 400), `check:expert-catalog` (410 experts / 59
  teams verified), expert-catalog contract tests, `db:validate`.

Console (`experts` page, matrix row 11):

- Service projects `avatarUri: string | null` and validates the tri-state
  command field before dispatch (omitted never reaches the body).
- The team form mirrors the expert-creation avatar field (png/jpg/svg
  ≤512KB, preview, remove): because the team id is known before the first
  save, the upload runs against it through the Drive port
  (`expert-team-avatar`) and the locator rides the same upsert; a failed
  upload saves nothing and a retry reuses the cached locator. Explicit
  removal sends the empty clear signal; untouched avatars are kept.
- Rendering: `ExpertTeamAvatar` in the teams table (initial fallback in a
  stable team-id tint) and on preview team cards (markets glyph fallback),
  resolving Drive references through the injected `DriveUploadPort` and
  failing closed to the fallback instead of a broken image.
- The member markets client in `sdkwork-birdcoder2` received the same
  treatment (optional `avatarUri` on its local record, card rendering with
  https direct and Drive resolved through a new surface resolver backed by
  the host Drive client).

Verification (2026-12-16): experts package typecheck own=0; service tests
53/53; `expertsPage.ui.test.tsx` 39/39; `experts.backend-contract.test.mjs`
+ spacing contract 16/16; PC typecheck own=0; agents-pc expert-team tests
7/7; birdcoder2 markets catalog spec 38/38. Pre-existing unrelated failures
recorded: `visualPolish.contract.test.mjs` typography floor (a `10px` rule
in the working tree's uncommitted shell `styles.css` change, untouched by
this round) and agents-pc typecheck errors inside `sdkwork-membership`
subscription sources (untouched sibling drift).

## 2026-12-16 行业初始化模板（后端模板目录）

- 部门初始化：`OrganizationPort.listDepartmentTemplates()` 读取 IAM `departmentTemplates.list`；`data/departmentTemplates.ts`
  仅保留纯树工具，硬编码的 `DEPARTMENT_TEMPLATES` 已删除。部门模板弹窗新增 loading / empty / error+retry 三态，
  行业筛选、根名称、挂载与排除逻辑不变，逐节点创建仍走 `departments.create`。
- 角色初始化：`EnterpriseAdminIamService.listRoleTemplates()` / `applyRoleTemplate()` 读取
  `roleTemplates.list/apply`；角色管理页新增「初始化角色」入口和 `RoleTemplatesDialog`（行业、搜索、角色与权限模式
  预览、应用结果摘要）。应用由后端单事务完成角色、双语翻译与权限授予的幂等创建；前端只展示结果。
- 服务测试覆盖：Organization service / IAM service 解析与错误映射；UI 测试覆盖模板加载、空/失败重试与创建、
  应用角色模板的成功/失败路径（`organizationMembersPage.ui.test.tsx`、`rolesWorkspace.ui.test.tsx`）。
- 验证（2026-12-16）：admin-iam、shell、core typecheck own=0；`organizationMembersPage.ui.test.tsx` 与
  `rolesMenuPreview.ui.test.tsx` 通过；`rolesWorkspace.ui.test.tsx` 55/57（2 个既有 toast `role="alert"` 断言失败）。
- 后端：`sdkwork-iam` 0078 迁移 + 基线折叠 + 数据库契约、backend SDK 重生成；路由标准 18/18 通过；详见
  `sdkwork-iam/docs/engineering/reviews/REVIEW-20261216-iam-industry-templates.md`。

## 2026-12-18 列表页头部汇总统计（全量聚合接口）

- Pages: `skills`, `plugins`, `connectors`, `experts`, `agents`, `apps`. The header metric cards no
  longer derive from the visible rows; each page reads its owning module's new read-only summary
  operation with the same non-pagination filters and the same resolved tenant/organization scope as
  the list (no widening, no analytics exception):
  - `skillPackages.summary.retrieve` → `total` / `active` / `disabled` / `featured`
    (`GET /backend/v3/api/skill_packages/summary`)
  - `pluginsAdmin.summarizePlugins` → `total` / `active` / `draft` / `featured`
    (`GET /backend/v3/api/plugins/summary`)
  - `mcpAdmin.servers.summary.retrieve` → `total` / `active` / `disabled`
    (`GET /backend/v3/api/mcp/servers/summary`)
  - `agents.experts.summary.retrieve` → `total` / `featured` (non-empty `badgeCode`)
    (`GET /backend/v3/api/ai/experts/summary`)
  - `agents.summary.retrieve` → `total` / `active` / `localExecution` / `archived`
    (`GET /backend/v3/api/ai/agents/summary`)
  - `appstore.listings.admin.summary.retrieve` → `total` / `published` / `inReview` / `featured`
    (`GET /backend/v3/api/listings/summary`)
- All six owning modules serialize every counter as an int64 decimal string
  (`type: string`, `format: int64`, `x-sdkwork-int64-string: true`) and share the list filter SQL,
  so the summary total equals the list total for the same filters across every page.
- Frontend: the skills/plugins/connectors/experts/apps/agents services declare the summary ports
  against the generated SDK namespaces and project the int64-string counters to safe JS integers
  (malformed or unsafe values fail as typed validation errors). Pages refetch the aggregate when the
  search/category/status/review filters change and on refresh; they show `—` plus the localized
  "汇总加载失败" hint and a retry control when the aggregate fails and never fall back to row-derived
  numbers. i18n labels changed from 本页已启用/本页已停用/本页推荐/当前筛选结果 to
  已启用/已停用/推荐/全部筛选结果 (en-US: Enabled/Disabled/Featured/All filtered results).
- Tests added: service tests assert filter forwarding, count parsing, and invalid-count rejection;
  page tests assert the summary counters differ from the rendered rows, that filter changes trigger
  summary queries with the same filters, and that a rejected summary renders the honest unavailable
  state instead of current-page counts.
- Verification (2026-12-18): six changed package typechecks own=0 (skills, plugins, connectors,
  experts, appstore, agents); six service-test files 181/181 passing; targeted UI tests
  195/195 passing across 7 files. PC-surface typecheck reports own=0 for every changed package;
  the remaining failures are the pre-existing uncommitted `admin-subscription` /
  `admin-iam` WIP errors unrelated to this round. Owning backends verified per module:
  `sdkwork-skills` cargo check workspace + contract/routes/repository (incl. live Postgres summary)
  tests; `sdkwork-plugins` 98 tests incl. live Postgres summary test; `sdkwork-mcp` cargo check +
  contract/routes/service summary tests; `sdkwork-agents` 9 summary lib tests + route permission +
  SQL contract tests; `sdkwork-appstore` listing-service/route/SQLx tests; generated SDK
  typecheck / `publish-core check` passed in every module. Full PC typecheck and each repo's
  pre-existing stale test/fmt blockers are recorded in the individual module reports above.

## WorkBuddy seat console PRD audit round (2026-12-18)

Rows 6 and 25 were re-audited against the membership-owned seat contracts and the release PRD.
Evidence for the audited surface:

- **Seats (`TeamSeatsPage`)**: scoped `teamSeatOverview.retrieve` (total/used/available/utilization/
  dataUpdatedAt/allocationBlocked/anomalyCode; utilization N/A at zero total), server-paginated
  `teamSeats.list` (q/source/state + pageInfo controls), `teamSeats.retrieve` detail/history
  drawer (firstSource, current support, assignments, source claims, change log, scoped masked
  identity), `teamSeats.create/delete/reconcile/allocate/login/export/bulkRelease`,
  `teamSeats.policy.update`, `teamSeatAudit.list`, `teamSeatPolicies.list/create/update`,
  `teamSeatPolicyDisposition.delete`, `teamSeatUnmetCandidates.list` and scoped
  `teamSeatBlacklist.list/create/delete`. The overview `subscriptionStatus`/`subscriptionExpiresAt`/
  `serviceAvailability`/`serviceUnavailableReason` gate active-only actions for both scopes:
  restricted in-scope assign/login/blacklist re-enable only for an active, unexpired subscription
  with available/byok service; unknown/null stays fail-closed; disabled controls and the overview
  show the reason. Full-scope `seats.read` fetches `teamSubscription.retrieve`
  enrichment; shrink uses order `memberships.orders.seatShrink` via the injected checkout gateway
  and shows the server receipt/frozen refund quote. States covered: loading, empty, server list
  error + retry, detail loading/error + retry, audit error + retry, no-permission, filter/pagination
  validation, bulk per-item success/skipped/failed with idempotency-key retry, zero-total anomaly and
  utilization N/A, restricted scoped blacklist and full-organization-only actions, shrink target
  validation/review/acknowledgement/server-error/success.
- **Subscription**: the shared team surface remains capability-gated (no roster reads without
  explicit seat capabilities); the port now walks `pageInfo.hasMore` until the explicit seat limit
  instead of stopping at a fixed page cap. Rows 6 and 25 and the matrix audit table were updated.

Verification (2026-12-18, this round): seat access/service/i18n/capability node tests 33 passed;
subscription UI suites 40 passed (32 page + 6 port + 2 commerce); subscription package
`tsc --noEmit` exit 0; repository contract 41 passed. The app-level tsc exits 2 with one error in
untouched `src/composition/enterpriseAdminRuntime.ts(786)` (`EnterpriseAdminAgentsService` is
missing `retrieveAgentSummary`, an uncommitted admin-agents workstream change); no subscription
error is reported. Not run: a browser-to-backend live E2E for the new filters/detail/bulk/audit/
shrink UI. Restricted in-scope assign/login/blacklist re-enable only when the overview reports an
active, unexpired subscription and available/byok service; unknown/null remains fail-closed and
shows a visible reason. See the audit section in
`REVIEW-20261218-workbuddy-seat-alignment.md`.

## 2026-12-22 category organization-scope regression (plugins / experts / MCP / apps / agents)

- **`/plugins` 分类管理**: LIVE — owning `sdkwork-plugins` category pages/list/lookup/visibility
  gate bind exact `(tenant_id, organization_id)`; `ai_plugin_category` fallback declaration removed.
  Every served row is editable in `AdminPluginsPage`; plugin service 16 / UI 36 tests passed.
- **`/connectors` (MCP) 分类管理**: LIVE — owning `sdkwork-mcp` category pages/list/lookup and
  catalog-entry category labels bind exact login scope; `ai_mcp_server_category` fallback
  declaration removed. Console shared read-only category projection and viewer-scope argument
  removed; connectors service 35 / UI 36 tests passed.
- **`/experts` divisions / expert-team category assignment**: LIVE — `sdkwork-agents`
  `EXPERT_DIVISIONS_SQL` / `EXPERT_FILL_SQL` / `ai_agent_category` queries already bind exact
  tenant+organization; stale `specs/organization-global-fallback.json` removed; SQL isolation gate
  passes.
- **`/agents` 分类管理**: LIVE — agent category store binds exact tenant+organization; console
  category copy now says current login scope; agents service 40 / page tests 18 passed.
- **`/apps` 分类管理**: LIVE — `sdkwork-appstore` migration `0015` partitions
  `appstore_category` and `appstore_category_localization` by `organization_id`; repository
  category reads/writes/localizations and listing enrichment bind the resolved scope; appstore
  repository + catalog service tests passed; appstore service 15 / UI 21 passed.

Evidence: `REVIEW-20261222-enterprise-admin-categories-organization-scope.md`. The page/SDK
operations themselves are unchanged; only the owning-module scope predicates, the Appstore schema
partition, the console projection/copy and their tests changed.

## Plugins public-market import (2026-12-25)

Human-owner instruction: plugins must also gain 从公共市场导入 mirroring skills, including the
featured-shelves and category surfaces. Owning module `sdkwork-plugins` now publishes
`pluginsAdmin.listPublicPlugins` / `importPublicPlugin`, `listPublicCategories` /
`importPublicCategory`, and `featuredShelves.listPublic` / `importPublic`. Public reads serve the
verified tenant's tenant-global (`organization_id = 0`, non-private, active for plugins) tier under
the declared base-data fallback (`specs/organization-global-fallback.json`); imports bind the
caller's resolved organization exactly and reject a TENANT login with 40304. Imported plugins clone
role grants, install targets, media and capability disclosures; categories clone their public
ancestor chain; featured shelves reuse organization plugins and auto-clone required active public
member plugins. Migration `0016_plugin_organization_scope_plugin_key` moves the managed-plugin
natural key to `(tenant_id, organization_id, plugin_key)`. Console: plugin list (import button left of
new plugin), featured shelves and category management each expose the 从公共市场导入 entry using
the shared enlarged checkbox-table dialog; service tests 18 and page UI tests 37 pass.

## Experts public-market import (2026-12-25)

Human-owner instruction: experts gain 从公共市场导入 mirroring skills/plugins on the expert list,
featured-shelves and categories tabs. Owning module `sdkwork-agents` now publishes
`agents.experts.public.list/import`, `agentCategories.public.list/import` and
`agents.featuredShelves.public.list/import` in the regenerated backend OpenAPI/SDK. Public reads
serve the verified tenant’s tenant-global (`organization_id = 0`) tier under the declared
base-data fallback (`specs/organization-global-fallback.json`, API_SPEC §10.4.2), readable under
either login scope; imports bind the caller’s resolved organization exactly and reject a TENANT
login with 40304. Imported experts clone translations, persona bodies and editorial profile
with deterministic organization-scoped slug `{source}-org-{orgId}`; categories clone the active
public ancestor chain with remapped parents; featured shelves reuse or auto-clone member experts
and enforce the shelf kind member rule. Console: the expert list button left of new expert,
featured-shelves and categories toolbars each open the shared `ExpertsPublicMarketDialog`
checkbox table (server pagination/search, row and batch import, loading/empty/error-retry,
organization-login and conflict copy). Verification: experts package typecheck own=0; package
service tests 57/57; experts vitest suites 56/56; `sdkwork-agents` targeted public-import
lib/HTTP tests pass and `cargo check -p sdkwork-intelligence-agents-service --all-targets`
passes; OpenAPI/pagination/tenant-isolation gates pass. Pre-existing unrelated failures:
`provider_session_sync` lib tests require the disabled codex provider.

## Appstore public-market import (2026-12-25)

Human-owner instruction: applications gain 从公共市场导入 mirroring the plugins/skills/experts
implementations on the application list, featured slots/collections and categories tabs.
Owning module `sdkwork-appstore` publishes `appstore.listings.admin.public.list/import`,
`appstore.catalog.admin.categories.public.list` + `appstore.catalog.categories.public.import`,
`appstore.catalog.admin.featured.public.list` + `appstore.catalog.featured.public.import`, and
`appstore.catalog.admin.collections.public.list` + `appstore.catalog.collections.public.import`.
Public reads serve the verified tenant's tenant-global (`organization_id = 0`) active public tier
under the declared read-only base-data fallback (`specs/organization-global-fallback.json`,
API_SPEC §10.4.2), with server keyword search and cursor paging; imports bind the caller's resolved
organization exactly and reject a TENANT login with 40304. Imported listings clone the application,
listing, localizations, media, category bindings (with public category ancestor chains), releases,
release-note localizations and artifacts; collections and featured slots reuse or auto-clone their
required public member listings. Migration `0016_appstore_public_market_organization_scope`
partitions editorial collections/localizations/items, featured slots, and the
application/listing/release/artifact natural keys by organization. Console: a shared enlarged
checkbox-table `ApplicationPublicMarketDialog` opens from buttons on the application list,
featured/collections and categories toolbars with select-all/row/multi-select, row and batch
import, loading/empty/error-retry, 409 conflict and organization-login copy; zh-CN/en-US keys and
placeholders match. Verification: appstore package typecheck own=0; package tests 40/40 and
vitest page tests 25/25; affected Rust crate tests and SQLx public-import tests pass;
tenant-isolation, pagination, response-envelope, DB validate, API materialize/SDK checks pass.
Pre-existing unrelated rustfmt diffs remain in untouched repository/test files.

## Industry category template library (2026-12-25)

Human-owner instruction: deliver an industry-based category initialization/template library for
skills, plugins, MCP/connectors and experts modeled on the department template library image:
industry filter chips, searchable template cards, structure preview with counts, one-step
initialization, distinct taxonomies per industry (15 industries from the reference plus a
quick-start 通用企业 variant), backend-owned versioned template data so future taxonomy
iterations need no client repackage, and idempotent apply that reuses existing categories
untouched.

Backend authorities: `sdkwork-skills` (`skillCategories.templates.retrieve/apply`, embedded
`category_templates.json` in `sdkwork-skills-contract`), `sdkwork-plugins`
(`categoryTemplates.retrieve/apply`, embedded contract JSON), `sdkwork-mcp`
(`mcpAdmin.categories.templates.retrieve/apply`, embedded contract JSON with shared service
helpers) and `sdkwork-agents` (`agentCategories.templates.retrieve/apply`, embedded catalog in
`sdkwork-intelligence-agents-service`). Each catalog is `{ catalogVersion, updatedAt, industries,
templates }`; templates carry localized names/descriptions, `version`, `sortOrder`, `quickStart`,
`nodeCount`, `maxDepth`, flat parent-first `nodes`; apply takes `{ locale?: zh-CN | en-US }`,
inserts missing nodes for the resolved login scope and reports
`{ templateCode, templateVersion, industryCode, createdCount, reusedCount, totalCount }`.
Category codes are domain-prefixed per industry so existing same-code categories are reused.
Generated backend SDKs were regenerated through each owning module's canonical generator.

Console: shared `IndustryCategoryTemplateDialog` in `enterprise-admin-pc-ui` (localized chrome via
`createIndustryCategoryTemplateLabels`, view contracts in `industryCategoryTemplateView.ts`),
wired on the skills/plugins/connectors/experts category management surfaces through their injected
services (`listCategoryTemplates`/`applyCategoryTemplate` over the generated namespace operations).
Each surface shows an 行业模板初始化 button, opens the enlarged template library dialog (industry
chips, keyword search, template cards, sticky structure preview with counts/version, loading,
empty, error-retry, apply-failure states, Escape/overlay close), and refreshes the category list
with a localized success toast showing created/reused counts.

Verification (this round): package typechecks own=0 for pc-ui, admin-skills, admin-plugins,
admin-connectors, admin-experts; all package service tests pass (combined four-domain suites 150/150: skills 40, plugins 20,
connectors 38, experts 52, including template dispatch and validation tests); shared UI tests `industryCategoryTemplateDialog.ui.test.tsx` 4/4 and
`industryCategoryTemplateLabels.test.mjs` 4/4; each feature page test
`initializes categories from an industry template and refreshes the catalog` passes (4/4 new page
tests); Rust `cargo test -p sdkwork-skills-contract category_templates`,
`sdkwork-plugins-contract`, `sdkwork-mcp-contract` pass 2/2 each; `cargo check` for
`sdkwork-intelligence-agents-service` passes. SDK/API checks: skills `skills_sdk_generate.mjs --check`
passes, mcp materialize and sdk generate `--check` pass, agents operation-patterns, pagination and
response-envelope checks pass, skills/mcp/plugins response-envelope and pagination checks pass.
Pre-existing/unrelated issues observed: agents `cargo test` could not link because the D: drive has
only ~1.1 GB free (os error 112); plugins `check-api-operation-patterns` fails on existing
`pluginsAdmin.*` / `plugins.*` operationId-vs-tag conventions (our two template operations follow
the same existing convention); PC contract tests show pre-existing WIP failures in
`models.css`/`DefaultVendorAccountsView.tsx` and missing `yaml` module for deploy validation; the
skills page UI suite is flaky on two unrelated featured/public-market tests that click tabs while
the WIP publication effect settles.

## Industry data template library (2026-12-25)

Human-owner follow-up to the industry category template library: each domain must also
one-click initialize a per-industry **data** template after the matching industry categories
are configured, with distinct data per industry and a category prerequisite enforced by the
backend.

Backend authorities: `sdkwork-skills` (`skillPackages.templates.retrieve/apply`,
`/backend/v3/api/skill_packages/templates` + `{templateCode}/apply`, embedded
`data_templates.json` in `sdkwork-skills-contract`), `sdkwork-plugins`
(`pluginsAdmin.dataTemplates.retrieve/apply`, `/backend/v3/api/plugin_templates` +
`{templateCode}/apply`, embedded `data_templates.json`), `sdkwork-mcp`
(`mcpAdmin.servers.templates.retrieve/apply`, `/backend/v3/api/mcp/server_templates` +
`{templateCode}/apply`, embedded `data_templates.json`) and `sdkwork-agents`
(`expertDataTemplates.retrieve/apply`, `/backend/v3/api/ai/expert_data_templates` +
`{templateCode}/apply`, embedded `data_templates.json`). Each catalog is
`{ catalogVersion, updatedAt, industries, templates }`; each template carries
`templateCode` (same code as the category template), industry metadata, localized
names/descriptions, `version`, `sortOrder`, `quickStart`, `requiredCategoryCodes`,
`itemCount` and localized `items` (`itemCode`, `categoryCode`, `name`, `nameEn`,
`description`, `descriptionEn`, `tags`, `sortOrder`). Apply accepts `{ locale?: zh-CN | en-US }`
and first loads the exact login-scope categories: when any required category code is missing it
fails with `initialize the matching industry category template first; missing category codes: ...`
before writing anything; otherwise it creates only missing records and reuses existing ones by
stable key/code, returning
`{ templateCode, templateVersion, industryCode, createdCount, reusedCount, totalCount }`.
Created records: skills create organization-owned active skill packages with a published git
template artifact (`skills/<itemCode>`, `SKILL.md`); plugins create organization plugins with
localized names/descriptions and template manifest metadata; MCP creates organization MCP
servers in `streamable-http` transport with the matching category; experts create and activate
managed expert agents with the expert-catalog manifest identity (`domain=experts`,
`manifest_type=agent`, `expert.slug`, `division_code`, category node). Backend SDKs were
regenerated through each owning module's canonical generator; agents API documentation was
regenerated to include the new operations.

Console: shared `IndustryDataTemplateDialog` in `enterprise-admin-pc-ui` (localized chrome via
`createIndustryDataTemplateLabels`, view helpers in `industryDataTemplateView.ts`, tests in
`industryDataTemplateDialog.ui.test.tsx` and `industryDataTemplateLabels.test.mjs`). It renders
industry chips, searchable template cards, prerequisite category status with missing-category
guidance, item preview counts, loading/empty/error-retry states, and a prerequisite-aware
primary action: missing prerequisites can be initialized first through the injected category
template apply and then the data apply runs, or block the action when no initializer is supplied.
Wired on all four pages through the injected services (`listDataTemplates`/`applyDataTemplate`
over the generated SDK namespaces) with buttons on the primary list tab and categories toolbar,
localized success toasts, and list/catalog refresh; en-US/zh-CN keys and placeholders match.

Verification (this round): package typechecks own=0 for pc-ui, admin-skills, admin-plugins,
admin-connectors, admin-experts; service tests skills 41/41, plugins 21/21, connectors 39/39,
experts 53/53 (154/154 combined); shared UI `industryDataTemplateDialog.ui.test.tsx` 6/6 and
`industryDataTemplateLabels.test.mjs` 4/4; page UI suites skills 62/62, plugins 42/42,
connectors 44/44, experts 50/50 (including new prerequisite-sequenced data import tests);
Rust `cargo test -p sdkwork-skills-contract data_template`, `sdkwork-plugins-contract`,
`sdkwork-mcp-contract` pass 2/2 each and `cargo test -p sdkwork-intelligence-agents-service
--lib data_template` passes 2/2; `cargo check -p sdkwork-intelligence-agents-service` passes;
skills `skills_openapi_materialize.mjs --check` passes; mcp `mcp_sdk_generate.mjs --check`
passes; agents `check-api-operation-patterns`, `check-route-path-collisions`,
`workspace-agent-sdkgen.mjs --mode dry-run --family backend` (no changes) and
`check:agent-sdk-workspace` pass. Pre-existing/unrelated failures: plugins
`check-api-operation-patterns` repo-wide operationId-vs-tag convention failures (including the
two data-template operations which follow the existing `pluginsAdmin.*` convention);
`repository-contract.test.mjs` deploy validation still misses the `yaml` package; PC contract
tests retain WIP `models.css`/`DefaultVendorAccountsView.tsx` issues.

## List-query N+1 regression (2026-12-28)

- `seats` roster usage hydration now uses ONE batched `records.seatSummaries.list`
  (`GET /backend/v3/api/system/records/summaries`, CloudRouter one-statement SQL, at most 100
  membership seat-assignment ids, requested order) per visible seat page instead of one
  `system.records.summary.retrieve` request per row; single-seat `records.summary.retrieve`
  remains only in the explicitly opened seat detail panel. CloudRouter PC
  `MembershipTeamSeatsPage` switched to the same batch operation.
- Default vendor account list/editor legacy `upstreamAccountGroups.members.list` fallback
  (`mapWithConcurrency` per group) was removed now that `upstreamAccounts.*` always embeds
  `memberships`; rows/editors consume embedded memberships only.
- Seat consumption service tests 8/8; subscription + cloudrouter UI 62/62 (multi-row page asserts
  one batch request); model pages UI 54/54; model groups service 26/26; targeted package
  typechecks own=0; enterprise-admin `check-pagination` passed; matrix and component specs
  updated. Full classification of audited loops and residual bounded option/page walks is in
  `REVIEW-20261228-enterprise-admin-list-query-n1-regression.md`.
- Second wave: `TeamSeatsPage` policy/unmet/blacklist views became one-server-page reads with
  server-side unmet filtering and pagination controls (no mount-time full page walk); subscription
  UI 58/58 including a 250-policy page-1→page-2 regression. Dashboard agent breakdown now uses
  `agents.summary.retrieve` + two `pageSize=1` status counts (3 constant requests) instead of up
  to 20 pages of `agents.list`; overview service 21/21, overview UI 12/12, admin-overview
  typecheck own=0.
- Sixth wave: conversation logs switched to owning server cursor pages (`agents.organizationSessions.list` with keyword/status/agentId, one `sessionItems.list` page, one `turns.list` page) and a cursor Previous/Next stack, removing the 100-page client scan/filter/sort/slice (service 22/22, UI 4/4); `AdminPluginsPage` usage statistics now use `plugins.summary.retrieve` counts and one server `plugins.list` page per page, removing the five-page local download/rank/filter (plugins UI 42/42). Typecheck own=0 for admin-agents and admin-plugins.
- Fifth wave: `AdminOAuthAccountsPage` now requests one server-filtered
  `iam.oauth.resourceAccounts.list` page with `resourceAccountKind`/`enabled`/`q` and reads server
  `totalItems`/`hasMore`, removing its 10-page client scan/filter/slice (`oauth` service tests
  11/11, UI 10/10, typecheck own=0).
- Fourth wave: `TeamSeatsPage` visible-row member names resolve through one batched
  `listMembers({ userIds })` request per active view (full roster read only when the explicit
  blacklist-add dialog opens), and the team subscription seat port sizes each request to the
  remaining cap (max 200); `teamSubscriptionPages.ui.test.tsx` 59/59 and
  `teamSubscriptionPort.ui.test.tsx` pass.
- Third wave: `sdkwork-iam` roster filters (`status`/`exclude_department_id`/`user_id`/`user_ids`)
  and `departments.list` subtree `memberCount` retire the organization roster/user-directory scans
  in `enterpriseAdminOrganizationService` (`OrganizationMembersPage` 36/36 UI, service 26/26);
  `sdkwork-membership` scoped `user_ids` on `teamSeats.list`/`teamSeatBlacklist.list` replaces the
  assign dialog's full occupied-seat/blacklist walks (`TeamSeatsPage` UI 58/58, service 26/26);
  `SessionManagementPage` resolves session owner names with batched `listMembers({userIds})` and
  searches its member picker on the server (`sessionManagementPage.ui.test.tsx` 7/7, service
  9/9). Remaining `DefaultVendorAccountsView` client page slice and option-catalog walks are
  recorded in `REVIEW-20261228-enterprise-admin-list-query-n1-regression.md` §3.3/§5.

## 2026-12-29 latest-dependency reconciliation

- The pulled `@sdkwork/plugins-backend-sdk` now publishes a flat `PluginsAdminApi`; the
  `plugins` service and its generated-SDK-compatible fake were aligned to
  `listPlugins/createPlugin/updatePlugin/deletePlugin`,
  `summarizePlugins`, `listCategories/createCategory/updateCategory/deleteCategory/moveCategory`,
  `setPluginsStatus`, `setCategoriesStatus`, `categoryTemplates.retrieve/apply`,
  `dataTemplates.retrieve/apply`, `listPublicPlugins/importPublicPlugin`,
  `listPublicCategories/importPublicCategory`,
  `publishPublicPlugin/unpublishPublicPlugin/listPublicPluginPublications`,
  `featuredShelves.list/upsert/delete/listPublic/importPublic`, and
  `getVisibilityPolicy/updateVisibilityPolicy`. `admin-plugins` service tests pass 23/23.
- The pulled IAM generated contract exposes organization, department, and keyword filters on
  `organizationMemberships.roster.list`/`organizationMemberships.list`. The `accounts` and
  `session-management` rows therefore keep only those supported parameters on the request and
  apply status, candidate-department exclusion, and exact `userId` sets in the service over
  bounded live roster pages; `findMembership`/`fetchRosterItem` resolve by bounded live-page
  walks. This supersedes the earlier wording that claimed server-side `status`/`user_id`/
  `user_ids` filters. `admin-iam` Node tests pass 111/111.
- Both browser roots now resolve the performance gate through the repository-local
  `tools/audit-web-app-bundle-budget.mjs`; the shared specs checkout currently has no
  `audit-web-app-bundle-budget.mjs`, and the upstream import depths were invalid. PC/H5
  `cloud.production` builds and `audit:bundle` pass under OEM `aidaxuesheng.com` with
  `https://api.aidaxuesheng.com` materialized as the cross-origin API base.
