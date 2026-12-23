# Default vendor accounts and per-membership supported models (2026-12-23)

## Scope

- `/models` gains a top-level **Default vendor accounts** tab (`默认供应商账号`).
  It lists each official vendor's `{vendor}-default` upstream account with the
  vendor, its 1.0x rate group, the effective base URL and the membership-level
  supported models. The editor selects the vendor, defaults the group to that
  vendor's 1.0x group, and saves the base URL plus the supported-model list
  through the existing generated `upstreamAccounts.update` and
  `upstreamAccountGroups.members.list/update` operations.
- The group-pool editor now configures `supportedModels` per membership using
  the same `{vendorCode, models}` declaration as the group's supported model
  list (`vendor=models`, empty models = whole vendor, empty list = inherit).
- The Default vendor accounts list header has a **New** button that opens a
  centered creation modal aligned with `sdkwork-cloudrouter`: choose an official
  vendor that has no default account yet, then submit the account name,
  authentication method/API key, base URL and one or more of the vendor's 1.0x
  modality groups (dropdown multi-select, defaulting to the preferred LLM
  group). Each selected group shows its own cloudrouter-style supported-models
  editor (catalog vendor picker, per-vendor cards, model chips, search/manual
  add) scoped to that group's modality. Creation uses one generated
  `upstreamAccounts.create` request (`accountCode` derives as
  `{vendor}-default`) carrying `memberships` (groupId/enabled/priority/
  routingWeight/supportedModels); the cloudrouter backend creates the account
  and every selected group membership atomically in one transaction.
- All model-page dialogs (create/edit model, create/edit supplier, default
  vendor edit/create, account editor, group editor, model detail, pool) use
  centered modals; group sale multipliers render with at most four decimals and
  trimmed trailing zeros (`1.0`, never `1.0000` or `1.000000000000`).
- `sdkwork-cloudrouter` persists the declaration on
  `ai_upstream_account_group_member.supported_models` (migration `0075`,
  also folded into the baseline) and applies it in routing after the group has
  been screened for model support. An unconfigured membership accepts every
  model the group supports; a configured membership overrides the group list
  for that account in that group.

## Owning module contract changes (sdkwork-cloudrouter)

- `docs/schema-registry/frontend-field-contracts.yaml`: `UpstreamAccountGroupMember`
  and `UpstreamAccountGroupMemberInput` gain `supportedModels`
  (`UpstreamAccountGroupModelListEntry[]`, max 100 entries).
- Regenerated: `generated/api/api-contract-manifest.json`,
  `generated/openapi/cloudrouter-backend-openapi.json`,
  `apis/backend-api/cloudrouter/cloudrouter-backend-api.openapi.json`, and the
  TypeScript backend SDK member types.
- `sdkwork-cloudrouter-pc` member projections now carry `supportedModels` so
  add/remove flows do not wipe existing membership configuration.

## Verification

- Enterprise admin models package: `typecheck-strict --scope own` 0 diagnostics.
- `node --test tests/enterpriseAdminModelGroupsService.test.mjs tests/enterpriseAdminModelsService.test.mjs tests/enterpriseAdminVendorCatalog.test.mjs` — 43 pass.
- `vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests` — 36 pass
  (including the default-vendor-account tab/edit test and the list-header
  creation test).
- `cargo check -p sdkwork-cloudrouter-router-service --lib` and
  `cargo check -p sdkwork-routes-cloudrouter-backend-api --lib` succeed.
- `cargo test -p sdkwork-cloudrouter-router-service --lib routing_filter::tests` — 24 pass,
  including membership-scope filter tests.
