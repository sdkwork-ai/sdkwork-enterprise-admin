# One-click default account initialization (2026-12-25)

## Scope

- `/models` **Default vendor accounts** gains a toolbar **One-click initialize**
  (`一键初始化`) action. The browser dispatches one generated
  `upstreamAccounts.initializeDefaults` request
  (`POST /backend/v3/api/ai/upstream_accounts/initialize_defaults`) and renders
  the returned supplier/group/account counts; it keeps no default catalog,
  modality or vendor list of its own.
- Default account rows now include relay `*-default` accounts alongside the
  official `{vendor}-default` accounts. Relay rows show the relay supplier name,
  code, effective base URL and the relay 1.0x group chips; editing a relay
  default account manages its 1.0x relay groups and base URL while supported
  models stay inherited from the group declaration.
- The owning `sdkwork-cloudrouter` backend owns the complete default plan so a
  server upgrade changes the initialized defaults without repackaging already
  released clients:
  - seeds every bundled official vendor supplier (including DeepSeek, OpenAI,
    Anthropic, Gemini, Alibaba/Qwen, Moonshot/Kimi, Zhipu and ByteDance/Doubao)
    plus the SDKWork and BirdCoder relay suppliers;
  - creates the official 1.0x modality groups from the `sdkwork-models` catalog;
  - creates per-brand relay 1.0x groups for LLM, video, image, music, voice
    (`声音`) and sound effects (`音效`) with the catalog models of each kind;
  - creates the missing `{vendor}-default` official accounts and
    `{supplier}-default` relay accounts bound to those groups.
- Initialization is idempotent per resolved `(tenant_id, organization_id)`:
  existing suppliers, groups and accounts are preserved, and a repeated call
  only creates what is still missing.

## Owning module contract changes (`sdkwork-cloudrouter`)

- Added `POST /backend/v3/api/ai/upstream_accounts/initialize_defaults`
  (`upstreamAccounts.initializeDefaults`) with request `{ locale? }` and
  response fields `locale`, `suppliersTotal/Created/Updated/Skipped`,
  `groupsCreated/Skipped`, `accountsCreated/Skipped` and `items` (per target
  account: vendor/supplier identity, account code/name, group codes, `created`
  or `skipped`).
- Regenerated the backend OpenAPI authority/copy, route manifest, Rust route
  manifest, `apis/manifest.json`, backend SDK snapshots, TypeScript generated
  transport client and runtime bundle.

## Verification

- Enterprise admin models package: `pnpm --filter
  @sdkwork/enterprise-admin-pc-admin-models typecheck` — 0 diagnostics.
- `node --test tests/enterpriseAdminModelGroupsService.test.mjs` — 22 pass
  (including `initializeDefaultAccounts` forwarding and response parsing).
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests`
  — 2 files / 46 tests pass (including one-click initialization success,
  failure and in-flight disabled state, row-builder relay filtering, relay
  default row rendering, and relay default account group-membership editing).
- CloudRouter backend unit tests in
  `default_account_initialization.rs` cover relay group modality coverage,
  idempotent existing-group skipping, localized voice/sound-effect separation,
  official + relay default account plans (group scoping, duplicate official
  suppliers, already-existing accounts, absent relay suppliers), the keyless
  1.0x account creation command payload, and created/skipped item projection —
  9 tests; native `cargo test` remains blocked in this environment by the
  `aws-lc-sys` MSVC build failure recorded below.
- CloudRouter: `node tools/sync-cloudrouter-api-standard-extensions.mjs
  --apply`, `node tools/generate-cloudrouter-http-route-manifest-rs.mjs
  --apply`, `node scripts/materialize-apis-contracts.mjs --apply`, backend SDK
  generation + runtime build, `python -B -m tools.api_contract_manifest --root
  . --check` and `check-api-operation-patterns.mjs --workspace .` pass.
- Enterprise admin `node --test tests/repository-contract.test.mjs` — 40/41
  pass; the one failure is the pre-existing deployment-validator environment
  gap (`yaml package not found` in `sdkwork-deployments`), unrelated to this
  change.
- Residual environment note: `cargo check -p
  sdkwork-routes-cloudrouter-backend-api --lib` could not reach the touched
  crate because `aws-lc-sys`'s MSVC build script fails in this Windows
  environment (the same native-toolchain limitation recorded in earlier
  rounds). The Rust changes are a new handler module plus route registration
  using existing store methods; they still need a native/WSL cargo check and
  Rust unit tests in an environment where the crypto crate builds.
