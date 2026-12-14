# Component Integration

Integration records for `sdkwork-enterprise-admin`: the selected scaffold components and the owning-module SDK integrations behind the PC console pages.

## Selected Components

| Component | Id | Category | SDK family | Supported architectures |
| --- | --- | --- | --- | --- |
| IAM & Session | `iam` | foundation | `sdkwork-iam-app-sdk` | pc |
| Appbase Foundation | `appbase` | foundation | runtime package | pc |
| Drive & Upload | `drive` | content | `sdkwork-drive-app-sdk` | pc |

Machine authority: `specs/components.selected.json`. Per-component runtime configuration lives in `apps/sdkwork-enterprise-admin-pc/config/components/<id>.json`. The IAM, Appbase, and Drive records are [iam.md](iam.md), [appbase.md](appbase.md), and [drive.md](drive.md).

## Owning-Module Page Integrations

Every PC page renders live data from the generated SDK of the independent module that owns the capability. The page-level authority is the [Page → Owning Module → SDK Matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md); these records document one module each.

| Module | SDK package | Surface | Credential mode | Pages | Record |
| --- | --- | --- | --- | --- | --- |
| `sdkwork-models` | `@sdkwork/models-backend-sdk` | backend-api | dual-token | `models` | [models.md](models.md) |
| `sdkwork-skills` | `@sdkwork/skills-backend-sdk` | backend-api | dual-token | `skills` | [skills.md](skills.md) |
| `sdkwork-mcp` | `@sdkwork/mcp-backend-sdk` | backend-api | dual-token | `connectors` | [mcp.md](mcp.md) |
| `sdkwork-prompts` | `@sdkwork/prompts-backend-sdk` | backend-api | dual-token | `instructions` | [prompts.md](prompts.md) |
| `sdkwork-appstore` | `@sdkwork/appstore-backend-sdk` | backend-api | dual-token | `client-downloads`, `apps` (应用管理, `/apps`) | [appstore.md](appstore.md) |
| `sdkwork-log` | `@sdkwork/log-backend-sdk` | backend-api | dual-token | `observability` | [log.md](log.md) |

The IAM, settings, and agents pages are recorded page-by-page in the matrix; their console code lives in `sdkwork-enterprise-admin-pc-admin-iam`, `sdkwork-enterprise-admin-pc-admin-settings`, and `sdkwork-enterprise-admin-pc-admin-agents` / `sdkwork-enterprise-admin-pc-admin-overview`.

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and `../../sdkwork-specs/BACKEND_UI_SPEC.md`.
