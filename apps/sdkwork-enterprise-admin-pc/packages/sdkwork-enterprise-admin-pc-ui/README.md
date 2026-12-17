# @sdkwork/enterprise-admin-pc-ui

Shared React UI components for the Enterprise Admin PC surface. This package
hosts the reusable role-visibility picker (`RoleVisibilityField`) consumed by
the catalog admin packages (plugins, skills, experts, connectors/MCP,
applications, agents) so the directory-loading, search, tag, and popup
behavior lives in exactly one place. It also hosts the generic
catalog-item picker (`CatalogItemField` + `CatalogItemPickerDialog`): a field
trigger that shows the chosen item and opens a centered, searchable popup —
single-select by default, multi-select on request — with loading / failed /
empty / no-match states, disabled rows carrying a reason, and a capture-phase
focus trap so a popup over a hosting drawer closes only itself. Hosts pass
plain `{key, name, description}` items (names already localized for the
active locale; alternate-locale text rides along as `searchText`) plus a
`CatalogItemPickerLabels` adapter built by `createCatalogItemPickerLabels`;
the component owns behavior and chrome copy only, never catalog data. It also hosts `TagsInput`, the one
tag-list field for every create/edit form: each tag renders in its own
input row with a × remove button, Enter in the trailing field creates a
new empty field, × deletes a tag, and stored tags echo back as rows.
It also hosts `Transfer`, the domain-neutral dual-list shuttle: two searchable
panels, per-panel multi-selection, select-all, and explicit grant/revoke
actions. Hosts pass plain `{id, title, description}` items and localized
`TransferLabels`; the component owns filtering, selection, movement, and
accessible control names, and leaves persistence to the host.

Host packages keep ownership of their catalogs: each maps its own messages
to the component's narrow `RoleVisibilityLabels` contract once (see
`createRoleVisibilityLabels`) and passes the IAM directory through the core
`RoleOptionsPort`. The component's own chrome strings (select/confirm/search)
ship here in en-US/zh-CN and can be overridden per host.

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-ui typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-ui test
```
