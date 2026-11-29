# Prompts And Custom Instructions

- Owning module: `sdkwork-prompts`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/prompts-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-prompts` (`@sdkwork/enterprise-admin-pc-admin-prompts`)
- Console page: `instructions`

Custom instructions and prompt templates: browse definitions, create a definition with an initial version, inspect versions and bindings, and publish a version.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.promptsAdmin.prompts.admin.definitions.list` | Paginated definition list with keyword search |
| `client.promptsAdmin.prompts.admin.definitions.create` | Create a prompt definition |
| `client.promptsAdmin.prompts.admin.versions.list` | Read versions of a definition |
| `client.promptsAdmin.prompts.admin.versions.create` | Create the initial version for a new definition |
| `client.promptsAdmin.prompts.admin.versions.publish` | Publish a version after checking it belongs to the selected definition |
| `client.promptsAdmin.prompts.admin.bindings.list` | Read bindings for a definition |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.instructions`).

## Integration Rules

- A definition create is followed by an initial version create; the returned definition carries the new latest version id.
- Publishing verifies the returned version belongs to the requested definition before the page treats it as published.
- The package never constructs SDK clients, raw HTTP, or local business storage; an absent client yields an honest unavailable state.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-prompts typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-prompts test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
