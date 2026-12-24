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
  button labelled **新建账号和模型** (`New account & models`) whose dropdown menu
  opens on pointer hover (and on click/keyboard for touch, Escape and outside
  click close; the hover bridge keeps the pointer path to the menu inside the
  popover):
  - **新建官方直连** opens the official direct default account dialog, which
    selects an official upstream supplier through a popup picker (showing
    supplier code, vendor, and default base URL), then account name, auth
    method, API key, base URL, 1.0x groups and supported models;
  - **新建中转站** opens the relay account dialog with the upstream supplier
    picker first, then after selecting a relay supplier through the same popup
    picker, account name, authentication method, API key and account groups.
    Submitting creates the account linked to the selected upstream supplier with
    the selected group memberships; the account's supported models inherit the
    selected groups. Relay suppliers themselves are maintained uniformly in the
    renamed **上游供应商** (`Upstream suppliers`) tab.
- The **上游供应商** (`Upstream suppliers`) tab **新增上游供应商** action is also a
  hover-triggered dropdown menu. Its **新增官方上游供应商** (`Add official upstream supplier`)
  and **新增中转站上游供应商** (`Add relay upstream supplier`) entries open two independent
  supplier creation dialogs without a type radio group: the official dialog
  shows the official vendor selector with auto-filled protocols/addresses, and
  the relay dialog shows manual protocols and a dropdown multi-select for
  supported vendors (selected vendors render as removable tags).
  Editing an existing supplier keeps the official/relay type selector.
- The upstream supplier picker in the official/relay account creation dialogs
  also supports creating a supplier in place: a contextual **新增官方上游供应商** /
  **新增中转站上游供应商** button opens the matching supplier creation dialog
  nested above the picker, and the saved supplier is registered in the account
  view and left selected in the picker. The picker trigger stays available even
  when no supplier exists yet.
- The Upstream suppliers toolbar type filter is a segmented radio group
  (**全部** / **官方** / **中转站**) instead of a select dropdown, so the active
  filter is visible at a glance.
- The suppliers table's **支持厂商编码** column keeps long vendor-code lists in
  a bounded column with a single-line ellipsis and a **展开** / **收起** toggle;
  clicking the cell expands the full list to wrap in place, and the collapsed
  view exposes the full text as a tooltip.
- The model catalog view no longer offers **新增模型** / **Add model**:
  the catalog is application-level shared data, so organization-level
  creation is removed while detail, edit, delete, status toggle, search,
  modality tabs, and pagination remain. Empty-state copy is read-only.
- Dropdown audit: every dropdown backed by a dynamic list now has a search
  input that filters options. Account-group and supported-vendor multi-selects
  filter inside their portal popovers; the supplier official-vendor selector,
  the account-editor upstream-supplier selector, and the group-editor
  vendor/blocked-vendor selectors use a shared searchable portal select.
  Small fixed-enum selects (status, type, region, page size, auth method) stay
  native selects.
- The editor state is quiet: a compact status label (`Inherits group`, `All models`,
  `N models`) plus the action row, no redundant explanatory paragraphs. The default
  vendor create/edit modals widen to 860px and the picker to 680px.
- Account-group and supported-vendor multi-select panels render in a body portal
  with fixed positioning, so opening them overlays the dialog without expanding
  the form or adding an outer scrollbar; they stay above nested modals.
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
- `node --test tests/*.test.mjs` in the models package — 47 pass (including
  discovery parsing, draft vs saved-account command, validation, upstream 502
  mapping, and supplier/account SDK contracts).
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests`
  — 40 pass (including edit fetch picker, create fetch + custom model, preserved
  unlisted models, discovery error state, hover create dropdown, official and
  relay upstream-supplier picker creation, and the existing model catalog tests).
- CloudRouter: API contract manifest/OpenAPI/materialization/standard-extension
  checks current; `check-api-operation-patterns`, `check-api-response-envelope`,
  and `check-tenant-isolation-sql` pass; CloudRouter PC admin-upstream typecheck
  passes; backend SDK verify passes.
- Residual environment note: native Rust recompilation of the cloudrouter crates
  could not complete in this session because `aws-lc-sys` C build / WSL memory
  limits failed before reaching the touched Rust crates; the Rust source changes
  and SQL scope clauses were reviewed against the port trait and route handler
  contracts.
