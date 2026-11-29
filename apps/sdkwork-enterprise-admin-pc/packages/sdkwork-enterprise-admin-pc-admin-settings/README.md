# @sdkwork/enterprise-admin-pc-admin-settings

Enterprise settings console support on the SDKWork Enterprise Admin PC surface.

## Ownership

- Owning module: `sdkwork-settings` (`@sdkwork/settings-backend-sdk`)
- Surface: `backend-admin` (`/backend/v3/api`)
- This package owns the typed projection of organization-scoped enterprise preferences
  (client, security, network, proxy, metering, company, and visibility settings) through the
  generated Settings backend SDK. It never constructs raw HTTP clients or local business
  persistence.

## Public exports

- `.` — `createEnterpriseAdminSettingsConsolePort`, settings service, typed errors

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-settings typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-settings test
```
