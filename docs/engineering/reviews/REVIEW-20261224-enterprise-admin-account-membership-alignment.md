# Account-group membership alignment in enterprise admin (2026-12-24)

## Scope

- `/models` **Default vendor accounts** now treats group membership as a
  many-to-many set in both create and edit modes. The list shows every group
  returned by the account read model and each membership's supported-model
  declaration. The edit dialog uses the shared checkbox multi-select, starts
  with the account's current groups, offers the vendor's 1.0x modality groups
  plus any already-selected group, and saves the base URL and all memberships
  through one generated `upstreamAccounts.update` call.
- `/models` **Groups & accounts** account editor uses the same multi-select for
  create, copy and edit. Copy starts from the source account's groups. Edit
  submits a complete membership set only when the group set changes, preserving
  each retained membership's enabled/priority/routingWeight/supportedModels
  values. Delete clears memberships through the account update before deleting
  the account.
- The service consumes the server's `groupIds` and `memberCount`: list filtering
  and group counts no longer require loading every group's member list. The
  per-group pool editor also seeds its replacement from every existing member so
  accounts outside the loaded account page are not silently dropped.
- `sdkwork-cloudrouter` `AccountUpdateRequest` gains optional `memberships`
  (`CreateUpstreamAccountMembershipInput[]`, max 100). Omitted keeps the current
  set; any array, including an empty array, replaces the whole set in the same
  transaction as the account update. The store reconciles rows under a
  consistent group→membership lock order, advances affected group versions,
  records routing-change events and soft-deletes removed memberships.
- The generated backend OpenAPI/TypeScript SDK were regenerated. The enterprise
  admin service sends the field through the generated `accounts.update`
  contract and does not call raw HTTP.

## Verification

- Enterprise admin models package typecheck:
  `typecheck-strict --root . --scope own` — 0 diagnostics.
- `node --test tests/enterpriseAdminModelGroupsService.test.mjs tests/enterpriseAdminModelsService.test.mjs tests/enterpriseAdminVendorCatalog.test.mjs`
  — 44 passed.
- `vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests` — 38 passed,
  including multi-group default vendor edit and account create/edit membership
  flows.
- `cargo test -p sdkwork-routes-cloudrouter-backend-api upstream::account::tests`
  — 11 passed.
- `cargo test -p sdkwork-cloudrouter-router-service --test postgres_admin_upstream_store postgres_upstream_store_enforces_scope_concurrency_and_secret_safety -- --exact`
  — passed against local PostgreSQL, including create with two groups, replace
  with one group, per-membership settings, route snapshot narrowing and active
  membership indexes.
