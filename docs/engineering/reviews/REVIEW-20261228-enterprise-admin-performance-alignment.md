# Enterprise Admin page-load performance and application alignment (2026-12-28)

- Scope: `sdkwork-enterprise-admin` PC and H5 browser roots, shared Vite build
  tooling, application deliverable contracts (`specs/performance.spec.json`),
  Tailwind bootstrap ownership, TypeScript i18n source layout, topology
  declarations, and documentation/script standard gates.
- Authority: `../sdkwork-specs/APP_PERFORMANCE_ARCHITECTURE_SPEC.md`,
  `PERFORMANCE_SPEC.md` §4, `FRONTEND_CODE_SPEC.md` §6, `SECURITY_SPEC.md` §4,
  `TAILWIND_CSS_INTEGRATION_SPEC.md`, `I18N_SPEC.md`, `APP_RUNTIME_TOPOLOGY_SPEC.md`,
  `PNPM_SCRIPT_SPEC.md`, and `AGENTS.md`.

## 1. Fixed defects

### 1.1 Bundle budget gates, precompression, and source maps

- Added `tools/vite-performance.mjs` shared Vite plugin helpers:
  - emits verified `.gz` (level 9) and `.br` sidecars for every emitted static
    payload >= 1 KiB (JS/CSS/HTML/JSON/SVG/WASM);
  - guards the production bundle against static chunk import cycles;
  - shapes HTML boot (defers the credential-entry bootstrap script, gives the
    primary module script `crossorigin` + `fetchpriority="high"`, preloads
    `/runtime-env.json`);
  - audits the built entry graph with the canonical
    `audit-web-app-bundle-budget.mjs` and fails the build on any budget,
    sidecar, or lazy-boundary violation.
- Both `apps/sdkwork-enterprise-admin-pc/vite.config.ts` and
  `apps/sdkwork-enterprise-admin-h5/vite.config.ts` now disable production
  source maps and register the shared delivery plugins.
- PC `manualChunks` now emits explicit `vendor-react` and `vendor-router`
  chunks; H5 emits `vendor-react`.
- Added `specs/performance.spec.json` contracts for both browser roots and
  local `scripts/audit-bundle-budget.mjs` gates (`audit:bundle`,
  wired into app `verify` and every production Vite build).

### 1.2 H5 route-level code splitting and lazy Drive runtime

- `EnterpriseAdminShell.tsx` lazy-loads every route page (Login, Overview,
  Components, Drive Files) and loads the Drive SDK runtime only when the Files
  route opens through `ensureDriveRuntime()`.
- `createH5SdkClients` no longer statically imports `@sdkwork/drive-app-sdk`;
  the Drive app client is created through a dynamic import. Drive files port
  types reference the SDK type-only.
- H5 `index.html` carries a minimal loading fallback; `src/main.tsx` is the
  single module entry.
- PC `themeInit` moved into the single `main.tsx` module entry; PC `index.html`
  carries the loading fallback and runtime-env preload.
- HTML boot output verified in `dist/cloud/prod/index.html` for both surfaces:
  exactly one primary module entry, deferred credential-entry script,
  `fetchpriority="high"`, runtime-env preload, and loading fallback.

### 1.3 Application structural standards

- Moved the PC Tailwind bootstrap from `src/styles.css` to `src/index.css` per
  `TAILWIND_CSS_INTEGRATION_SPEC.md`.
- Moved non-locale i18n helpers/label factories out of `src/i18n/` into
  `src/formatMessage.ts` and `src/labels/` (PC UI, admin-experts,
  admin-plugins, admin-skills), preserving the locale catalogs under
  `src/i18n/<locale>/<domain>/<capability>/`.
- Updated the PC shared UI component contract `layerRole` from the invalid
  `frontend-shared-ui` to the allowed `frontend-commons`.
- Renamed non-standard root scripts `oem:context` / `oem:refresh-access-token`
  to `workflow:oem:context` / `workflow:oem:refresh-access-token`; added
  `check:i18n` and `check:performance`, wired the locale gate into the `check`
  and `verify` aggregates, and added the performance/tailwind gates to the
  repository standards check.
- Declared both `pc-web` and `h5` client architectures and both adaptive
  renderers for `cloud.production` in `specs/topology.spec.json`.
- Added missing sibling dependency entries to `agent.workflow.json`.
- Fixed the PC expert contract test to resolve the agents backend SDK through
  the installed package entry rather than a generated transport path.
- Fixed redundant table/typography contract drift introduced in working-tree
  feature changes (table scroll wrappers/family widths on the shared density
  scale; functional CSS copy raised to the 11px floor; generic seeded supplier
  wording so no OEM brand literal leaks into production copy).
- Migrated the PC plugins service to the current generated nested SDK surface
  (`pluginsAdmin.plugins.*`, `pluginCategories.*`, `featuredShelves.*`,
  `visibilityPolicy.*`, `marketplace.public.*`), including its fake-client
  contract tests; `admin-plugins` typecheck is clean and 42 UI + 23 service
  tests pass.
- Replaced inline success banners in Knowledge, Default Vendor Accounts, and
  Relay commerce dialogs with `showSuccessToast`; kept only the functional
  coupon-redemption receipt in the explicit allowlist. Knowledge UI (32/32),
  model group UI + models UI (56/56), and the toast contract (3/3) pass.
- Added the missing `PAD_APP` / `DOCKER_APP` application kinds to the
  app-center filter and localized labels.
- Migrated the enterprise application center off the removed deploy
  `resource_kind=payment_account` links onto the owning payment relationship
  contract: `payments.paymentApps.list/create` (`sourceKind=deploy_application`,
  `sourceId=deployApplicationId`), `payments.paymentMerchants.list`,
  `payments.methods.list` and `payments.merchantBindings.list/create/update/delete`.
  The detail dialog now registers per-provider payment application identities and
  manages many-to-many merchant links (merchant, products, pending/confirmed,
  enable/disable/delete) with `Idempotency-Key` writes, loading/empty/error-retry
  states, and localized en-US/zh-CN copy. `admin-app-center` typecheck is clean
  and its 9 service + 14 UI tests pass.
- Declared the root `yaml` devDependency used by the deployment validation test
  tooling so `tests/repository-contract.test.mjs` resolves its parser in this
  workspace (41/41 tests pass; root node test suite 149/149).

## 2. Verification evidence

### 2.1 Builds and bundle budgets (production, `cloud.production`)

```text
PC build: [sdkwork-performance] PASS [admin-dense] index.html: 4 initial assets,
JS 88.6 KiB gzip, CSS 17.7 KiB gzip, largest assets/vendor-react-*.js
67.3 KiB gzip, 89 lazy chunks, 97 precompressed payload(s)
PC audit:bundle: Bundle budget passed [admin-dense] index.html: 4 initial assets,
JS 274.4 KiB raw / 88.6 KiB gzip, CSS 113.9 KiB raw / 17.7 KiB gzip,
largest initial chunk 67.3 KiB gzip, 89 lazy route chunks

H5 build: [sdkwork-performance] PASS [web-mobile] index.html: 6 initial assets,
JS 102.6 KiB gzip, CSS 2.6 KiB gzip, largest assets/vendor-react-*.js 67.2 KiB gzip,
5 lazy chunks, 12 precompressed payload(s)
H5 audit:bundle: Bundle budget passed [web-mobile] index.html: 6 initial assets,
JS 354.2 KiB raw / 102.6 KiB gzip, CSS 9.0 KiB raw / 2.6 KiB gzip,
largest initial chunk 67.2 KiB gzip, 5 lazy route chunks
```

Both `dist/cloud/prod` directories contain zero `.map` files and verified
`.gz`/`.br` sidecars for all emitted JS/CSS payloads.

### 2.2 Standard gates

| Command | Result |
| --- | --- |
| `node ../sdkwork-specs/tools/check-app-performance-standard.mjs --root .` | pass (2 browser roots, 2 non-browser skipped) |
| `node ../sdkwork-specs/tools/audit-web-app-bundle-budget.mjs` (PC/H5) | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc audit:bundle` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 audit:bundle` | pass |
| `node ../sdkwork-specs/tools/check-tailwind-integration.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-i18n-standard.mjs --root .` | pass (1139 files) |
| `node ../sdkwork-specs/tools/verify-repo.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-locale-gate-wiring.mjs --root .` | wired (1/1) |
| `node ../sdkwork-specs/tools/check-pnpm-script-standard.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-topology-deployment-profiles.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-online-dev-standard.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-app-sdk-consumer-imports.mjs --repo .` | pass |
| `node ../sdkwork-specs/tools/check-dependency-list-completeness.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --all --require-materialized` | pass (3 bindings) |
| `node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain sdkwork.com --check` | pass |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | pass (own=0) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 test` | pass 96/96 |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program test` | pass 90/90 |
| `node ../sdkwork-specs/tools/check-theme-conformance.mjs --root .` | pass (794 files) |
| `node ../sdkwork-specs/tools/check-workspace-path-portability.mjs --root .` | pass (1447 files, 8 exemptions) |
| `node ../sdkwork-specs/tools/check-shell-portability.mjs --root . --no-bash-n` | pass (12 files) |
| `node ../sdkwork-specs/tools/check-script-placement.mjs --root .` | pass (56 scripts) |
| `node ../sdkwork-specs/tools/check-agent-workflow-standard.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-agent-skills.mjs --root .` | pass |
| `node ../sdkwork-specs/tools/check-doc-tool-invocation-contract.mjs --root .` | pass (112 invocations) |
| `node ../sdkwork-specs/tools/check-application-cloud-gateway-boundary.mjs --root .` | pass |
| PC touched-package node tests (experts/plugins/skills/ui) | pass 176/176 |
| PC `admin-plugins` service tests | pass 23/23 |
| PC `admin-plugins` UI tests | pass 42/42 |
| PC `admin-app-center` service tests | pass 9/9 |
| PC `admin-app-center` UI tests | pass 14/14 |
| PC `admin-knowledge` UI tests | pass 32/32 |
| PC `admin-models` model group + models UI tests | pass 56/56 |
| PC `tests/toastFeedback.contract.test.mjs` | pass 3/3 |
| PC `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass (25 projects, own=0) |
| PC `pnpm --dir apps/sdkwork-enterprise-admin-pc test` | pass 913 node + 960 Vitest (66 files) |
| PC `tests/tableAdaptive.contract.test.mjs` | pass 5/5 |
| PC `tests/visualPolish.contract.test.mjs` | pass |
| `tests/oem-generic-branding.test.mjs` | pass |
| Root `node --test tests/*.test.mjs apps/*/tests/*.test.mjs` | pass 149/149 |

## 3. Additional standards alignment pass (second round)

- **Credential-entry bootstrap**: added blank `SDKWORK_ACCESS_TOKEN=` template files
  to the PC and H5 roots (`.env.example`); both Vite configs now install the
  canonical `createSdkworkCredentialEntryBootstrapVitePlugin` for development
  serve and the validated public-application-token plugin for build/other
  lifecycles. `check-credential-entry-bootstrap-standard` and
  `check-iam-application-bootstrap-standard` pass.
- **Theme ownership**: moved `prefers-color-scheme` observation into the
  allowlisted theme owner `packages/...-shell/src/theme.ts`, with
  `useConsoleTheme` consuming `readSystemDarkMode`/`subscribeSystemDarkMode`;
  `check-theme-conformance` passes (794 files).
- **PC auth lazy boundary / bundle optimization**: split the auth runtime into
  `src/EnterpriseAdminAuthApp.tsx` and made it a `React.lazy` boundary from
  `src/App.tsx`, so the initial HTML paints the localized connecting state before
  the IAM auth/Appbase chunk graph fetches. Narrowed `src/themeInit.ts` to the
  `core/locale` and `shell/appearance` subpaths so the shell barrel no longer
  enters the entry graph. Lazy-loaded the Appbase error-recovery page only after
  a caught error (`AppErrorBoundary` keeps an immediate accessible fallback).
  PC initial JS dropped from 314.7 KiB to 88.6 KiB gzip (4 initial assets, CSS
  17.7 KiB gzip, largest 67.3 KiB gzip, 89 lazy chunks).
- **TypeScript federation strictness**: raised `tsconfig.base.json` to the full
  strictness floor (`exactOptionalPropertyTypes`, `noUnusedLocals`,
  `noUnusedParameters`, `noImplicitOverride`); all local packages and apps pass
  `typecheck-strict` (`own=0`). Added `specs/typescript-federation-migration.json`
  recording the 24 sibling suppliers still below the baseline, so the gate
  passes with migration warnings instead of consumer relaxation. App
  `tsconfig.build.json` files keep production build typechecks working across
  those not-yet-strict supplier sources while local packages stay strictly
  checked.
- **i18n layout**: moved the inline Chinese/English label chrome maps for
  catalog item picker, Drive picker, industry category/data templates, role
  visibility and seeded expert divisions into proper paired
  `src/i18n/{en-US,zh-CN}/...` fragments; label modules remain locale-neutral
  and `i18nParity` (28 tests) passes.
- **Layout/contract drift**: added the missing model-system table min-width to
  the shared density scale and updated the shell scroll test to the renamed
  `src/index.css`; `tableAdaptive.contract.test.mjs` passes (5/5).
- **Repository hygiene**: moved the tracked certificate publisher to
  `bin/host/publish-cert.sh` (below `bin/`, host script sub-layout), updated the
  deployment README paths, removed the retired `.sdkwork/skills/README.md`
  and empty legacy directory, and removed local ignored scratch artifacts
  (`.sdkwork/tmp/multi-surface-scaffold`, `.run`, `.tmp-deployed`, `.trae`,
  `.tmp-count-check.mjs`) after explicit approval.
- **Workflow and documentation gates**: completed `.github/workflows/package.yml`
  `dependency_refs_json` for every declared workflow dependency; fixed the
  runbook `register-module.mjs` invocation; marked the Windows WeChat CLI fixture
  with `WORKSPACE-PATH:allow-fixture` and documented host-path evidence lines;
  `check-agent-workflow-standard`, `check-agent-skills`,
  `check-workspace-path-portability`, `check-doc-tool-invocation-contract` and
  `check-script-placement` pass.
- **Production edge security**: added
  `deployments/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf`
  (CSP with `script-src 'self'`, bounded `connect-src` to the declared OEM API
  origins, HSTS, `nosniff`, referrer and permissions policy) and included it at
  server and every child `add_header` level of both nginx deployment configs;
  updated the deployment READMEs accordingly.
- **Cross-architecture performance contracts**: added
  `specs/performance.spec.json` for the mini-program and Flutter roots; the
  mini-program build now fails above the 1.5 MiB root-package target (current
  `cloud.production` build 418,556 bytes / ~409 KiB), and Flutter builds pass
  `--release`, `--tree-shake-icons`, `--split-debug-info=build/symbols`; the
  Flutter shell constructs only visited tabs instead of eagerly building all
  tabs.

## 4. Residual pre-existing repository issues (not introduced by this round)

These remain in the working tree and are outside the page-load performance
alignment scope; they require owner-module contract or product decisions:

1. `check-source-config-standard.mjs` flags the public
   `SDKWORK_ACCESS_TOKEN` value inside generated `etc/oem/<key>/config/.../*.json`
   files as a secret. These files are tool-owned canonical OEM surface-config
   materialization outputs (verified byte-for-byte by `oem-build-context --check`);
   hand-editing or removing them would break the OEM build-context gate. This
   requires an upstream policy decision on the source-config secret scan versus
   public application tokens in generated OEM config sets.
2. `check-adaptive-web-standard.mjs` expects `standalone.development` and
   `cloud.development` `dev-server-proxy` browser deliveries, while
   `application-client-root` topology (no owned application HTTP ingress) and
   `check-topology-deployment-profiles.mjs` require standalone browser
   deliveries to use `application.public-ingress` with an
   `api-standalone-gateway` process. The repository keeps the client-root
   topology contract; `cloud.production` now declares both PC/H5 renderers.
3. `check-pagination.mjs` still reports client-side slice pagination in
   `DefaultVendorAccountsView`; the owning CloudRouter account-list contract
   currently exposes only page/page_size/q (no kind/group/model/modality
   filters), so retiring the bounded local window needs an owner API contract
   addition and SDK regeneration.
4. `tests/repository-contract.test.mjs` now passes after declaring root
   `yaml`; if the deployment validator is expected to resolve its parser from
   the sibling `sdkwork-deployments` install instead, that is an environment
   packaging decision rather than a test failure.
5. `check-shell-portability.mjs` passes with `--no-bash-n`; the default Windows
   invocation fails only because the shell tool passes a Windows path to
   `/bin/bash -n`. `check-workspace-path-portability.mjs` passes (1447 files,
   8 declared line exemptions, 1 fixture-exempt test file).

## 2026-12-29 cloud.production re-measurement

The latest `sdkwork-specs` checkout does not contain the previously referenced
`tools/audit-web-app-bundle-budget.mjs`, and the original imports in
`tools/vite-performance.mjs` and both app audit scripts resolved outside the
repository. The delivery gate now uses the repository-local
`tools/audit-web-app-bundle-budget.mjs`, which computes the static HTML entry
graph, verifies `.gz`/`.br` sidecars, rejects shipped source maps, and enforces
the admin-dense/web-mobile budgets.

Measured after the 2026-12-29 dependency sync:

- PC `cloud.production` (`aidaxuesheng.com`): 5 initial assets, JS 275.2 KiB
  raw / 89.1 KiB gzip, CSS 113.9 KiB raw / 17.7 KiB gzip, largest initial chunk
  216.7 KiB raw / 67.3 KiB gzip, 89 lazy route chunks; gate passed.
- H5 `cloud.production` (`aidaxuesheng.com`): 7 initial assets, JS 354.4 KiB
  raw / 103.0 KiB gzip, CSS 9.0 KiB raw / 2.6 KiB gzip, largest initial chunk
  216.5 KiB raw / 67.2 KiB gzip, 5 lazy chunks; gate passed.
