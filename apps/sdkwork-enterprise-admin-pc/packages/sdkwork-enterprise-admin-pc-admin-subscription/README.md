# Enterprise Admin PC Token Plan subscription and seats

The console's enterprise subscription is the Token Plan **team** subscription owned by
`sdkwork-membership`. The subscription subject is the enterprise organization resolved from
the verified IAM `ORGANIZATION` session; the operator tenant provides the service. The browser
never sends its own tenant or organization as request context.

## Surfaces

- `TeamSubscriptionPage` (`./subscription`): the organization's current team subscription
  (plan, status, purchased/used/available seats, expiry, seat policy) and the subscribe /
  add-seats team checkout.
- `TeamSeatsPage` (`./seats`): the organization's seat ledger, member assignment and release,
  seat policy, reconcile and allocate. Buy/expand opens the same team checkout.

## Ownership

- `sdkwork-membership`: `teamSubscription.retrieve`, `teamSeats.*`, team package catalog.
- `sdkwork-order`: membership checkout (`memberships.orders.create`, payment status).
- `sdkwork-iam`: organization roster and the caller's organization scope.

The IAM enterprise application authorization order (`iam_application_enterprise_order`) is a
different subject and is not used by these pages.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-subscription test
```
