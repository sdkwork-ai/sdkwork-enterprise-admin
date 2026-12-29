# @sdkwork/enterprise-admin-pc-admin-models

Backend-admin feature package for the Enterprise Admin PC `models` page (enterprise AI model
management). It consumes the generated `@sdkwork/models-backend-sdk` (model catalog) and
`@sdkwork/cloudrouter-backend-sdk` (upstream suppliers, account groups, accounts, account pools)
through injected service ports and never constructs an SDK client, raw HTTP request, or credential
header itself.

## Ownership

- Owning independent modules: `sdkwork-models` (backend authority `sdkwork-models-backend-api`) for
  the model catalog; `sdkwork-cloudrouter` for upstream suppliers （官方 official / 中转站 relay),
  account groups （账号分组）, accounts, and per-group account pools （账号池）.
- Consumed SDKs: `@sdkwork/models-backend-sdk` (`client.ai.models`, `client.ai.modelVendors`) and
  `@sdkwork/cloudrouter-backend-sdk` (`client.ai.upstreamSuppliers`,
  `client.ai.upstreamAccountGroups` (+`members`), `client.ai.upstreamAccounts`).
- Surface/role: PC `backend-admin` frontend-feature package.

## Operations

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listModels({ page, pageSize, keyword?, type?, signal? })` | `client.ai.models.list` | Server-side `page` / `page_size` / `q` pagination and search plus the `model_type` modality filter (`ENTERPRISE_ADMIN_MODEL_TYPES`); returns a console-compatible `{ items, total, page, pageSize }` envelope. |
| `listVendors(signal?)` | `client.ai.modelVendors.list` | Normalizes the published nested vendor wrapper and the live flat vendor list. |
| `createModel(command)` | `client.ai.models.create` | Requires `vendorId`, `model`, `displayName`, `type`, `contextTokens`; `regionPrices` defaults to `[]`. |
| `updateModel(modelId, command)` | `client.ai.models.update` | Patches only `displayName`, `description`, and `status`; rejects empty commands. |
| `deleteModel(modelId)` | `client.ai.models.delete` | Requires the fail-closed `{ deleted: true }` server confirmation. |

All SDK failures are normalized into `EnterpriseAdminModelsServiceError` with codes
`AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT | NETWORK_FAILED |
TIMEOUT | SERVER_FAILED`. Contract-shape problems raise `EnterpriseAdminModelsValidationError`.

## Model groups service (cloudrouter)

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listSuppliers` / `createSupplier` / `updateSupplier` / `deleteSupplier` | `client.ai.upstreamSuppliers.*` | Supplier types are exactly the generated `official` / `relay` union; creates send an `Idempotency-Key`, updates/deletes send `If-Match` with the loaded `version`. |
| `listAccountGroups` / `createAccountGroup` / `updateAccountGroup` / `deleteAccountGroup` | `client.ai.upstreamAccountGroups.*` | Capability fields (supported vendors/models, modalities, routing, fallback, tags) ride on create/update; `billingSchedule` is never sent, so stored schedules are preserved. |
| `listAccounts` | `client.ai.upstreamAccounts.list` | Pool candidates with their owning supplier code; parses the embedded `memberships` read model (priority/routing weight/supported models) so account rows and editors do not fan out one `listMembers` request per group. Default-account loading asks the backend for `q=default` with `pageSize=200`; legacy responses without embedded memberships fall back to a bounded (max 6 concurrent) abortable `listMembers` read. Account rows carry `organizationId` and `billingEnabled` (default true). |
| `listMembers` / `replaceMembers` | `client.ai.upstreamAccountGroups.members.*` | Whole-pool replacement with `If-Match` group version. |
| `getModelProviderSettings` / `updateModelProviderSettings` | `client.ai.modelProviderSettings.retrieve` / `.update` | Organization client download strategy: `organization_pool` (default; one provider with the organization id routed through the default account pool) or `per_upstream` (each enabled upstream as its own provider carrying an upstream-bound `ok-` key). |
| `getModelProviderSettings` preview tab | `AdminModelsPage` | The client download strategy tab previews the resulting BirdCoder model selector, including the organization-pool provider id and per-upstream provider groups. |

All failures normalize into `EnterpriseAdminModelGroupsServiceError` with the same code set as the
catalog service; contract-shape problems raise `EnterpriseAdminModelGroupsValidationError`.

### Account organization scope and billing participation

Every account entered in Enterprise Admin is organization-scoped: the create command carries the
signed-in `organizationId` (validated as a positive numeric string when present) and the backend also
derives and persists `ai_upstream_account.organization_id` from the verified admin subject, rejecting
tenant-wide subjects and cross-organization assertions. The account editor exposes a read-only
organization id and an editable **Participates in billing** checkbox (`billingEnabled`, default
`true`): enabled accounts follow their `billingMode` (`prepay`/`postpay`) and may deduct Token Bank
balance; disabled accounts remain routable and serve traffic without Token Bank holds, debits, or
customer charges, and are marked `Not billed` in the account list. The flag is orthogonal to
`billingMode`, which only controls funding timing for participating accounts.

## Page

`AdminModelsPage({ service, groupsService, locale })` exports the React page for the console shell.
`groupsService` is optional: without it the page renders the honest unavailable state for grouping
and keeps the catalog usable.

- localized `zh-CN` / `en-US` copy (`src/i18n`),
- top account-group tabs （全部 first, then one tab per cloudrouter account group) with create-group
  action; under 全部： model catalog + suppliers views; under a group: model catalog, account pool,
  and group-configuration views,
- modality tabs (全部 first, then one tab per published read type) that filter
  the catalog server-side via the generated `modelType` query parameter, with
  roving-tabindex keyboard navigation and a per-type empty state,
- supplier management for official and relay suppliers (protocols with per-protocol base URLs): the
  supplier dialog leads with an official/relay radio group; official creation selects the vendor from
  the model vendor list and auto-fills name/adapter/code fields plus auto-checked catalog protocols
  with editable official base URLs (generated from the sdkwork-models vendor catalog by
  `scripts/generate-enterprise-admin-vendor-catalog.mjs` at the repository root), while relay
  creation checks protocols manually and keeps the default vendor optional,
- account-pool configuration: pick accounts (with their supplier), toggle enabled, set member
  priority and routing weight; saved as a whole-pool replacement,
- group capability configuration: supported vendors/models, modalities, routing strategy, fallback
  mode, priority, sale multiplier, tags, default-group promotion, and deletion,
- 220 ms debounced server-side search,
- paginated catalog table with model name, vendor, type, status, and context tokens,
- loading / empty / error states with retry,
- model detail drawer, create dialog, edit dialog, and delete confirmation.

Dialog and drawer behavior uses the global enterprise-console CSS classes only
(`ea-page-stack`, `ea-sr-only`, `ea-button`, `ea-panel`, `ea-table`, `ea-drawer`, `ea-message`,
`ea-status-badge`, `ea-pagination`, `ea-form-field`, …). The package owns no stylesheet and does not
import the shell package, so it stays free of circular dependencies.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models test
cd apps/sdkwork-enterprise-admin-pc && pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx
```

- `tests/enterpriseAdminModelsService.test.mjs` — generated-SDK-compatible fake APIs: list mapping
  and server pagination/search params, vendor normalization, create/update/delete commands, error
  normalization, malformed-payload rejection, and a source scan for raw HTTP, local persistence,
  manual authorization headers, generated transport imports, shell imports, and misplaced Han text.
- `tests/enterpriseAdminModelGroupsService.test.mjs` — fake cloudrouter APIs: supplier/group/account/
  member mapping, idempotency keys, If-Match versions, capability normalization, validation, and
  typed error mapping.
- `tests/modelsPage.ui.test.tsx` — vitest + Testing Library with a plain fake service (no SDK mock):
  loading→rows, search debounce, modality tabs, create dialog submit, error retry, delete
  confirmation, edit flow.
- `tests/modelGroupsPage.ui.test.tsx` — group tabs, supplier creation (official vendor auto-fill and
  relay radio/manual protocols), account-pool save, group capability save, group creation, and the
  unavailable-groups state.
- `tests/enterpriseAdminVendorCatalog.test.mjs` — generated vendor catalog matrix: protocol mapping,
  region resolution (no cross-region substitution for dual-region vendors), and dial-shape safety.
- `tests/modelProviderPreview.test.mjs` — download-strategy preview fallback chain (allow-list → enabled
  group/member declarations → vendor catalog), deny-list filtering, inactive supplier/account exclusion,
  organization-pool vs per-upstream providers, and the 1,000-model cap.

## Known API gap

`AdminAiModelCreateRequest.type` only accepts `chat | image | embedding | audio | video | rerank | moderation`,
and the backend normalizes only `chat`, `image`, `audio`, `embedding`, `music`, `sound-effect`, and
`video`; `music`/`sound-effect` are therefore not creatable through the published create contract and
`rerank`/`moderation` are rejected server-side. The create dialog exposes only the five creatable
types; display still renders `Music` and `SoundEffect` catalog entries.

## Supplier model whitelist and download-strategy preview

The supplier-level model allow-list is edited inside the **Upstream suppliers** edit dialog (there is no
separate model-system tab): the `模型白名单 / Model whitelist` field takes one `vendorCode=model1,model2`
per line (empty clears the allow-list so the client projection falls back to group/member declarations or
the catalog), and `Load from /v1/models` walks accounts in bounded 200-row pages, picks the supplier's
first enabled account and calls `upstreamAccounts.discoverModels`, merging the returned ids for the
supplier's default vendor into the draft without saving. Saving submits the whole supplier form with
`modelWhitelist` through `upstreamSuppliers.update` (If-Match).

The **客户端下载策略 / Client download strategy** preview mirrors the Cloud Router app-api provider
projection (`src/services/modelProviderPreview.ts`): only enabled suppliers with at least one enabled
account are projected; their models come from the allow-list, otherwise from enabled group/member
declarations, otherwise from the published model catalog of the supplier's declared vendors; the
deny-list applies last; providers expose at most 1,000 models and the document at most 64 providers.
The preview loads suppliers, accounts, account groups and the model catalog in bounded 200-row pages.
The tenant-level base tier (`organization_id = 0`) merged by the server for organization logins is not
visible to organization-scoped console reads and is not part of the preview.
