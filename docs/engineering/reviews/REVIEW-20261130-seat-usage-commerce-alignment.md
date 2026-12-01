# Review — Enterprise Seat, Usage Attribution and Commerce Alignment

Status: normative integration record
Owner: sdkwork-enterprise-admin (integration) with owning modules `sdkwork-iam`, `sdkwork-cloudrouter`, `sdkwork-order`, `sdkwork-payment`
Date: 2026-11-30
Specs: `../../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`, `BACKEND_UI_SPEC.md`, `DATABASE_SPEC.md`,
`MIGRATION_SPEC.md`, `API_SPEC.md`, and the owning modules' local specs.

## 1. Purpose and scope

This review records the end-to-end alignment of the WorkBuddy-style enterprise seat model with
the admin console's seat, usage and commercial surfaces. It covers four questions:

1. Does the seat model's database design match the WorkBuddy "enterprise order + seats" feature,
   and does every write path enforce its invariants?
2. Do CloudRouter Usage facts and Request Log rows carry user, organization, seat and commerce
   attribution with enough redundancy to answer "who consumed what, under which seat and order"?
3. Are the admin console's seat consumption, usage and order surfaces reading live owning-module
   data through generated SDKs?
4. Do recharge, redemption, points purchase, subscription purchase (including seat quantity) and
   coupon flows survive a full regression through Order and Payment?

The console owns no business data. Every gap below is assigned to its owning module; the console
only renders and projects.

## 2. Seat model (WorkBuddy alignment)

Authorities: `sdkwork-iam/docs/architecture/tech/TECH-application-enterprise-authorization.md`,
migrations `0054`, `0056`, `0058`.

| WorkBuddy concept | Owning table | Notes |
| --- | --- | --- |
| Publisher-issued enterprise order | `iam_application_enterprise_order` | Dual tenant plane: `tenant_id` = publisher, `enterprise_tenant_id` = grantee |
| Confirmation link | `iam_application_enterprise_order_link` | Hash-only token; one active link per kind |
| Seat | `iam_application_enterprise_seat` | One active seat per `(order, user)`; `allocation_method ∈ manual/department_auto/department_login` |
| Department policy | `iam_application_enterprise_seat_policy` | Auto or first-sign-in; one policy per department per order |
| Blocklist | `iam_application_enterprise_seat_blacklist` | Blocked members consume no seat and cannot be assigned |
| Audit ledger | `iam_application_enterprise_order_event` | Append-only, 17 event types incl. resize, policy, blacklist, bulk release and export |

Database-enforced invariants (verified in DDL, not only in service code):

- lifecycle/status/timestamp coherence (`ck_..._lifecycle`), expiry and termination constraints;
- `seat` orders require `seat_count > 0`; `all_members` orders forbid it;
- one live order per `(application, enterprise)`; one active seat per `(order, user)`;
- allocation method and policy id must agree (manual ⇒ no policy, policy ⇒ method).

Service-enforced invariants:

- quota is counted under `SELECT ... FOR UPDATE` on the order row before assignment;
- the assignee must be an active tenant member and must not be blocklisted;
- termination, expiry and blocklisting release seats in the same transaction that writes the event;
- capacity reduction cannot go below the assigned count; capacity change writes `order_resized`;
- bulk release is all-or-nothing and bounded to 200 seats; export requires
  `iam.enterprise_seats.export` and escapes CSV formula prefixes.

### 2.1 Defects closed in this round (sdkwork-iam)

| Commit | Defect | Effect |
| --- | --- | --- |
| `8d2ffd5f` | Repository tenant-scope gate was red on this feature (unclassified seat/persona/OAuth tables and two statements without `tenant_id`) | `check-sql-tenant-scope` and its contract test now pass: 1012 scoped statements, 96 approved exceptions |
| `8d2ffd5f` | Bulk-release seat visibility selected by `id` only | Now binds `s.tenant_id` and `s.organization_id` |
| `d86c40b9` | `applicationId` required by serde but optional in the contract | `#[serde(default)]`; path is authoritative |
| `d86c40b9` | Any tenant could create a licensing order for any deploy application id | `create_enterprise_order` now requires an installation owned by the publisher tenant (`tenant_id` + `deploy_application_id`) |
| `d86c40b9` | `activeSeatCount` only populated by the enterprise list | Shared `ORDER_COLUMNS` computes it for publisher list/retrieve and enterprise retrieve |
| `b2a876f8` | `enterpriseSeats.create` 201 typed as an order in OpenAPI/SDK | New `IamEnterpriseOrderSeatResponse`; TypeScript SDK regenerated |
| `b2a876f8` | `enterpriseSeats.list` declared `q` twice | Single documented parameter |
| `78b27abd` | Hand-releasing a `department_login` seat succeeded but reconciliation re-granted it on the next sign-in; a policy department rename was not persisted; a page past the last seat reported zero total; the legacy permission seed omitted `iam.enterprise_seats.export` | Policy seats now refuse manual release (route to policy or blocklist), rename persists, total is exact, seed is complete |
| `776bb873` | The expiry sweep processed at most 100 orders per request and never reaped unconfirmed publisher terminations | Sweep drains in bounded batches; `pending_termination` older than 30 days terminates as `termination_timeout` with seats released and a system event |
| `cd9df88f` | The design doc still described only 0054 and a nine-value event vocabulary | Doc now matches 0054/0055/0056/0058, allocation methods, policies, blocklist, resize, export and the seventeen event types |

### 2.2 Seat defects still open (owner: sdkwork-iam)

| Severity | Gap | Why it matters |
| --- | --- | --- |
| high | No deployment scheduler invokes the lifecycle sweep; it now drains fully but still only runs when the enterprise has traffic | Low-traffic enterprises can see ledger delay; a scheduler should call `sweep_enterprise_orders` periodically |
| medium | `pending_termination` denies access before the grantee confirms (documented product decision) | The 30-day reaper now prevents a stranded live-order slot, but the cut-off-before-confirmation semantic should be confirmed by the product owner |
| medium | Capacity increase does not reconcile policies | Auto/login seats wait for the next directory event |
| medium | No concurrency test for quota exhaustion, blacklist-vs-assign or terminate-vs-assign | The cap depends on row locking that is only reasoned about |
| medium | 13 PostgreSQL seat tests are `#[ignore]` and self-skip without `SDKWORK_DATABASE_URL`, reporting green | False confidence in CI |
| low | 0054/0056/0058 `.down.sql` drop licence and audit data | Violates the data-preserving reversal standard |

## 3. Usage and Request Log attribution (sdkwork-cloudrouter)

Authority: `ADR-20261130-usage-seat-attribution.md`, migrations `0057`–`0060`, baseline DDL.

Both `ai_metering_usage` and `ai_metering_request_trace` persist 23 attribution columns:

- scope: `authorization_organization_id`, `billing_organization_id`;
- seat lineage: `application_id`, `enterprise_order_id`, `enterprise_order_no`, `seat_id`,
  `seat_name_snapshot`, `seat_assigned_at_epoch_millis`, `seat_allocation_method`, `seat_policy_id`;
- readable redundancy: `user_name_snapshot`, `authorization_organization_name_snapshot`,
  `billing_organization_name_snapshot`;
- status: `usage_attribution_status`, `seat_attribution_status`, `attribution_reason_code`,
  `attribution_resolved_at_epoch_millis`, `usage_attribution_schema_version`;
- commerce references: `commerce_order_id`, `commerce_subscription_id`, `commerce_payment_id`,
  `billing_wallet_id`;
- bounded `usage_attribution_snapshot` (JSONB) that must agree with the scalar columns.

Integrity properties verified in code and DDL:

- `resolved` usage requires both organization ids and a resolution timestamp;
- `resolved` seat attribution requires application, order, seat, assignment time and method;
- a non-`resolved` seat attribution forbids `seat_id`, so a seat cannot be invented;
- the snapshot must equal `schemaVersion`/`status`/`seatStatus` in the columns;
- the usage idempotency key is guarded by a payload hash that covers attribution, so a replay with
  different attribution is rejected rather than silently applied;
- seat identity comes from the verified IAM session and the IAM-published
  `ActiveEnterpriseSeatResolver` (read-only trait + PostgreSQL adapter); no client header can
  select a seat.

Read surfaces:

- `records.summary.retrieve` (`GET /backend/v3/api/system/records/summary`) returns exact
  string-typed totals for a seat: request count, input/cache-read/output/total tokens, points,
  per-currency costs, first/last request, resolved and unresolved counts;
- `records.list` projects `attribution` (seat, order, application, organizations, status) per
  request, so the Request Log answers "which seat and order did this request belong to".

### 3.1 Defect closed in this round (sdkwork-cloudrouter)

| Defect | Fix |
| --- | --- |
| sdkwork-cloudrouter `e207bc40` | Session/seat attribution never carried the billing organization name snapshot, so every seat-attributed row had a NULL human-readable organization even though the billing subject resolved it | The OpenAI usage attribution builder now fills `billing_organization_name_snapshot` from the resolved billing subject on the session path, with a unit test asserting it survives into the validated attribution |

### 3.2 Attribution defects still open (owner: sdkwork-cloudrouter)

| Severity | Gap | Why it matters |
| --- | --- | --- |
| high | `records.list` OpenAPI/TypeScript schema omits `attribution`, `requestId` and `pointsPerUnit` that the server returns and eight sibling SDK families already model | API consumers cannot type the Request Log attribution until the authority is regenerated |
| medium | OpenAPI declares `maxLength: 128` for `seat_id`/`enterprise_order_id` but the handler and columns cap at 64 | Valid-looking 65–128 char requests are rejected |
| medium | `unresolvedSeatRequestCount` is always 0 for a seat-scoped summary because the query filters by `seat_id` while the constraint forbids a seat id outside `resolved` | The console warning can never fire; the metric is misleading |
| low | Trace upsert is first-write-wins with no payload hash, unlike usage facts | A later trace write with different attribution keeps stale columns |
| low | `legacy_unresolved` rows store NULL organization ids while the snapshot embeds 0 | Snapshot and scalar columns disagree for historical rows |
| low | Contract metadata cites non-existent relations (`ai_request_trace`, `ai_usage`) | Misleading operator documentation |

## 4. Admin console surfaces

| Surface | Status | Evidence |
| --- | --- | --- |
| `seats` | LIVE | IAM enterprise seats/policies/blacklist/capacity through `@sdkwork/iam-backend-sdk`; CloudRouter `records.summary.retrieve` panel |
| `orders` | LIVE | IAM `publisherEnterpriseOrders.list/retrieve`, `enterpriseOrders.cancel/terminate`, `enterpriseOrders.events.list` |
| `commerce` | LIVE | Order `orders.admin.list/retrieve/events.list`; Payment `payments.attempts.list`, `payments.refunds.list` |
| `subscription` | READ-ONLY | IAM `enterpriseGrants.list` |
| `overview` | LIVE | IAM organization/seats/orders + Agents metrics |

Defects closed in this round (commit `b32f12f`):

- a malformed seat-summary identifier is now an `INVALID_RESPONSE`, not a request `VALIDATION_FAILED`
  (the panel previously told operators their seat id was invalid when the server response was bad);
- offset commerce pages may omit the optional `page`/`pageSize`; the service falls back to the
  requested page instead of rejecting a valid response;
- the seat consumption panel now has a working close action wired through the seats page;
- the page→SDK matrix and the delivery ledger now name the operations the pages actually invoke
  (seat order selection, capacity update, grants) and no longer claim unused ones.

Known console-boundary gaps (not defects):

- there is no console page for recharge packages, points packages, redemption codes, subscription
  plans or coupons. Those capabilities are owned by `sdkwork-order` (account-value packages, Token
  Bank plans), `sdkwork-promotion` (coupon stocks, user coupons, codes, redemption attempts) and
  `sdkwork-membership` (plans, packages, team subscriptions). The commerce page covers the resulting
  orders, payments and refunds. Adding catalog-admin pages is a product decision, not a wiring gap.

## 5. Commerce regression (sdkwork-order, sdkwork-payment)

### 5.1 Verified flows

| Flow | Verdict | Key evidence |
| --- | --- | --- |
| Seat-based team subscription purchase | COMPLETE | Server-priced `unit_price × seats`; seats snapshotted on the item; settlement carries `seats`; `add_seats` cannot collide with `renew` |
| Recharge (paid top-up) | COMPLETE | Deterministic ids, server-side pricing, webhook→settle→account credit with fencing and compensation |
| Points purchase | COMPLETE | Reserve→credit→commit→compensate saga with stable per-order identity |
| Redemption code | PARTIAL | Preview+redeem through the promotion port with an order-scoped idempotency key; issuance/expiry/revocation are promotion-owned and not in the order schema |
| Coupon / discount | PARTIAL | Apply/repice/release are atomic; release happened only in the expiry sweeper; no restore/revoke on refund |
| Subscription | PARTIAL | Purchase/renew/upgrade/add_seats settle end to end; entitlement cancellation and projection are membership-owned; order-side subscription refunds fail closed |
| Refund | PARTIAL | Account-value/points refunds are bounded and serialized; entitlement refunds and coupon grants lack a path |

### 5.2 Blockers closed or assigned

| Commit / owner | Defect | Status |
| --- | --- | --- |
| sdkwork-order `d71c614` | Fresh installs never created `commerce_order_asset_refund_reversal` or `commerce_order_promotion_settlement_retry` because the baseline omitted migrations 0027–0030 while the lifecycle marked them applied | baseline fold + contract regeneration (31 baseline tables = 31 contract tables); static required-table gate added |
| sdkwork-order `d71c614` | Four backend admin operations (facets, tags, classification, refund request creation) existed in router and OpenAPI but were absent from the route manifest, so they answered `404 route-not-in-manifest` | added; router ⊆ manifest ⊆ OpenAPI now compared by exact method+path (a `{param}` wildcard previously hid `/orders/facets` behind `/orders/{orderId}`) |
| sdkwork-order `d71c614` | Membership idempotency fingerprint omitted seat quantity, so replaying an Idempotency-Key with a different seat count returned the old order | quantity is in the fingerprint for every seat-priced action; tests assert 1 vs 5 seats differ and identical replay still matches |
| sdkwork-order `d71c614` | Explicit cancel/close did not release a coupon reservation | release is called idempotently after cancellation on owner and admin paths; expiry sweeper remains the backstop |
| sdkwork-payment `0b5ede7` | Attempt "idempotency" index was `(tenant, owner, intent, id)` with `id` the primary key — it constrained nothing | replaced with `UNIQUE (tenant, payment_intent_id, idempotency_key)` |
| sdkwork-payment `0b5ede7` | No database guard on captured money | BEFORE UPDATE triggers reject changes to amount/currency/order/out_trade_no on intent and attempt |
| sdkwork-payment `e9a309f` | Refund `failed → processing` retry skipped the capacity re-check, allowing total refunds above the captured amount | re-checks captured − reserved under the order lock; test covers the over-refund sequence |
| sdkwork-payment `e6bb9ac` | Refund status mapping tried providers in a fixed order instead of using the notifying provider | mapping is now selected by `provider_code` |
| sdkwork-payment `4940e92` | The legacy `alipay` product was declared by the adapter but unreachable from the admin test surface (red test on main) | added; backend-api suite now 47/47 |

### 5.3 Commercial blockers and residual gaps

| Severity | Owner | Gap | State |
| --- | --- | --- | --- |
| blocker | payment + order | Buyer-initiated refunds (`POST /app/v3/api/refunds`) had no permission or approval gate and submitted a real PSP refund up to the captured amount | **closed** `60420fc` — the operation and route are removed; buyers use the order refund-request flow and owner-scoped refund reads remain |
| blocker | payment | Reconciliation was a write-only stub: runs were created `queued` with zero counters and nothing compared provider state | **closed** `932ab7e`/`92f8ded`/`b77a4f7` — bounded executor, mismatch store, execute command, run detail and same-transaction audit |
| blocker | payment | Payment state transitions are not auditable: only refund events exist; intent/attempt transitions and admin refund commands write no audit row | **closed** `b2c4d86`/`d0dfc6b`/`6f059ab`/`911fa15` — append-only `commerce_payment_event`, same-transaction writes at every intent/attempt/refund transition, admin refund create/retry audit, `intents.events.list` |
| high | payment | No per-order double-capture guard: two attempts on one order can both reach `succeeded` and both notify the order side | **closed** `d0dfc6b` — a second succeeded attempt with a different `out_trade_no` is rejected, the webhook is marked dead, a bounded `attempt_failed` event records the rejection, and the order is not notified twice |
| medium | payment | Local cancel/close commands changed status without a lifecycle event | **closed** `f6fc1e2` — cancel/close paths write `attempt_canceled` inside the transition transaction and write nothing on a no-op replay |
| medium | payment | Migration 0014 was not folded into the baseline although fresh installs build from it | **closed** `65496a4` — reconciliation mismatch table and run lifecycle columns are folded; the contract materializer reports them |
| high | payment | Money is `NUMERIC(18,2)` major-unit decimals with no integrality/non-negative CHECK and a heuristic read conversion; the standard expects integer minor units |
| high | order | Order repository reads five other modules' tables directly (membership plan/package, merchandise SKU/SPU, payment intent/attempt, refund), coupling pricing and settlement to foreign schemas |
| high | order | Subscription/seat refunds cannot be executed through the order refund workflow; only a PSP webhook can compensate membership |
| medium | order | Manual payment confirmation injected a no-op promotion port, so a reconciled payment never settled its coupon reservation | **closed** `115a0c5` |
| medium | order | Recharge/account-value creation replays on the idempotency key alone with no request fingerprint, so a reused key with a different amount returns the old order | **closed** `97cc8d6` — business-field fingerprints persisted on the order and compared on replay; legacy NULL rows still replay |
| medium | order | Order audit trail records lifecycle events but not paid/fulfilled/refunded/coupon-settled transitions | **closed** `97cc8d6`/`e2e0f0a` — `paid`, `payment_succeeded`, `fulfilled`, `refund_succeeded`, `coupon_settled` written inside the settling transaction |
| medium | order | Concurrent duplicate after-sales requests could create duplicate cases (non-unique idempotency index) | **closed** `2f4a2e2` — unique partial index folded into the baseline; a unique violation returns the existing row |
| medium | order | Order header has no amount/currency invariant; totals live only in a breakdown table with no unique `(order, allocation_type)` |

## 6. Verification evidence

| Command | Result |
| --- | --- |
| `sdkwork-iam`: `node scripts/check-sql-tenant-scope.mjs --root .` | pass — 1012 scoped statements, 96 exceptions |
| `sdkwork-iam`: `cargo test -p sdkwork-iam-web-adapter --lib` | pass — 375 passed, 4 ignored |
| `sdkwork-iam`: `cargo test -p sdkwork-routes-iam-backend-api --test iam_backend_route_standard` | pass — 18 passed |
| `sdkwork-iam`: `node sdks/sdkwork-iam-backend-sdk/bin/generate-sdk.mjs` + `publish-core ... --action check` | pass |
| `sdkwork-payment`: `cargo test -p sdkwork-payment-repository-sqlx --lib` | pass — 119 passed |
| `sdkwork-payment`: `cargo test -p sdkwork-payment-providers --lib` | pass — 110 passed |
| `sdkwork-payment`: `cargo test -p sdkwork-payment-service --lib` | pass — 12 passed |
| `sdkwork-payment`: `cargo test -p sdkwork-routes-payment-backend-api --lib` | pass — 48 passed |
| `sdkwork-payment`: `cargo test -p sdkwork-routes-payment-app-api --lib` | pass — 25 passed (buyer creation removed) |
| `sdkwork-payment`: `node tools/payment_sdk_generate.mjs --check` | pass — 67 operations |
| `sdkwork-payment`: `node tools/payment_app_sdk_generate.mjs --check` | pass — 17 operations |
| `sdkwork-payment`: `check-api-operation-patterns`, `check-api-response-envelope`, `check-database-framework-standard` | pass |
| `sdkwork-enterprise-admin`: `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass — own=0 |
| `sdkwork-enterprise-admin`: targeted vitest (`admin-cloudrouter`, `admin-commerce`, `seatsPage.ui`) | pass — 20 tests |
| `sdkwork-enterprise-admin`: `node --test tests/repository-contract.test.mjs` | pass — 38 tests |
| `sdkwork-cloudrouter`: `cargo test -p sdkwork-cloudrouter-router-service --lib openai_usage` | pass — 15 passed (includes the new snapshot test) |
| `sdkwork-order`: `cargo test -p sdkwork-routes-order-backend-api` | pass — 15 lib + 4 openapi + 3 confirmation |
| `sdkwork-order`: `cargo test -p sdkwork-order-repository-sqlx --lib -- --skip membership_order_postgres_tests` | pass — 82 passed (2 DB-gated tests excluded) |
| `sdkwork-order`: `cargo test -p sdkwork-order-service --lib` | pass — 101 passed |
| `sdkwork-order`: `node tests/static/openapi-contract.test.mjs` | pass — 9 tests, including the baseline required-table gate |

Database-gated suites in Payment and IAM were compile-verified but not executed because
`SDKWORK_DATABASE_TEST_POSTGRES_URL` / `SDKWORK_DATABASE_URL` were not configured in this session.
They MUST be executed against a disposable database before a commercial release claim.

## 7. Remaining commercial readiness statement

The seat model, its admin surface and the CloudRouter attribution chain are structurally complete
and pass their owning repositories' static gates. The three money-safety blockers identified in
the first round are closed: buyer-initiated refunds are removed, reconciliation is a bounded
executor with a mismatch store and operator-visible detail, and every payment transition writes an
auditable event. Recharge, points and seat-based subscription purchase now also carry request
fingerprints and settlement audit events, and after-sales requests have a unique idempotency
boundary.

What still blocks a commercial release claim:

1. **Money is still major-unit decimal.** `NUMERIC(18,2)` columns with heuristic read conversion
   remain; the standard expects integer minor units with integrality and non-negativity checks.
2. **Order still reads foreign tables directly** (membership plans, merchandise SKU/SPU, payment
   intent/attempt/refund) and subscription/seat refunds still cannot execute through the order
   refund workflow.
3. **Console has no catalog-admin pages** for recharge packages, points packages, redemption codes,
   subscription plans or coupons; those are owning-module capabilities, not wiring gaps.
4. **CloudRouter request-log contract** still omits `attribution`/`requestId`/`pointsPerUnit` from
   the OpenAPI/TypeScript schema that the server already returns.

Item 1 is a hard release gate; 2–4 are recorded, owned follow-ups. The database-gated suites that
were previously compile-only now run green against an isolated PostgreSQL (see §8).

## 8. Live PostgreSQL regression

An isolated PostgreSQL 19 cluster was initialised per repository and the previously skipped suites
were executed. They exposed six production defects that static tests could not see, all fixed:

| Area | Defect | Commit |
| --- | --- | --- |
| payment | `FOR UPDATE` on the nullable side of the refund `LEFT JOIN` made every refund submission transition raise a storage error | `d32418b` |
| payment | The reconciliation claim referenced a fifth bind parameter that does not exist, so every execute failed | `d32418b` |
| order | `jsonb_populate_record` writes NULL for absent keys, overriding defaults, so membership and app-template order creation violated `fulfillment_credit_attempt NOT NULL` and failed for every order | `fc82d81` |
| order | Membership replay read persisted minor units through the catalog-price helper, returning amounts 100× too large | `fc82d81` |
| order | Owner order list/detail projected `discount_amount` (NUMERIC) without a TEXT cast, so sqlx decoded it as `""` and every real order read failed | `5ff5650` |
| order | Sandbox refund compensation emitted no currency, so every synthetic refund event was dead-lettered and the refund stayed `processing` | `0f9df5f` |

Final live-database results:

| Command | Result |
| --- | --- |
| `sdkwork-order`: `cargo test --workspace` with `SDKWORK_DATABASE_TEST_POSTGRES_URL` | pass (exit 0) |
| `sdkwork-payment`: `cargo test -p sdkwork-payment-repository-sqlx` with the URL | pass — 119 unit + all gated suites |
| `sdkwork-iam`: four seat suites with `SDKWORK_DATABASE_URL` and `--ignored` | pass — 13 tests |

The suites must still be re-run in CI against a disposable database; the local run proves the code
paths, not the CI wiring.

## 9. Greenfield hardening (no-backward-compatibility round)

The owner confirmed the platform is not live and authorized breaking changes without compatibility
layers. The remaining release gates were closed by changing the design, not by preserving legacy
shapes.

### 9.1 Money is integer minor units end to end

- Payment migrated every money column it owns to `BIGINT` minor units: intent, attempt, refund,
  payment event, reconciliation run difference, reconciliation mismatch local/provider amount, and
  route-rule bounds. The baseline declares the end state and migration `0016` performs the
  conversion; the decimal helpers (`normalize_stored_money_amount` and friends) are deleted.
- Provider adapters convert major → minor exactly once at the inbound boundary and format back only
  when a provider protocol requires major units.
- Payment API and SDKs now publish integer minor-unit strings; the payment console formats minor
  units for display instead of treating the value as yuan.
- CloudRouter keeps its published decimal-major payment API (cashier clients depend on it) and
  converts exactly at the payment-owned database boundary with a currency-aware helper
  (JPY/KRW zero-digit, KWD/BHD three-digit, `9.999` rejected). It no longer writes
  `captured_amount`/`refunded_amount` NUMERIC columns on the payment table; a static guard rejects
  decimal money on any payment-owned table.

### 9.2 Request-log attribution contract

- `AdminRecordLogItem` publishes `gatewayRequestId` (the standards-correct name; `requestId` is
  forbidden on the wire), `pointsPerUnit`, and `attribution` (`UsageAttributionView`, 24 fields).
- Seat/order filters cap at 64 characters everywhere.
- The seat summary's unresolved counter now counts same-user, same-order, in-window requests whose
  seat attribution is not resolved, so `resolved + unresolved == requestCount` is truthful instead
  of structurally zero.
- All nine declared SDK families were regenerated from the family snapshot.

### 9.3 Entitlement refunds complete

- Paid membership and `add_seats` refunds execute through the order refund workflow, compensating
  membership only after the provider refund succeeds, with the same idempotency identity as the
  webhook path.
- Coupon-granted subscriptions now refund end to end: promotion reverses the coupon redemption
  (ledger, wallet coupon state, stock counters, audit) and membership revokes the subscription and
  exactly its grants, then the order marks the refund and writes both audit events. Partial failure
  leaves a resumable progress event and retries with the same identities.
- The backend admin refund request now exposes `targetAsset` (required) so operators can create a
  subscription-target refund; subscription refunds may be zero when the order captured nothing.

### 9.4 Architecture decisions recorded

- Order's direct reads of payment/membership/merchandise/inventory tables are now an explicit,
  gated read contract (`specs/commerce-read-contracts.json`). A static test fails when order SQL
  touches an undeclared foreign table or when a declaration goes stale.
- Console catalog-admin pages (recharge packages, points packages, redemption codes, plans,
  coupons) are a product expansion, not a launch blocker: orders, payments, refunds and seat
  consumption are fully operable from the console, and catalog data is maintained by the owning
  modules.

### 9.5 Verification

| Command | Result |
| --- | --- |
| `sdkwork-payment`: repository + service + providers + both route crates with a live DB | pass — 138/12/113/49/25 |
| `sdkwork-order`: `cargo test --workspace` with a live DB | pass |
| `sdkwork-order`: `pnpm test:node` | pass — 11 tests including the foreign-read contract |
| `sdkwork-iam`: adapter lib + four gated seat suites | pass — 375 + 13 |
| `sdkwork-membership`: repository crate with a live DB | pass |
| `sdkwork-promotion`: repository + service | pass — 104 + 4 |
| `sdkwork-cloudrouter`: payment money guard, operation patterns, response envelope, DB framework | pass |
| All SDK family checks (`payment`, `payment app`, `order`, `cloudrouter`) | pass |

## 10. Fresh-install and replay round (2026-12-01)

A verification round replayed the release claim against a real, newly created
PostgreSQL cluster instead of against databases that had accumulated
incremental migrations. It found that the automated tests were passing on
schemas no fresh install can produce, and that a paid-usage replay was rejected
after settlement.

### 10.1 Fresh installs were missing five tables (blocker)

`sdkwork-database-cli init --app-root .` materializes only the module rooted at
`database/`. The sibling module baselines under `database/modules/` describe
table ownership but are not applied by that command, so any table that exists
only there never reaches a new deployment — while the migration ledger records
the module as applied.

Measured on an empty cluster before the fix: 99 tables, and every one of the
following absent.

| Table | Owning module | Effect when absent |
| --- | --- | --- |
| `commerce_payment_statement` | `payment-reconciliation` | settlement-import reads fail |
| `commerce_payment_statement_item` | `payment-reconciliation` | settlement-import writes fail |
| `commerce_payment_reconciliation_item` | `payment-reconciliation` | reconciliation results cannot be stored |
| `commerce_payment_reconciliation_run` | `payment-control-plane` | reconciliation worker cannot claim a run |
| `ai_metering_usage_ledger_link` | `cloudrouter` | **every** usage settlement fails while linking the fact to its ledger entry |

All five are folded into `database/ddl/baseline/postgres/0001_cloudrouter_baseline.sql`;
`ai_metering_usage_ledger_link` was additionally registered in
`database/contract/table-registry.json` and `database.manifest.json`
(`materializedTableCount` 59 → 60). After the fix a fresh install produces 104
tables, all five present, and the 14 usage-settlement and 3 reconciliation
suites pass against that untouched database.

`check-database-ownership` had been declared in `package.json` but was never
invoked by any aggregate command, which is why this regressed silently. It and
`db:validate` are now part of `_sdkwork:check`.

### 10.2 A settled usage fact rejected its own verbatim replay

`usage_payload_hash` folded `ended_at_epoch_millis` into the replay
fingerprint. That value is the record clock: `record_gateway_usage` builds the
context with `current_epoch_millis()`, and `GatewayUsageRecordCommand` carries no
end time, so it changes on every call. The request trace also re-projects
`ended_at = excluded.ended_at` on conflict, so the value is not frozen. Every
verbatim retry of a settled fact was therefore rejected as
"payload changed during replay"; only the first post-settlement write survived.

The fingerprint now covers the caller-supplied payload plus the persisted trace
attribution (gateway instance and node), and excludes the record clock. A
genuinely different payload is still rejected. Covered by
`usage_payload_hash_is_stable_and_covers_financial_attribution` and by
`postgres_gateway_usage_recorder_preserves_non_pending_usage_fact_on_duplicate_request_id`
on a live database.

### 10.3 Concurrent hold capture failed on a null replay snapshot

`sdkwork-account` `try_replay_hold_mutation` read `response_snapshot` with
`string_cell`, which turns SQL NULL into `""` and then fails JSON parsing. A
concurrent caller can observe a `COMPLETED` row from a snapshot taken before the
completing transaction writes that column. Such a row now reports the same
retryable `locked` signal as an in-flight request instead of a storage error.

### 10.4 Test fixtures that hid the above

| Fixture | Defect |
| --- | --- |
| `postgres_usage_settlement_store_e2e` | inserted usage facts without the attribution triple that `0059` made mandatory |
| `payment_refund_executor_standard` | schema omitted `commerce_payment_event`, which the payment repository writes on every refund transition |
| `postgres_payment_refund_cap_e2e`, `postgres_transaction_integration` | split baselines on `;`, breaking `DO $$` bodies, and applied them through a pool so statements raced on table locks — the transaction suite hung instead of failing |

The fixtures now apply each script on one connection through `raw_sql`, and
assert money by decimal value rather than by textual scale (`NUMERIC(38,12)`
renders `4.290000000000` for a bound `4.290000`).

### 10.5 Verification

Recorded on an isolated PostgreSQL 19 cluster created for this round.

| Command | Result |
| --- | --- |
| `sdkwork-cloudrouter`: `init` on an empty database | pass — 0 migrations, 104 tables, 5/5 previously missing tables present, 14/14 attribution columns |
| `sdkwork-cloudrouter`: settlement + reconciliation suites on that fresh database | pass — 14 + 3 |
| `sdkwork-cloudrouter`: `cargo test -p sdkwork-cloudrouter-router-service --lib` | pass — 870 |
| `sdkwork-cloudrouter`: transaction / refund-cap / settlement / reconciliation live suites | pass — 4 + 3 + 14 + 3 |
| `sdkwork-cloudrouter`: `check:database-ownership`, `db:validate`, `check:payment-money-units` | pass |
| `sdkwork-account`: `cargo test -p sdkwork-account-repository-sqlx --lib` | pass — 17 |
| `sdkwork-order`: `cargo test --workspace` with a live database | pass (exit 0) |
| `sdkwork-payment`: `cargo test --workspace` with a live database | pass (exit 0) |
| `sdkwork-enterprise-admin`: `node --test tests/repository-contract.test.mjs` | pass — 38 |
| `sdkwork-enterprise-admin`: seat UI/service suites | pass — 14 |

### 10.6 Remaining before a commercial claim

The seat model, usage attribution, and the recharge / points / subscription /
coupon / refund chains now pass end to end on freshly installed schemas. Still
open and unchanged by this round: the payment money representation is now
integer minor units in Payment while CloudRouter keeps a decimal-major public
cashier contract; console catalog-admin pages for recharge packages, points
packages, redemption codes, plans and coupons remain a product decision; and
these suites must also run in CI against a disposable database, since this round
proved the code paths on a local cluster only.
