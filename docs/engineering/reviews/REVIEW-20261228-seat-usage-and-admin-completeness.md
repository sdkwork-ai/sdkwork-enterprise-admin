# Review — Seat usage attribution and admin seat capability completeness

- Date: `2026-12-28`
- Scope: `sdkwork-enterprise-admin` PC console, `sdkwork-cloudrouter` admin console and summary API, `sdkwork-membership` admin seat API/SDK.
- Trigger: production `sdkwork-api-cloud-gateway` log analysis after a local `GET /backend/v3/api/system/records/summary` 400 (`validation.common.field.required`, `seat_id or membership_seat_assignment_id is required`, traceId `545385b3-4722-4a82-adb1-a19aea14c5eb`).

## 1. Production log analysis

Inspected `/opt/deploy/sdkwork-api-cloud-gateway` production container `sdkwork-api-cloud-gateway-production-i1-gateway-1`
(image `registry.sdkwork.com/apps/sdkwork-api-cloud-gateway:0.1.289`) over 2026-12-27T16:50Z..17:10Z.

| Event | Count | Origin | Finding |
| --- | --- | --- | --- |
| `GET /backend/v3/api/system/records/summary` 400 `seat_id or membership_seat_assignment_id is required` | 6 | `http://127.0.0.1:4173` | The local enterprise-admin Vite process had been running since 2026-12-24 and was serving a stale pre-bundled `@sdkwork/cloudrouter-backend-sdk` that predates the `membership_seat_assignment_id` query parameter, so the current client validation passed and the generated SDK silently dropped the new query field. Backend contract is correct. Restarting Vite with the new linked-SDK fingerprint fixes the local host. |
| `POST /app/v3/api/auth/sessions/login_context_selection` 400 `organization id is required for organization login` | 3 | `https://platform.birdcoder.com` | Production CloudRouter PC frontend predates `efadd9061` (preserve declared target selectors in SDK transport) and still stripped the selected organization from the continuation body. The owning fix is committed in `sdkwork-cloudrouter`; the production web bundle needs redeployment. |
| `GET /app/v3/api/updates/config` 400 `Malformed request` | 1 | — | Client query shape mismatch, isolated and unrelated to seats. |
| `HEAD /` 405 non-JSON warning | 1 | — | Probe against a JSON-only route; harmless. |
| `ERROR sdkwork_cloudrouter_edge_runtime::runtime` | 1 | — | `SDKWORK_CLOUDROUTER_PROVIDER_RATE_LIMIT_ESTIMATED_INSTANCE_COUNT` is not configured on a production-like deployment; Redis-degraded quotas can be over-admitted by replica count. Deployment configuration warning, not an application bug. |
| `deploy_app_cache` warning | 84 | — | Deploy invalidation listener idle-timeout reconnect loop; non-blocking warning noise. |
| `inventory` demo order sweep | 23 | — | Pre-existing `demo-order-1` reserved inventory inconsistency; unrelated. |

## 2. Changes landed

### Enterprise Admin (`sdkwork-enterprise-admin`)

- `TeamSeatsPage` now normalizes each membership row's `assignmentId` and never calls the CloudRouter summary endpoint when a legacy/partial row has no assignment id; that row renders the existing honest `用量获取失败` / `Usage unavailable` state while other rows continue loading.
- `SeatDetailDrawer` applies the same defensive guard before mounting `SeatConsumptionPanel`.
- Added a regression test proving an empty assignment id does not dispatch a usage request.

### Membership (`sdkwork-membership`)

- `AdminTeamSeatItem` now exposes `assignmentId` (matching the app `TeamSeatAssignment` contract) so the CloudRouter admin console can request per-seat usage; backend list/assign/allocate/login mappings all populate it.
- Backend OpenAPI authority, materialized SDK authority/input and canonical generated TypeScript backend SDK were regenerated; the admin schema regression test asserts `assignmentId` in both the OpenAPI schema and generated SDK type.
- Renamed the org seat-policy operation id from `teamSeatPolicy.update` to `teamSeats.policy.update`, which removes the generator namespace collision that previously hid the department-policy allocation update (`teamSeatPolicies.update`) from the backend SDK. Both operations are now generated (`teamSeats.policy.update` and `teamSeatPolicies.update`).

### CloudRouter (`sdkwork-cloudrouter`)

- Admin memberships service now parses `assignmentId` and exposes the remaining membership-admin seat capabilities through generated SDK calls:
  seat overview, seat detail/history/source claims/change log, login allocation trigger, department policy list/create/update-allocation/delete-with-disposition, unmet candidates, and member blacklist list/add/remove.
- Per-seat usage reads the CloudRouter `system.records.summary.retrieve` endpoint scoped by `membershipSeatAssignmentId`, validates non-empty visible-ASCII assignment ids before dispatch, and exposes points/request count/total tokens/unresolved count.
- `MembershipTeamSeatsPage` now shows the per-seat usage column and local per-row failure state, adds a seat detail drawer, login-allocation action, overview utilization/update/anomaly/availability strip, and tabs for Assigned members, Department policies (with unmet candidates), Member blacklist, and Audit trail.
- Service and DOM regression tests cover the new endpoints, usage query selector, detail drawer data, tabs, and policy/blacklist flows.

## 3. Verification (2026-12-28)

| Repository / command | Result |
| --- | --- |
| `sdkwork-enterprise-admin` PC `vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx` | 56/56 passed |
| `sdkwork-enterprise-admin` PC `node --test .../admin-subscription/tests/*.test.mjs .../admin-cloudrouter/tests/*.test.mjs` | 47/47 passed |
| `sdkwork-enterprise-admin` PC `typecheck-strict --scope own` (per project) | seat/subscription package `own=0` (`external=122` sibling-owned); cloudrouter package `own=0, external=0`; app wide pre-existing `admin-app-center` errors remain unrelated |
| `sdkwork-cloudrouter` PC `vitest run admin-team-seats-service.runtime.test.ts admin-team-seats-page.dom.test.tsx` | 24/24 passed (23 service + 1 DOM) |
| `sdkwork-cloudrouter` PC `tsc --noEmit -p package tsconfig` filtered to changed files | no diagnostics in `MembershipTeamSeatsPage.tsx` / `membershipsService.ts`; unrelated existing external diagnostics remain |
| `sdkwork-membership` `cargo test -p sdkwork-membership-repository-sqlx --test membership_sqlx_standard --offline` | 27/27 passed |
| `sdkwork-membership` `node scripts/materialize-membership-sdk-openapi.mjs --surface backend` + canonical SDK generator | backend OpenAPI/SDK regenerated; 44 operations; admin seat schema/SDK type include `assignmentId` and both policy update operations are generated |
| `sdkwork-cloudrouter` PC admin memberships i18n key/placeholder parity | 140/140 keys present in both en/zh with matching placeholders |

Known pre-existing/environment notes: `sdkwork-membership` static node tests retain three pre-existing failures unrelated to this change (`commerce.memberships.read` permission expectation after the seats permission split, anonymous catalog security expectation, and PC manifest envBindings expectation); membership backend generated publish script requires pnpm workspace protocol and cannot run under standalone `npm install`; production CloudRouter web bundle still needs redeployment for the already-committed login-context selector fix (`efadd9061`).
