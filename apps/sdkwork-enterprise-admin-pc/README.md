# sdkwork-enterprise-admin-pc

PC surface root for `sdkwork-enterprise-admin`.

- Architecture: `APP_PC_ARCHITECTURE_SPEC.md`
- UI standard: `APP_PC_REACT_UI_SPEC.md`
- Dev port: `4173`
- Package: `sdkwork-enterprise-admin-pc`

## Structure

```text
apps/sdkwork-enterprise-admin-pc/
  index.html
  package.json
  config/components/
  specs/
    component.spec.json
  packages/
    sdkwork-enterprise-admin-pc-core/
      src/
      tests/
    sdkwork-enterprise-admin-pc-shell/
      src/
      tests/
  src/
    App.tsx
    main.tsx
    composition/
    appbase/
  tsconfig.json
  vite.config.ts
```

`src/` is the composition boundary. It bootstraps providers, reads runtime configuration, constructs SDK clients, and passes narrow ports into the shell. Business pages, hooks, services, and workflow components live under `packages/`.

## Package Boundaries

- `@sdkwork/enterprise-admin-pc-core` owns framework-neutral contracts, navigation metadata, runtime status helpers, and upload progress calculations.
- `@sdkwork/enterprise-admin-pc-shell` owns the React administration shell, lazy-loaded pages, upload state, and the Drive uploader adapter.
- The application root owns IAM/Appbase runtime construction and the shared token manager.

Package imports resolve through pnpm workspace links and package `exports`. Do not add Vite aliases or tsconfig path overrides for workspace packages.

## Runtime Configuration

Per-component settings live in `config/components/<id>.json`. Browser runtime values use `VITE_*` variables:

- `VITE_SDKWORK_API_BASE_URL` — app SDK base URL.
- `VITE_SDKWORK_DEPLOYMENT_PROFILE` — deployment profile.
- `VITE_SDKWORK_ENVIRONMENT` — runtime environment.

Browser development serves both SDK base URLs as same-origin `/`; Vite forwards `/app/v3/api` and `/backend/v3/api` to the selected local or production upstream. Builds keep the deploy-time browser runtime document.

## Commands

```bash
pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck
pnpm --dir apps/sdkwork-enterprise-admin-pc build
pnpm dev        # from the repository root
pnpm dev:cloud  # cloud.development through the local platform gateway
pnpm prod -- --oem-domain birdcoder.com  # OEM online dev: direct browser calls to https://api.birdcoder.com
pnpm dev:cloud -- --profile cloud.oem-dev --oem-domain birdcoder.com  # local OEM preview profile
pnpm prod       # default brand cloud.production through same-origin fan-out
pnpm check
pnpm test
```

## Build Output

`vite build` writes `dist/<deployment-profile>/<environment>/index.html` plus hashed assets. The default production output is `dist/cloud/prod`; explicit standalone builds remain available through `build:prod`.

## Boundaries

- Do not import another architecture's UI or host implementation.
- UI never constructs SDK clients, raw HTTP requests, or manual auth headers.
- Drive uploads must delegate to the injected Drive app SDK uploader.
- Do not add a second SDK inventory outside the composition root.
- Generated SDK output is owned by the independent modules; consume it through package entrypoints and never hand-edit it.
- Keep package and surface `specs/component.spec.json` files aligned with public exports, ports, and runtime entrypoints.

See `../../../sdkwork-specs/APP_PC_ARCHITECTURE_SPEC.md` and `../../../sdkwork-specs/APP_PC_REACT_UI_SPEC.md`.
