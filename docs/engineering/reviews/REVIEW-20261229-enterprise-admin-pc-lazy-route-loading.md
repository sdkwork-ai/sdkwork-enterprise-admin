# Enterprise Admin PC lazy route loading and page-load performance (2026-12-29)

- Scope: `apps/sdkwork-enterprise-admin-pc` composition root, auth-page boundary, Vite chunking, bundle-budget contract, and focused tests.
- Authority: `../sdkwork-specs/APP_PERFORMANCE_ARCHITECTURE_SPEC.md`, `PERFORMANCE_SPEC.md` §4, `FRONTEND_CODE_SPEC.md` §6, `SECURITY_SPEC.md` §4, and `apps/sdkwork-enterprise-admin-pc/AGENTS.md`.

## 1. Root causes found

1. `src/EnterpriseAdminConsole.tsx` statically imported `createEnterpriseAdminConsoleComposition` from `src/composition/enterpriseAdminRuntime.ts`, which statically imported every admin feature service package. Although page components were `React.lazy`, the authenticated console shell still downloaded and evaluated every admin feature service at console boot (measured console chunk `613.5 KiB raw / 155.2 KiB gzip`).
2. `createEnterpriseAdminConsoleClients` issued one eager `Promise.all` of 22 generated-SDK dynamic imports and constructed every backend/app client at console mount, so opening one admin page downloaded every generated SDK chunk.
3. `src/EnterpriseAdminConsole.tsx` imported `AuthStatus` from `src/auth/EnterpriseAdminAuthRoot.tsx`, coupling the console chunk to the authentication root. `EnterpriseAdminAuthRoot` also statically imported the sign-in/OAuth pages (`SdkworkAuthPage`, `SdkworkAuthOAuthCallbackPage`), so authenticated users downloaded the sign-in forms, OAuth provider grid, QR login panel, and Appbase auth UI graph.
4. `vite.config.ts` `manualChunks` grouped every `/sdkwork-appbase/` module into one chunk (`622.5 KiB raw / 190.6 KiB gzip`), every `/sdkwork-iam/apps/` module into one chunk (`347.6 KiB raw / 87.7 KiB gzip`), and additional sibling SDK groups into catch-all chunks. That defeated route-level splitting for those packages.

## 2. Changes

### 2.1 On-demand generated SDK client loader

- Added `src/composition/lazy/clients.ts`: one memoized getter per generated SDK (`drive`, `settingsApp`, `settings`, `iam`, `agents`, `models`, `skills`, `plugins`, `mcp`, `prompts`, `appstore`, `log`, `cloudRouter`, `order`, `payment`, `membership`, `promotion`, `knowledgebase`, `memory`, `deployApp`, `membershipApp`, `orderApp`).
- A getter returns `null` without importing its SDK when the corresponding app/backend base URL is not configured. On failure the memoized promise is released so the route retry can load again.

### 2.2 Per-capability lazy services and route boundary

- Added `src/composition/lazy/*.ts` feature modules (one per owning capability/package) that statically import only their owning admin package and build services from the already-resolved clients.
- Added `src/composition/consoleServiceRegistry.ts`: exposes the shell's presentation preferences, menu visibility, lazy `consolePort`/`organizationPort`, lazy catalog closures, and memoized per-capability service getters. The registry is rebuilt on session/authorization scope changes, keeping the existing refresh/re-grant behavior.
- `src/EnterpriseAdminConsole.tsx` now renders the console shell immediately after authentication and wraps each route renderer in `ConsoleRouteBoundary`. The boundary waits only for the active route's services/SDK chunks, renders a localized loading state, and offers a localized retry state when a lazy load fails.
- The overview route (`registry.overviewService`) now waits only for the required IAM/Agents clients and the overview service module; its optional cross-domain ports (usage, requests, skills, plugins, connectors, models, commerce) are lazy proxies that load their service and SDK chunk when the overview data request actually invokes that port, instead of blocking the route boundary on every domain SDK.
- The shell's existing auth/session, role-options, upload/drive picker, subscription, knowledge, memory, agents, experts, models, skills, plugins, connectors, prompts, observability, commerce, payment, OAuth, usage, and overview paths are all mapped to their own lazy loaders.

### 2.3 Extracted lightweight shared modules

- Added `src/components/AuthStatus.tsx` (no auth/IAM package dependency) and moved all auth/console status surfaces to it.
- Added `src/composition/runtimeStatus.ts` and `src/composition/runtimeMessages.ts`; `EnterpriseAdminConsole` no longer imports the eager composition module just to localize runtime status.
- Added `src/composition/lazy/organizationScope.ts` for the organization-session predicate so the registry does not statically pull the IAM feature chunk.

### 2.4 Lazy sign-in and OAuth page boundary

- Added `src/auth/EnterpriseAdminAuthPage.tsx` containing the sign-in/OAuth page UI and theme header.
- `src/auth/EnterpriseAdminAuthRoot.tsx` now dynamically imports that page module only for `/auth/*` / `/auth/oauth/callback/*`; the authenticated `/` route never downloads it.

### 2.5 Chunking and boot contract

- `vite.config.ts` keeps explicit `vendor-react` and `vendor-router` chunks plus the credential-entry chunk, and leaves all other modules with their dynamic import owner instead of sweeping whole sibling repositories into eager/catch-all chunks.
- HTML boot shaping, precompression sidecars, static chunk cycle guard, no source maps, and the admin-dense bundle budget gate remain unchanged.
- Updated `specs/performance.spec.json` lazy boundaries and evidence.

## 3. Measured evidence (`cloud.production`)

```text
vite build --mode cloud.production:
[sdkwork-performance] PASS [admin-dense] index.html: 5 initial assets,
JS 89.2 KiB gzip, CSS 17.8 KiB gzip,
largest assets/vendor-react-CM9J2Ncv.js 67.3 KiB gzip,
141 lazy chunks, 145 precompressed payload(s)

node scripts/audit-bundle-budget.mjs:
Bundle budget passed [admin-dense] index.html: 5 initial assets,
JS 275.4 KiB raw / 89.2 KiB gzip, CSS 114.1 KiB raw / 17.8 KiB gzip,
largest initial chunk assets/vendor-react-CM9J2Ncv.js
(216.7 KiB raw / 67.3 KiB gzip), 141 lazy route chunks
```

| Chunk | Before | After |
| --- | --- | --- |
| Authenticated console shell (`EnterpriseAdminConsole-*.js`) | 613.5 KiB raw / 155.2 KiB gzip | 98.10 KiB raw / 28.37 KiB gzip |
| Catch-all Appbase chunk | 622.5 KiB raw / 190.6 KiB gzip | split by import owner (no shared catch-all) |
| Catch-all IAM apps chunk | 347.6 KiB raw / 87.7 KiB gzip | split; auth runtime chunk `EnterpriseAdminAuthApp-*.js` 476.6 KiB raw / 122.8 KiB gzip |
| Sign-in / OAuth page graph | eager inside auth root | lazy `EnterpriseAdminAuthPage-*.js` 191.0 KiB raw / 47.2 KiB gzip (auth routes only) |
| Lazy route/feature chunks | 89 | 141 |

The built `EnterpriseAdminAuthApp-*.js` static graph contains only `vendor-react`, `vendor-router`, the entry, and the credential-entry chunk; the sign-in/OAuth page and console are dynamic imports.

## 4. Verification

| Command | Result |
| --- | --- |
| `pnpm exec vite build --mode cloud.production` | build PASS, performance gate PASS |
| `node apps/sdkwork-enterprise-admin-pc/scripts/audit-bundle-budget.mjs` | PASS (line above) |
| `node ../sdkwork-specs/tools/check-app-performance-standard.mjs --root .` | PASS (2 browser roots checked, 2 non-browser roots skipped) |
| `node ../sdkwork-specs/tools/typecheck-strict.mjs --root . --project tsconfig.json --scope own` | PASS: `own=0`, `external=339` (federated sibling repository errors only) |
| `pnpm exec vitest run tests/auth.integration.test.tsx tests/enterpriseAdminConsole.locale-boundary.test.tsx tests/enterpriseAdminRuntime.ui.test.ts tests/enterpriseAdminConsoleClients.test.ts` | PASS 19/19 |
| `pnpm exec vitest run tests/auth.login.interaction.test.tsx tests/authorizationRefresh.ui.test.tsx tests/iamSessionRuntime.integration.test.ts` | PASS 11/11 after updating authorization-refresh assertions to the lazy service registry |
| `node --test tests/i18n.test.mjs tests/runtimeEnvironment.test.mjs` | PASS 12/12 |

## 5. Notes and follow-ups

- `src/composition/enterpriseAdminRuntime.ts` and `src/composition/enterpriseAdminConsoleClients.ts` remain in the tree because existing unit tests cover their explicit-client behavior; the production console no longer imports either module.
- The federated sibling repositories still report 339 strictness errors under the app `tsconfig.json` program; these are owned by those repositories (`specs/typescript-federation-migration.json`) and are not introduced by this change.
- Residual opportunity: `/brand/logo.png` is emitted at 562.5 KiB and referenced as the favicon in `index.html`; optimizing or providing a smaller favicon variant in the branding pipeline would further reduce first-load bytes on routes that fetch it.
