# Review — Enterprise Admin IAM Login Integration

Status: normative integration record
Owner: sdkwork-enterprise-admin (PC surface) with owning module `sdkwork-iam`
Date: 2026-12-02
Specs: `../../../sdkwork-specs/IAM_LOGIN_INTEGRATION_SPEC.md`,
`../../../sdkwork-specs/IAM_SPEC.md`, `../../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`,
`../../../sdkwork-specs/TEST_SPEC.md`

## 1. Purpose and scope

This review records the audit of the PC application's IAM login, registration and session
integration against `IAM_LOGIN_INTEGRATION_SPEC.md` v1.1, the P0 defect that audit found, and the
repair with its regression guard.

Audited surface: `apps/sdkwork-enterprise-admin-pc` — composition, `AuthGate`, session store,
console clients, tests. The H5, mini-program and Flutter surfaces were only spot-checked; their
remaining gaps stay open in section 5.

Policy decision recorded by this change: **the console keeps organization-only login**. The
organization gate remains the single `requiredLoginScope` check in `sdkwork-iam`'s
`iam-service` (`handleSession`), which rejects a TENANT session before any commit.

## 2. Defect (P0)

The application moved the organization policy into its session-bridge `commitSession`, which
receives the canonical runtime's **token-only intermediate commit**:

1. `iam-service` `handleSession` validates `requiredLoginScope`, then awaits `commitSession`:
   `sdkwork-iam/apps/sdkwork-iam-common/packages/sdkwork-iam-service/src/index.ts:1030-1035`.
2. `createIamRuntime` persists tokens first and AppContext second:
   `sdkwork-iam/apps/sdkwork-iam-common/packages/sdkwork-iam-runtime/src/index.ts:203-209`.
3. The session bridge strips `context`, `sessionId` and `user` from that token-only session before
   calling the application committer:
   `sdkwork-iam/apps/sdkwork-iam-pc/packages/sdkwork-auth-runtime-pc-react/src/appbasePcAuthSessionBridge.ts:42-53,102-117`.
4. The application asserted `ORGANIZATION` on the missing context, which resolves to `TENANT`:
   `sdkwork-iam/apps/sdkwork-iam-common/packages/sdkwork-iam-contracts/src/login-context.ts:33-65`.

The assertion threw `iam_organization_login_required` and cleared storage on every commit, so
password, verification-code, OAuth, registration, context continuation, refresh and
current-session restore all failed. `getCurrentSession` converts that failure into anonymous
state, so a reload could never restore an authenticated session. The 19 auth tests passed because
none of them drove the real runtime commit path; `tests/authSession.test.ts` encoded the wrong
assertion as expected behavior.

## 3. Repair

`apps/sdkwork-enterprise-admin-pc/src/composition/authSession.ts`:

- `commitSession` and `readSession` now enforce `ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE` only for a
  **complete** session (`context !== undefined`). A token-only commit/restore is not a policy
  violation; a stray complete TENANT session is still rejected and cleared, so the guard remains
  defense-in-depth without blocking the canonical sequence.
- No change to the service-layer `requiredLoginScope`; organization-only login is unchanged.

## 4. Regression guard and evidence

- `tests/iamSessionRuntime.integration.test.ts` drives the real
  `createSdkworkAppbasePcAuthRuntime` → `iam-service` → `iam-runtime` → `appbasePcAuthSessionBridge`
  → application store chain against a real generated `@sdkwork/iam-app-sdk` client with stubbed
  session resources. It asserts:
  - organization login commits tokens **and** AppContext;
  - registration commits through the same bridge;
  - current-session restore keeps the stored refresh token;
  - a TENANT session is rejected by the service gate and persists nothing.
- `tests/authSession.test.ts` adds the token-only intermediate commit case.

Evidence (2026-12-02):

| Check | Command | Result |
| --- | --- | --- |
| Regression guard fails without the fix | `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run tests/authSession.test.ts tests/iamSessionRuntime.integration.test.ts` (assertions restored temporarily) | 6 failed |
| Session suites with the fix | same command | 17 passed (11 store + 6 runtime) |
| Application suite | `pnpm --dir apps/sdkwork-enterprise-admin-pc test` | 35 files / 360 tests passed |
| Application typecheck | `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | own=0 |
| Repository contract | `node --test tests/repository-contract.test.mjs` | 38 passed |
| PC production build | `pnpm --dir apps/sdkwork-enterprise-admin-pc build:prod:cloud` | PASS → `dist/cloud/prod/` |

The runtime integration suite also covers the multi-organization login-context protocol (a
challenge is returned without committing anything; the continuation commits the session) and
refresh rotation (tokens rotate, the stored refresh token survives).

## 5. Residual risks (not closed by this change)

1. **Session recovery (§5.2) is still missing.** All console SDK clients attach the
   `sessionAuth` boundary, but a `401` only clears the session and redirects
   (`handleSdkworkSessionAuthUnauthorizedError.ts:92-133`); there is no single-flight refresh,
   safe-read replay, mutation guard, or realtime pause, and the error-code table omits platform
   code `40101`. This belongs to `sdkwork-iam` and affects every consumer; it needs its own change
   and review.
2. **H5 forks the login-context sentinel.** `apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-core/src/session/loginContext.ts:47-50`
   re-implements organization id `"0"` handling instead of consuming `@sdkwork/iam-contracts`.
3. **Token-only window.** Between the two commits the session is persisted without AppContext. A
   failure in the context step clears the store; a reload in that window bootstraps anonymous and
   revalidates through `sessions.current.retrieve`.

## 6. Cross-surface findings (2026-12-02 follow-up)

1. **H5 login-context de-fork is blocked, not done.** `@sdkwork/iam-contracts` owns the platform
   organization sentinel, and §5.1 requires H5 to consume it. Importing it was attempted and
   reverted: the package transitively imports `@sdkwork/utils`, whose TypeScript uses parameter
   properties, and `node --test` in the H5 app fails at module load with
   `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` under Node's strip-only loader. A full delegation would
   also regress a tested behavior: the H5 normalizer accepts numeric organization ids
   (`id: 42` → `"42"`) and unwraps `data`/`session`/`item` envelopes, while the shared normalizer
   accepts neither. Closing this needs either a Node-loadable `@sdkwork/iam-contracts` /
   `@sdkwork/utils` build or an H5 test-runner migration, plus numeric-id support upstream. The
   local function carries a `TODO(iam-contracts)` marker until then.
2. **Runbook env prefix is canonical, not local.** `docs/runbooks/access-token-initialization.md`
   documents `SDKWORK_IAM_BOOTSTRAP_OPERATOR_*`, which `IAM_LOGIN_INTEGRATION_SPEC` §7.1 lists as
   a forbidden bootstrap prefix. Those names are the documented input of the canonical
   `../sdkwork-specs/tools/bootstrap-credentials.mjs`, so renaming them here would desync the
   runbook from the tool. The fix belongs to that tool and spec, not this repository.
3. **`pnpm check` is red for a pre-existing script, not for this change.**
   `check-pnpm-script-standard.mjs` rejects the root and PC `dev:birdcoder` scripts
   (`"birdcoder" is not a standard dev runtime target`). `package.json` is unmodified by this
   change (`git status`), so the failure predates it; resolving it is a standards-versus-OEM
   decision about the BirdCoder dev shortcut.

## 7. Human review

Auth/session behavior requires human review per `AGENTS.md` "Human Review Rules". This record is
the evidence for that review. The change is not committed until the reviewer asks for it.
