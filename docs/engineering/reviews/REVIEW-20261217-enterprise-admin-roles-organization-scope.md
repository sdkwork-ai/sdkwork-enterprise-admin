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
  writable from an organization session.
- The IAM PostgreSQL integration suites were run against a local cluster
  (`SDKWORK_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres`):
  `enterprise_order_cancel_postgres` 3 passed, `enterprise_authorization_postgres`
  2 passed, `enterprise_seat_management_postgres` 8 passed (0 failed). The other
  IAM PostgreSQL suites remain opt-in (`#[ignore]`).
