# @sdkwork/enterprise-admin-pc-admin-plugins

Backend-admin enterprise plugin service and page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-plugins` generated SDK through the injected
  `EnterpriseAdminPluginsApis` port; it never constructs an HTTP client or auth header.
- Projects `PluginRecord` and `PluginCategoryRecord` (including localized `nameLocales`) into
  console views.
- Owns the `plugins` console page under the experts-page IA tabs: client preview (featured
  shelf cards, category chips, preview cards), the server-paginated plugin list with
  per-plugin avatar identity cells (served `iconUrl` or name initial), featured-plugin
  management, full tenant category management (create/edit/delete/move/bulk through
  `pluginsAdmin.createCategory/updateCategory/deleteCategory/moveCategory/setCategoriesStatus`),
  the live visibility distribution policy, and bounded usage statistics ranked by the served
  `usageCount`. Plugin categories are tenant taxonomy in the owning module, so — unlike
  skills/connectors/agents — the enterprise console administers them (owner decision
  2026-12-13, recorded in the page/SDK matrix).
- Featured-shelf create/edit picks each member plugin through the shared pc-ui
  `CatalogItemField`/`CatalogItemPickerDialog` popup (no dropdowns): adding a
  member opens its popup, already-added plugins are disabled with a localized
  reason, and all chrome copy follows the active `zh-CN`/`en-US` locale.
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.
- All operations are login-scope neutral: the console sends no tenant or organization
  selector. The owning `sdkwork-plugins` backend resolves a `TENANT` session to the
  tenant-global `organization_id=0` bucket and an `ORGANIZATION` session to its verified
  positive organization; an organization-bound `40304` rejection renders the localized
  organization-login-required state instead of an empty success.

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
