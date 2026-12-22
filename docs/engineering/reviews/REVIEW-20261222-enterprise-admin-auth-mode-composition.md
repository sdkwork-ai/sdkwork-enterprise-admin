# Enterprise Admin auth mode and surface composition

Date: 2026-12-22

## Authority and scope

This change follows `AGENTS.md`, `../sdkwork-specs/SOUL.md`,
`IAM_SPEC.md` §5.1, `IAM_LOGIN_INTEGRATION_SPEC.md` §5.0–§5.0.4,
`APP_IDENTITY_SETTINGS_COMPOSITION_SPEC.md` §2, and the enterprise console
page → module → SDK matrix.

The defect was not a missing backend outcome. IAM already enforces
`personalLoginEnabled` / `enterpriseLoginEnabled` server-side and publishes the
effective `accountScopePolicy` from `GET /app/v3/api/system/iam/runtime`. The
gap was surface drift:

- the PC IAM auth page rendered only the static `accountScopePolicy` passed by
  its host, and the enterprise console pinned both channels in
  `EnterpriseAdminAuthRoot`;
- the shared policy resolver self-healed an explicitly both-disabled policy by
  re-enabling personal login;
- the H5 IAM auth controller had no login `accountType` on password/code grants,
  and the shared H5/Flutter login surfaces did not expose a policy-driven login
  channel choice.

## Standards completed first

| Authority | Change |
| --- | --- |
| `sdkwork-specs/IAM_LOGIN_INTEGRATION_SPEC.md` | v1.4 adds §5.0.1 surface policy resolution/fail-closed rendering, §5.0.2 decoupled personal/enterprise channel architecture, §5.0.3 complete login/registration/recovery/verification journey matrix, §5.0.4 cross-architecture parity (PC/H5/Flutter/mini program/pad/HarmonyOS/uni-app x), plus verification rows and acceptance checklist. |
| `sdkwork-specs/IAM_SPEC.md` | §5.1 now states that the runtime `accountScopePolicy` is authoritative over static host config, an explicitly both-disabled policy renders `UNAVAILABLE` without client self-heal, and registration is effective only behind its login channel. |
| `sdkwork-specs/APP_IDENTITY_SETTINGS_COMPOSITION_SPEC.md` | v1.1 requires the mounted identity package to consume runtime policy, compose channel modules instead of one conditional monolith, and permits an app-local interim surface only as a declared `platform-gap` built on platform primitives/generated SDK/shared resolver. |
| `sdkwork-specs/README.md` | Task-matrix description updated for login modes, decoupled auth components, and complete registration/recovery/verification journeys. |
| `sdkwork-iam/docs/guides/AUTH_SURFACE_COMPOSITION.md` | New integration guide: mode table, server policy configuration, client runtime metadata, component layering/naming, per-journey checklist, per-architecture adoption, migration and common mistakes. Linked from `sdkwork-iam/docs/README.md`, `docs/guides/README.md`, and `sdkwork-iam/README.md`. |

## Code changes

### `sdkwork-iam`

- `@sdkwork/iam-contracts`:
  - `resolveSdkworkAuthAccountScopePolicy` no longer self-heals an all-disabled
    policy; registration channels are masked when their matching login channel
    is disabled.
  - New `resolveSdkworkAuthLoginMode`, `resolveSdkworkAuthSurfacePolicy`, and
    `resolveSdkworkAuthAccountTypesForAction` derive
    `PERSONAL_ONLY` / `ENTERPRISE_ONLY` / `BOTH` / `UNAVAILABLE` and the allowed
    channels per action.
  - New `resolveSdkworkAuthAccountScopePolicyFromRuntimeMetadata` reads the
    policy from the root or `auth` section of the IAM runtime document.
- `@sdkwork/auth-pc-react`:
  - Auth service and runtime adapter expose `getAccountScopePolicy()` over
    `system.iam.runtime.retrieve`; the controller forwards it.
  - `AuthPage` now fetches the server policy, prefers it over the static
    `runtimeConfig.accountScopePolicy`, derives channel lists through the shared
    resolver, and renders an explicit unavailable/retry state for an all-disabled
    or failed policy read. Localized copy added for en-US and zh-CN.
- `@sdkwork/iam-h5-auth`:
  - Runtime config accepts `personalLoginEnabled` / `enterpriseLoginEnabled`;
    login/code/OAuth/mini-program inputs accept `accountType`; the controller
    forwards it to the generated IAM app SDK and reads the policy from
    `system.iam.runtime.retrieve`.
  - The login screen fetches the server policy, renders the allowed account
    types, hides/refuses an unavailable policy, and sends the selected account
    type on password and verification-code login.
- `sdkwork_iam_flutter_mobile_auth`:
  - Runtime config gains `personalLoginEnabled` / `enterpriseLoginEnabled`,
    `hasLoginAccountScopePolicy`, `loginAccountTypes`, and `loginUnavailable`;
    registration types are masked by their login channels.
  - The login screen renders a segmented account-type choice when the policy
    allows both channels, renders an unavailable state when none is allowed, and
    forwards the selected account type on password/code sign-in.

### `sdkwork-enterprise-admin`

- `EnterpriseAdminAuthRoot` no longer pins `accountScopePolicy` to
  `personalLoginEnabled: true, enterpriseLoginEnabled: true`. The packaged PC
  console now renders the policy resolved by IAM runtime metadata for its own
  runtime application anchor.
- The auth integration test asserts that no static channel policy is passed to
  the official auth page.

## Verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-iam-common/packages/sdkwork-iam-contracts typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react exec vitest run tests/auth.account-scope.render.test.tsx tests/auth.service.test.ts --reporter=dot` | 2 files, 99 tests passed |
| `pnpm --dir sdkwork-iam exec vitest run apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth/tests/auth-h5.controller.test.ts apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth/tests/auth-h5.screen.test.tsx --config vitest.config.ts --configLoader native --pool vmThreads --reporter=dot` | 2 files, 34 tests passed |
| `pnpm --dir sdkwork-iam exec vitest run apps/sdkwork-iam-common/packages/sdkwork-iam-contracts/tests/auth-runtime-metadata.standard.test.ts --config vitest.config.ts --configLoader native --pool vmThreads` | 10 tests passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/auth.integration.test.tsx --reporter=dot` | 12 tests passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 across 25 projects (external sibling errors reported separately) |

## Residual gaps

- The enterprise-admin H5, mini-program, and Flutter login shells still have
  their own application-local login pages with a static default account type.
  They are not yet wired to `iam.runtime.retrieve`; they must be migrated to the
  shared IAM surfaces or declared `platform-gap` entries per
  `APP_IDENTITY_SETTINGS_COMPOSITION_SPEC.md` §2/§6. This change does not claim
  their compliance.
- `@sdkwork/iam-mp-auth` currently exports route/i18n/service scaffolding and no
  login UI. A policy-aware mini-program auth surface remains a platform gap.
- Flutter static analysis/tests were not run because the Dart/Flutter toolchain is
  not installed in this environment; the Dart changes were kept type-consistent
  with the existing controller signatures.
- The repository's package-local run of the large `auth.page.test.tsx` file
  requires the workspace Vitest setup files (jest-dom) and was not used as the
  acceptance runner; the new account-scope render tests and the auth service
  tests were run directly. The repository `check:iam-client-parity` gate has a
  pre-existing failure for a missing
  `organization-selection-dialog.tsx` evidence file, and
  `check-repository-docs-standard.mjs` reports pre-existing IAM tech-shard
  naming/link issues unrelated to this change.
- Operators must still save the per-application policy row for every served
  tenant and probe the real login endpoint per mode. The client can now reflect
  the server policy, but it cannot create or repair the server row.
