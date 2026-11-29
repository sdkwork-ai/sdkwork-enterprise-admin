# @sdkwork/enterprise-admin-pc-admin-skills

Backend-admin enterprise skill package service and page for the Enterprise Admin PC surface.

## Ownership

- Consumes the independent `sdkwork-skills` generated SDK through the injected
  `EnterpriseAdminSkillsApis` port; it never constructs an HTTP client or auth header.
- Projects `SkillPackageRecord`, `SkillCategoryRecord`, and `SkillArtifactRecord` into console views.
- Owns the `skills` console page: server-paginated package list, keyword search, category filter,
  status badge, enable/disable toggle, delete confirmation, and a detail drawer with the package
  artifact versions.
- Ships `zh-CN` and `en-US` copy. No business record is stored or cached in the browser.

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
