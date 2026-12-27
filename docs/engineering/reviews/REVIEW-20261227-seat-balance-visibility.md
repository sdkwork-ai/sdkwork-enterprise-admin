# Review — seat management usage and remaining balance visibility

- Status: implemented this round
- Date: `2026-12-27`
- Owner: `sdkwork-enterprise-admin` PC surface, `sdkwork-enterprise-admin-pc-admin-subscription`
- Business baseline: `docs/product/prd/PRD-workbuddy-seat-management.md` (FR-01 seat overview truth)
- Prior rounds: `REVIEW-20261221-seat-regression-prd-alignment.md`, `REVIEW-20261220-seat-page-layout.md`

## 1. Scope

Regression audit of `/seats` (`TeamSeatsPage`) focused on making each seat pool's
used amount and remaining balance clearly visible in both full-organization and
restricted management scopes. No service port, generated SDK operation, backend
contract, or page ownership changed.

## 2. Finding and fix

| Area | Defect found | Fix and coverage |
| --- | --- | --- |
| FR-01 usage/remaining visibility | The compact overview card showed `已分配 / 共 / 剩余` only inside a 12px sentence and the utilization fact row. An operator scanning the page could not read the seat balance as labeled numbers, and there was no accessible balance group. | `TeamSeatSummary` now renders an explicit labeled balance row (`席位用量与余额` / `Seat usage and remaining balance`) with prominent numeric values. Full-organization scope shows `已购席位`, `已分配`, and `全企业剩余可分配`; restricted scope shows only `本范围已分配` and `全企业剩余可分配` (never the organization-wide used/purchased values). Values come from the existing membership `teamSeatOverview.retrieve` response. The sentence, utilization progressbar, facts and actions are unchanged. Zero-total anomalies show `0` values, `N/A` utilization and no progressbar; no `NaN` is rendered. Tests assert the labeled values in full, restricted and zero-total states. |

## 3. Per-seat usage points (follow-up)

The owner clarified that each seat must show its usage points. The membership
`TeamSeatAssignment` contract now exposes `assignmentId` (the seat assignment row
id captured by CloudRouter usage attribution), and CloudRouter
`system.records.summary.retrieve` now accepts `membership_seat_assignment_id`
(aligned with the existing `seat_id` legacy selector; at least one selector is
required). The console wires:

- roster column **已用积分 / Points used** for every visible seat row, sourced from
  the owning CloudRouter summary indexed by the row's `assignmentId`; each lookup
  is isolated so a failed row shows `用量获取失败` / `Usage unavailable` without
  hiding the roster;
- the shared `SeatConsumptionPanel` inside the seat detail drawer showing the
  exact server totals (points used, requests, tokens, costs, unattributed
  request warning) for that membership seat assignment;
- absent CloudRouter reader hides the usage column/details honestly.

Per the owning membership model, team Credits remain one organization-level
shared pool and a seat assignment row carries no per-seat wallet balance field;
the per-seat number shown is the attributed **usage points** (`points`) plus
request count, not an invented per-seat currency wallet.

## 4. Verification evidence

Commands were run from the repository root on 2026-12-27.

| Command | Result |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test` | Node tests `41/41`; Vitest `64/64` across 3 files |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-cloudrouter test` | Node tests `6/6`; Vitest `5/5` |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription typecheck` | `own=0`, external sibling errors `122` |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-cloudrouter typecheck` | `own=0`, external `0` |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | `own` seat/cloudrouter/subscription packages `0`; only pre-existing unrelated `admin-app-center` errors |
| `node --test tests/repository-contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/repository-contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs` | `42/43` passed; the single failure is pre-existing `deployment commands validate both production profiles` because the external `sdkwork-specs` deploy tooling reports `yaml package not found` (unrelated to seat files) |

Cross-repo companion changes required for per-seat usage points:
`sdkwork-membership` exposes `TeamSeatAssignment.assignmentId` (app OpenAPI +
Rust row mappings + regenerated `@sdkwork/membership-app-sdk`), and
`sdkwork-cloudrouter` accepts `membership_seat_assignment_id` on
`system.records.summary.retrieve` (Rust API/store + OpenAPI authority +
regenerated backend TypeScript SDK). Rust toolchain was not available in this
environment for cargo tests; API TypeScript/DOM tests and static checks were run.
