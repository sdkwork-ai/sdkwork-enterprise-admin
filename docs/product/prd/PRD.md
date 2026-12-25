# Enterprise Admin PRD

Status: active
Owner: sdkwork-platform
Application: enterprise-admin
Updated: 2026-12-18
Specs: REQUIREMENTS_SPEC.md, DOCUMENTATION_SPEC.md

## Document Map

- Add `PRD-<topic>.md` shards in this directory when the PRD grows beyond one reviewable screen.
- Reference study: [WorkBuddy 企业版席位管理业务 PRD](PRD-workbuddy-seat-management.md) — external-product business baseline, target seat-management requirements, acceptance scenarios, and open decisions. This is a research/reference shard, not an expansion of the current `enterprise-admin` product scope until adopted.
- Page-level delivery evidence: [Enterprise Admin Page → Owning Module → SDK Matrix](../../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).

## 1. Background And Problem

Enterprise organizations need one console to administer their workspace: organization structure, roles and permissions, enterprise seats, subscriptions and orders, client policy, AI resources (models, skills, agents, MCP connectors, custom instructions), usage, and audit/request logs.

The owning independent modules already own those capabilities as services with generated SDKs. The missing layer is a management console that composes them into one product without reimplementing or caching their business data. `sdkwork-enterprise-admin` is that console: a frontend-only application that renders live owning-module data through injected ports and fails visibly, not silently, when a capability is unavailable.

## 2. Target Users

| User | Context | Jobs |
| --- | --- | --- |
| Organization administrator | Daily admin work in the PC console | Manage members, departments, roles, seats, and enterprise configuration |
| Organization owner / finance owner | Periodic review of entitlement and spend | Review subscription, orders, seats, and AI usage |
| AI platform administrator | Operates enterprise AI resources | Manage models, skills, agents, MCP connectors, and custom instructions |
| Security and compliance reviewer | Audits activity and policy | Review admin logs, conversation logs, request logs, and client security policy |
| Client user on H5, mini program, or Flutter | On a phone | Sign in, see the organization overview, and work with Drive files |

## 3. Goals And Non-Goals

Goals:

- Deliver a 46-page PC management console whose every page renders live data from the owning independent module's generated SDK through an injected port, or an explicit honest unavailable state.
- Deliver consistent shells for the PC, H5, mini-program, and Flutter architecture roots.
- Keep settings-backed enterprise configuration in the owning `sdkwork-settings` module and expose it through the console's settings pages.
- Cover IAM/RBAC, seats, subscription and orders, open-platform credentials, agents, conversation logs, request-log observability, models, skills, MCP connectors, and custom instructions in delivered scope.
- Make no-owner and blocked capabilities visible and honest instead of fabricating, seeding, or locally caching business records.

Non-goals:

- No Rust backend, database, server route, or application-owned HTTP API contract in this repository.
- No local business persistence or silent fallback. Browser storage is limited to the IAM session bridge and locale/theme preferences.
- No mock services, fixture/seed business data, or hard-coded business records presented as live data.
- No business authorization in the console; authorization belongs to the owning module and the IAM runtime.
- No native mobile binaries: Android/iOS runners and signed release artifacts are not delivered.

## 4. Scope

### 4.1 Delivered PC Console (50 Pages)

The PC console delivers the pages declared by `ConsolePageId` in `@sdkwork/enterprise-admin-pc-core` and recorded page-by-page in the review matrix. Section 8 of the matrix is the current status record: 24 `LIVE`, 5 `READ-ONLY`, 6 `BLOCKED`, 4 `NO-OWNER`, 1 `PLACEHOLDER`, 1 `CFG`, and 1 `DEVICE`.

| Capability group | Pages | Delivery |
| --- | --- | --- |
| Organization overview | `overview` | Live composed IAM and agents data |
| Members and accounts | `accounts`, `account-visibility`, `account-egress` | Two live IAM/settings pages; `account-egress` confirmed no owner |
| Access control and commerce | `roles`, `seats`, `subscription`, `orders`, `open-platform` | Live IAM roles, seats, orders/grants, OAuth clients, API keys, installations; subscription read-only |
| AI resources | `models`, `skills`, `agents`, `connectors`, `instructions` | Live models, skills, agents, MCP, and prompt pages |
| Blocked AI resources | `experts`, `playbooks`, `suites` | `experts` blocked on an owning-module backend read; `playbooks` and `suites` confirmed no owner |
| Client configuration | `client-capabilities`, `client-customization`, `client-landing`, `client-assistant`, `client-sharing`, `client-packaging`, `client-features`, `client-downloads` | Settings-backed where applicable; downloads from appstore market releases; capabilities from configuration |
| Usage and analytics | `member-usage`, `organization-usage`, `application-usage`, `usage-details`, `analytics`, `analytics-details` | Blocked until the approved `sdkwork-agents` backend usage extension is regenerated |
| Logs and observability | `admin-logs`, `conversation-logs`, `session-management`, `observability` | Read-only IAM audit events, agents conversation logs, member-centric session management with professional message timelines, and `sdkwork-log` request logs |
| Security and enterprise settings | `security`, `client-security`, `company-info`, `appearance`, `proxy`, `network`, `metering` | Settings-backed, with `appearance` device-local by design |
| Published applications (应用管理) | `apps` (route `/apps`; legacy `/buddy-apps` redirects) | `sdkwork-appstore` published listings (client preview, inventory, visibility/lifecycle, featured slots/collections, categories, metrics) |
| Development management (开发管理) | `app-center`, `oauth-official-accounts`, `oauth-mini-program-accounts`, `payment-config` | Deployed applications （部署应用）: `sdkwork-deployments` organization-deployed applications (server-side filters/pagination) with per-environment payment account bindings through `app.resourceLinks.*`; bindable accounts from `sdkwork-payment`. OAuth accounts are two separate menu pages — 公众号账号 (`oauth-official-accounts`) and 小程序账号 (`oauth-mini-program-accounts`), formerly one tabbed `oauth-accounts` center (the legacy `/oauth-accounts` route canonicalizes to the official-account page): `sdkwork-iam` login authorization accounts (`iam.oauth.resourceAccounts.*`) with one-click WeChat login integration setup, each page fixed to one account kind. Payment configuration （支付配置）: `sdkwork-payment` enterprise provider accounts — CRUD, connectivity test, masked credential previews and rotation; organization resolved by the owning server |

### 4.2 Owning-Module Integration

The console integrates ten independent modules through their generated SDKs: `sdkwork-iam`, `sdkwork-agents`, `sdkwork-settings`, `sdkwork-drive`, `sdkwork-models`, `sdkwork-skills`, `sdkwork-mcp`, `sdkwork-prompts`, `sdkwork-appstore`, and `sdkwork-log`. Backend-admin SDKs use the dual-token credential mode over the backend API; Drive uploads use the app API, and the auth composition additionally consumes the IAM and messaging app SDKs. The models, skills, MCP, prompts, appstore, and log integrations have records under `docs/components/`, and every page is mapped in the review matrix.

### 4.3 Multi-Surface Shells

All four architecture roots exist. The PC root is the reference 52-page console. The H5 root is a phone-first browser shell, the mini-program root is a WeChat mini program, and the Flutter root ships source packages; their login/session, overview, component status, and Drive file surfaces are recorded in section 5 of the review matrix. Flutter native runners are not delivered.

### 4.4 Honest Unavailable States

Two capabilities are reviewed as confirmed no-owner (`account-egress`, `suites`). `account-egress` renders the "confirmed no owner" state and stays in the menu; the `suites` menu entry is hidden (2026-12-14) and a direct `/suites` URL renders access-denied. (`playbooks` moved to `sdkwork-agents` automations and `buddy-apps` — relabelled 应用管理, now routed at `apps` — to the `sdkwork-appstore` published-listing system.) None of these pages displays fabricated data.

## 5. User Scenarios

1. An organization administrator opens `overview`, sees live organization, seat, agent, and audit-activity data, then manages departments and members on `accounts`.
2. The same administrator creates a role and grants permissions on `roles`, assigns or releases enterprise seats on `seats`, and reviews orders on `orders`.
3. An AI platform administrator registers a model on `models`, uploads and classifies a skill package on `skills`, publishes an agent on `agents`, configures an MCP server on `connectors`, and edits a custom instruction on `instructions`.
4. A security reviewer filters request logs on `observability`, reads admin audit events on `admin-logs`, reviews agent conversations on `conversation-logs`, and switches organization members on `session-management` to inspect professionally rendered session message timelines.
5. An administrator configures client branding, sharing, packaging, network, and security policy through the settings-backed pages and sees the saved preferences on reload.
6. An administrator opens `account-egress` and sees an explicit "no owning module" state; `suites` no longer appears in the menu and a direct `/suites` URL renders access-denied; opening 应用管理 (`apps`, formerly `/buddy-apps`) shows the live published-application inventory from `sdkwork-appstore` in an App-Store-style client preview.
7. A member signs in on H5, mini program, or Flutter, sees the organization overview from the canonical IAM session, and works with Drive files.

## 6. Success Metrics

- 52 of 52 `ConsolePageId` values are present in, and match, the page SDK matrix; `tests/repository-contract.test.mjs` fails if coverage or a declared SDK package drifts.
- 0 production modules contain mock services, seed business data, raw HTTP, manual auth headers, or browser-stored business records; the contract test enforces the scan.
- 0 pages present non-SDK business data as live data; unavailable capabilities render the explicit no-owner, blocked, or integration-unavailable state.
- 10 owning modules are wired through generated SDKs with the shared session TokenManager and typed service ports.
- The PC, H5, mini-program, and Flutter roots each pass their declared `typecheck`/`analyze`, `test`, and `build`/`verify` commands.
- PC pages render in `zh-CN` and `en-US` with loading, empty, error, and validation states.

## 7. Phases

1. Foundation — repository baseline, Canon documentation, application identity, and four architecture roots. Delivered.
2. First vertical workflow — organization login, IAM runtime, shell, and settings-backed console composition. Delivered.
3. Real-SDK page integration — IAM/RBAC, seats, orders, open platform, agents, conversation logs, models, skills, MCP, prompts, observability, and client downloads over generated owning-module SDKs. Delivered with the blocked and no-owner states recorded in the matrix.
4. Non-PC surface integration — H5, mini program, and Flutter real session/Drive surfaces. In progress.
5. Hardening and release — remaining owning-module extensions, production builds, and release evidence.

## 8. Linked Requirements

No `REQ-*` record is filed yet. The page-level integration decisions and their evidence live in the review matrix; new durable requirements belong under `docs/product/requirements/` and must be linked here.

## 9. Open Questions

- When will `sdkwork-agents` publish the approved backend-admin usage dimensions so the six usage/analytics pages can be unblocked?
- Does `sdkwork-agents` need a backend-admin expert catalog read, or should `experts` stay blocked?
- When will `sdkwork-appstore` publish backend-admin release artifact/download operations for `client-downloads`?
- When will `sdkwork-mcp` publish a tool-collection read and `sdkwork-log` a status-class aggregate filter?
- When will `sdkwork-iam` support an enterprise order list without a publisher application id and a cancel reason?
- Which owning module, if any, will claim the four confirmed no-owner capabilities?
- What release evidence and install artifacts are required before the DRAFT release declaration is promoted?
