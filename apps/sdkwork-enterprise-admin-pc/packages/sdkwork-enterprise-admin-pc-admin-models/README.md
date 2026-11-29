# @sdkwork/enterprise-admin-pc-admin-models

Backend-admin feature package for the Enterprise Admin PC `models` page (enterprise AI model
catalog). It consumes the generated `@sdkwork/models-backend-sdk` through an injected service port
and never constructs an SDK client, raw HTTP request, or credential header itself.

## Ownership

- Owning independent module: `sdkwork-models` (backend authority `sdkwork-models-backend-api`).
- Consumed SDK: `@sdkwork/models-backend-sdk` (`client.ai.models`, `client.ai.modelVendors`).
- Surface/role: PC `backend-admin` frontend-feature package.

## Operations

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listModels({ page, pageSize, keyword?, signal? })` | `client.ai.models.list` | Server-side `page` / `page_size` / `q` pagination and search; returns a console-compatible `{ items, total, page, pageSize }` envelope. |
| `listVendors(signal?)` | `client.ai.modelVendors.list` | Normalizes the published nested vendor wrapper and the live flat vendor list. |
| `createModel(command)` | `client.ai.models.create` | Requires `vendorId`, `model`, `displayName`, `type`, `contextTokens`; `regionPrices` defaults to `[]`. |
| `updateModel(modelId, command)` | `client.ai.models.update` | Patches only `displayName`, `description`, and `status`; rejects empty commands. |
| `deleteModel(modelId)` | `client.ai.models.delete` | Requires the fail-closed `{ deleted: true }` server confirmation. |

All SDK failures are normalized into `EnterpriseAdminModelsServiceError` with codes
`AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT | NETWORK_FAILED |
TIMEOUT | SERVER_FAILED`. Contract-shape problems raise `EnterpriseAdminModelsValidationError`.

## Page

`AdminModelsPage({ service, locale })` exports the React page for the console shell:

- localized `zh-CN` / `en-US` copy (`src/i18n`),
- 220 ms debounced server-side search,
- paginated catalog table (8 rows per page) with model name, vendor, type, status, and context tokens,
- loading / empty / error states with retry,
- model detail drawer, create dialog, edit dialog, and delete confirmation.

Dialog and drawer behavior uses the global enterprise-console CSS classes only
(`ea-page-stack`, `ea-page-intro`, `ea-button`, `ea-panel`, `ea-table`, `ea-drawer`, `ea-message`,
`ea-status-badge`, `ea-pagination`, `ea-form-field`, …). The package owns no stylesheet and does not
import the shell package, so it stays free of circular dependencies.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models test
cd apps/sdkwork-enterprise-admin-pc && pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx
```

- `tests/enterpriseAdminModelsService.test.mjs` — generated-SDK-compatible fake APIs: list mapping
  and server pagination/search params, vendor normalization, create/update/delete commands, error
  normalization, malformed-payload rejection, and a source scan for raw HTTP, local persistence,
  manual authorization headers, generated transport imports, shell imports, and misplaced Han text.
- `tests/modelsPage.ui.test.tsx` — vitest + Testing Library with a plain fake service (no SDK mock):
  loading→rows, search debounce, create dialog submit, error retry, delete confirmation, edit flow.

## Known API gap

`AdminAiModelCreateRequest.type` only accepts `chat | image | embedding | audio | video | rerank | moderation`,
and the backend normalizes only `chat`, `image`, `audio`, `embedding`, `music`, `sound-effect`, and
`video`; `music`/`sound-effect` are therefore not creatable through the published create contract and
`rerank`/`moderation` are rejected server-side. The create dialog exposes only the five creatable
types; display still renders `Music` and `SoundEffect` catalog entries.
