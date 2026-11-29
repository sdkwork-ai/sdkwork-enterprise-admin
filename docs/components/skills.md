# Skills

- Owning module: `sdkwork-skills`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/skills-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-skills` (`@sdkwork/enterprise-admin-pc-admin-skills`)
- Console page: `skills`

Enterprise skill packages: browse, search, and filter packages, inspect published artifacts, change lifecycle status, and delete packages.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.skills.skillPackages.list` | Paginated package list with keyword and category filters |
| `client.skills.skillPackages.retrieve` | Read the current package version before a status update |
| `client.skills.skillPackages.update` | Update package lifecycle status (`draft`, `active`, `disabled`, `archived`, `deleted`) |
| `client.skills.skillPackages.delete` | Delete a skill package |
| `client.skills.skillPackages.artifacts.list` | Read published artifact versions for a package |
| `client.skills.skillCategories.list` | Category directory used by filters |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.skills`).

## Integration Rules

- Category and artifact pagination is walked by the service in bounded pages; no unbounded fetch loop and no client-side invented entries.
- Status updates read the current version first so the backend can reject stale writes with a conflict.
- The package never constructs SDK clients, raw HTTP, or local business storage; an absent client yields an honest unavailable state.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
