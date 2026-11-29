# Models

- Owning module: `sdkwork-models`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/models-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models` (`@sdkwork/enterprise-admin-pc-admin-models`)
- Console page: `models`

Enterprise AI model catalog: browse, search, create, update, and delete models, and read the vendor directory.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.ai.models.list` | Paginated model catalog list with server-side keyword search (`q`, `page`, `pageSize`) |
| `client.ai.models.create` | Create a model from a supported vendor and one of the seven canonical model types |
| `client.ai.models.update` | Update display name, description, or active/inactive status |
| `client.ai.models.delete` | Delete a model; treated as not found unless the backend confirms `deleted: true` |
| `client.ai.modelVendors.list` | Vendor directory used by filters and the create dialog |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.models`).

## Integration Rules

- The package receives `client.ai.models` and `client.ai.modelVendors` through its typed port and never constructs SDK clients, URLs, headers, or raw HTTP.
- Catalog list, search, and pagination stay server-side; the page only projects the response into console view types.
- A missing or failed client yields a typed unavailable error and an honest page state, never local records.

## Model Type Contract

The generated create/update wire enum is the canonical set: `chat`, `image`, `embedding`, `audio`,
`video`, `rerank`, `moderation`. The owning module keeps legacy `music`/`sfx`/`text`/`speech` labels as
server-only aliases that normalize into those canonical capabilities; the console offers exactly the
seven generated values. The published read enum is unchanged, so a stored `rerank` model renders as
`Embedding` and `moderation` as `Chat` per the module's capability→model-type alignment.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
