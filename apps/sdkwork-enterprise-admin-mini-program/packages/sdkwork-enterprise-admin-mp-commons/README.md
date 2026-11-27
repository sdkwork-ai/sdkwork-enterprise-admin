# @sdkwork/enterprise-admin-mp-commons

Shared localized copy for the Enterprise Admin native WeChat mini program.

The package exposes only `.`: `ENTERPRISE_ADMIN_MP_MESSAGES` and `mpMessage()`. Authored fragments live under `src/i18n/en-US/enterprise/admin/` for app, common, components, files, login, and overview copy.

Commons has no SDK, HTTP, session, storage, navigation, or platform-global dependency. Shell pages resolve user-facing messages through this package instead of duplicating copy in services.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-commons typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-commons test
```
