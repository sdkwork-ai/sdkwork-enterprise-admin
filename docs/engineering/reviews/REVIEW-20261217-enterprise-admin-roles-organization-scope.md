# Enterprise Admin `/roles` Organization Scope Review

Date: 2026-12-17
Owner: `sdkwork-enterprise-admin`
Owning module: `sdkwork-iam`

## Scope

This review audits every operation the `/roles` page (`RolesPage`) reaches and applies
`API_SPEC.md` §10.4 to them:

`roles.list/retrieve/create/update/delete`, `roles.permissions.list/create/delete`,
`roles.menuPolicy.retrieve/update`, `roleTemplates.list/apply`, `permissions.list`,
`permissions.resources.list`, `roleBindings.list/create/update/delete`,
`organizationMemberships.list/roster.list`, `users.list`, `groups.list`,
`serviceAccounts.list`.

The page is composed in `EnterpriseAdminConsole.tsx` from the `sdkwork-enterprise-admin-pc-admin-iam`
package. The application login policy is organization-only, so the page always runs under a
verified `ORGANIZATION` session in this console; the backend still accepts both login scopes.

## Console Changes

- `EnterpriseAdminConsole` passes the server-projected `organizationId` to `RolesPage`;
  `RolesPage` → `RoleWorkspace` → `RoleMembersPanel` → `RoleBindingDrawer` thread it as
  `sessionOrganizationId`.
- `RoleBindingDrawer` pins the binding scope to the caller's verified organization for every
  role, including tenant-level system roles. Previously a system role (`organizationId === '0'`)
  left the drawer on `scopeKind: tenant`, which the IAM backend now rejects for an
  `ORGANIZATION` session. An organization-owned role still pins to that role's own organization.
- The role permission, resource and menu-access panels treat every tenant-level (`organizationId === '0'`)
  role as read-only in this organization-facing console, matching the role list's existing
  no-edit/no-delete presentation. Tenant-level role writes are also rejected server-side.
- `listRolePrincipalCandidates('user')` lists the caller organization's membership roster
  (`organizationMemberships.list`, mapped by `userId` into `user` candidates) when the service
  has an organization context; the tenant-wide `users.list` directory is used only for a
  `TENANT` session. Group and service-account candidates are organization-scoped by the owning
  backend after the parallel change there.
- The role-visibility picker (`roleOptionsPort`) now requests the role directory with explicit
  scopes (`current-organization` + `system` for an organization session; `system` for a tenant
  session) because `roles.list` no longer merges the two scopes when the scope is omitted.

## Owning Module Changes (sdkwork-iam)

See `sdkwork-iam/docs/engineering/reviews/REVIEW-20261217-iam-roles-organization-scope.md`:

- organization sessions can manage only roles of their own organization; tenant-level system
  roles are read-only;
- `roles.permissions.list` enforces role visibility;
- `roles.list` omitted scope no longer merges sentinel and organization rows;
- `roleBindings.list` hides tenant-scope bindings from an organization session;
- `groups.list` / `serviceAccounts.list` bind the resolved organization scope;
- `roleTemplates.apply` normalizes the `TENANT` sentinel so an explicit target organization is
  honored.

## Verification

| Command | Result |
| --- | --- |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx` | 58 passed, 0 failed (includes the new `pins a system role binding to the verified organization session` case) |
| `node --test packages/sdkwork-enterprise-admin-pc-admin-iam/tests/enterpriseAdminIamService.test.mjs` | 37 passed, 0 failed |
| `cargo test -p sdkwork-routes-iam-backend-api --lib` (owning module) | 124 passed, 0 failed |
| `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` (owning module) | passed |
| `node ../../../sdkwork-specs/tools/typecheck-strict.mjs --root . --scope own` | 24 projects, own=0, external=233 (federated sibling sources) |

## Residual

- The `系统角色` tab stays readable as the shared read-only system catalog; it is never
  writable from an organization session. (Superseded by the addendum below: the tab is
  removed from `/roles`; the backend `system` list scope remains for other surfaces.)
- The IAM PostgreSQL integration suites were run against a local cluster
  (`SDKWORK_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres`):
  `enterprise_order_cancel_postgres` 3 passed, `enterprise_authorization_postgres`
  2 passed, `enterprise_seat_management_postgres` 8 passed (0 failed). The other
  IAM PostgreSQL suites remain opt-in (`#[ignore]`).

## Addendum 2026-12-17 (later same day): top scope tabs removed, backend template audit

Human owner direction: remove the `/roles` role-list top tabs (当前组织 / 系统角色),
keep only the current organization's role settings, verify the backend
initialization implementation is complete for industry role templates, and
regress the full alignment.

Console changes (`sdkwork-enterprise-admin`):

- `RoleListPanel` no longer keeps a scope state or tablist: every load sends
  explicit `organizationScope: 'current-organization'`; the create button is
  unconditional (when the port is provided) and the empty state is the single
  current-organization one. The scope bar now carries only the
  `Initialize roles` button (right-aligned, existing in-flight placement).
- `RolesPage` drops the tenant-level `workspacePermissions` stripping branch
  (unreachable once the list is current-organization only); panel, service,
  and owning-backend platform-standard guards remain the enforcing layers.
- The tab copy keys (`currentOrganizationTab`, `systemRolesTab`, `noSystemRoles`,
  `noSystemRolesHint`) are removed from both locales; the stale `eyebrow` key is
  also removed from the legacy flat catalogs so the canonical/legacy parity
  test passes again (the eyebrow removal itself was an in-flight change).
- The explicit backend `system` scope is **not** removed: the composition-root
  `roleOptionsPort` (catalog visible-roles pickers on other pages) still reads
  it. Only `/roles` stops requesting it.

Owning-module audit (`sdkwork-iam`, no code change required):

- Catalog: `iam_industry` / `iam_role_template` / `iam_role_template_item`
  (migration `0078_iam_industry_directory_role_templates`, folded into
  `database/ddl/baseline/postgres/0001_iam_baseline.sql`). The generator
  `tools/generators/iam-industry-template-catalog.mjs` validates 15 industries,
  19 role templates, 187 items, 62 role definitions, and its generated seed
  (490 INSERT statements) is present verbatim in both `0078` and the baseline
  (checked statement by statement).
- Routes/permissions: `roleTemplates.list/create/retrieve/update/delete/apply`
  are registered in `template_catalog.rs`, the backend manifest, the OpenAPI
  authority, and `operation_permissions.rs` (`list`/`retrieve` →
  `iam.roles.read`, `apply` → `iam.roles.create`).
- `apply_role_template` resolves the target exactly like role creation: an
  `ORGANIZATION` session is pinned to its own organization (cross-organization
  target → 403, missing/inactive organization → 400, disabled or empty
  template → 409); a `TENANT` session may name a target or falls back to the
  sentinel `0`. In one transaction it idempotently creates or reuses each
  role by `(tenant_id, organization_id, code)`, writes the zh-CN/en-US
  translations for created roles, expands permission patterns against the
  live `iam_permission` catalog, inserts grants with
  `ON CONFLICT DO NOTHING`, writes the backend audit record, and returns
  `created` / `existing` / `permissionGrants`; unique conflicts roll back as
  `409 iam_role_template_apply_conflict`.

Verification (this addendum):

| Command | Result |
| --- | --- |
| `node --test tests/rolesWorkspace.test.mjs tests/iamI18n.test.mjs tests/enterpriseAdminIamService.test.mjs` (admin-iam) | 57 passed, 0 failed |
| `vitest run tests/rolesWorkspace.ui.test.tsx tests/rolesMenuPreview.ui.test.tsx` (admin-iam) | 63 passed, 0 failed (includes: no scope tabs and never requests `system`; initialize dialog lists industry templates, filters by industry, previews patterns, applies via `applyRoleTemplate`, and the created role appears in the current-organization list) |
| `typecheck-strict --root . --scope own` (admin-iam) | own=0 |
| `node tools/generators/iam-industry-template-catalog.mjs` (sdkwork-iam) | 15 industries, 19 role templates, 187 items, 62 definitions |
| seed-sync check (generator output vs `0078` + baseline) | 490/490 INSERTs present in both, 0 missing |
| `cargo test -p sdkwork-routes-iam-backend-api --lib` (`CARGO_INCREMENTAL=0`) | 129 passed, 0 failed |
| `cargo test -p sdkwork-routes-iam-backend-api --test iam_backend_route_standard` | 18 passed, 0 failed |
| `check-api-operation-patterns.mjs --workspace .` / `check-tenant-isolation-sql.mjs --root .` (sdkwork-iam) | passed / ok |

Note: the first cargo run with default incremental compilation failed writing
the incremental dep-graph (`os error 112`, D: down to ~2.5 GB free); rerunning
with `CARGO_INCREMENTAL=0` against the existing target directory passed.
PostgreSQL integration suites were not rerun in this addendum (opt-in, see
Residual above).

## Addendum 2026-12-17 (later): create + initialize merged into one hover dropdown

Human owner direction (screenshot): merge the standalone `初始化角色` row and the
`+ 新建角色` button into one dropdown menu on a single row with the search
field; the menu shows on hover; the initialize item also carries an icon so
both items align.

- `RoleListPanel` renders one header row: search field + the shared pc-ui
  `DropdownMenu` as a primary trigger (`+ 新建角色 ▾`). Its items are
  `+ 新建角色` (create) and `✦ 初始化角色` (industry templates), each with a
  leading aria-hidden icon in a fixed column (`.ea-dropdown-item-icon`). Both
  actions keep the `iam.roles.create` gate (trigger and items disabled
  without it). The former `.ea-role-scope-bar` row and its styles are gone.
- Shared `DropdownMenu` gains two opt-in capabilities (existing click hosts
  unchanged): `openOnHover` — pointer enter opens without moving focus,
  leave closes unless keyboard focus is inside, click/Escape/outside-press
  semantics unchanged — and per-item `icon`. Selection now returns focus to
  the trigger after `onSelect`, so a dialog opened from a menu item captures
  the trigger and restores focus to it on close.
- `admin-iam` declares `@sdkwork/enterprise-admin-pc-ui` as a workspace
  dependency and registers the `dropdown-menu` required port in its
  component spec; `pnpm-lock.yaml` gains the single workspace link.

Verification (this addendum):

| Command | Result |
| --- | --- |
| `vitest run tests/dropdownMenu.ui.test.tsx` (pc-ui) | 4 passed (includes hover open without focus steal, icon rendering, leave closes, select returns focus) |
| `node --test tests/*.test.mjs` + typecheck (pc-ui) | 8 passed; own=0 |
| `vitest run tests/rolesWorkspace.ui.test.tsx tests/rolesMenuPreview.ui.test.tsx` (admin-iam) | 63 passed (includes merged-row hover open/close, icon glyphs, create/initialize via menu items, dialog focus restore to the trigger) |
| `node --test tests/rolesWorkspace.test.mjs tests/iamI18n.test.mjs tests/enterpriseAdminIamService.test.mjs` (admin-iam) | 57 passed, 0 failed |
| `typecheck-strict --root . --scope own` (admin-iam) | own=0 |

Out of scope, pre-existing: `pc-admin-connectors` UI suite shows 4 failures
on toast-text assertions (`MCP server created.` etc.) from the in-flight
toast redesign; the failing cases do not dispatch through `DropdownMenu`
and were not touched here.
