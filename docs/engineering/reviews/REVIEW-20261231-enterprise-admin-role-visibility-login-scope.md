# Enterprise Admin Role Visibility Login-Scope Fix

Date: 2026-12-31
Owner: `sdkwork-enterprise-admin`
Owning module: `sdkwork-iam`

## Problem

After an organization login, the "设置可见角色" picker on skills, experts, plugins,
MCP connectors, agents and applications listed roles from both the current
organization and the tenant-level system role catalog. An organization user may
set visible roles only from its current organization.

## Fix

- Owning backend `sdkwork-iam` `roles.list` now enforces the verified login scope:
  - `ORGANIZATION` login returns only the caller organization's roles; a
    `system` scope request or foreign organization target fails with `40304`.
  - `TENANT` login returns only tenant-level system roles (`organization_id = 0`);
    a `current_organization` request fails with `40304`.
  - Details and backend evidence: `sdkwork-iam/docs/engineering/reviews/REVIEW-20261231-iam-roles-login-scope.md`.
  - The OpenAPI authority and generated backend SDK were regenerated.
- PC composition `roleOptionsPort` (`src/composition/lazy/iamCore.ts` and the
  legacy `src/composition/enterpriseAdminRuntime.ts`) now requests exactly one
  scope matching the verified login:
  - `ORGANIZATION` session → `current-organization`
  - `TENANT` session → `system`
  - Options are no longer merged across scopes.
- Added `tests/roleOptionsLoginScope.test.ts` covering both login modes and the
  single-scope request contract.

## Verification

| Command | Result |
| --- | --- |
| `pnpm exec vitest run tests/roleOptionsLoginScope.test.ts` (PC root) | 2 passed, 0 failed |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | Touched packages own=0; root reports 1 unrelated pre-existing error in untouched `src/composition/enterpriseAdminAuth.ts` (`IamRuntime` federated auth contract mismatch) |
| `node packages/sdkwork-enterprise-admin-pc-admin-iam/tests/enterpriseAdminIamService.test.mjs` | 38 passed, 0 failed |
| `node packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.test.mjs` | 13 passed, 0 failed |

## Residual

- Stored role codes already granted on a resource that are outside the current
  directory remain displayed as removable tags through `mergeRoleVisibilityOptions`;
  they are not newly offered in the picker.
