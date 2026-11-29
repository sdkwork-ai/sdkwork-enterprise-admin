# @sdkwork/enterprise-admin-pc-admin-experts

Backend-admin expert catalog service and read-only page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-agents` generated backend SDK through the injected
  `EnterpriseAdminExpertsApis` port; it never constructs an HTTP client, URL, tenant selector,
  or credential header.
- Projects `ExpertRecord`, `ExpertDivisionRecord`, `ExpertTeamRecord`, and `ExpertPersonaRecord`
  into console views. The console renders only fields the owning module returns; it derives,
  guesses, or caches no business record.
- Owns the `experts` console page: server-paginated and server-searched expert list with a division
  filter, loading / empty / error+retry states, and an accessible read-only detail drawer that also
  lists the expert team membership from the Agents catalog. The catalog is read-only by design —
  this package exposes no mutation.
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.

## Owning operations

The owning `sdkwork-agents` backend authority exposes the read-only expert catalog at
`/backend/v3/api/ai/...`; this package consumes the generated `@sdkwork/agents-backend-sdk`
namespace `client.ai.agents`:

| Service method | Generated call | Permission |
| --- | --- | --- |
| `listExperts` | `ai.agents.experts.list` | `ai.agents.read` |
| `listDivisions` | `ai.agents.experts.divisions.list` | `ai.agents.read` |
| `listTeams` | `ai.agents.expertTeams.list` | `ai.agents.read` |
| `listPersonas` | `ai.agents.expertPersonas.list` | `ai.agents.read` |

`listPersonas` is the catalog locale sync read (the whole persona catalog), so the page does not
call it; the page consumes the paginated expert list plus the small division and team catalogs.

## Exports

- `.` — `createEnterpriseAdminExpertsService`, typed service errors, console view types, parsers,
  message helpers, and the structural `EnterpriseAdminExpertsApis` port.
- `./page` — `AdminExpertsPage`, rendered with an injected `EnterpriseAdminExpertsService` and locale.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-experts typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-experts test
```

See `specs/component.spec.json` for the machine-readable contract.
