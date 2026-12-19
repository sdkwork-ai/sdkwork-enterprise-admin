# sdkwork-enterprise-admin

repository-kind: application

Enterprise Admin is an application initialized from `sdkwork-scaffold` 1.5.0.

- Application code: `enterprise-admin`
- Owner: `sdkwork-platform`
- Domain: `enterprise`
- App type: `APP_REACT`
- Architectures: pc, h5, mini-program, flutter
- Components: iam, appbase, drive

## What Is Delivered

- Repository baseline and standard root directory dictionary.
- Canon documentation under [docs/README.md](docs/README.md), including the PRD, technical architecture, and the [page → owning module → SDK matrix](docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
- Application identity in [agent.app.config.json](agent.app.config.json).
- Four architecture-specific application roots under [apps/README.md](apps/README.md).
- A 50-page PC management console composed over generated owning-module SDKs (IAM, agents, settings, Drive, models, skills, MCP, prompts, appstore, log, deployments, payment) through injected service ports and page renderers; confirmed no-owner and blocked pages render explicit honest states.
- Component integration registry, per-component configuration, and generated SDK clients sharing one session TokenManager.
- Standard pnpm command surface backed by [scripts/sdkwork-command.mjs](scripts/sdkwork-command.mjs).
- Source-controlled `.sdkwork/` workspace and Canon repository metadata.

Application roots:

- `pc` — PC: large-screen browser console with the 42 management pages.
- `h5` — H5: phone-first browser shell.
- `mini-program` — WeChat mini program with TypeScript source packages.
- `flutter` — Flutter mobile source packages; native runners are not delivered yet.

## Quick Start

```bash
pnpm install
pnpm dev        # start selected browser/tablet development servers
pnpm dev:cloud  # use the local platform gateway for cloud.development
pnpm dev:cloud -- --profile cloud.oem-dev --oem-domain birdcoder.com  # local OEM preview profile
pnpm prod -- --oem-domain birdcoder.com  # OEM PC online dev; browser calls https://api.birdcoder.com
pnpm prod       # run the PC dev surface against https://api.birdcoder.com
pnpm prod -- --architecture all --dry-run  # plan every client runtime target
pnpm check      # typecheck and SDKWork standards checks
pnpm test       # local contract tests
pnpm build      # default PC cloud.production artifact under apps/*/dist/cloud/prod
pnpm verify     # check + test + build
pnpm stop       # stop development servers started by this repository
```

`pnpm dev` and `pnpm build` select the default PC surface. Surface-specific entrypoints are:

```bash
pnpm --dir apps/sdkwork-enterprise-admin-h5 dev:browser:standalone
pnpm dev:mini-program:standalone
pnpm dev:flutter-android:standalone
pnpm build:h5:prod:cloud
pnpm build:mini-program:prod
pnpm build:flutter-android:prod
```

`pnpm verify` runs standards and type checks, local tests, PC/H5/mini-program production builds, and Flutter analysis/tests. The Flutter root is source-only: native `build:flutter-*` commands fail explicitly until Android/iOS runners and signed release artifacts are delivered.

Browser development and production builds require this installation's deploy application id in `SDKWORK_DEPLOY_APPLICATION_ID` or a surface-scoped `SDKWORK_DEPLOY_APPLICATION_ID_<SURFACE>` variable. Committed `__SDKWORK_DEPLOY_APPLICATION_ID__` tokens are source placeholders, not runnable credentials; materialization and browser bootstrap fail closed until the real anchor is supplied.

`pnpm prod` is a local development surface for `cloud.production`, not a deployment command. It
selects one runtime target with `--architecture pc|h5|mini-program|flutter|all`, requires a
provisioned production access credential from a private secret source for browser surfaces, checks
`https://api.birdcoder.com/healthz`, and then fans same-origin browser API requests to that
production API through Vite. The mini program and Flutter surfaces use the same single selected
edge through a generated runtime env and compile-time defines. See
[Online dev contract](docs/online-dev-contract.md) for the runtime-target matrix, injection rules,
credential posture, and fail-closed behavior; browser details stay in
[Browser access contract](docs/browser-access-contract.md).

The generated project expects the canonical SDKWork workspace layout:

```text
sdkwork-space/
  sdkwork-specs/
  sdkwork-scaffold/
  sdkwork-enterprise-admin/
```

## Canon

- [Documentation index](docs/README.md)
- [Product PRD](docs/product/prd/PRD.md)
- [Technical architecture](docs/architecture/tech/TECH_ARCHITECTURE.md)
- [Page → owning module → SDK matrix](docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md)
- [Repository specs](specs/README.md)
- [Workspace metadata](.sdkwork/README.md)

## Canonical Standards

Canonical standards live outside this repository:

- [SDKWork standards](../sdkwork-specs/README.md)
- [Workspace standard](../sdkwork-specs/SDKWORK_WORKSPACE_SPEC.md)
- [Repository baseline](../sdkwork-specs/REPOSITORY_BASELINE_SPEC.md)
- [pnpm script standard](../sdkwork-specs/PNPM_SCRIPT_SPEC.md)
- [App manifest standard](../sdkwork-specs/APP_MANIFEST_SPEC.md)
- [Client architecture alignment](../sdkwork-specs/APP_CLIENT_ARCHITECTURE_ALIGNMENT_SPEC.md)
- [App SDK integration](../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md)
- [Component specs](../sdkwork-specs/COMPONENT_SPEC.md)

Do not copy global standards into this repository. Local `specs/` directories narrow or document local contracts only.

## Local Dictionary

- [AGENTS.md](AGENTS.md) — agent execution entrypoint.
- [specs/README.md](specs/README.md) — repository/application machine contracts.
- [.sdkwork/README.md](.sdkwork/README.md) — local skills and plugins.
- [docs/README.md](docs/README.md) — product, architecture, and engineering documentation.
- [docs/components/README.md](docs/components/README.md) — integrated component catalog and constraints.
- [specs/components.selected.json](specs/components.selected.json) — machine component selection and per-architecture SDK resolution.
- `apps/sdkwork-enterprise-admin-*/config/components/` — per-component runtime configuration for each surface.
- [agent.app.config.json](agent.app.config.json) — application identity and release declaration.
- `etc/` — source-controlled deployment/runtime profiles.
- `crates/` — the spec-mandated inert `apiMode: none` API assembly declaration (no route crates). There are no application-owned `apis/` or `sdks/` trees; this frontend-only application consumes the owning modules' generated SDKs.

## Generated By

This repository was generated by `sdkwork-scaffold` 1.5.0 at `2026-11-27T15:39:35.920Z`.
Regeneration metadata is recorded in `.sdkwork/scaffold.json`. Do not use `--force` against a directory that is not scaffold-managed.

<!-- components:start -->
## Integrated Components

| Component | Id | Category | SDK family | Supported architectures |
| --- | --- | --- | --- | --- |
| IAM & Session | `iam` | foundation | `sdkwork-iam-app-sdk` | pc, h5, mini-program, flutter |
| Appbase Foundation | `appbase` | foundation | runtime package | pc, h5, mini-program, flutter |
| Drive & Upload | `drive` | content | `sdkwork-drive-app-sdk` | pc, h5, mini-program, flutter |

<!-- components:end -->
