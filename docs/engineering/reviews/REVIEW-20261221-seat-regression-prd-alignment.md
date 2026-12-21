# Review — seat-management regression and PRD alignment

- Status: implemented this round
- Date: `2026-12-21`
- Owner: `sdkwork-enterprise-admin` PC surface, `sdkwork-enterprise-admin-pc-admin-subscription`
- Business baseline: `docs/product/prd/PRD-workbuddy-seat-management.md` (FR-01, FR-03, FR-06, FR-07, FR-09, FR-13, FR-14, FR-15)
- Prior rounds: `REVIEW-20261218-workbuddy-seat-alignment.md`, `REVIEW-20261220-seat-page-layout.md`

## 1. Scope

Regression audit of the commercial `/seats` surface (`TeamSeatsPage`), its seat picker,
blacklist, policy/unmet filter, release and shrink flows, plus the shared team-subscription
renew/upgrade copy rendered by `TeamSubscriptionPage`. The route was confirmed to mount the
commercial `TeamSeatsPage`; the older IAM seat view is not on this route. No service port,
generated SDK operation, backend contract, or page ownership changed.

## 2. Findings and fixes

| PRD / scenario | Defect found | Fix and regression coverage |
| --- | --- | --- |
| FR-03, AC-20: an existing seat holder only gets a `DIRECT` claim; capacity is not consumed twice | The full-scope assign picker excluded every occupied seat, and the Assign entry was disabled whenever `available <= 0`. This made it impossible for a full-scope manager to add a direct source to a login- or policy-supported member, including the PRD's login-then-direct scenario. | `SeatMemberPickerDialog` now loads the complete occupied set, keeps occupied members visible, labels them as already seated, and offers **Add direct source**. At zero free capacity, new members are disabled while occupied members remain eligible. The success toast distinguishes a new seat from a direct-source addition. The backend already treated repeat assign as idempotent and allowed existing grants at capacity. Tests cover cross-page occupied members, the pending occupied walk, and full capacity. |
| FR-09: blacklist immediately blocks future grants | Blacklist add/remove inherited the active-only assignment gate, so an expired subscription, unavailable/unknown Credits, or an allocation anomaly disabled blacklist mutations even though the owning service only requires the bound subscription and the operation is protective. | `canMutateBlacklist` no longer inherits the new-occupancy gate. Blacklist add, single remove, bulk remove and dialog controls remain available with a bound subscription; assignment/login remain fail-closed. The expired and service-availability notices state that eligible releases and blacklist management remain available. Tests verify restricted blacklist add while service availability is `unavailable` and while the term is expired. |
| FR-07, AC-18: bulk release reports per-item success/skipped/failed | Next/Previous cleared the cross-page selection snapshot, so the documented cross-page bulk-release command could never be assembled through the pagination UI. | Pagination now preserves `selectedSeats`; filter changes and mutations still invalidate the snapshot. A regression test selects Alice on page 1, moves to page 2, selects Bob, and confirms one command with both user IDs. |
| FR-13, AC-13: shrink floor includes occupied seats; shrink is unavailable when all seats are occupied | The shrink entry stayed enabled when `seatsUsed >= seatsPurchased`, and the dialog accepted a target below the occupied count before sending it to the server. The server correctly rejected it, but the client presented an avoidable invalid command. | The page blocks the entry when all purchased seats are occupied, with a visible reason. The dialog validates `target >= occupiedSeats` before the impact-review step; the server remains authoritative for the plan/term minimum floor. Tests cover the blocked entry and the below-occupied validation. |
| FR-01, AC-23: total seats 0 shows N/A and never emits invalid progress semantics | With `total = 0` the summary still rendered `role="progressbar"` with `aria-valuemax="0"` and a nonzero `aria-valuenow` in an over-capacity anomaly. | `TeamSeatSummary` renders an aria-hidden decorative bar when total is not positive and clamps the exposed value to the positive total. The zero-total test asserts that no progressbar role is emitted while the N/A fact remains visible. |
| FR-09 scoped blacklist UX | The restricted blacklist view has only `userId` in the owning read model, but its search placeholder promised name, phone and email search. | Restricted callers now see **Search user ID**; full-organization callers keep the identity search placeholder. The table still uses the scoped member fallback rather than loading out-of-scope identities. |
| FR-04/FR-05 unmet filter | After an automatic policy changed to login allocation (or was deleted), the unmet-policy filter retained a stale ID and could show an empty result for a policy no longer in the selector. | The page resets the filter to all automatic policies when the selected policy is no longer an automatic policy. A stateful test changes the allocation type and asserts the reset. |
| Shared subscription renew/upgrade UX | Nine shared team-surface translation keys (`manage_plan`, `plan_title`, `renew_seats`, `renew_hint`, `upgrade_plan`, `upgrade_hint`, `downgrade_hint`, `upgrade_seats_below_min`, `change_success`) were absent from both console catalogs, so en-US rendered Chinese fallback copy. | Added explicit zh-CN and en-US copy, added an i18n regression test for the required keys and placeholders, and updated the renewal UI test to assert the English labels. |
| Test harness | The package-local Vitest config omitted the app-root setup file, so toast assertions failed when running the package script even though the app-root suite passed. | The package config now uses the shared app setup file (toast viewport and browser shims). Package and app-root suites now agree. |

## 3. Verification evidence

All commands were run from the repository root on 2026-12-21.

| Command | Result |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription typecheck` | `own=0`, external sibling errors `122` |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | 25 projects, `own=0`, external sibling errors `459` |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test` | Node tests `41/41`; Vitest `57/57` across 3 files |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc test` | Node tests `799/799`; Vitest `62/62` files, `820/820` cases |
| `node --test tests/repository-contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/repository-contract.test.mjs apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs apps/sdkwork-enterprise-admin-pc/tests/commerceListLayout.contract.test.mjs` | `47/47` passed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc build:prod:cloud -- --oem-domain sdkwork.com` | PASS; production cloud bundle built, including `TeamSeatsPage` |
| `node .tmp/seat-audit-verify.mjs` | PASS: one page scroll container at 1600×900 and 1366×768; 19 occupied-member direct-source actions in both zh-CN and en-US; English dialog has no Chinese UI fallback; browser errors `[]` |

Browser evidence images are local-only under `.tmp/seat-shots-audit/` (not release artifacts).

## 4. Residual scope

- FR-16 asynchronous bulk jobs, progress and result download remain the explicit P1/post-GA
  enhancement already recorded in the prior review. Synchronous bounded bulk release (up to 200
  seats) returns per-item results and reuses a stable idempotency key on retry.
- FR-17/FR-18 adjacent-product and external API integrations remain outside the adopted P0 scope.
- The optional blacklist CSV is generated from the scoped blacklist read and is gated by the
  independent export capability. Assigned-roster export and its audit remain on the owning
  `teamSeats.export` contract; no new owning blacklist-export API was invented here.
- External sibling-repository type errors are reported by the shared typecheck gate but are owned
  by those repositories and are not introduced by this console change.
- One concurrent full-suite run hit a timing-sensitive failure in the unrelated
  `tests/auth.login.interaction.test.tsx` form-retention assertion. The isolated rerun passed and
  the next full run passed `820/820`; the seat suites were green in every run. This is recorded as
  an existing test-flake observation, not a seat regression.

Within the adopted console seat scope, this round found no remaining P0/P1 defect in the audited
flows. The browser and test evidence above supersede the earlier round's verification counts.

## 5. Round 2 follow-up (2026-12-21)

The repeated independent audit round closed two further issues:

| Area | Defect found | Fix and coverage |
| --- | --- | --- |
| FR-01 / AC-01 restricted overview truth | The restricted summary computed its progress bar from `inScopeSeatsUsed / (inScopeSeatsUsed + organizationSeatsAvailable)`, producing 33% in the fixture while the adjacent server-returned utilization fact said 40% (`seatsUsed / seatsPurchased`). | The bar now uses the owning overview's `utilization` and `seatsUsed`/`seatsPurchased`, so the bar, progressbar semantics and utilization fact agree. The restricted capacity sentence still shows only scope-assigned and organization-wide remaining. The restricted test asserts `aria-valuenow=2`, `aria-valuemax=5` and a 40% bar. |
| FR-15 audit completeness | The seat change-log table displayed time, action, outcome, member, actor ID, reason and batch, but hid the returned `actorType`, `actorRole`, `actorScope`, `subscriptionId` and the before/after `detail` payload. | Each audit row now has a **View details** action opening a drawer with the full actor/scope/subscription fields and a safe pretty-printed `detail` block, plus an explicit empty-detail state. Tests cover both an empty detail and a populated before/after detail. |

The general administrator log surface remains the searchable/exportable admin-log surface;
`teamSeatAudit.list` itself exposes only `page` and `page_size`, so this round did not invent a
client-side search or export over a server-paginated audit contract. The seat change-log drawer
now exposes every field that the owning contract actually returns.

Round-2 verification:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test` passed: Node `41/41`,
  Vitest `58/58` across 3 files. The seat UI suite now has `49/49` cases.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc test` passed: Node `799/799`; Vitest `62/62`
  files and `821/821` cases. Earlier runs during concurrent sibling installs hit transient
  `react-hook-form`/`qrcode` resolution failures in `sdkwork-payment`; after repairing the broken
  generated junctions in that external pnpm store, the full run was green. The seat suites were
  green in every run where the sibling store loaded.
- Typechecks report `own=0`: the package gate had `external=138` and the full PC gate `external=491`
  at the final run. Those diagnostics are in federated sibling packages after their shared UI
  dependency/type updates, not in this repository.
- The guarded bundle build was re-run with `--skip-typecheck` because the full `tsc` step currently
  fails in the sibling order/promotion/membership packages on the same external UI type change. The
  Vite production cloud bundle passed. The normal guarded build had passed before that external
  dependency change.
- Browser checks passed at 1600×900 and 1366×768: one page scroll container, occupied-member direct
  source actions, audit detail showing `beforeSeats`/`afterSeats`, restricted progressbar
  `19/110`, no English fallback UI, and browser errors `[]`.

## 6. Round 3 follow-up (2026-12-21)

The third pass closed three more issues:

| Area | Defect found | Fix and coverage |
| --- | --- | --- |
| FR-04/FR-05/FR-14 policy configuration gate | Policy create, allocation change and save reused the new-occupancy gate, so unavailable/unknown service availability disabled policy configuration even though the owning service allows policy writes while the term is usable and only blocks allocation. | Policy writes now use `canConfigurePolicies` (active/allocatable term plus the server `canManagePolicies` flag) without the assignment availability/anomaly gate. Assignment and login remain fail-closed. The service-availability notice states that policy configuration remains available, and a full-scope test asserts Create/Change/Save are enabled while Assign is disabled. |
| FR-07/AC-18 bulk release idempotency | A failed bulk command kept its idempotency key even after filters or a page-size change invalidated the selection snapshot; rebuilding the same selection could reuse a key belonging to an invalidated snapshot. | `refresh`, seat-filter apply/reset and page-size changes now clear `bulkKeyRef` along with the selection. A failed request still reuses its key while the dialog stays open; a new test covers a filter-invalidated snapshot producing a new key. |
| AC-23 accessibility | Over-capacity progressbars clamped `aria-valuenow` to the total but did not expose the real occupied count to assistive technology. | `aria-valuetext` now exposes `used / total`; the restricted test asserts `2 / 5`, and zero-total still emits no progressbar role. |

Final round-3 verification:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test`: Node `41/41`, Vitest
  `60/60`; the seat UI suite has `51/51` cases.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc test`: Node `799/799`; Vitest `62/62` files and
  `823/823` cases.
- Contract gates: `47/47`.
- Typechecks: `own=0` (package external `138`, full PC external `491`).
- Vite production cloud bundle: PASS with `--skip-typecheck`; the guarded `tsc` step still reports
  the external sibling shared-UI type errors described above.
- Browser regression: PASS at 1600×900 and 1366×768; single page scroll container, occupied-member
  direct-source actions, audit detail, restricted progressbar `19/110`, no English fallback, and
  browser errors `[]`.

## 8. Round 5 follow-up (2026-12-21)

The fifth pass audited the subscription page's seat-permission integration and closed one
commercial availability defect:

| Area | Defect found | Fix and coverage |
| --- | --- | --- |
| FR-11 subscription-page seat permission boundary | `TeamSubscriptionPage` set `includeSeatRoster` to `read || manage`. A manage-only session therefore attempted `listSeatAssignments`/roster reads without seat read permission; the shared surface propagated the 403 and the whole subscription page failed instead of rendering billing actions. | `includeSeatRoster` is now gated by seat read only. A manage-only session keeps subscription/billing controls but never calls seat assignment or roster APIs. Added a regression test with throwing roster/seat-read mocks asserting `Renew / upgrade` still renders and neither seat read is called. |

Final round-5 verification:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test`: Node `41/41`, Vitest
  `62/62`; the seat UI suite has `53/53` cases.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc test`: Node `799/799`; Vitest `62/62` files and
  `825/825` cases.
- Contract gates: `47/47`.
- Typechecks: `own=0` (package external `138`, full PC external `491`).
- Vite production cloud bundle: PASS with `--skip-typecheck`; external sibling guarded `tsc`
  errors remain as described above.
- Browser regression: PASS at 1600×900 and 1366×768; single page scroll container, occupied-member
  direct-source actions, audit detail, restricted progressbar `19/110`, no English fallback, and
  browser errors `[]`.

## 7. Round 4 follow-up (2026-12-21)

The fourth pass closed the remaining export/snapshot consistency issue and hardened input limits:

| Area | Defect found | Fix and coverage |
| --- | --- | --- |
| FR-12 export result truth | After a successful export, changing search/source/state filters left the old CSV result and **Download CSV** action visible, so an operator could download a file that no longer matched the displayed filters. An in-flight response for the old filters could also overwrite the new snapshot. | Export filter changes now increment a request generation, clear the old result/error, and ignore stale in-flight responses. A test exports with one snapshot, changes the search filter and asserts the old result and download action disappear. |
| FR-02/FR-03 backend input limits | Search inputs allowed more than the owning API's 128-character `q` limit, producing generic server validation failures on long pastes. | Seat roster search, export search and assign-picker search now cap input at 128 characters. |
| AC-23 / FR-13 malformed numeric payloads | The shrink dialog and full-scope capacity sentence used raw optional `seatsUsed`/`seatsPurchased` values; a malformed overview could reach `BigInt(NaN)` or render an undefined total. | Shrink inputs and capacity sentence now use safe zero fallbacks; valid server values are unchanged. |

Final round-4 verification:

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test`: Node `41/41`, Vitest
  `61/61`; the seat UI suite has `52/52` cases.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc test`: Node `799/799`; Vitest `62/62` files and
  `824/824` cases.
- Contract gates: `47/47`.
- Typechecks: `own=0` (package external `138`, full PC external `491`).
- Vite production cloud bundle: PASS with `--skip-typecheck`; the external sibling guarded `tsc`
  errors remain as described above.
- Browser regression: PASS at 1600×900 and 1366×768; single page scroll container, occupied-member
  direct-source actions, audit detail, restricted progressbar `19/110`, no English fallback, and
  browser errors `[]`.
