# Enterprise Admin PC Token Plan subscription and seats

The console's enterprise subscription is the Token Plan **team** subscription owned by
`sdkwork-membership`. The subscription subject is the enterprise organization resolved from
the verified IAM `ORGANIZATION` session; the operator tenant provides the service. The browser
never sends its own tenant or organization as request context.

## Surfaces

- `TeamSubscriptionPage` (`./subscription`): mounts the shared
  `@sdkwork/membership-pc-subscription` team surface that Cloud Router uses — billing-cycle
  groups (continuous monthly/quarterly/annual, single month), plan cards, per-seat pricing and
  points, the subscription summary, seat directory and the order-owned checkout. The
  organization is fixed by the verified session: the port exposes exactly one current
  organization, so no enterprise picker appears.
- `TeamSeatsPage` (`./seats`): the organization's seat ledger, member assignment and release,
  seat policy, reconcile and allocate. Subscribe / add seats opens the subscription page so
  the Cloud Router team package design stays the single purchase surface.

`teamSubscriptionPort.ts` adapts the console's membership app SDK to the shared
`SdkworkTeamSubscriptionPort` contract (`teamSubscription`, `teamSeats`, `packages`,
`packageGroups`, IAM roster, order-owned checkout). Its `listOwnMemberships` returns only the
session organization.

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
