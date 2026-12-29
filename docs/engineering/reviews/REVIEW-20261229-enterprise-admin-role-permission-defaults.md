# Enterprise Admin Default Role And Permission Alignment (2026-12-29)

## Scope

Audit the default IAM account/role configuration consumed by the PC enterprise
console after the `operator` → `developer` migration and the addition of the
platform operations/finance/content roles.

## Findings

- `sdkwork-enterprise-admin` is frontend-only. Its `specs/iam.module.manifest.json`
  remains `retired` with no owned roles or API authority; default roles,
  permission grants, and role catalog localization are owned by `sdkwork-iam`.
- The console derives page access from the verified session `permissionScopes`
  (`consolePageAuthorization` in `pc-core/src/authorization.ts`) and renders
  role menu-visibility policies from IAM (`menuVisibility`). No local role
  permission catalog or default account list is maintained here.
- `STANDARD_IAM_ROLE_CODES` in `pc-admin-iam` was missing the newly shipped
  standard roles and `org_team_seat_admin`. Missing entries caused the console
  to misclassify those standard roles as custom roles (and lose the
  platform-standard read-only protection in the system catalog).

## Changes

- `sdkwork-enterprise-admin`:
  - `STANDARD_IAM_ROLE_CODES` now includes all 34 IAM standard role codes
    (including the commercial SaaS intelligent-cloud, media/content, and
    commerce platform/organization/app roles added by the 0087 IAM catalog
    migration, plus `org_team_seat_admin`).
  - Added `defaultRoleAuthorization.test.mjs`, which expands the shipped IAM
    role grant patterns against the console navigation and verifies that
    `admin`, `developer`, `open_developer`, `ops`, `finance`,
    `content_operator`, `manager`, `org_auditor`, `org_finance`,
    `org_operations`, and the commercial platform/organization/app roles
    resolve to distinct allowed page sets.
- `sdkwork-iam`:
  - `platform_developer` gains `cloudrouter.*` and `log.*` so the system
    developer can operate every shipped application and observability surface.
  - `platform_ops` gains `log.*` for observability read access.
  - `platform_finance` gains `commerce.memberships.read` for subscription view.
  - `platform_content_operator` gains `deploy.apps.read`,
    `deploy.releases.read`, `appstore.listings.admin.read`, and
    `appstore.listings.write` for app-center/catalog content operations.
  - `sdkwork-iam-contracts` standard role constants/list now carry all 34
    standard roles.
  - Default account-type provisioning lives in `tools/account-operations/iam-account/`.

## Default account and role coverage

The shipped initialized accounts map to the common commercial SaaS operating
roles without granting overlapping administrative privileges:

| Industry responsibility | Default account | Canonical role(s) |
| --- | --- | --- |
| Platform super administrator | `admin` | `platform_super_admin`, `org_admin`, `app_user` |
| Tenant / organization manager | `manager` | `org_admin`, `app_user` |
| Built-in system developer (all applications) | `developer` | `platform_developer`, `app_user` |
| Open-platform developer (own USER applications) | `open_developer` | `open_platform_developer`, `app_user` |
| SRE / runtime / audit / deployment operations | `ops` | `platform_ops`, `app_user` |
| Finance, billing, settlement, invoicing | `finance` | `platform_finance`, `app_user` |
| Content, catalog and application metadata editor | `content_operator` | `platform_content_operator`, `app_user` |
| Application release publisher | `publisher` | `app_publisher` |

Organization-scoped roles (`org_admin`, `org_assistant`, `org_auditor`,
`org_finance`, `org_operations`, `org_seat_admin`, `org_team_seat_admin`,
`org_merchant_admin`, `org_commerce_operator`, `org_marketing_operator`,
`org_customer_service`, `org_content_creator`, `org_live_host`,
`org_moderator`, `org_ai_operator`, `org_data_analyst`) are seeded in the IAM
role catalog for tenant administrators to assign to members. Commercial platform
roles (`platform_security_admin`, `platform_auditor`, `platform_support`,
`platform_commerce_operator`, `platform_media_operator`, `platform_moderator`,
`platform_ai_operator`, `platform_data_analyst`) and app roles (`app_creator`,
`app_guest`) are also seeded; the opt-in `iam-account` account types
(`security_admin`, `auditor`, `support`, `commerce_operator`, `media_operator`,
`moderator`, `ai_operator`, `analyst`, `creator`) bind them on explicit
provisioning without creating default high-privilege accounts. SoD exclusions
block `platform_auditor` combined with any platform write role,
`platform_moderator` combined with content/media/commerce platform operators,
`platform_finance` combined with developer/system admin, and organization
content producers combined with `org_moderator`.

## Verification

```bash
# enterprise-admin
cd apps/sdkwork-enterprise-admin-pc
node --test packages/sdkwork-enterprise-admin-pc-core/tests/defaultRoleAuthorization.test.mjs
node --test packages/sdkwork-enterprise-admin-pc-admin-iam/tests/enterpriseAdminIamService.test.mjs

# iam
cd ../sdkwork-iam
node tools/account-operations/iam-account/iam-account.test.mjs
node tools/validators/validate-iam-module-manifests.mjs
```

All checks above pass. The enterprise-admin standard-role change is covered by
the existing role service test and the new role-interface distinction test.
