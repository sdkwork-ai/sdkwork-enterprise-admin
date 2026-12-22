# @sdkwork/enterprise-admin-pc-admin-skills

Backend-admin enterprise skill package service and page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-skills` generated SDK through the injected
  `EnterpriseAdminSkillsApis` port; it never constructs an HTTP client or auth header.
- Projects `SkillPackageRecord`, `SkillCategoryRecord`, and `SkillArtifactRecord` into console views.
- Owns the `skills` console page under the documented IA tabs (client preview / skill list /
  featured skills / categories / distribution policies / member custom skills), mirroring the
  experts page: server-paginated package list, keyword search, category filter, status badge,
  enable/disable toggle, delete confirmation, and a detail drawer whose artifacts are presented
  as one tab per artifact version for quick switching (arrow-key navigable). Featured skills
  manage the primary collection shelf (preview strip, ordered member table with move/remove,
  enabled-only picker capped at 20 members, enforced in the service); the picker itself is the
  reusable centered `SkillPickerDialog` exported from the package entrypoint (multi-select by
  default, `multiple={false}` for single-select, own stylesheet); the categories tab fully
  manages the login-scope categories mirroring the plugins panel (search/status filter, create/edit
  dialog with parent descendant exclusion, sibling move, delete confirmation, scope-wide bulk flips,
  jump-to-filtered-list) over `skillCategories.create/update/delete/move` + `bulkStatus`. The owning
  module scopes category reads exactly to the verified login: an organization login shows and edits
  its own organization's categories, and a tenant login shows and edits the tenant-global
  (`organization_id = 0`) categories; there is no shared category fallback;
  the client preview and its featured strip read the same resolved organization lane from
  `marketplace.list` / `featuredShelves.list` (an organization login never receives another
  organization's or the tenant-global catalog), and the preview catalog scrolls inside the
  fill-page panel so a long featured + recommended grid stays reachable;
  distribution-policy / member-custom-skill surfaces render the honest unavailable state because
  the owning module publishes no such operations.
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.
- The `/skills` list shows a page header with current-page counters. The create/edit drawer is a wide numbered-section form with required markers, helper text, validation focus, and an immutable skill-key/code strip in edit mode. The detail drawer groups package facts, shows the description, and renders artifact versions as cards with source details parsed from the owning SDK. Artifact forms render only the fields for the selected source kind, validate Drive/Git formats inline, preview byte sizes, and derive the `upload` storage key from the checksum.

## Exports

- `.` — `createEnterpriseAdminSkillsService`, typed service errors, console view types, message
  helpers, and the structural `EnterpriseAdminSkillsApis` port.
- `./page` — `AdminSkillsPage`, rendered with an injected `EnterpriseAdminSkillsService` and locale.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-skills test
```

See `specs/component.spec.json` for the machine-readable contract.
