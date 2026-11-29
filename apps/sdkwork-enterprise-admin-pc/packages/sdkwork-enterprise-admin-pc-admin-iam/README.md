# @sdkwork/enterprise-admin-pc-admin-iam

Backend-admin console support for IAM and enterprise commerce on the SDKWork Enterprise Admin PC surface.

## Ownership

- Owning module: `sdkwork-iam` (`@sdkwork/iam-backend-sdk`)
- Surface: `backend-admin` (`/backend/v3/api`)
- This package owns the console projection for users, roles, permissions, bindings, organization
  members/departments, seats, seat policies, enterprise orders/grants, OAuth clients, API keys,
  installations, and audit events. It never constructs raw HTTP clients or local business
  persistence.

## Public exports

- `.` — IAM service, organization port, IAM console port, commerce service, parsers, error classes
- `./roles` — `RolesPage`
- `./seats` — `SeatsPage`
- `./orders` — `OrdersPage`
- `./subscription` — `SubscriptionPage`
- `./open-platform` — `OpenPlatformPage`

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam test
```
