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
| `client.ai.models.create` | Create a model from a supported vendor, type, and context limit |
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

## Known Owning-Module Gap

`sdkwork-models` rejects `rerank` and `moderation` on model create, so the create dialog offers the five supported creatable types (chat, image, audio, embedding, video). Catalog display still renders every returned type. The gap is tracked in section 8.2 of the matrix.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-models test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
