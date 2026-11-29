# sdkwork-enterprise-admin-mini-program

Native WeChat mini program surface for `sdkwork-enterprise-admin`.

- Architecture: `mini-program`
- Framework: `weixin-mini-program`
- Runtime target: `mini-program`
- Platform: `MP_WEIXIN`
- Canonical package segment: `mp`
- Architecture standard: `../../../sdkwork-specs/MINI_PROGRAM_APP_ARCHITECTURE_SPEC.md`
- UI standard: `../../../sdkwork-specs/APP_MINI_PROGRAM_UI_SPEC.md`

`agent.app.config.json` owns application identity and release declarations. Its `APP_UNIAPP` value is a closed-set manifest compatibility value, not a uni-app framework declaration; this root uses native `.wxml`, `.wxss`, `app.json`, and `project.config.json` files.

## Structure

```text
apps/sdkwork-enterprise-admin-mini-program/
  src/                         native App bootstrap, route projections, and generated runtime
  packages/
    sdkwork-enterprise-admin-mp-core/
    sdkwork-enterprise-admin-mp-drive/
    sdkwork-enterprise-admin-mp-commons/
    sdkwork-enterprise-admin-mp-shell/
    sdkwork-enterprise-admin-mp-host/
  config/
    mini-program/              ten source runtime profiles
    components/                IAM, Appbase, and Drive integration settings
    host/                      native host metadata
  specs/                       application and package component contracts
  etc/                         parent topology delegation and profile index
  scripts/                     deterministic runtime build and clean entrypoints
  tests/                       root surface contract and TypeScript test helper
  types/                       native platform declarations
```

`project.config.json` sets `miniprogramRoot` to `src/`. A browser `public/` directory is not part of this native architecture. Generated SDK clients are workspace dependencies resolved from the owning modules' `sdks/` trees; this root does not hand-author or edit a generated SDK tree.

## Package Boundaries

| Package | Public exports | Responsibility |
| --- | --- | --- |
| `@sdkwork/enterprise-admin-mp-core` | `.`, `./sdk`, `./modules`, `./host`, `./session`, `./composition` | Typed runtime config, route contributions, SDK construction, shared session, composition, and Drive upload port contracts. |
| `@sdkwork/enterprise-admin-mp-commons` | `.` | Fragmented localized messages and `mpMessage()` lookup only. |
| `@sdkwork/enterprise-admin-mp-shell` | `.` | Page factory, page state, interactions, and Drive capability consumption. |
| `@sdkwork/enterprise-admin-mp-drive` | `.` | Drive image-selection use case and generated uploader adapter over injected ports. |
| `@sdkwork/enterprise-admin-mp-host` | `.`, `./weixin`, `./weixin/fetch`, `./weixin/storage`, `./weixin/media`, `./weixin/navigation` | The only package permitted to access `wx.*`; fetch, storage, media, navigation, and login-code adapters. |

The root bootstrap composes these public package ports. Business behavior stays in packages; native page files are thin `Page(...)` projections of core route contributions.

## Routes

| Route id | Auth | Page projection | Permission hint |
| --- | --- | --- | --- |
| `app.enterprise.admin.login` | public | `pages/login/index` | none |
| `app.enterprise.admin.overview` | required | `pages/overview/index` | none |
| `app.enterprise.admin.components` | required | `pages/components/index` | `enterprise:read` |
| `app.enterprise.admin.files` | required | `pages/files/index` | none |

All four routes belong to the WeChat root package. The build assembles `app.json.pages` from these contributions and verifies each `.ts`, generated `.js`, `.wxml`, and `.wxss` projection.

## Runtime And Session

- Core creates exactly one `TokenManager` and injects it into both generated IAM and Drive clients.
- Password login delegates to `client.auth.sessions.create`; WeChat login exchanges the host-provided code through `client.oauth.miniProgramSessions.create`.
- Session commits persist normalized state before updating in-memory state and the shared TokenManager.
- Restore normalizes cached WeChat storage, validates it against IAM `auth.sessions.current`, and fails closed to the public application token when validation or persistence fails.
- Logout removes local session state and restores the public application token even when remote deletion fails.
- `SDKWORK_ACCESS_TOKEN` is public bootstrap material. Session access tokens, auth tokens, and refresh tokens never enter committed runtime profiles.

## Drive Uploads

The Drive capability selects images through `MpMediaHost` and delegates only to the injected `DriveUploadPort`. The composition root binds attribution from `specs/upload.declaration.json` and `agent.app.config.json#backend.appId`; shell calls `DriveCapability.uploadImage()` and owns presentation state only. The app does not implement presigning, object keys, provider upload sessions, upload parts, bucket access, or provider SDK flows. Returning the generated uploader's `uploadSessionId` is result reporting, not app-local session implementation.

## Configuration And Build

`etc/sdkwork.deployment.config.json` delegates topology to the repository parent and indexes all ten source profiles:

- Deployment profiles: `standalone`, `cloud`
- Environments: `development`, `test`, `staging`, `demo`, `production`

Each `config/mini-program/runtime-env.<profileId>.json` carries matching generic and application-scoped identity, `SDKWORK_API_BASE_URL`, and the public application access token. The build selects one profile explicitly, validates identity and token shape, bundles runtime configuration before `App()` starts, and records the same profile in `src/runtime/build-manifest.json`.

Generated `src/runtime/*.js`, `src/runtime/build-manifest.json`, and JavaScript files beside native `.ts` sources are build output. Do not hand-edit them or materialized environment output; fix source contracts or generation inputs and rebuild.

From the repository root:

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program dev
pnpm --dir apps/sdkwork-enterprise-admin-mini-program dev:cloud
pnpm --dir apps/sdkwork-enterprise-admin-mini-program typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program test
pnpm --dir apps/sdkwork-enterprise-admin-mini-program check
pnpm --dir apps/sdkwork-enterprise-admin-mini-program build
pnpm --dir apps/sdkwork-enterprise-admin-mini-program build:mini-program:staging
pnpm --dir apps/sdkwork-enterprise-admin-mini-program verify
```

The default build selects `standalone.production`. Select another profile with `--deployment-profile <standalone|cloud> --environment <development|test|staging|demo|production>`. WeChat release packaging, signing, and upload tooling are intentionally not authored.
