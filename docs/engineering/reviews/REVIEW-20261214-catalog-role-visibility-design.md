# Catalog Role Visibility — Unified Retrofit Design

Status: implemented 2026-12-14 (frontend); appstore backend contract specified, not yet published
Owner: sdkwork-enterprise-admin
Authority: `REVIEW-20261129-enterprise-admin-page-sdk-matrix.md` (ownership rows),
`../../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`, `../../../sdkwork-specs/BACKEND_UI_SPEC.md`,
`../../../sdkwork-specs/API_SPEC.md` §10 (server-resolved tenant/role scope)

## 1. Requirement

Skills (技能), experts (专家), plugins (插件), applications (应用), and connectors (连接器) must all
support restricting display by IAM role: different roles see different catalog data, and every resource
must also support the "all roles" mode. Role assignment happens **in the operations** — a row-level
"设置可见角色" (Set visible roles) popup on every list — and in create/edit forms as a **role picker**
(tick roles from the IAM directory), never as hand-typed comma-separated codes.

## 2. Verified Backend Semantics (evidence, not assumption)

Every owning module that publishes role grants uses the identical wire contract, verified in the
owning repositories' sources and OpenAPI authorities:

| Module | Per-resource grant | Empty list meaning | Enforcement gate | Viewer roles |
| --- | --- | --- | --- | --- |
| `sdkwork-skills` | `allowedRoleCodes` on package create/update; `skills_visibility_grant` rows | Open to every role (`apis/README.md`: "records open to every role (empty `allowedRoleCodes`)") | Tenant `visibilityPolicy.role_restriction_enabled`; SQL predicate added only when enabled (`role_restricted_predicate` in `sdkwork-intelligence-skills-repository-sqlx/src/postgres.rs`) | Server-resolved from the credential on app-api (`role_codes` filter semantics documented in `apis/README.md`) |
| `sdkwork-plugins` | `allowedRoleCodes` on plugin create/update (`normalize_allowed_role_codes`, max 64) | Open to every role (`CatalogViewFilter::allows`) | `pluginsAdmin.getVisibilityPolicy/updateVisibilityPolicy` | Server-resolved |
| `sdkwork-mcp` | `allowed_role_codes` + `role_restricted` flag per server (max 64) | `role_restricted = FALSE` rows pass for every viewer | `mcpAdmin.getVisibilityPolicy/updateVisibilityPolicy` | Server-resolved |
| `sdkwork-agents` | `allowed_role_codes` on managed agents/teams/shelves | `jsonb_array_length(allowed_role_codes) = 0` rows pass for every viewer (repository contract tests) | `agents.visibilityPolicy.retrieve/update` | Server-resolved |
| `sdkwork-appstore` | **None.** No `allowedRoleCodes` in any backend/app API authority (verified by scan); only storefront `visible/hidden/featured` | n/a | n/a | n/a |

Consequences the UI must state honestly:

1. Per-resource grants are **stored** regardless of the catalog policy, but **enforced only while the
   tenant policy `roleRestrictionEnabled` is on**. A restricted grant under a disabled policy changes
   nothing on the member side until an operator enables the policy.
2. The client never sends viewer role codes or tenant ids (API_SPEC §10); the owning server resolves
   the caller's roles from the verified credential and filters app-api catalog reads accordingly.
   "Different roles see different data" is therefore a server-side property of the published
   contracts above — this console's job is faithful grant administration, not client-side filtering.
3. Grant lists are capped at 64 codes and pattern-validated per module (`ROLE_CODE_PATTERN` and
   equivalents in each feature service).

## 3. Unified Model (pc-core)

`@sdkwork/enterprise-admin-pc-core` `src/roleVisibility.ts` (framework-neutral):

- `RoleVisibilityMode = 'all' | 'restricted'` — `all` （所有角色可看） maps to the explicit empty
  grant list, which also **clears** a previous restriction on update; `restricted` （指定角色可看）
  maps to the normalized non-empty selection.
- `normalizeRoleVisibilityCodes` (trim, drop empties, case-insensitive de-dupe),
  `parseRoleVisibilityCodesInput`, `roleVisibilityModeForCodes`,
  `roleVisibilityCodesForMode`, `validateRoleVisibilitySelection`
  (`SELECTION_REQUIRED` / `TOO_MANY_CODES`, cap mirrors every backend),
  `mergeRoleVisibilityOptions` (directory options + stored codes the directory no longer returns,
  kept checked so legacy grants stay visible and removable).
- `RoleOptionsPort.listRoleOptions(signal?)` — the injected role directory. The composition root
  (`enterpriseAdminRuntime.ts`) adapts the IAM service's paged `roles.list` projection to
  `{code, label}` options. Pages never import the IAM SDK.

## 4. UI Standard

One picker interaction on every surface, rendered by a per-package
`RoleVisibilityField` following each package's existing dialog/i18n conventions:

- Mode radios: **所有角色可看** / **指定角色可看**, with a hint per mode.
- Restricted mode lists IAM roles as checkboxes (`名称 (code)`). **No manual code entry anywhere.**
  If the directory port is absent or fails, the picker degrades to the resource's already-stored
  codes (still checkboxes, still removable) plus an explicit notice — it never fabricates roles and
  never falls back to a text field.
- Restricted mode with zero selected roles is a validation error at submit
  (`roleVisibilitySelectRequired`); the service still enforces pattern/cap rules server-side.
- Quick-edit popups additionally read the catalog policy and state its effect in plain copy
  (`roleVisibilityPolicyEnabled` / `roleVisibilityPolicyDisabled`), so operators are never led to
  believe a saved grant is live when the tenant switch is off. Enabling the switch stays in the
  existing per-catalog policy dialogs （下发策略）.

Surfaces:

- **Create/edit forms** — skills package + featured shelf, plugins, MCP server + featured shelf,
  expert creation (basics step), expert team form, expert featured shelf, agent editor (replacing
  the free-text restricting-role tag input; the editor keeps its `updateConfig('allowedRoleCodes')`
  write path).
- **Operation column** — every list gains a 设置可见角色 button opening the popup:
  - skills: `skillPackages.update` with only `allowedRoleCodes` changed (service re-reads version);
  - plugins: `pluginsAdmin.updatePlugin` with only `allowedRoleCodes`;
  - connectors: `mcpAdmin.updateServer` with only `allowedRoleCodes` (row action in `ServerTable`,
    plus the detail-drawer footer);
  - agents: row action reuses the editor's full-config `agents.update` with only
    `allowedRoleCodes` changed against the row's version;
  - experts: tenant-created experts are managed agents — the row action and the detail-drawer
    footer open a popup that first reads the managed record's grants
    (`EnterpriseAdminExpertsService.retrieveExpertRoleVisibility`) and writes them back through the
    same read-modify-write patch the avatar flow uses (`updateExpertRoleVisibility`). When no
    writable managed record answers for a catalog row (seeded experts), the popup renders the honest
    read-only-catalog unavailable state; any server rejection surfaces as the typed error. Expert
    **teams** already had a roles operation (`agents.expertTeamRoles.update`); its
    dialog and the team form now use the same picker and show the shared agent catalog policy state
    (the experts service newly consumes `agents.visibilityPolicy.retrieve/update`).
- **List badges** — the visibility cell shows 全部角色 or 指定角色 · N from the served grant list;
  detail drawers show the same badge with the codes when restricted.
- **Featured shelves** (skills/plugins/connectors/experts/agents shelves share the grant field on
  their records) use the same picker in their create/edit forms.

## 5. Applications (sdkwork-appstore) — Required Backend Contract

The frontend cannot invent this contract locally (frontend-only boundary). The applications page now
renders the unified operation (row + detail drawer) and field with the honest unavailable state;
closing the gap requires, in `sdkwork-appstore`:

1. `allowedRoleCodes: string[]` (max 64, same normalization/pattern rules) on the admin listing
   projection and on `listings.admin.visibility.update` (or a dedicated
   `listings.admin.roleGrants.update` replace operation), empty = open to every role.
2. A tenant `visibilityPolicy` (`role_restriction_enabled`, versioned update) mirroring the other
   catalogs, read-through in the admin audience.
3. App-api storefront catalog filtering: when the policy is enabled, listings with non-empty grants
   are visible only to callers whose server-resolved roles intersect the grants, on list, retrieve,
   featured, and collection surfaces alike.
4. OpenAPI authority update + SDK regeneration through `sdkgen.js`, then the console swaps the
   unavailable dialog for the shared picker with no other page changes (the operation column and
   detail field already exist).

Until that contract lands, per-application narrowing remains the published storefront
visibility/lifecycle controls, and the matrix keeps the appstore gap recorded (§8.2).

## 6. Verification

- `node --test tests/roleVisibility.test.mjs` in pc-core (model unit tests).
- Per-package typecheck (`pnpm --filter … typecheck`) for skills, plugins, connectors, experts,
  agents, appstore, and the PC application root.
- Page UI tests: skills (row quick-edit clear-to-all + restricted-empty validation), plugins and
  connectors (row quick-edit grant replacement from the IAM picker), experts (team roles picker +
  expert row quick-edit), agents (row quick-edit through the editor update), applications
  (honest unavailable dialog).
- `pnpm check` / repository contract tests per `AGENTS.md`.
