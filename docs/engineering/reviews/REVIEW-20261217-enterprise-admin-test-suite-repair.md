# REVIEW-20261217: Enterprise Admin test-suite repair

Date: 2026-12-17
Owner: `sdkwork-enterprise-admin`
Scope: remaining failing tests reported after the tenant/organization isolation rounds

## Fixed in owning modules

| Reported failure | Owner | Resolution |
| --- | --- | --- |
| `iam_session::tests::session_refresh_does_not_overwrite_a_newer_authorization_epoch` | `sdkwork-iam` | `cdb0437f` had dropped the compare-and-set refresh while leaving the test. Restored CAS in `refresh_session_authorization` (expected session epoch from the row, `authz_epoch IS NOT DISTINCT FROM $8`, adopt-on-zero-rows), and restored `TENANT` scope refresh. `cargo test -p sdkwork-iam-web-adapter --lib` → **448 passed, 0 failed**. |
| `commerce.marketing.read` (and `manage`) declared by promotion but absent from IAM commerce manifest | `sdkwork-iam` | Added both permissions and the `commerce.commerce_marketing` group to the canonical manifest; manifest validation passes. `sdkwork-enterprise-admin` `tests/repository-contract.test.mjs` → **41 passed, 0 failed** (part of the 740 Node tests below). |
| PostgreSQL enterprise-order regression not run | `sdkwork-iam` | Started local `.local-pg` on port 55432; `enterprise_order_cancel_postgres` 3, `enterprise_authorization_postgres` 2, `enterprise_seat_management_postgres` 8 → **13 passed, 0 failed**. |
| `SQL_LIST_AGENT` / `SQL_COUNT_AGENT` DB091 | `sdkwork-agents` | Removed the nullable organization predicate; list/count bind `organization_id = $2` with the resolved scope (`unwrap_or(0)`), in-memory matcher aligned. `check-tenant-isolation-sql.mjs` → **ok**. |

## Fixed in this console

- **Page-count drift after the 51-page navigation.** `rolesWorkspace.test.mjs` and
  `authorization.test.mjs` still assumed 49 visible pages (`suites` hidden). Updated to the
  current 51 declared / 50 visible pages, and the roles menu-preview UI test to 7 allowed
  (the OAuth official/mini-program split added one visible `iam:self` page).
- **System roles are read-only for an organization session.** The role menu-preview fixture
  used `organizationId: '0'`; it now uses an organization-owned role (`org-1`) so the
  editable-menu-policy scenario exercises the supported case, matching the read-only system
  role rule from the `/roles` round.
- **Subscription feature work in the same working tree** (added concurrently by another
  session, then made test-clean here):
  - moved `admin-subscription` copy from the flat `src/i18n.ts` into
    `src/i18n/zh-CN/enterprise/subscription/page.ts` and `src/i18n/en-US/enterprise/subscription/page.ts`
    with `src/i18n/index.ts` as the runtime façade; updated imports in the pages/components/index;
  - gave the team-seat table an `ea-team-seats-table` width family (`min-width: 780px`, on the
    shared density scale);
  - updated `enterpriseAdminConsoleClients.test.ts` for the two new app clients
    (`membershipAppClient`, `orderAppClient`: 5 app clients, 22 when both surfaces are
    configured) and `enterpriseAdminRuntime.ui.test.ts` for their nullable absence.

The last two test-fixture updates and the subscription i18n/table changes belong to the
uncommitted subscription feature work in the shared working tree; they are intentionally left
with that change rather than split into an unrelated commit.

## Final verification (current working tree)

| Command | Result |
| --- | --- |
| Enterprise-admin Node contract tests (`tests/*.test.mjs` + `packages/*/tests/*.test.mjs`) | **740 passed, 0 failed** |
| Enterprise-admin `vitest run` | **57 files, 711 passed, 0 failed** |
| `typecheck-strict --root . --scope own` | **25 projects, own=0**, external=259 |
| `cargo test -p sdkwork-iam-web-adapter --lib` | **448 passed, 0 failed, 4 ignored** |
| `cargo test -p sdkwork-routes-iam-backend-api --lib` | 124 passed, 0 failed |
| `validate-iam-module-manifests.mjs` | all modules valid |
| IAM local PostgreSQL enterprise suites | 13 passed, 0 failed |
| `check-tenant-isolation-sql.mjs --root .` (iam, agents) | ok for both |
| `cargo test -p sdkwork-intelligence-agents-service --lib` | 535 passed, 30 feature-gated Codex failures (documented below) |

## Remaining non-code items

- `sdkwork-agents`: enabling `--features codex-test` fails to compile the upstream
  `codex-network-proxy` dependency on Windows (26 platform errors); the 30 default-build
  failures are all "codex provider is not enabled in this build" feature-gate assertions. Run
  on a platform supported by that dependency/CI to include them. Not caused by the
  organization-scope change.
- 9 detached plugin submodules (`sdkwork-birdcoder2` / `sdkwork-daxuedazi` `plugins/*`) still
  carry the synchronized v3 `AGENTS.md` uncommitted. They are read-only detached checkouts;
  committing there or changing parent submodule pins is a human VCS decision.
- The team-subscription feature files are still uncommitted in the shared working tree (see
  above).
