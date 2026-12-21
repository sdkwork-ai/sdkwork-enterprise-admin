# Enterprise Admin dual login-scope (ORGANIZATION + TENANT) regression

Date: 2026-12-21

## Authority and scope

Read the repository `AGENTS.md`, `../sdkwork-specs/SOUL.md`, `API_SPEC.md` §10.4–10.6
(including §10.4.1 and §10.4.2), `IAM_SPEC.md` §5.1, `FRONTEND_SPEC.md` §6,
`IAM_LOGIN_INTEGRATION_SPEC.md`, and the enterprise console page → module matrix.

This round covers the four `apps/` surfaces (PC, H5, mini program, Flutter) and the
console capability ports whose previous behavior assumed an organization-only login.
The application login policy is switched from `ORGANIZATION`-only to both channels
(`BOTH`): `requiredLoginScope` is removed from `specs/components.selected.json` and
from every surface `config/components/iam.json`. The server remains the authority for
the resolved `(tenant_id, organization_id)` lane: `TENANT` binds sentinel `0`,
`ORGANIZATION` binds its verified positive organization. Clients never decode a JWT,
pick an organization, or send their own tenant/organization as ambient request context.

Previously completed rounds already covered PC authentication acceptance and the
`/connectors`, `/skills`, `/plugins`, `/knowledge-bases`, `/experts` capability paths;
this round completes the remaining PC surfaces and all four login/session flows.

## Console changes (PC)

- `src/composition/authSession.ts`, `src/composition/enterpriseAdminAuth.ts`,
  `src/auth/EnterpriseAdminAuthRoot.tsx`: both `TENANT` and `ORGANIZATION` complete
  sessions are accepted and persisted; the login surface offers both account types;
  `EnterpriseAdminAccount` now carries the server-projected `loginScope`. A TENANT
  session has `organization: null` and does not call the organization reader.
- `src/EnterpriseAdminConsole.tsx`: composition is built for both scopes with the
  server-projected organization id (`'0'` for TENANT). Organization-bound pages render
  an honest organization-login-required state for TENANT sessions instead of querying
  with a sentinel target or presenting an empty success: `overview`, `accounts`,
  `seats`, `subscription`, `app-center`, and the organization-scoped settings pages
  (`account-visibility`, `client-customization`, `client-landing`, `client-assistant`,
  `client-sharing`, `client-packaging`, `client-features`, `security`,
  `client-security`, `company-info`, `proxy`, `network`, `metering`).
- `src/composition/enterpriseAdminRuntime.ts`: for a TENANT session the console does
  not compose the organization-bound ports (`teamSubscriptionPort`, `overviewService`);
  `organizationPort` is a typed rejecting port (`ORGANIZATION_LOGIN_REQUIRED`) so the
  role drawer's department lookup fails closed; the IAM commerce service receives no
  organization target for TENANT. `iamService` and `usageService` already handle `'0'`.
- `packages/sdkwork-enterprise-admin-pc-shell`: `UnavailablePage` gained the
  `organization-required` reason; `EnterpriseAdminApp` gained
  `organizationRequiredPages`; `consoleErrors` maps `ORGANIZATION_LOGIN_REQUIRED` to
  localized copy in en-US and zh-CN.
- `/roles`: the role list and uniqueness probe use `organizationScope: 'system'` for a
  TENANT session and `'current_organization'` for an ORGANIZATION session. The
  role-binding drawer omits `organization_membership` principal kinds for TENANT,
  defaults to a `user` principal and tenant scope, and keeps the existing
  organization-pinned behavior for ORGANIZATION sessions.
- Error mapping: `enterpriseAdminIamService`, `enterpriseAdminSettingsService`,
  `enterpriseAdminOverviewService`, and `enterpriseAdminAppCenterService` map HTTP
  `40304` / `organization_context_required` / `iam_organization_login_required` to
  `ORGANIZATION_LOGIN_REQUIRED` before the generic forbidden branch; pages render the
  localized organization-login-required copy.

## H5, mini program, Flutter

- H5 (`packages/sdkwork-enterprise-admin-h5-core/src/session/session.ts`): sessions of
  either scope are normalized and validated with coherence checks (ORGANIZATION needs
  a positive organization; TENANT keeps `0` or absent); `login(account, password,
  loginScope)` sends the explicit scope; `continueWithPersonal()` completes a
  login-context challenge with `loginScope: 'TENANT'`; restore accepts both scopes.
  The login page offers an account-type choice and a personal continuation option.
- Mini program (`packages/sdkwork-enterprise-admin-mp-core/src/session/session.ts`):
  the same dual-scope validation, explicit login scope, `continuePersonalLogin()`, and
  a login-page account-type choice plus personal continuation. `requiredLoginScope` is
  no longer passed from bootstrap.
- Flutter (`..._core/lib/src/session/session_credentials.dart`, `iam_session_port.dart`,
  `iam_session_adapter.dart`, `session_service.dart`): credentials accept coherent
  `TENANT` (`organizationId == '0'`) and `ORGANIZATION` sessions; login carries the
  selected scope; `continueWithPersonal` continues a challenge with the personal lane;
  the login page adds an account-type selector and the selection page a personal
  continuation; i18n fragments were regenerated.

## Verification evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | exit 0, 25 projects, **own=0** |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/authSession.test.ts tests/iamSessionRuntime.integration.test.ts tests/auth.integration.test.tsx tests/authorizationRefresh.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/enterpriseAdminIamService.test.mjs` | **5 files, 92 tests passed** |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/pageRenderers.contract.test.tsx packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx` | **2 files, 75 tests passed** (includes new TENANT role-scope and organization-required page cases) |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run --reporter=dot` | **62 files, 838 tests passed** |
| `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/tests/*.test.mjs` | **60 passed, 0 failed** |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc exec node --test tests/*.test.mjs packages/*/tests/*.test.mjs` | **805 passed, 1 failed** — the failure is the pre-existing `tableAdaptive.contract.test.mjs` `ea-audit-logs-table 960px` check introduced by `bd5077d`; neither that stylesheet nor its test is modified in this round |
| `node --test tests/repository-contract.test.mjs` | **41 passed, 0 failed** (dual-scope IAM configuration contract) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | exit 0, **own=0** |
| `node --test packages/*/tests/*.test.mjs tests/*.test.mjs` (H5) | **92 passed, 0 failed** |
| `pnpm --dir apps/sdkwork-enterprise-admin-mini-program typecheck` | exit 0 |
| `node --test tests/*.test.mjs packages/*/tests/*.test.mjs` (mini program) | **87 passed, 0 failed** |
| Flutter `dart`/`flutter` toolchain | Not installed in this Windows environment; the i18n generator wrote the generated catalogs and failed only when invoking `dart format`. `flutter analyze`/`flutter test` were therefore not run; Dart sources were updated consistently and test fakes implement the new port method. |

## Residual risk

- Flutter static analysis/tests remain unverified in this environment until a Dart SDK is
  available (`dart format`, `flutter analyze`, `flutter test`).
- Full PC Vitest suite: `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run
  --reporter=dot` → **62 files, 838 tests passed**.
- Pages whose owning backend contract is not organization-bound keep working under
  TENANT with the server-resolved sentinel `0`; any owning-module `40304` responses are
  surfaced honestly through the typed organization-login-required state rather than an
  empty success.
