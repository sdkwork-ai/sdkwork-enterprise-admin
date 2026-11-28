# sdkwork-enterprise-admin-h5

Phone-first H5 surface for `sdkwork-enterprise-admin`.

- Architecture: `../../../sdkwork-specs/APP_H5_ARCHITECTURE_SPEC.md`
- Mobile UI: `../../../sdkwork-specs/APP_MOBILE_REACT_UI_SPEC.md`
- Runtime: React 19, Vite 7, strict TypeScript
- Dev port: `4174`
- Runtime target: `browser`
- Publish platform: `H5`

## Structure

```text
apps/sdkwork-enterprise-admin-h5/
  src/                       thin bootstrap and composition root
  packages/
    sdkwork-enterprise-admin-h5-core/
      src/                    runtime config, SDK clients, session, Drive port, registries
      tests/                  focused Node tests
    sdkwork-enterprise-admin-h5-commons/
      src/                    shared localized copy
      tests/                  focused Node tests
    sdkwork-enterprise-admin-h5-drive/
      src/                    files page, upload hook, and upload service
      tests/                  capability service and boundary tests
    sdkwork-enterprise-admin-h5-shell/
      src/                    mobile shell, navigation, session screens, and styles
      tests/                  source-contract tests
  config/
    browser/                  ten public profile/environment contracts
    components/               IAM, Appbase, and Drive integration settings
    host/                     browser-only host status
  specs/                      component, integration, and upload contracts
  etc/                        local deployment descriptor
  .sdkwork/                   source-controlled workspace metadata
```

`src/` reads public runtime configuration, constructs the core-mediated SDK clients, restores the IAM session, binds declaration-derived Drive attribution, and injects narrow ports into the shell. Business behavior stays in packages.

## Package Boundaries

- `@sdkwork/enterprise-admin-h5-core` exposes `.`, `./sdk`, `./modules`, `./host`, `./session`, and `./composition`. It owns the single shared TokenManager, IAM session service, and Drive uploader adapter.
- `@sdkwork/enterprise-admin-h5-commons` exposes shared message lookup only.
- `@sdkwork/enterprise-admin-h5-drive` owns the Drive files page, upload hook, and upload service. It consumes the injected core `DriveUploadPort` and shared message catalog through public package entrypoints.
- `@sdkwork/enterprise-admin-h5-shell` owns navigation, layout, and session screens and mounts the Drive capability. Legacy Drive modules are thin re-exports only; shell does not own upload business behavior or import generated SDK packages.

## Runtime And Session Rules

- `agent.app.config.json` owns identity. Canonical backend identity is `sdkwork-enterprise-admin`; tenant `100001`, organization `0`, and bootstrap scope `iam:self` come from repository materialization authority.
- `config/browser/runtime-env.<profile>.<environment>.json` contains public, secret-free values for all ten standalone/cloud lifecycle combinations.
- `SDKWORK_ACCESS_TOKEN` is read only by the Vite public-token plugin and credential-entry bootstrap. It is never exposed through `VITE_*` or Vite `define`.
- Cached sessions are not authenticated-state proof. Bootstrap calls IAM `auth.sessions.current.retrieve()` and fails closed to anonymous state.
- Session commit order is persistence, context propagation, then TokenManager synchronization. Logout clears local state even when remote deletion fails.
- Uploads use only the generated Drive uploader. `specs/upload.declaration.json` is the single source for resource type, scene, and source.

## Commands

From this application root:

```bash
pnpm dev
pnpm dev:standalone
pnpm dev:cloud
pnpm dev:browser:standalone
pnpm dev:browser:cloud
pnpm typecheck
pnpm test
pnpm check
pnpm build
pnpm build:browser:staging
pnpm build:browser:prod
pnpm verify
```

From the repository root:

```bash
pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck
pnpm --dir apps/sdkwork-enterprise-admin-h5 test
pnpm --dir apps/sdkwork-enterprise-admin-h5 build
```

Build output uses `dist/<deployment-profile>/<environment-alias>/`; the default production output is `dist/cloud/prod`. Environment aliases are `dev`, `test`, `staging`, `demo`, and `prod`; explicit standalone builds remain available through `build:prod`.

Development and builds require `SDKWORK_DEPLOY_APPLICATION_ID` or `SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_H5` to identify this deployment installation. The committed placeholder token is intentionally rejected by the IAM bootstrap plugin until the real anchor is supplied.

## Boundaries

- No raw HTTP calls or manually assembled auth headers.
- No app-local login, refresh, presign, object-key, or upload-session implementation.
- No generated SDK edits and no edits to materialized `.env.*` profiles.
- No Capacitor/native host is shipped; native publish entries and host artifacts are intentionally absent.
- Inactive API, SDK-generation, backend, database, jobs, examples, and deployment directories are not fabricated for this browser-only client surface.
