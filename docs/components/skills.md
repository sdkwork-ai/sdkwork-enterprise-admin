# Skills

- Owning module: `sdkwork-skills`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/skills-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-skills` (`@sdkwork/enterprise-admin-pc-admin-skills`)
- Console page: `skills`

Enterprise skill packages under the WorkBuddy IA tabs (client preview / skill list / featured skills / categories / distribution policies / member custom skills): browse, search, and filter packages, inspect published artifacts (one tab per artifact version in the detail drawer, for quick switching), change lifecycle status, delete packages, manage the primary featured collection shelf (preview strip, ordered member table, enabled-only picker capped at 20 members enforced in the service), fully manage the current login scope's categories (mirroring the plugins categories panel — an organization login shows its own organization's categories and a tenant login shows the tenant-global categories; category reads have no shared fallback), and read the role-restriction visibility policy. Distribution-policy and member-custom-skill operations are not published by the owning module, so those tabs render the honest unavailable state.

The shared `SkillPickerDialog` (`src/components/SkillPickerDialog.tsx`) is the generic centered skill-selection modal exported from the package entrypoint: its header carries only the title, it searches by name/key/description, and it renders checkboxes (multi-select, the default) or radios (single-select, `multiple={false}`) with a hard selection cap, disabled rows carrying a reason, and live loading / failed-with-retry / empty / no-match states. The featured-shelf picker is its multi-select instantiation; picked keys submit in click order and the catalogue is re-read every time the dialog opens, so a skill created, renamed, enabled, or deleted since the last read is reflected.

The `/skills` list surface renders no visible page heading; the skill list tab carries four metric cards for the total skill packages and the enabled, disabled, and featured counts on the current page. Creating and editing use a wide, numbered-section drawer with required-field marks, helper text, error focus, and an immutable-identity strip while editing. The detail drawer groups package facts, includes the description, and presents artifact versions as cards with an invocation/status summary, entrypoint, capabilities, lifecycle dates, and a source-aware summary block. The artifact actions menu (and the package-row more-actions menu) offers 下载制品/Download artifact for uploaded ZIP artifacts: `drive_file` archives use the injected Drive signed download URL (the ZIP upload path used by the direct-upload form), server-stored `upload` archives use the verified `artifactContent.retrieve` endpoint, and Git/Drive-directory sources disable the action. Artifact forms offer the four owning-contract source kinds as selectable cards and show only the fields for the selected kind; the Drive URI/repository formats are checked inline, byte sizes get a locale-formatted preview, and the `upload` storage key is derived from the checksum instead of being entered manually. No SDK operation or data-ownership rule changes in this UI pass.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.skills.skillPackages.list` | Paginated package list with keyword and category filters |
| `client.skills.skillPackages.retrieve` | Read the current package version before a status update |
| `client.skills.skillPackages.create` | Create a package with its required initial artifact |
| `client.skills.skillPackages.update` | Update package fields and lifecycle status (`draft`, `active`, `disabled`, `archived`, `deleted`) |
| `client.skills.skillPackages.delete` | Delete a skill package |
| `client.skills.skillPackages.artifacts.list` | Read artifact versions for a package |
| `client.skills.skillPackages.artifacts.create` | Create an artifact version from the detail drawer |
| `client.skills.skillPackages.artifacts.update` | Edit an artifact version from the package edit drawer, detail drawer, or more-actions menu dialog; also promotes the newest draft (or newest available) artifact before a package publish action when none is published |
| `client.skills.skillPackages.artifactContent.retrieve` | Download the exact uploaded ZIP bytes of a server-stored `upload` artifact (verified sha256/size); Drive-uploaded `drive_file` ZIPs download via the injected Drive client's signed download URL; non-archive sources are disabled |
| `client.skills.skillPackages.bulkStatus` | Login-scope-wide enable/disable flip with affected-count reporting |
| `client.skills.skillCategories.list` | Login-scope category taxonomy (filters, assignment, and the categories manager) |
| `client.skills.skillCategories.retrieve` | Read the current category version before a versioned update |
| `client.skills.skillCategories.create` | Create a category in the resolved login scope |
| `client.skills.skillCategories.update` | Update a category (version read before update) |
| `client.skills.skillCategories.delete` | Delete a category |
| `client.skills.skillCategories.move` | Move a category among its siblings (`up` / `down`) |
| `client.skills.skillCategories.bulkStatus` | Login-scope-wide category enable/disable flip |
| `client.skills.skillCapabilities.list` / `retrieve` / `create` / `update` | Governed capability keys (the owning contract publishes no delete) |
| `client.skills.featuredShelves.list` / `update` / `delete` | Featured shelves (skill scope); membership capped at 20 in the service |
| `client.skills.visibilityPolicy.retrieve` / `update` | Role-restriction visibility policy (version read before update) |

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
