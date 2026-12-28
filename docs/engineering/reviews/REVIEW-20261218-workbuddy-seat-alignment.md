# REVIEW-20261218: WorkBuddy seat-management alignment

- Status: implemented for the P0 seat lifecycle/billing chain; see "Round 3 delivery status" below for remaining product-decision and end-to-end release gates. Not declared commercial GA while those are open.
- Date: `2026-12-18`
- Business baseline: `docs/product/prd/PRD-workbuddy-seat-management.md`.
- Scope: enterprise-admin PC, sdkwork-membership, sdkwork-order, sdkwork-iam, sdkwork-cloudrouter.
- Supersedes the ownership wording of `REVIEW-20261217-enterprise-token-plan-subscription.md`
  where it accepted a legacy IAM application-order permission for the commercial team-seat page.

## Ownership decision

| Concern | Authority | Boundary |
| --- | --- | --- |
| Commercial WorkBuddy team subscription, purchased seat total, allocated members | `sdkwork-membership` | One team subscription is bound to one organization. Seat assignment is the only per-member commercial seat ledger. |
| Team subscription checkout, renewal, expansion order/payment snapshot | `sdkwork-order` | Order prices the licensed quantity but does not write membership seat rows or create a parallel entitlement. |
| Organization, members, departments, roles, management scope | `sdkwork-iam` | Membership asks IAM for the management-capability decision; membership does not inspect IAM role names. |
| IAM application enterprise authorization orders/seats | `sdkwork-iam` | Separate application-authorization product. It is not the commercial team-seat entitlement and must not be dual-written with membership. |
| Runtime resource admission and usage facts | `sdkwork-cloudrouter` | Must consult the commercial membership authority for team-plan access; usage attribution is evidence, not an access-control decision. |

No silent projection or dual-write between `iam_application_enterprise_order/seat` and
`membership_subscription/membership_seat_assignment` is introduced.

## PRD gap disposition

| PRD area | Starting gap | Disposition in this change |
| --- | --- | --- |
| FR-03/07/13: seat ledger scope and capacity | Renewal/upgrade UPDATE could escape id/tenant/organization scope through a bare `OR`; `flex_overflow` allowed overselling; repeated assign/release returned errors; renew/upgrade could alter licensed quantity. | membership fixes scope grouping, always enforces capacity under the subscription advisory lock, rejects enabling legacy flex policy, locks team renew/upgrade quantity and makes direct assign/release idempotent. Order locks team renew/upgrade quantity before request fingerprint, total and snapshot. |
| FR-14: expiry/renewal lifecycle | Expiry expired entitlement records but left team seat assignments active; there was no suspended state or renewal revalidation. | membership migration 0014 adds SUSPENDED. Final expiry (not grace entry) suspends ACTIVE assignments and retains seats_used/capacity. Renewal revalidates only existing SUSPENDED rows in the activation transaction (organization, active IAM member, capacity); invalid rows close, directory errors abort. Order allows an expired term in the renew/upgrade order lookup; fresh purchase is unchanged. |
| FR-11/12: role + department scope and export | IAM application-seat writes accepted read authorization on some paths; policy hierarchy validation was reversed. | IAM write paths now resolve `iam.enterprise_orders.manage` in both route and adapter, bulk-release scope is revalidated, and the SQL parameter collision in department release was fixed. Export keeps its own permission. Policy validation rejects only an ancestor same-type conflict and allows child-first/ancestor-later creation. |
| FR-01/03/04/05/09/10: multi-source claims, department policies, blacklist, login trigger | Membership exposes a simple active/revoked manual seat ledger. IAM has a richer model only for its separate application seat pool. | Not implemented for commercial team seats in this slice. This remains a P0 commercial gap; IAM application-seat policy logic is not proxy evidence that team seats satisfy it. |
| FR-13: expansion proration and shrink | Expansion is charged at the full current-term seat price; no immutable current-term unit-price snapshot is owned by membership; no shrink flow exists. | Not fabricated. Order stopped proration because membership lacks an immutable term price, authoritative period boundary and rounding basis. Renewal quantity is locked. Expansion proration and shrink remain blockers. |
| FR-14 / §4.5-4.6: Credits gate and grant sizing | Membership grants credits in its own ledger with package-period amounts; CloudRouter charges a separate Token Bank account and does not consume membership entitlements. | Not closed by this slice. Requires an owner-approved shared balance/gate contract and monthly issuance/proration rules; remain commercial blockers. |
| FR-15: usage reconciliation | CloudRouter usage attribution refers to IAM enterprise seats; commerce attribution fields are empty; commercial team usage is not linked to membership subscription/seat. | CloudRouter task adds commercial admission/context; full immutable usage reconciliation and public contract fields still need end-to-end verification. |
| §2.3: custom seat role + department data range | Membership asks IAM for a single `TEAM_SEAT_MANAGE` boolean; current directory implementation grants it only to owner/admin membership kinds. Export capability and department-scoped team-seat reads/writes are not yet modeled in that port. | Not fully implemented. IAM application-order guards are not equivalent to commercial team-seat role scope. Follow-up ownership work is required before claiming custom seat administrator support. |
| Frontend visibility | `/seats` and `/subscription` accepted legacy `iam.enterprise_orders.read` alongside membership read. | Gate now requires membership `commerce.memberships.read`; IAM application-order permission alone no longer reveals the commercial team-seat pages. This is display authorization only; service authorization remains authoritative. |

## Implemented slices

### Membership ledger

- `membership` renewal/upgrade UPDATE groups the target organization/subject predicates explicitly;
  id, tenant, subject type/id and bound state remain conjunctions.
- Team seat allocation checks capacity under the per-subscription advisory transaction lock and no
  longer exempts stored `flex_overflow`. Policy updates accept only `strict`; reads may still
  surface a legacy value.
- Team `renew` and `upgrade` keep `seats_purchased`; omitted quantity adopts the current count and a
  differing explicit quantity returns a typed validation error. `add_seats` remains the expansion
  action.
- Repeated active assignment returns the existing row without consuming a seat or adding audit;
  revoking an absent active assignment succeeds without touching another user.
- Authoritative membership OpenAPI and canonical generated app/backend SDK inputs were regenerated.
  The shared PC policy panel was changed to submit only `strict` while still reading legacy values.

### Order pricing lock

- Order resolves the buyer organization's current licensed count before request fingerprint,
  purchase-intent key, total, snapshot and amount breakdown, for both `renew` and `upgrade`.
- Omitted team quantity adopts that count; explicit mismatch is rejected; missing current team
  subscription is a validation error rather than a silent default to one.
- `add_seats` full-term pricing is unchanged. No remaining-period price is derived from mutable
  catalog data.

### Membership lifecycle

- Forward migration `0014_membership_team_seat_suspension` allows `active/suspended/revoked`;
  active+suspended partial unique indexes keep a suspended row occupying its member/seat slot;
  audit actions add suspend/restore.
- The final expiry sweep (after grace) moves ACTIVE team assignments to SUSPENDED in the same
  transaction, retains the row and `seats_used`, and records per-row audit. Grace entry does not
  suspend.
- Seat list/overview resolve the latest bound/unbound team subscription regardless of status, show
  suspended seats as occupied, and expose optional `state`. Release closes a suspended row once,
  decrements used seats once and is idempotent; refund cancellation closes suspended rows too.
- Renewal/activation locks the retained suspended rows and restores only those passing bound
  organization, IAM active-member and capacity checks. Invalid rows are closed with reason;
  directory failure rolls back; no new seat or pending candidate is consumed.
- Paid renewal/upgrade fulfillment adopts the live `seats_purchased` and never rewrites the seat
  total; an add_seats between order creation and payment is preserved. Order's team renew/upgrade
  lookup now includes finally-expired subscriptions, while fresh purchase still uses the active
  term lookup.

### CloudRouter commercial admission

- New read-only `TeamSeatAdmissionResolver` adapter reads membership subscription/assignment plus
  the existing active-member projection; it does not write or create another seat ledger.
- A billing-subject decorator gates only resolved `Organization` billing traffic before routing,
  pricing, precharge/hold or usage recording. Personal traffic is never queried. Missing resolver
  or storage failure fails closed for organization traffic with `503 team_seat_unavailable`;
  missing/invalid seat/subscription/member is `403 team_seat_required`.
- Organization-bound traffic with transient billing-subject resolution also fails closed instead
  of falling back to personal billing.
- Accepted membership subscription id populates the existing commerce subscription attribution;
  membership subscription/seat ids are captured in the immutable attribution snapshot. IAM
  enterprise-seat attribution fields keep their separate meaning.

### IAM application-seat guards

- Seat assign/release route handlers resolve manage; adapters independently re-resolve manage scope
  rather than trusting a caller-supplied scope.
- Bulk release requires manage and gates each target by the resolved management scope. A SQL
  parameter collision in the department-filtered bulk path was fixed.
- Export remains `iam.enterprise_seats.export`; reads resolve read.
- Policy validation rejects a child policy only when an existing same-type ancestor covers it;
  parent creation after child policies and different allocation types remain allowed.

### Console entry

- `seats` and `subscription` now require `commerce.memberships.read`; the legacy IAM
  application-order read fallback was removed from the core authorization map with regression test.

## Verification

Commands were run in the owning repository; outputs are summarized with the exact narrow commands.

| Repository | Command | Result |
| --- | --- | --- |
| sdkwork-enterprise-admin PC | `node --test packages/sdkwork-enterprise-admin-pc-core/tests/authorization.test.mjs` | 12 passed, including new seats/subscription ownership test |
| sdkwork-enterprise-admin | `node --test tests/repository-contract.test.mjs` | 41 passed, 0 failed after matrix/documentation updates |
| sdkwork-enterprise-admin PC | `node D:/sdkwork-space/sdkwork-specs/tools/typecheck-strict.mjs --root apps/sdkwork-enterprise-admin-pc --scope own` <!-- WORKSPACE-PATH:allow --> | `core` own=0; overall command fails on pre-existing errors in untouched `admin-subscription` and root config; not attributed to this slice |
| sdkwork-iam | `cargo test -p sdkwork-iam-web-adapter --lib application_enterprise_seat_admin` (with MSVC environment) | 8 passed, cmd exit 0; subagent additionally ran 454 lib tests, route tests and disposable PostgreSQL seat-management tests |
| sdkwork-membership | `cargo test -p sdkwork-membership-repository-sqlx --test membership_sqlx_standard --offline` | 18 passed, cmd exit 0; subagent also ran repository/service/route narrow tests, tenant SQL check and generated SDK TypeScript checks |
| sdkwork-membership | `cargo test -p sdkwork-membership-repository-sqlx --test membership_sqlx_standard --offline` after lifecycle | 21 passed, cmd exit 0; subagent also reports repository lib 35, workspace check OK and disposable/live renewal 5, team seats 4, admin seats 7, grant 3, refund 5 tests passed |
| sdkwork-order | `cargo test -p sdkwork-order-service --lib commands::membership --offline` | 15 passed, cmd exit 0; subagent also ran repository/route tests, static foreign-read and OpenAPI checks, canonical SDK generation |
| sdkwork-order | `cargo test -p sdkwork-order-repository-sqlx --lib postgres_membership_order::tests --offline` after expired-renewal lookup patch | 15 passed, cmd exit 0; frontend `membership-pc-subscription` typecheck exit 0 and legacy-flex UI regression passed |
| sdkwork-cloudrouter | `cargo test -p sdkwork-cloudrouter-router-service --lib team_seat_admission` | 13 passed, cmd exit 0; subagent reports router-service and edge-runtime cargo check success, plus billing subject cache and usage recorder regressions |

Known verification limits: live membership/organization seat E2E, CloudRouter allow/deny E2E and
disposable renewal SQL tests were not all run; the order live-Postgres test compiles but needs
`SDKWORK_DATABASE_TEST_POSTGRES_URL`. Existing dirty formatting and unrelated SDK snapshot drift
are not counted as passed evidence.

## Round 2 blockers (historical, superseded by Round 3 delivery status)

1. Commercial team seats lack multi-source claims, department AUTO/LOGIN policies, blacklist and
   event-driven reconciliation. Suspension and renewal revalidation are implemented, but they do
   not substitute for claims/policies.
2. Custom seat administrator role/permission codes, independent export capability and department
   data range are not wired into the membership capability boundary.
3. Expansion proration needs an immutable current-term seat price snapshot, authoritative period
   boundary, rounding policy and membership-owned read contract; shrink/refund/credits recomputation
   is not present.
4. Monthly Credits issuance, expansion credits, zero-Credits service availability and shared
   Token Bank consumption with CloudRouter are not aligned.
5. CloudRouter commercial-seat admission and usage-to-membership/order reconciliation require the
   in-flight changes to be reviewed with end-to-end authorization, rejection-without-charge and
   refund/release invalidation evidence.

## Console seat UI follow-up (2026-12-18)

The console seat surface now consumes the membership-owned WorkBuddy seat contracts delivered by the backend slice above.

- **Capability gating.** `TeamSeatCapabilities` is resolved from the verified session authorization projection in `createEnterpriseAdminConsoleComposition` and passed to `TeamSeatsPage`, `TeamSubscriptionPage`, and the console team port. `commerce.memberships.seats.read` gates scoped overview/seat/policy/unmet/blacklist reads; `.manage` gates seat/policy/blacklist mutations; `.export` gates the export action. `export` does not imply read, so an export-only caller renders only the export panel and makes no overview/list/policy/unmet/blacklist call. The `seats` page accepts any of the three dedicated permissions; generic `commerce.memberships.read` no longer reveals it. A 403 from the scoped overview clears stale seat data and renders the honest no-permission state.
- **Scoped seat reading.** `TeamSeatsPage` reads `teamSeatOverview.retrieve` for in-scope occupied counts and organization remaining capacity. Restricted (`managementScope=departments`) callers do not call full `teamSubscription.retrieve`, policy, unmet, or blacklist reads and see only the generic organization-policy hint. `teamSubscription.retrieve` is optional full-organization enrichment only when the caller also holds generic membership read, for status/expiry and legacy policy notice. Full-scope IAM roster/department names and policy department choices go through the injected organization port; restricted roster reads are skipped.
- **Seat rendering and strict policy.** Seat rows show `active`/`suspended`, supporting sources, primary source and source count, and keep suspended seats in the occupied count. Expired/inactive subscriptions are shown from the full overview (or an honest unavailable status in a restricted scope), never relabelled as no subscription/free. Active-only actions (assign/allocate/reconcile/login trigger/policy create/update/save) are hidden or disabled outside active statuses; eligible suspended-seat release remains available. The legacy `flex_overflow` value is read-only with a warning and the console submits only `strict`.
- **Department policy, unmet, blacklist and export.** Full-scope read/manage capability exposes department policy list/create/update/delete (with explicit release-vs-keep `keepAssigned` disposition and confirmation), deterministic unmet candidates with counts/reason (`capacity_exhausted`), blacklist list/add/remove, and server-generated CSV export with row count, explicit truncation warning, localized errors and download. The console never fabricates CSV rows locally.
- **Shared surface safety.** `@sdkwork/membership-pc-subscription` gained optional `seatPermissions` (default all false). `loadSdkworkTeamSnapshot` only walks `teamSeats.list`/IAM roster when `includeSeatRoster` is explicitly true; `TeamSubscriptionPage` passes session-derived read/manage/export flags and the port independently guards seat reads and mutations. Generic membership read alone keeps the shared subscription summary/plan cards without seat roster or seat-policy calls. CloudRouter-style hosts that do not pass the new capability keep the safe default.

### Narrow verification

| Repository | Command | Result |
| --- | --- | --- |
| sdkwork-enterprise-admin | `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionService.test.mjs apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionI18n.test.mjs apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSeatCapabilities.test.mjs` | 22 passed, 0 failed |
| sdkwork-enterprise-admin PC | `packages/sdkwork-enterprise-admin-pc-admin-subscription/node_modules/.bin/vitest.CMD run --config vitest.config.ts packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPort.ui.test.tsx` (run from `apps/sdkwork-enterprise-admin-pc`) | 22 passed, 0 failed |
| sdkwork-enterprise-admin PC | `apps/sdkwork-enterprise-admin-pc/node_modules/.bin/tsc.CMD -p apps/sdkwork-enterprise-admin-pc/tsconfig.json --noEmit --pretty false` | exit 0 (app/source incl. touched packages) |
| sdkwork-enterprise-admin | `node --test tests/repository-contract.test.mjs` | 41 passed, 0 failed |
| sdkwork-membership | `node node_modules/vitest/vitest.mjs run --config vitest.config.ts apps/sdkwork-membership-pc/packages/sdkwork-membership-pc-subscription/tests/subscription.team-surface.test.tsx` | 19 passed, 2 failed in pre-existing billing-organization purchase tests (`switches the session before billing a different organization`, `routes a buyer with no organization into enterprise certification`); the new safe-default seat-permission regression and seat-management tests pass. |

Remaining limits: no live backend E2E for restricted seat users, export-only, or the expired lifecycle was run here; policy/unmet/blacklist reads are intentionally limited to full-organization seat readers per the instruction even where the backend's scoped blacklist read could allow fewer. The non-seat purchase test failures above are outside the seat-capability change and were reproduced with seat roster reads disabled as well.

## Round 3 delivery status (2026-12-18)

The earlier blocker list is superseded by the implementation below. Ownership remains
membership commercial seats, IAM identity/RBAC/application seats, order money, account Token Bank
lots, and CloudRouter admission/usage.

### Completed P0 capability slices

- **Seat claims and department policies.** Membership migration 0015 adds source claims
  (`active/released/revoked`, DIRECT/DEPT_AUTO/DEPT_LOGIN/EXTERNAL), department policies
  (`auto/login`), per-subscription blacklist, and DIRECT-only backfill for existing occupied
  grants. One occupied grant still counts as one seat across multiple claims. AUTO allocation is
  deterministic and immediate on policy creation; LOGIN only allocates via the login trigger;
  unmet candidates are queryable with `capacity_exhausted`; delete supports release-lost-support vs
  keep-as-DIRECT; blacklist revokes all claims/grants and blocks all sources; suspended grants
  retain claims; reconcile is idempotent and audit-backed. Canonical app/backend SDKs include
  policy, blacklist, unmet, login and supporting-source operations.
- **Role, department scope and export.** IAM now publishes a shared permission/scope decision
  engine and three independent permissions `commerce.memberships.seats.read`,
  `.manage`, `.export`, with a dedicated `org_team_seat_admin` standard role. IAM application
  seat `org_seat_admin` was not broadened. The directory port returns typed management scope
  (full organization / live department subtree / self) and filters/projections before membership
  counts and pagination. Membership enforces read/manage/export per operation, restricts
  policy/reconcile/allocate/bind to full organization, applies live target scope to writes, and
  makes out-of-scope vs nonexistent responses indistinguishable. Export has independent permission,
  scoped IAM columns (name/OneID/department), 10,000-row explicit truncation, CSV neutralization and
  success/failure audit (migration 0016).
- **Frozen pricing and expansion proration.** Membership migration 0017 stores a per-period
  `membership_team_term` snapshot: immutable seat unit price minor/currency, floor/ceiling, optional
  monthly credit policy/version, source order/line and version. No mutable catalog price is used
  for later pricing; missing legacy snapshot returns `team_term_price_unavailable`. Order migration
  0038 adds immutable order `requested_at` and `commerce_membership_seat_quote`; add_seats uses
  exact UTC microseconds and once-on-total ceiling `ceil(unitMinor*seats*remaining/total)` (min 1),
  bounded by term end. Paid fulfillment validates quote/term/subscription versions before atomic
  once-only seat increment. Renewal/upgrade quantity remains locked; old pending add-seats without
  a quote cannot be fulfilled.
- **Monthly/expansion Credits and spendable lots.** Account migration 0004 adds account-owned
  Token Bank expiring lots, posting receipts and hold reservations with opening-balance backfill,
  FEFO allocation, expiry, settlement/release/cap protections and idempotent grant/cap/expire port.
  Membership migration 0018 adds team credit schedules/cycles and durable posting obligations;
  initial cycle grants base monthly Credits, worker retries failed account postings with stable IDs,
  expansion Credits share the same `subscription:cycle` lot and use the frozen quote time, renewal
  does not duplicate, missed cycles are not backfilled, and legacy plans without a configured
  monthly policy retain old owner-user points. Admin package API exposes optional
  `seatMonthlyCreditQuantity` + `seatCreditPolicyVersion`; existing seeds are not silently repriced.
- **Shrink and partial refunds.** Membership migration 0019 adds atomic team seat shrink with
  current paid term/version checks, full-organization manage authorization, floor
  `max(term floor, active+suspended)`, permanent receipt/audit and no seat recycle. Credits cap
  uses the frozen accepted time and target seats, calls account's source-scoped cap port, leaves
  paid top-ups/opening lots untouched and retries independently. Order migration 0039/0040 and
  payment migration 0017 add a dedicated shrink quote/obligation/refund request and
  `membership_seat_shrink` payment purpose. Paid payment snapshot is required; quote is bounded by
  captured paid minus nonfailed refunds; membership receipt precedes refund; generic full
  entitlement refund/compensation is never called; dedicated PSP execution, replay/retry and one
  refund identity are covered by real adapter/sandbox payment tests.
- **Events and login trigger.** Membership service-host runs a trusted system reconcile worker
  (default 30s, configurable, under existing subscription advisory locks) for bound active/grace
  subscriptions with policies so IAM member/department/deactivation changes converge within the
  PRD one-minute target. CloudRouter resolves the organization/member from verified credentials and
  calls a system self-login trigger before membership seat admission; personal traffic bypasses.
  CloudRouter added a billable team Credits gate before routing/pricing/precharge: live unexpired
  unreserved Token Bank lots must be positive; reserved-only, zero balance, postpaid/credit-line
  policy cannot bypass; server `BillingMode::Free` route classification is the only exemption and
  still requires a seat. No provider call/usage/hold on denial.
- **Console.** `TeamSeatsPage` uses the scoped overview, capability-gated read/manage/export,
  shows active/suspended and supporting sources, strict-only policy (legacy flex read warning),
  policy CRUD/delete disposition, unmet candidates, blacklist, server CSV export, and expired
  states without pretending no subscription. Shared subscription surface defaults seat roster off
  and only loads it with explicit seat read. App-level strict typecheck passes.

### Round 3 verification evidence

| Repository | Focused command / suite | Result |
| --- | --- | --- |
| sdkwork-membership | repository lib; `membership_sqlx_standard`; claims live; renewal/credits/shrink live | 47 lib; 24-25 static depending final shrink contract; claims live 9; renewal/credits/shrink live 11 with real account lot cap/top-up immutability; team-seat live 5 |
| sdkwork-membership | service-host lib; app/backend route + assembly checks | host 1; checks pass |
| sdkwork-iam | context shared scope; directory standard + live scope; bootstrap/module registry | context 33; directory 13 + 1; bootstrap 52; module registry 7 |
| sdkwork-order | quote/live quote; shrink live; service; integration payment | quote 5/live 1; shrink live 9; service 108; payment adapter 6 incl real partial refund and generic rejection |
| sdkwork-payment | money integrity; backend refund route; static DB framework/placeholder | 3, 4, 6 passed; dedicated shrink evidence gate passes, generic entitlement refund remains rejected |
| sdkwork-account | workspace + disposal live lot suite | workspace/check pass; new live 12 incl backfill, FEFO, reserved/expiry/cap/last-unit race/top-up isolation |
| sdkwork-cloudrouter | team credit + seat admission + usage/billing checks; router/edge compile | team credit 10 + mapping 1; seat admission 13; router/edge check pass |
| sdkwork-enterprise-admin | seat service/i18n/capability; subscription UI/port; app-level tsc; repository contract | 22 + 22; tsc exit 0; repository contract 41 |

### Remaining release gates / product decisions

1. **Q13 custom-model/BYOK classification is not closed.** CloudRouter has an explicit server
   `BillingMode::Free` non-charging classification only; no server-owned custom-model/BYOK
   classification is wired to credit exemption. Ordinary billable team traffic fails closed at
   zero usable Credits. A product/usage-owner classification contract is required before claiming
   custom-model exceptions are commercially complete.
2. **Team monthly credit rate is configurable but not seeded.** Existing team packages
   (99/199/399 price tiers and period-point seeds) are not the WorkBuddy flagship price/product
   mapping; setting the official 2,000/seat/month for a WorkBuddy plan is a finance/product data
   decision. Until configured, new terms retain legacy behavior; operators can set the explicit
   package monthly quantity/policy version through the admin contract.
3. **Shrink refund is conservatively limited.** It supports a single unambiguous paid
   purchase/current term and rejects future prepaid periods, renewals, expansions or multiple paid
   evidence sources with a typed ambiguity before shrinking. A finance-approved generalized
   multi-period refund calculator is still required for those already-varied contracts.
4. **Full live cross-service E2E** (real purchase payment through membership issuance/order,
   membership policy triggers, CloudRouter provider/usage, shrink/refund all in one run) was not
   run; isolated live PostgreSQL/Lot/payment-adapter tests and focused Rust/UI suites are green.
   Restricted/export-only browser-to-backend live E2E is also not yet recorded.
5. Existing unrelated failures remain: two shared membership PC billing-organization purchase tests,
   some unrelated membership test targets missing pre-existing catalog visibility fields, and
   pre-existing `visibleOnStorefront` API naming violations. These are not counted as seat-chain
   evidence.

### Round 4 closure update

Items 1-3 of the previous release-gate list are now implemented:

- **Q13 classification closed with server-owned account policy.** Team organization traffic checks
  membership seat first, then the account billing policy resolved by verified API key > user >
  organization > tenant > platform. `ChargeMode::Byok` is the explicit server classification and
  waives team Credits (no quote/hold/wallet lookup, zero customer charge/debit, async usage marked
  settled without debit). Personal traffic is unaffected. Every other charge mode still requires
  positive usable unreserved Credits. Client-supplied custom_model/BYOK/waived fields/headers
  cannot bypass; missing policy lookup fails closed. This is subject-scoped, not model-scoped:
  per-model exemption under one shared key would require a new model-level contract. Pricing still
  requires resolvable route/model pricing metadata. CloudRouter focused suites: team credit 17,
  billing waiver/flow 39, OpenAI chat/responses/embeddings 66, full router lib 1018, router and edge
  tests check pass.
- **WorkBuddy catalog and monthly Credit rate configured without repricing old plans.** New
  `database/seeds/common/004_workbuddy_enterprise_catalog.sql` (tenant 100001 org-0 global catalog)
  adds two new plans and five team packages: flagship monthly 198 CNY/seat min 1, annual 2376,
  one-time monthly 198; dedicated monthly 316 min 100, annual 3792. All five set
  `seat_credit_monthly_amount=2000`, `seat_credit_policy_version='workbuddy-enterprise-2026-12'`,
  `seat_points_amount=0` (no legacy double issue). Existing Team Starter/Growth/Scale rows and
  prices remain untouched. Focused seed tests 7 passed and isolated live seed check verified 5 new
  packages / 2 plans / 3 groups plus 12 unchanged legacy packages. Other tenants configure via the
  existing admin package fields.
- **Multi-period shrink refund implemented.** Order migration 0041 adds frozen per-order/per-period
  quote lines and per-line obligations/refund requests; membership migration 0020 records the
  confirmed future-period handling atomically in the shrink receipt. Policy
  `seat-shrink-multiperiod-v2` allocates actual captured paid per order/period, subtracts prior
  nonfailed refunds once, refunds the current unused portion and each future full prepaid period
  attributable to removed seats, and rejects missing/ambiguous evidence before any shrink. Each
  line has its own dedicated PSP idempotency key; partial provider failure retries only unfinished
  lines; completed lines are no-ops; parent completes only when all lines complete. Tests: order
  shrink live 14 (including renewal+expansion future refund 3999, cumulative caps, ambiguous
  evidence rejection, partial PSP failure retry); payment purpose integration 6; membership
  future-handling live plus existing floor/cap tests passed. Limitations: contiguous future paid
  periods, one currency per shrink, exactly one succeeded capture per paid order, future add_seats
  evidence is rejected; credit cap remains current-cycle and future cycles use lowered seats.

Remaining release gate: a single-run live cross-service E2E from real purchase/payment through
membership lifecycle, CloudRouter provider/usage, and shrink refund is still not recorded as one
orchestrated test; the chain is covered by isolated live PostgreSQL suites and real in-process
account/payment adapters. Browser-to-backend live E2E for restricted/export-only users also
remains unrecorded.

### Final closeout verification (fresh disposable PostgreSQL)

A final no-edit verification pass re-ran the late seat chain after catalog/multi-period/Q13
changes:

- Console: app-level strict tsc exit 0; seat service/i18n/capability 22 pass; seat UI/port 22
  pass; repository-contract 41 pass.
- Membership: tenant-isolation SQL, response envelope and DB-framework gates pass; repository
  lib 47, standard 25, WorkBuddy seed 7, claims live 9, renewal/credits/shrink live 12 pass on a
  fresh disposable PostgreSQL instance. `002_team_catalog.sql` is untouched.
- Order/payment/account: order static contracts 12; shrink live 14 (renew/expand/future/caps/
  ambiguity/partial PSP retry); payment real refund adapter 6; account Token Bank lot live 12
  pass. CloudRouter was not re-run in this final pass; its recorded Round-4 evidence is team
  credit 17, seat admission 13, router lib 1018 and router+edge checks.
- No new failures were hit; the disposable database was stopped. Remaining items are the
  single-run cross-service/browser live E2E evidence and documented contract limits, not a
  failing focused test.

### Final E2E closeout

The cross-service and HTTP-to-generated-SDK evidence gaps are closed:

- **Single-process live cross-service E2E:** `sdkwork-cloudrouter-seat-e2e-tests` runs one fresh
  disposable PostgreSQL schema with real baselines and adapters: real order purchase/add_seats
  quote -> membership fulfillment (term/credits/postings) -> account Token Bank lots -> membership
  LOGIN policy/login trigger -> CloudRouter full invocation pipeline with loopback provider ->
  membership-attributed usage facts and Token Bank debit -> real order shrink + sandbox PSP
  partial refund through the real payment adapter -> credits cap with paid top-up untouched ->
  refund replay no-op -> zero-Credits second request 403 before provider with no new usage/ledger.
  Result: 1 passed, 0 failed (14.19s), database dropped/stopped. Evidence:
  `sdkwork-cloudrouter/docs/engineering/reviews/REVIEW-20261218-seat-cross-service-e2e.md`.
- **Restricted/export-only HTTP + generated SDK E2E:** real axum membership router + real
  `WebFrameworkLayer` + real SQL RBAC/department scope + disposable PostgreSQL, driven through a
  real TCP listener by generated `@sdkwork/membership-app-sdk` and enterprise-admin's team
  subscription service. Proves scoped pagination/counts, in-scope assign/release/blacklist,
  403 for policy/unmet/full-org/out-of-scope writes, export-only CSV/audit/denial, permission
  removal on next request, and no seat-row mutation on role removal. Result: Rust E2E 1 passed and
  generated-SDK Vitest leg 3 passed; web-core guard 268 lib / 15 guard tests. Evidence:
  `sdkwork-membership/docs/engineering/reviews/REVIEW-20261218-team-seat-http-e2e.md`.
- Real defects found by the E2E pass and fixed narrowly: order package loader now casts
  `seat_credit_monthly_amount` INTEGER to BIGINT (otherwise sqlx silently read None and rejected
  paid team terms); payment multi-line shrink evidence now joins the per-line quote rather than
  the aggregate quote; web-core JSON context-selector guard allows only the documented distinct
  target IDs on the specific team-seat paths while continuing to reject tenant/organization/
  session selector spoofing and other paths.

Explicit E2E substitution limits: tests call the real order store/settlement snapshot and
membership fulfillment methods rather than a browser cashier/webhook signature flow; captured
payment attempts and the sandbox PSP are local test fixtures; JWT signature/issuance and a real
Chrome browser were not exercised. These are documented test-harness substitutions, not fake seat,
lot, usage, ledger or refund results.

### Independent release audit corrections (post-closeout)

An adversarial billing/security audit reopened the release verdict and identified defects that the
original happy-path evidence did not cover. Corrections landed directly in the working trees:

- Renewal/upgrade fulfillment now preserves and validates the paid order's seat snapshot against
  live `seats_purchased`; an intervening add_seats rejects for repricing instead of activating the
  larger pool for the old payment.
- add_seats now rejects a subscription with a nonterminal future prepaid period and enforces
  cumulative `current + added <= frozen seat_ceiling`; future-period shrink refund uses
  `max(futurePaidSeats - targetSeats, 0)` rather than over-refunding when target still covers the
  future paid basis.
- Department policy ancestor validation tracks all active allocation types per department (auto
  and login on the same ancestor both block matching child types).
- Payment's dedicated shrink evidence no longer double-counts the dedicated refund request plus its
  obligation; account cap target is preserved and raised by additional same-source grants rather
  than cleared; expiry sweeps drain all lot pages per account; tenant/platform (organization 0)
  billing policies are visible at lower precedence for positive-org contexts.
- CloudRouter organization traffic on deferred/Free POST creation fails closed pending persistence
  of team admission context; organization async settlement now refuses to infer personal billing.
  This disables team async/deferred media/batch usage rather than silently bypassing Credits/BYOK;
  full team async support requires durable task billing-owner/seat/waiver context.

Re-verified after correction: membership repository lib 47 passed/standard 25 passed, order
repository test compile passed and membership-seat unit tests 6 passed, account lib 19 passed,
payment/account crate checks passed. CloudRouter local recompilation was blocked by the host
MSVC/aws-lc build-script environment (not a Rust source error); its corrected async/free paths
still require a successful narrow recheck and new targeted tests before being counted as verified.
The earlier "final complete" verdict is therefore superseded; the release tree remains active
with audit remediation/verification tasks open.

### Round-2 remediation verification

- IAM source drift found during clean rebuild was repaired: `management_scope` is again exported,
  `IamOrganizationDirectory` again exposes typed management scope/candidate filtering/scoped
  projection plus department snapshot methods, and the dedicated seat permissions plus
  `org_team_seat_admin` definition were restored in the IAM catalog/role seed.
- Clean-source checks now pass: IAM context-service lib 32 tests, IAM directory lib 1 test, and
  membership repository lib compiles against the restored directory API. CloudRouter
  router-service lib and `team_service_credit` 18 tests pass (including the new fail-closed
  organization Free-POST regression). Edge-runtime workspace check is blocked downstream by an
  unrelated `sdkwork-intelligence-mcp-service` missing `summarize_servers` trait item.
- Updated old tests for the corrected security semantics: renewal snapshot retention unit test,
  live renewal-after-add_seats now expects typed rejection, same-source cap target now asserts
  the old cap is raised by the new grant, and future-period shrink zero-delta expectations.
  Re-run state: membership lib 47 and standard 25 passed before live-test expectation updates;
  order shrink unit 6 passed and repository compile passed; account lib 19 passed. Live suites
  for the updated expectations and CloudRouter async worker tests still need a final pass.

Round-4 live verification completed after updating the test doubles/expectations for the restored
IAM scope port and corrected business rules:

- membership `team_seat_renewal_live_postgres`: 12 passed on isolated PostgreSQL schemas,
  including stale renewal-snapshot rejection, suspension/restoration, future-period shrink
  handling and real account credit cap.
- account `postgres_token_bank_lots_live`: 12 passed, including the revised same-source
  expansion raising the persisted cap instead of clearing it.
- order `membership_seat_shrink_postgres`: 14 passed, including the corrected future-period
  refund delta and cumulative caps.
- IAM bootstrap lib 51 passed and module-registry lib 6 passed; context lib 32 and directory lib 1
  passed. CloudRouter router-service `team_service_credit` 18 passed, including the new
  organization Free-POST fail-closed regression. CloudRouter edge runtime full check remains
  blocked by the unrelated `sdkwork-intelligence-mcp-service` missing `summarize_servers` item.

### Restricted/export-only HTTP + generated SDK live evidence (2026-12-18)

The API-level restricted/export-only live evidence gap is closed without a browser. A new
membership live test drives the real `/app/v3/api/memberships/team/**` axum route through the
real web-framework request pipeline with real PostgreSQL and the real IAM management-scope SQL,
then serves that same router on a local TCP listener for a separate Vitest process using the
generated `@sdkwork/membership-app-sdk` client and this package's
`createEnterpriseAdminTeamSubscriptionService`. It verifies: department-scoped read+manage
overview/list counts (before pagination), in-scope assign/release, policy/unmet/full-org
denials, scoped blacklist reads/writes with out-of-scope rows hidden, identical out-of-scope
vs nonexistent responses, export-only server CSV with truncation metadata and audit, denial of
all 20 team-seat routes for generic `commerce.memberships.read` + IAM application-order
permissions, and next-request effect of binding/role removal without seat-row changes.

Exact evidence, layers, commands and counts are in
`sdkwork-membership/docs/engineering/reviews/REVIEW-20261218-team-seat-http-e2e.md`. The run
also found and fixed a real transport bug in `sdkwork-web-core`'s JSON context-selector guard:
legitimate target `userId` fields on the three team-seat commands and bind `organizationId`
were rejected when real HTTP sent `Content-Length`; the narrow path+key allowlist keeps all
tenant/organization/session selectors rejected. Browser E2E remains optional and was not run.

### Console PRD audit round (2026-12-18)

The membership backend added `subscriptionVersion` to both `TeamSubscriptionOverview` and
`TeamSeatOverview` and regenerated the membership/order SDKs. The console now consumes that version
for the irreversible shrink command instead of treating it as a deferred field.
This round supersedes the earlier note that policy/unmet/blacklist reads were intentionally
limited to full-organization seat readers: the scoped blacklist API is now used for restricted
callers, while policy/unmet/audit remain full-organization only. It also supersedes the earlier
"full-subscription detail is optional and requires generic membership read" note.

- **Server-side seat reading.** `teamSeats.list` carries `q`/`source`/`state`; `TeamSeatsPage`
  drives page, page size, filters and Next/Previous from the returned `pageInfo` totals/hasMore
  (no local 20-page cap). The shared port walks server pages via `hasMore` until the explicit seat
  limit.
- **Seat detail and scoped identity.** `teamSeats.retrieve` powers a drawer with firstSource,
  current support, assignment history, source claims and the per-seat change log. Rows and the
  drawer render backend-projected scoped identity fields (name/username/OneID/masked email/phone);
  restricted callers do not fall back to the raw member id when scoped identity is present.
- **Bulk release and audit.** Checkbox selection (including cross-page selection snapshots) opens a
  confirmation dialog and calls `teamSeats.bulkRelease` with one stable local `idempotencyKey`;
  results show per-item success/skipped/failed counts and reasons correlated by `batchId` (the
  envelope `traceId` stays the transport trace; no response `requestId` is assumed), and a failed
  request retry reuses the same key. Full-organization seat readers get the paginated
  `teamSeatAudit.list` change log (failures/skipped included); a scoped/restricted caller never
  calls or renders it.
- **Policy delete result.** Deletion goes through `teamSeatPolicyDisposition.delete` and shows the
  returned `releasedCount`/`retainedCount`/`convertedToDirectCount` plus the post-delete seat
  totals in a result dialog.
- **Overview truth.** The seat overview renders the server utilization (N/A for a null
  utilization / zero licensed total), `dataUpdatedAt`, `allocationBlocked` and `anomalyCode`; the
  reported total is never clamped. A zero-total or over-capacity anomaly blocks allocation and
  renders the server anomaly copy.
- **Capabilities and visibility.** Full-scope `seats.read` now fetches `teamSubscription.retrieve`
  for status/expiry enrichment without needing generic membership read. The overview now also
  publishes `subscriptionStatus`, `subscriptionExpiresAt`, `serviceAvailability` and
  `serviceUnavailableReason` to restricted readers, and the console resolves the same write gate
  for both scopes: in-scope assign/login and scoped blacklist mutations are enabled only for an
  active, unexpired subscription whose service availability is `available` or `byok`. Unknown/null
  status, expiry or availability stays fail-closed; disabled controls expose a visible reason and
  the overview shows the availability label plus the server reason. Restricted callers get the
  scoped `teamSeatBlacklist.list/create/delete` (backend permits it) but never policy/unmet/audit
  reads; reconcile/allocate remain full-organization only.
- **Shrink.** The shrink entry uses the order app SDK `memberships.orders.seatShrink` through the
  injected checkout gateway: target seat input, validated impact review, explicit irreversible
  acknowledgement, then server membership receipt, refund obligation ids/status and frozen refund
  quote lines (string minor units, no browser calculation). Validation errors, server reason codes
  (version conflict, below floor, inactive) and idempotent retry (same idempotency key) are shown.
  Missing/malformed `subscriptionVersion` leaves the entry visibly disabled.
- **Dialogs and copy.** All seat dialogs use the package `AccessibleDialog` (portal, focus trap,
  Escape close, background inert, focus restore). zh-CN/en-US message keys/placeholders stay in
  parity; the component spec and the page→SDK matrix row 6/25 + audit table were updated.

Verification for this round (enterprise-admin, PC):

| Command | Result |
| --- | --- |
| `node --test tests/seatAccess.test.mjs tests/teamSubscriptionService.test.mjs tests/teamSubscriptionI18n.test.mjs tests/teamSeatCapabilities.test.mjs` (package dir) | 33 passed, 0 failed |
| `vitest run --config vitest.config.ts packages/.../tests/teamSubscriptionPages.ui.test.tsx packages/.../tests/teamSubscriptionPort.ui.test.tsx packages/.../tests/teamCommerceService.ui.test.tsx` (from `apps/sdkwork-enterprise-admin-pc`) | 40 passed (32 + 6 + 2) |
| `tsc -p packages/sdkwork-enterprise-admin-pc-admin-subscription/tsconfig.json --noEmit` | exit 0 |
| `node --test tests/repository-contract.test.mjs` | 41 passed, 0 failed |
| `tsc -p apps/sdkwork-enterprise-admin-pc/tsconfig.json --noEmit` | exit 2; one error in untouched `src/composition/enterpriseAdminRuntime.ts(786)` — `EnterpriseAdminAgentsService` missing `retrieveAgentSummary` (another workstream's uncommitted admin-agents change; no subscription error) |

Limits: no browser-to-backend live E2E for the new filters/detail/bulk/audit/shrink UI was run
(the membership HTTP live suite covers scoped list/export and its checkout shim only stubs out
seatShrink). Restricted active-only actions now re-enable from the overview status/expiry/service
availability gate; unknown/null remains fail-closed. The account-owned `serviceUnavailableReason`
is rendered verbatim as a stable code in the overview and disabled-action explanation, not
translated into prose.

### Final release audit closeout

Round 10 cleared the final console release type gate: the unavailable admin-agents adapter now
implements `retrieveAgentSummary`, so app-level strict TypeScript is exit 0 and repository
contract 41/41 remains green. All seat-caused findings from the independent PRD, billing/security
and SDKWork spec re-audits are fixed and verified: direct-only reconciliation and renewal source
revalidation, firstSource/export/search/detail/history/bulk/audit, zero-total/utilization/update
timestamp, observable/service availability gating (including CloudRouter login trigger and
account-owned availability), recoverable team async billing with persisted server context,
renewal-price/refund/cap integrity, IAM source/catalog/seed restoration, generated SDK/authority
freshness, and response envelope requestId cleanup.

Live evidence includes the single-process cross-service E2E after membership 0021 (1 passed),
new-operation HTTP + generated-SDK live suites over real PostgreSQL/axum/IAM SQL, existing HTTP
E2E regression, membership claims/renewal/lifecycle live, account Token Bank lot live, order
multi-period shrink live, payment real partial-refund adapter, and CloudRouter async team billing
and router tests. Remaining pre-existing unrelated findings (20 IAM tenant SQL findings in
untouched files, 156 CloudRouter pagination findings in generated OpenAI-compatible transports,
legacy UI tests and IAM seed checksum drift at HEAD) are documented as not seat-caused.

PRD FR-16's asynchronous bulk-job framework (progress/retry/result download above synchronous
limits) is explicitly P1 and remains a post-GA enhancement; synchronous bounded operations,
explicit truncation and audit are delivered. Browser/JWT-signing live tests remain optional
evidence gaps; real HTTP gateway/auth-policy enforcement and generated SDK over TCP are covered
with test principal signature substitution. No remaining P0/P1 defect in the commercial seat
acceptance scope is open.
