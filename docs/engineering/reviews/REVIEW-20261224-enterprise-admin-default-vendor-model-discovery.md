# Default vendor account model discovery and custom model entry (2026-12-24)

## Scope

- `/models` **Default vendor accounts** group editors keep the `{vendorCode, models}`
  membership declaration (no entry inherits group models, `models: []` supports all
  vendor models, a non-empty list is explicit) and add two operator paths:
  - type custom model IDs (comma/newline separated, trimmed, case-insensitively
    deduplicated, bounded at 200) with the add input;
  - click **Fetch available models** to call the new generated
    `upstreamAccounts.discoverModels` operation, then pick from the returned catalog
    in a nested accessible picker modal (search, visible select-all/clear, configured
    models the upstream did not list are preserved, at least one model is required to
    confirm).
- The create action in the **Default vendor accounts** toolbar is now one split
  button labelled **新建账号和模型** (`New account & models`) with a dropdown menu:
  - **新建官方直连** opens the existing official direct default account dialog
    (choose an official vendor, API key, base URL, 1.0x groups and supported
    models);
  - **新建中转站** opens a relay onboarding dialog modeled on sdkwork-cloudrouter's
    relay upstream provider form: supplier name/display name, adapter code, base
    URL, selectable LLM protocols with per-protocol base URL inputs (Anthropic
    strips a trailing `/v1`), and multi-select supported vendors (default all
    catalog vendors). Submitting calls one service command that creates the relay
    supplier, replaces its API-key auth method (`api-key`), reloads the supplier
    version, replaces protocol endpoints with the supported vendor bindings, and
    creates the account with the selected group memberships; the account's
    supported models inherit the selected groups.
- The editor state is quiet: a compact status label (`Inherits group`, `All models`,
  `N models`) plus the action row, no redundant explanatory paragraphs. The default
  vendor create/edit modals widen to 860px and the picker to 680px.
- Discovery uses the form's current base URL, supplier, and auth method. In edit mode
  the server resolves the account's stored active credential; in create mode the
  operator-entered API key travels only in the request body and is never persisted
  by discovery.

## Owning module contract changes (`sdkwork-cloudrouter`)

- New backend operation `upstreamAccounts.discoverModels`
  (`POST /backend/v3/api/ai/upstream_accounts/discover_models`,
  permission `cloudrouter.upstreamAccounts.manage`) reads supplier/account/auth
  state under the resolved `(tenant_id, organization_id)` scope, optionally decodes
  the stored active credential, calls the provider's `GET /v1/models` through the
  SSRF-hardened `UpstreamProviderEndpoint`, and returns sanitized metadata plus
  unique model IDs (data/models arrays, `models/` prefix stripped, deduplicated,
  capped at 1000). Upstream error text and credentials never appear in responses.
- `UpstreamProviderEndpoint` gains `discover_models`; verification keeps its existing
  contract (`data` array required) while sharing the hardened fetch path.
- Regenerated: `docs/schema-registry/frontend-field-contracts.yaml`,
  `generated/api/api-contract-manifest.json`, backend OpenAPI authority/copy,
  route manifest and Rust route manifest, and the TypeScript backend SDK plus
  runtime bundle. CloudRouter PC exports the new request/response types from
  `@sdkwork/cloudrouter-pc-admin-core/sdk` and `upstreamService.ts` calls the
  generated method.

## Verification

- Enterprise admin models package: `pnpm --filter
  @sdkwork/enterprise-admin-pc-admin-models typecheck` — 0 diagnostics.
- `node --test tests/*.test.mjs` in the models package — 49 pass (including
  discovery parsing, draft vs saved-account command, validation, upstream 502
  mapping, and relay onboarding sequence/validation).
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests`
  — 41 pass (including edit fetch picker, create fetch + custom model, preserved
  unlisted models, discovery error state, create dropdown, relay dialog, and the
  existing model catalog tests).
- CloudRouter: API contract manifest/OpenAPI/materialization/standard-extension
  checks current; `check-api-operation-patterns`, `check-api-response-envelope`,
  and `check-tenant-isolation-sql` pass; CloudRouter PC admin-upstream typecheck
  passes; backend SDK verify passes.
- Residual environment note: native Rust recompilation of the cloudrouter crates
  could not complete in this session because `aws-lc-sys` C build / WSL memory
  limits failed before reaching the touched Rust crates; the Rust source changes
  and SQL scope clauses were reviewed against the port trait and route handler
  contracts.
