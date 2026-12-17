# REVIEW-20261217: Enterprise Token Plan subscription and seats

- Status: implemented (local verification passed; live PostgreSQL/API smoke not run)
- Date: `2026-12-17`
- Scope: enterprise-admin PC `seats` and `subscription` pages, console composition, and the new
  `@sdkwork/enterprise-admin-pc-admin-subscription` package.

## Problem

The seat page's "开通席位订阅" dialog created an IAM **application enterprise
authorization order** (`iam_application_enterprise_order`) from a list of applications
published by the operator tenant. That is not a Token Plan subscription:

- its subject is an application, not the enterprise's Token Plan team plan;
- the flow has no team package, no seat-quantity pricing and no order/payment;
- the console copy still described an application publisher, reviving the removed
  cross-tenant marketplace model.

The owner rule: the tenant is the operating subject that provides the service, the enterprise
(organization) is the subscriber, and the subscription is a Token Plan **enterprise team
subscription that opens multiple seats**. After the subscription succeeds, seat operations must
work against that subscription.

## Decision

The console consumes the owning modules directly instead of extending the IAM application-order
model:

| Concern | Owner | Console use |
| --- | --- | --- |
| Team subscription overview, seat ledger, seat policy, package catalog | `sdkwork-membership` | generated app SDK (`teamSubscription.retrieve`, `teamSeats.list/create/delete/reconcile/allocate/policy.update`, `packages.list` with `audience=team`, `category=token`) |
| Team subscription order and payment | `sdkwork-order` | the shared order service's membership checkout (`memberships.orders.create`, `orders.paymentSuccess.retrieve`) through the generated order app SDK |
| Organization roster and caller scope | `sdkwork-iam` | the existing injected organization port (`organizationMemberships.roster.list` behind `listMembers`); the organization is resolved by the server from the verified `ORGANIZATION` session |

No request carries a tenant or organization selector. The membership app API resolves the
subscription subject from the authenticated principal, so the console and every other host see
the same organization-bound subscription and seats.

### Pages

- `seats` → `TeamSeatsPage`: subscription summary, seat list with member names, assign,
  release, seat policy (strict / flexible + auto-assign), reconcile, allocate free seats,
  buy/expand through the team checkout.
- `subscription` → `TeamSubscriptionPage`: Token Plan team subscription summary, subscribe or
  add seats through the same checkout, link to seat management.

`enterpriseApplications.list` and `enterpriseOrders.subscribe` are no longer rendered from the
console menu. The legacy IAM application-authorization service/types remain in
`admin-iam` for other modules; they are not the subscription subject.

### Display-only page permission

The page gate accepts `commerce.memberships.read` (the membership domain permission) or the
legacy `iam.enterprise_orders.read`, so existing enterprise administrators keep access. Real
authorization remains in the owning services: organization owner/admin for the team seats
(`TEAM_SEAT_MANAGE` capability) and the membership/order APIs' own server checks.

## Implementation

- New package `@sdkwork/enterprise-admin-pc-admin-subscription`:
  - `src/services/teamSubscriptionService.ts` — generated-SDK-compatible service port and
    mapping; seat-list totals from `pageInfo.totalItems`; checkout payload normalisation.
  - `src/checkout.ts` — composes the order service against the console's order app client
    (`./checkout` subpath so service tests do not load the order transport).
  - `src/pages/TeamSeatsPage.tsx`, `src/pages/TeamSubscriptionPage.tsx`.
  - `src/components/TeamPurchaseDialog.tsx` — team package selection, seat stepper, total,
    order creation and QR/payment polling; `src/components/TeamSubscriptionSummary.tsx`.
  - `src/i18n.ts` — zh-CN/en-US copy with identical keys/placeholders (Han copy in zh-CN only).
- Console composition: membership app and order app clients in
  `enterpriseAdminConsoleClients.ts`; `teamSubscriptionService` in
  `enterpriseAdminRuntime.ts`; the new pages wired in `EnterpriseAdminConsole.tsx`.
- Workspace links added for `@sdkwork/membership-app-sdk`, `@sdkwork/order-app-sdk` and
  `@sdkwork/order-service`.
- Workspace CSS adds only the new membership page classes; existing `ea-*` page primitives are
  reused.
- Page matrix updated for `seats`, `subscription` and the decision log; package component spec
  and README added.

## Tests added

| Test | Coverage |
| --- | --- |
| `tests/teamSubscriptionService.test.mjs` | overview, seat list, assign/release, policy, reconcile/allocate, team package mapping/filtering, purchase/add-seats checkout payload, payment status, validation errors |
| `tests/teamSubscriptionI18n.test.mjs` | key parity, English free of Han, placeholder parity |
| `tests/teamSubscriptionPages.ui.test.tsx` | subscription render, empty state → purchase dialog → seat count → `startCheckout(purchase)`, seat page render, assign (`teamSeats.create`), release, reconcile, allocate, policy save, no-subscription state |

## Verification

| Command | Result |
| --- | --- |
| `node --test tests/teamSubscriptionService.test.mjs tests/teamSubscriptionI18n.test.mjs` (package dir) | 9 pass |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx` | 4 pass |
| `node ../../../sdkwork-specs/tools/typecheck-strict.mjs --root apps/sdkwork-enterprise-admin-pc --scope own` | own=0 |
| `node --test tests/repository-contract.test.mjs` (repo root) | 41 pass |
| `vitest run tests/enterpriseAdminConsoleClients.test.ts tests/enterpriseAdminRuntime.ui.test.ts` | 5 pass |
| `node --test packages/sdkwork-enterprise-admin-pc-core/tests/*.test.mjs` | 52 pass |
| `node ../../../sdkwork-specs/tools/build-browser-client.mjs --app-root . --environment dev --deployment-profile cloud --oem-domain sdkwork.com` | PASS — PC cloud.development build, Vite `built in 8.85s`, app tsc noEmit clean |

## Residual risks

- Live PostgreSQL/API smoke of the membership app API + order checkout was not run in this
  environment; the console tests use generated-SDK-compatible fakes.
- The membership app API authorizes team seats by the IAM organization membership kind
  (owner/admin). A custom `org_seat_admin` login whose membership kind is `member` is denied by
  the owning membership service even though the console page is visible; the display gate is
  not the authority.
- The IAM application-authorization data and the old `SeatsPage` component remain in the tree
  for other pages that still consume IAM enterprise orders/grants (`orders`, `overview`); they
  are no longer reachable as "订阅" from the seats/subscription pages.
