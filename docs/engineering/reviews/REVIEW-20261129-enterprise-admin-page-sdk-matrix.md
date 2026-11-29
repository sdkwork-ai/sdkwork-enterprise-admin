# Enterprise Admin Page → Owning Module → SDK Matrix

Status: normative integration record
Owner: sdkwork-enterprise-admin
Updated: 2026-11-29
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

## 3. PC Page Matrix (42 pages)

Legend — Source: `SDK` live generated SDK through a port; `CFG` app/component configuration (static product
metadata, not business data); `DEVICE` device-local presentation preference; `VOID` confirmed no owner (honest
unavailable state).

| # | Page id | Capability | Source | Owning module | SDK package | Operations |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `overview` | Organization dashboard | SDK | iam + agents + settings (cross-domain page composition) | `@sdkwork/iam-backend-sdk`, `@sdkwork/agents-backend-sdk`, `@sdkwork/settings-backend-sdk` | `organizations.retrieve`, `organizationMemberships.roster.list`, `enterpriseSeats.list`, `agents.list`, `agents.usage.summary.retrieve`, `auditEvents.list` |
| 2 | `accounts` | Organization members & departments | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `departments.*`, `organizationMemberships.*`, `users.*` |
| 3 | `account-visibility` | Directory visibility policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.retrieve`, `preferences.update` |
| 4 | `account-egress` | Server egress IP allowlist | VOID | none identified | — | — |
| 5 | `roles` | Roles, permissions, bindings | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `roles.*`, `permissions.*`, `roleBindings.*` |
| 6 | `seats` | Enterprise seats, policies, blacklist | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `enterpriseSeats.*`, `enterpriseSeatPolicies.*`, `enterpriseSeatBlacklist.*` |
| 7 | `models` | Enterprise AI model catalog | SDK | `sdkwork-models` | `@sdkwork/models-backend-sdk` | `models.list/retrieve/create/update/delete/sync`, `modelVendors.*`, `modelMappings.*`, `resourceGroups.*` |
| 8 | `playbooks` | Reusable workflow templates | VOID | none identified | — | — |
| 9 | `skills` | Enterprise skill packages | SDK | `sdkwork-skills` | `@sdkwork/skills-backend-sdk` | `skillPackages.*`, `skillPackages.artifacts.*`, `skillCategories.*`, `skillCapabilities.*` |
| 10 | `suites` | Capability suites | VOID | none identified | — | — |
| 11 | `experts` | Expert catalog (read-only market) | SDK | `sdkwork-agents` | `@sdkwork/agents-app-sdk` (read-only) | `experts.list/retrieve`, `experts.divisions.list`, `expertTeams.*`, `expertPersonas.list` |
| 12 | `instructions` | Custom instructions / prompt templates | SDK | `sdkwork-prompts` | `@sdkwork/prompts-backend-sdk` | `prompts.admin.definitions.*`, `prompts.admin.versions.*`, `prompts.admin.bindings.*` |
| 13 | `connectors` | MCP servers, connectors, tools | SDK | `sdkwork-mcp` | `@sdkwork/mcp-backend-sdk` | `mcpAdmin.listServers/listConnectors/upsertServer/upsertConnector/getCategory/...`, `mcpAdmin.listTools/upsertTool` |
| 14 | `buddy-apps` | Partner ("Buddy") application visibility | VOID | none identified (no `buddy` entity in any API authority) | — | — |
| 15 | `agents` | Enterprise agents & editor | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.*`, `agentCategories.*`, `agents.tools.*`, `agents.auditEvents.list` |
| 16 | `observability` | Request/trace observability | SDK | `sdkwork-log` | `@sdkwork/log-backend-sdk` | `requestLogs.list`, `requestLogs.retrieve` |
| 17 | `client-capabilities` | Product capability overview | CFG | app component selection / runtime status | — | `specs/components.selected.json`, runtime component status |
| 18 | `client-customization` | Client branding & navigation | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.retrieve`, `preferences.update` |
| 19 | `client-landing` | Default landing page | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 20 | `client-assistant` | Default assistant | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 21 | `client-sharing` | External sharing policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 22 | `client-packaging` | Client release channel policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 23 | `client-features` | Feature rollout policy | SDK | `sdkwork-settings` | `@sdkwork/settings-backend-sdk` | `preferences.*` |
| 24 | `client-downloads` | Client release downloads | SDK | `sdkwork-appstore` | `@sdkwork/appstore-backend-sdk` | `appstore.releases.retrieve`, `appstore.releases.artifacts.create`, `appstore.marketReleases.list` |
| 25 | `subscription` | Enterprise subscription & entitlements | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `enterpriseOrders.*`, `enterpriseGrants.list` |
| 26 | `member-usage` | Per-member AI usage | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve` (member dimension; approved extension) |
| 27 | `organization-usage` | Per-department AI usage | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve` (department dimension; approved extension) |
| 28 | `application-usage` | Per-application AI usage | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.summary.retrieve` (application/agent dimension; approved extension) |
| 29 | `usage-details` | Turn-level usage records | SDK | `sdkwork-agents` | `@sdkwork/agents-backend-sdk` | `agents.usage.records.list` |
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
| 41 | `open-platform` | Self-built apps, credentials, API permissions | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `iam.oauth.clients.*`, `apiKeys.*`, `installations.*` |
| 42 | `orders` | Enterprise orders | SDK | `sdkwork-iam` | `@sdkwork/iam-backend-sdk` | `enterpriseOrders.list/retrieve/update/cancel/terminate`, `enterpriseOrders.events.list` |

## 4. Confirmed No-Owner Capabilities

Confirmed by the human owner on 2026-11-29 after scanning every API authority in the workspace (81 authority
trees): these capabilities have no owning module and no API resource. They MUST render an honest
"confirmed no owner" state, MUST NOT fabricate, cache, or seed data, and MUST NOT be backed by an invented
local backend. Revisit only when a new owning module publishes the contract.

| Page id | Capability | Search evidence |
| --- | --- | --- |
| `account-egress` | Server egress IP allowlist | No egress/allowlist resource outside deployment config |
| `playbooks` | Reusable workflow templates | Zero `playbook` operationIds across all workspace API authorities |
| `suites` | Capability suites | Zero `suite` operationIds across all workspace API authorities |
| `buddy-apps` | Partner ("Buddy") app visibility | No `buddy` entity in any API authority; `sdkwork-partner` is a channel-partner ledger, not app visibility |

## 5. Non-PC Surface Matrix

| Surface | Page/tab | Source | Owning module | SDK |
| --- | --- | --- | --- | --- |
| H5 | login gate | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| H5 | `/overview` | SDK | `sdkwork-iam` (session/organization/profile) | `@sdkwork/iam-app-sdk` |
| H5 | `/components` | CFG | app component selection | `specs/components.selected.json` |
| H5 | `/files` | SDK | `sdkwork-drive` | `@sdkwork/drive-app-sdk` (`nodes.list`, `uploader.*`) |
| Mini program | login | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| Mini program | overview | SDK | `sdkwork-iam` | `@sdkwork/iam-app-sdk` |
| Mini program | components | CFG | app component selection | `specs/components.selected.json` |
| Mini program | files | SDK | `sdkwork-drive` | `@sdkwork/drive-app-sdk` |
| Flutter | login | SDK | `sdkwork-iam` | `sdkwork_iam_app_sdk` |
| Flutter | overview | SDK | `sdkwork-iam` | `sdkwork_iam_app_sdk` |
| Flutter | components | CFG | app component selection | `specs/components.selected.json` |
| Flutter | files | SDK | `sdkwork-drive` | `sdkwork_drive_app_sdk_generated_flutter` |

## 6. Approved API Extension

| Module | Change | Reason | Regeneration |
| --- | --- | --- | --- |
| `sdkwork-agents` | Extend `agents.usage.summary.retrieve` / `agents.usage.records.list` filters with `user_id`, `department_id`, and `application_id` dimensions and expose grouped totals. | `member-usage`, `organization-usage`, `application-usage` pages cannot be served by the current tenant-total contract. | Regenerate `sdkwork-agents-backend-sdk` (and app SDK parity) through `../sdkwork-sdk-generator/bin/sdkgen.js`; bump the workspace dependency. |

## 7. Verification

- `tests/repository-contract.test.mjs` — asserts every `ConsolePageId` is present in this matrix, every
  matrix `SDK` row names a declared `sdkDependencies` package, and no production module hides business data
  behind `localStorage`, mock services, raw `fetch`, or manual auth headers.
- `pnpm check`, `pnpm test`, `pnpm build` per `AGENTS.md`.
- `node ../sdkwork-specs/tools/check-frontend-composition.mjs --root .`
- `node ../sdkwork-specs/tools/verify-repo.mjs --root .`
