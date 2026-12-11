# Enterprise Admin Page → Owning Module → SDK Matrix

Status: normative integration record
Owner: sdkwork-enterprise-admin
Updated: 2026-11-30
Specs: `../../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`, `../../../sdkwork-specs/BACKEND_UI_SPEC.md`, `../../../sdkwork-specs/APP_COMPOSITION_SPEC.md`

## 1. Purpose

This matrix is the single source of truth for **which independent SDKWork module owns the data behind each
enterprise-admin page and feature**. Every page MUST either:

1. render live data from the owning module's generated SDK through an injected service/port, or
2. be explicitly listed in section 4 as **confirmed no owner**, where it renders an honest unavailable state
   and never fabricates or caches business data locally.

A page MUST NOT be added or re-pointed without updating this matrix, the repository contract test
(`tests/repository-contract.test.mjs`), and — for SDK wiring — `specs/component.spec.json` and
`apps/sdkwork-enterprise-admin-pc/specs/component.spec.json`.

## 2. Ownership Decision Log

| Date | Decision | Authority |
| --- | --- | --- |
| 2026-11-29 | Confirmed all recommended page→module mappings below. | Human owner confirmation in session |
| 2026-11-29 | Extend `sdkwork-agents` usage API with member/department/application dimensions, then regenerate the SDK. | Human owner confirmation in session |
| 2026-11-29 | Keep ownerless pages visible with an honest "confirmed no owner" state; do not invent data. | Human owner confirmation in session |
| 2026-11-29 | `observability` consumes `sdkwork-log` request logs; `analytics` aggregates `sdkwork-agents` usage records client-side. | Human owner confirmation in session |
| 2026-12-10 | Automation governance belongs to `sdkwork-agents` (`agents.tasks.*`/`agents.taskRuns.*` backend-admin operations already published); the `playbooks` page is repurposed from confirmed no-owner to the Automations surface. | Human owner confirmation in session (WorkBuddy alignment round) |
| 2026-12-10 | The three remaining no-owner pages (`account-egress`, `suites`, `buddy-apps`) stay in navigation with the honest unavailable state until an owning module publishes a contract. Invoice capability is implemented in `sdkwork-order` (owning module) and surfaced in the commerce page. Policy enforcement is scheduled per key with its owning runtime (IAM MFA/session first, then gateway network, then DLP/watermark, then budget). Usage export and department attribution are implemented in `sdkwork-agents`. | Human owner confirmation in session (WorkBuddy alignment round) |
| 2026-12-12 | The `agents` management and creation surfaces mirror the owning `sdkwork-agents` creation flow (`AgentCreationFlow`): basics step (engine catalog for local agents, required leaf category for conversation agents, persist-first avatar), package step for local agents, then the editor. Attachments the backend SDK publishes as composition slots (`agents.compositionSlots.*`: memory, knowledge retrieval policy, MCP) are synced on save; catalogs owned by sibling modules (models, skills, knowledgebase, mcp, memory) are consumed through injected editor catalog ports adapted in the composition root. Prompt optimization has no backend-admin operation in `sdkwork-agents` (app/open only), so the editor does not offer it; voice has no catalog port in this console and stays hidden, with stored `voiceIds` round-tripping untouched. | Human owner instruction in session (2026-12-12) |

## 3. PC Page Matrix (46 pages)

Legend — Source: `SDK` live generated SDK through a port; `CFG` app/component configuration (static product
metadata, not business data); `DEVICE` device-local presentation preference; `VOID` confirmed no owner (honest
unavailable state).

| # | Page id | Capability | Source | Owning module | SDK package | Operations |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `overview` | Organization dashboard | SDK | iam + agents (cross-domain page composition) | `@sdkwork/iam-backend-sdk`, `@sdkwork/agents-backend-sdk` | `organizations.retrieve`, `organizationMemberships.roster.list`, `enterpriseSeats.list`, `enterpriseOrders.list`, `agents.list`, `auditEvents.list` |
| 2 | `accounts` | Organization members & departments | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `departments.list/create/update/delete`, `organizationMemberships.roster.list`, `organizationMemberships.departments.update`, `users.list/create/update/delete` |
| 3 | `account-visibility` | Directory visibility policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.retrieve`, `preferences.update` |
| 4 | `account-egress` | Server egress IP allowlist | VOID | none identified | — | — |
| 5 | `roles` | Roles, permissions, bindings | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `roles.list/retrieve/create/update/delete`, `roles.permissions.list/create/delete`, `roles.menuPolicy.retrieve/update`, `permissions.list`, `permissions.resources.list`, `roleBindings.list/create/update/delete`, `organizationMemberships.list`, `users.list`, `groups.list`, `serviceAccounts.list` |
| 6 | `seats` | Enterprise seats, policies, blacklist, seat capacity and consumption | SDK | `sdkwork-iam`, `sdkwork-cloudrouter` | `@sdkwork/iam-backend-sdk`, `@sdkwork/cloudrouter-backend-sdk` | IAM `publisherEnterpriseOrders.list` (active seat-based order selection), `enterpriseSeats.list/create/delete/bulkRelease/export`, `enterpriseSeatPolicies.list/create/update/delete`, `enterpriseSeatBlacklist.list/create/delete`, `enterpriseOrders.update` (seat capacity); CloudRouter `records.summary.retrieve` |
| 7 | `models` | Enterprise AI model catalog | SDK | `sdkwork-models` | `@sdkwork/models-backend-sdk` | `models.list/create/update/delete` (7 canonical create types incl. `rerank`/`moderation`), `modelVendors.list` |
| 8 | `playbooks` | Scheduled agent automations (tasks and run history) | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.list`, `agents.sessions.list`, `agents.tasks.list/create/pause/resume/cancel/execute`, `agents.taskRuns.list/retry/cancel` |
| 9 | `skills` | Enterprise skill packages | SDK | `sdkwork-skills` | `@sdkwork/skills-backend-sdk` | `skillPackages.list/retrieve/update/delete`, `skillPackages.artifacts.list`, `skillCategories.list` |
| 10 | `suites` | Capability suites | VOID | none identified | — | — |
| 11 | `experts` | Expert catalog (read-only market) | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` (read-only) | `agents.experts.list/retrieve`, `agents.experts.divisions.list`, `agents.expertTeams.list`, `agents.expertPersonas.list`, `agents.expertCollections.list` |
| 12 | `instructions` | Custom instructions / prompt templates | SDK | `sdkwork-prompts` | `@sdkwork/prompts-backend-sdk` | `prompts.admin.definitions.list/create`, `prompts.admin.versions.list/create/publish`, `prompts.admin.bindings.list` |
| 13 | `connectors` | MCP servers, connectors, tools | SDK | `sdkwork-mcp` | `@sdkwork/mcp-backend-sdk` | `mcpAdmin.listServers/createServer/updateServer/deleteServer`, `mcpAdmin.listConnectors/upsertConnector/deleteConnector`, `mcpAdmin.listCategories`, `mcpAdmin.listTools` (with `include_disabled`)/`listResources`/`listPrompts`, `mcpAdmin.listInvocations` |
| 14 | `buddy-apps` | Partner ("Buddy") application visibility | VOID | none identified (no `buddy` entity in any API authority) | — | — |
| 15 | `agents` | Enterprise agents & editor | SDK | `sdkwork-agents` (+ sibling catalogs `sdkwork-models`/`skills`/`knowledgebase`/`mcp`/`memory` via injected editor ports) | `@sdkwork/agents-backend-sdk` | `agents.list/create/retrieve/update/restore`, `agents.status.create`, `agents.bulkStatus.update`, `agents.compositionSlots.list/create/update/delete`, `agents.sessions.create`, `agents.turns.stream`, `agentCategories.list`, `agents.tools.list/update`, `agents.auditEvents.list` |
| 16 | `observability` | Request/trace observability | SDK | `sdkwork-log` | `@sdkwork/log-backend-sdk` | `requestLogs.list` (with server-side `status_class`), `requestLogs.retrieve`, `requestLogs.statusSummary.retrieve` |
| 17 | `client-capabilities` | Product capability overview | CFG | app component selection / runtime status | — | `specs/components.selected.json`, runtime component status |
| 18 | `client-customization` | Client branding & navigation | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.retrieve`, `preferences.update` |
| 19 | `client-landing` | Default landing page | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 20 | `client-assistant` | Default assistant | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 21 | `client-sharing` | External sharing policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 22 | `client-packaging` | Client release channel policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 23 | `client-features` | Feature rollout policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 24 | `client-downloads` | Client release downloads | SDK | `sdkwork-appstore` | `@sdkwork/appstore-backend-sdk` | `appstore.releases.list/retrieve`, `appstore.releases.artifacts.list`, `appstore.downloadGrants.create`, `appstore.marketReleases.list`, `appstore.marketChannels.list` |
| 25 | `subscription` | Enterprise subscription & entitlements | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `enterpriseGrants.list` |
| 26 | `member-usage` | Per-member AI usage | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve` (member dimension; approved extension) |
| 27 | `organization-usage` | Per-department AI usage | SDK | `sdkwork-agents` + `sdkwork-iam` (console composition) | `@sdkwork/agents-backend-sdk`, `@sdkwork/iam-backend-sdk` | `agents.usage.records.list` + IAM `organizationMemberships.roster.list` / `departments.list` for member→department attribution |
| 28 | `application-usage` | Per-application AI usage | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve` (application/agent dimension; approved extension) |
| 29 | `usage-details` | Turn-level usage records with audited CSV export | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.records.list`, `agents.usage.exports.create` (bounded, audited, explicit truncation) |
| 30 | `analytics` | AI usage analytics dashboard | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve`, `agents.usage.records.list` (client-side aggregation) |
| 31 | `analytics-details` | Analytics dimension breakdown | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.records.list` (client-side aggregation) |
| 32 | `admin-logs` | Administrator audit events | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `auditEvents.list`, `auditEvents.retrieve` |
| 33 | `conversation-logs` | Agent conversation logs | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.sessions.list/retrieve`, `agents.sessionItems.list`, `agents.turns.list` |
| 34 | `security` | Security policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 35 | `client-security` | Client DLP & watermark policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 36 | `company-info` | Enterprise profile | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 37 | `appearance` | Theme & appearance | DEVICE | device-local presentation preference | — | local presentation state only (no business data) |
| 38 | `proxy` | Outbound proxy policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 39 | `network` | Network access policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 40 | `metering` | Metering & budget policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 41 | `open-platform` | Self-built apps, credentials, API permissions | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `iam.oauth.clients.list/create/update/delete`, `apiKeys.list/create/revoke/rotate`, `installations.list` |
| 42 | `orders` | Enterprise orders | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `publisherEnterpriseOrders.list/retrieve` (tenant-wide, optional application/status filters), `enterpriseOrders.cancel (optional reason)/terminate`, `enterpriseOrders.events.list`; seat-capacity adjustment is owned by the `seats` row |
| 43 | `commerce` | Commercial orders, payment attempts, refunds, order-side refund settlement, tenant membership subscriptions/plans, promotions | SDK | `sdkwork-order` + `sdkwork-payment` + `sdkwork-membership` + `sdkwork-promotion` | `@sdkwork/order-backend-sdk`, `@sdkwork/payment-backend-sdk`, `@sdkwork/membership-backend-sdk`, `@sdkwork/promotion-backend-sdk` | Order `orders.admin.list/retrieve`, `orders.admin.events.list`; Payment `payments.attempts.list`, `payments.refunds.list`; Membership `teamSubscriptions.list`, `plans.list` (audience forced to `team`); Promotion `campaigns.list/create/update/delete`, `offers.list`. `orders.admin.retrieve` supplies the order-side `refundStatus`, which must not be conflated with the Payment refund status. Membership/promotion reads are tenant-scoped by the owning server from the verified credential; the console never sends its own organization id. Global membership catalog mutations remain platform operations and are not exposed. |
| 44 | `workspace` | Personal favorites, recent pages and display density | SDK | `sdkwork-settings` | `@sdkwork/settings-app-sdk` | `settings.preferences.entries.list`, `settings.preferences.entries.update` (`iam:self`; tenant/user selected by authenticated principal) |
| 45 | `knowledge-bases` | Enterprise knowledge spaces, sources and members (read-only) | SDK | `sdkwork-knowledgebase` | `@sdkwork/knowledgebase-backend-sdk` | `knowledge.spaces.list`, `knowledge.spaces.members.list`, `knowledge.sources.list` (tenant resolved by the owning server from the verified credential; `knowledge.platform.manage`) |
| 46 | `memories` | Enterprise memory spaces and records (read-only) | SDK | `sdkwork-memory` | `@sdkwork/memory-backend-sdk` | `memory.spaces.list/retrieve`, `memory.list/retrieve` (tenant resolved by the owning server; `memory.backend.spaces.read`/`memory.backend.records.read`) |

## 4. Confirmed No-Owner Capabilities

Confirmed by the human owner on 2026-11-29 after scanning every API authority in the workspace (81 authority
trees): these capabilities have no owning module and no API resource. They MUST render an honest
"confirmed no owner" state, MUST NOT fabricate, cache, or seed data, and MUST NOT be backed by an invented
local backend. Revisit only when a new owning module publishes the contract.

| Page id | Capability | Search evidence |
| --- | --- | --- |
| `account-egress` | Server egress IP allowlist | No egress/allowlist resource outside deployment config |
| `suites` | Capability suites | Zero `suite` operationIds across all workspace API authorities |
| `buddy-apps` | Partner ("Buddy") app visibility | No `buddy` entity in any API authority; `sdkwork-partner` is a channel-partner ledger, not app visibility |

## 5. Non-PC Surface Matrix

| Surface | Page/tab | Source | Owning module | SDK |
| --- | --- | --- | --- | --- |
| H5 | login gate | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| H5 | `/overview` | SDK | `sdkwork-iam` (session/organization/profile) | `@sdkwork/iam-app-sdk` |
| H5 | `/components` | CFG | app component selection | `specs/components.selected.json` |
| H5 | `/files` | SDK | `sdkwork-drive` | `@sdkwork/drive-app-sdk` (`spaces.list`, `nodes.list`, `uploader.*`) |
| Mini program | login | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| Mini program | overview | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| Mini program | components | CFG | app component selection | `specs/components.selected.json` |
| Mini program | files | SDK | `sdkwork-drive` | `@sdkwork/drive-app-sdk` (`spaces.list`, `nodes.list`, `uploader.*`) |
| Flutter | login | SDK | `sdkwork-iam` | `sdkwork_iam_app_sdk` |
| Flutter | overview | SDK | `sdkwork-iam` | `sdkwork_iam_app_sdk` |
| Flutter | components | CFG | app component selection | `specs/components.selected.json` |
| Flutter | files | SDK | `sdkwork-drive` | `sdkwork_drive_app_sdk_generated_flutter` |

## 6. Approved API Extension

| Module | Change | Reason | Regeneration |
| --- | --- | --- | --- |
| `sdkwork-agents` | **Implemented.** Backend `agents.usage.summary.retrieve` / `agents.usage.records.list` now accept `user_id`, `department_id`, `application_id`, and `group_by=user\|department\|application`; grouped totals and member attribution are durable (`ai_agent_turn.owner_user_id`), the application dimension is the managed agent definition id, and department grouping reports an honest single `unattributed` bucket. | `member-usage`, `organization-usage`, `application-usage` pages require these dimensions. | Regenerated `sdkwork-agents-backend-sdk` through `sdks/workspace-agent-sdkgen.mjs`; console consumes the nested `client.ai.agents.usage` namespace with a `from` → `from_` adapter. |

## 7. Verification

- `docs/engineering/reviews/REVIEW-20261129-enterprise-admin-sdk-completeness.md` — the page-by-page
  verification ledger (matrix row → service → generated operation → page states → tests) and the defects fixed
  by the audit; §7 records the experts FE↔BE alignment gate and the live gateway probe.
- `apps/sdkwork-enterprise-admin-pc/tests/experts.backend-contract.test.mjs` — reads the owning
  `sdkwork-agents` backend OpenAPI, the generated backend SDK, and the console service/parsers, and fails on any
  route, parameter, permission, envelope, or DTO-field drift for the expert catalog.
- `tests/repository-contract.test.mjs` — asserts every `ConsolePageId` is present in this matrix, every
  matrix `SDK` row names a declared `sdkDependencies` package, and no production module hides business data
  behind `localStorage`, mock services, raw `fetch`, or manual auth headers.
- `pnpm check`, `pnpm test`, `pnpm build` per `AGENTS.md`.
- `node ../sdkwork-specs/tools/check-frontend-composition.mjs --root .`
- `node ../sdkwork-specs/tools/verify-repo.mjs --root .`

## 8. Implementation Status (2026-11-29)

Status legend — `LIVE`: page renders real owning-module SDK data through an injected port; `READ-ONLY`:
live list/detail without mutations; `PREF`: real owning-module preference persistence, but no verified
runtime enforcement consumer (must not be described as an enabled security/network/budget control);
`CFG`: configuration-derived page; `DEVICE`: device-local presentation;
`BLOCKED`: implemented against a structural port but waiting on an owning-module API extension;
`NO-OWNER`: confirmed no owner (honest unavailable state); `PLACEHOLDER`: still shows the honest
integration-unavailable state. `RELEASE-BLOCKED` is a delivery annotation, not a data-source kind.

| Page | Status | Evidence / note |
| --- | --- | --- |
| `overview` | LIVE | `sdkwork-enterprise-admin-pc-admin-overview` composition page (IAM + agents metrics, recent audit activity) |
| `accounts` | LIVE | organization port over IAM departments/memberships/users |
| `account-visibility` | LIVE | Settings preferences through the console port |
| `account-egress` | NO-OWNER | confirmed no owner; honest unavailable state |
| `roles` | LIVE | `RolesPage` over IAM roles/permissions/bindings |
| `seats` | LIVE | `SeatsPage` over IAM enterprise seats, policies, blacklist; injected CloudRouter `records.summary.retrieve` panel reports exact seat request/token/point/currency totals and unresolved attribution |
| `models` | LIVE | `AdminModelsPage` over `@sdkwork/models-backend-sdk` (list/create/update/delete + vendors); all seven canonical model types are creatable |
| `playbooks` | LIVE | `PlaybooksPage` (Automations) over `@sdkwork/agents-backend-sdk`: agent/session-scoped scheduled tasks with pause/resume/cancel/execute-now and run history with retry/cancel (2026-12-10; formerly NO-OWNER) |
| `skills` | LIVE | `AdminSkillsPage` over `@sdkwork/skills-backend-sdk` (list/search/status/delete/artifacts) |
| `suites` | NO-OWNER | zero `suite` operations in any workspace API authority |
| `experts` | READ-ONLY | `AdminExpertsPage` over the backend-admin expert catalog (`client.ai.agents.experts/expertTeams/expertPersonas/expertCollections`): paginated list, division/collection catalogs, team membership, and a per-expert detail drawer that loads the served persona through `agents.experts.retrieve` (locale-scoped, with an honest empty persona) |
| `instructions` | LIVE | `AdminInstructionsPage` over `@sdkwork/prompts-backend-sdk` definitions/versions/bindings |
| `connectors` | LIVE | `AdminConnectorsPage` over `@sdkwork/mcp-backend-sdk` mcpAdmin servers/connectors/categories, plus the server-detail tool/resource/prompt collections with the admin `include_disabled` switch |
| `buddy-apps` | NO-OWNER | no `buddy` entity in any API authority |
| `agents` | LIVE | `AgentsPage` / `AgentEditorPage` over `@sdkwork/agents-backend-sdk`, mirroring the owning console's `AgentCreationFlow`: two-step creation (basics with engine catalog / required leaf category and persist-first avatar, then the local archive package step with drag-drop, progress, checksum and draft exit), lifecycle filtering, category-scoped bulk enable/disable through `agents.bulkStatus.update`, catalog pickers (models/knowledge/skills/MCP/memory) injected from sibling-module services, memory attachment and knowledge retrieval policy synced through `agents.compositionSlots.*`, local agents reconfigured through the package flow instead of the prompt editor, a media-tool directory view with tenant enablement updates through `agents.tools.list/update`, and a per-agent audit-events panel with cursor pagination through `agents.auditEvents.list`. Prompt optimization is not offered: `sdkwork-agents` publishes it only on app/open surfaces, with no backend-admin operation |
| `observability` | READ-ONLY | `AdminObservabilityPage` over `@sdkwork/log-backend-sdk`: server-side status-class filtering, status-class aggregate, and a server-side duration aggregate (count / avg / max / p95) with an explicit not-available state |
| `client-capabilities` | CFG | live runtime component status and profile/environment configuration |
| `client-customization` | LIVE | Settings preferences |
| `client-landing` | LIVE | Settings preferences |
| `client-assistant` | LIVE | Settings preferences |
| `client-sharing` | LIVE | Settings preferences |
| `client-packaging` | LIVE | Settings preferences |
| `client-features` | LIVE | Settings preferences |
| `client-downloads` | READ-ONLY | `AdminClientDownloadsPage` over `@sdkwork/appstore-backend-sdk`: storefront release/artifact inventory, market distribution records, and server-issued short-lived admin download grants (no client-side URL construction) |
| `subscription` | READ-ONLY | `SubscriptionPage` over IAM enterprise orders/grants |
| `member-usage` | READ-ONLY | `AdminUsagePage` over the regenerated agents backend `agents.usage.summary` with the durable member (`userId`) dimension |
| `organization-usage` | READ-ONLY | `AdminOrganizationUsagePage`; department grouping is composed in the console from agents usage records plus the IAM roster/departments directory; unmatched records go to a single honest `unattributed` bucket |
| `application-usage` | READ-ONLY | `AdminApplicationUsagePage`; application dimension is the Agents-owned agent definition id |
| `usage-details` | READ-ONLY + audited export | `AdminUsageDetailsPage` over `agents.usage.records` cursor/offset pagination and filters, plus an Export CSV action over `agents.usage.exports.create` (bounded server-side walk, explicit `truncated` flag, audit event per export; implemented 2026-12-10 in `sdkwork-agents` and regenerated into the console SDK). |
| `analytics` | READ-ONLY | `AdminAnalyticsPage`; server grouped totals when available and bounded client-side aggregation over the record window otherwise |
| `analytics-details` | READ-ONLY | `AdminAnalyticsDetailsPage` over the same usage dimensions |
| `admin-logs` | READ-ONLY | `AuditLogsPage` over IAM `auditEvents.list` with server pagination, plus an `auditEvents.retrieve` detail drawer that shows the owned columns and the raw event payload as escaped text |
| `conversation-logs` | READ-ONLY | `ConversationLogsPage` over agents sessions/session items/turns (agent-scoped by the owning API) |
| `security` | PREF / RELEASE-BLOCKED enforcement | Real Settings preference reads/writes with optimistic version. The 2026-12-10 workspace trace did not find consumers for MFA/session/device/watermark/DLP keys; UI labels the runtime effect unverified. This is not evidence that no external client consumes them, but it is insufficient to claim enforcement. |
| `client-security` | PREF / RELEASE-BLOCKED enforcement | Same as `security`; file/command/network/sensitive-data controls require a verified runtime consumer and integration test before being called active. |
| `company-info` | PREF | Settings organization profile/display data, not enforcement. Seeded acme identity defaults removed from both PC blueprint and `sdkwork-settings`; blank values show `Not configured`. Existing saved values are not erased. |
| `appearance` | DEVICE | device-local theme/locale preference; no business data by design |
| `proxy` | PREF / RELEASE-BLOCKED enforcement | Settings preferences; proxy password remains write-only/secret-field compatible. Host/port/protocol execution and secret loading require consumer evidence. |
| `network` | PREF / RELEASE-BLOCKED enforcement | Settings preferences. `allowedNetworks` is converted between editable comma/newline text and the backend string array, with CIDR and size validation. Example networks and `blockUnknownIp=true` defaults removed. Actual IP/private-endpoint enforcement is not verified. |
| `metering` | PREF / RELEASE-BLOCKED quota | Settings preferences with numeric/percentage validation; no budget/quota execution consumer was found. Saving a budget does not enforce a limit. |
| `open-platform` | LIVE | `OpenPlatformPage` over IAM OAuth clients, API keys, installations; current page includes create/update/delete OAuth client and create/rotate/revoke API-key actions with dialogs, not merely the historical read/create conclusion. |
| `orders` | LIVE | `OrdersPage` over tenant-wide IAM publisher enterprise orders (optional application/status filters) with events, cancel (optional reason), terminate |
| `workspace` | LIVE | `AdminWorkspacePage` over Settings App user preferences; authorization-projected favorites/recent pages and shell-wide density |
| `commerce` | LIVE + review slice | `CommercePage` over Order admin orders/events, Payment attempts/refunds, Membership team subscriptions + team-audience plans (read-only), and Promotion campaigns (list/create/update/delete) + offers (read-only); the 2026-12-10 regression adds a separate Order refund-request approval/reject/retry workflow. Payment refund records and Order entitlement/account-value review requests are distinct and must not share a status label. |
| `knowledge-bases` | READ-ONLY + source-scope gap | `KnowledgeBasesPage` over `@sdkwork/knowledgebase-backend-sdk`: cursor-paginated spaces and per-space members (including cursor load-more). `sources.list` supports only global cursor pagination, so the sources panel is explicitly the latest global loaded page, not a selected-space inventory; client-side space filtering was removed on 2026-12-11. Server-side `spaceId` filtering + keyset pagination remains an owning Knowledgebase API gap. |
| `memories` | READ-ONLY | `MemoriesPage` over `@sdkwork/memory-backend-sdk`: cursor-paginated spaces, space-scoped record list with search, and record detail rendered as escaped text (2026-12-10) |

### 8.1 Non-PC surfaces

- H5 `/overview` projects the canonical IAM session (member, organization, tenant, session expiry,
  runtime profile) via `createH5OverviewModel`; `/files` lists real Drive nodes through an injected port.
- Mini program `overview` now projects the canonical IAM session context through `createMpOverviewModel`
  and localized `overviewRows`.
- Flutter overview now projects the authenticated IAM session context (`SessionOverview.fromSession`) with honest placeholders for fields IAM does not report; overview/router/home/auth-gate tests were added (`flutter analyze` clean, `flutter test` green).
- H5 and mini program `/files` get a real Drive `nodes.list` listing through an injected port (see
  `nonpc-files` workstream evidence).

### 8.2 Known owning-module gaps (fix forward, do not work around)

| Module | Gap | Console impact |
| --- | --- | --- |
| `sdkwork-agents` (deployment) | **Resolved at the route layer (re-probed 2026-12-10).** The 2026-11-29 probe found `/backend/v3/api/ai/experts*` and the settings preferences route answering `404 route-not-in-manifest` while `/backend/v3/api/ai/agents` answered `401`. The 2026-12-10 re-probe against `https://api.sdkwork.com` shows every backend route in question — agents, experts, expert_collections, settings enterprise_admin preferences, knowledge spaces, memory spaces, memberships/team_subscriptions, promotions/campaigns — answering `401` (registered, authentication required), so the deployed gateway manifest now includes these routes. Authenticated end-to-end verification (200 envelopes with a real tenant credential) remains outstanding release evidence. | The console keeps mapping list-endpoint `404` to the actionable `CATALOG_UNAVAILABLE` state as a forward guard. Remediation and probes: `docs/runbooks/experts-backend-alignment.md`. |
| `sdkwork-agents` + IAM (usage attribution) | Export implemented 2026-12-10 (`agents.usage.exports.create`, bounded audited CSV). Department snapshot implemented 2026-12-11: `ai_agent_turn.department_id` (migration 0020, folded baseline) snapshots the owner's primary department at turn creation via the new `TurnDepartmentResolver` port (best-effort; unresolved stays unattributed, historical rows unattributed); `group_by=department` and the `department_id` filter now operate on the snapshot in both the Postgres and in-memory repositories. Remaining: wiring an IAM-backed resolver in the composition root (HTTP roster lookup) so production turns actually snapshot; until then the mechanism is proven by tests but dormant in deployment. | Organization analytics remains a bounded client-side roster composition (richer labels) with explicit partial-window/unattributed disclosure; server snapshot groups become authoritative once the IAM resolver is wired. |
| IAM (join approval / SSO data sources) | No member join-approval operation was identified in the current IAM authority; SSO/OAuth client administration exists, but that is not the same as enterprise identity-provider/data-source lifecycle. | Do not present these WorkBuddy-standard capabilities as delivered. Product must decide whether they are release scope; if so, extend IAM API/state machine/audit/tests and regenerate the SDK. |
| Settings + actual IAM/gateway/device owners (policy enforcement) | Enterprise preference persistence exists for 79 keys, but current workspace evidence does not establish consumers for MFA/session/device/watermark/DLP/network/proxy/budget controls. `blockUnknownIp` is not enforcement merely because it is saved. | Each key requires an owning runtime, read/consume path and integration test. Until then UI marks runtime effect unverified and release review must not count these controls as active. |
| `sdkwork-knowledgebase` (source inventory) | `sources.list` supports only global `cursor/page_size`; there is no space-scoped source list query or nested space-source operation. The internal `list_sources_for_space` returns an unbounded collection and is not a paginated admin list contract. | The console cannot provide a complete selected-space source inventory. It now labels the global loaded page accurately and does not filter it client-side. Add `spaceId` filtering with SQL keyset pagination, tenant/Rls tests and OpenAPI/SDK regeneration before claiming full per-space source governance. |
| Order / Payment / Membership / Promotion (commercial operations) | Order account-value packages, TokenBank plans and refund review; Membership catalog/team subscriptions; Promotion coupons/codes/campaigns are present in current source/SDK. The console exposes refund review, membership plans/subscriptions and a narrowed campaign/offer slice. On 2026-12-11, Order OpenAPI permissions for 19 account-value/after-sales operations were aligned with runtime constants and the IAM commerce catalog now publishes all commerce permissions declared by Order/Membership/Promotion; no default role grants were added for review. Partial-seat subscription refund semantics, lifecycle scheduling and the historical database invariants still require current test evidence. | Financial/database verification and provider certification remain release work. `commerce.memberships.write` is published as declared by the Membership OpenAPI while its naming versus `memberships.manage` needs an owning-module authorization review. Do not infer deployed route availability or payment-provider certification from local SDK presence. |
| — | The historical statement “No other known owning-module capability gaps remain” is superseded by the 2026-12-10 regression evidence above. Human-decision residuals (brand media/launch, exclusive multi-department attribution, live end-to-end execution, p95 cost) remain in the delivery review. | — |
