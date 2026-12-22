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
  - first decoupled channel entrypoints: `@sdkwork/auth-pc-react/channels/personal`
    exports `SdkworkAuthPersonalLoginPanel` /
    `SdkworkAuthPersonalRegisterPanel`, and `.../channels/enterprise` exports
    `SdkworkAuthEnterpriseLoginPanel` /
    `SdkworkAuthEnterpriseRegisterPanel`; shared `SdkworkAuthRecoveryPanel`
    lives with the channel modules. Login panels forward the fixed account type
    on password/email-code/phone-code/session-bridge grants; register panels
    fix account type and delegate validation/verification to the shared flow.
- `@sdkwork/iam-h5-auth`:
  - Runtime config accepts `personalLoginEnabled` / `enterpriseLoginEnabled`;
    login/code/OAuth/mini-program inputs accept `accountType`; the controller
    forwards it to the generated IAM app SDK and reads the policy from
    `system.iam.runtime.retrieve`.
  - The login screen fetches the server policy, renders the allowed account
    types, hides/refuses an unavailable policy, and sends the selected account
    type on password and verification-code login.
  - fixed-channel entrypoints are available from
    `@sdkwork/iam-h5-auth/channels/personal` and
    `.../channels/enterprise` (`SdkworkIamH5AuthPersonalLoginScreen`,
    `SdkworkIamH5AuthPersonalRegisterScreen`,
    `SdkworkIamH5AuthEnterpriseLoginScreen`,
    `SdkworkIamH5AuthEnterpriseRegisterScreen`, shared
    `SdkworkIamH5AuthRecoveryScreen`). They pin the channel and still intersect
    it with the fetched server policy; a disabled fixed channel renders the
    unavailable state.
- `sdkwork_iam_flutter_mobile_auth`:
  - Runtime config gains `personalLoginEnabled` / `enterpriseLoginEnabled`,
    `hasLoginAccountScopePolicy`, `loginAccountTypes`, and `loginUnavailable`;
    registration types are masked by their login channels.
  - The login screen renders a segmented account-type choice when the policy
    allows both channels, renders an unavailable state when none is allowed, and
    forwards the selected account type on password/code sign-in.
  - fixed-channel wrappers (`IamFlutterMobilePersonalLoginScreen`,
    `IamFlutterMobileEnterpriseLoginScreen`,
    `IamFlutterMobilePersonalRegisterScreen`,
    `IamFlutterMobileEnterpriseRegisterScreen`, shared
    `IamFlutterMobileRecoveryScreen`) pin the channel at the entrypoint and
    still respect the server-resolved policy; a disabled fixed channel shows
    the unavailable state.
- `sdkwork-iam-mini-program`:
  - the runtime bundle's auth port reads `accountScopePolicy` from the generated
    IAM runtime resource and forwards `accountType` on password/code/WeChat login
    and registration;
  - the login page fetches the policy, renders only the allowed account-type
    choices, hides personal registration when `personalRegistrationEnabled` is
    false, blocks sign-in when the policy is unavailable, and the
    context-selection page hides the personal continuation when personal login
    is disabled. The committed runtime bundle was rebuilt from the source.
  - registration now fetches `personalRegistrationEnabled` /
    `enterpriseRegistrationEnabled`, offers enterprise registration with the
    required organization name, and renders an unavailable state when both
    registration channels are disabled. Forgot-password hides the form when both
    login channels are disabled.
  - login and register routes accept `?accountType=personal|enterprise` as a
    route-level fixed-channel entrypoint. The page filters the server-resolved
    allowed channels by that value, renders unavailable when the pinned channel
    is disabled, hides the account-type switcher, and carries the pinned channel
    from login to registration. The runtime bundle was rebuilt again.

### `sdkwork-enterprise-admin`

- `EnterpriseAdminAuthRoot` no longer pins `accountScopePolicy` to
  `personalLoginEnabled: true, enterpriseLoginEnabled: true`. The packaged PC
  console now renders the policy resolved by IAM runtime metadata for its own
  runtime application anchor.
- The auth integration test asserts that no static channel policy is passed to
  the official auth page.
- H5 core `createH5SessionService` now reads `system.iam.runtime.retrieve` and
  exposes the resolved policy; `LoginPage` fetches it before choosing channels,
  hides disabled account-type options, hides the personal continuation in an
  enterprise-only mode, and renders an unavailable state for an all-disabled or
  failed policy read. H5 session tests cover the resolver and service method.
  H5 and mini-program core now depend on `@sdkwork/iam-contracts` and delegate
  policy resolution to its pure `./auth-surface` subpath instead of carrying
  interim local resolvers. The shared kernel was extracted into
  `auth-account-scope.ts` so runtimes can load it without the full contracts
  index or utility dependency graph.
  The login page now has a forgot-password flow backed by the generated
  `auth.passwordResetRequests.create` / `auth.passwordResets.create` operations,
  with client-side confirmation-match validation and a neutral sent notice.
- Mini-program core `createMpSessionService` now exposes
  `getAccountScopePolicy()` over the generated runtime resource; the login page
  fetches the policy, hides disabled channel choices and personal continuation,
  blocks login/WeChat login when unavailable, and keeps the template in sync
  with the allowed channels.
  The session service and login page now also implement forgot-password /
  reset-password through the generated IAM app SDK, with a recovery mode,
  notice/error states, and client-side confirmation validation.
- Flutter core adds the optional `IamAccountScopePolicyPort` implemented by
  `IamSessionAdapter`; the shell `LoginController` loads the policy, the login
  page hides disabled channel segments and renders an unavailable state, and the
  organization-selection page hides the personal continuation when personal
  login is disabled.

## Verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-iam-common/packages/sdkwork-iam-contracts typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth typecheck` | passed |
| `pnpm --dir apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react exec vitest run tests/auth.account-scope.render.test.tsx tests/auth.service.test.ts --reporter=dot` | 2 files, 99 tests passed |
| `pnpm --dir apps/sdkwork-iam-pc/packages/sdkwork-auth-pc-react exec vitest run tests/auth.channel-panels.test.tsx tests/auth.account-scope.render.test.tsx --reporter=dot` | 2 files, 5 tests passed |
| `pnpm --dir sdkwork-iam exec vitest run apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth/tests/auth-h5.controller.test.ts apps/sdkwork-iam-h5/packages/sdkwork-iam-h5-auth/tests/auth-h5.screen.test.tsx --config vitest.config.ts --configLoader native --pool vmThreads --reporter=dot` | 2 files, 34 tests passed |
| `pnpm --dir sdkwork-iam exec vitest run apps/sdkwork-iam-common/packages/sdkwork-iam-contracts/tests/auth-runtime-metadata.standard.test.ts --config vitest.config.ts --configLoader native --pool vmThreads` | 10 tests passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/auth.integration.test.tsx --reporter=dot` | 12 tests passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 across 25 projects (external sibling errors reported separately) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | own=0 across 5 projects (external sibling errors reported separately) |
| `node --test packages/*/tests/*.test.mjs tests/*.test.mjs` (enterprise-admin H5) | 79 tests passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program typecheck` | passed |
| `node --test packages/*/tests/*.test.mjs tests/*.test.mjs` (enterprise-admin mini program) | 90 tests passed |
| `pnpm --dir sdkwork-iam/apps/sdkwork-iam-mini-program typecheck` | passed |
| `node scripts/build-runtime.mjs` (IAM mini program) | bundle built; `src/runtime/iam-app.js` regenerated |

## Residual gaps

- `@sdkwork/iam-mp-auth` currently exports route/i18n/service scaffolding and no
  login UI. The IAM mini-program application has policy-aware login pages, but
  the reusable `@sdkwork/iam-mp-auth` package still has no login UI; extracting
  those pages into the reusable package remains a platform gap. The IAM
  mini-program registration page now offers enterprise registration when the
  policy allows it and login/register expose a route-level `accountType` lock,
  but the pages still use channel conditionals rather than extracted channel
  components or dedicated `@sdkwork/iam-mp-auth-*` packages.
- PC/H5/Flutter now expose fixed-channel entrypoints, but the H5/Flutter
  entrypoints still reuse their host screen kernel (locking the channel with
  `fixedAccountType` and intersecting with server policy) rather than being
  fully independent implementations like the PC wrappers; the mini program
  uses route-level fixed-channel entrypoints over page-level policy branching.
- Flutter static analysis/tests were not run because the Dart/Flutter toolchain is
  not installed in this environment; the Dart changes were kept type-consistent
  with the existing controller signatures.
- The enterprise-admin Flutter shell now has an application-level forgot-password
  flow backed by the generated IAM password-reset operations and regenerated
  en-US/zh-CN catalog fragments. It still has no application-level registration
  flow; the B-end console keeps registration disabled by product scope, while
  the shared IAM Flutter screens provide personal/enterprise registration for
  C-end use. The i18n generator wrote the catalogs but its final `dart format`
  step could not run because the Dart toolchain is absent.
- The full `@sdkwork/iam-contracts` test suite has one pre-existing
  `runtime-entrypoint.standard` failure: native Node import of the package root
  reaches `@sdkwork/utils`, whose index imports `httpApi.js` without a matching
  emitted `.js` file. The policy-specific contracts tests (10) pass and the
  package typecheck passes. Browser/H5 production builds were not run in this
  environment; verification covered typechecks, service/page tests, the IAM
  mini-program bundle build, and repository contract tests.
- The repository's package-local run of the large `auth.page.test.tsx` file
  requires the workspace Vitest setup files (jest-dom) and was not used as the
  acceptance runner; the new account-scope render tests and the auth service
  tests were run directly. The repository `check:iam-client-parity` gate has a
  pre-existing failure for a missing
  `organization-selection-dialog.tsx` evidence file, and
  `check-repository-docs-standard.mjs` reports pre-existing IAM tech-shard
  naming/link issues unrelated to this change.
- IAM mini-program `node --test tests/*.test.mjs` currently has pre-existing
  failures: the committed `src/runtime/runtime-env.js` profile/token differs from
  the materialized `config/mini-program/runtime-env.standalone.development.json`,
  and `sdkwork-iam-mp-enterprise-certification` lacks its
  `specs/component.spec.json`. Neither failure is caused by this change; the
  typecheck and runtime bundle build passed. The regenerated runtime env side
  effect from the build was restored so this change does not carry an unrelated
  OEM/profile switch.
- Operators must still save the per-application policy row for every served
  tenant and probe the real login endpoint per mode. The client can now reflect
  the server policy, but it cannot create or repair the server row.
