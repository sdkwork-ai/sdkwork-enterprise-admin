# @sdkwork/enterprise-admin-pc-admin-prompts

Backend-admin custom instructions (prompt templates) feature for the SDKWork Enterprise Admin PC
surface. The package renders the `instructions` console page against the generated
`@sdkwork/prompts-backend-sdk` and exposes the typed service port used by the composition root.

## Ownership

- Owning independent module: `sdkwork-prompts`
- Generated SDK: `@sdkwork/prompts-backend-sdk` (workspace member, installed)
- SDK client property path: `client.promptsAdmin.prompts.admin`
  (`definitions.list/create`, `versions.list/create/publish`, `bindings.list`)
- This package owns no backend, route, database, or HTTP contract. It never imports generated
  transport internals, raw HTTP clients, credential headers, or the shell package.

## Public entrypoints

- `.` — service factory, typed commands, parsed projection types, typed errors, and i18n copy.
- `./page` — `AdminInstructionsPage` React component.

## Composition wiring

```ts
import { createEnterpriseAdminPromptsService } from '@sdkwork/enterprise-admin-pc-admin-prompts';
import { AdminInstructionsPage } from '@sdkwork/enterprise-admin-pc-admin-prompts/page';

const promptsClient = createClient({
  baseUrl: backendApiBaseUrl,
  tokenManager: iamTokenManager,
  platform: 'pc',
});

const promptsService = createEnterpriseAdminPromptsService(promptsClient.promptsAdmin.prompts.admin);

<AdminInstructionsPage service={promptsService} locale={locale} />
```

The page renders loading, empty, error-with-retry, pagination (page size 8), a debounced keyword
search, a create dialog (name, description, content, category), and a detail drawer that shows the
definition metadata, the latest content, and the version history with a publish action.

## Supported operations

| Service method | Generated SDK operation | Notes |
| --- | --- | --- |
| `listDefinitions({ keyword, page, pageSize })` | `definitions.list` | Server-side pagination and `q` search. |
| `createDefinition({ name, description?, content, category? })` | `definitions.create` + `versions.create` | Derives a stable `promptKey`, then creates version `1` with the content. |
| `listVersions(definitionId)` | `versions.list` | Version history for the detail drawer. |
| `publishVersion(definitionId, versionId)` | `versions.publish` | Verifies the published version belongs to the definition. |
| `listBindings(definitionId)` | `bindings.list` | Read-only binding projection for consumers. |

Not supported by the generated backend SDK: definition update/delete, version render, and binding
mutation. The console does not fake those capabilities. App-level template operations
(`templates.*`, `agentTemplates.list`) belong to `@sdkwork/prompts-app-sdk` and are not part of this
backend-admin package.

## Verification

```bash
pnpm exec tsc --noEmit -p apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-prompts/tsconfig.json
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-prompts/tests/enterpriseAdminPromptsService.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-prompts/tests/instructionsPage.ui.test.tsx # from apps/sdkwork-enterprise-admin-pc
```

Or through the package scripts:

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-prompts typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-prompts test
```
