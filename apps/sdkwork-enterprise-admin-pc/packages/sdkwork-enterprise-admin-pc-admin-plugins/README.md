# @sdkwork/enterprise-admin-pc-admin-plugins

Backend-admin enterprise plugin service and page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-plugins` generated SDK through the injected
  `EnterpriseAdminPluginsApis` port; it never constructs an HTTP client or auth header.
- Projects `PluginRecord` and `PluginCategoryRecord` into console views.
- Owns the `plugins` console page: server-paginated plugin list, keyword search, read-only
  platform category filter, and create/edit/delete dialogs. Category taxonomy is platform-owned:
  this package lists categories read-only and never administers them.
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.

## Exports

- `.` — `createEnterpriseAdminPluginsService`, typed service errors, console view types,
  message helpers, and the structural `EnterpriseAdminPluginsApis` port.
- `./page` — `AdminPluginsPage`, rendered with an injected `EnterpriseAdminPluginsService` and locale.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-plugins typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-plugins test
```

See `specs/component.spec.json` for the machine-readable contract.
