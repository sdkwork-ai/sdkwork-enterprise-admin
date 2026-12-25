# Enterprise Admin Technical Architecture

Status: active
Owner: sdkwork-platform
Updated: 2026-11-29
Specs: ARCHITECTURE_DECISION_SPEC.md, DOCUMENTATION_SPEC.md, APP_SDK_INTEGRATION_SPEC.md, BACKEND_UI_SPEC.md, APP_PC_ARCHITECTURE_SPEC.md

## Document Map

- Add `TECH-<topic>.md` shards in this directory when the architecture grows beyond one reviewable screen.
- Page ownership authority: [Enterprise Admin Page → Owning Module → SDK Matrix](../../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).

## 1. Architecture Overview

`enterprise-admin` is a frontend-only management console with four architecture roots: `pc` (React console), `h5` (mobile browser shell), `mini-program` (WeChat mini program), and `flutter-mobile` (Flutter source packages).

The application root is a thin composition root. It reads the active runtime profile, constructs generated clients for the owning independent modules, injects those clients into `*-admin-<capability>` packages as typed service ports, and injects page renderers into the shell through the `pageRenderers` map. The shell owns layout, navigation, routing, locale/theme providers, and the command palette; it owns no business logic, data access, or generated SDK construction.

The PC surface is the reference console and delivers 42 pages. The other three roots host login/session, overview, component-status, and Drive file surfaces recorded in section 5 of the review matrix.

The console owns no HTTP API contract, backend implementation, database, server route, or local business persistence. Every business record rendered on a page comes from the generated SDK of the independent module that owns the capability.

## 2. Technology Choices

| Concern | Choice |
| --- | --- |
| Languages | TypeScript (PC, H5, mini program), Dart 3.10+ (Flutter) |
| UI | React 19 (PC, H5), WeChat mini program WXML/WXSS, Flutter widgets |
| Build | Vite 7 (browser), WeChat developer tooling (mini program), Flutter toolchain |
| Package manager | pnpm workspace |
| Architectures | pc, h5, mini-program, flutter |
| Components | iam, appbase, drive |
| Local verification | `pnpm check`, `pnpm test`, `pnpm build`, `pnpm verify` |

### 2.1 Standard Capabilities

`specs/capabilities/catalog.json` is the machine catalog; `docs/capabilities/ME.md` is the account/IAM contract and `docs/capabilities/RUNTIME.md` is the browser runtime boundary.

The standard `Me` capability consumes IAM only (`auth.sessions.create`, `auth.sessions.refresh`, `auth.sessions.current`, `iam.users.current`) and owns no tokens. All generated clients share the single session TokenManager exported by `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-core/src/session`; the browser shell boots through `apps/sdkwork-enterprise-admin-pc/src/components/AppErrorBoundary.tsx`, and the active runtime profile is read in `apps/sdkwork-enterprise-admin-pc/src/appbase/runtime.ts`.

`social-login` describes the open-platform sign-in contract. IAM owns provider discovery, client secrets, and callback exchange; the client owns only the local allowlist and rendering. See `docs/capabilities/SOCIAL_LOGIN.md`.

### 2.2 Visual Baseline

The PC console declares its design tokens in `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/styles.css`:

| Token | Value | Role |
| --- | --- | --- |
| Canvas | `#f4f7fc` | Page background |
| Surface | `#ffffff` | Cards and panels |
| Sidebar | `#ffffff` / `#0e1728` dark | PC navigation rail |
| Accent | `#1677ff` | Single action and selection color |
| Accent strong | `#0b5fd6` | Hover and emphasis text |
| Ink | `#172033` | Primary text |
| Muted | `#718096` | Secondary text |
| Sidebar width | `252px` | PC rail width |

Rules:

- The console ships light and dark token sets; dark mode overrides the same custom properties.
- Status colors use the shared success/warning/error/info tokens.
- The H5 shell ships its own stylesheet, the mini program uses WXSS, and Flutter uses its own widget theme; the PC token table is not copied across surfaces.

## 3. System Boundaries And Modules

### 3.1 Owning-Module Dependency Map

Every page consumes one or more of these independent modules through its generated SDK. The page-level mapping, including cross-domain pages, is recorded in the review matrix, which is the authority.

| Owning module | Capability surface | SDK package | API surface | Credential mode | Consuming admin package(s) |
| --- | --- | --- | --- | --- | --- |
| `sdkwork-iam` | Organization, members, roles, permissions, seats, orders/grants, audit events, OAuth clients, API keys, installations | `@sdkwork/iam-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-iam`, `sdkwork-enterprise-admin-pc-admin-overview` |
| `sdkwork-agents` | Agents, categories, tools, usage, sessions/turns, audit events | `@sdkwork/agents-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-agents`, `sdkwork-enterprise-admin-pc-admin-usage`, `sdkwork-enterprise-admin-pc-admin-overview` |
| `sdkwork-settings` | Enterprise admin preferences | `@sdkwork/settings-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-settings` |
| `sdkwork-drive` | Attachment upload and file nodes | `@sdkwork/drive-app-sdk` | app-api | authenticated-app-api | `sdkwork-enterprise-admin-pc-shell` upload adapter |
| `sdkwork-models` | AI model catalog and vendors | `@sdkwork/models-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-models` |
| `sdkwork-skills` | Skill packages, artifacts, categories | `@sdkwork/skills-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-skills` |
| `sdkwork-mcp` | MCP servers, connectors, tools, categories | `@sdkwork/mcp-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-connectors` |
| `sdkwork-prompts` | Prompt definitions, versions, bindings | `@sdkwork/prompts-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-prompts` |
| `sdkwork-appstore` | Client release distribution records | `@sdkwork/appstore-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-appstore` |
| `sdkwork-log` | Request logs | `@sdkwork/log-backend-sdk` | backend-api | dual-token | `sdkwork-enterprise-admin-pc-admin-observability` |

The auth/session composition additionally consumes `@sdkwork/iam-app-sdk` (canonical IAM runtime and credential entry) and `@sdkwork/messaging-app-sdk` (messaging client passed to the IAM auth runtime) on the app-api surface. Integration records for each module live in `docs/components/`.

### 3.2 Boundaries

- `apps/sdkwork-enterprise-admin-<surface>/src/` — bootstrap, providers, routing, runtime configuration reading, and dependency construction only.
- `apps/sdkwork-enterprise-admin-<surface>/packages/` — `*-core` contracts, `*-shell` layout/pages, and `*-admin-<capability>` business packages.
- `config/components/` — per-component runtime configuration consumed by the composition root.
- `crates/` — only the `API_ASSEMBLY_SPEC.md`-mandated inert `apiMode: none` assembly declaration (no route crates). There are no application-owned `apis/` or `sdks/` trees; this frontend-only application consumes the owning modules' generated SDKs.
- `etc/` — deployment/runtime profiles; `.env.<deployment-profile>.<environment>` files are materialized runtime values, not authored configuration.
- `docs/` — Canon documentation and review evidence.
- `specs/` — repository, application, and package machine contracts.
- `tests/` — cross-package contract enforcement.

## 4. Directory And Package Layout

PC surface (`apps/sdkwork-enterprise-admin-pc/`):

- `src/composition/enterpriseAdminAuth.ts` — reads the runtime environment, creates the IAM auth runtime/controller and the messaging client, and publishes runtime component status.
- `src/composition/enterpriseAdminConsoleClients.ts` — constructs the generated clients from the owning-module SDKs.
- `src/composition/enterpriseAdminRuntime.ts` — projects generated clients into console service ports and unavailable fallbacks.
- `src/EnterpriseAdminConsole.tsx` — injects page renderers into the shell through `pageRenderers`.
- `packages/sdkwork-enterprise-admin-pc-core/` — framework-neutral contracts: `ConsolePageId`, navigation, `ConsolePort`, `OrganizationPort`, `DriveUploadPort`, locale, runtime status, and the session TokenManager.
- `packages/sdkwork-enterprise-admin-pc-shell/` — `EnterpriseAdminApp`/`EnterpriseAdminShell`, page registry, generic collection/settings pages, and the Drive upload adapter.
- `packages/sdkwork-enterprise-admin-pc-admin-<capability>/` — one package per owning-module capability: `agents`, `appstore`, `connectors`, `iam`, `models`, `observability`, `overview`, `prompts`, `settings`, `skills`, `usage`.
- `config/components/`, `specs/`, `tests/` — component runtime configuration, local contracts, and surface tests.

Other roots:

- `apps/sdkwork-enterprise-admin-h5/` — browser runtime, `*-h5-core`/`*-h5-commons`/`*-h5-drive`/`*-h5-shell` packages.
- `apps/sdkwork-enterprise-admin-mini-program/` — TypeScript packages plus mini program pages (`login`, `overview`, `files`, `components`, `runtime-error`).
- `apps/sdkwork-enterprise-admin-flutter-mobile/` — Flutter packages for login, overview, files, and components; native runners are not delivered.

## 5. API, SDK, And Data Ownership

### 5.1 SDK Client Construction And Lifecycle

- The composition root reads two runtime base URLs from the active browser runtime profile: the app-api base URL (`VITE_SDKWORK_API_BASE_URL`) and the backend-api base URL (`VITE_SDKWORK_BACKEND_API_BASE_URL`).
- One shared `sessionTokenManager` from `@sdkwork/enterprise-admin-pc-core/session` is passed to every generated client and to the canonical IAM auth runtime. Sign-in, refresh, logout, and the session bridge remain IAM/Appbase behavior.
- App-api clients (`@sdkwork/drive-app-sdk`, `@sdkwork/messaging-app-sdk`) are created with that TokenManager; Drive uploads delegate to `client.uploader.uploadAttachment` and never construct download URLs or object keys.
- Backend-api clients are created per owning module with `{ authMode: 'dual-token', tokenManager: sessionTokenManager }`. Each client is then attached to the auth runtime through `authRuntime.attachSdkClient(...)`.
- Locale providers are attached through two helpers. `attachClient` requires the generated SDK to expose `setLocaleProvider` and fails construction otherwise; `attachBackendClient` attaches the locale provider when present and still registers the client with the shared auth boundary when it is absent, in which case the backend default locale applies until that SDK family is regenerated.
- A client is `null` when its base URL or SDK import is unavailable. The console then composes an unavailable service or port that raises a typed, localized error; it never substitutes local data.

### 5.2 Page Renderer Injection

`EnterpriseAdminApp` accepts `pageRenderers: Partial<Record<ConsolePageId, ConsolePageRenderer>>`. A renderer receives `{ locale, route, onNavigate, onOpenAgent }` and mounts a page from the owning `*-admin-<capability>` package with an injected service. Pages without a renderer fall back to the shell's generic registry, which renders settings/collection forms over the injected console ports or the honest unavailable state.

```tsx
pageRenderers={{
  models: ({ locale }) => <AdminModelsPage service={modelsService} locale={locale} />,
  'conversation-logs': ({ locale }) => <ConversationLogsPage service={agentsSessionService} locale={locale} />,
  'session-management': ({ locale }) => <SessionManagementPage service={sessionManagementService} organizationPort={organizationPort} locale={locale} />,
}}
```

### 5.3 Honest-State Policy

- No page fabricates, seeds, or locally caches business records. The repository contract test scans production source for mock services, `fetch`/`XMLHttpRequest`/`axios`, manual `Authorization` headers, and `localStorage`/`sessionStorage`/IndexedDB business persistence.
- Confirmed no-owner pages (`account-egress`, `suites`) must not be backed by an invented local backend. They are listed in section 4 of the review matrix; `account-egress` renders the "confirmed no owner" unavailable state in the menu, while the `suites` menu entry is hidden (2026-12-14, direct URL access-denied). (`playbooks` is served by `sdkwork-agents` automations and `buddy-apps` — displayed as 应用管理 at `/apps` — by the `sdkwork-appstore` published-listing inventory.)
- Blocked capabilities (`experts` and the six usage/analytics pages) render an honest integration-unavailable or blocked state until the owning module publishes the required operation; the gaps are tracked in section 8.2 of the review matrix.
- A missing or incomplete dependency operation is repaired in the owning module, regenerated through its canonical SDK generator, and then integrated here. Raw HTTP in this repository is never a workaround.

### 5.4 Permitted Local Persistence

Only two local stores are permitted and neither may hold business records: the IAM session bridge (`src/composition/authSession.ts`, organization-scoped session with a 30-day retention window) and device-presentation preferences (locale and theme).

## 6. Security, Privacy, And Observability

- Authentication uses the canonical IAM runtime with a single global TokenManager and the `ORGANIZATION` login scope. Cached tokens or sessions alone never prove authentication; session restoration validates through the canonical IAM runtime and fails closed.
- The browser runtime configuration is public and token-free. Materialized `.env.<deployment-profile>.<environment>` files hold deployment identity anchors and access tokens; committed `__SDKWORK_DEPLOY_APPLICATION_ID__` tokens are placeholders and browser bootstrap fails closed until the real anchor is supplied.
- User content is private by default. No business record is written to browser storage, and user profile data is rendered only from the IAM session.
- The console owns no telemetry pipeline. Request/trace observability is read from `sdkwork-log` on the `observability` page; structured logs, metrics, and traces belong to the owning independent modules.

## 7. Deployment And Runtime Topology

`pnpm build` produces static browser artifacts under `apps/sdkwork-enterprise-admin-<surface>/dist/<deployment-profile>/<environment-alias>/`. The two deployment profiles (`standalone`, `cloud`) and five environments (`development`, `test`, `staging`, `demo`, `production`) are materialized into `.env.<deployment-profile>.<environment>` files; the default build is PC `cloud.production`.

The mini program is packaged by WeChat developer tooling. The Flutter root is source-only: Android/iOS runners and signed release artifacts are not delivered, so native `build:flutter-*` commands fail explicitly. This repository defines no server runtime, container, database, or deployable API.

## 8. Architecture Decision Index

No `ADR-*` record is recorded yet; durable decisions belong under `docs/architecture/decisions/` per `ARCHITECTURE_DECISION_SPEC.md`.

The page → owning-module ownership decisions approved on 2026-11-29 (including keeping no-owner pages visible and extending the `sdkwork-agents` usage dimensions) are recorded in section 2 of the review matrix, which is the normative integration record until an ADR supersedes it.

## 9. Verification

```bash
pnpm check
pnpm test
pnpm build
pnpm verify
node --test tests/repository-contract.test.mjs
node ../sdkwork-specs/tools/check-frontend-composition.mjs --root .
node ../sdkwork-specs/tools/verify-repo.mjs --root .
```
