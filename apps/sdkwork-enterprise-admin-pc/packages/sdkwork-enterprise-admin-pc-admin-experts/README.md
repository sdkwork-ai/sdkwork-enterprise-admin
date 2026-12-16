# @sdkwork/enterprise-admin-pc-admin-experts

Backend-admin expert catalog service and read-only page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-agents` generated backend SDK through the injected
  `EnterpriseAdminExpertsApis` port; it never constructs an HTTP client, URL, tenant selector,
  or credential header.
- Projects `ExpertDetailRecord`, `ExpertCollectionRecord`, `ExpertRecord`, `ExpertDivisionRecord`,
  `ExpertTeamRecord`, and `ExpertPersonaRecord` into console views. The console renders only
  fields the owning module returns; it derives, guesses, or caches no business record.
- Owns the `experts` console page with the WorkBuddy enterprise IA tabs (client preview aligned section by section with the member client's markets expert catalog — curated collections shelf, experts/teams switch, comprehensive/popular/latest sort, division chips, and market cards with served usage figures and the summon affordance opening the admin detail drawer — expert list
  with 专家 / 专家团 morphology sub-tabs, featured experts, read-only categories, distribution
  policies, usage statistics): server-paginated and server-searched expert list with a category
  filter, localized `nameEn`/`descriptionEn` display, loading / empty / error+retry states, and an
  accessible detail drawer that reads one expert detail per open (persona, persona locales, and the
  persona content SHA-256) and also lists the expert team membership from the Agents catalog. The
  seeded catalog itself stays read-only; tenant experts are created through the shared managed-agent
  flow (system-generated expert slug, visible roles), tenant teams and featured shelves are managed,
  and call statistics present turn usage joined to catalog experts. Expert teams carry their own
  avatar (`avatarUri`, a Drive locator or `https://` URL): the team form uploads it through the Drive
  port before the upsert (tri-state on the wire — omitted keeps the stored avatar, an explicit removal
  clears it) and the teams table and client preview render the served image, falling back to a
  deterministic team-initial/glyph when none was uploaded. The featured picker is the reusable
  centered `ExpertPickerDialog` exported from the package entrypoint (multi-select by default,
  `multiple={false}` for single-select, `children` slot for the new shelf's title/code fields, own
  stylesheet): picks submit in click order, the catalogue is re-read every time the dialog opens, and
  load failures render with a retry action. Shelf editing picks each member
  expert through the shared pc-ui `CatalogItemField`/`CatalogItemPickerDialog`
  popup (no dropdowns): names render via `expertLocalizedName` for the active
  locale while the other locale's name/description stay searchable, adding a
  member opens its popup, and already-added experts are disabled with a
  localized reason. Distribution policies render an
  honest unavailable state: the owning backend publishes no such operation yet (see the page SDK
  matrix §8.2).
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.

## Owning operations

The owning `sdkwork-agents` backend authority exposes the read-only expert catalog at
`/backend/v3/api/ai/...`; this package consumes the generated `@sdkwork/agents-backend-sdk`
namespace `client.ai.agents`:

| Service method | Generated call | Permission |
| --- | --- | --- |
| `listExperts` | `ai.agents.experts.list` | `ai.agents.read` |
| `retrieveExpert` | `ai.agents.experts.retrieve` | `ai.agents.read` |
| `listDivisions` | `ai.agents.experts.divisions.list` | `ai.agents.read` |
| `listTeams` | `ai.agents.expertTeams.list` | `ai.agents.read` |
| `listPersonas` | `ai.agents.expertPersonas.list` | `ai.agents.read` |
| `listCollections` | `ai.agents.expertCollections.list` | `ai.agents.read` |
| `createExpert` / avatar / package | `ai.agents.create/retrieve/update`, `ai.agents.status.create`, Drive upload port | `ai.agents.read` (create flow) |
| `listFeaturedShelves` / `upsertFeaturedShelf` / `deleteFeaturedShelf` | `ai.agents.featuredShelves.list/update/delete` | `ai.agents.read` (shelf admin) |
| `retrieveExpertUsage` / `retrieveExpertDepartmentUsage` / `exportExpertUsage` | `ai.agents.usage.summary.retrieve` (application/department groups), `ai.agents.usage.exports.create` | `ai.agents.read` (usage admin) |

`listPersonas` is the catalog locale sync read (the whole persona catalog), so the page does not
call it; the page consumes the paginated expert list, the small division/team/collection catalogs,
and one expert detail read per opened drawer. Team membership is derived from the team catalog the
page already loads, so no separate team detail read is needed.

The detail and collection projections validate every field they render. A persona is rendered
verbatim: an empty persona stays empty, and an unsupported `personaLocale`/`personaLocales` value
is a typed validation failure rather than a guessed value.

A catalog **list** 404 is reported as `CATALOG_UNAVAILABLE`, not `NOT_FOUND`: the owning list
handlers answer an empty catalog with `200` and an empty list, so a 404 means the deployed gateway
has not registered the backend-admin expert routes. The page renders the actionable deployment
message; `retrieveExpert` keeps `NOT_FOUND` for a genuinely missing expert or persona. The FE↔BE
contract is checked by `apps/sdkwork-enterprise-admin-pc/tests/experts.backend-contract.test.mjs` and
the probe/remediation steps live in `docs/runbooks/experts-backend-alignment.md`.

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
